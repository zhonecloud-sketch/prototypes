// Real HTTPS, real clock and the application's actual multiplayer controller.
// Credentials stay in memory. Reports contain no bearer tokens or owner keys.
import {parseArgs} from 'node:util';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {createHash,randomUUID,webcrypto} from 'node:crypto';
import {createInterface} from 'node:readline';
import {runInNewContext} from 'node:vm';
import {monitorEventLoopDelay} from 'node:perf_hooks';
import os from 'node:os';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

export const thresholds={pollP95Ms:2000,pollP99Ms:5000,betP95Ms:1500,
  betP99Ms:4000,maximumFreshGapMs:6500,minimumPollCompletion:0.8};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const sha=value=>createHash('sha256').update(value).digest('hex');
export function percentile(values,p){const a=[...values].sort((a,b)=>a-b);return a.length?a[Math.max(0,Math.ceil(a.length*p)-1)]:0;}
export function payout(bet,number){
  const red=[1,3,5,7,9,12,14,16,18,19,21,23,25,27,30,32,34,36];
  if(bet.id==='red')return red.includes(number)?bet.amount*2:0;
  if(bet.id==='even')return number!==0&&number%2===0?bet.amount*2:0;
  if(/^n:\d+$/.test(bet.id))return Number(bet.id.slice(2))===number?bet.amount*36:0;
  throw Error('Simulation payout checker does not support '+bet.id);
}
export function verifyWallet(player,records,accepted){
  const problems=[],seen=new Set();let expected=10000;
  for(const record of records){
    const key=record.roomId+':'+record.roundId;
    if(seen.has(key))problems.push('Duplicate settlement '+key);seen.add(key);
    const stake=record.bets.reduce((n,b)=>n+b.amount,0);
    const returned=record.bets.reduce((n,b)=>n+payout(b,record.number),0);
    if(record.stake!==stake||record.returned!==returned||record.net!==returned-stake)problems.push('Incorrect payout '+key);
    expected+=returned-stake;
    for(const action of accepted.filter(a=>a.roundId===record.roundId)){
      if(!record.bets.some(b=>b.group===action.requestId))problems.push('Accepted wager missing '+key);
    }
  }
  const profile=typeof player.profile==='string'?JSON.parse(player.profile):player.profile;
  const pending=profile.game?.wager;
  if(pending&&!pending.settled)expected-=pending.bets.reduce((n,b)=>n+b.amount,0);
  if(player.balance!==expected)problems.push(`Wallet ${player.balance}, expected ${expected}`);
  for(const action of accepted){
    if(!records.some(r=>r.roundId===action.roundId)&&pending?.roundId!==action.roundId)problems.push('Accepted round disappeared '+action.roundId);
  }
  return problems;
}

async function mapLimit(items,limit,work){
  let next=0;const result=[];
  await Promise.all(Array.from({length:Math.min(limit,items.length)},async()=>{
    for(;;){const i=next++;if(i>=items.length)return;result[i]=await work(items[i],i);}
  }));return result;
}
function summary(stats){
  const out={};
  for(const [action,items]of Object.entries(stats.requests)){
    const good=items.filter(x=>x.ok),times=good.map(x=>x.ms);
    out[action]={requests:items.length,errors:items.filter(x=>!x.ok&&!x.cancelled).length,
      cancelled:items.filter(x=>x.cancelled).length,p50Ms:percentile(times,.5),
      p95Ms:percentile(times,.95),p99Ms:percentile(times,.99),
      databaseP95Ms:percentile(good.map(x=>x.dbMs),.95),
      statementsP50:percentile(good.map(x=>x.statements),.5),
      statuses:items.reduce((a,x)=>(a[x.status||'network']=(a[x.status||'network']||0)+1,a),{})};
  }return out;
}
async function main(){
  const {values}=parseArgs({options:{base:{type:'string'},origin:{type:'string'},
    'client-source':{type:'string',default:'../client/multiplayer.js'},runs:{type:'string',default:'5'},
    levels:{type:'string',default:'30,60,120,240,480,600'},rounds:{type:'string',default:'3'},
    output:{type:'string',default:'perf/results/'+new Date().toISOString().replace(/[:.]/g,'-')},
    'key-stdin':{type:'boolean'},'probe-disabled':{type:'boolean'},'cleanup-run':{type:'string'},deployment:{type:'string',default:'unspecified'},
    'source-commit':{type:'string',default:'unspecified'}}});
  const base=new URL(values.base),origin=new URL(values.origin).origin;
  if(base.protocol!=='https:'&&!['localhost','127.0.0.1'].includes(base.hostname))throw Error('Use HTTPS for a remote simulation.');
  const runs=Number(values.runs),rounds=Number(values.rounds),levels=values.levels.split(',').map(Number);
  if(!Number.isInteger(runs)||runs<1||runs>5||!Number.isInteger(rounds)||rounds<1||rounds>120||levels.some((n,i)=>!Number.isInteger(n)||n<1||n>600||(i&&n<=levels[i-1])))throw Error('Use 1–5 runs, 1–120 rounds and increasing levels within 600 players.');
  let key=process.env.PERF_TEST_KEY;
  if(values['key-stdin']){
    if(process.stdin.isTTY)process.stdin.setRawMode(true);
    process.stdout.write('Ready for performance key JSON on stdin (not echoed).\n');
    const reader=createInterface({input:process.stdin,terminal:false});
    for await(const line of reader){key=JSON.parse(line).key;reader.close();break;}
    if(process.stdin.isTTY)process.stdin.setRawMode(false);
    process.stdin.pause();
  }
  if(!/^[a-f0-9]{64}$/.test(key||''))throw Error('Supply the temporary owner key in PERF_TEST_KEY or with --key-stdin.');
  const sourcePath=values['client-source'];
  const source=/^https?:/.test(sourcePath)?await(await fetch(sourcePath)).text():await readFile(resolve(sourcePath),'utf8');
  if(!source.includes('export function createMultiplayer('))throw Error('Client source does not contain the expected multiplayer controller.');
  const stripped=source.replace(/^import .*\r?\n/gm,'').replaceAll('export ','');
  let collecting=null,offset=0,interrupted=false;const timers=new Set();
  const factory=runInNewContext('(function(account,accountRequest){'+stripped+';return createMultiplayer;})',{
    crypto:webcrypto,AbortController,Date,Math,document:{dispatchEvent(){}},CustomEvent:class{},
    setInterval(fn,ms){const id=setInterval(fn,ms);timers.add(id);return id;},
    clearInterval(id){clearInterval(id);timers.delete(id);}
  });
  const output=resolve(values.output);await mkdir(output,{recursive:true});
  const report={format:1,startedAt:new Date().toISOString(),target:base.origin,origin,
    deployment:values.deployment,backendSource:values['source-commit'],database:base.hostname.endsWith('.chatgpt.site')?'Sites D1':'externally specified backend',
    serverHardware:'Physical CPU/RAM/disk not exposed by Sites; not the load-generator hardware below.',
    generator:{platform:os.platform(),release:os.release(),arch:os.arch(),node:process.version,
      cpu:os.cpus()[0]?.model,logicalCpus:os.cpus().length,totalMemoryBytes:os.totalmem()},
    client:{source:sourcePath,sha256:sha(source),mode:'Actual multiplayer controller, Node DOM stubs; no 3D renderer or physical phone.'},
    transport:'Real HTTPS via Node fetch; per-client CORS preflight emulated, not browser HTTP connection management.',
    warmup:'Admission plus the remainder of its round, then one full round before measurement.',
    thresholds,levels,roundsPerLevel:rounds,authentication:'Pre-provisioned labelled sessions; password/signup throughput excluded.',runs:[]};
  async function wire(p,action,body,extra={},options={}){
    const start=performance.now(),current=collecting;let status=0,cancelled=false,ok=false,dbMs=0,statements=0;
    try{
      if(p!==owner){
        const method=action==='session'?'GET':'POST',cacheKey=method+':'+action;
        p.preflights??=new Map();
        if((p.preflights.get(cacheKey)||0)<Date.now()){
          const preflight=await fetch(new URL('/api/account/'+action,base),{method:'OPTIONS',headers:{Origin:origin,
            'Access-Control-Request-Method':method,'Access-Control-Request-Headers':'authorization,content-type,x-atelier-client,x-atelier-request'},signal:AbortSignal.timeout(12000)});
          if(preflight.status!==204||preflight.headers.get('access-control-allow-origin')!==origin)throw Error('Browser preflight failed for '+action);
          await preflight.arrayBuffer();p.preflights.set(cacheKey,Date.now()+600000);
        }
      }
      const response=await fetch(new URL('/api/account/'+action,base),{method:action==='session'?'GET':'POST',headers:{Origin:origin,
        'Content-Type':'application/json','X-Atelier-Request':'1','X-Atelier-Client':p.clientId,
        Authorization:'Bearer '+p.token,...extra},body:action==='session'?undefined:JSON.stringify(body),
        signal:options.signal?AbortSignal.any([AbortSignal.timeout(12000),options.signal]):AbortSignal.timeout(12000)});
      status=response.status;
      const timing=response.headers.get('server-timing')||'';
      dbMs=Number(timing.match(/db;dur=([\d.]+)/)?.[1]||0);statements=Number(timing.match(/desc="(\d+) statements"/)?.[1]||0);
      const data=await response.json();
      if(options.signal?.aborted)throw new DOMException('Request cancelled','AbortError');
      if(!response.ok)throw Object.assign(Error(data.error||'HTTP '+status),{status});
      if(data.room){offset=data.room.serverTime-Date.now();p.latest=data.room;p.receivedAt=Date.now();}
      if(action==='room-bet'&&!p.accepted.some(a=>a.requestId===body.requestId))p.accepted.push({...body});
      ok=true;
      return data;
    }catch(error){cancelled=!!options.signal?.aborted;if(!cancelled&&current)current.errors.push({action,status,message:error.message});throw error;}
    finally{if(current)(current.requests[action]||=[]).push({ms:Math.round(performance.now()-start),status,ok,cancelled,dbMs,statements});}
  }
  const owner={clientId:randomUUID(),token:key};
  async function control(run,operation,body={}){return wire(owner,'perf-control',{run,operation,...body});}
  if(values['probe-disabled']){
    try{await control(randomUUID(),'inspect',{offset:0,count:1});throw Error('Performance controls unexpectedly remain enabled.');}
    catch(error){if(error.status!==403)throw error;console.log(JSON.stringify({performanceControlsDisabled:true,status:403}));return;}
  }
  const serverNow=()=>Date.now()+offset;
  const save=async()=>{report.updatedAt=new Date().toISOString();await writeFile(output+'/summary.json',JSON.stringify(report,null,2)+'\n');};
  function client(credentials){
    const p={...credentials,accepted:[],scheduled:new Set(),account:{player:{id:credentials.id}},receivedAt:0};
    const create=factory(p.account,async(action,body,headers,options)=>{
      const d=await wire(p,action,body,headers,options);if(d.player)p.account.player=d.player;return d;
    });
    p.multi=create({received(room){p.latest=room;p.receivedAt=Date.now();},
      error(message){if(collecting)collecting.controllerErrors.push(message);},disconnected(){p.disconnected=true;},updated(){}});
    return p;
  }
  async function audit(run,players){
    const problems=[];let records=0;
    for(let i=0;i<players.length;i+=10){
      const data=await control(run,'inspect',{offset:i,count:Math.min(10,players.length-i)});
      for(const row of data.players){const p=players.find(p=>p.id===row.id);const own=data.records.filter(r=>r.player_id===row.id).map(r=>JSON.parse(r.record));records+=own.length;
        problems.push(...verifyWallet(row,own,p.accepted).map(message=>({player:row.id,message})));}
      if(data.players.length!==Math.min(10,players.length-i))problems.push({message:'Simulation player missing from database'});
    }return {records,problems};
  }
  async function cleanup(run,players){
    // Stop scheduling wagers, allow accepted wagers their normal settlement,
    // then remove only this run's explicitly labelled accounts.
    collecting=null;
    console.log('Draining accepted wagers and cleaning '+players.length+' simulation accounts.');
    for(let attempt=0;attempt<25;attempt++){
      let pending=0;
      await mapLimit(players,8,async p=>{try{const d=await wire(p,'session',{});if(d.player?.profile.game?.wager?.settled===false)pending++;}catch{pending++;}});
      if(!pending)break;await sleep(1500);
    }
    await mapLimit(players,8,async p=>{try{await p.multi?.leave();}catch{}});
    for(let i=0;i<600;i+=10)await control(run,'purge',{offset:i,count:10});
    return control(run,'finish');
  }
  process.once('SIGINT',()=>{interrupted=true;console.log('Stopping new wagers and cleaning simulation accounts.');});
  if(values['cleanup-run']){
    // Recover only this labelled run after an interrupted prior invocation.
    const run=values['cleanup-run'];
    for(let attempt=0;attempt<25;attempt++){
      let pending=0;
      for(let i=0;i<600;i+=3)pending+=(await control(run,'recover',{offset:i,count:Math.min(3,600-i)})).pending;
      if(!pending)break;await sleep(1500);
    }
    for(let i=0;i<600;i+=10)await control(run,'purge',{offset:i,count:10});
    console.log(JSON.stringify(await control(run,'finish')));return;
  }
  for(let repetition=1;repetition<=runs&&!interrupted;repetition++){
    const run=randomUUID(),result={repetition,run,startedAt:new Date().toISOString(),stages:[]},players=[];
    report.runs.push(result);let active=0;
    try{
      result.configuration=await control(run,'start',{maxRooms:100});
      console.log(`Run ${repetition}/${runs}: ${run}`);await save();
      for(const count of levels){
        if(interrupted)break;
        while(players.length<count){const n=Math.min(10,count-players.length),data=await control(run,'seed',{offset:players.length,count:n});players.push(...data.clients.map(client));}
        let stats={requests:{},errors:[],controllerErrors:[]};collecting=stats;
        const stage={players:count,startedAt:new Date().toISOString()};result.stages.push(stage);
        console.log(`Run ${repetition}: joining ${count} players`);
        const admitted=await mapLimit(players.slice(active,count),8,async p=>{try{await p.multi.join();return true;}catch{return false;}});
        active=count;
        if(admitted.some(x=>!x)){stage.admissionFailed=true;stage.requests=summary(stats);stage.passed=false;collecting=null;await save();break;}
        stage.admission=summary(stats);
        const firstRound=Math.floor(serverNow()/30000)+2,end=(firstRound+rounds)*30000+500;
        stage.firstRound=firstRound;stage.rounds=rounds;
        console.log(`Run ${repetition}, ${count} players: warming until the next full measured round`);
        while(serverNow()<firstRound*30000&&!interrupted)await sleep(50);
        stage.warmup=summary(stats);stage.measurementStartAt=new Date().toISOString();
        stats={requests:{},errors:[],controllerErrors:[]};collecting=stats;
        const started=performance.now(),cpu=process.cpuUsage(),loop=monitorEventLoopDelay({resolution:20});loop.enable();
        let maxGap=0,lastProgress=0,stale=0;const stalePlayers=new Set(),inflight=new Set();
        while(serverNow()<end&&!interrupted){
          const now=serverNow();
          for(let i=0;i<count;i++){
            const p=players[i],gap=Date.now()-p.receivedAt;maxGap=Math.max(maxGap,gap);
            if(gap>6500){stale++;stalePlayers.add(p.id);}
            const room=p.latest;if(!room||room.round.id<firstRound||room.round.id>=firstRound+rounds)continue;
            const elapsed=now-room.round.start;
            const schedule=[{at:2000+(i%5)*350,id:'red',amount:25},
              {at:9000+(i%5)*300,id:'even',amount:10},{at:17500,id:'n:'+(i%37),amount:5}];
            for(let b=0;b<schedule.length;b++){
              const key=room.round.id+':'+b,bet=schedule[b];
              if(elapsed<bet.at||elapsed>=19500||p.scheduled.has(key)||p.multi.busy||!p.multi.fresh)continue;
              p.scheduled.add(key);
              const task=p.multi.bet('add',[{id:bet.id,amount:bet.amount}],room.round.id,room.roomId).then(async()=>{
                if(i%20===0&&b===0){const accepted=p.accepted.findLast(a=>a.roundId===room.round.id);if(accepted)await wire(p,'room-bet',accepted);}
              }).catch(()=>{}).finally(()=>inflight.delete(task));inflight.add(task);break;
            }
          }
          if(stats.errors.length>=5){stage.abortReason='At least five game requests failed; stopped further load escalation.';break;}
          if(Date.now()-lastProgress>10000){lastProgress=Date.now();console.log(`Run ${repetition}, ${count} players: ${Math.max(0,Math.ceil((end-now)/1000))} seconds left`);}
          await sleep(50);
        }
        await Promise.allSettled([...inflight]);collecting=null;loop.disable();
        stage.elapsedSeconds=Math.round((performance.now()-started)/10)/100;
        const used=process.cpuUsage(cpu);stage.generator={cpuCoresUsed:(used.user+used.system)/(stage.elapsedSeconds*1e6),rssBytes:process.memoryUsage().rss,eventLoopP99Ms:loop.percentile(99)/1e6};
        stage.maxFreshGapMs=maxGap;stage.stalePlayers=stalePlayers.size;stage.staleObservations=stale;
        stage.requests=summary(stats);stage.errors=stats.errors.slice(0,30);stage.controllerErrors=[...new Set(stats.controllerErrors)].slice(0,15);
        stage.integrity=await audit(run,players);
        const poll=stage.requests['room-poll']||{},bet=stage.requests['room-bet']||{};
        stage.expectedAcceptedActions=count*rounds*3;
        stage.acceptedActions=players.reduce((n,p)=>n+p.accepted.filter(a=>a.roundId>=firstRound&&a.roundId<firstRound+rounds).length,0);
        stage.pollCompletion=(poll.requests-(poll.errors||0)-(poll.cancelled||0))/(count*stage.elapsedSeconds/2);
        stage.passed=!interrupted&&!stage.abortReason&&stats.errors.length===0&&stage.integrity.problems.length===0&&stage.stalePlayers===0&&players.every(p=>!p.disconnected)
          &&poll.p95Ms<=thresholds.pollP95Ms&&poll.p99Ms<=thresholds.pollP99Ms
          &&bet.p95Ms<=thresholds.betP95Ms&&bet.p99Ms<=thresholds.betP99Ms
          &&stage.acceptedActions===stage.expectedAcceptedActions&&stage.pollCompletion>=thresholds.minimumPollCompletion
          &&stage.generator.eventLoopP99Ms<100&&stage.generator.cpuCoresUsed<.85;
        console.log(`Run ${repetition}: ${count} players ${stage.passed?'PASS':'FAIL'}; poll p95 ${poll.p95Ms} ms; bet p95 ${bet.p95Ms} ms; wallet errors ${stage.integrity.problems.length}`);
        await writeFile(output+`/run-${repetition}.json`,JSON.stringify(result,null,2)+'\n');await save();
        if(!stage.passed)break;
      }
    }catch(error){result.error=error.message;console.error('Run '+repetition+': '+error.message);}
    finally{
      try{result.cleanup=await cleanup(run,players);}catch(error){result.cleanupError=error.message;interrupted=true;console.error('Cleanup requires --cleanup-run '+run+': '+error.message);}
      for(const id of timers)clearInterval(id);timers.clear();collecting=null;
      result.highestPassingPlayers=Math.max(0,...result.stages.filter(s=>s.passed).map(s=>s.players));
      result.finishedAt=new Date().toISOString();await writeFile(output+`/run-${repetition}.json`,JSON.stringify(result,null,2)+'\n');await save();
    }
  }
  report.finishedAt=new Date().toISOString();report.commonPassingPlayers=report.runs.length===runs?Math.min(...report.runs.map(r=>r.highestPassingPlayers)):0;
  report.ceilingReached=report.commonPassingPlayers===levels.at(-1);report.interrupted=interrupted;
  await save();console.log(JSON.stringify({output,runs:report.runs.length,commonPassingPlayers:report.commonPassingPlayers,ceilingReached:report.ceilingReached,interrupted}));
  if(interrupted||report.runs.some(r=>r.error||r.cleanupError))process.exitCode=1;
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))main().catch(error=>{console.error(error.message);process.exitCode=1;});
