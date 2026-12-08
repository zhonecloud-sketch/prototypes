# Reviewing the Allegiance narration

[story.yaml](../attributes/story.yaml) is the editable catalogue. The game
fills its templates with the chosen realm's campaign events when you open
**Story telling**. The rendered book stays in browser memory for that
campaign. Every scene keeps the original chronicle entry so a reviewer can
check the fiction against the event.

Use **Export story** to download the full book in the selected narration
style as a UTF-8 text file named `[nation]_story.txt`. The export includes
chapters, dates, epigraphs, interludes, and reign epitaphs. It uses the
nation's starting name for the filename and uppercase title. The filename
uses underscores between words. Headings use literal double asterisks.
The text preserves dialogue, punctuation, diacritics, and number grouping.
Every chapter is written to the download. A campaign that reaches victory
or its final fall ends with the literal heading `**End of chronicle**`.
An abbreviated preview may show only the opening of a long campaign.

| YAML location | Review here |
| --- | --- |
| `story.factions` and `story.places` | Article flags, prose-only geographic aliases, and settings for different fronts |
| `story.eras` | Year boundaries, gathering places, diplomatic venues, sensory details, chapter epigraphs, and family trades |
| `story.cast` | Name pools for the fictional keeper, envoy, marshal, chancellor, rival, and foreign envoy |
| `story.book.titles` | Chapter titles for founding, accession, era shifts, war provocations, truces, and decade changes |
| `story.scenes.war-declared.rulerMoods` and `story.book.epitaph` | Court dialogue by temperament and the two accounts of a reign at succession |
| `story.book.interludes` and `story.book.bonds` | Letters from opposing courts, the marshal’s friendship, and the recurring artisan family |
| `story.book.weather`, `story.book.terrain`, and `story.book.montage` | Season and geography cues and shorter scenes for routine battles, civil changes, refusals, and unrest |
| `story.scenes` | Novel scenes, organized by event or shared event family |
| `story.scenes.battle` | Four outcomes, casualty wording, and combinations of openings, clashes, and endings for recurring battles |
| `story.scenes.war-ended` | Reasons for ending the war, each ruler's motives, and the consequences |
| `story.scenes.world-event.effects` | Three scene variants per effect, including epidemics, court scandals, and advances in research |
| `story.scenes.recurring` and `story.scenes.continuity` | Repeated reports and story threads that cross event boundaries |
| `story.styles.subjects` | Rotating Court and Witness reflections for each subject |

## Editing a scene

Each item under a `variants` list is one scene. Its strings are the
paragraphs, in reading order. The YAML marker `>-` lets you wrap one long
paragraph across several source lines. Reviewers can cite the YAML path and
the variant number, starting at 1. For example, locate the second battle
scene at `story.scenes.battle.variants[2]`.

Founding, war, battle, revolt, truces, a realm's fall, and victory can
take three paragraphs to move through the setting, the decision or clash,
and its human cost. The first battle in a war, heavy losses, the capture
of a capital, and the payoff of an ongoing plot get a full scene.
Routine battles and repeated civil updates can take one paragraph. Each
still has its own date, chronicle entry, and index link. Each war opening
must include `{{provocation}}`, `{{declaration}}`, and `{{reflection}}`.

World effects and opponent falls use lists of scenes. Each scene is a
list of paragraphs. Succession combines rotating paragraphs for the
death, the new ruler's first difficulty, and the handover. A phrase pool
such as `battle.aftermath.win` or `diplomacy.pressure.refusal` is a list of
alternate wordings for one slot. Write each wording to carry the same
underlying facts so it can fit the surrounding scenes.

The engine keeps its place across unrelated entries. Battle vignettes and
truce callbacks wait between uses. When no passage is ready, a battle keeps
its outcome and casualty line, along with its date and source. Long streaks
of other events can add a qualitative sign of repetition. Known world
effects retain their subject-specific prose. Consecutive diplomatic refusals
and routine unrest can use a shorter scene. The outcome of a decisive revolt
uses the full scene, and changes of control or continuing plot beats can
keep later scenes in full.

The city, court, and army can disagree about what an event meant. War
openings use different provocations for outgoing and incoming
declarations. A ruler starts with one temperament. Repeated defeat can
make them suspicious, and suppressing a revolt can make them ruthless.
Battle and revolt endings respond to the actual outcome.

Placeholders such as `{{ruler}}`, `{{realm}}`, `{{keeper}}`, and
`{{era.room}}` carry names and settings into the prose. Some are local to a
scene, such as `{{outcome}}` in a battle and `{{decision}}`,
`{{reasons}}`, and `{{aftermath}}` in a truce. The surrounding
`phrases`, `decisions`, and `outcomes` mappings supply those fragments.
Use the placeholders shown in the relevant group when writing new variants.

For a truce review, read the decision, both motives, and the aftermath
alongside the chronicle entry. Check that the wording matches the cause
of the ending, who made the offer if one was made, what happened to the
front, and the actual cooldown. For a battle review, check the attacker
and defender perspectives, whether the province changed owners, and how
zero and nonzero casualty counts are expressed.
Withdrawals use the `breathingSpace` phrase. Negotiated and agreed truces
use `duration`.

Each truce snapshot records ground still held from the war for each side.
The narration weighs that ground against casualties and allows the two
measures to disagree. An uprising or another war can give a ruler more
immediate reasons to stop. The older battle tally helps describe inconclusive
fronts when material outcomes are close.

## Following a plot

Named court figures are assigned by campaign seed and reign. Each
foreign delegation has a named envoy within that reign. After a fictional
dismissal, later scenes refer to the replacement marshal.

The continuation paragraphs follow recorded events. A defeat can lead to
a censure that is decided two battles later. A supply guarantee becomes
a dispute when that war ends. The loss of a province can resurface at a
revolt or when the realm makes peace with the same opponent. A truce
expiration can return in a subsequent declaration between the two sides.
Scandals can follow the court into the next crisis or the next reign.
If the campaign ends before a matching event, the thread stays open.

After a replacement marshal has been in office a year, later wars can bring
the court's command dispute back into view. A victory for the marshal at court
can lead to a second dispute over a public wage guarantee. One supply contract
arc per chronicle can turn into a dispute over duplicate guarantees across
several years. The household introduced at the start can bring a claim and
return after its resolution.

Location aliases apply to pre-1850 prose. They use geographic descriptions
for the modern map's composite labels and keep the original name in the
source chronicle. Foreign envoys take their bynames from the courts that sent
them. For geographic reference, see the [UN account of the Golan zone](https://peacekeeping.un.org/en/node/128358), the [Rioni valley](https://georgia.travel/regions/racha-lechkhumi), and [western Georgia](https://szs.gov.ge/eng/static/39).

Bridge paragraphs appear at a succession, a new war, an era change, or a
gap of at least two years between entries. The reader opens a chapter at
founding, succession, an era or decade change, a declaration of war, or
the end of a war. Longer chapters continue in parts. The epigraph appears
at the start of the chapter. A private letter appears at the declaration
of each war, with special wording when an oath breaks. At succession,
the official epitaph and the nickname heard in public close out the reign.

Political conversations, fictional cast members, and their private actions
are part of the novel. Weather is imagined from the recorded month and
latitude. Shoreline and sea-crossing cues come from the map. Use **Cast**
to find each character’s role and recorded story fate and **Chronicle index**
to jump to any source event for the realm.

[story.mjs](../assets/story.mjs) matches events to template groups and
fills their placeholders from campaign snapshots. [events.yaml](../attributes/events.yaml)
defines the simulation's random and historical world events. It supplies
facts and titles that the story can use.

## Checking edits

When the game is served over HTTP, reload it to read the edited YAML.
For a direct-file launch, regenerate the bundle from the project directory.

```sh
node assets/build-offline.mjs
node --test tests/*.test.mjs
```

The build checks the catalogue's structure, required text, and placeholder
names. Error messages include the part of `story.yaml` to inspect.
