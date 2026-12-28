// The browser retains the last eight builds and the read keys for pending jobs.
// Opening History never asks the server for another visitor's build list.
const STORE='models';
let dbPromise;
function open() {
  if(!dbPromise) dbPromise=new Promise((resolve,reject)=>{
    const req=indexedDB.open('charbuilder.v2',1);
    req.onupgradeneeded=()=>req.result.createObjectStore(STORE,{keyPath:'id'});
    req.onsuccess=()=>resolve(req.result);
    req.onerror=()=>reject(req.error);
  });
  return dbPromise;
}
async function op(mode,callback){
  const db=await open();
  return new Promise((resolve,reject)=>{
    const tx=db.transaction(STORE,mode);
    const req=callback(tx.objectStore(STORE));
    tx.oncomplete=()=>resolve(req.result);
    tx.onerror=tx.onabort=()=>reject(tx.error||Error('Storage unavailable'));
  });
}
export const remove=id=>op('readwrite',s=>s.delete(id));
function restore(job){
  for(const img of job?.images||[]){
    if(img.blob instanceof ArrayBuffer){
      img.blob=new Blob([img.blob],{type:img.type});
      delete img.type;
    }
  }
  return job;
}
export const get=async id=>restore(await op('readonly',s=>s.get(id)));
const recent=async()=>(await op('readonly',s=>s.getAll())).sort((a,b)=>b.created-a.created);
export const all=async()=>(await recent()).map(restore);
export async function save(job) {
  try {
    try {
      await op('readwrite',s=>s.put(job));
    } catch {
      // Some WebKit stores accept ArrayBuffers but reject File and Blob.
      const images=await Promise.all(job.images.map(async img=>({
        ...img,type:img.blob.type,blob:await img.blob.arrayBuffer()
      })));
      await op('readwrite',s=>s.put({...job,images}));
    }
    const jobs=await recent();
    for(const j of jobs.slice(8)) if(j.id!==job.id&&!j.key) await remove(j.id);
    return true;
  } catch {return false}
}
