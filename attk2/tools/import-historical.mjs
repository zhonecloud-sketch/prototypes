import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import yaml from '../assets/js-yaml.js';
import {cellAt,equalEarth,makeMap} from '../assets/geography.mjs';
import {periodContains} from '../assets/simulation.mjs';
import {readHistoricalReviews,reviewHistoricalTerritories,writeHistoricalTerritories} from './review-historical.mjs';

// Convert the Cliopatria index and geometry shards to dated ATTK2 province holdings.
const read = file => readFileSync(new URL(file,import.meta.url),'utf8');
export function atlasCells() {
  return makeMap('earth','history',JSON.parse(read('../assets/earth-provinces.json'))).cells;
}

export function provinceSamples(cells) {
  return cells.map(cell => {
    const [left,top,right,bottom] = cell.bounds;
    const samples = [[cell.x,cell.y]];
    for (let row = 0; row < 13; row++) {
      for (let column = 0; column < 13; column++) {
        const x = left+(right-left)*(column+.5)/13, y = top+(bottom-top)*(row+.5)/13;
        if (cellAt([cell],x,y)) samples.push([x,y]);
      }
    }
    return samples;
  });
}

// Footprint sampling is done in the game's equal-area projection.
export function makeFootprintSampler(samples,project = equalEarth) {
  const tileSize = 18, stride = 100;
  const tiles = new Map();
  for (const [id,points] of samples.entries()) {
    const weight = 1/points.length;
    for (const [x,y] of points) {
      const tile = Math.floor(y/tileSize)*stride+Math.floor(x/tileSize);
      if (!tiles.has(tile)) tiles.set(tile,[]);
      tiles.get(tile).push({x,y,id,weight});
    }
  }
  const scanHeight = 2;
  function contains(edges,x,y) {
    let inside = false;
    for (const [ax,ay,bx,by] of edges) {
      if ((ay > y) !== (by > y) && x < ax+(bx-ax)*(y-ay)/(by-ay)) inside = !inside;
    }
    return inside;
  }
  return ({type,coordinates}) => {
    const hits = new Set();
    for (const polygon of type === 'Polygon' ? [coordinates] : coordinates) {
      if (!polygon.length) continue;
      const rings = polygon.map(ring => ring.map(([lon,lat]) => project(lon,lat)));
      let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
      for (const [x,y] of rings[0]) {
        left = Math.min(left,x); right = Math.max(right,x);
        top = Math.min(top,y); bottom = Math.max(bottom,y);
      }
      const scanlines = new Map();
      for (const ring of rings) {
        for (let i = 0, j = ring.length-1; i < ring.length; j = i++) {
          const [ax,ay] = ring[j], [bx,by] = ring[i];
          if (ay === by) continue;
          const edge = [ax,ay,bx,by];
          const first = Math.floor(Math.min(ay,by)/scanHeight), last = Math.floor(Math.max(ay,by)/scanHeight);
          for (let scan = first; scan <= last; scan++) {
            if (!scanlines.has(scan)) scanlines.set(scan,[]);
            scanlines.get(scan).push(edge);
          }
        }
      }
      for (let row = Math.floor(top/tileSize); row <= Math.floor(bottom/tileSize); row++) {
        for (let column = Math.floor(left/tileSize); column <= Math.floor(right/tileSize); column++) {
          for (const point of tiles.get(row*stride+column) ?? []) {
            const {x,y} = point;
            if (x < left || x > right || y < top || y > bottom || hits.has(point)) continue;
            if (contains(scanlines.get(Math.floor(y/scanHeight)) ?? [],x,y)) hits.add(point);
          }
        }
      }
    }
    const scores = new Map();
    for (const {id,weight} of hits) scores.set(id,(scores.get(id) ?? 0)+weight);
    return [...scores].filter(([,score]) => score >= .17).map(([id,score]) => [id,Math.round(score*1000)]);
  };
}

const normalizedName = name => name.normalize('NFKD').toLowerCase().replace(/[^a-z0-9]/g,'');
const toGameYear = year => year < 0 ? year+1 : year;
const fromGameYear = year => year <= 0 ? year-1 : year;
const yearText = year => `${year < 0 ? '-' : ''}${String(Math.abs(year)).padStart(4,'0')}`;
const periodText = (from,to) => `${yearText(fromGameYear(from))}-${yearText(fromGameYear(to))}`;

// These aliases link different names for the same polity, rather than conflating successor states.
const aliases = {
  northernsong:['song'], southernsong:['song'], kievanrus:['rus'], qin:['qin'],
  handynasty:['western-han','eastern-han'], westernhan:['western-han'], easternhan:['eastern-han'],
  westernxia:['western-xia'], chola:['chola'], ming:['ming'], qing:['qing'],
  lateqingdynasty:['qing'], yuan:['yuan'],
};

function datedPolities(row) {
  const [name,first,last,type,wikipedia,wikidata,...rest] = row;
  if (name !== 'Byzantine Empire' || last < 1453) return [row];
  // Cliopatria carries the remaining Peloponnese territory under Byzantium past 1453.
  // Constantine's court fell in 1453 and Mistra fell to the Ottomans in 1460.
  return [
    [name,first,Math.min(last,1452),type,wikipedia,wikidata,...rest],
    ['Despotate of the Morea',Math.max(first,1453),Math.min(last,1459),type,'','',...rest],
    ['Ottoman Empire',Math.max(first,1460),last,type,'','',...rest],
  ].filter(([,start,end]) => start <= end);
}

export function buildHistoricalTerritories(cells, rows, footprints, catalog) {
  const events = new Map(), active = new Set(), open = new Map(), periods = new Map();
  const catalogByName = Map.groupBy(catalog,row => normalizedName(row.name));
  const catalogById = Map.groupBy(catalog,row => row.id);
  const catalogByWikidata = Map.groupBy(catalog.filter(row => row.wikidata),row => row.wikidata);
  const boundary = year => {
    if (!events.has(year)) events.set(year,{start:[],end:[]});
    return events.get(year);
  };
  for (const [name,first,last,type,,wikidata,,area,,geometry] of rows.flatMap(datedPolities)) {
    // Parenthesized composite outlines and relationship polygons are not states of their own.
    if (type !== 'P' || name.startsWith('(') || !footprints[geometry]?.length) continue;
    const normalized = normalizedName(name);
    const candidates = [...(aliases[normalized] ?? []).flatMap(id => catalogById.get(id) ?? []),...catalogByName.get(normalized) ?? [],
      ...catalogByWikidata.get(wikidata) ?? []];
    const row = {name,area,geometry,candidates,defaultId:`atlas-${normalized}`};
    boundary(toGameYear(first)).start.push(row);
    boundary(toGameYear(last)+1).end.push(row);
  }
  for (const {period} of catalog) {
    const [,first,last] = period.match(/^(-?\d{4})-(-?\d{4})$/);
    boundary(toGameYear(Number(first)));
    boundary(toGameYear(Number(last))+1);
  }
  function close(cell,year) {
    const {id,name,start} = open.get(cell);
    const period = periodText(start,year-1);
    const key = JSON.stringify([id,name,period]);
    if (!periods.has(key)) periods.set(key,{id,name,period,provinces:[]});
    periods.get(key).provinces.push(cells[cell].key);
    open.delete(cell);
  }
  for (const [year,{start,end}] of [...events].sort((a,b) => a[0]-b[0])) {
    for (const row of end) active.delete(row);
    for (const row of start) active.add(row);
    const winners = new Map();
    for (const row of active) {
      const record = row.candidates.find(candidate => periodContains(candidate.period,year));
      const id = record?.id ?? row.defaultId;
      const name = record?.name ?? row.name;
      for (const [cell,coverage] of footprints[row.geometry]) {
        const seat = record?.capital && record.foundingProvinces?.[0] === cells[cell].key;
        if (coverage < (seat ? 200 : 420)) continue;
        const score = coverage + (seat ? 850 : 0);
        const winner = winners.get(cell);
        if (!winner || score > winner.score || score === winner.score && row.area < winner.area) {
          winners.set(cell,{id,name,score,area:row.area});
        }
      }
    }
    for (const [cell,realm] of open) {
      const next = winners.get(cell);
      if (!next || next.id !== realm.id || next.name !== realm.name) close(cell,year);
    }
    for (const [cell,{id,name}] of winners) if (!open.has(cell)) open.set(cell,{id,name,start:year});
  }
  for (const row of periods.values()) row.provinces.sort();
  return [...periods.values()].sort((a,b) => a.id.localeCompare(b.id) || a.period.localeCompare(b.period));
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [input,output] = process.argv.slice(2);
  if (!input || !output) throw new Error('Usage: node tools/import-historical.mjs <Cliopatria shards directory> <output YAML>');
  const rows = JSON.parse(readFileSync(resolve(input,'index.json'),'utf8')).rows;
  const cells = atlasCells();
  const measure = makeFootprintSampler(provinceSamples(cells));
  const footprints = {};
  const polityRows = rows.filter(([name,,,type]) => type === 'P' && !name.startsWith('('));
  for (const [shard,entries] of Map.groupBy(polityRows,row => row[8])) {
    const geometries = JSON.parse(readFileSync(resolve(input,`shard-${shard}.json`),'utf8'));
    for (const id of new Set(entries.map(row => row[9]))) footprints[id] = measure(geometries[id]);
  }
  const catalog = yaml.load(read('../attributes/countries.yaml')).countries;
  const periods = buildHistoricalTerritories(cells,rows,footprints,catalog);
  writeHistoricalTerritories(output,reviewHistoricalTerritories(periods,cells.map(cell => cell.key),catalog,readHistoricalReviews()));
}
