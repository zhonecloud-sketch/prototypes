// Spectator trial. No allegiance, player actions or random draws in the harness.
import assert from 'node:assert/strict';
import {loadGame,digest,seedOf} from './game.mjs';

export function spectate(game,trial,{years=1000,extend=false,report}={}) {
  const {Simulation,historicalScenario,makeMap,atlas,config}=game;
  assert(Number.isSafeInteger(years) && years>0 && years<=10000);
  const seed=/^[1-9][0-9]*$/.test(trial) ? seedOf(trial) : trial;
  const options={seed,map:'earth',year:1000,settlement:'historical',condition:'dominance',dominance:20,years:1000,count:0};
  const map=makeMap('earth',seed,atlas,historicalScenario(config,options.year).year);
  const world=new Simulation(map,config,options);
  const initial=world.ranking;
  const founders=new Map(initial.map(c=>[c.id,{key:c.key,name:c.name}]));
  assert.equal(initial.length,117);
  const court=key=>initial.find(c=>c.key===key);
  const empire=court('byzantium'),song=court('song');
  assert.equal(empire.cells.length,114);
  assert.equal(song.cells.length,38);
  assert.equal(world.playerId,null);
  const opening=digest(JSON.stringify([world.cells.map(c=>[c.id,c.owner,c.area,c.population]),initial.map(c=>[c.id,c.key,c.name,c.leader,c.tech,c.army,c.treasury])]));
  const share=c=>100*c.landArea/map.landArea;
  const round=x=>+x.toFixed(6);
  const summarize=c=>({id:c.id,opening:round(share(c)),peak:share(c),peakMonth:0,eliminated:null});
  const byzantium=summarize(empire),dynasty=summarize(song);
  const note=(c,stats)=>{
    const land=share(c);
    if(land>stats.peak){stats.peak=land;stats.peakMonth=world.elapsed}
    if(!c.alive && stats.eliminated===null)stats.eliminated=world.elapsed;
  };
  const checkpoints=[];
  const progress=()=>{
    const lead=world.ranking[0];
    const frame={month:world.elapsed,byzantium:round(share(empire)),song:round(share(song)),
      leader:lead.name,land:round(share(lead)),realms:world.ranking.length,wars:world.wars.length};
    if([1200,3600,6000].includes(world.elapsed))checkpoints.push(frame);
    if(report) report(frame);
  };
  world.spawns.length=0;
  world.start();
  function verdict() {
    assert.equal(world.playerId,null);
    const w=world.winner;
    if(!w) return null;
    assert.equal(w.condition,'dominance');
    assert(w.share+1e-10>=20);
    assert.equal(world.ranking[0].id,w.id);
    assert.equal(12*(w.year-1000)+w.month,world.elapsed);
    return {...w,founder:founders.get(w.id)?.name??null};
  }
  function observe(limit) {
    while (!world.winner && (empire.alive||song.alive) && world.elapsed<12*limit) {
      assert(world.tick());
      world.spawns.length=0;
      note(empire,byzantium);note(song,dynasty);
      if(world.elapsed%120===0 && (report||world.elapsed%1200===0))progress();
    }
    const winner=verdict();
    const outcome=winner?(winner.id===empire.id?'byzantium':winner.id===song.id?'song':'other'):
      !empire.alive && !song.alive?'both-eliminated':'ongoing';
    const final=(c,stat)=>({...stat,peak:round(stat.peak),land:round(share(c)),alive:c.alive});
    return {trial,seed,opening,limitYears:limit,month:world.elapsed,outcome,
      winner,
      byzantium:final(empire,byzantium),song:final(song,dynasty),wars:world.warsFought,checkpoints};
  }
  const result=observe(years);
  const later=extend && result.outcome==='ongoing' ? observe(3000) : undefined;
  return {result,later};
}

if(import.meta.main) {
  const [folder='attk2',trial='1',years='1000']=process.argv.slice(2);
  const report=process.env.PROGRESS?frame=>console.error(JSON.stringify(frame)):undefined;
  const {result}=spectate(await loadGame(folder),trial,{years:Number(years),report});
  console.log(JSON.stringify(result));
}
