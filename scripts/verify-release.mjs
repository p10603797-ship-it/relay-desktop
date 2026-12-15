import fs from 'node:fs/promises';
import {createReadStream} from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import asar from '@electron/asar';

const manifest=JSON.parse(await fs.readFile('web-download-page/public/releases.json','utf8'));
if(!manifest.artifacts.length)throw new Error('No installers in release manifest.');
for(const item of manifest.artifacts){
 const file=path.join('web-download-page/dist',item.url);
 const hash=createHash('sha256');for await(const chunk of createReadStream(file))hash.update(chunk);
 if(hash.digest('hex')!==item.sha256||(await fs.stat(file)).size!==item.bytes)throw new Error('Release integrity mismatch: '+item.url);
 console.log(`Verified ${item.os} ${item.arch} .${item.format}`);
}
for(const [directory,machine] of [['win-unpacked',0x8664],['win-arm64-unpacked',0xaa64]]){
 const file=await fs.open(`desktop-app/release/${directory}/Relay.exe`,'r');
 try{const dos=Buffer.alloc(64);await file.read(dos,0,64,0);const header=Buffer.alloc(6);await file.read(header,0,6,dos.readUInt32LE(60));if(header.toString('ascii',0,4)!=='PE\0\0'||header.readUInt16LE(4)!==machine)throw new Error('Incorrect executable architecture: '+directory);}finally{await file.close();}
 const archive=`desktop-app/release/${directory}/resources/app.asar`;
 for(const module of ['electron/main.cjs','electron/workspace-edits.cjs'])if(!asar.extractFile(archive,module).equals(await fs.readFile('desktop-app/'+module)))throw new Error('Packaged source is stale: '+directory+'/'+module);
 console.log(`Verified ${directory} architecture and packaged source`);
}
