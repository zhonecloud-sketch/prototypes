# A Tale of the Three Kingdoms

ATTK is an independent sibling of the v56 RTK2 project.

On Windows, a current Git checkout includes the compiled runtime. Run
`start-game.bat`; it starts the Rust server and opens the browser at
`http://127.0.0.1:8765/index.html`. Cargo is unnecessary for playing.

The tracked runtime files are `bin/attk-server.exe`,
`wasm/attk_engine.wasm` and `RUNTIME-INFO.json`. After Rust source changes,
validated builds refresh these files in main automatically. Provenance
records the build source commit, source fingerprint and binary hashes.

On macOS/Linux, install a matching prebuilt host server or build locally,
then run `start-game.command` or `sh start-game.sh`. The committed Windows
executable does not run natively on those operating systems.

[Installation and removal](docs/installation.md) covers both routes,
iOS/Android browser testing and all development dependencies.
[Test specification](docs/attk-test-spec.md) records automated coverage.

Combat arithmetic uses compiled Rust WebAssembly. The campaign,
AI scheduling, animations, saves, audio and compact GUI remain JavaScript.
This is an incremental Rust version, not a full game-engine rewrite.

Open the game over HTTP. With Node.js 24 you can run `npm run dev` inside
`attk` and visit [the local preview](http://127.0.0.1:8765/index.html).
This serves the checked-in WebAssembly on this computer only. Press Ctrl+C
to stop. See the installation guide for testing on a separate phone.

## Local AI playtests

1. Choose **AI Playtest** and **Start Game**. You play Cao Cao in 189.
   Liu Bei uses Rush and Sun Jian uses Steady. The starting seed is 189.
   This shortcut has a separate device checkpoint under **Load Game**.
2. Use **Add AI** to choose more computer rulers, change their strategies
   or remove them. Unassigned rulers use the campaign defaults. For a
   different scenario or human ruler, start with **New Game**. The same
   roster editor appears on the last screen of setup.
3. Select a province and open **Orders**. Use **End turn** when ready.
   **AI Lab** is in the campaign header and the battle menu. Roster
   changes apply immediately. **Pause AI** holds the computer turns.
   **One step** runs one computer action and leaves the game paused.
   **Fast AI turns** skips routine messages while preserving battles
   and human decisions.
4. Open **Compare** on a province turn. Choose the ruler, a time limit
   of 3 to 360 months and the number of seeds. The strategies play copies
   of the current position with matching seeds. AI controls every ruler
   and battles resolve automatically. Stop or close the panel to cancel.
5. Use **Reports** to record what happened and what you expected.
   Each note includes the in-game date, ruler, province, screen, viewport
   and random state. Export JSON before leaving the campaign to keep the
   current save, recent events, last 30 notes, last completed comparison
   and its starting position. The file includes any custom names and
   stays local. **Load Game** can restore the report's campaign to the
   playtest slot. The comparison results remain in the JSON file.

### Reading the results

Rush attacks with a smaller strength advantage and trains less. Steady
waits for a larger advantage, trains longer and tries diplomacy more
often. Balanced uses the usual thresholds. All three use the built-in
rule-based AI at intelligence 90. These presets give no resource bonus.
A ruler using a trained governance profile must switch to Legacy in
the HUD before using a preset.

First gain is the average month when holdings first exceed the starting
count, among trials that gained ground. Held is the mean final province
count. Only control of all 41 provinces wins. A time limit counts as an
unfinished run. Errors appear separately. Check wins and fastest win
across several seeds before drawing conclusions from early gains.
Automatic battles can play out differently from human-controlled combat.
