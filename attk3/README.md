# ATTK III · Dynamic councils

Each computer ruler can change policy, pick a rival, negotiate and choose tactics as the campaign changes. The human player keeps control of their court.

## Play or observe

1. Open [ATTK III](index.html).
2. Open the campaign menu.
3. Select **New campaign**.
4. Select **Dynamic** under **Computer rulers**. This is the default for a new session.
5. Choose your ruler or select **Observe all powers**.
6. Select **Start new campaign**.

In observer mode, open **Strategy**. Select a ruler to see their personality, current objective and reason. **Court memory** shows the latest territorial high, captures, losses, withdrawals and the latest event. A human player can see the traits of rival rulers. Their private objectives and memories stay hidden.

Select **Classic** for the original computer decisions. Both modes use the new succession rules. Saved campaigns keep their mode. Saves that have no AI setting use Classic. Switching rulers keeps the campaign and resets the automatic battle and diplomacy switches as before.

## Liu Bei optimiser

To watch Liu Bei play the 208 campaign, double-click [Start Liu Bei.command](Start%20Liu%20Bei.command) in Finder. Keep the Terminal window open. The launcher uses Python 3 and reads the engine from this folder. It keeps the embedded game separate from your saved campaigns.

The [optimiser](optimiser/README.md) uses Classic opponents and the original succession rules to reproduce its [100 recorded games](optimiser/results/games.csv). To play with the current AI and succession rules, use **Dynamic** in the main game.

## Decisions

[The engine](engine.js) sends observations to [the council](council.js). It reviews each computer court at the start, every five days and before each monthly diplomatic meeting. The five-day checks are staggered. The council also responds when envoys arrive and armies meet.

- **Personality.** Risk affects the strength required to attack. Cooperation affects agreements and calls for aid. Patience sets a limit on how long to pursue a stalled muster. The 31 starting rulers and five additional heirs have distinct profiles.
- **Memory.** Each court records outcomes by rival. A failed expedition reduces the appeal of that front for a time. Further setbacks extend the delay. A capture clears it. A recent attack, broken pact or loss of territory changes how the court weighs a rival. The court retains its history when an heir takes power. The heir chooses a new objective.
- **Strategy.** A ruler compares nearby troop strengths, commanders, stored grain, local gold, fortifications and relief columns. Small courts can take an exposed district. An army near the mandate switches to defence when it reaches the required territory.
- **Diplomacy.** Courts can seek trade against a common threat, negotiate a truce, answer a call to arms or seek the allegiance of a smaller neighbour. The game applies the original diplomatic conditions, treaty locks and historical events.
- **Battle.** A commander checks the visible odds, the revealed gate threshold, supplies and reinforcements. The engine resolves attacks and ambushes. A manual player decision takes precedence.

The council has no game number, random generator state or library of opening moves. It does not simulate a future battle. The engine still uses its normal random draws to run the world and resolve combat.

## Coalition warfare

Open **Strategy** in observer mode. Select a ruler. The joint campaign shows the common enemy and the deadline. Each ally has a planned route and start date. After an army leaves, the report shows its launch date. Older saves can show only the target.

Two dynamic courts can agree to attack the largest power. In the 208 campaign that power must hold at least 30 districts. Both courts must agree. They need a pact or an alliance with each other. Each must have a commander, a base with supplies and a route to a different target.

- Each council checks the cost of the march and the strength of the garrison. Normally, at least one ally must already be at war with the enemy and ready to attack.
- The longer march can start after 14 days. The other ally waits up to 25 more days to reduce the gap between arrivals. During the first 50 days, each side checks that its partner can march or has already left.
- Orders last 120 days. A rival who starts to hold the mandate can trigger a response without the joint wait. These urgent orders last 90 days. Each ruler still needs a legal war order, troops, pay and grain.
- A truce, loss of a base, change of target ownership or switch to human control can cancel the plan.

A dynamic court can commission up to three offensives. Each base supplies its own commander, payroll, grain and troops. The court checks each order again after the previous army leaves. The armies can attack different enemies.

## Ending a war

The council remembers where it lost troops or traded a district with a rival. It checks nearby garrisons, possible relief and the cost of supplying a siege. It favours districts that it can defend. It keeps troops at exposed bases and gives reinforcements to vulnerable new districts.

A court with at least 12 districts reviews its strategy after a year without a new territorial high. Taking back a district does not reset the clock unless the total exceeds that high. A major loss resets the goal. The ruler looks for a weaker flank or a smaller neighbour willing to submit. The existing rules decide whether the neighbour can accept.

As a court approaches victory, it favours reachable districts and protects its new territory. A rival on the verge of victory takes priority. In the 208 observer campaign, a court wins if it holds at least 66 of 98 districts for 90 consecutive days or takes all 98.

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

See the [benchmark report](benchmarks/REPORT.md), [300 game records](benchmarks/coordinated/games.csv), [individual court records](benchmarks/coordinated/courts.csv), [joint campaigns](benchmarks/coordinated/operations.csv) and [succession records](benchmarks/coordinated/successions.csv).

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
node attk3/benchmarks/compare.cjs attk3/benchmarks/matched-councils --matched
node attk3/benchmarks/summarise.cjs attk3/benchmarks/matched-councils
```

Repeat all three tests with the current code and recorded game numbers.

```sh
node attk3/benchmarks/compare.cjs attk3/benchmarks/repeat-councils attk3/benchmarks/coordinated/manifest.json
node attk3/benchmarks/summarise.cjs attk3/benchmarks/repeat-councils
```

Draw 100 fresh game numbers and run all three groups.

```sh
node attk3/benchmarks/compare.cjs attk3/benchmarks/new-councils
node attk3/benchmarks/summarise.cjs attk3/benchmarks/new-councils
```

To repeat the extra checks on joint campaigns, export the previous engine from the prototypes repository. The replay checks both versions against the scored games. It writes a new CSV file.

```sh
archive_dir=$(mktemp -d)
git archive f8acc25dd95556d6500090483627500278f0b3e2 attk3/engine.js attk3/council.js attk3/world.js | tar -x -C "$archive_dir"
node attk3/benchmarks/fronts.cjs "$archive_dir/attk3" "$archive_dir/fronts.csv"
cmp "$archive_dir/fronts.csv" attk3/benchmarks/coordinated/fronts.csv
```

The engine accepts a fifth argument to `create`. Use `{ai:'dynamic'}` for all computer rulers, `{ai:'classic'}` for the original councils, or `{ai:1}` for only court 1. Court numbers depend on the scenario. In Before Red Cliffs, court 1 starts with Liu Bei. The separate Liu Bei optimiser uses `legacySuccession:true` to replay its previous games. The three benchmark groups all use the current succession rules.

Creator · zhone
