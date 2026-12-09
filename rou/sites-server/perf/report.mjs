import {readFile,writeFile} from 'node:fs/promises';
import {relative,dirname,resolve} from 'node:path';
const input=resolve(process.argv[2]),output=resolve(process.argv[3]||'server_perf.md');
const data=JSON.parse(await readFile(input,'utf8'));
if(!data.finishedAt||data.runs.length!==5||data.interrupted)throw Error('Generate the final report only from a completed five-run campaign.');
const path=relative(dirname(output),input).replaceAll('\\','/');
const cell=v=>String(v??'—').replaceAll('|','/').replaceAll('\n',' ');
const when=v=>v?new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Kuala_Lumpur',dateStyle:'medium',timeStyle:'medium'}).format(new Date(v)):'in progress';
const clock=v=>v?new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Kuala_Lumpur',timeStyle:'medium'}).format(new Date(v)):'—';
const uniqueRecords=data.runs.reduce((n,r)=>n+(r.stages.findLast(s=>s.integrity)?.integrity.records||0),0);
const acceptedActions=data.runs.reduce((n,r)=>n+r.stages.reduce((n,s)=>n+(s.acceptedActions||0),0),0);
function why(s){
  const reasons=[],p=s.requests?.['room-poll']||{},b=s.requests?.['room-bet']||{},t=data.thresholds;
  if(s.admissionFailed)reasons.push('admission');
  if(s.errors?.length)reasons.push('errors');
  if(s.integrity?.problems.length)reasons.push('integrity');
  if(s.stalePlayers)reasons.push('stale');
  if(p.p95Ms>t.pollP95Ms)reasons.push('poll95');
  if(p.p99Ms>t.pollP99Ms)reasons.push('poll99');
  if(b.p95Ms>t.betP95Ms)reasons.push('bet95');
  if(b.p99Ms>t.betP99Ms)reasons.push('bet99');
  if(s.acceptedActions!==undefined&&s.acceptedActions!==s.expectedAcceptedActions)reasons.push('actions');
  if(s.pollCompletion<t.minimumPollCompletion)reasons.push('cadence');
  if(s.generator?.eventLoopP99Ms>=100||s.generator?.cpuCoresUsed>=.85)reasons.push('generator');
  return reasons.join(', ')||(s.passed?'all criteria passed':'see raw record');
}
const lines=[
'# Sites server performance — 24 October 2026','',
'From `sites-server`, reproduce the campaign with:', '',
'```sh',
'node perf/simulate.mjs \\',
'  --base '+data.target+' \\',
'  --origin '+data.origin+' --runs 5 \\',
'  --levels '+data.levels.join(',')+' --rounds '+data.roundsPerLevel+' \\',
'  --client-source ../client/multiplayer.js --deployment '+data.deployment+' \\',
'  --key-stdin','```','',
'Enable the temporary owner controls as described in `perf/README.md`. Keys',
'are supplied through hidden stdin; report files contain no credentials. [1]','',
'Expected output: a PASS/FAIL result for each tested player count, five run',
'records, a summary JSON file and explicit account-cleanup outcomes. [1]','',
'## Measured result','',
data.commonPassingPlayers?'The highest count passing every criterion in all five repetitions was':'No tested level met every criterion in all five repetitions.',
data.commonPassingPlayers?`**${data.commonPassingPlayers} concurrent simulated players**.`:'This does not mean zero players can play; it means no passing count was',
data.commonPassingPlayers?'':'established under these criteria. Repeat at lower levels to find a bound.',
data.ceilingReached?'The highest configured test level passed. The physical hardware ceiling was':'Escalation stopped at the first failing level in each repetition. The limit',
data.ceilingReached?'not found; this is a tested lower bound, not a maximum. [2]':'lies between the observed passing and failing levels for this workload; it',
data.ceilingReached?'':'is not an exact hardware maximum. See the per-level results below. [2]',
'',
'These are short capacity sweeps, with '+data.roundsPerLevel+' full live round(s) per level.',
'They establish the observed result for this location, source and time window.',
'A longer soak and additional network locations are needed before setting a',
'production capacity guarantee. No PostgreSQL performance is claimed. [1, 2]','',
`The final campaign verified ${uniqueRecords} unique settlement records and`,
`${acceptedActions} accepted wager actions across its tested levels. Full`,
'integrity findings and failed-request counts are preserved in the raw data.',
'These are cumulative campaign counts, not simultaneous player counts. [2]','',
'The result is an operating bound for this traffic pattern. A failing level',
'can still settle every wager correctly while missing the responsiveness',
'targets. It must not be described as a server crash or a zero-player limit.',
'The final per-level tables show which criteria failed. [1, 2]','',
'| Run | Best pass | First fail | Reason | Cleanup |',
'| --- | ---: | ---: | --- | --- |'];
for(const r of data.runs){const failed=r.stages.find(s=>!s.passed);lines.push('| '+[r.repetition,r.highestPassingPlayers,failed?.players,failed?why(failed):'none',r.cleanup?.finished&&r.cleanup?.capacityRestored?'verified':'see raw record'].map(cell).join(' | ')+' |');}
lines.push('','Cleanup verified means labelled accounts were removed and the prior room',
'allowance restored. No accepted wager was deleted before settlement. [1, 2]','',
'Reason codes identify failed criteria below. `stale` means an update gap',
'over 6.5 seconds; `cadence` means fewer than 80% of expected polls completed.',
'`bet95` and `poll95` mean their p95 latency targets were exceeded. [1, 2]','',
'| Run | Start (Kuala Lumpur) | Finish (Kuala Lumpur) |',
'| --- | --- | --- |');
for(const r of data.runs)lines.push('| '+[r.repetition,clock(r.startedAt),clock(r.finishedAt)].map(cell).join(' | ')+' |');
lines.push('','All performance figures below are milliseconds; p95 is the duration within',
'which 95% of completed successful requests finished. Failed and cancelled',
'requests are counted separately. Every level is checked against the same',
'published criteria, including wallet integrity and request completion. [1, 2]','',
'| Run | Players | Result | Poll95 | Poll99 | Bet95 | Bet99 |',
'| --- | ---: | --- | ---: | ---: | ---: | ---: |');
for(const r of data.runs)for(const s of r.stages)lines.push('| '+[r.repetition,s.players,s.passed?'PASS':'FAIL',s.requests?.['room-poll']?.p95Ms,s.requests?.['room-poll']?.p99Ms,s.requests?.['room-bet']?.p95Ms,s.requests?.['room-bet']?.p99Ms].map(cell).join(' | ')+' |');
lines.push('','Poll95/Poll99 and Bet95/Bet99 are poll and wager p95/p99 latencies. [2]','',
'| Run | Players | Max gap ms | Stale clients | Wallet errors |',
'| --- | ---: | ---: | ---: | ---: |');
for(const r of data.runs)for(const s of r.stages)lines.push('| '+[r.repetition,s.players,s.maxFreshGapMs,s.stalePlayers,s.integrity?.problems.length].map(cell).join(' | ')+' |');
lines.push('','Database-await time is compared with total wager latency below. These are',
'wall times and include waits; they are not database CPU measurements. [1, 2]','',
'| Run | Players | Bet DB p95 | Bet total p95 | Poll DB p95 |',
'| --- | ---: | ---: | ---: | ---: |');
for(const r of data.runs)for(const s of r.stages)lines.push('| '+[r.repetition,s.players,s.requests?.['room-bet']?.databaseP95Ms,s.requests?.['room-bet']?.p95Ms,s.requests?.['room-poll']?.databaseP95Ms].map(cell).join(' | ')+' |');
lines.push('','Generator resource observations for each level: CPU use is average cores',
'consumed by the generator process; RSS is its resident memory. [1, 2]','',
'| Run | Players | CPU cores | RSS MiB | Loop p99 ms |',
'| --- | ---: | ---: | ---: | ---: |');
for(const r of data.runs)for(const s of r.stages)lines.push('| '+[r.repetition,s.players,s.generator?.cpuCoresUsed.toFixed(3),s.generator?(s.generator.rssBytes/1024**2).toFixed(1):null,s.generator?.eventLoopP99Ms.toFixed(1)].map(cell).join(' | ')+' |');
lines.push('','Completed game-request rate excludes cancelled polls, preflight requests',
'and owner-control traffic. Steady polling plus wager actions forms this',
'measured workload; it is not a universal requests-per-player estimate. [2]','',
'| Run | Players | Completed game req/s |',
'| --- | ---: | ---: |');
for(const r of data.runs)for(const s of r.stages){const count=Object.values(s.requests||{}).reduce((n,a)=>n+a.requests-a.errors-a.cancelled,0);lines.push('| '+[r.repetition,s.players,s.elapsedSeconds?(count/s.elapsedSeconds).toFixed(2):null].map(cell).join(' | ')+' |');}
lines.push('','## Server specifications and evidence','',
'| Item | Observed configuration |','| --- | --- |',
'| Target | Live URL in the command above |',
'| Deployment measured | Sites version '+data.deployment+' |',
'| Backend source | `'+(data.backendSource||'0287e88b93e66da52774b900aafe078a9bf53bc9')+'` |',
'| Runtime | Cloudflare Workers; compiled Rust WebAssembly |',
'| Database | Sites D1, binding `DB`; not PostgreSQL |',
'| Physical CPU / cores / RAM / disk | Not exposed by Sites |',
'| Worker memory ceiling | 128 MB per isolate; not total server RAM |',
'| D1 query execution | Sequential within each database |',
'| Exact Sites plan quotas | Not exposed; no assumed Free or Paid plan |',
'| Simulation room allowance | 100 rooms / 600 seats during each run |',
'| Betting window | 20 seconds |',
'| Settlement due | From second 27 |',
'| Round duration | 30 seconds |',
'| Campaign start | '+when(data.startedAt)+' |',
'| Campaign finish | '+when(data.finishedAt)+' |','',
'Server configuration comes from the hosting manifest, route and deployed',
'source. Published platform limits are from Cloudflare, not measured physical',
'hardware specifications. There is no SSH or physical-host telemetry exposed',
'by the Sites interfaces used here. [3, 4, 5]','',
'## Load generator and client scope','',
'| Item | Observed value |','| --- | --- |',
'| Generator CPU | '+data.generator.cpu+' |',
'| Logical CPUs | '+data.generator.logicalCpus+' |',
'| Memory | '+(data.generator.totalMemoryBytes/1024**3).toFixed(2)+' GiB |',
'| OS / architecture | '+data.generator.platform+' '+data.generator.release+' / '+data.generator.arch+' |',
'| Node | '+data.generator.node+' |',
'','Client controller SHA-256:','',
'```text',data.client.sha256,'```','',
'These are the testing computer specifications, not the Sites server. The',
'actual client multiplayer controller runs with account/network and DOM',
'stubs, using real HTTPS and the live server clock. Its polling, freshness,',
'busy state and wager cancellation execute as in the client. Rendering and',
'physical Android/Brave performance are not measured. The final campaign',
'emulates browser CORS preflight; Node HTTP connection management differs',
'from a browser. Admission and warmup are recorded separately.',
'Password/login/signup throughput is excluded: labelled sessions are created',
'before gameplay. A mature history corpus and fault injection are separate',
'campaigns; this report does not claim those results. [1, 2]','',
'Admission was paced at eight simultaneous joins. The measured capacity is',
'for steady gameplay after warmup; a mass login or reconnect wave is a',
'separate workload and is not certified here. [1]','',
'Normal authentication still has a shared-IP allowance of 60 attempts per',
'15 minutes across authentication actions. Pre-provisioned simulation sessions',
'do not measure a large login or registration wave behind one IP address.',
'This is a separate admission constraint, not a gameplay throughput result.',
'The visitor POST allowance remains 120 requests per minute. [6]','',
'## Optimisations and acceptance criteria','',
'Ordinary room polls use seven SQL statements, down from the previously',
'verified nine (22.2% fewer). Seat validation and heartbeat are one operation;',
'the requesting player is read in the same query as the six room seats.',
'The normal poll still writes its rate-limit count and seat presence. [6]','',
'Cleanup uses a database-wide minute claim instead of four deletes per',
'visitor. Expiry indexes support those deletes. Each client chooses a',
'refresh interval from 1,900–2,099 ms to spread concurrent requests. Existing',
'wager validation, wallet revision checks and settlement transactions remain',
'the authority for balances and payment records. [6, 7]','',
'Completed concurrent settlements and repeated requests now return saved',
'wallet state without writing another revision. A production trial exposed',
'one false wallet-conflict response at 60 players; a regression test now',
'forces twelve racing settlements and verifies one record and no redundant',
'revision increments. [6]','',
'A level passes only with poll p95 <= 2,000 ms and p99 <= 5,000 ms; wager p95',
'<= 1,500 ms and p99 <= 4,000 ms; no failed game requests, stale clients,',
'expired seats, missing scheduled actions or integrity errors. At least 80%',
'of the expected poll cadence must complete. The generator must stay below',
'0.85 CPU core and 100 ms event-loop p99. These are declared test criteria,',
'not hosting guarantees. [1]','',
'Every player places three wager actions per measured round, including a',
'straight bet at 17.5 seconds. Every twentieth player repeats a wager',
'reference, including one player at the smallest levels, to check duplicate',
'protection. The audit independently recalculates gross return,',
'net profit and wallet balance, and checks unique settlements and retention',
'of acknowledged wagers. Only labelled simulation records are inspected and',
'removed. Cleanup preserves unsettled wagers until normal settlement. [1, 7]','',
'## Reproducible records and remaining limits','',
'Raw summary: [summary]('+path+').',
'Each run also has a separate JSON file',
'in the same directory, including errors, database-wait timings, generator',
'resource measurements and integrity findings. Database timing is time',
'awaiting database calls; it is not database CPU time. [1, 2]','',
'Refine levels between the last pass and first failure to narrow the bound.',
'Use `--rounds 120` at the intended operating count for an hour-long soak.',
'Keep capacity headroom for normal variation and unexpected reconnection',
'waves. PostgreSQL/VPS capacity requires a separate campaign on that actual',
'deployment, with its server specifications recorded. [1]','',
'[INFERRED] The growing database-await and end-to-end times, alongside the',
'small sampled Worker CPU times, point to database/network waiting as a',
'constraint worth investigating next. This experiment does not isolate SQL',
'execution from database transport, queuing or client transport. It does',
'not establish a physical CPU or RAM shortage. [2, 4, 5]','',
'## Regression verification','',
'The frontend suite passed 114 checks. The backend contract and Rust/Wasm',
'suite passed 37 checks, including the forced settlement race. Simulation',
'payout/audit checks and VPS deployment-tool checks passed. The PostgreSQL',
'SQL translation check passed; eight PostgreSQL integration tests were',
'skipped without a configured test database. No PostgreSQL capacity result',
'is inferred from these checks. The local HTTP harness also passed with',
'six disposable players, browser preflights and normal account cleanup.','',
'Re-run the relevant checks from the frontend and backend source folders:',
'', '```sh',
'# From rou', 'npm test',
'# From sites-server', 'npm run test:rust',
'node --test perf/simulate.test.mjs vps/test/deploy.test.mjs',
'node --test vps/test/postgres.test.mjs',
'node perf/local-smoke.mjs', '```','',
'## Sources','',
'1. `perf/simulate.mjs`, `perf/simulate.test.mjs`, `perf/README.md`.',
'2. `'+path+'` and neighbouring per-run JSON files.',
'3. `.openai/hosting.json`, `app/api/account/[action]/route.ts`, `rust/worker.mjs`.',
'4. <https://developers.cloudflare.com/workers/platform/limits/>.',
'5. <https://developers.cloudflare.com/d1/platform/limits/>.',
'6. `test/rust-performance.test.mjs`, `rust/src/room.rs`, `rust/src/service.rs`.',
'   The old nine-statement check is in commit `bb7f0d4` at the same test path.',
'7. `rust/src/performance.rs`, `test/rust-performance-controls.test.mjs`.',
'' );
if(process.argv[4]){
  const preliminary=JSON.parse(await readFile(resolve(process.argv[4]),'utf8'));
  const raw=relative(dirname(output),resolve(process.argv[4])).replaceAll('\\','/');
  const note=['## Preliminary short sweeps','',
    'Five earlier one-round sweeps were retained as exploratory evidence.',
    'They produced varying latency, including a failed wager-latency criterion',
    'at 12 players in one trial. That is not evidence of a zero-player capacity.',
    'It justified longer warmed trials and more samples for the final result.',
    'Raw exploratory results: [summary]('+raw+').','',
    '| Run | Highest passing level | First failing level |',
    '| --- | ---: | ---: |'];
  for(const r of preliminary.runs)note.push('| '+[r.repetition,r.highestPassingPlayers,r.stages.find(s=>!s.passed)?.players].map(cell).join(' | ')+' |');
  note.push('','The exploratory controls also exposed D1 numeric JSON binding in temporary',
    'room-limit restoration: the raw cleanup flags correctly retain that failure.',
    'All simulation accounts were removed. The integer binding was corrected',
    'before the final campaign; final cleanup flags verify restoration. [7]','');
  lines.splice(lines.indexOf('## Sources'),0,...note);
}
if(process.argv[5]){
  const samples=JSON.parse(await readFile(resolve(process.argv[5]),'utf8'));
  const samplePath=relative(dirname(output),resolve(process.argv[5])).replaceAll('\\','/');
  const pct=(a,p)=>{a=a.filter(Number.isFinite).sort((a,b)=>a-b);return a[Math.max(0,Math.ceil(a.length*p)-1)]??0;};
  const note=['## Provider invocation samples','',
    'The Sites log interface exposes invocation CPU time and wall time, but not',
    'physical CPU allocation, memory utilisation or disk specifications. These',
    'are small samples during each run, not full-run CPU percentiles. Waiting',
    'for database/network I/O does not count as Worker CPU time. [4]','',
    '| Sample | N | CPU p50 | CPU p95 | Wall p50 | Wall p95 |',
    '| --- | ---: | ---: | ---: | ---: | ---: |'];
  for(const s of samples)note.push('| '+[s.phase,s.events.length,pct(s.events.map(e=>e.cpuTimeMs),.5),pct(s.events.map(e=>e.cpuTimeMs),.95),pct(s.events.map(e=>e.wallTimeMs),.5),pct(s.events.map(e=>e.wallTimeMs),.95)].map(cell).join(' | ')+' |');
  note.push('','Source: [samples]('+samplePath+').',
    'Only timestamps, outcomes and timing fields are retained. Request headers,',
    'credentials and user data were excluded.','');
  lines.splice(lines.indexOf('## Sources'),0,...note);
}
if(process.argv[6]){
  const earlier=relative(dirname(output),resolve(process.argv[6])).replaceAll('\\','/');
  const note=['## Concurrency defect found during validation','',
    'An earlier warmed campaign completed three repetitions and was stopped',
    'during the fourth after a 60-player stage returned one HTTP 409 wallet',
    'conflict. All accepted wagers and balances remained correct. Competing',
    'settlement requests were writing another revision even when the wager',
    'had already settled. The redundant write was removed before the final',
    'five-run campaign. No payout rule or refund policy was changed. [6]','',
    'That interrupted campaign is preserved as [evidence]('+earlier+').',
    'It is not counted as the final five repetitions. All of its labelled',
    'accounts were removed and the prior room allowance restored.',''];
  lines.splice(lines.indexOf('## Sources'),0,...note);
}
try{
  const restorationPath=resolve(dirname(input),'restoration.json');
  const restored=JSON.parse(await readFile(restorationPath,'utf8'));
  const link=relative(dirname(output),restorationPath).replaceAll('\\','/');
  const note=['## Post-test configuration','',
    `The room allowance was restored to ${restored.maxRooms} rooms. The active simulation`,
    'state was removed. The temporary performance key, expiry and capacity',
    `override were removed from Sites configuration revision ${restored.revision}.`,
    'The previous application settings were preserved. After deploying that',
    'configuration, the old key must receive HTTP 403 from the protected',
    '`--probe-disabled` check. See `perf/README.md` for the command.','',
    'Configuration evidence: [restoration]('+link+').',''];
  lines.splice(lines.indexOf('## Sources'),0,...note);
}catch(error){if(error.code!=='ENOENT')throw error;}
let code=false;
const wrapped=lines.flatMap(line=>{
  if(line.startsWith('```')){code=!code;return [line];}
  if(code||line.startsWith('|')||line.length<=80)return [line];
  const parts=[];while(line.length>80){const at=line.lastIndexOf(' ',80);if(at<1)break;parts.push(line.slice(0,at));line=line.slice(at+1);}return [...parts,line];
});
await writeFile(output,wrapped.join('\n'));console.log(output);
