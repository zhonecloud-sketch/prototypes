#!/bin/zsh
set -eu
cd "${0:A:h:h}"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
python="../sites/charbuilder/.venv/bin/python"
if [[ ! -x "$python" || ! -f charbuilder/local-review/reference.jpg ]]; then
  print 'The private study needs the original images and local builder installation. See charbuilder/README.md.'
  exit 1
fi
print 'Keep this window open during the review. Press Control-C to stop the server.'
"$python" charbuilder/tools/local.py --study --open
