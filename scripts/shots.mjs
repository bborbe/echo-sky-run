// Screenshots from debug spawn URLs at the two resolutions the slice is judged at, each with a
// greyscale + blur twin, plus the sprite contact sheet.
//
//   SHOTS_URL   page to drive (default: the local `vite preview` build on 4189)
//   SHOTS_DIR   where to write the PNGs (default: shots/, gitignored)
//   SHOTS_POSES comma-separated pose names to limit the run (default: all)
//
// `freeze=1` is load-bearing: a shot from a live page catches whatever frame happened to be up, so
// two runs would differ. Frozen, the page renders one still frame and the shot is reproducible.
//
// The blur twin is the readability check (Rating Guide check I): CSS `grayscale(1) blur(…)` over the
// scaled render. The blur is 1.5 logical px — the strength of the operator's art-direction check,
// 3 CSS px on a 2× scene — so 3.6 px at 960×540 and 7.2 px at 1920×1080. Each blurred shot is also
// measured: the mean grey of every element's box against the ring of background around it, written
// to readability.json. Those numbers are evidence; the verdict is the operator's.
//
// The browser is launched muted, and the session is closed as soon as its shots are taken.

import { mkdirSync, writeFileSync } from 'node:fs'
import { chromium } from 'playwright'

const URL_BASE = process.env.SHOTS_URL || 'http://localhost:4189/echo-sky-run/'
const OUT_DIR = process.env.SHOTS_DIR || 'shots'
const ONLY = (process.env.SHOTS_POSES || '').split(',').filter(Boolean)
const SIZES = [
  [960, 540],
  [1920, 1080],
]
/** The readability blur, in logical pixels. */
const BLUR_LOGICAL_PX = 1.5

/**
 * The poses: a spawn spot (pixel coordinates; Pip Small stands 14 px above his floor's top row), an
 * optional Echo spot, and a script run through the test seam before the shot.
 */
const POSES = [
  // 1-1 under the mill: Pip on the valley floor beside the checkpoint, the wheel and the leap above him.
  { name: '1-1', query: '?level=1-1&x=880&y=322' },
  // The gallery's lip, over the pen with the first walker.
  { name: 'gear-goomba', query: '?level=1-1&x=418&y=226' },
  // The Steam-Turtle in 1-2's pen, seen from the plank over it. The shell is made in the old layout, where
  // the drop onto the turtle is timed.
  { name: 'steam-turtle', query: '?level=1-2&x=610&y=370' },
  { name: 'shell', query: '?level=test-old-1-2&x=738&y=170', script: 'stomp' },
  // 1-2 from its first footstep: the shut sluice under the street with the flag behind it.
  { name: '1-2', query: '?level=1-2' },
  // The race: an Echo holds the last gear, the sluice stands up through the street, and Pip is under it.
  { name: '1-2-race', query: '?level=1-2&x=540&y=258&echo=728,160', idle: 20 },
  // The burrow under the first terrace, with the block in its roof.
  { name: 'qblock', query: '?level=1-1&x=236&y=322' },
  { name: 'small-gap', query: '?level=test-old-1-1&x=420&y=178' },
  // The plank out of the well, at the pit.
  { name: 'echo-gap', query: '?level=1-1&x=592&y=306' },
  // The Echo over the pit at three heights: against the open sky, the hills and the near bushes. 100
  // idle steps drain its timer ring to just over half.
  { name: 'echo-far', query: '?level=1-1&x=592&y=306&echo=660,190', idle: 100 },
  { name: 'echo-mid', query: '?level=1-1&x=592&y=306&echo=660,250', idle: 100 },
  { name: 'echo-near', query: '?level=1-1&x=592&y=306&echo=660,310', idle: 100 },
  // The four screens of the loop, each over the level so the panel's contrast is judged against the
  // game it covers rather than against an empty canvas.
  { name: 'tiles', query: '?level=1-1&x=880&y=322', screen: 'tiles' },
  { name: 'pause', query: '?level=1-1&x=880&y=322', screen: 'pause' },
  { name: 'settings', query: '?level=1-1&x=880&y=322', screen: 'settings' },
  { name: 'results', query: '?level=1-1&x=880&y=322', screen: 'results' },
  // The world-1 fixture scene: one of every new sprite, measured for the readability band. Append-only
  // — a per-level preview session adds its own pose to this same list.
  { name: 'world1-new', query: '?fixture=world1-new&x=300&y=178' },
  // The old 1-2's hint stone and the nearest `?` block in one frame, so the two marks are compared side by
  // side: the stone teaches help, the block dispenses an item, and they must not look like the same
  // object. The operator's SC1 evidence at both resolutions.
  { name: '1-2-hint', query: '?level=test-old-1-2&x=200&y=242' },
  // 1-3's readability judgements: the glasshouse with its bot, the hatch from the cellar with the court's bot
  // over it, the bay where the Echo goes, the awnings over the court, and the Gust-Wing's dip.
  { name: '1-3-glasshouse', query: '?level=1-3&x=382&y=274' },
  { name: '1-3-hatch', query: '?level=1-3&x=1016&y=322' },
  { name: '1-3-bay', query: '?level=1-3&x=1120&y=354' },
  { name: '1-3-awnings', query: '?level=1-3&x=1129&y=210' },
  { name: '1-3-dip', query: '?level=1-3&x=1424&y=210' },
  // 1-4's readability judgements: the mill beyond the field from the first footstep, the first lift beside its
  // block, the two presses from the flag, the picture over the second lift, the gear with its lift and gate, and
  // the bell from under it.
  { name: '1-4', query: '?level=1-4' },
  { name: '1-4-lift', query: '?level=1-4&x=780&y=818' },
  { name: '1-4-ghost', query: '?level=1-4&x=850&y=642' },
  { name: '1-4-presses', query: '?level=1-4&x=854&y=402' },
  { name: '1-4-second-lift', query: '?level=1-4&x=660&y=402' },
  { name: '1-4-gate', query: '?level=1-4&x=802&y=258' },
  { name: '1-4-bell', query: '?level=1-4&x=1186&y=226' },
  // 2-1's readability judgements: the ride board, the edge of the dry dock, the first open water, the stack with
  // its coin, the flag before the beetle yard, the yard, the launch with the buoys that point the way, the shallows, and the ship.
  { name: '2-1-board', query: '?level=2-1&x=144&y=322' },
  { name: '2-1-dry-dock', query: '?level=2-1&x=576&y=322' },
  { name: '2-1-first-water', query: '?level=2-1&x=1376&y=322' },
  { name: '2-1-stack', query: '?level=2-1&x=1904&y=242' },
  { name: '2-1-switch', query: '?level=2-1&x=2012&y=242', idle: 90 },
  { name: '2-1-yard-flag', query: '?level=2-1&x=2400&y=322' },
  { name: '2-1-beetle-yard', query: '?level=2-1&x=2496&y=322' },
  { name: '2-1-launch', query: '?level=2-1&x=3120&y=322' },
  { name: '2-1-shallows', query: '?level=2-1&x=3424&y=418' },
  { name: '2-1-ship', query: '?level=2-1&x=3696&y=242' },
  // 2-2's readability judgements: the spawn with the first lift, the shuttle over the water, the pen with its crab,
  // the switch and gate, the winch house over the yard, and the moment: the lift, the stack and the far dock.
  { name: '2-2', query: '?level=2-2' },
  { name: '2-2-water', query: '?level=2-2&x=848&y=592' },
  { name: '2-2-pen', query: '?level=2-2&x=1184&y=592' },
  { name: '2-2-switch', query: '?level=2-2&x=1456&y=544' },
  { name: '2-2-yard', query: '?level=2-2&x=1760&y=592' },
  { name: '2-2-moment', query: '?level=2-2&x=2432&y=528' },
  { name: '2-2-far-dock', query: '?level=2-2&x=2656&y=416' },
  // 2-3's: the spawn with the first net, the container, the gull in its hatch, the bot's deck, the zigzag, the quay
  // with the gull over the sea, and the ship.
  { name: '2-3', query: '?level=2-3' },
  { name: '2-3-container', query: '?level=2-3&x=400&y=1026' },
  { name: '2-3-hatch', query: '?level=2-3&x=846&y=962' },
  { name: '2-3-bot', query: '?level=2-3&x=1200&y=786' },
  { name: '2-3-nets', query: '?level=2-3&x=1616&y=610' },
  { name: '2-3-moment', query: '?level=2-3&x=2128&y=514' },
  { name: '2-3-ship', query: '?level=2-3&x=2560&y=178' },
  // 2-4's: the spawn with the lift and the net, the ferry over the beetles' yard, the water and its container,
  // the ledge and the gate, the tender at the dock's end, the mole and the container on its crane, the quay.
  { name: '2-4', query: '?level=2-4' },
  { name: '2-4-yard', query: '?level=2-4&x=700&y=226' },
  { name: '2-4-water', query: '?level=2-4&x=1050&y=400' },
  { name: '2-4-gate', query: '?level=2-4&x=1480&y=400' },
  { name: '2-4-practice', query: '?level=2-4&x=2080&y=400' },
  { name: '2-4-moment', query: '?level=2-4&x=3400&y=400' },
  { name: '2-4-quay', query: '?level=2-4&x=4900&y=400' },
  // 3-1's readability judgements: the spawn under the first step, the sign over the pit, the shallow well with its
  // light, the beetle stretch and its coin ledge, and the deep well.
  { name: '3-1', query: '?level=3-1' },
  { name: '3-1-sign', query: '?level=3-1&x=560&y=34' },
  { name: '3-1-shallow-well', query: '?level=3-1&x=912&y=112' },
  { name: '3-1-beetles', query: '?level=3-1&x=1280&y=112' },
  { name: '3-1-deep-well', query: '?level=3-1&x=1968&y=112' },
  // 3-2's readability judgements: the spawn and first switch, the walkway and its sign, the first look at the bat's
  // cave, the Glow-Bat's wall, and the sweeping crystal wall.
  { name: '3-2', query: '?level=3-2' },
  { name: '3-2-walkway', query: '?level=3-2&x=544&y=112' },
  { name: '3-2-look', query: '?level=3-2&x=800&y=112' },
  { name: '3-2-bat', query: '?level=3-2&x=1232&y=112' },
  { name: '3-2-wall', query: '?level=3-2&x=1568&y=48' },
  // 3-3's readability judgements: the spawn and the first pit, the slimes' tunnel, the bridge and its plate,
  // the guard's lane and shaft, the plate at the bottom, and gate 5 up on the right.
  { name: '3-3', query: '?level=3-3' },
  { name: '3-3-pit', query: '?level=3-3&x=240&y=176' },
  { name: '3-3-tunnel', query: '?level=3-3&x=560&y=192' },
  { name: '3-3-bridge', query: '?level=3-3&x=720&y=192' },
  { name: '3-3-guard', query: '?level=3-3&x=912&y=256' },
  { name: '3-3-plate', query: '?level=3-3&x=1328&y=336' },
  { name: '3-3-gate', query: '?level=3-3&x=1504&y=288' },
  // 3-4's readability judgements: the spawn and the first piston, the lane with its wall, the two bats' room,
  // the hall over the hole and the last door.
  { name: '3-4', query: '?level=3-4' },
  { name: '3-4-tower', query: '?level=3-4&x=144&y=466' },
  { name: '3-4-lane', query: '?level=3-4&x=384&y=386' },
  { name: '3-4-bats', query: '?level=3-4&x=640&y=386' },
  { name: '3-4-door', query: '?level=3-4&x=1152&y=450' },
  // 4-1's: the spawn with the board and the first updraft, the hall with its fan, the ledge over the pit, and the
  // tall shaft from its foot.
  { name: '4-1', query: '?level=4-1' },
  { name: '4-1-wind', query: '?level=4-1&x=1100&y=498' },
  { name: '4-1-hall', query: '?level=4-1&x=1532&y=562' },
  { name: '4-1-ledge', query: '?level=4-1&x=1852&y=354' },
  { name: '4-1-shaft', query: '?level=4-1&x=2522&y=322' },
  // 4-2's: the spawn, the board at the first stream, the pool with its switch and gate, the grating over the eel, the
  // bank before the pit with its fan, and the last stream.
  { name: '4-2', query: '?level=4-2' },
  { name: '4-2-stream', query: '?level=4-2&x=352&y=402' },
  { name: '4-2-pool', query: '?level=4-2&x=1000&y=354' },
  { name: '4-2-eel', query: '?level=4-2&x=1520&y=290' },
  { name: '4-2-pit', query: '?level=4-2&x=1990&y=338' },
  { name: '4-2-last', query: '?level=4-2&x=2400&y=290' },
  // 4-3's: the spawn with its board, the saw's corridor, the lift, the belt that feeds the draft, the slit with its block, and the last belt over the pit.
  { name: '4-3', query: '?level=4-3' },
  { name: '4-3-saw', query: '?level=4-3&x=600&y=418' },
  { name: '4-3-lift', query: '?level=4-3&x=960&y=466' },
  { name: '4-3-draft', query: '?level=4-3&x=1280&y=290' },
  { name: '4-3-slit', query: '?level=4-3&x=1632&y=290' },
  { name: '4-3-pit', query: '?level=4-3&x=2048&y=290' },
  // 4-4's: the spawn with its board, the saw's shaft, the chimney's lift, the stream's switch, and the flood with the storm.
  { name: '4-4', query: '?level=4-4' },
  { name: '4-4-shaft', query: '?level=4-4&x=120&y=560' },
  { name: '4-4-lift', query: '?level=4-4&x=440&y=330' },
  { name: '4-4-stream', query: '?level=4-4&x=1320&y=360' },
  { name: '4-4-flood', query: '?level=4-4&x=1880&y=160' },
  // The Stormwright's rig (4-B): the ox's wind fight, one capture per round, all three driven by the
  // `?phase=` debug key (round 1, 2, 3) rather than by playing the fight to each round.
  { name: '4-B', query: '?level=4-B&phase=1' },
  { name: '4-B-phase-2', query: '?level=4-B&phase=2' },
  { name: '4-B-phase-3', query: '?level=4-B&phase=3' },
  // 5-1's: the spawn with the caged beetle, the bait's switch, the glass case, the shell's gates, the golden gallery and the chamber.
  { name: '5-1', query: '?level=5-1' },
  { name: '5-1-bait', query: '?level=5-1&x=608&y=274' },
  { name: '5-1-case', query: '?level=5-1&x=1760&y=274' },
  { name: '5-1-shell', query: '?level=5-1&x=2560&y=274' },
  { name: '5-1-gallery', query: '?level=5-1&x=3184&y=178' },
  { name: '5-1-chamber', query: '?level=5-1&x=3344&y=274' },
  // 5-2's: the spawn under the grating, 1b's bank, the crossing's containers, the far bank, 2b's deck, step 3's dock and the ride's shoulder.
  { name: '5-2', query: '?level=5-2' },
  { name: '5-2-1b', query: '?level=5-2&x=560&y=274' },
  { name: '5-2-crossing', query: '?level=5-2&x=1360&y=322' },
  { name: '5-2-far-bank', query: '?level=5-2&x=1880&y=322' },
  { name: '5-2-2b', query: '?level=5-2&x=2304&y=258' },
  { name: '5-2-step3', query: '?level=5-2&x=2992&y=322' },
  { name: '5-2-ride', query: '?level=5-2&x=3536&y=226' },
  // The old 1-4's own palette: the furnace-amber sky and the charcoal ground from the spawn.
  { name: 'old-1-4', query: '?level=test-old-1-4' },

  // World 2's art, on the fixture scene that draws it: the Drift Relay's marker post. The readability
  // check measures exactly the elements `elements()` reports, so this pose is what puts the world-2
  // sprite into readability.json before the build places it.
  { name: 'world2-art', query: '?level=1-1&fixture=world2' },
  // The Ferrier's room, one capture per round: the quay and her first berth, the hall and the load,
  // and the last round in its golden evening.
  { name: '2-B', query: '?level=2-B&x=80&y=306' },
  { name: '2-B-round-2', query: '?level=2-B&x=914&y=306' },
  { name: '2-B-round-3', query: '?level=2-B&x=1810&y=306' },
  // The Relic Vault: the secret level's amethyst palette, with the Echo Goggles badge top-left.
  { name: '1-S', query: '?level=1-S' },
  // The Clockwork Baron (FISTS), one capture per round, driven by the `?phase=` debug key rather than
  // by playing the fight to each round.
  { name: '1-B-phase-1', query: '?level=1-B&phase=1' },
  { name: '1-B-phase-2', query: '?level=1-B&phase=2' },
  { name: '1-B-phase-3', query: '?level=1-B&phase=3' },
  // The ending screen, booted directly with `?ending=1` so the crown, star and heading are captured.
  { name: 'ending', query: '?ending=1&freeze=1' },
].filter((p) => ONLY.length === 0 || ONLY.includes(p.name))

mkdirSync(OUT_DIR, { recursive: true })

const browser = await chromium.launch({ args: ['--mute-audio'] })
let failed = false
const readability = []

/** Run in the page: composite both canvases, apply the blur twin's filter, measure each element. */
function measure(blurPx) {
  const sky = document.querySelector('#sky')
  const game = document.querySelector('#game')
  const W = window.innerWidth
  const H = window.innerHeight
  const comp = document.createElement('canvas')
  comp.width = W
  comp.height = H
  const c = comp.getContext('2d')
  c.imageSmoothingEnabled = true
  c.drawImage(sky, 0, 0, W, H)
  c.imageSmoothingEnabled = false
  c.drawImage(game, 0, 0, W, H)
  const out = document.createElement('canvas')
  out.width = W
  out.height = H
  const o = out.getContext('2d')
  o.filter = `grayscale(1) blur(${blurPx}px)`
  o.drawImage(comp, 0, 0)
  const data = o.getImageData(0, 0, W, H).data

  const api = window.__echoSkyRun
  const scale = H / 224
  const camX = api.cameraX()
  const camY = api.cameraY()
  const grey = (x, y) => data[(y * W + x) * 4]
  const inside = (r, x, y) => x >= r.x0 && x < r.x1 && y >= r.y0 && y < r.y1
  const rect = (e, pad) => ({
    x0: Math.max(0, Math.round((e.x - camX - pad) * scale)),
    y0: Math.max(0, Math.round((e.y - camY - pad) * scale)),
    x1: Math.min(W, Math.round((e.x + e.w - camX + pad) * scale)),
    y1: Math.min(H, Math.round((e.y + e.h - camY + pad) * scale)),
  })
  const results = []
  for (const e of api.elements()) {
    const inner = rect(e, 0)
    if (inner.x1 - inner.x0 < 2 || inner.y1 - inner.y0 < 2) continue
    const outer = rect(e, 6)
    let si = 0
    let ni = 0
    let so = 0
    let no = 0
    for (let y = outer.y0; y < outer.y1; y++) {
      for (let x = outer.x0; x < outer.x1; x++) {
        if (inside(inner, x, y)) {
          si += grey(x, y)
          ni++
        } else {
          so += grey(x, y)
          no++
        }
      }
    }
    if (ni === 0 || no === 0) continue
    const element = si / ni
    const ring = so / no
    results.push({ name: e.name, element: Math.round(element), ring: Math.round(ring), delta: Math.round(element - ring) })
  }
  return results
}

try {
  for (const [width, height] of SIZES) {
    const blurPx = (BLUR_LOGICAL_PX * height) / 224
    for (const pose of POSES) {
      const page = await browser.newPage({ viewport: { width, height } })
      const errors = []
      page.on('console', (msg) => {
        if (msg.type() === 'error') errors.push(msg.text())
      })
      page.on('pageerror', (err) => errors.push(String(err)))

      try {
        const response = await page.goto(URL_BASE + pose.query + '&freeze=1', { waitUntil: 'load' })
        if (response?.status() !== 200) throw new Error(`page returned ${response?.status()}`)

        await page.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
        // The controls card is up on first load; a shot of it is a shot of the card, not the game.
        await page.evaluate(() => window.__echoSkyRun.hideControls())
        await page.evaluate(
          ({ script, idle, screen }) => {
            const api = window.__echoSkyRun
            if (screen) {
              // A menu screen over the level: open it, then hold the still frame.
              api.openScreen(screen)
              api.hold()
              return
            }
            if (script === 'stomp') {
              // Fall onto the Steam-Turtle until the stomp lands, then a few frames of the bounce.
              for (let i = 0; i < 120 && api.state().score === 0; i++) api.step({})
              if (api.state().score === 0) throw new Error('the stomp never landed')
              for (let i = 0; i < 6; i++) api.step({})
            }
            for (let i = 0; i < (idle ?? 0); i++) api.step({})
            // Seam steps pause; hold() turns that into a freeze without the PAUSED plate.
            if (script || idle) api.hold()
          },
          { script: pose.script ?? null, idle: pose.idle ?? 0, screen: pose.screen ?? null },
        )
        // Two frames: the first paints, the second is the still the screenshot captures.
        await page.evaluate(
          () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
        )

        const frozen = await page.evaluate(() => window.__echoSkyRun.frozen())
        if (!frozen) throw new Error('freeze=1 did not hold the simulation — the shot would be a moving frame')

        const base = `${OUT_DIR}/${pose.name}-${width}x${height}`
        await page.screenshot({ path: `${base}.png` })
        await page.evaluate((px) => {
          document.documentElement.style.filter = `grayscale(1) blur(${px}px)`
        }, blurPx)
        await page.screenshot({ path: `${base}-blur.png` })
        await page.evaluate(() => {
          document.documentElement.style.filter = ''
        })
        const measured = await page.evaluate(measure, blurPx)
        readability.push({ pose: pose.name, size: `${width}x${height}`, blurPx: Number(blurPx.toFixed(2)), elements: measured })

        if (errors.length > 0) throw new Error(`console errors: ${errors.slice(0, 3).join(' | ')}`)
        console.log(`shot: ${base}.png + -blur.png  ${measured.map((m) => `${m.name} Δ${m.delta}`).join('  ')}`)
      } catch (err) {
        failed = true
        console.log(`FAIL  ${pose.name} ${width}x${height} — ${err}`)
      } finally {
        await page.close()
      }
    }
  }

  // The contact sheet: every animation, every frame, over the sky and the hill colour.
  if (ONLY.length === 0) {
    const page = await browser.newPage({ viewport: { width: 1600, height: 900 } })
    try {
      await page.goto(URL_BASE + '?sheet=1', { waitUntil: 'load' })
      await page.waitForSelector('#sheet')
      await page.screenshot({ path: `${OUT_DIR}/contact-sheet.png`, fullPage: true })
      console.log(`shot: ${OUT_DIR}/contact-sheet.png`)
    } catch (err) {
      failed = true
      console.log(`FAIL  contact sheet — ${err}`)
    } finally {
      await page.close()
    }
  }
} finally {
  await browser.close()
}

writeFileSync(`${OUT_DIR}/readability.json`, JSON.stringify(readability, null, 2) + '\n')
console.log(`readability: ${OUT_DIR}/readability.json`)
process.exit(failed ? 1 : 0)
