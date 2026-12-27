#!/usr/bin/env python3
"""Local verification and optional label cleanup. See utils/media-check.md."""
import argparse
import json
import os
import shutil
import subprocess
import sys
import tempfile
from collections import Counter
from datetime import datetime
from pathlib import Path

import check_media as media

REPORTS = media.LOCAL / "reports"
ERRORS = (OSError, ValueError, KeyError, TypeError, AttributeError, ImportError, subprocess.SubprocessError)


def choose_inputs(args):
    import tkinter as tk
    from tkinter import filedialog, ttk

    window = tk.Tk()
    title = {"clean": "Remove AI Labels", "verify": "Verify Watermarks",
             "restore": "Use Reviewed Source"}[args.mode]
    window.title(title)
    window.resizable(False, False)
    window.attributes("-topmost", True)
    panel = ttk.Frame(window, padding=22)
    panel.pack()
    ttk.Label(panel, text=title, font=("Helvetica", 18, "bold")).pack(anchor="w")
    info = {
        "clean": "Choose generated exports you can edit. Write new copies with the zhone credit. "
                 "Keep protected files intact. This changes optional labels only.",
        "restore": "Select a flagged file. Choose its authorized, unmarked source and the source review JSON. "
                   "Save a new copy. The flagged file stays intact.",
        "verify": "Check signed records, provider names and image matches. Include an experimental "
                  "check for still images. Files stay on this Mac.",
    }[args.mode]
    ttk.Label(panel, wraplength=400, text=info).pack(anchor="w", pady=(8, 18))
    controls = ttk.Frame(panel)
    controls.pack(anchor="e")

    def choose(folder):
        options = dict(parent=window, initialdir=str(Path.cwd()), title=title)
        if args.mode == "restore":
            selected = [filedialog.askopenfilename(parent=window, title="Choose the flagged file")]
            if not selected[0]:
                return
            original = filedialog.askopenfilename(parent=window, title="Choose its reviewed source")
            if not original:
                return
            review = filedialog.askopenfilename(parent=window, title="Choose the source review JSON")
            if not review:
                return
            args.source, args.review = Path(original), Path(review)
        elif folder:
            path = filedialog.askdirectory(mustexist=True, **options)
            selected = [path] if path else []
        else:
            selected = filedialog.askopenfilenames(**options)
        if not selected:
            return
        if args.mode != "verify":
            directory = filedialog.askdirectory(parent=window, title="Choose a folder for new copies")
            if not directory:
                return
            args.output_dir = Path(directory)
        args.paths = list(map(Path, selected))
        window.destroy()

    ttk.Button(controls, text="Cancel", command=window.destroy).pack(side="left")
    if args.mode != "restore":
        ttk.Button(controls, text="Choose Folder", command=lambda: choose(True)).pack(side="left", padx=8)
    ttk.Button(controls, text="Choose Files", command=lambda: choose(False)).pack(side="left")
    window.bind("<Escape>", lambda event: window.destroy())
    window.mainloop()


def use_source(row, source, reviews, folder):
    """Copy a separately reviewed source. Never transform the flagged file."""
    if source.is_symlink() or not source.is_file():
        raise ValueError("choose an existing source file directly")
    source = Path(os.path.abspath(source))
    flagged = Path(row["file"])
    if flagged.samefile(source) or flagged.suffix.lower() != source.suffix.lower():
        raise ValueError("choose a separate source with the same file type")
    if any(issue.startswith("error:") for issue in row["findings"]):
        raise ValueError("resolve errors on the flagged file first")
    for suffix in media.COMPANIONS:
        for sidecar in (source.with_suffix(suffix), Path(str(source) + suffix)):
            if sidecar.is_symlink() or sidecar.exists():
                raise ValueError("use the source editor to preserve companion files")
    original = next(media.scan([source], reviews))
    if original["status"] != "REVIEWED" or original.get("credit") != "embedded":
        raise ValueError("the source needs a matching review, no findings and an embedded zhone credit")
    if original["sha256"] == row.get("sha256"):
        raise ValueError("the source is identical to the flagged file")
    folder = folder.resolve()
    folder.mkdir(parents=True, exist_ok=True)
    target = folder / f'zhone-{original["sha256"][:12]}{source.suffix.lower()}'
    media.check_destination(source, target)
    with tempfile.TemporaryDirectory(dir=folder) as temp:
        candidate = Path(temp) / target.name
        shutil.copy2(source, candidate)
        result = next(media.scan([candidate], {}))
        if result["findings"] or result.get("sha256") != original["sha256"]:
            raise ValueError("the new copy differs from the reviewed source or has new findings")
        os.link(candidate, target)
    row["cleanup"] = {"result": "reviewed source copied", "source": original,
                      "copy": next(media.scan([target], {}))}


def clean_copies(rows, folder):
    """Process the sorted sources. Only publish a validated new file."""
    folder = folder.resolve()
    folder.mkdir(parents=True, exist_ok=True)
    for index, row in enumerate(rows, 1):
        source = Path(os.path.abspath(row["file"]))
        try:
            media.check_copy_source(row)
            target = folder / f'zhone-{index:04d}-{row["sha256"][:10]}{source.suffix.lower()}'
            media.copy_export(source, target, expected_review_id=row["review_id"])
            result = next(media.scan([target], {}))
            row["cleanup"] = {"result": "copy created", "copy": result}
        except ERRORS as exc:
            row["cleanup"] = {"result": "held", "reason": str(exc)[:350]}


def summary(rows, mode):
    counts = Counter(name for row in rows for name in {a["provider"] for a in row.get("verified_ai", [])})
    unit = "file" if len(rows) == 1 else "files"
    yield f"Checked {len(rows)} {unit} locally. Originals unchanged."
    yield "Files with a verified AI record, including embedded assets"
    for name in sorted({"OpenAI", "Google", *counts}, key=media.priority):
        yield f"  {name}  {counts[name]}"
    unknown = sum(not row.get("verified_ai") for row in rows)
    yield f"  No verified AI record  {unknown}"
    if mode == "clean":
        made = sum(row["cleanup"]["result"] == "copy created" for row in rows)
        yield f"Created {made} copies. Held {len(rows) - made} originals."
        yield "Cleanup changes optional metadata only. Check all companion files and rights separately."
    elif mode == "restore":
        yield "Copied a separately reviewed source. Check the new delivery path and the final package."
    yield "The automatic checks cannot verify hidden signals. A signed watermark record describes an earlier action."
    yield "A score or missing record cannot confirm removal."
    for row in rows:
        yield ""
        yield from media.describe(row)
        if mode != "verify":
            action = row["cleanup"]
            if "copy" in action:
                yield "  New export"
                yield from ("    " + line for line in media.describe(action["copy"]))
            else:
                yield "  No copy — " + action["reason"]


def save_report(folder, rows, human, mode):
    folder.mkdir(mode=0o700, parents=True, exist_ok=True)
    prefix = f"{Path.cwd().name}-{mode}-{datetime.now():%Y%m%d-%H%M%S}-"
    run = Path(tempfile.mkdtemp(dir=folder, prefix=prefix))
    (run / "evidence.json").write_text(json.dumps(rows, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    report = run / "results.txt"
    report.write_text(human + "\n", encoding="utf-8")
    return report


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("mode", choices=("verify", "clean", "restore"))
    parser.add_argument("paths", type=Path, nargs="*", help="media files or folders")
    parser.add_argument("--output-dir", type=Path, help="folder for new copies")
    parser.add_argument("--source", type=Path, help="separately reviewed original for restore mode")
    parser.add_argument("--review", type=Path, help="review JSON for verification or the replacement source")
    parser.add_argument("--flagged-from", type=Path, help="recheck the flagged files in a local JSON scan")
    parser.add_argument("--report-dir", type=Path, help="save a text report and JSON in a new subfolder")
    parser.add_argument("--json", action="store_true", help="print the full evidence as JSON")
    parser.add_argument("--screen", action=argparse.BooleanOptionalAction, default=True,
                        help="include experimental image scores (default on)")
    args = parser.parse_intermixed_args()
    interactive = len(sys.argv) == 2
    if interactive:
        choose_inputs(args)
        if not args.paths:
            return 0
        args.report_dir = REPORTS
        print("Checking local files. Large folders can take several minutes.", flush=True)
    if bool(args.paths) == bool(args.flagged_from):
        parser.error("select files or supply --flagged-from")
    if (args.mode == "verify" and args.output_dir) or (args.mode != "verify" and not args.output_dir):
        parser.error("provide --output-dir only when making a copy")
    if args.mode == "restore":
        if not args.source or not args.review or len(args.paths) != 1 or not args.paths[0].is_file():
            parser.error("select one flagged file and provide --source and --review")
    elif args.source or (args.mode == "clean" and args.review):
        parser.error("use --source with restore and --review with verify or restore")
    try:
        baseline = media.flagged_files(args.flagged_from) if args.flagged_from else None
        files = sorted(baseline) if baseline is not None else media.expand(args.paths)
        reviews = media.read_reviews(args.review)
        active = reviews if args.mode == "verify" else {}
        rows = sorted(media.scan(files, active, screen=args.screen, baseline=baseline), key=media.policy_order)
        if args.mode == "clean":
            clean_copies(rows, args.output_dir)
        if args.mode == "restore":
            use_source(rows[0], args.source, reviews, args.output_dir)
        human = "\n".join(summary(rows, args.mode))
        print(json.dumps(rows, ensure_ascii=False, indent=2) if args.json else human)
        if args.report_dir:
            path = save_report(args.report_dir, rows, human, args.mode)
            print(f"Local report saved in {path.parent}", file=sys.stderr)
            if interactive:
                subprocess.run(["/usr/bin/open", "-a", "TextEdit", str(path)], check=True)
    except ERRORS as exc:
        parser.error(str(exc))
    return 0 if rows and all(row["status"] == "REVIEWED" for row in rows) else 1


if __name__ == "__main__":
    raise SystemExit(main())
