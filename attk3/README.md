# ATTK III · Dynamic councils

Each computer ruler can change policy, pick a rival, negotiate and choose tactics as the campaign changes. The human player keeps control of their court.

## Play or observe

1. Open [ATTK III](index.html).
2. Open the campaign menu.
3. Select **New campaign**.
4. Select **Dynamic** under **Computer rulers**. This is the default for a new session.
5. Choose your ruler or select **Observe all powers**.
6. Select **Start new campaign**.

In observer mode, open **Strategy**. Select a ruler to see their personality, current objective and reason. **Court memory** shows captures, losses, withdrawals and the latest event. A human player can see the traits of rival rulers. Their private objectives and memories stay hidden.

Select **Classic** for the original computer decisions. Both modes use the new succession rules. Saved campaigns keep their mode. Saves made before this update use Classic. Switching rulers keeps the campaign and resets the automatic battle and diplomacy switches as before.

## Decisions

[The engine](engine.js) sends observations to [the council](council.js). It reviews each computer court at the start, every five days and before each monthly diplomatic meeting. The five-day checks are staggered. The council also responds when envoys arrive and armies meet.

- **Personality.** Risk affects the strength required to attack. Cooperation affects agreements and calls for aid. Patience sets a limit on how long to pursue a stalled muster. The 31 starting rulers and five additional heirs have distinct profiles.
- **Memory.** Each court records outcomes by rival. A failed expedition reduces the appeal of that front for a time. Further setbacks extend the delay. A capture clears it. A recent attack, broken pact or loss of territory changes how the court weighs a rival. The court retains its history when an heir takes power. The heir chooses a new objective.
- **Strategy.** A ruler compares nearby troop strengths, commanders, stored grain, local gold, fortifications and relief columns. Small courts can take an exposed district. An army near the mandate switches to defence when it reaches the required territory.
- **Diplomacy.** Courts can seek trade against a common threat, negotiate a truce, answer a call to arms or seek the allegiance of a smaller neighbour. The game applies the original diplomatic conditions, treaty locks and historical events.
- **Battle.** A commander checks the visible odds, the revealed gate threshold, supplies and reinforcements. The engine resolves attacks and ambushes. A manual player decision takes precedence.

The council has no game number, random generator state or library of opening moves. It does not simulate a future battle. The engine still uses its normal random draws to run the world and resolve combat.

## Coalition warfare

Open **Strategy** in observer mode. Select a ruler. A joint campaign shows the partner, the common enemy, the two target districts and the window for action. Open **Armies** to see the assembly points.

Two dynamic courts can coordinate against the largest power. Each court must agree to the plan. Both must have access to the enemy. They need safe passage or an alliance with each other. They pick separate districts. They normally wait 21 days for the muster. A rival with an active mandate streak can trigger an immediate response. A truce, change of command or shift in control can cancel the operation. An order alone cannot start a war.

A dynamic court can commission up to three separate offensives. It needs enough districts, troops, officers and roads. Each base supplies its own commander, payroll, grain and troops. The court checks each order again after the previous army leaves. Commanders can choose different enemies. Near victory the court looks for quick gains. Once it reaches the mandate threshold, it reinforces vulnerable districts.

## Succession and officer loyalty

The campaign uses its existing dates for ruler deaths. The 200 campaign can now reach Liu Biao’s succession in 208. No officer is guaranteed to overthrow a named ruler.

1. Open **Strategy** after a ruler dies.
2. Check the allegiance review date and each officer’s loss of loyalty.
3. Select a district to open **District orders**.
4. Select an officer under **Officer reward**.
5. Set a monthly limit that the district can afford.

The heir starts at 100 loyalty. Other officers lose personal loyalty, including those in the field. The loss depends on the rulers’ command and governance, the officer’s ability, family ties, local strain, prestige and realm size. The family check uses the first word of a name. It is an approximation.

Governors make rewards before the review, 30 days after the death. The court can face one challenge at that review. The usual monthly checks for desertion and defection also apply after the review.

- Below 65 loyalty, a provincial commander or governor with troops may declare independence. The district keeps its garrison and stores. The rebel starts a new court at war with the former ruler.
- A senior officer in the capital may depose a weak heir. The court keeps its territory. A coup starts a new dynasty and resets its mandate streak.
- Below 50 loyalty, an officer may defect to a neighbouring court. An officer in the field must leave the army behind.

The human player keeps control of the court after a coup. Select **Switch ruler** to lead a new independent court. A saved campaign retains the review, operations, dynasties and new courts.

## Benchmark and checks

See the [benchmark report](benchmarks/REPORT.md), [300 game records](benchmarks/updated/games.csv), [individual court records](benchmarks/updated/courts.csv) and [succession records](benchmarks/updated/successions.csv).

Run the following commands from the prototypes root with Node.js 24. They use only built-in Node.js modules.

Test the six scenarios, save files, manual play and decision rules.

```sh
node attk3/benchmarks/check.cjs
```

Verify the recorded data and recalculate the summary.

```sh
node attk3/benchmarks/summarise.cjs
```

Compare with the previous AI on the same 100 starts. Use an unused output folder. The harness checks the archived records before it starts.

```sh
node attk3/benchmarks/compare.cjs matched-councils --matched
node attk3/benchmarks/summarise.cjs matched-councils
```

Repeat all three tests with the current code and recorded game numbers.

```sh
node attk3/benchmarks/compare.cjs repeat-councils attk3/benchmarks/updated/manifest.json
node attk3/benchmarks/summarise.cjs repeat-councils
```

Draw 100 fresh game numbers and run all three groups.

```sh
node attk3/benchmarks/compare.cjs new-councils
node attk3/benchmarks/summarise.cjs new-councils
```

The engine accepts a fifth argument to `create`. Use `{ai:'dynamic'}` for all computer rulers, `{ai:'classic'}` for the original councils, or `{ai:1}` for only court 1. Court numbers depend on the scenario. In Before Red Cliffs, court 1 starts with Liu Bei. The separate Liu Bei optimiser uses `legacySuccession:true` to replay its previous games. The three benchmark groups all use the current succession rules.

Creator · zhone
