import { readFileSync, statSync } from 'node:fs'
import { ratioText, solve, verify, csv } from './engine.mjs'
import { examples } from './examples.mjs'
function read(path, limit) {
  const s = statSync(path)
  if (!s.isFile() || s.size > limit) throw Error('File type or size')
  return JSON.parse(new TextDecoder('utf8', { fatal: true }).decode(readFileSync(path)))
}
const usage =
  'node cli.mjs [--demo|--json|--css|--csv] [sliver|spectrum|clash|bragg|tie|split|input.json] or node cli.mjs --verify report.json'
function run([action = '--demo', path, ...extra]) {
  if (extra.length) throw Error(usage)
  if (action === '--help') return console.log(usage)
  if (action === '--verify' && path) {
    verify(read(path, 16000000))
    return console.log('Report matches recomputation.')
  }
  if (!['--demo', '--json', '--css', '--csv'].includes(action)) throw Error(usage)
  path ??= 'sliver'
  const r = solve(Object.hasOwn(examples, path) ? examples[path] : read(path, 200000))
  if (action === '--json') return console.log(JSON.stringify(r))
  if (action === '--csv') return console.log(csv(r))
  if (action === '--css') {
    if (!r.css) throw Error('No common overlay')
    return console.log(r.css)
  }
  r.before.forEach((a, i) =>
    console.log(
      a.name,
      ratioText(a.ratio),
      a.fail.length ? 'FAIL' : 'PASS',
      'at',
      (a.witness.at / 10).toFixed(5) + '%',
      a.witness.background,
      '→',
      r.after ? ratioText(r.after[i].ratio) : '—',
    ),
  )
  console.log(r.best ? 'Minimum ' + r.best.tone + ' ' + r.best.alpha / 10 + '%' : 'No common overlay')
  console.log('Opacity per mille', JSON.stringify(r.ranges))
}
try {
  run(process.argv.slice(2))
} catch (e) {
  console.error(e instanceof SyntaxError ? 'Invalid JSON' : e.code || e.message)
  process.exitCode = 1
}
