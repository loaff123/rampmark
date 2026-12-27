const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const http = require('node:http')
const { execFileSync } = require('node:child_process')
const { chromium } = require('playwright')

const here = path.resolve(__dirname, '..')
const root = process.env.STATIC_ROOT || here
const capture = process.env.CAPTURE
const prefix = '/rampmark/'
const files = new Set([
  'index.html',
  'style.css',
  'app.mjs',
  'engine.mjs',
  'examples.mjs',
  '.nojekyll',
  'LICENSE',
  'NOTICE.md',
])
const mime = {
  '.mjs': 'text/javascript',
  '.css': 'text/css',
  '.html': 'text/html',
}
const server = http.createServer((req, res) => {
  const pathname = new URL(req.url, 'http://127.0.0.1').pathname
  const file = pathname.slice(prefix.length) || 'index.html'
  if (req.method !== 'GET' || !pathname.startsWith(prefix) || !files.has(file))
    return res.writeHead(404).end()
  fs.readFile(path.join(root, file), (err, buf) => {
    if (err) return res.writeHead(404).end()
    res.setHeader('Content-Type', (mime[path.extname(file)] || 'text/plain') + '; charset=utf-8')
    res.end(buf)
  })
})

async function exercise(browser, url, width, cli) {
  const mobile = width < 500
  const context = await browser.newContext({
    viewport: { width, height: mobile ? 844 : 940 },
    isMobile: mobile,
    hasTouch: mobile,
    serviceWorkers: 'block',
  })
  const requests = [],
    errors = [],
    issues = []
  const allowed = new Set([url, ...[...files].map((name) => new URL(name, url).href)])
  await context.route('**/*', (route) => {
    const req = route.request()
    if (req.method() !== 'GET' || !allowed.has(req.url())) {
      errors.push(['unexpected request', req.method(), req.url()])
      return route.abort()
    }
    requests.push(req.url())
    return route.continue()
  })
  context.on('requestfailed', (req) => errors.push([req.url(), req.failure()?.errorText]))
  context.on('response', (res) => {
    if (!res.ok() && res.status() !== 304) errors.push([res.status(), res.url()])
  })
  const page = await context.newPage()
  page.setDefaultTimeout(20000)
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text())
  })
  page.on('pageerror', (err) => errors.push(err.message))
  const get = (id) => page.locator('#' + id)
  const click = (el) => (mobile ? el.tap() : el.click())
  const activate = (el) => (mobile ? el.tap() : el.press('Enter'))
  const ready = () =>
    page.waitForFunction(() => document.querySelector('#status')?.dataset.ready === 'true')
  function save(name, bytes) {
    if (capture) fs.writeFileSync(path.join(capture, width + '-' + name), bytes)
  }
  async function checkView(label) {
    assert.deepEqual(
      await page.evaluate(() => [innerWidth, document.documentElement.scrollWidth <= innerWidth]),
      [width, true],
      label + ' viewport or overflow',
    )
    const violations = await page.evaluate(async () => {
      const report = await window.axe.run(document, {
        runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
      })
      return report.violations.map((v) => [v.id, v.nodes.map((n) => [n.target, n.failureSummary])])
    })
    if (violations.length) issues.push({ label, violations })
    if (capture) save(label + '.png', await page.screenshot({ fullPage: true, animations: 'disabled' }))
  }
  async function download(label, id) {
    assert(await get(id).isEnabled(), id + ' unavailable')
    await new Promise((resolve) => setTimeout(resolve, 250))
    const [file] = await Promise.all([page.waitForEvent('download'), click(get(id))])
    const ext = id === 'report' ? 'json' : id
    assert(
      file
        .suggestedFilename()
        .toLowerCase()
        .endsWith('.' + ext),
    )
    const bytes = fs.readFileSync(await file.path())
    save(label + '-' + id + '.' + ext, bytes)
    return bytes
  }

  async function verify(label, expected) {
    await ready()
    const result = JSON.parse((await download(label, 'report')).toString('utf8'))
    assert.deepEqual(result.input, expected, label + ' stale report')
    assert(cli.verify(result), label + ' report disagrees with Node')
    return result
  }

  async function checkExports(label, report) {
    const text = (bytes) => bytes.toString('utf8').trimEnd()
    assert.equal(text(await download(label, 'csv')), cli.csv(report).trimEnd(), label + ' incorrect CSV')
    if (report.css === null) {
      assert(await get('css').isDisabled(), 'infeasible case offered CSS')
      return
    }
    const css = text(await download(label, 'css'))
    assert.equal(css, report.css.trimEnd(), label + ' incorrect CSS')
    assert.match(css, /linear-gradient\(/i)
    assert.doesNotMatch(css, /url\s*\(|@import/i)
  }

  async function changeProbe(action, label) {
    const before = await get('probe').innerText()
    assert(before.trim(), 'missing probe text')
    await action()
    await page
      .waitForFunction((text) => document.getElementById('probe').innerText !== text, before, {
        timeout: 4000,
      })
      .catch(() => assert.fail('probe did not update for ' + label))
  }

  async function explore() {
    const slider = get('position')
    assert.equal(await slider.getAttribute('type'), 'range')
    const x = async () => Number(await slider.inputValue())
    if ((await x()) !== 0) await changeProbe(() => slider.press('Home'), 'Home')
    assert.equal(await x(), 0)
    await changeProbe(() => slider.press('ArrowRight'), 'ArrowRight')
    assert.equal(await x(), 1)
    await changeProbe(() => slider.press('End'), 'End')
    assert.equal(await x(), 1000)
    const strip = get('ramp')
    await strip.scrollIntoViewIfNeeded()
    const box = await strip.boundingBox()
    assert(box && box.width > 100 && box.height >= 12, 'ramp missing or too small')
    const position = { x: Math.round(box.width * 0.31), y: Math.floor(box.height / 2) }
    await changeProbe(() => (mobile ? strip.tap({ position }) : strip.click({ position })), 'ramp')
    assert(Math.abs((await x()) - 310) < 40, 'ramp coordinate mapped to unexpected position')
    const apply = get('apply')
    await changeProbe(() => (mobile ? apply.tap() : apply.press('Space')), 'apply')
    await checkView('applied')
    await changeProbe(() => click(apply), 'restore')
  }

  async function stale() {
    for (const id of ['report', 'css', 'csv'])
      assert(await get(id).isDisabled(), 'stale ' + id + ' available')
  }

  async function edit(value) {
    if (!(await get('input').isVisible()))
      await click(get('input').locator('xpath=ancestor::details[1]/summary'))
    await get('input').fill(value)
    await stale()
    await activate(get('solve'))
  }

  async function reject(value, label) {
    await edit(value)
    await get('error').waitFor({ state: 'visible' })
    assert.equal(await get('error').getAttribute('role'), 'alert')
    assert((await get('error').innerText()).trim())
    await stale()
    await checkView(label)
  }

  try {
    await page.goto(url)
    await ready()
    assert.equal(await get('example').inputValue(), 'sliver')
    assert.match(await page.locator('html').getAttribute('lang'), /^en/)
    await page.evaluate(require('axe-core').source)
    await checkView('demo')
    assert.match(await get('sample').innerText(), /misses a failure/)
    const demo = await verify('demo', cli.defaultReport.input)
    assert.deepEqual(demo.input, cli.examples.sliver)
    assert.deepEqual(demo.ranges, cli.defaultReport.ranges)
    assert(demo.css, 'default scenario must have a repair')
    await checkExports('demo', demo)
    await get('tabs').locator('button').nth(1).click()
    assert.equal(await get('count').innerText(), '2')
    await get('spans').locator('button').first().click()
    assert.match(await get('probe').innerText(), /Fail/)
    await get('tabs').locator('button').first().click()
    await activate(get('jump'))
    assert.match(await get('probe').innerText(), /1\.65033/)
    await explore()
    await activate(get('lang'))
    assert.match(await page.locator('html').getAttribute('lang'), /^zh/)
    assert.match(await page.locator('body').innerText(), /[一-鿿]{4}/)
    await checkView('zh')
    for (const name of ['spectrum', 'clash']) {
      await get('example').selectOption(name)
      const report = await verify(name, cli.examples[name])
      if (name === 'clash') assert.equal(report.css, null)
      await checkExports(name, report)
      await checkView(name)
    }
    await click(get('reset'))
    await ready()
    assert.equal(await get('example').inputValue(), 'sliver')
    await reject('{"stops":[', 'malformed')
    const custom = {
      stops: [
        [0, '#000000'],
        [1000, '#FFFFFF'],
      ],
      labels: [{ name: 'Heading', ink: '#FFFFFF', start: 0, end: 1000, target: 4.5 }],
      tolerance: 0,
    }
    await reject(
      JSON.stringify({
        ...custom,
        stops: [
          [0, '#000000'],
          [0, '#888888'],
          [1000, '#FFFFFF'],
        ],
      }),
      'duplicate',
    )
    await edit(JSON.stringify(custom))
    const repaired = await verify('custom', custom)
    assert(await get('error').isHidden())
    assert.equal(await get('example').inputValue(), 'custom')
    // White text at 4.5:1 needs every gray background channel <=118.
    // At opacity 535/1000, white rounds to 119. At 536/1000 it rounds to 118.
    assert.deepEqual(repaired.ranges, { black: [[536, 1000]], white: [] })
    await checkExports('custom', repaired)
    await checkView('custom')
    const edge = {
      ...custom,
      stops: [
        [0, '#358094'],
        [1000, '#358094'],
      ],
    }
    await edit(JSON.stringify(edge))
    await verify('edge', edge)
    assert.match(await get('worst').innerText(), /4\.49999/)
    await click(get('buffer'))
    await verify('buffer', { ...edge, tolerance: 2 })
    for (const name of ['tie', 'split', 'bragg']) {
      await get('example').selectOption(name)
      await verify(name, cli.examples[name])
      await checkView(name)
    }
    await page.reload()
    await ready()
    assert.equal(await get('example').inputValue(), 'sliver')
    assert(await get('error').isHidden())
    assert.deepEqual(JSON.parse(await get('input').inputValue()), demo.input)
    for (const name of ['', 'style.css', 'app.mjs', 'engine.mjs', 'examples.mjs'])
      assert(requests.includes(new URL(name, url).href), 'missing asset ' + name)
    assert.deepEqual(errors, [])
    assert.deepEqual(issues, [])
  } finally {
    console.log(JSON.stringify({ width, requests: requests.length, errors, issues }))
    await context.close()
  }
}

async function main() {
  const { verify, csv } = await import('../engine.mjs')
  const { examples } = await import('../examples.mjs')
  const raw = execFileSync(process.execPath, ['cli.mjs', '--json'], { cwd: here, encoding: 'utf8' })
  const cli = { defaultReport: JSON.parse(raw), csv, examples, verify }
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/usr/bin/chromium' })
  try {
    let url = process.argv[2]
    if (!url) {
      await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
      url = 'http://127.0.0.1:' + server.address().port + prefix
    }
    assert.equal(new URL(url).pathname, prefix)
    if (capture) fs.mkdirSync(capture, { recursive: true })
    for (const width of [1280, 390]) await exercise(browser, url, width, cli)
  } finally {
    await browser.close()
    if (server.listening) server.close()
  }
}
main().catch((err) => {
  console.error(err)
  process.exitCode = 1
})
