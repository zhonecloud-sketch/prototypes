# Reviewing the Allegiance narration

[story.yaml](../attributes/story.yaml) holds the story text, names and rules.
Pause an Allegiance campaign and open **Story telling**. The default **Novel**
follows the household, court and soldiers through the campaign. **Detailed
chronicle** retains troop strengths, supply losses, treaties and campaign
reports. **Court memoir** and **Witness account** add personal observations.
**Chronicle index** links to each source event. Selecting a date condensed out
of the novel opens that event in the detailed chronicle.

**Export story** writes a UTF-8 text file named `[nation]_story.txt`. Its title
uses the realm’s starting name. The reader offers a continuation button after
each page. A finished campaign ends with **End of chronicle** in the reader and
with the heading `**End of chronicle**` in the download. A novel exported
during play can close with a short household scene. A long volume can return
to the first person who kept the family accounts. This scene disappears as
play advances. A fall or victory has its own ending.

| YAML location | What to edit |
| --- | --- |
| `story.rules.reading` | Chapter length, page size, grouping of quiet dates, pauses and breaks in the action |
| `story.rules.turningPoints` | Former capitals, cities, defensive stands, heavy losses, reversals and their priority |
| `story.rules.command` | Conditions and waiting periods for the marshal’s hearings |
| `story.rules.arcs` and `story.rules.plots` | Triggers for the opening court, the household debt and the inquiry into appointments |
| `story.rules.pacing` and `story.rules.reports` | Time between scenes, appointments, court disputes, battle reports and treaty thresholds |
| `story.rules.names` and `story.factions` | Titles, articles, short names, cultural assignments and historical name selection |
| `story.narration` | Dispatches, routes, battles, appointments, returns home, closing scenes and short phrases |
| `story.places`, `story.cast`, and `story.eras` | Place aliases, theaters, field and court names, and period details |
| `story.book.titles` and the epigraph pools | The opening title and epigraphs tied to the chapter's location |
| `story.book.courtConflicts`, `courtAftershocks` and `courtLateConflicts` | Each ruler’s first dispute and later hearings |
| `story.book.household` | A family’s response to a declaration, battle news and peace, including a truce before any fighting |
| `story.book.interludes` and `story.book.bonds` | Envoy letters and the marshal, treasury, and household arcs |
| `story.book.later` and `story.book.disasters` | Later chapters, correspondence, accessions, research, battles, and major reversals |
| `story.book.truceDeadlines` | Alternate wording for the recorded date when another declaration becomes possible |
| `story.scenes` | Event scenes, their possible outcomes, and original follow-up passages |
| `story.styles` | Court memoir and Witness account openings and marginal observations |

## Editing a scene

Every item in a `variants` list contains the paragraphs for one scene. Use the
YAML marker `>-` for a paragraph that spans several source lines. Reviewers can
cite a YAML path and its variant number, starting at 1.
Complete paragraphs, letters, and epigraphs end with sentence punctuation.
The catalog validator names the YAML path when a prose passage ends mid-sentence.

Write for the person reading the novel. Show what a character wants, what
stands in the way and what changes. A gate closing on a family can explain a
lost town. The detailed chronicle supplies the figures. Use different choices
and consequences for alternatives. Many optional scenes are used once.
Short report templates rotate as events recur. Use placeholders already
available to that type of scene. The validator checks spelling and the
renderer reports unavailable values with their YAML paths.

The novel starts each summary at the first action and names later months in
the paragraph. The first visible month sets the year in a dated chapter title.
An audience follows the dispatches for its month. A change of office or
government closes the audience, and a capture precedes the movement it allowed.
The detailed chronicle can report a dated range at its end. Its time bridges
measure from the last printed month to the first action in that range.

Keep court figures in the capital and use `{{fieldCommander}}` for actions
on the front. Treaty locations come from the engagement record. The prose uses
period place names, corrected spellings, and stable polity names. The source entry
keeps the map and simulation labels. Regional commanders rotate on succession
and after a long posting. Marshal appointment restrictions belong to the holder
who was censured. The cast records changes of office. Court scenes use the
current appointee when someone acts with the authority of that office. Faction
culture guides the names of generated rulers, envoys, courtiers and commanders.

## Adding a name or place

The 24 profiles in `story.cast.cultures` identify a culture by realm name
or original seat. A faction’s explicit `culture` takes priority. A move of
the capital preserves the court’s culture. Extend `firstNames`, `familyNames`,
`envoys`, `rulers` and optional `fieldNames`. Set `familyFirst: true` for
family names that precede given names. Use `openingCourt` for a separate
founding cast and `regnal` for previously used regnal numbers.

Use `story.places.spellings` for corrections across all periods.
`story.places.aliases` applies before `rules.names.aliasesBefore`. On a
historical start the narrator can give a generated polity a title from
`seatTitles` and a name from its capital. These are fictional names within
the campaign. The original map and event log keep their own labels. The first
visible mention of a government uses its title, even if the town appeared
earlier. `shortForms` can override its later abbreviation.

For a treaty, compare the battle outcomes, troop strengths, overall casualties,
and troops released directly with the archive. A larger army can lose more
people while successfully holding the front. The withdrawal roll covers forces
assigned to the war, including reserves when the same-month field muster
accounts for fewer men. Render a recorded zero as “none.” Use the scheduled
expiry date from the entry. If the signed term already gives that date, the
export can fold a matching expiry back into it.

## Following a plot

The original court’s marshal, creditors, artisan household and scandal have
consequences across later scenes. The double appointment moves from the leak
to the hearing and its verdict when there is time for those events to unfold.
A succession or fall can instead bring the case to the next court or the final
register. Each accession starts a dispute between named officials, with later
events carrying their choices and consequences. Longer reigns can open a second
dispute. A chapter can take its title from a court scene that actually opens it.

To change the timing of a dispute, edit its four paragraphs and optional
delays together. Each delay starts when the preceding stage actually appears.
The next eligible campaign event carries the next stage. A sparse archive
can produce a longer wait. Use zero when two actions belong to the same
encounter. In **The Barge of Copper** the crew rescues the cargo at once.
The divers have to wait for their wages.

```yaml
# Fields within one dispute in story.book.courtAftershocks
pressureAfter: 0
decisionAfter: 2
aftermathAfter: 9
```

The defaults are `pressureMonths`, `decisionMonths` and `aftermathMonths` in
`rules.pacing`. For the two opening plots in `rules.arcs`, each step names
one or more passages under `book.bonds`. The step below requires at least
12 campaign months and a battle. The optional `on` list accepts event types
and event IDs. Omitting it allows any eligible event.

```yaml
- {after: 12, on: [battle], passages: [marshalWitness]}
```

In `rules.turningPoints`, the first matching condition in `priority` wins.
The default `oddsResults: [hold, repelled]` allows a defensive stand on
either side. The winning defenders must face more than five times their
number, and at least 20 years must pass between these scenes. Set
`oddsAbove` and `oddsIntervalYears` to change those limits. The other
possible results are `capture` and `defeat`. Heavy losses have a separate
threshold and interval. These choices affect narration only.

## Checking edits

From the `attk2` directory, replay the archived events with the current YAML.
The replay tool writes to standard output. Choose fresh filenames to keep
earlier drafts. Use `--style chronicle`, `--style court` or `--style witness`
for another edition. The optional `--through YYYY-MM` includes that month.

```sh
node tools/render-story.mjs --through 1280-07 > July_1280.txt
node tools/check-story.mjs --allow-open July_1280.txt
node tools/render-story.mjs > Complete_novel.txt
node tools/check-story.mjs Complete_novel.txt
```

Rebuild for direct-file launches and run the tests. A launch served over
HTTP reads the YAML on reload.

```sh
node assets/build-offline.mjs
node --test tests/*.test.mjs
```

The story regression suite renders the recorded Byzantine campaign from 1000 CE
to the fall at Amman in May 1729 CE. The fixture stores the original event archive,
including the campaign seed and event IDs. It came from the Earth historical
start, conquest, seed `first-age`, with the Byzantine Empire selected and random
spawns suppressed. Keep that archive as evidence for the review. Add a second
fixture if a different campaign exposes a new defect. The suite also runs on
pushes and pull requests that change ATTK2.

The direct-file UI test follows every page in all four narration styles and
compares the displayed passages with the generated text. It also checks that
the download contains every byte through the last entry.

The checker reports the chapter, date, and line for each kind of finding. It
looks for duplicate paragraphs, repeated sentences of five or more words,
twelve-word excerpts, name and number substitutions, and closely edited
sentences. It also checks chapter order, dates, unmatched parentheses, and that
the final prose is complete before the closing marker. Use
`--all` for all examples or `--allow-open` for an export made during play. A
clean check returns exit code 0, findings return 1, and usage or file errors
return 2. Judgment about substantially rephrased scenes and recurring themes
still requires reading the story.
