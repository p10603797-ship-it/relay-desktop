// Deterministic application icon matching the geometric Relay brand mark.
import fs from 'node:fs/promises';
const size=256,stride=size*4;
const bitmap=Buffer.alloc(40+size*stride+size*size/8);
bitmap.writeUInt32LE(40,0);bitmap.writeInt32LE(size,4);bitmap.writeInt32LE(size*2,8);bitmap.writeUInt16LE(1,12);bitmap.writeUInt16LE(32,14);bitmap.writeUInt32LE(size*stride,20);
function inside(x,y,points){let hit=false;for(let i=0,j=points.length-1;i<points.length;j=i++){const [xi,yi]=points[i],[xj,yj]=points[j];if((yi>y)!==(yj>y)&&x<(xj-xi)*(y-yi)/(yj-yi)+xi)hit=!hit;}return hit;}
for(let y=0;y<size;y++)for(let x=0;x<size;x++){const px=x/size*48,py=y/size*48;const dark=inside(px,py,[[13,12],[27,12],[35,22],[27,36],[13,36],[22,22]]);const color=dark?[17,35,22]:[119,244,185];const offset=40+(size-1-y)*stride+x*4;bitmap[offset]=color[0];bitmap[offset+1]=color[1];bitmap[offset+2]=color[2];bitmap[offset+3]=255;}
const header=Buffer.alloc(22);header.writeUInt16LE(1,2);header.writeUInt16LE(1,4);header.writeUInt16LE(1,10);header.writeUInt16LE(32,12);header.writeUInt32LE(bitmap.length,14);header.writeUInt32LE(22,18);
await fs.mkdir('desktop-app/build',{recursive:true});await fs.writeFile('desktop-app/build/icon.ico',Buffer.concat([header,bitmap]));
