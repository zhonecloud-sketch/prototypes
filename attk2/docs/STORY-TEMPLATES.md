# Reviewing the Allegiance narration

[story.yaml](../attributes/story.yaml) holds the editable prose. Pause an
Allegiance campaign and open **Story telling** to read it. **Chronicle index**
links to every source event, even when the export condenses several engagements
into one passage. The Court memoir and Witness account use the same events and
add their own observations when a fresh one is available.

**Export story** writes a UTF-8 text file named `[nation]_story.txt`. Its title
uses the realm’s starting name. The reader offers a continuation button after
each page. A finished campaign ends with **End of chronicle** in the reader and
with the heading `**End of chronicle**` in the download. Exports taken during
play can end at the current month.

| YAML location | What to edit |
| --- | --- |
| `story.places`, `story.cast`, and `story.eras` | Place aliases, theaters, field and court names, and period details |
| `story.book.titles` and the epigraph pools | The opening title and epigraphs tied to the chapter's location |
| `story.book.courtConflicts` and `story.book.courtAftershocks` | New rulers' disputes and later court stories with an opening, challenge, ruling, and consequence |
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

The generator spends each optional passage once across the whole book. Each
chapter opens with an epigraph. Letters, battle scenes, and research scenes are
spaced by elapsed campaign time. Capital losses and sustained supply disasters use their own
passages. Accessions show the appointment of the marshal. Write alternatives
around different choices and consequences. The four front-shift vignettes
describe four distinct situations and each can occur once.

The export groups routine engagements and strings of captures on the same front
into dated summaries. A separately narrated battle, move, or supply loss can
close the batch for that war or post. The capture goes before any published
redeployment it enabled. Changes of theater name both theaters and simultaneous
moves name their respective opponents. Time bridges measure from the last
printed month to the first action a report covers. Supply disasters itemize
recorded monthly losses. The reader’s index keeps the individual events.

Keep court figures in the capital and use `{{fieldCommander}}` for actions
on the front. Treaty locations come from the engagement record. The prose uses
period place names, corrected spellings, and stable polity names. The source entry
keeps the map and simulation labels. Regional commanders rotate on succession
and after a long posting. Marshal appointment restrictions belong to the holder
who was censured. The cast records changes of office. Court scenes use the
current appointee when someone acts with the authority of that office. Faction
culture guides the names of generated rulers and envoys where configured.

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

## Checking edits

From the `attk2` directory, rebuild the direct-file bundle and run the tests.
A launch served over HTTP reads the YAML directly.

```sh
node assets/build-offline.mjs
node --test tests/*.test.mjs
node tools/check-story.mjs Byzantine_Empire_story.txt
```

The story regression suite renders the recorded Byzantine campaign from 1000 CE
to the fall at Amman in May 1729 CE. The fixture stores the original event archive,
including the campaign seed and event IDs. It came from the Earth historical
start, conquest, seed `first-age`, with the Byzantine Empire selected and random
spawns suppressed. Keep that archive as evidence for the review. Add a second
fixture if a different campaign exposes a new defect. The suite also runs on
pushes and pull requests that change ATTK2.

The direct-file UI test follows every page in all three narration styles and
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
