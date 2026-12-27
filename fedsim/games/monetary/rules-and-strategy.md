# Twelve Months at the Bank · How to lower inflation and unemployment

27 December 2026 · zhone · [Play on AGX](https://agx.cool/#/gamehub/play/monetary)

## The plan I would play

I used year-end inflation and the mean unemployment rate across all 12 months. I gave priority to plans that won every standard replay. No single plan gave the lowest value for both measures.

**Cut by half a point at meeting 8. Restore the rate in two steps at meetings 11 and 12.** The press answers matter. Each row shows the decision first and the press answer second.

| Meeting | Decision | Rate after the decision | Press answer |
|---|---|---:|---|
| 1–6 | Hold | 4.50% | “Rates are about right.” |
| 7 | Hold | 4.50% | “We see room to cut.” |
| 8 | Cut ½ | 4.00% | “Rates are about right.” |
| 9 | Hold | 4.00% | “Rates are about right.” |
| 10 | Hold | 4.00% | “More rises may come.” |
| 11 | Raise ¼ | 4.25% | “More rises may come.” |
| 12 | Raise ¼ | 4.50% | If the Prices gauge shows 2.0% or more, say “More rises may come.” Otherwise, say “Rates are about right.” |

This plan won all 100,000 standard replays. Compared with holding at 4.50% and promising to hold, it reduced mean unemployment in every replay. It reduced year-end inflation in 99,998. Inflation tied in replays 53,691 and 70,386. The display rounds to one decimal place, so the screen can show more ties.

The plan reduced year-end inflation by 0.133 percentage points and mean unemployment by 0.036 points. It increased mean inflation across the year by 0.038 points. Its average distance from the 2% target rose from 0.199 to 0.207 points. A lower inflation rate and a smaller miss from 2% are different goals.

## Which goal matters most?

| Plan | Wins out of 100,000 | Final inflation | Mean unemployment | Mean inflation | Final unemployment |
|---|---:|---:|---:|---:|---:|
| Hold and promise to hold | 99,992 | 2.018% | 4.322% | 3.506% | 4.892% |
| Cut at 8, raise at 11 and 12, use the final press rule above | 100,000 | 1.885% | 4.285% | 3.544% | 4.758% |
| Same moves, always promise to hold at 12 | 100,000 | 1.966% | 4.275% | 3.551% | 4.632% |
| Lower both 12-month averages | 100,000 | 1.977% | 4.312% | 3.495% | 4.649% |
| Cut ¼ at 7, raise ¼ at 12 | 100,000 | 2.226% | 4.231% | 3.616% | 4.641% |
| Cut ¼ at 9 and hold | 100,000 | 2.214% | 4.267% | 3.578% | 4.665% |
| Use the original meeting-11 inflation rule | 100,000 | 2.022% | 4.321% | 3.507% | 4.891% |

For each fixed plan, announce the next meeting’s move. Say “Rates are about right.” when the next move is a hold. Use this same answer at meeting 12 unless the plan says otherwise.

**To lower both 12-month averages**, use 4.50% at meetings 1–7. Cut to 4.00% at meeting 8. Raise by ¼ point at each of meetings 9, 10 and 11. Cut to 4.50% at meeting 12. This improved both annual averages in 99,802 of 100,000 matched replays. The gains were small.

**To stay close to 2%**, the [original meeting-11 rule](100-games.md) cut the mean absolute miss to 0.137 percentage points. It left mean unemployment close to the hold result. This rule applies after holding with steady guidance. Do not apply its thresholds after a different rate path.

## Why the shocks matter

The standard game chooses the whole year's events at the start. Your decisions change how the economy absorbs them. Each announcement comes before the game updates that month's figures. The next meeting shows the result. The phase label follows the calendar. The news banner shows the actual event.

| Event | Month | Input to the rules | Effect |
|---|---|---|---|
| Opening | Before 1 | Inflation 3.36–3.84%, unemployment about 3.58–3.82%, trust 70 | A hotter start also gives lower unemployment and higher expected inflation. |
| Monthly variation | 1–12 | Demand −0.15 to +0.15, supply −0.10 to +0.10 | A major event replaces the corresponding input for that month. |
| Oil shock | 4 or 5 | Supply +1.80 to +2.60, then 35% of that amount next month | Half the previous energy effect remains each month. High oil prices also reduce demand. |
| Spending boom | 7 or 8 | Demand +0.80 to +1.10 for up to two months | Employment rises first. Core inflation reacts later. |
| Credit crunch | 9 or 10 | Demand −0.90 to −1.30 once | A month-9 crunch replaces the second month of a boom that started in month 8. |

The overlap matters more than the phase name. With a month-8 boom and a month-9 crunch, holding produced 1.72% final inflation and 4.42% mean unemployment. A month-10 crunch instead gave 2.16% and 4.30%. These figures compare groups of scenarios. Other inputs varied within each group.

**All eight hold failures had oil in month 5, a boom in month 8 and a crunch in month 9.** This timing occurred 12,388 times. It was a warning sign, not a certain loss. In the eight failures, opening inflation was 3.37–3.46% and the credit crunch removed 1.20–1.29 demand points. All eight ended with 100 trust. The forecast fell below 1%.

**If you have held so far**, check the gauges at meeting 11. If Prices is at most 2.0% and Jobless is at least 5.1%, hold and announce a cut. Cut to 4.25% at meeting 12 and promise to hold. Otherwise keep holding with steady guidance. This rule triggered 979 times and won all 100,000 replays. In replay 97,110, holding gave 1.17% final inflation and a 0.93% forecast. The cut plan raised these to 1.34% and 1.12%.

## What the game calculates

**The win check.** The game tests both the year-end figures and a forecast two months ahead. It assumes no new shocks and no new press guidance for that forecast. Both inflation readings must be between 1% and 3%, inclusive. Both unemployment readings must be at most 5.9%. Trust must finish at 35 or more. The game uses the underlying figures before display rounding. Inflation or unemployment of 8.5% or more, or zero trust, ends the game early.

**Trust and expectations.** A kept promise adds 4 trust, up to 100. A rate move opposite to a promised direction costs 15. A half-point surprise after promising to hold costs 6. A steady press answer moves expected inflation toward 2% by 30% of the gap times trust divided by 100. At 70 trust it closes 21% of the gap. At 100 it closes 30%. Silent holds won only 1,055 of 100,000 replays.

**Why holding works.** Expected inflation averaged 2.58% after month 1 and 2.00% after month 12 under steady guidance. As expectations fell, a fixed 4.50% rate became more restrictive. At 2% expected inflation, the real rate is 2.50%, above the game's neutral 2%. Meanwhile, the oil effect fades. Raising repeatedly can cool the economy after the shock has passed.

**Why the half-point cut works.** Announcing the cut supports demand at once. The lower rate set at meeting 8 enters the demand calculation in months 11 and 12. The later announcements of rate rises restrain inflation sooner. The last press answer still affects the result, even though the final rate move has little time to affect demand.

### Main equations

The output gap measures demand relative to normal output. A positive value means the economy runs hot. The game uses these relationships in each monthly update.

- Unemployment = 4.5 − 0.5 × output gap. A one-point increase in the gap reduces unemployment by half a point.
- New core inflation = 0.68 × old core inflation + 0.32 × expected inflation + 0.28 × old output gap.
- New energy effect = 0.5 × old energy effect + this month's supply shock. Headline inflation equals core inflation plus the energy effect.
- New output gap = 0.75 × old gap − 0.8 × (delayed real rate − 2) − 0.3 × guidance × trust / 100 + demand shock − 0.3 × supply shock.
- The real rate equals the policy rate minus expected inflation. The game averages the two oldest entries in a four-month queue before adding the current entry. A rate set at month 8 first enters demand in month 11.
- Guidance is +1 for a promised rise, −1 for a cut and 0 otherwise. Before the update, a rise announcement cuts expected inflation by 0.25 × trust / 100. A cut announcement adds 0.25. After the update, expectations move 45% toward a blend of 2% and headline inflation. Trust gives the weight on 2%.

The rules also calculate a separate evaluation score. Each month they add the squared distance of inflation from 2% and unemployment from 4.5%. They subtract the total from 100. Lowering unemployment below 4.5% can reduce that score. The browser win check uses the thresholds above.

## Scope and verification

I used the [official offline package, version 0.1.1](https://hub.gameanything.cc/gamehub/downloads/3cb4e961956b6ccbd274ecebac1c83268503bad0f2515f52761c6f559b5e6ce5.zip). The browser starts at replay 1 and advances to 100,000 before repeating. I ran the packaged rules locally. They matched the verdict, displayed prices, unemployment, trust and duration of all [100 browser games](100-games.md). The larger tests used the rules directly. They were not additional browser plays.

I compared all 181 fixed schedules that held through meeting 6, changed rates at most three times and ended at 4.50%. They used the legal ¼- and ½-point moves, announced the next move and gave steady guidance at meeting 12. I stopped testing a schedule when it lost a replay. Of the 38 that won every replay, six reduced both mean final inflation and mean unemployment relative to holding. All six cut ½ at meeting 8. Raising at 11 and 12 gave the lowest final inflation among those 38 and the lowest mean unemployment among the six.

The conditional final press answer and the five-move plan were separate tests. I did not search every possible adaptive strategy. Results apply to this version and difficulty. Each annual mean uses the 12 readings after the monthly updates. It excludes the opening figures and the forecast.

The [verification script](test-strategies.cjs) reads only the rules and kernel from the ZIP. It requires Node.js and unzip. Run it from the prototypes root. Replace the example path with the location of the downloaded ZIP.

```sh
node fedsim/games/monetary/test-strategies.cjs /path/to/monetary.zip --search
```

Source locations in the package include `game/rules.js` lines 14–88, 104–168 and 265–268. See `game/main.js` lines 48–49, 519 and 801 for replay order and display rounding.
