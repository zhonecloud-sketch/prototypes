// Load the pinned Game-Anything engine without a DOM.
const fs = require('node:fs');
const {createHash} = require('node:crypto');
const {join} = require('node:path');
const {compileFunction} = require('node:vm');
const lib = {};
for (const [name,hash] of [
  ['ga-kernel','5a5fbd7ddd8ea551e76cac09febad6cab7be17b4986b8186a37783b2c83068e9'],
  ['rules','1313c234c7ecae85912241a5ef3af7b3c6c612883984d243035018d38859053d']
]) {
  const src = fs.readFileSync(join(__dirname,'../dist/engine',name+'.js'));
  if (createHash('sha256').update(src).digest('hex')!==hash) throw Error(name+' changed');
  compileFunction(src.toString(),['window'])(lib);
}
module.exports = () => lib.GAKernel(lib.GAME_RULES);
