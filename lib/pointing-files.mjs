// Picture files for pointing messages (team/pointing/CONTRACT.md § Crops, round4/ATTACHMENTS.md). A picture is a file
// under the workspace store, beside threads/ and drawxide/, never in the repo, and never inside an operation:
//   <workspaceRoot>/pointing/_drafts/<id>.png|jpg (+ <id>.json)   a draft's picture, uploaded on its own request when
//                                                                  the reference is made; kept a day at most
//   <workspaceRoot>/pointing/<threadId>/<n>.png|jpg                a sent mark's picture (`crop`)
//   <workspaceRoot>/pointing/<threadId>/<n>-context.png|jpg        its context view (`context`), when it has one
// Sending copies a draft's pictures into the thread's folder; the thread stores paths relative to the workspace root and
// `feedback.list` shows them absolute.
import {randomBytes} from 'node:crypto';
import {lstat,mkdir,readFile,readdir,realpath,rm,stat,writeFile,copyFile} from 'node:fs/promises';
import path from 'node:path';
import {storeError,workspaceRoot,assertId,withStore,readStoreDocument} from './store.mjs';

// Bounds on every stored picture. The long side: what a model reads at full detail and more (vision models downscale
// past ~1600 px), and what the server's own renders already aim for. The bytes: a 2000 px PNG of a screenshot is well
// under it; a photo that is not goes as JPEG (the browser re-encodes; the server refuses rather than resample).
export const PICTURE_MAX_BYTES=2*1024*1024;
export const PICTURE_MAX_SIDE=2048;
export const CROP_MAX_BYTES=PICTURE_MAX_BYTES;
export const MAX_MARKS=40;
const MARK_N='[1-9]|[1-3]\\d|40';
export const CROP_PATH=new RegExp(`^pointing\\/([a-zA-Z0-9][a-zA-Z0-9_-]{0,127})\\/(${MARK_N})(-context)?\\.(png|jpg)$`);
const MAX_SIDE=20_000;

export function pngSize(bytes){
  const signature=Buffer.from([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a]);
  if(bytes.length<33||!bytes.subarray(0,8).equals(signature)||bytes.toString('latin1',12,16)!=='IHDR')return null;
  return {width:bytes.readUInt32BE(16),height:bytes.readUInt32BE(20)};
}
export function jpegSize(bytes){
  if(bytes.length<4||bytes[0]!==0xff||bytes[1]!==0xd8||bytes[2]!==0xff)return null;
  let i=2;
  while(i+9<bytes.length){
    if(bytes[i]!==0xff){i++;continue;}
    const marker=bytes[i+1];
    if(marker===0xff){i++;continue;}
    if(marker===0xd8||marker===0x01||marker>=0xd0&&marker<=0xd7){i+=2;continue;}
    const length=bytes.readUInt16BE(i+2);
    // Start-of-frame markers (not DHT 0xC4, JPG 0xC8, DAC 0xCC) carry the size.
    if(marker>=0xc0&&marker<=0xcf&&![0xc4,0xc8,0xcc].includes(marker))return {height:bytes.readUInt16BE(i+5),width:bytes.readUInt16BE(i+7)};
    if(marker===0xda)return null;
    i+=2+length;
  }
  return null;
}
// A client's crop pixels: a PNG or JPEG data URL of at most 2 MB whose bytes really are that image.
export function decodeCropDataUrl(dataUrl){
  const match=/^data:image\/(png|jpeg);base64,([A-Za-z0-9+/]+={0,2})$/.exec(typeof dataUrl==='string'?dataUrl:'');
  if(!match)throw storeError(400,'A pointing crop must be a PNG or JPEG data URL.');
  const bytes=Buffer.from(match[2],'base64');
  if(bytes.length>CROP_MAX_BYTES)throw storeError(400,'A pointing crop is at most 2 MB.');
  const type=match[1],size=type==='png'?pngSize(bytes):jpegSize(bytes);
  if(!size||!(size.width>0&&size.width<=MAX_SIDE&&size.height>0&&size.height<=MAX_SIDE))throw storeError(400,`The pointing crop's bytes are not a valid ${type.toUpperCase()}.`);
  return {bytes,extension:type==='png'?'png':'jpg',width:size.width,height:size.height};
}
// A picture's bytes, checked: PNG or JPEG by its own signature, within the bounds above. Words for the person: what
// is wrong with the picture, never a parser's name.
export function decodePicture(bytes){
  if(!Buffer.isBuffer(bytes)||!bytes.length)throw storeError(400,'The picture is empty.');
  if(bytes.length>PICTURE_MAX_BYTES)throw storeError(413,`A picture can be at most ${PICTURE_MAX_BYTES/1024/1024} MB.`);
  const png=pngSize(bytes),size=png||jpegSize(bytes);
  if(!size||!(size.width>0&&size.height>0))throw storeError(400,'The picture is not a PNG or JPEG image.');
  if(Math.max(size.width,size.height)>PICTURE_MAX_SIDE)throw storeError(413,`A picture can be at most ${PICTURE_MAX_SIDE} px on its long side.`);
  return {bytes,extension:png?'png':'jpg',type:png?'image/png':'image/jpeg',width:size.width,height:size.height};
}

// ---- a draft's pictures (made when a reference is made, before the message is sent) ----
export const DRAFT_ID=/^p[a-f0-9]{24}$/;
const DRAFT_MAX_AGE=24*60*60*1000;   // a draft's picture not sent within a day goes (a later send makes it again)
const DRAFT_MAX_FILES=600;          // and at most this many wait at once (oldest first out): 15 drafts of 40 marks
export const draftsRoot=config=>path.join(pointingRoot(config),'_drafts');
const draftFile=(config,id,extension)=>path.join(draftsRoot(config),`${id}.${extension}`);
// Writes one picture; `meta` (server renders only) is kept beside it: {from, box} as the render described itself.
export async function saveDraftPicture(config,bytes,meta=null){
  const picture=decodePicture(bytes);
  const id=`p${randomBytes(12).toString('hex')}`,root=draftsRoot(config);
  await mkdir(root,{recursive:true});
  await writeFile(draftFile(config,id,picture.extension),picture.bytes,{mode:0o600,flag:'wx'});
  const record={id,type:picture.type,extension:picture.extension,width:picture.width,height:picture.height,bytes:picture.bytes.length,at:new Date().toISOString(),...(meta?{meta}:{})};
  await writeFile(draftFile(config,id,'json'),JSON.stringify(record),{mode:0o600,flag:'wx'});
  sweepSoon(config);
  return {...record,url:`/api/pointing/drafts/${id}`};
}
// A draft picture's record and file, or null when it is not there (never sent and swept, or already sent).
export async function draftPicture(config,id){
  if(typeof id!=='string'||!DRAFT_ID.test(id))return null;
  try{
    const record=JSON.parse(await readFile(draftFile(config,id,'json'),'utf8'));
    const file=draftFile(config,id,record.extension==='jpg'?'jpg':'png');
    const details=await lstat(file);if(!details.isFile())return null;
    return {...record,file};
  }catch{return null;}
}
export async function removeDraftPicture(config,id){
  if(typeof id!=='string'||!DRAFT_ID.test(id))return;
  await Promise.all(['png','jpg','json'].map(extension=>rm(draftFile(config,id,extension),{force:true}).catch(()=>{})));
}
// Copies a draft picture into a sent thread's folder (the draft copy goes once the thread is written).
export const copyDraftPicture=(picture,target)=>copyFile(picture.file,target);
// Draft pictures older than a day, and the oldest past the count: removed. On start and at most every ten minutes after.
export async function sweepDraftPictures(config,{now=Date.now(),maxAge=DRAFT_MAX_AGE,maxFiles=DRAFT_MAX_FILES}={}){
  let names;try{names=await readdir(draftsRoot(config));}catch{return [];}
  const ids=[...new Set(names.map(name=>/^(p[a-f0-9]{24})\.(?:png|jpg|json)$/.exec(name)?.[1]).filter(Boolean))];
  const aged=await Promise.all(ids.map(async id=>{
    const times=await Promise.all(['json','png','jpg'].map(extension=>stat(draftFile(config,id,extension)).then(s=>s.mtimeMs,()=>null)));
    return {id,at:Math.max(...times.filter(t=>t!=null),0)};
  }));
  aged.sort((a,b)=>b.at-a.at);
  const gone=aged.filter((entry,i)=>now-entry.at>maxAge||i>=maxFiles).map(entry=>entry.id);
  await Promise.all(gone.map(id=>removeDraftPicture(config,id)));
  return gone;
}
const swept=new WeakMap();
function sweepSoon(config){
  const last=swept.get(config)||0;if(Date.now()-last<10*60*1000)return;
  swept.set(config,Date.now());sweepDraftPictures(config).catch(()=>{});
}
export const pointingRoot=config=>path.join(workspaceRoot(config),'pointing');
export const cropPathFor=(threadId,n,extension,role='crop')=>`pointing/${threadId}/${n}${role==='context'?'-context':''}.${extension}`;
// The absolute file of a stored crop path, or null when it is not a crop path of this form.
export function cropAbsolute(config,relative){
  if(typeof relative!=='string'||!CROP_PATH.test(relative))return null;
  return path.join(workspaceRoot(config),...relative.split('/'));
}
// The file behind GET /api/pointing/<threadId>/<n>: only a regular file of that name, inside this thread's own folder.
export async function findCrop(config,threadId,n){
  assertId(threadId);
  if(!new RegExp(`^(?:${MARK_N})(?:-context)?$`).test(String(n)))throw storeError(404,'Crop not found.');
  const root=pointingRoot(config);
  for(const extension of ['png','jpg']){
    const file=path.join(root,threadId,`${n}.${extension}`);
    try{
      const details=await lstat(file);
      if(!details.isFile()||details.isSymbolicLink())continue;
      const [real,base]=await Promise.all([realpath(file),realpath(root)]);
      if(!real.startsWith(base+path.sep))continue;
      return {file:real,type:extension==='png'?'image/png':'image/jpeg',size:details.size};
    }catch{/* try the next extension */}
  }
  throw storeError(404,'Crop not found.');
}

// A deleted pointing thread has no use for its pictures: its folder goes with it (a no-op for any other thread).
export async function removeCrops(config,threadId){
  assertId(threadId);
  await rm(path.join(pointingRoot(config),threadId),{recursive:true,force:true});
}
// On server start: crop folders whose thread no longer exists (or whose first message was deleted) are removed.
// Nothing is writing yet, so no half-written message's folder is mistaken for an orphan. Returns the folders removed.
export async function sweepCrops(config){
  let names;
  try{names=await readdir(pointingRoot(config),{withFileTypes:true});}catch{return [];}
  const removed=[];
  await withStore(config,async (root,state)=>{
    if(!state)return null;
    for(const entry of names){
      if(!entry.isDirectory()||!/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,127}$/.test(entry.name))continue;
      const thread=await readStoreDocument(root,'threads',entry.name,{optional:true}).catch(error=>error.status===404?null:undefined);
      if(thread===undefined)continue;   // unreadable: leave it
      if(thread&&!thread.deletedAt)continue;
      await rm(path.join(pointingRoot(config),entry.name),{recursive:true,force:true});removed.push(entry.name);
    }
    return null;
  },{metadataOnly:true}).catch(()=>{});
  return removed;
}
