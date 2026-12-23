# Final Minute

Open [index.html](index.html) in a browser with WebGL 2. Press **Play** to hear the commentary and crowd. The file contains the character, stadium, sound and code. You can use it offline.

The first 15 seconds show the attack and celebration. The second half replays the same play in slow motion from new angles. The [reference clip](https://www.youtube.com/watch?v=SttamR1hsRI&t=594s) cuts away from the football. The animation joins the football shots with original poses for the supplied No. 10 rig.

## Study the kick

1. Open **Shot settings** beside the speed control.
2. Set the distance inside the left post, the height at the goal and the curve. Each setting keeps the shot on target.
3. Select **Watch the strike**. The boot meets the ball at 7.62 seconds in the broadcast and 24.96 seconds in the replay.
4. Press **Space** to pause. Drag the pitch to view the pose from another angle.

| Control | Action |
| --- | --- |
| Space or click the pitch | Play or pause |
| R | Restart |
| Left or right arrow | Skip one second |
| Comma or period | Step back or forward by 1/60 second |
| [ or ] | Change speed from 0.25× to 2× |
| C or 1–5 | Cycle cameras or choose Broadcast, Touchline, Chase, Tactical or Orbit |
| Drag or scroll | Orbit or zoom |
| B | Switch the orbit target between No. 10 and the ball |
| M or F | Toggle mute or full screen |

## Edit and test

Run these commands from `final_minute` with Node.js 24. The source uses Three.js from `../lib`. The built page includes its MIT license.

1. Edit the paths and timing in `src/play.mjs`, poses in `src/player.mjs` or cameras in `src/director.mjs`.
2. Run `node test.mjs` to check boot contact, pitch clearance, replay timing, shot placement and camera framing.
3. Run `npm install --no-save --no-package-lock esbuild@0.28.2` once.
4. Run `node build.cjs` to rebuild `index.html`.

The project includes the rig export. To update it after a change to the source character, use Blender 5 with the following command. The script writes `src/player.json` and leaves the Blender file unchanged.

```sh
blender --background --factory-startup --disable-autoexec "/path/to/Footballer.blend" --python-exit-code 1 --python export_player.py
```

Artist — zhone
