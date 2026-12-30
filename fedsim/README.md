# FedSim benchmark

To watch the original [AGX game][agx] in English, download the [Python
runner][runner] from Sites. With Chrome and Python 3.11 or newer installed,
run these commands in the folder containing `FedSim.py`.[^live]

```sh
python -m pip install playwright
python FedSim.py
```

On Windows, use `py -3.11` in place of `python` if needed. Install Playwright
once. Start the runner each time you want to play live.[^live]

In the [GitHub launcher][launch] window opened by Python, choose **Inflation
first** or **Unemployment first** and a replay from 1 to 100,000. Click
**ML solution** or **Search & optimization**. Keep the launcher open.
An ordinary browser tab offers setup and a separate [Sites replay][site].

## Expected results

Look for **Python connected** on GitHub. The original AGX game opens in a
new tab. Watch the selected button light up before each click. After 12
meetings, check the verdict in the AGX tab. Return to the launcher to play
the same replay with the other solution. Close the launcher to quit.[^live]

The separate Sites simulator includes pause, step and finish controls.
It shows final readings and the two-month forecast.[^run]

All four policies won **100,000 of 100,000** standard games each. Values
below are mean final percentages, with the priority in bold.[^data]

| Priority | Method | Wins | Inflation | Unemployment |
| --- | --- | ---: | ---: | ---: |
| Inflation | Neural network | 100,000 | **1.6258133%** | 4.8963748% |
| Inflation | Search | 100,000 | **1.0880500%** | 4.7584970% |
| Unemployment | Neural network | 100,000 | 2.4521969% | **4.2284313%** |
| Unemployment | Search | 100,000 | 2.1623517% | **3.7374011%** |

## How the comparison works

**Live play.** Python runs on your computer. The GitHub page passes the
chosen method, priority and replay to the runner. A separate Sites tab
evaluates the policy on live readings. Python clicks the actual AGX rate
and press buttons through Playwright, a browser automation tool.[^live]

**Benchmark.** The table uses the Game-Anything v0.1.1 engine in the Sites
project. The benchmark runs separately from live AGX sessions.[^run]

**Machine learning (ML).** Each priority starts with its own random neural
network. Neuroevolution trains it by making small random changes to its
weights and retaining candidates that play well. The training score rewards
lower readings for the chosen priority, gives the other reading a small
weight, and penalizes losses and close calls. No FedSim plans, recorded
actions, historical results or replay identifiers enter the network. A second
training run with no original FedSim files reproduced both models and the
training logs byte for byte.[^train]

Each priority used 15,348,000 simulated games, counting repeat evaluations,
development and validation. The final selection ranked 21 candidates by
loss count on 200,000 validation games, then by the priority mean and the
other mean. Both selected models won every validation game.[^train]

**Search and optimization.** The original policy uses a fixed opening and
then looks up decisions using the history of choices, rounded inflation and
unemployment gauges, trust and news. Search used the benchmark games when
selecting its plans. The neural networks saw none of those games during
training or selection.[^search][^train]

**Scoring.** The test ran each policy on standard replays 1 through 100,000.
The official engine judged each game, including its forecast. The means use
the two-decimal readings after the last press answer. The verifier matched
all 200,000 search games against the archived decisions and results.[^data]

## What to take away

The neural networks matched the search win rate. Search finished with
**0.5377633 percentage points less inflation** under inflation first and
**0.4910302 points less unemployment** under unemployment first.[^data]

For a concrete comparison, try replay 42 with unemployment first. ML
finished at 4.37% unemployment and search at 3.89%.[^data] These results
describe this game version and replay set. Only the neural networks were
tested on games held out from strategy selection. The comparison cannot
establish which method would perform better on new scenarios.

[^live]: [Python source][src], [launcher](index.html) and [Playwright][frames].
[^run]: [FedSim][site], [game engine][engine] and [license][license].
[^data]: [Benchmark totals, model hashes and examples][results]. The Sites
    source includes the verifier in `tests/benchmark.cjs`.
[^train]: Sites source, `training/train.cjs`, `training/prices-training.json`
    and `training/jobs-training.json`. See the deployed [inflation][prices]
    and [unemployment][jobs] models and [inference code][net].
[^search]: [Original study, “How the search worked”][study].

[launch]: https://zhonecloud-sketch.github.io/prototypes/fedsim/
[runner]: https://fedsim-policy-lab.zhonecloud.chatgpt.site/download.html
[src]: https://fedsim-policy-lab.zhonecloud.chatgpt.site/FedSim.py
[frames]: https://playwright.dev/python/docs/frames
[site]: https://fedsim-policy-lab.zhonecloud.chatgpt.site/
[agx]: https://agx.cool/#/gamehub/play/monetary
[engine]: https://fedsim-policy-lab.zhonecloud.chatgpt.site/engine/rules.js
[license]: https://fedsim-policy-lab.zhonecloud.chatgpt.site/engine/LICENSE
[prices]: https://fedsim-policy-lab.zhonecloud.chatgpt.site/prices.json
[jobs]: https://fedsim-policy-lab.zhonecloud.chatgpt.site/jobs.json
[net]: https://fedsim-policy-lab.zhonecloud.chatgpt.site/network.js
[results]: https://fedsim-policy-lab.zhonecloud.chatgpt.site/benchmark.json
[study]: https://github.com/zhonecloud-sketch/prototypes/tree/3a9f66c/fedsim
