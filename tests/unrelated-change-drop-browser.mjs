// A drop is saved when another writer changed something unrelated meanwhile (a card
// added, another card moved), and still refused when what was dropped, or the container
// it went to, is no longer as it was. A drop still waiting to be sent asks before leaving.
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
const fixture=await mkdtemp(path.join(os.tmpdir(),'fribblr-unrelated-drop-'));
let server,browser;const results=[];
try{
  const file=path.join(fixture,'local/config.json');
  await main(['init','--config',file,'--boards',path.join(fixture,'boards'),'--label','Unrelated changes']);
  const config=await loadConfig(file),op=async operation=>(await applyOperation(config,{...operation,boardId:operation.boardId||id})).result;
  server=createAppServer(config);await new Promise(r=>server.listen(0,'127.0.0.1',r));const url=`http://127.0.0.1:${server.address().port}`;
  browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE}:{})});
  const page=await browser.newPage({viewport:{width:1440,height:960},reducedMotion:'reduce'}),errors=[],statuses=[];
  page.setDefaultTimeout(10000);page.on('pageerror',e=>errors.push(e.message));
  // `race` runs just before each save reaches the store.
  let id,race=null,slow=0;const wait=ms=>new Promise(r=>setTimeout(r,ms));
  await page.route('**/api/operations',async route=>{
    await race?.();const response=await route.fetch();statuses.push(response.status());await wait(slow);await route.fulfill({response}).catch(()=>{});
  });
  const setup=async title=>{
    race=null;slow=0;
    id=(await applyOperation(config,{type:'createBoard',title})).result.boardId;
    const card=async(name,x,y)=>(await op({type:'createItem',item:{title:name},placement:{x,y,width:240,height:180}})).placementIds[0];
    const A=await card('First card',0,0),B=await card('Second card',360,0),C=await card('Third card',720,0);
    await op({type:'createDecoration',decoration:{id:'shape',type:'region',shape:'rectangle',x:0,y:600,width:220,height:160,color:'palette:sage',text:'A shape'}});
    await op({type:'createDecoration',decoration:{id:'arrow',type:'line',x:240,y:90,width:120,height:1,color:'palette:sage',text:'',from:{placementId:A,side:'right'},to:{placementId:B,side:'left'}}});
    await op({type:'createDecoration',decoration:{id:'box',type:'region',x:360,y:560,width:560,height:300,color:'palette:sage',text:'A container',container:{layout:'horizontal',children:[]}}});
    await page.goto(`${url}/boards/${id}/`);await page.locator('[data-decoration=shape]').waitFor();
    await page.locator('#live-status[data-connection=live]').waitFor({state:'attached'});await page.waitForTimeout(300);
    statuses.length=0;
    return {A,B,C};
  };
  let added=0;
  const add=()=>op({type:'createItem',item:{title:`Added elsewhere ${++added}`},placement:{x:2400,y:300*added,width:240,height:180}});
  const saved=async key=>{const s=await getBoardSnapshot(config,id);return s.placements.find(p=>p.id===key)||s.decorations.find(d=>d.id===key);};
  const card=key=>`.workspace-card[data-placement="${key}"]`,shape='[data-decoration=shape] [data-decoration-label]';
  const drag=async(selector,dx,dy,held)=>{
    const box=await page.locator(selector).first().boundingBox(),x=box.x+box.width/2,y=box.y+box.height/2;
    await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+dx/2,y+dy/2);await page.mouse.move(x+dx,y+dy);
    await held?.();await page.mouse.up();
  };
  const dropIn=async(selector,target,held)=>{
    const from=await page.locator(selector).boundingBox(),to=await page.locator(target).boundingBox();
    await drag(selector,to.x+to.width/2-from.x-from.width/2,to.y+to.height/2-from.y-from.height/2,held);
  };
  const dialog=()=>page.getByRole('dialog',{name:'Change not saved',exact:true});
  const settled=async()=>{await page.waitForFunction(()=>document.getElementById('workspace-undo')?.disabled===false);await page.waitForTimeout(500);assert.equal(await dialog().count(),0);};
  const moved=async(key,from)=>{const now=await saved(key);assert.ok(now.x!==from.x||now.y!==from.y,`${key} was saved where it was dropped`);return now;};
  const refused=async()=>{await dialog().waitFor();assert.equal(statuses.at(-1),409);await page.keyboard.press('Escape');};

  {
    const {A,B,C}=await setup('A card added'),b=await saved(B);
    await drag(card(B),-40,240,add);await settled();await moved(B,b);assert.deepEqual(statuses,[409,200]);
    await page.getByText('Added elsewhere 1').first().waitFor({state:'attached'});
    // Another card moved, also the one at the other end of an arrow.
    const at=await saved(B);await drag(card(B),30,-40,()=>op({type:'updatePlacement',placementId:A,patch:{x:-60,y:-90}}));
    await settled();await moved(B,at);assert.equal((await saved(A)).x,-60);
    const d=await saved('shape');await drag(shape,20,40,()=>op({type:'updatePlacement',placementId:C,patch:{x:900,y:-90}}));
    await settled();await moved('shape',d);assert.equal((await saved(C)).x,900);
    results.push('a card and a drawing dropped while others are added and moved');
  }
  {
    // A busy board: something is added before every save, more than once in a row.
    const {B}=await setup('A busy board'),b=await saved(B);let times=2;race=async()=>{if(times-->0)await add();};
    await drag(card(B),-40,240);await settled();await moved(B,b);assert.deepEqual(statuses,[409,409,200]);
    results.push('a few tries on a board that keeps changing');
  }
  {
    const {A}=await setup('Two in a row'),a=await saved(A),d=await saved('shape');slow=300;let once=true;race=async()=>{if(once){once=false;await add();}};
    await drag(card(A),60,220);await drag(shape,20,40);await settled();await moved(A,a);await moved('shape',d);
    assert.deepEqual(statuses,[409,200,409,200]);results.push('a second drop keeps its turn behind one being sent again');
  }
  {
    const {C}=await setup('Into a container');
    await dropIn(card(C),'[data-decoration=box]',add);await settled();
    assert.deepEqual((await saved('box')).container.children,[{placementId:C}]);assert.deepEqual(statuses,[200]);
    results.push('a drop into a container while a card is added');
  }
  {
    const {C,B}=await setup('A container changed'),c=await saved(C);
    await dropIn(card(C),'[data-decoration=box]',()=>op({type:'moveContainerMember',member:{placementId:B},containerId:'box',index:0}));
    await page.waitForFunction(()=>/changed elsewhere/.test(document.querySelector('.workspace-toast')?.textContent||'')||document.querySelector(':is(dialog[open],[data-slot$=dialog-content][data-open])'));
    assert.deepEqual(statuses,[409]);assert.deepEqual((await saved('box')).container.children,[{placementId:B}]);assert.equal((await saved(C)).x,c.x);
    results.push('a container somebody else filled meanwhile is refused');
  }
  {
    const {B}=await setup('The same card');
    await drag(card(B),-40,240,()=>op({type:'updatePlacement',placementId:B,patch:{x:420,y:-300}}));await refused();
    const b=await saved(B);assert.deepEqual([b.x,b.y],[420,-300]);statuses.length=0;await page.waitForTimeout(500);
    await drag(shape,20,40,()=>op({type:'updateDecoration',decorationId:'shape',patch:{text:'Written elsewhere'}}));await refused();
    const d=await saved('shape');assert.deepEqual([d.x,d.y,d.text],[0,600,'Written elsewhere']);
    results.push('the dropped thing itself changed: refused, theirs is kept');
  }
  {
    const {A}=await setup('Leaving'),d=await saved('shape');slow=1200;let asked=0;
    const answer=async dialog=>{assert.equal(dialog.type(),'beforeunload');asked++;await dialog.dismiss();};page.on('dialog',answer);
    await drag(card(A),60,220);await drag(shape,20,40);
    await page.evaluate(()=>location.reload());await page.waitForTimeout(300);
    assert.equal(asked,1,'leaving asks while a drop still waits');
    slow=0;await page.waitForTimeout(1500);await settled();await moved('shape',d);
    await page.evaluate(()=>location.reload()).catch(()=>{});await page.locator('[data-decoration=shape]').waitFor();assert.equal(asked,1,'and not once it is saved');
    page.off('dialog',answer);results.push('leaving asks while a drop waits');
  }
  assert.deepEqual(errors,[]);console.log(JSON.stringify({pass:true,checks:results},null,2));
}finally{await browser?.close();if(server)await closeAppServer(server);await rm(fixture,{recursive:true,force:true,maxRetries:5,retryDelay:100});}
