# Install the FedSim live AGX host

Visitors can open the [launcher][launch] and choose either strategy.
Run these steps only on the Windows computer that will operate the live
browser. Install Python 3.11 with the Windows Python launcher and Google
Chrome. Sign in as the regular Windows user who will run the task.[^host]

## Install and start

In PowerShell, download the runner from the FedSim Sites project. Review
the two files before running them. For an update, wait for the current
game to finish and stop the existing task first.[^host]

```powershell
$root = Join-Path $env:LOCALAPPDATA 'FedSim'
$site = 'https://fedsim-policy-lab.zhonecloud.chatgpt.site'
New-Item -ItemType Directory -Path $root -Force | Out-Null
Set-Location -LiteralPath $root
py.exe -3.11 -m pip install playwright==1.60.0
curl.exe -fSLo FedSim.py "$site/FedSim.py"
curl.exe -fSLo Start-FedSim.ps1 "$site/Start-FedSim.ps1"
```

For a new host, set a private random `RUNNER_KEY` in the Sites production
secrets and redeploy the Worker. Enter the matching value at the prompt.
Skip this step when updating an existing host with the same key. Keep
the secret out of Git, browser code and command history.[^host][^key]

```powershell
$secret = Read-Host 'FedSim runner key' -AsSecureString
$secret | ConvertFrom-SecureString |
    Set-Content Runner.key -Encoding Ascii -NoNewline
```

Register the task once with the following settings. The listener starts
at sign-in. Start it immediately for the current session.[^task]

```powershell
$name = 'FedSim AGX Listener'
$user = [Security.Principal.WindowsIdentity]::GetCurrent().Name
$script = Join-Path $root 'Start-FedSim.ps1'
$argsForTask = '-NoProfile -NonInteractive -WindowStyle Hidden -File ' +
    '"' + $script + '"'
$action = New-ScheduledTaskAction -Execute 'powershell.exe' `
    -Argument $argsForTask -WorkingDirectory $root
$trigger = New-ScheduledTaskTrigger -AtLogOn -User $user
$principal = New-ScheduledTaskPrincipal -UserId $user `
    -LogonType Interactive -RunLevel Limited
$options = New-ScheduledTaskSettingsSet -ExecutionTimeLimit ([TimeSpan]::Zero) `
    -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable `
    -RestartCount 5 -RestartInterval (New-TimeSpan -Minutes 1) `
    -MultipleInstances IgnoreNew
Register-ScheduledTask -TaskName $name -Action $action -Trigger $trigger `
    -Settings $options -Principal $principal
Start-ScheduledTask -TaskName $name
Get-ScheduledTask -TaskName $name
```

## Check the result

Expect **Running**. Open the [launcher][launch], select **Unemployment**,
replay **42** and **Search & optimization**. Look for **AGX English** and
a live game view. After 24 actions, expect **Won** with **2.33% inflation**
and **3.89% unemployment**. Timing depends on the connection.[^data]

## How the host works

The listener checks Sites over HTTPS. No inbound port is required. Each
order starts a separate Python process with a fresh Chrome session.
Playwright clicks the original English game controls. Sites relays the
game view at each action. Chrome and the per-game process exit before
the listener reports the result. The next order starts automatically.
One order can wait behind the active game.[^host][^api]

## Keep the host available

Keep the PC awake, signed in and online. If the browser host is offline,
check the task and confirm that the secret matches Sites. The Windows
key file is encrypted for the account and computer that created it.
To stop or restart the listener after the active game ends, use the
following commands separately.[^task][^key]

```powershell
Stop-ScheduledTask -TaskName 'FedSim AGX Listener'
Start-ScheduledTask -TaskName 'FedSim AGX Listener'
```

[^host]: [Python runner][src] and [Windows startup script][start].
[^api]: Sites source, `server/orders.mjs` and `server/watch.html`.
[^data]: [Benchmark][data], under `search-jobs`, replay 42.
[^task]: PowerShell help for `New-ScheduledTaskSettingsSet` and
    `New-ScheduledTaskTrigger` in [ScheduledTasks][tasks].
[^key]: PowerShell help for `ConvertFrom-SecureString` on Windows.

[launch]: https://zhonecloud-sketch.github.io/prototypes/fedsim/
[src]: https://fedsim-policy-lab.zhonecloud.chatgpt.site/FedSim.py
[start]: https://fedsim-policy-lab.zhonecloud.chatgpt.site/Start-FedSim.ps1
[data]: https://fedsim-policy-lab.zhonecloud.chatgpt.site/benchmark.json
[tasks]: https://learn.microsoft.com/powershell/module/scheduledtasks/
