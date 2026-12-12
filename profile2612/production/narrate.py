"""Render original dialogue and store the measured cue boundaries."""
import json
import sys
import wave
from pathlib import Path

import numpy as np
from kokoro_onnx import Kokoro

lines = [
    (0.76, "Engineering begins with curiosity."),
    (5.54, "I like working where software meets silicon."),
    (12.30, "Watch the paint on the car."),
    (15.32, "I built a way to catch that change in colour."),
    (21.10, "Now the colours are right."),
    (23.35, "But the wheels belong to two different moments."),
    (30.50, "I use A I to explore ideas, then test them on real hardware."),
    (38.10, "A test worth repeating is a test worth automating."),
    (54.74, "One of my favourite moments as a coach?"),
    (58.46, "Seeing someone I coached begin to guide others."),
    (68.10, "Always learning. Always engineering.")
]

work = Path(sys.argv[1])
voice = Kokoro(str(work / "kokoro-v1.0.int8.onnx"),
               str(work / "voices-v1.0.bin"))
rate = 24000
track = np.zeros(72 * rate)
cues = []
for start, text in lines:
    x, sr = voice.create(text, voice="bm_george", lang="en-gb", speed=1.01)
    assert sr == rate and len(x) > 1000
    offset = round(start * rate)
    end = (offset + len(x)) / rate
    assert end < 72 and (not cues or start > cues[-1][1])
    x = x / max(.05, np.max(np.abs(x)))
    x[:180] *= np.linspace(0, 1, 180)
    x[-360:] *= np.linspace(1, 0, 360)
    track[offset:offset+len(x)] = .81 * np.tanh(1.46*x)
    cues.append([start, round(end, 3), text.replace("A I", "AI")])
    print(cues[-1], flush=True)
with wave.open(str(work / "voice.wav"), "wb") as file:
    file.setparams((1, 2, rate, 0, 'NONE', ''))
    file.writeframes((track * 32767).astype('<i2').tobytes())
Path("media/cues.json").write_text(json.dumps(cues, indent=2)+"\n")
