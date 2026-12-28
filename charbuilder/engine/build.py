"""Build a registered, coloured GLB from one to six reference images."""
import argparse
from pathlib import Path
import json
import cv2
import numpy as np
import assembly as cad
from projection import SIZE, project, iou, outline, raster
import glb
import reference
from geometry import local_coordinates

ENGINES = ("sculta","build123d")
MAX_TOTAL = 20*1024*1024


def checked(images):
    if not 1<=len(images)<=6 or images[0][0]!=0 or any(type(a)!=int or a not in cad.ANGLES for a,_ in images):
        raise ValueError("Choose a front image and up to five other directions.")
    if len({a for a,_ in images})!=len(images):
        raise ValueError("Give each image a different direction.")
    if sum(len(data) for a,data in images)>MAX_TOTAL:
        raise ValueError("Select up to 20 MB in total.")


def unpack(raw):
    if raw[:4]!=b"CBR1" or not 12<len(raw)<=MAX_TOTAL+100000:
        raise ValueError("The image package is invalid.")
    size = int.from_bytes(raw[4:8],"little")
    if not 0<size<=95000:
        raise ValueError("The input header is invalid.")
    head = json.loads(raw[8:8+size])
    offset = 8+size
    images = []
    for row in head["images"]:
        n = row["length"]
        if type(n)!=int or not 24<=n<=12*1024*1024 or offset+n>len(raw):
            raise ValueError("The reference size is invalid.")
        images.append((row["angle"],raw[offset:offset+n]))
        offset += n
    if offset!=len(raw):
        raise ValueError("Unexpected data in package.")
    checked(images)
    return images,head.get("guided",True),head.get("marks",[])


def build(data,engine,depth=100,progress=lambda stage:None,*,views=(),guided=True,marks=()):
    if engine not in ENGINES or type(depth) is not int or not 40<=depth<=160:
        raise ValueError("Unknown builder or depth.")
    progress("tracing")
    images = [(0,data),*views]
    checked(images)
    guide = cad.annotated(images) if guided and not marks else None
    if guide:
        cameras,parts = guide
        kind = "guided"
    else:
        import segments
        cameras,parts,kind = segments.detect(images,marks)
    progress("building")
    mono = not any(abs(a) in (90,45) for a in cameras)
    if kind=="guided" and mono:
        for p in parts:
            p.mode = "single"
    main = cameras[0]
    fields = None
    if mono and kind!="portrait":
        fields = reference.depth_field(main.mask,main.rgb)
    if kind=="portrait":
        dist = cv2.distanceTransform(parts[0].masks[0],cv2.DIST_L2,5)
        fields = (dist*0,dist,dist)
    results = []
    parents = {p.parent for p in parts if p.parent}
    surfaces = {}
    started = False
    def correcting():
        nonlocal started
        if not started:
            progress("correcting")
            started = True
    if kind in ("automatic","marked") and main.points is not None and not mono:
        import figure
        detected = len(parts)-len(marks)
        results = figure.fit(images,cameras,parts[:detected],engine,depth/100,correcting)
        if results:
            # The close-up can recover extra features. Keep every manual trace.
            parts = parts[detected:]
            if marks:
                surfaces["Body"] = cad.support(results[0],main)
    for part in parts:
        args = surfaces if part.mode=="layer" else fields
        result = cad.solve(part,cameras,engine,depth/100,args,correcting)
        if part.name in parents:
            surfaces[part.name] = cad.support(result,main)
        results.append(result)
    correcting()
    progress("colouring")
    trace = []
    for angle,camera in cameras.items():
        target = camera.mask
        combined = np.zeros_like(target)
        for res in results:
            local,centre = local_coordinates(res.v)
            combined |= np.isfinite(raster(project(local+centre,camera.overlay)[res.f])).astype("uint8")
        trace.append(dict(angle=angle,fit=iou(combined,target),after=outline(combined),target=outline(target)))
    scores = [r.report for r in results]
    low = min(s["fit"] for s in scores)
    total = sum(len(r.f) for r in results)
    info = dict(engine=engine,depth=depth,overlay=main.overlay,views=[v.overlay for v in cameras.values()],
                parts=scores,triangles=total,method=kind,threshold=cad.THRESHOLD,fit=low,
                initialFit=min(s["initialFit"] for s in scores),silhouettes=trace,
                passed=bool(low>=cad.THRESHOLD),version=2)
    result = glb.export(results,cameras,info)
    if len(result)>22*1024*1024:
        raise ValueError("The model is too complex. Try a simpler image.")
    return result,info


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("image",type=Path)
    parser.add_argument("output",type=Path)
    parser.add_argument("--engine",choices=ENGINES,required=True)
    parser.add_argument("--depth",type=int,default=100)
    parser.add_argument("--view",action="append",nargs=2,metavar=("DEGREES","IMAGE"),default=[])
    parser.add_argument("--automatic",action="store_true")
    args = parser.parse_args()
    result, info = build(args.image.read_bytes(),args.engine,args.depth,print,
                         views=[(int(angle),Path(path).read_bytes()) for angle,path in args.view],
                         guided=not args.automatic)
    args.output.write_bytes(result)
    args.output.with_suffix(".glb.credit.txt").write_text("Creator: zhone\n")
    print(json.dumps({k:info[k] for k in ("method","engine","triangles","fit","initialFit","passed")}))
    for part in info["parts"]:
        print(part["name"],part["initialFit"],"->",part["fit"])
