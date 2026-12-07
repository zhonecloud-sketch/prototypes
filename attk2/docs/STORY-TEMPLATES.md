# Reviewing the Allegiance narration

[story.yaml](../attributes/story.yaml) is the editable catalogue. The game
fills its templates with the chosen realm's campaign events when you open
**Story telling**. The rendered book stays in browser memory for that
campaign. Every scene keeps the original chronicle entry so a reviewer can
check the fiction against the event.

| YAML location | Review here |
| --- | --- |
| `story.eras` | Year boundaries, public spaces, soldiers, routes, and sensory details |
| `story.cast` | The names used for the fictional record keeper and envoy |
| `story.scenes` | Novel scenes, organized by event or shared event family |
| `story.scenes.battle` | Four outcomes, casualty wording, and combinations of openings, clashes, and endings for recurring battles |
| `story.scenes.war-ended` | Reasons for ending the war, each ruler's motives, and the consequences |
| `story.scenes.world-event.effects` | Prose for effects such as epidemics, succession, and research |
| `story.scenes.recurring` and `story.scenes.continuity` | Repeated reports and story threads that cross event boundaries |
| `story.styles` | The Court memoir’s political judgments and the Witness account’s street-level recollections |

## Editing a scene

Each item under a `variants` list is one scene. Its strings are the
paragraphs, in reading order. The YAML marker `>-` lets you wrap one long
paragraph across several source lines. Reviewers can cite the YAML path and
the variant number, starting at 1. For example, locate the second battle
scene at `story.scenes.battle.variants[2]`.

Founding, war, battle, revolt, truces, a realm's fall, and victory can
take three paragraphs to move through the setting, the decision or clash,
and its human cost. Smaller changes can finish in a paragraph. Recurring
battles draw their own scenes from `story.scenes.battle.recurring`.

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
