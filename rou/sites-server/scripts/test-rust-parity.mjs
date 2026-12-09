// Reuse the unchanged JavaScript API contract suite against the actual Wasm.
import {readFileSync,writeFileSync,mkdirSync,rmSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
mkdirSync(new URL('../work/',import.meta.url),{recursive:true});
const target=new URL('../work/rust-parity.test.mjs',import.meta.url);
const source=readFileSync(new URL('../test/service.test.mjs',import.meta.url),'utf8').replace("from '../lib/service.mjs'","from '../rust/node.mjs'");
writeFileSync(target,source);
try{execFileSync(process.execPath,['--test',fileURLToPath(target)],{cwd:root,stdio:'inherit',windowsHide:true});}
finally{rmSync(target,{force:true});}
