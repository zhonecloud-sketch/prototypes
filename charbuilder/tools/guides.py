"""Make 2D test annotations for the bundled scenes. No depth enters a guide."""
import sys
import hashlib
import json
from pathlib import Path
import cv2
import numpy as np
from PIL import Image

app = Path(__file__).resolve().parents[1]
sys.path.insert(0,str(app/"engine"))
from projection import raster, iou


def rings(mask):
    contours,_ = cv2.findContours(np.uint8(mask),cv2.RETR_LIST,cv2.CHAIN_APPROX_SIMPLE)
    return [c.reshape(-1).tolist() for c in contours]


def make(input_dir):
    result = {}
    for path in sorted(input_dir.glob("*.npz")):
        name = path.stem
        image = app/"assets"/(name+".png")
        key = hashlib.sha256(image.read_bytes()).hexdigest()
        alpha = np.asarray(Image.open(image))[:,:,3]>127
        data = np.load(path)
        layers = {name:raster(data[name]) for name in data.files}
        labels = {}
        top = np.maximum.reduce(list(layers.values()))
        fit = iou(alpha,np.isfinite(top))
        print(name,len(layers),round(fit,4))
        assert fit>.985
        for label,z in layers.items():
            isolated = np.isfinite(z)
            visible = isolated & (z==top) & alpha
            labels[label] = [rings(isolated),rings(visible)]
        subject,_,side = name.partition("-")
        angle = {"":0,"right":90,"back":180,"left":-90}[side]
        result[key] = dict(subject=subject,angle=angle,labels=labels)
    (app/"engine"/"guides.json").write_text(json.dumps(result,separators=(",",":"))+"\n")


if __name__=="__main__":
    make(Path(sys.argv[1]))
