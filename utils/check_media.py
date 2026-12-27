#!/usr/bin/env python3
"""Check delivery files locally. See media-check.md for the final review."""
import argparse
import base64
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import unicodedata
from pathlib import Path
from urllib.parse import unquote_to_bytes

AV = set("mp4 mov m4v mkv webm avi mpeg mpg m2ts 3gp ogv wmv mxf wav wave mp3 m4a aac flac ogg oga opus aif aiff wma caf".split())
TEXT = set("svg html htm srt vtt ass lrc lottie gltf".split())
EXPLICIT = {"json", "js", "mjs", "css", "mts", "ts"}
MEDIA = AV | TEXT | set("jpg jpeg jpe png apng gif webp tif tiff heic heif avif bmp ico icns jxl jng jp2 dng tga exr hdr eps psd svgz pdf mid midi glb fbx blend usdz".split())
COMPANIONS = (".credit.txt", ".c2pa", ".xmp", ".json", ".metadata.txt")
CREDIT = {"artist", "author", "creator", "by-line", "byline", "xpauthor"}
TOOLS = {"software", "creatortool", "encoder", "encodersettings", "encodedby",
         "writingapplication", "generator", "xmptoolkit"}
NOTES = {"prompt", "negativeprompt", "parameters", "workflow", "generationdata",
         "generationparameters", "generationnotes", "modelhash", "sampler", "cfgscale"}
PROMPT_KEY = re.compile(r"""(?:^|[\s"'])((?:negative[_ -]?)?prompt|generation[_ -]?notes|model[_ -]?hash)["']?\s*[:=]""", re.I)
PROVIDERS = {
    "OpenAI": r"open[ _-]?ai|chat[ _-]?gpt|gpt[ _-]?(?:image|4o)|dall[.· _-]?e|sora|codex",
    "Google": r"google[ _-]?(?:deepmind|ai|generative[ _-]?ai)|gemini|nano[ _-]?banana|lyria|imagen|veo|musiclm",
    "Adobe": r"adobe[ _-]?firefly|firefly[ _-]?ai",
    "Black Forest Labs": r"black[ _-]?forest[ _-]?labs|flux[. _-]?[12]",
    "ElevenLabs": r"eleven[ _-]?labs",
    "Kling": r"kling[ _-]?ai",
    "Leonardo": r"leonardo[ ._-]?ai",
    "Luma": r"luma[ _-]?(?:ai|dream[ _-]?machine)",
    "Meta": r"meta[ _-]?ai|movie[ _-]?gen|musicgen",
    "Microsoft": r"microsoft[ _-]?(?:designer|copilot)|bing[ _-]?image[ _-]?creator",
    "Midjourney": r"midjourney",
    "Qwen": r"qwen",
    "Runway": r"runway[ _-]?(?:ml|gen)",
    "Stability AI": r"stability[ ._-]?ai|stable[ _-]?(?:diffusion|audio)|sdxl",
    "Suno": r"suno",
    "Synthesia": r"synthesia",
    "Udio": r"udio",
    "xAI": r"grok|x[ _-]?ai",
}
HINTS = {name: re.compile(r"(?<![a-z])(?:" + pattern + r")(?![a-z])", re.I)
         for name, pattern in PROVIDERS.items()}
ORIGIN = re.compile("|".join(p.pattern for p in HINTS.values()) + r"|"
    r"comfyui|automatic1111|"
    r"trainedalgorithmicmedia|algorithmicallyenhanced|generative[ _-]?(?:ai|fill)|"
    r"imagegen|(?<![a-z])aigc(?![a-z])|"
    r"ai[ _-]?(?:generated|modified|assisted|generation)|generated (?:by|with) ai(?![a-z])|"
    r"synthetic (?:narration|voice|media)|negative prompt|cfg scale|model hash|生成式人工智能|人工智能生成|AI生成", re.I)
HIDDEN = str.maketrans("", "", "\0\u200b\u200c\u200d\u2060\u2062\u2063\u2064\ufeff")
MARK = re.compile(r"synthid|watermark(?:ed|ing)?|audioseal|wavmark|stable signature|tree.ring watermark", re.I)
PROTECTED = re.compile(r"\bc2pa\b|\bjumbf\b|content.?credentials|digitalsourcetype|digitalsignature|manifeststore", re.I)
# Scan the entire file, including trailers and material outside parsed tags.
RAW = {
    "credentials": (b"c2pa.", b"urn:c2pa:", b"jumbf", b"jumdc2pa", b"digitalsourcetype"),
    "watermark reference": (b"synthid", b"watermark", b"audioseal", b"wavmark"),
    "AI reference": (b"openai", b"chatgpt", b"gpt-image", b"midjourney", b"trainedalgorithmicmedia",
                     b"ai-generated", b"ai_generated", b"comfyui", b"stable diffusion", b"elevenlabs",
                     b"google generative ai", b"google deepmind", b"google gemini", b"nano banana"),
}
EXIF = shutil.which("exiftool") or str(Path.home() / ".local/share/zhone-media/exiftool/exiftool")


def run(args, *, check=True):
    return subprocess.run(args, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
                          timeout=180, check=check)


def metadata(files):
    result = run([EXIF, "-config", "", "-j", "-a", "-u", "-ee", "-struct", "-G1:3:4",
                  "-api", "LargeFileSupport=1", *map(str, files)], check=False)
    rows = json.loads(result.stdout)
    tags = {Path(row["SourceFile"]): row for row in rows}
    if result.returncode and not any("ExifTool:Main:Error" in row for row in rows):
        raise ValueError("ExifTool did not finish the scan")
    return tags


def stream_tags(path):
    raw = run(["ffprobe", "-v", "error", "-protocol_whitelist", "file", "-show_entries",
               "format_tags:stream_tags:chapter_tags:program_tags", "-of", "json", str(path)])
    if raw.stderr.strip():
        raise ValueError("ffprobe reported a stream error")
    data = json.loads(raw.stdout)
    if not data.get("streams"):
        raise ValueError("no audio or video streams")
    for section, entries in data.items():
        for i, entry in enumerate(entries if isinstance(entries, list) else [entries]):
            for name, value in entry.get("tags", {}).items():
                yield f"{section}{i}:{name}", value


def attributes(path):
    if hasattr(os, "listxattr"):
        for key in os.listxattr(path):
            yield key, os.getxattr(path, key)
    elif sys.platform == "darwin":
        for key in run(["/usr/bin/xattr", str(path)]).stdout.decode().splitlines():
            value = run(["/usr/bin/xattr", "-px", key, str(path)]).stdout
            yield key, bytes.fromhex(value.decode())
    else:
        raise ValueError("extended attribute check unavailable")


def inspect(path, tags):
    before = path.stat()
    ext = path.suffix.lower()[1:]
    findings = set()
    hints = {}
    credits = set()
    protected = False
    digest = hashlib.sha256()
    identity = hashlib.sha256()

    def check(location, value):
        nonlocal protected
        text = unicodedata.normalize("NFKC", str(value)).translate(HIDDEN)
        if PROTECTED.search(text) or "XMP-TC260" in text:
            protected = True
            findings.add("credentials: " + location)
        if ORIGIN.search(text):
            findings.add("AI reference: " + location)
            if location != "manifest":
                for name, pattern in HINTS.items():
                    if pattern.search(text):
                        hints.setdefault(name, set()).add(location)
        if MARK.search(text):
            findings.add("watermark reference: " + location)
        if PROMPT_KEY.search(text):
            findings.add("generation field: " + location)

    def raw_scan(data, location):
        nonlocal protected
        for reason, patterns in RAW.items():
            if any(needle in data for needle in patterns):
                findings.add(reason + ": " + location)
                if reason == "credentials":
                    protected = True

    check("filename", path.name)
    if re.search(r"(?<![a-z0-9])AI(?![a-z0-9])", path.stem, re.I):
        findings.add("AI reference: filename")
    if not before.st_size or not tags or "File:Main:FileType" not in tags:
        findings.add("error: empty file or unknown format")
    if ext not in MEDIA | EXPLICIT:
        findings.add("error: unsupported format")
    with path.open("rb") as src:
        tail = b""
        while block := src.read(2**20):
            digest.update(block)
            data = tail + block.lower()
            raw_scan(data, "file bytes")
            tail = data[-96:]
    identity.update(os.fsencode(path) + b"\0" + digest.digest())
    if ext in TEXT or ext in EXPLICIT - {"mts", "ts"}:
        def embedded(match):
            try:
                blob = unquote_to_bytes(match[2])
                if b";base64" in match[1].lower():
                    blob = base64.b64decode(b"".join(blob.split()), validate=True)
                raw_scan(blob.lower(), "embedded data")
            except ValueError:
                findings.add("error: unreadable embedded data")
            return b" "
        document = re.sub(rb"""(data:(?:image|video|audio|application)/[\w.+;=-]+),([^"'<>\)]+)""",
                          embedded, path.read_bytes(), flags=re.I)
        check("document", document.decode("utf-8", "replace"))

    def field(key, value):
        group, name = key.split(":")[0], key.split(":")[-1].lower().replace("_", "")
        if group == "System" or key == "SourceFile":
            return
        if group == "ExifTool" and name in {"warning", "error"}:
            findings.add("error: " + str(value)[:150])
            return
        location = "manifest" if group in {"CBOR", "JUMBF", "Jpeg2000"} else key
        check(location, key + " " + str(value))
        if name in NOTES:
            findings.add("generation field: " + key)
        if (name in TOOLS or (name == "producer" and group in {"PDF", "XMP-pdf"})) and value:
            findings.add("tool field: " + key)
        if name in CREDIT and ":Doc" not in key:
            for credit in value if isinstance(value, list) else [value]:
                if str(credit).strip():
                    credits.add(str(credit).strip())

    for key, value in tags.items():
        field(key, value)
    if ext in AV | {"mts", "ts"}:
        try:
            for key, value in stream_tags(path):
                field(key, value)
        except (OSError, ValueError, subprocess.SubprocessError):
            findings.add("error: stream check failed")
    try:
        for key, value in sorted(attributes(path)):
            check("attribute " + key, key + " " + value.decode("utf-8", "ignore"))
            identity.update(key.encode() + b"\0" + hashlib.sha256(value).digest())
    except (OSError, ValueError, subprocess.SubprocessError):
        findings.add("error: extended attribute check failed")
    companion = False
    for suffix in COMPANIONS:
        for other in sorted({path.with_suffix(suffix), Path(str(path) + suffix)}):
            if other.is_symlink():
                findings.add("error: linked companion " + other.name)
            elif other.is_file() and other != path:
                if suffix == ".c2pa":
                    protected = True
                    findings.add("credentials: companion " + other.name)
                content = other.read_bytes()
                identity.update(other.name.encode() + b"\0" + hashlib.sha256(content).digest())
                text = content.decode("utf-8", "replace")
                check("companion " + other.name, other.name + " " + text)
                if suffix == ".credit.txt":
                    if re.search(r"(?m)^\s*(?:(?i:artist|author|creator|(?:subtitle )?credit)\s*:\s*)?zhone\s*$", text):
                        companion = True
                    else:
                        findings.add("credit: check " + other.name)
    if credits and credits != {"zhone"}:
        findings.add("credit: conflicting creator or artist")
    if not credits and not companion:
        findings.add("credit: missing zhone")
    elif not credits and not protected and ext in ARTIST_TAG.keys() | AUDIO_COPY:
        findings.add("credit: embed zhone in this format")
    if path.stat().st_mtime_ns != before.st_mtime_ns:
        findings.add("error: file changed during scan")
    return {"file": os.path.relpath(path), "sha256": digest.hexdigest(),
            "provider_hints": {k: sorted(hints[k]) for k in PROVIDERS if k in hints},
            "review_id": identity.hexdigest(), "protected": protected,
            "credit": "embedded" if credits == {"zhone"} else "companion" if companion else "unconfirmed",
            "findings": sorted(findings)}


LOCAL = Path.home() / ".local/share/zhone-media"
WORKER = Path(__file__).with_name("offline_watermarks.py")


def offline_check(paths, screen=False):
    python = LOCAL / "verify/bin/python"
    if not python.is_file():
        raise ValueError("offline verification environment missing. See utils/media-check.md")
    cmd = [str(python), "-IB", str(WORKER)]
    if sys.platform == "darwin":
        cmd = ["/usr/bin/sandbox-exec", "-p", "(version 1) (allow default) (deny network*)", *cmd]
    request = json.dumps({"paths": [str(p) for p in paths], "screen": screen})
    result = subprocess.run(cmd, input=request, capture_output=True, text=True, timeout=300)
    if result.returncode:
        raise ValueError("offline verification failed: " + result.stderr.strip()[-240:])
    checks = json.loads(result.stdout)
    if len(checks) != len(paths):
        raise ValueError("incomplete offline verification")
    return checks


def provider(issuer):
    # Only use exact signing organizations for the two priority groups.
    if issuer in {"OpenAI OpCo, LLC", "OpenAI, L.L.C.", "OpenAI, LLC", "OpenAI"}:
        return "OpenAI"
    if issuer in {"Google LLC", "Google DeepMind", "Google DeepMind Technologies Limited"}:
        return "Google"
    return issuer or "Unknown signer"


def priority(name):
    return {"OpenAI": 0, "Google": 1}.get(name, 2), name


def policy_order(row):
    names = [entry["provider"] for entry in row.get("verified_ai", [])] or row.get("provider_hints", {})
    return min(map(priority, names), default=(3, "")), row["file"]


def merge_check(row, check):
    row["offline"] = check
    row["verified_ai"] = []
    earlier_issuers = set()
    issues = set(row["findings"])
    consistent = not check.get("error") and check.get("sha256") == row["sha256"]
    if not consistent:
        issues.add("error: " + check.get("error", "file changed between reads"))
    elif Path(row["file"]).suffix.lower() == ".glb":
        # The GLB parser checks its own header, chunks and texture ranges.
        issues -= {"error: Unknown file type", "error: empty file or unknown format"}
    for asset in check.get("assets", []):
        location = asset["location"]
        credential = asset["c2pa"]
        if credential["state"] not in {"Absent", "Unsupported"}:
            row["protected"] = True
            issues.add("credentials: " + location + " (" + credential["state"] + ")")
        action = credential.get("active_watermark_record")
        earlier = credential.get("earlier_watermark_references")
        earlier_issuers.update(credential.get("earlier_ai_issuers", []))
        if consistent and credential.get("active_record_verified") and credential.get("active_ai_use"):
            row["verified_ai"].append({"provider": provider(credential.get("issuer")),
                                       "use": credential["active_ai_use"], "location": location,
                                       "watermark_record": action})
        if action or earlier:
            note = action if credential.get("active_record_verified") and action else "unverified or earlier record"
            issues.add("watermark reference: " + location + " (" + note + ")")
        if asset.get("known_pixel_match"):
            issues.add("watermark reference: " + location + " matches previously flagged pixels")
        if "similar_layout_bits_different_of_512" in asset:
            issues.add("source review: " + location + " resembles a previously flagged image")
    row["verified_ai"].sort(key=lambda item: priority(item["provider"]))
    row["earlier_ai_issuers"] = sorted(earlier_issuers, key=lambda name: priority(provider(name)))
    row["findings"] = sorted(issues)


def read_reviews(path):
    reviews = {}
    if path:
        for review in json.loads(path.read_text(encoding="utf-8")):
            key = review["review_id"]
            if key in reviews:
                raise ValueError("duplicate review record")
            reviews[key] = review
    return reviews


def review_status(row, reviews):
    review = reviews.get(row["review_id"], {})
    if (row["findings"] == ["credit: missing zhone"]
            and Path(row["file"]).suffix.lower()[1:] not in ARTIST_TAG.keys() | AUDIO_COPY
            and review.get("visible_credit") == "zhone"
            and review.get("file") == row["file"] and review.get("sha256") == row["sha256"]):
        row["credit"] = "visible (reviewer confirmed)"
        row["findings"] = []
    if row["findings"]:
        return "BLOCKED"
    if review.get("file") != row["file"] or review.get("sha256") != row["sha256"]:
        return "UNVERIFIED"
    checks = review.get("checks", [])
    if review.get("content") == "flagged" or any(c.get("result") == "detected" for c in checks):
        row["findings"].append("review: content or watermark check failed")
        return "BLOCKED"
    if (not isinstance(checks, list) or not checks or not review.get("sources", "").strip()
            or review.get("content") != "clear"):
        return "UNVERIFIED"
    for item in checks:
        if (item.get("kind") not in {"local_detector", "source_audit"}
                or re.search(r"opensynthid|synthid[ _-]?text|exiftool|c2pa|classifier|metadata", item.get("method", ""), re.I)
                or item.get("result") != "not_detected" or
                not all(item.get(k, "").strip() for k in ("method", "scope", "evidence"))):
            return "UNVERIFIED"
    return "REVIEWED"


def scan(files, reviews, *, screen=False, baseline=None):
    for start in range(0, len(files), 64):
        batch = files[start:start+64]
        tags = metadata(batch)
        checks = offline_check(batch, screen)
        for path, check in zip(batch, checks):
            try:
                row = inspect(path, tags.get(path, {}))
                merge_check(row, check)
                if baseline is not None:
                    row["baseline_match"] = row["sha256"] == baseline[path]
                    if not row["baseline_match"]:
                        row["findings"].append("error: changed since the original scan")
                row["status"] = review_status(row, reviews)
            except (OSError, ValueError, subprocess.SubprocessError) as exc:
                row = {"file": os.path.relpath(path), "status": "BLOCKED", "findings": ["error: " + str(exc)[:180]]}
            yield row


def expand(paths):
    files = set()
    for path in paths:
        if path.is_symlink():
            raise ValueError(f"check the target directly for linked path {path}")
        if path.is_file():
            files.add(Path(os.path.abspath(path)))
        elif path.is_dir():
            count = 0
            def fail(exc):
                raise exc
            for folder, subdirs, entries in os.walk(path, onerror=fail):
                subdirs[:] = [d for d in subdirs if d not in {".git", "node_modules", ".venv", "__pycache__", "target"}]
                for name in entries:
                    asset = Path(folder, name)
                    if asset.suffix.lower()[1:] in MEDIA:
                        if asset.is_symlink() or not asset.is_file():
                            raise ValueError(f"check the target directly for {asset}")
                        files.add(Path(os.path.abspath(asset)))
                        count += 1
            if not count:
                raise ValueError(f"no recognized media in {path}")
        else:
            raise ValueError(f"file not found: {path}")
    return sorted(files)


# These editors work on a new, unsigned export only. Do not strip whole tag groups.
ARTIST_TAG = {
    "png": "PNG:Author", "apng": "PNG:Author", "jpg": "IFD0:Artist",
    "jpeg": "IFD0:Artist", "gif": "XMP-dc:Creator", "webp": "XMP-dc:Creator",
    "tif": "IFD0:Artist", "tiff": "IFD0:Artist", "mp4": "ItemList:Artist",
    "mov": "ItemList:Artist", "m4a": "ItemList:Artist", "m4v": "ItemList:Artist"
}
AUDIO_COPY = {"wav", "mp3", "flac"}
GENERATOR = re.compile(
    r"(?:OpenAI[ _-]?)?(?:ChatGPT|GPT[ _-]?Image|DALL[.· _-]?E)|OpenAI(?:[ _-]?(?:Sora|Audio|TTS))?|"
    r"Google[ _-]?(?:Gemini|DeepMind|Generative AI|AI|Imagen|Veo|Lyria|Nano Banana)|"
    r"Gemini AI|Nano Banana(?: Pro)?|Adobe Firefly|Midjourney|ComfyUI|Stable Diffusion|ElevenLabs|Suno|Udio"
    r"|Kling AI|RunwayML|Stability AI|Microsoft Designer", re.I)
MODEL_LABEL = re.compile(r"(?:OpenAI[ _-]?|Google[ _-]?)?(?:Sora|Gemini|Veo|Imagen|Lyria|GPT[ _-]?Image|"
                         r"DALL[.· _-]?E)(?:[ _-]?\d+(?:\.\d+)?(?:[ _-]?(?:Pro|Flash|Mini))?)?", re.I)
RIGHTS = re.compile(r"copyright|license|rights|attribution|credit|source|owner|composer|performer|publisher|producer", re.I)
PNG_CONFIG = """%Image::ExifTool::UserDefined = (
 'Image::ExifTool::PNG::TextualData' => {
   prompt => { Name => 'Prompt' },
   workflow => { Name => 'Workflow' },
   negative_prompt => { Name => 'NegativePrompt' },
   File => { Name => 'File' },
   RenderTime => { Name => 'RenderTime' },
   'cycles.ViewLayer.samples' => { Name => 'CyclesSamples' },
   'cycles.ViewLayer.total_time' => { Name => 'CyclesTotal' },
   'cycles.ViewLayer.render_time' => { Name => 'CyclesRender' },
   'cycles.ViewLayer.synchronization_time' => { Name => 'CyclesSync' },
 },
);
1;
"""


def payload(path):
    """Compare decoded image frames or encoded audio/video packets."""
    if path.suffix[1:].lower() in AV:
        data = run(["ffmpeg", "-nostdin", "-v", "error", "-xerror", "-protocol_whitelist", "file",
                    "-i", str(path), "-map", "0", "-c", "copy", "-f", "streamhash", "-hash", "sha256", "-"])
        if not data.stdout or data.stderr:
            raise ValueError("stream comparison failed")
        return data.stdout
    from PIL import Image, ImageSequence
    digest = hashlib.sha256()
    with Image.open(path) as image:
        digest.update(str((image.info.get("loop"), image.getexif().get(274))).encode())
        digest.update(image.info.get("icc_profile", b""))
        for frame in ImageSequence.Iterator(image):
            digest.update(str((frame.size, frame.mode, frame.info.get("duration"))).encode())
            digest.update(frame.tobytes())
            if frame.mode == "P" or "transparency" in frame.info:
                digest.update(frame.convert("RGBA").tobytes())
    return digest.digest()


def check_copy_source(info):
    if info.get("protected"):
        raise ValueError("preserve the original and its provenance records")
    if any(f.startswith(("error:", "watermark reference:", "source review:", "credit: check"))
           for f in info["findings"]):
        raise ValueError("unresolved watermark, source, credit or read error")


def check_destination(src, dest):
    if dest.exists() or dest.is_symlink() or src.suffix.lower() != dest.suffix.lower():
        raise ValueError("choose a new file with the same extension")
    for suffix in COMPANIONS:
        for sidecar in (dest.with_suffix(suffix), Path(str(dest) + suffix)):
            if sidecar.is_symlink() or sidecar.exists():
                raise ValueError("choose a new name without existing companion files")


def copy_export(src, dest, *, expected_review_id=None):
    ext = src.suffix[1:].lower()
    check_destination(src, dest)
    if ext not in ARTIST_TAG and ext not in AUDIO_COPY:
        raise ValueError("use the original editor to export this format")
    tags = metadata([src])[src]
    info = inspect(src, tags)
    merge_check(info, offline_check([src])[0])
    check_copy_source(info)
    if expected_review_id and info["review_id"] != expected_review_id:
        raise ValueError("source changed after the first check")
    changes = ["-XMP-x:XMPToolkit="]
    if ext in {"png", "apng"}:
        changes += ["-PNG:RenderTime=", "-PNG:CyclesSamples=", "-PNG:CyclesTotal=",
                    "-PNG:CyclesRender=", "-PNG:CyclesSync="]
        if ORIGIN.search(str(tags.get("PNG:Main:File", ""))):
            changes.append("-PNG:File=")
    streams = dict(stream_tags(src)) if ext in AV else {}
    for key, value in streams.items():
        if key.split(":")[-1].lower() in CREDIT and value != "zhone" and not GENERATOR.fullmatch(value):
            raise ValueError("preserve other stream credits")
    stream_encoder = any(k.startswith("streams") and k.endswith(":encoder") for k in streams)
    audio_keys = {"encoder", "encoded_by", "software", "prompt", "parameters", "workflow", "negative_prompt"}
    for name, value in tags.items():
        group, tag = name.split(":")[0], name.split(":")[-1]
        if tag == "Negative_prompt" and group == "PNG":
            tag = "NegativePrompt"
        if tag.lower() in CREDIT:
            for who in value if isinstance(value, list) else [value]:
                if str(who).strip() not in {"", "zhone"} and not GENERATOR.fullmatch(str(who).strip()):
                    raise ValueError("preserve other artists and authors")
            if ext in ARTIST_TAG:
                changes.append(f"-{group}:{tag}=zhone")
        if tag.lower().replace("_", "") in NOTES | TOOLS and ext in ARTIST_TAG:
            changes.append(f"-{group}:{tag}=")
        if tag.lower() in {"comment", "usercomment", "description", "imagedescription"}:
            # Preserve free-form text that may also contain a credit or a caption.
            label, prefix = re.subn(r"^(?:made|generated|created) (?:by|with|using) ", "",
                                    str(value).strip(), flags=re.I)
            if (GENERATOR.fullmatch(label) or (prefix and MODEL_LABEL.fullmatch(label))
                    or label.lower() in {"ai-generated", "ai generated"}):
                changes.append(f"-{group}:{tag}=")
                audio_keys.add(tag.lower())
    with tempfile.TemporaryDirectory(dir=dest.parent) as temp:
        candidate = Path(temp) / dest.name
        if ext in AUDIO_COPY or stream_encoder:
            cmd = ["ffmpeg", "-nostdin", "-v", "error", "-xerror", "-n", "-protocol_whitelist", "file",
                   "-i", str(src), "-map", "0", "-map_metadata", "0", "-c", "copy", "-fflags", "+bitexact",
                   "-metadata", "artist=zhone", "-metadata:s", "encoder="]
            for key in sorted(audio_keys):
                cmd.extend(["-metadata", key + "="])
            run(cmd + [str(candidate)])
        else:
            changes.append(f"-{ARTIST_TAG[ext]}=zhone")
            config = Path(temp) / "png.config"
            config.write_text(PNG_CONFIG, encoding="ascii")
            run([EXIF, "-config", str(config), "-o", str(candidate), *sorted(set(changes)), str(src)])
        after = metadata([candidate])[candidate]
        if streams:
            saved = dict(stream_tags(candidate))
            for key, value in streams.items():
                if RIGHTS.search(key) and saved.get(key) != value:
                    raise ValueError("a stream credit, rights or source field changed")
        for key, value in tags.items():
            if RIGHTS.search(key.split(":")[-1]) and key != "SourceFile" and after.get(key) != value:
                raise ValueError("a credit, rights or source field changed")
        report = inspect(candidate, after)
        merge_check(report, offline_check([candidate])[0])
        if report["findings"] or report["credit"] != "embedded":
            raise ValueError("copy held for review: " + ", ".join(report["findings"][:5]))
        if payload(src) != payload(candidate):
            raise ValueError("image frames or media streams changed")
        os.link(candidate, dest)  # Exclusive creation, even if another process wrote the name.
    return dest


def flagged_files(scan_file):
    expected = {}
    for record in json.loads(scan_file.read_text(encoding="utf-8")):
        if not any(issue.startswith("watermark reference:") for issue in record["findings"]):
            continue
        path = Path(record["file"])
        if path.is_absolute() or not path.resolve().is_relative_to(Path.cwd().resolve()):
            raise ValueError("prior scan contains a path outside the workspace")
        if path.is_symlink() or not path.is_file():
            raise ValueError(f"missing or linked file from original scan: {path}")
        key = Path(os.path.abspath(path))
        if key in expected or not re.fullmatch("[0-9a-f]{64}", record["sha256"]):
            raise ValueError("duplicate path or invalid digest in prior scan")
        expected[key] = record["sha256"]
    if not expected:
        raise ValueError("prior scan has no watermark references")
    return expected


def describe(row):
    yield f'{row["status"]}  {row["file"]}'
    for item in row.get("verified_ai", []):
        mark = item["watermark_record"] or "no watermark action found"
        yield f'  Trusted AI record in {item["location"]} — {item["provider"]}, {item["use"]}, {mark}'
    if row.get("provider_hints"):
        yield "  Unverified names — " + ", ".join(row["provider_hints"])
    if row.get("earlier_ai_issuers"):
        yield "  Earlier AI records — " + ", ".join(row["earlier_ai_issuers"])
    for asset in row.get("offline", {}).get("assets", []):
        record = asset["c2pa"]
        if "timeStamp.untrusted" in record.get("notes", []):
            yield f'  The local trust list could not verify the timestamp for {asset["location"]}.'
        if record.get("failures"):
            yield f'  Record checks failed for {asset["location"]} — ' + ", ".join(record["failures"])
        if "experimental_opensynthid_0_1" in asset:
            yield (f'  Experimental image score for {asset["location"]} '
                   f'— {asset["experimental_opensynthid_0_1"]:.4f} (inconclusive)')
    for reason in row["findings"]:
        yield "  - " + reason


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("paths", nargs="*", type=Path, help="files or delivery folders")
    parser.add_argument("--flagged-from", type=Path, help="recheck watermark references in a previous JSON scan")
    parser.add_argument("--screen", action="store_true", help="add experimental local image scores for research only")
    parser.add_argument("--json", action="store_true", help="write a JSON array to standard output")
    parser.add_argument("--review", type=Path, help="local review records for these exact files")
    parser.add_argument("--clean-copy", type=Path, metavar="NEW_FILE", help="edit optional tags on a new copy of one export")
    args = parser.parse_args()
    try:
        if bool(args.flagged_from) == bool(args.paths) or (args.clean_copy and args.flagged_from):
            raise ValueError("provide files or --flagged-from with a previous scan")
        baseline = flagged_files(args.flagged_from) if args.flagged_from else None
        files = sorted(baseline) if baseline is not None else expand(args.paths)
        reviews = read_reviews(args.review)
        if args.clean_copy:
            if len(args.paths) != 1 or not args.paths[0].is_file():
                raise ValueError("--clean-copy takes a single input file")
            files = [copy_export(files[0], Path(os.path.abspath(args.clean_copy)))]
        rows = sorted(scan(files, reviews, screen=args.screen, baseline=baseline), key=policy_order)
    except (OSError, ValueError, KeyError, TypeError, AttributeError, ImportError, subprocess.SubprocessError) as exc:
        parser.error(str(exc))
    if args.json:
        print(json.dumps(rows, indent=2, ensure_ascii=False))
    else:
        for row in rows:
            print(*describe(row), sep="\n")
        print("Signed records and pixel matches cannot establish that a hidden signal is absent.")
        print("Record a separate local review. See utils/media-check.md.")
    return 0 if rows and all(row["status"] == "REVIEWED" for row in rows) else 1


if __name__ == "__main__":
    raise SystemExit(main())
