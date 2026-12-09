import {readFileSync} from 'node:fs';
import {initSync} from './pkg/atelier_backend.js';
initSync({module:new WebAssembly.Module(readFileSync(new URL('./pkg/atelier_backend_bg.wasm',import.meta.url)))});
export {createService} from './service.mjs';
