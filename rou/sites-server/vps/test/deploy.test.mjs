import test from 'node:test';
import assert from 'node:assert/strict';
import {readdir} from 'node:fs/promises';
import {createManager} from '../manager.mjs';
import {includeEntry} from '../release.mjs';
import {deploy,validateDeployment,shellQuote,transport} from '../deploy.mjs';
import {run} from '../process.mjs';
import {httpServer} from '../app.mjs';

const input={host:'203.0.113.10',user:'root',port:'22',directory:'/opt/atelier-roulette',domain:'api.example.com',origin:'https://frontend.example.com'};
const release={name:'atelier-vps-test',archive:'C:/example/release.tar.gz',sha256:'a'.repeat(64),files:1};

test('imports and readiness do not create a release; secrets/data are excluded',async()=>{
  const releases=()=>readdir(new URL('../../releases/',import.meta.url)).catch(error=>{if(error.code==='ENOENT')return [];throw error;});
  const before=await releases();
  await import('../release.mjs?verify-no-side-effects');
  assert.deepEqual(await releases(),before);
  for(const name of ['.env','.env.local','data','backups','node_modules','.test-runtime','.deploy-state'])assert.equal(includeEntry(name),false,name);
  assert.equal(includeEntry('.env.example'),true);assert.equal(includeEntry('manager.mjs'),true);
});

test('deployment rejects shell injection and invalid destination/configuration',()=>{
  for(const bad of [{host:'-oProxyCommand=oops'},{host:'vps; touch /tmp/x'},{user:'root;id'},{port:'0'},{directory:'/etc'},{directory:'/opt/../etc'},{domain:'https://api.example.com'},{origin:'https://frontend.example.com/page'},{origin:'http://frontend.example.com'},{ADMIN_KEY_HASH:'private-key'},{ADMIN_EMAILS:'hi\nPOSTGRES_PASSWORD=x'}]){
    assert.throws(()=>validateDeployment({...input,...bad}));
  }
  assert.equal(validateDeployment(input).domain,'api.example.com');
  assert.equal(shellQuote("a'b"),"'a'\\''b'");
});

test('SSH uses a trusted host key, noninteractive credentials and safe argument arrays',async()=>{
  let call;
  await transport({host:input.host,user:'operator',port:2222,key:'C:/path with spaces/id_key'},async(...args)=>{call=args;return '';}).ssh('echo ready','private stdin');
  assert.equal(call[0],'ssh');assert.ok(call[1].includes('StrictHostKeyChecking=yes'));assert.ok(call[1].includes('BatchMode=yes'));
  assert.ok(call[1].includes('C:/path with spaces/id_key'));assert.ok(call[1].includes('2222'));
  assert.equal(call[2].input,'private stdin');assert.ok(!call[1].join(' ').includes('private stdin'));
});

function mocked(options={}){
  const calls=[],logs=[];
  const execute=async(file,args,settings)=>{
    calls.push({file,args,settings});
    if(args.at(-1).includes('mktemp'))return '/tmp/atelier-upload.ABC123\n';
    if(args.at(-1).includes(' -s -- ')&&options.installFails)throw Error('Installation failed');
    return '';
  };
  let packages=0;
  const packageRelease=async()=>{packages++;calls.push({file:'package'});return release;};
  const send=async url=>{
    calls.push({file:'fetch',url});
    if(url.endsWith('/api/account/session'))return Response.json({verificationMode:options.verificationMode||'screen'});
    return url.endsWith('/healthz')
      ?Response.json({ok:!options.badHealth,backend:'rust',database:'postgresql',release:options.oldRelease?'previous-release':release.name})
      :new Response(null,{status:204,headers:{'Access-Control-Allow-Origin':options.badCors?'https://other.example':input.origin}});
  };
  return {calls,logs,execute,packageRelease,send,log:value=>logs.push(value),count:()=>packages};
}

test('deployment makes a fresh package per request, transfers, installs, then verifies HTTPS and CORS',async()=>{
  const mock=mocked();
  const result=await deploy({...input,ADMIN_KEY_HASH:'b'.repeat(64)},mock);
  assert.equal(mock.count(),1);assert.equal(result.url,'https://api.example.com');
  assert.equal(mock.calls[0].file,'ssh');assert.equal(mock.calls[1].file,'package');
  const upload=mock.calls.find(call=>call.file==='scp');assert.ok(upload.args.includes(release.archive));
  const settings=mock.calls.find(call=>call.settings?.input?.startsWith('{'));
  assert.equal(JSON.parse(settings.settings.input).ADMIN_KEY_HASH,'b'.repeat(64));
  assert.ok(!settings.args.join(' ').includes('b'.repeat(64)));
  const installer=mock.calls.find(call=>call.settings?.input?.startsWith('#!/usr/bin/env bash'));
  assert.match(installer.args.at(-1),/bash -s --/);assert.ok(installer.args.at(-1).includes(release.sha256));
  assert.equal(mock.calls.at(-1).file,'fetch');assert.match(mock.logs.join(''),/Passed: PostgreSQL/);
  await deploy(input,mock);assert.equal(mock.count(),2);
});

test('failed install/health/CORS cannot report deployment success',async()=>{
  for(const option of ['installFails','badHealth','badCors','oldRelease']){
    const mock=mocked({[option]:true});await assert.rejects(deploy(input,mock));
    assert.doesNotMatch(mock.logs.join(''),/Passed: PostgreSQL/);
    if(option==='installFails')assert.ok(!mock.calls.some(call=>call.file==='fetch'));
  }
});

test('migration verifies on-screen account verification without delivery credentials',async()=>{
  const mock=mocked(),result=await deploy(input,mock);assert.equal(result.verificationMode,'screen');
  const settings=JSON.parse(mock.calls.find(call=>call.settings?.input?.startsWith('{')).settings.input);
  assert.deepEqual(Object.keys(settings).sort(),['API_DOMAIN','FRONTEND_ORIGIN']);
  assert.ok(mock.calls.some(call=>call.url?.endsWith('/api/account/session')));
  await assert.rejects(deploy(input,mocked({verificationMode:'obsolete'})),/on-screen registration/);
});

test('process runner keeps stdout separate and fails on a nonzero exit',async()=>{
  const logs=[];
  assert.equal(await run(process.execPath,['-e',"process.stderr.write('notice');process.stdout.write('value')"],{log:value=>logs.push(value)}),'value');
  assert.match(logs.join(''),/notice/);
  await assert.rejects(run(process.execPath,['-e',"console.error('failure');process.exit(4)"]),/failed \(4\).*failure/s);
});

test('health reports the running release and rejects a failed database',async()=>{
  let failing=false;
  const server=httpServer({query:async()=>{if(failing)throw Error('test unavailable');}},{VPS_RELEASE_ID:'current-release'});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const url=`http://127.0.0.1:${server.address().port}/healthz`;
  try{
    assert.deepEqual(await (await fetch(url)).json(),{ok:true,backend:'rust',database:'postgresql',release:'current-release'});
    failing=true;assert.equal((await fetch(url)).status,503);
  }finally{server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
});

test('GUI API rejects foreign sites, requires private token, and permits only one action at a time',async()=>{
  let finish;
  const manager=createManager({actions:{package:()=>new Promise(resolve=>{finish=resolve;})}});
  await new Promise(resolve=>manager.server.listen(0,'127.0.0.1',resolve));
  const origin=`http://127.0.0.1:${manager.server.address().port}`;
  const headers={'X-Atelier-Token':manager.token,Origin:origin,'Content-Type':'application/json'};
  try{
    assert.equal((await fetch(origin+'/api/status')).status,403);
    assert.equal((await fetch(origin+'/api/status',{headers:{...headers,Origin:'https://foreign.example'}})).status,403);
    assert.equal((await fetch(origin+'/api/status',{headers})).status,200);
    assert.equal((await fetch(origin+'/api/action',{method:'POST',headers,body:JSON.stringify({action:'connection',input:{host:'bad;host'}})})).status,400);
    const body=JSON.stringify({action:'package'});
    assert.equal((await fetch(origin+'/api/action',{method:'POST',headers,body})).status,202);
    assert.equal((await fetch(origin+'/api/action',{method:'POST',headers,body})).status,409);
    finish(release);
    for(let i=0;i<20&&manager.state.job.status==='running';i++)await new Promise(resolve=>setTimeout(resolve,5));
    assert.equal(manager.state.job.status,'success');assert.equal(manager.state.job.result.archive,release.archive);
  }finally{manager.server.closeAllConnections();await new Promise(resolve=>manager.server.close(resolve));}
});
