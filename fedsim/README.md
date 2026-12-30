# FedSim benchmark

Open the [launcher][launch], choose **Inflation** or **Unemployment**, and
select **ML solution** or **Search & optimization**. Keep the replay number
the same to try both strategies on the same scenario. The numbered replays
run from 1 to 100,000.[^live]

## Expected results

Each button starts one game. Watch 12 rate decisions and 12 press answers.
The run ends automatically at the result. **Change setup** returns to the
launcher with the same priority and replay number.[^live][^run]

**Sites simulation** means Sites calculated the game and your browser
is playing back the decisions. **AGX English** means a connected Python
host is clicking the original [AGX game][agx]. No installation is needed
to use the launcher.[^live][^run]

All four policies won **100,000 of 100,000** standard games each. Values
below are mean final percentages, with the priority in bold.[^data]

| Priority | Method | Wins | Inflation | Unemployment |
| --- | --- | ---: | ---: | ---: |
| Inflation | Neural network | 100,000 | **1.6258133%** | 4.8963748% |
| Inflation | Search | 100,000 | **1.0880500%** | 4.7584970% |
| Unemployment | Neural network | 100,000 | 2.4521969% | **4.2284313%** |
| Unemployment | Search | 100,000 | 2.1623517% | **3.7374011%** |

## How the comparison works

**Automatic play.** Each order goes to Sites. If a live browser is ready,
Python controls the original game through Playwright, a browser automation
tool. It closes the game browser when the run ends. If the host is offline
or busy, Sites runs the simulator in a single request. The optional live
host has its own [installation guide][setup].[^live][^run]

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
    Sites source, `server/orders.mjs` and `dist/player.js`.
[^data]: [Benchmark totals, model hashes and examples][results]. The Sites
    source includes the verifier in `tests/benchmark.cjs`.
[^train]: Sites source, `training/train.cjs`, `training/prices-training.json`
    and `training/jobs-training.json`. See the deployed [inflation][prices]
    and [unemployment][jobs] models and [inference code][net].
[^search]: [Original study, “How the search worked”][study].

[launch]: https://zhonecloud-sketch.github.io/prototypes/fedsim/
[setup]: dynamic_server/README.md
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
