#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
export CAPTURE="${CAPTURE:-preview}"
mkdir -p "$CAPTURE"
node cli.mjs --demo
node cli.mjs --json >"$CAPTURE/demo.json"
node cli.mjs --verify "$CAPTURE/demo.json"
node cli.mjs --csv >"$CAPTURE/demo.csv"
node tests/check.mjs "$CAPTURE/timing.json"
node tests/compare.mjs "$CAPTURE/benchmark.json" >"$CAPTURE/comparison.json"
cmp comparison.json "$CAPTURE/comparison.json"
if [ "${FULL:-0}" = 1 ];then
 "${PYTHON:-python3}" -B tests/oracle.py >"$CAPTURE/oracle.json"
 cmp oracle.json "$CAPTURE/oracle.json"
fi
if [ "${BROWSER_TESTS:-0}" = 1 ];then
 node tests/render.cjs "$CAPTURE/render.json"
 node tests/browser.cjs
fi
echo "Selected checks passed."
