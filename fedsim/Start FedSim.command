#!/bin/zsh
set -eu
cd "${0:A:h}/.."
exec python3 fedsim/serve.py --open
