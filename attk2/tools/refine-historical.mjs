import {readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import yaml from '../assets/js-yaml.js';
import {equalEarth} from '../assets/geography.mjs';
import {atlasCells} from './import-historical.mjs';

const [library] = process.argv.slice(2);
if (!library) throw new Error('Usage: node tools/refine-historical.mjs <path to polygon-clipping>');
const {default: clip} = await import(pathToFileURL(resolve(library)));
const root = new URL('../',import.meta.url);
const read = name => readFileSync(new URL(name,root),'utf8');
const {provinces} = JSON.parse(read('assets/earth-provinces.json'));
const {historicalScenarios} = yaml.load(read('attributes/scenarios.yaml'));
const cells = atlasCells();
const cellIds = new Map(cells.map(cell => [cell.key,cell.id]));
const tolerance = 1e-6;

function decode(ring) {
  const points = [];
  let x = 0, y = 0;
  for (let i = 0; i < ring.length; i += 2) {
    x += ring[i]; y += ring[i+1];
    points.push([x,y]);
  }
  return points;
}

function signedArea(points) {
  return points.reduce((sum,[x,y],i) => {
    const [u,v] = points[(i+1)%points.length];
    return sum + x*v-u*y;
  },0)/2;
}

function encode(points, outer) {
  const ring = [];
  for (const point of points) {
    const [x,y] = point.map(Math.round);
    const previous = ring.at(-1);
    if (!previous || previous[0] !== x || previous[1] !== y) ring.push([x,y]);
  }
  if (ring.length > 1 && ring[0][0] === ring.at(-1)[0] && ring[0][1] === ring.at(-1)[1]) ring.pop();
  const area = signedArea(ring);
  if (!area) return [];
  if ((area > 0) !== outer) ring.reverse();
  let px = 0, py = 0;
  return ring.flatMap(([x,y]) => {
    const delta = [x-px,y-py];
    px = x; py = y;
    return delta;
  });
}

// Reinsert shared vertices removed or created by clipping so the game can match both sides of each frontier.
function nodeRing(ring,vertices) {
  const result = [];
  for (let i = 0; i < ring.length; i++) {
    const [x,y] = ring[i], [u,v] = ring[(i+1)%ring.length];
    const dx = u-x, dy = v-y, length = Math.hypot(dx,dy);
    if (length < tolerance) continue;
    const onEdge = [];
    for (const point of vertices) {
      const sx = point[0]-x, sy = point[1]-y;
      const along = (sx*dx+sy*dy)/length;
      if (along > tolerance && along < length-tolerance && Math.abs(sx*dy-sy*dx) < tolerance*length) {
        onEdge.push({point,along});
      }
    }
    onEdge.sort((a,b) => a.along-b.along);
    result.push(ring[i],...onEdge.map(({point}) => point));
  }
  return result;
}

function refine(divisions) {
  const original = new Map(), divided = new Map(), neighbors = new Map();
  for (const [parent,sectors] of Map.groupBy(divisions,row => row.parent)) {
    const parentIndex = cellIds.get(parent);
    const [,name,packed] = provinces[parentIndex];
    const polygons = packed.map(polygon => polygon.map(decode));
    original.set(parent,polygons);
    const parts = [];
    let remaining = polygons;
    for (const {id,name,boundary} of sectors) {
      const mask = [boundary.map(([lon,lat]) => equalEarth(lon,lat).map(value => value*100))];
      const area = clip.intersection(remaining,mask);
      if (!area.length) throw new Error(`${id} does not cut ${parent}.`);
      parts.push([id,name,area]);
      remaining = clip.difference(remaining,mask);
    }
    if (!remaining.length) throw new Error(`The cuts removed all of ${parent}. Use a province claim instead.`);
    divided.set(parent,[[parent,name,remaining],...parts]);
    neighbors.set(parent,cells[parentIndex].near.map(index => cells[index].key));
  }

  const replacements = {};
  const edgePoints = key => divided.get(key)?.flatMap(([, ,polygons]) => polygons.flat(2)) ?? [];
  const adjacent = Map.groupBy([...neighbors].flatMap(([parent,others]) => others.map(key => ({key,parent}))),row => row.key);
  for (const id of new Set([...divided.keys(),...adjacent.keys()])) {
    const base = provinces[cellIds.get(id)];
    const localParents = adjacent.get(id)?.map(({parent}) => parent) ?? [];
    const vertices = localParents.flatMap(edgePoints);
    const parts = divided.get(id) ?? [[id,base[1],base[2].map(polygon => polygon.map(decode))]];
    if (divided.has(id)) vertices.push(...edgePoints(id),...original.get(id).flat(2));
    const features = parts.map(([key,name,polygons]) => {
      const encoded = polygons.map(polygon => {
        const rings = polygon.map((ring,index) => encode(nodeRing(ring,vertices),index === 0));
        return rings[0].length ? rings.filter(ring => ring.length) : [];
      }).filter(polygon => polygon.length);
      if (!encoded.length) throw new Error(`Refined province ${key} has no visible land.`);
      return [key,name,encoded];
    });
    if (divided.has(id) || JSON.stringify(base) !== JSON.stringify(features[0])) replacements[id] = features;
  }
  return replacements;
}

const maps = Object.fromEntries(historicalScenarios.map(({year,divisions}) => [year,refine(divisions)]));
writeFileSync(new URL('assets/earth-historical.json',root),JSON.stringify(maps)+'\n');
