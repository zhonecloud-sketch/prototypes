'use strict';
const fs=require('node:fs');
const assert=require('node:assert/strict');
const sha=x=>require('node:crypto').createHash('sha256').update(x).digest('hex');
const engine=require('./lab/tests/engine.cjs')();
const ranges={previous:[1,100100000],development:[120000001,120100000],
  validation:[130000001,130100000],test:[150000001,150100000]};
const seen=new Set(),test=[],digests={};
let last=0;
for(const [role,[lo,hi]] of Object.entries(ranges)) {
  assert(lo>last && hi>=lo && hi<2**32);
  last=hi;
  if(role==='previous') continue;
  const block=[];
  for(let id=lo;id<=hi;id++) {
    engine.api.reset(id);
    const s=engine.S;
    assert.equal(s.difficulty,2);
    const key=sha(JSON.stringify([s.core,s.expect,s.gap,s.shocks]));
    assert(!seen.has(key));
    seen.add(key);
    block.push(key);
    if(role==='test') test.push(id);
  }
  digests[role]=sha(block.join('\n'));
}
const list=test.join('\n')+'\n';
const record={ranges,unique:seen.size,digests,testIds:sha(list)};
for(const [file,data] of [['test-ids.txt',list],
  ['reservation.json',JSON.stringify(record,null,2)+'\n']]) {
  if(fs.existsSync(file)) assert.equal(fs.readFileSync(file,'utf8'),data);
  else fs.writeFileSync(file,data);
}
console.log(record);
