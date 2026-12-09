import wasm from './pkg/atelier_backend_bg.wasm';
import {initSync} from './pkg/atelier_backend.js';
import {createService} from './service.mjs';
initSync({module:wasm});
export const handleRequest=(request,env)=>createService(env.DB,env)(request);
