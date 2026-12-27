"""Build a registered, coloured GLB from one image."""
import argparse
from pathlib import Path
import json
import numpy as np
import geometry
import glb
import reference

ENGINES = ("sculta","build123d")


def build(data,engine,depth=100,progress=lambda stage:None):
    if engine not in ENGINES or type(depth) is not int or not 40<=depth<=160:
        raise ValueError("Unknown builder or depth.")
    progress("tracing")
    mask,rgb,parts,overlay = reference.register(data)
    progress("building")
    v, faces = geometry.build(parts,rgb,engine)
    fields = reference.depth_field(mask,rgb)
    v,original_z,xy = geometry.shape(v,faces,fields,engine,depth/100)
    if not np.isfinite(v).all() or np.ptp(v[:,2]) < .0001:
        raise ValueError("Could not estimate depth. Try a clearer reference.")
    progress("colouring")
    details = dict(engine=engine,depth=depth,overlay=overlay,triangles=len(faces),
                   fit=geometry.overlay_fit(mask,xy,faces))
    result = glb.export(v,faces,original_z,xy,rgb,mask,details)
    return result,details


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("image",type=Path)
    parser.add_argument("output",type=Path)
    parser.add_argument("--engine",choices=ENGINES,required=True)
    parser.add_argument("--depth",type=int,default=100)
    args = parser.parse_args()
    result, info = build(args.image.read_bytes(),args.engine,args.depth,print)
    args.output.write_bytes(result)
    args.output.with_suffix(".glb.credit.txt").write_text("Creator: zhone\n")
    print(json.dumps(info,indent=2))
