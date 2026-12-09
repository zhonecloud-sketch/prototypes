import {readFile,readdir,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const root=new URL('../',import.meta.url);
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
async function sourceFiles(dir){
  const files=[];
  for(const item of await readdir(new URL(dir,root),{withFileTypes:true})){
    const path=dir+item.name;
    if(item.isDirectory())files.push(...await sourceFiles(path+'/'));else files.push(path);
  }
  return files;
}
export async function artifactInfo(){
  const paths=[...await sourceFiles('rust/src/'),...await sourceFiles('rust/data/'),'rust/Cargo.toml','rust/Cargo.lock'].sort();
  const source=createHash('sha256');
  for(const path of paths){source.update(path+'\0');source.update(await readFile(new URL(path,root)));source.update('\0');}
  return {format:1,sourceSha256:source.digest('hex'),wasmSha256:hash(await readFile(new URL('rust/pkg/atelier_backend_bg.wasm',root))),bindingsSha256:hash(await readFile(new URL('rust/pkg/atelier_backend.js',root)))};
}
export async function recordArtifacts(){
  await writeFile(new URL('./runtime-lock.json',import.meta.url),JSON.stringify(await artifactInfo(),null,2)+'\n');
}
export async function verifyArtifacts(){
  const expected=JSON.parse(await readFile(new URL('./runtime-lock.json',import.meta.url),'utf8'));
  if(JSON.stringify(expected)!==JSON.stringify(await artifactInfo()))throw Error('Rust source or compiled artifacts changed. Run npm run wasm:build in vps before packaging.');
}
