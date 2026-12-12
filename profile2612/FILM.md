# Maintaining The Engineering Universe

Start the [preview server](README.md). In a second PowerShell window,
run these checks from `profile2612` with Node, Chrome, Playwright and
Sharp available. The export command also needs FFmpeg on the executable
path and the master mix described below. [1][2]

```powershell
$work = 'D:\zhone\analysis\profile2612'
$env:CHROME_PATH = 'C:\Program Files\Google\Chrome\Application\chrome.exe'
node production/check.cjs "$work\masters"
node production/loops.cjs
node production/capture.cjs $work universe unfold resume anomalies
```

## Expected output

The first command writes 13 phone stills and checks navigation, positioning,
audio, records and graphics recovery. The second prints two real-time loops.
The last creates four portrait MP4 masters in `$work\masters`. The full film
returns to zero at 72 seconds and runs another half second. The recordings
carry a four-second silent production note. The live page loops directly.
See [the measured results](review/README.md) before comparing runs. [1][2]

## Edit a shot

The film runs from its own script. Edit titles, annotations and chapter
boundaries in [edit.js](film/edit.js). Model poses take absolute seconds,
the reader's unfolding fraction and the viewer's turn angle. Edit a pose
in [space.js](film/space.js) or [worlds.js](film/worlds.js), then seek to
both sides of the cut. The intervals below include their start time. [3]

| Seconds | Subject | Reader destination [3][4] |
| --- | --- | --- |
| 0–5 | Chip, city and portrait | `profile` |
| 5–11 | Exploded optics | `intel-2025` in career history |
| 11–20 | Altered colour in the car door | `colour` |
| 20–29 | Split wheels and three-way comparison | `tearing` |
| 29–37 | AI-assisted camera driver work | `camera-driver` |
| 37–44 | 17 rows of five tests | `automation` |
| 44–49 | Continental, customer findings | `customer-defects` |
| 49–54 | Intel, weekly log | `weekly-defects` |
| 54–59 | Intel mentoring | `contributor` |
| 59–64 | Continental project leadership | `project-manager` |
| 64–72 | Work sites, customers and return | `career` |

Only `record(t)` in [the player](js/player.js) links a shot to a reader
destination. [The reader](js/reader.js) owns the professional file. Neither
production nor the film's renderer reads that file to determine a shot.
Update the mapping if an ID changes. Check the [data audit](concepts/AUDIT.md)
by hand before changing a spoken or visual claim. [3][4]

The script uses colour before tearing. A shader samples the car in two
positions. During the comparison, the top image is clean, the middle has
altered colour and the bottom uses the two instants. The reader has its own
moving car and frame clock. Both are illustrations. Neither uses a customer
video, source code from Intel or a measured algorithm accuracy. The defect
lights illustrate the documented endpoints. They do not plot intermediate
measurements. The people at the bench are stylised characters. [3][4]

Changing the length requires updating chapter cuts, cue times, the seek
range, loop duration in [sound.js](js/sound.js), both audio programs and
the capture and test scripts. A scene held open in the reader stays frozen
while its layers move on a separate transition clock. Always test a return
in mid-transition as well as a stationary shot. [1][3]

## Rebuild the assets

These steps are only needed to change source media. On the production
machine the existing compiler is MSVC 14.51, Python for synthesis is 3.12,
and FFmpeg is under `D:\zhone\ffmpeg-essentials`. Use the x64 developer
shell, set `$py` to the Python 3.12 interpreter, and keep all working files
under `$work`. The commands reuse the directories created here. [2][5]

```powershell
$build = "$work\build"
$env:TMP = $env:TEMP = "$work\tmp"
$env:PIP_CACHE_DIR = "$work\pip"
$env:PYTHONPATH = "$work\audio"
$env:PYINSTALLER_CONFIG_DIR = "$work\packages"
New-Item -Type Directory -Force -Path $build,$env:TMP,"$work\masters"
cl /nologo /O2 /EHsc /std:c++17 /openmp production\dusk.cpp `
  /Fo"$build\dusk.obj" /Fe"$build\dusk.exe"
& "$build\dusk.exe" "$work\dusk.ppm"
$sky = "$work\masters\dusk.webp"
ffmpeg -i "$work\dusk.ppm" -c:v libwebp -quality 92 $sky
python D:\zhone\signature-studio\finalize.py $sky `
  --output media\dusk.webp --creator zhone
```

The C++ program traces a 1536 × 1152 dusk sky. Inspect its WebP texture
behind the live three-dimensional models. All optical surfaces, buildings,
the car and workshop are generated in [models](film/models/). The portrait
particle shader samples the [owner's photograph](assets/cbc.jpg), copied
from the [previous profile](../profile2609/assets/cbc.jpg). Map dots use
the [Natural Earth land mask](film/landmask.js) from that profile. The
globe shows selected locations with a distinct key for customer sites. [3]

For a fresh production folder install the Python packages once. Place
`kokoro-v1.0.int8.onnx` and `voices-v1.0.bin` from the [model release][6]
directly in `$work`. Keep the model files and runtime outside the website.

```powershell
& $py -m pip install --target "$work\audio" kokoro-onnx==0.6.1 `
  numpy==2.5.5 pyinstaller==6.22.3
& $py production\narrate.py $work
& $py -m PyInstaller --onedir --name islands-score --paths "$work\audio" `
  --specpath $build --workpath "$build\work" --distpath "$build\out" `
  production\score.py
& "$build\out\islands-score\islands-score.exe" $work
foreach ($track in 'music','effects','voice') {
  $rate = @{music='128k';effects='96k';voice='64k'}[$track]
  $out = "$work\masters\$track.mp3"
  ffmpeg -i "$work\$track.wav" -c:a libmp3lame -b:a $rate $out
  python D:\zhone\signature-studio\finalize.py $out `
    --output "media\$track.mp3" --creator zhone
}
```

Edit [narrate.py](production/narrate.py) to change any of the 11 lines.
It synthesises a stock British English voice, `bm_george`, locally with
[Kokoro-82M][7] via [Kokoro ONNX][8]. The script was written for this film.
The voice is synthetic and does not imitate Chong. Check the measured
[caption boundaries](media/cues.json) before printing the score. An overlap
stops the synthesis. [5]

[Between Islands](production/score.py) is an original 24-bar score at 80
beats per minute. Plucked tones, sustained strings and bass share the same
clock as synthesised wind, mechanisms, relays and fault sounds. Delays wrap
at the loop boundary. Music recedes during speech. The executable prints
24 kHz wave files for music, effects and the combined mix. The page plays
three independent MP3 tracks. The recorder uses the uncompressed mix and
follows the page's pause and seek events. [2][5]

For release, run the capture command again. Pass each new JPEG or MP4
master to the same `finalize.py` with `--creator zhone` and a distinct
`--output` under `review`. Check `verified_creator`, the ending notice and
silence on the exported copy. Use fresh output paths or explicitly select
replacement when rebuilding. Keep each site file below 10 MB. [2]

## Sources

[1] [Browser checks](production/check.cjs) and [loops](production/loops.cjs).
The recorded runs used Node 24.21, Playwright 1.62.1 and Sharp 0.35.5.

[2] [Browser recording](production/capture.cjs) and
[verification](review/README.md). The creator field identifies the publisher.

[3] [Film code](film/), [image shader](film/inspect.js),
[interactive labs](js/demo.js) and [C++ renderer](production/dusk.cpp).
The existing repository provides Three.js r186 and js-yaml 4.1.1 under
[lib](../lib/). DM Sans and Newsreader came from revision `bef85bc`.
Their [font licences](assets/fonts/) accompany them.

[4] [Profile guide](PROFILE.md) and [original evidence](concepts/AUDIT.md).

[5] [Voice generation](production/narrate.py), [score](production/score.py)
and the production machine's compiler and Python package versions.

[6]: https://github.com/thewh1teagle/kokoro-onnx/releases/tag/model-files-v1.0
[7]: https://huggingface.co/hexgrad/Kokoro-82M
[8]: https://github.com/thewh1teagle/kokoro-onnx
