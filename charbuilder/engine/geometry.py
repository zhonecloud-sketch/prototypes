"""Build real solids, then register the front and back to the image overlay."""
import atexit
import json
import threading
from pathlib import Path
import subprocess
import cv2
import manifold3d as md
import numpy as np
from scipy.sparse import coo_matrix
from reference import SIZE
import portrait


def profiles(parts, colours):
    result = []
    for polygon in parts:
        centre = polygon.representative_point()
        rgb = colours[SIZE-1-round(centre.y),round(centre.x)] / 255.
        result.append(dict(outline=list(polygon.exterior.coords)[:-1],
                           holes=[list(h.coords)[:-1] for h in polygon.interiors],
                           rgb=np.round(rgb,5).tolist()))
    return result


_node = None
_lock = threading.Lock()


@atexit.register
def close():
    global _node
    if _node is not None:
        _node.kill()
        _node.wait()
        _node.stdin.close()
        _node.stdout.close()
        _node = None


def sculta(parts):
    global _node
    with _lock:
        if _node is None or _node.poll() is not None:
            close()
            _node = subprocess.Popen(["node",str(Path(__file__).with_name("sculta.mjs"))],
                                     stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL)
        # Windows select() only accepts sockets. Killing a stalled worker
        # releases both the request pipe and any partial mesh read.
        timer = threading.Timer(45,_node.kill)
        timer.start()
        try:
            _node.stdin.write(json.dumps({"parts":parts}).encode()+b"\n")
            _node.stdin.flush()
            size = int(_node.stdout.readline(16) or b"0")
            if not 84 < size < 20_000_000:
                raise RuntimeError("Sculta could not close the outline.")
            data = _node.stdout.read(size)
        except (OSError,ValueError,RuntimeError) as exc:
            close()
            raise RuntimeError("Sculta failed to return a mesh.") from exc
        finally:
            timer.cancel()
    count = int.from_bytes(data[80:84],"little")
    if count <= 0 or count*50+84 != len(data):
        raise RuntimeError("Invalid Sculta mesh.")
    record = np.dtype([("normal","<f4",(3,)),("v","<f4",(3,3)),("attr","<u2")])
    return np.frombuffer(data[84:], dtype=record)["v"]


def build123d(parts):
    import build123d as bd
    triangles = []
    def wire(points):
        return bd.Wire.make_polygon([(x,y,-1.) for x,y in points])
    for item in parts:
        face = bd.Face(wire(item["outline"]),[wire(h) for h in item["holes"]])
        solid = bd.Solid.extrude(face, (0,0,2.))
        solid.color = bd.Color(*item["rgb"])
        if not solid.is_valid or solid.volume <= 0:
            raise RuntimeError("build123d could not close the outline.")
        vertices, indices = solid.tessellate(.1)
        triangles.append(np.float32([tuple(v) for v in vertices])[indices])
    return np.concatenate(triangles)


def loft(rings,engine,segments):
    # Sections are (centre X, image row, centre depth, X radius, Z radius).
    # Both kernels loft up the CAD Z axis. Return pixel coordinates here.
    if engine=="sculta":
        raw = sculta([dict(rings=rings.tolist(),segments=segments)])
    else:
        import build123d as bd
        wires = [bd.Wire.make_ellipse(float(rx),float(rz),plane=bd.Plane((float(x),float(z),float(y))))
                 for x,y,z,rx,rz in rings]
        body = bd.Solid.loft(wires,ruled=True)
        if not body.is_valid or body.volume<=0:
            raise RuntimeError("Could not join the figure sections.")
        points,faces = body.tessellate(.18,4*np.pi/segments)
        raw = np.float32([tuple(v) for v in points])[faces]
    v,index = np.unique(np.round(raw.reshape(-1,3),4),axis=0,return_inverse=True)
    return v[:,[0,2,1]],index.astype(np.uint32).reshape(-1,3)


def prism(parts, rgb, engine):
    if engine not in {"sculta","build123d"}:
        raise ValueError("Select Sculta or build123d.")
    kernel = sculta if engine=="sculta" else build123d
    # Keep the chosen engine for every attempt. A sub-pixel neck may need
    # a slightly coarser contour to give the kernel a valid closed wire.
    for epsilon in (0,1.2,2.1):
        shapes = parts if not epsilon else [p.simplify(epsilon) for p in parts]
        try:
            raw = kernel(profiles(shapes,rgb))
            v, f = np.unique(np.round(raw.reshape(-1,3),4),axis=0,return_inverse=True)
            f = f.astype(np.uint32).reshape(-1,3)
            solid = md.Manifold(md.Mesh(v, f))
            if solid.status()!=md.Error.NoError or solid.is_empty() or solid.volume()<=0:
                raise RuntimeError("Invalid topology.")
            return solid
        except RuntimeError:
            if epsilon == 2.1:
                raise ValueError("Could not trace a closed outline. Try a cleaner edge or transparent background.") from None


def refine(solid,length):
    if solid.is_empty() or solid.status()!=md.Error.NoError or solid.volume() <= 0:
        raise ValueError("Views have no common volume. Check their directions.")
    # Limit tessellation of long thin wedges along detailed boundaries.
    length = max(length,np.sqrt(solid.surface_area()/105000))
    for _ in range(4):
        result = solid.refine_to_length(length)
        if result.num_tri() < 320_000:
            mesh = result.to_mesh()
            return np.array(mesh.vert_properties[:,:3],np.float32),np.array(mesh.tri_verts,np.uint32)
        length *= 1.5
    raise ValueError("Too much detail. Try a simpler background.")


def build(parts, rgb, engine):
    return refine(prism(parts,rgb,engine),3.7 if engine=="sculta" else 4.35)


def sample(field, xy):
    return cv2.remap(field, xy.astype("f").reshape(-1,1,2),None,cv2.INTER_LINEAR,
                     borderMode=cv2.BORDER_REPLICATE).reshape(-1) if len(xy)<32767 else np.concatenate(
        [sample(field,xy[i:i+30000]) for i in range(0,len(xy),30000)])


def shape(v, faces, fields, engine, amount, portrait_points=None):
    depth, dist, radius = fields
    xy = np.column_stack([v[:,0],SIZE-1-v[:,1]])
    z = v[:,2].copy()
    d = sample(dist, xy)
    r = sample(radius, xy)
    proximity = sample(depth, xy)
    rounded = np.sqrt(np.maximum(0,d*(2*r-d)))
    strength = np.clip(d/22,0,1)
    # The mid-plane follows near and far parts of the reference. This moves
    # limbs in depth instead of putting the whole character on a flat base.
    mid = (proximity-.5)*SIZE*.105
    if engine == "sculta":
        width = .81*rounded + 1.6
        relief = (proximity-.46)*SIZE*.14*strength
    else:
        # Straight side walls and a tighter shoulder for machined forms.
        width = .27*rounded + .52*np.minimum(d*2.3,r) + 6.0
        relief = (proximity-.46)*SIZE*.11*strength
    front = np.maximum(width*.52,width+relief)
    back = width*.86
    v[:,2] = (mid + z*np.where(z>0,front,back))*amount
    if portrait_points is not None:
        v[:,2] = portrait.surface(xy,z,portrait_points,dist,amount,engine)
    # Smooth the displacement over the mesh. Lock XY to keep the exact trace.
    a,b = faces.ravel(), np.roll(faces,1,axis=1).ravel()
    n = len(v)
    adjacency = coo_matrix((np.ones(len(a),"f"),(a,b)),shape=(n,n)).tocsr()
    counts = np.maximum(1,np.asarray(adjacency.sum(axis=1)).ravel())
    boundary = ((adjacency @ (z<0).astype("f"))>0) & ((adjacency @ (z>0).astype("f"))>0)
    weights = np.where(boundary,.12,.53)
    for _ in range(1 if portrait_points is not None else (4 if engine=="sculta" else 2)):
        v[:,2] += weights*((adjacency@v[:,2])/counts-v[:,2])
    # Convert to glTF metres with Y up, Z toward the front camera.
    v[:,:2] -= (SIZE-1)*.5
    v /= SIZE
    return v, z, xy


def local_coordinates(v):
    # The GLB stores single-precision vertices relative to an editable pivot.
    centre = (v.min(0)+v.max(0))*.5
    return np.float32(v-centre),centre


def normals(v, f):
    tri = v[f]
    area = np.cross(tri[:,1]-tri[:,0],tri[:,2]-tri[:,0])
    result = np.zeros_like(v)
    for col in range(3):
        np.add.at(result, f[:,col], area)
    return result / np.maximum(np.linalg.norm(result,axis=1,keepdims=True),1e-9)
