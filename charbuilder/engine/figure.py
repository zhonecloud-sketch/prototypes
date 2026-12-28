"""Fit a standing figure to registered front, rear and profile drawings."""
from dataclasses import dataclass
import cv2
import numpy as np
from scipy.interpolate import RBFInterpolator
from scipy.ndimage import gaussian_filter1d
import assembly as cad
from geometry import loft, sample
from glb import nearest_colour, smooth_normals
import portrait
from projection import CENTRE, SIZE, iou, project
from reference import read_photo, silhouette
import segments


class Photo:
    """Keep the original colour resolution, measuring geometry on the common grid."""
    def __init__(self,view,data):
        rgba,_ = read_photo(data)
        self.overlay = o = view.overlay
        self.sx,self.sy = o["width"]/rgba.shape[1],o["height"]/rgba.shape[0]
        self.flip = view.angle in (180,90)
        self.mask = view.mask[:,::-1] if self.flip else view.mask
        self.pose = None
        self.rgb = rgba[:,:,:3]
        self.profile = None
        if abs(view.angle)==90:
            pts = portrait.landmarks(rgba[:rgba.shape[1]])
            if pts is not None:
                pts[:,0] = (pts[:,0]+.5)*self.sx+o["x"]-.5
                pts[:,1] = (pts[:,1]+.5)*self.sy+o["y"]-.5
                if self.flip:
                    pts[:,0] = SIZE-1-pts[:,0]
                self.profile = pts
        labels,_ = segments.classify(rgba,False)
        matrix = np.float32([[self.sx,0,o["x"]+.5*self.sx-.5],
                             [0,self.sy,o["y"]+.5*self.sy-.5]])
        skin = cv2.warpAffine(np.uint8(labels==2),matrix,(SIZE,SIZE),flags=cv2.INTER_NEAREST)
        skin = self.mask & (skin[:,::-1] if self.flip else skin)
        _,ids,stats,_ = cv2.connectedComponentsWithStats(skin)
        self.arms,self.feet = [],[]
        for i in sorted(range(1,len(stats)),key=lambda j:stats[j,0]):
            _,y,_,h,area = stats[i]
            if area<500:
                continue
            if h>90 and y<SIZE*.54:
                self.arms.append(np.uint8(ids==i))
            elif y>SIZE*.73:
                self.feet.append(np.uint8(ids==i))
        mask,_ = silhouette(rgba)
        colour = np.median(self.rgb[mask>0],axis=0).astype("f")
        if self.arms:
            # The fabric behind an arm needs adjacent fabric colour. Projecting
            # a profile straight through the arm would print a second hand.
            arms = cv2.dilate(np.maximum.reduce(self.arms),np.ones((5,5),np.uint8))
            if self.flip:
                arms = arms[:,::-1]
            hidden = cv2.warpAffine(arms,matrix,mask.shape[::-1],
                                    flags=cv2.WARP_INVERSE_MAP|cv2.INTER_NEAREST)
            self.torso = nearest_colour(self.rgb,mask & (1-hidden),colour)
            if o["trace"]=="sheet":
                # Mask cleanup can close thin paper gaps between fingers.
                paper = np.median(np.vstack([self.rgb[:,0],self.rgb[:,-1]]),axis=0)
                mask[(hidden>0)&(np.linalg.norm(self.rgb-paper,axis=2)<55)] = 0
        self.rgb = nearest_colour(self.rgb,mask,colour)

    def align_rear(self,front):
        # Allow a small camera roll and shift, never a local warp. Keep the
        # measured mask in its original frame and record the camera in GLB.
        try:
            _,pose = cv2.findTransformECC(front.mask.astype("f"),self.mask.astype("f"),
                np.eye(2,3,dtype="f"),cv2.MOTION_EUCLIDEAN,
                (cv2.TERM_CRITERIA_COUNT|cv2.TERM_CRITERIA_EPS,40,1e-6))
        except cv2.error:
            return
        if pose[0,0]<np.cos(np.radians(2)) or np.linalg.norm(pose@[CENTRE,CENTRE,1]-CENTRE)>8:
            return
        def aligned(mask):
            return cv2.warpAffine(mask,pose,(SIZE,SIZE),flags=cv2.WARP_INVERSE_MAP|cv2.INTER_LINEAR)
        mask = aligned(self.mask)
        if iou(front.mask,mask)<iou(front.mask,self.mask)+.001:
            return
        self.pose,self.mask = pose,mask
        self.arms = [aligned(m) for m in self.arms]
        self.feet = [aligned(m) for m in self.feet]
        camera = pose @ np.float32([[SIZE,0,0,CENTRE],[0,-SIZE,0,CENTRE],[0,0,0,1]])
        camera[0] *= -1
        camera[0,3] += SIZE-1
        self.overlay["matrix"] = np.vstack([camera,[0,0,-SIZE,0]]).tolist()

    def colour(self,x,y,torso=False):
        if self.pose is not None:
            x,y = (a*x+b*y+c for a,b,c in self.pose)
        if self.flip:
            x = SIZE-1-x
        u = (x+.5-self.overlay["x"])/self.sx-.5
        v = (y+.5-self.overlay["y"])/self.sy-.5
        rgb = self.torso if torso else self.rgb
        return cv2.remap(rgb,u.astype("f"),np.broadcast_to(v,u.shape).astype("f"),cv2.INTER_CUBIC)


def profile(mask,rows,sigma):
    # Each section has a centre and a half-width, including half an edge pixel.
    valid = np.flatnonzero(mask.any(axis=1))
    if not len(valid):
        raise ValueError("Missing figure section.")
    def smooth(values):
        return gaussian_filter1d(np.interp(rows,valid,values[valid]),sigma)
    left = smooth(mask.argmax(axis=1))-.5
    right = mask.shape[1]-.5-smooth(mask[:,::-1].argmax(axis=1))
    return np.column_stack(((left+right)*.5,(right-left)*.5))


def limits(mask):
    _,y,_,h = cv2.boundingRect(mask)
    return y,y+h


def trunk(photo,rows):
    mid,r = profile(photo.mask,rows,1.65).T
    left,right = mid-r,mid+r
    # Follow the garment inside each arm. Where an arm hides the edge,
    # ease into the nearest visible fabric below and above it.
    for i,arm in enumerate(photo.arms):
        start,stop = limits(arm)
        centre,radius = profile(arm,rows,4).T
        edge = centre+radius if i==0 else SIZE-1-centre+radius
        inside = photo.mask[rows]
        if i:
            inside = inside[:,::-1]
        inside[np.arange(SIZE)<edge[:,None]] = 0
        m,r = profile(inside,np.arange(len(rows)),1.15).T
        border = np.minimum(m-r,edge+10)
        w = np.clip(np.minimum(rows-start+16,stop+6-rows)/25,0,1)
        if i:
            right += w*(SIZE-1-border-right)
        else:
            left += w*(border-left)
    return np.column_stack(((left+right)*.5,(right-left)*.5))


@dataclass
class Section:
    rows: np.ndarray
    front: np.ndarray
    back: np.ndarray
    side: np.ndarray

    def __post_init__(self):
        # Favour the front slightly where the two poses differ.
        self.x,self.rx = (.54*self.front+.46*self.back).T
        self.z,self.rz = self.side.copy().T


def sections(front,back,side,chin):
    hem = min(limits(m)[0] for m in front.feet)
    floor = max(limits(m)[1] for m in front.feet)
    rows = np.arange(limits(front.mask)[0],hem+1)
    torso = Section(rows,trunk(front,rows),trunk(back,rows),profile(side.mask,rows,2.3))
    # A smoothed width at the very first row flattens the crown.
    for field,photo in [(torso.rx,front),(torso.rz,side)]:
        field[0] = np.clip(photo.mask[rows[0]].sum()*.5,1,field[0])
    weight = np.clip(np.minimum(rows-chin-22,hem-rows)/12,0,1)
    for field in (torso.x,torso.rx,torso.z,torso.rz):
        field += weight*(gaussian_filter1d(field,3.8)-field)
    yield torso
    # Extend the upper arms into the sleeves. The same profile constrains
    # both arms when only one is visible from the side.
    for i,(a,b) in enumerate(zip(front.arms,back.arms)):
        start,stop = limits(a)
        rows = np.arange(start-23,stop)
        arm = Section(rows,profile(a,rows,3.3),profile(b,rows,3.3),profile(side.arms[0],rows,3.3))
        weight = np.clip((rows-start-6)/12,0,1)
        tip = np.sqrt(np.clip((stop-rows)/9,0,1))
        # A sleeve or drape can obscure the outer edge in both axial views.
        arm.rx = (np.maximum(arm.rx,arm.rz*.78)*weight+11*(1-weight))*tip
        arm.rz = (arm.rz*weight+11*(1-weight))*tip
        arm.z = gaussian_filter1d(arm.z,4)
        arm.x += (1 if i==0 else -1)*np.maximum(0,start+7-rows)*.48
        arm.x = gaussian_filter1d(arm.x,3.6)
        yield arm
    rows = np.arange(hem-10,floor)
    def footwear(photo,foot):
        # The skin classifier can leave out straps and soles. Follow the
        # nearby outline and carry a full ankle width through the hem.
        start,end = limits(foot)
        region = photo.mask & cv2.dilate(foot,np.ones((5,11),np.uint8))
        shape = profile(region,rows,1.6)
        ankle = np.clip(start+(end-start)//6-rows[0],0,len(rows)-1)
        shape[:ankle] = shape[ankle]
        return shape
    shoe = profile(side.feet[0],rows,1.5)
    shoe[rows>hem+10] = profile(side.mask,rows,1.2)[rows>hem+10]
    for a,b in zip(front.feet,back.feet):
        yield Section(rows,footwear(front,a),footwear(back,b),shoe)


def ease(x):
    t = np.clip(x,0,1)
    return t*t*(3-2*t)


class Head:
    def __init__(self,points,side):
        p,q = points[:468],side.profile[:468]
        self.width = width = np.ptp(p[portrait.OVAL,0])
        self.mid = mid = p[168,0]
        # The profile supplies actual horizontal positions for depth.
        # Give more weight to the frontal estimate on the occluded cheek.
        near = (p[:,0]-mid)*(1 if side.flip else -1)>-.1*width
        z = p[:,2]+np.median((q[:,0]-p[:,2])[near])
        z[near] = z[near]*.45+q[near,0]*.55
        top,self.chin = p[10,1],p[152,1]
        x,y = np.meshgrid(np.arange(int(mid-width*.75),int(mid+width*.75)),
                          np.arange(int(top-width*.5),int(self.chin+width*.45)))
        grid = np.stack([x,y],axis=-1).reshape(-1,2)
        self.origin = grid[0]
        surface = RBFInterpolator(p[:,:2]/width,z,smoothing=.00025)
        depth = surface(grid/width).reshape(x.shape).astype("f")
        blurred = cv2.GaussianBlur(np.clip(depth,z.min(),z.max()),(0,0),width*.08)
        depth += (blurred-depth)*ease((np.abs(x-mid)/width-.24)/.16)
        self.depth = depth.clip(z.min()-1,z.max()+1)
        # Forehead, bridge, nose tip and chin may lie on different rows.
        self.y = np.r_[top-.6*width,p[[10,168,1,152],1],self.chin+width]
        self.dy = np.r_[0,q[[10,168,1,152],1],0]-self.y
        self.dy[[0,-1]] = 0

    def weight(self,y):
        return ease((y-self.y[1]+self.width*.42)/(.5*self.width))*ease(
            (self.chin+self.width*.86-y)/(.85*self.width))

    def narrow(self,x,y,c):
        return x-self.weight(y)*.52*np.maximum(c,0)*(x-self.mid)

    def deform(self,v,c,radius):
        x,y,z = v.T
        x[:] = self.narrow(x,y,c)
        height = self.weight(y)
        t = (1+c)*.5
        z += height*(t**2.35-t)*2*radius
        weight = height*ease((self.chin+.07*self.width-y)/(.14*self.width))
        weight *= ease((c-.34)/.44)*ease((.61-np.abs(x-self.mid)/self.width)/.24)
        z += weight*(sample(self.depth,v[:,:2]-self.origin)-z)


def texture(section,photos,head,width):
    front,back,side = photos
    rows = np.linspace(section.rows[0],section.rows[-1],2*len(section.rows)-1)
    y = rows[:,None]
    angle = np.linspace(-np.pi,np.pi,width,endpoint=False)[None,:]
    s,c = np.sin(angle),np.cos(angle)
    def at(field):
        return np.interp(rows,section.rows,field)[:,None]
    mid,radius = at(section.x),at(section.rx)
    x = mid+radius*s
    if head:
        x = head.narrow(x,y,c)
    def paint(photo,bounds):
        # Keep features in place, shifting only the outer texture to follow
        # small differences between the drawn outline and the fitted one.
        fitted = at(bounds[:,0])+(x-mid)*np.maximum(.5,at(bounds[:,1])-.55)/radius
        w = ease((np.abs(s)-.52)/.25) if head else 1
        return photo.colour(x+(fitted-x)*w,y,head is not None).astype("f")
    w = ease((c+.21)/.42)[:,:,None]
    rgb = paint(front,section.front)*w+paint(back,section.back)*(1-w)
    blend = ease((np.abs(s)-.67)/.17)
    sy = y
    if head:
        gy = head.y
        sy = y+np.interp(y,gy,head.dy)*ease((c+.24)/.75)
        h = ease((y-gy[0])/(gy[1]-gy[0]))*ease((gy[-1]-y)/(gy[-1]-gy[-2]))
        # A single profile does not show the opposite side of the costume.
        missing = ease((y-head.chin)/head.width)
        far = (-s if side.flip else s)
        blend = blend*(1-missing*(far>0))
        cheek = ease((.858+.05*ease((y-gy[2])/(head.chin-gy[2]))-c)/.145)
        blend += (cheek-blend)*h*ease(c/.45)
        # Below the ear keep the front hairline clear of the profile's neck.
        jaw = ease((y-head.chin+.4*head.width)/(.3*head.width))
        jaw *= ease((head.chin+head.width-y)/(.7*head.width))
        blend *= 1-jaw*ease((c-.09)/.42)
    centre = np.interp(sy,section.rows,section.side[:,0])
    radius = np.interp(sy,section.rows,section.side[:,1])
    u = centre+np.maximum(.5,radius-2)*(c-h*.58*(1+c)*(1-c*c) if head else c)
    panel = side.colour(u,sy,head is not None).astype("f")
    if head:
        tone = cv2.GaussianBlur(rgb,(0,0),21,sigmaY=7)
        detail = panel-cv2.GaussianBlur(panel,(0,0),8)
        rgb += (tone+.66*detail-rgb)*(missing*ease((far-.68)/.24))[:,:,None]
    return np.uint8(np.clip(blend[:,:,None]*panel+(1-blend[:,:,None])*rgb,0,255))


def body(part,views,photos,engine,amount):
    head = Head(views[0].points,photos[2])
    vertices,initial,faces,maps,coords = [],[],[],[],[]
    start = offset = 0
    for i,section in enumerate(sections(*photos,head.chin)):
        rows = section.rows
        knots = np.unique(np.r_[rows[::2],rows[-1],rows[rows<head.chin+22]])-rows[0]
        rings = np.column_stack((section.x,rows,section.z,section.rx,section.rz))[knots]
        if not np.isfinite(rings).all() or np.min(rings[:,3:])<=0:
            raise ValueError("No consistent figure profile.")
        v,f = loft(rings,engine,128 if not i else 44)
        x,y,z = v.T
        def at(field):
            return np.interp(y,rows,field)
        angle = np.arctan2((x-at(section.x))/at(section.rx),(z-at(section.z))/at(section.rz))
        s,c = np.sin(angle),np.cos(angle)
        # Retain the initial front and side fit for the Before outline.
        first = np.column_stack((at(section.front[:,0])+s*at(section.front[:,1]),y,
                                 at(section.side[:,0])+c*at(section.side[:,1])))
        scale = np.float32([1,-1,amount])/SIZE
        initial.append((first-CENTRE)*scale)
        x[:] = at(section.x)+at(section.rx)*s
        z[:] = at(section.z)+at(section.rz)*c
        if not i:
            head.deform(v,c,at(section.rz))
        width = 188 if i else 768
        img = texture(section,photos,None if i else head,width)
        # Triangles crossing the seam can extend one segment past the last
        # texel. Wrap the neighbouring colours instead of smearing the edge.
        u = ((.5+angle/(2*np.pi))%1)[f]
        u += (np.ptp(u,axis=1,keepdims=True)>.5)&(u<.5)
        img = cv2.copyMakeBorder(img,0,0,8,16,cv2.BORDER_WRAP)
        coords.append(np.stack([np.minimum(width+8,u*width)+8,2*(y[f]-rows[0])+offset],axis=2))
        maps.append(cv2.copyMakeBorder(img,0,8,0,768-width,cv2.BORDER_REPLICATE))
        offset += len(img)+8
        vertices.append((v-CENTRE)*scale)
        faces.append(f+start)
        start += len(v)
    v,f = np.vstack(vertices),np.vstack(faces)
    before = cad.measure(np.vstack(initial),f,views,part.masks)
    result = cad.measured(part,v,f,before,cad.measure(v,f,views,part.masks))
    result.texture,result.uv = np.vstack(maps),np.vstack(coords)
    result.normals = smooth_normals(v,f)
    return result


def cover(base,part,views,depth):
    # Clip the visible surface to a signed distance from the garment or hair
    # boundary. Sharing each edge cut avoids panels meeting at a single point.
    v,f = base.v,base.f.astype(int)
    xy = project(v,views[0].overlay)
    mask = part.masks[0]
    dist = cv2.distanceTransform(mask,cv2.DIST_L2,3)-cv2.distanceTransform(1-mask,cv2.DIST_L2,3)
    signed = np.minimum(sample(dist,xy[:,:2]),xy[:,2]+8-sample(depth,xy[:,:2]))
    inside = signed[f]>0
    count = inside.sum(axis=1)
    if not np.any(count>=2):
        return
    initial = cad.measure(v,f[count>=2],views,part.masks)
    crossing = inside!=np.roll(inside,-1,axis=1)
    edges = np.stack([f,np.roll(f,-1,axis=1)],axis=2)[crossing]
    cuts,lookup = np.unique(np.sort(edges,axis=1),axis=0,return_inverse=True)
    start,end = cuts.T
    weight = np.clip(signed[start]/(signed[start]-signed[end]),.005,.995)[:,None]
    def cut(data):
        return np.vstack([data,data[start]+(data[end]-data[start])*weight])
    coords = np.zeros((len(v),2),"f")
    coords[f] = base.uv
    # Alternate original corners and edge crossings in winding order.
    ring = np.full((len(f),6),-1,dtype=int)
    ring[:,::2] = np.where(inside,f,-1)
    ring[:,1::2][crossing] = lookup.ravel()+len(v)
    tris = [f[count==3]]
    for n in [1,2]:
        vs = ring[count==n]
        vs = vs[vs!=-1].reshape(-1,n+2)
        tris.append(vs[:,:3])
        if n==2:
            tris.append(vs[:,[0,2,3]])
    src,outer = np.unique(np.vstack(tris).ravel(),return_inverse=True)
    outer = outer.reshape(-1,3)
    # Cap both sides and join each exposed edge. Keep the projection fixed.
    n = len(src)
    pts = cut(v)[src]
    verts = np.vstack((pts,pts)).astype("f")
    verts[:n,2] += .12/SIZE
    verts[n:,2] -= .2/SIZE
    edges = np.stack((outer,np.roll(outer,-1,axis=1)),axis=2).reshape(-1,2)
    _,order,counts = np.unique(np.sort(edges,axis=1),axis=0,return_counts=True,return_index=True)
    a,b = edges[order[counts==1]].T
    faces = np.vstack([outer,outer[:,::-1]+n,np.column_stack([b,a,a+n]),
                       np.column_stack([b,a+n,b+n])]).astype("uint32")
    result = cad.measured(part,verts,faces,initial,cad.measure(verts,faces,views,part.masks))
    result.uv = cut(coords)[src][faces%n]
    normals = cut(base.normals)[src]
    normals /= np.maximum(1e-9,np.linalg.norm(normals,axis=1,keepdims=True))
    result.normals = np.vstack([normals,-normals])
    return result


def face_region(view,photo):
    # Sample a local grid directly from the original. On a full-body grid a
    # whole iris may cover only twelve pixels. Leave room for the entire oval.
    pts = view.points
    scale = min(5,max(1,int(400/np.ptp(pts[portrait.OVAL,1]))))
    centre = np.array([pts[168,0],.5*(pts[10,1]+pts[152,1])])
    origin = np.round(centre-CENTRE/scale)
    xx,yy = np.meshgrid(np.arange(SIZE)/scale+origin[0],np.arange(SIZE)/scale+origin[1])
    rgb = photo.colour(xx,yy)
    mask = cv2.remap(view.mask,xx.astype("f"),yy.astype("f"),cv2.INTER_NEAREST)
    local = cad.View(0,rgb,mask,{},(pts-np.r_[origin,0])*scale)
    return local,origin,scale,xx,yy


def details(view,photo,depth,engine,amount,progress):
    local,origin,scale,xx,yy = face_region(view,photo)
    support = cv2.remap(depth,xx.astype("f"),yy.astype("f"),cv2.INTER_LINEAR,
                        borderMode=cv2.BORDER_REPLICATE)*scale
    gy,gx = np.gradient(depth)
    for part in segments.facial_parts(local,local.mask,"Body"):
        result = cad.solve(part,{0:local},engine,amount,{"Body":support},progress)
        x,y,w,h = cv2.boundingRect(part.masks[0])
        x,y = max(0,x-2),max(0,y-2)
        result.texture = local.rgb[y:y+h+4,x:x+w+4]
        result.uv = project(result.v,local.overlay)[result.f,:2]-[x,y]
        # Place the solid on the body and take the underlying surface normals
        # across the rim so the lighting does not introduce a dark edge.
        tx,ty = origin+CENTRE/scale-CENTRE
        result.v = result.v/scale+np.float32([tx,-ty,0])/SIZE
        xy = project(result.v,view.overlay)[:,:2]
        n = np.column_stack([-sample(gx,xy),sample(gy,xy),np.ones(len(xy))])
        result.normals = n/np.linalg.norm(n,axis=1,keepdims=True)
        # Measure again after placing the small solid in world coordinates.
        # The viewer draws the resulting curves in full-image pixels.
        row = result.report["views"][0]
        row["grid"] = dict(x=origin[0],y=origin[1],scale=scale)
        row.update(cad.measure(result.v,result.f,{0:view},part.masks,row["grid"])[0])
        result.report.update(fit=row["fit"],passed=row["fit"]>=cad.THRESHOLD)
        for name in ("target","before","after"):
            row[name] = [np.round(np.array(line).reshape(-1,2)/scale+origin,3).flatten().tolist()
                         for line in row[name]]
        yield result


def fit(images,views,parts,engine,amount,progress):
    # Limit the loft to an upright figure with corresponding limbs. If a
    # camera or a landmark is missing, keep the general silhouette solver.
    side = -90 if -90 in views else 90
    if set(views)!={0,180,side} or views[0].points is None:
        return []
    _,_,w,h = cv2.boundingRect(views[0].mask)
    if h<2*w or iou(views[0].mask,views[180].mask[:,::-1])<.8:
        return []
    data = dict(images)
    photos = [Photo(views[a],data[a]) for a in (0,180,side)]
    if any(len(p.arms)!=n or len(p.feet)!=n for p,n in zip(photos,(2,2,1))):
        return []
    p,q = views[0].points,photos[2].profile
    if (q is None or np.ptp(p[portrait.OVAL,0])<24 or
        not p[10,1]<p[168,1]<p[1,1]<p[152,1]<.35*SIZE or
        q[1,0]<max(q[234,0],q[454,0]) or abs(p[152,1]-q[152,1])>.1*SIZE):
        return []
    photos[1].align_rear(photos[0])
    try:
        base = body(parts[0],views,photos,engine,amount)
    except (ValueError,RuntimeError,np.linalg.LinAlgError):
        views[180].overlay.pop("matrix",None)
        return []
    progress()
    depth = cad.support(base,views[0])
    results = [base]
    for part in parts[1:]:
        if part.category=="Face":
            continue
        result = None
        if part.name in ("Clothing","Hair"):
            result = cover(base,part,views,depth)
        if result is None:
            result = cad.solve(part,views,engine,amount,{"Body":depth},progress)
        results.append(result)
    results.extend(details(views[0],photos[0],depth,engine,amount,progress))
    return results
