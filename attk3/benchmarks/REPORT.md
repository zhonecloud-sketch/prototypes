# ATTK III · Coalition warfare and succession

The new AI won **28 of 100 games for Liu Bei’s dynasty** against Classic opponents. Liu Shan won all 28. Three officers also won after they deposed him. The previous AI won none of these games for Liu Bei’s dynasty.

When every court used the new AI, **Cao Cao’s dynasty won 61 games**, down from 76. Liu Shan won one game. The other 38 games reached the time limit. The new AI increased competition, but fewer games ended with a winner.

## Results at 30 years

Each row covers 100 games in *Before Red Cliffs*, 208 CE. A count is also a percentage. Each pair shows **previous → updated**. A dynasty keeps credit through an ordinary succession. An officer who seizes the throne starts a new dynasty.

| AI group | Cao Cao’s dynasty | Liu Bei’s dynasty | Officers after a coup | No winner | Quiet final year among timeouts |
|---|---:|---:|---:|---:|---:|
| Classic | 84 → 87 | 0 → 0 | 0 → 0 | 16 → 13 | 0 → 1 |
| Liu Bei’s court only | 32 → 13 | 0 → 28 | 0 → 3 | 68 → 56 | 14 → 4 |
| All dynamic | 76 → 61 | 0 → 1 | 0 → 0 | 24 → 38 | 6 → 2 |

A quiet year means that no district changed hands by conquest or transfer during the last 360 days. In the all-dynamic group, 36 of 38 unfinished games had at least one change in that period. Of the 100 matched starts, 46 produced a winner under both versions, 16 only under the update, 30 only under the previous version and 8 under neither version.

All 193 victories in the updated games came from holding at least **66 of 98 districts for 90 consecutive days**. No ruler took all 98 districts. Observer games do not use the human player’s separate victory for control of the 41 traditional cities.

### Who actually won

| Updated group | Cao Pi | Cao Rui | Liu Shan | Other rulers |
|---|---:|---:|---:|---|
| Classic | 60 | 27 | 0 | None |
| Liu Bei’s court only | 0 | 13 | 28 | Mi Fang, Jian Yong and Mi Zhu won one each |
| All dynamic | 1 | 60 | 1 | None |

The three officers took over Liu Bei’s court. The court won 31 games in the single-court test. Its founding dynasty won 28. Liu Bei himself won zero games before his death in each group. The single-court test uses the universal council. The separate player-controlled Liu Bei optimiser has its own policy and test.

## Before Liu Bei’s succession

The first checkpoint was day 5,489, one day before the scheduled succession. For earlier victories, the table uses the position at victory. An eliminated court contributes zero districts. Each pair shows **previous → updated**.

| AI group | Liu Bei survived | Mean Liu Bei districts | Mean largest realm | Mean courts left | Games already decided |
|---|---:|---:|---:|---:|---:|
| Classic | 100 → 99 | 17.41 → 16.78 | 56.61 → 57.23 | 6.64 → 6.88 | 30 → 32 |
| Liu Bei’s court only | 100 → 100 | 27.50 → 40.12 | 45.27 → 44.53 | 7.31 → 7.20 | 0 → 0 |
| All dynamic | 86 → 87 | 17.77 → 18.62 | 47.02 → 41.03 | 8.36 → 9.84 | 0 → 0 |

When only Liu Bei’s court used the new AI, he held more territory in 84 matched starts, the same amount in 5 and less in 11. His average gain was 12.62 districts. The all-dynamic results were uneven. For example, Sun Quan’s court survived to the end of 34 games, down from 77. The number of surviving courts includes new independent commands.

## Coalition warfare and multiple fronts

| Measure across 100 updated games | Classic | Liu Bei’s court only | All dynamic |
|---|---:|---:|---:|
| Joint plans | 0 | 0 | 2,769 |
| Plans with both assigned attacks within 90 days | 0 | 0 | 367 |
| Games with at least one such pair of attacks | 0 | 0 | 95 |
| Launches with another expedition already active | 620 | 2,277 | 2,584 |
| Of those, launches against a different enemy | 339 | 303 | 725 |
| Games with overlapping attacks against different enemies | 82 | 83 | 97 |

A joint plan needs two dynamic courts. They must have an alliance or a safe-passage pact. Both choose to participate. Each gets a different district. The plan counts once when the two armies launch at their assigned targets within 90 days of each other. A launch does not guarantee a capture. **13.3% of plans** met that test. The others include changes in ownership, truces, delayed musters and plans that expired. The records count a plan for the initiating court and a completed pair for the second court to launch.

All groups can have overlapping expeditions. Classic already permitted attacks from watch posts. The update lets a dynamic court supply up to three separate assembly points. The table counts new expeditions on different objectives while an earlier expedition is still attacking. Raids and interceptions do not count.

## Succession reviews

The court reviews allegiance 30 days after the death. Governors can make retention awards first. The following numbers count reviews and outcomes. A court can face one challenge per succession. An officer may also defect during an ordinary monthly review.

| Updated group | Successions | No challenge | Defections at review | Independent revolts | Palace coups | Pending | Mean loyalty loss per officer |
|---|---:|---:|---:|---:|---:|---:|---:|
| Classic | 308 | 193 | 62 | 37 | 15 | 1 | 33.73 |
| Liu Bei’s court only | 396 | 258 | 76 | 43 | 19 | 0 | 28.87 |
| All dynamic | 391 | 239 | 69 | 58 | 25 | 0 | 27.96 |
| **Total** | **1,095** | **690** | **207** | **138** | **59** | **1** | **29.84** |

In the all-dynamic group, Cao Pi faced 21 independent revolts and 3 defections at his 100 reviews. He kept the throne in all 100. Liu Shan inherited 87 times. He faced 29 independent revolts, 6 defections and 15 coups. The results reflect the heirs’ abilities, existing loyalties, appointments and resources. The game does not force a particular ruler to fall.

In single-court game 12, Li Tong deposed Cao Pi. In all-dynamic game 49, Liu Shan secured the mandate on day 10,617. In Classic game 45, Cao Pi won before Liu Shan’s review. Separate replays reproduced the game, court and succession records for each of these three cases.

In a separate test with the 228 scenario, Sima Yi deposed Cao Fang. The test placed Sima Yi at the capital with low loyalty and no reward. It checked the coup rule and a save during the review period. This controlled test is outside the 300 games.

## Costs and activity

Each pair shows **previous → updated**. Rates per year divide total events by total days played, then multiply by 360. This accounts for differences in game length.

| AI group | Years played per game | Captures per year | Agreements per year | Combat losses per year | Losses per capture | Failed expeditions | Low stores |
|---|---:|---:|---:|---:|---:|---:|---:|
| Classic | 19.03 → 19.38 | 3.34 → 3.34 | 2.80 → 2.79 | 16,612 → 16,705 | 4,970 → 4,997 | 34.56% → 34.99% | 0.66% → 0.73% |
| Liu Bei’s court only | 27.75 → 27.01 | 2.73 → 4.34 | 3.23 → 3.26 | 15,564 → 21,386 | 5,705 → 4,924 | 39.53% → 36.83% | 2.55% → 2.18% |
| All dynamic | 25.53 → 26.48 | 3.32 → 7.12 | 4.10 → 5.25 | 16,345 → 29,055 | 4,924 → 4,080 | 37.36% → 34.06% | 1.00% → 0.68% |

The all-dynamic courts lost about 17% fewer troops per capture. They fought more often. Annual combat losses rose about 78%.

- Captures include recaptures. Transfers include grants, submissions and the district that a rebel commander takes independent. Each agreement counts once.
- Combat losses include both sides in ambushes, sorties, road battles and sieges. They exclude retirement, desertion and garrison reductions after capture.
- Failed expeditions include withdrawals and recalls without an occupation. The denominator excludes active expeditions, interceptions and raids.
- Low stores gives the share of active court-months below the grain or treasury threshold at month end.

## Method and limits

The previous run drew 100 distinct random 32-bit starting numbers. This test reused them in all three groups. Each group began with 21 computer-controlled courts. The game ran once per start and group until victory or day 10,800. The harness recorded the start list and code hashes before play.

- **Classic** uses the original computer decisions.
- **Liu Bei’s court only** uses the new AI for that court, including its later rulers. All other courts use Classic.
- **All dynamic** uses the new AI for every court, including new independent courts.

The update applies succession loyalty to every group. The Classic comparison shows the effect of changing the rules while keeping the original decision policy. The dynamic comparisons include changes to both rules and strategy. These tests cannot isolate the effect of each feature. Different orders and political events can change the sequence of later random draws. The council cannot read the game number or the random generator state.

The tests cover one scenario. Checks for the other scenarios cover gameplay and saving. These results do not establish win rates in other scenarios.

## Records

- [Updated game results](updated/games.csv) and [previous game results](results/games.csv)
- [Results by founding court](updated/by-court.csv) and [all 6,438 court records](updated/courts.csv)
- [All 1,095 successions](updated/successions.csv)
- [Summary and matched changes](updated/summary.json)
- [Starting numbers and code hashes](updated/manifest.json)
- [Previous report](PREVIOUS.md) and [replay instructions](../README.md)

The game and group identify a run. The court ID starts at zero. A court retains its ID after a coup. An independent command gets a new ID and records its former court in the parent column. A winner ID of −1 means that no court won. The succession file gives the day of death. The outcome follows 30 days later. The games and courts files include all defections. The succession file counts only challenges at the review.

Creator · zhone
