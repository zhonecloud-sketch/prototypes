"""Fetch only the published model weights, and verify them before use."""
import hashlib
from pathlib import Path
import subprocess

ROOT = Path(__file__).resolve().parent / "models"
MODELS = {
    "u2netp": (
        "https://github.com/danielgatis/rembg/releases/download/v0.0.0/u2netp.onnx",
        "309c8469258dda742793dce0ebea8e6dd393174f89934733ecc8b14c76f4ddd8",
    ),
    "depth": (
        "https://huggingface.co/onnx-community/depth-anything-v2-small/resolve/"
        "4472b7362082ad9968fee890ca0f1e5aca36b93d/onnx/model.onnx",
        "afb6a5c28f3b6bf1618c6e43f02073ef9dfdc70e937502d51603e57b0a1df10c",
    ),
}


def valid(file, digest):
    if not file.is_file():
        return False
    with file.open("rb") as source:
        return hashlib.file_digest(source, "sha256").hexdigest() == digest


def install():
    ROOT.mkdir(exist_ok=True)
    for name, (url, digest) in MODELS.items():
        path = ROOT / (name + ".onnx")
        if not valid(path, digest):
            tmp = path.with_suffix(".part")
            subprocess.run([
                "curl", "-fsSL", "--proto", "=https", "--retry", "3",
                "--max-time", "120", "-o", str(tmp), url,
            ], check=True)
            if not valid(tmp, digest):
                tmp.unlink(missing_ok=True)
                raise RuntimeError("Model checksum mismatch for " + name)
            tmp.replace(path)
        print("Checked", name)


if __name__ == "__main__":
    install()
