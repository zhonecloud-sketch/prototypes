# ATTK2 story regressions

When changing Allegiance narration, manuscript export, or the campaign events
that feed it, add or update the relevant case in
`tests/story-regression.test.mjs`. Reproduce the defect there before changing
the generator when possible. Keep the reviewed archive as the source for its
historical regression cases.

Before finishing such a change, rebuild the direct-file bundle and run
`node --test tests/*.test.mjs` from this directory. The story suite runs
`tools/check-story.mjs` against all three narration styles from founding through
demise. If a manuscript file was regenerated, also run
`node tools/check-story.mjs Byzantine_Empire_story.txt` against that file.
