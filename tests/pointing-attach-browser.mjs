// Pointing mode's attachments on a board of large screenshots (team/pointing/round4/ATTACHMENTS.md): the reviewer's
// failure of 2026-11-29 ("Not sent: Operation is too large", a draft of 14 references, several of them parts of
// pictures) cannot happen. A dozen and more marks on parts of 1600 x 4000 px pictures, at full resolution, then 40,
// send as one thread; every picture is a file of bounded size; a part of a picture carries a clean crop of the file and
// a context view; the attachments interface lists each reference's pictures before sending; a picture whose upload
// fails still sends the message (the board's view stands in) and says so; a draft's pictures that were never sent go.
// Isolated fixture, headless, port 0.
import assert from 'node:assert/strict';
import {mkdtemp,rm,mkdir,writeFile,readFile,readdir,stat} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {main} from '../cli.mjs';
import {loadConfig} from '../lib/config.mjs';
import {applyOperation} from '../lib/workspace.mjs';
import {listFeedback} from '../lib/feedback.mjs';
import {createAppServer,closeAppServer} from '../server.mjs';
import {screenPng} from './fixtures/screen-png.mjs';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE?pathToFileURL(process.env.PLAYWRIGHT_MODULE).href:'playwright');
const fixture=await mkdtemp(path.join(os.tmpdir(),'fribblr-attach-'));
const evidence=process.env.TINKA_EVIDENCE_DIR||path.join(fixture,'evidence');await mkdir(evidence,{recursive:true});
const MOD=process.platform==='darwin'?'Meta':'Control';
let server,browser,config,url;const results=[];
const until=async(fn,ms=5000)=>{const end=Date.now()+ms;let last;while(Date.now()<end){try{last=await fn();if(last)return last;}catch(e){last=e;}await new Promise(r=>setTimeout(r,100));}return last;};
let shoot=null;
const log=(...a)=>{if(process.env.ATTACH_DEBUG)console.error(new Date().toISOString().slice(11,19),...a);};
if(process.env.ATTACH_DEBUG)setTimeout(()=>{console.error('debug: gave up after 300 s');process.exit(3);},300000).unref();
async function check(name,body){const t0=Date.now();try{await body();results.push({name,pass:true});}catch(e){results.push({name,pass:false,error:String(e.message).split('\n').slice(0,8).join(' | ')});await shoot?.(`fail-${results.length}`).catch(()=>{});}if(process.env.ATTACH_DEBUG)console.error(`${results.at(-1).pass?'pass':'FAIL'} ${((Date.now()-t0)/1000).toFixed(1)} s  ${name}`);}
const pngSize=bytes=>bytes.toString('latin1',1,4)==='PNG'?{w:bytes.readUInt32BE(16),h:bytes.readUInt32BE(20)}:null;
try{
  const configFile=path.join(fixture,'local/config.json');
  await main(['init','--config',configFile,'--boards',path.join(fixture,'boards'),'--label','Attachments fixture']);
  config=await loadConfig(configFile);
  server=createAppServer(config);await new Promise(r=>server.listen(0,'127.0.0.1',r));url=`http://127.0.0.1:${server.address().port}`;
  const screens=path.join(config.boardsRoot,'screens');await mkdir(screens);
  for(let i=0;i<14;i++)await writeFile(path.join(screens,`screen-${i}.png`),screenPng(1600,4000,i+1));
  await applyOperation(config,{type:'updateWorkspace',patch:{resourceRoots:{screens:{path:'../screens'}}}});
  log('fixture ready');
  browser=await chromium.launch({headless:true,args:['--mute-audio'],...(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE}:{})});
  const boardId=(await applyOperation(config,{type:'createBoard',title:'Screens'})).result.boardId;
  for(let i=0;i<14;i++)await applyOperation(config,{type:'createItem',boardId,item:{title:`Screen ${i+1}`,content:{kind:'image',resource:{rootId:'screens',path:`screen-${i}.png`}}},placement:{x:(i%7)*150,y:Math.floor(i/7)*340,width:130,height:320}});
  const context=await browser.newContext({viewport:{width:1280,height:1200},reducedMotion:'reduce'}),page=await context.newPage(),errors=[];
  page.setDefaultTimeout(10000);page.on('pageerror',e=>errors.push(e.message));page.on('crash',()=>errors.push('the page crashed'));if(process.env.ATTACH_DEBUG)page.on('console',m=>console.error('page:',m.text()));
  shoot=name=>page.screenshot({path:path.join(evidence,`${name}.png`)});
  await page.goto(`${url}/boards/${boardId}/`);await page.waitForSelector('#world .workspace-card img');await page.waitForSelector('[data-pointing-enter]',{state:'attached'});
  await page.waitForFunction(()=>[...document.querySelectorAll('#world .workspace-card img')].every(i=>i.complete&&i.naturalWidth>0),null,{timeout:20000});
  log('page ready');
  const field=page.locator('.pointing-field');
  // The attachments interface the composer's gallery reads (round4/ATTACHMENTS.md).
  const attachments=()=>page.evaluate(async()=>{const {pointingGuard}=await import('/app/pointing-guard.js');const a=pointingGuard.mode.attachments;await a.settled();return a.list();});
  const fetchBytes=async u=>Buffer.from(await (await fetch(new URL(u,url))).arrayBuffer());
  const cards=async()=>page.locator('#world .workspace-card').evaluateAll(cs=>cs.map(c=>{const r=c.querySelector('.workspace-card-preview img').getBoundingClientRect();return {x:r.left,y:r.top,w:r.width,h:r.height};}));
  // A marquee over a part of picture i, drawn exactly (the snapping-off key held): `part` is [x0, y0, x1, y1] fractions of its picture.
  const marquee=async(box,[x0,y0,x1,y1])=>{
    await page.keyboard.down(MOD);
    await page.mouse.move(box.x+box.w*x0,box.y+box.h*y0);await page.mouse.down();
    await page.mouse.move(box.x+box.w*(x0+x1)/2,box.y+box.h*(y0+y1)/2,{steps:4});await page.mouse.move(box.x+box.w*x1,box.y+box.h*y1,{steps:4});
    await page.mouse.up();await page.keyboard.up(MOD);
  };
  const sendAndRead=async(before)=>{
    await page.keyboard.press('Enter');
    return until(async()=>{const list=(await listFeedback(config,{boardId,includeBodies:true})).threads.filter(x=>x.pointing&&!before.has(x.id));return list[0];},90000);
  };
  const enter=async()=>{await page.keyboard.press('p');await until(()=>page.evaluate(()=>document.body.classList.contains('pointing-on')));};
  await page.evaluate(()=>document.getElementById('viewport').focus());
  await enter();
  await page.keyboard.press('Alt+KeyM');

  await check('14 references on parts of 1600 x 4000 px pictures send as one thread (the reviewer\'s failure)',async()=>{
    const boxes=await cards();assert.equal(boxes.length,14);
    for(const [i,box] of boxes.entries()){await page.keyboard.type(`part ${i+1} `);await marquee(box,[0.08,0.1,0.92,0.9]);log('mark',i+1);}
    assert.equal(await field.locator('.pointing-chip').count(),14,'fourteen chips');
    // Before sending: every reference lists a clean picture and a context view, ready, as files on the server.
    log('listing');const list=await attachments();log('listed');
    assert.equal(list.length,14);
    for(const entry of list){
      assert.equal(entry.kind,'image');
      const [crop,ctx]=entry.pictures;
      assert.equal(crop.role,'crop');assert.equal(crop.state,'ready',`${entry.n}: ${crop.reason||''}`);assert.equal(ctx?.role,'context');assert.equal(ctx.state,'ready');
      const bytes=await fetchBytes(crop.url);assert.equal(bytes.length,crop.bytes);
      assert.ok(Math.max(crop.width,crop.height)<=2000&&crop.bytes<=2*1024*1024,`crop ${crop.width}x${crop.height} ${crop.bytes} B within bounds`);
      assert.ok(Math.max(ctx.width,ctx.height)<=1024&&ctx.bytes<=640*1024,`context ${ctx.width}x${ctx.height} ${ctx.bytes} B within bounds`);
      assert.match(crop.from,/of the 1600×4000 px image file/);
    }
    // The operation that sends them names them: it is small, however heavy the pictures.
    const sizes=[];page.on('request',r=>{if(r.url().endsWith('/api/operations')&&r.method()==='POST')sizes.push(r.postData()?.length||0);});
    const t=await sendAndRead(new Set());
    const status=await page.locator('.pointing-status').textContent().catch(()=>'');
    assert.ok(t,`a thread was written (the bar says: ${status})`);
    assert.equal(t.pointing.marks.length,14);
    assert.ok(sizes.length&&Math.max(...sizes)<200_000,`the operation is small: ${sizes}`);
    for(const m of t.pointing.marks){
      assert.ok(m.crop?.path,`mark ${m.n} has a picture: ${m.cropNote||''}`);
      assert.ok(m.context?.path,`mark ${m.n} has a context view`);
      const crop=await readFile(m.crop.path),ctx=await readFile(m.context.path);
      assert.ok(crop.length<=2*1024*1024&&ctx.length<=640*1024);
      // At the file's own resolution: a part of about 0.84 x 0.8 of a 1600 x 4000 picture is ~1344 x 3200, capped to 2000 tall.
      assert.equal(m.crop.pixels.width,1600);assert.equal(m.crop.pixels.height,4000);
      assert.ok(m.crop.pixels.w>1200&&m.crop.pixels.h>3000,`the part in file px: ${JSON.stringify(m.crop.pixels)}`);
      assert.ok(Math.max(m.crop.width,m.crop.height)===2000,`scaled to the long-side cap: ${m.crop.width}x${m.crop.height}`);
      assert.equal(m.targets[0].source.resource.rootId,'screens');assert.match(m.targets[0].source.file,/screen-\d+\.png$/);
      assert.match(m.targets[0].link,/\/boards\/.+\/#items\//);
    }
    const read=t.pointing.read;
    assert.match(read,/Picture: \/.+\/1\.png/);assert.match(read,/Where it sits: \/.+\/1-context\.png/);assert.match(read,/Image file: \/.+screen-0\.png/);assert.match(read,/Open it on the board: http/);
    await writeFile(path.join(evidence,'read-14.txt'),read);
    // The draft copies went with the send.
    const drafts=await readdir(path.join(config.workspaceRoot,'pointing','_drafts')).catch(()=>[]);
    assert.deepEqual(drafts,[],'no draft pictures left after the send');
  });

  await check('40 references (three or so on each picture) send as one thread',async()=>{
    const before=new Set((await listFeedback(config,{boardId,includeBodies:true})).threads.map(t=>t.id));
    const boxes=await cards();let n=0;
    for(let k=0;k<3&&n<40;k++)for(const box of boxes){if(n>=40)break;await page.keyboard.type(`${n+1} `);await marquee(box,[0.1,0.05+k*0.3,0.9,0.3+k*0.3]);n++;}
    assert.equal(await field.locator('.pointing-chip').count(),40,'forty chips');
    const t=await sendAndRead(before);
    const status=await page.locator('.pointing-status').textContent().catch(()=>'');
    assert.ok(t,`a thread was written (the bar says: ${status})`);
    assert.equal(t.pointing.marks.length,40);
    for(const m of t.pointing.marks)assert.ok(m.crop?.path&&m.context?.path,`mark ${m.n} has its pictures: ${m.cropNote||''}`);
  });

  await check('a picture that cannot be uploaded: the message still goes, with the board\'s view for it, and the bar says so',async()=>{
    const before=new Set((await listFeedback(config,{boardId,includeBodies:true})).threads.map(t=>t.id));
    const boxes=await cards();
    // The first reference's pictures cannot be uploaded (then, or again at send); the second's are.
    const refuse=route=>route.request().method()==='POST'?route.fulfill({status:500,contentType:'application/json',body:'{"error":"Request failed."}'}):route.continue();
    await page.route('**/api/pointing/drafts',refuse);
    await page.keyboard.type('one ');await marquee(boxes[0],[0.2,0.2,0.6,0.4]);
    const list=await attachments();
    assert.equal(list[0].pictures[0].state,'none');assert.match(list[0].pictures[0].reason,/^The picture could not be saved/);
    await page.unroute('**/api/pointing/drafts',refuse);
    await page.keyboard.type('two ');await marquee(boxes[1],[0.2,0.2,0.6,0.4]);
    assert.equal((await attachments())[1].pictures[0].state,'ready');
    await page.route('**/api/pointing/drafts',refuse);
    const t=await sendAndRead(before);
    await page.unroute('**/api/pointing/drafts',refuse);
    assert.ok(t,'the message was sent');
    const [m1,m2]=t.pointing.marks;
    assert.ok(m1.crop?.path,`[1] has the board's view instead: ${m1.cropNote||''}`);assert.match(m1.crop.from,/board render/);
    assert.match(m2.crop.from,/image item's own file/);
    const status=await until(async()=>{const s=await page.locator('.pointing-status').textContent();return /could not be saved/.test(s)&&s;});
    assert.equal(status,'Sent to the agent. The picture for [1] could not be saved, so the agent gets the board\'s view of it instead.');
    assert.doesNotMatch(status,/draft|upload|POINTING|Request failed/i,'no machinery in the words');
  });

  await check('a deleted reference\'s pictures go from the server; a thread deleted goes with its pictures',async()=>{
    const boxes=await cards();
    await page.keyboard.type('gone ');await marquee(boxes[2],[0.2,0.2,0.5,0.5]);
    const [entry]=await attachments();const id=new URL(entry.pictures[0].url,url).pathname.split('/').pop();
    assert.ok((await fetch(new URL(entry.pictures[0].url,url))).ok);
    await page.keyboard.press('Backspace');await page.keyboard.press('Backspace');
    assert.equal(await field.locator('.pointing-chip').count(),0);
    // Kept while Undo can bring it back; gone with the draft once the composer is cleared.
    await page.evaluate(async()=>{const {pointingGuard}=await import('/app/pointing-guard.js');pointingGuard.mode.clear();});
    const gone=await until(async()=>(await fetch(new URL(entry.pictures[0].url,url))).status===404,5000);
    assert.ok(gone,`draft picture ${id} removed`);
    const t=(await listFeedback(config,{boardId,includeBodies:true})).threads.find(x=>x.pointing);
    const folder=path.dirname(t.pointing.marks[0].crop.path);
    assert.ok((await readdir(folder)).length>0);
    await applyOperation(config,{type:'deleteComment',threadId:t.id,messageId:t.id,actor:t.author});
    await assert.rejects(()=>stat(folder),'the thread\'s pictures went with it');
  });
  assert.deepEqual(errors,[],'page errors');
  await context.close();
}finally{await browser?.close();if(server)await closeAppServer(server);if(!process.env.TINKA_EVIDENCE_DIR)await rm(fixture,{recursive:true,force:true,maxRetries:5,retryDelay:100});}
for(const r of results)console.log(`${r.pass?'PASS':'FAIL'}  ${r.name}${r.error?'  -- '+r.error:''}`);
const failed=results.filter(r=>!r.pass).length;console.log(JSON.stringify({passed:results.length-failed,failed,evidence}));
process.exit(failed?1:0);
