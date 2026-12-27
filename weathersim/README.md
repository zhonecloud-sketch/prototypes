# SkySim forecast optimiser

[Open SkySim](http://127.0.0.1:8741/skysim/) · [Manual guide](index.html) · [Tomorrow’s Sky on AGX](https://agx.cool/#/gamehub/play/weather) · Standard game v0.1.1 · zhone

## Run the game

1. Double-click [Start SkySim.command](Start%20SkySim.command) in Finder.
2. Keep the Terminal window open while you play.
3. Choose a season from 1 to 100,000.
4. Select **Maximise trust** for a perfect replay.
5. Select **Open game**. SkySim starts the local game at day 1. It plays the selected plan, including any edits.
6. Select **Pause** to check the next choice.
7. Select **Step** to take one action. Each day needs a temperature choice and a weather flag.
8. Select **Resume** to continue. You can change the speed from ½× to 4×.
9. Check the final Trust and the game’s verdict. On a narrow screen, select **Results** in the player.

Close the player to stop a run. The guide keeps its place. The player controls only the local game. It sends no scores or actions to AGX.

- **Run replay** starts the number you enter. You can use it while paused or after the game ends. Edits apply only to the current season.
- **Next season** starts a new season with the same strategy. The game’s **New season** button does the same.
- **Try steady temperature** or **Try maximise trust** compares plans on the same season. After an edited run, use **Run without edits** to see the difference.
- **View this plan** opens the completed run in the guide. SkySim asks before it replaces saved edits.

## Choose a strategy

| Strategy | What it uses | How it chooses |
| --- | --- | --- |
| Maximise trust | Known outcomes for the selected replay | Check all 15 pairs each day. Keep the pair that gives the most Trust. Break ties with correct flags, then correct temperatures. |
| Steady temperature | Known weather for the selected replay | Choose **Same temperature** every day. Pick the best of the five weather flags. |
| Clues only | Day number and the 18:00 readings | Use humidity, pressure, pressure change, temperature, clouds and Westbrook. This estimate can miss. |

The first two strategies use the answer key for a replay. The season number selects a fixed weather schedule. A forecast never changes the weather. More Trust today cannot reduce the score for the same choices tomorrow. So the best daily pair also gives the highest final Trust.

A standard season starts with 6 Trust. A correct flag earns 2. A correct temperature earns 1. Three days give double points. The game caps Trust at 60. A perfect plan earns 57 points before the cap. A wrong weather group halves Trust after the score change. Zero ends the season. Win by finishing day 16 with at least 24 Trust.

**Clues only** chooses each pair from the visible readings. SkySim uses the replay outcomes separately to show what that plan would score. If your season number is unknown, select **Check my readings**. Copy your game’s readings at 18:00. Select **Get forecast**. This leaves the plan unchanged.

## Play by hand

1. Open [index.html](index.html) for the six saved seasons, or use the launcher for all seasons.
2. Match your season to the game. A fresh standard game starts at 1. Each **New season** advances the number.
3. Select your day in **Season plan**.
4. Choose the indicated temperature in the game.
5. Raise the named weather flag. **Same as today** on the flag screen copies today’s weather.
6. Select **Next day** after the game scores the forecast.

You can change either choice in the guide. SkySim updates the score for the rest of the season. **Undo edit** restores one day. **Start over** clears only the selected season and strategy. **Results** compares the original plans with your edits. **Export plan CSV** saves the selected plan and the score for each day.

The browser saves your place and edits for each plan when local storage is available. It keeps up to 20 completed runs and shows the latest six. Each browser and port has separate storage.

## Test results

The official offline game scored all 42 runs as wins. The table shows final Trust for the same 14 seasons under each strategy.

| Season | Maximise trust | Steady temperature | Clues only |
| ---: | ---: | ---: | ---: |
| 1 | 60 | 48 | 60 |
| 2 | 60 | 49 | 59 |
| 3 | 60 | 52 | 60 |
| 4 | 60 | 51 | 58 |
| 5 | 60 | 49 | 60 |
| 6 | 60 | 49 | 46 |
| 7 | 60 | 51 | 60 |
| 17 | 60 | 55 | 60 |
| 123 | 60 | 50 | 32 |
| 1,001 | 60 | 48 | 45 |
| 9,918 | 60 | 51 | 59 |
| 41,821 | 60 | 49 | 60 |
| 99,999 | 60 | 48 | 33 |
| 100,000 | 60 | 48 | 44 |

Maximise trust got all 224 flags and all 224 temperatures right. Steady temperature got all 224 flags right. Clues only got 218 flags right. The clues came in part from the first six seasons. These results cover the sample. They do not guarantee a win on a new season.

The tests also checked two edited plans. One finished with 25 Trust. The other lost on day 2. The player checks the turn, readings and legal actions before it moves. It stops if the game changes unexpectedly or if a score differs from the plan.

The earlier [browser log](14-games.md) covers 14 separate plays across six seasons, including replays. The [original guide](rules-and-strategy.md) lists the exact moves for those seasons.

## Launcher and checks

Keep the whole `weathersim` folder together. The Python 3 launcher reads the original game, licence and credits from `offline/weather-0.1.1.zip`. It checks the SHA-256 digest before use. The app runs offline. If the ZIP is missing or damaged, the launcher uses curl to download the [official offline ZIP](https://hub.gameanything.cc/gamehub/downloads/5d9248d47025cbdf7d5069feebeb3bd8811eed68219b64c2f3234263a317b894.zip).

The launcher serves SkySim and the game on this computer only. It tries port 8741 first, then 8742. Use the address in Terminal. Press Control-C in that window to stop the server.

Run these commands from the `prototypes` folder. Use this command to start SkySim from Terminal.

```sh
python3 -B weathersim/serve.py --open
```

To supply your own copy of the official ZIP, use this command with its path.

```sh
python3 -B weathersim/serve.py --prepare --archive /path/to/weather.zip
```

Use Node.js and unzip to run the checks. The test command plays 42 local strategy runs and two edited runs. It also checks two stop conditions.

```sh
node weathersim/test.cjs
```

Use this command to rebuild the six saved seasons. It checks all 96 pairs against the original guide before writing `examples.js`.

```sh
node weathersim/examples.cjs
```
