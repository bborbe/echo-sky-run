// The real graphics reset against any page: the operator's check on the public page or a preview.
//
//   node scripts/graphics-reset-real.mjs [url] [level]
//   url    the game's base URL (default: the public page https://bborbe.github.io/echo-sky-run/)
//   level  a level id (default 3-B); `selection` checks the level selection's tile panel instead
//
// Launches the browser with the machine's graphics card, takes the still picture (freeze=1), crashes the GPU
// process, waits for the picture to come back and compares the canvas pixels before and after. Writes the two
// screenshots to OUT (default /tmp/echo-sky-run-graphics-reset) and prints the measured times. Exits 0 only
// when the picture is back whole.

import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { chromium } from 'playwright'

const BASE = process.argv[2] || 'https://bborbe.github.io/echo-sky-run/'
const LEVEL = process.argv[3] || '3-B'
const OUT = process.env.OUT || '/tmp/echo-sky-run-graphics-reset'
const SELECTION = LEVEL === 'selection'

const browser = await chromium.launch({
  args: ['--mute-audio', '--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist', '--enable-gpu-rasterization'],
})
const page = await browser.newPage({ viewport: { width: 960, height: 540 } })
const errors = []
page.on('pageerror', (err) => errors.push(err.message))
page.on('console', (msg) => {
  if (msg.type() === 'error') errors.push(msg.text())
})

async function digest() {
  return page.evaluate((selection) => {
    const c = document.getElementById('game')
    const ctx = c.getContext('2d')
    let a = 0x811c9dc5
    let painted = 0
    const boxes = selection ? window.__echoSkyRun.tileBoxes() : [{ x: 0, y: 0, w: c.width, h: c.height }]
    for (const b of boxes) {
      const x = Math.max(0, Math.round(b.x))
      const y = Math.max(0, Math.round(b.y))
      const w = Math.min(c.width - x, Math.round(b.w))
      const h = Math.min(c.height - y, Math.round(b.h))
      if (w <= 0 || h <= 0) continue
      const d = ctx.getImageData(x, y, w, h).data
      for (let i = 0; i < d.length; i++) {
        a = Math.imul(a ^ d[i], 0x01000193)
        if (d[i] !== 0) painted++
      }
    }
    return { digest: (a >>> 0).toString(16), painted }
  }, SELECTION)
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const url = SELECTION ? `${BASE}?vol=0&debug=0` : `${BASE}?level=${LEVEL}&vol=0&debug=0&freeze=1`
await page.goto(url, { waitUntil: 'load', timeout: 60000 })
await page.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 30000 })
await sleep(1500)

mkdirSync(OUT, { recursive: true })
// Wait for the still frame to settle (the camera eases by real time), then take the reference picture.
let before = await digest()
for (let i = 0; i < 20; i++) {
  await sleep(150)
  const next = await digest()
  if (next.digest === before.digest && next.painted === before.painted) break
  before = next
}
await page.screenshot({ path: join(OUT, `echo-sky-run-graphics-reset-${LEVEL}-before.png`) })
const hasStore = await page.evaluate(() => typeof window.__echoSkyRun.graphics === 'function')
console.log(`before: digest ${before.digest}, ${before.painted} painted bytes`)

const cdp = await browser.newBrowserCDPSession()
const started = Date.now()
try {
  await cdp.send('Browser.crashGpuProcess')
} catch (err) {
  console.log(`the graphics process could not be crashed: ${err.message}`)
}
let lostAt = null
let restoredAt = null
for (let i = 0; i < 200; i++) {
  if (!hasStore) break
  const g = await page.evaluate(() => window.__echoSkyRun.graphics())
  if (g.lost && lostAt === null) lostAt = Date.now() - started
  if (lostAt !== null && !g.lost) {
    restoredAt = Date.now() - started
    break
  }
  await sleep(25)
}
let after = await digest()
let completeAt = null
for (let i = 0; i < 240; i++) {
  if (after.digest === before.digest && after.painted === before.painted) {
    completeAt = Date.now() - started
    break
  }
  await sleep(25)
  after = await digest()
}
await page.screenshot({ path: join(OUT, `echo-sky-run-graphics-reset-${LEVEL}-after.png`) })
const report = hasStore ? await page.evaluate(() => window.__echoSkyRun.graphics()) : null
console.log(`after:  digest ${after.digest}, ${after.painted} painted bytes`)
if (hasStore) {
  console.log(`store:  lost at ${lostAt ?? '—'} ms, contexts back at ${restoredAt ?? '—'} ms, repaint ${report.repaintMs.toFixed(0)} ms (${report.repaints} pictures)`)
}
console.log(`complete picture back at ${completeAt ?? '—'} ms`)
const ok = after.digest === before.digest && after.painted === before.painted && before.painted > 0
console.log(`${ok ? 'PASS' : 'FAIL'}  the complete picture is back after the graphics reset (${OUT})`)
if (errors.length > 0) console.log(`console errors: ${errors.slice(0, 3).join(' | ')}`)
await browser.close()
process.exit(ok ? 0 : 1)
