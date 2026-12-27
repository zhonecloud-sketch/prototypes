// Rebuild the six offline examples from the verified game archive.
'use strict';
const {writeFileSync,readFileSync} = require('node:fs');
const {join} = require('node:path');
const assert = require('node:assert/strict');
const P = require('./policy.js');
const lib = require('./game-lib.cjs')(process.argv[2]);
const rows = readFileSync(join(__dirname,'rules-and-strategy.md'),'utf8').split('\n')
  .filter(line=>/^\| \d+ \|/.test(line)).map(line=>line.split('|').map(x=>x.trim()));
assert.equal(rows.length,16);
const examples = Array.from({length:6},(_,i)=>{
  const days = P.calendar(lib,i+1);
  for (const row of days) {
    const {temp,sky} = row.actual;
    assert.equal(P.arrow[temp]+' '+P.weather[sky],rows[row.day-1][i+2]);
  }
  return days;
});
const text = '// SkySim • zhone. Six checked schedules from Tomorrow’s Sky 0.1.1.\n'+
  'const skyExamples = [\n'+examples.map(days=>'  [\n'+days.map(d=>'    '+JSON.stringify(d)).join(',\n')+'\n  ]').join(',\n')+
  '\n];\nif (typeof module !== "undefined") module.exports = skyExamples;\n';
writeFileSync(join(__dirname,'examples.js'),text);
console.log('All 96 pairs agree with the recorded seasons.');
