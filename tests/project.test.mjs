import './helpers/offline.mjs';
import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import {mkdtemp,realpath,mkdir,readFile,writeFile,rm,symlink,copyFile,stat} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import {promisify} from 'node:util';
import {pathToFileURL} from 'node:url';
import {test} from 'node:test';
import {buildRelease} from '../scripts/package.mjs';
import {main as installMain} from '../scripts/install.mjs';
import {main as cli} from '../cli.mjs';
import {FRIBBLR_START,FRIBBLR_END} from '../lib/project.mjs';

const exec=promisify(execFile);
const json=async file=>JSON.parse(await readFile(file,'utf8'));

test('a Git checkout restores its unpinned app offline when bundled and keeps board notes at a different path without a skill',async()=>{
  const temporary=await realpath(await mkdtemp(path.join(os.tmpdir(),'tinka-checkout-')));
  const project=path.join(temporary,'original');
  const checkout=path.join(temporary,'new-machine');
  await mkdir(project);
  const release=await buildRelease({outDir:path.join(temporary,'release')});
  const sourceArgs=['--zip',release.appZip,'--checksum',release.appChecksum];
  const config=path.join(project,'fribblr/local/config.json');
  const restoredConfig=path.join(checkout,'fribblr/local/config.json');
  const restoredCli=path.join(checkout,'fribblr/app/cli.mjs');
  try{
    await writeFile(path.join(project,'AGENTS.md'),'# Product rules\n\nKeep this existing guidance.\n');
    await exec(process.execPath,[release.installer,'--project',project,'--label','Portable project',...sourceArgs]);
    assert((await json(config)).port>=45000&&(await json(config)).port<=45999);
    assert((await readFile(path.join(project,'fribblr/.gitignore'),'utf8')).includes('/.app.operation-lock/'));
    const projectManifest=await json(path.join(project,'fribblr/project.json'));
    assert.deepEqual(projectManifest,{schemaVersion:1,projectLabel:'Portable project',boards:'design/boards',repo:'elenaOnline/fribblr'});
    assert.equal('version' in projectManifest,false);
    const firstGuide=await readFile(path.join(project,'AGENTS.md'),'utf8');
    assert(firstGuide.startsWith('# Product rules\n\nKeep this existing guidance.\n'));
    const board=path.join(project,'design/boards/style-guide');
    await exec(process.execPath,[path.join(project,'fribblr/app/cli.mjs'),'board','create','style-guide','--config',config,'--title','Product style guide']);
    const manifest={rounds:[{id:'first',title:'Accepted styles',concepts:[{id:'palette',name:'Palette',path:'palette.html'}]}],revisions:{}};
    await writeFile(path.join(board,'rounds.json'),JSON.stringify(manifest));
    await writeFile(path.join(board,'palette.html'),'<!doctype html><title>Accepted palette</title><h1>Our design</h1>');
    const notes='{"first/palette":{"note":"Accepted project style","star":true,"updatedAt":123}}\n';
    await writeFile(path.join(board,'.state/notes.json'),notes);
    assert((await readFile(path.join(board,'AGENTS.md'),'utf8')).includes('rounds.json'));
    const manifestBefore=await readFile(path.join(project,'fribblr/project.json'),'utf8');
    const setupBefore=await readFile(path.join(project,'fribblr/setup.mjs'));
    assert(setupBefore.toString('utf8').includes('// fribblr:managed-setup'));
    await mkdir(path.join(project,'fribblr/packages'));
    await copyFile(release.appZip,path.join(project,'fribblr/packages',path.basename(release.appZip)));
    await copyFile(release.appChecksum,path.join(project,'fribblr/packages',path.basename(release.appChecksum)));
    await exec('git',['init','--quiet',project]);
    await exec('git',['-C',project,'add','.']);
    const tracked=(await exec('git',['-C',project,'ls-files'])).stdout.trim().split('\n');
    assert(tracked.includes('fribblr/setup.mjs'));
    assert(tracked.includes('design/boards/style-guide/.state/notes.json'));
    assert(!tracked.some(file=>file.startsWith('fribblr/app/')||file.startsWith('fribblr/local/')));
    await exec('git',['-C',project,'-c','user.name=Test','-c','user.email=test@example.invalid','commit','--quiet','-m','Portable project fixture']);
    await exec('git',['clone','--quiet','--no-hardlinks',project,checkout]);
    await assert.rejects(readFile(restoredCli),{code:'ENOENT'});
    await assert.rejects(readFile(restoredConfig),{code:'ENOENT'});
    // Restore offline with only the checked-in helper and bundled local archive.
    await exec(process.execPath,[path.join(checkout,'fribblr/setup.mjs')],{cwd:temporary});
    assert((await json(restoredConfig)).port>=45000&&(await json(restoredConfig)).port<=45999);
    assert.equal((await json(restoredConfig)).boardsRoot,path.join(checkout,'design/boards'));
    assert.equal(await readFile(path.join(checkout,'fribblr/project.json'),'utf8'),manifestBefore);
    assert.deepEqual(await readFile(path.join(checkout,'fribblr/setup.mjs')),setupBefore);
    assert.equal(await readFile(path.join(checkout,'design/boards/style-guide/.state/notes.json'),'utf8'),notes);
    assert.deepEqual(await json(path.join(checkout,'design/boards/style-guide/rounds.json')),manifest);
    assert.equal(await readFile(path.join(checkout,'AGENTS.md'),'utf8'),firstGuide);
    assert.equal((await exec('git',['-C',checkout,'status','--porcelain'])).stdout,'');
    const repeat=await exec(process.execPath,[path.join(checkout,'fribblr/setup.mjs')]);
    assert(repeat.stdout.includes('already installed'));
    await exec(process.execPath,[restoredCli,'start','--config',restoredConfig]);
    const runtime=await json(`${restoredConfig}.pid.json`);
    const health=await (await fetch(`${runtime.url}api/health`)).json();
    assert.equal(health.configPath,restoredConfig);
    assert.equal(health.projectLabel,'Portable project');
    const exposed=await (await fetch(`${runtime.url}api/config`)).json();
    assert.equal(exposed.protocolPath,path.join(checkout,'fribblr/app/docs/PROTOCOL.md'));
    assert.equal(exposed.inboxCommand,'node fribblr/app/cli.mjs inbox --config fribblr/local/config.json','a project instance prints the command relative to the project root');
    const boards=await (await fetch(`${runtime.url}api/boards`)).json();
    assert.equal(boards.boards[0].id,'style-guide');
    assert.equal(await (await fetch(`${runtime.url}api/boards/style-guide/notes`)).text(),notes.trim());
    assert((await (await fetch(`${runtime.url}boards/style-guide/files/palette.html`)).text()).includes('Our design'));
  }finally{
    await exec(process.execPath,[restoredCli,'stop','--config',restoredConfig]).catch(()=>{});
    await rm(temporary,{recursive:true,force:true});
  }
});

test('explicit --version mismatches and external boards fail before installation; legacy project.json pins are ignored and stripped',async()=>{
  const temporary=await realpath(await mkdtemp(path.join(os.tmpdir(),'tinka-project-boundary-')));
  const project=path.join(temporary,'project');
  await mkdir(project);
  const release=await buildRelease({outDir:path.join(temporary,'release')});
  try{
    await cli(['project','init','--project',project]);
    const config=path.join(project,'fribblr/local/config.json');
    await cli(['board','create','existing','--config',config,'--title','Existing']);
    const guide=path.join(project,'design/boards/existing/AGENTS.md');
    await writeFile(guide,'Project-specific board rules.\n');
    await cli(['board','guide','existing','--config',config]);
    assert.equal(await readFile(guide,'utf8'),'Project-specific board rules.\n');
    await rm(guide);
    await cli(['board','guide','existing','--config',config]);
    assert((await readFile(guide,'utf8')).includes('rounds.json'));
    // Explicit --version mismatch against --zip still fails closed before touching fribblr/app.
    await assert.rejects(exec(process.execPath,[path.join(project,'fribblr/setup.mjs'),'--version','99.99.99','--zip',release.appZip,'--checksum',release.appChecksum]),/Archive version does not match/);
    await assert.rejects(readFile(path.join(project,'fribblr/app/package.json')),{code:'ENOENT'});
    // A legacy version key in project.json never blocks setup or acts as a pin; setup strips it cleanly.
    const manifest=path.join(project,'fribblr/project.json');
    const currentManifest=await json(manifest);
    await writeFile(manifest,JSON.stringify({...currentManifest,version:'99.99.99'}));
    await exec(process.execPath,[path.join(project,'fribblr/setup.mjs'),'--zip',release.appZip,'--checksum',release.appChecksum]);
    assert.equal((await json(path.join(project,'fribblr/app/package.json'))).version,release.version);
    assert.equal('version' in await json(manifest),false);
    const other=path.join(temporary,'escape');await mkdir(other);
    await assert.rejects(cli(['project','init','--project',other,'--boards','../outside']),/relative path inside/);
    await symlink(path.join(temporary,'project'),path.join(other,'linked'));
    await assert.rejects(cli(['project','init','--project',other,'--boards','linked/boards']),/inside this checkout/);
  }finally{await rm(temporary,{recursive:true,force:true});}
});

test('legacy 1.11 project.json, frozen 0.2.0 setup.mjs, customized FRIBBLR.md and setup.mjs online latest discovery self-heal cleanly',async()=>{
  const temporary=await realpath(await mkdtemp(path.join(os.tmpdir(),'tinka-project-heal-')));
  const project=path.join(temporary,'legacy');
  const release=await buildRelease({outDir:path.join(temporary,'release')});
  const appCli=path.join(project,'fribblr/app/cli.mjs');
  const configPath=path.join(project,'fribblr/local/config.json');
  try{
    await mkdir(path.join(project,'fribblr'),{recursive:true});
    await writeFile(path.join(project,'fribblr/project.json'),`${JSON.stringify({schemaVersion:1,version:'1.11.0',projectLabel:'Legacy Studio',boards:'design/boards',repo:'elenaOnline/fribblr'},null,2)}\n`);
    // Simulate frozen 0.2.0-era stock setup.mjs (no // fribblr:managed-setup comment).
    const frozenStock=`#!/usr/bin/env node\nconst DEFAULT_REPO = 'elenaOnline/fribblr';\nfunction readSafeZip() {}\nexport async function installArchive() {}\n`;
    await writeFile(path.join(project,'fribblr/setup.mjs'),frozenStock,{mode:0o644});
    // The guide fribblr 1.4 wrote, with a section of the project's own before the stock ones.
    const stockGuide=await readFile(new URL('./fixtures/fribblr-1.4/FRIBBLR.md',import.meta.url),'utf8');
    const customGuide=stockGuide.replace('## Start','## Studio workflow\n\nKeep all custom review conventions intact.\n\n## Start');
    await writeFile(path.join(project,'FRIBBLR.md'),customGuide);

    // Online latest discovery via the releases/latest redirect -> direct GitHub asset URLs with User-Agent: fribblr-updater.
    const zipBytes=await readFile(release.appZip);
    const checksumText=await readFile(release.appChecksum,'utf8');
    const originalFetch=globalThis.fetch;
    const seenHeaders=[];
    globalThis.fetch=async(input,options={})=>{
      const url=String(input);
      if(url.startsWith('http://127.0.0.1:'))return originalFetch(input,options);
      seenHeaders.push({url,ua:options.headers?.['User-Agent']||options.headers?.['user-agent']});
      if(url==='https://github.com/elenaOnline/fribblr/releases/latest')return new Response(null,{status:302,headers:{location:`https://github.com/elenaOnline/fribblr/releases/tag/v${release.version}`}});
      if(url===`https://github.com/elenaOnline/fribblr/releases/download/v${release.version}/fribblr-v${release.version}.zip`)return new Response(zipBytes);
      if(url===`https://github.com/elenaOnline/fribblr/releases/download/v${release.version}/fribblr-v${release.version}.zip.sha256`)return new Response(checksumText);
      throw new Error(`Unexpected URL: ${url}`);
    };
    try{
      // The published standalone installer; the same file inside a checkout installs that checkout instead.
      const standalone=path.join(temporary,'fribblr-install.mjs');await copyFile(new URL('../scripts/install.mjs',import.meta.url),standalone);
      const {main:installMain}=await import(pathToFileURL(standalone).href);
      const installedMsg=await installMain(['--project',project]);
      assert.match(installedMsg,/Installed fribblr/);
      assert(seenHeaders.length>=3&&seenHeaders.every(entry=>entry.ua==='fribblr-updater'));
      // Running again when already at latest (or newer than published) heals metadata without re-downloading or downgrading.
      seenHeaders.length=0;
      const alreadyMsg=await installMain(['--project',project]);
      assert.match(alreadyMsg,/already on the latest version/);
      assert.equal(seenHeaders.length,1);
    }finally{
      globalThis.fetch=originalFetch;
    }

    // FRIBBLR_UPDATE_FEED also resolves latest offline in setup.mjs / fribblr-install.mjs without hitting the network.
    const feedCheck=(await exec(process.execPath,[path.join(project,'fribblr/setup.mjs')],{env:{...process.env,FRIBBLR_UPDATE_FEED:path.dirname(release.appZip)}})).stdout;
    assert.match(feedCheck,/already on the latest version/);

    // Verify self-healed artifacts.
    assert.deepEqual(await json(path.join(project,'fribblr/project.json')),{schemaVersion:1,projectLabel:'Legacy Studio',boards:'design/boards',repo:'elenaOnline/fribblr'});
    const refreshedSetup=await readFile(path.join(project,'fribblr/setup.mjs'),'utf8');
    assert(refreshedSetup.includes('// fribblr:managed-setup'));
    assert((await stat(path.join(project,'fribblr/setup.mjs'))).mode&0o111);
    const healedGuide=await readFile(path.join(project,'FRIBBLR.md'),'utf8');
    assert(healedGuide.includes('## Studio workflow\n\nKeep all custom review conventions intact.'));
    assert(healedGuide.includes(FRIBBLR_START)&&healedGuide.includes(FRIBBLR_END));
    assert(!healedGuide.includes('version pinned in')&&!healedGuide.includes('## Install, update and restore'));

    // Truly custom foreign setup.mjs is never clobbered.
    const customSetup='#!/usr/bin/env node\nconsole.log("custom corporate wrapper");\n';
    await writeFile(path.join(project,'fribblr/setup.mjs'),customSetup);
    await cli(['project','init','--project',project]);
    assert.equal(await readFile(path.join(project,'fribblr/setup.mjs'),'utf8'),customSetup);
    await writeFile(path.join(project,'fribblr/setup.mjs'),refreshedSetup,{mode:0o755});

    // Simulate a <= 1.11 parent updater re-writing version into project.json right after spawning 1.12 start:
    // serve's post-ready async refresh strips it automatically!
    await exec(process.execPath,[appCli,'start','--config',configPath],{env:{...process.env,TINKA_SKIP_UPDATE:'1'}});
    await exec(process.execPath,[appCli,'stop','--config',configPath]);
    await writeFile(path.join(project,'fribblr/project.json'),JSON.stringify({schemaVersion:1,version:'1.11.0',projectLabel:'Legacy Studio',boards:'design/boards',repo:'elenaOnline/fribblr'}));
    await exec(process.execPath,[appCli,'start','--config',configPath],{env:{...process.env,TINKA_SKIP_UPDATE:'1'}});
    await new Promise(resolve=>setTimeout(resolve,500));
    assert.equal('version' in await json(path.join(project,'fribblr/project.json')),false);
    assert.equal(createHash('sha256').update(await readFile(path.join(project,'fribblr/setup.mjs'))).digest('hex'),createHash('sha256').update(await readFile(release.installer)).digest('hex'));
  }finally{
    await exec(process.execPath,[appCli,'stop','--config',configPath]).catch(()=>{});
    await rm(temporary,{recursive:true,force:true});
  }
});
