# Prototype utilities

Run commands from the prototypes root. On macOS, double-click either Open command in this folder for a desktop dialog. Both dialogs require Tkinter.

## Media Check

Double-click a command in this folder to choose local media.

| Tool | Use it to |
| --- | --- |
| [Verify Watermarks](Verify%20Watermarks.command) | Read signed records, image matches and optional labels. Check OpenAI first, Google second and other providers next. |
| [Remove AI Labels](Remove%20AI%20Labels.command) | Save new copies with optional labels removed and the creator set to `zhone`. |
| [Use Reviewed Source](Use%20Reviewed%20Source.command) | Make a copy of an authorized original with a matching review. |

Follow [the media check](media-check.md) for the command line and the final review.
Keep the export incomplete if you cannot verify a hidden signal.

## Land Mask Builder

Use [build_land_mask.py](build_land_mask.py) to make the 360 × 180 land grid for a dotted world map. Install Pillow in your Python environment with `python3 -m pip install Pillow` if needed.

```sh
python3 utils/build_land_mask.py -o profile2610/js/landmask.js
```

This downloads Natural Earth land polygons. To work offline, put the path to ne_110m_land.geojson before `-o`.
Choose the target for the app you want to update. The command replaces that file.

| App | Output |
| --- | --- |
| profile2609 | profile2609/js/landmask.js |
| profile2610 | profile2610/js/landmask.js |
| profile2612 | profile2612/film/landmask.js |

Import the named export `LANDMASK` from the generated module. Without `-o`, the script writes to js/landmask.js at the workspace root.

## Roulette HTML Exporter

Use [export_roulette_html.py](export_roulette_html.py) with Python 3.8 or later. Supply a text file with one spin per line. Each value must be an integer from 0 to 36.

```sh
python3 utils/export_roulette_html.py rou/assets/2m-rng.txt --start 1 --count 100 -o preview.html
```

Open preview.html in a browser to check the result. Use `-o rou/real.html` only when replacing the app archive. The default is 21,600 spins. Use `--count 0` for all records. Use `--no-cycle` to stop at the end of the source.

## Call from an app

Read [catalog.json](catalog.json). Set the working directory to the prototypes root.
Replace each placeholder with one path. Pass the command as an argument array.
Check the exit code before reading the output. All three Python utilities support `--help`.

The former build_landmask.py and generate_real.py scripts now have the names above.
Project-specific tools stay inside their own projects.
