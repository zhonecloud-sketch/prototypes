"""Read the open Footballer rig in Blender and pack its rest mesh for the simulator."""
import array
import base64
import json
from pathlib import Path
import bpy

def pack(dtype, values):
    return base64.b64encode(array.array(dtype, values)).decode('ascii')

def xyz(v):
    return [round(a, 6) for a in (v.x, v.z, -v.y)]

rig = bpy.data.objects['Footballer']
bones = list(rig.data.bones)
lookup = {b.name: i for i,b in enumerate(bones)}
joints = [[b.name, lookup[b.parent.name] if b.parent else -1, *xyz(b.head_local)] for b in bones]
palette = {}
parts = []
for obj in rig.children:
    if obj.type != 'MESH':
        continue
    mesh = obj.data
    mesh.calc_loop_triangles()
    vertices, indices, cache = [], [], {}
    for tri in mesh.loop_triangles:
        m = obj.material_slots[tri.material_index].material
        palette[m.name] = [round(c, 6) for c in m.diffuse_color[:3]]
        paint = list(palette).index(m.name)
        for index in tri.vertices:
            key = (index, paint)
            if key not in cache:
                v = mesh.vertices[index]
                weights = sorted([(g.weight, lookup[obj.vertex_groups[g.group].name]) for g in v.groups if g.weight > 0], reverse=True)
                assert 1 <= len(weights) <= 2 and abs(sum(w for w,_ in weights) - 1) < .0001
                cache[key] = len(cache)
                vertices.extend(round(a * 16000) for a in xyz(obj.matrix_world @ v.co))
                vertices.extend((paint, weights[0][1], weights[-1][1], round(weights[0][0] * 10000)))
            indices.append(cache[key])
    parts.append([obj.name, pack('h', vertices), pack('H', indices)])
out = Path(__file__).parent / 'src' / 'player.json'
out.write_text(json.dumps(dict(artist='zhone', joints=joints, palette=palette, parts=parts),separators=(',', ':')))
print(f'{len(parts)} pieces, {len(joints)} joints, {out.stat().st_size} bytes')
