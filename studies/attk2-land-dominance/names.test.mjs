// The end of an entry in the historical catalogue is not a defeat.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {makeMap} from '../../attk2/assets/geography.mjs';
import {Simulation,historicalScenario,isProceduralRealm,validateConfig} from '../../attk2/assets/simulation.mjs';
import {createCampaign} from '../../attk2/optimiser/engine.mjs';
import {RealmNovel,validateStoryCatalog} from '../../attk2/assets/story.mjs';
import yaml from '../../attk2/assets/js-yaml.js';

const read=path=>readFileSync(new URL('../../attk2/'+path,import.meta.url),'utf8');
const atlas={...JSON.parse(read('assets/earth-provinces.json')),historical:JSON.parse(read('assets/earth-historical.json'))};
const sheets=['countries','leaders','provinces','territories','scenarios','eras','events','presentation','story'];
const config=validateConfig(Object.assign({},...sheets.map(k=>yaml.load(read('attributes/'+k+'.yaml')))),
  new Set(atlas.provinces.map(([id])=>id)),atlas.historical);
function earth(year=1000) {
  const options={year,map:'earth',settlement:'historical',seed:'court-names',count:0,condition:'dominance',dominance:20};
  const w=new Simulation(makeMap('earth',options.seed,atlas,historicalScenario(config,year)?.year),config,options);
  w.spawns.length=0;
  return w;
}
const court=(w,key)=>w.ranking.find(c=>c.key===key);
const names=(w,c)=>w.history.filter(e=>e.type==='rename'&&e.details.countryId===c.id);
function advanceRecord(w,c,year) {
  w.year=year;
  w.elapsed=12*(year-w.startYear);
  w.updateHistoricalCountry(c);
}

test('A surviving Byzantine court keeps its name and identity through the gap in the records',()=>{
  const w=earth(), c=court(w,'byzantium'), id=c.id;
  w.start();
  let draws=0;
  const rng=w.random;
  w.random=()=>{draws++;return rng()};
  advanceRecord(w,c,1204);
  advanceRecord(w,c,1261);
  advanceRecord(w,c,1600);
  assert.equal(draws,2,'reserve the two former name draws just once for compatibility with old seeds');
  assert.equal(c.id,id);
  assert.equal(c.key,'byzantium');
  assert.equal(c.name,'Byzantine Empire');
  assert.equal(c.capital,'Constantinople');
  assert.equal(names(w,c).length,0);
  assert(!w.eventTargets({country:c.key,effect:'technology'},true).includes(c));
  w.succession(c,false);
  assert.equal(c.name,'Byzantine Empire');
  assert.equal(w.usedCountryIds.get(c.key),id);
});

test('A calendar date alone cannot turn a continuing Song court into Southern Song',()=>{
  const w=earth(), c=court(w,'song');
  w.start();
  for(const year of [1127,1128,1129,1138,1276,1279,1962]) {
    advanceRecord(w,c,year);
    assert.equal(c.name,'Song Dynasty');
    assert.equal(c.key,'song');
  }
  assert.equal(names(w,c).length,0);
  w.options.dominance=.01;
  assert.equal(w.assessWinner().name,'Song Dynasty');
});

test('Displacement to a southern seat gives the same state one historical period label',()=>{
  const w=earth(), c=court(w,'song'), opponent=court(w,'byzantium');
  const north=w.byProvinceId.get('E-CN-8052');
  const south=w.byProvinceId.get('E-CN-2721');
  assert.equal(north.owner,c.id);
  assert.equal(south.owner,c.id);
  w.start();
  const id=c.id;
  south.population=1e9;
  w.transferProvince(north,opponent.id);
  w.refreshTerritory();
  assert.equal(c.capitalCell,south.id);
  assert.equal(c.name,'Southern Song');
  assert.equal(c.key,'song');
  assert.equal(c.id,id);
  assert.equal(w.usedCountryNames.get('southern song'),id);
  w.refreshTerritory();
  w.succession(c,false);
  for(const year of [1127,1128,1129,1138,1276,1279,1962]) advanceRecord(w,c,year);
  assert.equal(c.name,'Southern Song');
  const changes=names(w,c);
  assert.equal(changes.length,1);
  assert.equal(changes[0].details.eventId,'court-shift');
  assert.equal(changes[0].details.previousName,'Song Dynasty');
  assert.equal(changes[0].details.newName,'Southern Song');
  assert.equal(changes[0].details.provinceId,south.id);
});

test('A northern retreat and an ordinary change of ruler keep the original Song name',()=>{
  const w=earth(), c=court(w,'song'), opponent=court(w,'byzantium');
  const north=w.byProvinceId.get('E-CN-8052');
  const fallback=w.byProvinceId.get('E-CN-75');
  assert.equal(fallback.owner,c.id);
  fallback.population=1e9;
  w.start();
  w.transferProvince(north,opponent.id);
  w.refreshTerritory();
  w.succession(c,true);
  assert.equal(c.capitalCell,fallback.id);
  assert.equal(c.name,'Song Dynasty');
  assert.equal(names(w,c).length,0);
});

test('A chosen player title survives a relocation and the last documented period',()=>{
  const w=earth(), c=court(w,'song');
  assert(w.takeControl(c.id,'House of Amber'));
  w.start();
  w.byProvinceId.get('E-CN-2721').population=1e9;
  w.transferProvince(w.byProvinceId.get('E-CN-8052'),court(w,'byzantium').id);
  w.refreshTerritory();
  advanceRecord(w,c,1127);
  advanceRecord(w,c,1279);
  assert.equal(c.name,'House of Amber');
  assert.equal(names(w,c).length,1);
  assert.equal(c.key,'song');
});

test('Dated Southern Song openings keep their documented names and seats',()=>{
  for(const [year,capital]of [[1127,'Yingtian'],[1138,"Lin'an"]]) {
    const c=court(earth(year),'song');
    assert.equal(c.name,'Southern Song');
    assert.equal(c.capital,capital);
  }
});

test('New independent states without a matching record are identified by their founding place',()=>{
  const w=earth(),parent=court(w,'song');
  const seat=w.byProvinceId.get('E-CN-2721');
  const a=w.createCountry(seat,undefined,parent), b=w.createCountry(seat,undefined,parent);
  assert.equal(a.name,'State of '+seat.name);
  assert(b.name.startsWith(a.name+' (1000)'));
  assert.notEqual(a.name,b.name);
  assert(!isProceduralRealm(a.name));
  assert.equal(parent.name,'Song Dynasty');
});

test('Zhou retains its identity when the royal court is driven from Haojing to Luoyi',()=>{
  for(const [year,original,refuge] of [
    [-999,'E-B1000-Wei','E-B1000-Luoyi'],
    [-820,'E-CN-8049','E-CN-8052']
  ]) {
    const w=earth(year),c=court(w,'q35216');
    const west=w.byProvinceId.get(original),east=w.byProvinceId.get(refuge);
    assert.equal(c.name,'Western Zhou');
    assert.equal(c.capitalCell,west.id);
    assert.equal(east.owner,c.id);
    w.start();
    east.population=1e9;
    w.transferProvince(west,w.ranking.find(other=>other.id!==c.id).id);
    w.refreshTerritory();
    assert.equal(c.capitalCell,east.id);
    assert.equal(c.name,'Eastern Zhou');
    assert.equal(c.key,'q35216');
    advanceRecord(w,c,-769);
    assert.equal(names(w,c).length,1);
    assert.equal(names(w,c)[0].details.formerSeat,'Haojing');
  }
});

test('A new ruler or the loss of a provincial town alone does not mark a new Song period',()=>{
  const w=earth(),c=court(w,'song');
  w.start();
  const town=w.byProvinceId.get('E-CN-75');
  w.transferProvince(town,court(w,'byzantium').id);
  w.refreshTerritory();
  w.succession(c,true);
  assert.equal(c.name,'Song Dynasty');
  assert.equal(names(w,c).length,0);
});

test('A southern retreat can still be recorded after the final dated Song entry',()=>{
  const w=earth(),c=court(w,'song');
  w.start();
  for(const year of [1127,1128,1129,1138,1276,1279]) advanceRecord(w,c,year);
  assert.equal(c.name,'Song Dynasty');
  assert.equal(c.recordEnded,true);
  const home=w.byProvinceId.get('E-CN-8052');
  w.transferProvince(home,court(w,'byzantium').id);
  w.refreshTerritory();
  assert.equal(c.name,'Southern Song');
  assert.equal(names(w,c).length,1);
  assert.equal(w.countries.get(c.id),c);
});

test('A court shift may only use a documented label of that same polity',()=>{
  const row=config.countries.find(c=>c.id==='song' && c.courtShift);
  for(const shift of [
    {...row.courtShift,name:'Byzantine Empire'},
    {...row.courtShift,seats:row.foundingProvinces},
    {...row.courtShift,seats:[]}
  ]) {
    const countries=config.countries.map(c=>c===row?{...row,courtShift:shift}:c);
    assert.throws(()=>validateConfig({...config,countries}),/court shift/i);
  }
});

test('The optimiser preserves the title at each checkpoint instead of rewriting earlier history',()=>{
  const campaign=createCampaign(atlas,config,'dynamic','court-names',1000,'song-dominance');
  const {world:w,player:c}=campaign;
  const home=w.byProvinceId.get('E-CN-8052');
  const refuge=w.byProvinceId.get('E-CN-2721');
  refuge.population=1e9;
  w.transferProvince(home,court(w,'byzantium').id);
  w.refreshTerritory();
  w.elapsed=campaign.month=12;
  campaign.sample();
  const [first,second]=campaign.standings();
  assert.equal(first.courtName,undefined);
  assert.equal(second.courtName,'Southern Song');
  assert.equal(w.allegiance.id,c.id);
  assert.equal(w.playerId,c.id);
  assert.equal(w.history.find(row=>row.details?.eventId==='court-shift').details.newName,second.courtName);
  const chronicle=new RealmNovel(w.allegiance,w.options.seed,validateStoryCatalog(config.story));
  chronicle.update();
  const scene=chronicle.scenes.find(s=>s.entry.details?.eventId==='court-shift');
  const text=scene.paragraphs.join(' ');
  assert.match(text,/Bianjing/);
  assert.match(text,/Historians call this period the Southern Song/);
  assert.doesNotMatch(text,/new seal|first bills presented/i);
});

test('Published historical recordings keep named courts in the standings and winner list',()=>{
  const saved=JSON.parse(read('optimiser/results.json'));
  assert.equal(saved.version,JSON.parse(read('optimiser/runtime.json')).version);
  assert.equal(saved.version,saved.recordedVersion);
  assert.equal(saved.version,saved.dominanceRecordedVersion);
  for(const run of [...saved.runs,...saved.dominanceRuns]) {
    assert(!isProceduralRealm(run.winner?.name));
    assert(!isProceduralRealm(run.rival));
    assert(run.samples.every(s=>!isProceduralRealm(s.rival) && !isProceduralRealm(s.courtName)));
  }
});
