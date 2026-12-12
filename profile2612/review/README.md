# Engineering Universe review · 12 December 2026

Watch the [full film](universe.mp4) or open one of these demonstrations.
To repeat the browser checks, start the [preview server](../README.md)
and run the commands below from `profile2612` in another window. See
[production setup](../FILM.md) for the tools. [1][2]

```powershell
node production/check.cjs
node production/loops.cjs
git status --porcelain -uall -- ../profile2609
git rev-parse HEAD:profile2609
```

## Expected and observed results

All four portrait recordings decoded with H.264 picture and AAC audio.
Each is 720 × 1558 at 24 frames per second. The first contains all nine
chapters and shows the return to the opening. Actions in the other three
were driven in the live page at fixed time steps. Durations include the
silent production note. [2][3]

| Recording | Duration | What to watch |
| --- | --- | --- |
| [The Engineering Universe](universe.mp4) | 76.5 s | Full cycle and seam |
| [The sensor opens](unfold.mp4) | 12 s | Optics to driver record |
| [Pause, read and return](resume.mp4) | 17 s | Film held at 8 seconds |
| [Two faults](anomalies.mp4) | 32 s | Colour first, then tearing |

### Phone frames

These are Chrome screenshots with two output pixels per CSS pixel. CSS
pixels are the units used to lay out the page. The turn controls appear
when paused. All phone and tablet dimensions were **simulated**. [1]

| Viewport | Captured moments |
| --- | --- |
| 390 × 844 | [Portrait](portrait.jpg), [optics](optics.jpg) |
| 390 × 844 | [Colour](colour.jpg), [tearing](tearing.jpg) |
| 390 × 844 | [Driver](driver.jpg), [automation](tests.jpg) |
| 390 × 844 | [Continental](continental.jpg), [Intel](intel.jpg) |
| 390 × 844 | [Coaching](coaching.jpg), [connections](connections.jpg) |
| 280 × 653 | [Assembly](narrow-optics.jpg), [car](narrow-colour.jpg) |
| 320 × 568 | [Coaching on a short screen](short-coaching.jpg) |

### Layout, professional records and controls

Chrome checked 20 film times, five reading views and the menu at each size.
The 11 sizes were 280 × 653, 320 × 568, 360 × 640, 375 × 667, 390 × 844,
412 × 915, 430 × 932, 568 × 320, 844 × 390, 768 × 1024 and 1366 × 768.
The final pass found zero layout failures in 220 film checks, 55 reading
views and 11 menus. It checked bounding boxes for clipping, page overflow,
visible control intersections and a minimum 44 × 44 target. I inspected
the review stills and sampled the shot changes and closing frames. [1][3]

- The 10 job IDs, companies, titles and date fields matched the old profile.
  The degree matched. All 12 achievement keys resolved from the four themes.
  The [owner review list](../PROFILE.md) records the location and date
  questions. The older profile had clean status and its tree hash remained
  `e9abc6fad9e0ca043387ac94b84456215de80b0f`. [1][4]
- The film kept its own name when a test copy of the professional name
  changed. The reader showed the new name. A forced YAML 404 produced a
  retry view while the film ran. With WebGL unavailable or reduced motion
  enabled, the reader opened and all 10 roles were available. With no Web
  Audio API the picture advanced. A simulated loss and restoration of the
  graphics context paused and recovered the renderer. [1]
- Simulated taps and swipes, turn buttons, keyboard frame steps, dragging
  the slider both ways, a chapter jump, 50 rapid chapter changes and 150
  seek events passed. An orientation change preserved the paused time.
  A simulated visibility event held the timeline while hidden and advanced
  by 0.219 seconds over a 0.230 second window after return. [1]
- Open and return passed at 8.250, 10.873, 16.256, 23.428, 48.370, 50.314
  and 59.600 seconds, including a moving cut. The time, camera matrices
  and all visible object transforms matched exactly. In the final pass,
  the largest mean absolute channel difference in the rendered scene was
  0.000072 on a 0–255 scale. Rasterised pixels can differ slightly. Both
  labs played, paused, compared, toggled markers, stepped and reset while
  the film was held. The separate resume action advanced playback. [1]

### Two consecutive 72-second loops

Headless Chrome 158.0.8127.109 used an NVIDIA GeForce RTX 3060 on Windows
with Direct3D 11. The simulated 390 × 844 viewport had device pixel ratio 2.
The renderer capped the drawing width at 655 pixels. The 95th percentile
means that 95% of samples were at or below the recorded value. [2]

| Measurement | Loop 1 | Loop 2 |
| --- | ---: | ---: |
| Rendered browser frames | 4,224 | 4,317 |
| Average frames per second | 58.7 | 60.0 |
| 95th percentile frame interval | 16.8 ms | 16.8 ms |
| 95th percentile audio clock difference | 16.33 ms | 16.33 ms |
| Largest clock difference | 250.3 ms | 21.7 ms |
| Maximum simultaneous audio tracks | 3 | 3 |
| Geometry / texture / shader program counts | 288 / 11 / 24 | 288 / 11 / 24 |
| JavaScript heap after collection in bytes | 27,045,047 | 27,456,919 |

There were no browser errors in the normal runs. Chrome emitted a shader
precision warning (X4122) during setup. The first pass had a brief timing
spike. The graphics counts stayed level. The heap grew by 411,872 bytes
between collections. Two loops cannot establish long-term memory behaviour.
These results measure the browser's clock and audio source scheduling.
They exclude speaker, Bluetooth and panel latency. [1][2]

### Sound and exported files

The three tracks each decoded to 1,728,000 samples per channel at 24 kHz.
The 11 spoken cues had audio and matching captions, with a minimum 245 ms
gap. All three sources restarted at the requested offsets after backward
and forward seeks. Pause and mute removed the active sources. The master
mix peaked at 23,600 in signed 16-bit audio with no clipped samples. [1][3]

The music's sample change across the wrap was 1 and 160 for left and right,
below its 95th percentile change of 689. The ending effects carry across
the boundary. Narration was silent at the wrap. Each exported video's final
four seconds decoded to 192,000 zero-valued samples across both channels.
I checked the closing text visually. Signature Studio verified `zhone` on
the 13 JPEGs, four videos, three MP3s and the sky texture. These credits
identify the edition. AI origin is unverified by the metadata. [3]

## Remaining checks

A physical phone test is still needed for sustained frame rate, thermal
behaviour, battery use, speaker timing, camera cut-outs and mobile browser
bars. Safari and Firefox were not tested. The forced failure cases exercise
browser code paths and cannot reproduce every device or network failure.
The [maintenance guide](../FILM.md) explains how to repeat the tests after
changes. [1][2]

[1] [Browser tests](../production/check.cjs), run against the local server.
Screenshots and recordings above are outputs from the tested site.

[2] [Real-time sampling](../production/loops.cjs) and
[frame-based recording](../production/capture.cjs) are separate runs.

[3] Local FFmpeg 9.0.2 full decodes, FFprobe stream reports, NumPy sample
counts and Signature Studio creator readback. The recordings above contain
the final notices. See [caption data](../media/cues.json).

[4] Git commands above and [original source audit](../concepts/AUDIT.md).
