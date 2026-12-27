// Node checks use the same pinned game package as the local launcher.
'use strict';
const {createHash} = require('node:crypto');
const {execFileSync} = require('node:child_process');
const {readFileSync} = require('node:fs');
const {join,resolve} = require('node:path');
const {runInNewContext} = require('node:vm');
const digest = '5d9248d47025cbdf7d5069feebeb3bd8811eed68219b64c2f3234263a317b894';
module.exports = function load(source) {
  const path = resolve(source || join(__dirname,'offline','weather-0.1.1.zip'));
  if (createHash('sha256').update(readFileSync(path)).digest('hex') !== digest)
    throw Error('This file is not the verified weather v0.1.1 archive.');
  const lib = {};
  for (const file of ['ga-kernel.js','rules.js']) {
    const text = execFileSync('unzip',['-p',path,'game/'+file],{encoding:'utf8'});
    runInNewContext(text,{window:lib},{filename:file,timeout:3000});
  }
  return lib;
};
