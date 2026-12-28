"""Produce reference masks. No benchmark data or 3D templates are used here."""
from functools import lru_cache
import cv2
import numpy as np
from assembly import View, Part, SIZE
from models import ROOT
from projection import CENTRE
from reference import read_photo, silhouette, clean_mask
import portrait


@lru_cache(maxsize=1)
def classifiers():
    import mediapipe as mp
    vision = mp.tasks.vision
    def opts(file):
        return mp.tasks.BaseOptions(model_asset_path=str(ROOT/file))
    segmenter = vision.ImageSegmenter.create_from_options(vision.ImageSegmenterOptions(
        base_options=opts("person.tflite"),output_category_mask=True,output_confidence_masks=False))
    hands = vision.HandLandmarker.create_from_options(vision.HandLandmarkerOptions(
        base_options=opts("hands.task"),num_hands=2,min_hand_detection_confidence=.55))
    return segmenter,hands


def classify(rgba,include_hands):
    import mediapipe as mp
    seg,det = classifiers()
    rgb = np.ascontiguousarray(rgba[:,:,:3])
    data = mp.Image(image_format=mp.ImageFormat.SRGB,data=rgb)
    result = seg.segment(data)
    labels = result.category_mask.numpy_view().squeeze().copy()
    hands = []
    if include_hands:
        h,w = labels.shape
        for hand in det.detect(data).hand_landmarks:
            hands.append(np.array([(p.x*w-.5,p.y*h-.5) for p in hand]))
    return labels,hands


def registration(rgba,original,mask,angle,method,height=None,area=None):
    x,y,w,h = cv2.boundingRect(mask)
    if w<3 or h<3:
        raise ValueError("The image has no clear outline.")
    scale = min(608/max(w,h),height/h) if height else 608/max(w,h)
    sx = scale
    if area:
        matched = area/(mask.sum()*scale)
        if .88 < matched/scale < 1.12:
            sx = round(w*matched)/w
    dx,dy = CENTRE-(x+(w-1)*.5)*sx,CENTRE-(y+(h-1)*.5)*scale
    mat = np.float32([[sx,0,dx],[0,scale,dy]])
    def warp(m):
        return np.uint8(cv2.warpAffine(m.astype("f"),mat,(SIZE,SIZE))>.5)
    def transform(p):
        result = p*scale
        result[:,0] = p[:,0]*sx+dx
        result[:,1] += dy
        return result
    rgb = cv2.warpAffine(rgba[:,:,:3],mat,(SIZE,SIZE))
    overlay = dict(x=dx+.5-.5*sx,y=dy+.5-.5*scale,width=rgba.shape[1]*sx,
                   height=rgba.shape[0]*scale,size=SIZE,sourceWidth=original[0],
                   sourceHeight=original[1],trace=method)
    return View(angle,rgb,warp(mask),overlay),warp,transform


def large(mask,area):
    count,index,stats,_ = cv2.connectedComponentsWithStats(np.uint8(mask),8)
    if count==1:
        return np.zeros_like(mask,dtype='uint8')
    ids = 1+np.argsort(-stats[1:,4])[:8]
    return np.uint8(np.isin(index,ids[stats[ids,4]>=area]))


def soften(mask,blur):
    return np.uint8(cv2.GaussianBlur(mask.astype("f"),(0,0),blur)>.5)


def layer(name,category,mask,parent,height,seed=None):
    return Part(name,category,{0:mask},seed={0:seed if seed is not None else mask},
                mode="layer",parent=parent,lift=height)


def facial_parts(view,mask,parent):
    pts = view.points
    width = float(np.ptp(pts[portrait.OVAL,0]))
    parts = []
    for name,rough,target in portrait.features(view.rgb,pts,mask):
        lift = width*(.003 if name=="Nose" else .0045 if name.startswith("Eye") else .003)
        parts.append(layer(name,"Face",target,parent,max(.65,lift),rough))
        if name.startswith("Eye") and len(pts)>=478:
            ids = [469,470,471,472] if name.endswith("L") else [474,475,476,477]
            outline = pts[ids,:2]
            centre = outline.mean(axis=0)
            size = np.ptp(outline,axis=0)*.5
            iris = cv2.ellipse(np.zeros_like(mask),tuple(np.rint(centre).astype(int)),
                               tuple(np.rint(size).astype(int)),0,0,360,1,-1)&target
            if iris.sum()>=9:
                parts[-1].visible[0] = target & (1-iris)
                parts.append(layer("Iris "+name[-1],"Face",iris,parent,max(1.55,lift+1.1)))
    return parts


def closeup(images,rgba,original,pts,labels):
    rough,mask = portrait.trace_skin(rgba[:,:,:3],pts)
    person = large((labels>0)&(rgba[:,:,3]>110),max(30,rgba.shape[0]*rgba.shape[1]*.0015))
    # Exclude tiny disconnected slivers at the crop and protect the face oval.
    total = person | mask
    view,warp,transform = registration(rgba,original,total,0,"face")
    view.points = transform(pts)
    face = soften(warp(mask),.8)
    facepart = Part("Face","Structure",{0:face},seed={0:warp(rough)},mode="portrait")
    views = {0:view}
    oblique = []
    for angle,raw in images[1:]:
        photo,shape = read_photo(raw)
        match = portrait.landmarks(photo)
        if match is None or angle==180:
            # The rear carries colour and head width. A profile without
            # sufficient landmarks still constrains the silhouette.
            labels2,_ = classify(photo,False)
            external = large(labels2>0,120)
            if not external.any():
                external,_ = silhouette(photo)
            other,_,_ = registration(photo,shape,external,angle,"profile")
            views[angle] = other
            continue
        other_labels,_ = classify(photo,False)
        outside = large(other_labels>0,120)
        if not outside.any():
            outside,_ = portrait.trace_skin(photo[:,:,:3],match)
        other,_,transform2 = registration(photo,shape,outside,angle,"face")
        other.points = transform2(match)
        oblique.append(other)
        views[angle] = other
    if oblique:
        view.points,matrices = portrait.fit_cameras(view.points,[x.points for x in oblique])
        for camera,fields in zip(oblique,matrices):
            camera.overlay.update(fields)
    parts = [facepart]
    parts.extend(facial_parts(view,face,"Face"))
    for p in parts[1:]:
        facepart.visible[0] = facepart.visible[0] & (1-p.masks[0])
    hair = large(soften(warp(labels==1),1.7)&(1-face),160)
    neck = large(soften(warp(labels==2),2.)&(1-face),200)
    clothing = large(soften(warp(labels==4),2.),320)
    other = large(soften(warp(labels==5),1.),80)
    for name,region,category in [("Hair",hair,"Accessory"),("Neck",neck,"Structure"),
                                  ("Clothing",clothing,"Accessory"),("Accessory",other,"Accessory")]:
        if region.sum()>320:
            parts.append(Part(name,category,{0:region},mode="hair" if name=="Hair" else "bust"))
    return views,parts,"portrait"


def fingers(hands,mask):
    # Partition a hand by distance to the five joint chains. The palm acts
    # as a competing region to avoid treating the whole hand as fingers.
    y,x = np.indices(mask.shape,dtype="f")
    for i,pts in enumerate(sorted(hands,key=lambda p:p[0,0])):
        side = "L" if (len(hands)>1 and i==0) or (len(hands)==1 and pts[0,0]<CENTRE) else "R"
        width = float(np.linalg.norm(pts[5]-pts[17]))
        if width<11:
            continue
        palm = np.zeros_like(mask)
        cv2.fillConvexPoly(palm,cv2.convexHull(np.int32(pts[[0,1,5,9,13,17]])),1)
        distances = [cv2.distanceTransform(1-palm,cv2.DIST_L2,5)/width+.032]
        for start in (1,5,9,13,17):
            chain = pts[start:start+4]
            segs = []
            for a,b in zip(chain,chain[1:]):
                dx,dy = b-a
                t = np.clip(((x-a[0])*dx+(y-a[1])*dy)/max(1,dx**2+dy**2),0,1)
                segs.append(np.hypot(x-a[0]-dx*t,y-a[1]-dy*t))
            distances.append(np.minimum.reduce(segs)/width)
        idx = np.argmin(distances,axis=0)
        for j,name in enumerate(("Palm","Thumb","Index finger","Middle finger","Ring finger","Little finger")):
            region = (idx==j)&(distances[j] < (.18 if j<2 else .15))&(mask>0)
            finger = large(region,14)
            if finger.sum()>=20:
                yield layer(name+" "+side,"Hand",finger,"Body",max(1.1,width*.08))


def colour_regions(view):
    # Give non-human objects independent colour regions. Use chroma to
    # reduce the number of artificial regions caused by shading.
    src = cv2.GaussianBlur(view.rgb,(5,5),1.5)
    lab = cv2.cvtColor(src,cv2.COLOR_RGB2LAB).astype("f")
    lab[:,:,0] *= .56
    values = lab[view.mask>0]
    sample = values[::max(1,len(values)//8000)]
    centres = [np.median(sample,axis=0)]
    for _ in range(7):
        d = np.minimum.reduce([np.linalg.norm(sample-x,axis=1) for x in centres])
        if d.max()<24:
            break
        centres.append(sample[d.argmax()])
    if len(centres)<2:
        return
    centres = np.stack(centres)
    for _ in range(7):
        labels = np.argmin([np.sum((sample-x)**2,axis=1) for x in centres],axis=0)
        for i in range(len(centres)):
            if (labels==i).any():
                centres[i] = sample[labels==i].mean(0)
    idx = np.argmin([np.sum((lab-x)**2,axis=2) for x in centres],axis=0)
    main = int(np.bincount(idx[view.mask>0]).argmax())
    pieces = []
    area = view.mask.sum()
    for j,c in enumerate(centres):
        if j==main or np.linalg.norm(c-centres[main])<16:
            continue
        region = soften((idx==j)&(view.mask>0),1.2)
        n,ids,stats,_ = cv2.connectedComponentsWithStats(region,8)
        for k in (np.argsort(-stats[1:,4])[:7]+1):
            x,y,w,h,count = stats[k]
            if .001*area<count<.49*area and min(w,h)>6 and count/(w*h)>.15:
                pieces.append((int(count),np.uint8(ids==k)))
    for i,(count,patch) in enumerate(sorted(pieces,key=lambda e:-e[0])[:12]):
        yield layer(f"Colour region {i+1}","Detail",patch,"Body",min(6,max(1.4,np.sqrt(count)*.035)))


def manual_parts(marks,view,parent):
    if not isinstance(marks,(list,tuple)) or len(marks)>30:
        raise ValueError("Trace no more than 30 parts.")
    for i,m in enumerate(marks):
        name = m.get("name","")
        if not isinstance(name,str) or not 1<=len(name)<=32 or any(ord(c)<32 for c in name):
            raise ValueError("Give each trace a short name.")
        ring = np.asarray(m["points"],dtype="f")
        if ring.ndim!=2 or ring.shape[1]!=2 or not 3<=len(ring)<=400 or not np.all((ring>=0)&(ring<=1)):
            raise ValueError("The trace is invalid.")
        o = view.overlay
        points = ring*[o["width"],o["height"]]+[o["x"]-.5,o["y"]-.5]
        mask = np.zeros_like(view.mask)
        cv2.fillPoly(mask,[np.rint(points).astype("int32")],1)
        mask &= view.mask
        if mask.sum()<20:
            raise ValueError("Draw a larger outline on the subject.")
        yield layer(name,"Accessory" if m.get("accessory") else "Detail",mask,parent,3.5)


def detect(images,marks):
    rgba,original = read_photo(images[0][1])
    points = portrait.landmarks(rgba)
    labels,hands = classify(rgba,True)
    face = portrait.detect(rgba) if points is not None else None
    if face is not None:
        views,parts,kind = closeup(images,rgba,original,face,labels)
        if marks:
            parts.extend(manual_parts(marks,views[0],"Face"))
        return views,parts,kind
    mask,method = silhouette(rgba)
    if points is None and rgba.shape[0]>1.6*rgba.shape[1]:
        # A small head is easily missed when the detector resizes a whole
        # figure. Keep the original origin and the full-body registration.
        points = portrait.landmarks(rgba[:rgba.shape[1]])
    is_person = points is not None or bool(hands)
    view,warp,transform = registration(rgba,original,mask,0,method)
    cameras = {0:view}
    height = cv2.boundingRect(view.mask)[3]
    for angle,raw in images[1:]:
        photo,original = read_photo(raw)
        second,method = silhouette(photo)
        # Opposite drawings should cover the same area at the same height.
        # Correct small scale differences in the photo, mask and overlay.
        rear = angle==180 and method==view.overlay["trace"]=="sheet"
        other,_,_ = registration(photo,original,second,angle,method,height,view.mask.sum() if rear else None)
        cameras[angle] = other
    mode = "hull" if any(abs(a) in (45,90) for a in cameras) else "base"
    body = Part("Body","Structure",{a:v.mask for a,v in cameras.items()},mode=mode)
    parts = [body]
    if is_person:
        for index,name in [(1,"Hair"),(4,"Clothing"),(5,"Accessory")]:
            region = large(soften(warp(labels==index),1.3)&view.mask,120)
            if region.sum()>300:
                parts.append(layer(name,"Accessory",region,"Body",5.5))
        if points is not None:
            view.points = transform(points)
            parts.extend(facial_parts(view,view.mask,"Body"))
        parts.extend(fingers([transform(h) for h in hands],view.mask))
    elif not marks:
        parts.extend(colour_regions(view))
    if marks:
        parts.extend(manual_parts(marks,view,"Body"))
    for part in parts[1:]:
        body.visible[0] = body.visible[0] & (1-part.masks[0])
    return cameras,parts,"marked" if marks else "automatic"
