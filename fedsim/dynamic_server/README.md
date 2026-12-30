# Install the optional FedSim live AGX host

For a Sites simulation, open the [launcher][launch] and choose either
strategy. The simulation starts and stops automatically. Only operators
connecting a browser to the original AGX game need this guide.[^api]

Run these commands on a host with Python 3.11 and Chrome. Use a dedicated,
unprivileged account.[^runner]

```sh
python -m venv .venv
. .venv/bin/activate
python -m pip install playwright==1.60.0
curl -fSLo FedSim.py https://fedsim-policy-lab.zhonecloud.chatgpt.site/FedSim.py
```

On Windows, create the environment with `py -3.11 -m venv .venv` and
activate it with `.\.venv\Scripts\Activate.ps1` in PowerShell. Use
`curl.exe` to download the script.[^venv]

Set `RUNNER_KEY` to the same private random value in the server process
environment and the Sites project's production secrets. Redeploy the
Sites Worker after adding the secret. Keep the key out of Git, browser
code and command history. Start the runner in the environment above.[^api]

```sh
python FedSim.py
```

## Check the installation

Expect `Waiting for FedSim orders`. Choose **Unemployment**, replay **42**
and **Search & optimization** in the [launcher][launch]. Check for **AGX
English** above the original game. After meeting 12, expect **Won** with
**2.33% inflation** and **3.89% unemployment**. Timing varies with the
connection to AGX.[^runner][^data]

## How it works

The launcher submits the method, priority and replay to Sites. The Python
service checks for orders over HTTPS. It starts a new Python process with
a fresh Chrome session for each accepted order. Playwright is the library
that clicks the original English AGX buttons. Sites relays the current
game view to the visitor. The server needs no inbound port.[^api][^runner]

## Keep it online

The per-game Python process exits and Chrome closes at the end of each
run. The listener stays available for the next order. Stop the listener
with Ctrl+C after the game ends. Only one live game runs at a time.
**Sites simulation** appears if the listener is offline or busy. If the
console reports `Sites unavailable`, check connectivity and confirm that
the secrets match.[^api][^runner]

[^runner]: [Python service][src] and [browser automation][pw].
[^venv]: [Python environments][env].
[^api]: Sites source, `server/orders.mjs`, `drizzle/0000_orders.sql` and
    `drizzle/0001_browser_ready.sql`.
[^data]: [Replay 42 in the benchmark][data], under `search-jobs`.

[launch]: https://zhonecloud-sketch.github.io/prototypes/fedsim/
[src]: https://fedsim-policy-lab.zhonecloud.chatgpt.site/FedSim.py
[env]: https://docs.python.org/3/library/venv.html
[pw]: https://playwright.dev/python/docs/browsers
[data]: https://fedsim-policy-lab.zhonecloud.chatgpt.site/benchmark.json
