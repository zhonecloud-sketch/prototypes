// Disposable in-memory end-to-end check of the harness, not a capacity result.
import {createServer} from 'node:http';
import {spawn} from 'node:child_process';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {fixture} from '../test/rust-fixture.mjs';
import {createService} from '../rust/node.mjs';
const key='9'.repeat(64),f=fixture();
const service=createService(f.db,{ACCOUNT_MODE:'test',ROOM_CAPACITY_LIMIT:'100',
  PERF_TEST_KEY_HASH:createHash('sha256').update(key).digest('hex'),PERF_TEST_UNTIL:String(Date.now()+3600000)});
const server=createServer(async(req,res)=>{
  const chunks=[];for await(const b of req)chunks.push(b);
  const response=await service(new Request('http://127.0.0.1:'+server.address().port+req.url,
    {method:req.method,headers:req.headers,...(req.method==='POST'?{body:Buffer.concat(chunks)}:{})}));
  res.writeHead(response.status,Object.fromEntries(response.headers));res.end(await response.text());
});
try{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const origin='http://127.0.0.1:'+server.address().port;
  const child=spawn(process.execPath,[fileURLToPath(new URL('./simulate.mjs',import.meta.url)),
    '--base',origin,'--origin',origin,'--runs','1','--levels','6','--rounds','1',
    '--client-source','../client/multiplayer.js','--output','work/perf-local-smoke','--key-stdin'],
    {stdio:['pipe','inherit','inherit'],windowsHide:true});
  child.stdin.end(JSON.stringify({key})+'\n');
  const code=await new Promise((resolve,reject)=>{child.on('exit',resolve);child.on('error',reject);});
  if(code!==0)throw Error('Local performance harness failed.');
  if(f.sqlite.prepare("SELECT count(*) AS n FROM players WHERE id LIKE 'perf-%'").get().n!==0)throw Error('Simulation accounts were not cleaned.');
  console.log('Local HTTP harness and account cleanup passed; see work/perf-local-smoke.');
}finally{await new Promise(resolve=>server.close(resolve));f.sqlite.close();}
