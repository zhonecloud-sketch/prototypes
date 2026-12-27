"""Offline worker for check_media.py. Receives paths on stdin. Never edits an asset."""
import base64
import hashlib
import importlib.util
import io
import json
import re
import struct
import sys
from pathlib import Path
from urllib.parse import unquote_to_bytes

import c2pa
from PIL import Image

HOME = Path.home() / ".local/share/zhone-media"
TRUST = {"manifest": "C2PA-TRUST-LIST.pem", "tsa": "C2PA-TSA-TRUST-LIST.pem"}
PIXELS = {"png", "jpg", "jpeg", "gif", "webp", "tif", "tiff", "avif", "bmp", "ico"}
DOCUMENTS = {"htm", "html", "svg", "json", "js", "mjs", "css", "gltf"}
TYPES = set(c2pa.Reader.get_supported_mime_types())
DATA_URL = re.compile(rb"""data:((?:image|audio|video)/[\w.+-]+)((?:;[\w.+=-]+)*),([^"'<>\x60)]+)""", re.I)


def digest(data):
    return hashlib.sha256(data).hexdigest()


def reader_context():
    anchors = [{"trust_kind": kind, "trust_anchors": (HOME / "trust" / name).read_text()}
               for kind, name in TRUST.items()]
    return c2pa.Context.from_dict({
        "trust": {"anchors": anchors},
        "verify": {"verify_after_reading": True, "verify_trust": True, "verify_timestamp_trust": True,
                   "remote_manifest_fetch": False, "ocsp_fetch": False},
    })


def actions(manifest):
    return [action for item in manifest.get("assertions", [])
            if item.get("label", "").startswith("c2pa.actions")
            for action in item.get("data", {}).get("actions", [])]


def ai_use(manifest):
    """Only use IPTC source types in the signer's actions."""
    uses = set()
    for action in actions(manifest):
        source = action.get("digitalSourceType", "")
        if not source.startswith(("http://cv.iptc.org/newscodes/digitalsourcetype/",
                                  "https://cv.iptc.org/newscodes/digitalsourcetype/")):
            continue
        kind = source.split("/", 5)[-1]
        if kind == "trainedAlgorithmicMedia":
            uses.add("generated" if action.get("action") == "c2pa.created" else "AI material")
        elif kind == "compositeWithTrainedAlgorithmicMedia":
            uses.add("edited")
    return next((item for item in ("generated", "edited", "AI material") if item in uses), None)


def recorded_action(manifest):
    entries = actions(manifest)
    if any("synthid" in json.dumps(action).lower() for action in entries):
        return "SynthID"
    if any(action.get("action", "").startswith("c2pa.watermarked") for action in entries):
        return "unspecified watermark"
    return None


def credentials(ctx, media_type, stream):
    if media_type not in TYPES:
        return {"state": "Unsupported"}
    try:
        with c2pa.Reader(media_type, stream, context=ctx) as reader:
            record = json.loads(reader.json())
    except c2pa.C2paError.ManifestNotFound:
        return {"state": "Absent"}
    manifests = record["manifests"]
    active = record["active_manifest"]
    current = manifests[active]
    result = record.get("validation_results", {}).get("activeManifest", {})
    success = {item["code"] for item in result.get("success", [])}
    signature = "claimSignature.validated" in success
    binding = bool(success & {"assertion.dataHash.match", "assertion.bmffHash.match", "assertion.boxesHash.match"})
    trusted = record.get("validation_state") == "Trusted" and signature and binding and not result.get("failure")
    prior = {recorded_action(m) for k, m in manifests.items() if k != active}
    earlier = {(m.get("signature_info") or {}).get("issuer")
               for k, m in manifests.items() if k != active and ai_use(m)}
    return {
        "state": record.get("validation_state", "Unknown"),
        "issuer": (current.get("signature_info") or {}).get("issuer"),
        "signature_valid": signature,
        "asset_hash_valid": binding,
        "active_record_verified": trusted,
        "active_ai_use": ai_use(current),
        "earlier_ai_issuers": sorted(earlier - {None}),
        "active_watermark_record": recorded_action(current),
        "earlier_watermark_references": sorted(prior - {None}),
        "failures": sorted({item["code"] for item in result.get("failure", [])}),
        "notes": sorted({item["code"] for item in result.get("informational", [])}),
    }


def glb_images(data):
    magic, version, length = struct.unpack_from("<4sII", data)
    if magic != b"glTF" or version != 2 or length != len(data):
        raise ValueError("invalid GLB header")
    offset = 12
    chunks = {}
    while offset < length:
        size, kind = struct.unpack_from("<I4s", data, offset)
        offset += 8
        if offset + size > length or size % 4 or kind in chunks:
            raise ValueError("invalid GLB chunk")
        chunks[kind] = data[offset:offset+size]
        offset += size
    doc = json.loads(chunks[b"JSON"])
    binary = chunks.get(b"BIN\0", b"")
    for i, image in enumerate(doc.get("images", [])):
        if "uri" in image:
            match = DATA_URL.fullmatch(image["uri"].encode())
            if not match:
                raise ValueError("check external GLB textures separately")
            yield f"texture {i+1}", match[1].decode().lower(), decode_data_url(match)
        else:
            idx = image["bufferView"]
            if not isinstance(idx, int) or idx < 0:
                raise ValueError("invalid texture buffer view")
            view = doc["bufferViews"][idx]
            start, size = view.get("byteOffset", 0), view["byteLength"]
            if view["buffer"] != 0 or start < 0 or size <= 0 or start + size > len(binary):
                raise ValueError("invalid GLB texture bounds")
            yield f"texture {i+1}", image["mimeType"], binary[start:start+size]


def decode_data_url(match):
    raw = unquote_to_bytes(match[3])
    if b";base64" in match[2].lower():
        raw = base64.b64decode(b"".join(raw.split()), validate=True)
    return raw


def parts(path, full_hash):
    ext = path.suffix[1:].lower()
    ext = {"apng": "png", "jpe": "jpeg", "wave": "wav"}.get(ext, ext)
    if ext in PIXELS or ext in TYPES:
        with path.open("rb") as stream:
            yield "file", ext, stream, full_hash
    if ext == "glb" or ext in DOCUMENTS:
        data = path.read_bytes()
        if ext == "glb":
            images = glb_images(data)
        else:
            images = ((f"inline {m[1].split(b'/')[0].decode().lower()} {i}", m[1].decode().lower(), decode_data_url(m))
                      for i, m in enumerate(DATA_URL.finditer(data), 1))
        for name, mime, blob in images:
            yield name, mime, io.BytesIO(blob), digest(blob)


def pixels(stream):
    with Image.open(stream) as image:
        if getattr(image, "n_frames", 1) != 1:
            return None, None
        # Normalize palette and alpha for exact 8-bit sample comparisons.
        h = hashlib.sha256(struct.pack(">II", *image.size))
        h.update(image.convert("RGBA").tobytes())
        # Compare the layout of a resaved image. This cannot detect an invisible signal.
        signature = 0
        grey = image.convert("L").resize((17, 17), Image.Resampling.BILINEAR)
        samples = grey.load()
        for y in range(16):
            for x in range(16):
                signature = (signature << 1) | (samples[x, y] < samples[x+1, y])
                signature = (signature << 1) | (samples[x, y] < samples[x, y+1])
        detailed = min(image.size) >= 48 and 64 <= signature.bit_count() <= 448
        return h.hexdigest(), f"{signature:0128x}" if detailed else None


class ExperimentalScreen:
    """An optional research classifier. Its output never clears a file."""
    def __init__(self):
        directory = HOME / "models/opensynthid"
        source, weights = directory / "infer.py", directory / "model.pt"
        if (digest(source.read_bytes()) != "b088f4309f96ec24c0635e2bf6b0701a20225c9b16e2f28c2a9b6cc3e4fa846e"
                or digest(weights.read_bytes()) != "8e910c0e32f86c69761d85ff884dbe0c37e25feac501454080b1ab63fde46496"):
            raise ValueError("unexpected research model version")
        spec = importlib.util.spec_from_file_location("local_image_screen", source)
        self.lib = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(self.lib)
        self.lib.cv2.setNumThreads(1)
        torch = self.lib.torch
        torch.set_num_threads(3)
        state = torch.load(weights, weights_only=True, map_location="cpu")
        self.model = self.lib.build_model(state["channels"], backbone=state["args"]["backbone"])
        self.model.load_state_dict(state["model_state"], strict=True)
        self.model.eval()

    def score(self, stream):
        from unittest.mock import patch
        lib = self.lib
        stream.seek(0)
        image = lib.cv2.imdecode(lib.np.frombuffer(stream.read(), dtype=lib.np.uint8), lib.cv2.IMREAD_COLOR)
        if image is None:
            raise ValueError("cannot decode image for optional screen")
        # Use the published preprocessing with in-memory data, including packaged images.
        with patch.object(lib.cv2, "imread", return_value=image), lib.torch.inference_mode():
            output = self.model(lib.preprocess("memory"))
            return round(lib.torch.sigmoid(output).item(), 8)


def remember_pixels(rows):
    """Keep only local hashes. A match means 'inspect', never 'signal detected'."""
    directory = HOME / "known-pixels"
    directory.mkdir(mode=0o700, exist_ok=True)
    layouts = HOME / "known-layouts"
    layouts.mkdir(mode=0o700, exist_ok=True)
    assets = [a for row in rows if not row.get("error") for a in row["assets"] if a.get("pixel_sha256")]
    for asset in assets:
        c = asset["c2pa"]
        if c.get("active_watermark_record") or c.get("earlier_watermark_references"):
            if asset.get("layout"):
                entry = layouts / asset["layout"]
                if not entry.exists():
                    entry.touch(mode=0o600)
            record = directory / asset["pixel_sha256"]
            try:
                with record.open("x", encoding="ascii") as output:
                    output.write(asset["sha256"] + "\n")
            except FileExistsError:
                pass
    known = [int(p.name, 16) for p in layouts.iterdir() if re.fullmatch("[0-9a-f]{128}", p.name)]
    for asset in assets:
        layout = asset.pop("layout", None)
        c = asset["c2pa"]
        if not c.get("active_watermark_record") and not c.get("earlier_watermark_references"):
            asset["known_pixel_match"] = (directory / asset["pixel_sha256"]).is_file()
            if layout and known and not asset["known_pixel_match"]:
                distance = min((int(layout, 16) ^ ref).bit_count() for ref in known)
                if distance <= 40:
                    asset["similar_layout_bits_different_of_512"] = distance


def verify(paths, screen=False):
    ctx = reader_context()
    classifier = ExperimentalScreen() if screen else None
    cache = {}
    for path in paths:
        row = {"assets": [], "signal": "unverified", "sdk": c2pa.sdk_version()}
        try:
            with path.open("rb") as src:
                row["sha256"] = hashlib.file_digest(src, "sha256").hexdigest()
            for location, mime, stream, sha in parts(path, row["sha256"]):
                key = sha, mime.split("/")[-1]
                if key not in cache:
                    asset = {"sha256": sha, "c2pa": credentials(ctx, mime, stream)}
                    if key[1] in PIXELS:
                        stream.seek(0)
                        fingerprint, layout = pixels(stream)
                        if fingerprint:
                            asset["pixel_sha256"] = fingerprint
                            asset["layout"] = layout
                            if classifier:
                                asset["experimental_opensynthid_0_1"] = classifier.score(stream)
                    cache[key] = asset
                row["assets"].append({"location": location, **cache[key]})
        except Exception as exc:
            row["error"] = f"{type(exc).__name__}: {str(exc)[:140]}"
        yield row


if __name__ == "__main__":
    request = json.load(sys.stdin)
    rows = list(verify(map(Path, request["paths"]), request.get("screen", False)))
    remember_pixels(rows)
    print(json.dumps(rows))
