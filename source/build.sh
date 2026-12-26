#!/bin/sh
set -e
cd "$(dirname "$0")"
mkdir -p dist
npx esbuild src/main.js --bundle --format=iife --target=es2020 --outfile=dist/game.js --log-level=warning ${MINIFY:+--minify}
# stamp the script address with the build's hash so browsers never run a stale cached copy after an update
H=$(md5sum dist/game.js | cut -c1-10)
sed "s#<script src=\"game.js\"></script>#<script src=\"game.js?v=$H\"></script>#" src/index.html > dist/index.html
ls -la dist | tail -3
