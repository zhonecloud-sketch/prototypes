import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {recordArtifacts} from './artifacts.mjs';
execFileSync(process.execPath,[fileURLToPath(new URL('../scripts/build-rust.mjs',import.meta.url))],{stdio:'inherit',windowsHide:true});
await recordArtifacts();
console.log('Compiled Rust and recorded source/artifact checksums.');
