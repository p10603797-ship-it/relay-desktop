import { cpSync, mkdirSync } from 'node:fs';
import path from 'node:path';
const root = path.resolve(import.meta.dirname,'..');
const destination = path.join(root,'sites/relay-download');
mkdirSync(path.join(destination,'assets'),{recursive:true});
for (const file of ['index.html','assets','icon.svg','releases.json']) cpSync(path.join(root,'web-download-page/dist',file),path.join(destination,'assets',file),{recursive:true});
mkdirSync(path.join(destination,'web-source'),{recursive:true});
for (const file of ['src','index.html','package.json','tsconfig.json']) cpSync(path.join(root,'web-download-page',file),path.join(destination,'web-source',file),{recursive:true});
console.log('Synced download page and source; installers upload separately to R2.');
