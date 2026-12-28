// Submit a bundled reference through the same API that the GitHub Pages UI uses.
// This test sends only public procedural example images. It never logs read keys.
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash,randomBytes,randomUUID} from 'node:crypto';
import {setTimeout as pause} from 'node:timers/promises';
import {join} from 'node:path';
const [engine='sculta',name='pico',count='4',directory='charbuilder/test-results']=process.argv.slice(2);
if(!['pico','mika','button','sprout','orbit'].includes(name)||!['sculta','build123d'].includes(engine)||!['1','2','3','4'].includes(count)) throw Error('Choose one example and an installed builder.');
const host='https://charbuilder.zhonecloud.chatgpt.site';
const origin='https://zhonecloud-sketch.github.io';
const id=randomUUID(), key=randomBytes(32).toString('hex'),start=Date.now();
const form=new FormData();
for(const [param,value] of Object.entries({id,key,engine,depth:100,guided:true}))form.set(param,String(value));
for(const [suffix,angle] of [['',0],['-right',90],['-back',180],['-left',-90]].slice(0,Number(count))){
  const input=await readFile('charbuilder/assets/'+name+suffix+'.png');
  form.append('image',new Blob([input],{type:'image/png'}),'view');
  form.append('angle',String(angle));
}
const post=async(path,body,expect=200)=>{
  const response=await fetch(host+'/api/jobs'+path,{method:'POST',body,headers:{Origin:origin},redirect:'manual',signal:AbortSignal.timeout(80000)});
  const cors=response.headers.get('access-control-allow-origin');
  if(response.status!==expect||cors!==origin)throw Error('Build API returned '+response.status+' expected '+expect+' for '+path+' CORS '+cors+' '+(await response.text()).slice(0,175));
  return response;
};
console.log(engine,name,count,id);
console.log('accepted',(await (await post('',form,202)).json()).status);
await post('/'+id,'0'.repeat(64),404);
await post('/'+id+'/model',key,409);
let previous='',failures=0;
while(Date.now()-start<20*60*1000){
  try{
    const job=await (await post('/'+id,key)).json();
    if(previous!==job.status)console.log(Math.round((Date.now()-start)/1000)+'s',job.status);
    previous=job.status;
    if(job.status==='failed')throw Error(job.error);
    if(job.status==='complete'){
      const glb=Buffer.from(await (await post('/'+id+'/model',key)).arrayBuffer());
      if(glb.byteLength!==job.bytes||createHash('sha256').update(glb).digest('hex')!==job.checksum)throw Error('Digest mismatch');
      const doc=JSON.parse(glb.subarray(20,20+glb.readUInt32LE(12)));
      const m=doc.asset.extras;
      if(m.engine!==engine||m.views.length!==Number(count)||m.threshold!==.95||!m.passed||m.parts.length!==doc.nodes.length||m.parts.some(p=>p.fit<.95))throw Error('The model needs review');
      await mkdir(directory,{recursive:true});
      const file=join(directory,engine+'-'+name+'-'+count+'.glb');
      await writeFile(file,glb);await writeFile(file+'.credit.txt','Creator: zhone\n');
      console.log('verified',name,glb.byteLength,m.triangles,m.parts.length,m.fit,job.checksum);
      break;
    }
    failures=0;
  }catch(e){
    if(previous==='failed'||previous==='complete'||++failures>3)throw e;
    console.error(e.message);
  }
  await pause(3500);
}
if(previous!=='complete')throw Error('The public job did not complete.');
