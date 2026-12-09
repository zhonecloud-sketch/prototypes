import {mkdir,readdir,copyFile,readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {join,dirname,resolve} from 'node:path';
import {verifyArtifacts} from './artifacts.mjs';
import {run} from './process.mjs';
export const sourceRoot=fileURLToPath(new URL('../',import.meta.url));
export const excluded=new Set(['node_modules','.git','.test-runtime','.deploy-state','target','data','backups','__pycache__']);
export function includeEntry(name){return !excluded.has(name)&&(!name.startsWith('.env')||name==='.env.example');}
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
export async function createRelease({log=()=>{}}={}){
await verifyArtifacts();
const root=sourceRoot,name='atelier-vps-'+new Date().toISOString().replace(/[:.]/g,'-');
const output=join(root,'releases',name),manifest={format:1,createdAt:new Date().toISOString(),files:{}};
await mkdir(output,{recursive:true});
async function copy(path){
  const source=join(root,path),destination=join(output,path);
  await mkdir(dirname(destination),{recursive:true});await copyFile(source,destination);
  manifest.files[path.replaceAll('\\','/')]=hash(await readFile(destination));
}
async function tree(path){
  for(const entry of await readdir(join(root,path),{withFileTypes:true})){
    if(!includeEntry(entry.name))continue;
    if(entry.isSymbolicLink())throw Error('Release inputs must not contain symlinks.');
    const child=join(path,entry.name);
    if(entry.isDirectory())await tree(child);else await copy(child);
  }
}
log('Copying the current server source and verified Rust module.\n');
for(const directory of ['vps','rust/src','rust/pkg','drizzle','shared','public','lib','test','perf'])await tree(directory);
// The archive and generated constants are release inputs, not runtime database data.
for(const path of ['rust/data/2m-rng.bin','rust/data/archive.rs','rust/Cargo.toml','rust/Cargo.lock','rust/node.mjs','rust/service.mjs','rust/worker.mjs','scripts/build-rust.mjs','server_perf.md','ACCOUNT_SETUP.md','.dockerignore'])await copy(path);
await writeFile(join(output,'README.md'),'# Atelier Roulette VPS release\n\nRead `vps/README.md` for startup, database migration, updates and restore.\n\nThis release contains the Rust source and precompiled module. Install Docker\nEngine with Compose on the VPS; no Rust compiler is needed to run it.\n');
await writeFile(join(output,'package.json'),JSON.stringify({name:'atelier-vps-release',private:true,type:'module'},null,2)+'\n');
for(const path of ['README.md','package.json'])manifest.files[path]=hash(await readFile(join(output,path)));
await writeFile(join(output,'release-manifest.json'),JSON.stringify(manifest,null,2)+'\n');
// Check the copy too, in case Rust inputs changed while files were copied.
await run(process.execPath,['--input-type=module','-e',"import {verifyArtifacts} from './vps/artifacts.mjs'; await verifyArtifacts()"],{cwd:output,log});
const archive=output+'.tar.gz';
log('Compressing the release.\n');
await run('tar',['-czf',archive,'-C',join(root,'releases'),name],{log});
const sha256=hash(await readFile(archive));
await writeFile(archive+'.sha256',`${sha256}  ${name}.tar.gz\n`);
return {name,directory:output,archive,sha256,files:Object.keys(manifest.files).length};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
console.log(JSON.stringify(await createRelease({log:value=>process.stderr.write(value)})));
}
