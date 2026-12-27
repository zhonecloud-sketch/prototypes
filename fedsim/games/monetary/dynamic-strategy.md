# Twelve Months at the Bank · Monthly decisions

27 December 2026 · zhone · [Play on AGX](https://agx.cool/#/gamehub/play/monetary)

**Use Balanced to reduce both annual averages across the full set.** Use Both in every replay if you want to beat the previous fixed plan on both measures in each game. Both plans won all 100,000 standard replays.

| Plan | Wins | Annual inflation | Annual unemployment | Both lower than the previous plan |
|---|---:|---:|---:|---:|
| [Previous fixed plan](rules-and-strategy.md) | 100,000 | 3.494747% | 4.311649% | Reference |
| Revised fixed plan | 100,000 | 3.476208% | 4.301860% | 100,000 |
| **Balanced** | **100,000** | **3.445803%** | **4.262726%** | **83,916** |
| **Both in every replay** | **100,000** | **3.445905%** | **4.274442%** | **100,000** |
| Lowest inflation in the search | 100,000 | 3.422476% | 4.286944% | 80,456 |
| Lowest unemployment in the search | 100,000 | 3.460301% | 4.253170% | 73,984 |
| Hold and give steady guidance | 99,992 | 3.506495% | 4.321557% | 0 |

I treated a percentage point of inflation and a percentage point of unemployment equally. I selected the plan that gave the largest **smaller** reduction. Balanced cut annual inflation by 0.048945 points and annual unemployment by 0.048923 points. The two goals have different minimum values. The search covered 248,400 threshold combinations. Other policies may do better.

Balanced also improved on the revised fixed plan by 0.030405 points for inflation and 0.039134 points for unemployment. It improved both measures together in 64,849 games against that stronger comparison.

## How to play Balanced

Start at meeting 1. Read **Prices**, **Jobless** and **Trust** before you choose the rate. Use the current news banner. The phase label follows a fixed calendar. A rate change of ¼ means 0.25 percentage points. The press answer comes after the move.

| Press choice | Button |
|---|---|
| Steady | “Rates are about right.” |
| Rises | “More rises may come.” |
| Cut | “We see room to cut.” |
| Silence | “No comment” |

| Meeting | Rate decision | Press choice |
|---|---|---|
| 1–2 | Hold at 4.50%. | Steady |
| 3 | Hold. | Rises if Jobless is at least 3.9%. Otherwise Steady. |
| 4 | Hold. | Rises |
| 5 | Hold. | Silence |
| 6 | Cut ½ to 4.00%. | Silence |
| 7 | Use the first matching row in the meeting 7 table below. | Use that same row. |
| 8 | Use the first matching row in the meeting 8 table below. | Rises |
| 9 | Raise ½. | Rises |
| 10 | Raise ½. | Rises if Prices is at least 2.7%. Otherwise Steady. |
| 11 | Raise ¼ if you said Rises at 10. Otherwise hold. | Rises if Prices is at least 2.7%. Otherwise Steady. |
| 12 | Raise ¼ if you said Rises at 11. Otherwise hold. | Use the meeting 12 rule below. |

### Meeting 7

“Boom” means the banner says **SHOPPERS GO WILD** at this meeting.

| First condition that applies | Move | Press | Replays |
|---|---|---|---:|
| Boom, Trust ≤ 65 and Jobless ≤ 4.5% | Cut ¼ | Rises | 160 |
| Trust < 70 and Jobless is at or below the limit. Use 4.5% for a boom and 4.3% otherwise. | Cut ½ | Rises | 13,361 |
| All other cases | Cut ½ | Steady | 86,479 |

### Meeting 8

| First condition that applies | Move | Press | Replays |
|---|---|---|---:|
| You said Rises at 7 | Raise ¼ | Rises | 13,521 |
| Trust < 65, or both Trust < 70 and Jobless ≤ 4.5% | Hold | Rises | 17,653 |
| All other cases | Cut ¼ | Rises | 68,826 |

### Meeting 12

Subtract Prices from Jobless. Use the one-decimal readings on screen.

| Jobless minus Prices | Press choice |
|---|---|
| 1.5 points or less | Rises |
| 1.6–1.9 points | Steady |
| 2.0 points or more | Cut |

For example, 4.3% Jobless and 2.8% Prices give a gap of 1.5 points. Say Rises. The final answer can still change the result.

## Why the event and the press matter

**Replay 2,511** shows the effect of one banner. Meeting 7 opened with Prices at 4.1%, Jobless at 4.4%, Trust at 69 and a spending boom. Both versions cut ½. The answer at the press conference changed the next decision.

| Response to the boom | Press at 7 | Move at 8 | Final inflation | Forecast inflation | Verdict |
|---|---|---|---:|---:|---|
| Use the boom threshold | Rises | Raise ¼ | 2.86% | 2.43% | Win |
| Use the quiet threshold | Steady | Hold | 3.06% | 2.82% | Loss |

**The rate takes time.** A cut at 6 enters the demand calculation in months 9 and 10. This supports jobs when the lender fails. A boom at 7 can add demand twice before that support arrives. At lower trust, the same press answer has less effect. The rule then signals a rise earlier and can reduce the cut.

**The press works now.** At 80 trust, Rises reduces expected inflation by 0.20 points immediately. A kept promise adds 4 trust. Holding after Rises earns no bonus and costs no trust. Silence at 5 and 6 leaves no promise before each large cut. The game recorded zero broken promises for Balanced.

**Oil and credit affect the gauges.** Oil raises headline prices and reduces demand. Half of the energy effect remains each month. The plan holds through the oil shock. The later gauges reflect its size and timing. The lender failure can cancel the second month of a late boom. Balanced uses the gauges for these effects. Only the timing of the spending boom directly changes its rule.

I changed one part at a time. All losses in the four tests below came from excess inflation at the review.

| Change to Balanced | Losses in 100,000 |
|---|---:|
| Use the quiet rule at meeting 7 even when the boom starts | 14 |
| Always cut ½ and say Steady at meeting 7 | 22 |
| Always cut ¼ at meeting 8 after Steady | 26 |
| Always say Steady at meeting 12 | 42 |

## When only one measure improves

Against the previous fixed plan, Balanced lowered both annual averages in 83,916 games. In 11,262 games unemployment fell and inflation rose. In 3,828 games inflation fell and unemployment rose. In the other 994 games one fell and the other tied. Neither measure increased by more than 0.077 points in any replay.

A late boom followed by an immediate lender failure gave the largest gains for jobs. It also gave the fewest cases where both measures fell. Each row below shows a mean change from the previous plan in percentage points. Each game had the same events under both plans. All eight groups had 100% wins.

| Oil month | Boom month | Lender failure | Replays | Both lower | Inflation change | Unemployment change |
|---:|---:|---:|---:|---:|---:|---:|
| 4 | 7 | 9 | 12,498 | 11,734 | −0.0606 | −0.0349 |
| 4 | 7 | 10 | 12,482 | 10,385 | −0.0671 | −0.0274 |
| 4 | 8 | 9 | 12,542 | 8,139 | −0.0282 | −0.0760 |
| 4 | 8 | 10 | 12,542 | 11,201 | −0.0416 | −0.0534 |
| 5 | 7 | 9 | 12,504 | 11,738 | −0.0564 | −0.0396 |
| 5 | 7 | 10 | 12,448 | 11,263 | −0.0622 | −0.0327 |
| 5 | 8 | 9 | 12,388 | 7,849 | −0.0325 | −0.0725 |
| 5 | 8 | 10 | 12,596 | 11,607 | −0.0430 | −0.0548 |

## Both in every replay

Use this alternative from the start. It lowered both annual averages in all 100,000 games against the previous fixed plan. The smallest improvement in either measure was 0.0025 points. A rounded gauge can hide that difference. Compared with Balanced, this plan averaged 0.00010 points more inflation and 0.01172 points more unemployment.

Hold and say Steady at 1 and 2. Hold again at 3. At meeting 3 choose the left column if **Prices is at most 3.7%, or Prices is 3.8% and Jobless is at least 3.8%**. Otherwise use the right column. Keep the same column to the end. Each cell gives the rate decision first.

| Meeting | Left column | Right column · revised fixed plan |
|---|---|---|
| 3 | Hold. Say Rises. | Hold. Say Steady. |
| 4 | Hold. Say Rises. | Hold. Say Steady. |
| 5 | Hold. Use Silence. | Hold. Say Steady. |
| 6 | Cut ½. Use Silence. | Hold. Say Steady. |
| 7 | Cut ½. Say Steady. | Cut ¼. Use Silence. |
| 8 | Hold if Trust ≤ 65. Otherwise cut ¼. Say Rises. | Cut ½. Say Rises. |
| 9 | Raise ½. Say Rises. | Raise ¼. Say Rises. |
| 10 | Raise ½. Say Rises if Trust ≤ 65. Otherwise say Steady. | Raise ½. Say Steady. |
| 11 | Follow the Balanced rule for meeting 11. | Hold. Say Cut. |
| 12 | Follow the Balanced rule for meeting 12. | Cut ¼. Say Steady. |

The left column applied in 67,451 games. The right column applied in 32,549. The revised fixed plan also works on its own. Use the right column in every replay after holding with Steady at 1 and 2.

## If you give one measure priority

Choose one column before you start. Use Balanced for all decisions except those given below. Both alternatives won every replay. The minimum for each measure applies to the threshold combinations in this search.

| Meeting | Lowest inflation | Lowest unemployment |
|---|---|---|
| 3 | Say Rises if Prices ≤ 3.8%. Otherwise say Steady. | Say Rises if Prices ≤ 3.6%. Otherwise say Steady. |
| 7 | Use 4.5% as the Jobless limit even without a boom. Only a boom can trigger the ¼ cut. | Use Balanced. |
| 8 | After Steady, hold if Trust < 70. Otherwise cut ¼. | Use 4.6% as the Jobless limit after Steady. |
| 9 | Raise ¼ if the banner says BIG LENDER FAILS! and Jobless ≥ 4.3%. Otherwise raise ½. | Use the same rule with a 4.5% limit. |
| 10 | Use Balanced. | Say Rises if Prices ≥ 2.9%. Otherwise say Steady. |
| 11 | Say Rises if Prices ≥ 2.6%. Otherwise say Steady. | Say Rises if Prices ≥ 2.8%. Otherwise say Steady. |
| 12 | Use Jobless minus Prices. Say Rises at 2.0 or less. Say Cut at 2.6 or more. Otherwise say Steady. | Say Rises at 1.4 or less. Say Cut at 2.0 or more. Otherwise say Steady. |

## How I checked the results

I ran the [official AGX v0.1.1 package](https://hub.gameanything.cc/gamehub/downloads/3cb4e961956b6ccbd274ecebac1c83268503bad0f2515f52761c6f559b5e6ce5.zip) locally for standard replays 1–100,000. The packaged rules matched the results of the [100 earlier browser games](100-games.md). Each annual average uses the 12 monthly readings after the updates. It excludes the opening reading and the forecast. Decisions use the rounded gauges, the current news and past press answers. They cannot see the replay number, hidden economic state or future events.

The review checks year-end inflation and a forecast two months ahead. Both must be 1–3%. Both unemployment readings must be at most 5.9%. Final trust must be at least 35. Balanced ended with inflation of 1.50–2.96%, forecast inflation of 1.83–2.98%, unemployment at most 4.61%, forecast unemployment at most 5.27% and trust at least 76. The forecast ranges use the game's two-decimal report. The game judged the full values. The previous fixed plan had lower mean **final** inflation, 1.9773% versus 2.3296% for Balanced.

The [search](search-policies.cjs) tested 248,400 settings of eight thresholds. It reused game states for identical decisions. It evaluated all three final press answers separately. Of the settings, 80,170 won every replay. Some settings make identical choices. I checked the selected plans again through the game's legal-action interface. I designed the paired plan separately. I used the same finite set for tuning and testing. The 100% result applies to these replays on this difficulty and version.

Run the [verification script](dynamic-strategy.cjs) from the prototypes root. It requires Node.js and unzip. Replace the ZIP path with the path to your download. The first command shows replay 2,511 and runs the comparisons. The second repeats the threshold search.

```sh
node fedsim/games/monetary/dynamic-strategy.cjs /path/to/monetary.zip --checks --trace=2511
node fedsim/games/monetary/dynamic-strategy.cjs /path/to/monetary.zip --grid
```

The [compressed replay data](replay-results.jsonl.gz) has one JSON array per replay. The first two fields give the replay number and the three event months in oil, boom, lender order. Six result arrays follow in this order. They cover previous fixed, revised fixed, Balanced, Both in every replay, lowest inflation and lowest unemployment. Each result gives the inflation sum, unemployment sum, win flag and 12 pairs of action codes. Divide each sum by 1,200 to get its annual percentage. Use `--save` to rebuild the file.

The first letter of each pair gives the rate move. `C` cuts ½, `c` cuts ¼, `h` holds, `r` raises ¼ and `R` raises ½. The second letter gives the press answer. `R` means Rises, `H` means Steady, `C` means Cut and `N` means Silence.
