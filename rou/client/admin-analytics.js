import {ROUND_OUTCOMES,roundOutcomeSummary} from './round-outcomes.js?v=20261211-expected-outcomes';

const DAY=86400000,GMT_PLUS_8=8*3600000,PAGE_SIZE=50;
const $=id=>document.getElementById(id);
const countries=new Intl.DisplayNames(['en'],{type:'region',fallback:'none'});
const timeZone='Etc/GMT-8';
const dateParts={day:'numeric',month:'short',timeZone};
const timeParts={hour:'2-digit',minute:'2-digit',hourCycle:'h23',timeZone};
const dates=new Intl.DateTimeFormat('en-GB',dateParts);
const fullDates=new Intl.DateTimeFormat('en-GB',{...dateParts,year:'numeric'});
const clock=new Intl.DateTimeFormat('en-GB',timeParts);
const registeredOn=new Intl.DateTimeFormat('en-GB',{...dateParts,...timeParts,year:'numeric'});
const ticks=new Intl.NumberFormat('en-US',{notation:'compact',maximumFractionDigits:1});
const emptyCounts={wins:0,losses:0,breakEven:0};

function countryName(code){return code?countries.of(code)||code:'Unknown';}
function inputDate(day){return new Date(day*DAY).toISOString().slice(0,10);}
function sourceName(source){
  if(source==='server-rng')return 'Earlier live random draws';
  if(source==='legacy')return 'Older play · source unknown';
  return `Live Replay · ${source.slice(7,15)}`;
}

function draw(canvas,points,axisDates){
  const width=canvas.clientWidth,height=canvas.clientHeight;
  if(!width||!height||!points.length)return;
  const ratio=window.devicePixelRatio||1;
  canvas.width=Math.round(width*ratio);
  canvas.height=Math.round(height*ratio);
  const ctx=canvas.getContext('2d');
  if(!ctx)return;
  ctx.scale(ratio,ratio);
  ctx.font='11px Arial';
  const max=Math.max(1,...ROUND_OUTCOMES.map(({key})=>points.at(-1)[key]));
  const marks=[...new Set(Array.from({length:5},(_,i)=>Math.floor(i*max/4)))];
  const left=12+Math.max(...marks.map(value=>ctx.measureText(ticks.format(value)).width));
  const top=14,bottom=height-30,right=width-23;
  const x=i=>left+i*(right-left)/(points.length-1);
  const y=value=>top+(1-value/max)*(bottom-top);
  ctx.fillStyle='#adc0b1';
  ctx.textBaseline='middle';
  ctx.textAlign='right';
  for(const value of marks){
    const line=y(value);
    ctx.fillText(ticks.format(value),left-6,line);
    ctx.strokeStyle='#a3915c55';
    ctx.beginPath();ctx.moveTo(left,line);ctx.lineTo(right,line);ctx.stroke();
  }
  const last=points.length-1;
  for(const i of new Set([1,Math.ceil(last/2),last])){
    ctx.textAlign=i===last?'right':i===1?'left':'center';
    ctx.fillText(axisDates.format(points[i].date),x(i),height-12);
  }
  for(const {key,color,dash} of ROUND_OUTCOMES){
    ctx.strokeStyle=color;
    ctx.lineWidth=3;
    ctx.lineJoin='round';
    ctx.setLineDash(dash);
    ctx.beginPath();
    ctx.moveTo(x(0),y(0));
    points.slice(1).forEach((p,i)=>ctx.lineTo(x(i+1),y(p[key])));
    ctx.stroke();
  }
}

export function mountAnalytics({request,run,esc,money}){
  const canvas=$('analyticsChart');
  const from=$('analyticsFrom'),through=$('analyticsThrough');
  const source=$('analyticsSource');
  const presets=document.querySelectorAll('[data-analytics-range]');
  let offset=0,playerId=null,range='last30',points=[],axisDates=dates;
  let report;
  const redraw=()=>draw(canvas,points,axisDates);
  new ResizeObserver(redraw).observe(canvas);

  function renderRange({start,periodDays,today}){
    const startDay=(start+GMT_PLUS_8)/DAY;
    from.max=through.max=inputDate(today);
    from.value=inputDate(startDay);
    through.value=inputDate(startDay+periodDays-1);
    for(const button of presets){
      button.setAttribute('aria-pressed',button.dataset.analyticsRange===range);
    }
  }

  function renderCountries(id,rows,empty){
    $(id).innerHTML=rows.map(({country,count})=>`<tr><th scope="row">${esc(countryName(country))}</th><td>${money(count)}</td></tr>`).join('')||
      `<tr><td colspan="2">${empty}</td></tr>`;
    return rows.reduce((total,row)=>total+row.count,0);
  }

  function renderChart(){
    const {player,playerInsights}=report;
    const {start,periodDays,bucketMs,bucketCount,days:allDays}=playerInsights||report;
    const days=playerInsights?allDays.filter(day=>day.source===source.value):allDays;
    $('analyticsChartTitle').textContent=player
      ? `${playerInsights?'Multiplayer Insights':'Recorded round outcomes'} · ${player.username}`
      : 'Round outcomes · All players';
    const plays=days.reduce((total,day)=>total+day.count,0);
    const lastDate=start+(periodDays-1)*DAY;
    const period=playerInsights?`Since last reset ${registeredOn.format(playerInsights.resetAt)}`:fullDates.formatRange(start,lastDate);
    const scope=player&&!playerInsights?' · multiplayer and solo history':'';
    $('analyticsPeriod').textContent=`${period} · GMT+8 · ${money(plays)} wagered ${plays===1?'round':'rounds'}${scope}`;
    const missingCounts=days.some(day=>ROUND_OUTCOMES.some(({key})=>!Number.isInteger(day[key])));
    const showChart=!!days.length&&!missingCounts;
    $('analyticsChartEmpty').textContent=missingCounts?'Round outcome counts require an updated server.':playerInsights?'No settled wagers since the last reset.':'No wagered rounds in this period.';
    $('analyticsChartContent').hidden=!showChart;
    $('analyticsChartEmpty').hidden=showChart;
    points=[];
    if(!showChart)return;
    const byDay=new Map(days.map(row=>[row.day,row]));
    const hourly=bucketMs<DAY;
    axisDates=hourly?clock:bucketMs>DAY?fullDates:dates;
    $('analyticsBucketLabel').textContent=hourly?'Hour':bucketMs>DAY?'Dates':'Date';
    const bucketLabel=date=>hourly?clock.format(date):fullDates.formatRange(date,Math.min(date+bucketMs-DAY,lastDate));
    points=[emptyCounts];
    for(let i=0;i<bucketCount;i++){
      const day=byDay.get(i);
      const previous=points.at(-1);
      const counts=day||emptyCounts;
      points.push({date:start+i*bucketMs,count:day?.count||0,
        wins:previous.wins+counts.wins,losses:previous.losses+counts.losses,breakEven:previous.breakEven+counts.breakEven});
    }
    const expected=playerInsights?playerInsights.expectedOutcomes?.[source.value]:report.expectedOutcomes;
    $('analyticsOutcomes').innerHTML=roundOutcomeSummary(points.at(-1),expected,plays);
    $('analyticsDays').innerHTML=points.slice(1).map(p=>`<tr><th scope="row">${bucketLabel(p.date)}</th><td>${money(p.count)}</td>${ROUND_OUTCOMES.map(({key})=>`<td>${money(p[key])}</td>`).join('')}</tr>`).join('');
  }

  async function load(nextOffset=offset,nextPlayerId=playerId,nextRange=range){
    const nextReport=await request('analytics',{offset:nextOffset,playerId:nextPlayerId,range:nextRange});
    const selectedSource=nextPlayerId===playerId?source.value:'';
    report=nextReport;
    offset=nextOffset;
    playerId=nextPlayerId;
    range=nextRange;
    renderRange(report);
    const {totals,players}=report;
    $('analyticsAccounts').textContent=money(renderCountries('analyticsRegisteredCountries',report.registered,'No registered accounts.'));
    const guestsAvailable=report.today-through.valueAsNumber/DAY<30;
    $('analyticsGuests').textContent=money(renderCountries('analyticsGuestCountries',report.guests,
      guestsAvailable?'No signed-out sessions recorded for these dates.':'Visitor history is available for the latest 30 days.'));
    $('analyticsPlays').textContent=money(totals.multiplayer+totals.solo);
    $('analyticsPlayModes').textContent=`${money(totals.multiplayer)} multiplayer · ${money(totals.solo)} solo`;
    $('analyticsPlayers').innerHTML=players.map(p=>`<tr><th scope="row">${esc(p.username)}</th><td>${esc(countryName(p.country))}</td><td><time datetime="${new Date(p.createdAt).toISOString()}">${registeredOn.format(p.createdAt)}</time></td><td>${money(p.multiplayer)}</td><td>${money(p.solo)}</td><td>${money(p.multiplayer+p.solo)}</td><td><button data-analytics-player="${esc(p.id)}" aria-label="View round outcomes for ${esc(p.username)}">View chart</button></td></tr>`).join('')||
      '<tr><td colspan="7">No players on this page.</td></tr>';
    $('analyticsPrevious').hidden=!offset;
    $('analyticsNext').hidden=!report.hasMore;
    const sources=[...new Set(report.playerInsights?.days.map(day=>day.source))];
    $('analyticsAllPlayers').hidden=!report.player;
    $('analyticsSourceField').hidden=!sources.length;
    source.innerHTML=sources.map(id=>`<option value="${esc(id)}">${esc(sourceName(id))}</option>`).join('');
    source.value=sources.includes(selectedSource)?selectedSource:sources[0]||'';
    renderChart();
    $('analyticsReport').hidden=false;
    redraw();
  }

  function focusChart(){
    const title=$('analyticsChartTitle');
    title.focus({preventScroll:true});
    title.scrollIntoView({block:'center'});
  }
  for(const button of presets)button.onclick=()=>run(()=>load(0,playerId,button.dataset.analyticsRange));
  $('analyticsRange').onsubmit=e=>{
    e.preventDefault();
    const fromDay=from.valueAsNumber/DAY,toDay=through.valueAsNumber/DAY;
    run(()=>load(0,playerId,{fromDay,toDay}));
  };
  $('refreshAnalytics').onclick=()=>run(()=>load());
  $('analyticsPrevious').onclick=()=>run(()=>load(Math.max(0,offset-PAGE_SIZE)));
  $('analyticsNext').onclick=()=>run(()=>load(offset+PAGE_SIZE));
  $('analyticsAllPlayers').onclick=()=>run(async()=>{await load(offset,null);focusChart();});
  source.onchange=()=>{renderChart();redraw();};
  $('analyticsPlayers').onclick=e=>{
    const button=e.target.closest('[data-analytics-player]');
    if(button)run(async()=>{await load(offset,button.dataset.analyticsPlayer);focusChart();});
  };

  function reset(){
    offset=0;
    playerId=null;
    range='last30';
    report=null;
    points=[];
    canvas.width=0;
    source.innerHTML='';
    for(const id of ['analyticsRegisteredCountries','analyticsGuestCountries','analyticsPlayers','analyticsDays','analyticsAccounts','analyticsGuests','analyticsPlays','analyticsPlayModes','analyticsChartTitle','analyticsPeriod','analyticsOutcomes'])$(id).textContent='';
    $('analyticsReport').hidden=true;
  }
  return {load,reset};
}
