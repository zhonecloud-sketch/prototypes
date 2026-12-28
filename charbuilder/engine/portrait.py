"""Optional close-up fit. Use image landmarks only, never a reference mesh."""
from functools import lru_cache
import cv2
import numpy as np
from scipy.interpolate import CubicSpline, RBFInterpolator
from scipy.ndimage import gaussian_filter1d
from models import ROOT

# MediaPipe's ordered face boundary, beginning at the forehead.
OVAL = [10,338,297,332,284,251,389,356,454,323,361,288,397,365,379,378,400,
        377,152,148,176,149,150,136,172,58,132,93,234,127,162,21,54,103,67,109]


@lru_cache(maxsize=1)
def detector():
    import mediapipe as mp
    options = mp.tasks.vision.FaceLandmarkerOptions(
        base_options=mp.tasks.BaseOptions(model_asset_path=str(ROOT/"face.task")),
        num_faces=2,min_face_detection_confidence=.65,min_face_presence_confidence=.65)
    return mp.tasks.vision.FaceLandmarker.create_from_options(options)


def landmarks(rgba):
    import mediapipe as mp
    h,w = rgba.shape[:2]
    data = np.ascontiguousarray(rgba[:,:,:3])
    results = detector().detect(mp.Image(image_format=mp.ImageFormat.SRGB,data=data))
    if len(results.face_landmarks)!=1:
        return None
    return np.array([(p.x*w-.5,p.y*h-.5,-p.z*w) for p in results.face_landmarks[0]])


def detect(rgba):
    pts = landmarks(rgba)
    if pts is None:
        return None
    h,w = rgba.shape[:2]
    width = float(np.ptp(pts[OVAL,0]))
    height = float(np.ptp(pts[OVAL,1]))
    if width<.27*w or height<.38*h or width<68:
        return None
    # Very oblique faces need the general silhouette path. Their projected
    # feature surface may fold back over itself, hiding the farther cheek.
    ratio = (pts[1,0]-pts[234,0])/max(1,pts[454,0]-pts[234,0])
    if not .21<ratio<.79:
        return None
    return pts


def trace_skin(rgb, pts):
    # A rigid polygon cuts across the forehead. Extrapolate towards the
    # hairline before searching outward and inward along the contour normals.
    anchors = pts[OVAL,:2].copy()
    width = np.ptp(anchors[:,0])
    eye = (pts[33,1]+pts[263,1])*.5
    upper = np.clip((eye-anchors[:,1])/max(eye-anchors[0,1],1.),0.,1.)
    anchors[:,1] -= width*.16*upper**1.65
    anchors = np.vstack([anchors,anchors[0]])
    distance = np.r_[0,np.cumsum(np.linalg.norm(np.diff(anchors,axis=0),axis=1))]
    spline = CubicSpline(distance,anchors,bc_type="periodic")
    t = np.linspace(0,distance[-1],256,endpoint=False)
    p = spline(t)
    tangent = spline(t,1)
    n = np.column_stack([tangent[:,1],-tangent[:,0]])
    n /= np.maximum(1e-6,np.linalg.norm(n,axis=1,keepdims=True))

    lab = cv2.cvtColor(np.ascontiguousarray(rgb),cv2.COLOR_RGB2LAB).astype("f")
    lab = cv2.GaussianBlur(lab,(0,0),max(.65,width*.0035))
    offsets = np.linspace(-.065,.065,49)*width
    def at(delta):
        coords = p[:,None,:]+n[:,None,:]*(offsets[None,:,None]+delta*width)
        return cv2.remap(lab,coords.astype("f"),None,cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE)
    inner,outer = at(-.008),at(.008)
    gradient = np.linalg.norm(outer-inner,axis=2)
    wide = np.linalg.norm(at(.021)-at(-.021),axis=2)
    # Mix narrow and broad evidence. Weak evidence leaves the initial oval alone.
    cost = .68*np.minimum(1,gradient/54)+.32*np.minimum(1,wide/65)
    cost -= .22*(offsets[None,:]/(.054*width))**2
    step = np.subtract.outer(np.arange(len(offsets)),np.arange(len(offsets)))
    penalty = .025*np.minimum(step*step,40.)
    # Two circuits remove the start seam. Recover only the second path.
    path = np.zeros((len(t),len(offsets)),np.int32)
    score = np.zeros(len(offsets))
    for i in range(2*len(t)):
        choices = score[None,:]-penalty
        path[i%len(t)] = choices.argmax(axis=1)
        score = cost[i%len(t)]+choices.max(axis=1)
    current = score.argmax()
    shift = np.zeros(len(t))
    for i in range(len(t)-1,-1,-1):
        shift[i] = offsets[current]
        current = path[i,current]
    shift = gaussian_filter1d(shift,1.65,mode="wrap")
    corrected = p + n*shift[:,None]
    def mask(points):
        dest = np.zeros(rgb.shape[:2],np.uint8)
        return cv2.fillPoly(dest,[np.round(points*16).astype("int32")],1,shift=4)
    return mask(p),mask(corrected)


def surface(xy, z, points, distance, amount, engine):
    # A regularized thin plate interpolates the measured depths at the eyes,
    # lips, nose and jaw. Regress on the image plane to preserve projection.
    width = np.ptp(points[OVAL,0])
    points = points[:468]
    centres = points[:,:2]/width
    offsets = points[:,2]/width
    smooth = .00009 if engine=="sculta" else .000045
    spline = RBFInterpolator(centres,offsets,kernel="thin_plate_spline",smoothing=smooth)
    # A bounded evaluation grid keeps CPU and memory predictable on runners.
    grid = np.linspace(0,639,224)
    query = np.stack(np.meshgrid(grid,grid),axis=-1).reshape(-1,2)
    fitted = spline(query/width).reshape(224,224).astype("f")
    from geometry import sample
    front = sample(fitted,xy*(223/639))
    eye = (points[33,1]+points[263,1])*.5
    forehead = np.clip((points[10,1]-xy[:,1])/max(1,.19*width),0,1)
    front -= .12*forehead**1.55
    front = np.clip(front,-.68,.38)
    d = sample(distance,xy)/width
    # Close the unseen skull with an ellipsoidal estimate. The lower jaw
    # recedes more quickly. This never copies a second face onto the back.
    convexity = np.sqrt(np.clip(1-(1-np.clip(2.07*d,0,1))**2,0,1))
    lower = np.clip((xy[:,1]-eye)/(.86*width),0,1)
    rear = -.45-.47*convexity+.27*lower*lower
    blend = np.clip(np.sqrt(d/.16),0,1)
    back = np.minimum(front-.009,front*(1-blend)+rear*blend)
    return width*amount*((front+back)*.5 + z*(front-back)*.5)


def fit_cameras(points,observations):
    """Estimate each oblique camera and triangulate from detected 2D landmarks.

    This uses no registered 3D measurements from the evaluation data.
    A weak-perspective camera has two orthogonal rows of equal length.
    """
    from projection import SIZE, CENTRE
    initial = points[:468].copy()
    estimate = initial.copy()
    width = np.ptp(initial[OVAL,0])
    def fit(target):
        xy = target[:468,:2]
        from scipy.optimize import least_squares
        from scipy.spatial.transform import Rotation
        centre = np.median(estimate,axis=0)
        dest = np.median(xy,axis=0)
        x,y = estimate-centre,xy-dest
        # Fitting a rectangular Procrustes matrix alone overestimates the
        # foreshortened side. Refine pose on reprojection error with a robust
        # loss. Cheek and jaw landmarks at grazing angles are less reliable.
        affine = np.linalg.lstsq(x-x.mean(0),y-y.mean(0),rcond=None)[0].T
        u,s,vh = np.linalg.svd(affine,full_matrices=False)
        r = u@vh
        rotation = Rotation.from_matrix(np.vstack([r,np.cross(*r)])).as_rotvec()
        start = np.r_[rotation,s.mean(),0.,0.]
        def camera(param):
            rows = Rotation.from_rotvec(param[:3]).as_matrix()[:2]*param[3]
            origin = param[4:]*width
            return rows,origin
        trust = np.ones((len(xy),1))
        trust[OVAL] = .37
        def cost(param):
            rows,origin = camera(param)
            return ((x@rows.T+origin-y)*trust).ravel()
        params = least_squares(cost,start,loss="soft_l1",f_scale=.024*width,max_nfev=25).x
        rows,origin = camera(params)
        offset = dest+origin-rows@centre
        residual = xy-estimate@rows.T-offset
        distance = np.linalg.norm(residual,axis=1)
        weight = trust[:,0]*np.minimum(1,width*.028*np.linalg.norm(rows[0])/np.maximum(distance,1e-6))
        return rows,offset,residual,weight
    original = [np.median(np.linalg.norm(fit(other)[2],axis=1)) for other in observations]
    for _ in range(5):
        num,den = np.zeros(len(estimate)),np.zeros(len(estimate))
        for other in observations:
            rows,offset,error,weight = fit(other)
            k = rows[:,2]
            num += (error@k)*weight
            den += weight*np.dot(k,k)
        penalty = 1.3
        change = (num-penalty*(estimate[:,2]-initial[:,2]))/(penalty+den)
        estimate[:,2] = initial[:,2]+np.clip(estimate[:,2]+change-initial[:,2],-width*.075,width*.075)
    matrices = []
    for before,other in zip(original,observations):
        rows,offset,error,_ = fit(other)
        normal = np.cross(rows[0],rows[1])
        normal /= np.linalg.norm(rows[0])
        m = np.vstack([rows,normal])@np.diag([SIZE,-SIZE,SIZE])
        matrix = np.column_stack([m,np.r_[offset+rows@np.array([CENTRE,CENTRE,0]),0.]])
        matrices.append(dict(matrix=matrix.tolist(),landmarkError=float(np.median(np.linalg.norm(error,axis=1))),
                             initialError=float(before),role='depth'))
    refined = points.copy()
    refined[:468] = estimate
    return refined,matrices


FEATURES = {
    "Eye L":[33,246,161,160,159,158,157,173,133,155,154,153,145,144,163,7],
    "Eye R":[362,398,384,385,386,387,388,466,263,249,390,373,374,380,381,382],
    "Brow L":[70,63,105,66,107,55,65,52,53,46],
    "Brow R":[336,296,334,293,300,276,283,282,295,285],
    "Nose":[168,351,437,420,429,358,327,326,2,97,98,129,209,198,217,122],
    "Upper lip":[61,185,40,39,37,0,267,269,270,409,291,308,415,310,311,312,13,82,81,80,191,78],
    "Lower lip":[61,78,95,88,178,87,14,317,402,318,324,308,291,375,321,405,314,17,84,181,91,146],
}


def features(rgb,pts,mask):
    width = float(np.ptp(pts[OVAL,0]))
    gray = cv2.cvtColor(rgb,cv2.COLOR_RGB2GRAY)
    gray = cv2.GaussianBlur(gray,(0,0),max(.6,width*.004)).astype("f")
    # Fit a smooth curve. Move it a few pixels along its local normal toward
    # strong edges. A weak gradient retains the landmark estimate.
    for name,ids in FEATURES.items():
        anchors = pts[ids,:2].copy()
        if name.startswith("Brow"):
            anchors[:,1] -= width*.016
        if np.min(np.ptp(anchors,axis=0))<1.3:
            continue
        p = np.vstack([anchors,anchors[0]])
        d = np.r_[0,np.cumsum(np.linalg.norm(np.diff(p,axis=0),axis=1)+.0001)]
        spline = CubicSpline(d,p,bc_type="periodic")
        ts = np.linspace(0,d[-1],100,endpoint=False)
        q = spline(ts)
        tangent = spline(ts,1)
        n = np.column_stack([tangent[:,1],-tangent[:,0]])
        n /= np.maximum(.0001,np.linalg.norm(n,axis=1,keepdims=True))
        radius = width*(.018 if name.startswith("Brow") else .011)
        offsets = np.linspace(-radius,radius,13)
        def sample(dist):
            xy = q[:,None,:]+n[:,None,:]*(offsets[None,:,None]+dist)
            return cv2.remap(gray,xy.astype("f"),None,cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE)
        power = np.abs(sample(radius*.58)-sample(-radius*.58))
        power -= 19.*(offsets/radius)**2
        shift = gaussian_filter1d(offsets[power.argmax(axis=1)],2.7,mode="wrap")
        def draw(v):
            return cv2.fillPoly(np.zeros_like(mask),[np.int32(np.round(v*16))],1,shift=4)&mask
        initial,final = draw(q),draw(q+shift[:,None]*n)
        if final.sum()>=24:
            yield name,initial,final
