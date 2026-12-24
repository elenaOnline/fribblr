// The board's foot: a press on Tools never makes anything, wherever the handle stands, and the
// status words are whole or not there. Isolated external fixture, headless browser, port 0.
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
const fixture=await mkdtemp(path.join(os.tmpdir(),'fribblr-foot-'));
let server,browser;const results=[];
try{
  const file=path.join(fixture,'local/config.json');
  await main(['init','--config',file,'--boards',path.join(fixture,'boards'),'--label','Foot']);
  const config=await loadConfig(file),op=async operation=>(await applyOperation(config,operation)).result;
  const drawn=(await op({type:'createBoard',title:'Drawings only'})).boardId,cards=(await op({type:'createBoard',title:'With cards'})).boardId;
  await op({type:'createDecoration',boardId:drawn,decoration:{id:'words',type:'text',text:'Words the foot lies over',x:0,y:0,width:900,height:600,textSize:40}});
  for(let i=0;i<4;i++)await op({type:'createItem',boardId:cards,item:{title:`Card ${i}`,content:{kind:'note',text:'A note'}},placement:{x:i*300,y:0,width:260,height:180}});
  server=createAppServer(config);await new Promise(r=>server.listen(0,'127.0.0.1',r));const url=`http://127.0.0.1:${server.address().port}`;
  browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE}:{})});
  const errors=[],shots=process.env.TINKA_EVIDENCE_DIR;
  const foot=page=>page.evaluate(()=>{
    const box=el=>{if(!el?.offsetWidth)return null;const r=el.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom};};
    const line=document.querySelector('.canvas-footer .status-line');
    return {line:box(line),ground:getComputedStyle(line).backgroundColor,handle:box(document.getElementById('edit-tools-handle')),pill:box(document.querySelector('.canvas-footer .zoom-pill')),legend:box(document.querySelector('.kind-legend')),
      words:['save-status','live-status','age-status'].map(id=>document.getElementById(id)).filter(el=>el.offsetWidth).map(el=>({id:el.id,text:el.textContent,...box(el),cut:el.scrollWidth>el.clientWidth+1&&getComputedStyle(el).display!=='inline'}))};
  });
  const check=(name,f)=>{
    if(f.line){
      assert.ok(f.words.length,`${name}: no empty ground`);assert.notEqual(f.ground,'rgba(0, 0, 0, 0)',`${name}: the words have a ground`);
      for(const w of f.words)assert.ok(!w.cut&&w.left>=f.line.left&&w.right<=f.line.right+.5,`${name}: "${w.text}" is whole`);
    }
    const parts=[f.legend,f.line,f.pill].filter(Boolean);
    for(let i=1;i<parts.length;i++)assert.ok(parts[i-1].right<=parts[i].left+.5,`${name}: the foot's parts stand apart`);
  };
  const panel={docked:async page=>{await page.locator('.project-navigator-toggle:visible').first().click();await page.locator('#project-navigator [aria-label="Keep open beside the board"],#project-navigator [data-tip="Keep open beside the board"]').first().click();},inspector:page=>page.locator('#board-info-toggle').click()};
  let above=0;
  for(const board of [drawn,cards])for(const [width,height] of [[1000,610],[1440,900],[400,800]])for(const open of width===400?[[]]:[[],['inspector'],['docked'],['docked','inspector']]){
    const name=`${board===drawn?'drawings':'cards'} ${width} ${open.join('+')||'no panel'}`;
    const page=await browser.newPage({viewport:{width,height}});page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(8000);
    await page.goto(`${url}/boards/${board}/`);await page.locator('#live-status[data-connection=live]').waitFor({state:'attached'});await page.locator('#edit-tools-handle').waitFor();await page.waitForTimeout(300);
    for(const which of open){await panel[which](page);await page.waitForTimeout(500);}
    const f=await foot(page);check(name,f);if(shots)await page.screenshot({path:path.join(shots,`foot-${name.replace(/\W+/g,'-')}.png`)});
    if(f.handle.bottom<f.pill.top)above++;
    // A plain move and press, then a press on a handle the pointer already rests on, slow and quick.
    const count=async()=>(await getBoardSnapshot(config,board)).decorations.length,before=await count();
    for(const pause of [0,60,300]){
      // A press on the foot puts the Inspector away, and the foot moves with it.
      if(open.includes('inspector')&&await page.locator('#board-info').isHidden()){await panel.inspector(page);await page.waitForTimeout(400);}
      const at=(await foot(page)).handle,x=(at.left+at.right)/2,y=(at.top+at.bottom)/2;
      await page.mouse.move(x,y-90);await page.mouse.move(x,y,{steps:pause?8:1});if(pause)await page.waitForTimeout(pause);
      await page.mouse.down();await page.mouse.up();await page.waitForTimeout(250);
      assert.equal(await count(),before,`${name}: nothing was made`);assert.equal(await page.locator('.workspace-sticker-picker:visible,.whiteboard-editor').count(),0,`${name}: nothing opened`);
      const rail=await page.locator('#edit-tools').boundingBox(),handle=await page.locator('#edit-tools-handle').boundingBox();
      assert.ok(rail&&rail.y+rail.height<=handle.y,`${name}: the rail stands over its handle`);assert.ok(rail.y>=0&&rail.x>=0&&rail.x+rail.width<=width,`${name}: the rail is on the page`);
      await page.keyboard.press('Escape');await page.mouse.move(x,120);await page.locator('#edit-tools').waitFor({state:'hidden'});
    }
    results.push(`${name}: ${f.words.map(w=>w.id.split('-')[0]).join(', ')||'no words'}`);
    if(board===drawn&&width===1000&&!open.length){
      // A rail that opens under a pointer at rest (A) takes no press meant for the board; a tool pressed on purpose works.
      await page.locator('#viewport').focus();await page.keyboard.press('a');const key=await page.locator('#edit-tools [data-edit-tool=sticky]').boundingBox();await page.keyboard.press('a');await page.locator('#edit-tools').waitFor({state:'hidden'});
      const kx=key.x+key.width/2,ky=key.y+key.height/2;await page.mouse.move(kx,ky);await page.keyboard.press('a');await page.mouse.down();await page.mouse.up();await page.waitForTimeout(300);assert.equal(await count(),before);
      await page.waitForTimeout(400);await page.mouse.down();await page.mouse.up();for(let i=0;i<40&&await count()===before;i++)await page.waitForTimeout(50);assert.equal(await count(),before+1);
      await page.keyboard.press('Escape');await page.locator('#viewport').focus();await page.keyboard.press('a');
      const made=(await getBoardSnapshot(config,board)).decorations.at(-1).id;await op({type:'removeDecoration',boardId:board,decorationId:made});
    }
    if(board===drawn&&width===1440&&!open.length){
      // What needs the reader stays, shortened if it must, and comes back onto its ground by itself.
      await page.setViewportSize({width:760,height:700});await page.waitForTimeout(300);
      await page.evaluate(()=>{const el=document.getElementById('save-status');el.textContent='Item notes could not be saved on this Mac; they are kept in this browser until it answers';el.dataset.state='error';});await page.waitForTimeout(200);
      const g=await foot(page);assert.ok(g.words.some(w=>w.id==='save-status')&&g.line.right<=g.pill.left+.5,'a save problem is said beside the view controls');assert.ok(g.pill.right<=760);
      await page.evaluate(()=>{const el=document.getElementById('save-status');el.textContent='Item notes saved on this Mac';el.dataset.state='saved';});await page.waitForTimeout(200);check('after a save problem',await foot(page));
    }
    await page.close();
  }
  assert.ok(above,'the handle also stood above the row');assert.deepEqual(errors,[]);console.log(JSON.stringify({pass:true,above,checks:results},null,2));
}finally{await browser?.close();if(server)await closeAppServer(server);await rm(fixture,{recursive:true,force:true,maxRetries:5,retryDelay:100});}
