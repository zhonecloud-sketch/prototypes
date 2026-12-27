# Check generated media before delivery

Apply this check to each export, including each draft and each size.
Run commands from the workspace root. The checker works locally.
Check the source assets before the final export. Keep all media local.
The checker never submits files to a service.

## Open a tool in Finder

Double-click a command in `utils`. Use the same commands in both workspaces.

| Command | When to use it |
| --- | --- |
| [Verify Watermarks](Verify%20Watermarks.command) | Check files or a folder. Read the findings in TextEdit. |
| [Remove AI Labels](Remove%20AI%20Labels.command) | Remove optional generator labels from unsigned exports you may edit. Select a folder for new copies. |
| [Use Reviewed Source](Use%20Reviewed%20Source.command) | Use a separate, reviewed original when a file has a watermark. Keep the flagged file intact. |

Finder runs save `results.txt` and `evidence.json` in a new folder under
`~/.local/share/zhone-media/reports`. The tools never replace an existing file.
They cannot erase or certify the absence of marks in pixels or sound.

The report and batch cleanup process OpenAI first, Google second and
other providers next. A current signed record takes priority over a name
in a tag. The totals count files once per verified provider. One file
can contain several assets. Check the location of each finding.

### Read the provider results

- `verified_ai` lists current, trusted C2PA records that pass the signature
  and file checks. The action must declare an [IPTC AI source type](https://iptc.org/news/google-ai-transparency-based-on-iptc-standards/).
  A provider signature alone does not prove generation. Check timestamp
  warnings and the limits of the local trust lists.
- `provider_hints` lists names found in text or tags. The tool looks for
  ChatGPT, GPT Image, DALL·E, Sora, Gemini, Imagen, Veo, Lyria, Nano Banana
  and other product names. A name can be part of a caption or a file name.
  The tool never takes the word SynthID alone as proof of a provider.
- `earlier_ai_issuers` lists names from older records. These records can
  describe a source asset. They do not authenticate the current export.
- `watermark_record` describes a signed action. An unspecified watermark
  gives no method name. An empty value gives no assurance of removal.

### Run the same tools in Terminal

Run from the workspace root. Use a separate folder for new files.

```sh
"utils/Verify Watermarks.command" delivery/ --report-dir "$HOME/.local/share/zhone-media/reports"
"utils/Remove AI Labels.command" draft.png --output-dir copies/
"utils/Use Reviewed Source.command" flagged.png --source original.png --review review.json --output-dir copies/
```

The launchers include the experimental still-image check. Use `--no-screen`
to skip it. Add `--json` for machine-readable results. To recheck a previous
scan, use `--flagged-from` with the scan file in place of the input paths.
Exit 1 means review is pending. It can also mean the tool made a new copy
that needs review. Read `cleanup` to see the copy path or reason for a hold.

Use **Use Reviewed Source** only with an authorized original of the same
file type. Confirm it is the correct source for this asset. The tool checks
the [review record](#record-the-review) for that source. It requires an
embedded `zhone` credit and no findings or companion files. It compares
the copy with the source byte for byte. It cannot establish that the two
works match or verify a claim in a review. Check the new file again.

## Check the export

1. List the sources and the tools that made each asset.
2. Keep the original files, licenses and required provenance records.
3. Give the export a descriptive name. Use `zhone` as the creator or artist.
4. Run the check on the files you will deliver.

```sh
python3 utils/check_media.py --json delivery/ > /tmp/media-scan.json
```

Use a fresh report path outside the delivery folder. You can also pass one
or more file paths. Check the list against your delivery list. Folder scans
use known extensions. Pass scripts, JSON animations and MPEG transport
streams by file name. Also check any linked files and extracted archives.
The scan skips Git data, dependency folders and build caches.

| Result | What to do |
| --- | --- |
| `BLOCKED` | Resolve each finding. Check the file again. |
| `UNVERIFIED` | Finish the picture, sound, source and watermark checks. |
| `REVIEWED` | Confirm that the evidence covers the export and every source. |

The command returns 1 if any file still needs work. It returns 2 if the
command cannot run. It returns 0 only for a fully reviewed list.

The scan reads creator fields, EXIF, IPTC, XMP, PNG text, media tags,
stream and chapter tags, file names and extended attributes. It looks for
AI labels, tool names, prompts and watermark references. It checks file
bytes, common data URLs and matching credit, C2PA, XMP and JSON files.
A text match can refer to the subject of a work. A credential can describe
a camera image. Inspect each finding before you change anything.

## Interpret the local evidence

The offline worker reads signed records with the
[C2PA SDK](https://opensource.contentauthenticity.org/docs/manifest/reading/manifest-validation/).
It checks the active signature and the link to the file bytes. It reports
earlier records separately. A trusted record can confirm that the signer
reported watermarking. It cannot measure a signal in today's pixels.

The worker reads inline images, audio and video in HTML. It also reads
textures in GLB files. Verify
each extracted asset separately if the file uses other storage methods.
A verified texture does not authenticate the file that contains it.
Check video frames, animated sequences and audio with the appropriate
local detector. The still-image comparison does not cover these signals.

The worker keeps image hashes from watermark records under
`~/.local/share/zhone-media/known-pixels` and `known-layouts`. Both
workspaces use them. A pixel match compares dimensions and decoded
8-bit RGBA samples. A layout match compares 512 brightness differences
on a small grid. Up to 40 changed bits trigger a source review. This
threshold is a search aid. A match can be coincidental. A changed image
can escape either comparison. Neither match identifies a watermark.

For flagged still images, add `--screen` to run a separate research check.
The [OpenSynthID model](https://huggingface.co/fyxme/opensynthid-detect-0.1)
uses image pixels. Its author tested it only on Google images.
The score is experimental. Do not use it as the probability of a mark,
as proof of removal or as a substitute for a signal detector.

### Recheck the flagged files

Run this command from each workspace root. The original scan lives outside
the workspace. The command uses its file paths and SHA-256 values.

```sh
reports="$HOME/.local/share/zhone-media/reports"
python3 utils/check_media.py --screen --flagged-from "$reports/$(basename "$PWD").json"
```

Use `--json` to see the evidence for each image. A changed file needs
a fresh review. A missing file or an unreadable scan stops the recheck.
Keep the original scan. Write new reports to separate files.

## Fix an export

1. Confirm that you may change the tags on this generated export.
2. Use a new destination with the same extension.

```sh
python3 utils/check_media.py draft.png --clean-copy delivery/scene.png
```

The command sets the creator or artist to `zhone`. It removes supported
optional tool fields, generator credits and generation notes. It checks
the copy again. It compares decoded image frames or encoded audio and
video streams. A new copy still needs the watermark review.

Use this option for PNG, APNG, JPEG, GIF, WebP, TIFF, MP4, MOV, M4V,
M4A, WAV, MP3 or FLAC. The checker refuses to overwrite a file, replace
another person's credit or edit a file with a detected provenance record
or watermark reference. Keep required credits and companion files with
the export. Check the title, timing, color, transparency and playback.

For other formats or remaining findings, use the source editor. Remove
optional prompts, tool names, generation notes and labels. Check the
export settings. Save a new file. If the format has no credit field, add
a visible credit or put `Creator: zhone` in `<filename>.credit.txt`.
Use the companion file for a protected original. The checker can read
that file. If you use only a visible credit, verify it on screen. Add
`"visible_credit": "zhone"` to the review record for that file.

`--clean-copy` edits optional metadata. It cannot remove a mark carried by
the picture or sound. Use a verified unmarked original or remake the part
from authorized original material. Keep required rights and provenance
intact. Run the same checks on the replacement and the final package.
If you cannot verify the replacement, keep the export **incomplete**.

## Review the exact files

1. Inspect the image, all animation states and the video from start to end.
   Include borders, transparency, overlays, hidden layers and end cards.
2. Listen to each audio track. Check speech, music, effects and quiet parts.
3. Inspect captions, thumbnails, credits, attachments and bundled assets.
   Check embedded images and sound separately, including data URLs.
4. Run the relevant detector for each source and signal on the final
   export. Check images, video and sound separately if needed.
   Use local checks only. If the detector requires an upload, leave
   that signal unverified.
   [OpenAI verification](https://openai.com/research/verify/) and
   [SynthID](https://deepmind.google/models/synthid/) describe their coverage.
5. Record the detector, scope, result and evidence for each check.
   For a purely procedural render, document the source and render steps
   if you can verify that no input or tool can add a watermark.
   Never use this exception for unknown sources or generated media inputs.
6. Recheck the exact files after each edit, conversion or packaging step.

A metadata scan cannot tell if a watermark remains in pixels or sound.
A reference to watermarking records an action. It cannot confirm that a
signal still exists. Re-saving does not prove removal. A negative result
covers only the tested signal. If a check is unavailable, unsupported or
inconclusive, keep the export **incomplete**. Report the gap.

## Record the review

Keep the review outside the delivery folder. Use one JSON object per file
in an array. Copy `file`, `sha256` and `review_id` from the scan. Replace
each placeholder with the actual result. Include all checks, even failures.
Use `local_detector` for a suitable offline signal test. Use `source_audit`
only for the fully traceable procedural renders described above.
A research classifier, a metadata reader and a text detector cannot clear
a media watermark.

```json
[
  {
    "file": "delivery/scene.png",
    "sha256": "<file hash>",
    "review_id": "<review ID>",
    "sources": "<source files and how you checked them>",
    "content": "<clear or flagged>",
    "checks": [
      {
        "kind": "<local_detector or source_audit>",
        "method": "<detector name and version or source review method>",
        "scope": "<source, signal and parts covered>",
        "result": "<not_detected, detected or unknown>",
        "evidence": "<where to find the dated result>"
      }
    ]
  }
]
```

```sh
python3 utils/check_media.py --review review.json delivery/
```

The checker matches the review to the file path, bytes, attributes and
companion files. It checks the recorded results. It cannot authenticate
a report or tell if you omitted a source. Verify the evidence before
you mark an export complete. State which signals you checked.

## Local tools

Use Python 3.11 or later with ExifTool. Use FFmpeg and ffprobe for sound
and video. Install Pillow for image comparisons. The checker looks for
`exiftool` on the command path first. On this Mac it can also use
`~/.local/share/zhone-media/exiftool/exiftool`.

Both workspaces use `~/.local/share/zhone-media/verify/bin/python`.
This Mac has Python 3.12, c2pa-python 0.39.2 and Pillow 13.0.0 in that
environment. The worker reads the official [C2PA trust lists](https://opensource.contentauthenticity.org/docs/technical-faqs/tech-faq-certificates/)
from the adjacent `trust` folder. It disables remote manifest and revocation
requests. macOS blocks network access for the worker. Review the age of the
trust lists before relying on a result. Offline checks cannot get live
revocation updates.

The Finder commands use Tkinter. The launchers, batch tool, checker and
offline worker live in `utils`. Both workspaces share the installed libraries.
The optional classifier uses the cached model and inference script in
`models/opensynthid`. The worker checks both file hashes before use.
It uses PyTorch, torchvision, OpenCV and PyWavelets in the same environment.
No check downloads software. Missing tools keep affected checks incomplete.

Run `python3 -B utils/test_check_media.py` to test the checker.
