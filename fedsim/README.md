# FedSim meeting guide

[Open the guide](index.html) · [Play Twelve Months at the Bank](https://agx.cool/#/gamehub/play/monetary) · Standard game v0.1.1 · zhone

## Play automatically

1. Open [FedSim](http://127.0.0.1:8735/fedsim/). If the launcher has stopped, double-click [Start FedSim.command](Start%20FedSim.command) in Finder. Keep the Terminal window open.
2. Choose **Inflation first** or **Unemployment first**.
3. Select **Open game**. The game starts at meeting 1. FedSim takes all 24 actions.
4. Select **Pause** to inspect the current decision. **Step** takes one action. **Resume** continues autoplay. The speed control ranges from ½× to 4×.
5. Check the final readings and the two-month forecast. On a narrow screen, select **Results**.
6. Select **Try inflation first** or **Try unemployment first** to compare both plans on the same replay.
7. Select **Next game** to advance to the next replay. The game's **Chair another year** button also starts the next replay.
8. Close the game to return to your guide. Closing stops autoplay. Your manual meeting log stays intact.

**My game** starts a random standard replay. **Worked example** starts the selected example. To run a specific replay, pause the game or wait for it to finish. Enter a number from 1 to 100,000. Select **Run replay**.

FedSim uses the official Game-Anything offline edition. It runs on your computer. The **Play manually on AGX** link opens the hosted game separately. Autoplay cannot take over a game already in progress on that website. It does not post results to AGX.

## Results

Choose a priority before the first meeting. Each plan won all 100,000 standard replays. The table uses the result **after the press answer at meeting 12**. Each replay contributes one reading for each measure.

| Priority | Mean final inflation | Mean final unemployment | Wins |
|---|---:|---:|---:|
| Inflation, then unemployment | **1.0880500%** | 4.7584970% | 100,000 |
| Unemployment, then inflation | 2.1623517% | **3.7374011%** | 100,000 |

The unemployment plan lowered final unemployment by 1.0211 percentage points on average. It raised final inflation by 1.0743 points. The direction of this trade-off held in every pair of replays.

For comparison, the earlier Balanced plan finished at 2.3296% inflation and 4.0223% unemployment. The new unemployment plan improved both final means. Holding the rate and giving steady guidance each month finished at 2.0183% and 4.8924%. That policy lost eight games because inflation fell too low.

## Play manually

1. Open `index.html` in a browser. Keep the files in this folder together.
2. Select one plan under **Choose your priority**.
3. Start a standard game at meeting 1.
4. Watch for news at the start of the meeting. A banner lasts about four seconds.
5. Enter any requested readings from the top gauges before you move the rate. The chart can round differently.
6. Check any values the guide fills in. If a value is missing, check your prior moves and press answers.
7. Make the rate move in the game.
8. Give the exact press answer.
9. Select **Next meeting** after the game updates.
10. At meeting 12, compare your result with the range under **After the final press answer**.

You can proceed as soon as all matching cases agree on both actions. A blank field means unknown. Select **No banner** only for a quiet meeting. If the banner disappeared, the phase label alone cannot identify the event.

Each plan keeps its own log in the browser when local storage is available. Select a meeting in the log to correct an entry. A change clears later entries. **Start over** clears only the selected log. **Worked example** lets you inspect seven recorded games without changing your log.

## Opening moves

All rate changes use percentage points. The opening rate is 4.50%.

| Meeting | Inflation first | Unemployment first |
|---|---|---|
| 1–2 | Raise ¼ each time · Rises | Raise ¼ each time · Rises |
| 3 | Raise ¼ · Rises | Raise ¼ · Steady |
| 4 | Raise ¼ · Rises | Hold · Silence |
| 5 | Hold · Steady | Cut ½ · Silence |
| 6 | Cut ½ · Cuts | Cut ½ · Use the guide for the press answer |
| 7–12 | Use the guide | Use the guide |

| Press label | Select in the game |
|---|---|
| Rises | “More rises may come.” |
| Steady | “Rates are about right.” |
| Cuts | “We see room to cut.” |
| Silence | “No comment” |

Inflation first raises the rate to 5.50% early. The later cuts help keep inflation above the 1% lower limit. Final inflation reached exactly 1.00% in 11,414 games.

Unemployment first starts cutting one meeting earlier. It cuts ½ point at meeting 6 in every game. The press answer already depends on the gauges. At meeting 10, it raises ½ point in 97,219 games. The forecast reached a reported 3.00% inflation in 578 games.

## What changes the decision

- **Earlier rate moves** reach demand after a delay. The press answer affects expectations now. Even the last answer can change both final readings.
- **Trust** affects how strongly the economy responds to guidance. Keeping a promise adds four trust points before the monthly update. Moving in the opposite direction costs 15. A half-point move after steady guidance costs six. The game counts that surprise separately. Both plans recorded zero broken promises.
- **Oil** jumps at meeting 4 or 5. High fuel costs continue for one more meeting. The remaining energy effect halves each month.
- **Spending** jumps at meeting 7 or 8. The minister's request signals a second month of high demand unless the credit shock takes its place.
- **The lender failure** hits at meeting 9 or 10. It reduces demand immediately. At meeting 9, the same gauges and prior choices can call for different moves depending on this news.

The table groups the 100,000 replays by the meeting of each shock. Both plans won every group. All four results are mean final percentages.

| Oil / spending / failure | Games | Inflation first, inflation | Inflation first, unemployment | Unemployment first, inflation | Unemployment first, unemployment |
|---|---:|---:|---:|---:|---:|
| 4 / 7 / 9 | 12,498 | 1.0935 | 4.7656 | 2.2067 | 3.7346 |
| 4 / 7 / 10 | 12,482 | 1.0945 | 4.8405 | 2.2727 | 3.7838 |
| 4 / 8 / 9 | 12,542 | 1.0946 | 4.6845 | 1.9917 | 3.6922 |
| 4 / 8 / 10 | 12,542 | 1.0996 | 4.7805 | 2.2562 | 3.7518 |
| 5 / 7 / 9 | 12,504 | 1.0766 | 4.7597 | 2.1603 | 3.7269 |
| 5 / 7 / 10 | 12,448 | 1.0734 | 4.8566 | 2.2454 | 3.7795 |
| 5 / 8 / 9 | 12,388 | 1.0879 | 4.6403 | 1.9722 | 3.6827 |
| 5 / 8 / 10 | 12,596 | 1.0843 | 4.7401 | 2.1924 | 3.7474 |

## Win checks

The game ends early if inflation or unemployment reaches 8.5%, or if trust falls to zero. After meeting 12, the game projects two more months with no new shocks or guidance. It checks the final state and the forecast endpoint. It uses the forecast before rounding.

| Measure | Required | Inflation first | Unemployment first |
|---|---|---|---|
| Final inflation | 1–3% | 1.00–1.38% | 1.46–2.91% |
| Forecast inflation | 1–3% | 1.00–2.26% | 2.53–3.00% |
| Final unemployment | At most 5.9% | 4.20–5.26% | 3.48–4.02% |
| Forecast unemployment | At most 5.9% | 3.28–5.52% | 2.97–4.37% |
| Final trust | At least 35 | 56–100 | 73–100 |

The guide uses the game's two-decimal final readings to calculate the means. If you average the one-decimal gauges instead, the inflation plan gives 1.090024% and 4.763283%. The unemployment plan gives 2.167381% and 3.742233%. The forecast affects the verdict only. Earlier readings and the lowest month of the year do not enter the means.

## How the search worked

I screened fixed openings and tested alternative rate moves and press answers in later meetings. I grouped replays by previous choices, current Prices and Jobless gauges, Trust and current news. I compared the results of the candidate actions from the last meeting back through each group. I then checked the groups reached by the selected actions.

I retained only complete plans with zero losses. I ranked each plan by its first final mean. The second final mean broke exact ties. I calculated the sums in hundredths of a percentage point. The search used a limited set of openings and actions. These are the best plans found in that search. A better plan may exist.

I used the same replays for selection and verification. The inflation plan has 89,035 distinct combinations of prior choices and current readings. Of these, 45,189 occurred once. The unemployment plan has 29,688 combinations, of which 12,762 occurred once. The win rate covers this version, these 100,000 standard replays and the exact choices from meeting 1. It does not predict results on unseen games.

The manual guide uses the readings you enter. Autoplay reads the local game's current state and checks each action against the game's legal actions. Both modes choose a move using only the previous actions, rounded gauges and current news. The replay number selects the game. It never enters the decision rule. The manual meeting 12 range uses cases with the same earlier choices and the selected current readings. Autoplay shows the actual outcome from the game.

## Run the launcher

The launcher uses Python 3 and curl. It checks the SHA-256 digest of the complete [official offline ZIP](https://hub.gameanything.cc/gamehub/downloads/3cb4e961956b6ccbd274ecebac1c83268503bad0f2515f52761c6f559b5e6ce5.zip) before use. On macOS, it keeps the original archive in `~/Library/Caches/FedSim/`. The first download needs internet access. The launcher reads the unmodified game, licenses and credits from that ZIP. It serves only FedSim and the game on the loopback address.

Run this command from the prototypes folder if you prefer Terminal.

```sh
python3 fedsim/serve.py --open
```

The default port is 8735. If another service uses it, the launcher tries 8736. Use `--archive /path/to/monetary.zip` to supply the original download. Press Control-C in the launcher window to stop the server. Opening `index.html` alone still supports the manual guide.

## Earlier studies

The [100 browser games](games/monetary/100-games.md) and [strategy tests](games/monetary/rules-and-strategy.md) show when holding the rate fails. The [earlier dynamic strategy](games/monetary/dynamic-strategy.md) uses annual averages. Its scripts and replay data are in `fedsim/games/monetary/`. The current guide uses the final readings after meeting 12.

## Check the results

The [replay file](replays.csv.gz) contains 200,000 rows. Each row gives the replay number, priority, event timing, final inflation, final unemployment, final trust, both forecast values, verdict and decisions. The first 100,000 rows use the inflation plan. The next 100,000 use the unemployment plan.

Read `moves_and_press` in pairs. The first character is the rate move. The codes `C c h r R` mean cut ½, cut ¼, hold, raise ¼ and raise ½. The second character is the press answer. The codes `c h r n` mean Cuts, Steady, Rises and Silence.

Run this check from the prototypes folder with Node.js. It checks the menus, worked examples, replay totals and ranges.

```sh
node fedsim/test.cjs
```

To repeat the game tests, download the [official AGX v0.1.1 offline package](https://hub.gameanything.cc/gamehub/downloads/3cb4e961956b6ccbd274ecebac1c83268503bad0f2515f52761c6f559b5e6ce5.zip). Use the local ZIP path in this command. The verifier needs Node.js and `unzip`. It checks the hashes of the two game files before running the standard replay cycle from 1 to 100,000 for each plan.

```sh
node fedsim/verify.cjs /path/to/monetary.zip
```

Add `--export` to rebuild `results.js`, `outcomes.js` and `replays.csv.gz`. The verifier uses the game's own verdict for each replay.

This separate test runs the autoplay controller against the official API. It compares every move and press answer, final readings, trust, forecast and verdict with the saved data. Add `--sample` for 100 replays per plan.

```sh
node fedsim/test-autoplay.cjs /path/to/monetary.zip
```
