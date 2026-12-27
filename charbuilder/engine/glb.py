"""Encode a self-contained, textured glTF 2.0 model."""
import io
import json
import struct
import cv2
import numpy as np
from PIL import Image
from geometry import normals
from reference import SIZE


def colour_atlas(rgb,mask):
    # Preserve front detail. Estimate the hidden surface with colours sampled
    # from the rim, so the eyes or logos do not appear twice on the figure.
    dist = cv2.distanceTransform(mask,cv2.DIST_L2,5)
    weights = np.exp(-dist/12) * mask
    blurred = cv2.GaussianBlur(rgb.astype("f")*weights[:,:,None],(0,0),24)
    den = cv2.GaussianBlur(weights,(0,0),24)
    rim = blurred / np.maximum(den[:,:,None],1e-6)
    broad = cv2.GaussianBlur(rgb,(0,0),22)
    rim = np.where((den>.00085)[:,:,None],rim,broad)
    t = np.clip((dist-1)/16,0,1)[:,:,None]
    back = (rgb*(1-t) + (.68*rim+.32*broad)*t).clip(0,255).astype(np.uint8)
    output = io.BytesIO()
    artist = Image.Exif()
    artist[315] = "zhone"
    Image.fromarray(np.hstack((rgb,back))).save(output,"JPEG",quality=95,subsampling=0,
                                                optimize=True,exif=artist)
    return output.getvalue()


def chunk(data,kind):
    return struct.pack("<I4s",len(data),kind) + data


def export(v,faces,original_z,xy,rgb,mask,details):
    # Share normals across the UV seam. Duplicate only the vertices on that seam.
    nrm = normals(v,faces)
    rear = original_z[faces].mean(axis=1)<0
    remap, index = np.unique(faces.astype(np.int64)+rear[:,None]*len(v),return_inverse=True)
    table = remap%len(v)
    uv = (xy[table]+.5)/SIZE
    uv[:,0] = (uv[:,0]+(remap>=len(v)))*.5
    pos = v[table]
    views, accessors, data = [], [], bytearray()
    def add(raw,target=None):
        info = dict(buffer=0,byteOffset=len(data),byteLength=len(raw))
        if target:
            info["target"] = target
        views.append(info)
        data.extend(raw)
        data.extend(bytes(-len(data)%4))
        return len(views)-1
    def attribute(arr,kind,comp=5126):
        info = dict(componentType=comp,count=len(arr),type=kind,
                    bufferView=add(arr.tobytes(),34962 if comp==5126 else 34963))
        if not accessors:
            info.update(min=arr.min(axis=0).tolist(),max=arr.max(axis=0).tolist())
        accessors.append(info)
        return len(accessors)-1
    attrs = {"POSITION":attribute(pos.astype("<f4"),"VEC3"),
             "NORMAL":attribute(nrm[table].astype("<f4"),"VEC3"),
             "TEXCOORD_0":attribute(uv.astype("<f4"),"VEC2")}
    small = len(table)<65535
    indices = attribute(index.flatten().astype("<u2" if small else "<u4"),"SCALAR",5123 if small else 5125)
    image = add(colour_atlas(rgb,mask))
    doc = {
        "asset":{"version":"2.0","extras":{"creator":"zhone",**details}},
        "scene":0,"scenes":[{"nodes":[0]}],"nodes":[{"name":"Subject","mesh":0}],
        "meshes":[{"primitives":[dict(attributes=attrs,indices=indices,material=0)]}],
        "materials":[{"name":"Reference colours","pbrMetallicRoughness":{
            "baseColorTexture":{"index":0},"roughnessFactor":.69,"metallicFactor":0}}],
        "textures":[{"source":0,"sampler":0}],"samplers":[{"wrapS":33071,"wrapT":33071}],
        "images":[{"bufferView":image,"mimeType":"image/jpeg"}],
        "accessors":accessors,"bufferViews":views,"buffers":[{"byteLength":len(data)}],
    }
    header = json.dumps(doc,allow_nan=False,separators=(",",":")).encode()
    body = chunk(header + b" "*(-len(header)%4),b"JSON")+chunk(data,b"BIN\x00")
    return struct.pack("<4sII",b"glTF",2,len(body)+12)+body
