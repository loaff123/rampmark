import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
import { solve, verify, audit, profile, lookup, score, rgb, hex, csv, ratioText } from '../engine.mjs'
import { examples } from '../examples.mjs'
const d = examples.tie,
  l = d.labels[0]
for (const input of [
  null,
  [],
  {},
  { ...d, unknown: 4 },
  { ...d, tolerance: -1 },
  { ...d, tolerance: 3 },
  { ...d, angle: 0.5 },
  { ...d, labels: [] },
  { ...d, labels: [l, l] },
  ...[
    [
      [0, '#fff'],
      [1000, '#000000'],
    ],
    [
      [1, '#ffffff'],
      [1000, '#000000'],
    ],
    [
      [0, '#FFFFFF'],
      [0, '#000000'],
    ],
    [
      [0, 'red'],
      [1000, 'blue'],
    ],
  ].map((stops) => ({ ...d, stops })),
  ...[
    { target: 1 },
    { ink: 'rgb()' },
    { start: 0.1 },
    { start: 80, end: 70 },
    { name: '=A1' },
    { name: '<x>' },
    { name: 'a,b' },
  ].map((diff) => ({ ...d, labels: [{ ...l, ...diff }] })),
])
  assert.throws(() => solve(input))
assert.throws(() => audit(d, 'red'))
assert.throws(() => audit(d, 'black', 1001))
assert.deepEqual(solve(d).before[0].fail, [[500, 500, true, true]])
assert.deepEqual(solve(examples.split).ranges.white, [
  [0, 174],
  [829, 1000],
])
assert.equal(solve(examples.clash).css, null)
const solid = (color) => ({
  ...d,
  stops: [
    [0, color],
    [1000, color],
  ],
})
assert.equal(audit(solid('#000000'))[0].ratio, 21)
assert.equal(audit(solid('#FFFFFF'))[0].ratio, 1)
const edge = audit(solid('#358094'))[0]
assert(Number(ratioText(edge.ratio)) < 4.5 && edge.fail.length === 1)
assert.deepEqual(
  solve({ ...solid('#777777'), labels: [l, { ...l, name: 'B', ink: '#000000' }] }).ranges.black,
  [[5, 21]],
)
assert.deepEqual(audit({ ...d, labels: [{ ...l, start: 500, end: 500 }] })[0].fail, [
  [500, 500, true, true],
])
for (const input of Object.values(examples)) {
  const r = solve(input)
  assert(verify(JSON.parse(JSON.stringify(r))))
  assert(csv(r).includes('worst_position'))
  for (const fn of [
    (x) => (x.before[0].ratio += 1),
    (x) => (x.before[0].witness.at += 1),
    (x) => (x.css = 'wrong'),
    (x) => x.ranges.black.push([0, 0]),
    (x) => (x.extra = true),
  ]) {
    const broken = structuredClone(r)
    fn(broken)
    assert.throws(() => verify(broken), /report/)
  }
  for (const tone of ['black', 'white']) {
    for (const [a, b] of r.ranges[tone]) {
      for (const alpha of [a, b]) assert(audit(input, tone, alpha).every((row) => !row.fail.length))
      for (const alpha of [a - 1, b + 1])
        if (alpha >= 0 && alpha <= 1000) assert(audit(input, tone, alpha).some((row) => row.fail.length))
    }
  }
}
// Component interpolation directly at all integer ticks, unrelated to the event queue.
let state = 194809
const draw = (n) => {
  state = (Math.imul(state, 1664525) + 1013904223) >>> 0
  return Math.floor((state / 2 ** 32) * n)
}
for (let i = 0; i < 200; i++) {
  const codes = Array.from({ length: 3 }, () => [draw(256), draw(256), draw(256)])
  const middle = 1 + draw(999),
    points = [0, middle, 1000]
  const stops = points.map((p, j) => [p, hex(codes[j])])
  const tone = i % 2 ? 'white' : 'black',
    alpha = i % 5 === 0 ? 500 : draw(1001),
    tint = tone === 'black' ? 0 : 255
  const entries = profile({ ...d, stops }, l, tone, alpha)
  for (let x = 0; x <= 1000; x++) {
    const k = x < middle ? 0 : 1,
      a = points[k],
      b = points[k + 1]
    const expected = codes[k].map((c, j) =>
      Math.floor(
        ((c * (b - x) + codes[k + 1][j] * (x - a)) * (1000 - alpha) + (b - a) * (tint * alpha + 500)) /
          ((b - a) * 1000),
      ),
    )
    const point = lookup(entries, x)
    assert.equal(point.base, hex(expected))
    assert.equal(point.ratio, score(expected, l.ink, 0).ratio)
  }
}
const stress = {
  stops: Array.from({ length: 12 }, (_, i) => [
    Math.round((i * 1000) / 11),
    i % 2 ? '#FFFEFD' : '#000102',
  ]),
  tolerance: 2,
  labels: Array.from({ length: 6 }, (_, i) => ({
    ...l,
    name: 'Label ' + i,
    ink: i % 2 ? '#101010' : '#F8F8F8',
  })),
}
const start = performance.now(),
  model = solve(stress)
const out = {
  node: process.version,
  platform: process.platform,
  arch: process.arch,
  stops: 12,
  labels: 6,
  ms: performance.now() - start,
  maxRSSKiB: process.resourceUsage().maxRSS,
  positionChecks: 200200,
}
assert.equal(model.best, null)
assert(out.ms < 5000 && out.maxRSSKiB < 384 * 1024)
console.log(out)
if (process.argv[2]) writeFileSync(process.argv[2], JSON.stringify(out, null, 2) + '\n')
