"""Exercise the installed CAD kernels and inspect the GLB in memory."""
import hashlib
import io
import json
from pathlib import Path
import struct
import unittest
from unittest.mock import patch
import cv2
import numpy as np
from PIL import Image, ImageDraw
from assembly import View, Result, solve
from build import build, unpack
from reference import register, read_photo, silhouette
from projection import CENTRE, SIZE, raster, project, iou
from segments import layer
import figure
import portrait
import segments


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


def sheet(profile,tilt=0):
    # A standing figure with a printed caption and a rule across the shoes.
    width = 160 if profile else 200
    mid = width//2
    paper = Image.new("RGB",(width,640),"white")
    draw = ImageDraw.Draw(paper)
    hair,skin,fabric = (54,31,24),(181,128,92),(102,122,213)
    draw.ellipse((mid-36,16,mid+36,118),fill=hair)
    draw.rectangle((mid-18,100,mid+18,155),fill=hair)
    draw.rounded_rectangle((mid-54,135,mid+54,578),radius=26,fill=fabric)
    draw.rounded_rectangle((mid-70,145,mid+70,227),radius=19,fill=fabric)
    for x in ([mid] if profile else [mid-62,mid+62]):
        draw.rounded_rectangle((x-10,209,x+10,367),radius=10,fill=skin)
    for x in ([mid] if profile else [mid-22,mid+22]):
        draw.rounded_rectangle((x-11,570,x+11,623),radius=8,fill=skin)
    if tilt:
        paper = paper.rotate(tilt,fillcolor="white")
        draw = ImageDraw.Draw(paper)
    for y in [7,622]:
        draw.line((0,y,width-1,y),fill="black",width=2)
    draw.text((mid-13,626),"SIDE" if profile else "FRONT",fill="black")
    out = io.BytesIO()
    paper.save(out,"PNG")
    return out.getvalue()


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
    info = doc["asset"]["extras"]
    assert len(info["parts"])==len(doc["nodes"])==len(doc["meshes"])==len(doc["materials"])
    assert len(info["parts"])>0
    assert info["fit"]==min(p["fit"] for p in info["parts"])
    assert info["threshold"]==.95
    assert info["passed"]==all(p["fit"]>=.95 for p in info["parts"])
    triangles = 0
    for i,node in enumerate(doc["nodes"]):
        part = info["parts"][i]
        assert part["fit"]==min(m["fit"] for m in part["views"])
        assert part["passed"]==(part["fit"]>=.95)
        assert node["mesh"]==i and node["name"]==part["name"]
        prim = doc["meshes"][i]["primitives"][0]
        assert prim["material"]==i
        pos = attribute(prim["attributes"]["POSITION"])
        normals = attribute(prim["attributes"]["NORMAL"])
        uv = attribute(prim["attributes"]["TEXCOORD_0"])
        indices = attribute(prim["indices"]).reshape(-1,3)
        assert np.all(np.isfinite(pos)) and np.ptp(pos,axis=0).min()>.00005
        assert np.allclose(np.linalg.norm(normals,axis=1),1,atol=.00015)
        assert np.all((uv>=0)&(uv<=1)) and indices.max()<len(pos)
        assert len(indices)==part["triangles"]
        triangles+=len(indices)
        # Mesh closure after welding the duplicated texture seam.
        _,remap = np.unique(pos,axis=0,return_inverse=True)
        f = remap.reshape(-1)[indices]
        edges = np.stack([f,np.roll(f,1,axis=1)],axis=-1).reshape(-1,2)
        _,counts = np.unique(np.sort(edges,axis=1),axis=0,return_counts=True)
        assert np.all(counts%2==0), f"Open boundary in {part['name']}"
    assert triangles==info["triangles"]
    image = Image.open(io.BytesIO(view(doc["images"][0]["bufferView"])))
    assert image.getexif()[315]=="zhone"
    assert np.ptp(np.asarray(image),axis=(0,1)).max()>40
    return info


class TestEngines(unittest.TestCase):
    def test_engines(self):
        digests = []
        for engine in ("sculta","build123d"):
            steps = []
            result, meta = build(fixture(),engine,100,steps.append)
            self.assertEqual(steps,["tracing","building","correcting","colouring"])
            self.assertEqual(check_glb(result)["engine"],engine)
            self.assertGreaterEqual(meta["fit"],.95)
            self.assertGreaterEqual(len(meta["parts"]),4)
            self.assertGreaterEqual(meta["fit"],meta["initialFit"])
            self.assertLess(len(result),22*1024*1024)
            digests.append(hashlib.sha256(result).hexdigest())
        self.assertNotEqual(*digests)

    def test_masks(self):
        _,_,paths,info = register(fixture())
        self.assertEqual(info["trace"],"alpha")
        self.assertEqual(len(paths),2)
        self.assertEqual(len(paths[0].interiors),1)
        self.assertEqual(register(fixture(False))[3]["trace"],"outline")

    def test_package(self):
        data = fixture()
        header = json.dumps({"images":[{"length":len(data),"angle":a} for a in [0,90]]}).encode()
        bundle = b"CBR1"+len(header).to_bytes(4,"little")+header+data*2
        self.assertEqual(unpack(bundle)[0],[(0,data),(90,data)])
        for broken in (bundle[:-1],bundle[1:],bundle+b"!"):
            with self.assertRaises(ValueError):
                unpack(broken)
        for bad in [0,30,360]:
            with self.assertRaises(ValueError):
                build(data,"sculta",views=[(bad,data)])

    def test_another_view(self):
        data = fixture()
        mark = {"name":"Badge","points":[[.37,.24],[.48,.24],[.48,.35],[.37,.35]]}
        packed,meta = build(data,"sculta",views=[(90,data)],marks=[mark])
        self.assertEqual([p["name"] for p in check_glb(packed)["parts"]],["Body","Badge"])
        self.assertEqual(len(meta["views"]),2)
        self.assertEqual(len(meta["parts"][0]["views"]),2)
        self.assertGreaterEqual(meta["fit"],.95)

        # An intentional depth change can miss the side view while the front
        # still fits. The minimum across all views must decide the verdict.
        packed,_ = build(data,"sculta",95,views=[(90,data)],marks=[mark])
        body = check_glb(packed)["parts"][0]
        self.assertGreaterEqual(body["views"][0]["fit"],.95)
        self.assertGreater(body["fit"],.90)
        self.assertLess(body["fit"],.95)
        self.assertFalse(body["passed"])

    def test_thin_feature(self):
        mask = np.zeros((SIZE,SIZE),np.uint8)
        cv2.ellipse(mask,(320,320),(16,2),-12,0,180,1,1)
        view = View(0,np.zeros((SIZE,SIZE,3),np.uint8),mask,{})
        part = layer("Brow L","Face",mask.copy(),"Face",2)
        for engine in ("sculta","build123d"):
            result = solve(part,{0:view},engine,1,{"Face":np.zeros_like(mask,"f")},lambda:None)
            actual = np.isfinite(raster(project(result.v,view.overlay)[result.f]))
            self.assertGreaterEqual(iou(actual,mask),.95)
            self.assertEqual(result.report["fit"],iou(actual,mask))

    def test_face_features(self):
        from matplotlib import get_data_path
        photo = (Path(get_data_path())/"sample_data"/"grace_hopper.jpg").read_bytes()
        for engine in ("sculta","build123d"):
            data,_ = build(photo,engine)
            info = check_glb(data)
            features = {p["name"] for p in info["parts"] if p["category"]=="Face"}
            self.assertTrue({"Eye L","Eye R","Iris L","Iris R","Brow L","Brow R",
                             "Nose","Upper lip","Lower lip"}<=features)
            self.assertGreaterEqual(info["fit"],.95)

    def test_sheet(self):
        for profile in (False,True):
            rgba,_ = read_photo(sheet(profile))
            mask,method = silhouette(rgba)
            self.assertEqual(method,"sheet")
            self.assertEqual(cv2.boundingRect(mask)[1:],(16,141 if profile else 145,608))
            self.assertFalse(mask[622,0])
            self.assertFalse(mask[624:].any())
            if not profile:
                self.assertFalse(mask[611,100])
                self.assertTrue(mask[622,78])

    def test_figure(self):
        # Keep the regression reproducible without storing private photos.
        # Simulate the detector responses on the test drawing. Both geometry
        # kernels, the crop, projection tests and export run unmodified.
        from matplotlib import get_data_path
        photo = (Path(get_data_path())/"sample_data"/"grace_hopper.jpg").read_bytes()
        points = portrait.landmarks(read_photo(photo)[0])
        points = (points-points[168])*(34/np.ptp(points[portrait.OVAL,0]))
        def labels(rgba,hands):
            red = rgba[:,:,0]
            return np.uint8((red==54).astype(int)+2*(red==181)+4*(red==102)),[]
        def landmarks(rgba):
            if rgba.shape[0]>rgba.shape[1]:
                return None
            p = points.copy()
            if rgba.shape[1]==160:
                p[:,0] = p[:,2]+34
            return p+[rgba.shape[1]/2,69,0]
        front,back,side = sheet(False),sheet(False,1),sheet(True)
        belt = {"name":"Belt","points":[[.3,.43],[.7,.43],[.7,.45],[.3,.45]]}
        with patch.object(portrait,"landmarks",landmarks),patch.object(segments,"classify",labels):
            # The side arm is in front of blue fabric. Only the arm texture
            # should pick up the skin colour at the same pixel.
            cameras,_,_ = segments.detect([(0,front),(-90,side)],[])
            photo = figure.Photo(cameras[-90],side)
            xy = np.array([[CENTRE]]),np.array([[280.]])
            self.assertGreater(photo.colour(*xy)[0,0,0],150)
            self.assertGreater(photo.colour(*xy,torso=True)[0,0,2],150)
            for engine in ("sculta","build123d"):
                data,_ = build(front,engine,views=[(180,back),(-90,side)],marks=[belt])
                info = check_glb(data)
                self.assertEqual(info["parts"][-1]["name"],"Belt")
                camera = np.array(info["views"][1]["matrix"])[:,:3]/SIZE
                np.testing.assert_allclose(camera@camera.T,np.eye(3),atol=1e-6)
                self.assertAlmostEqual(abs(camera[0,1]),np.sin(np.radians(1)),delta=.004)
                faces = [p for p in info["parts"] if p["category"]=="Face"]
                self.assertEqual(len(faces),9)
                self.assertTrue(all(p["views"][0]["grid"]["scale"]>1 for p in faces))
                self.assertGreaterEqual(info["fit"],.95)
                self.assertGreaterEqual(min(v["fit"] for v in info["silhouettes"]),.95)

    def test_cut_texture(self):
        # Use XY as texture coordinates. Both must interpolate along the same
        # edge, including triangles cut on two sides of a shared diagonal.
        mask = np.zeros((SIZE,SIZE),np.uint8)
        mask[10:240,10:125] = 1
        view = View(0,np.zeros((SIZE,SIZE,3),np.uint8),mask,{})
        part = layer("Hair","Accessory",mask,"Body",1)
        xy = np.float32([[80,100],[160,100],[160,200],[80,200]])
        v = np.column_stack([xy[:,0]-CENTRE,CENTRE-xy[:,1],np.zeros(4,"f")])/SIZE
        f = np.uint32([[0,2,1],[0,3,2]])
        n = np.tile(np.float32([0,0,1]),(4,1))
        base = Result(part,v,f,{},uv=xy[f],normals=n)
        surface = figure.cover(base,part,{0:view},np.zeros_like(mask,"f"))
        actual = project(surface.v,view.overlay)[surface.f,:2]
        np.testing.assert_allclose(actual,surface.uv,atol=.0001)

    def test_bad_input(self):
        for data,engine,depth in [(b"invalid","sculta",100),(b"","shell",100),(b"","build123d",999)]:
            with self.assertRaises(ValueError):
                build(data,engine,depth)


if __name__=="__main__":
    unittest.main()
