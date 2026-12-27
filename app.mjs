import { ratioText, solve, gradient, profile, lookup, csv } from './engine.mjs'
import { examples } from './examples.mjs'
const $ = (id) => document.getElementById(id)
let zh = false,
  report = null,
  index = 0,
  cells = [],
  pos = 474,
  error = ''
const t = (en, cn) => (zh ? cn : en)
const pct = (x) => +(x / 10).toFixed(6) + '%'
const fmt = (x) => ratioText(x) + '∶1'
const active = () => $('apply').checked && report?.best
const toneName = (x) => (x === 'black' ? t('Black', '黑色') : t('White', '白色'))
const selected = () => report.input.labels[index]
function badge(el, ok) {
  el.className = ok ? 'pass' : 'fail'
  return el
}
function node(tag, parent, text) {
  const el = document.createElement(tag)
  if (text !== undefined) el.textContent = text
  parent.append(el)
  return el
}
function move(x) {
  pos = x
  $('position').value = Math.round(x)
  $('marker').style.left = x / 10 + '%'
  $('where').textContent = pct(x)
  const p = lookup(cells, x),
    l = selected(),
    box = $('probe')
  box.replaceChildren()
  const s = node('span', box)
  s.className = 'swatch'
  s.style.backgroundColor = p.bg
  node('span', box, pct(x) + ' · ' + p.base + ' → ' + p.bg)
  const outside = x < l.start || x > l.end
  const ok = p.ratio >= l.target
  const tag = node(
    'strong',
    box,
    fmt(p.ratio) +
      ' · ' +
      (outside ? t('Outside span', '范围外') : ok ? t('Pass', '通过') : t('Fail', '未过')),
  )
  if (!outside) badge(tag, ok)
  const from = Math.max(0, Math.min(980, x - 10))
  $('zoom').style.backgroundPosition = (from / 980) * 100 + '% 0'
  $('pin').style.left = (x - from) * 5 + '%'
  $('left').textContent = pct(from)
  $('right').textContent = pct(from + 20)
}
function sampledMinimum(l) {
  let minimum = Infinity
  for (let i = 0; i <= 100; i++)
    minimum = Math.min(minimum, lookup(cells, (l.start * 100 + (l.end - l.start) * i) / 100).ratio)
  return minimum
}
function curve() {
  const d = report.input,
    l = selected(),
    choice = active() || { tone: 'black', alpha: 0 }
  const row = (active() ? report.after : report.before)[index]
  cells = profile(d, { ...l, start: 0, end: 1000 }, choice.tone, choice.alpha)
  const sampled = sampledMinimum(l)
  const missed = sampled >= l.target && row.fail.length > 0
  const summary = t('101 evenly spaced checks give ', '均匀采样 101 点得到 ') + fmt(sampled)
  $('sample').textContent =
    summary +
    (missed
      ? t('. This misses a failure.', '，漏掉了不达标区段。')
      : t('. The pass or fail result agrees.', '，与逐段判定一致。'))
  $('sample').className = missed ? 'missed' : ''
  $('ramp').style.backgroundImage = gradient({ ...d, angle: 90 }, choice.tone, choice.alpha)
  $('zoom').style.backgroundImage = $('ramp').style.backgroundImage
  $('ramp').setAttribute(
    'aria-label',
    t('Gradient axis. Use the position control below.', '渐变轴，可用下方滑块定位。'),
  )
  const y = (r) => 180 - (180 * Math.log(r)) / Math.log(21)
  let svg = ''
  for (const [a, b] of row.fail)
    svg += '<rect x="' + a + '" width="' + Math.max(2, b - a) + '" height="180" fill="#ffccd8"/>'
  for (const k of [3, 7, 14]) svg += '<path d="M0 ' + y(k) + 'H1000" stroke="#d9d9e8"/>'
  const at = y(l.target)
  svg += '<path d="M0 ' + at + 'H1000" stroke="#5a557b" stroke-width="1.6" stroke-dasharray="6 6"/>'
  let line = ''
  for (const c of cells) {
    const x = Math.max(l.start, c.x),
      end = Math.min(l.end, c.y)
    if (x > end || (x === end && ((x === c.x && !c.a) || (end === c.y && !c.b)))) continue
    line += (line ? 'L' : 'M') + x + ' ' + y(c.ratio).toFixed(3) + 'H' + end
  }
  svg +=
    '<path d="' +
    line +
    '" stroke="#4930bc" fill="none" stroke-width="2.4" vector-effect="non-scaling-stroke"/>'
  svg +=
    '<circle cx="' +
    row.witness.at +
    '" cy="' +
    y(row.ratio) +
    '" r="5" fill="' +
    (row.fail.length ? '#a02746' : '#006457') +
    '"/>'
  $('chart').innerHTML = svg
  $('reference').textContent = l.target + '∶1'
  $('reference').style.bottom = 100 - at / 1.8 + '%'
  badge($('worst'), !row.fail.length).textContent = fmt(row.ratio)
  $('count').textContent = row.fail.length
  $('hint').textContent =
    l.ink +
    ' · ' +
    pct(l.start) +
    ' – ' +
    pct(l.end) +
    ' · ' +
    row.states +
    t(' color runs', ' 段连续色值') +
    ' · ' +
    t('Minimum at ', '最低点 ') +
    pct(row.witness.at)
  $('spans').replaceChildren()
  for (const [x, z, a, b] of row.fail) {
    const btn = node(
      'button',
      $('spans'),
      x === z
        ? t('Point ', '单点 ') + pct(x)
        : (a ? '[' : '(') + pct(x) + ', ' + pct(z) + (b ? ']' : ')'),
    )
    btn.onclick = () => move((x + z) / 2)
  }
  $('jump').onclick = () => move(row.witness.at)
  move(pos)
}
function tabs() {
  $('tabs').replaceChildren()
  report.input.labels.forEach((l, i) => {
    const btn = node('button', $('tabs'), l.name + ' · ' + l.target)
    btn.setAttribute('aria-pressed', String(i === index))
    btn.onclick = () => {
      index = i
      pos = (active() ? report.after : report.before)[i].witness.at
      Array.from($('tabs').children).forEach((e) => e.setAttribute('aria-pressed', String(e === btn)))
      curve()
    }
  })
}
function solution() {
  const { before, after, best, ranges, input } = report
  const plan = $('plan')
  plan.replaceChildren()
  node('span', plan, t('Minimum opacity', '最低不透明度'))
  node(
    'b',
    plan,
    best
      ? best.alpha
        ? toneName(best.tone) + ' ' + pct(best.alpha)
        : t('None needed', '无需遮罩')
      : t('No shared fix', '没有共用方案'),
  )
  if (!best)
    node('span', plan, t('Change ink or use separate backings.', '请调整文字颜色或分别添加衬底。'))
  $('overview').replaceChildren()
  before.forEach((r, i) => {
    const el = node('div', $('overview'))
    node(
      'small',
      el,
      r.name + ' · ' + input.labels[i].ink + ' · ' + t('target ', '目标 ') + input.labels[i].target,
    )
    badge(
      node('strong', el, fmt(r.ratio) + (r.fail.length ? t(' Fail', ' 未过') : t(' Pass', ' 通过'))),
      !r.fail.length,
    )
    if (after) node('strong', el, ' → ' + fmt(after[i].ratio) + t(' Pass', ' 通过'))
  })
  $('ranges').replaceChildren()
  for (const tone of ['black', 'white']) {
    const runs = ranges[tone]
    node(
      'div',
      $('ranges'),
      toneName(tone) +
        ' · ' +
        (runs.map(([a, b]) => pct(a) + ' – ' + pct(b)).join(' / ') || t('No solution', '无解')),
    )
    const bar = node('div', $('ranges'))
    bar.className = 'bar'
    for (const [a, b] of runs) {
      const part = node('i', bar)
      part.style.left = Math.min(99.5, a / 10) + '%'
      part.style.width = (b - a) / 10 + '%'
    }
  }
  $('safety').textContent =
    t('Background allowance ±', '背景容差 ±') +
    input.tolerance +
    t(' codes. Browsers may differ. ', ' 色阶，浏览器实测可能有差异。') +
    (input.tolerance < 2
      ? t(
          'A zero-margin model passed a case that failed in Chromium.',
          '零容差方案曾在 Chromium 实测中未过。',
        )
      : t('Check the rendered result before use.', '使用前请核对实际渲染。'))
  $('buffer').hidden = input.tolerance === 2
  $('code').textContent =
    report.css ||
    t('No common black or white overlay reaches every target.', '没有黑色或白色遮罩能满足全部目标。')
}
function controls() {
  const d = report.input,
    box = $('controls')
  box.replaceChildren()
  function swatch(label, col, update) {
    const el = node('input', node('label', box, label))
    el.type = 'color'
    el.value = col
    el.onchange = () => {
      const next = structuredClone(d)
      update(next, el.value.toUpperCase())
      load(next, 'custom')
    }
  }
  d.stops.forEach(([x, c], i) => swatch(pct(x), c, (next, v) => (next.stops[i][1] = v)))
  d.labels.forEach((l, i) => swatch(l.name, l.ink, (next, v) => (next.labels[i].ink = v)))
  const sel = node('select', node('label', box, t('Tolerance', '容差')))
  for (const v of [0, 1, 2]) node('option', sel, '±' + v).value = v
  sel.value = d.tolerance
  sel.onchange = () => load({ ...d, tolerance: +sel.value }, 'custom')
}
function render() {
  const ready = !!report
  $('status').dataset.ready = String(ready)
  $('results').hidden = !ready
  $('controls').hidden = !ready
  $('error').hidden = !error
  for (const id of ['report', 'css', 'csv']) $(id).disabled = !ready || (id === 'css' && !report.css)
  if (!ready) {
    $('error').textContent = t('Check input · ', '请检查输入 · ') + error
    $('status').textContent = t('Audit your edited JSON to update results.', '请重新检查编辑后的 JSON。')
    return
  }
  const n = report.before.filter((r) => r.fail.length).length
  $('status').textContent =
    t('Original · ', '原始设计 · ') +
    n +
    ' / ' +
    report.before.length +
    t(' labels below target', ' 段文字未达标') +
    ' · sRGB 8-bit · ±' +
    report.input.tolerance
  $('apply').disabled = !report.best?.alpha
  tabs()
  curve()
  solution()
  controls()
}
function load(d, name) {
  report = null
  error = ''
  index = 0
  $('apply').checked = false
  $('example').value = name
  try {
    report = solve(d)
    pos = report.before[0].witness.at
    $('input').value = JSON.stringify(d, null, 2).replace(/\[\s+(\d+),\s+("#\w+")\s+\]/g, '[$1, $2]')
  } catch (e) {
    error = e.message
  }
  render()
}
function preset(k) {
  load(examples[k], k)
}
$('example').onchange = (e) => preset(e.target.value)
$('reset').onclick = () => {
  preset('sliver')
  $('status').scrollIntoView()
}
$('buffer').onclick = () => load({ ...report.input, tolerance: 2 }, 'custom')
$('lang').onclick = () => {
  zh = !zh
  document.documentElement.lang = t('en', 'zh-CN')
  $('lang').textContent = t('简体中文', 'English')
  for (const e of document.querySelectorAll('[data-zh]')) {
    e.dataset.en ??= e.textContent
    e.textContent = t(e.dataset.en, e.dataset.zh)
  }
  render()
}
$('position').oninput = (e) => move(+e.target.value)
$('apply').onchange = curve
for (const id of ['ramp', 'plot'])
  $(id).onclick = (e) => {
    const box = $(id).getBoundingClientRect()
    move(Math.min(1000, Math.max(0, Math.round(((e.clientX - box.left) * 1000) / box.width))))
  }
$('input').oninput = () => {
  report = null
  error = ''
  $('example').value = 'custom'
  render()
}
$('solve').onclick = () => {
  try {
    const raw = $('input').value
    if (raw.length > 200000) throw Error('200000')
    load(JSON.parse(raw), 'custom')
  } catch (e) {
    error = e instanceof SyntaxError ? 'JSON' : e.message
    report = null
    render()
  }
  $('status').scrollIntoView()
}
function download(text, ext) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([text + '\n'], { type: 'text/plain;charset=utf-8' }))
  a.download = 'rampmark-' + $('example').value + '.' + ext
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 15000)
}
$('report').onclick = () => download(JSON.stringify(report, null, 2), 'json')
$('css').onclick = () => download(report.css, 'css')
$('csv').onclick = () => download(csv(report), 'csv')
preset('sliver')
