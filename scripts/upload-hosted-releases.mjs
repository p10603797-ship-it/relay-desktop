import {readFileSync,openSync,readSync,closeSync} from 'node:fs';
import {createHash} from 'node:crypto';
import path from 'node:path';
// Read the short-lived secret via hidden stdin, never command arguments/files.
process.stdin.setRawMode?.(true);
process.stdin.setEncoding('utf8');
console.log('Ready for upload JSON on stdin (input is hidden).');
const config = await new Promise(resolve=>{
  let input='';
  process.stdin.on('data',function receive(chunk){
    input += chunk;
    if (input.includes('\n') || input.includes('\r')) {
      process.stdin.off('data',receive);
      process.stdin.setRawMode?.(false);
      process.stdin.pause();
      resolve(JSON.parse(input.trim()));
    }
  });
});
const root=path.resolve(import.meta.dirname,'..');
const manifest=JSON.parse(readFileSync(path.join(root,'web-download-page/public/releases.json')));
const call=async(key,action,method='POST',body,extra={})=>{
  const url=new URL('/api/release-upload',config.origin);
  for(const [k,v] of Object.entries({key,action,...extra})) url.searchParams.set(k,String(v));
  const response=await fetch(url,{method,headers:{Authorization:`Bearer ${config.token}`},body,signal:AbortSignal.timeout(120000)});
  if(!response.ok) throw new Error(`Release ${action} failed: HTTP ${response.status}: ${(await response.text()).slice(0,180)}`);
  return response.json();
};
for(const release of manifest.artifacts){
  const name=path.basename(release.url);
  const existing=await fetch(new URL(release.url,config.origin),{method:'HEAD'});
  if(existing.ok && Number(existing.headers.get('content-length'))===release.bytes){console.log(`${name}: already uploaded`);continue;}
  const file=path.join(root,'web-download-page/public',release.url.slice(1));
  const fd=openSync(file,'r');
  const {uploadId}=await call(name,'start');
  const parts=[];
  const hash=createHash('sha256');
  try{
    const chunkSize=16*1024*1024;
    for(let offset=0;offset<release.bytes;offset+=chunkSize){
      const buffer=Buffer.alloc(Math.min(chunkSize,release.bytes-offset));
      const bytes=readSync(fd,buffer,0,buffer.length,offset);
      if(bytes!==buffer.length)throw new Error('Incomplete local installer');
      hash.update(buffer);
      const part=parts.length+1;
      let result;
      for(let attempt=0;attempt<3;attempt++){
        try{result=await call(name,'part','PUT',buffer,{uploadId,part});break;}
        catch(error){if(attempt===2)throw error;}
      }
      parts.push(result);
      console.log(`${name}: ${Math.round((offset+bytes)/release.bytes*100)}%`);
    }
    if(hash.digest('hex')!==release.sha256)throw new Error('Local checksum mismatch');
    const complete=await call(name,'complete','POST',JSON.stringify({parts}),{uploadId});
    if(!complete.validSize)throw new Error('Remote size mismatch');
    console.log(`${name}: uploaded (${complete.bytes} bytes)`);
  }catch(error){await call(name,'abort','POST',null,{uploadId}).catch(()=>{});throw error;}
  finally{closeSync(fd);}
}
console.log('All Windows installers uploaded.');
