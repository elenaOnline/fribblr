// Sending a pointing message through the running server (team/pointing/CONTRACT.md § Crops, round4/ATTACHMENTS.md):
// the pictures are files on the server before the thread is written, so an agent never reads half a message, and no
// picture ever travels inside the operation.
//   1. refuse a bad message before any work (the same validator the thread goes through);
//   2. pre-generate the thread id; a mark that names draft pictures (uploaded when the reference was made: a part of an
//      image item cropped in the browser, or a preview render) takes them; a draft picture that is gone refuses the
//      message with 409 and `missing` (the mark numbers), so the composer makes them again and sends again;
//   3. every other mark is rendered by the server's headless browser (lib/pointing-crop.mjs), one render at a time,
//      outside the store lock (it takes 1–3 s);
//   4. the files go to <workspace>/pointing/<threadId>/<n>.png|jpg (and <n>-context.png|jpg), then the thread
//      transaction runs; if it fails the files are removed, and the draft pictures stay for a retry; once it is
//      written the draft copies go.
// A pointing thread written any other way (the CLI, tools, an agent) has no crops: applyFeedbackOperation alone gives
// crop:null and a plain note.
import {createHash,randomUUID} from 'node:crypto';
import {mkdir,rm,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {applyFeedbackOperation,checkFeedbackOperation,checkPointing} from './feedback.mjs';
import {readStoreDocument,storeError} from './store.mjs';
import {cropMarks,renderFailed} from './pointing-crop.mjs';
import {copyDraftPicture,cropPathFor,draftPicture,pointingRoot,removeDraftPicture,saveDraftPicture} from './pointing-files.mjs';

// One render at a time: a browser launch is heavy and a burst of sends should queue, not pile up.
let queue=Promise.resolve();
export const renderQueue=task=>{const run=queue.then(task,task);queue=run.catch(()=>{});return run;};

const CLIENT_FROM='the image item\'s own file, cropped in the browser';
const boxOf=b=>b?{box:{x:b.x,y:b.y,w:b.w,h:b.h}}:{};

// The marks the server renders, grouped by board, through the queue: one result per mark, {png,width,height,from,box,
// clean?} or {note}.
async function renderMarks({url,marks,appearance,cropper,timeout,config}){
  const out=new Map();
  if(!url){for(const mark of marks)out.set(mark.n,{note:'No crop: the server could not reach its own board page to render it.'});return out;}
  const boards=new Map();
  for(const mark of marks){if(!boards.has(mark.boardId))boards.set(mark.boardId,[]);boards.get(mark.boardId).push(mark);}
  for(const [boardId,list] of boards){
    let results;
    try{results=await renderQueue(()=>cropper({url,boardId,marks:list,appearance,timeout,config}));}
    catch(error){const note=renderFailed(error);results=list.map(()=>({note}));}
    list.forEach((mark,i)=>out.set(mark.n,results?.[i]?.png?results[i]:{note:results?.[i]?.note||'No crop: the render made nothing for this mark.'}));
  }
  return out;
}
// A render's pictures as {crop, context?}: the clean picture first when the render made one (nothing drawn on it), the
// view with the reviewer's mark drawn as its context; else the drawn view is the crop.
const renderPictures=made=>made.clean?.png
  ?{crop:{bytes:made.clean.png,width:made.clean.width,height:made.clean.height,from:made.clean.from,...boxOf(made.clean.box)},context:{bytes:made.png,width:made.width,height:made.height,from:made.from,...boxOf(made.box)}}
  :{crop:{bytes:made.png,width:made.width,height:made.height,from:made.from,...boxOf(made.box)}};
const extensionOf=bytes=>bytes[0]===0x89?'png':'jpg';

// Preview renders for a draft (POST /api/pointing/renders): the marks the browser cannot crop itself, rendered now and
// kept as draft pictures, so the composer can show them before sending and the send reuses them. Returns one entry per
// mark, in order: {n, crop:{draft,width,height,bytes,url,from,box?}, context?} or {n, note}.
export async function renderDraftPictures(config,{appearance='light',marks},{url,cropper=cropMarks,timeout=30000}={}){
  const now=new Date().toISOString();
  checkPointing({v:1,source:'typed',startedAt:now,sentAt:now,appearance,parts:marks.map(mark=>({mark:mark.n})),marks});
  const made=await renderMarks({url,marks,appearance,cropper,timeout,config});
  const out=[];
  for(const mark of marks){
    const result=made.get(mark.n);
    if(!result?.png){out.push({n:mark.n,note:result?.note||'No crop: the render made nothing for this mark.'});continue;}
    const entry={n:mark.n};
    for(const [role,picture] of Object.entries(renderPictures(result))){
      const meta={from:picture.from,...(picture.box?{box:picture.box}:{})};
      const saved=await saveDraftPicture(config,picture.bytes,meta);
      entry[role]={draft:saved.id,url:saved.url,width:saved.width,height:saved.height,bytes:saved.bytes,type:saved.type,...meta};
    }
    out.push(entry);
  }
  return out;
}

export async function addPointingComment(config,operation,{url,cropper=cropMarks,timeout=30000}={}){
  checkFeedbackOperation(operation);
  if(operation.type!=='addComment'||!operation.pointing)return applyFeedbackOperation(config,operation);
  // A send repeated with the same operationId (the answer was lost, or the app swapped versions meanwhile) is the same
  // message: it gets the same thread id, and once that thread is written, the saved answer instead of new renders.
  const id=operation.id||`comment-${operation.operationId?createHash('sha256').update(operation.operationId).digest('hex').slice(0,32):randomUUID()}`;
  if(operation.operationId&&await readStoreDocument(config.workspaceRoot,'threads',id,{optional:true}).catch(()=>null))return applyFeedbackOperation(config,{...operation,id});
  const pointing=operation.pointing,appearance=pointing.appearance||'light';
  const directory=path.join(pointingRoot(config),id);
  // Draft pictures first: one that is gone refuses the whole message before any render.
  const crops=new Map(),files=[],wanted=[],missing=[],drafts=[];
  for(const mark of pointing.marks){
    if(!mark.crop?.draft){wanted.push(mark);continue;}
    const found={};
    for(const role of ['crop','context']){
      const named=mark[role];if(!named?.draft)continue;
      const picture=await draftPicture(config,named.draft);
      if(!picture){missing.push(mark.n);break;}
      // A server render describes itself; a browser crop says what it is in the message.
      const from=picture.meta?.from||named.from||(role==='crop'?CLIENT_FROM:'the context of the crop, made in the browser');
      const box=picture.meta?.box||named.box;
      const relative=cropPathFor(id,mark.n,picture.extension,role);
      files.push({picture,target:path.basename(relative)});drafts.push(picture.id);
      found[role]={path:relative,width:picture.width,height:picture.height,from:String(from).slice(0,1600),...boxOf(box),...(named.pixels?{pixels:named.pixels}:{})};
    }
    if(found.crop)crops.set(mark.n,found);
  }
  if(missing.length){
    const error=storeError(409,`${missing.length===1?'A picture':'Some pictures'} of this message ${missing.length===1?'was':'were'} no longer on the server`);
    error.code='POINTING_PICTURE_MISSING';error.missing=[...new Set(missing)];throw error;
  }
  const rendered=wanted.length?await renderMarks({url,marks:wanted,appearance,cropper,timeout,config}):new Map();
  for(const mark of wanted){
    const made=rendered.get(mark.n);
    if(!made?.png){crops.set(mark.n,{note:made?.note||'No crop: the render made nothing for this mark.'});continue;}
    const pictures=renderPictures(made),entry={};
    for(const [role,picture] of Object.entries(pictures)){
      const relative=cropPathFor(id,mark.n,extensionOf(picture.bytes),role);
      files.push({bytes:picture.bytes,target:path.basename(relative)});
      entry[role]={path:relative,width:picture.width,height:picture.height,from:picture.from,...(picture.box?{box:picture.box}:{})};
    }
    crops.set(mark.n,entry);
  }
  if(!files.length)return applyFeedbackOperation(config,{...operation,id},undefined,{pointingCrops:crops});
  // The folder is this thread's alone: refuse a reused id rather than write over (or later delete) another thread's crops.
  await mkdir(path.dirname(directory),{recursive:true});
  try{await mkdir(directory);}catch(error){if(error.code==='EEXIST')throw storeError(409,'Comment ID already exists.');throw error;}
  let result;
  try{
    for(const file of files){
      const target=path.join(directory,file.target);
      if(file.picture)await copyDraftPicture(file.picture,target);else await writeFile(target,file.bytes,{mode:0o600});
    }
    result=await applyFeedbackOperation(config,{...operation,id},undefined,{pointingCrops:crops});
  }catch(error){
    await rm(directory,{recursive:true,force:true}).catch(()=>{});
    throw error;
  }
  // Sent: the draft copies have done their work.
  await Promise.all(drafts.map(draft=>removeDraftPicture(config,draft)));
  return result;
}
