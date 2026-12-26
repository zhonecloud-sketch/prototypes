# Sumi

Sumi is a 37-bone cat by zhone. The 16 motions use 24 frames per second.

[Watch motions 11–16](Sumi-motions-11-16.mp4) · [Watch all 16](Sumi-motions.mp4) · [Open the viewer](index.html)

The full reel repeats short actions and pauses between paw taps. Each [individual movie](motions/) plays its action once. The films have no sound.

## Playback

Open `index.html` in a browser with WebGL 2. Keep the folder together for offline use.

1. Select a motion. **Lie Down** and **Wake Up** play once and hold the last pose. The other motions loop by default. Use the loop button to change this.
2. Use the play button to pause or resume. Use the previous and next buttons to step one frame. Drag the slider to inspect a pose.
3. Drag the cat to change the camera angle. Use **Show bones** to inspect the rig.
4. Use **Motion accents** to show or hide the drawn effects.
5. Choose **Save PNG** for a transparent 1200 × 1200 image of the current view. The MP4 and Sheet links save the default view.
6. Select **Pose** for manual head, tail and expression controls.

The speed menu changes the preview only. On slower devices the viewer can use the sprite sheet at the default angle during playback. It draws the live 3D model for other views and full-resolution stills.

## Motion timing

The [cat cursor demo](https://x.com/bitan_builds/status/2136065279038029899/video/1) shows the movements from one view. Its sprite sheet shows selected poses for Idle, Left Paw, Lie Down and Sleep. The demo cuts away during Sit and Stretch. I reconstructed the missing poses and estimated the joint depth and timing. The clips use whole frames at 24 fps. The demo does not show enough frames to verify an exact match for every motion.

For Wake Up, I used the 16 poses on the detail sheet. The sequence opens the eyes, raises the head and hips, stretches the front legs, blinks and stands. Spin and Fall follows three turns, a stagger, a fall onto the back and a quick recovery. Roll follows the two backward tumbles and the short pause between them.

| Motion | Frames | Seconds | Blender range | Reference in the demo |
| --- | ---: | ---: | ---: | --- |
| [Idle](motions/idle.mp4) | 72 | 3.000 | 1–72 | 00:51–00:52, 01:28–01:29 |
| [Walk](motions/walk.mp4) | 15 | 0.625 | 73–87 | 00:37–00:40 |
| [Run](motions/run.mp4) | 9 | 0.375 | 88–96 | 00:40.05–00:40.76 |
| [Sit](motions/sit.mp4) | 84 | 3.500 | 97–180 | 00:40.77–00:41.41, 01:30 |
| [Left Paw](motions/left-paw.mp4) | 9 | 0.375 | 181–189 | 00:51–00:52, timed from Right Paw |
| [Right Paw](motions/right-paw.mp4) | 9 | 0.375 | 190–198 | 00:41.42–00:41.78 |
| [Both Paws](motions/both-paws.mp4) | 11 | 0.458 | 199–209 | 00:42.27–00:42.72 |
| [Stretch](motions/stretch.mp4) | 58 | 2.417 | 210–267 | 00:43.43–00:44.64, 00:51–00:52 |
| [Meow](motions/meow.mp4) | 23 | 0.958 | 268–290 | 00:44.64–00:45.60 |
| [Purr and Turn](motions/purr-and-turn.mp4) | 55 | 2.292 | 291–345 | 00:46.55–00:48.84 |
| [Loading](motions/loading.mp4) | 48 | 2.000 | 346–393 | 00:19.8–00:21, 00:21.8–00:22.2 |
| [Lie Down](motions/lie-down.mp4) | 40 | 1.667 | 394–433 | 00:51–00:52, four poses |
| [Sleep](motions/sleep.mp4) | 72 | 3.000 | 434–505 | 00:51–00:52, four poses |
| [Wake Up](motions/wake-up.mp4) | 58 | 2.417 | 506–563 | 00:52.38–00:54.6, 16 poses |
| [Spin and Fall](motions/spin-and-fall.mp4) | 69 | 2.875 | 564–632 | 00:15.84–00:18.69 |
| [Roll](motions/roll.mp4) | 33 | 1.375 | 633–665 | 00:28.15–00:29.52 |

Walk, Run and Roll stay in place. Sit and Stretch start in their held poses. Use Lie Down, then repeat Sleep as needed. Play Wake Up to return to standing. The end of Lie Down matches the start of Sleep. The first pose of Wake Up matches the loop boundary of Sleep.

The table counts displayed frames. Each 3D action has one additional key at the end. Loops repeat the first pose at this key. Lie Down and Wake Up hold their last pose. The [clip index](source/clips.json) gives each frame range and loop setting.

## Edit or reuse

- [Sumi.blend](Sumi.blend) opens in Pose Mode. Press Space to play the 665-frame sequence. Timeline markers show the clip boundaries. Use the Nonlinear Animation editor to select a strip and press Tab to edit its action. The rig has seven facial controls. Purr, Meow, Blink and Dizzy control the eyes and mouth. Loading, RotorX and RotorY control the spinner. The orthographic camera renders the cat on transparency.
- [Sumi.glb](Sumi.glb) contains 16 named animations, skin weights, facial morph targets and unlit materials. Each animation stores its frame count, frame rate and loop setting in its extras.
- [Motion sheets](motions/atlas.json) use transparent 384 × 384 cells. Read from left to right, then down. Stop at the specified frame count. Any unused cells are transparent.
- Both 3D files include the forehead spinner and spiral eyes. The `MotionMarks` group contains three sleep letters and five stars. The viewer draws these marks facing the camera so you can read them from any angle.
- The viewer, sheets and movies also show the white outline, paw marks, hearts, vibration lines and speech bubble. Only the stage and movies include the floor and shadows.
- [Sumi.png](Sumi.png) and [sprites](sprites/) show the static expressions with the same model as the viewer.
- [Joint map](source/joints.json) uses Z up and negative Y forward. Each entry gives the parent and the rest coordinates of both ends. The hips form the root. The skeleton has four spine and head bones, four ear bones, eight leg bones on each side and thirteen tail bones.

## Tail check

[Compare Run frame 6](review/tail-comparison.png) · [See all 16 motions and three poses from six angles](review/tail-views.png)

The old tail shared vertices with the rump. When the hips turned and the tail straightened, the bones pulled the same patch of skin in different directions. This made a small ledge under the tail. It was visible with the white outline off.

The `Coat` object now contains two closed surfaces. The base of the tail sits inside the hips. Each ring around the tail uses one set of weights from the 13 tail bones. The rump follows the spine and hind legs. In Roll, the curled tip can overlap the base inside the body.

To check the saved model after a rebuild, run this command from the cat folder.

```sh
/Applications/Blender.app/Contents/MacOS/Blender -b Sumi.blend --python-exit-code 1 -P source/check_tail.py
```

The [test](source/check_tail.py) checks the root, the direction of the surface edges and the smoothness of the tail on every Blender frame. To inspect the original problem area, open Run and pause on frame 6. Set the view to 40° and the elevation to 21°. Turn off **White outline** to see the edge of the model.

## Rebuild

Run the commands from this folder. Save any manual edits first. The build replaces the corresponding outputs.

1. Optionally install `source/requirements.txt` in a Python 3.12 environment and run `python3 source/sculpt.py` to rebuild the surfaces. The saved surfaces are ready to use.
2. Edit [motion.py](source/motion.py) to change movement or timing. Edit [marks.py](source/marks.py) for the 3D letters and stars. Edit [accents.js](source/accents.js) for the viewer effects. [bake.py](source/bake.py) writes the same samples to both 3D formats.
3. Run `/Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python-exit-code 1 -P source/build.py` to build the Blender and GLB files and [clip index](source/clips.json). The tested version is Blender 5.3.
4. Run `npm install --prefix source` and `node source/bundle.cjs` to rebuild the offline viewer. Repeat the bundle step after building the GLB.
5. Run `source/node_modules/.bin/playwright-core install chromium` if Chromium is missing. Install FFmpeg on the command path.
6. Run `node source/render.cjs` to export the movies and sheets. Run `node source/export.cjs` to update the stills and expression sheet after a model change.
