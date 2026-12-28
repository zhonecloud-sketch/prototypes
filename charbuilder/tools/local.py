"""Run Charbuilder and its in-memory job queue on this computer."""
import argparse
from concurrent.futures import ThreadPoolExecutor
from email.parser import BytesParser
from email.policy import default
from functools import partial
from hashlib import sha256
from hmac import compare_digest
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
import os
from pathlib import Path
import re
import sys
import time
import urllib.parse
import webbrowser

ROOT = Path(__file__).resolve().parents[2]
SITE = Path(os.environ.get("SITE",ROOT.parent/"sites"/"charbuilder"))
ENGINE = Path(os.environ.get("ENGINE",SITE/"engine"))
if not ENGINE.is_dir():
    ENGINE = ROOT/"charbuilder"/"engine"
sys.path.insert(0,str(ENGINE))
JOBS = {}
POOL = ThreadPoolExecutor(max_workers=1)
VALID_ID = re.compile(r"^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$")


def perform(job,images,guided,marks):
    def progress(status):
        job["status"] = status
    try:
        from build import build
        data,meta = build(images[0][1],job["engine"],job["depth"],progress,
                          views=images[1:],guided=guided,marks=marks)
        job.update(glb=data,checksum=sha256(data).hexdigest(),bytes=len(data),status="complete")
    except Exception as e:
        job.update(error=str(e) if isinstance(e,ValueError) else "The local build failed.",status="failed")
        import traceback
        traceback.print_exc()


class Local(SimpleHTTPRequestHandler):
    def permitted(self):
        addr = "127.0.0.1:"+str(self.server.server_port)
        return self.headers.get("Host")==addr and self.headers.get("Origin","http://"+addr)=="http://"+addr

    def end_headers(self):
        self.send_header("Cache-Control","private, no-store")
        self.send_header("Cross-Origin-Resource-Policy","same-origin")
        self.send_header("Content-Security-Policy","default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; connect-src 'self' blob:; frame-ancestors 'none'")
        super().end_headers()

    def send_head(self):
        path = Path(self.translate_path(self.path)).resolve()
        url = urllib.parse.urlsplit(self.path)
        if (self.permitted() and url.path in ("/","/charbuilder","/charbuilder/","/charbuilder/index.html")
                and url.query not in ("local=1","study=portrait")):
            self.send_response(302)
            self.send_header("Location","/charbuilder/?local=1")
            self.end_headers()
            return
        permitted = (path.is_relative_to(ROOT/"charbuilder") or path.is_relative_to(ROOT/"lib"/"three"))
        if not self.permitted() or not permitted or any(s.startswith('.') for s in path.relative_to(ROOT).parts):
            self.send_error(403)
            return
        return super().send_head()

    def list_directory(self,path):
        self.send_error(404)

    def reply(self,obj,code=200):
        binary = isinstance(obj,bytes)
        data = obj if binary else json.dumps(obj).encode()
        self.send_response(code)
        self.send_header("Content-Type","model/gltf-binary" if binary else "application/json")
        self.send_header("Content-Length",str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def log_message(self,*args):
        pass

    def do_POST(self):
        if not self.permitted():
            return self.reply({"error":"Local requests only."},403)
        try:
            length = int(self.headers.get("Content-Length",0))
            if length<=0 or length>21*1024*1024:
                raise ValueError
            if self.path=="/api/jobs":
                header = ("Content-Type: "+self.headers["content-type"]+"\r\n\r\n").encode()
                form = BytesParser(policy=default).parsebytes(header+self.rfile.read(length))
                fields,images,angles = {},[],[]
                for part in form.iter_parts():
                    key = part.get_param("name",header="content-disposition")
                    data = part.get_payload(decode=True)
                    if key=="image":images.append(data)
                    elif key=="angle":angles.append(int(data))
                    else:fields[key] = data.decode()
                uid = fields["id"]
                if not VALID_ID.fullmatch(uid) or not re.fullmatch(r"[0-9a-f]{64}",fields["key"]):
                    raise ValueError
                if len(images)!=len(angles) or not 1<=len(images)<=6 or angles[0]!=0:
                    raise ValueError
                marks = json.loads(fields["marks"])
                if not isinstance(marks,list) or len(marks)>30:
                    raise ValueError
                for key,row in list(JOBS.items()):
                    if row["created"]<time.time()-3600:
                        JOBS.pop(key,None)
                if uid in JOBS and not compare_digest(fields["key"],JOBS[uid]["key"]):
                    return self.reply({"error":"Build not found."},404)
                if uid not in JOBS:
                    if len(JOBS)>=12:
                        oldest = next((k for k,v in list(JOBS.items()) if v["status"] in {"complete","failed"}),None)
                        if not oldest:
                            return self.reply({"error":"The local build queue is full."},429)
                        JOBS.pop(oldest,None)
                    job = dict(id=uid,status="queued",engine=fields["engine"],depth=int(fields["depth"]),
                               key=fields["key"],created=time.time())
                    JOBS[uid]=job
                    POOL.submit(perform,job,list(zip(angles,images)),fields.get("guided")=="true",marks)
                return self.reply({"id":uid,"status":JOBS[uid]["status"]},202)
            url = self.path.split("/")
            if not 4<=len(url)<=5 or url[1:3]!=["api","jobs"] or length!=64:
                raise ValueError
            job = JOBS.get(url[3])
            if not job or not compare_digest(self.rfile.read(length),job["key"].encode()):
                return self.reply({"error":"Build not found."},404)
            if len(url)==5 and url[4]=="model":
                if job["status"]!="complete":
                    return self.reply({"error":"Model is not ready."},409)
                return self.reply(job["glb"])
            return self.reply({k:v for k,v in job.copy().items() if k not in ("key","glb")})
        except (ValueError,KeyError,TypeError):
            self.reply({"error":"Invalid local request."},400)


if __name__=="__main__":
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--port",type=int,default=0)
    ap.add_argument("--study",action="store_true")
    ap.add_argument("--open",action="store_true")
    options=ap.parse_args()
    server = ThreadingHTTPServer(("127.0.0.1",options.port),partial(Local,directory=str(ROOT)))
    suffix = "?study=portrait" if options.study else "?local=1"
    url = f"http://127.0.0.1:{server.server_port}/charbuilder/{suffix}"
    print("Open",url,flush=True)
    if options.open:
        webbrowser.open(url)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        server.server_close()
