'use strict';
// Independent playback of every recorded path. Check the two original
// policies directly, including the original lookup on incomplete games.
const fs=require('node:fs');
const {gunzipSync}=require('node:zlib');
const assert=require('node:assert/strict');
const {Worker,isMainThread,workerData}=require('node:worker_threads');
function verify(name) {
  const [method,k]=name.split('-');
  const label=k==='p'?'prices':'jobs';
  const guide=require('./lab/dist/policy.js');
  const plan=require('./lab/dist/plans.js')[label];
  const net=require('./lab/dist/network.js');
  const neural=require('./lab/dist/run.js').neural(require('./lab/dist/'+label+'.json'));
  const e=require('./lab/tests/engine.cjs')();
  const rows=gunzipSync(fs.readFileSync('games/'+name+'.csv.gz')).toString().trim().split('\n');
  assert.equal(rows.length,100001);
  for(let i=1;i<=100000;i++) {
    const [id,result,p,u,t,fp,fu,,first,count,path]=rows[i].split(',');
    e.api.reset(+id);
    const s=e.S;
    let misses=0;
    for(let j=0;j<path.length;j+=2) {
      const move=guide.moves[path[j]][0],answer=guide.say[path[j+1]][0];
      if(method==='v1') {
        const pair=neural({month:s.month,p:Math.round(s.headline*10),u:Math.round(s.unemp*10),
          trust:s.cred,rate:s.rate,event:net.news.indexOf(s.news),delta:s.lastMove??0,
          prior:j?net.answers.indexOf(guide.say[path[j-1]][0])-1:0});
        assert.equal(pair[0],move);
        assert.equal(pair[1],answer);
      } else if(method==='exact'||method==='nearest') {
        const exact=guide.choose(plan,path.slice(0,j),guide.read(s));
        if(exact) assert.equal(exact,path.slice(j,j+2));
        else {
          assert.equal(method,'nearest');
          if(!misses) assert.equal(+first,s.month);
          misses++;
        }
      }
      assert(e.api.step(move) && e.api.step(answer));
    }
    if(result==='missing') {
      assert.equal(method,'exact');
      assert(!s.outcome && !guide.choose(plan,path,guide.read(s)));
      assert.equal(s.month,+first);
      continue;
    }
    assert.equal(misses,+count);
    assert.equal(s.outcome==='won'?'won':s.cause,result);
    assert.equal(s.headline,+p);
    assert.equal(s.unemp,+u);
    assert.equal(s.cred,+t);
    if(s.outlook) {
      const f=e.def.forecast(s);
      assert.equal(f.headline,+fp);
      assert.equal(e.def.unemployment(f.gap),+fu);
    }
  }
  console.log(name,rows.length-1,'paths verified');
}
if(isMainThread) {
  for(const file of Object.keys(require('./games.json')))
    new Worker(__filename,{workerData:require('node:path').basename(file,'.csv.gz')});
} else verify(workerData);
