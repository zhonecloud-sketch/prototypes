# FedSim | How often do low readings repeat?

[Open the 12-page report][pdf]. In FedSim, you run a central bank for
a year. At 12 meetings you choose an interest rate and answer the press.
You can see today’s news. You cannot see the next economic event.[^rules]

## 1. What methods have we developed?

| Order | Method | How it chooses a move |
| --- | --- | --- |
| 1 | Search & Optimise | Builds a playbook of successful decisions. |
| 2 | ML V1 | Learns from simulated games through practice. |
| 3 | Nearest Search | Borrows an answer for an unfamiliar situation. |
| 4 | Dynamic Search | Calculates a plan during play and revises it. |

**Original Search and Search & Optimise are the same method.** Nearest
Search extends the original playbook. Dynamic Search is our newest
independent approach. The two lookup methods and three Dynamic versions
give us five searches to compare. ML V1 is our machine learning
model.[^old][^methods][^ml]

## 2. How does each method work?

Imagine four students preparing for a mathematics examination. What
does each do when a question looks unfamiliar?

### A. Search & Optimise | The student with an answer book

This student practises many questions and saves successful answers.
After a fixed opening, Original looks for the same past moves, rounded
inflation and unemployment readings, public trust and news. An exact
match supplies the next answer. A missing entry stops the game. The
original search tried a limited set of strategies. It never exhausted
all possible plans.[^old][^methods]

### B. ML V1 | The student who learns through practice

Imagine a calculator with 313 adjustable dials.[^ml]

1. Start with random dial settings.
2. Make many calculators with slightly different settings.
3. Let each one play simulated games.
4. Keep the better performers.
5. Copy them and adjust the settings on the copies.
6. Repeat for 500 rounds, followed by 240 rounds of fine-tuning.

The trained calculator uses the current readings, economic news and
recent choices to select a rate move and press answer. It can respond
to a combination it has never seen before.[^ml]

### C. Nearest Search | The student who finds a similar question

This student shares A’s answer book. When an exact match is missing,
Nearest looks for the same past choices, prefers matching news and uses
the closest readings. A small difference can still change which answer
works.[^methods]

### D. Dynamic Search | The student who works it out

This student works through possible answers using the rules. Dynamic
V1 plans from meeting 1. V2 and V3 start with fixed moves, then begin
planning at meeting 6 for inflation or meeting 8 for unemployment.
Once planning starts, each version repeats these steps.[^methods][^v3]

1. Read the latest gauges, trust, rate and news.
2. Try combinations of rate moves and press statements.
3. Estimate their effects on the economy and the two-month forecast.
4. Check the estimates against the winning conditions.
5. Play the first decision of a promising plan.
6. Recalculate when the next meeting brings fresh information.

### One game, six outcomes

On inflation replay 150,000,008, Original ran out of instructions at
meeting 11. Nearest filled two gaps and finished at 0.98% inflation,
below the 1.00% floor. ML V1 won at 1.83%. Dynamic V1, V2 and V3 won at
1.33%, 1.25% and 1.19% respectively. The example shows how the methods
respond. The tables below show how often those outcomes recur.[^example]

## How to check the results

To test a different target, filter the
[threshold table][freq] by priority, method, first replay ID and threshold.
A row counts wins **at or below** that reading. Each row includes every
lower threshold, so adding rows would count the same win repeatedly.

For example, run this in PowerShell from the `research` folder to find
benchmark wins with inflation of 1.10% or less.

```powershell
Import-Csv output/low-readings.csv |
  Where-Object {
    $_.first_id -eq '150000001' -and $_.priority -eq 'Inflation' -and
    [decimal]$_.threshold_pct -eq 1.10
  } |
  Select-Object method, qualifying_wins, pct_of_attempts, pct_of_wins
```

## Expected results

The command returns the five search methods and the machine learning
model (ML V1). Each method started the same 100,000 games. A qualifying
win must pass the game’s final and forecast checks.[^rules][^counts]

| Method | Qualifying wins | % of starts | % of wins |
| --- | ---: | ---: | ---: |
| Original Search | 28,451 | 28.451 | 44.57 |
| Nearest Search | 39,508 | 39.508 | 46.89 |
| Dynamic Search V1 | 188 | 0.188 | 0.19 |
| Dynamic Search V2 | 2,208 | 2.208 | 2.21 |
| Dynamic Search V3 | 42,265 | 42.265 | 53.39 |
| ML V1 | 9 | 0.009 | 0.01 |

### Did the pattern repeat?

Each column shows qualifying wins per 100,000 starts. A is the existing
benchmark, IDs 150,000,001 to 150,100,000. B repeats the test on IDs
210,000,001 to 210,100,000 with the same policies. The inflation and
unemployment columns represent separate games with different goals.
The thresholds come from the earlier V1 and V2 comparison.[^counts]

| Search | Inflation ≤1.10% A | B | Unemployment ≤3.70% A | B |
| --- | ---: | ---: | ---: | ---: |
| Original | 28,451 | 28,421 | 30,165 | 29,437 |
| Nearest | 39,508 | 39,344 | 32,405 | 31,575 |
| Dynamic V1 | 188 | 200 | 154 | 156 |
| Dynamic V2 | 2,208 | 2,279 | 6,473 | 6,347 |
| Dynamic V3 | 42,265 | 41,784 | 43,264 | 42,628 |

**V3 won at each target more frequently than Nearest** in each set,
counting every attempt. It also lost more games. With inflation first,
V3 lost 20,832 games in A and 20,973 in B. With unemployment first it
lost 10,958 in A and 10,877 in B. Nearest lost 15,736 and 2,269 in A,
then 15,693 and 2,218 in B. Both Dynamic V1 and V2 won every attempt.
A perfect sample cannot establish a future guarantee.[^scores]

### Read the two indicators together

The number outside parentheses is the lowest winning reading for the
priority. Among wins tied at that reading, the number in parentheses is
the lowest other reading. Both come from the **same game**. The two
columns below are separate runs in A. Page 6 gives both directions
under each priority for A and B.[^scores]

| Search | Inflation (unemployment) | Unemployment (inflation) |
| --- | ---: | ---: |
| Original | 1.00% (4.23%) | 3.48% (1.87%) |
| Nearest | 1.00% (4.23%) | 3.46% (1.62%) |
| Dynamic V1 | 1.03% (4.78%) | 3.63% (1.98%) |
| Dynamic V2 | 1.02% (4.43%) | 3.55% (1.75%) |
| Dynamic V3 | 1.00% (4.07%) | 3.47% (1.73%) |

V3 reached 1.00% inflation 3,301 times. Only game 150,079,271 also
reached 4.07% unemployment. Its minimum unemployment of 3.99% in this
run came with 1.07% inflation. The [score sheet][scores] gives both
directions, tie counts, pair counts and example IDs. The [threshold
table][freq] also gives the lowest companion reading at each **exact**
threshold. Empty values mean no winning game had that exact reading.
Qualifying wins remain cumulative.[^raw][^counts]

**How often were both readings low?** I used the engine’s 4.50%
unemployment reference and 2.00% inflation target as descriptive
secondary limits. These did not enter selection. Each column counts
wins meeting both limits per 100,000 attempts in A.[^joint][^rules]

| Search | Inflation ≤1.10%, U ≤4.50% | Unemployment ≤3.70%, I ≤2% |
| --- | ---: | ---: |
| Original | 1,291 | 10,893 |
| Nearest | 1,875 | 11,827 |
| Dynamic V1 | 4 | 37 |
| Dynamic V2 | 821 | 3,116 |
| Dynamic V3 | 4,221 | 7,766 |

I means inflation and U means unemployment. V3 led with inflation first.
Nearest led when unemployment came first and inflation also had to stay
at or below 2%. Both rankings repeated in B.[^joint]

## How to interpret the results

**Per attempt** measures the chance of starting a game and winning at
the target in this sample. A loss or unfinished game stays in the
denominator. **Per win** describes only the winning results. The
1st, 5th, 50th (median), 95th and 99th percentiles use the first
two-decimal reading whose cumulative share reaches that percentage of
wins. Minima for different indicators can come from different games.
All readings are percentages.[^scores][^counts]

**Shared wins** compare identical IDs won by all five searches. In A
there were 52,415 such inflation games and 81,447 unemployment games.
Original and Nearest each reached the targets on 19,584 and 24,220
of those games. V3 did so on 27,340 and 39,844. ML V1 is excluded.
The lookup methods share a table, so their results overlap.[^counts][^raw]

**Breadth** can mean several things. The table below separates distinct
winning sequences from the subset reaching the chosen target in A.
Each sequence includes all 12 rate moves and press answers. Different
games can produce different outcomes along the same sequence.[^raw]

| Search | Inflation paths | ≤1.10% | Unemployment paths | ≤3.70% |
| --- | ---: | ---: | ---: | ---: |
| Original | 6,411 | 5,568 | 738 | 503 |
| Nearest | 8,825 | 7,793 | 1,197 | 786 |
| Dynamic V1 | 35,920 | 180 | 18,702 | 113 |
| Dynamic V2 | 26,140 | 1,940 | 1,474 | 556 |
| Dynamic V3 | 20,912 | 16,897 | 1,404 | 1,016 |

**Planning depth.** V1 plans up to 12 meetings ahead. V2 and V3 plan
with seven meetings left for inflation and five for unemployment.
Through meeting 10, each planner tries three starting plans and changes
one meeting at a time in a single pass. At meetings 11 and 12 it checks
400 pairs and 20 actions respectively. That totals 4,848 basic checks in
V1 and 1,920 or 1,140 in V2 and V3. Counts exclude extra shock
tests and can include repeat checks. Original and Nearest use lookups.
The original study did not record how many candidates it tested.
These counts cannot establish optimality.[^methods]

### How many iterations did each method run?

Page 11 separates training and selection from the final comparison.
Each method attempted 100,000 games per goal in each of two sets.
That gives **400,000 attempts per method** and 2.4 million in total,
including losses and unfinished games.[^scores]

| Method | Development work per goal | Game evaluations per goal |
| --- | --- | ---: |
| Original | Plan trials unrecorded | 100,000 replays reused[^old] |
| Nearest | Reused Original's playbook | No extra training[^methods] |
| ML V1 | 500 rounds + 240 fine-tuning rounds | 15,348,000[^ml] |
| Dynamic V1 | 3 final settings × 100,000 games | 300,000[^v1] |
| Dynamic V2 | Full tuning count unrecorded | Unknown[^methods] |
| Dynamic V3 | 48 inflation settings + 3 retests | 780,000[^v3] |
| Dynamic V3 | 16 unemployment settings + 3 retests | 460,000[^v3] |

Original selected and checked its plans on the same replays. Its
[playbook][plans] holds 89,035 inflation entries and 29,688 unemployment
entries. These count saved situations. They cannot tell us how many
plans were tried.[^old]

ML V1 selected the models from rounds 680 and 692 for inflation and
unemployment respectively. The total includes repeated games and final
tests of 21 candidates on 200,000 games each.[^ml] Dynamic V1's count
covers only the final selection of settings.[^v1] V3 screened
each setting on 10,000 games and retested three finalists per goal on
100,000 games each.[^v3]

### Settings and evidence

V2 used the [frozen V1 settings][freeze] with two changes applied in
memory. The frozen planner and engine remain unchanged. Replay IDs select
the game and never enter a decision.[^methods]

1. After `observe` in [planner.cjs][planner], V2 played `rrrrrhhnCn`
   for inflation or `rrrrrhhnCnCcCc` for unemployment. Read two letters
   per meeting. The first letter gives the rate move and the second the
   press response. V2 saved the action in `h.a` and `plan[m]`, then
   returned it. Normal planning began at meeting 6 or 8. See the
   [action codes][codes].
2. For inflation only, the preferred final inflation floor was 1.31%
   through meeting 9, then 1.28%, 1.23% and 1.19%. Only the `floor`
   expression changed. The forecast margin, upper limit and win rules
   stayed fixed.[^rules]

### Reproduce the unrestricted V3 test

From the `research` folder, use Node.js to run the [experiment][v3].
This refreshes the [selection log][sel] and the four V3 game files in
[output/evidence][new]. The published CSVs and PDF are snapshots.

```powershell
Push-Location dynamic_search
node v3.cjs
Pop-Location
```

Expect three finalists per goal and two selected configurations.
The script prints the number of qualifying wins and losses for each
test. The original study retained only complete zero-loss plans on its
own games. Its later failures occurred on different games. V3 explicitly
removed the loss cap at selection. Every qualifying win counted once.
A tie favoured fewer losses. The engine’s win test still applied.
The lower readings achieved in lost games never qualified.[^old][^v3]

- V3 kept V2’s openings and planning horizon. It removed the two extra
  shock tests per shortlisted plan in meetings 11 and 12, replaced V2’s
  preferred inflation floor with a constant and set the extra early
  cushion to zero. It still rejects or penalises predicted violations
  of the rules. Relaxing these safeguards changed the planner’s choices.
  This comparison does not isolate the effect of each change.[^v3]
- For inflation, we used 16 final margins. Values from 0 to 0.12 in
  steps of 0.01 plus 0.16, 0.20 and 0.24 were each tested with forecast
  margins of 0, 0.12 and 0.24.
  For unemployment the same 16 forecast margins were tested with a fixed
  final margin of 0.215 and penalty weight of 1.45.[^v3]
- We tested 48 and 16 settings on IDs 120,000,001 to 120,010,000 and the
  top three per goal on 130,000,001 to 130,100,000. The selected arrays
  were `[0.03, 0, 0]` for inflation and `[0.215, 0.03, 0, 1.45]` for
  unemployment. We froze these settings before scoring A and B. Both
  sets had appeared in the earlier report. They are separate from the
  tuning IDs but the comparison thresholds were known in advance.[^v3]
- For unemployment, a forecast margin of 0.04 produced 42,842 qualifying
  wins in validation, just 28 fewer than 0.03, with 2,020 fewer losses.
  The ranking used the requested unrestricted comparison. Small gaps can
  change on another set.[^v3]

### Where the rankings change

V3 led Nearest from 1.00% to 1.14% inflation in both sets and from
3.55% to 3.81% unemployment in both sets. At 1.15% or 3.82%, Nearest
moved ahead. V2 won every attempt and overtook Nearest at 1.39%
inflation in both sets, then at 3.97% unemployment in A and 3.98% in B.
These comparisons use steps of 0.01 percentage points.[^counts]

## Conclusion | What does Dynamic Search do best?

FedSim is a **constrained optimisation problem**. We want to lower an
economic reading while staying within the winning limits. Dynamic
Search lets us choose how much risk to take in pursuit of that goal.
The score guides it towards promising plans. A safety margin makes a
plan close to a losing boundary less attractive. Original and Nearest
use saved decisions. Adjusting their tolerance for risk would require
changing the lookup rules or rebuilding the playbook.[^methods][^v3]

- **When winning comes first, choose V2.** V1 and V2 won every attempt
  in both sets. V2 reached the two comparison targets more frequently.
  The result cannot guarantee a win on every future game.[^scores][^counts]
- **For frequent wins at the tight targets, choose V3.** In A it won
  42,265 games at or below 1.10% inflation and 43,264 at or below 3.70%
  unemployment. It also lost 20,832 and 10,958 games respectively.
  Its planning horizon was the same as V2’s.[^counts][^scores][^v3]
- **When both readings matter, compare the pair.** With unemployment
  first, Nearest won 11,827 games in A with unemployment at or below
  3.70% and inflation at or below 2.00%. V3 won 7,766. With inflation
  first, V3 led 4,221 to 1,875 at the 1.10% inflation and 4.50%
  unemployment limits. The rankings repeated in B.[^joint]

### Changing course and finding the optimum

On replay 150,000,008, Dynamic V1 initially planned a half-point cut
at meeting 10. It cut the rate to 3.75% at meeting 9, held at 3.75%
at meeting 10 and raised it to 4.00% at meeting 11. Its decisions can
change direction as new readings arrive.[^trace]

A **local optimum** is a plan that no small change improves. A **global
optimum** is the best result any permitted strategy can achieve for a
specified objective. V1 to V3 try several starting plans, but they do
not deliberately accept worse plans to escape a local optimum. They can
miss better sequences. The 1.00% floor proves a lower bound for one
winning inflation reading. It does not tell us the best possible average,
frequency of low wins or combination of both readings.[^methods][^rules]

[^ml]: [Neural network][network], ten groups of 31 weights and three
    initial output weights. [Training code][train], both training loops.
    See the training logs for [inflation][prices] and [unemployment][jobs].
[^v1]: [Dynamic V1 selection][select], three settings per goal.
[^example]: [A game files][games] and [V2 and V3 records][new], ID
    150000008 in the inflation files. [Win conditions][rules], lines
    155-164.
[^trace]: Inflation V1 replay 150000008 with the [frozen settings][freeze].
    At meeting 1 the [planner][planner] held the tentative sequence
    `rh hh hh hh hh hh hr Cr Cr Cr rr rc` when inspected before playing
    its first action. The [recorded path][games] in `dynamic-p.csv.gz`
    was `rh hh hr hr hh hh hr Cn Cr hr rr rc`. See [action codes][codes]
    and [initial rate][rules], line 79.
[^v3]: [V3 experiment][v3] and [all settings and results][sel].
[^joint]: [Joint outcomes][joint] and [engine references][rules], lines 7-10.
[^old]: [Original study][old], section “How the search worked”.
[^counts]: [Counts and denominators][freq]. Filter by `first_id`.
[^scores]: [Wins, losses, unfinished games and distributions][scores].
[^raw]: [Existing A records][games] and [V2, V3 and B records][new].
    File names use `exact`, `nearest`, `dynamic` (Dynamic V1), `v2`
    (Dynamic V2), `v3` (Dynamic V3) and `v1` (ML V1). The suffix `p`
    means inflation and `u` means unemployment. New file names start with
    the first replay ID.
    Match `id`, keep `result = won`, then count distinct `path` values.
[^methods]: [Lookup and model rules][bench], [planner][planner],
    [policy inputs][play] and the V2 settings in this report.
[^rules]: [Engine][rules], lines 143-164. Final and forecast inflation
    must be 1% to 3%, unemployment at most 5.9% and final trust at
    least 35. The engine judges the unrounded forecast.

[pdf]: output/pdf/FedSim-explained.pdf
[freq]: output/low-readings.csv
[scores]: output/winning-games.csv
[games]: dynamic_search/games/
[new]: output/evidence/
[bench]: dynamic_search/benchmark.cjs
[planner]: dynamic_search/planner.cjs
[freeze]: dynamic_search/freeze.json
[codes]: dynamic_search/lab/dist/policy.js
[play]: dynamic_search/play.cjs
[rules]: dynamic_search/lab/dist/engine/rules.js

[v3]: dynamic_search/v3.cjs
[sel]: output/v3-selection.json
[joint]: output/joint-readings.csv
[old]: https://github.com/zhonecloud-sketch/prototypes/tree/3a9f66c/fedsim
[network]: dynamic_search/lab/dist/network.js
[train]: dynamic_search/lab/training/train.cjs
[prices]: dynamic_search/lab/training/prices-training.json
[jobs]: dynamic_search/lab/training/jobs-training.json
[plans]: dynamic_search/lab/dist/plans.js
[select]: dynamic_search/select.cjs
