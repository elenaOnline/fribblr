// Pointing mode's attachments gallery (public/pointing-gallery.js): the key at the composer's side and the panel of the
// draft's pictures, at the reviewer's usual window size (1000 x 610). Opening and closing by pointer and keyboard, focus
// back in the composer, the count, enlarging, removing, the being-made and no-picture states, 40 references, pointing
// while it is open, and the opened item. Generic screens (tests/fixtures/screen-png.mjs). Isolated fixture, headless,
// port 0.
import assert from 'node:assert/strict';
import {mkdtemp,rm,mkdir,writeFile} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {main} from '../cli.mjs';
import {loadConfig} from '../lib/config.mjs';
import {applyOperation} from '../lib/workspace.mjs';
import {createAppServer,closeAppServer} from '../server.mjs';
import {screenPng} from './fixtures/screen-png.mjs';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE?pathToFileURL(process.env.PLAYWRIGHT_MODULE).href:'playwright');
const fixture=await mkdtemp(path.join(os.tmpdir(),'fribblr-gallery-'));
const evidence=process.env.TINKA_EVIDENCE_DIR||path.join(fixture,'evidence');await mkdir(evidence,{recursive:true});
const MOD=process.platform==='darwin'?'Meta':'Control';
let server,browser;const results=[];let shoot=null;
const until=async(fn,ms=8000)=>{const end=Date.now()+ms;let last;while(Date.now()<end){try{last=await fn();if(last)return last;}catch(e){last=e;}await new Promise(r=>setTimeout(r,80));}return last;};
async function check(name,body){try{await body();results.push({name,pass:true});}catch(e){results.push({name,pass:false,error:String(e.message).split('\n').slice(0,8).join(' | ')});await shoot?.(`fail-${results.length}`).catch(()=>{});}}
try{
  const configFile=path.join(fixture,'local/config.json');
  await main(['init','--config',configFile,'--boards',path.join(fixture,'boards'),'--label','Gallery fixture']);
  const config=await loadConfig(configFile);
  server=createAppServer(config);await new Promise(r=>server.listen(0,'127.0.0.1',r));const url=`http://127.0.0.1:${server.address().port}`;
  const screens=path.join(config.boardsRoot,'screens');await mkdir(screens);
  for(let i=0;i<10;i++)await writeFile(path.join(screens,`screen-${i}.png`),screenPng(600,1500,i+1));
  await applyOperation(config,{type:'updateWorkspace',patch:{resourceRoots:{screens:{path:'../screens'}}}});
  const boardId=(await applyOperation(config,{type:'createBoard',title:'Screens'})).result.boardId;
  for(let i=0;i<10;i++)await applyOperation(config,{type:'createItem',boardId,item:{title:`Screen ${i+1}`,content:{kind:'image',resource:{rootId:'screens',path:`screen-${i}.png`}}},placement:{x:i*90,y:0,width:80,height:200}});
  browser=await chromium.launch({headless:true,args:['--mute-audio'],...(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE}:{})});
  const context=await browser.newContext({viewport:{width:1000,height:610},reducedMotion:'reduce'}),page=await context.newPage(),errors=[];
  page.setDefaultTimeout(10000);page.on('pageerror',e=>errors.push(e.message));
  shoot=name=>page.screenshot({path:path.join(evidence,`${name}.png`)});
  await page.goto(`${url}/boards/${boardId}/`);await page.waitForSelector('#world .workspace-card img');await page.waitForSelector('[data-pointing-enter]',{state:'attached'});
  await page.waitForFunction(()=>[...document.querySelectorAll('#world .workspace-card img')].every(i=>i.complete&&i.naturalWidth>0),null,{timeout:20000});
  const field=page.locator('.pointing-field'),key=page.locator('.pointing-attach-key'),tiles=page.locator('.pointing-gallery .pg-tile');
  const isOpen=()=>page.evaluate(()=>!!document.querySelector('.pointing-gallery[data-open]'));
  const active=()=>page.evaluate(()=>{const a=document.activeElement;return a?.classList.contains('pointing-field')?'field':a?.classList.contains('pg-tile')?`tile:${a.dataset.markId}`:a?.closest?.('.pointing-gallery')?'gallery':a?.className||a?.tagName;});
  const settled=()=>page.evaluate(async()=>{const {pointingGuard}=await import('/app/pointing-guard.js');await pointingGuard.mode.attachments.settled();await new Promise(r=>setTimeout(r,120));return pointingGuard.mode.attachments.list();});
  const cards=()=>page.locator('#world .workspace-card').evaluateAll(cs=>cs.map(c=>{const r=c.querySelector('.workspace-card-preview img').getBoundingClientRect();return {x:r.left,y:r.top,w:r.width,h:r.height};}));
  const marquee=async(box,[x0,y0,x1,y1])=>{
    await page.keyboard.down(MOD);
    await page.mouse.move(box.x+box.w*x0,box.y+box.h*y0);await page.mouse.down();
    await page.mouse.move(box.x+box.w*(x0+x1)/2,box.y+box.h*(y0+y1)/2,{steps:3});await page.mouse.move(box.x+box.w*x1,box.y+box.h*y1,{steps:3});
    await page.mouse.up();await page.keyboard.up(MOD);
  };
  const clear=async()=>{if(await isOpen())await page.keyboard.press('Escape');await field.click();await page.keyboard.press(`${MOD}+a`);await page.keyboard.press('Backspace');await until(async()=>(await key.textContent()).trim()==='0');};
  await page.evaluate(()=>document.getElementById('viewport').focus());
  await page.keyboard.press('p');await until(()=>page.evaluate(()=>document.body.classList.contains('pointing-on')));
  await page.keyboard.press('Alt+KeyM');
  let boxes=await cards();

  await check('the key is there before any reference: dimmed, 0, saying why; the composer keeps its size when one is made',async()=>{
    assert.equal(await key.getAttribute('aria-disabled'),'true');assert.equal((await key.textContent()).trim(),'0');
    assert.match(await key.getAttribute('data-tip'),/No references yet/);
    await key.click({force:true});await page.waitForTimeout(200);assert.equal(await isOpen(),false,'nothing opens');assert.equal(await active(),'field');
    const before=await page.locator('.pointing-bar').boundingBox();
    await page.keyboard.type('this ');await marquee(boxes[0],[0.1,0.1,0.9,0.3]);
    await until(async()=>(await key.textContent()).trim()==='1');
    assert.equal(await key.getAttribute('aria-disabled'),null);
    const after=await page.locator('.pointing-bar').boundingBox();
    assert.equal(Math.round(after.width),Math.round(before.width));assert.equal(Math.round(after.x),Math.round(before.x));
  });

  await check('a press on the key opens it above the composer, focus stays in the message, typing carries on and it stays open; Escape closes it, pointing stays on',async()=>{
    await settled();
    await key.click();await until(isOpen);
    assert.equal(await key.getAttribute('aria-expanded'),'true');
    assert.equal(await tiles.count(),1);assert.equal(await active(),'field');
    const g=await page.locator('.pointing-gallery').boundingBox(),bar=await page.locator('.pointing-bar').boundingBox();
    assert.ok(g.y+g.height<=bar.y+1,'above the composer');assert.ok(g.y>=0&&g.x>=0&&g.x+g.width<=1000,'inside the window');
    await page.keyboard.type('and more ');
    assert.match(await field.textContent(),/and more/);assert.equal(await isOpen(),true);
    await page.keyboard.press('Escape');await until(async()=>!(await isOpen()));
    assert.equal(await active(),'field');assert.ok(await page.evaluate(()=>document.body.classList.contains('pointing-on')),'still pointing');
    assert.equal(await key.getAttribute('aria-expanded'),'false');
  });

  await check('pointing at the board while it is open keeps it open, and the new reference appears in it',async()=>{
    await key.click();await until(isOpen);
    // The panel hangs from a fixed top edge under the top bar (it never moves): the board is moved down a little, by
    // the wheel, so a card shows between the panel and the composer; then back.
    const g=await page.locator('.pointing-gallery').boundingBox();
    await page.mouse.move(500,g.y+g.height+40);await page.mouse.wheel(0,-180);await page.waitForTimeout(300);
    const moved=await cards(),y0=Math.max(0.05,(g.y+g.height+8-moved[1].y)/moved[1].h);
    assert.ok(y0<0.7,`part of the card is in view below the panel (${y0})`);
    await page.keyboard.type('that ');await marquee(moved[1],[0.1,y0,0.9,Math.min(0.95,y0+0.2)]);
    await until(async()=>await tiles.count()===2);
    assert.equal(await isOpen(),true);assert.equal((await key.textContent()).trim(),'2');
    await page.keyboard.press('Escape');await until(async()=>!(await isOpen()));
    await page.mouse.move(500,300);await page.mouse.wheel(0,180);await page.waitForTimeout(300);boxes=await cards();
  });

  await check('⌥A opens it with focus in the grid; arrows move; a letter types into the message; ⌥A goes back in, and again closes it',async()=>{
    await page.keyboard.type('third ');await marquee(boxes[2],[0.1,0.1,0.9,0.3]);await settled();
    const list=await settled();
    await page.keyboard.press('Alt+KeyA');await until(isOpen);
    assert.equal(await until(async()=>(await active())===`tile:${list[0].markId}`),true,`focus on the first tile (${await active()})`);
    await page.keyboard.press('ArrowRight');assert.equal(await active(),`tile:${list[1].markId}`);
    await page.keyboard.press('End');assert.equal(await active(),`tile:${list[2].markId}`);
    await page.keyboard.press('Home');assert.equal(await active(),`tile:${list[0].markId}`);
    await page.keyboard.press('x');
    assert.equal(await active(),'field');assert.match(await field.textContent(),/x/);assert.equal(await isOpen(),true);
    await page.keyboard.press('Alt+KeyA');assert.equal(await active(),`tile:${list[0].markId}`);
    await page.keyboard.press('Alt+KeyA');await until(async()=>!(await isOpen()));assert.equal(await active(),'field');
  });

  await check('Enter enlarges one: the same picture files the agent gets, picture and where it sits; arrows step; Escape is back to the grid',async()=>{
    const list=await settled();
    await page.keyboard.press('Alt+KeyA');await until(isOpen);
    await page.keyboard.press('Enter');
    await until(()=>page.locator('.pointing-gallery .pg-one').count());
    const srcs=await page.locator('.pointing-gallery .pg-one img').evaluateAll(is=>is.map(i=>i.getAttribute('src')));
    assert.deepEqual(srcs,[list[0].pictures[0].url,list[0].pictures[1].url]);
    assert.match(await page.locator('.pointing-gallery .pg-head').textContent(),/1 of 3/);
    await page.keyboard.press('ArrowRight');assert.match(await page.locator('.pointing-gallery .pg-head').textContent(),/2 of 3/);
    await shoot('enlarged-1000');
    await page.keyboard.press('Escape');
    assert.equal(await isOpen(),true);assert.equal(await page.locator('.pointing-gallery .pg-grid').count(),1);
    assert.equal(await active(),`tile:${list[1].markId}`);
    await page.keyboard.press('Escape');await until(async()=>!(await isOpen()));assert.equal(await active(),'field');
  });

  await check('a press elsewhere (the top bar) closes it; a press on its key toggles it',async()=>{
    await key.click();await until(isOpen);
    await key.click();await until(async()=>!(await isOpen()));
    await key.click();await until(isOpen);
    await page.mouse.click(500,20);await until(async()=>!(await isOpen()));
  });

  await check('Backspace on a tile removes the reference (its chip goes; focus stays in the grid); ⌘Z in the message brings it back',async()=>{
    const list=await settled();
    await page.keyboard.press('Alt+KeyA');await until(isOpen);
    await page.keyboard.press('Home');await page.keyboard.press('ArrowRight');assert.equal(await active(),`tile:${list[1].markId}`);await page.keyboard.press('Backspace');
    await until(async()=>await tiles.count()===2);
    assert.equal(await field.locator('.pointing-chip').count(),2);
    assert.equal((await key.textContent()).trim(),'2');
    assert.ok((await until(async()=>(await active()).startsWith('tile:')))===true,`focus in the grid: ${await active()}`);
    assert.ok(!(await settled()).some(i=>i.markId===list[1].markId));
    // By hand: the corner key.
    await tiles.first().hover();await page.locator('.pointing-gallery .pg-remove').first().click();
    await until(async()=>await tiles.count()===1);
    await page.keyboard.press('Escape');await until(async()=>!(await isOpen()));
    await field.click();await page.keyboard.press(`${MOD}+z`);
    await until(async()=>await field.locator('.pointing-chip').count()===2);
    await clear();
  });

  await check('every picture shows whole: a tall part fits its tile and both enlarged frames, inside a hairline',async()=>{
    await page.keyboard.type('tall ');await marquee(boxes[5],[0.05,0.01,0.25,0.99]);
    await until(async()=>(await key.textContent()).trim()==='1');await settled();
    await page.keyboard.press('Alt+KeyA');await until(isOpen);
    await until(()=>page.locator('.pointing-gallery .pg-face img').evaluate(i=>i.complete&&i.naturalWidth>0));
    const fit=sel=>page.locator(sel).evaluateAll(fs=>fs.map(f=>{const w=f.getBoundingClientRect(),i=f.querySelector('img').getBoundingClientRect();return {w:[w.left,w.top,w.right,w.bottom],i:[i.left,i.top,i.right,i.bottom],tall:i.height>i.width};}));
    for(const f of await fit('.pointing-gallery .pg-face')){assert.ok(f.tall,'a tall picture');assert.ok(f.i[1]>=f.w[1]-0.5&&f.i[3]<=f.w[3]+0.5&&f.i[0]>=f.w[0]-0.5&&f.i[2]<=f.w[2]+0.5,`inside its well: ${JSON.stringify(f)}`);}
    assert.notEqual(await page.locator('.pointing-gallery .pg-face img').evaluate(i=>getComputedStyle(i).boxShadow),'none','a hairline round the picture');
    await page.keyboard.press('Enter');await until(()=>page.locator('.pointing-gallery .pg-frame img').count().then(n=>n===2));
    await until(()=>page.locator('.pointing-gallery .pg-frame img').evaluateAll(is=>is.every(i=>i.complete&&i.naturalWidth>0)));
    for(const f of await fit('.pointing-gallery .pg-frame'))assert.ok(f.i[1]>=f.w[1]-0.5&&f.i[3]<=f.w[3]+0.5,`inside its frame: ${JSON.stringify(f)}`);
    await page.keyboard.press('Escape');await page.keyboard.press('Escape');await until(async()=>!(await isOpen()));
    await clear();
  });

  await check('the panel keeps its place and width while open: one reference or two, the grid or one enlarged',async()=>{
    await page.keyboard.type('one ');await marquee(boxes[6],[0.1,0.6,0.9,0.75]);await settled();
    await key.click();await until(isOpen);await page.waitForTimeout(250);
    const a=await page.locator('.pointing-gallery').boundingBox();
    await page.keyboard.type('two ');await marquee(boxes[7],[0.1,0.6,0.9,0.75]);await until(async()=>await tiles.count()===2);await page.waitForTimeout(250);
    const b=await page.locator('.pointing-gallery').boundingBox();
    assert.deepEqual([b.x,b.y,b.width].map(Math.round),[a.x,a.y,a.width].map(Math.round),'same place and width');
    await tiles.first().click();await until(()=>page.locator('.pointing-gallery .pg-one').count());await page.waitForTimeout(250);
    const c=await page.locator('.pointing-gallery').boundingBox();
    assert.equal(Math.round(c.y),Math.round(a.y),'the enlarged view has the same top edge');
    await page.keyboard.press('Escape');await page.keyboard.press('Escape');await until(async()=>!(await isOpen()));
    // Opened by pointer, then by key: the focused tile shows its ring.
    await key.click();await until(isOpen);await tiles.first().click();await page.locator('.pointing-gallery .pg-show').click();await until(async()=>!(await isOpen()));
    await page.keyboard.press('Alt+KeyA');await until(isOpen);
    await until(async()=>(await active()).startsWith('tile:'));
    assert.notEqual(await page.evaluate(()=>getComputedStyle(document.activeElement).outlineStyle),'none','a ring on the focused tile');
    await page.keyboard.press('Escape');await until(async()=>!(await isOpen()));
    await clear();
  });

  await check('a picture being made says so, and one that could not be saved says why',async()=>{
    let release;const held=new Promise(r=>{release=r;});
    const slow=async route=>{if(route.request().method()==='POST')await held;return route.continue().catch(()=>{});};
    await page.route('**/api/pointing/drafts',slow);
    await page.keyboard.type('slow ');await marquee(boxes[3],[0.1,0.1,0.9,0.3]);
    await until(async()=>(await key.textContent()).trim()==='1');
    await key.click();await until(isOpen);
    await until(()=>page.locator('.pg-item[data-state="making"]').count());
    assert.match(await page.locator('.pg-item[data-state="making"]').textContent(),/Being made/);
    assert.match(await page.locator('.pointing-gallery .pg-meta').first().textContent(),/1 being made/);
    release();
    await until(()=>page.locator('.pg-item[data-state="ready"]').count());
    await page.unroute('**/api/pointing/drafts',slow);
    const refuse=route=>(route.request().method()==='POST'?route.fulfill({status:500,contentType:'application/json',body:'{"error":"Request failed."}'}):route.continue()).catch(()=>{});
    await page.route('**/api/pointing/drafts',refuse);
    await page.keyboard.press('Escape');await until(async()=>!(await isOpen()));
    await page.keyboard.type('broken ');await marquee(boxes[4],[0.1,0.1,0.9,0.3]);
    await until(async()=>(await key.textContent()).trim()==='2');await key.click();await until(isOpen);
    await until(()=>page.locator('.pg-item[data-state="none"]').count());
    assert.match(await page.locator('.pg-item[data-state="none"]').textContent(),/Sending will try again/,'what happens next, not the server\'s words');
    assert.doesNotMatch(await page.locator('.pg-item[data-state="none"]').textContent(),/Request failed/);
    assert.match(await page.locator('.pg-item[data-state="none"]').textContent(),/The picture could not be saved/);
    assert.match(await page.locator('.pointing-gallery .pg-meta').first().textContent(),/1 without a picture/);
    await page.unroute('**/api/pointing/drafts',refuse);
    await clear();
  });

  await check('40 references: all in the grid, which scrolls inside a panel that stays in the window; thumbnails stay large',async()=>{
    boxes=await cards();let n=0;
    for(let k=0;k<4;k++)for(const box of boxes){await page.keyboard.type(`${++n} `);await marquee(box,[0.1,0.05+k*0.22,0.9,0.22+k*0.22]);}
    await until(async()=>(await key.textContent()).trim()==='40',20000);
    await settled();
    // At 1000 x 610 the composer stays low (its field scrolls) and the newest chip is in view in it.
    const bar=await page.locator(".pointing-bar").boundingBox(),fr=await field.boundingBox(),newest=await field.locator(".pointing-chip").last().boundingBox();
    assert.ok(bar.height<=120,`the composer is ${bar.height} px tall`);
    assert.ok(newest.y>=fr.y-1&&newest.y+newest.height<=fr.y+fr.height+1,`the newest chip is in view: ${JSON.stringify({fr,newest})}`);
    await key.click();await until(isOpen);
    assert.equal(await tiles.count(),40);
    const g=await page.locator('.pointing-gallery').boundingBox();
    assert.ok(g.y>=0&&g.y+g.height<=610&&g.x>=0&&g.x+g.width<=1000,`in the window: ${JSON.stringify(g)}`);
    const grid=await page.locator('.pointing-gallery .pg-grid').evaluate(e=>({sh:e.scrollHeight,ch:e.clientHeight}));
    assert.ok(grid.sh>grid.ch,'the grid scrolls inside');
    assert.match(await page.locator('.pointing-gallery .pg-below').textContent(),/^\d+ more below$/,'the header says more are below');
    const face=await page.locator('.pointing-gallery .pg-face').first().boundingBox();
    assert.ok(face.width>=160&&face.height>=120,`thumbnail ${face.width}x${face.height}`);
    await shoot('forty-1000');
    await page.keyboard.press('Alt+KeyA');await page.keyboard.press('End');
    const last=(await settled()).at(-1).markId;assert.equal(await active(),`tile:${last}`);
    await page.keyboard.press('Escape');await until(async()=>!(await isOpen()));
    await clear();
  });

  await check('in the opened item: the gallery opens inside its dialog, above the composer, in the window',async()=>{
    await page.keyboard.press('Escape');await until(()=>page.evaluate(()=>!document.body.classList.contains('pointing-on')));
    const k=await page.evaluate(()=>document.querySelector('#world .workspace-card[data-placement]').dataset.key);
    await page.evaluate(k=>{location.hash=k;},k);await page.waitForSelector('#reader-dialog[open]');await page.waitForTimeout(900);
    await page.keyboard.press('p');await until(()=>page.evaluate(()=>document.body.classList.contains('pointing-on')));
    await page.keyboard.press('Alt+KeyM');
    const stage=await page.locator('#reader-dialog .pointing-reader-sheet').boundingBox();
    await page.keyboard.type('inside ');
    await page.keyboard.down(MOD);await page.mouse.move(stage.x+stage.width*0.4,stage.y+stage.height*0.3);await page.mouse.down();await page.mouse.move(stage.x+stage.width*0.6,stage.y+stage.height*0.45,{steps:4});await page.mouse.up();await page.keyboard.up(MOD);
    const rk=page.locator('#reader-dialog .pointing-attach-key');
    await until(async()=>(await rk.textContent()).trim()==='1');await settled();
    await rk.click();await until(isOpen);
    assert.ok(await page.evaluate(()=>!!document.querySelector('#reader-dialog .pointing-gallery[data-open]')),'inside the dialog');
    const g=await page.locator('.pointing-gallery').boundingBox(),bar=await page.locator('#reader-dialog .pointing-bar').boundingBox();
    assert.ok(g.y+g.height<=bar.y+1&&g.y>=0,'above the composer, in the window');
    assert.equal(await page.locator('.pointing-gallery .pg-item[data-state="ready"]').count(),1);
    await shoot('reader-1000');
    await page.keyboard.press('Escape');await until(async()=>!(await isOpen()));
    assert.ok(await page.evaluate(()=>!!document.querySelector('#reader-dialog[open]')),'the opened item stays');
    await clear();
  });

  assert.deepEqual(errors,[],'no page errors');
}catch(e){results.push({name:'setup',pass:false,error:e.stack||e.message});}
finally{await browser?.close();if(server)await closeAppServer(server).catch(()=>{});if(!process.env.TINKA_EVIDENCE_DIR)await rm(fixture,{recursive:true,force:true});}
for(const r of results)console.log(`${r.pass?'ok  ':'FAIL'} ${r.name}${r.pass?'':`\n     ${r.error}`}`);
const failed=results.filter(r=>!r.pass).length;console.log(`${results.length-failed}/${results.length} passed`);
process.exit(failed?1:0);
