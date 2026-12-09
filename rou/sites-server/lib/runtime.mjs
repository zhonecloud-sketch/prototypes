export const CHUNK_SIZE=4000;
export async function readRuntime(db){
  const row=await db.prepare("SELECT value FROM runtime_state WHERE key='room'").bind().first();
  return row?JSON.parse(row.value):{running:true,source:'crypto',datasetId:null,startRound:0,startIndex:0};
}
export async function writeRuntime(db,state){
  await db.prepare("INSERT INTO runtime_state (key,value) VALUES ('room',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").bind(JSON.stringify(state)).run();
}
export async function recordedNumber(db,state,roundId){
  if(state.source!=='recorded'||roundId<state.startRound)return null;
  const dataset=await db.prepare('SELECT * FROM rng_datasets WHERE id=? AND ready=1').bind(state.datasetId).first();
  if(!dataset)throw Object.assign(Error('The selected RNG database is unavailable. Stop the room and select a source.'),{status:503});
  const index=(state.startIndex+roundId-state.startRound)%dataset.count;
  const chunk=await db.prepare('SELECT numbers FROM rng_chunks WHERE dataset_id=? AND chunk_index=?').bind(dataset.id,Math.floor(index/CHUNK_SIZE)).first();
  if(!chunk)throw Object.assign(Error('The RNG database has a missing chunk.'),{status:503});
  return JSON.parse(chunk.numbers)[index%CHUNK_SIZE];
}
