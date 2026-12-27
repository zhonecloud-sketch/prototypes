# Maintaining Chong's professional records

Edit [profile.yaml](profile.yaml), save as UTF-8 and reload the
[local page](http://127.0.0.1:8612/profile2612/). Open **Full profile**
from the menu, then **Profile index**. For a quick check from this folder,
run the following command. [1][2]

```powershell
node -e @'
const fs = require('node:fs');
const y = require('../lib/js-yaml/js-yaml.js');
const p = y.load(fs.readFileSync('profile.yaml','utf8'));
console.log(p.basics.name, p.work.length, p.education.length);
for (const row of [...p.signatureValues, ...p.work]) {
  for (const key of row.results || []) {
    if (!Object.hasOwn(p.achievements, key)) throw Error(key);
  }
}
console.log(Object.keys(p.achievements).length);
'@
```

## Expected result

The current file prints `Chong Boo Chean 10 1` and `12`. Those are the name,
job count, degree count and achievement count. An unknown result ID stops
the check. The reader should show the saved change. The opening titles,
shot timing, speech and captions stay as authored in the film. [1][2][3]

## Where each change belongs

YAML is a plain text format. Indent with spaces. Keep dates in quotes,
using the available precision. Use `>-` above paragraphs containing
punctuation. Keep the indentation of neighbouring records. [1]

| Key | What to edit [1][2] |
| --- | --- |
| `meta.lastUpdated` | Date of the last profile revision. |
| `basics` | Identity, portrait, introduction, contact and links. |
| `signatureValues` | Four themes with lists of achievement IDs. |
| `achievements` | One record per result. Use `related` to link others. |
| `work` | Roles with dates, story, attributes, places and result IDs. |
| `education` | Institution, subject, qualification and dates. |

Keep IDs stable. For example, change the description of colour corruption
under `achievements.colour.story`. The theme, job and lab open that same
record. The two labs also use `inspect` for their viewing instructions.
Keep employer-wide results under their theme when the source gives no
specific role. Add a role's `results` reference only with supporting
evidence. Use `current: true` and `end: null` for the current post. [1][2]

The reader lists `locations.work` and `locations.customers` separately.
Names are the display strings. Coordinates, industry, location metadata
and tags remain in the file for reference. The film has its own map.
Leave unresolved entries in `locations.unconfirmed` until verified. [1][3]

## Items for the owner

- Confirm whether Kuala Lumpur and Wellington in the 1995–2005 record
  represent customer relationships as well as work sites. Both are shown
  as work sites only. The former city field contained the country name.
- The Intel handovers share January 2022 and December 2025 respectively
  between consecutive roles. The recorded months are preserved. Exact days
  would be needed to calculate a duration without double counting.
- The Blaupunkt 2011 and Intel 2009 customer entries already have an owner
  correction in the earlier repository history. Both use “Global customers
  · multiple locations” without a map pin. The earlier profile link still
  opens the previous edition. [4]

After a factual change, check any corresponding claims in the
[film guide](FILM.md). A profile edit never rewrites the recording. [3]

[1] [Professional data](profile.yaml) and the parser command above.

[2] [Reader](js/reader.js) and [lab controls](js/demo.js).

[3] [Scene links](js/player.js), [titles](film/edit.js) and
[worlds](film/worlds.js).

[4] [Source audit and line references](concepts/AUDIT.md), including the
two customer corrections in `git show bef85bc:profile2612/README.md`.
