# Profile discovery and review checks

From the repository root, inspect the inputs without editing them. [1][2]

```powershell
git ls-tree HEAD -- profile2609
git status --porcelain -uall -- profile2609
git show bef85bc:profile2612/README.md | Select-Object -Last 7
node -e @'
const yaml = require('./lib/js-yaml/js-yaml.js');
const raw = require('fs').readFileSync('profile2609/profile.yaml','utf8');
const p = yaml.load(raw);
const rows = p.work.flatMap(j => j.locations.customers);
const sites = p.work.flatMap(j => j.locations.work.map(s => s.name));
console.log(p.work.length, p.signatureValues.length, p.education.length);
console.log(p.signatureValues.flatMap(s => s.evidence).length);
console.log(rows.length, new Set(sites).size);
console.log(p.work.flatMap(j => j.highlights)
  .filter(item => typeof item !== 'string').length);
'@
```

## Observed results

At commit `4454444`, the tree for the existing profile was
`e9abc6fad9e0ca043387ac94b84456215de80b0f`. The status command printed
nothing. The parser printed the following counts on this workstation. [1]

| Output | Meaning |
| --- | --- |
| 10 4 1 | Career entries, signature values, degrees |
| 12 | Achievement statements across the four values |
| 26 4 | Customer rows including repeats, unique work locations |
| 5 | Highlights parsed as key and value pairs instead of plain text |

Chrome loaded all ten job articles, three canvases and the original portrait
at simulated sizes of 390 × 844 and 280 × 653. The page width matched each
viewport. The WebGL renderer identified an NVIDIA GeForce RTX 3060. All 14
listed application resources returned HTTP 200. Only the tab icon request
for `/favicon.ico` returned 404 during normal loading. In a separate test,
intercepting the YAML request with a 404 produced zero canvases and the
message “Could not load profile.yaml”. The old message also displayed
`[object HTMLElement]` in its instructions. No original files changed. [4]

## What to carry forward

The strongest link between the technical and leadership material is teaching.
The early entry includes programming instruction. Later entries cover software
and programme leadership, running a test site and returning to hands-on
automation. Give the bench exchange the same screen time as both quality
examples together. Keep the following facts distinct. [1][3]

| Story | Supported scope in the original YAML file |
| --- | --- |
| Identity | Penang, Malaysia. Software & Test Engineering Leader. 29–45 |
| Early work | Unix, OS/2, infrastructure, programming lectures. 670–732 |
| Automotive | Bosch and Blaupunkt software, delivery and teams. 328–520, |
| | 608–668. Continental site lead and Agile Business Owner. 265–326 |
| Measurement | Agilent software management and knowledge transfer. 552–606 |
| Intel | Media, Imaging and validation leadership. 105–118, 224–263 |
| Current work | Testing and drivers on physical chips. 173–222 |
| Innovations | Intel colour corruption and tearing, each within one |
| | quarter. 96–103, 197–202. Colour appears first in the film. [3] |
| Driver | Intel GMSL2 camera driver for a next-generation platform |
| | within five days. No prior delivery duration supplied. 88–98 |
| Automation | Intel, 85 manual cases automated and validated in product |
| | milestones within two quarters. 102–103 |
| Quality | Continental Automotive, 140+ to 5 customer-found defects |
| | within three years. Intel, 12 to 4 logged defects per week |
| | within two years. 70–72. No intermediate values supplied. |
| Development | Intel, key contributor within one year. Continental, |
| | validation engineer to global Project Manager within three |
| | years. 74–86. Two people, no names or performance labels. [3] |
| Degree | University of Technology Malaysia, 1989–1995. 738–744 |

## Data decisions and open points

- **Resolved in history.** Blaupunkt 2011 names Intel customers at line 503.
  Intel 2009 combines multiple locations with `same: true` at lines 540–541.
  The old map places a customer with this flag at the work site even without
  coordinates. The owner corrections in the previous revision say “Global
  customers · multiple locations” for both. Preserve these corrections and
  omit pins. [1][2][4]
- **Early career.** Lines 675–688 give Malaysia as both city and country.
  Use the explicit work sites in Kuala Lumpur and Wellington. Their names
  also appear under customers at lines 695–705. No customer organisations
  are identified there. Confirm whether these are customer relationships
  before describing them as such. [1]
- **Timing.** The 2022 and 2025 Intel records share December 2025. The 2017
  and 2022 jobs share January 2022. Dates have month precision only. Keep
  them as recorded. Avoid summing overlapping months or assigning an exact
  date to a result reported only for an employer. [1][2]
- **Profile link.** The existing Profile URL goes to `profile2609`. Preserve
  it as the earlier profile. [1, lines 47–54]
- **Parsing.** Unquoted colons produce five structured highlights at lines
  201–202, 463, 510 and 654. The old renderer has an object formatter.
  Use explicit strings when rewriting these highlights in first person.
  Keep the 12 achievements once each and refer to them by ID. [1][4]

## Engineering findings

| Existing evidence | Implication for the proposed film |
| --- | --- |
| `main.js:249–251` waits for YAML | Start the film independently. |
| `hero.js:145–177,211–215` integrates motion | Compute poses from time. |
| `values.js:171–230` blends past positions | Seeking must rebuild a pose. |
| `main.js:327–354` follows scroll and time | Use a separate reading clock. |
| `worldmap.js:258–308` distinguishes sites | Retain separate map keys. |
| Three renderers, pixel ratio capped at 2 [4] | Share one graphics context. |
| No audio assets in the old file list [4] | Compose separate audio tracks. |

The point cloud uses samples from the original portrait. The old portrait ring
and compass are flat vector drawings. The existing world mask records its
public-domain source in its header. It could supply land coordinates for a
globe. The shared library has Three.js revision 186 for 3D graphics and
js-yaml 4.1.1 for reading structured text. Both are tracked by Git. [4][5]

For the moving test, measure the cost of drawing two car positions, portrait
particles and glass layers. [INFERRED] These are likely hotspots on a phone.
Measure after a seek and during a full loop. For sound, test an original
score, effects and a licensed, non-imitative voice against the same clock.
Fade the score under voice cues and stop active sources on pause. [3]

The workstation already has the Microsoft C++ compiler, Python and FFmpeg
for processing sound and video. The static studies used Three.js in Chrome.
No compiler, library or executable was installed for those static studies.
See [film production](../FILM.md) for the tools and voice subsequently used
for the selected film. [6]

## What the review files establish

Run the still export from the project folder with the repository served at
`http://127.0.0.1:8612/`. Set `CHROME_PATH` to Chrome and make the Playwright
package available to Node. The comparison page itself opens offline. [5]

```powershell
node concepts/studio/export.cjs D:\zhone\analysis\profile2612\masters
```

The export reported 24 successful page-size and text-clearance checks.
Each shot used a 1170 × 1440 canvas inside the phone composition. The eight
scenes also passed 160 review-page checks across local file and HTTP modes
and ten simulated sizes. These checked page width, heading width, decoded
image dimensions and coverage of each crop. No real phone was used. Chrome
logged a shader precision warning during study rendering. The final JPEGs
were decoded and inspected. Signature Studio verified the embedded creator
`zhone` in the four review exports. No authorship inference is made from
that metadata. [5]

The studies demonstrate composition. They do not establish animation speed,
battery use, playback timing, interaction fidelity or audio quality. The
moving version of C has its own [test report](../review/README.md). [3]

## Sources

[1] [Profile YAML](../../profile2609/profile.yaml) and the commands above.
YAML is a plain-text format for structured information.

[2] `git show bef85bc:profile2612/README.md`, source notes, and
`git show bef85bc:profile2612/profile.yaml`, lines 510 and 547.

[3] Supplied creative brief, sections 2–3, 6–11, 15 and 19–23.

[4] Original [entry point](../../profile2609/js/main.js), lines 18–33,
249–285 and 327–354. See [hero](../../profile2609/js/hero.js), lines 36–39,
[values](../../profile2609/js/values.js), lines 38–41, and
[map](../../profile2609/js/worldmap.js), lines 108–111 and 275–298.
See [land mask](../../profile2609/js/landmask.js), first two lines.
The browser observations came from local Chrome via Playwright.

[5] [Studio](studio/), [models](../film/models/) and
[export script](studio/export.cjs). Original
procedural geometry, shaders and lettering. The unmodified portrait is from
[the earlier profile](../../profile2609/assets/cbc.jpg). DM Sans and
Newsreader came from `bef85bc:profile2612/assets/fonts` with the accompanying
[SIL licences](../assets/fonts/). Arial Narrow is a local display font in
the B studies. Library versions come from `lib/three/build/three.core.js:6` and
`lib/js-yaml/js-yaml.js:1`. Review images are [A](A.jpg), [B](B.jpg), [C](C.jpg)
and [the three openings](openings.jpg).

[6] Local checks on 12 December 2026. Visual Studio Installer's
`vswhere.exe -all -products * -find VC\Tools\MSVC\**\bin\Hostx64\x64\cl.exe`
found version 14.51.36231. `python -V` printed 3.14.7. `Get-Command ffmpeg`
found the existing build under `D:\zhone\ffmpeg-essentials`. The Windows
Speech and Speech_OneCore registry keys list five and fourteen voice
entries respectively, including duplicates across the two lists.
