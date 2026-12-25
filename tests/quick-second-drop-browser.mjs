// A drop, resize or arrow nudge made while the previous save is still on its way
// lands too; a change somebody else made meanwhile is still refused.
// Isolated external fixture, headless browser, port 0.
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {main} from '../cli.mjs';
import {loadConfig} from '../lib/config.mjs';
import {applyOperation,getBoardSnapshot} from '../lib/workspace.mjs';
import {createAppServer,closeAppServer} from '../server.mjs';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE?pathToFileURL(process.env.PLAYWRIGHT_MODULE).href:'playwright');
const fixture=await mkdtemp(path.join(os.tmpdir(),'fribblr-second-drop-'));
let server,browser;const results=[];
try{
  const file=path.join(fixture,'local/config.json');
  await main(['init','--config',file,'--boards',path.join(fixture,'boards'),'--label','Second drop']);
  const config=await loadConfig(file),op=async operation=>(await applyOperation(config,operation)).result;
  server=createAppServer(config);await new Promise(r=>server.listen(0,'127.0.0.1',r));const url=`http://127.0.0.1:${server.address().port}`;
  browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE}:{})});
  const page=await browser.newPage({viewport:{width:1440,height:960},reducedMotion:'reduce'}),errors=[],statuses=[];
  page.setDefaultTimeout(10000);page.on('pageerror',e=>errors.push(e.message));
  // Either the save or the read that follows it is slow, so the second gesture falls in it.
  let id,slow={},fail=0;const wait=ms=>new Promise(r=>setTimeout(r,ms));
  await page.route('**/api/operations',async route=>{
    if(fail){fail--;await wait(slow.save||0);return route.fulfill({status:500,contentType:'application/json',body:'{"error":"Request failed."}'});}
    const response=await route.fetch();statuses.push(response.status());await wait(slow.save||0);await route.fulfill({response});
  });
  await page.route('**/api/boards/*',async route=>{const response=await route.fetch();await wait(slow.read||0);await route.fulfill({response});});
  const setup=async title=>{
    id=(await op({type:'createBoard',title})).boardId;
    const card=async(name,x,y)=>(await op({type:'createItem',boardId:id,item:{title:name},placement:{x,y,width:240,height:180}})).placementIds[0];
    const A=await card('First card',0,0),B=await card('Second card',360,0),C=await card('Third card',720,0);
    await op({type:'createDecoration',boardId:id,decoration:{id:'shape',type:'region',shape:'rectangle',x:0,y:600,width:220,height:160,color:'palette:sage',text:'A shape'}});
    await op({type:'createDecoration',boardId:id,decoration:{id:'line',type:'line',x:360,y:660,width:200,height:20,color:'palette:sage',text:'',from:{x:360,y:660},to:{x:560,y:660}}});
    slow={};statuses.length=0;
    await page.goto(`${url}/boards/${id}/`);await page.locator('[data-decoration=shape]').waitFor();
    await page.locator('#live-status[data-connection=live]').waitFor({state:'attached'});await page.waitForTimeout(300);
    return {A,B,C};
  };
  const saved=async key=>{const s=await getBoardSnapshot(config,id);return s.placements.find(p=>p.id===key)||s.decorations.find(d=>d.id===key);};
  const card=key=>`.workspace-card[data-placement="${key}"]`,shape='[data-decoration=shape] [data-decoration-label]';
  const zoom=()=>page.evaluate(()=>new DOMMatrix(getComputedStyle(document.getElementById('world')).transform).a);
  const drag=async(selector,dx,dy,held)=>{
    const box=await page.locator(selector).first().boundingBox(),x=box.x+box.width/2,y=box.y+box.height/2;
    await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+dx/2,y+dy/2);await page.mouse.move(x+dx,y+dy);
    await held?.();await page.mouse.up();
  };
  const dialog=()=>page.getByRole('dialog',{name:'Change not saved',exact:true});
  const settled=async()=>{await page.waitForFunction(()=>!document.querySelector(':is(dialog[open],[data-slot$=dialog-content][data-open])')&&document.getElementById('workspace-undo')?.disabled===false);await page.waitForTimeout(700);};
  // What is saved is where the drop was released, and the board shows what is saved.
  const placed=async(key,from,dx,dy)=>{
    const z=await zoom(),now=await saved(key);
    assert.ok(Math.abs(now.x-from.x-dx/z)<=12&&Math.abs(now.y-from.y-dy/z)<=12,`${key} landed at ${now.x},${now.y}, not ${dx/z},${dy/z} from ${from.x},${from.y}`);
  };
  const shown=async keys=>{
    const rect=async key=>page.locator(`[data-placement="${key}"],[data-decoration="${key}"]`).first().boundingBox(),z=await zoom();
    const [first,...rest]=keys,a=await rect(first),p=await saved(first);
    for(const key of rest){const b=await rect(key),q=await saved(key);assert.ok(Math.abs((b.x-a.x)/z-(q.x-p.x))<3&&Math.abs((b.y-a.y)/z-(q.y-p.y))<3,`${key} is shown where it is saved`);}
  };
  const accepted=count=>assert.deepEqual(statuses,Array(count).fill(200));
  for(const [name,delays] of [['the save',{save:900}],['the read after it',{read:900}]]) {
    {
      const {A,B}=await setup(`Two cards, ${name}`);const a=await saved(A),b=await saved(B);slow=delays;
      await drag(card(A),30,260);await drag(card(B),-40,300);
      await settled();accepted(2);await placed(A,a,30,260);await placed(B,b,-40,300);await shown([A,B]);
    }
    {
      const {A,C}=await setup(`One card twice, ${name}`);const a=await saved(A);slow=delays;
      await drag(card(A),30,260);await drag(card(A),50,40);
      await settled();accepted(2);await placed(A,a,80,300);await shown([A,C]);
      // Each drop is one step back.
      slow={};await page.keyboard.press('ControlOrMeta+z');await settled();await placed(A,a,30,260);
    }
    {
      const {A}=await setup(`A drawing, then a card, ${name}`);const a=await saved(A),d=await saved('shape');slow=delays;
      await drag(shape,40,60);await drag(card(A),30,-90);
      await settled();accepted(2);await placed('shape',d,40,60);await placed(A,a,30,-90);await shown([A,'shape']);
    }
    {
      const {A,B}=await setup(`A drop, then a resize, ${name}`);const a=await saved(A),b=await saved(B);slow=delays;
      await page.locator(card(B)).hover();
      await drag(card(A),30,260);await page.locator(card(B)).hover();await drag(`${card(B)} [data-resize]`,60,50);
      await settled();accepted(2);await placed(A,a,30,260);
      const now=await saved(B);assert.ok(now.width>b.width&&now.height>b.height&&now.x===b.x,'the resize landed');
    }
    {
      const {A}=await setup(`Arrow keys, ${name}`);const a=await saved(A);
      await page.locator(`${card(A)} [data-placement-select]`).click();await page.locator(card(A)).focus();slow=delays;
      await page.keyboard.press('Alt+ArrowRight');await page.waitForTimeout(150);await page.keyboard.press('Alt+ArrowRight');await page.waitForTimeout(150);await page.keyboard.press('Alt+ArrowDown');
      await page.waitForTimeout(2*900);await settled();accepted(3);
      const now=await saved(A);assert.deepEqual([now.x,now.y],[a.x+2,a.y+1]);
    }
    {
      // An arrow's drag sends only its ends, so the route saved just before it stays.
      await setup(`A route, then an arrow end, ${name}`);const l=await saved('line');
      const middle=await page.locator('[data-decoration=line]').boundingBox();
      await page.mouse.click(middle.x+middle.width/2,middle.y+middle.height/2);
      const route=page.locator('.whiteboard-arrow-bar [data-whiteboard-action=route][data-value=elbow]');await route.waitFor();slow=delays;
      await route.click();await drag('[data-decoration=line] [data-endpoint=to]',40,60);
      await settled();accepted(2);
      const now=await saved('line');assert.equal(now.route,'elbow');assert.deepEqual(now.from,l.from);assert.ok(now.to.x>l.to.x&&now.to.y>l.to.y,'the arrow end landed');
    }
    results.push(`second gesture during ${name} lands`);
  }
  {
    // Somebody else moved a card between the two drops: refused, and theirs is kept.
    const {A,B}=await setup('A true conflict');const a=await saved(A);slow={save:600};
    await drag(card(A),30,260);
    await drag(card(B),-40,300,()=>op({type:'updatePlacement',boardId:id,placementId:B,patch:{x:400,y:-300}}));
    await dialog().waitFor();assert.deepEqual(statuses,[200,409]);
    const b=await saved(B);assert.deepEqual([b.x,b.y],[400,-300]);await placed(A,a,30,260);
    slow={};await page.keyboard.press('Escape');await page.waitForTimeout(700);await shown([A,B]);
    results.push('somebody else\'s change is refused and kept');
  }
  {
    // The first save fails: it goes back, is reported, and the second stands on its own.
    const {A,B}=await setup('A failed first save');const a=await saved(A),b=await saved(B);slow={save:600};fail=1;
    await drag(card(A),30,260);await drag(card(B),-40,300);
    await dialog().waitFor();await page.waitForTimeout(900);
    const now=await saved(A);assert.deepEqual([now.x,now.y],[a.x,a.y]);await placed(B,b,-40,300);
    slow={};await page.keyboard.press('Escape');await page.waitForTimeout(700);await shown([A,B]);
    results.push('a failed first drop goes back alone');
  }
  assert.deepEqual(errors,[]);console.log(JSON.stringify({pass:true,checks:results},null,2));
}finally{await browser?.close();if(server)await closeAppServer(server);await rm(fixture,{recursive:true,force:true,maxRetries:5,retryDelay:100});}
