# Reviewing the Allegiance narration

[story.yaml](../attributes/story.yaml) holds the editable prose. Pause an
Allegiance campaign and open **Story telling** to read it. **Chronicle index**
links to every source event, even when the export condenses several engagements
into one passage. The Court memoir and Witness account use the same events and
add their own observations when a fresh one is available.

**Export story** writes a UTF-8 text file named `[nation]_story.txt`. Its title
uses the realm’s starting name. A finished campaign ends with the literal
heading `**End of chronicle**`. Exports taken during play may end at the current
month. A file preview can show an excerpt of a much longer export.

| YAML location | What to edit |
| --- | --- |
| `story.places`, `story.cast`, and `story.eras` | Place aliases, theaters, field and court names, and period details |
| `story.book.titles` and the epigraph pools | Chapter headings and epigraphs tied to the relevant front |
| `story.book.interludes` and `story.book.bonds` | Envoy letters and the marshal, treasury, and household arcs |
| `story.book.truceDeadlines` | Alternate wording for the recorded date when another declaration becomes possible |
| `story.scenes` | Event scenes, their possible outcomes, and original follow-up passages |
| `story.styles` | Court memoir and Witness account openings and marginal observations |

## Editing a scene

Every item in a `variants` list contains the paragraphs for one scene. Use the
YAML marker `>-` for a paragraph that spans several source lines. Reviewers can
cite a YAML path and its variant number, starting at 1.

The generator spends each optional passage once across the whole book. When a
pool runs out, recurring events still contribute their outcome, location, and
other pertinent facts. Write new alternatives around different consequences and
choices. The four front-shift scenes describe different situations, so changing
a name in one of them would still repeat the scene. Once the available private
letters run out, the book continues with the declaration and other recorded
facts. Extend the pool with original letters when there is a new viewpoint to
add.

The export groups routine engagements on the same front into dated summaries.
A series of unsuccessful assaults can appear with its treaty and total losses.
Supply losses at the same post can share a dated passage. Every individual
engagement and supply loss is still available from the reader’s index.

Keep court figures in the capital and use `{{fieldCommander}}` for actions
on the front. A place mentioned by a treaty should come from the engagement
record. Pre-1850 aliases and the geography of a theater apply to the prose.
The game’s province name remains visible in the chronicle entry. A province
represents an area on the map, so its boundary alone gives little information
about the weather or landscape at a specific town.

For a treaty, compare the battle outcomes, troop strengths, overall casualties,
and troops released directly with the archive. A larger army can lose more
people while successfully holding the front. The counts of troops released
cover the forces assigned to that front. Keep an explicit zero when the archive
has one. Use the scheduled expiry date from the entry. If the signed term
already gives that date, the export can fold a matching expiry back into it.

## Following a plot

The original court’s marshal, creditors, artisan household and scandal have
consequences across later scenes. The double appointment moves from the leak
to the hearing and its verdict when there is time for those events to unfold.
A succession or fall can instead bring the case to the next court or the final
register. Later reigns draw on the recorded turnover at home and abroad.

## Checking edits

From the `attk2` directory, rebuild the direct-file bundle and run the tests.
A launch served over HTTP reads the YAML directly.

```sh
node assets/build-offline.mjs
node --test tests/*.test.mjs
node tools/check-story.mjs Byzantine_Empire_story.txt
```

The checker reports the chapter, date, and line for each kind of finding. It
looks for duplicate paragraphs, repeated sentences of five or more words,
twelve-word excerpts, name and number substitutions, and closely edited
sentences. It also checks the chapter sequence, dates, and closing marker. Use
`--all` for all examples or `--allow-open` for an export made during play. A
clean check returns exit code 0, findings return 1, and usage or file errors
return 2. Judgment about substantially rephrased scenes and recurring themes
still requires reading the story.
