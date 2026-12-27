# Final Minute

Open [index.html](index.html) in a browser with WebGL 2. **Through the gap** opens first, with **Compare** on. The original goes on the left on wide screens and below the animation on phones in portrait. Press **Play** to start. Turn **Compare** off to fill the screen with the animation. Select **Play both** to play the two goals in sequence for 47 seconds.

Both scenes use the supplied No. 10 rig. The poses and camera paths are original approximations of the football action in the reference clips.

| Goal | Length | Camera sequence | Boot contact |
| --- | --- | --- | --- |
| [01 Solo run](index.html#goal-1) | 30 s | Moving sideline view, goal, knee slide and slow replay | 7.62 s and 24.96 s |
| [02 Through the gap](index.html#goal-2) | 17 s | High view, low tracking shot, referee view and celebration close-up | 4.31 s and 12.10 s |

The [first clip](https://www.youtube.com/watch?v=SttamR1hsRI&t=594s) cuts away from the play. Goal 1 joins the football shots into a run and a replay. In Goal 2, the broadcast follows [2:43–3:00 of the second clip](https://www.youtube.com/watch?v=evs534bh0c0&t=163s). The low view starts at 0.36 seconds. The camera switches to the referee at 7.86 seconds and to the celebration at 14.59 seconds.

## Compare the two views

The player loads [through-the-gap.mp4](through-the-gap.mp4) when you open the page. Keep the clip beside `index.html`. It contains 2:43–3:00 of the 480p broadcast at 854 × 480 pixels. The project excludes the two full downloads from Git.

1. Press **Play** to start both views. The video controls the timing. The animation supplies the commentary.
2. Select **Strike**, **Deflection**, **Dive** or **Referee view** to pause both views at that moment.

To compare another copy, select **Change video** or drop a file on **Original**. The player starts the full video at 2:43 and a 17-second clip at 0:00. It keeps your file on your device.

## Review the block and dive

In **Through the gap**, pause at 4.31 seconds and press the period key to step forward. No. 21 lifts his left boot above the shot. The ball glances off No. 2’s left boot at 4.47 seconds. Watch him turn his head toward goal and brace with his left hand. The referee sees the same strike at 12.10 seconds.

The keeper pushes off at about 6 seconds. The ball passes his gloves at 6.14 seconds. His thighs follow the turn of his pelvis as he lowers his hands. Select **Touchline** and go to 13.37 seconds to see the landing.

In **Solo run**, the same lens effect softens the spectators in every camera view while keeping the pitch and players in focus.

## Study the kick

1. Open **Shot settings** beside the speed control.
2. Set the distance inside the post, the height at the goal and the curve. Goal 1 targets the left corner. Goal 2 targets the right corner.
3. Select **Watch the strike** to jump to the slow view.
4. Press **Space** to pause. Drag the pitch to view the pose from another angle.

| Control | Action |
| --- | --- |
| Space or click the pitch | Play or pause |
| G | Switch goals |
| H | Hide or show controls and broadcast graphics |
| R | Restart |
| Left or right arrow | Skip one second |
| Comma or period | Step back or forward by 1/60 second |
| [ or ] | Change speed from 0.25× to 2× |
| C or 1–5 | Cycle cameras or choose Broadcast, Touchline, Chase, Tactical or Orbit |
| 6 | Stay with the referee in Goal 2 |
| Drag or scroll | Orbit or zoom |
| B | Switch the orbit target between No. 10 and the ball |
| M or F | Toggle mute or full screen |

## Edit and test

Run these commands from the prototypes root with Node.js 24. The source uses Three.js from `lib`. The built page includes its MIT license.

1. Edit the source in `final_minute/src`. For Goal 1, use `play.mjs`, `player.mjs` and `director.mjs`. For Goal 2, use `gap.mjs`, `gap-poses.mjs`, `gap-director.mjs` and `officials.mjs`. The video controls are in `reference.mjs` and `main.mjs`.
2. Run `node final_minute/test.mjs` to check video timing, player motion, shot placement and cameras.
3. Run `npm install --prefix final_minute --no-save --no-package-lock esbuild@0.28.2` once.
4. Run `node final_minute/build.cjs` to rebuild `final_minute/index.html`.
5. Run `python3 -m http.server 8000 --bind 127.0.0.1` to serve the workspace.
6. Open [the local replay](http://127.0.0.1:8000/final_minute/).

The project includes the rig export. To update it after a change to the source character, use Blender 5 with the following command. The script writes `src/player.json` and leaves the Blender file unchanged.

```sh
blender --background --factory-startup --disable-autoexec "/path/to/Footballer.blend" --python-exit-code 1 --python final_minute/export_player.py
```

Artist — zhone
