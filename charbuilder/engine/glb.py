"""Write an editable glTF mesh, local pivot and material for each traced part."""
import io
import json
import struct
import cv2
import numpy as np
from PIL import Image
from scipy.ndimage import distance_transform_edt
from scipy.sparse import coo_matrix
from geometry import normals, local_coordinates
from projection import SIZE, camera, project

PAD = 6


def nearest_colour(rgb,valid,fallback):
    if not valid.any():
        return np.broadcast_to(fallback,rgb.shape).copy()
    clean = cv2.erode(np.uint8(valid),np.ones((3,3),np.uint8))
    if np.count_nonzero(clean)<np.count_nonzero(valid)*.58:
        clean = np.uint8(valid)
    dist,nearest = distance_transform_edt(1-clean,return_indices=True)
    filled = rgb[tuple(nearest)]
    # Smooth holes left by other parts. Preserve sharp detail where visible.
    blurred = cv2.GaussianBlur(filled,(0,0),4)
    blend = np.clip((dist-1)/6,0,1)[:,:,None]
    mix = filled+(blurred.astype("f")-filled)*blend
    return (mix+(fallback-mix)*np.clip((dist-5)/24,0,1)[:,:,None]*.8).astype("uint8")


def swatch(result,views):
    # The camera with the most unoccluded pixels is the best fallback when
    # a side is unseen. Never copy a logo or eye onto the opposite surface.
    part = result.part
    candidates = sorted(part.visible.items(),key=lambda entry:int(entry[1].sum()),reverse=True)
    for a,valid in candidates:
        if valid.any():
            return np.median(views[a].rgb[valid>0],axis=0).astype("f")
    return np.float32([98,99,118])


def patches(results,views):
    boxes = {}
    for i,res in enumerate(results):
        p = res.part
        if res.uv is not None:
            # Fitted garment and hair surfaces share the body's colour map.
            if res.texture is not None:
                boxes[i,0] = (0,0,res.texture)
            continue
        default = swatch(res,views)
        for angle,mask in p.masks.items():
            x,y,w,h = cv2.boundingRect(mask)
            if w*h==0:
                continue
            valid = p.visible.get(angle,mask)[y:y+h,x:x+w]
            pixels = views[angle].rgb[y:y+h,x:x+w]
            patch = nearest_colour(pixels,valid,default)
            boxes[i,angle] = (x,y,patch)
        if not any(a==180 or abs(a)==90 for a in p.masks):
            x,y,patch = boxes[i,0]
            h,w = patch.shape[:2]
            mask = p.masks[0][y:y+h,x:x+w]
            # Blend towards a neutral, low-frequency shade over the hidden back.
            radius = cv2.distanceTransform(np.pad(mask,1),cv2.DIST_L2,3)[1:-1,1:-1]
            mix = .96*np.clip(radius/np.clip(min(w,h)*.16,2,19),0,1)[:,:,None]
            back = patch*(1-mix)+default*mix
            boxes[i,None] = (x,y,back.astype("uint8"))
    return boxes


def atlas(boxes):
    # Pack cropped camera images with replicated gutters for bilinear filtering.
    area = sum((v.shape[0]+PAD*2)*(v.shape[1]+PAD*2) for x,y,v in boxes.values())
    width = min(4096,max(768,(int(np.sqrt(area)*1.12)+127)//128*128))
    layout = {}
    x=y=row=0
    for key,(_,_,patch) in sorted(boxes.items(),key=lambda pair:-pair[1][2].shape[0]):
        h,w = np.array(patch.shape[:2])+PAD*2
        if x+w>width:
            y+=row
            x=row=0
        layout[key]=(x,y)
        x+=w
        row=max(h,row)
    height = int(y+row)
    if height>4096:
        raise ValueError("Too many detailed layers. Try fewer reference images.")
    data = np.zeros((height,width,3),dtype=np.uint8)
    for key,(x,y) in layout.items():
        patch = cv2.copyMakeBorder(boxes[key][2],PAD,PAD,PAD,PAD,cv2.BORDER_REPLICATE)
        h,w = patch.shape[:2]
        data[y:y+h,x:x+w] = patch
    output = io.BytesIO()
    exif = Image.Exif()
    exif[315] = "zhone"
    Image.fromarray(data).save(output,"JPEG",quality=95,subsampling=0,optimize=True,exif=exif)
    return output.getvalue(),layout,np.float32([width,height])


def smooth_normals(v,f):
    n = normals(v,f)
    a,b = f.ravel(),np.roll(f,1,axis=1).ravel()
    weight = np.clip((n[a]*n[b]).sum(1),0,1)**2
    graph = coo_matrix((weight,(a,b)),shape=(len(v),len(v))).tocsr()
    factor = np.maximum(1,np.asarray(graph.sum(axis=1)))
    for _ in range(3):
        n += .73*((graph@n)/factor-n)
        n /= np.maximum(1e-9,np.linalg.norm(n,axis=1,keepdims=True))
    bad = np.linalg.norm(n,axis=1)<.95
    n[bad] = [0,0,1]
    return n


def unwrap(i,result,views,boxes,layout,dims):
    v,f = result.v,result.f
    nrm = result.normals if result.normals is not None else smooth_normals(v,f)
    if result.uv is not None:
        xy = result.uv.reshape(-1,2)
        key = i if result.texture is not None else 0
        _,first,index = np.unique(np.column_stack([f.ravel(),xy]),axis=0,
                                  return_index=True,return_inverse=True)
        src = f.ravel()[first]
        uv = (xy[first]+np.array(layout[key,0])+PAD+.5)/dims
        return src,nrm[src],uv,index.ravel()
    angles = [a for idx,a in boxes if idx==i]
    if set(angles)=={0,None} and result.front is not None:
        which = (result.front[f].mean(axis=1)<0).astype('i')
    else:
        axes = []
        for a in angles:
            if a is not None and "matrix" in views[a].overlay:
                d = np.array(views[a].overlay["matrix"][2][:3])
                axes.append(d/np.linalg.norm(d))
            else:
                axes.append(camera(a if a is not None else 180)[2])
        look = nrm[f].mean(axis=1) @ np.float32(axes).T
        # Prefer a camera that actually saw the surface if two angles are close.
        for j,a in enumerate(angles):
            if a is None:
                continue
            m = result.part.visible.get(a)
            if m is not None:
                fraction = m.sum()/max(1,result.part.masks[a].sum())
                look[:,j] += .2*fraction
        which = np.argmax(look,axis=1)
    # Duplicate vertices only at UV seams. Their normals remain shared.
    remap,index = np.unique(f.astype(np.int64)+which[:,None]*len(v),return_inverse=True)
    src = remap%len(v)
    uv = np.zeros((len(src),2),"f")
    for j,a in enumerate(angles):
        idx = remap//len(v)==j
        xy = project(v[src[idx]],views[a if a is not None else 0].overlay)[:,:2]
        x,y,img = boxes[i,a]
        coords = np.clip(xy-[x,y],0,[img.shape[1]-1,img.shape[0]-1])
        uv[idx] = (coords+np.array(layout[i,a])+PAD+.5)/dims
    return src,nrm[src],uv,index.flatten()


def chunk(data,kind):
    return struct.pack("<I4s",len(data),kind)+data


def export(results,views,details):
    boxes = patches(results,views)
    texture,layout,dims = atlas(boxes)
    buffers,accessors,data = [],[],bytearray()
    nodes,meshes,materials = [],[],[]
    def add(raw,target=None):
        info = dict(buffer=0,byteOffset=len(data),byteLength=len(raw))
        if target:
            info["target"] = target
        buffers.append(info)
        data.extend(raw)
        data.extend(bytes(-len(data)%4))
        return len(buffers)-1
    def attribute(arr,kind,comp=5126,position=False):
        info = dict(componentType=comp,count=len(arr),type=kind,
                    bufferView=add(arr.tobytes(),34962 if comp==5126 else 34963))
        if position:
            info.update(min=arr.min(axis=0).tolist(),max=arr.max(axis=0).tolist())
        accessors.append(info)
        return len(accessors)-1
    for i,res in enumerate(results):
        table,nrm,uv,index = unwrap(i,res,views,boxes,layout,dims)
        pos,centre = local_coordinates(res.v)
        attrs = {"POSITION":attribute(pos[table].astype("<f4"),"VEC3",position=True),
                 "NORMAL":attribute(nrm.astype("<f4"),"VEC3"),
                 "TEXCOORD_0":attribute(uv.astype("<f4"),"VEC2")}
        small = len(table)<65535
        indices = attribute(index.astype("<u2" if small else "<u4"),"SCALAR",5123 if small else 5125)
        name = res.part.name
        nodes.append(dict(name=name,mesh=i,translation=centre.tolist(),extras={"partIndex":i}))
        meshes.append(dict(name=name,primitives=[dict(attributes=attrs,indices=indices,material=i)]))
        materials.append({"name":name,"pbrMetallicRoughness":{"baseColorTexture":{"index":0},
                          "roughnessFactor":.74,"metallicFactor":0}})
    image = add(texture)
    doc = {
        "asset":{"version":"2.0","extras":{"creator":"zhone",**details}},
        "scene":0,"scenes":[{"nodes":list(range(len(nodes)))}],"nodes":nodes,
        "meshes":meshes,"materials":materials,
        "textures":[{"source":0,"sampler":0}],"samplers":[{"wrapS":33071,"wrapT":33071}],
        "images":[{"bufferView":image,"mimeType":"image/jpeg"}],
        "accessors":accessors,"bufferViews":buffers,"buffers":[{"byteLength":len(data)}],
    }
    header = json.dumps(doc,allow_nan=False,separators=(",",":")).encode()
    body = chunk(header + b" "*(-len(header)%4),b"JSON")+chunk(data,b"BIN\x00")
    return struct.pack("<4sII",b"glTF",2,len(body)+12)+body
