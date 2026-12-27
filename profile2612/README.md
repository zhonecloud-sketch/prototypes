# Chong Boo Chean · The Engineering Universe

From PowerShell, serve the repository root, then open
[the interactive profile](http://127.0.0.1:8612/profile2612/). [1]

```powershell
Set-Location -LiteralPath C:\automation\prototypes
python -m http.server 8612 --bind 127.0.0.1
```

## What opens

Chong's name appears over a city in the clouds. The 72-second film starts
muted and loops. Select **Tap for sound** or the speaker to hear the score,
effects and synthetic narration. Captions start on. Use the menu to change
each part separately. Reduced motion opens the profile with the film paused.
With no WebGL 2 graphics support the reader still works. [1][2]

- Tap a subject, swipe up or choose **Explore** to open its record. Use
  **Profile index** to browse the other work without returning to the film.
- Tap empty space or the centre transport button to pause. Turn the paused
  object with its side buttons or drag horizontally with a mouse.
- Use **×**, Escape or a downward swipe at the top of a record to inspect
  the same moment. **Close & resume** starts the film again.
- Swipe left or right, use the previous and next buttons or press the arrow
  keys for chapters. Drag the timeline to seek. With the slider focused,
  left and right step by 1/30 second. Space activates the focused button.
- The menu goes directly to both engineering labs, all nine chapters,
  career history, education and contact. Try **Compare** in a lab, step one
  frame, then move the fault. The film stays frozen. [1][2]

## Publishing and maintenance

Keep `profile2612/` beside `lib/`. The page loads JavaScript modules, local
fonts, three sound files and the profile over HTTP. Opening the HTML file
directly offers an offline [recording](review/universe.mp4). [1]

For GitHub Pages, serve the repository root from the publishing branch.
Keep the paths and case intact, including `lib/three/addons/utils/`. There is no
package installation or server code for the viewer. After deployment, visit
`/prototypes/profile2612/` on the Pages host. Check the portrait, switch on
sound and open **Career history**. A working film alone cannot confirm
that the YAML file was published. [1][3]

| Task | Where to start |
| --- | --- |
| Edit a job, achievement or contact | [Profile guide](PROFILE.md) |
| Change a shot, rebuild sound or trace an asset | [Film guide](FILM.md) |
| Watch the four recordings and inspect phone shots | [Review](review/) |
| Check test results and remaining limits | [Verification](review/README.md) |
| Review the original records and corrections | [Audit](concepts/AUDIT.md) |
| Compare the three design studies | [Concepts](concepts/index.html) |

[1] [Entry page](index.html), [player](js/player.js),
[sound](js/sound.js) and [scene renderer](film/space.js).

[2] [Profile reader](js/reader.js) and [simulations](js/demo.js).

[3] [Local checks](production/check.cjs) load the project below a path
prefix. Shared [libraries](../lib/) are part of this repository.
