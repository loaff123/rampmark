// Real CSS engine readback. Decode browser screenshots locally in memory.
const { chromium } = require('playwright')
const fs = require('node:fs')
const assert = require('node:assert/strict')
async function main() {
  const { solve, score, rgb, profile, lookup, gradient } = await import('../engine.mjs')
  const { examples } = await import('../examples.mjs')
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/usr/bin/chromium' })
  try {
    const result = [],
      page = await browser.newPage({ viewport: { width: 1600, height: 400 } })
    await page.route('**/*', (r) => r.abort())
    for (const [name, original] of Object.entries(examples)) {
      for (const input of original.tolerance === 2
        ? [original]
        : [original, { ...original, tolerance: 2 }]) {
        const r = solve(input)
        for (const repair of [false, true]) {
          if (repair && (!r.best || !r.best.alpha)) continue
          const { tone, alpha } = repair ? r.best : { tone: 'black', alpha: 0 }
          const css = repair ? r.css : '.rampmark{background-image:' + gradient(input, tone, alpha) + '}'
          for (const width of [375, 1280]) {
            const height = 13,
              angle = input.angle ?? 90
            await page.setContent(
              '<style>body{margin:0}' +
                css +
                '</style><div class=rampmark style="width:' +
                width +
                'px;height:' +
                height +
                'px"></div>',
            )
            assert.notEqual(
              await page.locator('div').evaluate((e) => getComputedStyle(e).backgroundImage),
              'none',
            )
            const png = await page.locator('div').screenshot()
            const bytes = await page.evaluate(async (b) => {
              const blob = new Blob([Uint8Array.from(atob(b), (s) => s.charCodeAt(0))], {
                type: 'image/png',
              })
              const img = await createImageBitmap(blob),
                el = document.createElement('canvas')
              el.width = img.width
              el.height = img.height
              const ctx = el.getContext('2d')
              ctx.drawImage(img, 0, 0)
              return Array.from(ctx.getImageData(0, Math.floor(img.height / 2), img.width, 1).data)
            }, png.toString('base64'))
            const cols = profile(input, { ...input.labels[0], start: 0, end: 1000 }, tone, alpha)
            let outside = 0,
              maxError = 0
            const metrics = input.labels.map((l) => ({ name: l.name, minimum: Infinity, failures: 0 }))
            for (let i = 0; i < width; i++) {
              const a = (angle * Math.PI) / 180
              const x =
                500 +
                (1000 * (i + 0.5 - width / 2) * Math.sin(a)) /
                  (width * Math.abs(Math.sin(a)) + height * Math.abs(Math.cos(a)))
              const predicted = rgb(lookup(cols, x).base),
                actual = bytes.slice(i * 4, i * 4 + 3)
              const error = Math.max(...actual.map((v, j) => Math.abs(v - predicted[j])))
              maxError = Math.max(error, maxError)
              if (error > input.tolerance) outside++
              input.labels.forEach((l, j) => {
                if (x < l.start || x > l.end) return
                const q = score(actual, l.ink, 0).ratio
                metrics[j].minimum = Math.min(metrics[j].minimum, q)
                if (q < l.target) metrics[j].failures++
              })
            }
            if (name === 'sliver') {
              if (repair) assert(metrics.every((m) => m.failures === 0))
              else assert(metrics[0].failures > 0)
            }
            if (input.tolerance === 2 && repair) {
              assert.equal(outside, 0)
              assert(metrics.every((m) => m.failures === 0))
            }
            result.push({ name, tolerance: input.tolerance, repair, width, maxError, outside, metrics })
          }
        }
      }
    }
    const out = { chromium: browser.version(), height: 13, rows: result }
    fs.writeFileSync(process.argv[2] || 'preview/render.json', JSON.stringify(out, null, 2) + '\n')
    console.log(
      'CSS render rows',
      result.length,
      'outside tolerance',
      result.filter((x) => x.outside).length,
    )
  } finally {
    await browser.close()
  }
}
main().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
