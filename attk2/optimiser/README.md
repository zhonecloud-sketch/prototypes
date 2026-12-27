# North Song campaign optimiser

[Play online](https://zhonecloud-sketch.github.io/prototypes/attk2/optimiser/) · [Start North Song on macOS](../Start%20North%20Song.command) · [ATTK2 rules](../docs/README.md) · zhone

## Play

1. Open the [online campaign](https://zhonecloud-sketch.github.io/prototypes/attk2/optimiser/) and select **Autoplay**.
2. Select **Pause** to inspect the next order. Open **Decision details** to see the court’s assessment.
3. Select **Step month** to issue all orders for one month. The court can make several peace offers in that month.
4. Select **Resume** to continue.
5. Check **Campaign result** at the deadline. The game's **Menu** also shows the winner.
6. Select **Save log** to download the orders, strategy changes, annual standings and verdict in JSON.

**Follow Song** centres the map on the capital and nearby borders. Small screens start in this view. **World view** restores the overview.

**Max** runs every month and redraws the map between batches. A full campaign can take several minutes. Switching tabs pauses autoplay. Select **Resume** when you return. **Restart** resets the same plan and seed to January 1000.

The standard game uses historical Earth and the seed `first-age`. It starts in 1000 CE with 117 realms. The optimiser selects the realm with ID `song`, then uses the court's rename field to call it **North Song**. Emperor Zhenzong starts in Bianjing with 38 provinces. The optimiser tracks that founding realm through successions.

The time limit is 1,000 years. The realm with the most land in January 2000 wins. The game uses province area and breaks ties by population. Autoplay stops if North Song falls. It never switches to a successor state or another power.

## How Dynamic plays

**Dynamic** starts every new campaign unless you choose another plan. It makes a new decision each month. It checks the position again after each peace or tribute reply. It uses the live game and past standings. It has no list of moves for a given seed.

The main panel shows the next order and its reason. Open **Decision details** for the goal, current forces, treasury, land trend and research choice. Open a recent order to see why the court chose it. **Recent strategy changes** shows the last six changes of goal or research priority.

| Question | What the court checks |
| --- | --- |
| Can North Song hold the lead? | Compare land with the largest rival. Track changes in the margin over the last two to three years. Project a falling margin up to 18 months ahead. Allow for exposed provinces, revolts and low stability. |
| Which land can it claim? | Search several routes from the current frontier. Score the land gained, the number of claims and nearby competitors. Look further ahead when the army is ready and time allows. |
| Can a new front help? | Check truces and legal deployments. Estimate travel time, local forces, battle odds and likely land gained. Taking land from the largest rival also reduces that rival’s share. |
| Can it afford the war? | Compare the army with its capacity. Estimate 18 months of wartime costs and income. Weigh existing enemies against spare strength. There is no fixed cap on the number of fronts. |
| When should it seek peace? | Check threatened provinces, stalled attacks, remaining troops, funding, succession, border alliances and the remaining lead. Seek terms where they can protect land or free troops. |
| Can tribute help? | When funds run low, check eligible distant realms. Ask up to one for tribute each month. The other ruler can refuse. |
| What should it research? | Compare the military gap, farm capacity and ability to pay for the army. Choose military, farming or economy. The game finishes the current project before it starts another. |

The court also tracks North Song’s own territory over about five years. If losses at that rate could erase its advantage within five years, it looks for an attack that can recover land. This check can trigger while North Song still ranks first.

The court normally favours unclaimed land. In the last 18 months, it checks whether that path can close a projected deficit. It can switch to a reachable attack if the expected gain is greater. It avoids new wars when the lead looks safe near the deadline.

The court uses **Expansion** to claim a province. It returns to **Defensive** before the month advances. This keeps control of war declarations with the optimiser. The game handles troop movements, combat, revolts and succession. Estimated travel times and battle odds can change as troops move.

The log records orders in `orders`. It records each change of goal or research priority in `reviews`. Land margins use percentage points. The fields `eta` and `remaining` use months. The fields `odds`, `readiness` and `cover` are ratios.

## Recorded results

The game awards each victory. The table shows the final land share on `first-age`. [Recorded standings](results.json) include the winner and the largest rival at each deadline.

| Plan | 25 years | 100 years |
| --- | ---: | ---: |
| Dynamic | 13.75% · won | 14.92% · won |
| Direct claims | 10.60% · lost | 34.26% · won |
| Open routes | 7.10% · lost | 12.01% · won |
| Hold the lead | 7.10% · lost | 24.89% · won |

In the 1,000-year trial, Dynamic won with 46.44% of world land. Galunas came second with 15.77%. During this trial, the route calculation changed to reuse supply regions and cached paths. The game continued with the same armies and orders. The comparison plans have fresh records for 25 and 100 years. Use **Run search** to compare all four over 1,000 years.

Dynamic won 9 of 12 short games against the updated AI. It lost on `first-age-04`, `first-age-07` and `bianjing`. The other seeds were `first-age`, `first-age-02`, `first-age-03`, `first-age-05`, `first-age-06`, `first-age-08` through `first-age-10` and `north-song`.

Each AI opponent now plans routes, checks projected wartime costs and estimates troop arrival times. North Song and the other realms use the same calculations for these checks. Other rulers also respond to the deadline. A 25-year game can therefore end differently from the first 25 years of a longer game, even with a fixed plan.

The 25-year and 100-year records show annual standings. A 1,000-year record shows standings every ten years. The browser log includes annual standings for every time limit.

## Compare plans

1. Select **New campaign**.
2. Enter a seed or select **Next seed**.
3. Choose a time limit.
4. Select **Load paused**.
5. Select **Run search** to simulate four campaigns. The map stays paused.
6. Compare the final land shares and leads over the largest rival.
7. Use the slider to review the selected plan when it has a recorded result.
8. Select **Play** on a row to start that plan from January 1000.

A win takes priority. A larger lead breaks ties. The optimiser then prefers more land and uses the displayed strategy menu order for exact ties. Search results stay in the current tab until reload. Search leaves the live strategy in place.

The three comparison plans use military research, offer peace to attackers and allow up to two active wars before they stop declaring new ones. **Direct claims** takes the largest adjacent province. **Open routes** searches up to 12 claims ahead. **Hold the lead** also pauses new attacks during a revolt or when North Song has a large lead and faces a border alliance or holds over 32% of all land.

## Implementation

The online version runs in your browser. For local play on macOS, open the `attk2` folder in Finder. Double-click **Start North Song.command**. The launcher requires Python 3. Keep the Terminal window open during play. The default port is 8747. If another service uses that port, use the URL in Terminal.

Keep the `optimiser` folder inside `attk2` beside `assets` and `attributes`. The optimiser loads the original game in a frame. The game gives that frame access to the current campaign and display controls. The optimiser submits the normal setup and allegiance forms. It pauses the built-in clock and runs the game's own monthly update. The live campaign, worker and command-line search use the same policy.

The optimiser compares a checksum of the simulation, rules, atlas and strategy files with the saved results. If they change, run a fresh search. The optimiser never writes the winner, territory, random draws, troop counts or treasury. It checks the game's verdict against North Song's founding ID.

## Run from Terminal

Run these commands from the `attk2` folder. Press Control-C in the server window to stop it.

```sh
python3 optimiser/serve.py --open
```

The search uses Node.js and the game's own YAML parser. Each command below is independent.

```sh
node optimiser/search.mjs --years 25
node optimiser/search.mjs --seed first-age --years 1000
node optimiser/search.mjs --plan all --years 25
node optimiser/search.mjs --plan dynamic --years 100 --log > analysis/north-song-run.json
node --test optimiser/test.mjs
CHECK_REPLAYS=all node --test optimiser/test.mjs
```

The full replay check simulates every saved campaign. Use `CHECK_REPLAYS=25` to check the short games only. The default plan is `dynamic`. The other plan IDs are `frontier`, `passes` and `reserve`. Use `--plan all` to compare them.

The optional browser check uses Playwright and Chromium. Start the local server first. Use its URL in the command. Add `--search` to run the four-plan comparison.

```sh
NODE_PATH="$(npm root -g)" node optimiser/check-browser.cjs http://127.0.0.1:8747/ --search
```
