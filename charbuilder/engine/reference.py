"""Trace the reference and register its colours and depth to one pixel grid."""
import io
from functools import lru_cache
import cv2
import numpy as np
import onnxruntime as ort
from PIL import Image, ImageOps
from scipy.ndimage import distance_transform_edt
from shapely import Polygon, orient_polygons
from models import ROOT
from projection import SIZE
import portrait

MARGIN = 16
Image.MAX_IMAGE_PIXELS = 20_000_000
cv2.setNumThreads(2)


@lru_cache(maxsize=2)
def session(name):
    options = ort.SessionOptions()
    options.intra_op_num_threads = 2
    options.inter_op_num_threads = 1
    return ort.InferenceSession(str(ROOT / (name + ".onnx")), options,
                                providers=["CPUExecutionProvider"])


def predict(name, rgb, size):
    small = cv2.resize(rgb, (size, size), interpolation=cv2.INTER_CUBIC).astype("f")
    scale = max(1, small.max()) if name == "u2netp" else 255
    x = (small / scale - np.array([.485,.456,.406], "f")) / np.array([.229,.224,.225], "f")
    model = session(name)
    pred = model.run([model.get_outputs()[0].name],
                     {model.get_inputs()[0].name: x.transpose(2,0,1)[None]})[0].squeeze()
    return cv2.resize(pred, rgb.shape[1::-1], interpolation=cv2.INTER_CUBIC)


def read_photo(data):
    if len(data) > 12 * 1024 * 1024:
        raise ValueError("Choose an image smaller than 12 MB.")
    try:
        with Image.open(io.BytesIO(data), formats=["PNG","WEBP","JPEG"]) as photo:
            w,h = photo.size
            if min(w,h) < 16 or max(w,h) > 12000 or w*h > 20_000_000 or getattr(photo,"n_frames",1) > 1:
                raise ValueError
            photo = ImageOps.exif_transpose(photo).convert("RGBA")
            original = photo.size
            photo.thumbnail((1280,1280), Image.Resampling.LANCZOS)
            return np.asarray(photo), original
    except Exception as exc:
        raise ValueError("Choose one still PNG, JPEG or WebP with a visible subject.") from exc


def clean_mask(raw):
    mask = raw.astype("uint8")
    if not mask.any():
        return mask
    mask = cv2.morphologyEx(mask, cv2.MORPH_CLOSE, np.ones((3,3),np.uint8))
    count, labels, stats, _ = cv2.connectedComponentsWithStats(mask, 8)
    # Keep small detached parts such as antenna tips without tracing every speck.
    areas = stats[:,cv2.CC_STAT_AREA]
    keep = np.argsort(-areas[1:])[:20] + 1
    return np.isin(labels, keep[areas[keep] >= max(8,areas[keep[0]]*.00055)]).astype("uint8")


def sheet_subject(ink):
    # A ruled character sheet can have a floor line touching both shoes.
    # Separate thin rules before filling holes, so gaps between limbs survive.
    h,w = ink.shape
    if h<1.6*w:
        return
    margin = h//8
    rows = np.flatnonzero(ink.mean(axis=1)>.85)
    rows = rows[(rows<margin)|(rows>=h-margin)]
    if not len(rows):
        return
    k = 2*max(2,h//450)+1
    opened = cv2.morphologyEx(ink,cv2.MORPH_OPEN,np.ones((k,1),np.uint8))
    if not np.any((ink[rows]-opened[rows]).mean(axis=1)>.18):
        return
    ink[rows] = opened[rows]
    _,ids,stats,_ = cv2.connectedComponentsWithStats(ink)
    if len(stats)>1:
        main = 1+np.argmax(stats[1:,cv2.CC_STAT_AREA])
        if stats[main,cv2.CC_STAT_HEIGHT]>.6*h and stats[main,cv2.CC_STAT_AREA]>.75*ink.sum():
            return clean_mask(ids==main)


def silhouette(rgba):
    rgb, alpha = rgba[:,:,:3], rgba[:,:,3]
    if np.mean(alpha < 110) > .005:
        return clean_mask(alpha > 110), "alpha"
    edges = np.concatenate((rgb[0],rgb[-1],rgb[:,0],rgb[:,-1]))
    bg = np.median(edges, axis=0)
    deviation = np.linalg.norm(edges-bg, axis=1)
    if np.percentile(deviation,85) < 22:
        # Only remove background connected to the outer frame. A white face,
        # shirt or eye enclosed by the silhouette is part of the foreground.
        distance = np.linalg.norm(rgb.astype("f")-bg, axis=2)
        background = distance < max(13,np.percentile(deviation,85)*2.1)
        subject = sheet_subject(np.uint8(~background))
        if subject is not None:
            return subject, "sheet"
        possible = np.pad(background.astype("uint8"),1,constant_values=1)
        cv2.floodFill(possible,None,(0,0),2)
        flat = clean_mask(possible[1:-1,1:-1] != 2)
        if .012 < flat.mean() < .93:
            return flat, "outline"
    prob = predict("u2netp",rgb,320)
    mask = clean_mask(prob > max(.33, float(np.percentile(prob,99))*.5))
    if not .005 < mask.mean() < .992:
        raise ValueError("No clear outline. Try a single subject on a plain or transparent background.")
    return mask, "foreground"


def trace(mask, precision=.78):
    # A contour through pixel centres loses the outer half of each edge.
    # Trace the grid cells instead, especially on narrow fingers or whiskers.
    factor = 3 if precision<=1 else 1
    x0,y0,w,h = cv2.boundingRect(mask)
    cropped = mask[y0:y0+h,x0:x0+w]
    if not w or not h:
        raise ValueError("The reference is empty.")
    if factor>1:
        cropped = cv2.resize(cropped,None,fx=factor,fy=factor,interpolation=cv2.INTER_NEAREST)
    if precision<.36:
        # On the final pass bridge diagonal contacts on the enlarged grid.
        # Otherwise repairing a zero-width neck can discard a thin eyebrow.
        cross = cv2.getStructuringElement(cv2.MORPH_CROSS,(3,3))
        cropped = cv2.morphologyEx(np.pad(cropped,1),cv2.MORPH_CLOSE,cross)[1:-1,1:-1]
    contours, tree = cv2.findContours(cropped, cv2.RETR_CCOMP, cv2.CHAIN_APPROX_SIMPLE)
    if tree is None:
        raise ValueError("The reference is empty.")
    parts = []
    def points(c):
        return [(x0+(int(x)+.5)/factor-.5, SIZE-1-y0-(int(y)+.5)/factor+.5) for x,y in c[:,0,:]]
    for i,c in enumerate(contours):
        if tree[0,i,3] >= 0 or cv2.contourArea(c) < 16:
            continue
        holes = [points(h) for j,h in enumerate(contours)
                 if tree[0,j,3]==i and cv2.contourArea(h)>8*factor*factor][:24]
        # Repair one-pixel contacts. Each CAD kernel needs non-intersecting rings.
        poly = Polygon(points(c),holes).buffer(0)
        for p in getattr(poly,"geoms",[poly]):
            if p.area < 3:
                continue
            tolerance = precision
            while True:
                simple = orient_polygons(p.simplify(tolerance, preserve_topology=True))
                if max(len(r.coords) for r in [simple.exterior,*simple.interiors]) <= 495:
                    break
                tolerance *= 1.45
            if simple.area>2:
                parts.append(simple)
    if not parts:
        raise ValueError("The outline is too small. Use a closer view.")
    return sorted(parts, key=lambda p:-p.area)[:20]


def register(data, *, detailed=False):
    rgba, original = read_photo(data)
    points = portrait.detect(rgba) if np.mean(rgba[:,:,3]<110)<.005 else None
    if points is not None:
        rough, mask = portrait.trace_skin(rgba[:,:,:3],points)
        method = "face"
    else:
        mask, method = silhouette(rgba)
        rough = mask
    if mask.sum() < 24:
        raise ValueError("The image is empty. Choose a visible subject.")
    x,y,w,h = cv2.boundingRect(mask)
    scale = (SIZE-2*MARGIN) / max(w,h)
    dx = (SIZE-1)/2 - (x+(w-1)*.5)*scale
    dy = (SIZE-1)/2 - (y+(h-1)*.5)*scale
    matrix = np.float32([[scale,0,dx],[0,scale,dy]])
    target = (SIZE,SIZE)
    aligned = cv2.warpAffine(mask.astype("f"),matrix,target)
    mask = clean_mask(aligned>.5)
    rgb = cv2.warpAffine(rgba[:,:,:3],matrix,target)
    # Extend the interior colour beyond the trace. Never store the original
    # background, file name, GPS coordinates or EXIF in the model texture.
    interior = cv2.erode(mask, np.ones((3,3),np.uint8))
    nearest = distance_transform_edt(1-interior, return_distances=False, return_indices=True)
    colours = rgb[tuple(nearest)]
    overlay = dict(width=rgba.shape[1]*scale,height=rgba.shape[0]*scale,
                   x=dx+.5-.5*scale,y=dy+.5-.5*scale,size=SIZE,
                   sourceWidth=original[0],sourceHeight=original[1],trace=method)
    if not detailed:
        return mask,colours,trace(mask),overlay
    if points is not None:
        points = points*scale + [dx,dy,0]
    seed = clean_mask(cv2.warpAffine(rough.astype("f"),matrix,target)>.5)
    return mask,colours,seed,overlay,points


def depth_field(mask, rgb):
    neutral = np.where(mask[:,:,None]>0,rgb,195).astype("uint8")
    raw = predict("depth",neutral,518)
    low, high = np.percentile(raw[mask>0],(3,97))
    depth = np.clip((raw-low)/max(high-low,.01),0,1)
    depth = cv2.GaussianBlur(depth,(0,0),2.0)
    dist = cv2.distanceTransform(mask,cv2.DIST_L2,5)
    # A locally round profile gives narrow parts less thickness than the torso.
    radius = cv2.dilate(dist, cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(105,105)))
    radius = cv2.GaussianBlur(radius,(0,0),11)
    return depth, dist, np.maximum(dist, radius)
