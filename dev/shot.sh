#!/bin/bash
# Headless screenshot or self-test of the game, through the always-on page server.
#   dev/shot.sh out.png "level=4&solve=1&hold=1"     picture of a solved level
#   dev/shot.sh out.png "level=1&selftest=1"         scripted play of level 1; prints SELFTEST lines
#   dev/shot.sh out.png "selftest=all" 20000         every level solved through the page
#   node dev/realtime.mjs "level=4&selftest=perf"     frames per second, in real time
#   ZINC_SIZE=600,900 dev/shot.sh out.png "level=5"    another window size
# Needs the real GPU flags below for WebGL2 (the filings).
out=${1:?output png}; query=${2:-}; ms=${3:-6000}
base=${ZINC_URL:-http://zinc-2206d5.localhost:8771}
prof=$(mktemp -d)
/usr/bin/chromium --headless=new --user-data-dir="$prof" --use-angle=gl --ignore-gpu-blocklist --enable-gpu \
  --hide-scrollbars --screenshot="$out" --window-size=${ZINC_SIZE:-1400,900} --virtual-time-budget=$ms --enable-logging=stderr --v=0 \
  "$base/index.html?$query" 2>&1 | rg "CONSOLE" | rg -v "ReadPixels|AudioContext" | sed 's/.*CONSOLE[^"]*"//; s/", source.*//'
rm -rf "$prof"
