# Charbuilder

Open [Charbuilder](https://charbuilder.zhonecloud.chatgpt.site/) on a phone or
desktop. Select **Sprout**, keep its four views and labelled outlines, then
choose **Build 3D model**. To use a private local builder on Windows, run this
from the repository root in PowerShell. [1]

```powershell
& '.\charbuilder\Open Charbuilder.cmd'
```

## Expected result

The local launcher checks five model files and opens the studio at
`http://127.0.0.1:8765/charbuilder/?local=1`. Keep the window open. Press
Ctrl+C to stop it. A sample appears first. Building Sprout at 100% depth should
produce 14 scored parts. Scores may vary with the engine and platform. [1][2]

## How builds work

| Mode | Processing and requirements | Source |
| --- | --- | --- |
| Hosted | The Site queues jobs on GitHub Actions and returns a GLB. | [3] |
| Windows | Use uv, Node.js 24 with npm, curl and x64 MSVC. | [1] |
| macOS | Use Python 3.12, Node.js 24, curl and a C++17 compiler. | [3][4] |

GLB is the binary form of glTF, a 3D scene format. Each part has its own
mesh and material. Use **Parts** to edit it. The eye button controls export
visibility. **Isolate** only affects the preview. History in this browser
retains the original builds and images. Download edits before switching. [2]

On Windows, install the **Desktop development with C++** workload in Visual
Studio Build Tools. The first launch uses uv to create a Python 3.14 virtual
environment, installs the dependencies and compiles the projection library.
If port 8765 is occupied, close the previous local server or run
`charbuilder\.venv\Scripts\python.exe charbuilder\tools\local.py --open`
after setup. A different port has separate browser history. [1][2]

## Build from three drawings

Select `name_front.png`, `name_back.png` and `name_side.png` together in any
order. Start at **100% depth**. Check the labels before building. They denote
camera positions. A profile facing right uses **Left**, the default for a
file called `side` or `profile`. A profile facing left uses **Right**. Use the
dropdown under a thumbnail to change its direction. [2]

Use the same standing pose and include the feet. With matching front, rear
and profile drawings, the engine can fit separate cross sections for the
torso, arms and feet. It uses the profile to estimate facial depth. This path
needs detectable faces, arms and feet. Other sets use the general outline
solver. The unseen side is estimated. [4][6]

On a tall, plain sheet the engine can separate thin horizontal rules and
detached captions from a dominant figure. It aligns the subject heights and
corrects small rear scale differences using the area of the front outline.
The rear camera can also shift by up to eight grid pixels and rotate by up
to two degrees. The GLB records that camera when it improves alignment.
Arm and garment textures use separate samples to avoid repeating a hand
on the fabric behind it.
Check **Overlay** for each view. If a caption touches the character, export
clean images of the same pose and rebuild. [4][6]

## Inspect the fit

Open **Overlay** and choose **Review facial features** after a build with
detected face parts. Step through each close-up with **Prev** and **Next**.
White shows the target, green the result and **Before** the starting outline
in orange. **Full view** returns to the entire model. [2]

Each part must reach 95% overlap in every measured direction. The score is
the shared pixel area divided by the combined area, also called intersection
over union. Selecting a failing part opens its weakest direction in Overlay.
Check the trace, view directions and depth before rebuilding. A high score
cannot verify an undetected feature or unseen depth. [2][4]

For a fitted standing figure the engine measures facial features on a finer
grid sampled from the front image. The `grid` entry in the GLB fit record
gives its origin and scale. This reduces rounding error on small features.
The amount of visible detail still depends on the source image. [6]

## Local checks

On Windows after setup, run the following from the repository root. [5]

```powershell
Set-Location charbuilder\engine
..\.venv\Scripts\python.exe -m unittest -v test_build
```

On macOS, run these commands from the repository root to set up the same
engines, check them and open the local studio. [1][3][4]

```sh
cd charbuilder
python3.12 -m venv .venv
.venv/bin/python -m pip install --only-binary=:all: -r engine/requirements.txt
npm ci --prefix engine --ignore-scripts --no-fund --no-audit
.venv/bin/python engine/models.py
(cd engine && ../.venv/bin/python -m unittest -v test_build)
ENGINE="$PWD/engine" .venv/bin/python tools/local.py --port 8765 --open
```

Expect ten tests ending in `OK`. They check both builders, file structure,
thin strokes, facial details, printed sheets, texture alignment, a standing
figure and a deliberately mismatched view. The separate
Mac portrait review launcher needs the private study files and the original
Sites environment. Neither is needed for the normal studio. [1][5]

[1] `Open Charbuilder.cmd`, `engine/raster.cmd`, `engine/models.py`,
`tools/local.py` and `Open Portrait Review.command`.

[2] `app.js`, `viewer.js`, `inspector.js`, `storage.js`, `engine/glb.py` and
`engine/guides.json`.

[3] `../.github/workflows/charbuilder.yml` and `engine/runner.py`.

[4] `engine/assembly.py`, `engine/projection.py` and `engine/segments.py`.

[5] `engine/test_build.py`.

[6] `engine/reference.py`, `engine/figure.py`, `engine/geometry.py` and
`engine/build.py`.
