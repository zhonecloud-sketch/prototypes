# The Engineering Notebook

## Preview

Run these commands in PowerShell with Python installed.

```powershell
Set-Location -LiteralPath 'C:\automation\prototypes\profile2612'
python -m http.server 8612 --bind 127.0.0.1
```

Open [the local preview](http://127.0.0.1:8612/). If it is already running,
use that link directly. To use another port, change the number in both places.

## Expected result

The portrait and three-line opening appear first. The navigation leads to six
chapters. Open a career row to read the role and see its locations. In the
video comparison, choose a fault and drag the split or use the slider with
the arrow keys. The scene is an illustration. [1][2]

## How the page works

The local server lets the browser load JavaScript modules and read
`profile.yaml` over HTTP. The page reads that file on each load. Its scripts,
fonts, portrait and drawings are local. The earlier profile is an outbound
link only. [1][3]

## Edit and check the content

Open [profile.yaml](profile.yaml), edit the relevant entry, save as UTF-8
and refresh the browser. Use spaces for indentation and quote dates. [1][4]

| To change | Edit in the YAML file |
| --- | --- |
| Name, role, portrait, base and contacts | `basics` [3] |
| Opening lines and summary | `intro` [3] |
| Numbers, durations and examples | `achievements` [4] |
| Chapter copy, navigation and order of results | `impact` to `contact` [4] |
| Comparison labels and explanations | `practice.demo.modes` [4] |
| Roles, skills and places | `work` [5] |
| Degree, institution and years | `education` [5] |

- Keep the first entry in `basics.profiles` for the main social button.
  Use HTTPS links. The contact chapter lists every profile. [1][3]
- Change a result once. For example, `achievements.tearing.label` supplies
  both the practice heading and the link in the current role. Keep its key
  in `practice.results` and the role’s `results`. For a new result, copy a
  similar record, give it a unique key and add that key to its chapter. [4]
- Use `from` and `to` for changes, `count` for totals and `within` for an
  upper time limit. Keep qualifications in `detail`. [1][4]
- Keep roles newest first. Copy a similar entry, assign a unique `id`, and
  use `"YYYY-MM"` or `"YYYY"`. For an ongoing role, use `current: true` and
  `end: null`. Put technologies in `attributes`. [5]
- Keep actual work sites under `locations.work` and customer locations under
  `locations.customers`. The page prints each `name`. Only add `lat` and
  `lon` for known coordinates. Missing coordinates leave the text visible
  without placing a pin. [2][5]

If the page shows a loading error, check the reported line, indentation,
dates and achievement keys, then select **Try again**. Stop a local server
you started with Ctrl+C. For static hosting, keep `index.html`, `style.css`,
`profile.yaml`, `js/` and `assets/` together. [1]

### Source notes

The two corrected roles use global customers with unspecified locations.
The early career record groups several activities. Its legacy `location.city`
contains a country, so the page uses the two explicit work sites. The source
gives durations for several Intel results without calendar dates. These
remain employer-level results. [5][6]

[1] `index.html`, `js/main.js` (intro, metric, contact, validate and main).

[2] `js/figures.js` (drawMap and wireComparison), `assets/bridge.svg` and
`style.css` (comparison layers and reduced motion).

[3] `profile.yaml`, lines 7–34. Font and parser licences are in `assets/`
and `assets/fonts/`.

[4] `profile.yaml`, lines 38–173, and `js/main.js` (story and role).

[5] `profile.yaml`, lines 176–746, and `js/main.js` (dates and geography).

[6] Original `profile2609/profile.yaml`, lines 60–118, 477–544 and 670–732.
The owner corrected the 2011 and 2009 customer entries on 12 December 2026.
