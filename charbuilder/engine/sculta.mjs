// All Sculta code comes from numeric, bounded traces. No user script is evaluated.
import { readFileSync } from 'node:fs';
import { loadSculta } from 'sculta-3d';

const { parts } = JSON.parse(readFileSync(0, 'utf8'));
const engine = await loadSculta();
const scene = engine.createSession();
const line = coords => '[' + coords.map(p => '(' + p.map(x => Number(x).toFixed(5)).join(',') + ')').join(',') + ']';
try {
  for (const [i, part] of parts.entries()) {
    const inner = part.holes.length ? ',holes=[' + part.holes.map(line).join(',') + ']' : '';
    const name = 'trace' + i;
    const code = name + ' = extrude2d(' + line(part.outline) + ',-1,1' + inner +
      ') | mat("enamel",color=(' + part.rgb.join(',') + '),roughness=0.58)';
    const result = scene.eval(code);
    if (!result.ok || !scene.invariants(name).watertight) throw new Error('Invalid Sculta solid');
  }
  // This binary stream is only an in-memory bridge to the surface colour pass.
  process.stdout.write(Buffer.from(scene.exportSceneBytes('stl')));
} finally {
  scene.free();
}
