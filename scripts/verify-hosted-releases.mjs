import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import path from 'node:path';
const origin='https://relay-code-editor-philip.p10603797.chatgpt.site';
const local=JSON.parse(readFileSync(path.resolve(import.meta.dirname,'../web-download-page/public/releases.json')));
const remote=await fetch(`${origin}/releases.json`).then(r=>r.json());
if(JSON.stringify(remote)!==JSON.stringify(local))throw new Error('Published manifest differs');
for(const artifact of local.artifacts){
  const response=await fetch(new URL(artifact.url,origin));
  if(!response.ok)throw new Error(`Download failed: ${response.status}`);
  const hash=createHash('sha256');let bytes=0;
  for await(const chunk of response.body){hash.update(chunk);bytes+=chunk.length;}
  if(bytes!==artifact.bytes || hash.digest('hex')!==artifact.sha256)throw new Error(`Download integrity failed: ${artifact.url}`);
  console.log(`${path.basename(artifact.url)}: public download and SHA-256 verified`);
}
const denied=await fetch(`${origin}/api/release-upload`,{method:'POST'});
if(denied.status!==404)throw new Error('Upload route is not protected');
console.log('Public manifest, all four installers and upload protection verified.');
