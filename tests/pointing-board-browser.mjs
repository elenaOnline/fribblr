// Pointing mode on things of the board itself and on cards whose words are on the board (round 5 review fixes): a block
// in a stack is taken by its whole box, by drag or by a click on its blank part; ⌥↑ steps a block out to its stack and
// back; the tag before release names board things too, in the chip's words; a note card's lines and words snap; a
// part of a card taken as drawn says "part of" on its chip and in the message; a <label> and its field are told
// apart; a word of a document carries its words on the chip. Isolated fixture, headless, port 0, 1000 x 610.
import assert from 'node:assert/strict';
import {mkdtemp,rm,mkdir,writeFile} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {main} from '../cli.mjs';
import {loadConfig} from '../lib/config.mjs';
import {applyOperation} from '../lib/workspace.mjs';
import {createAppServer,closeAppServer} from '../server.mjs';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE?pathToFileURL(process.env.PLAYWRIGHT_MODULE).href:'playwright');
const fixture=await mkdtemp(path.join(os.tmpdir(),'fribblr-board-pointing-'));
const evidence=process.env.TINKA_EVIDENCE_DIR||path.join(fixture,'evidence');await mkdir(evidence,{recursive:true});
let server,browser;const results=[];let shoot=null;
const until=async(fn,ms=6000)=>{const end=Date.now()+ms;let last;while(Date.now()<end){try{last=await fn();if(last)return last;}catch(e){last=e;}await new Promise(r=>setTimeout(r,80));}return last;};
async function check(name,body){try{await body();results.push({name,pass:true});}catch(e){results.push({name,pass:false,error:String(e.message).split('\n').slice(0,8).join(' | ')});await shoot?.(`fail-${results.length}`).catch(()=>{});}}
try{
  const configFile=path.join(fixture,'local/config.json');
  await main(['init','--config',configFile,'--boards',path.join(fixture,'boards'),'--label','Board pointing fixture']);
  const config=await loadConfig(configFile);
  server=createAppServer(config);await new Promise(r=>server.listen(0,'127.0.0.1',r));const url=`http://127.0.0.1:${server.address().port}`;
  const assets=path.join(config.boardsRoot,'assets');await mkdir(assets);
  await writeFile(path.join(assets,'form.html'),'<!doctype html><body style="margin:0;font:16px sans-serif;padding:24px"><form><label for="nm">Name</label><input id="nm" style="display:block;margin-top:6px;width:300px;height:34px;font:16px sans-serif"><label for="sz" style="display:block;margin:16px 0 6px">Size</label><input id="sz" style="display:block;width:300px;height:34px"></form></body>');
  await writeFile(path.join(assets,'head.html'),'<!doctype html><body style="margin:0;font:16px sans-serif;padding:24px"><h1 style="font-size:40px;width:520px;margin:0">A page designed for 1000 x 720</h1><p>Some words below the heading.</p></body>');
  await writeFile(path.join(assets,'doc.md'),'# Short document\n\nOne heading and two paragraphs. This is the smallest useful Markdown document.\n\nA second paragraph with **bold**, *italic* and `inline code`.\n');
  await applyOperation(config,{type:'updateWorkspace',patch:{resourceRoots:{assets:{path:'../assets'}}}});
  const boardId=(await applyOperation(config,{type:'createBoard',title:'Board pointing'})).result.boardId;
  const deco=d=>applyOperation(config,{type:'createDecoration',boardId,decoration:d});
  for(const [i,t] of ['One','Two','Three'].entries())await deco({id:`b${i}`,type:'text',x:16,y:44+i*68,width:170,height:56,text:`Block ${t}`,color:'palette:neutral',textFill:'paper',textBorder:{style:'solid'},textSize:'small',textAlign:'left',textPadding:8});
  await deco({id:'stack',type:'region',x:0,y:0,width:202,height:252,color:'palette:sage',text:'Stack',container:{layout:'vertical',children:['b0','b1','b2']}});
  const make=async(title,content,placement)=>(await applyOperation(config,{type:'createItem',boardId,item:{title,content},placement})).result;
  await make('A note',{kind:'note',text:'The first sentence of the note is here. A second sentence follows it, long enough to wrap onto more lines.'},{x:240,y:0,width:230,height:170});
  await make('A form',{kind:'html',resource:{rootId:'assets',path:'form.html'}},{x:500,y:0,width:300,height:240,presentation:{viewport:{width:420,height:340}}});
  await make('A heading page',{kind:'html',resource:{rootId:'assets',path:'head.html'}},{x:820,y:0,width:300,height:220,presentation:{viewport:{width:600,height:440}}});
  await make('A document',{kind:'markdown',resource:{rootId:'assets',path:'doc.md'}},{x:240,y:270,width:420,height:220});
  browser=await chromium.launch({headless:true,args:['--mute-audio'],...(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE}:{})});
  const context=await browser.newContext({viewport:{width:1000,height:610},deviceScaleFactor:2,reducedMotion:'reduce'}),page=await context.newPage(),errors=[];
  page.setDefaultTimeout(8000);page.on('pageerror',e=>errors.push(e.message));
  shoot=name=>page.screenshot({path:path.join(evidence,`${name}.png`)});
  await page.goto(`${url}/boards/${boardId}/`);await page.waitForSelector('#world .workspace-card');await page.waitForSelector('[data-pointing-enter]',{state:'attached'});
  await page.waitForFunction(()=>[...document.querySelectorAll('#world .workspace-card iframe')].every(f=>f.contentDocument?.readyState==='complete'&&f.contentDocument.body?.textContent.trim()),null,{timeout:20000}).catch(()=>{});
  await page.waitForTimeout(800);
  const close=page.locator('[data-map-close]');if(await close.isVisible().catch(()=>false))await close.click();
  const mode=fn=>page.evaluate(async src=>{const {pointingGuard}=await import('/app/pointing-guard.js');return new Function('m',`return (${src})(m)`)(pointingGuard.mode);},fn.toString());
  const marks=()=>mode(m=>[...m.marks.values()].map(x=>({n:x.n,label:x.label,snap:x.snap?.source||null,whole:!!x.targets[0]?.whole,where:x.where||null})));
  const chips=()=>page.locator('.pointing-field .pointing-chip .cref-label').allTextContents();
  // client rects of things on the page
  const decoBox=async id=>{const b=await page.locator(`#world .workspace-decoration[data-decoration="${id}"]`).boundingBox();return {x:b.x,y:b.y,w:b.width,h:b.height};};
  const cardEl=title=>page.locator('#world .workspace-card',{hasText:title}).first();
  const textRects=(title,word)=>page.evaluate(([t,w])=>{const c=[...document.querySelectorAll('#world .workspace-card')].find(x=>x.textContent.includes(t));const el=c.querySelector('.workspace-document-preview');const tx=el.firstChild;const r=document.createRange();const i=tx.nodeValue.indexOf(w);r.setStart(tx,i);r.setEnd(tx,i+w.length);return [...r.getClientRects()].map(q=>({x:q.left,y:q.top,w:q.width,h:q.height}));},[title,word]);
  const inFrame=(title,find)=>page.evaluate(([t,src])=>{const c=[...document.querySelectorAll('#world .workspace-card')].find(x=>x.textContent.includes(t));let f=c.querySelector('iframe'),ox=0,oy=0,k=1;
    for(let d=0;d<4&&f;d++){const r=f.getBoundingClientRect(),kk=r.width/f.offsetWidth;ox+=r.left*k;oy+=r.top*k;k*=kk;const doc=f.contentDocument;const inner=doc.querySelector('#item-content > iframe');if(!inner){const q=new Function('doc',`return (${src})(doc)`)(doc);if(!q)return null;return {x:ox+q.left*k,y:oy+q.top*k,w:q.width*k,h:q.height*k};}f=inner;}
    return null;},[title,find.toString()]);
  const drag=async([x0,y0],[x1,y1],{hold}={})=>{await page.mouse.move(x0,y0);await page.waitForTimeout(250);await page.mouse.down();for(let i=1;i<=10;i++)await page.mouse.move(x0+(x1-x0)*i/10,y0+(y1-y0)*i/10);await page.waitForTimeout(120);const tag=hold?await hold():null;await page.mouse.up();await page.waitForTimeout(350);return tag;};
  const around=(b,p=4)=>[[b.x-p,b.y-p],[b.x+b.w+p,b.y+b.h+p]];
  const tagNow=()=>mode(m=>m.gesture&&(m.preview(m.gesture)?.tag??m.tagText(m.preview(m.gesture))));
  await page.evaluate(()=>document.getElementById('viewport').focus());
  await page.keyboard.press('p');await until(()=>page.evaluate(()=>document.body.classList.contains('pointing-on')));
  await page.keyboard.press('Alt+KeyM');

  await check('a marquee round a block in a stack takes the block, and the tag before release says what its chip says',async()=>{
    await page.keyboard.type('this ');
    const tag=await drag(...around(await decoBox('b1')),{hold:tagNow});
    assert.match((await chips()).at(-1),/Block Two/);
    assert.equal(tag,(await chips()).at(-1));
  });
  await check('⌥↑ steps the block out to its stack, ⌥↓ back in; the step keys show beside its number',async()=>{
    assert.equal(await page.locator('.pointing-step').isVisible(),true,'the step keys');
    await page.keyboard.press('Alt+ArrowUp');assert.match((await marks()).at(-1).label,/Stack/);
    await page.keyboard.press('Alt+ArrowDown');assert.match((await marks()).at(-1).label,/Block Two/);
  });
  await check('a click on the blank part of a block\'s box takes the block, not the stack round it',async()=>{
    await page.keyboard.press('Alt+KeyP');await page.keyboard.type(' and ');
    const b=await decoBox('b2');await page.mouse.move(b.x+b.w-12,b.y+b.h-8);await page.waitForTimeout(250);await page.mouse.down();await page.mouse.up();await page.waitForTimeout(400);
    assert.match((await marks()).at(-1).label,/Block Three/);
    await page.keyboard.press('Alt+KeyM');
  });
  await check('a note on its card: a marquee round its first words takes those words (not the whole note), with the words on the chip',async()=>{
    await page.keyboard.type(' see ');
    const [first]=await textRects('A note','The first sentence');
    await drag([first.x-5,first.y-4],[first.x+first.w+5,first.y+first.h+4]);
    const m=(await marks()).at(-1);assert.equal(m.snap,'dom',JSON.stringify(m));
    assert.match((await chips()).at(-1),/^(line of text|\d+ words) "The first/);
  });
  await check('a blank part of a card taken as drawn says "part of" on its chip and in the message',async()=>{
    await page.keyboard.type(' blank ');
    // (the form's page ends above the card's foot: blank)
    const c=await cardEl('A form').boundingBox();
    await drag([c.x+c.width*0.2,c.y+c.height*0.84],[c.x+c.width*0.8,c.y+c.height*0.95]);
    assert.equal((await chips()).at(-1),'part of A form');
    const body=await mode(m=>{const {parts,marks}=m.message();return parts.map(p=>'mark' in p?`@${marks[p.mark-1].label}`:p.text).join('');});
    assert.match(body,/@part of A form/);
  });
  await check('a <label> and its field are two references with two names',async()=>{
    await page.keyboard.type(' field ');
    const input=await inFrame('A form',doc=>doc.getElementById('nm').getBoundingClientRect()),label=await inFrame('A form',doc=>doc.querySelector('label[for=nm]').getBoundingClientRect());
    assert.ok(input&&label,'the form is in view');
    await drag(...around(input,4));await page.keyboard.type(' label ');
    await drag(...around({...label,w:Math.min(label.w,60)},3));
    const [a,b]=(await chips()).slice(-2);
    assert.notEqual(a,b,`${a} / ${b}`);assert.match(b,/^label "Name"/);
  });
  await check('two blocks in a stack: the tag before release says "2 items", as the chip does; a loop round the stack: the tag is the chip',async()=>{
    await page.keyboard.type(' two ');
    const one=await decoBox('b0'),two=await decoBox('b1');
    const tag=await drag([one.x-5,one.y-4],[two.x+two.w+5,two.y+two.h+4],{hold:tagNow});
    assert.equal((await chips()).at(-1),'2 items');assert.equal(tag,'2 items');
    await page.keyboard.press('Alt+KeyL');await page.keyboard.type(' all ');
    const st=await decoBox('stack'),cx=st.x+st.w/2,cy=st.y+st.h/2,pts=[];for(let i=0;i<=16;i++){const a=i/16*2*Math.PI;pts.push([cx+st.w*0.78*Math.cos(a),cy+st.h*0.78*Math.sin(a)]);}
    await page.mouse.move(...pts[0]);await page.waitForTimeout(200);await page.mouse.down();for(const q of pts.slice(1))await page.mouse.move(...q);await page.waitForTimeout(120);
    const tag2=await tagNow();await page.mouse.up();await page.waitForTimeout(350);
    assert.equal(tag2,(await chips()).at(-1),`the tag ${tag2} is the chip`);
    await page.keyboard.press('Alt+KeyM');
  });
  await check('a marquee round just the words of a block drawn as a box takes the block',async()=>{
    await page.keyboard.type(' words ');
    const r=await page.evaluate(()=>{const el=document.querySelector('#world .workspace-decoration[data-decoration="b2"]');const w=document.createTreeWalker(el,4);let n;while((n=w.nextNode()))if(n.nodeValue.includes('Block Three')){const g=document.createRange();g.selectNodeContents(n);const q=g.getBoundingClientRect();return {x:q.left,y:q.top,w:q.width,h:q.height};}return null;});
    const tag=await drag([r.x-3,r.y-2],[r.x+r.w+3,r.y+r.h+2],{hold:tagNow});
    assert.match((await chips()).at(-1),/Block Three/);assert.doesNotMatch((await chips()).at(-1),/^part of/);assert.equal(tag,(await chips()).at(-1));
  });
  await check('a word and a line of a heading in a live page carry their words, on the chip and for the agent',async()=>{
    await page.keyboard.type(' num ');
    const w=await inFrame('A heading page',doc=>{const t=doc.querySelector('h1').firstChild,r=doc.createRange(),i=t.nodeValue.indexOf('720');r.setStart(t,i);r.setEnd(t,i+3);return r.getBoundingClientRect();});
    assert.ok(w,'the heading is in view');
    await drag(...around(w,4));
    assert.match((await chips()).at(-1),/^word "720"/);
    const q=await mode(m=>[...m.marks.values()].at(-1).targets[0].text?.quote);assert.equal(q,'720');
  });
  await check('a word in a document carries its word on the chip',async()=>{
    await page.keyboard.type(' word ');
    // the document sits low on the board: bring it up above the composer (the wheel pans)
    await page.mouse.move(500,300);await page.mouse.wheel(0,260);await page.waitForTimeout(400);
    const bold=await inFrame('A document',doc=>doc.querySelector('strong').getBoundingClientRect());
    assert.ok(bold,'the word is in view');
    await drag(...around(bold,4));
    assert.match((await chips()).at(-1),/^word "bold"/);
  });
  await check('the same word taken as drawn (⌘ held) still says its words',async()=>{
    await page.keyboard.type(' raw ');
    const bold=await inFrame('A document',doc=>doc.querySelector('strong').getBoundingClientRect());
    await page.keyboard.down(process.platform==='darwin'?'Meta':'Control');await drag(...around(bold,4));await page.keyboard.up(process.platform==='darwin'?'Meta':'Control');
    const c=(await chips()).at(-1);assert.match(c,/^part of .*"bold/,c);
  });
  await check('a press on the composer\'s own ground over a card makes no reference and says the spot is under the composer',async()=>{
    const spot=await mode(m=>{const b=m.bar.getBoundingClientRect();for(const y of [b.top+4,b.bottom-4])for(let x=b.left+4;x<b.right-4;x+=6){const e=document.elementFromPoint(x,y);if(e&&m.bar.contains(e)&&!e.closest('button,a,input,.pointing-field,.pointing-chip,.pointing-status')&&m.underBar(x,y))return [x,y];}return null;});
    assert.ok(spot,'a spot of the composer over a card');
    const n=(await chips()).length;
    await page.mouse.click(...spot);await page.waitForTimeout(200);
    assert.equal((await chips()).length,n,'no reference');
    assert.match(await page.locator('.pointing-status').textContent(),/under the composer/);
    await page.keyboard.type(' ');
  });
  await check('Enter pressed while a released gesture waits for a source that answers later: the reference goes in that message',async()=>{
    // a source that answers 90 ms after it is asked (as the picture worker does on a picture not yet hovered)
    await mode(m=>{m.addSnapSource({propose:()=>null,proposeAsync:()=>new Promise(r=>setTimeout(()=>r(null),90))},{late:true,accepts:c=>/A form/.test(c.item?.title||'')});});
    let body=null;
    await page.route('**/api/operations',async route=>{const d=route.request().postDataJSON();if(d?.type==='addComment')body=d.body;return route.continue();});
    await page.keyboard.press(`${process.platform==='darwin'?'Meta':'Control'}+a`);await page.keyboard.press('Backspace');
    await page.keyboard.type('then this ');
    const c=await cardEl('A form').boundingBox();
    await page.mouse.move(c.x+c.width*0.2,c.y+c.height*0.84);await page.mouse.down();await page.mouse.move(c.x+c.width*0.8,c.y+c.height*0.95,{steps:5});
    await page.mouse.up();await page.keyboard.press('Enter');
    assert.ok(await until(()=>body,6000),'sent');
    assert.match(body,/^then this @1 /,`the reference is in the message: ${body}`);
    await page.waitForTimeout(300);
    assert.deepEqual(await chips(),[],'nothing left over in the next draft');
    await page.unroute('**/api/operations');
  });
  assert.deepEqual(errors,[],'no page errors');
}catch(e){results.push({name:'setup',pass:false,error:e.stack||e.message});}
finally{await browser?.close();if(server)await closeAppServer(server).catch(()=>{});if(!process.env.TINKA_EVIDENCE_DIR)await rm(fixture,{recursive:true,force:true});}
for(const r of results)console.log(`${r.pass?'ok  ':'FAIL'} ${r.name}${r.pass?'':`\n     ${r.error}`}`);
const failed=results.filter(r=>!r.pass).length;console.log(`${results.length-failed}/${results.length} passed`);
process.exit(failed?1:0);
