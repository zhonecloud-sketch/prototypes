# Land dominance in Crown & Cartography

[Explore the results and replay the worlds](https://zhonecloud-sketch.github.io/prototypes/studies/attk2-land-dominance/) · [Watch an AI race](https://zhonecloud-sketch.github.io/prototypes/attk2/?watch=dominance) · [Download the spectator results](./campaigns.csv)

**Preliminary results.** These tables use the first 235 of 256 paired worlds and the first 107 of 128 complete autoplay sets. The remaining games are in progress.

## How often do the founding courts win?

All 117 starting courts play independently on historical Earth from January 1000 CE. The first to hold **20% of playable land area** wins. We replayed each world once with [the Byzantine-only strategy](https://github.com/zhonecloud-sketch/prototypes/tree/a1b618a3e52f21c41df93d0972201214c026b6b5/attk2) and once with [the strategy shared by every court](https://github.com/zhonecloud-sketch/prototypes/tree/403d8e7f85cc93817c7b136e1b1ed4471b62348e/attk2).

**Spectator wins by January 2000** with 95% Wilson intervals in parentheses. Each percentage uses every start in its column. “Open” means that the court was still in contention at the cutoff.

| Founding court | Before | After | Change in percentage points |
| --- | ---: | ---: | ---: |
| Byzantine Empire | 188/235 · 80.00% (74.42%–84.61%) | 1/235 · 0.43% (0.08%–2.37%) | −79.57 |
| Song Dynasty | 1/235 · 0.43% (0.08%–2.37%) | 1/235 · 0.43% (0.08%–2.37%) | 0.00 |

| Court | Won in both | Only before | Only after | Open before | Open after |
| --- | ---: | ---: | ---: | ---: | ---: |
| Byzantine Empire | 1 | 187 | 0 | 0 | 0 |
| Song Dynasty | 0 | 1 | 1 | 5 | 0 |

Byzantium lost most of its advantage once its rivals used the same land strategy. Song victories were rare. A result based on one win does not give a precise probability. The seed where Song won before the change differed from the one where it won afterwards.

**Watch the new opponents in action.** [World 181](https://zhonecloud-sketch.github.io/prototypes/attk2/?watch=dominance&seed=398dae8adff20471) ends in February 1297 when the Byzantine Empire reaches 20.0049%. [World 43](https://zhonecloud-sketch.github.io/prototypes/attk2/?watch=dominance&seed=dcb76c640a688598) ends in June 1068 with Song at 20.15%. Both games start live from January 1000.

These numbers describe this starting map, objective, versions and seed sample. Changing the opening, area target or player orders can change the odds.

## What counts as a Song victory?

We follow the original court by ID through every succession and move. The [historical naming correction](https://github.com/zhonecloud-sketch/prototypes/tree/3a9f66c348167c6b3f8552d05bf54d369c46964e/attk2) keeps a surviving realm’s name when its written records end. If Song loses Bianjing and governs from the south, historians call the new period **Southern Song**. It still counts as the same court. Western and Eastern Zhou use the same principle for the move from Haojing to Luoyi. A successful revolt creates a separate state with its own ID.

[World 223](https://zhonecloud-sketch.github.io/prototypes/studies/attk2-land-dominance/?world=223#ledger) is a useful example. With the earlier strategy, Song won in December 1962 with 20.0654% of land. The old name generator called it “Belsaar” when the catalogue ran out in 1279. After the correction, the same court won as **Song Dynasty** on the same date with the same land share. With the shared strategy the Wari Empire won that world in November 1132.

## Ingredients of the strategy

The [court strategy](../../attk2/assets/strategy.mjs) selects the policy by victory condition. It applies to historical courts, generated realms and breakaways. The previous release reserved the specialised land decisions for the founding Byzantine court. The [Dynamic player controller](../../attk2/optimiser/dynamic.mjs) and independent AI now share the following decisions in Land dominance.

| Decision | What the court considers |
| --- | --- |
| Settle | `dominanceRoute` looks up to 12 claims ahead, considers contested land and the next opening, and takes an immediate winning claim first. The court replans after each step. |
| Choose a crossing | `dominanceFront` screens legal neighbours for a possible win. It checks up to six viable deployments using the army that can reach the actual crossing, travel time, the enemy’s likely defence, the next advance and access to neutral land. An attack on the strongest rival gets extra weight once that rival holds over 70% of the target. |
| Keep expanding | First place earns no automatic win. If a claim route is available, a court prioritises settlement. When boxed in, it can open a front even while leading. |
| Protect existing fronts | `canAddFront` requires at least 65% army readiness and 75% funding coverage for a parallel attack, with no defensive war. The normal AI rules still bar new fronts during a revolt and cap voluntary wars at one, two or three according to the ruler. |
| Seek peace | `dominancePeace` prioritises a threatened capital or active defence. It can retain a quiet front through a fragile succession, withdraw from a critical revolt or stalled attack, or preserve a contested advance worth at least half the remaining gap. |
| Research | Both already used the same research choice for this objective. It weighs neighbours’ military technology, threats, population capacity, revenue and upkeep. |

**How independent rulers differ.** Applying the most aggressive player orders to every neighbour at once created repeated, expensive wars in development games. The shared AI retains ruler temperament and adds the following checks.

- For an ordinary attack, estimated battle odds must reach `0.63 − 0.28 × (warmongering / 100)`. The threshold drops by 0.14 once any court reaches 90% of the target. An immediately winning crossing gets priority regardless of these odds.
- A court recovers when readiness is below 55%, coverage is below 65%, or low happiness coincides with falling stability near revolt. Readiness compares troops with capacity. Coverage compares treasury plus 18 months of projected net income with 18 months of wartime upkeep at capacity. A court near revolt has happiness below 50, happiness plus the ruler’s people rating below 100, and stability below 150.
- After rejecting its options a ruler waits 3–12 months to repeat a full review, depending on temperament. It still checks for a winning crossing during recovery or a delay. A close race cancels the delay. Legal restrictions, truces and existing defensive commitments still apply.

In the [simulation](../../attk2/assets/simulation.mjs), starting resources, combat odds, settlement rules and the victory threshold stay the same. The [military planner](../../attk2/assets/military.mjs) caches only the geography of potential supply cuts. Transfers invalidate the region and troop counts and populations are read fresh. Time limit and Total conquest keep their own policies.

## How the games were measured

1. Use the decimal world number starting at 1. The seed is the first 16 lowercase hexadecimal digits of SHA-256 of the UTF-8 string `attk2-land-dominance-v1/` followed by the world number. The planned sample comprises two blocks of 128 starts. The separate optimiser examples do not enter the estimates.
2. Check that each pair has the same opening hash. This covers province identifiers, owners, areas and populations, as well as court identities, rulers, technologies, troops and treasuries. Byzantium starts with 114 provinces and 0.639% of land. Song starts with 38 and 2.239%. Later decisions can change the order of random draws.
3. Run the game a month at a time without issuing player orders. Consume the pending notifications as the interface does. Use the game’s victory check. Stop at victory, when both tracked courts have fallen, or at 12,000 months. If both have fallen, no subsequent winner can be either founding court. The game has no land-race deadline.
4. At each observation date count wins over all 235 starts per version. The paired change equals wins gained less wins lost divided by the number of pairs. The 95% Wilson score intervals reflect the uncertainty in each rate under independent seeds.
5. We followed the 5 starts where either court could still win at the cutoff through victory, elimination of both courts or January 4000. These observations reuse the same starts. The original cutoff is preserved.

[The CSV](./campaigns.csv) has one row per version per seed. [The JSON](./pairs.json) groups each pair and includes peak shares, elimination dates and checkpoints. Month zero is January 1000. A blank winner means the observation stopped without a victory. A blank elimination month means the court was alive then. A winner without a founding title is a breakaway. We omit transient display names from the numbered results.

We measured the two releases linked above. Later changes made the [Earth distance calculation](../../attk2/assets/geography.mjs) consistent across JavaScript engines and corrected historical labels. [Route tests](./routes.test.mjs) check all 10,458,451 pairwise distances on the study map. We verified that 125 repeated campaigns kept their numerical results and that all 66 saved examples kept their scores and outcomes after the naming correction. The live Watch links play the updated version.

## A separate check with Dynamic issuing player orders

[Byzantine campaign](https://zhonecloud-sketch.github.io/prototypes/attk2/optimiser/?realm=byzantium&autoplay=1) · [Song campaign](https://zhonecloud-sketch.github.io/prototypes/attk2/optimiser/?realm=song-dominance&autoplay=1) · [Autoplay CSV](./autoplay.csv) · [Autoplay JSON](./autoplay.json)

Here [the optimiser](../../attk2/optimiser/policy.mjs) controls one court and can issue orders before the monthly tick. All opponents use that version’s AI. Each of the first 107 seeds has four separate games, one for each court and version. The search window is **100 years**, ending in January 1100. Compare these results with the 100-year option on the spectator chart. An open game can still end in a later victory.

The earlier menu offered Song only in Time limit. [The comparison runner](./optimiser.mjs) reconstructs the earlier Song land case by giving its menu entry the existing Byzantine objective in memory. It preserves the old controller and opponents. Both land campaigns are directly available in the updated game.

| Founding court | Before | After | Change in percentage points |
| --- | ---: | ---: | ---: |
| Byzantine Empire | 99/107 · 92.52% (85.94%–96.16%) | 51/107 · 47.66% (38.45%–57.04%) | −44.86 |
| Song Dynasty | 106/107 · 99.07% (94.90%–99.83%) | 102/107 · 95.33% (89.52%–97.99%) | −3.74 |

| Court | Won in both | Only before | Only after | Open before | Open after |
| --- | ---: | ---: | ---: | ---: | ---: |
| Byzantine Empire | 48 | 51 | 3 | 6 | 42 |
| Song Dynasty | 101 | 5 | 1 | 0 | 5 |

The trace is the SHA-256 digest of the saved standings and player orders. Use the pinned builds below to reproduce those original traces, which also include the display strings at the time.

### Separate examples

[These 20 development seeds](./examples.csv) sit outside both numbered samples. In their separate 100-year searches, Byzantium won 20 before and 8 after. Song won 19 before and 18 after. In two games on `first-age-03`, [Byzantium wins in July 1080](https://zhonecloud-sketch.github.io/prototypes/attk2/optimiser/?realm=byzantium&seed=first-age-03&autoplay=1) and [Song wins in June 1045](https://zhonecloud-sketch.github.io/prototypes/attk2/optimiser/?realm=song-dominance&seed=first-age-03&autoplay=1).

## Reproduce the results

Run these commands from the repository root with Node.js 24.22.3. No package installation is required. The two worktrees use the [measured builds](./versions.json).

```sh
git worktree add --detach ../attk2-before a1b618a3e52f21c41df93d0972201214c026b6b5
git worktree add --detach ../attk2-after 403d8e7f85cc93817c7b136e1b1ed4471b62348e
study=studies/attk2-land-dominance
before=../attk2-before/attk2
after=../attk2-after/attk2
node --test "$study"/*.test.mjs
node "$study/replay.mjs" before "$before" 223
node "$study/replay.mjs" after "$after" 43
node "$study/replay.mjs" after "$after" 1 1 song
```

Use `all 4` instead of a world number to replay every published spectator game with four workers. For an extended observation, run `node "$study/replay.mjs" before "$before" 53 1 followup`. For a named example, run `node "$study/optimiser.mjs" "$after" song first-age-03`.

To generate the full observation set and rebuild the CSV and JSON files, run the following commands. Collection can take many hours. It resumes from completed cases. The packaging steps overwrite the data files in the study folder.

```sh
export WORLDS=235 CONTROLS=107
out=../attk2-observations
node "$study/collect.mjs" "$before" "$after" "$out" 4
node "$study/results.mjs" "$out/before" "$out/after" "$out/later"
node "$study/autoplay.mjs" "$out/solo"
```
