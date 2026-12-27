const check = (ok, reason) => {
  if (!ok) throw Error(reason)
}
const integer = (x, min = 0, max = 1000) => Number.isInteger(x) && x >= min && x <= max
const color = (s) => typeof s === 'string' && /^#[a-f0-9]{6}$/i.test(s)
const fields = (obj, keys) =>
  obj &&
  typeof obj === 'object' &&
  !Array.isArray(obj) &&
  Object.keys(obj).length === keys.length &&
  keys.every((k) => Object.hasOwn(obj, k))
export const rgb = (s) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16))
export const hex = (v) =>
  '#' +
  v
    .map((x) => x.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase()
const gamma = Array.from({ length: 256 }, (_, i) => {
  const c = i / 255
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
})
const light = (r, g, b) => 0.2126 * gamma[r] + 0.7152 * gamma[g] + 0.0722 * gamma[b]
const contrast = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
export function validate(d) {
  check(
    fields(d, ['angle', 'stops', 'labels', 'tolerance']) || fields(d, ['stops', 'labels', 'tolerance']),
    'schema',
  )
  check(!Object.hasOwn(d, 'angle') || integer(d.angle, 0, 360), 'angle')
  check(integer(d.tolerance, 0, 2), 'tolerance')
  check(Array.isArray(d.stops) && integer(d.stops.length, 2, 16), 'stops')
  let prev = -1
  for (const row of d.stops) {
    check(
      Array.isArray(row) && row.length === 2 && integer(row[0]) && row[0] > prev && color(row[1]),
      'stop',
    )
    prev = row[0]
  }
  check(d.stops[0][0] === 0 && prev === 1000, 'ends')
  check(Array.isArray(d.labels) && integer(d.labels.length, 1, 8), 'labels')
  const names = new Set()
  for (const l of d.labels) {
    check(fields(l, ['name', 'start', 'end', 'ink', 'target']), 'label')
    check(
      typeof l.name === 'string' &&
        /^[\p{L}\p{N}][\p{L}\p{N} _.-]{0,39}$/u.test(l.name) &&
        !names.has(l.name),
      'name',
    )
    names.add(l.name)
    check(integer(l.start) && integer(l.end) && l.start <= l.end, 'span')
    check(color(l.ink) && [3, 4.5, 7].includes(l.target), 'ink')
  }
  return d
}
const low = (v, t) => Math.max(v - t, 0)
const high = (v, t) => Math.min(v + t, 255)
function nearest([r, g, b], ink, t) {
  const a = low(r, t),
    c = low(g, t),
    e = low(b, t),
    z = high(r, t),
    y = high(g, t),
    x = high(b, t)
  const dark = light(a, c, e),
    bright = light(z, y, x)
  if (dark >= ink) return { ratio: contrast(dark, ink), bg: [a, c, e] }
  if (bright <= ink) return { ratio: contrast(bright, ink), bg: [z, y, x] }
  let best = { ratio: Infinity }
  for (let i = a; i <= z; i++)
    for (let j = c; j <= y; j++)
      for (let k = e; k <= x; k++) {
        const ratio = contrast(light(i, j, k), ink)
        if (ratio < best.ratio) best = { ratio, bg: [i, j, k] }
      }
  return best
}
export const score = (v, ink, t) => nearest(v, light(...rgb(ink)), t)
// Local half-code crossings are fractions n/d. Products are below 510000².
// The point at a simultaneous crossing can differ from both neighbours.
function walk(stops, label, tone, alpha, visit) {
  const tint = tone === 'black' ? 0 : 255
  for (let j = 1; j < stops.length; j++) {
    const [l, left] = stops[j - 1],
      [r, right] = stops[j]
    if (l > label.end || r < label.start) continue
    const a = rgb(left),
      b = rgb(right),
      state = [],
      events = []
    for (let c = 0; c < 3; c++) {
      const u = a[c] * (1000 - alpha) + tint * alpha,
        v = b[c] * (1000 - alpha) + tint * alpha
      state[c] = Math.floor((u + 500) / 1000)
      if (u === v) continue
      const first = Math.ceil((Math.min(u, v) - 500) / 1000),
        last = Math.floor((Math.max(u, v) - 500) / 1000)
      for (let k = first; k <= last; k++) {
        events.push({ n: Math.abs(k * 1000 + 500 - u), d: Math.abs(v - u), c, k, up: v > u })
      }
    }
    events.sort((x, y) => x.n * y.d - y.n * x.d)
    function emit(x, y, inclusive) {
      const start = Math.max(label.start, x),
        end = Math.min(label.end, y)
      const a = inclusive || start > x,
        b = inclusive || end < y
      if (start < end || (start === end && a && b)) return visit(state, start, end, a, b)
    }
    let prev = l
    if (emit(l, l, true)) return
    for (let i = 0; i < events.length; ) {
      const f = events[i],
        pos = (l * f.d + (r - l) * f.n) / f.d
      if (prev < pos && emit(prev, pos, false)) return
      let k = i
      while (k < events.length && events[k].n * f.d === f.n * events[k].d) {
        const h = events[k++]
        state[h.c] = h.k + 1
      }
      if (pos !== l && emit(pos, pos, true)) return
      for (; i < k; i++) {
        const h = events[i]
        if (!h.up) state[h.c] = h.k
      }
      prev = pos
    }
    if (prev < r && (emit(prev, r, false) || emit(r, r, true))) return
  }
}
function inspect(d, label, tone, alpha) {
  const ink = light(...rgb(label.ink)),
    fail = []
  let ratio = Infinity,
    witness,
    states = 0,
    previous = -1
  walk(d.stops, label, tone, alpha, (v, x, y, a, b) => {
    const code = v[0] * 65536 + v[1] * 256 + v[2]
    if (code !== previous) states++
    previous = code
    const hit = nearest(v, ink, d.tolerance)
    if (hit.ratio < ratio) {
      ratio = hit.ratio
      witness = { at: (x + y) / 2, base: hex(v), background: hex(hit.bg) }
    }
    if (hit.ratio >= label.target) return
    const last = fail.at(-1)
    if (last && last[1] === x && (last[3] || a)) {
      if (last[0] === x) last[2] ||= a
      last[3] = last[1] === y ? last[3] || b : b
      last[1] = y
    } else fail.push([x, y, a, b])
  })
  return { name: label.name, ratio, witness, fail, states }
}
export function audit(d, tone = 'black', alpha = 0) {
  validate(d)
  check(['black', 'white'].includes(tone) && integer(alpha), 'overlay')
  return d.labels.map((l) => inspect(d, l, tone, alpha))
}
// For target >=3 two adjacent codes cannot jump the entire forbidden band.
// A passing connected span is wholly on one side of the ink luminance.
function accepts(d, l, tone, alpha, brighter) {
  const ink = light(...rgb(l.ink)),
    edge = brighter ? low : high,
    t = d.tolerance
  let ok = true
  walk(d.stops, l, tone, alpha, ([r, g, b]) => {
    const bg = light(edge(r, t), edge(g, t), edge(b, t))
    if (bg > ink !== brighter || contrast(bg, ink) < l.target) {
      ok = false
      return true
    }
  })
  return ok
}
function firstTrue(predicate) {
  let lo = 0,
    hi = 1001
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (predicate(mid)) hi = mid
    else lo = mid + 1
  }
  return lo
}
export function rangesFor(d, tone) {
  validate(d)
  check(tone === 'black' || tone === 'white', 'overlay')
  const brighter = tone === 'white',
    allowed = new Uint8Array(1001).fill(1)
  const details = []
  for (const l of d.labels) {
    const from = firstTrue((a) => accepts(d, l, tone, a, brighter))
    const until = firstTrue((a) => !accepts(d, l, tone, a, !brighter)) - 1
    allowed.fill(0, until + 1, from)
    details.push({ name: l.name, from, until })
  }
  const runs = []
  for (let a = 0; a <= 1000; a++)
    if (allowed[a]) {
      const last = runs.at(-1)
      if (last && last[1] === a - 1) last[1] = a
      else runs.push([a, a])
    }
  return { runs, details }
}
export function gradient(d, tone, alpha) {
  const gray = tone === 'black' ? 0 : 255
  const base =
    'linear-gradient(' +
    (d.angle ?? 90) +
    'deg in srgb, ' +
    d.stops.map(([x, s]) => s + ' ' + x / 10 + '%').join(', ') +
    ')'
  const tint = 'rgb(' + gray + ' ' + gray + ' ' + gray + ' / ' + alpha / 1000 + ')'
  return (alpha ? 'linear-gradient(' + tint + ', ' + tint + '), ' : '') + base
}
export function solve(d) {
  const before = audit(d)
  const ranges = {},
    details = {}
  let best = null
  for (const tone of ['black', 'white']) {
    const item = rangesFor(d, tone)
    ranges[tone] = item.runs
    details[tone] = item.details
    const alpha = item.runs[0]?.[0]
    if (alpha !== undefined && (!best || alpha < best.alpha)) best = { tone, alpha }
  }
  const after = best ? audit(d, best.tone, best.alpha) : null
  check(!after || after.every((r) => !r.fail.length), 'inconsistent')
  const css = best ? '.rampmark { background-image: ' + gradient(d, best.tone, best.alpha) + '; }' : null
  return { format: 'rampmark/1', input: structuredClone(d), before, ranges, details, best, after, css }
}
export function verify(report) {
  const match = (a, b) => {
    if (typeof a === 'number') return Number.isFinite(b) && Math.abs(a - b) <= 1e-10
    if (a === b) return true
    return (
      a &&
      b &&
      typeof a === 'object' &&
      typeof b === 'object' &&
      Array.isArray(a) === Array.isArray(b) &&
      Object.keys(a).length === Object.keys(b).length &&
      Object.keys(a).every((k) => Object.hasOwn(b, k) && match(a[k], b[k]))
    )
  }
  check(report?.format === 'rampmark/1' && match(solve(report.input), report), 'report')
  return true
}
export function csv(r) {
  const lines = [
    'phase,label,ratio,worst_position,background,fail_start,fail_end,includes_start,includes_end',
  ]
  for (const phase of ['before', 'after'])
    for (const row of r[phase] || []) {
      const left = [phase, row.name, row.ratio, row.witness.at, row.witness.background]
      for (const seg of row.fail.length ? row.fail : [['', '', '', '']])
        lines.push([...left, ...seg].join(','))
    }
  return lines.join('\n')
}

// Reuse event coordinates for the SVG trace and exact position readout.
export function profile(d, label, tone, alpha) {
  const cells = [],
    ink = light(...rgb(label.ink))
  walk(d.stops, label, tone, alpha, (v, x, y, a, b) => {
    const hit = nearest(v, ink, d.tolerance)
    cells.push({ x, y, a, b, ratio: hit.ratio, base: hex(v), bg: hex(hit.bg) })
  })
  return cells
}
export function lookup(cells, x) {
  return cells.find((p) => (x > p.x || (p.a && x === p.x)) && (x < p.y || (p.b && x === p.y)))
}

// Never display a failing ratio rounded up to a supported threshold.
export function ratioText(x) {
  const shortened = x.toFixed(5)
  return [3, 4.5, 7].some((t) => x < t && Number(shortened) >= t) ? String(x) : shortened
}
