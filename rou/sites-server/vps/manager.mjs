import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {randomBytes,timingSafeEqual} from 'node:crypto';
import {spawn} from 'node:child_process';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {createRelease} from './release.mjs';
import {localStatus,checkConnection,deploy,validateConnection,validateDeployment} from './deploy.mjs';
import {run} from './process.mjs';

export function createManager({readiness=null,actions={}}={}){
  const token=randomBytes(32).toString('hex');
  const state={readiness,job:{status:'idle',action:'',log:'',result:null}};
  const handlers={
    package:(_,log)=>createRelease({log}),
    connection:(input,log)=>checkConnection(input,{log}),
    deploy:(input,log)=>deploy(input,{log}),
    rust:(_,log)=>run(process.execPath,[fileURLToPath(new URL('./build-wasm.mjs',import.meta.url))],{log}),
    ...actions
  };
  const server=createServer({requestTimeout:15000},async(req,res)=>{
    const json=(code,value)=>{res.writeHead(code,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(value));};
    try{
      const origin=`http://127.0.0.1:${server.address().port}`;
      if(req.headers.host!==new URL(origin).host){json(403,{error:'Invalid local host.'});return;}
      const path=new URL(req.url,origin).pathname;
      if(path.startsWith('/api/')){
        const supplied=Buffer.from(String(req.headers['x-atelier-token']||''));
        if(supplied.length!==token.length||!timingSafeEqual(supplied,Buffer.from(token))||req.headers.origin&&req.headers.origin!==origin){json(403,{error:'Open the manager using its private launch link.'});return;}
        if(req.method==='GET'&&path==='/api/status'){json(200,state);return;}
        if(req.method==='POST'&&path==='/api/action'){
          if(req.headers.origin!==origin||!req.headers['content-type']?.startsWith('application/json')){json(403,{error:'Invalid local request.'});return;}
          let body='';
          for await(const chunk of req){body+=chunk;if(Buffer.byteLength(body)>65536){json(413,{error:'Request is too large.'});return;}}
          const {action,input={}}=JSON.parse(body);
          if(!Object.hasOwn(handlers,action)){json(400,{error:'Unknown action.'});return;}
          if(state.job.status==='running'){json(409,{error:'Wait for the current action to finish.'});return;}
          if(action==='connection')validateConnection(input);
          if(action==='deploy')validateDeployment(input);
          state.job={status:'running',action,log:'',result:null};
          const secrets=Object.entries(input).filter(([key])=>/password|secret|token/i.test(key)).map(([,value])=>String(value||'')).filter(Boolean);
          const log=value=>{let safe=String(value);for(const secret of secrets)safe=safe.replaceAll(secret,'[hidden]');state.job.log=(state.job.log+safe).slice(-100000);};
          json(202,{started:true});
          Promise.resolve().then(()=>handlers[action](input,log)).then(result=>{
            state.job.result=result||null;state.job.status='success';
            log(action==='package'?'Package created. No files were transferred.\n':action==='rust'?'Rust module rebuilt. No package created.\n':'Action completed.\n');
          }).catch(error=>{
            state.job.status='failed';log(error.message+'\n');
            if(/Host key verification failed|REMOTE HOST IDENTIFICATION HAS CHANGED/i.test(error.message))log('Verify this VPS fingerprint with your provider and add it to your SSH known_hosts before retrying.\n');
            if(/Permission denied|sudo.*password/i.test(error.message))log('Use an SSH key loaded into your agent, and root or passwordless sudo access.\n');
          }).finally(async()=>{state.readiness=await localStatus();});
          return;
        }
        json(404,{error:'Not found.'});return;
      }
      const files={'/':['manager.html','text/html; charset=utf-8'],'/manager.js':['manager.js','text/javascript; charset=utf-8'],'/manager.css':['manager.css','text/css; charset=utf-8']};
      if(req.method!=='GET'||!Object.hasOwn(files,path)){json(404,{error:'Not found.'});return;}
      const [file,type]=files[path];
      res.writeHead(200,{'Content-Type':type,'Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"});
      res.end(await readFile(new URL('./manager-ui/'+file,import.meta.url)));
    }catch(error){json(400,{error:error.message});}
  });
  return {server,token,state};
}

if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  if(Number(process.versions.node.split('.')[0])<24)throw Error('Install Node.js 24 or later.');
  const {server,token}=createManager({readiness:await localStatus()});
  server.listen(0,'127.0.0.1',()=>{
    const url=`http://127.0.0.1:${server.address().port}/#${token}`;
    console.log('Atelier VPS Manager: '+url+'\nKeep this window open while using the manager.');
    if(!process.argv.includes('--no-open')){
      const child=process.platform==='win32'
        ?spawn('powershell.exe',['-NoProfile','-Command',`Start-Process '${url}'`],{windowsHide:true,stdio:'ignore'})
        :spawn('xdg-open',[url],{stdio:'ignore'});
      child.on('error',()=>console.log('Open the local link above in your browser.'));
    }
  });
}
