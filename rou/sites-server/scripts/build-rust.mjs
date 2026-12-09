import {existsSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
const run=(file,args)=>execFileSync(file,args,{cwd:root,stdio:'inherit',windowsHide:true});
if(!existsSync(new URL('../rust/data/2m-rng.bin',import.meta.url))){
  run(process.execPath,[fileURLToPath(new URL('../../tools/prepare-recorded-feed.mjs',import.meta.url)),'--backend-only']);
}
run(process.env.CARGO_BIN||'cargo',['build','--manifest-path','rust/Cargo.toml','--locked','--target','wasm32-unknown-unknown','--release']);
run(process.env.WASM_BINDGEN_BIN||'wasm-bindgen',['--target','web','--out-dir','rust/pkg','--out-name','atelier_backend','rust/target/wasm32-unknown-unknown/release/atelier_backend.wasm']);
