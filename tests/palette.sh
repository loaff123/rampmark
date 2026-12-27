#!/bin/sh
# Optional check for changes to the live palette.
set -eu
cd "$(dirname "$0")/.."
curl -q -fsSL --max-time 20 https://loaff123.github.io/bragg-window/style.css |
node --input-type=module -e '
import {readFileSync} from "node:fs"
import {examples} from "./examples.mjs"
import assert from "node:assert/strict"
const css=readFileSync(0,"utf8").toUpperCase().replace(/\s+/g,"")
const {angle,stops,labels}=examples.bragg
assert(css.includes(".DARK{BACKGROUND:LINEAR-GRADIENT("+angle+"DEG,"+stops[0][1]+","+stops[1][1]+");COLOR:WHITE;"))
assert.equal(labels[0].ink,"#FFFFFF")
assert(css.includes(".DARKSMALL,.DARK.LINESPAN{COLOR:"+labels[1].ink+";"))
console.log("Published gradient and ink colors matched.")
'
