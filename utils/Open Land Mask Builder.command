#!/bin/zsh
set -eu
cd "${0:A:h}/.."
exec python3 utils/build_land_mask.py --gui
