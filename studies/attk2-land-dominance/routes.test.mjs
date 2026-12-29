// Reference values come from the measured engine on Node 24.22.3.
// A tiny difference in travel time once changed the winner of world 181.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {earthArc,earthUnitVector,equalEarth,makeMap} from '../../attk2/assets/geography.mjs';
import {Military} from '../../attk2/assets/military.mjs';

test('Earth arcs handle the same point, antipodes and the date line',()=>{
  const point=(lon,lat)=>earthUnitVector(...equalEarth(lon,lat));
  const greenwich=point(0,0);
  assert.equal(earthArc(greenwich,greenwich),0);
  assert.equal(earthArc(greenwich,point(180,0)),Math.PI);
  const dateLine=earthArc(point(179,0),point(-179,0));
  assert(Math.abs(dateLine-Math.PI/90)<1e-12);
  const a=point(-74,40.7), b=point(139.7,35.7);
  assert.equal(earthArc(a,b),earthArc(b,a));
  assert(Math.abs(6371*earthArc(a,b)-10850)<50);
});

test('Replay distances match the measured 1000 CE map for every pair of provinces',()=>{
  const read=name=>JSON.parse(readFileSync(new URL('../../attk2/assets/earth-'+name+'.json',import.meta.url)));
  const atlas={...read('provinces'),historical:read('historical')};
  const map=makeMap('earth','398dae8adff20471',atlas,1000);
  const {cells}=map;
  const military=new Military({map,cells});
  const digest=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
  assert.equal(cells.length,4574);
  assert.equal(digest(military.vectors),'e5365c8780b34fd28f65fb3ebae17eef2b802f2f14f36749b937fe698c96b0fe');
  const routes=military.travelTimes.map(t=>Array.from(t));
  assert.equal(digest(routes),'2dcc1fab19a2d0ac9fcfa0b6285f082c882c3dff2b15e4ef705370743e918d0e');

  // Deployments also compare non-adjacent provinces. Hash the lower triangle
  // of the distance matrix in Big Endian order, one row at a time.
  const all=createHash('sha256'), row=Buffer.alloc(8*cells.length);
  for(let i=0;i<cells.length;i++) {
    for(let j=0;j<i;j++) row.writeDoubleBE(military.distance(cells[i],cells[j]),8*j);
    all.update(row.subarray(0,8*i));
  }
  assert.equal(all.digest('hex'),'e04cd378bc4b0432bf94a2bb4ad5afc9b325aebd33f7e1c5e4146911072f7e98');
});
