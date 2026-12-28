"""Build independent solids and fit them to every available annotated view."""
from dataclasses import dataclass, field
from functools import lru_cache
import hashlib
import json
from pathlib import Path
import cv2
import numpy as np
import manifold3d as md
from scipy.sparse import coo_matrix
from projection import SIZE, CENTRE, raster, project, outline, iou
from reference import trace, read_photo
import geometry
import portrait

THRESHOLD = .95
ANGLES = (0,90,180,-90,45,-45)


@dataclass
class View:
    angle: int
    rgb: np.ndarray
    mask: np.ndarray
    overlay: dict
    points: np.ndarray | None = None

    def __post_init__(self):
        self.overlay.update(angle=self.angle)


@dataclass
class Part:
    name: str
    category: str
    masks: dict
    visible: dict = field(default_factory=dict)
    seed: dict = field(default_factory=dict)
    mode: str = "hull"
    parent: str = ""
    material: str = ""
    lift: float = 0.
    def __post_init__(self):
        if not self.visible:
            self.visible = self.masks.copy()


@dataclass
class Result:
    part: Part
    v: np.ndarray
    f: np.ndarray
    report: dict
    front: np.ndarray | None = None
    texture: np.ndarray | None = None
    uv: np.ndarray | None = None
    normals: np.ndarray | None = None


@lru_cache(maxsize=1)
def annotations():
    return json.loads(Path(__file__).with_name("guides.json").read_text())


def annotated(images):
    entries = [annotations().get(hashlib.sha256(data).hexdigest()) for _,data in images]
    if not all(entries) or len({g["subject"] for g in entries})!=1:
        return
    start = entries[0]["angle"]
    def norm(a):
        return a-360 if a>180 else a+360 if a<=-180 else a
    if any(norm(e["angle"]-start)!=a for e,(a,_) in zip(entries,images)):
        return
    def decode(lines):
        data = np.zeros((SIZE,SIZE),np.uint8)
        if lines:
            cv2.drawContours(data,[np.int32(r).reshape(-1,1,2) for r in lines],-1,1,-1)
        return data
    views = {}
    parts = []
    for angle,data in images:
        rgba,_ = read_photo(data)
        overlay = dict(x=0,y=0,width=SIZE,height=SIZE,size=SIZE,sourceWidth=SIZE,sourceHeight=SIZE,trace="guided")
        views[angle] = View(angle,rgba[:,:,:3].copy(),np.uint8(rgba[:,:,3]>127),overlay)
    # Only silhouettes and visible colour regions from the submitted images.
    for label in entries[0]["labels"]:
        targets = {a:decode(e["labels"][label][0]) for e,a in zip(entries,views)}
        visible = {a:decode(e["labels"][label][1]) for e,a in zip(entries,views)}
        category = "Structure"
        if label.split()[0] in {"Headphone","Scarf","Hood","Hoodie","Sleeve","Boot","Cap","Backpack",
                                 "Helmet","Buckle","Antenna","Control","Leaf","Visor","Porthole","Collar"}:
            category = "Accessory"
        if label.split()[0] in {"Eye","Nose","Blush","Smile","Whiskers","Mouth","Beak","Ear"} and label!="Nose cone":
            category = "Face"
        if label.startswith(("Finger","Thumb","Palm","Paw","Hand")):
            category = "Hand"
        # Hidden parts have no colour evidence in a single photo. Omit a
        # fully occluded part unless a second view makes it visible.
        if not any(v.any() for v in visible.values()) and len(images)==1:
            continue
        parts.append(Part(label,category,targets,visible))
    return views,parts


def area_dimensions(mask):
    _,_,w,h = cv2.boundingRect(mask)
    return w,h


def span(mask):
    # Distance to both horizontal ends of each occupied interval. In a row
    # with two separate shapes (e.g. whiskers), never bridge the gap.
    x = np.arange(SIZE,dtype="f")[None,:]
    left = np.maximum.accumulate(np.where(mask,-1,x),axis=1)+.5
    right = np.minimum.accumulate(np.where(mask,SIZE,x)[:,::-1],axis=1)[:,::-1]-.5
    mid = (right+left)*.5
    half = np.maximum(.5,(right-left)*.5)
    valid = cv2.GaussianBlur(mask.astype("f"),(5,5),.86)
    def filtered(field):
        return cv2.GaussianBlur(np.float32(field*mask),(5,5),.86)/np.maximum(valid,.01)
    return filtered(mid),filtered(half)


def squash(v,front,right,engine):
    # Smooth a visual hull's corner while protecting its four axial extrema.
    x = v[:,0] + CENTRE
    y = CENTRE - v[:,1]
    u = CENTRE - v[:,2]
    def samples(mask,a):
        p = np.stack([a,y],axis=1)
        mid,r = (geometry.sample(f,p) for f in span(mask))
        r = np.maximum(r,.5)
        return mid,r,np.clip(np.abs(a-mid)/r,0,1)
    xm,xr,xn = samples(front,x)
    um,ur,un = samples(right,u)
    power = 2.13 if engine=="sculta" else 3.6
    factor = np.where((xr>2)&(ur>2),.495,.18)
    vx = (1-factor*un**power)**(1/power)
    vu = (1-factor*xn**power)**(1/power)
    v[:,0] = xm+(x-xm)*vx-CENTRE
    v[:,2] = CENTRE-um-(u-um)*vu


def smooth(v,f,passes=2,relax=.35):
    a,b = f.ravel(),np.roll(f,1,axis=1).ravel()
    adj = coo_matrix((np.ones(len(a),"f"),(a,b)),shape=(len(v),len(v))).tocsr()
    count = np.maximum(1,np.asarray(adj.sum(axis=1)))
    for _ in range(passes):
        v += relax*((adj@v)/count-v)
        v -= relax*.62*((adj@v)/count-v)
    return v


def compact(v,f,length):
    solid = md.Manifold(md.Mesh(np.ascontiguousarray(v,"f"),f))
    if solid.status()==md.Error.NoError and solid.volume()>0:
        reduced = solid.simplify(min(.23,.038*length))
        if reduced.status()==md.Error.NoError and reduced.volume()>0:
            mesh = reduced.to_mesh()
            return np.array(mesh.vert_properties[:,:3],np.float32),np.array(mesh.tri_verts,np.uint32)
    return v,f


def hull(part,views,engine,amount,precision,fields):
    refs = part.masks if precision<=1 else {a:part.seed.get(a,m) for a,m in part.masks.items()}
    front = refs[0]
    def kernel(mask,angle):
        body = geometry.prism(trace(mask,precision),views[angle].rgb,engine)
        return body.translate([-CENTRE,-CENTRE,0]).scale([1,1,SIZE*.96]).rotate([0,angle,0])
    body = kernel(front,0)
    if 180 in refs:
        # The rear constrains the same axis. Take a consensus boundary
        # when segmentation differs in the opposite photo.
        rear = refs[180][:,::-1]
        if iou(front,rear)<.998 and iou(front,rear)>.65:
            front = consensus(front,rear)
            body = kernel(front,0)
    right = None
    if 90 in refs or -90 in refs:
        if 90 in refs:
            right = refs[90]
            if -90 in refs:
                left = refs[-90][:,::-1]
                if .65<iou(right,left)<.998:
                    right = consensus(right,left)
            body = body ^ kernel(right,90)
        else:
            right = refs[-90][:,::-1]
            body = body ^ kernel(refs[-90],-90)
    for a in (45,-45):
        if a in refs:
            body = body ^ kernel(refs[a],a)
    dims = area_dimensions(front)
    if right is not None:
        dims = (*dims,area_dimensions(right)[0])
    length = np.clip(min(dims)/6,1.45,8.2 if engine=="sculta" else 9.5)
    if precision>1:
        length *= 1.4
    if precision<.36:
        length *= .76
    v,f = geometry.refine(body,float(length))
    if right is not None:
        squash(v,front,right,engine)
    if precision<=1:
        v = smooth(v,f,4 if engine=="sculta" else 2,.32 if precision>.4 else .17)
    v,f = compact(v,f,length)
    v[:,2] *= amount
    return v/SIZE,f,None


def consensus(a,b):
    def signed(mask):
        return cv2.distanceTransform(mask,cv2.DIST_L2,3)-cv2.distanceTransform(1-mask,cv2.DIST_L2,3)
    return np.uint8(signed(a)+signed(b)+.02*(a.astype('f')-.5)>0)


def mono(part,views,engine,amount,precision,fields):
    mask = part.masks[0]
    src = mask if precision<=1 else part.seed.get(0,mask)
    view = views[0]
    body = geometry.prism(trace(src,precision),view.rgb,engine)
    w,h = area_dimensions(src)
    length = np.clip(min(w,h)/12,1.,4.1 if engine=="sculta" else 4.65)
    if part.mode=="portrait":
        length = 3.55 if engine=="sculta" else 4.
    v,f = geometry.refine(body,float(length))
    if part.mode in ("base","portrait"):
        v,z,_ = geometry.shape(v,f,fields,engine,amount,view.points if part.mode=="portrait" else None)
        return v,f,z
    xy = np.column_stack([v[:,0],SIZE-1-v[:,1]])
    z = v[:,2].copy()
    dist = cv2.distanceTransform(mask,cv2.DIST_L2,5)
    d = geometry.sample(dist,xy)
    radius = dist.max()
    if part.mode in ("hair","bust"):
        width = float(np.ptp(view.points[portrait.OVAL,0]))
        x = (xy[:,0]-view.points[168,0])/width
        roundness = np.sqrt(np.clip(d/(.35*width),0,1))
        if part.mode=="hair":
            # A separate cap and side locks wrap around the fitted head.
            front = -.13-.13*np.abs(x)+.34*roundness
            back = front-.07-.76*roundness
        else:
            front = -.24-.26*x*x+.07*roundness
            back = front-.04-.52*roundness
        v[:,2] = width*amount*((front+back)*.5+z*(front-back)*.5)
    elif part.mode=="layer":
        # Follow the fitted parent. The accessory remains a closed mesh when
        # removed. Extend the support surface across a hairline or garment.
        support = fields[part.parent]
        surface = geometry.sample(support,xy)
        r = np.clip(radius*.19,.65,9.)
        bulge = np.sqrt(np.clip(d/max(.8,radius),0,1))
        lift = part.lift*amount
        top = surface + lift*(.4+.6*bulge)
        bottom = surface - (r+lift*.32)*amount
        v[:,2] = (top+bottom)*.5+z*(top-bottom)*.5
    else:
        # With one view, the visible patch locates this part in the image's
        # depth estimate. Vary thickness with the local distance to the rim.
        depth,_,_ = fields
        visible = part.visible[0].astype(bool)
        ref = depth[visible] if visible.any() else depth[mask>0]
        at = np.median(ref)
        mid = (at-.5)*SIZE*.34
        k = .92 if engine=="sculta" else .72
        near = geometry.sample(depth,xy)
        thick = np.sqrt(np.clip(d*(2*radius-d),0,None)) * k
        if part.category=="Face" and max(w,h)<130:
            thick *= .65
        v[:,2] = (mid + z*(thick+1.1)+(near-at)*np.minimum(d,10)*.6)*amount
    v[:,:2] -= CENTRE
    return v/SIZE,f,z


def measure(v,f,views,masks,grid=None):
    scores = []
    # Include the same rounding as an exported mesh loaded at its pivot.
    local,centre = geometry.local_coordinates(v)
    v = local+centre
    for angle,mask in masks.items():
        projected = project(v,views[angle].overlay)
        if grid:
            projected[:,:2] = (projected[:,:2]-[grid["x"],grid["y"]])*grid["scale"]
        actual = np.isfinite(raster(projected[f]))
        scores.append(dict(angle=angle,fit=iou(actual,mask),after=outline(actual)))
    return scores


def solve(part,views,engine,amount,fields,progress):
    is_hull = part.mode=="hull" and any(abs(a) in (45,90) for a in part.masks)
    method = hull if is_hull else mono
    best = None
    initial = None
    for tolerance in (2.55,.57,.29):
        if tolerance<1:
            progress()
        if best and best[0]>=.985 and tolerance<.5:
            break
        try:
            v,f,z = method(part,views,engine,amount,tolerance,fields)
            scores = measure(v,f,views,part.masks)
        except (RuntimeError,ValueError):
            if tolerance<.5 and best is None:
                raise
            continue
        if initial is None:
            initial = scores
        low = min(s["fit"] for s in scores)
        if best is None or (low,sum(s["fit"] for s in scores))>best[:2]:
            best = (low,sum(s["fit"] for s in scores),scores,v,f,z)
    _,_,scores,v,f,z = best
    return measured(part,v,f,initial,scores,z)


def measured(part,v,f,initial,scores,z=None):
    low = min(s["fit"] for s in scores)
    if not np.isfinite(v).all() or np.ptp(v[:,2])<.0001:
        raise ValueError("Could not estimate depth. Try a clearer reference.")
    details = []
    for original,final in zip(initial,scores):
        details.append(dict(**final,before=original["after"],initialFit=original["fit"],
                            target=outline(part.masks[final["angle"]])))
    report = dict(name=part.name,category=part.category,initialFit=min(s["fit"] for s in initial),
                  fit=low,passed=bool(low>=THRESHOLD),triangles=len(f),views=details)
    return Result(part,v,f,report,z)


def support(result,view):
    from scipy.ndimage import distance_transform_edt
    depth = raster(project(result.v,view.overlay)[result.f])
    nearest = distance_transform_edt(~np.isfinite(depth),return_distances=False,return_indices=True)
    return cv2.GaussianBlur(depth[tuple(nearest)],(0,0),.7)
