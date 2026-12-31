# FedSim for Windows

[Read the 12-page report][pdf] ·
[Open the Python launcher](FedSim.py) ·
[Explore the results](research/README.md)

Can a central bank push inflation or unemployment lower while still
winning the game? Try a year of rate decisions yourself, then compare
the strategies on the same replay.[^app]

## Play on Windows

Save [FedSim.py](FedSim.py) using **Download raw file** on GitHub. The
launcher needs Python 3.11, an internet connection and Brave, Chrome
or Edge. Open PowerShell in the folder containing the file. Run the
first command once and the second whenever you want to play.[^app]

```powershell
py -3.11 -m pip install playwright==1.60.0 Pillow
py -3.11 FedSim.py
```

Choose a browser and a replay from 1 to 100,000. Select **Start game**.
The game appears on the right. Use **Play again** with the same replay
number to compare the modes.[^app]

| Mode | What happens |
| --- | --- |
| Manual | You set the rate and answer the press. |
| ML solution | A trained machine learning model plays. |
| Search & optimization | Original Search follows its playbook. |

For autoplay, pick **Inflation** or **Unemployment**. Try replay **42**
with unemployment first. In the [original benchmark][bench], ML finished
at 4.37% unemployment and Original Search at 3.89%. Live results can
change if the online game or strategy changes.[^app]

## Read the study

The [report][pdf] compares how often each approach wins with low readings
on two sets of 100,000 games per goal. Nearest Search and Dynamic Search
V1 to V3 run in the research simulation. The launcher offers the three
modes above. The research replay IDs are outside its range.[^study]

- [Methods and conclusions](research/README.md)
- [Wins, losses and paired minimums](research/output/winning-games.csv)
- [Frequency by threshold](research/output/low-readings.csv)
- [Games meeting both targets](research/output/joint-readings.csv)

## Check the simulation

With the complete folder and Node.js 24, run these offline checks in
PowerShell from `fedsim`. Use **Code → Download ZIP** on GitHub to keep
the original line endings. The tests check files byte for byte.[^tests]

```powershell
Push-Location research/dynamic_search
node lab/tests/benchmark.cjs
node verify.cjs
Pop-Location
```

The first check runs 400,000 games, including 200,000 historical search
sequences. The second replays 800,000 recorded attempts for Original,
Nearest, ML V1 and Dynamic V1 in the first research set. See the
[research guide][study] for the V2 settings and the V3 experiment.[^tests]

[^app]: [Launcher](FedSim.py), [live game][game] and [autoplay][player].
[^study]: [Research methods and replay sets][study].
[^tests]: [Benchmark test][test], [replay checks][verify] and
    [engine loader][engine].

[pdf]: research/output/pdf/FedSim-explained.pdf
[study]: research/README.md
[bench]: research/dynamic_search/lab/dist/benchmark.json
[test]: research/dynamic_search/lab/tests/benchmark.cjs
[verify]: research/dynamic_search/verify.cjs
[engine]: research/dynamic_search/lab/tests/engine.cjs
[game]: https://monetary.gameanything.cc/game/index.html?lang=en
[player]: https://fedsim-policy-lab.zhonecloud.chatgpt.site/player.js
