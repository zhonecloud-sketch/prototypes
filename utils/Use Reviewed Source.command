#!/bin/zsh
set -eu
export PATH="/Library/Frameworks/Python.framework/Versions/3.12/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"
here="${0:A:h}"
if (( $# == 0 )); then cd "$here/.."; fi
exec python3 -B "$here/watermark_tools.py" restore "$@"
