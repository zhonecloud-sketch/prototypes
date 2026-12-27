# ATTK III · Coalition timing and the endgame

With every ruler using the revised AI, **96 of 100 games ended in victory**, up from 62. Games lasted 6.50 fewer years on average. The armies lost 46.9% fewer troops per game. In 84 matched starts the game ended sooner and losses fell.

The main trade-off was who won. **Cao Cao’s dynasty won all 96 decided games**. Its share of the 100 starts rose from 61% to 96%. Liu Bei’s dynasty went from one win to zero. The new allies acted together more often per agreement, but they could not stop the leading dynasty from winning.

## Results on the same 100 starts

Each pair shows **previous → revised**. Each group used the same 100 random starts from *Before Red Cliffs*, 208 CE. Each game could last up to 30 years. The mean includes games that reached this limit.

| AI group | Decided | Unresolved | Mean years | Games lasting at least 25 years | Mean combat losses per game |
|---|---:|---:|---:|---:|---:|
| Classic | 87 → 87 | 13 → 13 | 19.38 → 19.38 | 21 → 21 | 323,736 → 323,736 |
| Liu Bei’s court only | 44 → 68 | 56 → 32 | 27.01 → 24.26 | 71 → 48 | 577,686 → 463,469 |
| All dynamic | 62 → 96 | 38 → 4 | 26.48 → 19.98 | 66 → 10 | 769,488 → 408,938 |

- **Classic** uses the original decisions. All 100 game records matched the previous run exactly.
- **Liu Bei’s court only** uses the dynamic AI for that court and its successors. Its rivals use Classic. Losses fell 19.8% per game. The new AI resolved 39 previous timeouts. In 15 other games the previous AI reached a decision and the new AI ran out of time.
- **All dynamic** applies the same strategy rules to every computer ruler, including heirs and independent courts. The new AI resolved 36 previous timeouts. Two previous victories became timeouts. Two starts timed out in both versions. All four remaining timeouts had a capture or transfer in the final year. The largest realm held 54 to 58 districts in those games.

### The four all-dynamic games still open after 30 years

| Game | Previous result | Largest court | Second court | Days since last capture or transfer |
|---|---|---|---|---:|
| 9 | Timeout | Cao Rui (56) | Liu Shan (31) | 0 |
| 34 | Cao Rui | Cao Rui (54) | Sun Quan (39) | 85 |
| 49 | Liu Shan | Cao Rui (58) | Sun Quan (23) | 232 |
| 94 | Timeout | Cao Rui (54) | Sun Quan (27) | 16 |

Numbers in parentheses show districts held at the deadline.

## Winners and succession

Every victory in the 300 revised games came from holding at least 66 of 98 districts for 90 consecutive days. No ruler took all 98. The game credits a dynasty through a normal succession. A successful coup gives credit to the officer who took power.

| AI group | Cao Cao’s dynasty | Liu Bei’s dynasty | Officers after a coup | Winning rulers in the revised run |
|---|---:|---:|---:|---|
| Classic | 87 → 87 | 0 → 0 | 0 → 0 | Cao Pi 60, Cao Rui 27 |
| Liu Bei’s court only | 13 → 20 | 28 → 45 | 3 → 3 | Liu Shan 43, Liu Bei 2, Cao Rui 19, Cao Pi 1, Jian Yong 2, Huang Quan 1 |
| All dynamic | 61 → 96 | 1 → 0 | 0 → 0 | Cao Rui 57, Cao Pi 39 |

Against Classic rivals, Liu Bei won games 24 and 49 on days 5,129 and 5,489. Liu Shan secured 43 more wins for their dynasty. Jian Yong and Huang Quan won three games after taking control of the same court. That gives the court 48 wins and the founding dynasty 45.

The first checkpoint falls on day 5,489, one day before Liu Bei’s scheduled death. For games that ended earlier, it uses the final position. A defeated court contributes zero districts.

| AI group | Liu Bei’s court survived | Mean Liu Bei districts | Mean largest realm | Mean courts left | Already decided |
|---|---:|---:|---:|---:|---:|
| Classic | 99 → 99 | 16.78 → 16.78 | 57.23 → 57.23 | 6.88 → 6.88 | 32 → 32 |
| Liu Bei’s court only | 100 → 100 | 40.12 → 42.06 | 44.53 → 48.05 | 7.20 → 6.85 | 0 → 2 |
| All dynamic | 87 → 79 | 18.62 → 15.48 | 41.03 → 53.75 | 9.84 → 8.35 | 0 → 8 |

In the all-dynamic group, 342 successions led to 40 independent revolts, 21 palace coups and 63 defections at the review. Two reviews were pending when games ended. The succession rules stayed the same for both versions.

Cao Pi faced nine independent revolts and two defections at the 100 reviews after Cao Cao’s death. No officer deposed him in this group. The 228 scenario test checks both outcomes for Sima Yi. He can seize the throne while stationed at the capital. He cannot do so from the field.

## Did the allies act together?

Both courts now check commanders, supplies, routes and enemy garrisons before they agree. They choose different districts. The longer march can start earlier. Each court checks its partner’s readiness before it sends the first army. The wait has a deadline. A court can respond sooner if a rival begins to hold the mandate.

Only the all-dynamic group has two or more dynamic courts. All 575 revised plans opposed Cao Cao’s court, the largest power when each plan started.

| Measure across 100 all-dynamic games | Previous | Revised |
|---|---:|---:|
| Joint plans | 2,769 | 575 |
| Both assigned attacks launched within 90 days of each other | 367 | 246 |
| Share of plans with both launches within 90 days | 13.25% | 42.78% |
| Games with at least one such pair | 95 | 87 |
| Both launches within 30 days of each other | 211 | 218 |
| Share of pairs within 30 days | 57.49% | 88.62% |
| At least one ally took its assigned district after a paired launch | 333 | 211 |
| Both allies took their assigned districts after a paired launch | 185 | 108 |
| Both allies took their districts as a share of paired launches | 50.41% | 43.90% |
| Both allies took their districts as a share of all plans | 6.68% | 18.78% |

The allies signed fewer plans and timed their attacks more closely. The median gap in the revised pairs was 10 days. The allies launched 1.23 pairs per 10 game years, down from 1.39. Once both armies marched, the chance of taking both targets fell. Timing improved more than battlefield results.

A pair counts once when both allies launch an expedition against their assigned targets within 90 days of each other. Raids and interceptions do not count. In the revised games, 118 plans had no launch, 210 had one and 247 had two. One of the 247 missed the 90-day window.

The replay counts a target if the assigned court captures it within 90 days of its own launch. A later expedition can make that capture. A game may also end before the full observation window passes. This measure does not tell us how long an ally held the district.

## Why losses fell

Large courts look for another route or a submission when they go a year without a new territorial high. Rulers check whether nearby troops can defend a target. They avoid repeated attacks on isolated districts, leave guards at exposed bases and send help to recent conquests.

| All-dynamic measure | Previous | Revised |
|---|---:|---:|
| Mean month ends per game with an expedition in progress | 194.30 | 151.96 |
| Share of month ends with an expedition in progress | 61.22% | 63.52% |
| Captures per game | 188.58 | 100.30 |
| Captures of a district already taken earlier in the game | 13,228 | 5,476 |
| Captures less than 180 days after the previous capture there | 3,529 | 1,163 |
| Such rapid captures per game year | 1.33 | 0.58 |
| Failed expeditions per game | 96.45 | 56.13 |
| Share of completed expeditions that failed | 34.06% | 36.21% |
| Launches while another expedition was active against a different rival | 725 | 197 |

The armies fought over the same ground less often. Campaigns had fewer months with an active expedition, even though such months made up a slightly larger share of each game. Failed expeditions fell in number and rose as a share of completed expeditions.

| AI group | Combat losses per game year | Losses per capture | Captures per year | Agreements per year |
|---|---:|---:|---:|---:|
| Classic | 16,705 → 16,705 | 4,997 → 4,997 | 3.34 → 3.34 | 2.79 → 2.79 |
| Liu Bei’s court only | 21,386 → 19,101 | 4,924 → 4,191 | 4.34 → 4.56 | 3.26 → 3.26 |
| All dynamic | 29,055 → 20,467 | 4,080 → 4,077 | 7.12 → 5.02 | 5.25 → 5.65 |

Losses fell in 93 all-dynamic games and 79 single-court games. In the all-dynamic group, shorter games alone would have brought average losses down to about 580,513 at the old yearly rate. The observed average was 408,938. Losses per year fell 29.6%. Losses per capture barely changed. The revised all-dynamic AI still lost 26.3% more troops per game than Classic.

## Method and limits

The previous benchmark drew 100 distinct random 32-bit starting numbers. The test reused them in each group. The 300 games started with 21 computer courts. Practice games used separate starts. The AI cannot read the starting number, the engine’s random state or a plan for a particular game. Orders can change the sequence of later events.

- Each game year has 360 days. The limit is 10,800 days. The human victory rule for the 41 cities of China does not apply in observer mode.
- The test sums losses on both sides of road battles, sieges, sorties and ambushes. It excludes retirement, desertion and reductions in the garrison after capture.
- The report divides total losses and events by total time played for yearly rates. A failed expedition returned or ended without an occupation. Ongoing expeditions stay out of the failure rate.
- A repeat counts each military capture after the first at that district. It can involve a third court. Transfers through diplomacy or rebellion do not count as captures.
- The extra checks replayed all 100 all-dynamic games on each version. The replays matched the recorded winners, days, losses, captures, plan counts and paired launches. They do not increase the sample size.

The comparison covers one scenario. The changes worked together. These results cannot tell us how much each individual change contributed or whether another scenario will have the same winners.

## Records and reproduction

- [Revised games](coordinated/games.csv) and [previous games](updated/games.csv)
- [Results by founding court](coordinated/by-court.csv) and [6,427 court records](coordinated/courts.csv)
- [1,029 succession records](coordinated/successions.csv)
- [575 joint plans and launch dates](coordinated/operations.csv)
- [200 replays of the all-dynamic games](coordinated/fronts.csv)
- [Summary and matched changes](coordinated/summary.json) and [starting numbers and code hashes](coordinated/manifest.json)
- [Previous report](OFFENSIVES.md) and [replay instructions](../README.md)

The game number and group identify a run. Court and district IDs start at zero. A blank launch date means that the court did not launch its assigned attack during the plan. The base columns identify the planned departure districts. The replay file uses `updated` for the previous AI and `coordinated` for the revised AI.

Creator · zhone
