"""Use a fresh GitHub OIDC identity for every build. Never log user data."""
import hashlib
import json
import os
import re
import sys
import time
from urllib import request, parse, error

SITE = "https://charbuilder.zhonecloud.chatgpt.site"
JOB = os.environ.get("CHARBUILDER_JOB","")
if not re.fullmatch(r"[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}",JOB):
    raise SystemExit("Invalid job ID.")


def identity():
    url = os.environ["ACTIONS_ID_TOKEN_REQUEST_URL"]
    url += ("&" if "?" in url else "?") + parse.urlencode({"audience":"charbuilder/"+JOB})
    req = request.Request(url,headers={"Authorization":"Bearer "+os.environ["ACTIONS_ID_TOKEN_REQUEST_TOKEN"]})
    with request.urlopen(req,timeout=20) as response:
        return json.load(response)["value"]


def call(action, data=b"", **headers):
    url = SITE+"/api/runner/"+JOB+"/"+action
    for attempt in range(4):
        try:
            req = request.Request(url,data=data,headers={
                "Authorization":"Bearer "+identity(),
                "User-Agent":"Charbuilder-GitHub-Actions",
                "Content-Type":"application/octet-stream",
                **headers,
            })
            with request.urlopen(req, timeout=65) as response:
                if response.url != url or response.status!=200:
                    raise RuntimeError("Unexpected build endpoint.")
                return response.read(20*1024*1024+100001),response.headers
        except error.HTTPError as exc:
            print("Build endpoint returned",exc.code,"during",action,flush=True)
            if exc.code < 500 and exc.code not in (429,408):
                raise
        except (TimeoutError, error.URLError):
            print("Temporary connection failure during",action,flush=True)
        time.sleep(2**attempt)
    raise RuntimeError("Build service unavailable.")


def run():
    from build import build, unpack
    message, headers = call("input")
    images,guided,marks = unpack(message)
    del message
    def progress(step):
        print(step.capitalize(),flush=True)
        call(step)
    glb, info = build(images[0][1],headers["X-Engine"],int(headers["X-Depth"]),progress,
                      views=images[1:],guided=guided,marks=marks)
    result,_ = call("complete",glb)
    ack = json.loads(result)
    if not ack.get("ok") or ack.get("checksum")!=hashlib.sha256(glb).hexdigest():
        raise RuntimeError("Missing acknowledgement.")
    print("The Site acknowledged the complete GLB.",flush=True)


if __name__=="__main__":
    if len(sys.argv)>1:
        call(sys.argv[1])
    else:
        try:
            run()
        except Exception as exc:
            reason = "processing"
            if isinstance(exc,ValueError):
                reason = "invalid" if "still PNG" in str(exc) else "outline"
            print("Build failed.",type(exc).__name__,flush=True)
            try:
                call("failed",**{"X-Failure":reason})
            except Exception:
                print("Could not report the failure.",flush=True)
            sys.exit(1)
