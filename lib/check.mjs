// Run from any directory with Node 22.15+ or Node 24.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, accessSync } from 'node:fs';
import { registerHooks, createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const root = new URL('../', import.meta.url);
const at = path => new URL(path, root);
const read = path => readFileSync(at(path), 'utf8');
const { libraries } = JSON.parse(read('lib/catalog.json'));
const { three, 'js-yaml': yaml } = libraries;
for (const lib of Object.values(libraries)) accessSync(at(lib.license));

const T = await import(at(three.entry));
const core = await import(at(three.core));
assert.equal(T.REVISION, three.version.split('.')[1]);
assert.equal(T.Vector3, core.Vector3);
assert.equal(new T.Vector3(3, 4, 0).length(), 5);

// Resolve the same bare specifiers as the browser import map.
const hooks = registerHooks({
  resolve(id, context, next) {
    if (id === 'three') return next(at(three.entry).href, context);
    if (id.startsWith('three/addons/')) {
      return next(at(three.addons + id.slice('three/addons/'.length)).href, context);
    }
    return next(id, context);
  }
});
const files = readdirSync(at(three.addons), {recursive: true}).filter(f => f.endsWith('.js'));
try {
  for (const file of files) await import(at(three.addons + file));
  const { OrbitControls } = await import('three/addons/controls/OrbitControls.js');
  assert.ok(OrbitControls.prototype instanceof T.Controls);
} finally {
  hooks.deregister();
}
const parser = createRequire(import.meta.url)(fileURLToPath(at(yaml.entry)));
assert.ok(read(yaml.entry).includes('js-yaml ' + yaml.version + ' '));
assert.deepEqual(parser.load('points: [3, 4]'), {points: [3, 4]});
console.log('Verified Three.js r' + T.REVISION + ', ' + files.length + ' add-ons and js-yaml ' + yaml.version);
