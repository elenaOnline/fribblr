import './helpers/offline.mjs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {cp,mkdtemp,realpath,readFile,readdir,writeFile,rm,access,mkdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import os from 'node:os';
import path from 'node:path';
import {test} from 'node:test';
import {main as cli} from '../cli.mjs';
import {FRIBBLR_SECTION,FRIBBLR_START,FRIBBLR_END,TINKA_HISTORY_NOTICE,fribblrBlock,tinkaGuideBlock} from '../lib/project.mjs';
import {DEFAULT_PORT} from '../lib/config.mjs';
import {DEFAULT_PORT as INSTALLER_PORT} from '../scripts/install.mjs';

const BLOCK=fribblrBlock();
const OLD=`${FRIBBLR_START}\n## fribblr\n\nAn older text.\n${FRIBBLR_END}`;
const GUIDE_BLOCK=tinkaGuideBlock('design/boards');
const crlf=text=>text.replaceAll('\n','\r\n');
const exists=file=>access(file).then(()=>true,()=>false);
async function project(files,{initialized=true}={}){
  const root=await realpath(await mkdtemp(path.join(os.tmpdir(),'fribblr-agent-section-')));
  // A minimal existing portable manifest, as an installed project has.
  if(initialized){await mkdir(path.join(root,'fribblr'));await writeFile(path.join(root,'fribblr/project.json'),JSON.stringify({schemaVersion:1,projectLabel:path.basename(root),boards:'design/boards',repo:'elenaOnline/fribblr'}));}
  for(const [name,content] of Object.entries(files)){await mkdir(path.dirname(path.join(root,name)),{recursive:true});await writeFile(path.join(root,name),content);}
  return {root,init:(...extra)=>cli(['project','init','--project',root,...extra]),instructions:()=>cli(['project','instructions','--project',root]),
    read:name=>readFile(path.join(root,name),'utf8'),done:()=>rm(root,{recursive:true,force:true})};
}
async function tree(directory){
  const out={};
  async function walk(dir,prefix=''){for(const entry of await readdir(dir,{withFileTypes:true})){const file=path.join(dir,entry.name);if(entry.isDirectory())await walk(file,`${prefix}${entry.name}/`);else out[prefix+entry.name]=createHash('sha256').update(await readFile(file)).digest('hex');}}
  await walk(directory);return out;
}

test('the managed block routes visual work and verifies the current instance concisely',()=>{
  assert.equal(BLOCK,`${FRIBBLR_START}\n${FRIBBLR_SECTION}\n${FRIBBLR_END}`);
  assert.match(FRIBBLR_START,/^<!-- fribblr:start .*-->$/);
  assert.equal(FRIBBLR_END,'<!-- fribblr:end -->');
  assert(FRIBBLR_SECTION.split('\n').length<=27);
  assert.match(FRIBBLR_SECTION,/^## fribblr\n/);
  // When to open a board, unasked, and where the instructions are.
  assert.match(FRIBBLR_SECTION,/Use them without being asked/);
  assert.match(FRIBBLR_SECTION,/"Thinking together on a board" in `fribblr\/app\/docs\/QUICKREF\.md`/);
  assert.match(FRIBBLR_SECTION,/`fribblr\/app\/docs\/KINDS\.md` says where/);
  // The board is added to the usual way of showing work, not substituted for it.
  assert.match(FRIBBLR_SECTION,/add\s+it to a board as well as showing it the usual way/);
  // The link goes with every mention, also of a helper's work.
  assert.match(FRIBBLR_SECTION,/Whenever you mention something on a board, in any message[^.]*give its own\nfribblr link\./);
  assert.match(FRIBBLR_SECTION,/never a file path or image link/);
  assert.match(FRIBBLR_SECTION,/Links open only on this computer/);
  assert.doesNotMatch(FRIBBLR_SECTION,/instead of/);
  assert.match(FRIBBLR_SECTION,/\[FRIBBLR\.md\]\(FRIBBLR\.md\)/);
  assert.match(FRIBBLR_SECTION,/run this project's `start` command from FRIBBLR\.md, even if a saved URL answers/);
  assert.match(FRIBBLR_SECTION,/Start says when it has\nchecked its address: always give the person the one it prints/);assert.doesNotMatch(FRIBBLR_SECTION,/api\/health/);
  assert.match(FRIBBLR_SECTION,/full path of a v22\+ one/);
  // Beside another board app, each keeps its own boards; the block never names the other one.
  assert.match(FRIBBLR_SECTION,/another board app, each app has its own boards/);
  assert.doesNotMatch(FRIBBLR_SECTION,/tinka/i);
});

test('setup adds the block to AGENTS.md only; CLAUDE.md is never written',async()=>{
  const agentsOnly=await project({'AGENTS.md':'# Product rules\n\nSee FRIBBLR.md later.\n'});
  const neither=await project({});
  const claudeOnly=await project({'CLAUDE.md':'# Claude rules\n\nKeep these.'});
  try{
    await agentsOnly.init();
    assert.equal(await agentsOnly.read('AGENTS.md'),`# Product rules\n\nSee FRIBBLR.md later.\n\n${BLOCK}\n`);
    await neither.init();
    assert.equal(await neither.read('AGENTS.md'),`${BLOCK}\n`);
    assert(!await exists(path.join(neither.root,'CLAUDE.md')));
    const message=await claudeOnly.init();
    assert.equal(await claudeOnly.read('AGENTS.md'),`${BLOCK}\n`);
    assert.equal(await claudeOnly.read('CLAUDE.md'),'# Claude rules\n\nKeep these.');
    assert.match(message,/Commit FRIBBLR\.md, AGENTS\.md, fribblr\/project\.json,/);
  }finally{for(const fixture of [agentsOnly,neither,claudeOnly])await fixture.done();}
});

test('the block between markers is replaced, all else stays byte-identical',async()=>{
  const before='# Rules\n\nKeep this.\n\n',after='\n\n## Later\n\nAlso keep this.\n';
  const marked=await project({'AGENTS.md':`${before}<!-- fribblr:start old note -->\n## fribblr\n\nHand edits inside.\n${FRIBBLR_END}${after}`});
  const own=await project({'AGENTS.md':`${before}## fribblr\n\nOur own board rules.\n`});
  const broken=await project({'AGENTS.md':`${before}${FRIBBLR_START}\n## fribblr\n`});
  try{
    assert.match(await marked.instructions(),/^Updated the fribblr section in AGENTS\.md\.$/);
    assert.equal(await marked.read('AGENTS.md'),`${before}${BLOCK}${after}`);
    // A hand-written section outside the markers is the project's own: kept, block appended.
    assert.match(await own.instructions(),/^Added the fribblr section to AGENTS\.md\.$/);
    assert.equal(await own.read('AGENTS.md'),`${before}## fribblr\n\nOur own board rules.\n\n${BLOCK}\n`);
    assert.match(await broken.instructions(),/unmatched fribblr marker; left unchanged/);
    assert.equal(await broken.read('AGENTS.md'),`${before}${FRIBBLR_START}\n## fribblr\n`);
    for(const fixture of [marked,own]){
      const text=await fixture.read('AGENTS.md');
      assert.equal(await fixture.instructions(),'fribblr project instructions are current.');
      await fixture.init();
      assert.equal(await fixture.read('AGENTS.md'),text);
    }
  }finally{for(const fixture of [marked,own,broken])await fixture.done();}
});

test('CRLF instruction files keep their line endings',async()=>{
  const fresh=await project({'AGENTS.md':crlf('# Windows rules\n\nKeep this.')});
  const marked=await project({'AGENTS.md':crlf(`# Windows rules\n\n${OLD}\n\n## After\n`)});
  try{
    await fresh.init();
    assert.equal(await fresh.read('AGENTS.md'),crlf(`# Windows rules\n\nKeep this.\n\n${BLOCK}\n`));
    await marked.init();
    assert.equal(await marked.read('AGENTS.md'),crlf(`# Windows rules\n\n${BLOCK}\n\n## After\n`));
    for(const fixture of [fresh,marked]){
      const text=await fixture.read('AGENTS.md');
      await fixture.init();
      assert.equal(await fixture.read('AGENTS.md'),text);
    }
  }finally{for(const fixture of [fresh,marked])await fixture.done();}
});

test('project instructions requires a fribblr project',async()=>{
  const plain=await project({'AGENTS.md':`${OLD}\n`},{initialized:false});
  try{
    await assert.rejects(plain.instructions(),/No fribblr\/project\.json/);
    assert.equal(await plain.read('AGENTS.md'),`${OLD}\n`);
  }finally{await plain.done();}
});

test('FRIBBLR.md is marker-managed with uninitialized instructions, while preserving pure-custom and mixed-custom prose',async()=>{
  // The stock sections fribblr 1.4 wrote, as installed projects have them: all of its guide after the introduction.
  const written=await readFile(new URL('./fixtures/fribblr-1.4/FRIBBLR.md',import.meta.url),'utf8');
  const historicalStock=written.slice(written.indexOf('## Start')).trimEnd();

  const customHeader=`# fribblr in this project

This development workspace keeps its own design boards in \`design/boards\`.`;
  const customMiddle=`## How this project uses fribblr

Board \`tinka-direction\` holds visual design explorations for this app.
Never edit historical prototypes without explicit user direction.`;
  const customFooter=`## Accepted board conventions

Keep comparison notes concise and link to the exact placement.`;

  const fresh=await project({},{initialized:false});
  const pureCustom=await project({'FRIBBLR.md':'# Our own fribblr notes\n\nKeep every word of this note.\n'},{initialized:false});
  const mixedCustom=await project({'FRIBBLR.md':`${customHeader}\n\n${customMiddle}\n\n${historicalStock}\n\n${customFooter}\n`},{initialized:false});
  const crlfMixed=await project({'FRIBBLR.md':crlf(`${customHeader}\n\n${historicalStock}\n`)},{initialized:false});
  const unmatchedGuide=await project({'FRIBBLR.md':`# Notes\n\n${FRIBBLR_START}\nBroken section\n`},{initialized:false});
  try{
    await fresh.init();
    await pureCustom.init();
    await mixedCustom.init();
    await crlfMixed.init();
    const unmatchedMessage=await unmatchedGuide.init();

    const text=await fresh.read('FRIBBLR.md');
    assert(text.includes(FRIBBLR_START)&&text.includes(FRIBBLR_END));
    assert.match(text,/## Install or update fribblr/);
    assert.match(text,/When `fribblr\/app\/` is already present/);
    assert.match(text,/first run creates\n`fribblr\/local\/config\.json` and `design\/boards\/` automatically/);
    assert.match(text,/To install fribblr when `fribblr\/app\/` is absent \(in a fresh Git clone, for example\),\nor to update it, look at `fribblr\/project\.json`\. When it has `\"source\": \"checkout\"`/);
    assert.match(text,/node ~\/fribblr\/scripts\/install\.mjs --project \/absolute\/path\/to\/project/);
    assert.match(text,/`node fribblr\/setup\.mjs` installs or\nupdates it to the latest release/);
    assert.match(text,/## Open or return to this project's boards/);
    assert.match(text,/run this every time, even if an old URL still answers/);
    assert.match(text,/node fribblr\/app\/cli\.mjs start --config fribblr\/local\/config\.json/);
    assert.match(text,/canonical config path, boards root\nand project label/);
    assert.match(text,/remembered port was occupied and selects a new URL/);
    assert.match(text,/### Items vs\. fribblr tools\n/);
    assert.match(text,/`item\.create`\. Short words go straight on the board\./);
    assert.match(text,/"Thinking together on a board" in the quick reference/);
    assert.match(text,/`linkPath` and `startCommand` without a full `link`/);
    assert.match(text,/## Give the link\n\nWhenever you mention something that is on a board, give its fribblr link/);
    assert.match(text,/node fribblr\/app\/cli\.mjs item shot ITEM_ID --config fribblr\/local\/config\.json --out \/absolute\/shot\.png/);
    assert.match(text,/node fribblr\/app\/cli\.mjs board overview BOARD_ID --config fribblr\/local\/config\.json --out/);
    assert.match(text,/`--width 390` for a phone-sized page/);
    assert.match(text,/## Comments for you\n/);
    assert.match(text,/node fribblr\/app\/cli\.mjs inbox --config fribblr\/local\/config\.json/);
    assert.match(text,/Never resolve\na person's comment/);
    assert.match(text,/Before finishing any fribblr task, check the inbox once\./);
    assert.match(text,/read the installed app's\n\[quick reference\]\(fribblr\/app\/docs\/QUICKREF\.md\)/);
    assert.doesNotMatch(text,/Before editing boards, read their/);
    assert.match(text,/run `inbox --watch` in the background/);
    assert.match(text,/One installed from a release checks once a day for newer releases/);
    assert.match(text,/To update such a copy at any time, run\n`node fribblr\/app\/cli\.mjs update --config fribblr\/local\/config\.json` \(or\n`node fribblr\/setup\.mjs`\)/);
    assert.match(text,/Do not copy version numbers or checksums into this file:\n`fribblr\/app\/INSTALLATION\.json` records the local installation\./);
    assert.doesNotMatch(text,/pinned|--version X\.Y\.Z|fribblr\/packages\//i);
    assert.doesNotMatch(text,/\d+\.\d+\.\d+/);

    // Pure-custom FRIBBLR.md keeps 100% of custom prose and appends the managed block once.
    const pureResult=await pureCustom.read('FRIBBLR.md');
    assert.equal(pureResult,`# Our own fribblr notes\n\nKeep every word of this note.\n\n${GUIDE_BLOCK}\n`);
    await pureCustom.init();
    assert.equal(await pureCustom.read('FRIBBLR.md'),pureResult);

    // Mixed-custom strips ONLY verbatim historical stock sections and preserves 100% of custom sections.
    const mixedResult=await mixedCustom.read('FRIBBLR.md');
    assert.equal(mixedResult,`${customHeader}\n\n${customMiddle}\n\n${GUIDE_BLOCK}\n\n${customFooter}\n`);
    assert.doesNotMatch(mixedResult,/pinned|--version X\.Y\.Z/i);
    await mixedCustom.init();
    assert.equal(await mixedCustom.read('FRIBBLR.md'),mixedResult);

    // CRLF endings are preserved when migrating FRIBBLR.md.
    assert.equal(await crlfMixed.read('FRIBBLR.md'),crlf(`${customHeader}\n\n${GUIDE_BLOCK}\n`));

    // Unmatched markers fail safe without clobbering.
    assert.match(unmatchedMessage,/FRIBBLR\.md has an unmatched fribblr marker/);
    assert.equal(await unmatchedGuide.read('FRIBBLR.md'),`# Notes\n\n${FRIBBLR_START}\nBroken section\n`);
  }finally{
    for(const fixture of [fresh,pureCustom,mixedCustom,crlfMixed,unmatchedGuide])await fixture.done();
  }
});

test('an older marked FRIBBLR.md section is replaced by the quick-reference wording',async()=>{
  // The 1.12-1.13 text sent agents to read AGENT.md and PROTOCOL.md before any board edit.
  const older=`${FRIBBLR_START}\n## Open or return to this project's boards\n\nBefore editing boards, read their \`AGENTS.md\` and the installed app's\n[agent guide](fribblr/app/docs/AGENT.md) and [protocol](fribblr/app/docs/PROTOCOL.md).\n${FRIBBLR_END}`;
  const marked=await project({'FRIBBLR.md':`# Our notes\n\n${older}\n\n## Ours\n\nKeep this.\n`});
  try{
    await marked.init();
    const text=await marked.read('FRIBBLR.md');
    assert.equal(text,`# Our notes\n\n${GUIDE_BLOCK}\n\n## Ours\n\nKeep this.\n`);
    assert.match(text,/fribblr\/app\/docs\/QUICKREF\.md/);
  }finally{await marked.done();}
});

test('old app history outside the FRIBBLR.md markers prints one notice and is never changed',async()=>{
  const sha='8a298b32fe2085a635a3e9f46b486d4f56216f66c5781c77b15e9b5f674411d7';
  const history=`## Local candidate · 0.6.5\n\nZIP SHA-256:\n\`${sha}\`.\n`;
  const older=`${FRIBBLR_START}\n## Open or return to this project's boards\n\nOlder text.\n${FRIBBLR_END}`;
  const cases=[
    ['checksum',`# Notes\n\n${GUIDE_BLOCK}\n\n${history}`,true],
    ['package name, older block',`# Notes\n\n${older}\n\n## Published\n\nKept fribblr/packages/fribblr-v0.7.10.zip for restore.\n`,true],
    ['clean',`# Notes\n\n${GUIDE_BLOCK}\n\n## Ours\n\nOffline bundles stay in fribblr/packages/. Commit ${sha.slice(0,40)}.\n`,false],
    ['pointer only',`# Notes\n\n${GUIDE_BLOCK}\n\nPast app versions, checksums and upgrade notes are in [fribblr/HISTORY.md](fribblr/HISTORY.md).\n`,false]
  ];
  const outsideOf=text=>{const from=text.indexOf(FRIBBLR_START),to=text.indexOf(FRIBBLR_END)+FRIBBLR_END.length;return [text.slice(0,from),text.slice(to)];};
  for(const [name,content,expected] of cases){
    const fixture=await project({'FRIBBLR.md':content});
    try{
      const message=await fixture.init();
      const notices=message.split('\n').filter(line=>line.includes('Moving old history out of FRIBBLR.md'));
      assert.equal(notices.length,expected?1:0,`${name}: ${message}`);
      if(expected)assert.equal(notices[0],TINKA_HISTORY_NOTICE);
      const after=await fixture.read('FRIBBLR.md');
      assert.deepEqual(outsideOf(after),outsideOf(content),`${name}: bytes outside the markers changed`);
      assert(after.includes(GUIDE_BLOCK),name);
    }finally{await fixture.done();}
  }
  // A file with history but no complete marker pair stays silent and untouched.
  const unmatched=await project({'FRIBBLR.md':`# Notes\n\n${FRIBBLR_START}\n${history}`});
  try{
    assert.doesNotMatch(await unmatched.init(),/Moving old history/);
    assert.equal(await unmatched.read('FRIBBLR.md'),`# Notes\n\n${FRIBBLR_START}\n${history}`);
  }finally{await unmatched.done();}
});

// An upstream Tinka 1.4 install, as files: its folder, guide and AGENTS.md block
// (the block is upstream's own text). Kept as a fixture so the rebrand never edits it.
const UPSTREAM=fileURLToPath(new URL('./fixtures/upstream-tinka/',import.meta.url));
const BROKEN_UPSTREAM_MARKER=fileURLToPath(new URL('./fixtures/upstream-tinka-broken-marker.md',import.meta.url));
async function upstreamProject(){
  const fixture=await project({},{initialized:false});
  await cp(UPSTREAM,fixture.root,{recursive:true});
  await mkdir(path.join(fixture.root,'design','boards','sketches'),{recursive:true});
  await writeFile(path.join(fixture.root,'design','boards','sketches','board.json'),'{"schemaVersion":1,"title":"Sketches"}\n');
  return fixture;
}
// Every file of the upstream install except AGENTS.md, with the boards it uses.
async function upstreamFiles(root){
  const files={};
  for(const [name,digest] of Object.entries(await tree(UPSTREAM)))if(name!=='AGENTS.md')files[name]=digest;
  const actual=await tree(root),kept={};
  for(const name of Object.keys(files))kept[name]=actual[name];
  return {expected:files,kept,boards:await tree(path.join(root,'design','boards'))};
}

test('fribblr sits beside an install of upstream Tinka without reading or changing it',async()=>{
  assert.equal(DEFAULT_PORT,INSTALLER_PORT);
  assert.notEqual(DEFAULT_PORT%100,43821%100,'fribblr ports are never on the upstream Tinka port sequence');
  const upstreamAgents=await readFile(path.join(UPSTREAM,'AGENTS.md'),'utf8');
  const beta=await upstreamProject();
  try{
    const before=await upstreamFiles(beta.root);
    assert.deepEqual(before.kept,before.expected);
    const message=await beta.init();
    // design/boards is taken, so fribblr's boards get their own folder.
    assert.match(message,/design\/fribblr-boards\//);
    const pin=JSON.parse(await beta.read('fribblr/project.json'));
    assert.equal(pin.boards,'design/fribblr-boards');assert.equal(pin.repo,'elenaOnline/fribblr');
    const config=JSON.parse(await beta.read('fribblr/local/config.json'));
    assert.equal(config.port,DEFAULT_PORT);assert.equal(config.portMode,'auto');
    assert.equal(config.boardsRoot,path.join(beta.root,'design/fribblr-boards'));
    assert.equal(await beta.read('AGENTS.md'),`${upstreamAgents}\n${BLOCK}\n`);
    assert(await exists(path.join(beta.root,'FRIBBLR.md')));
    const after=await upstreamFiles(beta.root);
    assert.deepEqual(after.kept,before.expected);assert.deepEqual(after.boards,before.boards);
    // Again, with the upstream block rewritten meanwhile: fribblr's block stays, the other is not touched.
    const rewritten=upstreamAgents.replace('where it can be found again','where it can be found again, newer text');
    assert.notEqual(rewritten,upstreamAgents);
    await writeFile(path.join(beta.root,'AGENTS.md'),`${rewritten}\n${BLOCK}\n`);
    await beta.init();
    assert.equal(await beta.read('AGENTS.md'),`${rewritten}\n${BLOCK}\n`);
    // An unmatched upstream marker is not fribblr's to fix; fribblr still manages its own block.
    const broken=await readFile(BROKEN_UPSTREAM_MARKER,'utf8');
    await writeFile(path.join(beta.root,'AGENTS.md'),`${broken}${OLD}\n`);
    assert.match(await beta.instructions(),/^Updated the fribblr section/);
    assert.equal(await beta.read('AGENTS.md'),`${broken}${BLOCK}\n`);
  }finally{await beta.done();}
  // Without anything in design/boards, fribblr uses design/boards.
  const alpha=await project({},{initialized:false});
  try{await alpha.init('--port','47901');assert.equal(JSON.parse(await alpha.read('fribblr/project.json')).boards,'design/boards');const config=JSON.parse(await alpha.read('fribblr/local/config.json'));assert.deepEqual([config.port,config.portMode],[47901,'fixed']);}
  finally{await alpha.done();}
});
