"""Render orthographic depth and compare projected mesh pixels with the input."""
import ctypes
from functools import lru_cache
import os
from pathlib import Path
import subprocess
import tempfile
import cv2
import numpy as np

SIZE = 640
CENTRE = (SIZE - 1)/2


@lru_cache(maxsize=1)
def compiler():
    source = Path(__file__).resolve().with_name("raster.cpp")
    if os.name=="nt":
        # A loaded DLL stays locked on Windows. Keep it between builds.
        path = source.parent/"__pycache__"/"raster.dll"
        if not path.exists() or path.stat().st_mtime < source.stat().st_mtime:
            path.parent.mkdir(exist_ok=True)
            subprocess.run(["cmd.exe","/d","/c","raster.cmd"],cwd=source.parent,check=True)
        draw = ctypes.CDLL(path).raster
    else:
        with tempfile.TemporaryDirectory(prefix="charbuilder-") as tmp:
            path = Path(tmp)/"raster.so"
            subprocess.run(["c++","-O3","-std=c++17","-shared","-fPIC",source,"-o",path],check=True)
            draw = ctypes.CDLL(path).raster
    draw.restype = None
    draw.argtypes = [ctypes.c_void_p, ctypes.c_int, ctypes.c_void_p, ctypes.c_int]
    return draw


def raster(triangles, size=SIZE):
    xyz = np.ascontiguousarray(triangles, np.float32)
    if xyz.ndim != 3 or xyz.shape[1:] != (3,3) or not np.isfinite(xyz).all() or np.max(np.abs(xyz))>1e5:
        raise ValueError("Invalid projected triangles.")
    z = np.full((size,size),-np.inf,np.float32)
    compiler()(xyz.ctypes.data, len(xyz), z.ctypes.data, size)
    return z


def camera(angle):
    a = np.radians(angle)
    c,s = np.round(np.cos(a),8), np.round(np.sin(a),8)
    return np.float32([[c,0,-s],[0,-1,0],[s,0,c]])


def project(v, view):
    if "matrix" in view:
        m = np.float32(view["matrix"])
        return v @ m[:,:3].T + m[:,3]
    return v @ camera(view["angle"]).T * SIZE + np.float32([CENTRE,CENTRE,0])


def outline(mask):
    contours,_ = cv2.findContours(mask.astype("uint8"),cv2.RETR_LIST,cv2.CHAIN_APPROX_SIMPLE)
    lines = []
    for c in sorted(contours,key=cv2.contourArea,reverse=True)[:24]:
        if cv2.contourArea(c) >= 3:
            p = cv2.approxPolyDP(c,.72,True)[:,0,:]
            lines.append(p[::max(1,int(np.ceil(len(p)/500)))].flatten().tolist())
    return lines


def iou(a,b):
    return round(float(np.count_nonzero(a & b) / max(1,np.count_nonzero(a | b))),7)
