import {mkdir,readFile,writeFile,appendFile,realpath,rename,rm,lstat} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {randomUUID} from 'node:crypto';
import {loadConfig} from './config.mjs';
import {isInside} from './paths.mjs';
import {DEFAULT_REPO,defaultProjectBoards} from '../scripts/install.mjs';

const appRoot=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
async function readOptional(file){try{return await readFile(file,'utf8');}catch(error){if(error.code==='ENOENT')return null;throw error;}}
async function readOptionalBytes(file){try{return await readFile(file);}catch(error){if(error.code==='ENOENT')return null;throw error;}}
async function createOnly(file,content){try{await writeFile(file,content,{flag:'wx'});return true;}catch(error){if(error.code==='EEXIST')return false;throw error;}}
async function canonicalFuturePath(input){
  const absolute=path.resolve(input);
  try{return await realpath(absolute);}catch(error){if(error.code!=='ENOENT')throw error;const parent=path.dirname(absolute);if(parent===absolute)throw error;return path.join(await canonicalFuturePath(parent),path.basename(absolute));}
}
async function resolveProjectBoards(root,directory,boards){
  if(typeof boards!=='string'||!boards.trim()||boards.includes('\0')||boards.includes('\\')||/^[A-Za-z]:/.test(boards)||path.isAbsolute(boards)||boards.split('/').includes('..')){
    throw new Error('Project boards must use a relative path inside the project, outside fribblr/. Use init --config for external boards.');
  }
  const boardsLexical=path.resolve(root,boards);
  if(boardsLexical===root||!isInside(root,boardsLexical)||isInside(directory,boardsLexical)||isInside(boardsLexical,directory)){
    throw new Error('Project boards must use a relative path inside the project, outside fribblr/. Use init --config for external boards.');
  }
  let cursor=root;
  for(const segment of path.relative(root,boardsLexical).split(path.sep)){
    const next=path.join(cursor,segment);
    const info=await statOptional(next);
    if(!info){cursor=next;continue;}
    if(info.isSymbolicLink()){
      const target=await realpath(next).catch(()=>null);
      if(!target||target===root||!isInside(root,target)||isInside(directory,target)||isInside(target,directory)){
        throw new Error('Project boards must remain inside this checkout, outside fribblr/.');
      }
      cursor=target;
    }else if(!info.isDirectory()){
      throw new Error('Project boards path must be a directory.');
    }else{
      const actual=await realpath(next);
      if(actual===root||!isInside(root,actual)||isInside(directory,actual)||isInside(actual,directory)){
        throw new Error('Project boards must remain inside this checkout, outside fribblr/.');
      }
      cursor=actual;
    }
  }
  return cursor;
}
async function statOptional(file){try{return await lstat(file);}catch(error){if(error.code==='ENOENT'||error.code==='ENOTDIR')return null;throw error;}}

async function atomicWrite(file,content,{mode}={}){
  const temporary=`${file}.${randomUUID()}.tmp`;
  try{
    await writeFile(temporary,content,{flag:'wx',...(mode!==undefined?{mode}:{})});
    await rename(temporary,file);
  }finally{await rm(temporary,{force:true});}
}

// The fribblr-managed block in the project-root AGENTS.md, which Codex, Claude Code
// and other agents read. fribblr never writes any other instruction file besides
// AGENTS.md and FRIBBLR.md. Setup, installs, updates and portable starts replace
// everything between the markers; bytes outside them are never changed. A project
// may also hold upstream Tinka, whose own block sits between <!-- tinka:start ... -->
// and <!-- tinka:end -->: fribblr never reads, moves or replaces that block, its
// tinka/ folder or TINKA.md.
export const FRIBBLR_START='<!-- fribblr:start - managed by fribblr; changes between these markers are replaced -->';
export const FRIBBLR_END='<!-- fribblr:end -->';
// Read by every agent before anything else: when to open a board, and the link rule.
// Marked blocks are replaced whole, so no earlier text needs to be listed.
export const FRIBBLR_SECTION=`## fribblr

This project has fribblr boards. Use them without being asked:
- **Thinking together** (a brainstorm, a plan, a choice, "help me think"): once there are two or three
  ideas worth keeping, open a board and keep it true as you talk: one big sentence, one picture you
  make, three points at most. First read "Thinking together on a board" in \`fribblr/app/docs/QUICKREF.md\`.
- **Anything to look at** (designs, mockups, images, diagrams, prototypes, screenshots for review): add
  it to a board as well as showing it the usual way. \`fribblr/app/docs/KINDS.md\` says where.

Never make a wall of sticky notes. Say less, bigger, with a picture.

Whenever you mention something on a board, in any message, old or new, yours or a helper's, give its own
fribblr link. Show pictures in the chat with their links, never a file path or image link instead. Helpers
hand back links; pass them on. Not on a board yet? Add it, or say so. Links open only on this computer:
if the user may be away, send the picture and say that.
If this file also has a section for another board app, each app has its own boards: use the one the user
names, and ask when it is unclear.
Read [FRIBBLR.md](FRIBBLR.md) for where the boards are, how to add work, find a link, and install or update fribblr.

When returning to boards, run this project's \`start\` command from FRIBBLR.md, even if a saved URL answers.
If \`node\` fails or prints nothing, use the full path of a v22+ one:
\`find ~/.nvm /opt/homebrew/bin /usr/local/bin -path '*bin/node'\`. Start says when it has
checked its address: always give the person the one it prints. Never stop or change another instance.`;
export const fribblrBlock=(eol='\n')=>[FRIBBLR_START,FRIBBLR_SECTION,FRIBBLR_END].join('\n').replaceAll('\n',eol);

export function tinkaGuideIntro(boards){
  return `# fribblr in this project

fribblr is this project's local board app. Its boards are in \`${boards}\`. Their
manifests, experiments, assets, handoffs and disk notes are durable project
material. Keep them in version control, including each board's
\`.state/notes.json\`. Check your project's ignore rules. The boards can be read
and edited without running fribblr.`;
}

export function tinkaGuideSection(boards){
  return `## Install or update fribblr

When \`fribblr/app/\` is already present, start fribblr directly, with Node.js 22 or
newer. When \`fribblr/local/\` is absent (in a new project made from a template, for
example), the first run creates \`fribblr/local/config.json\` and \`${boards}/\` from
[fribblr/project.json](fribblr/project.json):

\`\`\`sh
node fribblr/app/cli.mjs start --config fribblr/local/config.json
\`\`\`

If \`node\` fails or prints nothing, use the full path of a v22+ one:
\`find ~/.nvm /opt/homebrew/bin /usr/local/bin -path '*bin/node'\`.

To install fribblr when \`fribblr/app/\` is absent (in a fresh Git clone, for example),
or to update it, look at \`fribblr/project.json\`. When it has \`"source": "checkout"\`,
the app was installed from a checkout of the fribblr repository. Bring that checkout
up to date and run its installer with this project's absolute path:

\`\`\`sh
git clone https://github.com/${DEFAULT_REPO}.git ~/fribblr   # once per computer; later: git -C ~/fribblr pull
node ~/fribblr/scripts/install.mjs --project /absolute/path/to/project
\`\`\`

It replaces \`fribblr/app/\`, keeps the boards, notes, port and config, and starts
fribblr. When the app is present,
\`node fribblr/app/cli.mjs update --config fribblr/local/config.json\` prints the exact
command, with the checkout this copy came from. Such a copy never checks for releases.

Otherwise the app came from a fribblr release: \`node fribblr/setup.mjs\` installs or
updates it to the latest release, verifies its archive checksum, and prepares this
machine's local config from \`fribblr/project.json\`; then start it. For a local
candidate build, pass \`--zip PATH --checksum PATH\`.

\`fribblr/app/\` and \`fribblr/local/\` are not committed to Git. When \`fribblr/app/\` is
absent on a new project with empty boards, that is normal and nothing was lost:
tell the user you are installing fribblr, not that it is missing. Say you are
restoring it only when the project clearly used fribblr before: its boards already
hold work (after cloning to another machine, say), or its app folder was removed.

## Open or return to this project's boards

From this project root, run this every time, even if an old URL still answers:

\`\`\`sh
node fribblr/app/cli.mjs start --config fribblr/local/config.json
\`\`\`

When \`fribblr/app/\` is already present without \`fribblr/local/\`, first run creates
\`fribblr/local/config.json\` and \`${boards}/\` automatically from \`fribblr/project.json\`.
Use the actual URL printed by start; when fribblr is already running, start prints it
again and changes nothing. A saved URL or port is not project identity:
another project may use it after this instance stops. When start says the address is
checked, no further check is needed; otherwise check that \`URL/api/health\` matches
this machine's canonical config path, boards root
and project label. Start reuses only this config's verified owned instance.
If it reports that the remembered port was occupied and selects a new URL, tell the
user the port changed, explain that something was using the old one, and share the
new URL. The chosen port is saved for next time. Never stop or reconfigure another
instance to free a port; a fixed-port collision needs a deliberate config choice.
Stop this one with \`node fribblr/app/cli.mjs stop --config fribblr/local/config.json\`.

If a fribblr command says it runs inside a sandbox, or that a sandbox refused something,
run the command it names outside the sandbox: ask for permission with the plain
question it gives, or ask the person to run it in their own terminal. Never answer with
a foreground \`serve\` in the sandbox; it stops when your command or turn ends.

Always give the person the address start printed, with any returned \`linkPath\` added.
If you could not check it from inside the sandbox, say so; never leave it out.
If fribblr still runs inside the sandbox, say that the address can stop working, and
give the command too.

Before working on boards, read the installed app's
[quick reference](fribblr/app/docs/QUICKREF.md); it covers starting fribblr, boards,
items, status, previews, drawing tools, pictures and comments. Open the
[agent guide](fribblr/app/docs/AGENT.md) or [protocol](fribblr/app/docs/PROTOCOL.md)
only for the tasks its last section names, and a board's \`AGENTS.md\` only if it
has one. This project's boards are in \`${boards}/\`; resource-root paths are
relative to \`${boards}/.tinka\`.
If \`fribblr/app/\` is not installed here yet, install it as above, or use the board's
portable instructions.
Preserve earlier rounds, stable IDs, assets and notes. Record actual project
requirements, such as which board is the accepted style guide, in project guidance.

### Items vs. fribblr tools

Real work (images, HTML prototypes, PDFs, videos, long docs, links) is an item:
\`item.create\`. Short words go straight on the board. To think something through with
the user, follow "Thinking together on a board" in the quick reference. To add to a
board, [KINDS.md](fribblr/app/docs/KINDS.md) says where things go.

## Give the link

Whenever you mention something that is on a board, give its fribblr link: the \`link\`
from the call that made it, or
\`node fribblr/app/cli.mjs link FILE_OR_TITLE --config fribblr/local/config.json\`.
It opens the work full size, and leaving it lands on its place on the board. For a
board, or words drawn on one, give the board's link. In chat, write the link under the
picture: \`[Pricing A](link)\`. When you brief a helper, ask for the fribblr link of
everything it makes or changes. If the user may be on another device, send the picture
and say the link opens on this computer:

\`\`\`sh
node fribblr/app/cli.mjs item shot ITEM_ID --config fribblr/local/config.json --out /absolute/shot.png
node fribblr/app/cli.mjs board overview BOARD_ID --config fribblr/local/config.json --out /absolute/board.png
\`\`\`

\`item shot\` saves one item's own content (\`--width 390\` for a phone-sized page);
\`board overview\` saves a whole board. Both print the link first; they need fribblr
running and a Chrome-family browser on this computer (the installed
[install guide](fribblr/app/docs/INSTALL.md) says where fribblr looks for one).
If a tool returns \`linkPath\` and \`startCommand\` without a full \`link\`, the change
was saved but the server could not be verified. Run that command, verify the actual
URL it prints as above, then append the relative \`linkPath\` (or each \`linkPaths\`
entry). Share that verified full link; do not substitute an old saved URL.

## Comments for you

People leave comments for you on the boards. When the user mentions notes,
comments, feedback or a review, or pastes a "Send to agent" line, run:

\`\`\`sh
node fribblr/app/cli.mjs inbox --config fribblr/local/config.json
\`\`\`

Work each thread: read it, use its \`refs\` to find what it points at, make the change,
then reply with what changed and mark it addressed (or ask a question). Never resolve
a person's comment; they resolve it. The quick reference has the exact calls.
Before finishing any fribblr task, check the inbox once. For live
pickup, run \`inbox --watch\` in the background: it returns when a comment arrives.

## What travels with Git

Commit \`FRIBBLR.md\`, the project's \`AGENTS.md\` fribblr section, \`fribblr/project.json\`,
\`fribblr/setup.mjs\`, \`fribblr/.gitignore\`, and all of \`${boards}/\`, including disk
notes. Browser-only view preferences are local. \`fribblr/app/\` and \`fribblr/local/\`
are ignored: they hold the replaceable app, this computer's config, logs and process state.
A dot folder is not automatically ignored by Git; verify the actual staged files.

Run the normal start command whenever returning to boards, including when the server
is already running. A fribblr installed from a checkout stays as it is until you
install again. One installed from a release checks once a day for newer releases and
returns the verified URL. Default \`notify\` announces each new release once in the UI and CLI.
To update such a copy at any time, run
\`node fribblr/app/cli.mjs update --config fribblr/local/config.json\` (or
\`node fribblr/setup.mjs\`), \`update later\` (24h), \`update check\`, \`update status\`, or
\`update policy notify|auto|off\` with the same config. Choose \`auto\` only with the
owner's explicit consent; it installs compatible same-major releases before a
stopped start and pauses for major updates. Preferences stay in ignored
\`fribblr/local/updates.json\`.

Do not copy version numbers or checksums into this file:
\`fribblr/app/INSTALLATION.json\` records the local installation.`;
}

export const tinkaGuideBlock=(boards,eol='\n')=>[FRIBBLR_START,tinkaGuideSection(boards),FRIBBLR_END].join('\n').replaceAll('\n',eol);

// Exact verbatim ## sections of the FRIBBLR.md that fribblr 1.4 wrote once and never
// refreshed (three texts of "Work on the boards", 2026-11-26). Custom sections are never
// edited or regex-matched; only exact stock sections are replaced.
function historicalGuideSections(boards){
  return new Set([
`## Start

With Node.js 22 or newer, run from the project root:

\`\`\`sh
node fribblr/app/cli.mjs start --config fribblr/local/config.json
\`\`\`

It prints this project's URL. Run it whenever you return to the boards, also when
fribblr is already running: it then prints the URL again and changes nothing.
Stop it with \`node fribblr/app/cli.mjs stop --config fribblr/local/config.json\`.`,
`## Work on the boards

Before editing boards, read their \`AGENTS.md\` and the installed app's
[agent guide](fribblr/app/docs/AGENT.md) and [protocol](fribblr/app/docs/PROTOCOL.md).
The agent guide explains how to create boards, add items and show visual work at a
useful size, including how to show representative work from a nested board on its
parent. Preserve earlier rounds, stable IDs, assets and notes. Record actual
project requirements, such as which board is the accepted style guide, in project
guidance.`,
`## Share what you add or change

Give the user the fribblr link to exactly what you added or changed. Tool results
that change a board carry it as \`link\`; it opens that item on its board, so the
user can review and decide fast. Board links open only on this computer, so when
the user may be away (on a phone, say) or just needs to see the work, also send a
picture with the link:

\`\`\`sh
node fribblr/app/cli.mjs item shot ITEM_ID --config fribblr/local/config.json --out /absolute/shot.png
node fribblr/app/cli.mjs board overview BOARD_ID --config fribblr/local/config.json --out /absolute/board.png
\`\`\`

\`item shot\` saves one item's own content (\`--width 390\` for a phone-sized page) and
prints its link; \`board overview\` saves a whole board. Both need fribblr running and
a Chrome-family browser on this computer; the installed
[install guide](fribblr/app/docs/INSTALL.md) says where fribblr looks for one.`,
`## Comments for you

People leave comments for you on the boards. When the user mentions notes,
comments, feedback or a review, or pastes a "Send to agent" line, run:

\`\`\`sh
node fribblr/app/cli.mjs inbox --config fribblr/local/config.json
\`\`\`

Work each thread: read it, use its \`refs\` to find what it points at, make the change,
then reply with what changed and mark it addressed (or ask a question). Never resolve
a person's comment; they resolve it. The agent guide's "Working your comment inbox"
has the exact calls. Before finishing any fribblr task, check the inbox once. For live
pickup, run \`inbox --watch\` in the background: it returns when a comment arrives.`,
`## What travels with Git

Commit \`FRIBBLR.md\`, the project's \`AGENTS.md\` fribblr section, \`fribblr/project.json\`,
\`fribblr/setup.mjs\`, \`fribblr/.gitignore\`, and all of \`${boards}/\`, including disk
notes. Browser-only view preferences are local. \`fribblr/app/\` and \`fribblr/local/\`
are ignored: they hold the replaceable app, this computer's config, logs and process
state. A dot folder is not automatically ignored by Git; verify the actual staged files.`,
`## Install, update and restore

\`node fribblr/app/cli.mjs update status --config fribblr/local/config.json\` says how
this copy was installed and how to update it.

When \`fribblr/project.json\` has \`"source": "checkout"\`, the app was installed from a
fribblr checkout. Update it by running the same install again from that checkout
(\`update status\` prints the exact command); it replaces \`fribblr/app/\`, keeps the
boards, notes and config, and restarts fribblr if it was running. On another
computer, install it the same way from a checkout there.

Otherwise the app came from a fribblr release. Restore it on a new computer with
\`node fribblr/setup.mjs\`, then start it. Setup installs the version pinned in
\`fribblr/project.json\` and verifies its checksum. Upgrade deliberately with
\`node fribblr/setup.mjs --version X.Y\`, then review and commit the changed pin.
When fribblr reports a major update, tell the user and ask before installing; only
after they agree, run the \`update now --major\` command the notice gives.
Do not copy version numbers or checksums into this file: \`fribblr/project.json\`
is the record.`,
`## Work on the boards

Before editing boards, read their \`AGENTS.md\` and the installed app's
[agent guide](fribblr/app/docs/AGENT.md) and [protocol](fribblr/app/docs/PROTOCOL.md).
The agent guide explains how to create boards, add items and show visual work at a
useful size, including how to show representative work from a nested board on its
parent. In a new project the boards folder starts empty: create the first board
with \`node fribblr/app/cli.mjs tools call board.create --config fribblr/local/config.json\`.
Files you show on a board live in a project folder registered as a resource root;
its \`path\` is relative to the boards' metadata folder \`${boards}/.tinka\`, so a
project folder \`design/mockups\` is \`${path.posix.relative(`${boards}/.tinka`,'design/mockups')}\`. Preserve earlier rounds, stable IDs, assets and notes. Record actual
project requirements, such as which board is the accepted style guide, in project
guidance.`,
`## Work on the boards

Before editing boards, read the installed app's
[agent guide](fribblr/app/docs/AGENT.md) and [protocol](fribblr/app/docs/PROTOCOL.md),
and a board folder's own \`AGENTS.md\` where one exists.
The agent guide explains how to create boards, add items and show visual work at a
useful size, including how to show representative work from a nested board on its
parent. In a new project the boards folder starts empty: create the first board
with
\`node fribblr/app/cli.mjs tools call board.create --config fribblr/local/config.json --json '{"id":"first-ideas","title":"First ideas"}'\`.
Files you show on a board live in a project folder registered as a resource root;
its \`path\` is relative to the boards' metadata folder \`${boards}/.tinka\`, so a
project folder \`design/mockups\` is \`${path.posix.relative(`${boards}/.tinka`,'design/mockups')}\`. Preserve earlier rounds, stable IDs, assets and notes. Record actual
project requirements, such as which board is the accepted style guide, in project
guidance.`,
  ]);
}
function splitMarkdownSections(text){
  const lines=text.split('\n');
  const sections=[];
  let current=[],fence=null;
  for(const line of lines){
    const fenceMatch=/^(`{3,}|~{3,})/.exec(line);
    if(fenceMatch){
      if(!fence)fence=fenceMatch[1][0].repeat(fenceMatch[1].length);
      else if(line.startsWith(fence[0].repeat(fence.length))&&line.trim()===line.match(/^[`~]+/)[0])fence=null;
    }else if(!fence&&/^## [^\n]/.test(line)){
      sections.push(current.join('\n'));
      current=[line];
      continue;
    }
    current.push(line);
  }
  sections.push(current.join('\n'));
  return sections;
}

const START_LINE=/^<!-- fribblr:start\b[^\r\n]*/m,END_LINE=/^<!-- fribblr:end -->[ \t]*(?=\r?\n|$)/m;
// Adds or replaces the managed block, preserving every byte outside it.
// With write:false it only reports what it would do.
async function applySection(file,{write=true}={}){
  const bytes=await readOptionalBytes(file);
  const save=async content=>{if(write)await atomicWrite(file,content);};
  if(bytes===null||!bytes.length){await save(`${fribblrBlock()}\n`);return 'added';}
  const text=bytes.toString('latin1'); // one character per byte keeps offsets exact
  const start=START_LINE.exec(text);
  if(start){
    const end=END_LINE.exec(text.slice(start.index));
    if(!end)return 'unmatched';
    const from=start.index,to=start.index+end.index+end[0].length;
    const block=Buffer.from(fribblrBlock(text[from+start[0].length]==='\r'?'\r\n':'\n'));
    if(bytes.subarray(from,to).equals(block))return 'current';
    await save(Buffer.concat([bytes.subarray(0,from),block,bytes.subarray(to)]));
    return 'updated';
  }
  if(END_LINE.test(text))return 'unmatched';
  const eol=text.includes('\r\n')?'\r\n':'\n';
  const ending=bytes.at(-1)===10?'':eol;
  await save(Buffer.concat([bytes,Buffer.from(`${ending}${eol}${fribblrBlock(eol)}${eol}`)]));
  return 'added';
}

export async function applyTinkaGuide(file,boards,{write=true}={}){
  const bytes=await readOptionalBytes(file);
  const save=async content=>{if(write)await atomicWrite(file,content);};
  if(bytes===null||!bytes.length){
    await save(`${tinkaGuideIntro(boards)}\n\n${tinkaGuideBlock(boards)}\n`);
    return 'added';
  }
  const raw=bytes.toString('latin1');
  const start=START_LINE.exec(raw);
  if(start){
    const end=END_LINE.exec(raw.slice(start.index));
    if(!end)return 'unmatched';
    const from=start.index,to=start.index+end.index+end[0].length;
    const block=Buffer.from(tinkaGuideBlock(boards,raw[from+start[0].length]==='\r'?'\r\n':'\n'));
    if(bytes.subarray(from,to).equals(block))return 'current';
    await save(Buffer.concat([bytes.subarray(0,from),block,bytes.subarray(to)]));
    return 'updated';
  }
  if(END_LINE.test(raw))return 'unmatched';
  const eol=raw.includes('\r\n')?'\r\n':'\n';
  const utf8=bytes.toString('utf8').replaceAll('\r\n','\n');
  const [preamble,...sections]=splitMarkdownSections(utf8);
  const known=historicalGuideSections(boards);
  const kept=[];
  let inserted=false,removed=0;
  for(const section of sections){
    if(known.has(section.trim())){
      removed++;
      if(!inserted){kept.push(`${tinkaGuideBlock(boards,'\n')}\n`);inserted=true;}
    }else kept.push(section);
  }
  if(removed>0){
    const pieces=[];
    if(preamble.trim())pieces.push(preamble.replace(/\n+$/,''));
    for(const part of kept)if(part.trim())pieces.push(part.replace(/\n+$/,''));
    const next=`${pieces.join('\n\n')}\n`.replaceAll('\n',eol);
    await save(Buffer.from(next,'utf8'));
    return 'updated';
  }
  const ending=bytes.at(-1)===10?'':eol;
  await save(Buffer.concat([bytes,Buffer.from(`${ending}${eol}${tinkaGuideBlock(boards,eol)}${eol}`,'utf8')]));
  return 'added';
}

export function isManagedSetupScript(bytes){
  if(bytes===null)return true;
  const text=bytes.toString('utf8');
  return text.includes('// fribblr:managed-setup')||(text.includes("DEFAULT_REPO = 'elenaOnline/fribblr'")&&text.includes('readSafeZip')&&text.includes('installArchive'));
}

export async function refreshSetupScript(directory,{write=true}={}){
  const setupPath=path.join(directory,'setup.mjs');
  const details=await statOptional(setupPath);
  if(details&&(details.isSymbolicLink()||!details.isFile()))throw new Error('fribblr/setup.mjs must be a regular file.');
  const existing=details?await readFile(setupPath):null;
  if(!isManagedSetupScript(existing))return {outcome:'custom',notice:'Preserved custom fribblr/setup.mjs.'};
  const target=await readFile(path.join(appRoot,'scripts/install.mjs'));
  const executable=Boolean(details&&details.mode&0o111);
  if(existing&&existing.equals(target)&&executable)return {outcome:'current',notice:''};
  if(write)await atomicWrite(setupPath,target,{mode:0o755});
  return {outcome:existing?'updated':'added',notice:''};
}

const IGNORE_RULES=['/app/','/local/','/.app.backup-*/','/.app.stage-*/','/.app.operation-lock/','/.app.operation-lock.recovery/'];
async function refreshGitignore(directory,{write=true}={}){
  const ignoreFile=path.join(directory,'.gitignore');
  const ignores=await readOptional(ignoreFile)||'';
  const missing=IGNORE_RULES.filter(rule=>!ignores.split(/\r?\n/).includes(rule));
  if(missing.length&&write)await appendFile(ignoreFile,`${ignores&&!ignores.endsWith('\n')?'\n':''}${missing.join('\n')}\n`);
}

const NOTICES={
  added:'Added the fribblr section to AGENTS.md.',
  updated:'Updated the fribblr section in AGENTS.md.',
  unmatched:'AGENTS.md has an unmatched fribblr marker; left unchanged. Fix or remove it so fribblr can manage its section.'
};
const GUIDE_NOTICES={
  unmatched:'FRIBBLR.md has an unmatched fribblr marker; left unchanged. Fix or remove it so fribblr can manage its section.'
};

// App history an agent wrote into FRIBBLR.md: a 64-character SHA-256 or a release
// package name such as fribblr-v1.2.0.zip. A pointer to fribblr/HISTORY.md or a
// bare fribblr/packages/ mention does not count.
const HISTORY_EVIDENCE=/(?<![0-9A-Fa-f])[0-9A-Fa-f]{64}(?![0-9A-Fa-f])|fribblr-v\d+\.\d+\.\d+[\w.-]*\.zip/;
export const TINKA_HISTORY_NOTICE='FRIBBLR.md has old app history (checksums or package names) outside the fribblr markers; fribblr leaves it unchanged. To move it out, follow "Moving old history out of FRIBBLR.md" in fribblr/app/docs/AGENT.md.';
// Read-only: names such history outside a complete marker pair, else ''.
export async function tinkaHistoryNotice(root){
  const bytes=await readOptionalBytes(path.join(root,'FRIBBLR.md')).catch(()=>null);
  if(!bytes?.length)return '';
  const text=bytes.toString('utf8');
  const start=START_LINE.exec(text);
  const end=start&&END_LINE.exec(text.slice(start.index));
  if(!end)return '';
  const outside=`${text.slice(0,start.index)}\n${text.slice(start.index+end.index+end[0].length)}`;
  return HISTORY_EVIDENCE.test(outside)?TINKA_HISTORY_NOTICE:'';
}

// Claude Code skips AGENTS.md when the project has a CLAUDE.md that does not
// import it. Read-only: fribblr never edits those files. '' when all is well.
const CLAUDE_FILES=['CLAUDE.md','.claude/CLAUDE.md','CLAUDE.local.md'];
export async function claudeNotice(root){
  root=await realpath(root);
  const agents=await realpath(path.join(root,'AGENTS.md')).catch(()=>null);
  if(!agents)return '';
  const seen=new Set();
  const reaches=async(file,depth=0)=>{
    const real=await realpath(file).catch(()=>null);
    if(real===agents)return true;
    if(!real||depth>4||seen.has(real)||!isInside(root,real))return false;
    seen.add(real);
    const text=(await readFile(real,'utf8').catch(()=>'')).replace(/^(```|~~~)[\s\S]*?^\1/gm,'').replace(/`[^`\n]*`/g,'');
    for(const [,name] of text.matchAll(/(?:^|\s)@([^\s@]+)/g))if(await reaches(path.resolve(path.dirname(real),name),depth+1))return true;
    return false;
  };
  const present=[];
  for(const name of CLAUDE_FILES)if(await statOptional(path.join(root,name)).catch(()=>null))present.push(name);
  for(const name of present)if(await reaches(path.join(root,name)))return '';
  if(!present.length)return '';
  const [name]=present;
  return `Claude Code can't see this project's fribblr instructions, because ${name} doesn't include AGENTS.md. To fix it, add this line to ${name}: \`${name.startsWith('.claude/')?'@../AGENTS.md':'@AGENTS.md'}\``;
}

// Refreshes the project-root AGENTS.md block. Returns its outcome and notice.
export async function refreshProjectInstructions(root,{write=true}={}){
  const outcome=await applySection(path.join(root,'AGENTS.md'),{write});
  return {outcome,notice:NOTICES[outcome]||''};
}

// An app installed from a checkout says so in its receipt, and project.json repeats it
// for a clone that has no app yet: it has no release to install from. Without a
// receipt (no app, or an app copied by hand) the project keeps what it says.
async function sourceField(directory,previous){
  const receipt=await readOptional(path.join(directory,'app/INSTALLATION.json')).then(text=>text&&JSON.parse(text)).catch(()=>null);
  return (receipt?receipt.source?.kind:previous?.source)==='checkout'?{source:'checkout'}:{};
}

// Atomically strips any legacy version pin from fribblr/project.json and refreshes
// fribblr/setup.mjs, fribblr/.gitignore, FRIBBLR.md markers, and AGENTS.md markers.
export async function refreshProjectArtifacts(projectRoot,{write=true}={}){
  const root=await realpath(path.resolve(projectRoot));
  const directory=path.join(root,'fribblr');
  const dirStat=await statOptional(directory);
  if(!dirStat||dirStat.isSymbolicLink()||!dirStat.isDirectory()||await realpath(directory)!==directory)return {outcome:'none',notice:''};
  const manifestPath=path.join(directory,'project.json');
  const previousText=await readOptional(manifestPath);
  if(previousText===null)return {outcome:'none',notice:''};
  const previous=JSON.parse(previousText);
  if(!previous||typeof previous!=='object'||Array.isArray(previous)||(previous.schemaVersion!==undefined&&previous.schemaVersion!==1)||typeof previous.boards!=='string'||!previous.boards.trim()||path.isAbsolute(previous.boards))throw new Error('Invalid fribblr/project.json.');
  if(previous.projectLabel!==undefined&&(typeof previous.projectLabel!=='string'||!previous.projectLabel.trim()))throw new Error('Invalid fribblr/project.json.');
  if(previous.name!==undefined&&(typeof previous.name!=='string'||!previous.name.trim()))throw new Error('Invalid fribblr/project.json.');
  const repo=previous.repo||DEFAULT_REPO;
  if(typeof repo!=='string'||!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo)||repo.split('/').some(part=>part==='.'||part==='..'))throw new Error('Project repository must be OWNER/REPO.');
  const labelField=previous.projectLabel!==undefined?{projectLabel:previous.projectLabel.trim()}:previous.name!==undefined?{name:previous.name.trim()}:{};
  const manifest={schemaVersion:1,...labelField,boards:previous.boards,repo,...await sourceField(directory,previous)};
  const manifestText=`${JSON.stringify(manifest,null,2)}\n`;
  if(write&&previousText!==manifestText)await atomicWrite(manifestPath,manifestText);
  await refreshSetupScript(directory,{write});
  await refreshGitignore(directory,{write});
  let guideNotice='';
  try{
    const guideOutcome=await applyTinkaGuide(path.join(root,'FRIBBLR.md'),manifest.boards,{write});
    guideNotice=GUIDE_NOTICES[guideOutcome]||'';
  }catch(error){guideNotice=`Warning: fribblr could not refresh FRIBBLR.md: ${error.message}`;}
  const agents=await refreshProjectInstructions(root,{write});
  const notices=[agents.notice,guideNotice].filter(Boolean);
  return {outcome:agents.outcome,notice:notices.join('\n')};
}

export async function projectInstructions(options){
  if(!options.project)throw new Error('Provide --project /absolute/project.');
  const root=await realpath(path.resolve(options.project));
  if(await readOptional(path.join(root,'fribblr/project.json'))===null)throw new Error('No fribblr/project.json in this project; use project init.');
  return (await refreshProjectInstructions(root)).notice||'fribblr project instructions are current.';
}

export async function addBoardGuide(directory){
  return createOnly(path.join(directory,'AGENTS.md'),await readFile(path.join(appRoot,'docs/BOARD.md'),'utf8'));
}

// Durable project metadata uses relative paths and never stores a version pin.
// Machine-specific config and the replaceable app are prepared by the installer:
// from a checkout (scripts/install.mjs) or, for a release, by fribblr/setup.mjs.
export async function initializeProject(options,initializeConfig){
  if(!options.project)throw new Error('Provide --project /absolute/project.');
  const root=await realpath(path.resolve(options.project));
  const directory=path.join(root,'fribblr');
  if(isInside(appRoot,directory))throw new Error('Project data must live outside the application folder.');
  await mkdir(directory,{recursive:true});
  if(await realpath(directory)!==directory)throw new Error('The project fribblr folder must not be a symlink.');
  const manifestPath=path.join(directory,'project.json');
  const previousText=await readOptional(manifestPath);
  const previous=previousText===null?null:JSON.parse(previousText);
  if(previous&&(typeof previous!=='object'||Array.isArray(previous)||(previous.schemaVersion!==undefined&&previous.schemaVersion!==1)||typeof previous.boards!=='string'||!previous.boards.trim()||(previous.projectLabel!==undefined&&(typeof previous.projectLabel!=='string'||!previous.projectLabel.trim()))||(previous.name!==undefined&&(typeof previous.name!=='string'||!previous.name.trim()))))throw new Error('Invalid fribblr/project.json.');
  const local=path.join(directory,'local');
  const configPath=path.join(local,'config.json');
  const existingConfig=await readOptional(configPath);
  const configured=existingConfig?JSON.parse(existingConfig)?.boardsRoot:null;
  const configuredBoards=typeof configured==='string'&&path.isAbsolute(configured)?await canonicalFuturePath(configured):null;
  // Without a project.json, a local config left by an interrupted install names the boards.
  const boards=options.boards||previous?.boards||(configuredBoards&&isInside(root,configuredBoards)?path.relative(root,configuredBoards):null)||await defaultProjectBoards(root);
  const expectedBoards=await resolveProjectBoards(root,directory,boards);
  const previousLabel=previous?.projectLabel?.trim()||previous?.name?.trim();
  const label=(options.label||previousLabel||path.basename(root)).trim();
  if(!label)throw new Error('Project label must be nonempty.');
  if(previous&&(previous.boards!==boards||(options.label&&previousLabel&&previousLabel!==label)))throw new Error('Existing project settings differ; edit fribblr/project.json deliberately before changing them.');
  const repo=options.repo||previous?.repo||DEFAULT_REPO;
  if(typeof repo!=='string'||!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo)||repo.split('/').some(part=>part==='.'||part==='..'))throw new Error('Project repository must be OWNER/REPO.');
  await mkdir(expectedBoards,{recursive:true});
  const canonicalBoards=await realpath(expectedBoards);
  if(canonicalBoards===root||!isInside(root,canonicalBoards)||isInside(directory,canonicalBoards)||isInside(canonicalBoards,directory))throw new Error('Project boards must remain inside this checkout, outside fribblr/.');
  await mkdir(local,{recursive:true});
  if(await realpath(local)!==local)throw new Error('The local config folder must not be a symlink.');
  if(existingConfig){
    if(configuredBoards!==canonicalBoards)throw new Error('Local config belongs to another location or project. Keep fribblr/local untracked; inspect it before restoring this checkout.');
    // Validate an optional custom metadata root but retain the user's config
    // byte-for-byte. Portable setup restores the default under boardsRoot;
    // arbitrary custom absolute roots need their own deliberate restoration.
    const loaded=await loadConfig(configPath);
    const replaceable=path.join(directory,'app');
    if(isInside(replaceable,loaded.workspaceRoot)||isInside(loaded.workspaceRoot,replaceable))throw new Error('Workspace metadata must remain outside the replaceable app directory.');
  }else await initializeConfig({config:configPath,boards:canonicalBoards,label,...(options.port?{port:options.port}:{})});
  const labelField=options.label||!previous?{projectLabel:label}:previous.projectLabel!==undefined?{projectLabel:previous.projectLabel.trim()}:previous.name!==undefined?{name:previous.name.trim()}:{};
  const source=await sourceField(directory,previous);
  const manifest={schemaVersion:1,...labelField,boards,repo,...source};
  const manifestText=`${JSON.stringify(manifest,null,2)}\n`;
  if(previousText!==manifestText)await atomicWrite(manifestPath,manifestText);
  await refreshSetupScript(directory);
  await refreshGitignore(directory);
  const guideOutcome=await applyTinkaGuide(path.join(root,'FRIBBLR.md'),boards);
  const {notice}=await refreshProjectInstructions(root);
  const extraNotices=[notice,GUIDE_NOTICES[guideOutcome]||'',await tinkaHistoryNotice(root),await claudeNotice(root).catch(()=>'')].filter(Boolean);
  return [`fribblr project prepared. Commit FRIBBLR.md, AGENTS.md, fribblr/project.json, fribblr/setup.mjs, fribblr/.gitignore and ${boards}/ (including disk notes).`,...extraNotices,source.source?`Update, or install on another computer: from a fribblr checkout (see FRIBBLR.md).`:`Setup / update: node ${path.join(directory,'setup.mjs')}`,`Start: node ${path.join(directory,'app/cli.mjs')} start --config ${configPath}`].join('\n');
}
