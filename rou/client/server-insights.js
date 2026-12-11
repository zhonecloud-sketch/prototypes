import {account,accountRequest} from './account-api.js?v=20261209-solo-records';
import {MODEL} from './insights-model.js?v=20261211-observed-gap-target';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=n=>new Intl.NumberFormat('en-US',{maximumFractionDigits:2}).format(n),pct=n=>(n*100).toFixed(2)+'%',signed=n=>(n<0?'−':'+')+money(Math.abs(n));
const sourceName=s=>!s?'No saved wager source':s==='server-rng'?'Earlier live random draws':s==='legacy'?'Older play · source unknown':'Live Replay · '+s.slice(7,15);
const titles={empty:'Your record starts with a settled bet.',insufficient:'Not enough rounds to tell yet.',ordinary:'No clear pattern stands out.',advantage:'More wins than expected.',inverted:'Fewer wins than expected.'};
function chart(points){
  if(!points.length)return '<p>Your first settled wager starts this chart.</p>';
  points=[{actual:0,expected:0},...points];
  const values=points.flatMap(p=>[p.actual,p.expected]),lo=Math.min(0,...values),hi=Math.max(0,...values),range=hi-lo||1,x=i=>12+i/Math.max(1,points.length-1)*736,y=n=>160-(n-lo)/range*144;
  return `<svg viewBox="0 0 760 185" role="img" aria-label="Actual and expected net results"><polyline points="${points.map((p,i)=>`${x(i)},${y(p.expected)}`).join(' ')}" fill="none" stroke="#ba9f63" stroke-dasharray="5 5" stroke-width="2"/><polyline points="${points.map((p,i)=>`${x(i)},${y(p.actual)}`).join(' ')}" fill="none" stroke="#8ec8b1" stroke-width="3"/><text x="12" y="182" fill="#a9b9b0" font-size="11">Record start</text><text x="748" y="182" text-anchor="end" fill="#a9b9b0" font-size="11">Latest wager</text></svg>`;
}
function details(r){
  const e=r.evaluation;
  return `<div class="club-detail-grid"><section class="club-data-card"><h2>The evidence</h2><dl><div><dt>Two-sided p-value</dt><dd>${e.p?.toExponential(4)||'—'}</dd></div><div><dt>False-alarm threshold</dt><dd>${e.alpha}</dd></div><div><dt>95% Bayesian interval</dt><dd>${e.interval?e.interval.map(pct).join(' – '):'—'}</dd></div><div><dt>Descriptive risk score</dt><dd>${r.riskScore?.toFixed(2)??'—'}</dd></div><div><dt>Largest drawdown</dt><dd>${money(r.drawdown)} chips</dd></div></dl></section>
    <section class="club-data-card"><h2>Your bet mix</h2>${r.mix.map(m=>`<div class="club-mix-row"><span>${m.coverage}-pocket bets</span><strong>${money(m.stake)} staked</strong><small>${signed(m.returned-m.stake)} net</small></div>`).join('')||'<p>No settled wagers yet.</p>'}</section></div>
    <details class="club-details"><summary>Wheel patterns · numbers, outside groups and sectors</summary><p>These describe distinct draws on which you wagered. Holm-adjusted p-values cover 53 categories at this look.</p><div class="club-table-scroll"><table><thead><tr><th>Pattern</th><th>Hits</th><th>Fair</th><th>Observed</th><th>Adjusted p</th></tr></thead><tbody>${r.patterns.map(p=>`<tr><td>${esc(p.name)}</td><td>${money(p.wins)}</td><td>${pct(p.p0)}</td><td>${p.n?pct(p.wins/p.n):'—'}</td><td>${p.adjustedP.toPrecision(3)}</td></tr>`).join('')}</tbody></table></div></details><button data-insight-report>Download analysis report</button>`;
}
export function createServerInsights(){
  let root=null,resetUI=null,resetOwner=null,worker=null,generation=0,job=0,loading=false,queued=false,calculating=false,cache=null,source=null,pockets=null,mode='monitor',result=null,premium=false,renderedPremium=null,lastRecord='',retryTimer=null,retryAfter=0,evaluatedKey='',requestedKey='',checkedAt=0;
  const evaluationKey=()=>JSON.stringify([cache?.identity,cache?.records.length,source,pockets,mode]);
  const active=()=>root?.isConnected&&document.documentElement.classList.contains('account-open');
  const identity=()=>account.player&&account.player.id+':'+account.player.profile.epoch;
  function syncNote(){
    const el=root?.querySelector('[data-insight-sync]');if(!el||!cache)return;
    const latest=cache.latestSettledAt;
    el.textContent=loading||calculating?'Updating saved wagers and client analysis…':`${money(cache.records.length)} saved wager${cache.records.length===1?'':'s'} · ${latest?'Latest settled wager '+new Date(latest).toLocaleString():'No settled wagers yet'} · Checked ${new Date(checkedAt).toLocaleTimeString()}`;
  }
  function schedule(delay=10000){
    clearTimeout(retryTimer);if(!active())return;
    retryTimer=setTimeout(()=>{if(!active())return;if(document.hidden)schedule(delay);else void refresh();},delay);
  }
  function download(name,body,type){const url=URL.createObjectURL(new Blob([body],{type})),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
  function paint(){
    if(!active()||!result)return;
    const r=result,e=r.evaluation,progress=e.required?Math.min(100,e.n/e.required*100):0;
    renderedPremium=premium;
    root.innerHTML=`<div class="club-record-heading"><span>Multiplayer · ${esc(account.player?.username||'Player')} · Since last reset <strong>${new Date(cache.resetAt).toLocaleString()}</strong></span><button data-insight-refresh>Refresh</button></div><p class="club-small" data-insight-sync role="status"></p>
      <div class="club-analysis-controls"><label>Source<select data-insight-source>${r.sources.length?r.sources.map(s=>`<option value="${esc(s)}" ${s===r.sourceId?'selected':''}>${esc(sourceName(s))}</option>`).join(''):'<option value="" disabled>No saved rounds yet</option>'}</select></label><label>Bet profile<select data-insight-cohort ${r.groups.length?'':'disabled'}>${r.groups.length?r.groups.map(g=>`<option value="${g.pockets}" ${g.pockets===pockets?'selected':''}>${g.pockets}/37 profitable pockets · ${money(g.n)} rounds</option>`).join(''):'<option value="">No eligible bet profiles</option>'}</select></label><label>Evaluation<select data-insight-mode aria-describedby="insightModeHelp"><option value="monitor" ${mode==='monitor'?'selected':''}>Ongoing review · stricter</option><option value="snapshot" ${mode==='snapshot'?'selected':''}>One-time check · more sensitive</option></select></label></div>
      <p class="club-small" id="insightModeHelp">${mode==='monitor'?'Choose ongoing review for regular checks. Alpha 0.001: imagine 1,000 separate sets of results from a fair wheel, each checked once. Roughly one set could look unusually lucky or unlucky just by chance and raise a false alert.':'Choose a one-time check for a single look at your results. Alpha 0.05: imagine 20 separate sets of results from a fair wheel, each checked once. Roughly one set could look unusually lucky or unlucky just by chance and raise a false alert.'}</p>
      <section class="club-verdict ${e.status}" aria-live="polite"><p class="club-eyebrow">YOUR PERSONAL RECORD · ${mode==='monitor'?'ONGOING REVIEW':'ONE-TIME CHECK'}</p><h2>${e.status==='empty'&&r.wagered?'These bets have no win rate to compare.':e.n&&!e.meetsEffectThreshold?'Small difference from the usual odds.':titles[e.status]}</h2><p>${e.status==='advantage'?'You had winning rounds more often than the usual odds suggest in this record. This doesn’t predict your next spin.':e.status==='inverted'?'You had winning rounds less often than the usual odds suggest in this record. This doesn’t predict your next spin.':e.status==='empty'?(r.wagered?'These bet combinations have no win rate we can compare. Your stakes and returns still count in your totals.':'Your settled bets will appear here. Watching spins without betting doesn’t add to this record.'):!e.meetsEffectThreshold?'Your win rate is less than 5 percentage points from the usual odds, so it does not meet the alert threshold. This does not prove the wheel is fair.':e.status==='ordinary'?'So far, these results don’t stand out from the usual ups and downs of roulette.':'We need more matching rounds before deciding whether this difference is unusual.'}</p>
      ${e.veryLargeGap ? `<p class="club-small"><strong>Very large difference:</strong> Your win rate is at least 10 percentage points ${e.gap < 0 ? "below" : "above"} the usual odds. ${!e.ready ? "There aren’t enough rounds to raise an alert yet." : e.status === "advantage" || e.status === "inverted" ? "The sample-size and statistical checks also pass for this record." : "The statistical check does not support an alert yet."}</p>` : ""}
      <div class="club-sample-values"><div><small>ROUNDS COUNTED</small><strong>${money(e.n)}</strong></div><div><small>ESTIMATED ROUND TARGET</small><strong>${e.required?money(e.required):e.n?'No estimate yet':'—'}</strong></div><div><small>USUAL / YOUR WIN RATE</small><strong>${e.n?pct(e.p0):'—'} / ${e.observed===null?'—':pct(e.observed)}</strong></div></div>
      <p class="club-small"><strong>5-point rule:</strong> An alert needs a win rate at least 5 percentage points above or below the usual odds, enough rounds, and clear statistical evidence.${e.n ? ` For these bets: ${[e.lowerTarget === null ? null : `${pct(e.lowerTarget)} or lower`, e.upperTarget === null ? null : `${pct(e.upperTarget)} or higher`].filter(Boolean).join(" / ")}. Your current gap: ${(Math.abs(e.gap)*100).toFixed(2)} points ${e.gap < 0 ? "below" : "above"} the usual odds.` : ""}</p>
      <div class="club-sample-track" role="progressbar" aria-label="Rounds counted compared with the estimated target" aria-valuenow="${Math.round(progress)}" aria-valuemin="0" aria-valuemax="100"><span style="width:${progress}%"></span></div><p class="club-small">${e.required ? `${e.remaining ? `About ${money(e.remaining)} more matching rounds to reach the estimated target.` : "Your record has reached the estimated round target."} This estimate assumes the current ${(Math.abs(e.gap)*100).toFixed(2)}-point gap holds.` : !e.n ? "A round target will appear once there are settled bets to compare." : e.gap===0 ? "Your win rate matches the usual odds. A round estimate needs an observed difference." : "This gap has no round estimate within the planning limit."}</p></section>
      <div class="club-metrics"><div><small>ACTUAL NET RESULT</small><strong>${signed(r.net)}</strong><span>returns minus all stakes</span></div><div><small>THEORETICAL EXPECTED NET</small><strong>${signed(r.expected)}</strong><span>for your actual bet portfolios</span></div><div><small>ABOVE / BELOW EXPECTATION</small><strong>${signed(r.difference)}</strong><span>actual minus expected</span></div></div>
      <p class="club-small">${money(r.wagered)} settled wagered rounds in this source · ${money(r.distinctDraws)} distinct draws · ${money(r.repeatDraws)} replay duplicates excluded from inference. Purchases and collectibles do not count as roulette profit.</p><p class="club-small">Only settled wagers enter your personal sample. Watching spins adds no samples. Source and bet-profile filters can keep the eligible count unchanged.</p>
      <section class="club-chart"><div class="club-section-heading"><h2>Your record, in perspective.</h2><span>— Actual &nbsp; ⋯ Expected</span></div>${chart(r.curve)}</section>
      ${premium?details(r):''}
      <details class="club-details"><summary>How this review works</summary><p>We compare how often your settled bets made a profit with the usual odds for those bets. Each round counts once. Bets with different chances of winning are reviewed separately, and roulette’s zero is included.</p><p>Alpha controls how cautious the check is about false alerts. At 0.001, the benchmark is roughly one false alert in 1,000 separate fair-wheel records checked once each. At 0.05, it is roughly one in 20. This does not mean a flagged conclusion has only a 1-in-1,000 chance of being wrong. Rechecking the same record or trying several bet profiles can produce more false alerts.</p><p>The target uses your observed win-rate gap, the selected false-alert rate, and the detection goal. The estimate updates as the observed gap changes, including gaps below 5 points. At the default 80% goal, the statistical check aims to detect a steady gap of that size in about 8 out of 10 separate records at the target. An alert also needs a statistically significant result and an observed gap of at least 5 points. Your past results do not predict future spins or make reversing your bets profitable.</p><p>A gap of 10 percentage points or more is described as a “Very large difference”. The alert still requires enough rounds for the current gap and a statistically significant result.</p><p>Repeated saved draws count once in the win-rate check. All settled stakes and returns still count in your financial totals.</p></details>
      <div class="account-actions"><button data-insight-export>Export my raw records</button></div><p class="account-note account-error" data-insight-error hidden role="status"></p>`;
    syncNote();
  }
  function evaluate(){
    if(!active()||!cache)return;
    const {records}=cache;
    // A reset can leave the open report empty until the next settled wager arrives.
    if(!records.some(record=>(record.sourceId||'legacy')===source)){
      source=records.length?records[0].sourceId||'legacy':null;
      pockets=null;
    }
    if(result&&evaluatedKey===evaluationKey()){if(renderedPremium!==premium)paint();else syncNote();return;}
    if(calculating&&requestedKey===evaluationKey())return;
    if(!worker){worker=new Worker(new URL('./insights-worker.js?v=20261211-observed-gap-target',import.meta.url),{type:'module'});worker.onmessage=({data})=>{if(!active()||data.id!==job||requestedKey!==evaluationKey()||cache?.identity!==identity())return;calculating=false;if(data.error){error(data.error);return;}result=data.result;pockets=result.groups.length?Math.round(result.evaluation.p0*37):null;evaluatedKey=evaluationKey();paint();};worker.onerror=()=>{calculating=false;error('The analysis worker could not start. Reload Insights to try again.');};}
    calculating=true;requestedKey=evaluationKey();syncNote();worker.postMessage({id:++job,server:true,owner:cache.owner,epoch:cache.epoch,records,options:{sourceId:source,pockets,alpha:mode==='monitor'?MODEL.monitorAlpha:MODEL.alpha,power:MODEL.power}});
  }
  function error(message){if(!active())return;const el=root.querySelector('[data-insight-error]');if(el){el.textContent=message;el.hidden=false;}else root.innerHTML=`<p class="account-note account-error" role="status">${esc(message)}</p><button data-insight-refresh>Retry</button>`;}
  async function refresh(){
    if(!active()||!account.player||resetOwner===account.player.id)return;if(retryAfter>Date.now()){schedule(retryAfter-Date.now());return;}if(document.hidden){schedule();return;}if(loading){queued=true;return;}loading=true;queued=false;const token=generation,p=account.player,recordIdentity=identity();let delay=10000;
    clearTimeout(retryTimer);syncNote();
    if(cache?.identity!==recordIdentity){cache=null;source=null;pockets=null;result=null;calculating=false;job++;root.innerHTML='<p role="status">Reading your settled server wagers…</p>';}
    let cursor=cache?.cursor||0,until=cache?.complete===false?cache.until:undefined,records=cache?.records.slice()||[],latestSettledAt=cache?.latestSettledAt||0,epoch=p.profile.epoch;
    try{
      do{const data=await accountRequest('insights-records',{epoch,cursor,...(until===undefined?{}:{until})});if(!active()||token!==generation)return;if(recordIdentity!==identity()){queued=true;return;}records.push(...data.records);until=data.until;premium=data.premium;cursor=data.cursor;
        latestSettledAt=data.records.reduce((time,r)=>Math.max(time,r.settledAt||0),latestSettledAt);
        cache={identity:recordIdentity,owner:p.id,epoch,resetAt:data.resetAt,cursor,until,complete:!data.nextCursor,records,latestSettledAt};
        if(!data.nextCursor)break;if(!result)root.innerHTML=`<p role="status">Loaded ${money(records.length)} saved rounds. Reading the rest of your record…</p>`;
      }while(true);checkedAt=Date.now();evaluate();
    }catch(e){if(token===generation){const limited=e.message.startsWith('Too many attempts');error(limited?`Loaded ${money(records.length)} saved rounds. The server paused requests; continuing automatically in one minute.`:e.message);if(limited){delay=60000;retryAfter=Date.now()+delay;}}}finally{if(token===generation){loading=false;syncNote();if(queued&&delay===10000){queued=false;void refresh();}else schedule(delay);}}
  }
  function resetFeedback(message,failed=false){
    resetUI.feedback.textContent=message;
    resetUI.feedback.classList.toggle('account-error',failed);
    resetUI.feedback.hidden=!message;
  }
  function showResetPrompt(show){
    resetUI.scope=show?identity():null;
    resetUI.prompt.hidden=!show;
    resetUI.trigger.setAttribute('aria-expanded',String(show));
    (show?resetUI.cancel:resetUI.trigger).focus();
  }
  function setResetBusy(busy){
    if(!resetUI)return;
    for(const button of [resetUI.trigger,resetUI.confirm,resetUI.cancel])button.disabled=busy;
  }
  async function resetRecord(){
    if(resetOwner!==null||!resetUI.scope)return;
    if(resetUI.scope!==identity()){
      showResetPrompt(false);
      resetFeedback('Your record changed. Open the reset confirmation again.',true);
      return;
    }
    const owner=account.player.id,controls=resetUI;
    resetOwner=owner;setResetBusy(true);resetFeedback('Resetting your Insights record…');
    try{
      await accountRequest('reset-insights',{confirmation:'RESET'});
    }catch(e){
      if(resetUI===controls)resetFeedback(e.message,true);
      if(active()&&account.player?.id===owner)schedule();
      return;
    }finally{
      resetOwner=null;setResetBusy(false);
    }
    if(!active()||account.player?.id!==owner)return;
    if(resetUI===controls){showResetPrompt(false);resetFeedback('Insights record reset.');}
    // Invalidate any old record download or calculation still in flight.
    generation++;job++;loading=queued=calculating=false;cache=result=null;retryAfter=0;
    await refresh();
  }
  function open(element){
    clearTimeout(retryTimer);
    element.innerHTML=`<div class="account-actions"><button type="button" data-insight-reset aria-expanded="false" aria-controls="insightsResetPrompt">Reset Insights record…</button></div>
      <div id="insightsResetPrompt" class="account-note" data-insight-reset-prompt hidden>
        Start your Multiplayer profit and analysis totals from zero. Earlier wagers stay archived. You keep your bankroll, collectibles and Insights access.
        <div class="account-actions"><button type="button" data-insight-confirm>Reset record</button><button type="button" data-insight-cancel>Cancel</button></div>
      </div><p class="account-note" data-insight-reset-feedback hidden role="status"></p><div data-insight-content></div>`;
    resetUI={
      trigger:element.querySelector('[data-insight-reset]'),prompt:element.querySelector('[data-insight-reset-prompt]'),
      confirm:element.querySelector('[data-insight-confirm]'),cancel:element.querySelector('[data-insight-cancel]'),
      feedback:element.querySelector('[data-insight-reset-feedback]'),scope:null
    };
    setResetBusy(resetOwner!==null);
    root=element.querySelector('[data-insight-content]');generation++;loading=false;queued=false;calculating=false;
    if(result&&cache?.identity===identity()){premium=account.player.profile.insightsUntil>Date.now();paint();}
    refresh();
  }
  function close(){clearTimeout(retryTimer);root=null;resetUI=null;generation++;job++;loading=false;queued=false;calculating=false;}
  async function click(e){
    const b=e.target.closest('button');if(!b||!active())return;
    if(b.hasAttribute('data-insight-refresh')){try{await accountRequest('session');if(result)paint();await refresh();}catch(e){error(e.message);}}
    if(b.hasAttribute('data-insight-reset')&&resetOwner===null){resetFeedback('');showResetPrompt(resetUI.prompt.hidden);}
    if(b.hasAttribute('data-insight-cancel')&&resetOwner===null){resetFeedback('');showResetPrompt(false);}
    if(b.hasAttribute('data-insight-confirm'))await resetRecord();
    if(b.hasAttribute('data-insight-export')&&cache)download('atelier-server-records.json',JSON.stringify({schema:1,epoch:cache.epoch,resetAt:cache.resetAt,records:cache.records},null,2),'application/json');
    if(b.hasAttribute('data-insight-report')&&premium&&result)download('atelier-insights.md',`# Atelier personal play report\n\nSince reset: ${new Date(cache.resetAt).toISOString()}\nSource: ${sourceName(source)}\nModel: ${MODEL.version}\n\nStatus: ${result.evaluation.status}\nEligible rounds: ${result.evaluation.n}\nEstimated round target: ${result.evaluation.required??'No finite target'}\nMinimum observed gap: 5 percentage points (0.05)\nObserved gap: ${result.evaluation.gap}\nGap description: ${result.evaluation.veryLargeGap ? "Very large difference" : result.evaluation.meetsEffectThreshold ? "At least 5 percentage points" : "Small difference from the usual odds"}\nLower win-rate threshold: ${result.evaluation.lowerTarget ?? "Not possible"}\nUpper win-rate threshold: ${result.evaluation.upperTarget ?? "Not possible"}\nObserved win rate: ${result.evaluation.observed}\nFair win rate: ${result.evaluation.p0}\nTwo-sided p: ${result.evaluation.p}\nFalse-alarm cutoff for this check: ${pct(result.evaluation.alpha)}\nStatistical-check power goal for the estimated gap: ${pct(MODEL.power)}\nAttained statistical-check power at the planned target: ${result.evaluation.attainedPower ?? "No sample"}\nActual net: ${result.net}\nExpected net: ${result.expected}\nDifference: ${result.difference}\n\nThe plan uses the observed win rate, the false-alarm cutoff, and the detection goal. The alert threshold is applied separately.\nAlert: abs(observed - fair) >= 0.05 AND rounds >= target AND two-sided p < alpha.\nThe 80% power goal applies to the statistical check, before the observed-gap filter.\nThis describes your past record, not your next spin. Checking repeatedly can still flag results by chance.\n`,'text/markdown');
  }
  function change(e){if(e.target.matches('[data-insight-source]')){source=e.target.value;pockets=null;}else if(e.target.matches('[data-insight-cohort]'))pockets=Number(e.target.value);else if(e.target.matches('[data-insight-mode]'))mode=e.target.value;else return;evaluate();}
  document.addEventListener('atelier-account',()=>{if(!active())return;const p=account.player,w=p?.profile.game?.wager?.record,k=p&&`${p.id}:${p.profile.epoch}:${w?.roomId||1}:${w?.roundId||0}:${p.profile.insightsUntil}`;if(k!==lastRecord){lastRecord=k;void refresh();}});
  document.addEventListener('visibilitychange',()=>{if(active()&&!document.hidden)void refresh();});
  return {open,close,click,change};
}
