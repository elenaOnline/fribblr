// A generic picture of a screen for tests: bands of colour, a "header", rows of dark specks where text would be, and
// boxed "buttons". Compresses about as well as a real screenshot (an RGB PNG of 1600 x 4000 is a few MB), so crops of it
// are as heavy as crops of a real one. Deterministic for a seed. No dependencies.
import {deflateSync,crc32} from 'node:zlib';

function chunk(type,data){
  const length=Buffer.alloc(4);length.writeUInt32BE(data.length);
  const body=Buffer.concat([Buffer.from(type,'latin1'),data]);
  const crc=Buffer.alloc(4);crc.writeUInt32BE(crc32(body)>>>0);
  return Buffer.concat([length,body,crc]);
}
export function encodePng(width,height,rgb){
  const header=Buffer.alloc(13);header.writeUInt32BE(width,0);header.writeUInt32BE(height,4);header[8]=8;header[9]=2;
  const raw=Buffer.alloc((width*3+1)*height);
  for(let y=0;y<height;y++){raw[y*(width*3+1)]=0;rgb.copy(raw,y*(width*3+1)+1,y*width*3,(y+1)*width*3);}
  return Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',header),chunk('IDAT',deflateSync(raw,{level:6})),chunk('IEND',Buffer.alloc(0))]);
}
export function screenPng(width=1600,height=4000,seed=1){
  let s=seed*2654435761>>>0;const rand=()=>{s^=s<<13;s>>>=0;s^=s>>>17;s^=s<<5;s>>>=0;return s/4294967296;};
  const rgb=Buffer.alloc(width*height*3);
  const bands=[];for(let y=0;y<height;){const h=160+Math.floor(rand()*360);bands.push({y,h,c:[200+rand()*55,200+rand()*55,200+rand()*55].map(Math.round)});y+=h;}
  const set=(x,y,c)=>{const i=(y*width+x)*3;rgb[i]=c[0];rgb[i+1]=c[1];rgb[i+2]=c[2];};
  for(const band of bands){
    const y1=Math.min(height,band.y+band.h);
    // one band in four is a photo: a soft gradient with grain (the part of a screenshot that compresses worst)
    const photo=rand()<0.25;
    for(let y=band.y;y<y1;y++)for(let x=0;x<width;x++)set(x,y,photo?[(x*255/width+rand()*24)|0,((y-band.y)*255/band.h+rand()*24)|0,(128+rand()*24)|0]:band.c);
    if(photo)continue;
    // text rows: specks in 2 x 2 cells, words separated by gaps
    for(let row=band.y+24;row+14<y1;row+=28){
      let x=40+Math.floor(rand()*40);const end=width-60-Math.floor(rand()*width*0.4);
      while(x<end){const word=8+Math.floor(rand()*16);for(let k=0;k<word&&x<end;k++,x+=2)for(let dy=0;dy<12;dy+=2)if(rand()<0.45)for(const [a,b] of [[0,0],[1,0],[0,1],[1,1]])set(x+a,row+dy+b,[40,40,48]);x+=6;}
    }
    // a button per band
    const bx=Math.floor(width*0.6+rand()*width*0.2),by=band.y+Math.floor(band.h/2),bw=160,bh=40;
    for(let y=by;y<Math.min(y1,by+bh);y++)for(let x=bx;x<Math.min(width,bx+bw);x++)set(x,y,[40,90,160]);
  }
  return encodePng(width,height,rgb);
}
