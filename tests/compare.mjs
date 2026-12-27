import { baseline } from './baseline.mjs'
import { examples } from '../examples.mjs'
import { audit, score } from '../engine.mjs'
import { writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const seed = 391721
let s = seed
const next = (n) => {
  s = (Math.imul(s, 1664525) + 1013904223) >>> 0
  return Math.floor((n * s) / 2 ** 32)
}
const color = () => '#' + next(16777216).toString(16).padStart(6, '0')
const jobs = []
function add(group, id, stops, ink, tolerance, target = 4.5) {
  jobs.push({
    group,
    id,
    input: { stops, labels: [{ name: 'Text', ink, start: 0, end: 1000, target }], tolerance },
  })
}
for (let i = 0; i < 128; i++) {
  const stops = [
    [0, color()],
    [10 + next(481), color()],
    [510 + next(480), color()],
    [1000, color()],
  ]
  add('random', i, stops, ['#FFFFFF', '#000000', color()][next(3)], next(3), [3, 4.5, 7][next(3)])
}
for (let i = 0; i < 80; i++) {
  const x = 10 + next(981),
    half = 1 + next(10)
  add(
    'narrow',
    i,
    [
      [0, '#131B40'],
      [x - half, '#2A3767'],
      [x, '#FEDDB2'],
      [x + half, '#253C66'],
      [1000, '#71205A'],
    ],
    '#FFFFFF',
    next(3),
  )
}
// A one-point failure at a half-integer coordinate between two flat tails.
for (let i = 0; i < 10; i++) {
  const a = 13 + i * 97
  add(
    'ties',
    i,
    [
      [0, '#8B6F7A'],
      [a, '#8B6F7A'],
      [a + 3, '#8C6E7A'],
      [1000, '#8C6E7A'],
    ],
    '#FFFFFF',
    0,
  )
}
for (const [id, d] of Object.entries(examples))
  add('examples', id, d.stops, d.labels[0].ink, d.tolerance, d.labels[0].target)
if (process.argv.includes('--inputs')) {
  console.log(JSON.stringify(jobs.map((j) => j.input)))
}
if (!process.argv.includes('--inputs')) {
  const bench = (fn) => {
    const start = performance.now(),
      results = jobs.map(({ input }, i) => fn(input, i)),
      ms = performance.now() - start
    assert(ms < 5000)
    return { results, ms }
  }
  const exact = bench((d) => audit(d)[0])
  const coarse = bench((d) => baseline(d, d.labels[0], 101, score))
  const matched = bench((d, i) => baseline(d, d.labels[0], Math.max(2, exact.results[i].states), score))
  const result = { seed, cases: jobs.length, groups: {}, misses: [], maxOverstatement: 0 }
  for (const [i, { group, id, input }] of jobs.entries()) {
    const a = exact.results[i],
      b = coarse.results[i],
      c = matched.results[i],
      target = input.labels[0].target
    const g = (result.groups[group] ??= { n: 0, failures: 0, miss101: 0, missRuns: 0 })
    g.n++
    assert(b + 1e-10 >= a.ratio && c + 1e-10 >= a.ratio)
    result.maxOverstatement = Math.max(result.maxOverstatement, b - a.ratio)
    if (a.fail.length) {
      g.failures++
      if (b >= target) g.miss101++
      if (c >= target) g.missRuns++
      if (b >= target || c >= target)
        result.misses.push({ group, id, exact: a.ratio, coarse: b, runs: a.states, matched: c })
    }
  }
  assert(result.misses.some((x) => x.id === 'sliver'))
  if (process.argv[2])
    writeFileSync(
      process.argv[2],
      JSON.stringify(
        { sweepMs: exact.ms, uniform101Ms: coarse.ms, uniformRunsMs: matched.ms },
        null,
        2,
      ) + '\n',
    )
  console.log(JSON.stringify(result, null, 2))
}
