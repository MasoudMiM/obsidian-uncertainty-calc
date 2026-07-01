#!/usr/bin/env bash
# Regenerate every image in ../assets from the engine. Requires Node >= 22 and
# the Python packages in requirements.txt (pip install -r tools/requirements.txt).
set -e
cd "$(dirname "$0")/.."
echo "1/3  generating data from the engine…"
node --experimental-strip-types tools/gen_data.ts
echo "2/3  rendering plots + GIF…"
python3 tools/make_plots.py
echo "3/3  rendering the mockup…"
python3 tools/make_mockup.py
echo "done → assets/screenshot.png, assets/mc-vs-linear.png, assets/mc-emerge.gif"
