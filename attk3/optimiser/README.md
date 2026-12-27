# Liu Bei optimiser for ATTK III

Play **Before Red Cliffs** from Xinye on 1 March 208 CE. The council makes decisions during play. It uses the local game engine and leaves the original game files and saves alone.

The standalone optimiser keeps the original succession rules and Classic opponents for comparison with the original sample. For the new dynamic opponents, open [ATTK III](../index.html). Select **Dynamic** when you start a campaign.

## Results

**Liu Bei won 6 of 100 random games (6%).** All six victories came from holding at least 66 of 98 districts for 90 days in a row.

| Outcome before succession | Games |
| --- | ---: |
| Liu Bei won | 6 |
| No winner by day 5,489 | 94 |
| Another ruler won | 0 |
| Liu Bei lost his last district | 0 |

The median final count was 41 districts. The range was 11 to 69. In game 56, Liu Bei held 66 districts for 89 days. That game counted as a non-win.

The test stopped each game at the first game verdict or at the end of day 5,489. Liu Shan takes power on the next day, 1 June 223. A win required a game verdict for Liu Bei while he still ruled. The game also accepts control of all 41 traditional cities.

The benchmark used 100 different game numbers. It drew them uniformly from the 32-bit range after development. It saved the numbers and code hashes before the first game. Each game had one scored attempt. Every game used the same decision rules. The rate describes this sample in the 208 scenario.

- [All game results](results/games.csv) include the game numbers, final districts, mandate streaks and decision counts.
- [Test manifest](results/manifest.json) lists the inputs and SHA-256 hashes.
- [Replay settings](results/replay.json) pin the updated engine in Classic mode. The original test manifest stays unchanged.
- [Summary](results/summary.json) gives the outcome totals and district counts.

## Play

1. In the `attk3` folder, double-click [Start Liu Bei.command](../Start%20Liu%20Bei.command) in Finder. Keep Terminal open.
2. Select **Autoplay** to watch the campaign. Select **Finish now** to run at full speed.
3. Open **Strategy** to check the current objective, supplies and border courts.
4. Open **Council log** to read the reasons for each decision.
5. Select **Export CSV** to save the full log.

Select **Game** to start a random game or enter a number from the CSV’s `seed` column. **Restart** returns to the start of the same game. A reload also restarts it. The number lets the engine recreate the initial conditions and events. The council receives no game number.

With the server running, open the [local game](http://127.0.0.1:8745/) or [game 26](http://127.0.0.1:8745/#seed=2592435260). Select **Finish now** to see game 26 win on day 5,130. [Game 1](http://127.0.0.1:8745/#seed=3996289828) ends at the deadline with 34 districts.

Use **Pause** to stop the clock. Select **Step 30 days** to play one month. Open a city or an army to pause and inspect the map. Select **Resume** to close the panel and continue. The original game council chooses the exact march route and commander.

## How Liu Bei decides

[The campaign adapter](campaign.js) advances one live game. It checks the state at least once every five days and just before monthly reviews. It handles each offer and battle when the game pauses. It sends a separate observation to [the decision rules](policy.js).

- **Economy.** Liu Bei checks grain, gold and farm labour. A shortage can stop an attack. He fortifies the realm when he holds enough districts for the mandate.
- **Military.** He ranks border courts by local troop strength, provisions, commanders and enemy strength. He gives a muster time to form. He can change fronts if it stalls. A large realm can use several armies when the game permits this.
- **Diplomacy.** He checks allies, active wars and approaching armies. He can request peace, accept a transfer or keep his own districts. Starting on day 4,500, the game checks for offers of allegiance every 180 days. He assesses eligible neighbours at each review.
- **Battle.** He uses the displayed gate threshold, troop counts, relief columns, grain and current odds. A strong force can rush. A weaker one can lay siege, set an ambush or withdraw.

The council remembers the current muster and recent delays. It uses no stored routes, test results or future game states. It never plays a trial battle. Only the game resolves uncertain events. Repeating a game produces the same decisions when the observations and history match.

## Local checks

The launcher needs Python 3. It reads the game from the parent `attk3` folder. It checks the UI, engine and world files. It adds the board controls in memory. The embedded game uses private storage and keeps audio off. The server listens on the local machine. It tries port 8746 if 8745 is in use.

Run the following commands from the root of the prototypes repository. The checks use Node.js. The recorded run used Node 24.11.1.

Start the server. Press Control-C to stop it.

```sh
python3 -B attk3/optimiser/serve.py --open
```

Check the files and results. Test decisions under different conditions. Replay one win and one timeout with access to hidden state blocked outside game actions.

```sh
node attk3/optimiser/check.cjs
```

Run the same checks on every recorded game.

```sh
node attk3/optimiser/check.cjs --all
```

Start a fresh test of 100 random games. The command creates a new folder under `attk3/optimiser/results`.

```sh
node attk3/optimiser/benchmark.cjs
```

Repeat the recorded sample in a new folder. Use an unused folder name.

```sh
node attk3/optimiser/benchmark.cjs attk3/optimiser/results/repeat-100 attk3/optimiser/results/replay.json
```

Creator · zhone
