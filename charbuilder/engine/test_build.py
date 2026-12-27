"""Exercise the installed CAD kernels and inspect the GLB in memory."""
import hashlib
import io
import json
import struct
import unittest
import numpy as np
from PIL import Image, ImageDraw
from build import build
from reference import register


def fixture(transparent=True, colour="#ef7736"):
    base = Image.new("RGBA",(256,320),None if transparent else "white")
    p = ImageDraw.Draw(base)
    p.rounded_rectangle((70,120,184,288),radius=54,fill="#f8a301")
    p.rounded_rectangle((24,16,224,169),radius=60,fill=colour)
    p.rounded_rectangle((36,40,212,143),radius=46,fill="#112255")
    p.ellipse((68,64,100,114),fill="#cceeff")
    p.ellipse((148,64,180,114),fill="#cceeff")
    p.ellipse((100,210,154,259),fill=(0,0,0,0) if transparent else "#173795")
    p.rectangle((197,220,241,246),fill="#22ccd7")
    data = io.BytesIO()
    base.save(data,"PNG")
    return data.getvalue()


def check_glb(data):
    magic, version, total, n, kind = struct.unpack_from("<4sIII4s",data)
    assert (magic,version,total,kind)==(b"glTF",2,len(data),b"JSON")
    doc = json.loads(data[20:20+n])
    assert doc["asset"]["extras"]["creator"]=="zhone"
    assert all("uri" not in item for item in doc["images"]+doc["buffers"])
    def view(i):
        entry = doc["bufferViews"][i]
        start = 28+n+entry.get("byteOffset",0)
        return data[start:start+entry["byteLength"]]
    def attribute(i):
        acc = doc["accessors"][i]
        dtype = {5126:"<f4",5123:"<u2",5125:"<u4"}[acc["componentType"]]
        return np.frombuffer(view(acc["bufferView"]),dtype).reshape(acc["count"],-1)
    prim = doc["meshes"][0]["primitives"][0]
    pos = attribute(prim["attributes"]["POSITION"])
    uv = attribute(prim["attributes"]["TEXCOORD_0"])
    indices = attribute(prim["indices"]).reshape(-1,3)
    assert np.all(np.isfinite(pos)) and np.ptp(pos,axis=0).min()>.05
    assert np.all((uv>=0)&(uv<=1)) and indices.max()<len(pos)
    assert len(indices)==doc["asset"]["extras"]["triangles"]
    image = Image.open(io.BytesIO(view(doc["images"][0]["bufferView"])))
    assert image.getexif()[315]=="zhone"
    assert np.ptp(np.asarray(image),axis=(0,1)).min()>120
    # Check closure after welding the duplicated texture seam.
    _, remap = np.unique(pos,axis=0,return_inverse=True)
    f = remap.reshape(-1)[indices]
    edges = np.stack([f,np.roll(f,1,axis=1)],axis=-1).reshape(-1,2)
    _, counts = np.unique(np.sort(edges,axis=1),axis=0,return_counts=True)
    assert np.all(counts==2)
    return doc["asset"]["extras"]


class TestEngines(unittest.TestCase):
    def test_engines(self):
        digests = []
        for engine in ("sculta","build123d"):
            steps = []
            result, meta = build(fixture(),engine,100,steps.append)
            self.assertEqual(steps,["tracing","building","colouring"])
            self.assertEqual(check_glb(result)["engine"],engine)
            self.assertGreater(meta["fit"],.98)
            self.assertLess(len(result),22*1024*1024)
            digests.append(hashlib.sha256(result).hexdigest())
        self.assertNotEqual(*digests)

    def test_masks(self):
        _,_,paths,info = register(fixture())
        self.assertEqual(info["trace"],"alpha")
        self.assertEqual(len(paths),2)
        self.assertEqual(len(paths[0].interiors),1)
        self.assertEqual(register(fixture(False))[3]["trace"],"outline")

    def test_bad_input(self):
        for data,engine,depth in [(b"invalid","sculta",100),(b"","shell",100),(b"","build123d",999)]:
            with self.assertRaises(ValueError):
                build(data,engine,depth)


if __name__=="__main__":
    unittest.main()
