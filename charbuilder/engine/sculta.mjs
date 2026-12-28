// A job supplies numbers only. The generated program has a fixed operation
// and material. Each solid gets a fresh session, sharing the WASM runtime.
import { createInterface } from 'node:readline';
import { loadSculta } from 'sculta-3d';
const engine = await loadSculta();
const line = coords => '[' + coords.map(p => '(' + p.map(x => Number(x).toFixed(5)).join(',') + ')').join(',') + ']';
function shape(part) {
  if (part.rings) {
    const profiles = part.rings.map(([x,y,z,rx,rz]) => {
      const points = Array.from({length:part.segments},(_,i) => {
        const angle = 2*Math.PI*i/part.segments;
        return [x+rx*Math.cos(angle),z+rz*Math.sin(angle)];
      });
      return '(' + Number(y).toFixed(5) + ',' + line(points) + ')';
    });
    return 'loft([' + profiles.join(',') + '],segs=' + Number(part.segments) + ')';
  }
  const inner = part.holes.length ? ',holes=[' + part.holes.map(line).join(',') + ']' : '';
  return 'extrude2d(' + line(part.outline) + ',-1,1' + inner +
    ') | mat("enamel",color=(' + part.rgb.map(Number).join(',') + '),roughness=0.58)';
}
for await (const input of createInterface({input:process.stdin,terminal:false})) {
  const scene = engine.createSession();
  try {
    const { parts } = JSON.parse(input);
    for (const [i, part] of parts.entries()) {
      const name = 'trace' + i;
      const code = name + ' = ' + shape(part);
      const result = scene.eval(code);
      if (!result.ok || !scene.invariants(name).watertight) throw new Error('Invalid Sculta solid');
    }
    const data = Buffer.from(scene.exportSceneBytes('stl'));
    process.stdout.write(String(data.length)+'\n');
    process.stdout.write(data);
  } catch {
    process.stdout.write('0\n');
  } finally {
    scene.free();
  }
}
