# ATTK III · Council benchmark

**300 games** in Before Red Cliffs, 208 CE. Each group used the same 100 random starting numbers. Each game began with all 21 courts under computer control.

- **Classic** used the original AI for all 21 courts.
- **Liu Bei’s court only** used the new AI for Liu Bei and his heir. The other 20 courts used Classic.
- **All dynamic** used the new AI for every court. Each had its own personality and memory.

## Main findings

When only Liu Bei used the new AI, he gained an average of 10.09 districts over Classic by day 5,489. His court won no games. Cao Cao’s successors won all 192 games that ended in victory.

With the new AI on every court, more rulers stayed in play through day 5,489. Sun Quan’s court survived to the end in 77 games, up from 27 with Classic. Liu Bei’s court survived to the end in 65 games, down from 97. These results include games that reached the time limit.

## Before Liu Bei’s succession

The first checkpoint was day 5,489. The table uses the final position for games that ended earlier. Territory figures are averages over all 100 starts. A fallen court counts as zero.

| Group | Games won by any court | Liu Bei wins | Liu Bei survived | Liu Bei districts | Largest realm | Courts left |
|---|---:|---:|---:|---:|---:|---:|
| Classic | 30 | 0 | 100 | 17.41 | 56.61 | 6.64 |
| Liu Bei’s court only | 0 | 0 | 100 | 27.5 | 45.27 | 7.31 |
| All dynamic | 0 | 0 | 86 | 17.77 | 47.02 | 8.36 |

When only Liu Bei’s court used the new AI, it held more districts at this checkpoint than it did with Classic in **91** matched starts. It held the same number in 1 and fewer in 8. The average change was +10.09 districts.

## Final results by founding court

Unfinished games continued to day 10,800. This is 30 campaign years. A successor’s victory counts for the founding court. Each count out of 100 is also a percentage. The last column is a subset of timeouts.

| Group | Cao Cao | Liu Bei | Sun Quan | Other | Timeouts | Quiet timeouts |
|---|---:|---:|---:|---:|---:|---:|
| Classic | 84 | 0 | 0 | 0 | 16 | 0 |
| Liu Bei’s court only | 32 | 0 | 0 | 0 | 68 | 14 |
| All dynamic | 76 | 0 | 0 | 0 | 24 | 6 |

A quiet timeout means that no district changed hands by conquest or agreement in the last 360 days. Other timeouts can include recent advances and contested borders.

In Classic, Cao Pi won 65 games and Cao Rui won 19. When only Liu Bei’s court used the new AI, Cao Pi won 2 games and Cao Rui won 30. With all courts using the new AI, Cao Pi won 2 games and Cao Rui won 74.

## Activity per campaign year

The groups played for different lengths of time. To compare activity, divide each group’s total events by its total days of play and multiply by 360.

| Group | Mean years played | Captures per year | Agreements per year | Combat losses per year |
|---|---:|---:|---:|---:|
| Classic | 19.03 | 3.34 | 2.80 | 16,612 |
| Liu Bei’s court only | 27.75 | 2.73 | 3.23 | 15,564 |
| All dynamic | 25.53 | 3.32 | 4.10 | 16,345 |

When all courts used the new AI, they made more agreements each year. The rate of military capture stayed close to Classic. The share of failed expeditions rose by 2.80 percentage points.

## Military and economic results

### All courts combined

| Group | Captures | Transferred districts | Losses per capture | Failed expeditions (%) | Low stores (%) | Agreements |
|---|---:|---:|---:|---:|---:|---:|
| Classic | 63.62 | 45.54 | 4969.62 | 34.56 | 0.66 | 53.37 |
| Liu Bei’s court only | 75.7 | 45.82 | 5705.08 | 39.53 | 2.55 | 89.69 |
| All dynamic | 84.75 | 41.18 | 4923.53 | 37.36 | 1 | 104.71 |

### Liu Bei’s court

| Group | Captures | Transferred districts | Losses per capture | Failed expeditions (%) | Low stores (%) | Agreements |
|---|---:|---:|---:|---:|---:|---:|
| Classic | 7.29 | 17.64 | 5291.25 | 28.97 | 0.02 | 12.73 |
| Liu Bei’s court only | 15.75 | 24.04 | 6965.64 | 30.83 | 0.02 | 41.96 |
| All dynamic | 11.17 | 19.52 | 8839.91 | 33.79 | 0.1 | 25.87 |

Captures, transferred districts and agreements are averages per game through the final result or time limit. Shorter games have less time to accumulate events. Rates use the pooled counts across 100 games.

- **Captures** count military occupations. A recaptured district counts again.
- **Transferred districts** count grants, historical transfers and submissions received.
- **Losses per capture** divides combat casualties by military captures. Casualties include ambush, sortie, road and siege losses on attack and defence. They exclude retirement, desertion and garrison reductions after a capture.
- **Failed expeditions** count completed expeditions without an occupation. Recalls count as failures. Raids, interceptions and armies still in the field do not enter the denominator.
- **Low stores** is the percentage of active court-months below the engine’s grain or treasury threshold. The check runs at the end of each completed month.
- **Agreements** count accepted pacts, alliances, truces and settlements. The world total counts each deal once.

## Test conditions

Observer mode awards the mandate after 90 consecutive days with at least 66 of 98 districts. Owning all districts also wins. The separate 41-city victory applies to a human player. The earlier standalone optimiser used the player controls and its own policy. Its 6% result came from a different test.

The harness drew 100 distinct 32-bit game numbers with uniform sampling. It saved the numbers and file hashes before play. All three groups used the same numbers in the same scenario. Decisions can change the order of later random events. The AI receives observations and court history. It cannot read the game number or future draws.

A single scenario does not establish performance in the other five scenarios. Compare survival and territory as well as wins. A lower win rate for the leading court can also reflect more games reaching the time limit.

## Records

- [Summary and matched differences](results/summary.json)
- [Results by founding court](results/by-court.csv)
- [All 300 games](results/games.csv)
- [All 6,300 court records](results/courts.csv)
- [Starting numbers and code hashes](results/manifest.json)
- [Instructions for a repeat test](../README.md)

In the game records, `-1` means that no court had won at that checkpoint. The court IDs start at zero. Use the `id` and `founder` columns of the court records to identify each court.

Creator · zhone
