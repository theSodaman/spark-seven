#!/bin/sh
set -e
cd "$(dirname "$0")"
mkdir -p dist
npx esbuild src/main.js --bundle --format=iife --target=es2020 --outfile=dist/game.js --log-level=warning ${MINIFY:+--minify}
cp src/index.html dist/index.html
ls -la dist | tail -3
