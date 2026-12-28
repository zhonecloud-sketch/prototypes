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
export const get=id=>op('readonly',s=>s.get(id));
export const all=async()=>(await op('readonly',s=>s.getAll())).sort((a,b)=>b.created-a.created);
export async function save(job) {
  try {
    await op('readwrite',s=>s.put(job));
    const jobs=await all();
    for(const j of jobs.slice(8)) if(j.id!==job.id&&!j.key) await remove(j.id);
    return true;
  } catch {return false}
}
