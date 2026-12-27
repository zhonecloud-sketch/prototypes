#!/bin/zsh
set -eu
cd "${0:A:h}/.."
exec python3 utils/export_roulette_html.py rou/assets/2m-rng.txt -o real.html --gui
