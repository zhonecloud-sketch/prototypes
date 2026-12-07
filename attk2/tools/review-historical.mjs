import {readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import yaml from '../assets/js-yaml.js';
import {periodContains} from '../assets/simulation.mjs';

const gameYear = year => year < 0 ? year+1 : year;
function years(period) {
  const match = /^(-?\d{4})-(-?\d{4})$/.exec(period);
  if (!match || !Number(match[1]) || !Number(match[2])) throw new Error(`Invalid review period ${period}.`);
  const bounds = match.slice(1).map(value => gameYear(Number(value)));
  if (bounds[0] > bounds[1]) throw new Error(`Reversed review period ${period}.`);
  return bounds;
}

function date(year) {
  return year <= 0 ? `-${String(1-year).padStart(4,'0')}` : String(year).padStart(4,'0');
}

function update(timeline,first,last,select,replace) {
  return timeline.flatMap(row => {
    if (row.last < first || row.first > last || !select(row)) return [row];
    const parts = [];
    if (row.first < first) parts.push({...row,last:first-1});
    if (replace) parts.push({...replace,first:Math.max(first,row.first),last:Math.min(last,row.last)});
    if (row.last > last) parts.push({...row,first:last+1});
    return parts;
  });
}

export function reviewHistoricalTerritories(rows,provinces,countries,reviews) {
  const byProvince = new Map(provinces.map(id => [id,[]]));
  for (const {id,name,period,provinces} of rows) {
    const [first,last] = years(period);
    for (const key of provinces) byProvince.get(key).push({id,name,first,last});
  }
  const country = (id,year) => {
    if (id === 'unclaimed') return null;
    const row = countries.find(row => row.id === id && periodContains(row.period,year));
    if (!row) throw new Error(`${id} has no country record in ${date(year)}.`);
    return {id,name:row.name};
  };
  for (const {period,rename = {},only,claims = {}} of reviews) {
    const [first,last] = years(period);
    for (const [from,to] of Object.entries(rename)) {
      const replacement = country(to,first);
      country(to,last);
      for (const key of only ?? byProvince.keys()) {
        const timeline = byProvince.get(key);
        if (!timeline) throw new Error(`Unknown reviewed province ${key}.`);
        if (timeline.some(row => row.id === from && row.first <= last && row.last >= first)) {
          byProvince.set(key,update(timeline,first,last,row => row.id === from,replacement));
        }
      }
    }
    for (const [owner,keys] of Object.entries(claims)) {
      const replacement = country(owner,first);
      country(owner,last);
      for (const key of keys) {
        const timeline = byProvince.get(key);
        if (!timeline) throw new Error(`Unknown reviewed province ${key}.`);
        const edited = update(timeline,first,last,() => true,null);
        if (replacement) edited.push({...replacement,first,last});
        byProvince.set(key,edited);
      }
    }
  }
  const grouped = new Map();
  for (const [key,timeline] of byProvince) {
    const merged = [];
    for (const row of timeline.sort((a,b) => a.first-b.first)) {
      const prior = merged.at(-1);
      if (prior && prior.last >= row.first) throw new Error(`Overlapping review result for ${key}.`);
      if (prior?.id === row.id && prior.name === row.name && prior.last+1 === row.first) prior.last = row.last;
      else merged.push({...row});
    }
    for (const {id,name,first,last} of merged) {
      const period = `${date(first)}-${date(last)}`, group = JSON.stringify([id,name,period]);
      if (!grouped.has(group)) grouped.set(group,{id,name,period,provinces:[]});
      grouped.get(group).provinces.push(key);
    }
  }
  const result = [...grouped.values()];
  for (const row of result) row.provinces.sort();
  return result.sort((a,b) => a.id.localeCompare(b.id) || a.period.localeCompare(b.period) || a.name.localeCompare(b.name));
}

export function readHistoricalReviews() {
  return ['china','europe','americas'].flatMap(region =>
    yaml.load(readFileSync(new URL(`../attributes/${region}-history.yaml`,import.meta.url),'utf8')).historicalReviews);
}

export function writeHistoricalTerritories(output,periods) {
  writeFileSync(output,'# Cliopatria borders adapted to ATTK2 provinces (CC BY 4.0), with dated corrections. See docs/HISTORICAL-SOURCES.md.\n' +
    'historicalTerritories:\n' + periods.map(row => `  - ${JSON.stringify(row)}\n`).join(''));
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [input,output] = process.argv.slice(2);
  if (!input || !output) throw new Error('Usage: node tools/review-historical.mjs <territories input YAML> <output YAML>');
  const read = name => readFileSync(new URL(name,import.meta.url),'utf8');
  const {countries} = yaml.load(read('../attributes/countries.yaml'));
  const {provinces} = JSON.parse(read('../assets/earth-provinces.json'));
  const {historicalTerritories} = yaml.load(readFileSync(input,'utf8'));
  writeHistoricalTerritories(output,reviewHistoricalTerritories(historicalTerritories,provinces.map(([id]) => id),countries,readHistoricalReviews()));
}
