// End-to-end check for level 1-1: load the real page in a real browser, drive the input layer with
// real key events, play the level through the same fixed-step simulation the frame loop uses, and
// require that the gap is crossed on a mid-air Echo and the goal flag reached — with no console
// error anywhere.
//
//   E2E_URL   page to drive (default: the local `vite preview` build)
//   SHOT_PATH where to write the screenshot (default: /tmp/echo-sky-run-1-1.png)
//   E2E_PART  run one of the six parts only: 1, 2, 3, 4, 5 or 6 (default: all of them)
//
// The browser is launched muted: audio on the operator's speakers is a defect, not noise.

import { execFileSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from 'playwright'
import { createServer } from 'vite'
import { level11FastRouteInputs } from '../src/levels/level1-1.route.ts'
import { level12FastRouteInputs } from '../src/levels/level1-2.route.ts'
import { LEVEL_1_1_ROWS, LEVEL_META } from '../src/levels/level1-1.level.ts'
import * as MILL_1_4 from '../src/levels/level1-4.level.ts'
import { CELLAR, COURT, DIP, HATCH, LEVEL_1_3_ROWS } from '../src/levels/level1-3.level.ts'
import { DOCK_ROW as DOCK_ROW_2_1, FLAG as FLAG_2_1 } from '../src/levels/level2-1.level.ts'
import { profileRules } from '../src/levels/level-rules.ts'
import { decodeInputs } from '../src/levels/replay-format.ts'
import { createSim, stepSim } from '../src/game/sim.ts'
import { PLAYER_W, SMALL_H, SUPER_H, TILE } from '../src/physics/constants.ts'
import { findSecretSwitchSpawns, parseLevel } from '../src/physics/tilemap.ts'
import { holdsLimit, MENU_FRAME_LIMIT, PLAY_FRAME_LIMIT } from '../src/game/frame-budget.ts'
import { relicsKey, timesKey } from '../src/levels/revisions.ts'
import { describeFrames, measureFrames } from './frame-window.mjs'
import { countWayChimes, holdsWayChimeRule, WAY_CHIME_RULE } from './way-chime.mjs'
import { graphicsResetChecks } from './graphics-reset.mjs'
import {
  holdsDeathPressRule, holdsLampSignRule, holdsOtherReasonsRule, holdsSupplySignRule, holdsVaultSignRule, holdsWallSignRule, DEATH_PRESS_RULE, LAMP_SIGN_RULE,
  OTHER_REASONS_RULE, pressAfterDeath, pressBeforeTheLamp, pressBesideWall, pressForOtherReasons, pressTwiceInTheVault, pressWithoutSupply, SUPPLY_SIGN_RULE, VAULT_SIGN_RULE, WALL_SIGN_RULE,
} from './wall-sign.mjs'

const URL = process.env.E2E_URL || 'http://localhost:4173/echo-sky-run/'
const SHOT_PATH = process.env.SHOT_PATH || '/tmp/echo-sky-run-1-1.png'
// The save keys the current layouts' best times are stored under.
const BEST_1_1 = timesKey('1-1')
/** On 1-1, from the grass of the well before the pit: a jump, an Echo at its top, and off it on to the plank. */
const OUT_OF_THE_WELL = Array.from({ length: 80 }, (_, f) => ({ jump: f > 0 && f < 56, jumpPressed: f === 1, echoPressed: f === 25 }))
const BEST_1_3 = timesKey('1-3')

// The check runs in PARTS parts of similar length, so CI can run them side by side. E2E_PART
// picks one; without it, all of them run in one go. A part starts with a fresh browser and an empty save, so
// it may use only what is declared above the `try`, never what an earlier part declared or left on the page.
const PARTS = 6
const PART = process.env.E2E_PART ? Number(process.env.E2E_PART) : null
if (PART !== null && !(Number.isInteger(PART) && PART >= 1 && PART <= PARTS)) {
  console.log(`FAIL  E2E_PART must be 1 to ${PARTS}, not "${process.env.E2E_PART}"`)
  process.exit(1)
}
const inPart = (part) => PART === null || PART === part

// 1-3's recorded way to its secret switch (`scripts/secret-way.json`, the run `scripts/whole-game.mjs`
// plays and `secret-way.fixture.test.ts` holds) and the switch's own tile: the one tile whose touch the
// sim latches into the 1-S unlock. A start with no practice parameter (`?level=1-3` alone) records the
// touch; `?x=`/`?y=` make it a practice start, whose touch saves nothing.
const SECRET_WAY = JSON.parse(readFileSync(new globalThis.URL('./secret-way.json', import.meta.url), 'utf8'))
const SWITCH_1_3 = findSecretSwitchSpawns(parseLevel(LEVEL_1_3_ROWS))[0]
/** Pip's own box against the switch's tile: the sim's touch test (`overlapsCell`). */
const SWITCH_DIMS = { w: PLAYER_W, smallH: SMALL_H, superH: SUPER_H, tile: TILE }

/**
 * Play 1-3's recorded way from the level's own start through the same seam step the frame loop uses,
 * and stop on the frame Pip's box first overlaps the secret switch's tile — the sim's own touch test
 * (x + w > tile.x, x < tile.x + TILE, y + h > tile.y, y < tile.y + TILE), so the run stops there and
 * never reaches the goal (a screen change flushes the save). The shell records a touched switch on
 * its own frame, not in the seam step, so two frames are let to run before this returns.
 */
const playToSwitch = (target) =>
  target.evaluate(
    async ([recorded, tile, dims]) => {
      const game = window.__echoSkyRun
      game.resume()
      game.reset()
      const inputs = recorded.flatMap(([frames, input]) => Array.from({ length: frames }, () => input))
      let reached = false
      for (const input of inputs) {
        const s = game.step(input)
        const h = s.power === 'super' ? dims.superH : dims.smallH
        if (s.x + dims.w > tile.x && s.x < tile.x + dims.tile && s.y + h > tile.y && s.y < tile.y + dims.tile) {
          reached = true
          break
        }
        if (s.goalReached) break
      }
      if (reached) await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
      const s = game.state()
      return { reached, frames: s.frames, x: s.x, y: s.y, power: s.power, goalReached: s.goalReached }
    },
    [SECRET_WAY['1-3'], SWITCH_1_3, SWITCH_DIMS],
  )

// The meadow kit's sky, one colour per screen row, from the game's own palette. The palette reads the level
// catalogue through Vite's `import.meta.glob`, so Vite has to load it.
const vite = await createServer({ appType: 'custom', logLevel: 'error', server: { middlewareMode: true, hmr: false, ws: false } })
const { MEADOW_THEME, SKY } = await vite.ssrLoadModule('/src/render/art/palette.ts')
const { skyColourAt, skyStops } = await vite.ssrLoadModule('/src/render/parallax.ts')
const { tileGroups } = await vite.ssrLoadModule('/src/levels/catalogue.ts')
const { freshSave, isUnlocked } = await vite.ssrLoadModule('/src/save/save.ts')
const { SET_HEADING_H, TILE_H, TILE_ROW_PITCH, tileVisibleRows, tileViewportHeight } = await vite.ssrLoadModule('/src/render/menu-layout.ts')
const meadowStops = skyStops({ ...SKY, ...MEADOW_THEME.sky })
const MEADOW_SKY = Array.from({ length: 224 }, (_, y) => skyColourAt(y + 0.5, meadowStops))
await vite.close()

// The level selection's expectations come from the catalogue itself: the shipped tiles in order,
// how many world rows they fill, the newest (last) tile, and the layout's visible rows and viewport.
// Read against a fresh save, the way a first load reads it: a secret level is a tile only once the
// save has unlocked it, so the fresh page lists the linear levels and no secret.
const SHIPPED_GROUPS = tileGroups((id) => isUnlocked(freshSave(), id))
const SHIPPED_TILES = SHIPPED_GROUPS.flatMap((group) => group.items.map((item) => item.label))
const SHIPPED_ROWS = SHIPPED_GROUPS.length
const FIRST_TILE = SHIPPED_TILES[0]
const LAST_TILE = SHIPPED_TILES[SHIPPED_TILES.length - 1]
// The level selection ends with the fixed SETTINGS entry, after every tile; the tiles keep their indices.
const SETTINGS_LABEL = 'SETTINGS'
const withSettings = (tiles) => [...tiles, SETTINGS_LABEL]
const TILE_VIEWPORT = tileViewportHeight(SHIPPED_ROWS)
const VISIBLE_ROWS = tileVisibleRows()
const FOUR_MAX = Math.max(0, SHIPPED_ROWS * TILE_ROW_PITCH - TILE_VIEWPORT)
const LAST_ROW_BOTTOM = (SHIPPED_ROWS - 1) * TILE_ROW_PITCH + SET_HEADING_H + TILE_H
const FOUR_NOTCH_TARGET = LAST_ROW_BOTTOM - TILE_VIEWPORT + 2
const FOUR_NOTCH_DELTA = Math.round((FOUR_NOTCH_TARGET * 540) / 224)
const SHIPPED_VISIBLE_TILES = SHIPPED_GROUPS.slice(0, VISIBLE_ROWS).reduce((sum, group) => sum + group.items.length, 0)
const TEST_TILE_ROWS = 1
const TEST_TILE_COUNT = 2
const SIX_ROWS = SHIPPED_ROWS + TEST_TILE_ROWS
const SIX_MAX = Math.max(0, SIX_ROWS * TILE_ROW_PITCH - TILE_VIEWPORT)
const hiddenInMenu = (rows, visible) =>
  SHIPPED_GROUPS.reduce((sum, group, i) => sum + (i < rows - visible || i >= visible ? group.items.length : 0), 0)
const FOUR_HIDDEN = hiddenInMenu(SHIPPED_ROWS, VISIBLE_ROWS)
const SIX_HIDDEN = hiddenInMenu(SIX_ROWS, VISIBLE_ROWS)

const browser = await chromium.launch({ args: ['--mute-audio'] })
const page = await browser.newPage({ viewport: { width: 960, height: 540 } })

// A pad and a fullscreen API the check can drive. Both are stubbed before any page script runs:
// headless Chromium has no controller, and a real requestFullscreen needs a user gesture.
await page.addInitScript(() => {
  window.__pads = []
  // `values` sets an analog button's travel without marking it pressed — the shape a real trigger
  // reports. A digital button reports value 1 while down, so the default keeps the old behaviour.
  window.__makePad = (pressed = [], values = {}) => ({
    id: 'Xbox Wireless Controller',
    connected: true,
    mapping: 'standard',
    axes: [0, 0, 0, 0],
    buttons: Array.from({ length: 16 }, (_, i) => ({
      pressed: pressed.includes(i),
      value: values[i] ?? (pressed.includes(i) ? 1 : 0),
    })),
  })
  Object.defineProperty(navigator, 'getGamepads', {
    configurable: true,
    value: () => window.__pads,
  })

  let fullscreen = null
  Object.defineProperty(document, 'fullscreenElement', {
    configurable: true,
    get: () => fullscreen,
  })
  Element.prototype.requestFullscreen = function () {
    fullscreen = this
    document.dispatchEvent(new Event('fullscreenchange'))
    return Promise.resolve()
  }
  document.exitFullscreen = () => {
    fullscreen = null
    document.dispatchEvent(new Event('fullscreenchange'))
    return Promise.resolve()
  }

  // Every synthetic key the pad shell presses, in order, so the mapping can be asserted directly.
  window.__keyCodes = []
  window.addEventListener('keydown', (e) => window.__keyCodes.push(e.code), true)
})

const errors = []
page.on('console', (msg) => {
  if (msg.type() === 'error') errors.push(msg.text())
})
page.on('pageerror', (err) => errors.push(String(err)))

let failed = false
function check(ok, label, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${detail ? ` — ${detail}` : ''}`)
  if (!ok) failed = true
}

/** Waits until the next drawn frame has opened the results screen. A key pressed before it goes to the level and is lost. */
async function resultsOpen(page) {
  // Too late is not an error here: the checks behind it read the screen and say what is missing.
  await page.waitForFunction(() => window.__echoSkyRun.screen() === 'results', null, { timeout: 10000 }).catch(() => {})
}

/**
 * Waits until the page is on `name`, polling from here. A waitForFunction polls on animation frames
 * inside the page, so a slow first draw of a menu — the tile view's first draw takes seconds on a
 * loaded machine — blocks the page's main thread and the frame-polled predicate never runs before
 * the timeout. Each evaluate here waits for the main thread and is checked again 100 ms later.
 */
async function waitForScreen(page, name, timeout = 15000) {
  const deadline = Date.now() + timeout
  while (Date.now() < deadline) {
    if (await page.evaluate((want) => window.__echoSkyRun.screen() === want, name)) return true
    await new Promise((resolve) => setTimeout(resolve, 100))
  }
  return false
}

/**
 * Waits up to `timeout` ms until the stored save satisfies `predicate(save, context)`, then returns
 * the parsed save. A clear's write lands a task after the results screen (inside a Web Lock), so a
 * fixed sleep is not a wait; the check behind it still compares the returned save as before.
 */
async function storedSaveWhen(targetPage, predicate, context = null, timeout = 4000) {
  await targetPage.waitForFunction(
    ({ source, context }) => {
      const save = JSON.parse(localStorage.getItem('echo-sky-run.v1') ?? 'null')
      return save !== null && new Function('save', 'context', `return (${source})(save, context)`)(save, context)
    },
    { source: predicate.toString(), context },
    { timeout },
  )
  return targetPage.evaluate(() => JSON.parse(localStorage.getItem('echo-sky-run.v1') ?? 'null'))
}

// Splits a strip into its frame slots and measures each one. `count` comes from the strip's own
// width, so a section sampled fewer than six times is measured as the strip it actually is.
// Runs in the page (passed to `evaluate`), so it references nothing outside its own arguments —
// the measuring helper is nested for that reason, not for style.
async function analyseStrip({ data, slotWidth }) {
  const img = new Image()
  img.src = `data:image/png;base64,${data}`
  await img.decode()
  const W = img.naturalWidth
  const H = img.naturalHeight
  const full = document.createElement('canvas')
  full.width = W
  full.height = H
  const context = full.getContext('2d', { willReadFrequently: true })
  context.drawImage(img, 0, 0)

  // One rectangle of the strip: how much of it is painted, a 16x9 luma grid to compare two frames
  // by, and the spread/colour count the old whole-strip "not blank" check used.
  const measure = (x0, width) => {
    const { data: px } = context.getImageData(x0, 0, width, H)
    const cols = 16
    const rows = 9
    const sums = new Array(cols * rows).fill(0)
    const counts = new Array(cols * rows).fill(0)
    const colours = new Set()
    let opaque = 0
    let low = 255
    let high = 0
    for (let y = 0; y < H; y++) {
      const row = Math.min(rows - 1, Math.floor((y * rows) / H))
      for (let x = 0; x < width; x++) {
        const i = (y * width + x) * 4
        if (px[i + 3] > 0) opaque += 1
        const luma = 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2]
        low = Math.min(low, luma)
        high = Math.max(high, luma)
        colours.add(((px[i] >> 4) << 8) | ((px[i + 1] >> 4) << 4) | (px[i + 2] >> 4))
        const cell = row * cols + Math.min(cols - 1, Math.floor((x * cols) / width))
        sums[cell] += luma
        counts[cell] += 1
      }
    }
    return {
      opacity: opaque / (width * H),
      signature: sums.map((sum, cell) => Math.round(sum / Math.max(1, counts[cell]))),
      spread: Math.round(high - low),
      colours: colours.size,
    }
  }

  const count = Math.max(1, Math.round(W / slotWidth))
  const slots = []
  for (let k = 0; k < count; k++) slots.push(measure(k * slotWidth, slotWidth))
  const whole = measure(0, W)
  return {
    width: W,
    height: H,
    count,
    slots,
    signature: whole.signature,
    spread: whole.spread,
    colours: whole.colours,
  }
}

// What is wrong with a strip, per frame. Empty means every slot is painted and no two are the same.
function stripProblems(shot) {
  const problems = []
  shot.slots.forEach((slot, k) => {
    if (slot.opacity < 0.99) problems.push(`S${k} opaque ${(slot.opacity * 100).toFixed(1)}%`)
  })
  for (let i = 0; i < shot.slots.length; i++) {
    for (let j = i + 1; j < shot.slots.length; j++) {
      if (JSON.stringify(shot.slots[i].signature) === JSON.stringify(shot.slots[j].signature)) {
        problems.push(`frames ${i} and ${j} are pixel-identical`)
      }
    }
  }
  return problems
}

// One clear through the seam. `idleFrames` stands still at the spawn first, which adds exactly that
// many frames to the timer — how the slow clear lands above a threshold without touching the level.
// `inputs` plays another run than the level's own route.
const clearLevel = (idleFrames, inputs = null) =>
  page.evaluate(
    ({ idleFrames, inputs: given }) => {
      const game = window.__echoSkyRun
      game.reset()
      for (let i = 0; i < idleFrames; i++) game.step({})
      let echoesPlaced = 0
      let previousEchoes = game.state().echoes
      const inputs = given ?? game.routeInputs()
      for (let i = 0; i < inputs.length; i++) {
        const next = game.step(inputs[i])
        if (next.echoes > previousEchoes) echoesPlaced += 1
        previousEchoes = next.echoes
        if (next.goalReached) return { won: true, frames: next.frames, echoesPlaced }
        if (next.deaths > 0) return { won: false, died: true, frames: next.frames }
      }
      return { won: false, timedOut: true }
    },
    { idleFrames, inputs },
  )

// A section line reads `S1 0:12.3 -4.5`: its time, then the delta against the stored best. Every section of
// a played run takes time, so a 0.0 in the first place is a section the run was never seen to cross.
const everySectionTimed = (lines) => lines.length === 4 && lines.every((line) => /^S\d \d+:\d\d\.\d /.test(line) && !/ 0:00\.0 /.test(line))
const everySectionGained = (lines) => everySectionTimed(lines) && lines.every((line) => /\s-\d+\.\d$/.test(line) && !line.endsWith(' -0.0'))

const readResults = () =>
  page.evaluate(() => ({
    screen: window.__echoSkyRun.screen(),
    lines: window.__echoSkyRun.overlayLines(),
    results: window.__echoSkyRun.results(),
  }))

const openFrozen = async (query) => {
  await page.goto(`${URL}${query}&freeze=1`, { waitUntil: 'load' })
  await page.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
  await page.evaluate(() => window.__echoSkyRun.hideControls())
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
}

// The seam rule on a level that ships: taller than the screen, so screen row = world row - cameraY,
// and drawn with the meadow kit. That kit rounds each outer corner of the ground by exactly three
// pixels (`drawSolidCell` in src/render/art/meadow.ts); those are the only ones let through here, and
// only where both sides of the corner are open. Every other pixel of a solid tile must be opaque.
const flightSeams = async (query) => {
  await openFrozen(query)
  return page.evaluate(() => {
    const api = window.__echoSkyRun
    const game = document.querySelector('#game')
    const { data } = game.getContext('2d').getImageData(0, 0, game.width, game.height)
    const camX = api.cameraX()
    const camY = api.cameraY()
    const tiles = api.tiles()
    const open = (c, r) => tiles[r]?.[c] !== undefined && tiles[r][c] !== '#' && tiles[r][c] !== '?'
    let holes = 0
    let checked = 0
    let rounded = 0
    for (let row = 0; row < tiles.length; row++) {
      for (let col = 0; col < tiles[row].length; col++) {
        if (tiles[row][col] !== '#') continue
        for (let ly = 0; ly < 16; ly++) {
          for (let lx = 0; lx < 16; lx++) {
            const x = col * 16 + lx - camX
            const y = row * 16 + ly - camY
            if (x < 0 || y < 0 || x >= game.width || y >= game.height) continue
            checked++
            if (data[(y * game.width + x) * 4 + 3] === 255) continue
            const dx = Math.min(open(col - 1, row) ? lx : 16, open(col + 1, row) ? 15 - lx : 16)
            const dy = Math.min(open(col, row - 1) ? ly : 16, open(col, row + 1) ? 15 - ly : 16)
            if (dx + dy < 2) rounded++
            else holes++
          }
        }
      }
    }
    return { camY, holes, checked, rounded }
  })
}

// Flicker, running: the ground's top row, between two columns of a level, moves only with the camera, step by step.
const runFlicker = async (query, row, fromCol, toCol) => {
  await openFrozen(query)
  return page.evaluate(async ({ row, fromCol, toCol }) => {
    const api = window.__echoSkyRun
    const game = document.querySelector('#game')
    const ctx = game.getContext('2d')
    let prev = null
    let moved = 0
    let compared = 0
    let mismatched = 0
    for (let i = 0; i < 45; i++) {
      api.step({ right: true })
      api.hold()
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
      const cam = { x: api.drawnCameraX(), y: api.drawnCameraY() }
      const { data } = ctx.getImageData(0, 0, game.width, game.height)
      if (prev !== null) {
        if (cam.x !== prev.cam.x) moved++
        // One world row between two columns: the ground's own top row.
        let best = Infinity
        for (const slip of [-1, 0, 1]) {
          let bad = 0
          let n = 0
          for (let wy = row * 16; wy < (row + 1) * 16; wy++) {
            for (let wx = fromCol * 16 + 4; wx < (toCol + 1) * 16 - 4; wx++) {
              const ax = wx - prev.cam.x
              const bx = wx - cam.x - slip
              const ay = wy - prev.cam.y
              const by = wy - cam.y
              if (Math.min(ax, bx, ay, by) < 0 || Math.max(ax, bx) >= game.width || Math.max(ay, by) >= game.height) continue
              n++
              const a = (ay * game.width + ax) * 4
              const b = (by * game.width + bx) * 4
              for (let c = 0; c < 4; c++) if (prev.data[a + c] !== data[b + c]) { bad++; break }
            }
          }
          if (slip === 0) compared += n
          best = Math.min(best, bad)
        }
        mismatched += best
      }
      prev = { cam, data }
    }
    return { moved, compared, mismatched }
  }, { row, fromCol, toCol })
}

// The tile view's scroll signs: the boxes, their ink and their clearance from the title, the hint
// and every drawn tile. A sign that touches any of them (gap < 3 game pixels, or negative overlap)
// fails the check below.
const signReport = (target) =>
  target.evaluate(() => {
    const api = window.__echoSkyRun
    const { up, down, title, hint } = api.scrollSigns()
    const canvas = document.querySelector('#game')
    const ctx = canvas.getContext('2d')
    const hex = (x, y) => {
      const d = ctx.getImageData(Math.round(x), Math.round(y), 1, 1).data
      return `#${[0, 1, 2].map((c) => d[c].toString(16).padStart(2, '0')).join('')}`
    }
    const gap = (a, b) => Math.max(b.x - (a.x + a.w), a.x - (b.x + b.w), b.y - (a.y + a.h), a.y - (b.y + b.h))
    const tiles = api.menuRows().rows.filter((row) => row.h > 0)
    const signs = []
    const boxes = [...up.map((box) => ['up', box]), ...(down === null ? [] : [['down', down]])]
    for (const [name, box] of boxes) {
      let minGap = Math.min(gap(box, title), gap(box, hint))
      for (const tile of tiles) minGap = Math.min(minGap, gap(box, tile))
      signs.push({ name, x: box.x, y: box.y, w: box.w, h: box.h, minGap, ink: hex(box.x + 3, box.y + 2) })
    }
    return { up: up.length, down: down !== null, signs, echo: api.palette.echoFill }
  })
const signsClear = (report) =>
  report.signs.length > 0 &&
  (report.up === 0 || report.up === 2) &&
  report.signs.every((sign) => sign.minGap >= 3 && sign.w >= 7 && sign.h >= 5 && sign.ink.toLowerCase() === report.echo.toLowerCase())
// Records every wheel event after the game's own listener has run, so defaultPrevented is the
// real answer to "did the menu keep this wheel from the browser?".
const watchWheel = (target) =>
  target.evaluate(() => {
    window.__wheelLog = []
    window.addEventListener('wheel', (e) => {
      window.__wheelLog.push({ deltaY: e.deltaY, deltaMode: e.deltaMode, prevented: e.defaultPrevented, ctrl: e.ctrlKey, meta: e.metaKey })
    })
  })

try {
  // The parts are not indented, so that a branch which adds a check still merges cleanly.
  if (inPart(1)) {
  const response = await page.goto(URL, { waitUntil: 'load' })
  check(response?.status() === 200, 'page returns 200', `status=${response?.status()}`)

  await page.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
  check(true, 'game booted and exposed its simulation')

  // The calibration window opens here, not at page.goto. A page-load regression has to stay
  // inside the measurement, so only the harness's own scaffolding — the checks below and the
  // second page — is subtracted from the page's elapsed time.
  const bootAt = Date.now()

  // ---- the title screen, and the way into the game -----------------------------------------
  // The game lands on a title screen and nothing steps until the player starts. Checked before
  // anything else because a menu swallows keys: the input checks below would otherwise be measuring
  // the menu rather than the game.
  const title = await page.evaluate(() => ({
    menu: window.__echoSkyRun.menu(),
    card: window.__echoSkyRun.controls().visible,
    paused: window.__echoSkyRun.paused(),
  }))
  check(title.menu?.screen === 'tiles', 'the game lands on the tile view', JSON.stringify(title.menu))
  check(
    JSON.stringify(title.menu?.items) === JSON.stringify(withSettings(SHIPPED_TILES)),
    'the tile view lists the shipped levels and the fixed SETTINGS entry after them',
    JSON.stringify(title.menu?.items),
  )
  check(!title.card, 'the controls card does not cover the tile view: H opens it')
  check(title.paused, 'nothing steps on the tile view')

  // The tile view draws its set heading and its level tile, so the landing screen is the catalogue.
  await page.waitForFunction(() => window.__echoSkyRun.overlayLines().includes('1-1'))
  const tilePanel = await page.evaluate(() => ({
    lines: window.__echoSkyRun.overlayLines(),
    box: window.__echoSkyRun.overlayBox(),
  }))
  check(
    tilePanel.lines.includes('1-1') && tilePanel.lines.includes('WORLD 1 ◫ 0/2'),
    'the tile view draws its set heading with its world tally and its level tile',
    JSON.stringify(tilePanel.lines),
  )
  check(tilePanel.box !== null, 'the tile view draws a panel', JSON.stringify(tilePanel.box))

  // The still preview: the focused tile's level is rendered behind the panel from its own data, and
  // rendering it steps no simulation. The tile view is the first screen, so the sim's frame counter
  // is the one to watch.
  const preview = await page.evaluate(() => {
    const api = window.__echoSkyRun
    const game = document.querySelector('#game')
    const { data } = game.getContext('2d').getImageData(0, 0, game.width, game.height)
    const seen = new Set()
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] === 255) seen.add(`${data[i]},${data[i + 1]},${data[i + 2]}`)
    }
    const channels = (hex) => {
      const n = parseInt(hex.slice(1), 16)
      return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
    }
    const rgb = (hex) => channels(hex).join(',')
    const p = api.palette
    // With four worlds the panel lies over Pip as soon as he has walked a few pixels, within a tenth of a second.
    // So he is also looked for through it, where he starts: the panel's ink (`INK.panel`) at `TILES_BOX_ALPHA`.
    const panel = channels('#1C1826')
    const under = channels(p.pip).map((v, c) => v * 0.2 + panel[c] * 0.8)
    let pipUnderPanel = 0
    for (let y = game.height >> 1; y < game.height; y++) {
      for (let x = 0; x < game.width / 4; x++) {
        const i = (y * game.width + x) * 4
        if (under.every((v, c) => Math.abs(data[i + c] - v) <= 1.01)) pipUnderPanel++
      }
    }
    return {
      level: api.preview().level,
      ready: api.preview().ready,
      frames: api.state().frames,
      ground: seen.has(rgb(p.ground)),
      player: seen.has(rgb(p.pip)) || pipUnderPanel >= 8,
      pipUnderPanel,
    }
  })
  check(preview.level === '1-1', 'the tile view previews its focused level', JSON.stringify({ level: preview.level }))
  check(
    preview.ready && preview.ground && preview.player,
    'the still preview renders the level behind the tiles',
    JSON.stringify(preview),
  )
  check(preview.frames === 0, 'building the preview starts no simulation', `frames=${preview.frames}`)

  // ---- the live preview behind the tile view -------------------------------------------------
  // Seeded to exactly one unlocked level, so the tile after 1-1 is locked and the locked-tile check
  // below has a tile to read. The save is the only thing this resets; the page reloads onto the
  // tile view as it did on load.
  await page.evaluate(() =>
    localStorage.setItem('echo-sky-run.v1', JSON.stringify({ unlockedLevels: ['1-1'] })),
  )
  await page.reload()
  await page.waitForFunction(() => window.__echoSkyRun?.menu?.()?.screen === 'tiles', null, { timeout: 10000 })

  // The focused tile's level runs behind the menu through the autopilot driver. One run at a time:
  // a focus move cancels the run before it and starts the next, and leaving the view cancels the
  // last. The counters are the observable, so a run that leaked shows up as activeRuns > 1.
  await page.waitForFunction(() => window.__echoSkyRun.previewRun().frames > 30, null, { timeout: 10000 })
  const live = await page.evaluate(() => window.__echoSkyRun.previewRun())
  check(
    live.level === '1-1' && live.activeRuns === 1 && live.frames > 30,
    'the tile view runs its focused level live',
    JSON.stringify(live),
  )

  // A focus move: the previous run is cancelled, the new one starts, and only one is ever active.
  await page.keyboard.press('ArrowRight')
  await page.waitForFunction(() => window.__echoSkyRun.previewRun().level === '1-2', null, { timeout: 10000 })
  const moved = await page.evaluate(() => window.__echoSkyRun.previewRun())
  check(
    moved.activeRuns === 1 &&
      moved.started === live.started + 1 &&
      moved.cancelled === live.cancelled + 1,
    'a focus move cancels the run before it and starts the next',
    JSON.stringify({ before: live, after: moved }),
  )

  // 1-2 is locked on a fresh save, and a locked tile previews live all the same — but confirming it
  // starts nothing, so the tile view stays up and its run keeps going.
  await page.waitForFunction(() => window.__echoSkyRun.previewRun().frames > 30, null, { timeout: 10000 })
  const lockedTile = await page.evaluate(() => ({
    locked: window.__echoSkyRun.menu()?.locked?.[window.__echoSkyRun.menu().index] === true,
    run: window.__echoSkyRun.previewRun(),
  }))
  check(
    lockedTile.locked && lockedTile.run.frames > 30,
    'a locked tile runs its live preview',
    JSON.stringify(lockedTile),
  )
  await page.keyboard.press('Space')
  const afterStart = await page.evaluate(() => ({
    screen: window.__echoSkyRun.screen(),
    run: window.__echoSkyRun.previewRun(),
  }))
  check(
    afterStart.screen === 'tiles' && afterStart.run.activeRuns === 1,
    'a locked tile cannot be started, and its preview keeps running',
    JSON.stringify(afterStart),
  )

  // Rapid focus movement never holds two runs.
  let maxActive = 0
  for (let i = 0; i < 8; i++) {
    await page.keyboard.press(i % 2 === 0 ? 'ArrowLeft' : 'ArrowRight')
    const active = await page.evaluate(() => window.__echoSkyRun.previewRun().activeRuns)
    maxActive = Math.max(maxActive, active)
  }
  check(maxActive === 1, 'rapid focus movement never holds two runs', `maxActive=${maxActive}`)

  // The canvas itself is changing while the run advances: the tile view is drawing the level, not
  // blitting the cached still. Paired with the frame counter above, a frozen preview fails here.
  const samplePixels = () =>
    page.evaluate(() => {
      const canvas = document.querySelector('#game')
      const { data } = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height)
      let hash = 0
      for (let i = 0; i < data.length; i += 97) hash = (hash * 31 + data[i]) | 0
      return hash
    })
  const frameA = await samplePixels()
  await page.waitForTimeout(400)
  const frameB = await samplePixels()
  check(frameA !== frameB, 'the live preview animates the tile view', `${frameA} vs ${frameB}`)

  // Leaving the tile view cancels the live run and stops it advancing.
  await page.keyboard.press('ArrowLeft')
  await page.waitForFunction(() => window.__echoSkyRun.previewRun().level === '1-1', null, { timeout: 10000 })
  await page.keyboard.press('Space')
  await page.waitForFunction(() => window.__echoSkyRun.screen() === 'level', null, { timeout: 10000 })
  // The frame loop reconciles the runner on its next frame, so wait for the cancel rather than
  // reading the instant the screen changed.
  await page.waitForFunction(() => window.__echoSkyRun.previewRun().activeRuns === 0, null, { timeout: 10000 })
  const left = await page.evaluate(() => window.__echoSkyRun.previewRun())
  check(
    left.activeRuns === 0 && left.level === null,
    'leaving the tile view cancels the live run',
    JSON.stringify(left),
  )

  // ---- 1-B started from its tile after its preview fought ----
  // The preview's fight and the real one share no boss: after the preview plays a few seconds of
  // 1-B's fight, starting the level from its tile begins at the Baron's entrance with no hit taken,
  // and the preview wrote nothing to the save.
  const baronPage = await browser.newPage({ viewport: { width: 960, height: 540 } })
  baronPage.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text())
  })
  baronPage.on('pageerror', (err) => errors.push(String(err)))
  await baronPage.addInitScript(() =>
    localStorage.setItem(
      'echo-sky-run.v1',
      JSON.stringify({ version: 5, bestSeconds: null, unlockedLevels: ['1-1', '1-2', '1-3', '1-4', '1-B'], baronDefeated: false }),
    ),
  )
  await baronPage.goto(URL, { waitUntil: 'load' })
  await baronPage.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
  await baronPage.evaluate(() => window.__echoSkyRun.openScreen('tiles'))
  for (let i = 0; i < 8; i++) {
    const at = await baronPage.evaluate(() => {
      const m = window.__echoSkyRun.menu()
      return m.items[m.index]
    })
    if (at === '1-B') break
    await baronPage.keyboard.press('ArrowRight')
  }
  await baronPage.waitForFunction(
    () => window.__echoSkyRun.previewRun().level === '1-B' && window.__echoSkyRun.previewRun().frames > 180,
    null,
    { timeout: 10000 },
  )
  const baronBefore = await baronPage.evaluate(() => ({
    preview: window.__echoSkyRun.previewRun(),
    save: localStorage.getItem('echo-sky-run.v1'),
  }))
  await baronPage.keyboard.press('Space')
  await baronPage.waitForFunction(() => window.__echoSkyRun.screen() === 'level', null, { timeout: 10000 })
  // The frame loop reconciles the runner on its next frame, so wait for the cancel rather than
  // reading the instant the screen changed.
  await baronPage.waitForFunction(() => window.__echoSkyRun.previewRun().activeRuns === 0, null, { timeout: 10000 })
  const baronAfter = await baronPage.evaluate(() => ({
    screen: window.__echoSkyRun.screen(),
    preview: window.__echoSkyRun.previewRun(),
    boss: window.__echoSkyRun.boss(),
    save: localStorage.getItem('echo-sky-run.v1'),
  }))
  check(
    baronBefore.preview.level === '1-B' && baronBefore.preview.frames > 180,
    "1-B's live preview plays its fight before the level starts",
    JSON.stringify(baronBefore.preview),
  )
  check(
    baronAfter.screen === 'level' && baronAfter.preview.activeRuns === 0,
    'starting 1-B from its tile cancels the preview',
    JSON.stringify({ screen: baronAfter.screen, preview: baronAfter.preview }),
  )
  check(
    baronAfter.boss !== null && baronAfter.boss.entrance === true && baronAfter.boss.hitsLanded === 0 && baronAfter.boss.phase === 0,
    "1-B started from its tile begins at the Baron's entrance with no hit taken",
    JSON.stringify(baronAfter.boss),
  )
  check(
    baronAfter.save === baronBefore.save,
    "1-B's preview fight writes nothing to the save",
    JSON.stringify({ before: baronBefore.save, after: baronAfter.save }),
  )
  await baronPage.close()

  // Back to the tile view for the checks below, which read the tiles as drawn.
  await page.evaluate(() => window.__echoSkyRun.openScreen('tiles'))
  await page.waitForFunction(() => window.__echoSkyRun.previewRun().level === '1-1', null, { timeout: 10000 })

  // ---- each tile's hero-crop thumbnail ------------------------------------------------------
  // Every tile draws a crop of its level's declared hero spot. The probe reads the crop's own
  // pixels: a tile with no crop is one flat panel colour, and a spawn-framed crop would show the
  // opening ground under the tile, so the 1-1 crop's bottom band must be pit, not floor.
  const sampleTileThumbs = async (target) =>
    target.evaluate(() => {
      const api = window.__echoSkyRun
      const canvas = document.querySelector('#game')
      const ctx = canvas.getContext('2d')
      const rgb = (hex) => {
        const n = parseInt(hex.slice(1), 16)
        return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
      }
      const ground = [rgb(api.palette.ground), rgb(api.palette.groundTop)]
      const isGround = (r, g, b) =>
        ground.some(([gr, gg, gb]) => Math.abs(r - gr) <= 8 && Math.abs(g - gg) <= 8 && Math.abs(b - gb) <= 8)
      return api
        .tileBoxes()
        .filter((box) => box.thumb !== null)
        .map((box) => {
          const r = box.thumb
          const { data } = ctx.getImageData(r.x, r.y, r.w, r.h)
          const colours = new Set()
          let luma = 0
          let groundPx = 0
          let bottomPx = 0
          for (let y = 0; y < r.h; y++) {
            for (let x = 0; x < r.w; x++) {
              const i = (y * r.w + x) * 4
              const R = data[i]
              const G = data[i + 1]
              const B = data[i + 2]
              colours.add(`${R},${G},${B}`)
              luma += 0.2126 * R + 0.7152 * G + 0.0722 * B
              if (y >= Math.floor((r.h * 2) / 3)) {
                bottomPx += 1
                if (isGround(R, G, B)) groundPx += 1
              }
            }
          }
          return {
            level: box.level,
            locked: box.locked,
            colours: colours.size,
            meanLuma: luma / (r.w * r.h),
            bottomGround: groundPx / bottomPx,
          }
        })
    })

  const thumbs = await sampleTileThumbs(page)
  const hero = thumbs.find((t) => t.level === '1-1')
  check(hero !== undefined, 'the 1-1 tile draws a hero crop', JSON.stringify(thumbs))
  check(
    hero !== undefined && hero.colours > 3,
    'the hero crop is a rendered still, not a flat panel',
    JSON.stringify(hero),
  )
  check(
    hero !== undefined && hero.bottomGround < 0.5,
    "1-1's crop shows the windmill leap, not the spawn's floor",
    JSON.stringify(hero),
  )

  // A locked tile keeps its crop, faded into the panel — never a blank tile.
  const lockedPage = await browser.newPage({ viewport: { width: 960, height: 540 } })
  await lockedPage.addInitScript(() => localStorage.setItem('echo-sky-run.v1', JSON.stringify({ unlockedLevels: [] })))
  await lockedPage.goto(URL, { waitUntil: 'load' })
  await lockedPage.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
  await lockedPage.waitForFunction(() => window.__echoSkyRun.overlayLines().includes('1-1'))
  const lockedThumbs = await sampleTileThumbs(lockedPage)
  const lockedHero = lockedThumbs.find((t) => t.level === '1-1')
  check(
    lockedHero !== undefined && lockedHero.locked && lockedHero.colours > 3,
    'a locked tile still draws its hero crop',
    JSON.stringify(lockedThumbs),
  )
  check(
    lockedHero !== undefined && hero !== undefined && lockedHero.meanLuma < hero.meanLuma,
    "the locked tile's crop is dimmed, not removed",
    JSON.stringify({ locked: lockedHero?.meanLuma, unlocked: hero?.meanLuma }),
  )
  await lockedPage.close()

  // ---- the look of the level selection -------------------------------------------------------
  // The box lets the level behind it show through, and the selected tile wears an echo-blue frame. Every tile
  // is selected once, open and locked ones, so the box is read over the real picture of every level.
  const lookPage = await browser.newPage({ viewport: { width: 960, height: 540 } })
  await lookPage.addInitScript(() => localStorage.setItem('echo-sky-run.v1', JSON.stringify({ unlockedLevels: ['1-1', '1-2'] })))
  await lookPage.goto(URL, { waitUntil: 'load' })
  await lookPage.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
  await lookPage.evaluate(() => window.__echoSkyRun.hideControls())
  // The list opens on the newest open level (1-2 here); start the walk at the first tile so every
  // tile is still selected once, in order.
  await lookPage.evaluate(() => window.__echoSkyRun.openScreen('tiles'))
  await lookPage.waitForFunction(() => window.__echoSkyRun.menu().index === 0, null, { timeout: 10000 })
  const look = []
  // The walk covers the catalogue's tiles only: the fixed SETTINGS entry after them has no preview.
  const lookCount = SHIPPED_TILES.length
  for (let index = 0; index < lookCount; index++) {
    if (index > 0) await lookPage.keyboard.press('ArrowRight')
    // The picture is complete once the live run of the selected level is the one that is drawn.
    await lookPage.waitForFunction(
      (i) => {
        const api = window.__echoSkyRun
        return api.menu()?.index === i && api.preview().level === api.menu().items[i] && api.tileBoxes().some((t) => t.level === api.menu().items[i])
      },
      index,
      { timeout: 10000 },
    )
    look.push(
      await lookPage.evaluate(
        () =>
          new Promise((resolve) => {
            // Two frames on, so what is read was drawn with this tile selected.
            requestAnimationFrame(() =>
              requestAnimationFrame(() => {
                const api = window.__echoSkyRun
                const canvas = document.querySelector('#game')
                const { width, height } = canvas
                const { data } = canvas.getContext('2d').getImageData(0, 0, width, height)
                const INKS = { echo: '#9fe8ff', panel: '#1c1826', brassDark: '#8e6a12', brassLight: '#ffe07a', steel: '#3f4a5c', steelLight: '#6b7a90', cream: '#fff3e2' }
                const hexAt = (x, y) => {
                  const i = (y * width + x) * 4
                  return data[i + 3] === 255 ? `#${[0, 1, 2].map((c) => data[i + c].toString(16).padStart(2, '0')).join('')}` : 'see-through'
                }
                const inkAt = (x, y) => Object.keys(INKS).find((name) => INKS[name] === hexAt(x, y)) ?? hexAt(x, y)
                const luminance = (rgb) => {
                  const [r, g, b] = rgb.map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4))
                  return 0.2126 * r + 0.7152 * g + 0.0722 * b
                }
                const box = api.overlayBox()
                const tiles = api.tileBoxes()
                const index = api.menu().index
                // The box beside the tiles, where only the level shows through. The sky is on a canvas of its own
                // below this one, so a pixel that is not covered here counts as if pure white were behind it.
                let solid = 0
                let brightest = 0
                for (let y = box.y + 2; y < box.y + box.h - 2; y++) {
                  for (let x = box.x + 2; x < box.x + 8; x++) {
                    const i = (y * width + x) * 4
                    const alpha = data[i + 3] / 255
                    if (inkAt(x, y) === 'panel') solid += 1
                    brightest = Math.max(brightest, luminance([0, 1, 2].map((c) => data[i + c] * alpha + 255 * (1 - alpha))))
                  }
                }
                const echo = luminance([0x9f, 0xe8, 0xff])
                const frames = tiles.map((t) => {
                  const mx = t.x + (t.w >> 1)
                  const my = t.y + 8
                  const label = new Set()
                  for (let y = t.y + 17; y < t.y + t.h - 1; y++) for (let x = t.x + 2; x < t.x + t.w - 2; x++) label.add(inkAt(x, y))
                  label.delete('panel')
                  // Every side from the outside in: the dark line, two pixels of frame, the tile's own rim.
                  const sides = [
                    [0, 1, 2, 3].map((d) => inkAt(t.x - 3 + d, my)),
                    [0, 1, 2, 3].map((d) => inkAt(t.x + t.w + 2 - d, my)),
                    [0, 1, 2, 3].map((d) => inkAt(mx, t.y - 3 + d)),
                    [0, 1, 2, 3].map((d) => inkAt(mx, t.y + t.h + 2 - d)),
                  ].map((side) => side.join(' '))
                  // The two pixel rows above and below the dark line belong to nobody: no heading reaches into them.
                  let touching = 0
                  for (const y of [t.y - 5, t.y - 4, t.y + t.h + 3, t.y + t.h + 4])
                    for (let x = t.x - 3; x < t.x + t.w + 3; x++) if (inkAt(x, y) === 'echo') touching += 1
                  return { level: t.level, locked: t.locked, sides: [...new Set(sides)], label: [...label], touching }
                })
                const item = api.menu().items[index]
                resolve({
                  level: item,
                  rim: hexAt(box.x, box.y + 20),
                  solid,
                  contrast: (echo + 0.05) / (brightest + 0.05),
                  selected: frames.find((t) => t.level === item),
                  others: frames.filter((t) => t.level !== item),
                })
              }),
            )
          }),
      ),
    )
  }
  check(
    look.length === lookCount && look.every((l) => l.solid === 0 && l.rim === '#d4a52a'),
    'the level shows through the box of the level selection, whose rim stays solid',
    JSON.stringify(look.map((l) => [l.level, l.solid, l.rim])),
  )
  check(
    look.every((l) => l.contrast >= 4.5),
    'beside the tiles, the box stays dark enough over every level for echo-blue text at a contrast of 4.5',
    JSON.stringify(look.map((l) => [l.level, Number(l.contrast.toFixed(2))])),
  )
  const openLook = look.filter((l) => !l.selected.locked)
  const lockedLook = look.filter((l) => l.selected.locked)
  check(
    openLook.length === 2 &&
      openLook.every((l) => l.selected.sides.join() === 'panel echo echo echo' && l.selected.label.join() === 'echo' && l.selected.touching === 0),
    'the selected level has an echo-blue frame in a dark line and an echo-blue label, whole on every side',
    JSON.stringify(openLook.map((l) => l.selected)),
  )
  check(
    lockedLook.length === lookCount - 2 &&
      lockedLook.every((l) => l.selected.sides.join() === 'panel echo echo steel' && l.selected.label.join() === 'steelLight' && l.selected.touching === 0),
    'a selected locked level has the same frame, clear of the headings, and keeps the steel rim and label of a locked one',
    JSON.stringify(lockedLook.map((l) => l.selected)),
  )
  check(
    look.every((l) =>
      l.others.every((t) => t.sides.every((side) => !side.includes('echo') && side.endsWith(t.locked ? ' steel' : ' brassDark')) && t.label.join() === (t.locked ? 'steelLight' : 'cream')),
    ),
    'no other level wears the frame: open ones have a dark brass rim, locked ones a steel rim',
    JSON.stringify(look.map((l) => l.others)),
  )
  // Only the level selection is see-through. The pause menu is drawn by the same function over the same level.
  const solid = await lookPage.evaluate(
    () =>
      new Promise((resolve) => {
        const api = window.__echoSkyRun
        api.openScreen('level')
        api.hideControls()
        api.resume()
        api.pause()
        requestAnimationFrame(() =>
          requestAnimationFrame(() => {
            const box = api.overlayBox()
            const canvas = document.querySelector('#game')
            const shades = new Set()
            if (box !== null) {
              const { data } = canvas.getContext('2d').getImageData(box.x + 1, box.y + 1, 4, box.h - 2)
              for (let i = 0; i < data.length; i += 4) shades.add([...data.slice(i, i + 4)].join())
            }
            resolve({ screen: api.screen(), shades: [...shades] })
          }),
        )
      }),
  )
  check(solid.shades.join(' ') === '28,24,38,255', 'the box of the pause menu stays solid', JSON.stringify(solid))
  await lookPage.close()

  // ---- the found secret level's tile --------------------------------------------------------
  // The save the 1-3 secret switch leaves: 1-S open and its exit recorded. The level selection must
  // list the secret tile right after 1-B in World 1's row, wear its own `✦` found-secret star on
  // it, fit the six-tile row inside the panel at 4:3, and start 1-S from it. A fresh save (the
  // checks above) lists no 1-S at all: the tile is the find's reward, never shown before it.
  const secretPage = await browser.newPage({ viewport: { width: 1024, height: 768 } })
  await secretPage.addInitScript(() =>
    localStorage.setItem(
      'echo-sky-run.v1',
      JSON.stringify({ version: 5, bestSeconds: null, unlockedLevels: ['1-1', '1-2', '1-3', '1-S'], relics: {}, bestTimes: {}, skipped: [], baronDefeated: false, secretExits: { '1-3': 1 } }),
    ),
  )
  await secretPage.goto(URL, { waitUntil: 'load' })
  await secretPage.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
  await secretPage.waitForFunction(() => window.__echoSkyRun.menu()?.screen === 'tiles', null, { timeout: 10000 })
  const secretLook = await secretPage.evaluate(() => {
    const api = window.__echoSkyRun
    const menu = api.menu()
    const box = api.overlayBox()
    const tiles = api.tileBoxes().filter((t) => ['1-1', '1-2', '1-3', '1-4', '1-B', '1-S'].includes(t.level))
    // The selected tile's frame, read off the canvas: its dark line and two echo-blue pixels on each
    // side of the 1-S tile (selected — the list opens on it), the way the look check reads them.
    const canvas = document.querySelector('#game')
    const { width, height } = canvas
    const { data } = canvas.getContext('2d').getImageData(0, 0, width, height)
    const INKS = { echo: '#9fe8ff', panel: '#1c1826', brassDark: '#8e6a12', brassLight: '#ffe07a', steel: '#3f4a5c', steelLight: '#6b7a90', cream: '#fff3e2' }
    const hexAt = (x, y) => {
      const i = (y * width + x) * 4
      return data[i + 3] === 255 ? `#${[0, 1, 2].map((c) => data[i + c].toString(16).padStart(2, '0')).join('')}` : 'see-through'
    }
    const inkAt = (x, y) => Object.keys(INKS).find((name) => INKS[name] === hexAt(x, y)) ?? hexAt(x, y)
    const selected = tiles.find((t) => t.level === menu.items[menu.index])
    const my = selected ? selected.y + 8 : 0
    const sides = selected
      ? [
          [0, 1, 2, 3].map((d) => inkAt(selected.x - 3 + d, my)),
          [0, 1, 2, 3].map((d) => inkAt(selected.x + selected.w + 2 - d, my)),
        ].map((side) => side.join(' '))
      : []
    // The found-secret mark itself, read off the canvas: the dark chip at the tile's top-right corner
    // and the echo-blue `✦` glyph on it. Two glyph pixels: the centre of its second row, and that
    // row's first column — painted by the sparkle (`#####`) but not by the Relic-Coin diamond
    // (`.###.`), so a wrong glyph cannot pass on the shared centre pixel.
    const secretTile = tiles.find((t) => t.level === '1-S')
    const mark =
      secretTile === undefined
        ? null
        : {
            chip: inkAt(secretTile.x + 33, secretTile.y + 3),
            glyph: inkAt(secretTile.x + 37, secretTile.y + 6),
            glyphEdge: inkAt(secretTile.x + 35, secretTile.y + 6),
          }
    return { items: menu.items, index: menu.index, lines: api.overlayLines(), box, tiles: tiles.map((t) => ({ level: t.level, x: t.x, w: t.w })), frame: { level: selected?.level ?? null, sides }, mark }
  })
  check(
    secretLook.items.indexOf('1-S') === secretLook.items.indexOf('1-B') + 1 && secretLook.items[secretLook.index] === '1-S',
    "a found secret level is a tile right after 1-B in World 1's row, and the list opens on it",
    JSON.stringify({ items: secretLook.items, index: secretLook.index }),
  )
  check(
    secretLook.lines.includes('1-S ✦') &&
      secretLook.mark?.chip === 'panel' &&
      secretLook.mark?.glyph === 'echo' &&
      secretLook.mark?.glyphEdge === 'echo',
    "the found secret tile wears the map's ✦ mark, drawn on the canvas",
    JSON.stringify({ lines: secretLook.lines, mark: secretLook.mark }),
  )
  check(
    secretLook.tiles.length === 6 && secretLook.tiles.every((t) => t.x >= secretLook.box.x + 1 && t.x + t.w <= secretLook.box.x + secretLook.box.w - 1),
    '4:3: the six-tile World 1 row fits inside the panel',
    JSON.stringify({ box: secretLook.box, tiles: secretLook.tiles }),
  )
  check(
    secretLook.frame.level === '1-S' && secretLook.frame.sides.every((side) => side === 'panel echo echo echo'),
    "4:3: the selected 1-S tile's frame is whole on both sides inside the panel",
    JSON.stringify(secretLook.frame),
  )
  // A selected tile with a neighbour on its right: the frame stays whole and the neighbour keeps its
  // rim — the 3 px gap holds the frame's overhang, so neither paints over the other.
  await secretPage.evaluate(() => window.__echoSkyRun.openScreen('tiles'))
  for (let i = 0; i < 2; i++) await secretPage.keyboard.press('ArrowRight')
  await secretPage.waitForFunction(() => window.__echoSkyRun.menu().items[window.__echoSkyRun.menu().index] === '1-3', null, { timeout: 3000 }).catch(() => {})
  await secretPage.waitForTimeout(120)
  const middleFrame = await secretPage.evaluate(() => {
    const api = window.__echoSkyRun
    const canvas = document.querySelector('#game')
    const { width, height } = canvas
    const { data } = canvas.getContext('2d').getImageData(0, 0, width, height)
    const INKS = { echo: '#9fe8ff', panel: '#1c1826', brassDark: '#8e6a12', brassLight: '#ffe07a', steel: '#3f4a5c', steelLight: '#6b7a90', cream: '#fff3e2' }
    const hexAt = (x, y) => {
      const i = (y * width + x) * 4
      return data[i + 3] === 255 ? `#${[0, 1, 2].map((c) => data[i + c].toString(16).padStart(2, '0')).join('')}` : 'see-through'
    }
    const inkAt = (x, y) => Object.keys(INKS).find((name) => INKS[name] === hexAt(x, y)) ?? hexAt(x, y)
    const menu = api.menu()
    const sel = api.tileBoxes().find((t) => t.level === menu.items[menu.index])
    const my = sel.y + 8
    return {
      level: menu.items[menu.index],
      left: [0, 1, 2, 3].map((d) => inkAt(sel.x - 3 + d, my)).join(' '),
      right: [0, 1, 2, 3].map((d) => inkAt(sel.x + sel.w + 2 - d, my)).join(' '),
      neighbour: inkAt(sel.x + sel.w + 3, my),
    }
  })
  check(
    middleFrame.level === '1-3' && middleFrame.left === 'panel echo echo echo' && middleFrame.right === 'panel echo echo echo' && middleFrame.neighbour === 'steel',
    '4:3: a selected tile with a neighbour keeps its whole frame and the neighbour its rim',
    JSON.stringify(middleFrame),
  )
  // The player's way, with no reload: play 1-3's recorded way from the level's own start to its secret
  // switch (a plain start, no practice parameter, so the touch is recorded), pause and QUIT back to the
  // level selection — the 1-S tile must be there at once, because the grid is read against the live
  // save on every frame. A tile list captured once at load would fail here.
  const switchPage = await browser.newPage({ viewport: { width: 960, height: 540 } })
  await switchPage.goto(`${URL}?level=1-3`, { waitUntil: 'load' })
  await switchPage.waitForFunction(() => Boolean(window.__echoSkyRun) && window.__echoSkyRun.screen() === 'level', null, { timeout: 15000 })
  const switchReach = await playToSwitch(switchPage)
  const persisted = await switchPage
    .waitForFunction(() => JSON.parse(localStorage.getItem('echo-sky-run.v1') ?? '{}').unlockedLevels?.includes('1-S') === true, null, { timeout: 8000 })
    .then(() => true, () => false)
  const switchSave = await switchPage.evaluate(() => JSON.parse(localStorage.getItem('echo-sky-run.v1') ?? 'null')?.unlockedLevels ?? null)
  check(
    switchReach.reached && persisted && switchSave?.includes('1-S') === true,
    "playing 1-3's recorded way to its secret switch persists the 1-S unlock in the save",
    JSON.stringify({ reach: switchReach, unlocked: switchSave }),
  )
  // The first touch on a fresh save really opens 1-S: the bubble is drawn (active, with a box and
  // the words) and the flash plays. A restart and a second touch on the same save: the flash still
  // plays, the bubble is not drawn, so secretCue() is null (never an active cue at the origin).
  const firstCue = await switchPage.evaluate(() => ({ cue: window.__echoSkyRun.secretCue(), flash: window.__echoSkyRun.juice().secretFlash }))
  check(
    firstCue.cue?.active === true && firstCue.cue?.text === 'SECRET LEVEL FOUND' && firstCue.cue.w > 0 && firstCue.flash > 0,
    'the first touch of 1-3\'s secret switch on a fresh save draws SECRET LEVEL FOUND and flashes',
    JSON.stringify(firstCue),
  )
  const secondReach = await playToSwitch(switchPage)
  const secondCue = await switchPage.evaluate(() => ({ cue: window.__echoSkyRun.secretCue(), flash: window.__echoSkyRun.juice().secretFlash }))
  check(
    secondReach.reached && secondCue.cue === null && secondCue.flash > 0,
    'after a restart, touching the secret switch again flashes with no SECRET LEVEL FOUND bubble',
    JSON.stringify({ reach: secondReach, ...secondCue }),
  )
  await switchPage.keyboard.press('KeyP')
  await switchPage.waitForFunction(() => window.__echoSkyRun.screen() === 'pause', null, { timeout: 5000 })
  for (let i = 0; i < 3; i++) await switchPage.keyboard.press('ArrowDown')
  await switchPage.keyboard.press('Space')
  await switchPage.waitForFunction(() => window.__echoSkyRun.menu()?.screen === 'tiles', null, { timeout: 5000 }).catch(() => {})
  // One drawn frame of the tile view, so the overlay line log carries what is on screen.
  await switchPage.waitForFunction(() => window.__echoSkyRun.overlayLines().includes('1-S ✦'), null, { timeout: 5000 }).catch(() => {})
  const switchView = await switchPage.evaluate(() => {
    const menu = window.__echoSkyRun.menu()
    return { screen: window.__echoSkyRun.screen(), items: menu?.items ?? [], lines: window.__echoSkyRun.overlayLines() }
  })
  check(
    switchView.screen === 'tiles' && switchView.items.includes('1-S') && switchView.lines.includes('1-S ✦'),
    "playing 1-3's recorded way to its secret switch then QUIT to the level selection lists the 1-S tile at once, with no reload",
    JSON.stringify(switchView),
  )
  await switchPage.close()

  // A practice start's switch touch is practice too: a start in the alcove, 30 px before the switch, walks
  // into it with real keys, and nothing of it is saved — not even through the pause screen's
  // flush, which writes whatever is unsaved. The live save must not list 1-S either.
  const practiceSwitchPage = await browser.newPage({ viewport: { width: 960, height: 540 } })
  await practiceSwitchPage.goto(`${URL}?level=1-3&x=${SWITCH_1_3.x - 30}&y=256`, { waitUntil: 'load' })
  await practiceSwitchPage.waitForFunction(() => Boolean(window.__echoSkyRun) && window.__echoSkyRun.screen() === 'level', null, { timeout: 15000 })
  // Watch every frame from before the walk: the flash lasts only 24 frames and the save checks below
  // take longer than that, so the flash and any bubble are recorded as they happen, not read later.
  await practiceSwitchPage.evaluate(() => {
    window.__secretWatch = { touched: false, maxFlash: 0, sawCue: false, cueText: null }
    const tick = () => {
      const api = window.__echoSkyRun
      const w = window.__secretWatch
      const j = api.juice()
      if (j.secretFlash > w.maxFlash) w.maxFlash = j.secretFlash
      // The flash only plays on the touch the game registered: it is the watcher's touch mark.
      if (j.secretFlash > 0) w.touched = true
      const cue = api.secretCue()
      if (cue !== null && cue.active === true) {
        w.sawCue = true
        w.cueText = cue.text
      }
      requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
  })
  await practiceSwitchPage.keyboard.down('ArrowRight')
  const practiceTouched = await practiceSwitchPage
    .waitForFunction(
      ([tile, dims]) => {
        const s = window.__echoSkyRun.state()
        const h = s.power === 'super' ? dims.superH : dims.smallH
        return s.x + dims.w > tile.x && s.x < tile.x + dims.tile && s.y + h > tile.y && s.y < tile.y + dims.tile
      },
      [SWITCH_1_3, SWITCH_DIMS],
      { timeout: 8000 },
    )
    .then(() => true, () => false)
  await practiceSwitchPage.keyboard.up('ArrowRight')
  // Let the flash play out (and any wrongly drawn bubble show) while the watcher records it.
  const practiceWatch = await practiceSwitchPage
    .waitForFunction(() => window.__secretWatch.maxFlash > 0 && window.__secretWatch.touched === true, null, { timeout: 8000 })
    .then(() => practiceSwitchPage.evaluate(() => new Promise((resolve) => {
      let n = 0
      const done = () => {
        n += 1
        if (n < 30) requestAnimationFrame(done)
        else resolve({ ...window.__secretWatch })
      }
      requestAnimationFrame(done)
    })), () => practiceSwitchPage.evaluate(() => ({ ...window.__secretWatch })))
  await practiceSwitchPage.keyboard.press('KeyP')
  await practiceSwitchPage.waitForFunction(() => window.__echoSkyRun.screen() === 'pause', null, { timeout: 5000 }).catch(() => {})
  const practiceSave = await practiceSwitchPage.evaluate(() => JSON.parse(localStorage.getItem('echo-sky-run.v1') ?? 'null'))
  const practiceList = await practiceSwitchPage.evaluate(() => {
    window.__echoSkyRun.openScreen('tiles')
    return window.__echoSkyRun.menu()?.items ?? []
  })
  check(
    practiceTouched && practiceWatch.touched === true && practiceWatch.maxFlash >= 20 && practiceWatch.sawCue === false && practiceSave?.unlockedLevels?.includes('1-S') !== true && practiceSave?.secretExits?.['1-3'] === undefined && !practiceList.includes('1-S'),
    "the practice start beside 1-3's switch touches it with flash and chime, draws no SECRET LEVEL FOUND bubble and saves nothing",
    JSON.stringify({
      touched: practiceTouched,
      watchTouched: practiceWatch.touched,
      maxFlash: practiceWatch.maxFlash,
      sawCue: practiceWatch.sawCue,
      cueText: practiceWatch.cueText,
      unlocked: practiceSave?.unlockedLevels ?? null,
      exits: practiceSave?.secretExits ?? null,
      lists1S: practiceList.includes('1-S'),
    }),
  )
  await practiceSwitchPage.close()
  await secretPage.evaluate(() => window.__echoSkyRun.openScreen('tiles'))
  for (let i = 0; i < secretLook.items.indexOf('1-S'); i++) await secretPage.keyboard.press('ArrowRight')
  await secretPage.keyboard.press('Space')
  await secretPage.waitForFunction(() => window.__echoSkyRun.screen() === 'level', null, { timeout: 5000 }).catch(() => {})
  await secretPage.waitForFunction(() => window.__echoSkyRun.debug().fields.level === '1-S', null, { timeout: 3000 }).catch(() => {})
  const secretStarted = await secretPage.evaluate(() => ({ screen: window.__echoSkyRun.screen(), level: window.__echoSkyRun.debug().fields.level }))
  check(secretStarted.screen === 'level' && secretStarted.level === '1-S', 'arrow keys and confirm start 1-S from its tile', JSON.stringify(secretStarted))
  await secretPage.close()

  // ---- the level selection's coins and secret exits ------------------------------------------
  // One save in three states at once: 1-3's secret exit found and 1-4's still hidden, 1-S open as
  // its reward, and Relic Coins part-found in World 2 and World 3. The tile view must show each
  // level's coins and exit, each world's totals, and nothing where a level has neither — at 16:9
  // and 4:3, readable over the 80 % box, and still driven by keyboard, mouse and controller.
  const COUNTS_SAVE = {
    version: 5,
    bestSeconds: null,
    unlockedLevels: ['1-1', '1-2', '1-3', '1-4', '1-B', '1-S', '2-1', '2-2', '2-3', '2-4', '2-B', '3-1', '3-2', '3-3', '3-4', '3-B'],
    relics: { '2-1': 1, '2-2': 3, '3-1': 2 },
    bestTimes: {},
    skipped: [],
    baronDefeated: false,
    secretExits: { '1-3': 1 },
  }
  for (const [countsW, countsH, countsAspect] of [[960, 540, '16:9'], [1024, 768, '4:3']]) {
    const countsPage = await browser.newPage({ viewport: { width: countsW, height: countsH } })
    await countsPage.addInitScript((save) => {
      localStorage.setItem('echo-sky-run.v1', JSON.stringify(save))
      window.__pads = []
      window.__makePad = (pressed = []) => ({
        id: 'Xbox Wireless Controller',
        connected: true,
        mapping: 'standard',
        axes: [0, 0, 0, 0],
        buttons: Array.from({ length: 16 }, (_, i) => ({ pressed: pressed.includes(i), value: pressed.includes(i) ? 1 : 0 })),
      })
      Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: () => window.__pads })
    }, COUNTS_SAVE)
    await countsPage.goto(URL, { waitUntil: 'load' })
    await countsPage.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
    await countsPage.waitForFunction(() => window.__echoSkyRun.menu()?.screen === 'tiles', null, { timeout: 10000 })
    await countsPage.waitForFunction(() => window.__echoSkyRun.overlayLines().includes('WORLD 3 ◆ 2/12'), null, { timeout: 10000 })
    const countsView = await countsPage.evaluate(() => {
      const api = window.__echoSkyRun
      const lines = api.overlayLines()
      const canvas = document.querySelector('#game')
      const cw = canvas.width
      const ch = canvas.height
      const { data } = canvas.getContext('2d').getImageData(0, 0, cw, ch)
      const INKS = { echo: '#9fe8ff', echoRim: '#e9fbff', panel: '#1c1826', brassDark: '#8e6a12', brassLight: '#ffe07a', steel: '#3f4a5c', steelLight: '#6b7a90', cream: '#fff3e2' }
      const hexAt = (x, y) => {
        const i = (y * cw + x) * 4
        return data[i + 3] === 255 ? `#${[0, 1, 2].map((c) => data[i + c].toString(16).padStart(2, '0')).join('')}` : 'see-through'
      }
      const inkAt = (x, y) => Object.keys(INKS).find((name) => INKS[name] === hexAt(x, y)) ?? hexAt(x, y)
      const box = api.overlayBox()
      const tiles = api.tileBoxes()
      const mark = (level) => {
        const t = tiles.find((tile) => tile.level === level)
        if (t === undefined) return null
        // The 9×9 door picture sits at (t.x + 32, t.y + 4) on an 11×11 corner chip: leaf, opening,
        // knob hole and threshold line tell the shut door from the open one.
        const dx = t.x + 32
        const dy = t.y + 4
        return {
          chip: inkAt(t.x + 31, t.y + 3),
          swing: inkAt(dx, dy + 1),
          leaf: inkAt(dx + 1, dy + 1),
          opening: inkAt(dx + 4, dy + 1),
          knob: inkAt(dx + 6, dy + 4),
          base: inkAt(dx + 4, dy + 8),
        }
      }
      const coin = (level) => {
        const t = tiles.find((tile) => tile.level === level)
        if (t === undefined) return null
        // Three coin slots on the label line: the first starts at t.x + 25, the second at +31.
        const x = t.x + 25
        const y = t.y + 17
        return { found: inkAt(x + 2, y + 3), missingEdge: inkAt(x + 6, y + 3), missingCenter: inkAt(x + 8, y + 3) }
      }
      const luminance = (rgb) => {
        const [r, g, b] = rgb.map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4))
        return 0.2126 * r + 0.7152 * g + 0.0722 * b
      }
      let brightest = 0
      // The two columns left of the tiles at both aspects: at 4:3 World 1's six-tile row starts at box.x + 4.
      for (let y = box.y + 2; y < box.y + box.h - 2; y++) {
        for (let x = box.x + 2; x < box.x + 4; x++) {
          const i = (y * cw + x) * 4
          const alpha = data[i + 3] / 255
          brightest = Math.max(brightest, luminance([0, 1, 2].map((c) => data[i + c] * alpha + 255 * (1 - alpha))))
        }
      }
      let headingInk = 0
      let goldInk = 0
      let rimInk = 0
      // The three visible world headings sit on the 80 % box, one per row above that row's tiles:
      // echo text and door, gold coin sign, and the open door's bright opening.
      for (let row = 0; row < 3; row++) {
        for (let y = box.y + 23 + row * 43; y < box.y + 30 + row * 43; y++) {
          for (let x = box.x + 2; x < box.x + box.w - 2; x++) {
            if (inkAt(x, y) === 'echo') headingInk += 1
            if (inkAt(x, y) === 'brassLight') goldInk += 1
            if (inkAt(x, y) === 'echoRim') rimInk += 1
          }
        }
      }
      // The digits of each heading, read off the canvas in their own x-range: the numbers are drawn,
      // not only the overlay string. A door token is 9 px wide, every font glyph 5 px.
      const headingTexts = ['WORLD 1 ◫ 1/2', 'WORLD 2 ◆ 4/12', 'WORLD 3 ◆ 2/12']
      const charW = (ch) => (ch === '◫' || ch === '▯' ? 9 : 5)
      const lineW = (text) => [...text].reduce((w, ch) => w + charW(ch) + 1, 0) - 1
      const digitInk = []
      for (let row = 0; row < 3; row++) {
        const text = headingTexts[row]
        const startIdx = text.lastIndexOf(' ', text.indexOf('/')) + 1
        let px = Math.round(box.x + box.w / 2 - lineW(text) / 2)
        for (let i = 0; i < startIdx; i++) px += charW(text[i]) + 1
        const x0 = px
        const x1 = px + lineW(text.slice(startIdx))
        let ink = 0
        for (let y = box.y + 23 + row * 43; y < box.y + 30 + row * 43; y++) {
          for (let x = x0; x < x1; x++) if (inkAt(x, y) === 'echo') ink += 1
        }
        digitInk.push(ink)
      }
      return {
        lines,
        mark13: mark('1-3'),
        mark14: mark('1-4'),
        coin21: coin('2-1'),
        coin22: coin('2-2'),
        contrast: (luminance([0x9f, 0xe8, 0xff]) + 0.05) / (brightest + 0.05),
        goldContrast: (luminance([0xff, 0xe0, 0x7a]) + 0.05) / (brightest + 0.05),
        headingInk,
        goldInk,
        rimInk,
        digitInk,
      }
    })
    const countsExpected = [
      '1-1', '1-2', '1-3 ◫', '1-4 ▯', '1-B', '1-S ✦',
      '2-1 ◆◇◇', '2-2 ◆◆◆', '2-3 ◇◇◇', '2-4 ◇◇◇', '2-B',
      '3-1 ◆◆◇', '3-2 ◇◇◇', '3-3 ◇◇◇', '3-4 ◇◇◇', '3-B',
      'WORLD 1 ◫ 1/2', 'WORLD 2 ◆ 4/12', 'WORLD 3 ◆ 2/12',
    ]
    check(
      countsExpected.every((line) => countsView.lines.includes(line)) &&
        !countsView.lines.some((line) => line.startsWith('1-1 ') || line.includes('0/0')),
      `${countsAspect}: the level selection shows each level's coins and secret exit and each world's totals, and nothing for a level without either`,
      JSON.stringify(countsView.lines),
    )
    check(
      countsView.mark13?.chip === 'panel' && countsView.mark13.swing === 'echo' && countsView.mark13.leaf === 'echo' &&
        countsView.mark13.opening === 'echoRim' && countsView.mark13.knob === 'echoRim' && countsView.mark13.base === 'echo' &&
        countsView.mark14?.chip === 'panel' && countsView.mark14.swing === 'panel' && countsView.mark14.leaf === 'steelLight' &&
        countsView.mark14.opening === 'steelLight' && countsView.mark14.knob === 'panel' && countsView.mark14.base === 'steelLight',
      `${countsAspect}: 1-3 wears an open, bright door with its leaf swung aside and 1-4 a shut, dim door with its knob on the corner chip`,
      JSON.stringify({ open: countsView.mark13, shut: countsView.mark14 }),
    )
    check(
      countsView.coin21?.found === 'brassLight' && countsView.coin21.missingEdge === 'steelLight' && countsView.coin21.missingCenter === 'panel' &&
        countsView.coin22?.found === 'brassLight' && countsView.coin22.missingEdge === 'brassLight' && countsView.coin22.missingCenter === 'brassLight',
      `${countsAspect}: a found Relic Coin is gold and filled, a missing one a dim outline`,
      JSON.stringify({ partial: countsView.coin21, full: countsView.coin22 }),
    )
    check(
      countsView.contrast >= 4.5 && countsView.goldContrast >= 4.5 && countsView.headingInk > 0 && countsView.goldInk > 0 && countsView.rimInk > 0,
      `${countsAspect}: the world tally's echo text, open door with its bright opening and gold coin sign stay readable over the 80 % box`,
      JSON.stringify({
        contrast: Number(countsView.contrast.toFixed(2)),
        goldContrast: Number(countsView.goldContrast.toFixed(2)),
        headingInk: countsView.headingInk,
        goldInk: countsView.goldInk,
        rimInk: countsView.rimInk,
      }),
    )
    check(
      countsView.digitInk.length === 3 && countsView.digitInk.every((n) => n > 0),
      `${countsAspect}: each world heading's digits are drawn on the canvas beside its sign`,
      JSON.stringify(countsView.digitInk),
    )
    // Keyboard: an arrow moves the selection and the counts stay drawn.
    const beforeKey = await countsPage.evaluate(() => window.__echoSkyRun.menu().index)
    await countsPage.keyboard.press('ArrowRight')
    await countsPage.waitForFunction((from) => window.__echoSkyRun.menu().index !== from, beforeKey, { timeout: 5000 })
    const afterKey = await countsPage.evaluate(() => ({ index: window.__echoSkyRun.menu().index, lines: window.__echoSkyRun.overlayLines() }))
    check(
      afterKey.index !== beforeKey && afterKey.lines.includes('WORLD 2 ◆ 4/12'),
      `${countsAspect}: keyboard moves the selection with the counts shown`,
      JSON.stringify({ beforeKey, afterKey: afterKey.index }),
    )
    // Mouse: pointing at a tile selects it, with the counts still drawn. Reset the list to its top
    // first so the tile's drawn row is at the unscrolled place the mouse points at.
    await countsPage.evaluate(() => window.__echoSkyRun.openScreen('tiles'))
    await countsPage.waitForFunction(() => window.__echoSkyRun.menu().index === 0, null, { timeout: 5000 })
    await countsPage.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))))
    const target = await countsPage.evaluate(() => {
      const api = window.__echoSkyRun
      const canvas = document.querySelector('#game')
      const index = api.menu().items.indexOf('2-1')
      const row = api.menuRows().rows[index]
      return {
        index,
        x: ((row.x + row.w / 2) * innerWidth) / canvas.width,
        y: ((row.y + row.h / 2) * innerHeight) / canvas.height,
      }
    })
    await countsPage.mouse.move(3, 3)
    await countsPage.mouse.move(target.x, target.y)
    await countsPage.waitForFunction((index) => window.__echoSkyRun.menu().index === index, target.index, { timeout: 5000 })
    const afterMouse = await countsPage.evaluate(() => ({ index: window.__echoSkyRun.menu().index, lines: window.__echoSkyRun.overlayLines() }))
    check(
      afterMouse.index === target.index && afterMouse.lines.includes('2-1 ◆◇◇'),
      `${countsAspect}: the mouse selects a tile with the counts shown`,
      JSON.stringify({ target: target.index, after: afterMouse.index }),
    )
    // Controller: the D-pad moves the selection, with the counts still drawn.
    const beforePad = afterMouse.index
    await countsPage.evaluate(() => { window.__pads = [window.__makePad([15])] })
    await countsPage.waitForTimeout(80)
    await countsPage.evaluate(() => { window.__pads = [window.__makePad()] })
    await countsPage.waitForTimeout(80)
    const afterPad = await countsPage.evaluate(() => ({ index: window.__echoSkyRun.menu().index, lines: window.__echoSkyRun.overlayLines() }))
    check(
      afterPad.index !== beforePad && afterPad.lines.includes('WORLD 1 ◫ 1/2'),
      `${countsAspect}: the controller moves the selection with the counts shown`,
      JSON.stringify({ before: beforePad, after: afterPad.index }),
    )
    await countsPage.close()
  }

  // ---- the mouse in the menus ---------------------------------------------------------------
  // Real mouse events, in a window whose picture is not scaled by a whole number.
  const mousePage = await browser.newPage({ viewport: { width: 1111, height: 677 } })
  // 3-2 is unlocked so the QUIT double-click check has its positive control: a click that leaked onto the tile
  // under QUIT would start 3-2 and leave the tile view.
  await mousePage.addInitScript(() => localStorage.setItem('echo-sky-run.v1', JSON.stringify({ unlockedLevels: ['1-1', '1-2', '3-1', '3-2'] })))
  await mousePage.addInitScript(() => addEventListener('pointermove', (e) => { if (e.isTrusted) window.__lastMove = { x: e.clientX, y: e.clientY, screenX: e.screenX, screenY: e.screenY } }, true))
  await mousePage.goto(URL, { waitUntil: 'load' })
  await mousePage.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
  /** The menu as it is, a few drawn frames later, so that a late reaction would be seen. */
  const menuNow = () =>
    mousePage.evaluate(async () => {
      for (let i = 0; i < 5; i++) await new Promise((resolve) => requestAnimationFrame(resolve))
      const api = window.__echoSkyRun
      return { screen: api.screen(), index: api.menu()?.index ?? -1, item: api.menu()?.items[api.menu().index] ?? null, level: api.debug().fields.level }
    })
  await mousePage.waitForFunction(() => window.__echoSkyRun.menuRows().screen === 'tiles', null, { timeout: 10000 })
  const tileHeights = await mousePage.evaluate(() => window.__echoSkyRun.menuRows().rows.map((row) => row?.h ?? 0))
  check(
    tileHeights.length === SHIPPED_TILES.length + 1 &&
      tileHeights.filter((h) => h > 0).length === SHIPPED_VISIBLE_TILES + 1 &&
      tileHeights.filter((h) => h === 0).length === SHIPPED_TILES.length - SHIPPED_VISIBLE_TILES &&
      tileHeights[SHIPPED_TILES.length] > 0,
    'three rows of the list are in view at once, the fourth scrolls, and the fixed SETTINGS entry stays visible',
    JSON.stringify(tileHeights),
  )
  /** Waits until the named screen is drawn, then gives the middle of the row with this text, in the window. */
  const rowPoint = async (screen, label) => {
    await mousePage.waitForFunction((name) => window.__echoSkyRun.screen() === name && window.__echoSkyRun.menuRows().screen === name, screen, { timeout: 10000 })
    return mousePage.evaluate((text) => {
      const api = window.__echoSkyRun
      const canvas = document.querySelector('#game')
      const row = api.menuRows().rows[api.menu().items.indexOf(text)]
      const toX = innerWidth / canvas.width
      const toY = innerHeight / canvas.height
      return { x: (row.x + row.w / 2) * toX, y: (row.y + row.h / 2) * toY, left: row.x * toX, right: (row.x + row.w) * toX, top: row.y * toY, bottom: (row.y + row.h) * toY }
    }, label)
  }
  const point = async (screen, label) => {
    const at = await rowPoint(screen, label)
    await mousePage.mouse.move(at.x, at.y)
    return menuNow()
  }

  /**
   * The move a browser sends although the mouse lies still, because the picture under it is a new one. `shift`
   * moves the page under it, `travel` the mouse itself.
   */
  const stillMove = async (shift = 0, travel = 0) => {
    await mousePage.evaluate(([dy, dx]) => {
      const at = window.__lastMove
      document.querySelector('#game').dispatchEvent(
        new PointerEvent('pointermove', { bubbles: true, pointerType: 'mouse', clientX: at.x, clientY: at.y + dy, screenX: at.screenX + dx, screenY: at.screenY }),
      )
    }, [shift, travel])
    return menuNow()
  }

  await mousePage.mouse.move(3, 3)
  const soundBefore = await mousePage.evaluate(() => window.__echoSkyRun.audio().ready)
  const overOpen = await point('tiles', '1-2')
  const overLocked = await point('tiles', '1-3')
  await mousePage.mouse.down()
  await mousePage.mouse.up()
  const lockedClick = await menuNow()
  check(
    overOpen.item === '1-2' && overLocked.item === '1-3' && lockedClick.screen === 'tiles' && lockedClick.item === '1-3',
    'the mouse selects the level it points at, and a click on a locked one starts nothing',
    JSON.stringify({ overOpen, overLocked, lockedClick }),
  )
  await mousePage.waitForFunction(() => window.__echoSkyRun.audio().ready, null, { timeout: 10000 }).catch(() => {})
  const soundAfter = await mousePage.evaluate(() => window.__echoSkyRun.audio().ready)
  check(!soundBefore && soundAfter, 'a click still unlocks the sound', JSON.stringify({ soundBefore, soundAfter }))

  await mousePage.keyboard.press('ArrowRight')
  const keyWins = [await menuNow(), await stillMove(), await stillMove(4)]
  const movedAgain = await stillMove(0, 1)
  check(
    keyWins.every((now) => now.item === '1-4') && movedAgain.item === '1-3',
    'a mouse that lies still does not take the selection from the keyboard, also when the page shifts under it',
    JSON.stringify({ keyWins, movedAgain }),
  )

  // Pressed on one level, let go on another: that is no click on either.
  const from = await rowPoint('tiles', '1-1')
  const to = await rowPoint('tiles', '1-2')
  const tileUnder = await rowPoint('tiles', '3-2')
  await mousePage.mouse.move(from.x, from.y)
  await mousePage.mouse.down()
  await mousePage.mouse.move(to.x, to.y)
  await mousePage.mouse.up()
  const dragged = await menuNow()
  await mousePage.mouse.click(to.x, to.y, { button: 'right' })
  const rightClick = await menuNow()
  check(
    dragged.screen === 'tiles' && rightClick.screen === 'tiles',
    'a press that ends on another level and a right click start nothing',
    JSON.stringify({ dragged, rightClick }),
  )

  await mousePage.mouse.click(to.x, to.y)
  const startedByMouse = await menuNow()
  check(startedByMouse.screen === 'level' && startedByMouse.level === '1-2', 'one click starts the level', JSON.stringify(startedByMouse))
  // A click in the level is nothing. The mouse then lies where SETTINGS will be, and the menu opens on RESUME.
  await mousePage.mouse.click(to.x, to.y)
  const inLevel = await menuNow()
  await mousePage.keyboard.press('KeyP')
  const settingsAt = await rowPoint('pause', 'SETTINGS')
  await mousePage.keyboard.press('KeyP')
  await mousePage.waitForFunction(() => window.__echoSkyRun.screen() === 'level')
  await mousePage.mouse.move(settingsAt.x, settingsAt.y)
  await mousePage.keyboard.press('KeyP')
  await rowPoint('pause', 'SETTINGS')
  const paused = await stillMove()
  check(
    inLevel.screen === 'level' && paused.screen === 'pause' && paused.index === 0,
    'a click while the level plays does nothing, and the pause menu opens on its first row under a still mouse',
    JSON.stringify({ inLevel, paused }),
  )
  await point('pause', 'RESTART')
  const overSettings = await point('pause', 'SETTINGS')
  const overResume = await point('pause', 'RESUME')
  const resume = await rowPoint('pause', 'RESUME')
  await mousePage.mouse.click(resume.x, resume.y)
  const resumed = await menuNow()
  check(
    overSettings.item === 'SETTINGS' && overResume.item === 'RESUME' && resumed.screen === 'level',
    'the mouse selects the rows of the pause menu, and a click takes the one it points at',
    JSON.stringify({ overSettings, overResume, resumed }),
  )

  // QUIT lies partly over 3-2 in the level selection it opens. A double click where the two overlap must not
  // start 3-2. (World 3's row holds five tiles now that 3-B is there, so 3-1 sits left of QUIT's span and
  // 3-2 is the first tile under it.)
  await mousePage.keyboard.press('KeyP')
  const quitRow = await rowPoint('pause', 'QUIT')
  const quitAt = {
    x: (Math.max(quitRow.left, tileUnder.left) + Math.min(quitRow.right, tileUnder.right)) / 2,
    y: (Math.max(quitRow.top, tileUnder.top) + Math.min(quitRow.bottom, tileUnder.bottom)) / 2,
  }
  await mousePage.mouse.move(quitAt.x, quitAt.y)
  const overQuit = await menuNow()
  await mousePage.mouse.down()
  await mousePage.mouse.up()
  await mousePage.waitForFunction(() => window.__echoSkyRun.menuRows().screen === 'tiles', null, { timeout: 10000 })
  await mousePage.mouse.down({ clickCount: 2 })
  await mousePage.mouse.up({ clickCount: 2 })
  const quitTwice = await menuNow()
  await mousePage.mouse.move(quitAt.x + 2, quitAt.y)
  const under = await menuNow()
  check(
    overQuit.item === 'QUIT' && quitTwice.screen === 'tiles' && under.item === '3-2',
    'a double click on QUIT opens the level selection and not the level under the mouse',
    JSON.stringify({ overQuit, quitTwice, under }),
  )

  const again = await rowPoint('tiles', '1-2')
  await mousePage.mouse.move(again.x, again.y)
  await mousePage.mouse.click(again.x, again.y)
  await mousePage.waitForFunction(() => window.__echoSkyRun.screen() === 'level')
  await mousePage.evaluate(() => {
    const api = window.__echoSkyRun
    api.reset()
    for (const input of api.routeInputs()) if (api.step(input).goalReached) break
  })
  const overRetry = await point('results', 'RETRY')
  const menuRow = await rowPoint('results', 'MENU')
  await mousePage.mouse.click(menuRow.x, menuRow.y)
  const backAtTiles = await menuNow()
  check(
    overRetry.item === 'RETRY' && backAtTiles.screen === 'tiles' && backAtTiles.item === '1-2',
    'the mouse works on the results, and one click on MENU opens the level selection and nothing in it',
    JSON.stringify({ overRetry, backAtTiles }),
  )
  await mousePage.close()

  // The 3 s budget covers the whole way in: page load, then the one press that hands over control.
  // The harness's own scaffolding (the checks above and the second page) is not part of the
  // player's journey, so it is measured and subtracted — otherwise this budget tracks the
  // machine's load rather than the game's cost. The window closes at the press, so anything the
  // game does after it still counts. The 3000 ms threshold itself is unchanged.
  const pressAt = Date.now()
  await page.keyboard.press('Space')
  const started = await page.evaluate(() => ({
    screen: window.__echoSkyRun.screen(),
    ms: Math.round(performance.now()),
  }))
  const harnessMs = pressAt - bootAt
  const asserted = started.ms - harnessMs
  check(started.screen === 'level', 'START begins the run', JSON.stringify(started))
  check(
    asserted <= 3000,
    'page load to the player in control is 3 s or less',
    `${asserted} ms (page ${started.ms} ms − harness ${harnessMs} ms)`,
  )

  // ---- the controls card --------------------------------------------------------------------
  await page.keyboard.press('h')
  const card = await page.evaluate(() => window.__echoSkyRun.controls())
  check(card.visible, 'H opens the controls card')
  check(
    card.labels.includes('Echo') && card.labels.includes('Jump') && card.labels.includes('Move'),
    'the card lists the mappings',
    JSON.stringify(card.labels),
  )

  await page.keyboard.press('z')
  const dismissed = await page.evaluate(() => window.__echoSkyRun.controls())
  check(!dismissed.visible, 'any key dismisses the card')

  await page.keyboard.press('h')
  const reopened = await page.evaluate(() => window.__echoSkyRun.controls())
  check(reopened.visible, 'H brings the card back')

  await page.keyboard.press('z')
  const closedAgain = await page.evaluate(() => window.__echoSkyRun.controls())
  check(!closedAgain.visible, 'the card closes again')

  // A build whose Vite define never substituted would carry the literal '%VITE_COMMIT_SHA%', which
  // is non-empty — so the check has to be SHA-shaped, not merely present.
  const meta = await page.getAttribute('meta[name="commit"]', 'content')
  check(/^[0-9a-f]{7,40}$/.test(meta || ''), 'page carries a real commit SHA', meta || 'missing')

  // ---- the canvas fills the window, with no letterbox bars --------------------------------
  const logicalWidths = []
  for (const vp of [
    { width: 960, height: 540 },
    { width: 1920, height: 1080 },
    { width: 1920, height: 540 },
  ]) {
    await page.setViewportSize(vp)
    await page.waitForTimeout(250)
    const box = await page.evaluate(() => {
      const c = document.querySelector('#game')
      const r = c.getBoundingClientRect()
      return {
        rectW: Math.round(r.width),
        rectH: Math.round(r.height),
        winW: window.innerWidth,
        winH: window.innerHeight,
        logicalW: c.width,
        logicalH: c.height,
        scrollW: document.documentElement.scrollWidth,
        scrollH: document.documentElement.scrollHeight,
      }
    })
    const fills = box.rectW === box.winW && box.rectH === box.winH
    const noBars = box.scrollW <= box.winW && box.scrollH <= box.winH
    check(
      fills && noBars && box.logicalH === 224,
      `canvas fills the window at ${vp.width}x${vp.height} with no bars`,
      JSON.stringify(box),
    )
    logicalWidths.push(box.logicalW)
  }
  // Same aspect at a bigger size keeps the logical width; a wider aspect shows more of the level.
  check(
    logicalWidths[2] > logicalWidths[0],
    'a wider window shows more of the level',
    `960x540=${logicalWidths[0]} 1920x1080=${logicalWidths[1]} 1920x540=${logicalWidths[2]}`,
  )

  // Back to the shot viewport for the playthrough.
  await page.setViewportSize({ width: 960, height: 540 })
  await page.waitForTimeout(150)

  // ---- input layer, driven by real events with the frame loop live -------------------------
  await page.evaluate(() => window.__echoSkyRun.reset())
  await page.waitForTimeout(120)
  await page.keyboard.down('ArrowUp')
  const jumped = await page
    .waitForFunction(() => !window.__echoSkyRun.state().grounded, null, { timeout: 3000 })
    .then(() => true)
    .catch(() => false)
  await page.keyboard.up('ArrowUp')
  check(jumped, 'ArrowUp starts a jump through the real input path')

  const ctrlR = await page.evaluate(() => {
    const game = window.__echoSkyRun
    game.reset()
    const before = game.state().x
    const ev = new KeyboardEvent('keydown', { code: 'KeyR', ctrlKey: true, cancelable: true, bubbles: true })
    window.dispatchEvent(ev)
    return { prevented: ev.defaultPrevented, sameX: game.state().x === before }
  })
  check(!ctrlR.prevented && ctrlR.sameX, 'Ctrl+R is left to the browser', JSON.stringify(ctrlR))

  const plainR = await page.evaluate(() => {
    const game = window.__echoSkyRun
    // Move first, so "reset" is proven by the position coming back rather than by it never leaving.
    game.step({ right: true })
    game.step({ right: true })
    const ev = new KeyboardEvent('keydown', { code: 'KeyR', cancelable: true, bubbles: true })
    window.dispatchEvent(ev)
    return { prevented: ev.defaultPrevented, x: game.state().x, spawnX: game.spawnX() }
  })
  check(
    plainR.prevented && plainR.x === plainR.spawnX,
    'a plain R still resets the run',
    JSON.stringify(plainR),
  )

  const blurReleased = await page.evaluate(async () => {
    const game = window.__echoSkyRun
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowRight', bubbles: true }))
    await new Promise((resolve) => setTimeout(resolve, 250))
    window.dispatchEvent(new Event('blur'))
    await new Promise((resolve) => setTimeout(resolve, 600))
    return Math.abs(game.state().vx) < 0.2
  })
  check(blurReleased, 'a key held at focus loss is released')

  // The seam drives the simulation deterministically; this proves the shipped frame loop plus
  // readInput actually moves the player, so the level is exercised through the live path too.
  await page.evaluate(() => {
    window.__echoSkyRun.reset()
    window.__echoSkyRun.resume()
  })
  await page.waitForTimeout(150)
  const x0 = await page.evaluate(() => window.__echoSkyRun.state().x)
  await page.keyboard.down('ArrowRight')
  await page.waitForTimeout(600)
  await page.keyboard.up('ArrowRight')
  const x1 = await page.evaluate(() => window.__echoSkyRun.state().x)
  check(x1 > x0 + 5, 'the live frame loop advances the simulation', `x ${x0.toFixed(1)} -> ${x1.toFixed(1)}`)

  // ---- the level itself, driven deterministically ------------------------------------------
  const run = await page.evaluate(() => {
    const game = window.__echoSkyRun
    game.reset()
    const ghostsBefore = game.ghosts()
    // No pause here: a seam step already halts the frame loop, and pausing would leave the screen on
    // the pause menu, so the goal could never hand the run to the results screen.

    let echoesPlaced = 0
    let previousEchoes = game.state().echoes

    // Every sim-derived overlay field, sampled each step: a hardcoded readout shows one value only,
    // so a field that never changes across a whole clear is a field that is not reading the game.
    const watched = ['vx', 'vy', 'grounded', 'power', 'charge', 'timer', 'checkpoint', 'state']
    const seen = Object.fromEntries(watched.map((k) => [k, new Set()]))
    const note = () => {
      const f = game.debug().fields
      for (const k of watched) seen[k].add(f[k])
    }
    const summarize = () => Object.fromEntries(watched.map((k) => [k, seen[k].size]))
    note()

    // First Flight turns round at the mill, so the browser check replays the level's own scripted
    // route through the same seam the player's input uses — no rightward bot can clear it.
    const inputs = game.routeInputs()
    for (let i = 0; i < inputs.length; i++) {
      const next = game.step(inputs[i])
      // Count Echoes that actually appeared, not placements the driver asked for.
      if (next.echoes > previousEchoes) echoesPlaced += 1
      previousEchoes = next.echoes
      note()
      if (next.goalReached) {
        return { won: true, frames: i + 1, echoesPlaced, x: next.x, transitions: summarize(), ghostsBefore }
      }
      // A pit now respawns Pip at the checkpoint rather than letting him leave the world, so a
      // death — not a runaway y — is what says the run failed.
      if (next.deaths > 0) return { won: false, died: true, frames: i + 1, x: next.x, transitions: summarize() }
    }
    return { won: false, timedOut: true, transitions: summarize() }
  })

  check(run.won, 'level 1-1 is cleared', JSON.stringify(run))
  check(
    run.ghostsBefore?.length === 0,
    'a first visit with no stored best run draws no ghost',
    JSON.stringify(run.ghostsBefore),
  )

  // The overlay's readout is only worth a screenshot if the numbers move with the game. A field that
  // held one value across a whole clear is a constant wearing a field name.
  const staticFields = Object.entries(run.transitions ?? {})
    .filter(([, n]) => n < 2)
    .map(([k]) => k)
  check(
    staticFields.length === 0,
    'every sim-derived overlay field changes during the run',
    `static=${staticFields.join(',')} ${JSON.stringify(run.transitions)}`,
  )

  // Play gate 1: "the char animation does not stop at level end". After the flag, Pip stands idle
  // even with right still held — the frozen run must not keep animating a stride.
  const afterGoal = await page.evaluate(() => {
    const game = window.__echoSkyRun
    const poses = new Set()
    const frames = new Set()
    for (let i = 0; i < 40; i++) {
      const s = game.step({ right: true, sprint: true })
      poses.add(s.pose)
      frames.add(s.poseFrame)
    }
    return { poses: [...poses], frames: [...frames] }
  })
  check(
    afterGoal.poses.length === 1 && afterGoal.poses[0] === 'idle' && afterGoal.frames.length <= 2,
    'after the goal Pip stands idle instead of running in place',
    JSON.stringify(afterGoal),
  )
  check(run.echoesPlaced === 4, 'the plank, the well, the pit and the windmill leap are each crossed on a mid-air Echo', `placed=${run.echoesPlaced}`)

  // The frame loop records the run and opens the results screen in one go, on the next drawn frame.
  await resultsOpen(page)
  const stored = await storedSaveWhen(
    page,
    (save, key) => typeof save.bestTimes?.[key] === 'number' && save.bestTimes[key] > 0,
    BEST_1_1,
  )
  check(
    typeof stored?.bestTimes?.[BEST_1_1] === 'number' && stored.bestTimes[BEST_1_1] > 0 && stored.bestSeconds === null,
    'the best time is stored under echo-sky-run.v1, on the rebuilt 1-1\'s own key',
    JSON.stringify(stored),
  )
  const storedBestInputs = (() => {
    try {
      return typeof stored?.bestRuns?.[BEST_1_1] === 'string' ? decodeInputs(stored.bestRuns[BEST_1_1]) : null
    } catch {
      return null
    }
  })()
  check(
    storedBestInputs !== null && storedBestInputs.length === run.frames,
    "the best run's inputs are stored under echo-sky-run.v1 on the same key, decoding to the run",
    JSON.stringify({
      bestRuns: Object.keys(stored?.bestRuns ?? {}),
      frames: storedBestInputs === null ? null : storedBestInputs.length,
      runFrames: run.frames,
    }),
  )

  // Play gate 1: "the quali of the text is not very good readable". The tally is a pixel font on an
  // opaque panel, so every pixel inside the panel is one of a handful of palette inks — an
  // anti-aliased grey from a system font would show up here as a colour outside the set.
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
  const tallyText = await page.evaluate(() => {
    const api = window.__echoSkyRun
    const box = api.overlayBox()
    if (!box) return { ok: false, why: 'no overlay panel' }
    const game = document.querySelector('#game')
    const { data } = game.getContext('2d').getImageData(box.x, box.y, box.w, box.h)
    const hex = (i) => '#' + [data[i], data[i + 1], data[i + 2]].map((v) => v.toString(16).padStart(2, '0')).join('').toUpperCase()
    const allowed = new Set(api.overlayInks())
    const stray = new Map()
    const inks = new Set()
    for (let i = 0; i < data.length; i += 4) {
      const h = hex(i)
      if (allowed.has(h) && data[i + 3] === 255) inks.add(h)
      else stray.set(h, (stray.get(h) ?? 0) + 1)
    }
    return { ok: true, box, inks: [...inks], stray: [...stray.entries()].slice(0, 5) }
  })
  check(
    tallyText.ok && tallyText.stray.length === 0 && tallyText.inks.length >= 4,
    'the level-clear text is crisp pixel font: palette inks only, no anti-aliased greys',
    JSON.stringify(tallyText),
  )

  // ---- the results screen: the run's time, the best time, and the two ways on ----------------
  const results = await page.evaluate(() => ({
    screen: window.__echoSkyRun.screen(),
    menu: window.__echoSkyRun.menu(),
    lines: window.__echoSkyRun.overlayLines(),
    frames: window.__echoSkyRun.state().frames,
    stored: JSON.parse(localStorage.getItem('echo-sky-run.v1') ?? 'null'),
  }))
  /** A `M:SS.t` panel line back to seconds, so the check compares numbers rather than formatting. */
  const panelSeconds = (line, prefix) => {
    const [m, s] = line.slice(prefix.length).split(':')
    return Number(m) * 60 + Number(s)
  }
  const timeLine = results.lines.find((l) => l.startsWith('TIME '))
  const bestLine = results.lines.find((l) => l.startsWith('BEST '))
  check(
    results.screen === 'results' &&
      JSON.stringify(results.menu?.items) === JSON.stringify(['CONTINUE', 'RETRY', 'SHARE', 'MENU']) &&
      results.menu?.index === 0,
    'the flag hands the run to the results screen, leading with CONTINUE, selected',
    JSON.stringify({ screen: results.screen, menu: results.menu }),
  )
  check(
    timeLine !== undefined && Math.abs(panelSeconds(timeLine, 'TIME ') - results.frames / 60) <= 0.1,
    'the results TIME is the run timer read at the goal frame',
    JSON.stringify({ timeLine, seconds: results.frames / 60 }),
  )
  check(
    bestLine !== undefined &&
      typeof results.stored?.bestTimes?.[BEST_1_1] === 'number' &&
      Math.abs(panelSeconds(bestLine, 'BEST ') - results.stored.bestTimes[BEST_1_1]) <= 0.1,
    'the results BEST is the best time the save holds',
    JSON.stringify({ bestLine, stored: results.stored }),
  )
  // The negative side of the world-completion moment: 1-1 is not the last level of world 1, so its
  // clear keeps the level-clear heading and draws no world-complete line.
  check(
    results.lines.includes('LEVEL CLEAR') && !results.lines.some((line) => line.endsWith(' COMPLETE')),
    'a mid-world clear keeps the level-clear screen, with no world-complete heading or line',
    JSON.stringify(results.lines.filter((line) => line.includes('CLEAR') || line.includes('COMPLETE'))),
  )

  // ---- the share button: a challenge link that races the run's ghost ------------------------
  // The run just finished, so its recorded inputs are shareable. Confirm SHARE (CONTINUE → RETRY →
  // SHARE, two rows down) and read the URL it produced; then open that URL fresh and require the ghost
  // and the race.
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Space')
  const shareUrl = await page.evaluate(() => window.__echoSkyRun.shareUrl())
  check(
    typeof shareUrl === 'string' && shareUrl.includes('challenge='),
    'the results SHARE button produces a challenge URL',
    typeof shareUrl === 'string' ? shareUrl.slice(0, 90) : String(shareUrl),
  )
  check(
    typeof shareUrl === 'string' && shareUrl.length < 2000,
    'a full 1-1 challenge URL stays under 2000 characters',
    `len=${typeof shareUrl === 'string' ? shareUrl.length : 'n/a'}`,
  )

  // Open the produced link in a fresh page: the level must start with the run's ghost beside it,
  // the ghost's trace must be the link's own run, and the race must actually step.
  const challengePage = await browser.newPage({ viewport: { width: 960, height: 540 } })
  const challengeErrors = []
  challengePage.on('console', (msg) => {
    if (msg.type() === 'error') challengeErrors.push(msg.text())
  })
  challengePage.on('pageerror', (err) => challengeErrors.push(String(err)))
  // Seed the stored best run too, so a regression that draws BEST beside RIVAL on a challenge page fails.
  await challengePage.addInitScript((raw) => localStorage.setItem('echo-sky-run.v1', raw), JSON.stringify(stored))
  await challengePage.goto(shareUrl, { waitUntil: 'load' })
  await challengePage.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
  // Give any asynchronous BEST validation a chance to land before checking the page has no BEST.
  await challengePage.waitForTimeout(200)
  const race = await challengePage.evaluate(() => ({
    screen: window.__echoSkyRun.screen(),
    ghosts: window.__echoSkyRun.ghosts(),
    challenge: window.__echoSkyRun.challenge(),
  }))
  check(
    race.screen === 'level' && race.challenge?.valid === true,
    'opening a challenge link starts the level with a verified challenge',
    JSON.stringify(race),
  )
  check(
    race.ghosts.length === 1 && race.ghosts[0].label === 'RIVAL' && race.ghosts[0].frames === race.challenge?.frames,
    'the ghost is the shared run: RIVAL only, its trace length equals the link frame count',
    JSON.stringify({ ghosts: race.ghosts, frames: race.challenge?.frames }),
  )
  await challengePage.waitForFunction(() => window.__echoSkyRun.state().frames > 10, null, { timeout: 4000 })
  const raceFrames = await challengePage.evaluate(() => window.__echoSkyRun.state().frames)
  check(raceFrames > 10, 'the challenge race runs from the link', `frames=${raceFrames}`)
  await challengePage.close()
  check(challengeErrors.length === 0, 'the challenge link loads with no console errors', challengeErrors.slice(0, 3).join(' | '))

  // ---- a link's setup belongs to the linked run and its retries, not to a new start -----------
  // Point 6: a spawn link keeps its spot on a restart and on RETRY; a frozen link keeps its freeze on
  // RETRY too; a tile start uses the level's normal spawn and is not frozen; a ghost-only link's
  // first start keeps its ghosts and the start after clears them; autopilot and boss phase are
  // cleared on a tile start; a challenge link's RIVAL does not follow a start on another tile.
  const spawnPage = await browser.newPage({ viewport: { width: 960, height: 540 } })
  await spawnPage.goto(`${URL}?level=1-1&x=40&y=306`, { waitUntil: 'load' })
  await spawnPage.waitForFunction(() => Boolean(window.__echoSkyRun) && window.__echoSkyRun.screen() === 'level', null, { timeout: 15000 })
  const spawnStart = await spawnPage.evaluate(() => ({ x: window.__echoSkyRun.state().x }))
  await spawnPage.keyboard.down('ArrowRight')
  await spawnPage.waitForFunction(() => window.__echoSkyRun.state().frames > 5, null, { timeout: 5000 })
  await spawnPage.keyboard.up('ArrowRight')
  const spawnMoved = await spawnPage.evaluate(() => ({ x: window.__echoSkyRun.state().x, frames: window.__echoSkyRun.state().frames }))
  // A restart (R) is a real new run: the timer is back at 0 and Pip is at the link's spot.
  await spawnPage.keyboard.press('r')
  // The restarted run is live again, so frames starts climbing from 0; wait for the spawn spot and a lower count. The
  // state that met the wait is the one checked: read again in a second call, the live run may already be past that count.
  const spawnRestart = await (await spawnPage.waitForFunction((before) => {
    const { x, frames } = window.__echoSkyRun.state()
    return x === 40 && frames < before ? { x, frames } : false
  }, spawnMoved.frames, { timeout: 5000 })).jsonValue()
  check(
    spawnStart.x === 40 && spawnMoved.x > 40 && spawnMoved.frames > 5 && spawnRestart.frames < spawnMoved.frames && spawnRestart.x === 40,
    'a restart is a real new run at the link’s spawn',
    JSON.stringify({ spawnStart, spawnMoved, spawnRestart }),
  )
  // RETRY on the results screen is a real new run at the link's spawn too.
  const retryBefore = await spawnPage.evaluate(() => {
    const api = window.__echoSkyRun
    api.openScreen('results')
    for (let i = 0; i < 4; i++) api.step({ right: true })
    return { x: api.state().x, frames: api.state().frames }
  })
  await spawnPage.keyboard.press('Space') // RETRY is the first row
  const spawnRetry = await (await spawnPage.waitForFunction((before) => {
    const screen = window.__echoSkyRun.screen()
    const { x, frames } = window.__echoSkyRun.state()
    return screen === 'level' && x === 40 && frames < before ? { screen, x, frames } : false
  }, retryBefore.frames, { timeout: 5000 })).jsonValue()
  check(
    retryBefore.frames > 0 && retryBefore.x > 40 && spawnRetry.screen === 'level' && spawnRetry.frames < retryBefore.frames && spawnRetry.x === 40,
    'RETRY is a real new run at the link’s spawn',
    JSON.stringify({ retryBefore, spawnRetry }),
  )
  await spawnPage.close()

  // A frozen spawn link at the flag: RETRY keeps both the link's spot and its freeze.
  const frozenPage = await browser.newPage({ viewport: { width: 960, height: 540 } })
  await frozenPage.goto(`${URL}?level=1-1&x=48&y=208&freeze=1`, { waitUntil: 'load' })
  await frozenPage.waitForFunction(() => Boolean(window.__echoSkyRun) && window.__echoSkyRun.screen() === 'level', null, { timeout: 15000 })
  const frozenStart = await frozenPage.evaluate(() => ({ x: window.__echoSkyRun.state().x, frozen: window.__echoSkyRun.frozen() }))
  await frozenPage.evaluate(() => {
    const api = window.__echoSkyRun
    api.step({}) // at the flag: reaches the goal and the frame loop shows the results
  })
  await frozenPage.waitForFunction(() => window.__echoSkyRun.screen() === 'results', null, { timeout: 5000 })
  const frozenRetryBefore = await frozenPage.evaluate(() => {
    const api = window.__echoSkyRun
    for (let i = 0; i < 4; i++) api.step({ right: true })
    return { x: api.state().x, frames: api.state().frames }
  })
  await frozenPage.keyboard.press('Space') // RETRY is the first row
  await frozenPage.waitForFunction(() => window.__echoSkyRun.state().frames === 0, null, { timeout: 5000 })
  const frozenRetry = await frozenPage.evaluate(() => ({ screen: window.__echoSkyRun.screen(), x: window.__echoSkyRun.state().x, frozen: window.__echoSkyRun.frozen() }))
  check(
    frozenStart.x === 48 &&
      frozenStart.frozen &&
      frozenRetryBefore.frames > 0 &&
      frozenRetry.screen === 'level' &&
      frozenRetry.x === 48 &&
      frozenRetry.frozen,
    'a frozen spawn link keeps its spot and freeze on RETRY, a real new run',
    JSON.stringify({ frozenStart, frozenRetryBefore, frozenRetry }),
  )
  // A tile start uses the level's normal spawn and is not frozen. It goes through the real menu:
  // pause, QUIT, then the selected tile.
  await frozenPage.keyboard.press('KeyP') // pause
  await waitForScreen(frozenPage, 'pause')
  for (let i = 0; i < 3; i++) await frozenPage.keyboard.press('ArrowDown') // QUIT
  await frozenPage.keyboard.press('Space')
  await waitForScreen(frozenPage, 'tiles')
  const frozenTileRow = await frozenPage.evaluate(() => {
    const menu = window.__echoSkyRun.menu()
    return menu?.items?.[menu.index] ?? null
  })
  await frozenPage.keyboard.press('Space')
  await waitForScreen(frozenPage, 'level')
  const frozenTileStart = await frozenPage.evaluate(() => ({
    screen: window.__echoSkyRun.screen(),
    x: window.__echoSkyRun.state().x,
    spawnX: window.__echoSkyRun.spawnX(),
    frozen: window.__echoSkyRun.frozen(),
  }))
  check(
    frozenTileRow === '1-1' &&
      frozenTileStart.screen === 'level' &&
      frozenTileStart.x === frozenTileStart.spawnX &&
      frozenTileStart.spawnX !== 48 &&
      !frozenTileStart.frozen,
    'a tile start after a frozen spawn link uses the level’s normal spawn and is not frozen',
    JSON.stringify({ frozenTileRow, ...frozenTileStart }),
  )
  await frozenPage.close()

  // A ghost-only link opens the picker: the first start keeps the ghosts, the start after clears them.
  const ghostOnlyPage = await browser.newPage({ viewport: { width: 960, height: 540 } })
  await ghostOnlyPage.goto(`${URL}?ghosts=gold`, { waitUntil: 'load' })
  await ghostOnlyPage.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
  const ghostPicker = await ghostOnlyPage.evaluate(() => window.__echoSkyRun.screen())
  await ghostOnlyPage.keyboard.press('Space') // start the selected tile (1-1)
  await ghostOnlyPage.waitForFunction(() => window.__echoSkyRun.screen() === 'level', null, { timeout: 5000 })
  await ghostOnlyPage.waitForTimeout(150)
  const ghostFirst = await ghostOnlyPage.evaluate(() => ({ level: window.__echoSkyRun.debug().fields.level, ghosts: window.__echoSkyRun.ghosts().map((ghost) => ghost.label) }))
  await ghostOnlyPage.evaluate(() => window.__echoSkyRun.openScreen('tiles'))
  await waitForScreen(ghostOnlyPage, 'tiles')
  await ghostOnlyPage.keyboard.press('Space')
  await waitForScreen(ghostOnlyPage, 'level')
  await ghostOnlyPage.waitForTimeout(150)
  const ghostSecond = await ghostOnlyPage.evaluate(() => window.__echoSkyRun.ghosts().map((ghost) => ghost.label))
  check(
    ghostPicker === 'tiles' && ghostFirst.level === '1-1' && ghostFirst.ghosts.includes('GOLD') && !ghostSecond.includes('GOLD'),
    'a ghost-only link opens the picker: its first start keeps the ghosts, the next start clears them',
    JSON.stringify({ ghostPicker, ghostFirst, ghostSecond }),
  )
  await ghostOnlyPage.close()

  // Autopilot and the boss phase belong to the linked run: a tile start plays by the keys and at phase 1.
  const autopilotPage = await browser.newPage({ viewport: { width: 960, height: 540 } })
  await autopilotPage.goto(`${URL}?level=1-1&autopilot=1`, { waitUntil: 'load' })
  await autopilotPage.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
  await autopilotPage.waitForTimeout(300)
  const autopilotRun = await autopilotPage.evaluate(() => ({ x: window.__echoSkyRun.state().x, spawnX: window.__echoSkyRun.spawnX() }))
  await autopilotPage.evaluate(() => window.__echoSkyRun.openScreen('tiles'))
  await waitForScreen(autopilotPage, 'tiles')
  await autopilotPage.keyboard.press('Space')
  await waitForScreen(autopilotPage, 'level')
  await autopilotPage.waitForTimeout(250)
  const autopilotTile = await autopilotPage.evaluate(() => ({ x: window.__echoSkyRun.state().x, spawnX: window.__echoSkyRun.spawnX() }))
  check(
    autopilotRun.x > autopilotRun.spawnX && autopilotTile.x === autopilotTile.spawnX,
    'autopilot plays the linked run and a tile start plays by the keys',
    JSON.stringify({ autopilotRun, autopilotTile }),
  )
  await autopilotPage.close()

  const phasePage = await browser.newPage({ viewport: { width: 960, height: 540 } })
  await phasePage.addInitScript(() => localStorage.setItem('echo-sky-run.v1', JSON.stringify({ unlockedLevels: ['1-1', '1-B'] })))
  await phasePage.goto(`${URL}?level=1-B&phase=2`, { waitUntil: 'load' })
  await phasePage.waitForFunction(() => Boolean(window.__echoSkyRun) && window.__echoSkyRun.screen() === 'level', null, { timeout: 15000 })
  const phaseLinked = await phasePage.evaluate(() => window.__echoSkyRun.boss()?.phase ?? null)
  await phasePage.evaluate(() => window.__echoSkyRun.openScreen('tiles'))
  await waitForScreen(phasePage, 'tiles')
  // Select the 1-B tile explicitly: api.openScreen('tiles') starts the selection at index 0.
  const phaseTarget = await phasePage.evaluate(() => window.__echoSkyRun.menu().items.indexOf('1-B'))
  for (let i = 0; i < 20; i++) {
    const cur = await phasePage.evaluate(() => window.__echoSkyRun.menu().index)
    if (cur === phaseTarget) break
    await phasePage.keyboard.press(cur < phaseTarget ? 'ArrowRight' : 'ArrowLeft')
  }
  await phasePage.keyboard.press('Space')
  await waitForScreen(phasePage, 'level')
  const phaseTile = await phasePage.evaluate(() => ({ level: window.__echoSkyRun.debug().fields.level, phase: window.__echoSkyRun.boss()?.phase ?? null }))
  check(
    phaseLinked === 1 && phaseTile.level === '1-B' && phaseTile.phase === 0,
    'the boss phase belongs to the linked run: a tile start begins at phase 1',
    JSON.stringify({ phaseLinked, phaseTile }),
  )
  // That tile start is a normal run of 1-B, not practice: after a restart (R) the won fight is saved
  // — the 1-B best time, 2-1 opened and the Baron down — and the ending carries no practice line.
  await phasePage.keyboard.press('r')
  await phasePage.waitForFunction(() => window.__echoSkyRun.state().frames < 5, null, { timeout: 5000 })
  const phaseRestart = await phasePage.evaluate(() => ({ phase: window.__echoSkyRun.boss()?.phase ?? null }))
  const phaseWin = await phasePage.evaluate(() => {
    const api = window.__echoSkyRun
    api.hideControls()
    return api.winBoss()
  })
  await phasePage.keyboard.press('Space')
  const phaseEnding = await waitForScreen(phasePage, 'ending', 60000)
  await phasePage.waitForTimeout(200)
  const phaseSaved = await phasePage.evaluate(() => ({
    lines: window.__echoSkyRun.overlayLines(),
    save: JSON.parse(localStorage.getItem('echo-sky-run.v1') ?? 'null'),
  }))
  check(
    phaseRestart.phase === 0 &&
      phaseWin &&
      phaseEnding &&
      !phaseSaved.lines.includes('PRACTICE START - NOT SAVED') &&
      typeof phaseSaved.save?.bestTimes?.[timesKey('1-B')] === 'number' &&
      phaseSaved.save?.unlockedLevels?.includes('2-1') === true &&
      phaseSaved.save?.baronDefeated === true,
    'a normal win of 1-B after a ?phase=2 link’s tile start and a restart is saved',
    JSON.stringify({ phaseRestart, phaseWin, phaseEnding, lines: phaseSaved.lines, bestTimes: phaseSaved.save?.bestTimes, unlocked: phaseSaved.save?.unlockedLevels }),
  )
  await phasePage.close()

  // A ?phase=2 link's tile start is a normal run on 4-B too: the won fight is saved, and so is the
  // one after the results screen's RETRY (no practice line on either results screen).
  const phase4bPage = await browser.newPage({ viewport: { width: 960, height: 540 } })
  await phase4bPage.addInitScript(() =>
    localStorage.setItem('echo-sky-run.v1', JSON.stringify({ unlockedLevels: ['1-1', '4-1', '4-B'] })),
  )
  await phase4bPage.goto(`${URL}?level=4-B&phase=2`, { waitUntil: 'load' })
  await phase4bPage.waitForFunction(() => Boolean(window.__echoSkyRun) && window.__echoSkyRun.screen() === 'level', null, { timeout: 15000 })
  await phase4bPage.evaluate(() => window.__echoSkyRun.openScreen('tiles'))
  await waitForScreen(phase4bPage, 'tiles')
  const phase4bTarget = await phase4bPage.evaluate(() => window.__echoSkyRun.menu().items.indexOf('4-B'))
  for (let i = 0; i < 30; i++) {
    const cur = await phase4bPage.evaluate(() => window.__echoSkyRun.menu().index)
    if (cur === phase4bTarget) break
    await phase4bPage.keyboard.press(cur < phase4bTarget ? 'ArrowRight' : 'ArrowLeft')
  }
  await phase4bPage.keyboard.press('Space')
  await waitForScreen(phase4bPage, 'level')
  const phase4bStart = await phase4bPage.evaluate(() => ({ level: window.__echoSkyRun.debug().fields.level, phase: window.__echoSkyRun.boss()?.phase ?? null }))
  const phase4bWin1 = await phase4bPage.evaluate(() => {
    const api = window.__echoSkyRun
    api.hideControls()
    return api.winBoss()
  })
  await phase4bPage.keyboard.press('Space')
  const phase4bResults1 = await waitForScreen(phase4bPage, 'results', 60000)
  await phase4bPage.waitForTimeout(250)
  const phase4bAfter1 = await phase4bPage.evaluate(() => ({
    lines: window.__echoSkyRun.overlayLines(),
    items: window.__echoSkyRun.menu()?.items ?? [],
    save: JSON.parse(localStorage.getItem('echo-sky-run.v1') ?? 'null'),
  }))
  for (let i = 0; i < phase4bAfter1.items.indexOf('RETRY'); i++) await phase4bPage.keyboard.press('ArrowDown')
  await phase4bPage.keyboard.press('Space')
  await waitForScreen(phase4bPage, 'level')
  const phase4bRetry = await phase4bPage.evaluate(() => ({ level: window.__echoSkyRun.debug().fields.level, frames: window.__echoSkyRun.state().frames }))
  const phase4bWin2 = await phase4bPage.evaluate(() => {
    const api = window.__echoSkyRun
    api.hideControls()
    return api.winBoss()
  })
  await phase4bPage.keyboard.press('Space')
  const phase4bResults2 = await waitForScreen(phase4bPage, 'results', 60000)
  await phase4bPage.waitForTimeout(250)
  const phase4bAfter2 = await phase4bPage.evaluate(() => ({
    lines: window.__echoSkyRun.overlayLines(),
    save: JSON.parse(localStorage.getItem('echo-sky-run.v1') ?? 'null'),
  }))
  check(
    phase4bStart.level === '4-B' &&
      phase4bStart.phase === 0 &&
      phase4bWin1 &&
      phase4bResults1 &&
      !phase4bAfter1.lines.includes('PRACTICE START - NOT SAVED') &&
      typeof phase4bAfter1.save?.bestTimes?.[timesKey('4-B')] === 'number' &&
      phase4bAfter1.save?.unlockedLevels?.includes('5-1') === true &&
      phase4bRetry.level === '4-B' &&
      phase4bWin2 &&
      phase4bResults2 &&
      !phase4bAfter2.lines.includes('PRACTICE START - NOT SAVED') &&
      typeof phase4bAfter2.save?.bestTimes?.[timesKey('4-B')] === 'number' &&
      phase4bAfter2.save?.unlockedLevels?.includes('5-1') === true,
    'a normal win of 4-B after a ?phase=2 link’s tile start is saved, also after RETRY',
    JSON.stringify({
      phase4bStart,
      phase4bWin1,
      phase4bResults1,
      lines1: phase4bAfter1.lines,
      best1: phase4bAfter1.save?.bestTimes,
      unlocked1: phase4bAfter1.save?.unlockedLevels,
      phase4bRetry,
      phase4bWin2,
      phase4bResults2,
      lines2: phase4bAfter2.lines,
      best2: phase4bAfter2.save?.bestTimes,
      unlocked2: phase4bAfter2.save?.unlockedLevels,
    }),
  )
  await phase4bPage.close()

  const rivalPage = await browser.newPage({ viewport: { width: 960, height: 540 } })
  await rivalPage.addInitScript(
    (raw) => localStorage.setItem('echo-sky-run.v1', raw),
    JSON.stringify({ ...stored, unlockedLevels: ['1-1', '1-2'] }),
  )
  await rivalPage.goto(shareUrl, { waitUntil: 'load' })
  await rivalPage.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
  await rivalPage.waitForTimeout(200)
  const rivalBefore = await rivalPage.evaluate(() => window.__echoSkyRun.ghosts().map((ghost) => ghost.label))
  await rivalPage.evaluate(() => window.__echoSkyRun.openScreen('tiles'))
  await waitForScreen(rivalPage, 'tiles')
  const rivalSelected = await rivalPage.evaluate(() => {
    const menu = window.__echoSkyRun.menu()
    return menu?.items?.[menu.index] ?? null
  })
  if (rivalSelected === '1-1') await rivalPage.keyboard.press('ArrowRight')
  await rivalPage.keyboard.press('Space')
  await waitForScreen(rivalPage, 'level')
  await rivalPage.waitForTimeout(150)
  const rivalAfter = await rivalPage.evaluate(() => ({
    level: window.__echoSkyRun.debug().fields.level,
    ghosts: window.__echoSkyRun.ghosts().map((ghost) => ghost.label),
  }))
  check(
    rivalBefore.includes('RIVAL') && rivalAfter.level === '1-2' && !rivalAfter.ghosts.includes('RIVAL'),
    'a challenge link’s RIVAL ghost does not follow a start on another tile',
    JSON.stringify({ rivalBefore, selected: rivalSelected, ...rivalAfter }),
  )
  await rivalPage.close()

  // A challenge link for a level other than 1-1: its RIVAL belongs to the challenge's own level and
  // is shown there and only there — the player's stored BEST run does not replace it, also after RETRY.
  const share21Page = await browser.newPage({ viewport: { width: 960, height: 540 } })
  await share21Page.goto(`${URL}?level=2-1`, { waitUntil: 'load' })
  await share21Page.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
  const run21Share = await share21Page.evaluate(() => {
    const game = window.__echoSkyRun
    game.reset()
    const inputs = game.routeInputs()
    for (let i = 0; i < inputs.length; i++) {
      const next = game.step(inputs[i])
      if (next.goalReached) return { won: true, frames: next.frames }
      if (next.deaths > 0) return { won: false, died: true }
    }
    return { won: false }
  })
  await share21Page.waitForFunction(() => window.__echoSkyRun.screen() === 'results', null, { timeout: 10000 }).catch(() => {})
  await storedSaveWhen(share21Page, (save, key) => typeof save.bestTimes?.[key] === 'number', timesKey('2-1'))
  await share21Page.keyboard.press('ArrowDown') // RETRY
  await share21Page.keyboard.press('ArrowDown') // SHARE
  await share21Page.keyboard.press('Space')
  const share21Url = await share21Page.evaluate(() => window.__echoSkyRun.shareUrl())
  const share21Save = await share21Page.evaluate(() => JSON.parse(localStorage.getItem('echo-sky-run.v1') ?? 'null'))
  await share21Page.close()
  const share21Challenge = decodeURIComponent(String(share21Url).split('challenge=')[1] ?? '')
  const share21Inputs = share21Challenge.split('~')[2] ?? ''
  const share21Key = timesKey('2-1')
  const share21Seed = { ...share21Save, bestRuns: { ...(share21Save?.bestRuns ?? {}), [share21Key]: share21Inputs } }
  const rival21 = await browser.newPage({ viewport: { width: 960, height: 540 } })
  await rival21.addInitScript((raw) => localStorage.setItem('echo-sky-run.v1', raw), JSON.stringify(share21Seed))
  await rival21.goto(String(share21Url), { waitUntil: 'load' })
  await rival21.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
  await rival21.waitForTimeout(200)
  const rival21Before = await rival21.evaluate(() => ({
    level: window.__echoSkyRun.debug().fields.level,
    ghosts: window.__echoSkyRun.ghosts().map((ghost) => ghost.label),
  }))
  const rival21Clear = await rival21.evaluate(() => {
    const game = window.__echoSkyRun
    game.reset()
    const route = game.routeInputs()
    for (let i = 0; i < route.length; i++) {
      const next = game.step(route[i])
      if (next.goalReached) return { won: true }
      if (next.deaths > 0) return { won: false, died: true }
    }
    return { won: false }
  })
  await rival21.waitForFunction(() => window.__echoSkyRun.screen() === 'results', null, { timeout: 10000 }).catch(() => {})
  await rival21.waitForTimeout(150)
  const rival21Items = await rival21.evaluate(() => window.__echoSkyRun.menu()?.items ?? [])
  for (let i = 0; i < rival21Items.indexOf('RETRY'); i++) await rival21.keyboard.press('ArrowDown')
  await rival21.keyboard.press('Space')
  await waitForScreen(rival21, 'level')
  await rival21.waitForTimeout(150)
  const rival21After = await rival21.evaluate(() => ({
    level: window.__echoSkyRun.debug().fields.level,
    ghosts: window.__echoSkyRun.ghosts().map((ghost) => ghost.label),
  }))
  check(
    run21Share.won &&
      share21Challenge.startsWith('2-1~') &&
      rival21Before.level === '2-1' &&
      JSON.stringify(rival21Before.ghosts) === JSON.stringify(['RIVAL']) &&
      rival21Clear.won &&
      JSON.stringify(rival21After.ghosts) === JSON.stringify(['RIVAL']),
    'a challenge link for 2-1 shows RIVAL and only RIVAL, also after RETRY',
    JSON.stringify({ share21Challenge: share21Challenge.slice(0, 20), rival21Before, rival21Items, rival21After }),
  )
  await rival21.close()

  // The links it refuses, through the page's own start: a whole run from the retired 1-1 does not fit the level
  // as it is now, a link that lost inputs is broken and says so. Neither puts a ghost in the level.
  for (const [name, payload, want] of [
    ['a run from an older 1-1', '1-1~431~323xf,1xv,107xf', 'THIS CHALLENGE DOES NOT FIT THE LEVEL AS IT IS NOW'],
    ['a link that lost inputs', '1-1~431~323xf', 'CHALLENGE REJECTED: the inputs end on frame 323, the link claims 431'],
    ['a link with malformed inputs', '1-1~431~12zz!', 'CHALLENGE REJECTED: inputs are malformed'],
  ]) {
    const refusedPage = await browser.newPage({ viewport: { width: 960, height: 540 } })
    await refusedPage.goto(`${URL}?${new URLSearchParams({ challenge: payload })}`, { waitUntil: 'load' })
    await refusedPage.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
    const refused = await refusedPage.evaluate(() => ({
      text: document.querySelector('#echo-toast')?.textContent ?? null,
      ghosts: window.__echoSkyRun.ghosts().map((ghost) => ghost.label),
    }))
    check(refused.text === want && refused.ghosts.length === 0, `${name} is refused in the page's own words`, JSON.stringify(refused))
    await refusedPage.close()
  }

  // Return the results selection to RETRY (it was moved down to SHARE) for the RETRY check below.
  await page.keyboard.press('ArrowUp')

  // RETRY starts a fresh run: the timer goes back to its start, not the run it just finished, and
  // the stored best run is drawn as the BEST ghost at the frame the replayed run stood on.
  await page.keyboard.press('Space')
  const retried = await page.evaluate(() => {
    const api = window.__echoSkyRun
    const screen = api.screen()
    api.pause()
    return { screen, frames: api.state().frames, ghosts: api.ghosts() }
  })
  check(
    retried.screen === 'level' && retried.frames < 30,
    'RETRY starts a fresh run with the timer back at its start',
    JSON.stringify({ retried, finishedFrames: results.frames }),
  )
  await page.waitForFunction(
    () => window.__echoSkyRun.ghosts().some((ghost) => ghost.label === 'BEST'),
    null,
    { timeout: 5000 },
  )
  const spawnExpected = (() => {
    if (storedBestInputs === null) return null
    const sim = createSim(parseLevel(LEVEL_1_1_ROWS), undefined, profileRules(LEVEL_META))
    return { x: sim.player.x, y: sim.player.y }
  })()

  // Advance the retry through the test seam to a tick where the stored run has moved well past the
  // spawn, so a ghost that never moves cannot pass. Empty inputs keep Pip at the spawn.
  const retryGhost = await page.evaluate(() => {
    const api = window.__echoSkyRun
    for (let i = 0; i < 300; i++) api.step({})
    return { frames: api.state().frames, ghosts: api.ghosts() }
  })
  const ghostTicks = Math.min(Math.max(retryGhost.frames, 0), storedBestInputs?.length ?? 0)
  const ghostExpected = (() => {
    if (storedBestInputs === null) return null
    const sim = createSim(parseLevel(LEVEL_1_1_ROWS), undefined, profileRules(LEVEL_META))
    for (let i = 0; i < ghostTicks; i++) stepSim(sim, storedBestInputs[i])
    return { x: sim.player.x, y: sim.player.y }
  })()
  const bestGhost = retryGhost.ghosts.find((ghost) => ghost.label === 'BEST')
  check(
    bestGhost !== undefined && bestGhost.frames === run.frames && bestGhost.x !== null && bestGhost.y !== null,
    'RETRY draws the stored best run as a BEST ghost',
    JSON.stringify({ ghosts: retryGhost.ghosts, frames: run.frames }),
  )
  check(
    ghostExpected !== null &&
      spawnExpected !== null &&
      (ghostExpected.x !== spawnExpected.x || ghostExpected.y !== spawnExpected.y) &&
      bestGhost !== undefined &&
      bestGhost.x === ghostExpected.x &&
      bestGhost.y === ghostExpected.y,
    "the BEST ghost moves to the replayed run's position at frame 300 on the retry",
    JSON.stringify({ ghost: bestGhost, expected: ghostExpected, spawn: spawnExpected, frames: retryGhost.frames }),
  )

  // A restart puts the ghost back at frame 0 with Pip: the stored run's first frame.
  const restarted = await page.evaluate(() => {
    const api = window.__echoSkyRun
    api.reset()
    api.pause()
    return { frames: api.state().frames, ghosts: api.ghosts() }
  })
  const restartedGhost = restarted.ghosts.find((ghost) => ghost.label === 'BEST')
  check(
    restarted.frames === 0 &&
      restartedGhost !== undefined &&
      spawnExpected !== null &&
      restartedGhost.x === spawnExpected.x &&
      restartedGhost.y === spawnExpected.y,
    'a restart puts the BEST ghost back at the start with Pip',
    JSON.stringify({ restarted, expected: spawnExpected }),
  )

  // A reload keeps the stored best run as the BEST ghost on a plain page.
  const bestPage = await browser.newPage({ viewport: { width: 960, height: 540 } })
  const bestErrors = []
  bestPage.on('console', (msg) => {
    if (msg.type() === 'error') bestErrors.push(msg.text())
  })
  bestPage.on('pageerror', (err) => bestErrors.push(String(err)))
  await bestPage.addInitScript((raw) => localStorage.setItem('echo-sky-run.v1', raw), JSON.stringify(stored))
  await bestPage.goto(`${URL}?level=1-1`, { waitUntil: 'load' })
  await bestPage.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
  await bestPage.waitForFunction(
    () => window.__echoSkyRun.ghosts().some((ghost) => ghost.label === 'BEST'),
    null,
    { timeout: 5000 },
  )
  const reloaded = await bestPage.evaluate(() => window.__echoSkyRun.ghosts())
  check(
    reloaded.length === 1 && reloaded[0].label === 'BEST' && reloaded[0].frames === run.frames,
    'a reload keeps the stored best run as the BEST ghost',
    JSON.stringify(reloaded),
  )
  await bestPage.close()
  check(bestErrors.length === 0, 'the best-run ghost page loads with no console errors', bestErrors.slice(0, 3).join(' | '))

  // A page that asks for its own ghosts shows only those: ?ghosts=gold keeps BEST off.
  const ghostsPage = await browser.newPage({ viewport: { width: 960, height: 540 } })
  await ghostsPage.addInitScript((raw) => localStorage.setItem('echo-sky-run.v1', raw), JSON.stringify(stored))
  await ghostsPage.goto(`${URL}?level=1-1&ghosts=gold`, { waitUntil: 'load' })
  await ghostsPage.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
  // Give any asynchronous BEST validation a chance to land before checking the page has no BEST.
  await ghostsPage.waitForTimeout(200)
  const medalOnly = await ghostsPage.evaluate(() => window.__echoSkyRun.ghosts())
  check(
    medalOnly.length === 1 && medalOnly[0].label === 'GOLD' && !medalOnly.some((ghost) => ghost.label === 'BEST'),
    '?ghosts=gold draws only the medal ghost, not BEST',
    JSON.stringify(medalOnly),
  )
  await ghostsPage.goto(`${URL}?level=1-1&ghost=1`, { waitUntil: 'load' })
  await ghostsPage.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
  await ghostsPage.waitForFunction(
    () => {
      const ghosts = window.__echoSkyRun.ghosts()
      return ghosts.some((ghost) => ghost.label === 'AUTHOR') && ghosts.some((ghost) => ghost.label === 'BEST')
    },
    null,
    { timeout: 5000 },
  )
  const legacyGhosts = await ghostsPage.evaluate(() => window.__echoSkyRun.ghosts())
  check(
    legacyGhosts.some((ghost) => ghost.label === 'AUTHOR') &&
      legacyGhosts.some((ghost) => ghost.label === 'BEST'),
    '?ghost=1 keeps the AUTHOR ghost and adds BEST',
    JSON.stringify(legacyGhosts),
  )
  await ghostsPage.close()

  // A practice start (a debug spawn) gives no time, medal or progress in any level: the save stays as
  // it was, the results show the practice line and no medal line, and no section best is written.
  const debugPage = await browser.newPage({ viewport: { width: 960, height: 540 } })
  await debugPage.addInitScript(() => localStorage.setItem('echo-sky-run.v1', JSON.stringify({ unlockedLevels: ['1-1'] })))
  await debugPage.goto(`${URL}?level=1-1&x=48&y=208`, { waitUntil: 'load' })
  await debugPage.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
  const debugClear = await debugPage.evaluate(() => {
    const api = window.__echoSkyRun
    api.reset()
    const state = api.step({})
    return { goal: state.goalReached, frames: state.frames }
  })
  await debugPage.waitForFunction(() => window.__echoSkyRun.screen() === 'results', null, { timeout: 5000 })
  await debugPage.waitForFunction(() => window.__echoSkyRun.overlayLines().includes('PRACTICE START - NOT SAVED'), null, { timeout: 5000 })
  const debugResult = await debugPage.evaluate(() => ({
    lines: window.__echoSkyRun.overlayLines(),
    medal: window.__echoSkyRun.results()?.medal ?? null,
    save: JSON.parse(localStorage.getItem('echo-sky-run.v1') ?? 'null'),
  }))
  check(
    debugClear.goal &&
      debugResult.lines.includes('PRACTICE START - NOT SAVED') &&
      !debugResult.lines.some((line) => line.startsWith('MEDAL')) &&
      debugResult.medal === null &&
      Object.keys(debugResult.save?.bestTimes ?? {}).length === 0 &&
      debugResult.save?.bestRuns === undefined &&
      JSON.stringify(debugResult.save?.unlockedLevels) === JSON.stringify(['1-1']),
    'a practice start in 1-1 records no time, medal or progress and says so on the results',
    JSON.stringify({ debugClear, ...debugResult }),
  )
  await debugPage.close()

  // The same rule in another level: a debug spawn beside 1-2's flag clears it, and the save holds no
  // 1-2 time, no 1-3 unlock and no best run — the results carry the practice line instead of a medal.
  const practice12Page = await browser.newPage({ viewport: { width: 960, height: 540 } })
  await practice12Page.addInitScript(() =>
    localStorage.setItem('echo-sky-run.v1', JSON.stringify({ unlockedLevels: ['1-1', '1-2'] })),
  )
  await practice12Page.goto(`${URL}?level=1-2&x=416&y=258`, { waitUntil: 'load' })
  await practice12Page.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
  const practice12Clear = await practice12Page.evaluate(() => {
    const api = window.__echoSkyRun
    api.reset()
    for (let i = 0; i < 90; i++) {
      const next = api.step({ right: true })
      if (next.goalReached) return { won: true, frames: next.frames }
      if (next.deaths > 0) return { won: false, died: true }
    }
    return { won: false }
  })
  await practice12Page.waitForFunction(() => window.__echoSkyRun.screen() === 'results', null, { timeout: 5000 })
  await practice12Page.waitForFunction(() => window.__echoSkyRun.overlayLines().includes('PRACTICE START - NOT SAVED'), null, { timeout: 5000 })
  const practice12Result = await practice12Page.evaluate(() => ({
    lines: window.__echoSkyRun.overlayLines(),
    medal: window.__echoSkyRun.results()?.medal ?? null,
    save: JSON.parse(localStorage.getItem('echo-sky-run.v1') ?? 'null'),
  }))
  check(
    practice12Clear.won &&
      practice12Result.lines.includes('PRACTICE START - NOT SAVED') &&
      !practice12Result.lines.some((line) => line.startsWith('MEDAL')) &&
      practice12Result.medal === null &&
      Object.keys(practice12Result.save?.bestTimes ?? {}).length === 0 &&
      practice12Result.save?.bestRuns === undefined &&
      JSON.stringify(practice12Result.save?.unlockedLevels) === JSON.stringify(['1-1', '1-2']),
    'a practice start in 1-2 records no time, medal or progress either',
    JSON.stringify({ practice12Clear, ...practice12Result }),
  )
  await practice12Page.close()

  // SKIP LEVEL in a practice run saves nothing either: no skip, no unlock of the successor.
  const practiceSkipPage = await browser.newPage({ viewport: { width: 960, height: 540 } })
  await practiceSkipPage.addInitScript(() => {
    localStorage.setItem('echo-sky-run.v1', JSON.stringify({ unlockedLevels: ['1-1', '1-2'] }))
    localStorage.setItem('echo-sky-run.settings.v1', JSON.stringify({ assists: { skip: true } }))
  })
  await practiceSkipPage.goto(`${URL}?level=1-2&x=416&y=258`, { waitUntil: 'load' })
  await practiceSkipPage.waitForFunction(() => Boolean(window.__echoSkyRun) && window.__echoSkyRun.screen() === 'level', null, { timeout: 15000 })
  await practiceSkipPage.keyboard.press('KeyP')
  await waitForScreen(practiceSkipPage, 'pause')
  const practiceSkipItems = await practiceSkipPage.evaluate(() => window.__echoSkyRun.menu()?.items ?? [])
  await practiceSkipPage.keyboard.press('Space') // SKIP LEVEL leads the pause menu while the assist is on
  await waitForScreen(practiceSkipPage, 'tiles')
  await practiceSkipPage.waitForTimeout(150)
  const practiceSkip = await practiceSkipPage.evaluate(() => ({
    screen: window.__echoSkyRun.screen(),
    save: JSON.parse(localStorage.getItem('echo-sky-run.v1') ?? 'null'),
  }))
  check(
    practiceSkipItems[0] === 'SKIP LEVEL' &&
      practiceSkip.screen === 'tiles' &&
      (practiceSkip.save?.skipped ?? []).length === 0 &&
      JSON.stringify(practiceSkip.save?.unlockedLevels) === JSON.stringify(['1-1', '1-2']),
    'SKIP LEVEL in a practice run saves nothing',
    JSON.stringify({ practiceSkipItems, ...practiceSkip }),
  )
  await practiceSkipPage.close()

  // A fixture link is a practice start, and the tile start after it is a normal run: the fixture
  // scene is gone and the cleared 1-1 records its time, medal and unlock.
  const fixturePage = await browser.newPage({ viewport: { width: 960, height: 540 } })
  await fixturePage.goto(`${URL}?fixture=world1-new`, { waitUntil: 'load' })
  await fixturePage.waitForFunction(() => Boolean(window.__echoSkyRun) && window.__echoSkyRun.screen() === 'level', null, { timeout: 15000 })
  const fixtureLinked = await fixturePage.evaluate(() => window.__echoSkyRun.elements().filter((e) => e.name === 'spike-beetle-walk').length)
  await fixturePage.evaluate(() => window.__echoSkyRun.openScreen('tiles'))
  await waitForScreen(fixturePage, 'tiles')
  await fixturePage.keyboard.press('Space')
  await waitForScreen(fixturePage, 'level')
  const fixtureStart = await fixturePage.evaluate(() => ({
    level: window.__echoSkyRun.debug().fields.level,
    fixtures: window.__echoSkyRun.elements().filter((e) => e.name === 'spike-beetle-walk').length,
  }))
  const fixtureWon = await fixturePage.evaluate(() => {
    const api = window.__echoSkyRun
    api.reset()
    const inputs = api.routeInputs()
    for (let i = 0; i < inputs.length; i++) {
      const next = api.step(inputs[i])
      if (next.goalReached) return true
      if (next.deaths > 0) return false
    }
    return false
  })
  await fixturePage.waitForFunction(() => window.__echoSkyRun.screen() === 'results', null, { timeout: 5000 }).catch(() => {})
  await storedSaveWhen(fixturePage, (save, key) => typeof save.bestTimes?.[key] === 'number', timesKey('1-1'))
  const fixtureSaved = await fixturePage.evaluate(() => ({
    screen: window.__echoSkyRun.screen(),
    lines: window.__echoSkyRun.overlayLines(),
    save: JSON.parse(localStorage.getItem('echo-sky-run.v1') ?? 'null'),
  }))
  check(
    fixtureLinked === 1 &&
      fixtureStart.level === '1-1' &&
      fixtureStart.fixtures === 0 &&
      fixtureWon &&
      fixtureSaved.screen === 'results' &&
      !fixtureSaved.lines.includes('PRACTICE START - NOT SAVED') &&
      fixtureSaved.lines.some((line) => line.startsWith('MEDAL')) &&
      typeof fixtureSaved.save?.bestTimes?.[timesKey('1-1')] === 'number' &&
      fixtureSaved.save?.unlockedLevels?.includes('1-2') === true,
    'the tile start after a fixture link is a normal run: no fixture, time, medal and unlock saved',
    JSON.stringify({ fixtureLinked, fixtureStart, fixtureWon, lines: fixtureSaved.lines, bestTimes: fixtureSaved.save?.bestTimes, unlocked: fixtureSaved.save?.unlockedLevels }),
  )
  await fixturePage.close()

  // MENU returns to the tile view, from the results. CONTINUE → RETRY → SHARE → MENU is three rows down.
  await page.evaluate(() => window.__echoSkyRun.openScreen('results'))
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Space')
  const atTitle = await page.evaluate(() => ({
    screen: window.__echoSkyRun.screen(),
    menu: window.__echoSkyRun.menu(),
  }))
  check(
    atTitle.screen === 'tiles' && atTitle.menu?.items?.[0] === '1-1',
    'MENU returns to the tile view',
    JSON.stringify(atTitle),
  )

  // ---- the results screen: the medal and the per-section time lost -------------------------
  // Two clears, one on each side of a threshold, driven through the same seam the level run above
  // used. A fresh save isolates the deltas: the first clear writes the section bests and the second
  // compares against them. The medal line must match the thresholds the game itself exposes, so the
  // check cannot pass on a hardcoded table that has drifted from the module.
  await page.evaluate(() => localStorage.removeItem('echo-sky-run.v1'))
  await page.goto(`${URL}?level=1-1`, { waitUntil: 'load' })
  await page.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })

  const thresholds = await page.evaluate(() => window.__echoSkyRun.medalTimes())
  const medalFor = (frames) => {
    if (!thresholds) return null
    if (frames <= thresholds.author) return 'AUTHOR'
    if (frames <= thresholds.gold) return 'GOLD'
    if (frames <= thresholds.silver) return 'SILVER'
    if (frames <= thresholds.bronze) return 'BRONZE'
    return null
  }

  const storedBestRunFrames = async () => {
    const raw = await page.evaluate(() => JSON.parse(localStorage.getItem('echo-sky-run.v1') ?? 'null'))
    const encoded = raw?.bestRuns?.[BEST_1_1]
    if (typeof encoded !== 'string') return { raw, frames: null }
    try {
      return { raw, frames: decodeInputs(encoded).length }
    } catch {
      return { raw, frames: null }
    }
  }

  const slowRun = await clearLevel(400)
  await resultsOpen(page)
  const slowResults = await readResults()
  const slowSections = slowResults.lines.filter((line) => /^S\d /.test(line))
  check(slowRun.won, 'the slow clear reaches the flag', JSON.stringify(slowRun))
  check(
    slowResults.screen === 'results' &&
      slowResults.lines.includes(`MEDAL ${medalFor(slowRun.frames)}`) &&
      slowResults.results?.medal === medalFor(slowRun.frames),
    'the results screen names the medal the slow clear earned',
    JSON.stringify({ frames: slowRun.frames, expected: medalFor(slowRun.frames), lines: slowResults.lines }),
  )
  check(
    everySectionTimed(slowSections) && slowSections.every((line) => line.endsWith(' --')),
    'the first clear splits the run into four sections, each with its time and no best to compare yet',
    JSON.stringify(slowSections),
  )
  await storedSaveWhen(
    page,
    (save, key) => typeof save.bestTimes?.[key] === 'number' && save.bestTimes[key] > 0,
    BEST_1_1,
  )
  const slowStored = await storedBestRunFrames()
  check(
    slowStored.frames === slowRun.frames,
    'the first clear stores its run inputs as the best run',
    JSON.stringify({ storedFrames: slowStored.frames, runFrames: slowRun.frames }),
  )
  await page.waitForFunction(
    () => window.__echoSkyRun.ghosts().some((ghost) => ghost.label === 'BEST'),
    null,
    { timeout: 5000 },
  )

  // The second clear on the same fresh save: the level's fast route, a sprint, so every section gains time.
  const fastRun = await clearLevel(0, level11FastRouteInputs())
  await resultsOpen(page)
  const fastResults = await readResults()
  const fastSections = fastResults.lines.filter((line) => /^S\d /.test(line))
  check(fastRun.won, 'the fast clear reaches the flag', JSON.stringify(fastRun))
  check(
    fastResults.screen === 'results' &&
      fastResults.lines.includes(`MEDAL ${medalFor(fastRun.frames)}`) &&
      fastResults.results?.medal === medalFor(fastRun.frames),
    'the results screen names the medal the fast clear earned',
    JSON.stringify({ frames: fastRun.frames, expected: medalFor(fastRun.frames), lines: fastResults.lines }),
  )
  check(
    everySectionGained(fastSections),
    'every section line carries the time gained against the stored best',
    JSON.stringify(fastSections),
  )
  await storedSaveWhen(
    page,
    (save, { key, slowTime }) =>
      typeof save.bestTimes?.[key] === 'number' && save.bestTimes[key] < slowTime,
    { key: BEST_1_1, slowTime: slowStored.raw?.bestTimes?.[BEST_1_1] ?? 0 },
  )
  const fastStored = await storedBestRunFrames()
  check(
    fastStored.frames === fastRun.frames && fastRun.frames < slowRun.frames,
    'a faster clear replaces the stored best run, so a slower one keeps the old ghost',
    JSON.stringify({ storedFrames: fastStored.frames, fast: fastRun.frames, slow: slowRun.frames }),
  )
  check(
    medalFor(slowRun.frames) !== medalFor(fastRun.frames),
    'the two clears landed on different medals, so a threshold was actually crossed',
    JSON.stringify({ slow: medalFor(slowRun.frames), fast: medalFor(fastRun.frames) }),
  )

  // ---- CONTINUE: a cleared level starts its successor, clean ---------------------------------
  // The page is still on 1-1's results screen with the fast clear's tally up and 1-2 unlocked by that
  // same clear, so this is the row a player meets after finishing 1-1. Pressing it must start 1-2 from
  // the top — not retry 1-1, and not carry the finished run's timer or state across.
  const continueMenu = await page.evaluate(() => ({
    screen: window.__echoSkyRun.screen(),
    menu: window.__echoSkyRun.menu(),
    level: window.__echoSkyRun.debug().fields.level,
  }))
  check(
    continueMenu.screen === 'results' &&
      JSON.stringify(continueMenu.menu?.items) === JSON.stringify(['CONTINUE', 'RETRY', 'SHARE', 'MENU']) &&
      continueMenu.menu?.index === 0 &&
      continueMenu.level === '1-1',
    "a cleared 1-1 offers CONTINUE first, on 1-1's results screen",
    JSON.stringify(continueMenu),
  )
  await page.keyboard.press('Space')
  // The overlay's level field is pushed on the frame loop, so let two frames land before reading it.
  // The loop is halted here (the seam still holds it), so waiting costs no simulated steps.
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
  const continued = await page.evaluate(() => {
    const api = window.__echoSkyRun
    const screen = api.screen()
    const level = api.debug().fields.level
    const s = api.state()
    api.pause()
    return { screen, level, frames: s.frames, x: s.x, spawnX: api.spawnX() }
  })
  check(
    continued.screen === 'level' && continued.level === '1-2',
    'CONTINUE starts the successor level, not a retry of the one that finished',
    JSON.stringify(continued),
  )
  check(
    continued.frames === 0 && continued.x === continued.spawnX,
    'CONTINUE starts a clean run: the timer and Pip are back at the level start',
    JSON.stringify(continued),
  )

  // ---- clearing a level unlocks its successor in the tile view, with no reload ----------------
  // The operator's reproduction, end to end: a save holding only 1-1, a real clear through the same
  // seam the runs above used, then the tile view read in the same page session. The save on disk
  // gains 1-2 at the flag; before the fix the grid was built once at load and kept drawing 1-2
  // greyed out until a reload.
  const unlockPage = await browser.newPage({ viewport: { width: 960, height: 540 } })
  await unlockPage.addInitScript(() =>
    localStorage.setItem('echo-sky-run.v1', JSON.stringify({ unlockedLevels: ['1-1'] })),
  )
  await unlockPage.goto(`${URL}?level=1-1`, { waitUntil: 'load' })
  await unlockPage.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })

  const firstLoad = await unlockPage.evaluate(() => {
    const api = window.__echoSkyRun
    api.openScreen('tiles')
    const menu = api.menu()
    return { screen: api.screen(), items: menu.items, locked: menu.locked }
  })
  check(
    firstLoad.screen === 'tiles' &&
      JSON.stringify(firstLoad.items) === JSON.stringify(withSettings(SHIPPED_TILES)) &&
      JSON.stringify(firstLoad.locked) === JSON.stringify([...SHIPPED_TILES.map((label) => label !== FIRST_TILE), false]),
    'a save holding only 1-1 renders 1-1 open and its successors locked on first load',
    JSON.stringify(firstLoad),
  )

  // The same tile, in pixels. A locked thumbnail is drawn at `LOCKED_THUMB_ALPHA`, so the crop's own
  // mean luma is the rendered half of the lock state — and sampling 1-2 here and again after the
  // clear compares one level's own art against itself, so the delta is the dim and nothing else.
  await unlockPage.waitForFunction(() => window.__echoSkyRun.overlayLines().includes('1-1'))
  const lockedTile12 = (await sampleTileThumbs(unlockPage)).find((t) => t.level === '1-2')
  check(
    lockedTile12 !== undefined && lockedTile12.locked === true && lockedTile12.colours > 3,
    '1-2 is drawn as a dimmed tile before the clear',
    JSON.stringify(lockedTile12),
  )

  // A locked tile still refuses to start: focus 1-2 and confirm it, and the tile view stays up.
  await unlockPage.evaluate(() => window.__echoSkyRun.hideControls())
  await unlockPage.keyboard.press('ArrowRight')
  const focusedLocked = await unlockPage.evaluate(() => window.__echoSkyRun.menu().index)
  await unlockPage.keyboard.press('Space')
  const lockedPress = await unlockPage.evaluate(() => ({
    screen: window.__echoSkyRun.screen(),
    index: window.__echoSkyRun.menu()?.index,
  }))
  check(
    focusedLocked === 1 && lockedPress.screen === 'tiles' && lockedPress.index === 1,
    'confirming a locked tile starts nothing and stays on the tile view',
    JSON.stringify({ focusedLocked, ...lockedPress }),
  )

  // Clear 1-1 through the seam, exactly as the level-run check above does. The seam step never runs
  // the frame loop's recording tail, so give the loop a frame to write the save — the same hand-off
  // the level-run check makes before it reads the best time.
  const unlockRun = await unlockPage.evaluate(() => {
    const game = window.__echoSkyRun
    game.openScreen('level')
    let previousEchoes = game.state().echoes
    let echoesPlaced = 0
    const inputs = game.routeInputs()
    for (let i = 0; i < inputs.length; i++) {
      const next = game.step(inputs[i])
      if (next.echoes > previousEchoes) echoesPlaced += 1
      previousEchoes = next.echoes
      if (next.goalReached) return { won: true, frames: next.frames, echoesPlaced }
      if (next.deaths > 0) return { won: false, died: true, frames: next.frames }
    }
    return { won: false, timedOut: true }
  })
  check(unlockRun.won, 'the unlock check clears 1-1', JSON.stringify(unlockRun))
  await unlockPage
    .waitForFunction(
      () => JSON.parse(localStorage.getItem('echo-sky-run.v1') ?? 'null')?.unlockedLevels?.includes('1-2') === true,
      null,
      { timeout: 4000 },
    )
    .catch(() => {})

  // Read the tile view in the same page session — no reload between the clear and the assertion.
  const unlockView = await unlockPage.evaluate(() => {
    const game = window.__echoSkyRun
    game.openScreen('tiles')
    const menu = game.menu()
    const stored = JSON.parse(localStorage.getItem('echo-sky-run.v1') ?? 'null')
    return {
      stored: stored?.unlockedLevels ?? null,
      screen: game.screen(),
      items: menu.items,
      locked: menu.locked,
    }
  })
  check(
    JSON.stringify(unlockView.stored) === JSON.stringify(['1-1', '1-2']),
    'the clear writes 1-2 to the save on disk',
    JSON.stringify(unlockView.stored),
  )
  check(
    unlockView.screen === 'tiles' &&
      JSON.stringify(unlockView.items) === JSON.stringify(withSettings(SHIPPED_TILES)) &&
      JSON.stringify(unlockView.locked) === JSON.stringify([...SHIPPED_TILES.map((label) => label !== SHIPPED_TILES[0] && label !== SHIPPED_TILES[1]), false]),
    'the tile view shows 1-2 unlocked immediately, with no reload',
    JSON.stringify({ screen: unlockView.screen, items: unlockView.items, locked: unlockView.locked }),
  )

  // And the drawn tile: the same 1-2 crop, same page, no reload — no longer faded into the panel.
  await unlockPage.waitForFunction(() => window.__echoSkyRun.overlayLines().includes('1-1'))
  const unlockedTile12 = (await sampleTileThumbs(unlockPage)).find((t) => t.level === '1-2')
  check(
    lockedTile12 !== undefined &&
      unlockedTile12 !== undefined &&
      unlockedTile12.locked === false &&
      unlockedTile12.meanLuma > lockedTile12.meanLuma * 1.15,
    'the drawn 1-2 tile is no longer dimmed, with no reload',
    JSON.stringify({ locked: lockedTile12?.meanLuma, unlocked: unlockedTile12?.meanLuma }),
  )
  await unlockPage.close()

  // ---- saving: two tabs, a newer save, a full store and a level cleared from a link ------------
  // Each check drives the page's own route through the seam and then reads the real key, so what is
  // asserted is the save the game writes, not an in-memory copy.
  const clearRoute = (targetPage) =>
    targetPage.evaluate(() => {
      const game = window.__echoSkyRun
      game.reset()
      const inputs = game.routeInputs()
      for (let i = 0; i < inputs.length; i++) {
        const next = game.step(inputs[i])
        if (next.goalReached) return { won: true, frames: next.frames }
        if (next.deaths > 0) return { won: false, died: true, frames: next.frames }
      }
      return { won: false, timedOut: true }
    })
  const SAVE_NOTICE = 'PROGRESS NOT SAVED - THIS VISIT ONLY'
  const noticeShown = (targetPage) =>
    targetPage
      .waitForFunction((text) => document.querySelector('#echo-toast')?.textContent === text, SAVE_NOTICE, { timeout: 4000 })
      .catch(() => {})

  // Two tabs of one browser share one save. Both read it at boot; the first clears 1-2 (unlocking
  // 1-3), then the second — still holding its boot copy — clears 1-1. Both clears and 1-3 must stay.
  const tabContext = await browser.newContext({ viewport: { width: 960, height: 540 } })
  const tabA = await tabContext.newPage()
  const tabB = await tabContext.newPage()
  await tabA.goto(`${URL}?level=1-2`, { waitUntil: 'load' })
  await tabA.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
  await tabA.evaluate(() => localStorage.setItem('echo-sky-run.v1', JSON.stringify({ unlockedLevels: ['1-1', '1-2'] })))
  await tabA.reload({ waitUntil: 'load' })
  await tabA.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
  await tabB.goto(`${URL}?level=1-1`, { waitUntil: 'load' })
  await tabB.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })

  const tabAClear = await clearRoute(tabA)
  // No catch here either: the first tab's write must land before the second tab clears.
  await tabA.waitForFunction(
    () => JSON.parse(localStorage.getItem('echo-sky-run.v1') ?? 'null')?.unlockedLevels?.includes('1-3') === true,
    null,
    { timeout: 4000 },
  )
  const tabBClear = await clearRoute(tabB)
  // No catch here: a broken predicate (or a timeout) must fail the run, not pass silently.
  await tabB.waitForFunction(
    (key) => JSON.parse(localStorage.getItem('echo-sky-run.v1') ?? 'null')?.bestTimes?.[key] !== undefined,
    BEST_1_1,
    { timeout: 4000 },
  )
  // Tab B's write can come from a copy tab B read before tab A's clear reached it, replacing that
  // clear for a moment; tab A hears the storage event and puts its clear back under the lock. Wait
  // for the merged save the two tabs settle on, then check it holds both clears and the unlock.
  await tabB.waitForFunction(
    (keys) => {
      const save = JSON.parse(localStorage.getItem('echo-sky-run.v1') ?? 'null')
      return (
        save?.bestTimes?.[keys.a] !== undefined &&
        save?.bestTimes?.[keys.b] !== undefined &&
        save?.unlockedLevels?.includes('1-3') === true
      )
    },
    { a: timesKey('1-2'), b: BEST_1_1 },
    { timeout: 6000 },
  )
  const twoTabStored = await tabB.evaluate(() => JSON.parse(localStorage.getItem('echo-sky-run.v1') ?? 'null'))
  check(
    tabAClear.won && tabBClear.won,
    'both tabs clear their level',
    JSON.stringify({ tabA: tabAClear, tabB: tabBClear }),
  )
  check(
    twoTabStored?.bestTimes?.[timesKey('1-2')] !== undefined &&
      twoTabStored?.bestTimes?.[BEST_1_1] !== undefined &&
      twoTabStored?.unlockedLevels?.includes('1-3') === true,
    'an older tab keeps the newer tab’s clear and its unlock',
    JSON.stringify(twoTabStored),
  )
  await tabB.reload({ waitUntil: 'load' })
  await tabB.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
  const twoTabReloaded = await tabB.evaluate(() => JSON.parse(localStorage.getItem('echo-sky-run.v1') ?? 'null'))
  check(
    twoTabReloaded?.bestTimes?.[timesKey('1-2')] !== undefined &&
      twoTabReloaded?.bestTimes?.[BEST_1_1] !== undefined &&
      twoTabReloaded?.unlockedLevels?.includes('1-3') === true,
    'both clears survive a reload',
    JSON.stringify(twoTabReloaded),
  )
  await tabContext.close()

  // A save a newer build wrote: the clear must not overwrite its bytes, and the player is told the
  // progress is session-only while play goes on.
  const newerPage = await browser.newPage({ viewport: { width: 960, height: 540 } })
  const NEWER_SAVE = '{"version":7,"bestSeconds":30,"relics":["a"]}'
  await newerPage.goto(`${URL}?level=1-1`, { waitUntil: 'load' })
  await newerPage.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
  await newerPage.evaluate((raw) => localStorage.setItem('echo-sky-run.v1', raw), NEWER_SAVE)
  await newerPage.reload({ waitUntil: 'load' })
  await newerPage.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
  const newerClear = await clearRoute(newerPage)
  await resultsOpen(newerPage)
  await noticeShown(newerPage)
  const newerState = await newerPage.evaluate(() => ({
    raw: localStorage.getItem('echo-sky-run.v1'),
    toast: document.querySelector('#echo-toast')?.textContent ?? null,
    screen: window.__echoSkyRun.screen(),
  }))
  check(
    newerClear.won && newerState.raw === NEWER_SAVE,
    'a clear leaves a newer build’s save byte-identical',
    JSON.stringify({ won: newerClear.won, raw: newerState.raw }),
  )
  check(
    newerState.toast === SAVE_NOTICE && newerState.screen === 'results',
    'a clear that cannot be saved says progress is session-only and play continues',
    JSON.stringify(newerState),
  )
  await newerPage.close()

  // A full store: the write throws like a quota error; the notice shows and the run still finishes.
  const quotaPage = await browser.newPage({ viewport: { width: 960, height: 540 } })
  await quotaPage.goto(`${URL}?level=1-1`, { waitUntil: 'load' })
  await quotaPage.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
  await quotaPage.evaluate(() => {
    const real = Storage.prototype.setItem
    Storage.prototype.setItem = function (key, value) {
      if (key === 'echo-sky-run.v1') throw new DOMException('full', 'QuotaExceededError')
      return real.call(this, key, value)
    }
  })
  const quotaBefore = await quotaPage.evaluate(() => localStorage.getItem('echo-sky-run.v1'))
  const quotaClear = await clearRoute(quotaPage)
  await resultsOpen(quotaPage)
  await noticeShown(quotaPage)
  const quotaState = await quotaPage.evaluate(() => ({
    raw: localStorage.getItem('echo-sky-run.v1'),
    toast: document.querySelector('#echo-toast')?.textContent ?? null,
    screen: window.__echoSkyRun.screen(),
    menu: window.__echoSkyRun.menu(),
  }))
  check(
    quotaClear.won && quotaState.raw === quotaBefore,
    'a full storage leaves the stored save unchanged',
    JSON.stringify({ won: quotaClear.won }),
  )
  check(
    quotaState.toast === SAVE_NOTICE &&
      quotaState.screen === 'results' &&
      Array.isArray(quotaState.menu?.items) &&
      quotaState.menu.items.length > 0,
    'a full storage shows the notice and play continues',
    JSON.stringify({ toast: quotaState.toast, screen: quotaState.screen, menu: quotaState.menu }),
  )
  await quotaPage.close()

  // The page is hidden while the save lock is held: the flush writes the secret switch without the lock.
  // The switch is recorded mid-run with no screen change, so nothing but the hide's flush can write it.
  // The recorded way is played from 1-3's own start and stops on the switch, so the run never reaches
  // the goal — a screen change would flush the save before the hide.
  const hiddenPage = await browser.newPage({ viewport: { width: 960, height: 540 } })
  await hiddenPage.goto(`${URL}?level=1-3`, { waitUntil: 'load' })
  await hiddenPage.waitForFunction(() => Boolean(window.__echoSkyRun) && window.__echoSkyRun.screen() === 'level', null, { timeout: 15000 })
  await hiddenPage.evaluate(() => {
    // Hold the save lock from this page, as a slow commit in another tab would.
    void navigator.locks.request('echo-sky-run.save', () => new Promise((resolve) => {
      window.__releaseSaveLock = () => resolve(undefined)
    }))
  })
  await hiddenPage.waitForFunction(() => typeof window.__releaseSaveLock === 'function', null, { timeout: 4000 })
  const hiddenReach = await playToSwitch(hiddenPage)
  // The game's own save lists 1-S at once, in memory only: the switch was really reached.
  const hiddenList = await hiddenPage.evaluate(() => {
    window.__echoSkyRun.openScreen('tiles')
    return window.__echoSkyRun.menu()?.items ?? []
  })
  check(
    hiddenReach.reached && hiddenList.includes('1-S'),
    "the recorded way from 1-3's start reaches the secret switch — the live save lists 1-S",
    JSON.stringify({ reach: hiddenReach, items: hiddenList }),
  )
  const hiddenBefore = await hiddenPage.evaluate(() => JSON.parse(localStorage.getItem('echo-sky-run.v1') ?? 'null'))
  check(
    hiddenBefore?.unlockedLevels?.includes('1-S') !== true && hiddenBefore?.secretExits?.['1-3'] === undefined,
    'nothing of the secret switch is saved while the save lock is held',
    JSON.stringify({ unlocked: hiddenBefore?.unlockedLevels ?? null, exits: hiddenBefore?.secretExits ?? null }),
  )
  // Hide the tab: visibilitychange to hidden flushes the unsaved switch without waiting for the lock.
  await hiddenPage.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true })
    document.dispatchEvent(new Event('visibilitychange'))
  })
  const hiddenStored = await hiddenPage.evaluate(() => JSON.parse(localStorage.getItem('echo-sky-run.v1') ?? 'null'))
  check(
    hiddenStored?.unlockedLevels?.includes('1-S') === true,
    'a hidden tab writes the secret switch while the save lock is held',
    JSON.stringify({ before: hiddenBefore?.unlockedLevels ?? null, after: hiddenStored?.unlockedLevels ?? null }),
  )
  await hiddenPage.evaluate(() => window.__releaseSaveLock?.())
  await hiddenPage.close()

  // A level cleared from a link: `?level=2-1` on a fresh save starts a level the save never unlocked;
  // after the clear, 2-1 must be selectable on the map at once, without a reload.
  const linkPage = await browser.newPage({ viewport: { width: 960, height: 540 } })
  await linkPage.goto(`${URL}?level=2-1`, { waitUntil: 'load' })
  await linkPage.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
  const linkClear = await clearRoute(linkPage)
  await linkPage
    .waitForFunction(
      () => JSON.parse(localStorage.getItem('echo-sky-run.v1') ?? 'null')?.unlockedLevels?.includes('2-1') === true,
      null,
      { timeout: 4000 },
    )
    .catch(() => {})
  const linkView = await linkPage.evaluate(() => {
    const game = window.__echoSkyRun
    game.openScreen('tiles')
    const menu = game.menu()
    const at = menu.items.indexOf('2-1')
    return {
      screen: game.screen(),
      locked: at < 0 ? null : menu.locked[at],
      stored: JSON.parse(localStorage.getItem('echo-sky-run.v1') ?? 'null')?.unlockedLevels ?? null,
    }
  })
  check(
    linkClear.won &&
      Array.isArray(linkView.stored) &&
      linkView.stored.includes('2-1') &&
      linkView.screen === 'tiles' &&
      linkView.locked === false,
    'a level cleared from a link is open on the map at once, with no reload',
    JSON.stringify({ won: linkClear.won, ...linkView }),
  )
  await linkPage.close()

  // Back to a running level for the checks below.
  await page.evaluate(() => {
    window.__echoSkyRun.reset()
    window.__echoSkyRun.resume()
  })

  // ---- what is actually on the canvas ------------------------------------------------------
  // Wait for two rendered frames first: the read otherwise races the first paint and sees a blank
  // backing store.
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
  )
  const painted = await page.evaluate(() => {
    // Two layers since style C: the sky is painted on #sky, the ground and Pip on #game.
    const colours = (selector) => {
      const canvas = document.querySelector(selector)
      const seen = new Set()
      if (!canvas) return seen
      const { data } = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height)
      for (let i = 0; i < data.length; i += 4) if (data[i + 3] === 255) seen.add(`${data[i]},${data[i + 1]},${data[i + 2]}`)
      return seen
    }
    const skySeen = colours('#sky')
    const seen = colours('#game')

    // Read the palette from the page rather than repeating the literals: a colour tweak must not
    // fail this check for the wrong reason. A distinct-colour count passes on the sky gradient
    // alone, so assert the actual palette.
    const rgb = (hex) => {
      const n = parseInt(hex.slice(1), 16)
      return `${(n >> 16) & 255},${(n >> 8) & 255},${n & 255}`
    }
    const palette = window.__echoSkyRun.palette
    return {
      colours: seen.size,
      sky: skySeen.has(rgb(palette.sky)),
      ground: seen.has(rgb(palette.ground)),
      player: seen.has(rgb(palette.pip)),
    }
  })
  check(
    painted.sky && painted.ground && painted.player,
    'the canvas shows sky, ground and the player',
    `colours=${painted.colours} ${JSON.stringify(painted)}`,
  )

  await page.screenshot({ path: SHOT_PATH })
  console.log(`screenshot: ${SHOT_PATH}`)

  // ---- the debug overlay, hidden on a plain URL ---------------------------------------------
  const plainDebug = await page.evaluate(() => window.__echoSkyRun.debug())
  check(!plainDebug.visible, 'the debug overlay is hidden on a plain URL')

  // With the overlay hidden, P is the spec's pause key. Resume first: the playthrough above left the
  // simulation paused, and a pause key pressed on an already-paused game reads as a resume.
  await page.evaluate(() => {
    window.__echoSkyRun.reset()
    window.__echoSkyRun.resume()
  })
  await page.waitForTimeout(100)
  await page.keyboard.press('p')
  const pausedByP = await page.evaluate(() => window.__echoSkyRun.paused())
  await page.keyboard.press('p')
  const resumedByP = await page.evaluate(() => window.__echoSkyRun.paused())
  check(pausedByP && !resumedByP, 'P pauses and resumes with the overlay hidden', `${pausedByP} -> ${resumedByP}`)

  // Play gate 1: "esc ... where is not option to show keybind again". The pause menu names the
  // controls key, H opens the card from the pause, and dismissing the card leaves the game paused.
  await page.keyboard.press('p')
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
  const pausePanel = await page.evaluate(() => ({
    paused: window.__echoSkyRun.paused(),
    lines: window.__echoSkyRun.overlayLines(),
  }))
  check(
    pausePanel.paused && pausePanel.lines.includes('H / SELECT: CONTROLS'),
    'the pause panel shows how to bring the controls back',
    JSON.stringify(pausePanel),
  )
  await page.keyboard.press('h')
  const cardFromPause = await page.evaluate(() => ({
    card: window.__echoSkyRun.controls().visible,
    paused: window.__echoSkyRun.paused(),
  }))
  await page.keyboard.press('Space')
  const backToPause = await page.evaluate(() => ({
    card: window.__echoSkyRun.controls().visible,
    paused: window.__echoSkyRun.paused(),
  }))
  check(
    cardFromPause.card && cardFromPause.paused && !backToPause.card && backToPause.paused,
    'H opens the controls from the pause, and closing them returns to the pause',
    JSON.stringify({ cardFromPause, backToPause }),
  )
  await page.keyboard.press('p')

  // ---- the pause menu, each row by its effect -------------------------------------------------
  const pauseMenu = await page.evaluate(() => {
    const api = window.__echoSkyRun
    api.reset()
    api.resume()
    api.pause()
    return api.menu()
  })
  check(
    JSON.stringify(pauseMenu?.items) === JSON.stringify(['RESUME', 'RESTART', 'SETTINGS', 'QUIT']),
    'the pause menu offers RESUME, RESTART, SETTINGS and QUIT',
    JSON.stringify(pauseMenu),
  )

  // RESUME returns to play with the run still advancing — the timer keeps counting.
  const resumedRun = await page.evaluate(async () => {
    const api = window.__echoSkyRun
    api.reset()
    api.resume()
    api.pause()
    return api.state().frames
  })
  await page.keyboard.press('Space')
  const afterResume = await page.evaluate(async () => {
    const api = window.__echoSkyRun
    await new Promise((r) => setTimeout(r, 300))
    return { screen: api.screen(), frames: api.state().frames }
  })
  check(
    afterResume.screen === 'level' && afterResume.frames > resumedRun,
    'RESUME returns to play with the run timer still advancing',
    JSON.stringify({ atPause: resumedRun, ...afterResume }),
  )

  // RESTART returns to play with the level and the timer back at their start values.
  const beforeRestart = await page.evaluate(() => {
    const api = window.__echoSkyRun
    api.reset()
    api.resume()
    for (let i = 0; i < 30; i++) api.step({ right: true })
    const s = api.state()
    api.pause()
    return { x: s.x, frames: s.frames, spawnX: api.spawnX() }
  })
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Space')
  const afterRestart = await page.evaluate(() => {
    const api = window.__echoSkyRun
    return { screen: api.screen(), x: api.state().x, frames: api.state().frames }
  })
  check(
    afterRestart.screen === 'level' &&
      afterRestart.frames === 0 &&
      afterRestart.x === beforeRestart.spawnX &&
      beforeRestart.x > beforeRestart.spawnX,
    'RESTART returns to play with the level and the timer reset to their start',
    JSON.stringify({ beforeRestart, afterRestart }),
  )

  // SETTINGS opens the settings screen: both sliders, the card and the way back.
  await page.evaluate(() => {
    const api = window.__echoSkyRun
    api.reset()
    api.resume()
    api.pause()
  })
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Space')
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
  const settingsScreen = await page.evaluate(() => ({
    screen: window.__echoSkyRun.screen(),
    menu: window.__echoSkyRun.menu(),
    lines: window.__echoSkyRun.overlayLines(),
  }))
  const settingsItems = [
    'MUSIC',
    'EFFECTS',
    'SPEED 100%',
    'INVINCIBLE OFF',
    'ECHO LIFE NORMAL',
    'RECHARGE OFF',
    'REDUCED MOTION OFF',
    'REBIND ECHO: C',
    'RESET DEFAULTS',
    'CONTROLS',
    'BACK',
  ]
  check(
    settingsScreen.screen === 'settings' &&
      JSON.stringify(settingsScreen.menu?.items) === JSON.stringify(settingsItems),
    'SETTINGS opens the settings screen with both sliders, every accessibility row and back',
    JSON.stringify(settingsScreen),
  )
  // The sliders draw as `MUSIC 50` / `EFFECTS 80`, the same lines the reload check reads.
  check(
    settingsScreen.lines.some((l) => l.startsWith('MUSIC ')) && settingsScreen.lines.some((l) => l.startsWith('EFFECTS ')),
    'the settings screen draws both volume bars',
    JSON.stringify(settingsScreen.lines),
  )

  // The accessibility rows act: SPEED steps to 70 % and back, INVINCIBLE toggles on, and the pause
  // menu then offers SKIP LEVEL. RESET DEFAULTS puts every one of them back.
  const settingsItemsNow = () => page.evaluate(() => window.__echoSkyRun.menu()?.items ?? [])
  const settingsFrame = () =>
    page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))

  await page.keyboard.press('ArrowDown') // EFFECTS
  await page.keyboard.press('ArrowDown') // SPEED
  await page.keyboard.press('ArrowRight')
  await settingsFrame()
  const speedDown = await settingsItemsNow()
  check(
    speedDown.includes('SPEED 70%'),
    'the SPEED row steps to 70 % on the right arrow',
    JSON.stringify(speedDown),
  )
  await page.keyboard.press('ArrowLeft')
  await settingsFrame()
  check((await settingsItemsNow()).includes('SPEED 100%'), 'the SPEED row steps back to 100 %')

  await page.keyboard.press('ArrowDown') // INVINCIBLE
  await page.keyboard.press('Space')
  await settingsFrame()
  check((await settingsItemsNow()).includes('INVINCIBLE ON'), 'the INVINCIBLE row toggles on')

  await page.keyboard.press('ArrowDown') // ECHO LIFE
  await page.keyboard.press('Space')
  await settingsFrame()
  check((await settingsItemsNow()).includes('ECHO LIFE LONG'), 'the ECHO LIFE row toggles to LONG')
  await page.keyboard.press('Space')
  await settingsFrame()
  check((await settingsItemsNow()).includes('ECHO LIFE NORMAL'), 'the ECHO LIFE row toggles back')

  await page.keyboard.press('ArrowDown') // RECHARGE
  await page.keyboard.press('Space')
  await settingsFrame()
  check((await settingsItemsNow()).includes('RECHARGE ON'), 'the RECHARGE row toggles on')

  await page.keyboard.press('ArrowDown') // REDUCED MOTION
  await page.keyboard.press('Space')
  await settingsFrame()
  check((await settingsItemsNow()).includes('REDUCED MOTION ON'), 'the REDUCED MOTION row toggles on')

  await page.keyboard.press('ArrowDown') // REBIND
  await page.keyboard.press('Space')
  await settingsFrame()
  check(
    (await settingsItemsNow()).includes('PRESS A KEY'),
    'the REBIND row waits for the next press',
  )
  await page.keyboard.press('q')
  await settingsFrame()
  const afterRebind = await settingsItemsNow()
  check(
    afterRebind.includes('REBIND ECHO: Q') && !afterRebind.includes('PRESS A KEY'),
    'a press commits the rebind and leaves the capture',
    JSON.stringify(afterRebind),
  )

  await page.keyboard.press('Escape') // back to the pause
  const pauseWithAssist = await page.evaluate(() => window.__echoSkyRun.menu()?.items ?? [])
  check(
    pauseWithAssist[0] === 'SKIP LEVEL',
    'the pause menu leads with SKIP LEVEL while the assist is on',
    JSON.stringify(pauseWithAssist),
  )

  // Back into the settings and reset everything, so the rest of the run plays the default game.
  await page.keyboard.press('ArrowDown') // RESUME
  await page.keyboard.press('ArrowDown') // RESTART
  await page.keyboard.press('ArrowDown') // SETTINGS
  await page.keyboard.press('Space')
  await settingsFrame()
  for (let i = 0; i < 8; i++) await page.keyboard.press('ArrowDown') // RESET DEFAULTS
  await page.keyboard.press('Space')
  await settingsFrame()
  const resetItems = await settingsItemsNow()
  check(
    resetItems.includes('SPEED 100%') && resetItems.includes('INVINCIBLE OFF'),
    'RESET DEFAULTS puts the accessibility rows back to their safe values',
    JSON.stringify(resetItems),
  )

  // The card must not sit on top of the settings panel: opening it clears the canvas panel (no
  // ghosted MUSIC / EFFECTS text under the card), and closing it brings the same screen back.
  const settingsOverlap = await page.evaluate(async () => {
    const api = window.__echoSkyRun
    api.showControls()
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
    const withCard = { visible: api.controls().visible, box: api.overlayBox(), lines: api.overlayLines() }
    api.hideControls()
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
    const without = { box: api.overlayBox(), lines: api.overlayLines() }
    return { withCard, without }
  })
  check(
    settingsOverlap.withCard.visible && settingsOverlap.withCard.box === null && settingsOverlap.withCard.lines.length === 0,
    'the controls card clears the settings panel instead of overlapping it',
    JSON.stringify(settingsOverlap.withCard),
  )
  check(
    settingsOverlap.without.box !== null && settingsOverlap.without.lines.some((l) => l.startsWith('MUSIC ')),
    'the settings panel returns when the card closes',
    JSON.stringify(settingsOverlap.without),
  )

  // BACK returns to the pause, and the back key leaves the settings for the pause too.
  await page.keyboard.press('Escape')
  const backFromSettings = await page.evaluate(() => window.__echoSkyRun.screen())
  check(backFromSettings === 'pause', 'the back key leaves the settings for the pause', backFromSettings)
  await page.keyboard.press('Escape')

  // ---- the menus are cheap ---------------------------------------------------------------------
  // The overlap half of "no overlapping HUD" needs a strip to measure against, so it runs on the
  // ?debug=1 page below. Here the budget: a menu frame is the cheapest frame the game draws, so it
  // must hold one 60 Hz frame, not the 18 ms the busy in-game frames are allowed. As in every frame
  // check here the game's own work is judged and the time between frames is only printed: on a shared
  // runner that gap measures the runner. `make frame-check` judges it on the operator's laptop.
  await page.evaluate(() => {
    const api = window.__echoSkyRun
    api.reset()
    api.resume()
    api.pause()
  })
  await page.waitForTimeout(800)
  const menuFrame = await measureFrames(page)
  check(
    holdsLimit(menuFrame.work, MENU_FRAME_LIMIT),
    "a menu frame's own work holds the 16.8 ms 60 Hz budget",
    describeFrames(menuFrame),
  )
  await page.keyboard.press('p')

  // The tile view is the same budget: its still preview is a cached blit, so it costs the menu
  // nothing, and it is still there after returning from a run.
  await page.evaluate(() => window.__echoSkyRun.openScreen('tiles'))
  // Let the screen paint once before the window opens. Seven tile previews are built on the first
  // frame of the tile view, and on a slow CI runner that first paint costs ~250 ms — a transition,
  // not a steady frame. Measuring it as the budget read as a renderer regression when it was the
  // screen's own first frame. The window then covers 120 steady frames.
  await page.waitForTimeout(800)
  const tileFrame = {
    timings: await measureFrames(page),
    preview: await page.evaluate(() => window.__echoSkyRun.preview()),
  }
  check(
    holdsLimit(tileFrame.timings.work, MENU_FRAME_LIMIT),
    "a tile-view frame's own work holds the 16.8 ms 60 Hz budget",
    describeFrames(tileFrame.timings),
  )
  check(
    tileFrame.preview.ready && tileFrame.preview.level === '1-1',
    'the tile view still previews after returning from a run',
    JSON.stringify(tileFrame.preview),
  )

  // ---- controller ----------------------------------------------------------------------------
  await page.evaluate(() => {
    window.__echoSkyRun.reset()
    window.__echoSkyRun.resume()
  })
  await page.waitForTimeout(120)

  const noPad = await page.evaluate(() => window.__echoSkyRun.pad())
  check(noPad.id === null, 'no pad is reported before one is connected', JSON.stringify(noPad))

  // Hot-plug: the pad appears mid-run, with no event from the browser (the stub only changes what
  // getGamepads returns), so this also proves the poll notices it.
  await page.evaluate(() => {
    window.__pads = [window.__makePad()]
  })
  await page.waitForTimeout(150)
  const hotPlug = await page.evaluate(() => ({
    pad: window.__echoSkyRun.pad(),
    card: window.__echoSkyRun.controls(),
    toast: document.getElementById('pad-toast')?.textContent ?? '',
  }))
  check(hotPlug.pad.id !== null, 'hot-plugging a pad is noticed', JSON.stringify(hotPlug.pad))
  check(hotPlug.toast.includes('connected'), 'a connection toast is shown', hotPlug.toast)
  check(hotPlug.card.pad, 'the controls card switches to pad labels')

  // The pad rows name the buttons the map actually uses: Echo on RT, Run / carry on LT, Controls on
  // SELECT. The page is on 1-2 (CONTINUE from 1-1's results screen): it has Steam-Turtles to shell,
  // so the row is Run / carry, and it has no net and the game has no Spin jump, so neither is named.
  const padRows = hotPlug.card.rows
  check(
    padRows.some(([action, keys]) => action === 'Echo' && keys === 'RT') &&
      padRows.some(([action, keys]) => action === 'Run / carry' && keys === 'LT') &&
      padRows.some(([action, keys]) => action === 'Controls' && keys === 'View / Back'),
    'the pad card names RT, LT and View / Back',
    JSON.stringify(padRows),
  )
  check(
    !padRows.some(([action]) => action === 'Spin jump' || action === 'Climb rigging'),
    'the card on 1-2 names no move the level lacks: no Spin jump, no Climb rigging',
    JSON.stringify(padRows),
  )

  // Labels follow the input that is connected at open time, not only the last connect event. The
  // pad is plugged in and the card opened in the same tick, so no poll frame has fired onConnect.
  const openTimeLabels = await page.evaluate(async () => {
    const api = window.__echoSkyRun
    window.__pads = []
    await new Promise((r) => setTimeout(r, 150))
    api.hideControls()
    api.showControls()
    const keyboard = api.controls()
    api.hideControls()
    window.__pads = [window.__makePad()]
    api.showControls()
    const pad = api.controls()
    api.hideControls()
    return { keyboard, pad }
  })
  check(
    openTimeLabels.keyboard.pad === false &&
      openTimeLabels.keyboard.rows.some(([a, k]) => a === 'Echo' && k === 'C / I'),
    'with no pad the card shows keyboard codes',
    JSON.stringify(openTimeLabels.keyboard.rows),
  )
  check(
    openTimeLabels.pad.pad === true && openTimeLabels.pad.rows.some(([a, k]) => a === 'Echo' && k === 'RT'),
    'the card reads the live pad at open time',
    JSON.stringify(openTimeLabels.pad.rows),
  )

  // The card follows the level with the same device: the pad stays connected (no connect event),
  // the level changes to one with different moves, and the card is opened again from the pad's
  // SELECT. A card that only refreshes on a pad change would still show the old level's moves.
  // The page is on 1-2 (Run / carry); it starts 1-1, which this page's save has open (a clear of
  // 1-1 unlocks 1-2) and whose card is Run alone. A locked tile is refused by the tile view, so the
  // check picks an open tile and proves it open before pressing.
  const tileView = await page.evaluate(() => {
    const api = window.__echoSkyRun
    api.hideControls()
    api.openScreen('tiles')
    const menu = api.menu()
    const items = menu?.items ?? []
    const target = items.indexOf('1-1')
    return { index: menu?.index ?? -1, target, locked: target >= 0 ? menu?.locked?.[target] === true : null }
  })
  check(
    tileView.target >= 0 && tileView.locked === false,
    'the tile view lists 1-1 open for the card level-change check',
    JSON.stringify(tileView),
  )
  const tileSteps = tileView.target - tileView.index
  for (let i = 0; i < Math.abs(tileSteps); i++) await page.keyboard.press(tileSteps >= 0 ? 'ArrowRight' : 'ArrowLeft')
  await page.keyboard.press('Space')
  // A grace period, not a gate: if the level does not start the check below reports the real
  // screen and level as one red line instead of a timeout ending the whole part.
  await page
    .waitForFunction(
      () => window.__echoSkyRun.screen() === 'level' && window.__echoSkyRun.debug().fields.level === '1-1',
      null,
      { timeout: 4000 },
    )
    .catch(() => {})
  const onNewLevel = await page.evaluate(() => ({ screen: window.__echoSkyRun.screen(), level: window.__echoSkyRun.debug().fields.level }))
  check(
    onNewLevel.screen === 'level' && onNewLevel.level === '1-1',
    'the tile view starts 1-1 with the pad still connected',
    JSON.stringify(onNewLevel),
  )
  const cardAfterLevelChange = await page.evaluate(async () => {
    const api = window.__echoSkyRun
    api.hideControls()
    window.__pads = [window.__makePad([8])]
    await new Promise((resolve) => setTimeout(resolve, 150))
    window.__pads = [window.__makePad()]
    await new Promise((resolve) => setTimeout(resolve, 100))
    const card = api.controls()
    api.hideControls()
    return { visible: card.visible, rows: card.rows.map(([a]) => a) }
  })
  check(
    cardAfterLevelChange.visible && cardAfterLevelChange.rows.includes('Run') && !cardAfterLevelChange.rows.includes('Run / carry'),
    'the card opened again after a level change with the same pad shows the new level’s moves',
    JSON.stringify(cardAfterLevelChange),
  )

  // The spec § 6 mapping, one button at a time. Each press must reach the game as its key code.
  // The triggers are the primary bindings; X, Y and LB stay bound as aliases.
  const MAPPING = [
    [0, 'Space', 'A jump'],
    [1, 'KeyX', 'B spin'],
    [2, 'ShiftLeft', 'X run (alias)'],
    [3, 'KeyC', 'Y Echo (alias)'],
    [4, 'KeyH', 'LB controls (alias)'],
    [6, 'ShiftLeft', 'LT run'],
    [7, 'KeyC', 'RT Echo'],
    [8, 'KeyH', 'SELECT controls'],
  ]
  for (const [button, code, label] of MAPPING) {
    const pressed = await page.evaluate(async ({ button }) => {
      // SELECT and the LB alias open the card, which then swallows the next key.
      window.__echoSkyRun.hideControls()
      window.__keyCodes = []
      window.__pads = [window.__makePad([button])]
      await new Promise((resolve) => setTimeout(resolve, 150))
      const codes = window.__keyCodes
      window.__pads = [window.__makePad()]
      await new Promise((resolve) => setTimeout(resolve, 100))
      return codes
    }, { button })
    check(pressed.includes(code), `pad ${label} presses ${code}`, JSON.stringify(pressed))
  }
  await page.evaluate(() => window.__echoSkyRun.hideControls())

  // A real trigger reports analog travel and leaves `pressed` false, so the threshold is what
  // decides. Below it is no press; at or above it the action fires.
  const analog = await page.evaluate(async () => {
    const fire = async (values) => {
      window.__echoSkyRun.hideControls()
      window.__keyCodes = []
      window.__pads = [window.__makePad([], values)]
      await new Promise((resolve) => setTimeout(resolve, 150))
      const codes = window.__keyCodes
      window.__pads = [window.__makePad()]
      await new Promise((resolve) => setTimeout(resolve, 100))
      return codes
    }
    return {
      rtBelow: await fire({ 7: 0.4 }),
      rtAbove: await fire({ 7: 0.6 }),
      ltBelow: await fire({ 6: 0.4 }),
      ltAbove: await fire({ 6: 0.6 }),
    }
  })
  check(
    !analog.rtBelow.includes('KeyC') && analog.rtAbove.includes('KeyC'),
    'RT reads by value: 0.4 does not echo, 0.6 does',
    JSON.stringify(analog),
  )
  check(
    !analog.ltBelow.includes('ShiftLeft') && analog.ltAbove.includes('ShiftLeft'),
    'LT reads by value: 0.4 does not run, 0.6 does',
    JSON.stringify(analog),
  )

  // Start → Escape → pause. Pressed twice, so the run is left unpaused for the checks below.
  const startPauses = await page.evaluate(async () => {
    window.__pads = [window.__makePad([9])]
    await new Promise((resolve) => setTimeout(resolve, 150))
    const paused = window.__echoSkyRun.paused()
    window.__pads = [window.__makePad()]
    await new Promise((resolve) => setTimeout(resolve, 120))
    window.__pads = [window.__makePad([9])]
    await new Promise((resolve) => setTimeout(resolve, 150))
    const resumed = window.__echoSkyRun.paused()
    window.__pads = [window.__makePad()]
    await new Promise((resolve) => setTimeout(resolve, 120))
    return { paused, resumed }
  })
  check(startPauses.paused && !startPauses.resumed, 'pad Start pauses and resumes', JSON.stringify(startPauses))

  // The menus on the pad: the D-pad moves the selection, A confirms, LB opens the controls card.
  const padMenu = await page.evaluate(async () => {
    const api = window.__echoSkyRun
    api.reset()
    api.resume()
    api.pause()
    const first = api.menu().index
    window.__pads = [window.__makePad([13])]
    await new Promise((r) => setTimeout(r, 180))
    const second = api.menu().index
    window.__pads = [window.__makePad([0])]
    await new Promise((r) => setTimeout(r, 180))
    const screen = api.screen()
    window.__pads = [window.__makePad()]
    await new Promise((r) => setTimeout(r, 120))
    return { first, second, screen }
  })
  check(padMenu.second === padMenu.first + 1, 'the pad D-pad moves the menu selection', JSON.stringify(padMenu))
  check(padMenu.screen === 'level', 'pad A confirms the selected row', JSON.stringify(padMenu))

  const padControls = await page.evaluate(async () => {
    const api = window.__echoSkyRun
    const press = async (button) => {
      api.reset()
      api.resume()
      api.hideControls()
      window.__pads = [window.__makePad([button])]
      await new Promise((r) => setTimeout(r, 180))
      const visible = api.controls().visible
      window.__pads = [window.__makePad()]
      await new Promise((r) => setTimeout(r, 120))
      api.hideControls()
      return visible
    }
    return { select: await press(8), lbAlias: await press(4) }
  })
  check(padControls.select, 'pad SELECT opens the controls card', JSON.stringify(padControls))
  check(padControls.lbAlias, 'pad LB still opens the controls card (alias)', JSON.stringify(padControls))

  // The first press after connect must not be swallowed. The pad appears already holding A — which
  // is exactly what a browser reports when the player presses a button to wake a pad — and Pip has
  // to leave the ground on that press, not wait for a second one.
  const firstPress = await page.evaluate(async () => {
    window.__pads = []
    await new Promise((resolve) => setTimeout(resolve, 150))
    window.__echoSkyRun.reset()
    window.__echoSkyRun.resume()
    window.__echoSkyRun.hideControls()
    await new Promise((resolve) => setTimeout(resolve, 120))
    const before = window.__echoSkyRun.state()
    window.__pads = [window.__makePad([0])]
    await new Promise((resolve) => setTimeout(resolve, 180))
    const after = window.__echoSkyRun.state()
    window.__pads = [window.__makePad()]
    return { beforeGrounded: before.grounded, afterGrounded: after.grounded, vy: after.vy }
  })
  check(
    firstPress.beforeGrounded && !firstPress.afterGrounded && firstPress.vy < 0,
    'the first press after connect is not swallowed',
    JSON.stringify(firstPress),
  )

  // ---- controls: a taken key, the pad's A after Jump is rebound, a source's release, held H ----
  // Points 3, 4, 5 and 9 of the fine-tuning list, driven in the real page.
  const settingsFromPause = async () => {
    await page.evaluate(() => {
      const api = window.__echoSkyRun
      api.reset()
      api.resume()
      api.pause()
    })
    await page.keyboard.press('ArrowDown') // RESTART
    await page.keyboard.press('ArrowDown') // SETTINGS
    await page.keyboard.press('Space')
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
  }
  const resetSettingsToDefaults = async () => {
    await settingsFromPause()
    for (let i = 0; i < 8; i++) await page.keyboard.press('ArrowDown') // RESET DEFAULTS
    await page.keyboard.press('Space')
    await settingsFrame()
    await page.keyboard.press('Escape') // pause
    await page.keyboard.press('Escape') // level
  }

  await settingsFromPause()
  for (let i = 0; i < 7; i++) await page.keyboard.press('ArrowDown') // REBIND
  await page.keyboard.press('Space') // capture
  await settingsFrame()
  await page.keyboard.press('d') // Right's key: taken
  await settingsFrame()
  const takenRefusal = await page.evaluate(() => ({
    toast: document.querySelector('#echo-toast')?.textContent ?? null,
    items: window.__echoSkyRun.menu()?.items ?? [],
  }))
  check(
    takenRefusal.toast === 'KEY ALREADY IN USE - CHOOSE ANOTHER' && takenRefusal.items.includes('PRESS A KEY'),
    'a key another action owns is refused and the rebind row keeps waiting',
    JSON.stringify(takenRefusal),
  )
  await page.keyboard.press('r') // the fixed restart key: reserved
  await settingsFrame()
  const reservedRefusal = await page.evaluate(() => ({
    toast: document.querySelector('#echo-toast')?.textContent ?? null,
    items: window.__echoSkyRun.menu()?.items ?? [],
  }))
  check(
    reservedRefusal.toast === 'KEY RESERVED - CHOOSE ANOTHER' && reservedRefusal.items.includes('PRESS A KEY'),
    'the fixed restart key is refused as reserved',
    JSON.stringify(reservedRefusal),
  )
  const storedSettingsRaw = () => page.evaluate(() => localStorage.getItem('echo-sky-run.settings.v1'))
  const storedEcho = (raw) => JSON.parse(raw ?? 'null')?.bindings?.echo ?? null
  const cancelBefore = await storedSettingsRaw()
  await page.keyboard.press('Escape') // Escape cancels the waiting rebind row
  await settingsFrame()
  const afterCancel = await page.evaluate(() => window.__echoSkyRun.menu()?.items ?? [])
  const cancelAfter = await storedSettingsRaw()
  check(
    afterCancel.includes('REBIND ECHO: C') &&
      !afterCancel.includes('PRESS A KEY') &&
      cancelAfter === cancelBefore,
    'Escape cancels the waiting rebind row and keeps the old key',
    JSON.stringify({ afterCancel, cancelBefore, cancelAfter }),
  )
  await page.keyboard.press('Space') // ask for a key again
  await settingsFrame()
  await page.keyboard.press('q') // a free key commits
  await settingsFrame()
  const afterFreeKey = await page.evaluate(() => window.__echoSkyRun.menu()?.items ?? [])
  const committedRaw = await storedSettingsRaw()
  check(
    afterFreeKey.includes('REBIND ECHO: Q') &&
      !afterFreeKey.includes('PRESS A KEY') &&
      JSON.stringify(storedEcho(committedRaw)) === JSON.stringify(['KeyQ']),
    'a free key commits the rebind',
    JSON.stringify({ afterFreeKey, echo: storedEcho(committedRaw) }),
  )
  // A second capture cancelled with Escape leaves the committed Q in storage untouched.
  await page.keyboard.press('Space') // ask for a key again
  await settingsFrame()
  await page.keyboard.press('Escape') // cancel
  await settingsFrame()
  const afterSecondCancel = await page.evaluate(() => window.__echoSkyRun.menu()?.items ?? [])
  const secondCancelRaw = await storedSettingsRaw()
  check(
    afterSecondCancel.includes('REBIND ECHO: Q') &&
      !afterSecondCancel.includes('PRESS A KEY') &&
      secondCancelRaw === committedRaw &&
      JSON.stringify(storedEcho(secondCancelRaw)) === JSON.stringify(['KeyQ']),
    'Escape cancels a second capture and keeps the committed Echo key',
    JSON.stringify({ afterSecondCancel, echo: storedEcho(secondCancelRaw) }),
  )
  // Back to play: the rebound Echo key places an Echo in mid-air.
  await page.keyboard.press('Escape') // pause
  await page.keyboard.press('Escape') // level
  await settingsFrame()
  await page.keyboard.down('Space')
  await page.waitForTimeout(120)
  await page.keyboard.up('Space')
  await page.keyboard.press('q')
  await page.waitForTimeout(120)
  const reboundEcho = await page.evaluate(() => ({ screen: window.__echoSkyRun.screen(), echoes: window.__echoSkyRun.state().echoes }))
  check(
    reboundEcho.screen === 'level' && reboundEcho.echoes > 0,
    'the rebound Echo key places an Echo in mid-air',
    JSON.stringify(reboundEcho),
  )
  await resetSettingsToDefaults()

  // Point 4: after Jump is rebound to Q, the pad's A still opens a tile, resumes and jumps.
  await settingsFromPause()
  for (let i = 0; i < 7; i++) await page.keyboard.press('ArrowDown') // REBIND
  for (let i = 0; i < 5; i++) await page.keyboard.press('ArrowRight') // ECHO -> PAUSE -> CONTROLS -> LEFT -> RIGHT -> JUMP
  await settingsFrame()
  const jumpRow = await page.evaluate(() => window.__echoSkyRun.menu()?.items ?? [])
  check(jumpRow.includes('REBIND JUMP: SPACE'), 'the rebind row cycles to Jump and names its key', JSON.stringify(jumpRow))
  await page.keyboard.press('Space') // capture
  await page.keyboard.press('q') // free key
  await settingsFrame()
  const reboundJump = await page.evaluate(() => window.__echoSkyRun.menu()?.items ?? [])
  check(
    reboundJump.includes('REBIND JUMP: Q') && !reboundJump.includes('PRESS A KEY'),
    'Jump is rebound to Q',
    JSON.stringify(reboundJump),
  )

  // Jump really has the new key: Q jumps in play and Space does not.
  await page.keyboard.press('Escape') // settings -> pause
  await page.keyboard.press('Escape') // pause -> level
  await settingsFrame()
  const beforeJumpKeys = await page.evaluate(() => {
    const api = window.__echoSkyRun
    api.reset()
    api.resume()
    api.hideControls()
    for (let i = 0; i < 3; i++) api.step({})
    api.resume()
    return { grounded: api.state().grounded }
  })
  await page.keyboard.press('Space')
  await page.waitForTimeout(120)
  const afterSpaceKey = await page.evaluate(() => ({ grounded: window.__echoSkyRun.state().grounded, vy: window.__echoSkyRun.state().vy }))
  await page.keyboard.press('q')
  await page.waitForTimeout(120)
  const afterQKey = await page.evaluate(() => ({ grounded: window.__echoSkyRun.state().grounded, vy: window.__echoSkyRun.state().vy }))
  check(
    beforeJumpKeys.grounded && afterSpaceKey.grounded && !afterQKey.grounded && afterQKey.vy < 0,
    'after Jump is rebound to Q, Q jumps in play and Space does not',
    JSON.stringify({ ...beforeJumpKeys, afterSpaceKey, afterQKey }),
  )

  const padAWithReboundJump = await page.evaluate(async () => {
    const api = window.__echoSkyRun
    const settle = (ms) => new Promise((r) => setTimeout(r, ms))
    window.__pads = []
    await settle(150)
    api.openScreen('tiles')
    await settle(150)
    // Pad A on the tile view opens the selected tile.
    window.__pads = [window.__makePad([0])]
    await settle(200)
    const opened = api.screen()
    window.__pads = [window.__makePad()]
    await settle(150)
    // Pad A on the pause menu confirms Resume.
    api.pause()
    await settle(80)
    window.__pads = [window.__makePad([0])]
    await settle(200)
    const resumed = api.screen()
    window.__pads = [window.__makePad()]
    await settle(150)
    // Pad A in play jumps through the rebound key.
    const before = api.state()
    window.__pads = [window.__makePad([0])]
    await settle(200)
    const after = api.state()
    window.__pads = [window.__makePad()]
    return { opened, resumed, beforeGrounded: before.grounded, afterGrounded: after.grounded, vy: after.vy }
  })
  check(
    padAWithReboundJump.opened === 'level' && padAWithReboundJump.resumed === 'level',
    'after Jump is rebound, pad A opens a tile and confirms Resume',
    JSON.stringify(padAWithReboundJump),
  )
  check(
    padAWithReboundJump.beforeGrounded && !padAWithReboundJump.afterGrounded && padAWithReboundJump.vy < 0,
    'after Jump is rebound, pad A still jumps in play',
    JSON.stringify(padAWithReboundJump),
  )
  await resetSettingsToDefaults()

  // Controller only: a waiting rebind row is cancelled by B or Start and the old key stays.
  const padCancel = await page.evaluate(async () => {
    const api = window.__echoSkyRun
    const settle = (ms) => new Promise((r) => setTimeout(r, ms))
    const tap = async (button) => {
      window.__pads = [window.__makePad([button])]
      await settle(170)
      window.__pads = [window.__makePad()]
      await settle(110)
    }
    window.__pads = [window.__makePad()]
    await settle(120)
    api.openScreen('pause')
    await settle(120)
    await tap(13) // D-pad down: RESTART
    await tap(13) // D-pad down: SETTINGS
    await tap(0) // A: open settings
    const opened = api.screen()
    for (let i = 0; i < 7; i++) await tap(13) // D-pad down to REBIND
    await tap(0) // A: ask for a key
    const waiting = (api.menu()?.items ?? []).includes('PRESS A KEY')
    const storedBeforeB = localStorage.getItem('echo-sky-run.settings.v1')
    await tap(1) // B cancels
    const afterB = api.menu()?.items ?? []
    const storedAfterB = localStorage.getItem('echo-sky-run.settings.v1')
    await tap(0) // A: ask again
    const waitingAgain = (api.menu()?.items ?? []).includes('PRESS A KEY')
    await tap(9) // Start cancels
    const afterStart = api.menu()?.items ?? []
    const storedAfterStart = localStorage.getItem('echo-sky-run.settings.v1')
    return { opened, waiting, afterB, waitingAgain, afterStart, storedBeforeB, storedAfterB, storedAfterStart }
  })
  check(
    padCancel.opened === 'settings' &&
      padCancel.waiting &&
      padCancel.afterB.includes('REBIND JUMP: SPACE') &&
      !padCancel.afterB.includes('PRESS A KEY') &&
      padCancel.storedBeforeB !== null &&
      padCancel.storedAfterB === padCancel.storedBeforeB,
    'a controller-only player cancels the waiting rebind row with B and keeps the old key',
    JSON.stringify(padCancel),
  )
  check(
    padCancel.waitingAgain &&
      padCancel.afterStart.includes('REBIND JUMP: SPACE') &&
      !padCancel.afterStart.includes('PRESS A KEY') &&
      padCancel.storedAfterStart === padCancel.storedBeforeB,
    'pad Start cancels the waiting rebind row too',
    JSON.stringify(padCancel),
  )
  await page.evaluate(() => {
    window.__echoSkyRun.openScreen('level')
    window.__pads = []
  })

  // Point 5: unplugging the pad keeps a direction the keyboard still holds, in both release orders.
  await page.evaluate(() => {
    const api = window.__echoSkyRun
    api.reset()
    api.resume()
    api.hideControls()
    window.__pads = []
  })
  await page.waitForTimeout(150)
  await page.keyboard.down('ArrowRight')
  await page.evaluate(() => {
    window.__pads = [window.__makePad([15])] // D-pad right sends the same ArrowRight code
  })
  await page.waitForTimeout(200)
  const bothHeld = await page.evaluate(() => window.__echoSkyRun.state().x)
  await page.evaluate(() => {
    window.__pads = [] // unplug the pad while the keyboard still holds Right
  })
  await page.waitForTimeout(250)
  const afterUnplug = await page.evaluate(() => ({ x: window.__echoSkyRun.state().x, vx: window.__echoSkyRun.state().vx }))
  check(
    afterUnplug.x > bothHeld && afterUnplug.vx > 0,
    'unplugging the pad keeps the direction the keyboard still holds',
    JSON.stringify({ bothHeld, ...afterUnplug }),
  )
  // The other order: keyboard up first while the pad still holds, then unplug.
  await page.evaluate(() => {
    window.__pads = [window.__makePad([15])]
  })
  await page.waitForTimeout(150)
  await page.keyboard.up('ArrowRight')
  await page.waitForTimeout(100)
  const padOnlyStart = await page.evaluate(() => window.__echoSkyRun.state().x)
  await page.waitForTimeout(250)
  const padOnlyEnd = await page.evaluate(() => window.__echoSkyRun.state().x)
  await page.evaluate(() => {
    window.__pads = []
  })
  await page.waitForTimeout(100)
  const releasedStart = await page.evaluate(() => window.__echoSkyRun.state().x)
  await page.waitForTimeout(250)
  const releasedEnd = await page.evaluate(() => window.__echoSkyRun.state().x)
  check(
    padOnlyEnd > padOnlyStart && Math.abs(releasedEnd - releasedStart) < 0.5,
    'the pad’s own hold ends when the pad is unplugged, and the keyboard’s up stops Pip',
    JSON.stringify({ padOnlyStart, padOnlyEnd, releasedStart, releasedEnd }),
  )

  // Point 9: holding H through its auto-repeats keeps the controls card open.
  const heldH = await page.evaluate(async () => {
    const api = window.__echoSkyRun
    api.reset()
    api.resume()
    api.hideControls()
    const key = (type, repeat) =>
      window.dispatchEvent(new KeyboardEvent(type, { code: 'KeyH', key: 'h', repeat, bubbles: true, cancelable: true }))
    key('keydown', false)
    key('keyup', false)
    const opened = api.controls().visible
    for (let i = 0; i < 5; i++) key('keydown', true)
    const afterRepeats = api.controls().visible
    key('keydown', false)
    const afterFreshPress = api.controls().visible
    return { opened, afterRepeats, afterFreshPress }
  })
  check(
    heldH.opened && heldH.afterRepeats && !heldH.afterFreshPress,
    'holding H keeps the controls card open until a fresh press closes it',
    JSON.stringify(heldH),
  )

  // ---- fullscreen ----------------------------------------------------------------------------
  const fullscreen = await page.evaluate(async () => {
    const press = () => window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyF', bubbles: true }))
    press()
    await new Promise((resolve) => setTimeout(resolve, 120))
    const on = document.fullscreenElement !== null
    press()
    await new Promise((resolve) => setTimeout(resolve, 120))
    return { on, off: document.fullscreenElement === null }
  })
  check(fullscreen.on && fullscreen.off, 'F toggles fullscreen', JSON.stringify(fullscreen))

  // ---- the debug overlay, on ?debug=1 --------------------------------------------------------
  await page.goto(`${URL}?debug=1`, { waitUntil: 'load' })
  await page.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
  await page.waitForTimeout(400)

  const debugOn = await page.evaluate(() => window.__echoSkyRun.debug())
  check(debugOn.visible, '?debug=1 shows the overlay')

  // "No overlapping HUD" (goal SC2) is only checkable where a HUD exists: the debug strip runs along
  // the top edge, so a menu panel must stay entirely below it. The panel box is in logical pixels,
  // the strip is a DOM element in CSS pixels.
  const overlap = await page.evaluate(async () => {
    const api = window.__echoSkyRun
    api.openScreen('pause')
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
    const box = api.overlayBox()
    const strip = document.getElementById('debug-overlay')
    const scale = window.innerHeight / 224
    const rect = strip && !strip.hidden ? strip.getBoundingClientRect() : null
    return {
      visible: api.debug().visible,
      box,
      strip: rect ? { top: rect.top / scale, bottom: (rect.top + rect.height) / scale } : null,
    }
  })
  check(
    overlap.visible &&
      overlap.box !== null &&
      overlap.strip !== null &&
      (overlap.box.y >= overlap.strip.bottom || overlap.box.y + overlap.box.h <= overlap.strip.top),
    'the menu panel never overlaps the HUD strip',
    JSON.stringify(overlap),
  )

  // Every field the task names renders. The numeric check is per field rather than universal: the
  // run state, the power tier and the level id are text by design, and requiring a digit of them
  // would force the executor to fake a number.
  const REQUIRED_FIELDS = [
    'version', 'commit', 'level', 'lead', 'checkpoint', 'state',
    'fps', 'frame', 'p99', 'steps',
    'x', 'y', 'vx', 'vy',
    'grounded', 'power', 'charge', 'timer', 'speed',
  ]
  const TEXT_FIELDS = ['version', 'commit', 'level', 'checkpoint', 'state', 'grounded', 'power']
  const missing = REQUIRED_FIELDS.filter((field) => !(field in debugOn.fields))
  check(missing.length === 0, 'the overlay renders every field', `missing=${missing.join(',')}`)
  const nonNumeric = REQUIRED_FIELDS.filter((field) => !TEXT_FIELDS.includes(field)).filter(
    (field) => !/-?\d/.test(debugOn.fields[field] ?? ''),
  )
  check(nonNumeric.length === 0, 'every numeric field carries a numeric value', `not-numeric=${nonNumeric.join(',')}`)
  check(/-?\d/.test(debugOn.fields.p99 ?? ''), 'the p99 frame time is present', debugOn.fields.p99)

  const toggled = await page.evaluate(async () => {
    // A fresh load lands on the title; clear any card first — this check is about the overlay.
    window.__echoSkyRun.hideControls()
    const press = () => window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Backquote', bubbles: true }))
    press()
    await new Promise((resolve) => setTimeout(resolve, 80))
    const off = window.__echoSkyRun.debug().visible
    press()
    await new Promise((resolve) => setTimeout(resolve, 80))
    return { off, backOn: window.__echoSkyRun.debug().visible }
  })
  check(!toggled.off && toggled.backOn, 'backtick toggles the overlay', JSON.stringify(toggled))

  // The readout follows live state, not a constant. Two pinned spawns 40 px apart on both axes: a
  // hardcoded value cannot produce a 40 px delta on both.
  const fieldsAt = async (query) => {
    await page.goto(`${URL}${query}`, { waitUntil: 'load' })
    await page.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
    await page.waitForTimeout(200)
    return page.evaluate(() => window.__echoSkyRun.debug().fields)
  }
  const atA = await fieldsAt('?debug=1&freeze=1&x=100&y=200')
  const atB = await fieldsAt('?debug=1&freeze=1&x=140&y=160')
  check(
    Number(atB.x) - Number(atA.x) === 40 && Number(atA.y) - Number(atB.y) === 40,
    'x and y follow the pinned spawn',
    `${atA.x},${atA.y} -> ${atB.x},${atB.y}`,
  )

  // The overlay is on by default in the dev build, so a copy bound to P would take pause away exactly
  // where the level is played. P must still pause with the overlay up — only the hidden case was
  // covered before.
  const pauseWithOverlayUp = await page.evaluate(async () => {
    const api = window.__echoSkyRun
    // The controls card is up on a fresh load and swallows the first key.
    api.hideControls()
    api.resume()
    const before = api.paused()
    const press = () => window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyP', bubbles: true }))
    press()
    await new Promise((resolve) => setTimeout(resolve, 80))
    const during = api.paused()
    press()
    await new Promise((resolve) => setTimeout(resolve, 80))
    return { visible: api.debug().visible, before, during, after: api.paused() }
  })
  check(
    pauseWithOverlayUp.visible &&
      !pauseWithOverlayUp.before &&
      pauseWithOverlayUp.during &&
      !pauseWithOverlayUp.after,
    'P pauses and resumes while the overlay is visible',
    JSON.stringify(pauseWithOverlayUp),
  )

  // O copies the current spot as a spawn URL. The clipboard is the product path; the overlay's own
  // record is the fallback, because a headless browser may refuse the clipboard outright.
  // `URL` here is the page URL string, so the origin is built with the global constructor.
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write'], { origin: new globalThis.URL(URL).origin })
  // Walk Pip away from the spawn first: a copy that always returned the level start would pass the
  // round-trip check below without ever reading the player's position.
  await page.evaluate(() => {
    for (let i = 0; i < 40; i++) window.__echoSkyRun.step({ right: true })
  })
  await page.evaluate(() => window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyO', bubbles: true })))
  await page.waitForTimeout(150)
  const spawn = await page.evaluate(async () => ({
    copied: window.__echoSkyRun.debug().spawnUrl,
    clipboard: await navigator.clipboard.readText().catch(() => ''),
    spot: window.__echoSkyRun.state(),
  }))
  check(
    /\?level=1-1&x=-?\d+&y=-?\d+/.test(spawn.copied ?? ''),
    'O builds a debug-spawn URL',
    String(spawn.copied),
  )
  check(
    spawn.clipboard === spawn.copied,
    'O copies that URL to the clipboard',
    `${spawn.clipboard} vs ${spawn.copied}`,
  )

  // And the URL does what it says: the level starts Pip at that spot.
  await page.goto(spawn.copied, { waitUntil: 'load' })
  await page.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
  const spawned = await page.evaluate(() => window.__echoSkyRun.state())
  check(
    spawn.spot.x > 32 && Math.abs(spawned.x - spawn.spot.x) <= 2,
    'the spawn URL starts the level at that spot, not at the level start',
    `x ${spawned.x} vs ${spawn.spot.x}`,
  )

  // ---- death respawns, in the browser, with no key press -------------------------------------
  // Two pits, because the respawn point is the thing that changes: before the checkpoint Pip comes
  // back where he started, after it he comes back at the flag. The spawn URL sets the start, so the
  // second case only passes if the flag actually claimed the respawn. Run on the retired flat 1-1, which
  // has a pit on either side of its flag, and then on the 1-1 that ships.
  // `out` is played first: the way from the start to the pit's edge.
  const pitAt = async (level, x, y, out = []) => {
    await page.goto(`${URL}?level=${level}&x=${x}&y=${y}`, { waitUntil: 'load' })
    await page.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
    return page.evaluate((way) => {
      const game = window.__echoSkyRun
      const spawnX = game.spawnX()
      game.pause()
      let s = game.state()
      for (const input of way) s = game.step(input)
      let frames = 0
      for (; frames < 400 && s.deaths === 0; frames++) s = game.step({ right: true })
      // The frame the pit takes him is the frame he is already back — no key press, no delay.
      const backAtSpawn = Math.abs(s.x - spawnX) < 1
      // In control again: the very next input moves him.
      const next = game.step({ right: true })
      return { deaths: s.deaths, frames, spawnX, x: s.x, y: s.y, backAtSpawn, moved: next.x > s.x }
    }, out)
  }

  const pitBefore = await pitAt('test-old-1-1', 440, 176)
  check(pitBefore.deaths === 1, 'a pit kills Pip', JSON.stringify(pitBefore))
  check(
    pitBefore.backAtSpawn && pitBefore.moved,
    'before the checkpoint he is back at the start and in control, same frame',
    JSON.stringify(pitBefore),
  )

  const pitAfter = await pitAt('test-old-1-1', 600, 176)
  check(pitAfter.deaths === 1, 'the Echo gap kills Pip', JSON.stringify(pitAfter))
  check(
    Math.abs(pitAfter.x - 688) < 1 && pitAfter.moved,
    'after the checkpoint he comes back at the flag, not where he started',
    JSON.stringify(pitAfter),
  )

  // 1-1 has one pit (cols 40-47) and its first flag stands before it (col 36), claimed by passing its
  // column on its own floor. So the unclaimed case starts between the two; the claimed one starts on the well's
  // grass, comes out by the flag on an Echo and runs into the pit. He must not have to climb the well again.
  const flightBefore = await pitAt('1-1', 600, 306)
  check(
    flightBefore.deaths === 1 && flightBefore.spawnX === 600 && flightBefore.backAtSpawn && flightBefore.moved,
    "1-1's pit, no flag claimed: Pip is back at the start and in control, same frame",
    JSON.stringify(flightBefore),
  )
  const flightAfter = await pitAt('1-1', 583, 402, OUT_OF_THE_WELL)
  check(
    flightAfter.deaths === 1 &&
      flightAfter.spawnX === 583 &&
      Math.abs(flightAfter.x - 576) < 1 &&
      flightAfter.y < 20 * 16 &&
      flightAfter.moved,
    "1-1's pit, flag passed: Pip comes back at the flag, not where he started",
    JSON.stringify(flightAfter),
  )

  // ---- feel and performance budgets, measured on the live frame loop -------------------------
  await page.goto(URL, { waitUntil: 'load' })
  await page.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
  await page.evaluate(() => {
    window.__echoSkyRun.hideControls()
    window.__echoSkyRun.reset()
    window.__echoSkyRun.resume()
  })
  // Let the resume's own frames pass before the window opens. The window is 120 frames (~2 s), and a
  // slow CI runner carries the resume stall inside it — a single 250 ms frame then reads as a p99
  // failure on a run that is holding 60 Hz. Same treatment as the tile-view check below.
  await page.waitForTimeout(800)
  const timings = await measureFrames(page)
  check(
    holdsLimit(timings.work, PLAY_FRAME_LIMIT),
    "p99 of a frame's own work is under the 18 ms budget",
    describeFrames(timings),
  )

  // The check above has to be able to fail: with a delay as long as the limit in every frame, the
  // same rule on the same reading must say no.
  await page.evaluate((ms) => window.__echoSkyRun.slowFrames(ms), PLAY_FRAME_LIMIT.ms)
  const slowed = await measureFrames(page)
  await page.evaluate(() => window.__echoSkyRun.slowFrames(0))
  check(
    !holdsLimit(slowed.work, PLAY_FRAME_LIMIT),
    'an artificial 18 ms delay in every frame breaks the frame budget',
    describeFrames(slowed),
  )

  // Input-to-frame: a real key press must reach the fixed step within 3 rendered frames.
  const latency = await page.evaluate(async () => {
    const game = window.__echoSkyRun
    await new Promise((resolve) => requestAnimationFrame(resolve))
    const before = game.state().frames
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowRight', bubbles: true }))
    const rafs = await new Promise((resolve) => {
      let count = 0
      const tick = () => {
        count += 1
        if (game.state().frames > before) return resolve(count)
        if (count >= 20) return resolve(-1)
        requestAnimationFrame(tick)
      }
      requestAnimationFrame(tick)
    })
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'ArrowRight', bubbles: true }))
    return { rafs }
  })
  check(
    latency.rafs > 0 && latency.rafs <= 3,
    'a key press reaches the simulation within 3 frames',
    JSON.stringify(latency),
  )

  // ---- the debug spawn URL freezes the page, so a screenshot is a still frame ---------------
  await page.goto(`${URL}?level=1-1&x=600&y=306&freeze=1`, { waitUntil: 'load' })
  await page.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
  await page.evaluate(() => window.__echoSkyRun.hideControls())
  await page.waitForTimeout(250)
  const frozenA = await page.evaluate(() => ({
    frozen: window.__echoSkyRun.frozen(),
    paused: window.__echoSkyRun.paused(),
    frames: window.__echoSkyRun.state().frames,
  }))
  await page.waitForTimeout(400)
  const frozenB = await page.evaluate(() => window.__echoSkyRun.state().frames)
  check(
    frozenA.frozen && !frozenA.paused && frozenB === frozenA.frames,
    'freeze=1 holds the simulation without drawing the pause banner',
    JSON.stringify({ ...frozenA, after: frozenB }),
  )

  // ---- an unknown ?level= id says so instead of silently opening 1-1 --------------------------
  // The shell mounts the message and stops before the game starts, so no level runs and the id is
  // named on the page, with a link to the page without the level parameter. A silent fallback
  // would open 1-1 with the game running.
  const unknownPage = await browser.newPage({ viewport: { width: 960, height: 540 } })
  await unknownPage.goto(`${URL}?level=does-not-exist`, { waitUntil: 'load' })
  await unknownPage.waitForSelector('#unknown-level', { timeout: 10000 }).catch(() => null)
  const unknown = await unknownPage.evaluate(() => ({
    text: document.querySelector('#unknown-level')?.textContent ?? null,
    link: document.querySelector('#unknown-level a')?.getAttribute('href') ?? null,
    game: Boolean(window.__echoSkyRun),
  }))
  check(
    unknown.text !== null && unknown.text.includes('There is no level "does-not-exist".') && !unknown.game,
    'an unknown ?level= id says the level does not exist instead of opening 1-1',
    JSON.stringify(unknown),
  )
  check(
    unknown.link !== null && !unknown.link.includes('level='),
    'the unknown-level message links to the page without the level parameter',
    JSON.stringify({ link: unknown.link }),
  )
  await unknownPage.close()

  // ---- a sign's line shows at its board, and goes down at once when the level is left ----------
  // 5-2's board stands on the far bank behind the lamp: the line about the beetle comes up there with
  // the beetle alive, and goes down when Pip walks back over the crossing. Leaving the level — SKIP
  // LEVEL, QUIT, RESTART, the tile view — takes any line down at once, for every level (the 6 s
  // timeout is not waited out). A page of its own keeps this block's save and assist out of the rest.
  const HINT_TEXT = 'ghost with you: the beetle folds — ghost let go: it rises'
  const hintCtx = await browser.newContext({ viewport: { width: 960, height: 540 } })
  const hintPage = await hintCtx.newPage()
  const hintLine = () => hintPage.evaluate(() => document.querySelector('#echo-hint')?.textContent ?? null)
  const hintMenu = () => hintPage.evaluate(() => window.__echoSkyRun.menu() ?? null)
  const hintScreen = () => hintPage.evaluate(() => window.__echoSkyRun.screen())
  const hintFrames = () =>
    hintPage.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
  /** Pick the menu row with this label by walking down to it, then confirm it. */
  const hintPick = async (label) => {
    for (let i = 0; i < 14; i++) {
      const m = await hintMenu()
      if (m === null) return false
      if (m.items[m.index] === label) {
        await hintPage.keyboard.press('Space')
        await hintFrames()
        return true
      }
      await hintPage.keyboard.press('ArrowDown')
      await hintFrames()
    }
    return false
  }
  /** Open 5-2 at the lamp on the far bank and walk to the board: the line comes up. */
  const lineUp = async () => {
    await hintPage.goto(`${URL}?level=5-2&x=1938&y=320&freeze=1`, { waitUntil: 'load' })
    await hintPage.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
    await hintPage.evaluate(() => window.__echoSkyRun.hideControls())
    const before = await hintPage.evaluate(() => {
      const api = window.__echoSkyRun
      api.hold()
      return api.state()
    })
    const atBoard = await hintPage.evaluate(() => {
      const api = window.__echoSkyRun
      for (let i = 0; i < 40; i++) api.step({ right: true })
      return api.state()
    })
    await hintFrames()
    return { before, atBoard, line: await hintLine() }
  }
  const up = await lineUp()
  check(
    up.line === HINT_TEXT && up.atBoard.x >= 121 * 16 && up.atBoard.enemies === up.before.enemies,
    '5-2: the line about the beetle shows at the far bank board with the living beetle',
    JSON.stringify(up),
  )
  const backOver = await hintPage.evaluate(() => {
    const api = window.__echoSkyRun
    for (let i = 0; i < 80; i++) api.step({ left: true })
    return api.state()
  })
  await hintFrames()
  check(
    backOver.x < 117 * 16 && (await hintLine()) === null,
    '5-2: the line goes down when Pip walks back over the crossing',
    JSON.stringify({ x: backOver.x, line: await hintLine() }),
  )

  // SKIP LEVEL: the pause menu leads with it while an assist is on (INVINCIBLE switched on in settings).
  {
    const line = (await lineUp()).line
    await hintPage.keyboard.press('KeyP')
    await hintFrames()
    await hintPick('SETTINGS')
    const assistOn = await hintPick('INVINCIBLE OFF')
    await hintPage.keyboard.press('Escape')
    await hintFrames()
    const pause = await hintMenu()
    const skipped = await hintPick('SKIP LEVEL')
    check(
      line === HINT_TEXT && assistOn && pause?.items?.[0] === 'SKIP LEVEL' && skipped && (await hintScreen()) === 'tiles' && (await hintLine()) === null,
      'SKIP LEVEL takes the sign line down at once',
      JSON.stringify({ line, assistOn, pause: pause?.items, skipped, screen: await hintScreen(), after: await hintLine() }),
    )
  }

  // QUIT: the pause menu's last row leaves the level for the tile view.
  {
    const line = (await lineUp()).line
    await hintPage.keyboard.press('KeyP')
    await hintFrames()
    const quit = await hintPick('QUIT')
    check(
      line === HINT_TEXT && quit && (await hintScreen()) === 'tiles' && (await hintLine()) === null,
      'QUIT takes the sign line down at once',
      JSON.stringify({ line, quit, screen: await hintScreen(), after: await hintLine() }),
    )
  }

  // RESTART: a new run of the level starts from a clean level; the last run's line does not stay.
  {
    const line = (await lineUp()).line
    await hintPage.keyboard.press('KeyP')
    await hintFrames()
    const restarted = await hintPick('RESTART')
    check(
      line === HINT_TEXT && restarted && (await hintScreen()) === 'level' && (await hintLine()) === null,
      'RESTART takes the sign line down at once',
      JSON.stringify({ line, restarted, screen: await hintScreen(), after: await hintLine() }),
    )
  }

  // A level change: leaving for the tile view and starting another level.
  {
    const line = (await lineUp()).line
    await hintPage.evaluate(() => window.__echoSkyRun.openScreen('tiles'))
    await hintFrames()
    const afterLeave = await hintLine()
    await hintPage.keyboard.press('Space') // the focused tile starts
    await hintFrames()
    check(
      line === HINT_TEXT && afterLeave === null && (await hintScreen()) === 'level' && (await hintLine()) === null,
      'a level change takes the sign line down at once',
      JSON.stringify({ line, afterLeave, screen: await hintScreen(), after: await hintLine() }),
    )
  }
  await hintCtx.close()

  // ---- style C: what goal SC2 lists as defects, and that the juice is actually wired ----------
  // Every probe reads the real canvases. The play canvas is logical pixels (viewW × 224); the
  // painted #sky canvas is BG_SCALE (3) times that.
  // The exact-pixel probes run on the retired flat 1-1: one screen tall, so world and screen rows are the
  // same, and drawn in the base theme the numbers below were measured on.
  await openFrozen('?level=test-old-1-1&x=236&y=178')
  const layers = await page.evaluate(() => {
    const sky = document.querySelector('#sky')
    const game = document.querySelector('#game')
    return {
      order: sky && game ? Boolean(sky.compareDocumentPosition(game) & Node.DOCUMENT_POSITION_FOLLOWING) : false,
      pixelated: game ? game.style.imageRendering : '',
      coverage: window.__echoSkyRun.layers(),
    }
  })
  check(layers.order, 'the painted #sky canvas sits under the pixel #game canvas', JSON.stringify(layers.order))
  check(layers.pixelated === 'pixelated', 'the play canvas keeps image-rendering: pixelated', layers.pixelated)
  check(
    layers.coverage.length === 3 && layers.coverage.every((l) => l.above >= 20000 && l.below === 0),
    'three parallax layers paint, and none of them below the haze line',
    JSON.stringify(layers.coverage),
  )

  // Seams: every pixel of every solid tile in view is opaque.
  const seams = await page.evaluate(() => {
    const api = window.__echoSkyRun
    const game = document.querySelector('#game')
    const ctx = game.getContext('2d')
    const { data } = ctx.getImageData(0, 0, game.width, game.height)
    const camX = api.cameraX()
    const tiles = api.tiles()
    let holes = 0
    let checked = 0
    for (let row = 0; row < tiles.length; row++) {
      for (let col = 0; col < tiles[row].length; col++) {
        if (tiles[row][col] !== '#') continue
        const x0 = col * 16 - camX
        if (x0 + 16 <= 0 || x0 >= game.width) continue
        for (let y = row * 16; y < row * 16 + 16; y++) {
          for (let x = Math.max(0, x0); x < Math.min(game.width, x0 + 16); x++) {
            checked++
            if (data[(y * game.width + x) * 4 + 3] !== 255) holes++
          }
        }
      }
    }
    return { holes, checked }
  })
  check(seams.checked > 1000 && seams.holes === 0, 'no seams: every solid tile pixel is opaque', JSON.stringify(seams))

  // Drawn into a tile: Pip and the Gear-Goomba, standing, have their lowest outline row on the
  // ground's top row minus one (y = 191) — never inside the tile. The scan runs the full height:
  // ground tiles carry no outline ink (only an open underside does, and 1-1's ground runs off the
  // bottom), so any outline pixel at y ≥ 192 in these columns is a sprite drawn into the ground.
  const feet = await page.evaluate(() => {
    const api = window.__echoSkyRun
    const game = document.querySelector('#game')
    const { data } = game.getContext('2d').getImageData(0, 0, game.width, game.height)
    const camX = api.cameraX()
    const lowestOutline = (e) => {
      let lowest = -1
      for (let y = 0; y < game.height; y++) {
        for (let x = Math.max(0, Math.floor(e.x - camX) - 2); x < Math.min(game.width, Math.ceil(e.x + e.w - camX) + 2); x++) {
          const i = (y * game.width + x) * 4
          if (data[i] === 0x2a && data[i + 1] === 0x1e && data[i + 2] === 0x14) lowest = Math.max(lowest, y)
        }
      }
      return lowest
    }
    return api
      .elements()
      .filter((e) => e.name === 'pip' || e.name === 'gear-goomba')
      .map((e) => ({ name: e.name, lowest: lowestOutline(e) }))
  })
  check(
    feet.length === 2 && feet.every((f) => f.lowest === 191),
    'Pip and the Gear-Goomba stand on the ground, not in it (lowest outline row 191)',
    JSON.stringify(feet),
  )

  const valleySeams = await flightSeams('?level=1-1&x=900&y=322')
  const roofSeams = await flightSeams('?level=1-1&x=800&y=66')
  check(
    valleySeams.camY > roofSeams.camY &&
      [valleySeams, roofSeams].every((s) => s.checked > 1000 && s.holes === 0),
    '1-1 has no seams at two camera heights: solid tiles are opaque but for their rounded outer corners',
    JSON.stringify({ valleySeams, roofSeams }),
  )

  // Pip beside the gallery's Gear-Goomba, both on the grass at world row 256, with the camera scrolled
  // down. Earth carries no outline ink, so any below row 255 is a sprite drawn into the ground.
  await openFrozen('?level=1-1&x=440&y=242')
  const flightFeet = await page.evaluate(() => {
    const api = window.__echoSkyRun
    const game = document.querySelector('#game')
    const { data } = game.getContext('2d').getImageData(0, 0, game.width, game.height)
    const camX = api.cameraX()
    const camY = api.cameraY()
    const lowestOutline = (e) => {
      let lowest = -1
      for (let y = 0; y < game.height; y++) {
        for (let x = Math.max(0, Math.floor(e.x - camX) - 2); x < Math.min(game.width, Math.ceil(e.x + e.w - camX) + 2); x++) {
          const i = (y * game.width + x) * 4
          if (data[i] === 0x2a && data[i + 1] === 0x1e && data[i + 2] === 0x14) lowest = Math.max(lowest, y + camY)
        }
      }
      return lowest
    }
    // The aqueduct's three walkers are in view too, on another storey: keep the one beside Pip.
    const feet = api
      .elements()
      .filter((e) => e.name === 'pip' || (e.name === 'gear-goomba' && e.y + e.h === 256))
      .map((e) => ({ name: e.name, lowest: lowestOutline(e) }))
    return { camY, feet }
  })
  check(
    flightFeet.camY > 0 && flightFeet.feet.length === 2 && flightFeet.feet.every((f) => f.lowest === 255),
    'on 1-1 Pip and a Gear-Goomba stand on the ground, not in it (lowest outline world row 255)',
    JSON.stringify(flightFeet),
  )

  // Background in a gap: behind the Echo gap, below the ground's top, only the sky gradient shows.
  // `cols` are the gap's and `top` is the world row its ground starts at; `sky` is the colour each screen
  // row must have, the base sky's unless given. Nothing may be drawn in it on the play canvas either.
  const skyInGap = async (query, { cols, top, sky: want = null }) => {
    await openFrozen(query)
    return page.evaluate(({ cols, top, want: given }) => {
      const api = window.__echoSkyRun
      const sky = document.querySelector('#sky')
      const k = sky.height / 224
      const { data } = sky.getContext('2d').getImageData(0, 0, sky.width, sky.height)
      const game = document.querySelector('#game')
      const front = game.getContext('2d').getImageData(0, 0, game.width, game.height).data
      const camX = api.cameraX()
      const fromY = top * 16 - api.cameraY()
      let worst = 0
      let samples = 0
      let drawn = 0
      for (let col = cols[0]; col <= cols[1]; col++) {
        const x = col * 16 + 8 - camX
        const sx = Math.round(x * k)
        if (sx < 0 || sx >= sky.width) continue
        for (let y = fromY; y < 224; y += 2) {
          const i = (Math.round((y + 0.5) * k) * sky.width + sx) * 4
          const want = given === null ? api.skyAt(y + 0.5) : given[y]
          for (let c = 0; c < 3; c++) worst = Math.max(worst, Math.abs(data[i + c] - want[c]))
          if (front[(y * game.width + x) * 4 + 3] !== 0) drawn++
          samples++
        }
      }
      return { worst, samples, drawn, fromY }
    }, { cols, top, want })
  }
  const gap = await skyInGap('?level=test-old-1-1&x=770&y=178', { cols: [51, 61], top: 12 })
  check(gap.samples > 20 && gap.worst <= 6 && gap.drawn === 0, 'a gap shows only the sky gradient (±6 per channel)', JSON.stringify(gap))

  // The same behind the leap over 1-1's pit, seen from its near side with the meadow kit's own sky. 1-2 has
  // no pit, so there is no gap to look through.
  const flightGap = await skyInGap('?level=1-1&x=600&y=306', { cols: [40, 47], top: 20, sky: MEADOW_SKY })
  check(
    flightGap.samples > 20 && flightGap.worst <= 6 && flightGap.drawn === 0,
    "behind the leap over 1-1's pit only the meadow sky shows (±6 per channel)",
    JSON.stringify(flightGap),
  )

  // Flicker, standing: with the live loop running and Pip still, the ground band never changes.
  await page.goto(`${URL}?level=1-1&x=40&y=306`, { waitUntil: 'load' })
  await page.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
  const standing = await page.evaluate(async () => {
    const api = window.__echoSkyRun
    api.hideControls()
    api.resume()
    const game = document.querySelector('#game')
    const ctx = game.getContext('2d')
    const band = () => Array.from(ctx.getImageData(0, 192, game.width, 32).data).join(',')
    await new Promise((r) => setTimeout(r, 300))
    const first = band()
    let changed = 0
    for (let i = 0; i < 10; i++) {
      await new Promise((r) => requestAnimationFrame(r))
      if (band() !== first) changed++
    }
    return { changed }
  })
  check(standing.changed === 0, 'no flicker while standing: the ground band holds over 10 frames', JSON.stringify(standing))

  // Flicker, running: frame to frame, the ground band only shifts by the camera's own move. On the old flat
  // 1-1, and then on the shipped levels, each from a spot where the camera moves for nearly
  // the whole window while Pip runs right.
  //
  // `fixed` steps the run through the seam — one fixed step per drawn frame (`step` then `hold`), as
  // the 1-3 and 1-4 flicker checks do — for the spot where holding the key in real time ran Pip into a
  // gap on a slow runner: the old 1-1's small gap (cols 28-30) is 328 px from the spawn, and a slow
  // runner's 500 ms + 30 frames of holding right reached it and died inside the window, the death's
  // shake and the camera's catch-up to the spawn moving the band. The shipped levels stay on the live
  // loop with the real key, so one flicker check still watches the normal game loop.
  const flickerRunning = async (query, floorRow, height, toCol = Infinity, fixed = false) => {
    await page.goto(`${URL}${query}`, { waitUntil: 'load' })
    await page.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
    await page.evaluate(async () => {
      window.__echoSkyRun.hideControls()
      window.__echoSkyRun.resume()
      await new Promise((r) => setTimeout(r, 300))
    })
    return page.evaluate(
      async ({ floorRow, height, toX, fixed }) => {
        const api = window.__echoSkyRun
        const game = document.querySelector('#game')
        const ctx = game.getContext('2d')
        const W = game.width
        // The band is the ground's world rows `floorRow` on, read where the camera drew them. It
        // follows its world rows on every frame, so the same row of two bands is the same world row
        // even when the camera's y moved (its vertical look eases after a spawn).
        const bandAt = (cam) => ctx.getImageData(0, floorRow * 16 - cam.y, W, height).data
        // Pixels of the previous band that differ from this one shifted by `shift`; the bands hold the
        // same world rows, so only the camera's horizontal move shifts one against the other. A pixel
        // transparent in both bands is the sky showing through and is not compared; a pixel painted in
        // either band is counted, so a tile that vanishes is a mismatch and `n` counts paint only.
        const compare = (prevData, data, shift, limit) => {
          let bad = 0
          let n = 0
          const from = Math.max(0, -shift)
          const to = Math.min(W, W - shift, limit)
          for (let y = 0; y < height; y++) {
            for (let x = from; x < to; x++) {
              const a = (y * W + x + shift) * 4
              const b = (y * W + x) * 4
              if (prevData[a + 3] === 0 && data[b + 3] === 0) continue
              n++
              if (
                prevData[a] !== data[b] ||
                prevData[a + 1] !== data[b + 1] ||
                prevData[a + 2] !== data[b + 2] ||
                prevData[a + 3] !== data[b + 3]
              ) {
                bad++
              }
            }
          }
          return { bad, n }
        }
        if (!fixed) window.dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowRight', bubbles: true }))
        if (!fixed) await new Promise((r) => setTimeout(r, 500))
        // A fixed run-up gets Pip to full speed and the camera following, so the measured frames all
        // move as they did after the old 500 ms hold; with 30 + 30 steps from x=120 the run ends at
        // about x=229, still 219 px short of the old 1-1's small gap.
        if (fixed) {
          for (let i = 0; i < 30; i++) {
            api.step({ right: true })
            api.hold()
            await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
          }
        }
        let prev = null
        let mismatched = 0
        let compared = 0
        let moved = 0
        let lastLimit = 0
        for (let i = 0; i < 30; i++) {
          if (fixed) {
            api.step({ right: true })
            api.hold()
            await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
          } else {
            await new Promise((r) => requestAnimationFrame(r))
          }
          // Read the camera the canvas was actually drawn at, not the live camera: the render loop can
          // advance the camera after it draws, and pairing that newer value with the older pixels
          // reports a one-pixel shift the camera never made. If a frame is drawn between the pixel grab
          // and the camera read, skip it — the sample cannot be attributed to a single frame.
          const before = { x: api.drawnCameraX(), y: api.drawnCameraY() }
          const data = bandAt(before)
          const after = { x: api.drawnCameraX(), y: api.drawnCameraY() }
          if (before.x !== after.x || before.y !== after.y) continue
          if (prev) {
            const d = before.x - prev.cam.x
            if (d !== 0) moved++
            // Every pixel of the band, every channel, shifted by the camera's own move. The drawn
            // camera is rounded to whole pixels, while a frame is drawn at the camera's unrounded
            // position, so the band's true horizontal shift can be `d` or one pixel either side of
            // it; take the best of the three. A build that repaints the ground for any other
            // reason — the flicker this check exists to catch — still mismatches on all three shifts.
            let best = Infinity
            const limit = toX - before.x
            lastLimit = limit
            for (const shift of [d - 1, d, d + 1]) {
              const { bad, n } = compare(prev.data, data, shift, limit)
              if (shift === d) compared += n
              if (bad < best) best = bad
            }
            mismatched += best
          }
          prev = { cam: before, data }
        }
        if (!fixed) window.dispatchEvent(new KeyboardEvent('keyup', { code: 'ArrowRight', bubbles: true }))
        // Counter-proof: the same comparison rejects a band that moved 2 px against the camera — one
        // pixel more than the rounding allowance — so a real repaint still fails it. The shifted copy
        // is made from the band's own pixels (the last two columns repeat the edge, no transparent
        // edge is injected), it is compared over the same columns as the live comparison, and only
        // painted pixels count: a uniform band gives no mismatch and the control fails.
        let control = 0
        let controlCompared = 0
        if (prev && lastLimit > 0) {
          const shifted = new Uint8ClampedArray(prev.data.length)
          for (let y = 0; y < height; y++) {
            for (let x = 0; x < W; x++) {
              const to = (y * W + x) * 4
              const from = (y * W + Math.min(x + 2, W - 1)) * 4
              shifted[to] = prev.data[from]
              shifted[to + 1] = prev.data[from + 1]
              shifted[to + 2] = prev.data[from + 2]
              shifted[to + 3] = prev.data[from + 3]
            }
          }
          const results = [-1, 0, 1].map((shift) => compare(prev.data, shifted, shift, lastLimit))
          control = Math.min(...results.map((r) => r.bad))
          controlCompared = results[1].n
        }
        return { moved, compared, mismatched, deaths: api.state().deaths, control, controlCompared }
      },
      { floorRow, height, toX: Math.min(toCol * 16, 1e6), fixed },
    )
  }
  // The band starts at the floor he runs on. On 1-2 it is that one row, up to col 50: the mill's cogs turn
  // behind the rest, and that is no flicker.
  for (const [name, query, floorRow, height, toCol, fixed] of [
    ['the old 1-1', '?level=test-old-1-1&x=120&y=178', 12, 32, Infinity, true],
    ["1-1's valley floor", '?level=1-1&x=870&y=322', 21, 32],
    ["1-2's street", '?level=1-2&x=512&y=194', 13, 16, 50],
  ]) {
    const running = await flickerRunning(query, floorRow, height, toCol, fixed === true)
    check(
      running.moved > 5 && running.compared > 1000 && running.mismatched === 0,
      `no flicker while running on ${name}: the ground band moves only with the camera`,
      JSON.stringify(running),
    )
    check(
      running.deaths === 0,
      `no death inside the flicker window on ${name}: a death would move the band and hide a flicker`,
      JSON.stringify({ deaths: running.deaths }),
    )
    check(
      running.control > 0 && running.controlCompared > 0,
      `the flicker comparison rejects a band that moved 2 px against the camera on ${name}`,
      JSON.stringify({ control: running.control, controlCompared: running.controlCompared }),
    )
  }

  // Juice wiring, on the live loop: a stomp holds the fixed step for exactly 3 steps.
  await page.goto(`${URL}?level=1-1&x=464&y=200`, { waitUntil: 'load' })
  await page.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
  const stomp = await page.evaluate(async () => {
    const api = window.__echoSkyRun
    api.hideControls()
    const before = api.juice().heldSteps
    api.resume()
    for (let i = 0; i < 180 && api.state().score === 0; i++) await new Promise((r) => requestAnimationFrame(r))
    for (let i = 0; i < 12; i++) await new Promise((r) => requestAnimationFrame(r))
    return { score: api.state().score, held: api.juice().heldSteps - before }
  })
  check(stomp.score > 0 && stomp.held === 3, 'a stomp holds the live fixed step for exactly 3 steps', JSON.stringify(stomp))

  // A death: the screen shakes for 1–8 frames, the pop holds ≤ 16 steps, control is back within 18.
  // Pip starts on the ground just before the small gap and walks into it; the spawn URL makes that
  // ground spot the respawn, so he dies exactly once.
  //
  // Playwright drives this page's clock, 16 ms and so at most one fixed step per picture. On the real clock a
  // slow picture holds several steps, and the check read 16 to 20 on a game that answers after 17 every time.
  const deathPage = await browser.newPage({ viewport: { width: 960, height: 540 } })
  deathPage.on('pageerror', (err) => errors.push(`death: ${err}`))
  deathPage.on('console', (msg) => msg.type() === 'error' && errors.push(`death: ${msg.text()}`))
  await deathPage.clock.install({ time: 0 })
  await deathPage.goto(`${URL}?level=1-1&x=600&y=306`, { waitUntil: 'load' })
  await deathPage.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
  await deathPage.clock.pauseAt(60000)
  const readDeath = () => deathPage.evaluate(() => {
    const s = window.__echoSkyRun.state()
    const j = window.__echoSkyRun.juice()
    return { deaths: s.deaths, frames: s.frames, x: s.x, held: j.heldSteps, shaking: j.shakeX !== 0 || j.shakeY !== 0 ? j.shake : 0, shift: Math.max(Math.abs(j.shakeX), Math.abs(j.shakeY)) }
  })
  let now = await readDeath()
  const death = { deaths: 0, held: 0, shakeSteps: 0, peak: 0, controlSteps: -1, stepsPerPicture: 0 }
  const nextPicture = async () => {
    const last = now
    await deathPage.clock.runFor(16)
    now = await readDeath()
    death.stepsPerPicture = Math.max(death.stepsPerPicture, now.frames + now.held - last.frames - last.held)
  }
  await deathPage.evaluate(() => {
    window.__echoSkyRun.hideControls()
    window.__echoSkyRun.resume()
  })
  // Right stays held through the death: control is back on the first fixed step that moves Pip off his respawn
  // spot. Counted in fixed steps, simulated ones plus held ones, from the death. The shake (8 steps) falls
  // entirely inside the hold; its length is read as steps remaining.
  await deathPage.keyboard.down('ArrowRight')
  for (let i = 0; i < 240 && now.deaths === 0; i++) await nextPicture()
  const atDeath = now
  for (let i = 0; i < 60 && death.controlSteps < 0; i++) {
    death.shakeSteps = Math.max(death.shakeSteps, now.shaking)
    death.peak = Math.max(death.peak, now.shift)
    if (now.x > atDeath.x + 0.01) {
      death.controlSteps = now.frames - atDeath.frames + (now.held - atDeath.held)
      death.held = now.held - atDeath.held
    } else await nextPicture()
  }
  death.deaths = now.deaths
  await deathPage.close()
  check(
    death.deaths === 1 && death.shakeSteps >= 1 && death.shakeSteps <= 8 && death.peak <= 2,
    'a death shakes the screen for 1–8 steps, at most 2 px',
    JSON.stringify(death),
  )
  check(
    death.held > 0 && death.held <= 16 && death.controlSteps > 0 && death.controlSteps <= 18 && death.stepsPerPicture === 1,
    'the death pop holds ≤ 16 steps, and Pip answers the stick within 18 steps of dying',
    JSON.stringify(death),
  )

  // The timer ring is drawn and drains: its bright segments at placement against 120 steps later.
  const timerRing = async (query) => {
    await openFrozen(query)
    return page.evaluate(() => {
      const api = window.__echoSkyRun
      const game = document.querySelector('#game')
      const ctx = game.getContext('2d')
      const lit = () => {
        const box = api.elements().find((e) => e.name === 'echo-ring')
        if (!box) return -1
        const camX = api.cameraX()
        const { data } = ctx.getImageData(Math.round(box.x - camX), Math.round(box.y - api.cameraY()), box.w, box.h)
        let n = 0
        for (let i = 0; i < data.length; i += 4) if (data[i] === 0xe9 && data[i + 1] === 0xfb && data[i + 2] === 0xff) n++
        return n
      }
      const full = lit()
      for (let i = 0; i < 120; i++) api.step({})
      api.hold()
      return new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve({ full, half: lit() }))),
      )
    })
  }
  // On the shipped levels the Echo hangs where it is needed: over 1-1's pit, and in 1-2's first gear.
  for (const [name, query] of [
    ['the old 1-1', '?level=test-old-1-1&x=760&y=178&echo=880,100'],
    ["1-1's pit", '?level=1-1&x=600&y=306&echo=670,262'],
    ["1-2's first gear", '?level=1-2&x=240&y=242&echo=208,196'],
  ]) {
    const ring = await timerRing(query)
    check(
      ring.full > 0 && ring.half > 0 && ring.half / ring.full >= 0.3 && ring.half / ring.full <= 0.7,
      `the Echo timer ring at ${name} is drawn and halves as the Echo ages 120 of its 240 frames`,
      JSON.stringify(ring),
    )
  }

  // Squash, stretch and dust, through the same advance() the loop uses.
  await page.goto(`${URL}?level=1-1&x=40&y=306`, { waitUntil: 'load' })
  await page.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
  const squash = await page.evaluate(() => {
    const api = window.__echoSkyRun
    api.hideControls()
    api.pause()
    for (let i = 0; i < 30 && !api.state().grounded; i++) api.step({})
    api.step({ jump: true, jumpPressed: true })
    const stretch = api.juice()
    let landed = api.juice()
    for (let i = 0; i < 120; i++) {
      const s = api.step({})
      if (s.grounded) {
        landed = api.juice()
        break
      }
    }
    return { stretchSy: stretch.sy, landSy: landed.sy, dust: landed.dust }
  })
  check(
    squash.stretchSy > 1 && squash.landSy < 1 && squash.dust > 0,
    'a jump stretches Pip, a landing squashes him and kicks up dust',
    JSON.stringify(squash),
  )

  }

  if (inPart(2)) {
  // ---- sound (spec § 9 Sound, goal SC3) ------------------------------------------------------
  // Every page below loads with ?audiolog=1. The traces are pooled across pages: the union must hold
  // all 17 events 1-1 can raise, each started on the effects bus (played: true) with its own recipe.
  const SOUND_EVENTS = [
    'jump', 'land', 'echo-place', 'echo-expire', 'echo-refuse', 'stomp', 'block', 'mushroom-appear',
    'mushroom-collect', 'shell-kick', 'power-down', 'death', 'checkpoint', 'goal', 'ui-open', 'ui-close',
    'ui-tick',
    // World 1's new entities, driven by the `world1-new` fixture scene below.
    'spike-beetle', 'gust-wing', 'chaser-bot', 'nimbus', 'piston', 'piston-warn', 'windmill', 'echo-door',
    'echo-switch',
  ]
  const trace = []
  const audioState = () => page.evaluate(() => window.__echoSkyRun.audio())
  const keepTrace = async () => {
    const a = await audioState()
    if (a.log) trace.push(...a.log)
  }
  const openAudioPage = async (query = '') => {
    await page.goto(`${URL}?audiolog=1${query}`, { waitUntil: 'load' })
    await page.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
  }
  /** Poll a bus level in the page for up to `ms`; returns the max, or the min when `want` is 'min'. */
  const busLevel = (bus, ms, want = 'max') =>
    page.evaluate(
      ({ bus, ms, want }) =>
        new Promise((resolve) => {
          const api = window.__echoSkyRun
          const t0 = performance.now()
          let best = want === 'max' ? 0 : Infinity
          const tick = () => {
            const v = api.audio().levels[bus]
            best = want === 'max' ? Math.max(best, v) : Math.min(best, v)
            if (performance.now() - t0 >= ms) return resolve(best)
            requestAnimationFrame(tick)
          }
          tick()
        }),
      { bus, ms, want },
    )
  /** Time until a bus falls below `level`, polled per frame up to `ms`; -1 when it never does. */
  const quietWithin = (bus, level, ms) =>
    page.evaluate(
      ({ bus, level, ms }) =>
        new Promise((resolve) => {
          const api = window.__echoSkyRun
          const t0 = performance.now()
          const tick = () => {
            const dt = performance.now() - t0
            if (api.audio().levels[bus] < level) return resolve(Math.round(dt))
            if (dt >= ms) return resolve(-1)
            requestAnimationFrame(tick)
          }
          tick()
        }),
      { bus, level, ms },
    )

  // Locked until a gesture, then the first input's own sound plays.
  await openAudioPage()
  const locked = await audioState()
  check(
    locked.state === 'locked' && !locked.unlocked,
    'before any input the sound engine is locked, with no AudioContext',
    JSON.stringify({ state: locked.state, unlocked: locked.unlocked }),
  )
  // The first press is START on the title: it closes the title into the level, so it raises `ui-close`
  // — and that sound has to play, not be dropped by the unlock that happens in the same press. The
  // effects are rendered in the background while the page loads, and a sound raised before they exist
  // waits for them; on a slow runner that took longer than the 300 ms below, so wait for the render.
  await page.waitForFunction(() => window.__echoSkyRun.audio().ready, null, { timeout: 30000 })
  await page.keyboard.press('Space')
  await page.waitForTimeout(300)
  const unlocked = await audioState()
  const firstSound = (unlocked.log ?? []).find((e) => e.event === 'ui-close')
  check(
    unlocked.unlocked && unlocked.state === 'running',
    'the first key unlocks audio: the context is running',
    JSON.stringify({ state: unlocked.state }),
  )
  check(
    firstSound?.played === true && firstSound.recipe === 'ui-close',
    'the sound that first key raised was played, not dropped',
    JSON.stringify(firstSound ?? null),
  )
  await page.waitForFunction(() => window.__echoSkyRun.audio().ready, null, { timeout: 10000 })

  // A real jump, in real time, reaches the effects bus. The analyser sits before the volume gain.
  await page.evaluate(() => {
    window.__echoSkyRun.reset()
    window.__echoSkyRun.resume()
  })
  await page.waitForTimeout(400)
  const preJump = await busLevel('effects', 120, 'min')
  await page.keyboard.down('ArrowUp')
  const jumpLevel = await busLevel('effects', 150)
  await page.keyboard.up('ArrowUp')
  check(
    preJump < 0.01 && jumpLevel >= 0.05,
    'a real jump sounds on the effects bus within 150 ms (silent before it)',
    JSON.stringify({ preJump, jumpLevel }),
  )

  // The music plays while the game runs, and the frame budget holds with it on.
  const musicOn = await busLevel('music', 1500)
  check(musicOn >= 0.05, 'the world 1 music plays while the game runs', `peak=${musicOn.toFixed(3)}`)
  const audioTimings = await measureFrames(page)
  check(
    holdsLimit(audioTimings.work, PLAY_FRAME_LIMIT),
    "p99 of a frame's own work stays under 18 ms with the music and effects running",
    describeFrames(audioTimings),
  )

  // Pause: the music stops within 500 ms and its position freezes; resume picks up where it stopped.
  await page.keyboard.press('Escape')
  const pauseQuietMs = await quietWithin('music', 0.005, 500)
  const tPaused = (await audioState()).musicTime
  await page.waitForTimeout(500)
  const tStill = (await audioState()).musicTime
  check(
    pauseQuietMs >= 0 && Math.abs(tStill - tPaused) < 1e-6,
    'pausing stops the music within 500 ms and freezes its position',
    JSON.stringify({ pauseQuietMs, tPaused, tStill }),
  )

  // The volume sliders, driven with the pad-reachable keys only: the D-pad moves the selection and
  // ←/→ moves a slider. They live on the settings screen now, two rows below the pause menu's top.
  const menuShown = await audioState()
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Space')
  await page.keyboard.press('ArrowLeft')
  await page.keyboard.press('ArrowLeft')
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('ArrowRight')
  await page.waitForTimeout(150)
  const adjusted = await audioState()
  const pauseLines = await page.evaluate(() => window.__echoSkyRun.overlayLines())
  check(
    menuShown.menu.open &&
      adjusted.volumes.music === 0.3 &&
      adjusted.volumes.effects === 0.9 &&
      Math.abs(adjusted.gains.music - 0.3) < 1e-6 &&
      Math.abs(adjusted.gains.effects - 0.9) < 1e-6 &&
      pauseLines.includes('MUSIC 30') &&
      pauseLines.includes('EFFECTS 90'),
    'the D-pad and ←/→ set both volume bars, and the bus gains follow',
    JSON.stringify({ volumes: adjusted.volumes, gains: adjusted.gains, pauseLines }),
  )

  // Two backs: settings → pause, pause → the level.
  await page.keyboard.press('Escape')
  await page.keyboard.press('Escape')
  await page.waitForTimeout(300)
  const tResumed = (await audioState()).musicTime
  const musicBack = await busLevel('music', 1000)
  check(
    tResumed > tPaused && tResumed < tPaused + 1 && musicBack >= 0.05,
    'resuming continues the music from where it paused',
    JSON.stringify({ tPaused, tResumed, musicBack }),
  )

  // A hidden tab stops the music and suspends the context; showing the tab brings it back.
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true })
    document.dispatchEvent(new Event('visibilitychange'))
  })
  const hiddenQuietMs = await quietWithin('music', 0.005, 500)
  await page.waitForTimeout(300)
  const hiddenState = (await audioState()).state
  check(
    hiddenQuietMs >= 0 && hiddenState === 'suspended',
    'a hidden tab silences the music within 500 ms and suspends the AudioContext',
    JSON.stringify({ hiddenQuietMs, hiddenState }),
  )
  await page.evaluate(() => {
    delete document.hidden
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await page.waitForTimeout(300)
  check((await audioState()).state === 'running', 'showing the tab again resumes the AudioContext')
  await keepTrace()

  // Coming back to a hidden tab does not advance the run before anything is drawn (point 11): the
  // first visible frame advances nothing, whatever timestamp it carries, so the pre-hide position
  // and timer are preserved even after animation frames stopped for 250 ms and the first callback
  // arrives 250 ms after the tab is visible again.
  const hiddenReturn = await page.evaluate(async () => {
    const api = window.__echoSkyRun
    api.reset()
    api.resume()
    api.hideControls()
    // Jump: the run is mid-air when the tab is hidden.
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', key: ' ', bubbles: true, cancelable: true }))
    await new Promise((r) => setTimeout(r, 90))
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Space', key: ' ', bubbles: true }))
    const before = api.state()
    // Animation frames stop while hidden: hold the next callback instead of running it.
    const realRaf = window.requestAnimationFrame
    let held = null
    window.requestAnimationFrame = (cb) => {
      held = cb
      return 0
    }
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true })
    document.dispatchEvent(new Event('visibilitychange'))
    await new Promise((r) => setTimeout(r, 250))
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => false })
    document.dispatchEvent(new Event('visibilitychange'))
    delete document.hidden
    // A delayed first animation callback: it arrives 250 ms after the tab became visible again.
    await new Promise((r) => setTimeout(r, 250))
    let drew = false
    window.requestAnimationFrame = (cb) => {
      drew = true
      return realRaf(cb)
    }
    if (held !== null) held(performance.now())
    window.requestAnimationFrame = realRaf
    const after = api.state()
    return {
      midAir: !before.grounded,
      delivered: held !== null,
      drew,
      before: { x: before.x, y: before.y, frames: before.frames },
      after: { x: after.x, y: after.y, frames: after.frames },
    }
  })
  check(
    hiddenReturn.midAir &&
      hiddenReturn.delivered &&
      hiddenReturn.drew &&
      hiddenReturn.after.frames === hiddenReturn.before.frames &&
      hiddenReturn.after.y === hiddenReturn.before.y &&
      hiddenReturn.after.x === hiddenReturn.before.x,
    'coming back to a hidden tab preserves the pre-hide position and timer on the first late frame',
    JSON.stringify(hiddenReturn),
  )
  // The credits' clock excludes the hidden time too and resumes only on the first drawn frame: it
  // stands still while hidden and while the tab is visible again but nothing has been drawn, and
  // moves again once a frame is drawn.
  const creditsHidden = await page.evaluate(async () => {
    const api = window.__echoSkyRun
    api.startEnding()
    await new Promise((r) => setTimeout(r, 120))
    const before = api.ending()?.clock ?? null
    const realRaf = window.requestAnimationFrame
    let held = null
    window.requestAnimationFrame = (cb) => {
      held = cb
      return 0
    }
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true })
    document.dispatchEvent(new Event('visibilitychange'))
    await new Promise((r) => setTimeout(r, 300))
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => false })
    document.dispatchEvent(new Event('visibilitychange'))
    delete document.hidden
    // Visible again, no frame drawn for 250 ms: the clock must still stand where it was.
    await new Promise((r) => setTimeout(r, 250))
    const undrawn = api.ending()?.clock ?? null
    window.requestAnimationFrame = realRaf
    if (held !== null) held(performance.now())
    await new Promise((r) => setTimeout(r, 250))
    const after = api.ending()?.clock ?? null
    return { before, undrawn, after, screen: api.screen(), delivered: held !== null }
  })
  check(
    creditsHidden.before !== null &&
      creditsHidden.undrawn !== null &&
      creditsHidden.after !== null &&
      creditsHidden.delivered &&
      creditsHidden.screen === 'clockending' &&
      Math.abs(creditsHidden.undrawn - creditsHidden.before) < 0.03 &&
      creditsHidden.after - creditsHidden.undrawn > 0.15,
    'the credits’ clock stands still while hidden or undrawn and resumes on the first drawn frame',
    JSON.stringify(creditsHidden),
  )

  // The volumes survive a reload: read back through the engine and the drawn rows. The reload lands
  // on the title, so the way to the sliders is START, pause, SETTINGS.
  await page.reload({ waitUntil: 'load' })
  await page.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
  const reloaded = await audioState()
  await page.keyboard.press('z')
  await page.keyboard.press('Space')
  await page.keyboard.press('Escape')
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Space')
  await page.waitForTimeout(200)
  const reloadedGains = (await audioState()).gains
  const reloadedLines = await page.evaluate(() => window.__echoSkyRun.overlayLines())
  check(
    reloaded.volumes.music === 0.3 &&
      reloaded.volumes.effects === 0.9 &&
      Math.abs((reloadedGains?.music ?? -1) - 0.3) < 1e-6 &&
      Math.abs((reloadedGains?.effects ?? -1) - 0.9) < 1e-6 &&
      reloadedLines.includes('MUSIC 30') &&
      reloadedLines.includes('EFFECTS 90'),
    'both volumes survive a reload',
    JSON.stringify({ volumes: reloaded.volumes, gains: reloadedGains, lines: reloadedLines }),
  )
  await keepTrace()

  // ---- the menus raise the existing UI sounds (spec § 9) -------------------------------------
  // The 17-event in-level trace is the audio task's; this one owns the three UI events its own menus
  // raise, so a menu that silently changes screens is a failure here rather than at a play gate.
  await openAudioPage()
  await page.waitForFunction(() => window.__echoSkyRun.audio().ready, null, { timeout: 10000 })
  await page.keyboard.press('z')
  const uiTrace = await page.evaluate(async () => {
    const api = window.__echoSkyRun
    const press = (code) =>
      window.dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true, cancelable: true }))
    const before = api.audio().log.length
    press('Space') // START: the title closes into the level
    await new Promise((r) => setTimeout(r, 80))
    press('Escape') // the level opens the pause
    await new Promise((r) => setTimeout(r, 80))
    press('ArrowDown') // a row move ticks
    await new Promise((r) => setTimeout(r, 80))
    return api.audio().log.slice(before).map((e) => e.event)
  })
  check(
    uiTrace.includes('ui-close') && uiTrace.includes('ui-open') && uiTrace.includes('ui-tick'),
    'menu actions raise the existing UI sounds: a screen change and a row move',
    JSON.stringify(uiTrace),
  )

  // The scripted 1-1 run, through the same advance() the frame loop uses.
  await openAudioPage()
  await page.evaluate(() => window.__echoSkyRun.pause())
  await page.keyboard.press('z')
  await page.waitForFunction(() => window.__echoSkyRun.audio().ready, null, { timeout: 10000 })
  const soundRun = await page.evaluate(() => {
    const game = window.__echoSkyRun
    game.reset()
    game.pause()
    const inputs = game.routeInputs()
    for (let i = 0; i < inputs.length; i++) {
      const next = game.step(inputs[i])
      if (next.goalReached) return { won: true }
    }
    return { won: false }
  })
  check(soundRun.won, 'the sound run clears 1-1', JSON.stringify(soundRun))
  await keepTrace()

  // Short segments for the events the clean run avoids, each from a debug spawn URL.
  const segment = async (query, script) => {
    await openAudioPage(query)
    await page.evaluate(() => window.__echoSkyRun.pause())
    await page.keyboard.press('z')
    await page.waitForFunction(() => window.__echoSkyRun.audio().ready, null, { timeout: 10000 })
    const out = await page.evaluate(script)
    await keepTrace()
    return out
  }
  // Echo placed, refused (no charge left) and expired, on the flat start.
  await segment('&level=1-1&x=40&y=306', () => {
    const g = window.__echoSkyRun
    for (let i = 0; i < 30 && !g.state().grounded; i++) g.step({})
    g.step({ jump: true, jumpPressed: true })
    for (let i = 0; i < 8; i++) g.step({ jump: true })
    g.step({ echoPressed: true })
    g.step({ echoPressed: true })
    for (let i = 0; i < 300; i++) g.step({})
  })
  // A stomp, falling onto the Gear-Goomba.
  await segment('&level=1-1&x=464&y=200', () => {
    const g = window.__echoSkyRun
    for (let i = 0; i < 120; i++) g.step({})
  })
  // The ? block and its Mushroom rising, then taken: the power tests' driver — jump into the block,
  // and chase the Mushroom the moment it appears, before it walks into the first pit.
  const mushroomRun = await segment('&level=1-1&x=208&y=322', () => {
    const g = window.__echoSkyRun
    for (let i = 0; i < 30 && !g.state().grounded; i++) g.step({})
    for (let i = 0; i < 90 && g.state().mushrooms === 0; i++) g.step({ jump: true, jumpPressed: i === 0 })
    for (let i = 0; i < 400 && g.state().power !== 'super' && g.state().deaths === 0; i++) g.step({ right: true })
    return { power: g.state().power, deaths: g.state().deaths }
  })
  // A hit on Super Pip: the old 1-2's midpoint checkpoint (col 172) grants Super, so Pip stands on it,
  // then walks left into the walker/turtle dip.
  const hitRun = await segment('&level=test-old-1-2&x=2752&y=220', () => {
    const g = window.__echoSkyRun
    for (let i = 0; i < 60 && g.state().power !== 'super'; i++) g.step({})
    const superAtStart = g.state().power === 'super'
    for (let i = 0; i < 800 && g.state().power === 'super'; i++) g.step({ left: true })
    return { superAtStart, power: g.state().power }
  })
  // A shell: drop onto the old 1-2's col-46 Steam-Turtle where it will be when he lands, then walk into the
  // shell.
  const shellRun = await segment('&level=test-old-1-2&x=728&y=164', () => {
    const g = window.__echoSkyRun
    for (let i = 0; i < 60; i++) g.step({})
    const xs = g.enemyXs()
    const shellX = xs.length
      ? xs.reduce((best, x) => (Math.abs(x - 736) < Math.abs(best - 736) ? x : best), xs[0])
      : null
    for (let i = 0; i < 240; i++) g.step({ left: shellX !== null && g.state().x > shellX })
    return { shellX, x: g.state().x, deaths: g.state().deaths }
  })
  check(
    mushroomRun.power === 'super' && hitRun.superAtStart && hitRun.power === 'small',
    'the sound segments reach the Mushroom and the Super → Small hit',
    JSON.stringify({ mushroomRun, hitRun, shellRun }),
  )
  // A death in the first pit.
  await segment('&level=1-1&x=600&y=306', () => {
    const g = window.__echoSkyRun
    for (let i = 0; i < 300 && g.state().deaths === 0; i++) g.step({ right: true })
  })

  // The world-1 fixture scene: one of every new entity's sound, driven directly so the trace proves
  // each recipe plays. The shipped levels do not place these entities yet — the engine task owns that —
  // so the fixture's `fixtureSounds()` is the producer the trace check reads.
  await openAudioPage('&fixture=world1-new&x=300&y=178')
  await page.waitForFunction(() => window.__echoSkyRun.audio().ready, null, { timeout: 10000 })
  await page.keyboard.press('z')
  await page.waitForFunction(() => window.__echoSkyRun.audio().ready, null, { timeout: 10000 })
  await page.evaluate(() => window.__echoSkyRun.fixtureSounds())
  await page.waitForTimeout(200)
  await keepTrace()

  const heard = new Set(trace.filter((e) => e.played).map((e) => e.event))
  const missingSounds = SOUND_EVENTS.filter((e) => !heard.has(e))
  check(
    missingSounds.length === 0,
    'every sound event — 1-1\'s 17 and world 1\'s nine — is in the audiolog, played',
    `missing=${JSON.stringify(missingSounds)}`,
  )
  // The Echo switch plays the shared `switch` recipe; every other event's recipe id is its own name.
  const wrongRecipe = trace.filter((e) => e.recipe !== e.event && !(e.event === 'echo-switch' && e.recipe === 'switch'))
  check(
    trace.length > 0 && wrongRecipe.length === 0,
    'each audiolog entry carries its event\'s own recipe id',
    `entries=${trace.length} wrong=${JSON.stringify(wrongRecipe.slice(0, 3))}`,
  )

  // ---- the overworld map (?map=1) ------------------------------------------------------------
  // The map is the level select over World 1's path, and its node lines are read off the save. The
  // save is seeded before each load, so a renderer that ignores it draws the same line twice and the
  // two fixtures below cannot both pass.
  // The script's own `URL` constant shadows the global `URL` class, so the map URL is built by hand.
  const MAP_URL = `${URL}${URL.includes('?') ? '&' : '?'}map=1`
  const MAP_SAVE = {
    version: 2,
    bestSeconds: 42.3,
    unlockedLevels: ['1-1'],
    relics: { '1-1': 2 },
    bestTimes: { [BEST_1_1]: 42.3 },
  }

  // Count storage writes from here on, so a refused node can be shown to write nothing. Installed as
  // an init script so the counter survives the reload that opens the map.
  await page.addInitScript(() => {
    window.__saveWrites = 0
    const real = Storage.prototype.setItem
    Storage.prototype.setItem = function (key, value) {
      window.__saveWrites += 1
      return real.call(this, key, value)
    }
  })

  // A brand-new browser: no `echo-sky-run.v1` key at all. `isUnlocked` is default-open, so without a
  // seeded save every level draws open and a first-time player can start 1-4 straight from the map.
  // The boot seed writes `freshSave()` for exactly this case; this is the only check that exercises
  // the untracked path — every other map check seeds a save first.
  await page.goto(MAP_URL, { waitUntil: 'load' })
  await page.evaluate(() => localStorage.removeItem('echo-sky-run.v1'))
  await page.goto(MAP_URL, { waitUntil: 'load' })
  await page.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
  await page.waitForFunction(() => window.__echoSkyRun.overlayLines().some((l) => l.startsWith('1-1 ')))
  const emptyLines = await page.evaluate(() => window.__echoSkyRun.overlayLines())
  check(emptyLines.includes('1-1 --'), 'an empty store opens 1-1 (no coin marks: 1-1 places no coins)', JSON.stringify(emptyLines))
  check(emptyLines.includes('1-2 LOCKED'), 'an empty store locks 1-2', JSON.stringify(emptyLines))
  check(emptyLines.includes('1-3 LOCKED'), 'an empty store locks 1-3', JSON.stringify(emptyLines))
  check(emptyLines.includes('1-4 LOCKED'), 'an empty store locks 1-4', JSON.stringify(emptyLines))
  const seeded = await page.evaluate(() => JSON.parse(localStorage.getItem('echo-sky-run.v1') ?? 'null'))
  check(
    Array.isArray(seeded?.unlockedLevels) && seeded.unlockedLevels.length === 1 && seeded.unlockedLevels[0] === '1-1',
    'the empty store is seeded with a tracked save holding only 1-1',
    JSON.stringify(seeded),
  )
  // A reload keeps the gate — the seed is on disk, not just in memory.
  await page.goto(MAP_URL, { waitUntil: 'load' })
  await page.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
  await page.waitForFunction(() => window.__echoSkyRun.overlayLines().some((l) => l.startsWith('1-2 ')))
  const gateReloadLines = await page.evaluate(() => window.__echoSkyRun.overlayLines())
  check(gateReloadLines.includes('1-2 LOCKED'), 'a reload keeps 1-2 locked', JSON.stringify(gateReloadLines))

  // The seed runs only when the key is absent: a corrupt or future-version payload is preserved, never
  // overwritten. `loadSave` also returns `EMPTY_SAVE` for these, so seeding on that value would clobber
  // a save a later build still needs.
  const corruptRaw = '{not json'
  await page.evaluate((raw) => localStorage.setItem('echo-sky-run.v1', raw), corruptRaw)
  await page.goto(MAP_URL, { waitUntil: 'load' })
  await page.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
  const afterCorrupt = await page.evaluate(() => localStorage.getItem('echo-sky-run.v1'))
  check(afterCorrupt === corruptRaw, 'a corrupt save is left untouched on boot', JSON.stringify({ before: corruptRaw, after: afterCorrupt }))

  const futureRaw = JSON.stringify({ version: 999, unlockedLevels: ['1-1', '1-2', '1-3', '1-4'] })
  await page.evaluate((raw) => localStorage.setItem('echo-sky-run.v1', raw), futureRaw)
  await page.goto(MAP_URL, { waitUntil: 'load' })
  await page.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
  const afterFuture = await page.evaluate(() => localStorage.getItem('echo-sky-run.v1'))
  check(afterFuture === futureRaw, 'a future-version save is left untouched on boot', JSON.stringify({ before: futureRaw, after: afterFuture }))

  await page.evaluate((save) => localStorage.setItem('echo-sky-run.v1', JSON.stringify(save)), MAP_SAVE)
  await page.goto(MAP_URL, { waitUntil: 'load' })
  await page.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })

  const mapView = await page.evaluate(() => ({
    screen: window.__echoSkyRun.screen(),
    items: window.__echoSkyRun.menu()?.items ?? [],
  }))
  check(
    mapView.screen === 'tiles' && mapView.items.length > 0 && mapView.items.includes('1-1'),
    '?map=1 opens the map with its nodes and the 1-1 label',
    JSON.stringify(mapView),
  )

  await page.waitForFunction(() => window.__echoSkyRun.overlayLines().some((l) => l.startsWith('1-1 ')))
  const mapLines = await page.evaluate(() => window.__echoSkyRun.overlayLines())
  check(
    mapLines.includes('1-1 42.3 s') && !mapLines.some((line) => line.startsWith('1-1 ') && /[◆◇]/.test(line)),
    'the 1-1 node draws its best time and no coin marks: the level places no Relic Coins',
    JSON.stringify(mapLines),
  )
  check(mapLines.includes('1-3 LOCKED'), 'a locked node draws LOCKED, not a time', JSON.stringify(mapLines))
  check(mapLines.includes('1-2 --'), 'a save that finished 1-1 without holding 1-2 finds 1-2 open', JSON.stringify(mapLines))

  // The header answers "what is left" for both dimensions. World 1 places no Relic Coins, so its coin
  // half is left off rather than drawn as a pointless `0/0`; the save's 1-1 count of 2 adds nothing
  // because no coin exists there to collect.
  check(
    mapLines.includes('WORLD 1 ◫ 0/2') && !mapLines.some((line) => line.includes('0/0')),
    'the world header counts only the Relic Coins the level maps place, and never draws 0/0',
    JSON.stringify(mapLines),
  )

  // Coin marks stand only under a level that places coins, as the tiles show them: a save claiming a
  // coin on 1-1 (which places none) draws no slot, and World 5's 5-1 (which places three) fills its
  // first slot for one coin — `◆◇◇` — while 5-B, which places none, shows its time alone.
  const ONE_COIN_SAVE = { ...MAP_SAVE, relics: { '1-1': 1 } }
  await page.evaluate((save) => localStorage.setItem('echo-sky-run.v1', JSON.stringify(save)), ONE_COIN_SAVE)
  await page.goto(MAP_URL, { waitUntil: 'load' })
  await page.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
  await page.waitForFunction(() => window.__echoSkyRun.overlayLines().some((l) => l.startsWith('1-1 ')))
  const oneCoinLines = await page.evaluate(() => window.__echoSkyRun.overlayLines())
  check(
    oneCoinLines.includes('1-1 42.3 s') && !oneCoinLines.some((line) => line.startsWith('1-1 ') && /[◆◇]/.test(line)),
    'a saved count of one draws no coin marks on 1-1, which places no coins',
    JSON.stringify(oneCoinLines),
  )
  const WORLD5_COIN_SAVE = {
    ...MAP_SAVE,
    unlockedLevels: ['1-1', '5-1', '5-2', '5-3', '5-4', '5-B'],
    bestTimes: { [BEST_1_1]: 42.3, [timesKey('5-B')]: 80 },
    relics: { '5-1': 1 },
  }
  await page.evaluate((save) => localStorage.setItem('echo-sky-run.v1', JSON.stringify(save)), WORLD5_COIN_SAVE)
  await page.goto(MAP_URL, { waitUntil: 'load' })
  await page.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
  await page.waitForFunction(() => window.__echoSkyRun.overlayLines().some((l) => l.startsWith('5-1 ')))
  const world5CoinLines = await page.evaluate(() => window.__echoSkyRun.overlayLines())
  check(
    world5CoinLines.includes('5-1 ◆◇◇ · --') &&
      world5CoinLines.includes('5-B 1:20.0 s') &&
      !world5CoinLines.some((line) => line.startsWith('5-B ') && /[◆◇]/.test(line)),
    'a saved count of one draws 5-1 as ◆◇◇ (it places coins), and 5-B with its time and no coin marks (it places none)',
    JSON.stringify(world5CoinLines),
  )

  // A save that has found 1-3's secret exit and collected more coins: the node grows its marker and
  // the header moves. Two fixtures, so a renderer that ignored the save could not pass both.
  const SECRET_SAVE = {
    version: 5,
    bestSeconds: 42.3,
    unlockedLevels: ['1-1', '1-2', '1-3', '1-S'],
    relics: { '1-1': 2, '1-3': 3 },
    bestTimes: { [BEST_1_1]: 42.3, [BEST_1_3]: 42.3 },
    skipped: [],
    baronDefeated: false,
    secretExits: { '1-3': 1 },
  }
  await page.evaluate((save) => localStorage.setItem('echo-sky-run.v1', JSON.stringify(save)), SECRET_SAVE)
  await page.goto(MAP_URL, { waitUntil: 'load' })
  await page.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
  await page.waitForFunction(() => window.__echoSkyRun.overlayLines().some((l) => l.startsWith('1-3 ')))
  const secretExitLines = await page.evaluate(() => window.__echoSkyRun.overlayLines())
  check(
    secretExitLines.includes('1-3 42.3 s ◫'),
    'the 1-3 node marks its secret exit as found',
    JSON.stringify(secretExitLines),
  )
  check(
    secretExitLines.includes('WORLD 1 ◫ 1/2'),
    'the header counts the found secret exit, with the empty coin half left off',
    JSON.stringify(secretExitLines),
  )
  check(
    !secretExitLines.includes('BONUS WORLD OPEN'),
    'one of the two secret exits does not open the bonus world',
    JSON.stringify(secretExitLines),
  )
  // Both secret exits alone do not open the gate: every Relic Coin the maps place is still missing.
  const BOTH_SECRETS_SAVE = { ...SECRET_SAVE, unlockedLevels: [...SECRET_SAVE.unlockedLevels, '1-4'], secretExits: { '1-3': 1, '1-4': 1 } }
  await page.evaluate((save) => localStorage.setItem('echo-sky-run.v1', JSON.stringify(save)), BOTH_SECRETS_SAVE)
  await page.goto(MAP_URL, { waitUntil: 'load' })
  await page.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
  await page.waitForFunction(() => window.__echoSkyRun.overlayLines().some((l) => l.startsWith('1-4 ')))
  const bothSecretLines = await page.evaluate(() => window.__echoSkyRun.overlayLines())
  check(
    bothSecretLines.some((line) => line.startsWith('1-4 ') && line.endsWith('◫')) && bothSecretLines.includes('WORLD 1 ◫ 2/2'),
    "the 1-4 node marks its own secret exit as found, and the header counts both",
    JSON.stringify(bothSecretLines),
  )
  check(
    !bothSecretLines.includes('BONUS WORLD OPEN'),
    'both secret exits without the Relic Coins do not open the bonus world',
    JSON.stringify(bothSecretLines),
  )
  // A full save — every Relic Coin the shipped maps place and both secret exits — opens the gate. One
  // coin short keeps it shut. Asserted here as well as in the unit fixture, so the loaded save reaches
  // the rendered map and draws the payoff line.
  const FULL_SAVE = {
    ...BOTH_SECRETS_SAVE,
    relics: Object.fromEntries(
      ['2-1', '2-2', '2-3', '2-4', '3-1', '3-2', '3-3', '3-4', '4-1', '4-2', '4-3', '4-4', '5-1', '5-2', '5-3', '5-4'].map((id) => [
        relicsKey(id),
        3,
      ]),
    ),
  }
  await page.evaluate((save) => localStorage.setItem('echo-sky-run.v1', JSON.stringify(save)), FULL_SAVE)
  await page.goto(MAP_URL, { waitUntil: 'load' })
  await page.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
  await page.waitForFunction(() => window.__echoSkyRun.overlayLines().some((l) => l.startsWith('1-4 ')))
  const fullSaveLines = await page.evaluate(() => window.__echoSkyRun.overlayLines())
  check(
    fullSaveLines.includes('BONUS WORLD OPEN'),
    'every placed Relic Coin and both secret exits open the bonus world on the map',
    JSON.stringify(fullSaveLines),
  )
  const ONE_COIN_SHORT_SAVE = { ...FULL_SAVE, relics: { ...FULL_SAVE.relics, [relicsKey('5-4')]: 2 } }
  await page.evaluate((save) => localStorage.setItem('echo-sky-run.v1', JSON.stringify(save)), ONE_COIN_SHORT_SAVE)
  await page.goto(MAP_URL, { waitUntil: 'load' })
  await page.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
  await page.waitForFunction(() => window.__echoSkyRun.overlayLines().some((l) => l.startsWith('1-4 ')))
  const oneShortLines = await page.evaluate(() => window.__echoSkyRun.overlayLines())
  check(
    !oneShortLines.includes('BONUS WORLD OPEN'),
    'one missing Relic Coin keeps the bonus world shut',
    JSON.stringify(oneShortLines),
  )

  // The checks below rely on 1-2 being locked, so this save has not finished 1-1.
  const LOCKED_SAVE = { ...MAP_SAVE, bestSeconds: null, bestTimes: {} }
  await page.evaluate((save) => localStorage.setItem('echo-sky-run.v1', JSON.stringify(save)), LOCKED_SAVE)

  // Selecting an unlocked node enters the level screen.
  await page.keyboard.press('Space')
  await page.waitForFunction(() => window.__echoSkyRun.screen() === 'level', null, { timeout: 3000 }).catch(() => {})
  check(
    (await page.evaluate(() => window.__echoSkyRun.screen())) === 'level',
    'selecting the unlocked 1-1 node enters the level screen',
  )

  // Back on the map, a locked node refuses and writes nothing.
  await page.goto(MAP_URL, { waitUntil: 'load' })
  await page.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
  // Positive control: the write counter sees a real write, so the unchanged count below means
  // something. Without it, "0 before, 0 after" is equally consistent with a counter that never fires.
  const spyWorks = await page.evaluate(() => {
    const before = window.__saveWrites
    localStorage.setItem('echo-sky-run.e2e-probe', '1')
    localStorage.removeItem('echo-sky-run.e2e-probe')
    return window.__saveWrites > before
  })
  check(spyWorks, 'the storage-write probe counts a real write')
  const beforePress = await page.evaluate(() => ({
    raw: localStorage.getItem('echo-sky-run.v1'),
    writes: window.__saveWrites,
  }))
  await page.keyboard.press('ArrowRight') // focus 1-2, which this save has not unlocked
  await page.keyboard.press('Space')
  const afterPress = await page.evaluate(() => ({
    raw: localStorage.getItem('echo-sky-run.v1'),
    writes: window.__saveWrites,
    screen: window.__echoSkyRun.screen(),
  }))
  check(afterPress.screen === 'tiles', 'a locked node refuses to start the level', JSON.stringify(afterPress))
  check(
    afterPress.raw === beforePress.raw && afterPress.writes === beforePress.writes,
    'the refused node writes nothing to the save',
    JSON.stringify({ before: beforePress.writes, after: afterPress.writes }),
  )

  // The secret level ships a module now: an unlocked 1-S draws as an open level, and confirming it
  // starts the level from the map — the destination the secret switch's unlock leads to.
  await page.evaluate(() =>
    localStorage.setItem(
      'echo-sky-run.v1',
      JSON.stringify({ version: 2, bestSeconds: null, unlockedLevels: ['1-1', '1-2', '1-3', '1-4', '1-S'], relics: {}, bestTimes: {} }),
    ),
  )
  await page.goto(MAP_URL, { waitUntil: 'load' })
  await page.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
  await page.waitForFunction(() => window.__echoSkyRun.overlayLines().some((l) => l.startsWith('1-S ')))
  const secretLines = await page.evaluate(() => window.__echoSkyRun.overlayLines())
  check(
    !secretLines.includes('1-S NOT BUILT YET') && secretLines.includes('1-S --'),
    'the secret level ships a module, so the map draws it as an open level, not NOT BUILT YET',
    JSON.stringify(secretLines),
  )
  // Focus starts on 1-1; 1-S is the SIXTH node now that 1-B sits after 1-4, so five steps.
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('Space')
  await page.waitForFunction(() => window.__echoSkyRun.screen() === 'level', null, { timeout: 3000 }).catch(() => {})
  check(
    (await page.evaluate(() => window.__echoSkyRun.screen())) === 'level',
    'confirming the unlocked 1-S node starts the secret level from the map',
  )

  // ---- the bonus world: its own row in the level selection, its own area on the map --------------
  // SC2: the bonus row is absent before the unlock and present after it. SC3: B-1 starts from its
  // tile, is cleared by script, its medal and best time are saved, and CONTINUE leads to B-2.
  // The map: right from World 5's last node steps into the bonus area, left from B-1 steps back.
  const BONUS_SAVE = { ...FULL_SAVE, bestTimes: { ...FULL_SAVE.bestTimes, [timesKey('5-B')]: 80 } }
  const FRESH_SAVE_FOR_PREVIEW = {
    version: 5,
    bestSeconds: null,
    unlockedLevels: ['1-1'],
    relics: {},
    bestTimes: {},
    skipped: [],
    baronDefeated: false,
    secretExits: {},
  }
  const gridAt = async (target, save) => {
    await target.evaluate((s) => localStorage.setItem('echo-sky-run.v1', JSON.stringify(s)), save)
    await target.goto(URL, { waitUntil: 'load' })
    await target.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
    await target.waitForFunction(() => window.__echoSkyRun.menuRows().screen === 'tiles', null, { timeout: 10000 })
    await target.waitForTimeout(250)
  }
  // One coin short: no BONUS WORLD row, no B-1..B-4 tile, no hint of the hidden world in the grid.
  await gridAt(page, ONE_COIN_SHORT_SAVE)
  const shortGrid = await page.evaluate(() => ({
    items: window.__echoSkyRun.menu()?.items ?? [],
    lines: window.__echoSkyRun.overlayLines(),
    rows: window.__echoSkyRun.tileScroll().rows,
    tiles: window.__echoSkyRun.tileBoxes().map((t) => t.level),
  }))
  check(
    shortGrid.rows === 5 &&
      !shortGrid.items.includes('B-1') &&
      !shortGrid.items.includes('BONUS WORLD') &&
      !shortGrid.lines.includes('BONUS WORLD') &&
      !shortGrid.tiles.some((t) => t.startsWith('B-')),
    'one coin short: the level selection has no BONUS WORLD row and no B tile',
    JSON.stringify(shortGrid),
  )
  // Complete save: the row is there after World 5, with four tiles B-1 to B-4 in the bonus look,
  // B-3 and B-4 reading NOT BUILT YET.
  await gridAt(page, BONUS_SAVE)
  for (let i = 0; i < 12; i++) {
    const label = await page.evaluate(() => window.__echoSkyRun.menu().items[window.__echoSkyRun.menu().index])
    if (String(label).startsWith('B-')) break
    await page.keyboard.press('ArrowDown')
    await page.waitForTimeout(100)
  }
  await page.waitForTimeout(250)
  const fullGrid = await page.evaluate(() => ({
    items: window.__echoSkyRun.menu()?.items ?? [],
    lines: window.__echoSkyRun.overlayLines(),
    rows: window.__echoSkyRun.tileScroll().rows,
    tiles: window.__echoSkyRun.tileBoxes().filter((t) => t.level.startsWith('B-')).map((t) => ({ level: t.level, locked: t.locked })),
  }))
  check(
    fullGrid.rows === 6 &&
      ['B-1', 'B-2', 'B-3', 'B-4'].every((id) => fullGrid.items.includes(id)) &&
      fullGrid.lines.includes('BONUS WORLD') &&
      fullGrid.lines.includes('B-3 NOT BUILT YET') &&
      fullGrid.lines.includes('B-4 NOT BUILT YET') &&
      fullGrid.tiles.find((t) => t.level === 'B-1')?.locked === false &&
      fullGrid.tiles.find((t) => t.level === 'B-3')?.locked === true &&
      fullGrid.tiles.find((t) => t.level === 'B-4')?.locked === true,
    'a complete save opens the BONUS WORLD row with four tiles B-1 to B-4, B-3 and B-4 NOT BUILT YET',
    JSON.stringify(fullGrid),
  )
  // B-3 can be focused but starts nothing: Space refuses, a mouse click refuses, and the screen stays.
  const focusOn = async (target, id) => {
    for (let i = 0; i < 16; i++) {
      const label = await target.evaluate(() => window.__echoSkyRun.menu().items[window.__echoSkyRun.menu().index])
      if (String(label).startsWith('B-')) break
      await target.keyboard.press('ArrowDown')
      await target.waitForTimeout(80)
    }
    for (let i = 0; i < 6; i++) {
      const label = await target.evaluate(() => window.__echoSkyRun.menu().items[window.__echoSkyRun.menu().index])
      if (label === id) break
      await target.keyboard.press('ArrowLeft')
      await target.waitForTimeout(80)
    }
  }
  await focusOn(page, 'B-3')
  await page.waitForTimeout(400)
  const focusedB3 = await page.evaluate(() => window.__echoSkyRun.menu().items[window.__echoSkyRun.menu().index])
  const previewOnB3 = await page.evaluate(() => window.__echoSkyRun.preview().level)
  await page.keyboard.press('Space')
  await page.waitForTimeout(250)
  const keyOnB3 = await page.evaluate(() => window.__echoSkyRun.screen())
  const b3Box = await page.evaluate(() => window.__echoSkyRun.tileBoxes().find((t) => t.level === 'B-3'))
  // The 960×540 view is 16:9: its logical width is 398 px (VIEW_H 224 × 960 / 540).
  const viewW = 398
  if (b3Box) {
    await page.mouse.click((b3Box.x + b3Box.w / 2) * (960 / viewW), (b3Box.y + b3Box.h / 2) * (540 / 224))
    await page.waitForTimeout(250)
  }
  const clickOnB3 = await page.evaluate(() => window.__echoSkyRun.screen())
  check(
    focusedB3 === 'B-3' && keyOnB3 === 'tiles' && clickOnB3 === 'tiles' && previewOnB3 === 'B-2',
    'B-3 can be focused and starts nothing by key or mouse (NOT BUILT YET), and the preview behind the panel stays on B-2',
    JSON.stringify({ focusedB3, keyOnB3, clickOnB3, previewOnB3 }),
  )
  // SC3: B-1 starts from its tile, is cleared by its own route, the medal and best time are saved,
  // and CONTINUE leads to B-2.
  await gridAt(page, BONUS_SAVE)
  await focusOn(page, 'B-1')
  const focusedB1 = await page.evaluate(() => window.__echoSkyRun.menu().items[window.__echoSkyRun.menu().index])
  await page.keyboard.press('Space')
  await page.waitForFunction(() => window.__echoSkyRun.screen() === 'level', null, { timeout: 5000 })
  await page.waitForTimeout(300)
  const b1Level = await page.evaluate(() => window.__echoSkyRun.debug().fields.level)
  const b1Clear = await page.evaluate(async () => {
    const api = window.__echoSkyRun
    api.reset()
    let frames = 0
    for (const input of api.routeInputs()) {
      frames += 1
      if (api.step(input).goalReached) break
    }
    return { frames }
  })
  await page.waitForFunction(() => window.__echoSkyRun.screen() === 'results', null, { timeout: 5000 })
  const b1Results = await page.evaluate(() => ({
    lines: window.__echoSkyRun.overlayLines(),
    items: window.__echoSkyRun.menu()?.items ?? [],
    save: JSON.parse(localStorage.getItem('echo-sky-run.v1') ?? 'null'),
  }))
  check(
    focusedB1 === 'B-1' &&
      b1Level === 'B-1' &&
      b1Clear.frames > 0 &&
      b1Results.lines.some((l) => l.startsWith('MEDAL ')) &&
      b1Results.items[0] === 'CONTINUE' &&
      b1Results.save?.bestTimes?.['B-1'] > 0 &&
      b1Results.save?.unlockedLevels?.includes('B-2') === true,
    'B-1 starts from its tile, clears by script, saves its medal and best time, and offers CONTINUE to B-2',
    JSON.stringify({ focusedB1, b1Level, b1Clear, items: b1Results.items, best: b1Results.save?.bestTimes?.['B-1'] }),
  )
  await page.keyboard.press('Space')
  await page.waitForFunction(() => window.__echoSkyRun.screen() === 'level', null, { timeout: 5000 })
  await page.waitForTimeout(300)
  const nextLevel = await page.evaluate(() => window.__echoSkyRun.debug().fields.level)
  check(nextLevel === 'B-2', 'CONTINUE on B-1’s results starts B-2', JSON.stringify({ nextLevel }))

  // The map: a complete save shows World 5 with BONUS WORLD OPEN; right from 5-B steps into the bonus
  // area (B-1 to B-4, B-3 and B-4 NOT BUILT YET), and left from B-1 steps back to World 5.
  await page.evaluate((save) => localStorage.setItem('echo-sky-run.v1', JSON.stringify(save)), BONUS_SAVE)
  await page.goto(MAP_URL, { waitUntil: 'load' })
  await page.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
  await page.waitForFunction(() => window.__echoSkyRun.overlayLines().some((l) => l.startsWith('5-1 ')))
  const mapBase = await page.evaluate(() => ({ items: window.__echoSkyRun.menu()?.items ?? [], lines: window.__echoSkyRun.overlayLines() }))
  for (let i = 0; i < 5; i++) await page.keyboard.press('ArrowRight')
  await page.waitForTimeout(250)
  const mapBonus = await page.evaluate(() => ({ items: window.__echoSkyRun.menu()?.items ?? [], lines: window.__echoSkyRun.overlayLines() }))
  await page.keyboard.press('ArrowLeft')
  await page.waitForTimeout(250)
  const mapBack = await page.evaluate(() => ({ items: window.__echoSkyRun.menu()?.items ?? [], index: window.__echoSkyRun.menu()?.index }))
  check(
    mapBase.items.includes('5-B') &&
      mapBase.lines.includes('BONUS WORLD OPEN') &&
      mapBonus.items.join() === 'B-1,B-2,B-3,B-4' &&
      mapBonus.lines.includes('BONUS WORLD') &&
      mapBonus.lines.includes('B-1 --') &&
      mapBonus.lines.includes('B-2 --') &&
      !mapBonus.lines.includes('BONUS WORLD OPEN') &&
      mapBonus.lines.includes('B-3 NOT BUILT YET') &&
      mapBonus.lines.includes('B-4 NOT BUILT YET') &&
      mapBack.items.includes('5-B') &&
      mapBack.index === 4,
    'right from World 5’s last node opens the bonus area on the map, and left from B-1 goes back',
    JSON.stringify({ mapBase: mapBase.items, mapBonus, mapBack }),
  )
  // The step arrow at the panel's edge does the same, by mouse click and by tap (a click event with no
  // pressed row): right of 5-B enters the bonus area, left of B-1 goes back.
  const mapPoint = (box) => ({ x: (box.x + box.w / 2) * (960 / 398), y: (box.y + box.h / 2) * (540 / 224) })
  const mapTap = async (box) => {
    const p = mapPoint(box)
    await page.evaluate(
      ({ x, y }) => {
        document.querySelector('#game').dispatchEvent(new MouseEvent('click', { clientX: x, clientY: y, bubbles: true }))
      },
      p,
    )
    await page.waitForTimeout(250)
  }
  const mapClick = async (box) => {
    const p = mapPoint(box)
    await page.mouse.click(p.x, p.y)
    await page.waitForTimeout(250)
  }
  const stepIn = await page.evaluate(() => window.__echoSkyRun.mapStep())
  await mapClick(stepIn)
  const afterArrowIn = await page.evaluate(() => ({ items: window.__echoSkyRun.menu()?.items ?? [], step: window.__echoSkyRun.mapStep() }))
  await mapTap(afterArrowIn.step)
  const afterTapOut = await page.evaluate(() => ({ items: window.__echoSkyRun.menu()?.items ?? [], index: window.__echoSkyRun.menu()?.index, step: window.__echoSkyRun.mapStep() }))
  await mapClick(afterTapOut.step)
  const afterArrowIn2 = await page.evaluate(() => ({ items: window.__echoSkyRun.menu()?.items ?? [], step: window.__echoSkyRun.mapStep() }))
  await mapClick(afterArrowIn2.step)
  const afterArrowOut = await page.evaluate(() => ({ items: window.__echoSkyRun.menu()?.items ?? [], index: window.__echoSkyRun.menu()?.index }))
  check(
    stepIn?.dir === 'in' &&
      afterArrowIn.items.join() === 'B-1,B-2,B-3,B-4' &&
      afterArrowIn.step?.dir === 'out' &&
      afterTapOut.items.includes('5-B') &&
      afterTapOut.index === 4 &&
      afterTapOut.step?.dir === 'in' &&
      afterArrowIn2.items.join() === 'B-1,B-2,B-3,B-4' &&
      afterArrowOut.items.includes('5-B') &&
      afterArrowOut.index === 4,
    'the map’s step arrow enters the bonus area by click and goes back by tap, and the other way by click',
    JSON.stringify({ stepIn, afterArrowIn: afterArrowIn.items, afterTapOut: afterTapOut.items, afterArrowOut: afterArrowOut.items }),
  )
  // Settings opened on World 5's map and closed come back to World 5's map with 5-B still selected,
  // even after a bonus level was played in this visit (the area follows the node the settings were
  // opened on, never the level that was last played).
  await mapClick(await page.evaluate(() => window.__echoSkyRun.mapStep()))
  await page.waitForTimeout(200)
  await page.keyboard.press('Space')
  await page.waitForFunction(() => window.__echoSkyRun.screen() === 'level', null, { timeout: 5000 })
  await page.waitForTimeout(300)
  const playedBonus = await page.evaluate(() => window.__echoSkyRun.debug().fields.level)
  await page.keyboard.press('Escape')
  await page.waitForTimeout(200)
  for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Space')
  await page.waitForFunction(() => window.__echoSkyRun.screen() === 'tiles', null, { timeout: 5000 })
  await page.waitForTimeout(250)
  const backOnBonusMap = await page.evaluate(() => window.__echoSkyRun.menu()?.items ?? [])
  await page.keyboard.press('ArrowLeft')
  await page.waitForTimeout(250)
  const onWorld5 = await page.evaluate(() => ({ items: window.__echoSkyRun.menu()?.items ?? [], index: window.__echoSkyRun.menu()?.index }))
  await page.keyboard.press('Escape')
  await page.waitForTimeout(250)
  const inSettings = await page.evaluate(() => window.__echoSkyRun.screen())
  await page.keyboard.press('Escape')
  await page.waitForTimeout(250)
  const afterSettings = await page.evaluate(() => ({ screen: window.__echoSkyRun.screen(), items: window.__echoSkyRun.menu()?.items ?? [], index: window.__echoSkyRun.menu()?.index }))
  check(
    playedBonus === 'B-1' &&
      backOnBonusMap.join() === 'B-1,B-2,B-3,B-4' &&
      onWorld5.items.includes('5-B') &&
      onWorld5.index === 4 &&
      inSettings === 'settings' &&
      afterSettings.screen === 'tiles' &&
      afterSettings.items.includes('5-B') &&
      afterSettings.items.includes('5-1') &&
      afterSettings.index === 4,
    'closing settings opened on World 5’s map after playing B-1 returns to World 5’s map with 5-B selected',
    JSON.stringify({ playedBonus, backOnBonusMap, onWorld5, inSettings, afterSettings }),
  )
  // An old save holding only the room's `test-b-1` time shows it on B-1's node, and keeps the old key.
  const OLD_ROOM_TIME_SAVE = { ...BONUS_SAVE, bestTimes: { ...BONUS_SAVE.bestTimes, 'test-b-1': 40.5, 'test-b-2': 55.2 } }
  await page.evaluate((save) => localStorage.setItem('echo-sky-run.v1', JSON.stringify(save)), OLD_ROOM_TIME_SAVE)
  await page.goto(MAP_URL, { waitUntil: 'load' })
  await page.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
  await page.waitForFunction(() => window.__echoSkyRun.overlayLines().some((l) => l.startsWith('5-1 ')))
  for (let i = 0; i < 5; i++) await page.keyboard.press('ArrowRight')
  await page.waitForTimeout(250)
  const oldTimeLines = await page.evaluate(() => window.__echoSkyRun.overlayLines())
  const oldTimeSave = await page.evaluate(() => JSON.parse(localStorage.getItem('echo-sky-run.v1') ?? 'null'))
  check(
    oldTimeLines.includes('B-1 40.5 s') &&
      oldTimeLines.includes('B-2 55.2 s') &&
      oldTimeSave?.bestTimes?.['test-b-1'] === 40.5 &&
      oldTimeSave?.bestTimes?.['B-1'] === undefined,
    'an old save’s test-b-1 time shows on B-1’s node and its old key stays untouched',
    JSON.stringify({ oldTimeLines: oldTimeLines.filter((l) => l.startsWith('B-')), best: oldTimeSave?.bestTimes }),
  )

  // The test-only bonus preview (`?bonus=1`): the grid and the map show the unlocked bonus world
  // without writing the save; a run played to its end under it is practice — localStorage is byte for
  // byte the same before and after, and the results screen says PRACTICE START - NOT SAVED.
  const BONUS_PREVIEW_URL = `${URL}${URL.includes('?') ? '&' : '?'}bonus=1`
  await page.evaluate((save) => localStorage.setItem('echo-sky-run.v1', JSON.stringify(save)), FRESH_SAVE_FOR_PREVIEW)
  await page.goto(BONUS_PREVIEW_URL, { waitUntil: 'load' })
  await page.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
  await page.waitForFunction(() => window.__echoSkyRun.menuRows().screen === 'tiles', null, { timeout: 10000 })
  await page.waitForTimeout(250)
  const previewBefore = await page.evaluate(() => ({
    raw: localStorage.getItem('echo-sky-run.v1'),
    items: window.__echoSkyRun.menu()?.items ?? [],
    rows: window.__echoSkyRun.tileScroll().rows,
  }))
  check(
    previewBefore.rows === 6 &&
      ['B-1', 'B-2', 'B-3', 'B-4'].every((id) => previewBefore.items.includes(id)) &&
      previewBefore.raw !== null &&
      JSON.parse(previewBefore.raw).unlockedLevels?.length === 1,
    '?bonus=1 shows the unlocked BONUS WORLD row on a fresh save, and the save is still a fresh save',
    JSON.stringify({ rows: previewBefore.rows, items: previewBefore.items, raw: previewBefore.raw }),
  )
  await focusOn(page, 'B-1')
  await page.keyboard.press('Space')
  await page.waitForFunction(() => window.__echoSkyRun.screen() === 'level', null, { timeout: 5000 })
  await page.waitForTimeout(300)
  const previewLevel = await page.evaluate(() => window.__echoSkyRun.debug().fields.level)
  await page.evaluate(() => {
    const api = window.__echoSkyRun
    api.reset()
    for (const input of api.routeInputs()) if (api.step(input).goalReached) break
  })
  await page.waitForFunction(() => window.__echoSkyRun.screen() === 'results', null, { timeout: 5000 })
  const previewAfter = await page.evaluate(() => ({
    lines: window.__echoSkyRun.overlayLines(),
    raw: localStorage.getItem('echo-sky-run.v1'),
    writes: window.__saveWrites,
  }))
  check(
    previewLevel === 'B-1' &&
      previewAfter.lines.includes('PRACTICE START - NOT SAVED') &&
      !previewAfter.lines.some((l) => l.startsWith('MEDAL ')) &&
      previewAfter.raw === previewBefore.raw &&
      previewAfter.writes === 0,
    'playing B-1 to its end under ?bonus=1 is practice: PRACTICE START - NOT SAVED, no medal, localStorage byte for byte the same, no write',
    JSON.stringify({ previewLevel, lines: previewAfter.lines.filter((l) => /PRACTICE|MEDAL|BEST|TIME/.test(l)), same: previewAfter.raw === previewBefore.raw, writes: previewAfter.writes }),
  )
  // Within the preview visit clearing B-1 opens B-2 in memory only, so CONTINUE leads on.
  const previewItems = await page.evaluate(() => window.__echoSkyRun.menu()?.items ?? [])
  await page.keyboard.press('Space')
  await page.waitForFunction(() => window.__echoSkyRun.screen() === 'level', null, { timeout: 5000 })
  await page.waitForTimeout(250)
  const previewNext = await page.evaluate(() => window.__echoSkyRun.debug().fields.level)
  check(
    previewItems[0] === 'CONTINUE' && previewNext === 'B-2',
    'in the preview clearing B-1 opens B-2 in memory only: CONTINUE leads to B-2',
    JSON.stringify({ previewItems, previewNext }),
  )
  // The map under the preview: the bonus area opens from the base area's last node, save untouched.
  await page.goto(`${BONUS_PREVIEW_URL}&map=1`, { waitUntil: 'load' })
  await page.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
  await page.waitForFunction(() => window.__echoSkyRun.overlayLines().some((l) => l.startsWith('1-1 ')))
  for (let i = 0; i < 6; i++) await page.keyboard.press('ArrowRight')
  await page.waitForTimeout(250)
  const previewMap = await page.evaluate(() => ({ lines: window.__echoSkyRun.overlayLines(), raw: localStorage.getItem('echo-sky-run.v1') }))
  check(
    previewMap.lines.includes('B-3 NOT BUILT YET') && previewMap.raw === previewBefore.raw,
    '?bonus=1&map=1 opens the bonus area from the world map, and writes nothing to the save',
    JSON.stringify({ lines: previewMap.lines.filter((l) => l.startsWith('B-')), same: previewMap.raw === previewBefore.raw }),
  )
  // The read-only visit covers the WHOLE localStorage and every write path — the boot seed, a legacy
  // migration, an "earned" unlock and a settings change — each with the write counter at 0.
  const wholeStorage = () =>
    page.evaluate(() => JSON.stringify(Object.keys(localStorage).sort().map((k) => [k, localStorage.getItem(k)])))
  const previewOpen = async () => {
    await page.goto(BONUS_PREVIEW_URL, { waitUntil: 'load' })
    await page.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
    await page.waitForFunction(() => window.__echoSkyRun.menuRows().screen === 'tiles', null, { timeout: 10000 })
    await page.waitForTimeout(250)
  }
  // (a) an empty storage: no fresh-save seed is written.
  await page.evaluate(() => localStorage.clear())
  const emptyBefore = await wholeStorage()
  await previewOpen()
  const emptyAfter = await wholeStorage()
  const emptyWrites = await page.evaluate(() => window.__saveWrites)
  check(
    emptyBefore === '[]' && emptyAfter === '[]' && emptyWrites === 0,
    '?bonus=1 on an empty storage writes nothing: no seed, whole localStorage empty, 0 writes',
    JSON.stringify({ emptyBefore, emptyAfter, emptyWrites }),
  )
  // (b) a save of an older version: it is migrated in memory only, the stored payload is untouched.
  const OLD_VERSION_SAVE = { version: 2, bestSeconds: null, unlockedLevels: ['1-1'], relics: {}, bestTimes: {} }
  await page.evaluate((save) => localStorage.setItem('echo-sky-run.v1', JSON.stringify(save)), OLD_VERSION_SAVE)
  const oldBefore = await wholeStorage()
  await previewOpen()
  const oldAfter = await wholeStorage()
  const oldWrites = await page.evaluate(() => window.__saveWrites)
  check(
    oldBefore === oldAfter && oldWrites === 0,
    '?bonus=1 on an older save version migrates in memory only: whole localStorage the same, 0 writes',
    JSON.stringify({ same: oldBefore === oldAfter, oldWrites }),
  )
  // (c) a current save and a settings key: nothing rewritten.
  await page.evaluate((save) => localStorage.setItem('echo-sky-run.v1', JSON.stringify(save)), BONUS_SAVE)
  await page.evaluate(() => localStorage.setItem('echo-sky-run.settings.v1', JSON.stringify({ music: 0.3, effects: 0.4, speed: 100 })))
  const currentBefore = await wholeStorage()
  await previewOpen()
  const currentAfter = await wholeStorage()
  const currentWrites = await page.evaluate(() => window.__saveWrites)
  // (d) one settings change (SPEED steps on Space) — in memory only.
  await page.keyboard.press('Escape')
  await page.waitForTimeout(200)
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Space')
  await page.waitForTimeout(200)
  const changedLabel = await page.evaluate(() => window.__echoSkyRun.menu()?.items?.[window.__echoSkyRun.menu().index] ?? '')
  await page.keyboard.press('Escape')
  await page.waitForTimeout(200)
  const changedAfter = await wholeStorage()
  const changedWrites = await page.evaluate(() => window.__saveWrites)
  check(
    currentBefore === currentAfter &&
      currentWrites === 0 &&
      changedLabel === 'SPEED 70%' &&
      changedAfter === currentBefore &&
      changedWrites === 0,
    '?bonus=1 on a current save and with one settings change writes nothing: whole localStorage byte for byte the same, 0 writes',
    JSON.stringify({ currentSame: currentBefore === currentAfter, currentWrites, changedLabel, changedSame: changedAfter === currentBefore, changedWrites }),
  )

  // ---- The Clockmaker's ending (?ending=clockmaker) and the finished map -------------------------
  // The debug start only shows the ending; the finished game comes from a real win of 5-B, played from a
  // recorded run. The save starts without the flag, so the map before and after can be compared in one browser.
  const ENDING_URL = `${URL}${URL.includes('?') ? '&' : '?'}ending=clockmaker`
  const UNFINISHED_SAVE = {
    version: 5,
    bestSeconds: null,
    unlockedLevels: ['1-1', '5-1', '5-2', '5-3', '5-4'],
    relics: {},
    bestTimes: {},
    skipped: [],
    baronDefeated: false,
    secretExits: {},
  }
  // What the ending does is measured by its own clock. The machine's time only stops a run that hangs: a slow
  // machine draws a frame seconds late.
  const HANG_MS = 60000
  // `__frame` waits for the next drawn frame: true, or false when none came for a second. `__after` counts the drawn
  // frames the ending still stood after a key went down, so a skip can be told from an ending that ran out by itself.
  await page.addInitScript(() => {
    window.__frame = () => Promise.race([new Promise((r) => requestAnimationFrame(() => r(true))), new Promise((r) => setTimeout(() => r(false), 1000))])
    window.__after = null
    window.addEventListener('keydown', (event) => event.repeat || (window.__after = 0), { capture: true })
    const look = () => {
      if (window.__after !== null && window.__echoSkyRun?.ending?.() != null) window.__after += 1
      requestAnimationFrame(look)
    }
    requestAnimationFrame(look)
  })
  /** What runs inside the page has a limit out here too: a page that stands still cannot end its own wait. */
  const bounded = (work, ms) => Promise.race([work, new Promise((_, fail) => setTimeout(() => fail(new Error(`the page did not answer for ${ms / 1000} s`)), ms).unref())])
  const endingPast = (s) => page.waitForFunction((at) => (window.__echoSkyRun.ending()?.clock ?? 0) > at, s, { timeout: HANG_MS }).catch(() => {})
  const CREDITS = ['ECHO SKY RUN', 'A GAME BY BENJAMIN BORBE', 'THANK YOU FOR PLAYING']
  await page.evaluate((save) => localStorage.setItem('echo-sky-run.v1', JSON.stringify(save)), UNFINISHED_SAVE)
  await page.goto(MAP_URL, { waitUntil: 'load', timeout: HANG_MS })
  await page.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: HANG_MS })
  await page.waitForFunction(() => window.__echoSkyRun.overlayLines().some((l) => l.startsWith('1-1 ')), null, { timeout: HANG_MS })
  const beforeFinish = await page.evaluate(() => window.__echoSkyRun.overlayLines())
  check(
    beforeFinish.includes('WORLD 1 · 1-1') && !beforeFinish.some((l) => l.startsWith('WORLD 5')),
    'the map before the Clockmaker is beaten is World 1 and carries no finished mark',
    JSON.stringify(beforeFinish),
  )
  // The tile screen a player really sees carries no finished mark before the Clockmaker is beaten.
  await page.goto(URL, { waitUntil: 'load', timeout: HANG_MS })
  await page.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: HANG_MS })
  await page.waitForFunction(() => window.__echoSkyRun.screen() === 'tiles' && window.__echoSkyRun.overlayLines().some((l) => l === '5-1' || l.startsWith('5-1 ')), null, { timeout: HANG_MS })
  const tileBefore = await page.evaluate(() => window.__echoSkyRun.finishedMarks())
  check(tileBefore === 0, 'the tile screen before the Clockmaker is beaten carries no finished mark', JSON.stringify({ finishedMarks: tileBefore }))

  // The debug start opens the ending directly and writes nothing: no unfinished game becomes a finished one.
  await page.evaluate((save) => localStorage.setItem('echo-sky-run.v1', JSON.stringify(save)), UNFINISHED_SAVE)
  await page.goto(ENDING_URL, { waitUntil: 'load', timeout: HANG_MS })
  await page.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: HANG_MS })
  const bootEnding = await page.evaluate(() => ({ screen: window.__echoSkyRun.screen(), ending: window.__echoSkyRun.ending() }))
  check(
    bootEnding.screen === 'clockending' && bootEnding.ending !== null && bootEnding.ending.total === 27,
    '?ending=clockmaker opens the Clockmaker ending directly',
    JSON.stringify(bootEnding),
  )
  const shownOnly = await page.evaluate(() => localStorage.getItem('echo-sky-run.v1'))
  check(shownOnly === JSON.stringify(UNFINISHED_SAVE), '?ending=clockmaker leaves the save as it was, byte for byte', shownOnly)

  // A key inside the first second does not skip; after it, any key goes straight to the map.
  await page.evaluate((save) => localStorage.setItem('echo-sky-run.v1', JSON.stringify(save)), UNFINISHED_SAVE)
  await page.goto(MAP_URL, { waitUntil: 'load', timeout: HANG_MS })
  await page.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: HANG_MS })
  await page.waitForFunction(() => window.__echoSkyRun.overlayLines().some((l) => l.startsWith('1-1 ')), null, { timeout: HANG_MS })
  // The key goes down inside the page, on the ending's own clock. A machine that draws no frame between 0.15 s and
  // 0.9 s starts the ending again.
  const fiveBKey = timesKey('5-B')
  const earlyKey = await bounded(page.evaluate(async (fiveBKey) => {
    const api = window.__echoSkyRun
    let keyAt = null
    for (let n = 0; n < 20 && keyAt === null; n++) {
      api.startEnding()
      while ((api.ending()?.clock ?? 99) < 0.15) await window.__frame()
      const clock = api.ending()?.clock ?? 99
      if (clock > 0.9) continue
      keyAt = clock
      for (const type of ['keydown', 'keyup']) window.dispatchEvent(new KeyboardEvent(type, { code: 'Space', key: ' ', bubbles: true }))
    }
    await window.__frame()
    await window.__frame()
    return { keyAt, screen: api.screen(), ending: api.ending(), won: JSON.parse(localStorage.getItem('echo-sky-run.v1') ?? 'null')?.bestTimes?.[fiveBKey] !== undefined }
  }, fiveBKey), 2 * HANG_MS)
  check(
    earlyKey.screen === 'clockending' && earlyKey.ending !== null && earlyKey.keyAt !== null && earlyKey.keyAt < earlyKey.ending.ignoreSkip && !earlyKey.won,
    'a key in the first second does not skip the Clockmaker ending, and showing it finishes no game',
    JSON.stringify(earlyKey),
  )
  await endingPast(1.1)
  await page.keyboard.press('Space')
  await page.waitForFunction(() => window.__echoSkyRun.screen() === 'tiles', null, { timeout: HANG_MS }).catch(() => {})
  const skipped = await page.evaluate((fiveBKey) => ({
    framesAfterKey: window.__after,
    screen: window.__echoSkyRun.screen(),
    ending: window.__echoSkyRun.ending(),
    won: JSON.parse(localStorage.getItem('echo-sky-run.v1') ?? 'null')?.bestTimes?.[fiveBKey] !== undefined,
  }), fiveBKey)
  check(
    skipped.screen === 'tiles' && skipped.framesAfterKey !== null && skipped.framesAfterKey <= 2 && skipped.ending === null && !skipped.won,
    'after the first second a key skips the ending to the map',
    JSON.stringify(skipped),
  )

  // The real way: beat the Clockmaker in 5-B. The jump key stays down through the win and the ending's first second.
  await page.evaluate((save) => localStorage.setItem('echo-sky-run.v1', JSON.stringify(save)), UNFINISHED_SAVE)
  await page.goto(`${URL}?level=5-B`, { waitUntil: 'load', timeout: HANG_MS })
  await page.waitForFunction(() => Boolean(window.__echoSkyRun?.boss?.()?.clockmaker), null, { timeout: HANG_MS })
  const winRuns = JSON.parse(readFileSync(new globalThis.URL('./clockmaker-win.json', import.meta.url), 'utf8'))
  await page.keyboard.down('Space')
  const fight = await page.evaluate((runs) => {
    const game = window.__echoSkyRun
    game.reset()
    for (const [frames, input] of runs) {
      for (let i = 0; i < frames; i++) {
        const next = game.step(input)
        if (next.goalReached || next.deaths > 0) return { won: next.goalReached, deaths: next.deaths, hits: game.boss().hitsLanded }
      }
    }
    return { won: false, deaths: 0, hits: game.boss().hitsLanded }
  }, winRuns)
  check(fight.won && fight.deaths === 0 && fight.hits === 4, 'the recorded run beats the Clockmaker in 5-B', JSON.stringify(fight))
  // ---- 5-B room 4: the mouth box turns gold in the running game while a press would work ----------
  {
    const goldMouth = async (gold) => {
      const goldPage = await browser.newPage({ viewport: { width: 960, height: 540 } })
      try {
        await goldPage.goto(`${URL}?level=5-B&x=2176&y=48&freeze=1`, { waitUntil: 'load', timeout: HANG_MS })
        await goldPage.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: HANG_MS })
        return await goldPage.evaluate(async (gold) => {
          const api = window.__echoSkyRun
          api.hideControls()
          api.skipEntrance?.()
          const origin = 1952
          const wall = origin + 144
          const floor = 192
          for (let f = 0; f < 180; f++) api.step({})
          for (let f = 0; f < 200; f++) {
            if (api.state().lampGhost === 'carried') break
            api.step({ right: true })
          }
          for (let f = 0; f < 400; f++) {
            const s = api.state()
            if (s.lampGhost === 'carried' && s.grounded && s.x <= wall + 0.01 && Math.abs(s.y + 14 - floor) < 0.01) break
            api.step({ left: true })
          }
          if (gold) {
            for (let f = 0; f < 80; f++) {
              api.step({ left: true, jump: true, jumpPressed: f === 0 })
              const s = api.state()
              const bx = s.x - 10
              const by = s.y + 14
              if (s.lampGhost === 'carried' && api.echoBoxes().length === 0 && !s.grounded && bx >= origin + 112 && bx <= origin + 168 && by >= 108 && by <= 149) break
            }
          }
          api.hold()
          await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
          const ctx = document.querySelector('#game').getContext('2d')
          const camX = Math.round(api.drawnCameraX())
          const camY = Math.round(api.drawnCameraY())
          const { data } = ctx.getImageData(Math.round(origin + 112 - camX), Math.round(108 - camY), 56, 41)
          let goldPixels = 0
          for (let i = 0; i < data.length; i += 4) if (data[i] === 255 && data[i + 1] === 211 && data[i + 2] === 74) goldPixels++
          return { goldPixels, lampGhost: api.state().lampGhost, grounded: api.state().grounded, boxes: api.echoBoxes().length }
        }, gold)
      } finally {
        await goldPage.close()
      }
    }
    const before = await goldMouth(false)
    const during = await goldMouth(true)
    check(
      before.goldPixels === 0 && during.goldPixels > 0 && during.lampGhost === 'carried' && during.grounded === false && during.boxes === 0,
      '5-B room 4: the mouth box turns gold in the running game while a press would work',
      JSON.stringify({ before, during }),
    )
  }
  await page.waitForFunction(() => window.__echoSkyRun.screen() === 'clockending', null, { timeout: HANG_MS }).catch(() => {})
  for (let n = 0; n < HANG_MS / 100; n++) {
    await page.waitForTimeout(100)
    // Read before the repeat: the last one goes down when a fresh key would already skip.
    const clock = await page.evaluate(() => window.__echoSkyRun.ending()?.clock ?? 99)
    await page.keyboard.down('Space') // a second down without an up is the browser's auto-repeat
    if (clock > 1.2) break
  }
  await page.evaluate(async () => (await window.__frame(), await window.__frame()))
  await storedSaveWhen(page, (save, key) => typeof save.bestTimes?.[key] === 'number' && save.bestTimes[key] > 30, timesKey('5-B'))
  const heldKey = await page.evaluate(() => ({ screen: window.__echoSkyRun.screen(), ending: window.__echoSkyRun.ending(), save: JSON.parse(localStorage.getItem('echo-sky-run.v1') ?? 'null') }))
  await page.keyboard.up('Space')
  check(
    heldKey.screen === 'clockending' && heldKey.ending.clock > heldKey.ending.ignoreSkip && heldKey.save.bestTimes[timesKey('5-B')] > 30,
    'his win opens the ending, is saved with its time, and a key held through it does not skip it',
    JSON.stringify(heldKey),
  )
  await page.keyboard.press('Space')
  const leftEnding = await page.waitForFunction(() => window.__echoSkyRun.screen() === 'tiles', null, { timeout: HANG_MS }).then(() => true, () => false)
  const framesAfterKey = await page.evaluate(() => window.__after)
  check(leftEnding && framesAfterKey !== null && framesAfterKey <= 2, 'after his win a fresh key skips the ending to the map', JSON.stringify({ leftEnding, framesAfterKey }))

  // The map after the ending: World 5, finished, and a reload keeps it; its levels still start.
  await page.goto(MAP_URL, { waitUntil: 'load', timeout: HANG_MS })
  await page.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: HANG_MS })
  await page.waitForFunction(() => window.__echoSkyRun.overlayLines().some((l) => l.startsWith('WORLD 5')), null, { timeout: HANG_MS }).catch(() => {})
  const afterLines = await page.evaluate(() => window.__echoSkyRun.overlayLines())
  check(
    afterLines.some((l) => l.startsWith('WORLD 5')) &&
      afterLines.some((l) => l.startsWith('5-1 ')) &&
      afterLines.some((l) => l.startsWith('5-4 ')) &&
      afterLines.some((l) => l.startsWith('5-B ')),
    'the map shows World 5, ending with 5-B, as finished after the Clockmaker ending',
    JSON.stringify(afterLines),
  )
  const mapMarks = await page.evaluate(() => window.__echoSkyRun.finishedMarks())
  check(mapMarks === 2, 'the finished map draws the mark by the title and on the 5-B tile', JSON.stringify({ finishedMarks: mapMarks }))
  await page.reload({ waitUntil: 'load', timeout: HANG_MS })
  await page.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: HANG_MS })
  await page.waitForFunction(() => window.__echoSkyRun.overlayLines().some((l) => l.startsWith('WORLD 5')), null, { timeout: HANG_MS }).catch(() => {})
  const reloadLines = await page.evaluate(() => window.__echoSkyRun.overlayLines())
  check(reloadLines.some((l) => l.startsWith('WORLD 5')), 'a reload keeps the finished map', JSON.stringify(reloadLines))
  for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowRight')
  await page.keyboard.press('Space')
  await page.waitForFunction(() => window.__echoSkyRun.screen() === 'level', null, { timeout: HANG_MS }).catch(() => {})
  const again = await page.evaluate(() => ({ screen: window.__echoSkyRun.screen(), clockmaker: Boolean(window.__echoSkyRun.boss?.()?.clockmaker) }))
  check(again.screen === 'level' && again.clockmaker, 'the Clockmaker can be played again from the finished map', JSON.stringify(again))

  // The tile screen after the ending: the finished mark by its title and on the Clockmaker's tile, kept after a reload.
  await page.goto(URL, { waitUntil: 'load', timeout: HANG_MS })
  await page.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: HANG_MS })
  await page.waitForFunction(() => window.__echoSkyRun.screen() === 'tiles' && window.__echoSkyRun.overlayLines().some((l) => l === '5-1' || l.startsWith('5-1 ')), null, { timeout: HANG_MS })
  const tileAfter = await page.evaluate(() => window.__echoSkyRun.finishedMarks())
  check(tileAfter === 2, 'the tile screen after the Clockmaker is beaten carries the finished mark by its title and on 5-B', JSON.stringify({ finishedMarks: tileAfter }))
  await page.reload({ waitUntil: 'load', timeout: HANG_MS })
  await page.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: HANG_MS })
  await page.waitForFunction(() => window.__echoSkyRun.screen() === 'tiles' && window.__echoSkyRun.overlayLines().some((l) => l === '5-1' || l.startsWith('5-1 ')), null, { timeout: HANG_MS })
  const tileReload = await page.evaluate(() => window.__echoSkyRun.finishedMarks())
  check(tileReload === 2, 'a reload keeps both finished marks on the tile screen', JSON.stringify({ finishedMarks: tileReload }))

  // The ending's sounds: the slowed tick, the last beat, then World 5's track after the silence.
  await page.evaluate((save) => localStorage.setItem('echo-sky-run.v1', JSON.stringify(save)), UNFINISHED_SAVE)
  await page.goto(`${MAP_URL}&audiolog=1`, { waitUntil: 'load', timeout: HANG_MS })
  await page.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: HANG_MS })
  await page.waitForFunction(() => window.__echoSkyRun.overlayLines().some((l) => l.startsWith('1-1 ')), null, { timeout: HANG_MS })
  // The engine renders its sounds in a worker while the page loads. Starting the ending before that
  // bank is in would queue the first tick until the bank arrives, and the engine drops a queued sound
  // older than 500 ms as stale (and the ending's track could not start either): on a slow machine
  // the check then saw 4 of the 5 ticks. Wait for the engine to be ready before starting it.
  await page.waitForFunction(() => window.__echoSkyRun.audio().ready, null, { timeout: HANG_MS })
  await page.keyboard.press('KeyK') // unlocks audio, and before the ending starts it cannot skip it
  await page.evaluate(() => window.__echoSkyRun.startEnding())
  await endingPast(5.2)
  await page.evaluate(() => window.__frame())
  const sound = await page.evaluate(() => ({ screen: window.__echoSkyRun.screen(), audio: window.__echoSkyRun.audio() }))
  const recipes = (sound.audio.log ?? []).filter((e) => e.played).map((e) => e.recipe)
  check(
    sound.screen === 'clockending' &&
      recipes.filter((r) => r === 'clock-tick').length === 5 &&
      recipes.includes('clock-last') &&
      sound.audio.tracksStarted.includes('world-5'),
    'the Clockmaker ending slows the tick to one last beat, then starts World 5’s track',
    JSON.stringify({ screen: sound.screen, ticks: recipes.filter((r) => r === 'clock-tick').length, last: recipes.includes('clock-last'), tracks: sound.audio.tracksStarted }),
  )

  // Played to the end without a key: all five pictures, the three credits, then back to the map by itself.
  const FINISHED_SAVE = JSON.stringify({ ...UNFINISHED_SAVE, bestTimes: { '5-B': 40 } })
  await page.evaluate((save) => localStorage.setItem('echo-sky-run.v1', save), FINISHED_SAVE)
  await page.goto(ENDING_URL, { waitUntil: 'load', timeout: HANG_MS })
  await page.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: HANG_MS })
  await page.waitForFunction(() => window.__echoSkyRun.screen() === 'clockending', null, { timeout: HANG_MS })
  const PICTURE_TIMES = [[0, 5], [5, 10], [10, 16], [16, 21], [21, 27]] // `CLOCKMAKER_PICTURE_S`
  const playedOut = await bounded(page.evaluate(async ([credits, hang]) => {
    const api = window.__echoSkyRun
    const pictures = []
    let creditsSeen = false
    let endSeen = false
    let length = 0
    let clock = 0
    let seenAt = 0
    let framesPast = 0
    let drawn = true
    const gaps = []
    const t0 = performance.now()
    while (performance.now() - t0 < hang) {
      const e = api.ending()
      if (e !== null) {
        length = e.total
        if (e.clock - clock > 1) gaps.push([clock, e.clock])
        clock = e.clock
        seenAt = performance.now()
        if (drawn && clock > length) framesPast += 1
        if (pictures.length === 0 || pictures[pictures.length - 1] !== e.picture) pictures.push(e.picture)
        const lines = api.overlayLines()
        const creditsHere = credits.every((line) => lines.includes(line))
        if (creditsHere) creditsSeen = true
        if (creditsHere && lines.includes('THE END')) endSeen = true
      }
      if (api.screen() !== 'clockending') break
      drawn = await window.__frame()
    }
    // The ending's clock in the frame that showed the map, and how many frames it stood past its end.
    const endedAt = Math.round((clock + (performance.now() - seenAt) / 1000) * 100) / 100
    gaps.push([clock, endedAt])
    return { pictures, creditsSeen, endSeen, length, screen: api.screen(), endedAt, framesPast, gaps }
  }, [CREDITS, HANG_MS + 27000]), 2 * HANG_MS)
  check(
    playedOut.screen === 'tiles' &&
      // Every picture, in order. One may be missing only when nothing was drawn for all of its time.
      playedOut.pictures.every((n, i, all) => i === 0 || n > all[i - 1]) &&
      PICTURE_TIMES.every(([from, to], i) => playedOut.pictures.includes(i + 1) || playedOut.gaps.some(([a, b]) => a <= from + 0.1 && b >= to - 0.1)) &&
      playedOut.creditsSeen &&
      playedOut.endSeen &&
      playedOut.length === 27 &&
      playedOut.endedAt >= 27 &&
      playedOut.framesPast <= 1,
    'played to the end without a key: five pictures, THE END, the three credits, then the map by itself',
    JSON.stringify(playedOut),
  )
  const finishedSave = await page.evaluate(() => localStorage.getItem('echo-sky-run.v1'))
  check(finishedSave === FINISHED_SAVE, 'playing the ending to the end keeps the finished save as it was', finishedSave)

  // ---- level 4-1 on its own route, and its Relic Coin in the save after the finish ----------
  // World 4's first level. Its careful route takes the coin on the slab. The
  // coins reach the save only through the shell's completion write, so reading them back off the real key after
  // the flag proves the run-to-save handoff. The save also holds what a player of Gale Crossing left there, the
  // level that had the id before: its three coins stay his, and are not counted for this one.
  await page.evaluate(() => localStorage.removeItem('echo-sky-run.v1'))
  await page.goto(`${URL}?level=4-1`, { waitUntil: 'load' })
  await page.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
  await page.evaluate(() => {
    const save = JSON.parse(localStorage.getItem('echo-sky-run.v1'))
    localStorage.setItem('echo-sky-run.v1', JSON.stringify({ ...save, relics: { '4-1': 3 }, bestTimes: { '4-1': 7.1 } }))
  })
  await page.reload({ waitUntil: 'load' })
  await page.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
  const relicRun = await page.evaluate(() => {
    const game = window.__echoSkyRun
    game.reset()
    const inputs = game.routeInputs()
    let echoesPlaced = 0
    let previousEchoes = game.state().echoes
    for (let i = 0; i < inputs.length; i++) {
      const next = game.step(inputs[i])
      if (next.echoes > previousEchoes) echoesPlaced += 1
      previousEchoes = next.echoes
      if (next.goalReached) return { won: true, frames: i + 1, echoesPlaced, coins: next.relics, x: next.x }
      if (next.deaths > 0) return { won: false, died: true, frames: i + 1, coins: next.relics, x: next.x }
    }
    return { won: false, timedOut: true, steps: inputs.length }
  })
  check(relicRun.won && relicRun.echoesPlaced === 7, 'level 4-1 is cleared in the browser on seven Echoes', JSON.stringify(relicRun))
  check(relicRun.coins === 1, 'the 4-1 run collects the Relic Coin on the slab', JSON.stringify(relicRun))
  // The tally records the run from the frame loop, and the write lands a task later (in a Web Lock).
  const relicStored = await storedSaveWhen(
    page,
    (save, { timeKey, relicKey, coins }) =>
      save.relics?.[relicKey] === coins && typeof save.bestTimes?.[timeKey] === 'number' && save.bestTimes[timeKey] > 40,
    { timeKey: timesKey('4-1'), relicKey: relicsKey('4-1'), coins: relicRun.coins },
  )
  check(
    relicStored?.relics?.[relicsKey('4-1')] === relicRun.coins && relicStored?.relics?.['4-1'] === 3,
    'the coins collected in 4-1 are written to save.relics after the finish, beside the old level’s',
    JSON.stringify({ coins: relicRun.coins, relics: relicStored?.relics }),
  )
  check(
    relicStored?.bestTimes?.[timesKey('4-1')] > 40 && relicStored?.bestTimes?.['4-1'] === 7.1,
    'the time of 4-1 is a first best time, not measured against the old level’s',
    JSON.stringify(relicStored?.bestTimes),
  )
  const after41 = await page.evaluate(() => ({ screen: window.__echoSkyRun.screen(), items: window.__echoSkyRun.menu()?.items }))
  check(
    after41.screen === 'results' && after41.items?.includes('CONTINUE'),
    '4-1 ends on its results, not on the ending, and leads on to 4-2',
    JSON.stringify(after41),
  )

  // ---- level 4-2 on its own route ----------------------------------------------------------
  // Echoes left in moving water, two gates they hold open, two eels and a fan: played by the careful route's keys.
  await page.goto(`${URL}?level=4-2`, { waitUntil: 'load' })
  await page.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
  const spillway = await page.evaluate(() => {
    const game = window.__echoSkyRun
    game.reset()
    const inputs = game.routeInputs()
    for (let i = 0; i < inputs.length; i++) {
      const next = game.step(inputs[i])
      if (next.goalReached) return { won: true, frames: i + 1, x: next.x }
      if (next.deaths > 0) return { won: false, died: true, frames: i + 1, x: next.x }
    }
    return { won: false, timedOut: true, steps: inputs.length }
  })
  check(spillway.won, 'level 4-2 is cleared in the browser on its own route', JSON.stringify(spillway))
  const after42Save = await storedSaveWhen(
    page,
    (save, key) => typeof save.bestTimes?.[key] === 'number' && save.bestTimes[key] > 30,
    timesKey('4-2'),
  )
  const after42 = await page.evaluate(() => ({ screen: window.__echoSkyRun.screen(), items: window.__echoSkyRun.menu()?.items }))
  check(
    after42.screen === 'results' && after42.items?.includes('CONTINUE') && after42Save?.bestTimes?.[timesKey('4-2')] > 30,
    '4-2 ends on its results with a first best time, and leads on to 4-3',
    JSON.stringify({ screen: after42.screen, items: after42.items, bestTimes: after42Save?.bestTimes }),
  )

  // ---- level 4-3 on its own route ----------------------------------------------------------
  // Echoes over belts, one that goes on alone through a slit, a lift and two saws: played by the careful route's keys.
  await page.goto(`${URL}?level=4-3`, { waitUntil: 'load' })
  await page.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
  const assembly = await page.evaluate(() => {
    const game = window.__echoSkyRun
    game.reset()
    const inputs = game.routeInputs()
    for (let i = 0; i < inputs.length; i++) {
      const next = game.step(inputs[i])
      if (next.goalReached) return { won: true, frames: i + 1, x: next.x }
      if (next.deaths > 0) return { won: false, died: true, frames: i + 1, x: next.x }
    }
    return { won: false, timedOut: true, steps: inputs.length }
  })
  check(assembly.won, 'level 4-3 is cleared in the browser on its own route', JSON.stringify(assembly))
  const after43Save = await storedSaveWhen(
    page,
    (save, key) => typeof save.bestTimes?.[key] === 'number' && save.bestTimes[key] > 20,
    timesKey('4-3'),
  )
  const after43 = await page.evaluate(() => ({ screen: window.__echoSkyRun.screen(), items: window.__echoSkyRun.menu()?.items }))
  check(
    after43.screen === 'results' && after43.items?.includes('CONTINUE') && after43Save?.bestTimes?.[timesKey('4-3')] > 20,
    '4-3 ends on its results with a first best time, and leads on to 4-4',
    JSON.stringify({ screen: after43.screen, items: after43.items, bestTimes: after43Save?.bestTimes }),
  )

  // ---- level 4-4 on its own route ----------------------------------------------------------
  // The exam: one Echo handed from force to force, a saw, a timed door, a fan and eels, then the flood: played by the careful route's keys.
  await page.goto(`${URL}?level=4-4`, { waitUntil: 'load' })
  await page.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
  const storm = await page.evaluate(() => {
    const game = window.__echoSkyRun
    game.reset()
    const inputs = game.routeInputs()
    for (let i = 0; i < inputs.length; i++) {
      const next = game.step(inputs[i])
      if (next.goalReached) return { won: true, frames: i + 1, x: next.x }
      if (next.deaths > 0) return { won: false, died: true, frames: i + 1, x: next.x }
    }
    return { won: false, timedOut: true, steps: inputs.length }
  })
  check(storm.won, 'level 4-4 is cleared in the browser on its own route', JSON.stringify(storm))
  const after44Save = await storedSaveWhen(
    page,
    (save, key) => typeof save.bestTimes?.[key] === 'number' && save.bestTimes[key] > 30,
    timesKey('4-4'),
  )
  const after44 = await page.evaluate(() => ({ screen: window.__echoSkyRun.screen(), items: window.__echoSkyRun.menu()?.items }))
  check(
    after44.screen === 'results' && after44.items?.includes('CONTINUE') && after44Save?.bestTimes?.[timesKey('4-4')] > 30,
    '4-4 ends on its results with a first best time, and offers CONTINUE to the Stormwright’s rig',
    JSON.stringify({ screen: after44.screen, items: after44.items, bestTimes: after44Save?.bestTimes }),
  )
  // The CONTINUE row starts 4-B: the path's next level is the ox's fight, and the save holds it.
  await page.keyboard.press('Space')
  const into4B = await page
    .waitForFunction(() => window.__echoSkyRun.debug().fields.level !== '4-4', null, { timeout: 10000 })
    .then(() => true, () => false)
  const rig = await page.evaluate(() => ({ level: window.__echoSkyRun.debug().fields.level, boss: window.__echoSkyRun.boss() }))
  check(
    into4B && rig.level === '4-B' && rig.boss !== null && rig.boss.ox !== undefined,
    'clearing 4-4 continues into the Stormwright’s rig (4-B) and boots the ox',
    JSON.stringify({ level: rig.level, ribbon: rig.boss?.ribbon }),
  )

  // ---- level 1-2, driven deterministically ------------------------------------------------
  // The Millrace turns round three times, so it is played on its own scripted route, as 1-1 is. At each
  // gate the check reads the doors themselves: shut before the Echo is left, up as Pip goes through.
  await page.goto(`${URL}?level=1-2`, { waitUntil: 'load' })
  await page.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
  const run12 = await page.evaluate(() => {
    const game = window.__echoSkyRun
    game.reset()
    const inputs = game.routeInputs()
    // Each gate's doors by x, and the columns Pip is in as he goes through on its floor row.
    const gates = {
      granary: { from: 8, to: 8, floor: 16 },
      cellar: { from: 25, to: 25, floor: 28 },
      race: { from: 32, to: 34, floor: 17 },
    }
    const doorsOf = (g) => game.doors().filter((d) => d.x >= g.from * 16 && d.x <= g.to * 16)
    const shutAtStart = Object.values(gates).every((g) => doorsOf(g).length === g.to - g.from + 1 && doorsOf(g).every((d) => !d.open))
    const through = {}
    let echoesPlaced = 0
    let previousEchoes = game.state().echoes
    for (let i = 0; i < inputs.length; i++) {
      const next = game.step(inputs[i])
      if (next.echoes > previousEchoes) echoesPlaced += 1
      previousEchoes = next.echoes
      for (const [name, g] of Object.entries(gates)) {
        const inside = next.x + 12 > g.from * 16 && next.x < (g.to + 1) * 16 && Math.floor((next.y + 13) / 16) === g.floor - 1 && next.grounded
        if (inside) through[name] = (through[name] ?? true) && doorsOf(g).every((d) => d.open) && next.echoes === 1
      }
      if (next.goalReached) return { won: true, frames: i + 1, echoesPlaced, shutAtStart, through, x: next.x }
      if (next.deaths > 0) return { won: false, died: true, frames: i + 1, x: next.x }
    }
    return { won: false, timedOut: true, steps: inputs.length }
  })
  check(run12.won, 'level 1-2 is cleared', JSON.stringify(run12))
  check(
    run12.shutAtStart === true &&
      run12.echoesPlaced === 4 &&
      JSON.stringify(run12.through) === JSON.stringify({ granary: true, cellar: true, race: true }),
    "1-2's three gates start shut, and Pip goes under each while an Echo holds it up",
    JSON.stringify(run12),
  )

  // The same section times on 1-2: its walking route sets the bests, its fast route beats every one.
  // The clear above writes its save a task later; wait for it to land before clearing the store, or
  // the pagehide flush on the reload writes the old bests back after the removal.
  await storedSaveWhen(page, (save, key) => typeof save.bestTimes?.[key] === 'number' && save.bestTimes[key] > 0, timesKey('1-2'))
  await page.evaluate(() => localStorage.removeItem('echo-sky-run.v1'))
  await page.goto(`${URL}?level=1-2`, { waitUntil: 'load' })
  await page.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
  const sections12 = []
  for (const inputs of [null, level12FastRouteInputs()]) {
    const cleared = await clearLevel(0, inputs)
    await resultsOpen(page)
    sections12.push({ won: cleared.won, lines: (await readResults()).lines.filter((line) => /^S\d /.test(line)) })
  }
  check(
    sections12.every((run) => run.won && everySectionTimed(run.lines)) &&
      sections12[0].lines.every((line) => line.endsWith(' --')) &&
      everySectionGained(sections12[1].lines),
    '1-2 times all four sections of a run, and a faster run gains in each',
    JSON.stringify(sections12),
  )

  // ---- level 2-1, driven deterministically ------------------------------------------------
  // World 2's first level on its own scripted route: three slow Echoes, and a sprinting one past the buoys.
  await page.goto(`${URL}?level=2-1`, { waitUntil: 'load' })
  await page.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
  const run21 = await page.evaluate(() => {
    const game = window.__echoSkyRun
    game.reset()
    const inputs = game.routeInputs()
    let echoesPlaced = 0
    let previousEchoes = game.state().echoes
    for (let i = 0; i < inputs.length; i++) {
      const next = game.step(inputs[i])
      if (next.echoes > previousEchoes) echoesPlaced += 1
      previousEchoes = next.echoes
      if (next.goalReached) return { won: true, frames: i + 1, echoesPlaced, x: next.x }
      if (next.deaths > 0) return { won: false, died: true, frames: i + 1, x: next.x }
    }
    return { won: false, timedOut: true, steps: inputs.length }
  })
  check(run21.won && run21.echoesPlaced === 5, 'level 2-1 is cleared on five Echoes', JSON.stringify(run21))

  // ---- level 2-2, driven deterministically ------------------------------------------------
  // World 2's second level on its own scripted route: the switch Echo, the practice ride and the slow Echo under the stack.
  await page.goto(`${URL}?level=2-2`, { waitUntil: 'load' })
  await page.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
  const run22 = await page.evaluate(() => {
    const game = window.__echoSkyRun
    game.reset()
    const inputs = game.routeInputs()
    let echoesPlaced = 0
    let previousEchoes = game.state().echoes
    for (let i = 0; i < inputs.length; i++) {
      const next = game.step(inputs[i])
      if (next.echoes > previousEchoes) echoesPlaced += 1
      previousEchoes = next.echoes
      if (next.goalReached) return { won: true, frames: i + 1, echoesPlaced, x: next.x }
      if (next.deaths > 0) return { won: false, died: true, frames: i + 1, x: next.x }
    }
    return { won: false, timedOut: true, steps: inputs.length }
  })
  check(run22.won && run22.echoesPlaced === 3, 'level 2-2 is cleared on three Echoes', JSON.stringify(run22))

  // ---- level 2-3, driven deterministically ------------------------------------------------
  // World 2's third level on its own scripted route: the gull at the hatch, the bot, and the gull over the sea, each lured with one Echo.
  await page.goto(`${URL}?level=2-3`, { waitUntil: 'load' })
  await page.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
  const run23 = await page.evaluate(() => {
    const game = window.__echoSkyRun
    game.reset()
    const inputs = game.routeInputs()
    let echoesPlaced = 0
    let previousEchoes = game.state().echoes
    for (let i = 0; i < inputs.length; i++) {
      const next = game.step(inputs[i])
      if (next.echoes > previousEchoes) echoesPlaced += 1
      previousEchoes = next.echoes
      if (next.goalReached) return { won: true, frames: i + 1, echoesPlaced, x: next.x }
      if (next.deaths > 0) return { won: false, died: true, frames: i + 1, x: next.x }
    }
    return { won: false, timedOut: true, steps: inputs.length }
  })
  check(run23.won && run23.echoesPlaced === 3, 'level 2-3 is cleared on three Echoes', JSON.stringify(run23))

  // ---- level 2-4, driven deterministically ------------------------------------------------
  // World 2's fourth level on its own scripted route: the ferry, the messenger, the tender and both launches of the moment, each on one Echo.
  await page.goto(`${URL}?level=2-4`, { waitUntil: 'load' })
  await page.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
  const run24 = await page.evaluate(() => {
    const game = window.__echoSkyRun
    game.reset()
    const inputs = game.routeInputs()
    let echoesPlaced = 0
    let previousEchoes = game.state().echoes
    for (let i = 0; i < inputs.length; i++) {
      const next = game.step(inputs[i])
      if (next.echoes > previousEchoes) echoesPlaced += 1
      previousEchoes = next.echoes
      if (next.goalReached) return { won: true, frames: i + 1, echoesPlaced, x: next.x }
      if (next.deaths > 0) return { won: false, died: true, frames: i + 1, x: next.x }
    }
    return { won: false, timedOut: true, steps: inputs.length }
  })
  check(run24.won && run24.echoesPlaced === 5, 'level 2-4 is cleared on five Echoes', JSON.stringify(run24))

  // ---- level 3-1, driven deterministically ------------------------------------------------
  // World 3's first level on its own scripted route: a ghost left before every drop, and the warp back to it.
  await page.goto(`${URL}?level=3-1`, { waitUntil: 'load' })
  await page.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
  const run31 = await page.evaluate(() => {
    const game = window.__echoSkyRun
    game.reset()
    const inputs = game.routeInputs()
    let echoesPlaced = 0
    let previousEchoes = game.state().echoes
    for (let i = 0; i < inputs.length; i++) {
      const next = game.step(inputs[i])
      if (next.echoes > previousEchoes) echoesPlaced += 1
      previousEchoes = next.echoes
      if (next.goalReached) return { won: true, frames: i + 1, echoesPlaced, x: next.x }
      if (next.deaths > 0) return { won: false, died: true, frames: i + 1, x: next.x }
    }
    return { won: false, timedOut: true, steps: inputs.length }
  })
  check(run31.won && run31.echoesPlaced === 6, 'level 3-1 is cleared on six Echoes', JSON.stringify(run31))

  // ---- level 3-2, driven deterministically ------------------------------------------------
  // World 3's second level on its own scripted route: a ghost left beside each door and in the wall's path.
  await page.goto(`${URL}?level=3-2`, { waitUntil: 'load' })
  await page.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
  const run32 = await page.evaluate(() => {
    const game = window.__echoSkyRun
    game.reset()
    const inputs = game.routeInputs()
    let echoesPlaced = 0
    let previousEchoes = game.state().echoes
    for (let i = 0; i < inputs.length; i++) {
      const next = game.step(inputs[i])
      if (next.echoes > previousEchoes) echoesPlaced += 1
      previousEchoes = next.echoes
      if (next.goalReached) return { won: true, frames: i + 1, echoesPlaced, x: next.x }
      if (next.deaths > 0) return { won: false, died: true, frames: i + 1, x: next.x }
    }
    return { won: false, timedOut: true, steps: inputs.length }
  })
  check(run32.won && run32.echoesPlaced === 5, 'level 3-2 is cleared on five Echoes', JSON.stringify(run32))

  // ---- level 3-3, driven deterministically ------------------------------------------------
  // World 3's third level on its own scripted route: a ghost left for the Mirror-Slimes to leap to, and the warp back to it.
  await page.goto(`${URL}?level=3-3`, { waitUntil: 'load' })
  await page.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
  const run33 = await page.evaluate(() => {
    const game = window.__echoSkyRun
    game.reset()
    const inputs = game.routeInputs()
    let echoesPlaced = 0
    let previousEchoes = game.state().echoes
    for (let i = 0; i < inputs.length; i++) {
      const next = game.step(inputs[i])
      if (next.echoes > previousEchoes) echoesPlaced += 1
      previousEchoes = next.echoes
      if (next.goalReached) return { won: true, frames: i + 1, echoesPlaced, x: next.x }
      if (next.deaths > 0) return { won: false, died: true, frames: i + 1, x: next.x }
    }
    return { won: false, timedOut: true, steps: inputs.length }
  })
  check(run33.won && run33.echoesPlaced === 4, 'level 3-3 is cleared on four Echoes', JSON.stringify(run33))

  // ---- level 3-4, driven deterministically ------------------------------------------------
  // World 3's twist on its own scripted route: the warp past the moving wall, the ghost that draws the two bats down, and the last door.
  await page.goto(`${URL}?level=3-4`, { waitUntil: 'load' })
  await page.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
  const run34 = await page.evaluate(() => {
    const game = window.__echoSkyRun
    game.reset()
    const inputs = game.routeInputs()
    let echoesPlaced = 0
    let previousEchoes = game.state().echoes
    for (let i = 0; i < inputs.length; i++) {
      const next = game.step(inputs[i])
      if (next.echoes > previousEchoes) echoesPlaced += 1
      previousEchoes = next.echoes
      if (next.goalReached) return { won: true, frames: i + 1, echoesPlaced, x: next.x }
      if (next.deaths > 0) return { won: false, died: true, frames: i + 1, x: next.x }
    }
    return { won: false, timedOut: true, steps: inputs.length }
  })
  check(run34.won && run34.echoesPlaced === 3, 'level 3-4 is cleared on three Echoes', JSON.stringify(run34))

  // ---- the Echo refusal cue: a grounded press says why, a mid-air press still places -------
  // The operator reported "press c does not work on the current position" on the old 1-2. The rule is right
  // (the Echo box sits inside the floor tile), so the cue must read as a refusal and name the fix.
  await page.goto(`${URL}?level=test-old-1-2`, { waitUntil: 'load' })
  await page.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
  const refused = await page.evaluate(async () => {
    const api = window.__echoSkyRun
    api.hideControls()
    api.reset()
    for (let i = 0; i < 180 && !api.state().grounded; i++) api.step({})
    const grounded = api.state().grounded
    const after = api.step({ echoPressed: true })
    // Let the cue's 3-frame fade-in finish before freezing: a still frame taken on the press itself
    // is drawn at alpha 0, so the panel is invisible by design until the next few steps.
    for (let i = 0; i < 5; i++) api.step({})
    // Freeze so the cue is drawn at a still frame, then read the panel's own pixels back.
    api.hold()
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
    const cue = api.refusalCue()
    let panelPixels = 0
    if (cue !== null) {
      const game = document.querySelector('#game')
      const { data } = game
        .getContext('2d')
        .getImageData(
          Math.round(cue.x - api.drawnCameraX()),
          Math.round(cue.y - api.drawnCameraY()),
          cue.w,
          cue.h,
        )
      for (let i = 0; i < data.length; i += 4) {
        const r = data[i]
        const g = data[i + 1]
        const b = data[i + 2]
        // The panel fill (#1C1826) and the refusal rim (#FF5A4D).
        if ((r === 0x1c && g === 0x18 && b === 0x26) || (r === 0xff && g === 0x5a && b === 0x4d)) panelPixels++
      }
    }
    return { grounded, echoes: after.echoes, airCharges: after.airCharges, cue, panelPixels }
  })
  check(
    refused.grounded &&
      refused.echoes === 0 &&
      refused.airCharges === 1 &&
      refused.cue?.active === true &&
      refused.cue?.text === 'JUMP THEN C' &&
      refused.panelPixels > 0,
    'a grounded Echo press is refused, and the cue says "JUMP THEN C" on the canvas',
    JSON.stringify(refused),
  )

  const placedMidAir = await page.evaluate(async () => {
    const api = window.__echoSkyRun
    api.hideControls()
    api.reset()
    for (let i = 0; i < 180 && !api.state().grounded; i++) api.step({})
    // The Echo box is wider than Pip, so at spawn (next to the room's left wall, col 0 solid on every row)
    // it would clip that wall at any height. Walk clear of it first, then jump and press C in the air.
    for (let i = 0; i < 120 && api.state().x < 40; i++) api.step({ right: true })
    api.step({ jump: true, jumpPressed: true })
    // Rise clear of the floor: the Echo box sits at his feet, so a press taken while his feet are
    // still within the floor tile would be refused for the same grounded reason this test separates.
    for (let i = 0; i < 12; i++) api.step({ jump: true })
    const airborne = !api.state().grounded
    const after = api.step({ echoPressed: true, jump: true })
    return { airborne, echoes: after.echoes, airCharges: after.airCharges, refusedCue: api.juice().refusedCue }
  })
  check(
    placedMidAir.airborne &&
      placedMidAir.echoes === 1 &&
      placedMidAir.airCharges === 0 &&
      placedMidAir.refusedCue === 0,
    'a mid-air Echo press is accepted and raises no refusal cue',
    JSON.stringify(placedMidAir),
  )

  // ---- the refusal cue from a REAL C key on solid ground ------------------------------------
  // The checks above drive the step seam (`api.step({ echoPressed: true })`): they prove the cue is
  // drawn, but never that the C key reaches it — the exact gap the operator's report ("press c does
  // not work on the current position") sits in. This block drives the real input path — a trusted
  // keydown through the live frame loop — and fails on a build where the key never reaches
  // `edge.echo`, which the seam cannot catch.
  await openAudioPage('&level=test-old-1-2&vol=0')
  await page.waitForFunction(() => window.__echoSkyRun.state().grounded, null, { timeout: 10000 })
  // Wait for both audio banks: the press plays the refuse sound synchronously, and a bank that is
  // not ready yet would leave the sound pending past its 500 ms flush window.
  await page.waitForFunction(() => window.__echoSkyRun.audio().ready, null, { timeout: 15000 })
  const realBefore = await page.evaluate(() => {
    const api = window.__echoSkyRun
    const s = api.state()
    return { echoes: s.echoes, airCharges: s.airCharges, logLen: (api.audio().log ?? []).length }
  })
  await page.keyboard.press('KeyC')
  const realRefused = await page.evaluate(async (before) => {
    const api = window.__echoSkyRun
    // Poll the live loop until the cue is up and active: the keydown sets `edge.echo`, the next
    // fixed step consumes it, and the grounded refusal raises the cue.
    const deadline = performance.now() + 5000
    while (performance.now() < deadline) {
      const cue = api.refusalCue()
      if (cue !== null && cue.active === true && cue.text === 'JUMP THEN C') break
      await new Promise((r) => requestAnimationFrame(r))
    }
    // Step deterministically to the frame where the cue is fully opaque (its 3-frame fade-in), then
    // freeze so the still shows the bubble at full alpha rather than a wall-clock-dependent frame.
    let guard = 0
    while (api.juice().refusedCue > 69 && guard < 10) {
      api.step({})
      guard += 1
    }
    api.hold()
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
    const cue = api.refusalCue()
    const game = document.querySelector('#game')
    const ctx2d = game.getContext('2d')
    let panelPixels = 0
    if (cue !== null) {
      const { data } = ctx2d.getImageData(
        Math.round(cue.x - api.drawnCameraX()),
        Math.round(cue.y - api.drawnCameraY()),
        cue.w,
        cue.h,
      )
      for (let i = 0; i < data.length; i += 4) {
        const r = data[i]
        const g = data[i + 1]
        const b = data[i + 2]
        // The panel fill (#1C1826) and the refusal rim (#FF5A4D).
        if ((r === 0x1c && g === 0x18 && b === 0x26) || (r === 0xff && g === 0x5a && b === 0x4d)) panelPixels++
      }
    }
    const s = api.state()
    const fresh = (api.audio().log ?? []).slice(before.logLen)
    return {
      grounded: s.grounded,
      echoes: s.echoes,
      airCharges: s.airCharges,
      cue,
      panelPixels,
      fresh,
      refuseSound: fresh.filter(
        (e) => e.event === 'echo-refuse' && e.recipe === 'echo-refuse' && e.played === true,
      ).length,
      placeSound: fresh.filter((e) => e.event === 'echo-place').length,
    }
  }, realBefore)
  await page.screenshot({ path: '/tmp/echo-sky-run-refuse.png' })
  console.log('refusal screenshot: /tmp/echo-sky-run-refuse.png')
  check(
    realRefused.grounded === true &&
      realRefused.echoes === 0 &&
      realRefused.airCharges === 1 &&
      realRefused.cue?.active === true &&
      realRefused.cue?.text === 'JUMP THEN C' &&
      realRefused.panelPixels > 0 &&
      realRefused.refuseSound === 1 &&
      realRefused.placeSound === 0,
    'a real C key on solid ground is refused: the cue, the refuse sound, no Echo, the charge kept',
    JSON.stringify(realRefused),
  )

  // ---- the real C key in the air still places, and raises no cue ----------------------------
  // Pip stands where an Echo has room at every height of the jump: it is wider than he is, and further right a
  // wall refuses it over part of the way up and down.
  await page.goto(`${URL}?level=test-old-1-2&x=56&y=242`, { waitUntil: 'load' })
  await page.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
  // Where Pip was when the key arrived. On a slow machine he can have landed by then, and that press proves
  // nothing about the air, so he jumps again. A press that arrives in the air counts, whatever came of it.
  await page.evaluate(() => {
    window.addEventListener('keydown', (e) => {
      if (e.code === 'KeyC') window.__airborneAtC = !window.__echoSkyRun.state().grounded
    }, true)
  })
  let midAirBefore = { airborne: false }
  for (let jump = 0; jump < 5 && !midAirBefore.airborne; jump++) {
    // The bubble of a press that came too late has to be gone before the next one is judged.
    await page.waitForFunction(() => window.__echoSkyRun.state().grounded && window.__echoSkyRun.refusalCue()?.active !== true, null, { timeout: 10000 })
    await page.keyboard.down('Space')
    // Rise clear of the floor: a press taken while the feet are still in the floor tile is refused
    // for the same grounded reason this check separates from.
    // A machine so slow that it never sees Pip up there gets another jump.
    const rising = await page.waitForFunction(() => window.__echoSkyRun.state().y < 230, null, { timeout: 2000 }).then(
      () => true,
      () => false,
    )
    if (rising) await page.keyboard.press('KeyC')
    await page.keyboard.up('Space')
    midAirBefore = await page.evaluate(() => ({ airborne: window.__airborneAtC === true }))
  }
  const realPlaced = await page.evaluate(async () => {
    const api = window.__echoSkyRun
    const deadline = performance.now() + 5000
    while (performance.now() < deadline && api.state().echoes < 1) {
      await new Promise((r) => requestAnimationFrame(r))
    }
    const s = api.state()
    const cue = api.refusalCue()
    return { echoes: s.echoes, airCharges: s.airCharges, cueActive: cue !== null && cue.active === true }
  })
  check(
    midAirBefore.airborne === true &&
      realPlaced.echoes === 1 &&
      realPlaced.airCharges === 0 &&
      realPlaced.cueActive === false,
    'a real C key in the air places an Echo and raises no refusal cue',
    JSON.stringify({ ...midAirBefore, ...realPlaced }),
  )

  // ---- the real C key in the air beside a wall, which refuses the Echo --------------------------
  const besideWall = await pressBesideWall(page, URL)
  check(holdsWallSignRule(besideWall), WALL_SIGN_RULE, JSON.stringify(besideWall))
  const otherReasons = await pressForOtherReasons(page, URL)
  check(holdsOtherReasonsRule(otherReasons), OTHER_REASONS_RULE, JSON.stringify(otherReasons))
  const vaultSign = await pressTwiceInTheVault(page, URL)
  check(holdsVaultSignRule(vaultSign), VAULT_SIGN_RULE, JSON.stringify(vaultSign))
  const supplySign = await pressWithoutSupply(page, URL)
  check(holdsSupplySignRule(supplySign), SUPPLY_SIGN_RULE, JSON.stringify(supplySign))
  const lampSign = await pressBeforeTheLamp(page, URL)
  check(holdsLampSignRule(lampSign), LAMP_SIGN_RULE, JSON.stringify(lampSign))
  // ---- 1-B: a press queued during the death pop stays quiet; a fresh press on the first step after a death shows NO ROOM ----
  for (const device of ['keyboard', 'pad']) {
    const afterDeath = await pressAfterDeath(browser, URL, device)
    check(holdsDeathPressRule(afterDeath), `${device}: ${DEATH_PRESS_RULE}`, JSON.stringify(afterDeath))
  }

  // ---- the painted bubbles of the new reasons: ONE ECHO and FLAG MAKES YOU BIG ------------------
  // The seam steps do not draw, so each block holds the loop, lets a frame paint and reads the canvas
  // at the bubble's own box: the panel fill (#1C1826) and its rim (refusal #FF5A4D, brass #D4A52A).
  // Palette-independent: the box's first row must be one opaque rim colour (refusal red, or the
  // level palette's brass for the flag reason) and the panel fill (#1C1826) painted inside it.
  const readPainted = async (page, kind = 'refusal') => {
    const r = await page.evaluate(async (kind) => {
      const api = window.__echoSkyRun
      api.hold()
      await new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(res)))
      const cue = kind === 'grew' ? api.grewCue() : api.refusalCue()
      if (cue === null || cue.active !== true || cue.w < 8 || cue.h < 8) return { text: null, painted: false }
      const { data, width } = document
        .querySelector('#game')
        .getContext('2d')
        .getImageData(Math.round(cue.x - api.drawnCameraX()), Math.round(cue.y - api.drawnCameraY()), cue.w, cue.h)
      const rim = [data[0], data[1], data[2], data[3]]
      if (rim[3] !== 255) return { text: cue.text, painted: false }
      if (rim[0] === 0x1c && rim[1] === 0x18 && rim[2] === 0x26) return { text: cue.text, painted: false }
      let rimRow = 0
      let panel = 0
      let letters = 0
      const height = data.length / 4 / width
      for (let i = 0; i < data.length; i += 4) {
        const col = (i / 4) % width
        const row = Math.floor(i / 4 / width)
        if (row === 0) {
          if (data[i] === rim[0] && data[i + 1] === rim[1] && data[i + 2] === rim[2]) rimRow++
        } else if (data[i] === 0x1c && data[i + 1] === 0x18 && data[i + 2] === 0x26) panel++
        // The letters inside the panel: any opaque interior pixel that is not the panel's fill.
        else if (col >= 1 && col <= width - 2 && row <= height - 2 && data[i + 3] === 255) letters++
      }
      return { text: cue.text, painted: rimRow === width && panel > 0 && letters >= 10, letters }
    }, kind)
    return r
  }
  await page.goto(`${URL}?level=3-1`, { waitUntil: 'load' })
  await page.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
  await page.evaluate(() => window.__echoSkyRun.hideControls())
  const oneEcho = await page.evaluate(() => {
    const api = window.__echoSkyRun
    api.reset()
    for (let i = 0; i < 180 && !api.state().grounded; i++) api.step({})
    api.step({ jump: true, jumpPressed: true })
    for (let i = 0; i < 6; i++) api.step({ jump: true })
    api.step({ jump: true, echoPressed: true })
    // Walk right until he stands on solid ground (not his own ghost) and the charge refills.
    for (let i = 0; i < 240 && !(api.state().grounded && api.state().airCharges === 1); i++) api.step({ right: true })
    // A tap: nothing at the press (a warp may be on offer), the reason at the release.
    api.step({ echoPressed: true, echoHeldF: 1 })
    const atPress = api.refusalCue()?.active === true ? api.refusalCue().text : null
    api.step({ echoHeldF: 0 })
    for (let i = 0; i < 4; i++) api.step({})
    return { echoes: api.state().echoes, airCharges: api.state().airCharges, atPress, text: api.refusalCue()?.text ?? null }
  })
  const oneEchoPainted = await readPainted(page, 'refusal')
  check(
    oneEcho.echoes === 1 && oneEcho.airCharges === 1 && oneEcho.atPress === null && oneEcho.text === 'ONE ECHO' && oneEchoPainted.text === 'ONE ECHO' && oneEchoPainted.painted,
    'World 3: a tap of C with an Echo alive says nothing at the press and ONE ECHO in the painted bubble at the release',
    JSON.stringify({ ...oneEcho, ...oneEchoPainted }),
  )
  // On the dock a tile before the yard's flag, behind the gate.
  await page.goto(`${URL}?level=2-1&x=${(FLAG_2_1.yard - 1) * TILE}&y=${DOCK_ROW_2_1 * TILE - SMALL_H}`, { waitUntil: 'load' })
  await page.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
  await page.evaluate(() => window.__echoSkyRun.hideControls())
  const grew = await page.evaluate(() => {
    const api = window.__echoSkyRun
    let power = api.state().power
    let steps = 0
    while (power !== 'super' && steps < 400) {
      api.step({ right: true })
      power = api.state().power
      steps += 1
    }
    for (let i = 0; i < 6; i++) api.step({})
    return { power, text: api.grewCue()?.text ?? null }
  })
  const grewPainted = await readPainted(page, 'grew')
  check(
    grew.power === 'super' && grew.text === 'FLAG MAKES YOU BIG' && grewPainted.text === 'FLAG MAKES YOU BIG' && grewPainted.painted,
    'the late flag that grows Pip says FLAG MAKES YOU BIG in the painted brass bubble',
    JSON.stringify({ ...grew, ...grewPainted }),
  )

  // ---- the windmill ride, on the old 1-3, driven deterministically ----------------------------
  // No shipped level has a windmill Pip must board and ride up. The old 1-3's route rises and then rides: the mill wall is twice a jump, and the windmill's treads are
  // the way up it. "Run right and jump at walls" cannot board a wheel, so this level is driven by the
  // toolkit's own decision (`game.autopilot`), the one function `src/toolkit/autopilot.ts` and the
  // vitest clears share — walk to the boarding spot, hop until a tread takes Pip, then hands off.
  await page.goto(`${URL}?level=test-old-1-3`, { waitUntil: 'load' })
  await page.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
  const rideOld13 = await page.evaluate(() => {
    const game = window.__echoSkyRun
    game.reset()
    let previousEchoes = game.state().echoes
    let echoesPlaced = 0
    let echoUsed = false
    let rodeFrames = 0
    // The main path is Echo-gated three times — the first lift, the bridge, the mill. The driver
    // sprints, so it offers the sprint placements in order, exactly as `runAutopilot` does, at the x
    // values `OLD_LEVEL_1_3_ECHO_PLACEMENTS.sprint` carries; the mill's is a threshold, and the shared
    // decision places that Echo at the top of the dismount.
    const ECHO_XS = [88 * 16 + 4, 1684, 162 * 16]
    let placement = 0
    for (let i = 0; i < 4000; i++) {
      const echoAt = placement < ECHO_XS.length ? ECHO_XS[placement] : null
      const d = game.autopilot(echoAt, echoUsed)
      if (d.echoReason === 'spot' && echoAt !== null) {
        placement += 1
        echoUsed = placement >= ECHO_XS.length
      } else {
        echoUsed = d.echoUsed
      }
      if (!d.right && !d.left && game.state().grounded) rodeFrames += 1
      const next = game.step({
        left: d.left,
        right: d.right,
        jump: d.jump,
        jumpPressed: d.jumpPressed,
        sprint: true,
        echoPressed: d.echoPressed,
      })
      if (next.echoes > previousEchoes) echoesPlaced += 1
      previousEchoes = next.echoes
      if (next.goalReached) return { won: true, frames: i + 1, echoesPlaced, rodeFrames, x: next.x }
      if (next.deaths > 0) return { won: false, died: true, frames: i + 1, x: next.x }
    }
    return { won: false, timedOut: true }
  })
  check(rideOld13.won, 'the old 1-3 is cleared', JSON.stringify(rideOld13))
  check(rideOld13.rodeFrames > 60, 'the old 1-3 is cleared by riding the windmill, hands off', JSON.stringify(rideOld13))
  check(rideOld13.echoesPlaced === 3, 'the old 1-3 clears with three Echoes: the first lift, the bridge, the mill', JSON.stringify(rideOld13))

  // ---- level 1-3, driven deterministically, and its pictures ----------------------------------
  // Rooftop Ruse goes past the hatch and back, so it is played on its own scripted route, as 1-1 and 1-2
  // are. The court's bot is read off the live enemies when Pip stands in the court: at the far end of its floor.
  await page.goto(`${URL}?level=1-3`, { waitUntil: 'load' })
  await page.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
  // Its places come from the level, in tiles; the lure is the last Echo of the route.
  const court13 = { from: COURT.fromCol, step: COURT.stepCol, floor: COURT.floorRow, hatchFrom: HATCH.fromCol, hatchTo: HATCH.toCol }
  const run13 = await page.evaluate((at) => {
    const game = window.__echoSkyRun
    game.reset()
    const inputs = game.routeInputs()
    const lure = inputs.filter((input) => input.echoPressed).length
    // The court's bot is the one enemy between the tower and the step in the court.
    const guard = () => game.enemyXs().find((x) => x > (at.from - 1) * 16 && x < at.step * 16) / 16
    let echoesPlaced = 0
    let previousEchoes = game.state().echoes
    let during = null
    for (let i = 0; i < inputs.length; i++) {
      const next = game.step(inputs[i])
      if (next.echoes > previousEchoes) echoesPlaced += 1
      previousEchoes = next.echoes
      if (during === null && echoesPlaced === lure && next.grounded && next.x > (at.hatchFrom - 1) * 16 && next.x < (at.hatchTo + 1) * 16 && next.y < at.floor * 16) during = guard()
      if (next.goalReached) return { won: true, frames: i + 1, deaths: next.deaths, echoesPlaced, during, x: next.x }
      if (next.deaths > 0) return { won: false, died: true, frames: i + 1, x: next.x }
    }
    return { won: false, timedOut: true, steps: inputs.length }
  }, court13)
  check(run13.won, 'level 1-3 is cleared', JSON.stringify(run13))
  check(
    run13.echoesPlaced === 3 && run13.during - HATCH.toCol > 4.4,
    "1-3's bot stands at the far end of the court, at the Echo, when Pip comes up through the hatch",
    JSON.stringify(run13),
  )

  // The same two rules as on 1-1, for a solid tile and a sprite's feet, on 1-3's roofs and in its cellar.
  const ruseSeams = []
  for (const query of ['?level=1-3&x=60&y=274', `?level=1-3&x=${(CELLAR.fromCol + 3) * 16}&y=${CELLAR.floorRow * 16 - 14}`, `?level=1-3&x=${(DIP.fromCol + 5) * 16}&y=${DIP.floorRow * 16 - 14}`]) ruseSeams.push(await flightSeams(query))
  check(
    ruseSeams.every((s) => s.checked > 1000 && s.holes === 0) && new Set(ruseSeams.map((s) => s.camY)).size > 1,
    '1-3 has no seams on the first roofs, in the cellar and in the dip: solid tiles are opaque but for their rounded outer corners',
    JSON.stringify(ruseSeams),
  )

  // What the moment is told by: red chevrons under the hatch and the bot's eyes. `lookAt` plays the route up
  // to a frame, holds it, and reads the drawn canvas.
  const lookAt = async (frame, idle = 0) => {
    await openFrozen('?level=1-3')
    return page.evaluate(
      async ({ frame, idle, at }) => {
        const api = window.__echoSkyRun
        const inputs = api.routeInputs()
        for (let i = 0; i < frame; i++) api.step(inputs[i])
        for (let i = 0; i < idle; i++) api.step({})
        api.hold()
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
        const game = document.querySelector('#game')
        const { data } = game.getContext('2d').getImageData(0, 0, game.width, game.height)
        const camX = Math.round(api.cameraX())
        const camY = Math.round(api.cameraY())
        // Pixels of one colour in a world box.
        const count = (hex, x0, y0, w, h) => {
          const want = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
          let n = 0
          for (let y = Math.max(0, y0 - camY); y < Math.min(game.height, y0 + h - camY); y++) {
            for (let x = Math.max(0, x0 - camX); x < Math.min(game.width, x0 + w - camX); x++) {
              const i = (y * game.width + x) * 4
              if (want.every((c, k) => data[i + k] === c)) n++
            }
          }
          return n
        }
        const bot = api.elements().find((e) => e.name === 'steam-turtle' && e.x > (at.from - 1) * 16 && e.x < at.step * 16)
        const head = [Math.floor(bot.x) - 2, Math.floor(bot.y) - 16, 22, 26]
        const ring = api.elements().find((e) => e.name === 'echo-ring')
        return {
          bot: bot.x / 16,
          chevrons: count('#EC4A50', at.hatchFrom * 16, at.floor * 16, 3 * 16, 3 * 16),
          red: count('#FF4A3D', ...head),
          blue: count('#46C8F5', ...head),
          ring: ring === undefined ? -1 : count('#E9FBFF', Math.round(ring.x), Math.round(ring.y), ring.w, ring.h),
        }
      },
      { frame, idle, at: court13 },
    )
  }
  const lure = await page.evaluate(() => {
    const inputs = window.__echoSkyRun.routeInputs()
    const echoes = inputs.flatMap((input, i) => (input.echoPressed ? [i] : []))
    const echo = echoes[echoes.length - 1]
    return { echo, up: inputs.findIndex((input, i) => i > echo + 45 && input.jumpPressed) }
  })
  const guarded = await lookAt(lure.echo - 60)
  const clear = await lookAt(lure.up)
  check(
    guarded.bot < HATCH.toCol + 3 && guarded.chevrons === 0 && guarded.red > 4 && guarded.blue === 0,
    "1-3 before the lure: the bot is red-eyed, after Pip, and no chevron is lit under the hatch",
    JSON.stringify({ ...lure, ...guarded }),
  )
  check(
    clear.bot > HATCH.toCol + 4.4 && clear.chevrons > 60 && clear.blue > 4 && clear.red === 0,
    '1-3 with the Echo in the bay: the bot is blue-eyed, at the Echo, and the chevrons are lit under the hatch',
    JSON.stringify(clear),
  )
  const ringNew = await lookAt(lure.echo + 1)
  const ringOld = await lookAt(lure.echo + 1, 120)
  check(
    ringNew.ring > 0 && ringOld.ring > 0 && ringOld.ring / ringNew.ring >= 0.3 && ringOld.ring / ringNew.ring <= 0.7,
    "on 1-3 the lure's timer ring is drawn and halves as the Echo ages 120 of its 240 frames",
    JSON.stringify({ full: ringNew.ring, half: ringOld.ring }),
  )

  const wayChimes = await countWayChimes(page, URL)
  check(holdsWayChimeRule(wayChimes), WAY_CHIME_RULE, JSON.stringify(wayChimes))

  const squareRun = await runFlicker('?level=1-3&x=590&y=338', 22, 36, 44)
  check(
    squareRun.moved > 5 && squareRun.compared > 1000 && squareRun.mismatched === 0,
    'on 1-3 there is no flicker while running: the square moves only with the camera',
    JSON.stringify(squareRun),
  )

  }

  if (inPart(3)) {
  // ---- level 1-S, the secret vault, driven deterministically ----------------------------------
  // Two Echo gaps, thirteen tiles each, past a sprint jump's reach: the level is a chain of Echo
  // bridges. The driver holds the sprint and offers the sprint placements in order, exactly as
  // `runAutopilot`, at the x values `LEVEL_1_S_ECHO_PLACEMENTS.sprint` carries.
  await page.goto(`${URL}?level=1-S`, { waitUntil: 'load' })
  await page.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
  const run1S = await page.evaluate(() => {
    const game = window.__echoSkyRun
    game.reset()
    let previousEchoes = game.state().echoes
    let echoesPlaced = 0
    let echoUsed = false
    const ECHO_XS = [65 * 16, 155 * 16]
    let placement = 0
    for (let i = 0; i < 4000; i++) {
      const echoAt = placement < ECHO_XS.length ? ECHO_XS[placement] : null
      const d = game.autopilot(echoAt, echoUsed)
      if (d.echoReason === 'spot' && echoAt !== null) {
        placement += 1
        echoUsed = placement >= ECHO_XS.length
      } else {
        echoUsed = d.echoUsed
      }
      const next = game.step({
        left: d.left,
        right: d.right,
        jump: d.jump,
        jumpPressed: d.jumpPressed,
        sprint: true,
        echoPressed: d.echoPressed,
      })
      if (next.echoes > previousEchoes) echoesPlaced += 1
      previousEchoes = next.echoes
      if (next.goalReached) return { won: true, frames: i + 1, echoesPlaced, x: next.x }
      if (next.deaths > 0) return { won: false, died: true, frames: i + 1, x: next.x }
    }
    return { won: false, timedOut: true }
  })
  check(run1S.won, 'level 1-S is cleared', JSON.stringify(run1S))
  check(run1S.echoesPlaced === 2, 'level 1-S clears with two Echoes, one per gap', JSON.stringify(run1S))

  // ---- level 1-4's pictures ------------------------------------------------------------------
  // The same rule as on 1-1 for a solid tile, in the field, on every storey of the mill and outside.
  const millSeams = []
  const { GROUND_ROW, LANDING_ROW, PRESS_ROW, GEAR_ROW, BALCONY } = MILL_1_4
  // Where he stands: in the field, in the hall, in the ghost's storey, by the presses, by the gear and outside.
  for (const [x, row] of [[60, GROUND_ROW], [620, GROUND_ROW], [850, LANDING_ROW], [860, PRESS_ROW], [760, GEAR_ROW], [1080, BALCONY.row]]) {
    millSeams.push(await flightSeams(`?level=1-4&x=${x}&y=${row * 16 - 14}`))
  }
  check(
    millSeams.every((s) => s.checked > 1000 && s.holes === 0) && new Set(millSeams.map((s) => s.camY)).size > 4,
    '1-4 has no seams in the field, on the four storeys and on the balcony: solid tiles are opaque but for their rounded outer corners',
    JSON.stringify(millSeams),
  )

  // What the machines tell him: a stamp lights up before it comes down, a gate runs up and the chain lights
  // while the Echo is in the gear. `millAt` plays the route up to a frame, holds it and reads the drawn canvas.
  const millAt = async (frame, idle = 0) => {
    await openFrozen('?level=1-4')
    return page.evaluate(
      async ({ frame, idle }) => {
        const api = window.__echoSkyRun
        const inputs = api.routeInputs()
        for (let i = 0; i < frame; i++) api.step(inputs[i])
        for (let i = 0; i < idle; i++) api.step({})
        api.hold()
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
        const game = document.querySelector('#game')
        const { data } = game.getContext('2d').getImageData(0, 0, game.width, game.height)
        const camX = Math.round(api.cameraX())
        const camY = Math.round(api.cameraY())
        // Pixels of one colour in a world box, or every opaque one without a colour; -1 when the box is not all in the picture.
        const count = (hex, x0, y0, w, h) => {
          const want = hex === null ? [] : [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
          let n = 0
          let seen = 0
          for (let y = Math.max(0, y0 - camY); y < Math.min(game.height, y0 + h - camY); y++) {
            for (let x = Math.max(0, x0 - camX); x < Math.min(game.width, x0 + w - camX); x++) {
              seen++
              const i = (y * game.width + x) * 4
              if (data[i + 3] === 255 && want.every((c, k) => data[i + k] === c)) n++
            }
          }
          return seen === w * h ? n : -1
        }
        const s = api.state()
        // The newest Echo's ring: the one left at the second lift can still be alive.
        const ring = api.elements().findLast((e) => e.name === 'echo-ring')
        return {
          x: s.x / 16,
          y: s.y / 16,
          lamp: count('#FFF0A0', 50 * 16, 22 * 16, 32, 3 * 16),
          // The doorway's lowest row: a raised leaf stands in its frame over it.
          gate: count(null, 57 * 16, 11 * 16, 32, 16),
          bell: count(null, 74 * 16 - 6, 6 * 16, 28, 22),
          ring: ring === undefined ? -1 : count('#E9FBFF', Math.round(ring.x), Math.round(ring.y), ring.w, ring.h),
        }
      },
      { frame, idle },
    )
  }
  await openFrozen('?level=1-4')
  const mill = await page.evaluate(() => {
    const api = window.__echoSkyRun
    const inputs = api.routeInputs()
    const under = []
    let outside = -1
    for (let i = 0; i < inputs.length; i++) {
      const s = api.step(inputs[i])
      // Under the first press, col 50, on the press storey's floor, row 26.
      if (s.x + 6 < 52 * 16 && s.x + 6 > 50 * 16 && s.y > 23 * 16 && s.y < 26 * 16) under.push(i + 1)
      if (outside < 0 && s.x > 63 * 16 && s.grounded) outside = i + 1
    }
    // The last Echo rings the bell, the one before it goes into the gate's gear.
    return { under: under[0], outside, gear: inputs.flatMap((input, i) => (input.echoPressed ? [i] : [])).at(-2) }
  })
  const pressDown = await millAt(mill.under + 30)
  const pressUp = await millAt(mill.under - 30)
  check(
    pressDown.lamp > 10 && pressUp.lamp === 0,
    "1-4's first stamp shows its lamp while it comes down, and is dark while it goes up",
    JSON.stringify({ frame: mill.under, down: pressDown.lamp, up: pressUp.lamp }),
  )
  // Before he jumps: on his way up he brushes the gear himself.
  const gateShut = await millAt(mill.gear - 40)
  const gateUp = await millAt(mill.gear + 75)
  check(
    gateShut.gate > 400 && gateUp.gate >= 0 && gateUp.gate < gateShut.gate / 2,
    "1-4's gate fills its doorway until the Echo is in the gear, and then the sky shows through",
    JSON.stringify({ shut: gateShut.gate, up: gateUp.gate }),
  )
  const gearNew = await millAt(mill.gear + 1)
  const gearOld = await millAt(mill.gear + 1, 120)
  check(
    gearNew.ring > 0 && gearOld.ring > 0 && gearOld.ring / gearNew.ring >= 0.3 && gearOld.ring / gearNew.ring <= 0.7,
    "on 1-4 the timer ring of the Echo in the gear is drawn and halves as it ages 120 of its 240 frames",
    JSON.stringify({ full: gearNew.ring, half: gearOld.ring }),
  )
  const balcony = await millAt(mill.outside + 60)
  check(balcony.bell > 200, "1-4's bell hangs in the picture, drawn, a second after he has stepped down onto the balcony", JSON.stringify(balcony))
  const balconyRun = await runFlicker('?level=1-4&x=1030&y=226', 15, 63, 73)
  check(
    balconyRun.moved > 5 && balconyRun.compared > 1000 && balconyRun.mismatched === 0,
    'on 1-4 there is no flicker while running: the balcony moves only with the camera',
    JSON.stringify(balconyRun),
  )

  // ---- clearing 1-4 continues into the Baron's arena ------------------------------------------
  // The path's last level hands over to the Clockwork Baron. Driven through the real autopilot and
  // the real CONTINUE row, not by booting 1-B directly: the transition is the thing under test.
  await page.goto(`${URL}?level=1-4`, { waitUntil: 'load' })
  await page.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
  const run14 = await page.evaluate(() => {
    const game = window.__echoSkyRun
    game.reset()
    // The way climbs to and fro through the mill, so it is played on the level's own scripted route.
    const inputs = game.routeInputs()
    let echoesPlaced = 0
    let previousEchoes = game.state().echoes
    for (let i = 0; i < inputs.length; i++) {
      const next = game.step(inputs[i])
      if (next.echoes > previousEchoes) echoesPlaced += 1
      previousEchoes = next.echoes
      if (next.goalReached) return { won: true, frames: i + 1, deaths: next.deaths, echoesPlaced }
      if (next.deaths > 0) return { won: false, died: true, frames: i + 1, x: next.x }
    }
    return { won: false, timedOut: true, steps: inputs.length }
  })
  check(run14.won, 'level 1-4 is cleared', JSON.stringify(run14))
  check(run14.echoesPlaced === 4, 'level 1-4 clears with four Echoes: the ghost’s storey, the second lift, the gear, the bell', JSON.stringify(run14))
  // The next drawn frame after the finish opens the results screen. A key pressed before it goes to the level and
  // is lost, so wait for the CONTINUE row first and for the arena after it, not for a number of frames.
  const seen = (test) => page.waitForFunction(test, null, { timeout: 60000 }).then(() => true, () => false)
  const offered = await seen(() => window.__echoSkyRun.screen() === 'results' && window.__echoSkyRun.menu()?.items[0] === 'CONTINUE')
  check(offered, 'a cleared 1-4 offers CONTINUE first, on its results screen', JSON.stringify(await page.evaluate(() => window.__echoSkyRun.menu())))
  await page.keyboard.press('Space')
  await seen(() => window.__echoSkyRun.debug().fields.level !== '1-4')
  const arena = await page.evaluate(() => ({
    level: window.__echoSkyRun.debug().fields.level,
    boss: window.__echoSkyRun.boss(),
  }))
  check(arena.level === '1-B', 'clearing 1-4 continues into the Baron arena', JSON.stringify(arena))
  check(arena.boss !== null, 'the arena boots a live boss on the way in', JSON.stringify(arena))

  // ---- 1-B is the last built level of world 1: its results screen carries the world-complete block ----
  // The positive side of the world-completion moment, read off the real panel in a real browser. Load
  // 1-B first so the results screen's current level is the last of the world, then open it through the
  // same seam the results checks above use. The save holds 1-B but not 2-1, so no CONTINUE is offered.
  const savedBeforeWorldClear = await page.evaluate(() => localStorage.getItem('echo-sky-run.v1'))
  await page.evaluate(() =>
    localStorage.setItem(
      'echo-sky-run.v1',
      JSON.stringify({ version: 5, bestSeconds: null, unlockedLevels: ['1-1', '1-2', '1-3', '1-4', '1-B'], baronDefeated: false }),
    ),
  )
  await page.goto(`${URL}?level=1-B`, { waitUntil: 'load' })
  await page.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
  await page.evaluate(() => window.__echoSkyRun.openScreen('results'))
  await page.waitForFunction(() => window.__echoSkyRun.overlayLines().includes('WORLD CLEAR'), null, {
    timeout: 4000,
  })
  const worldClear = await page.evaluate(() => ({
    lines: window.__echoSkyRun.overlayLines(),
    menu: window.__echoSkyRun.menu(),
  }))
  check(
    worldClear.lines.includes('WORLD CLEAR') && worldClear.lines.includes('WORLD 1 COMPLETE'),
    '1-B, the last built level of world 1, shows the world-complete screen',
    JSON.stringify(worldClear.lines.filter((line) => line.includes('CLEAR') || line.includes('COMPLETE'))),
  )
  check(
    JSON.stringify(worldClear.menu?.items) === JSON.stringify(['RETRY', 'SHARE', 'MENU']),
    'the world-complete screen offers no CONTINUE into a World 2 that is not open, keeping its three exits',
    JSON.stringify(worldClear.menu),
  )
  // The checks after this one go on with the save they had.
  await page.evaluate((s) => (s === null ? localStorage.removeItem('echo-sky-run.v1') : localStorage.setItem('echo-sky-run.v1', s)), savedBeforeWorldClear)

  // ---- the Baron's arena boots with a live fight ------------------------------------------------
  // Read through `boss()`, which reports the fight's own counters. The advance check is the point:
  // a stubbed accessor returning a constant would pass a null-check and fail this one. The FISTS
  // entrance holds the fight for its own frames, so wait for it to end before reading the step.
  await page.goto(`${URL}?level=1-B`, { waitUntil: 'load' })
  await page.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
  const bossBoot = await page.evaluate(() => window.__echoSkyRun.boss())
  check(bossBoot !== null, '1-B boots a live boss', JSON.stringify(bossBoot))
  await page.waitForFunction(() => window.__echoSkyRun.boss()?.entrance === false, null, { timeout: 60000 })
  const bossAdvance = await page.evaluate(async () => {
    // Until its frame counter moves; a fight that stands still fails after the 60 s.
    const before = window.__echoSkyRun.boss()
    let after = before
    for (const t0 = performance.now(); after.frames <= before.frames && performance.now() - t0 < 60000; after = window.__echoSkyRun.boss()) await new Promise((resolve) => setTimeout(resolve, 50))
    return { before, after }
  })
  check(
    bossAdvance.after.frames > bossAdvance.before.frames,
    'the boss advances with the fixed step',
    JSON.stringify(bossAdvance),
  )
  check(
    bossAdvance.after.phase === 0,
    'the fight starts in round 1',
    JSON.stringify(bossAdvance.after),
  )
  // ---- the Stormwright's rig (4-B) boots the ox's wind fight --------------------------------------
  // The same accessor as the Baron's arena and the Ferrier's room: the boss the level declares is the
  // one the sim carries, and it is the ox — his own view, his ribbon and the wind clock.
  await page.goto(`${URL}?level=4-B`, { waitUntil: 'load' })
  await page.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
  const oxBoot = await page.evaluate(() => window.__echoSkyRun.boss())
  check(
    oxBoot !== null && oxBoot.ox !== undefined && oxBoot.ribbon === 'ox-ribbon',
    '4-B boots the ox (the Stormwright)',
    JSON.stringify(oxBoot),
  )
  await page.waitForFunction(() => window.__echoSkyRun.boss()?.entrance === false, null, { timeout: 60000 })
  const oxAdvance = await page.evaluate(async () => {
    // Until its frame counter moves; a fight that stands still fails after the 60 s.
    const before = window.__echoSkyRun.boss()
    let after = before
    for (const t0 = performance.now(); after.frames <= before.frames && performance.now() - t0 < 60000; after = window.__echoSkyRun.boss()) await new Promise((resolve) => setTimeout(resolve, 50))
    return { before, after }
  })
  check(
    oxAdvance.after.frames > oxAdvance.before.frames,
    'the ox advances with the fixed step',
    JSON.stringify(oxAdvance),
  )
  check(
    oxAdvance.after.phase === 0 && oxAdvance.after.ox?.round === 1,
    'the ox fight starts in round 1',
    JSON.stringify(oxAdvance.after),
  )

  // ---- beating the ox plays his ending, then the results with WORLD 4 COMPLETE ------------------
  // The fight is won through the real step with the scripted player; his ending plays, a key skips
  // it, and the finish lands on the results panel with the world-clear block and 4-B's time saved.
  const savedBeforeOx = await page.evaluate(() => {
    const old = localStorage.getItem('echo-sky-run.v1')
    localStorage.setItem('echo-sky-run.v1', JSON.stringify({ version: 5, bestSeconds: null, unlockedLevels: ['1-1', '2-1', '3-1', '4-1', '4-2', '4-3', '4-4', '4-B'], baronDefeated: false }))
    return old
  })
  await page.goto(`${URL}?level=4-B`, { waitUntil: 'load' })
  await page.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
  const oxWin = await page.evaluate(() => {
    const game = window.__echoSkyRun
    game.hideControls()
    game.reset()
    return { won: game.winBoss() }
  })
  check(oxWin.won === true, 'the ox fight can be won', JSON.stringify(oxWin))
  const oxEnding = await page.evaluate(() => ({ screen: window.__echoSkyRun.screen(), ending: window.__echoSkyRun.boss()?.endingFrame ?? -1 }))
  check(oxEnding.screen === 'level' && oxEnding.ending >= 0, 'beating the ox plays his ending before the results', JSON.stringify(oxEnding))
  await page.keyboard.press('Space')
  const oxResults = await page
    .waitForFunction(() => window.__echoSkyRun.screen() === 'results', null, { timeout: 60000 })
    .then(() => true, () => false)
  const oxScreen = await page.evaluate(() => ({
    screen: window.__echoSkyRun.screen(),
    menu: window.__echoSkyRun.menu(),
    lines: window.__echoSkyRun.overlayLines(),
  }))
  check(
    oxResults && oxScreen.screen === 'results' && oxScreen.lines.includes('WORLD 4 COMPLETE') && !oxScreen.lines.includes('THE END'),
    'beating the ox shows the results with WORLD 4 COMPLETE, not World 1’s ending',
    JSON.stringify({ screen: oxScreen.screen, menu: oxScreen.menu, lines: oxScreen.lines.filter((line) => line.includes('CLEAR') || line.includes('COMPLETE') || line.includes('END')) }),
  )
  check(
    JSON.stringify(oxScreen.menu?.items) === JSON.stringify(['CONTINUE', 'RETRY', 'SHARE', 'MENU']) &&
      oxScreen.menu?.index === 0,
    'the ox results screen leads with CONTINUE above its three exits, selected',
    JSON.stringify(oxScreen.menu),
  )
  // CONTINUE, the first row and already selected, starts World 5's first level.
  await page.keyboard.press('Space')
  const afterOxContinue = await seen(() => window.__echoSkyRun.screen() === 'level')
  // The overlay's level field is pushed on the frame loop, so let two frames land before reading it.
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
  const atWorld5 = await page.evaluate(() => ({ screen: window.__echoSkyRun.screen(), level: window.__echoSkyRun.debug().fields.level }))
  check(
    afterOxContinue && atWorld5.screen === 'level' && atWorld5.level === '5-1',
    'CONTINUE after the ox starts 5-1',
    JSON.stringify(atWorld5),
  )
  await storedSaveWhen(page, (save, key) => typeof save.bestTimes?.[key] === 'number' && save.bestTimes[key] > 20, timesKey('4-B'))
  const oxSave = await page.evaluate((old) => {
    const now = JSON.parse(localStorage.getItem('echo-sky-run.v1') ?? 'null')
    if (old === null) localStorage.removeItem('echo-sky-run.v1')
    else localStorage.setItem('echo-sky-run.v1', old)
    return now
  }, savedBeforeOx)
  check(
    oxSave?.bestTimes?.[timesKey('4-B')] > 20,
    'the save holds 4-B’s time',
    JSON.stringify(oxSave?.bestTimes),
  )

  // ---- the ending: the sixth hit plays the ending and returns to the map -------------------------
  // The fight is played to its last hit through the real step with the scripted player, then the
  // finish transition is read off the real screen. The winning hit starts his fall; a key skips the
  // fall, and the ending must be its own screen with the MAP exit, not the results panel.
  await page.goto(`${URL}?level=1-B`, { waitUntil: 'load' })
  await page.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
  const ending = await page.evaluate(() => {
    const game = window.__echoSkyRun
    game.hideControls()
    game.reset()
    return { won: game.winBoss() }
  })
  check(ending.won === true, 'the sixth hit wins the fight', JSON.stringify(ending.won))
  await page.keyboard.press('Space')
  const endingShown = await seen(() => window.__echoSkyRun.screen() === 'ending')
  const endingScreen = await page.evaluate(() => ({
    screen: window.__echoSkyRun.screen(),
    menu: window.__echoSkyRun.menu(),
    lines: window.__echoSkyRun.overlayLines(),
  }))
  check(
    endingShown && endingScreen.screen === 'ending',
    'the sixth hit shows the ending, not the level results panel',
    JSON.stringify({ screen: endingScreen.screen, menu: endingScreen.menu }),
  )
  check(
    endingScreen.lines.includes('WORLD 1 COMPLETE') &&
      !endingScreen.lines.includes('THE END') &&
      JSON.stringify(endingScreen.menu?.items) === JSON.stringify(['CONTINUE', 'MAP']) &&
      endingScreen.menu?.index === 0,
    'the ending draws WORLD 1 COMPLETE as its heading and leads with CONTINUE above MAP, selected',
    JSON.stringify({ lines: endingScreen.lines.filter((line) => line.includes('COMPLETE') || line.includes('END')), menu: endingScreen.menu }),
  )
  // CONTINUE, the first row and already selected, starts World 2's first level.
  await page.keyboard.press('Space')
  const afterEndingContinue = await seen(() => window.__echoSkyRun.screen() === 'level')
  // The overlay's level field is pushed on the frame loop, so let two frames land before reading it.
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
  const atWorld2 = await page.evaluate(() => ({ screen: window.__echoSkyRun.screen(), level: window.__echoSkyRun.debug().fields.level }))
  check(
    afterEndingContinue && atWorld2.screen === 'level' && atWorld2.level === '2-1',
    'CONTINUE after the Baron starts 2-1',
    JSON.stringify(atWorld2),
  )
  // The mouse works on the ending too: win him again and click CONTINUE, the selected first row.
  await page.goto(`${URL}?level=1-B`, { waitUntil: 'load' })
  await page.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
  await page.evaluate(() => {
    const game = window.__echoSkyRun
    game.hideControls()
    game.reset()
    game.winBoss()
  })
  await page.keyboard.press('Space')
  await seen(() => window.__echoSkyRun.screen() === 'ending')
  await page.waitForFunction(() => window.__echoSkyRun.menuRows().screen === 'ending', null, { timeout: 10000 })
  const endingContinuePoint = await page.evaluate(() => {
    const api = window.__echoSkyRun
    const canvas = document.querySelector('#game')
    const row = api.menuRows().rows[api.menu().items.indexOf('CONTINUE')]
    const toX = innerWidth / canvas.width
    const toY = innerHeight / canvas.height
    return { x: (row.x + row.w / 2) * toX, y: (row.y + row.h / 2) * toY }
  })
  await page.mouse.move(endingContinuePoint.x, endingContinuePoint.y)
  await page.waitForTimeout(120)
  await page.mouse.click(endingContinuePoint.x, endingContinuePoint.y)
  const afterEndingMouse = await seen(() => window.__echoSkyRun.screen() === 'level')
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
  const atWorld2Mouse = await page.evaluate(() => ({ screen: window.__echoSkyRun.screen(), level: window.__echoSkyRun.debug().fields.level }))
  check(
    afterEndingMouse && atWorld2Mouse.screen === 'level' && atWorld2Mouse.level === '2-1',
    'a mouse click on the ending’s CONTINUE starts 2-1',
    JSON.stringify(atWorld2Mouse),
  )
  // The gamepad works on the ending too: win him again and press A on the selected CONTINUE.
  await page.goto(`${URL}?level=1-B`, { waitUntil: 'load' })
  await page.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
  await page.evaluate(() => {
    const game = window.__echoSkyRun
    game.hideControls()
    game.reset()
    game.winBoss()
  })
  await page.keyboard.press('Space')
  await seen(() => window.__echoSkyRun.screen() === 'ending')
  await page.waitForFunction(() => window.__echoSkyRun.menuRows().screen === 'ending', null, { timeout: 10000 })
  await page.evaluate(() => { window.__pads = [window.__makePad()] })
  await page.waitForTimeout(120)
  const beforeEndingPad = await page.evaluate(() => window.__echoSkyRun.menu())
  await page.evaluate(() => { window.__pads = [window.__makePad([0])] })
  await page.waitForTimeout(120)
  await page.evaluate(() => { window.__pads = [window.__makePad()] })
  await page.waitForTimeout(120)
  const afterEndingPad = await seen(() => window.__echoSkyRun.screen() === 'level')
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
  const atWorld2Pad = await page.evaluate(() => ({ screen: window.__echoSkyRun.screen(), level: window.__echoSkyRun.debug().fields.level }))
  check(
    beforeEndingPad?.items?.[0] === 'CONTINUE' && beforeEndingPad?.index === 0 && afterEndingPad && atWorld2Pad.screen === 'level' && atWorld2Pad.level === '2-1',
    'gamepad: A on the ending’s selected CONTINUE starts 2-1',
    JSON.stringify({ before: beforeEndingPad, after: atWorld2Pad }),
  )
  // MAP still leaves for the map (the tile view), never RETRY: win him again and pick the second row.
  await page.goto(`${URL}?level=1-B`, { waitUntil: 'load' })
  await page.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
  await page.evaluate(() => {
    const game = window.__echoSkyRun
    game.hideControls()
    game.reset()
    game.winBoss()
  })
  await page.keyboard.press('Space')
  await seen(() => window.__echoSkyRun.screen() === 'ending')
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Space')
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
  const afterEnding = await page.evaluate(() => window.__echoSkyRun.screen())
  check(afterEnding === 'tiles', 'the ending’s MAP row still returns to the map', JSON.stringify(afterEnding))

  // The `?ending=1` capture entry boots the ending without a boss win: MAP alone, even with the next
  // level open in the save, also when the capture URL names the Baron's level too.
  const savedBeforeCapture = await page.evaluate(() => localStorage.getItem('echo-sky-run.v1'))
  await page.evaluate(() =>
    localStorage.setItem('echo-sky-run.v1', JSON.stringify({ version: 5, bestSeconds: null, unlockedLevels: ['1-1', '1-2', '1-4', '1-B', '2-1'], baronDefeated: false })),
  )
  await page.goto(`${URL}?ending=1`, { waitUntil: 'load' })
  await page.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
  const captureEnding = await page.evaluate(() => ({ screen: window.__echoSkyRun.screen(), menu: window.__echoSkyRun.menu() }))
  check(
    captureEnding.screen === 'ending' && JSON.stringify(captureEnding.menu?.items) === JSON.stringify(['MAP']),
    'the ?ending=1 capture entry keeps MAP alone, even with 1-2 open in the save',
    JSON.stringify(captureEnding),
  )
  await page.goto(`${URL}?ending=1&level=1-B`, { waitUntil: 'load' })
  await page.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
  const captureEndingBaron = await page.evaluate(() => ({ screen: window.__echoSkyRun.screen(), menu: window.__echoSkyRun.menu() }))
  check(
    captureEndingBaron.screen === 'ending' && JSON.stringify(captureEndingBaron.menu?.items) === JSON.stringify(['MAP']),
    'the ?ending=1&level=1-B capture entry keeps MAP alone, even with 2-1 open in the save',
    JSON.stringify(captureEndingBaron),
  )
  // Leaving the capture through MAP and then winning the Baron in the same tab shows the real ending,
  // which leads with CONTINUE again (the capture flag does not outlive the screen it booted). The tile
  // view opens on the newest open tile (2-1 here), so walk the grid until 1-B is the selected label.
  await page.waitForFunction(() => window.__echoSkyRun.menuRows().screen === 'ending', null, { timeout: 10000 })
  const captureMapPoint = await page.evaluate(() => {
    const api = window.__echoSkyRun
    const canvas = document.querySelector('#game')
    const row = api.menuRows().rows[api.menu().items.indexOf('MAP')]
    const toX = innerWidth / canvas.width
    const toY = innerHeight / canvas.height
    return { x: (row.x + row.w / 2) * toX, y: (row.y + row.h / 2) * toY }
  })
  await page.mouse.move(captureMapPoint.x, captureMapPoint.y)
  await page.waitForTimeout(120)
  await page.mouse.click(captureMapPoint.x, captureMapPoint.y)
  await page.waitForFunction(() => window.__echoSkyRun.screen() === 'tiles', null, { timeout: 10000 })
  for (let i = 0; i < 30; i++) {
    const at = await page.evaluate(() => {
      const m = window.__echoSkyRun.menu()
      return m.items[m.index]
    })
    if (at === '1-B') break
    await page.keyboard.press('ArrowRight')
  }
  const chosenTile = await page.evaluate(() => {
    const m = window.__echoSkyRun.menu()
    return { screen: m.screen, item: m.items[m.index], locked: m.locked[m.index] }
  })
  check(
    chosenTile.screen === 'tiles' && chosenTile.item === '1-B' && chosenTile.locked === false,
    'after MAP the tile view selects 1-B by its label',
    JSON.stringify(chosenTile),
  )
  await page.keyboard.press('Space')
  const atBaron = await seen(() => window.__echoSkyRun.screen() === 'level')
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
  const baronLevel = await page.evaluate(() => window.__echoSkyRun.debug().fields.level)
  check(atBaron && baronLevel === '1-B', '1-B starts from its tile', JSON.stringify({ screen: atBaron, level: baronLevel }))
  const earnedWin = await page.evaluate(() => {
    const game = window.__echoSkyRun
    game.hideControls()
    game.reset()
    return game.winBoss()
  })
  check(earnedWin === true, 'the Baron fight is won in the same tab', String(earnedWin))
  await page.keyboard.press('Space')
  await seen(() => window.__echoSkyRun.screen() === 'ending')
  const earnedEnding = await page.evaluate(() => ({ screen: window.__echoSkyRun.screen(), menu: window.__echoSkyRun.menu() }))
  check(
    earnedEnding.screen === 'ending' && JSON.stringify(earnedEnding.menu?.items) === JSON.stringify(['CONTINUE', 'MAP']),
    'after leaving the ?ending=1 capture through MAP, a Baron win in the same tab shows the ending with CONTINUE',
    JSON.stringify(earnedEnding),
  )
  // The checks after this one go on with the save they had.
  await page.evaluate((s) => (s === null ? localStorage.removeItem('echo-sky-run.v1') : localStorage.setItem('echo-sky-run.v1', s)), savedBeforeCapture)

  // ---- the Ferrier's room (2-B) boots with a live fight -----------------------------------------
  // Read through the same `boss()` accessor as the Baron's arena: the fight the level declares is the
  // one the sim carries, and it advances with the fixed step from round 1.
  await page.goto(`${URL}?level=2-B`, { waitUntil: 'load' })
  await page.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
  const ferryBoot = await page.evaluate(() => window.__echoSkyRun.boss())
  check(
    ferryBoot !== null && (ferryBoot.sprites ?? []).some((sprite) => sprite.name === 'ferry-hull'),
    '2-B boots a live Ferrier boss',
    JSON.stringify(ferryBoot),
  )
  await page.waitForFunction(() => window.__echoSkyRun.boss()?.entrance === false, null, { timeout: 60000 })
  const ferryAdvance = await page.evaluate(async () => {
    // Until its frame counter moves; a fight that stands still fails after the 60 s.
    const before = window.__echoSkyRun.boss()
    let after = before
    for (const t0 = performance.now(); after.frames <= before.frames && performance.now() - t0 < 60000; after = window.__echoSkyRun.boss()) await new Promise((resolve) => setTimeout(resolve, 50))
    return { before, after }
  })
  check(
    ferryAdvance.after.frames > ferryAdvance.before.frames,
    'the Ferrier advances with the fixed step',
    JSON.stringify(ferryAdvance),
  )
  check(
    ferryAdvance.after.phase === 0,
    'the Ferrier fight starts in round 1',
    JSON.stringify(ferryAdvance.after),
  )

  // ---- beating the Ferrier ends on the results screen, never World 1's ending -------------------
  // The fight is won through the real step with the scripted player; the ferry's own ending plays,
  // a key skips it, and the finish transition lands on the results panel with its three exits.
  // The save has not beaten the Baron, and beating the Ferrier must not write that he is.
  const savedBeforeFerry = await page.evaluate(() => {
    const old = localStorage.getItem('echo-sky-run.v1')
    localStorage.setItem('echo-sky-run.v1', JSON.stringify({ version: 5, bestSeconds: null, unlockedLevels: ['1-1', '2-B'], baronDefeated: false }))
    return old
  })
  await page.goto(`${URL}?level=2-B`, { waitUntil: 'load' })
  await page.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
  const ferryWin = await page.evaluate(() => {
    const game = window.__echoSkyRun
    game.hideControls()
    game.reset()
    return { won: game.winBoss() }
  })
  check(ferryWin.won === true, 'the Ferrier fight can be won', JSON.stringify(ferryWin))
  await page.keyboard.press('Space')
  const ferryResults = await page
    .waitForFunction(() => window.__echoSkyRun.screen() === 'results', null, { timeout: 60000 })
    .then(() => true, () => false)
  const ferryScreen = await page.evaluate(() => ({
    screen: window.__echoSkyRun.screen(),
    menu: window.__echoSkyRun.menu(),
    lines: window.__echoSkyRun.overlayLines(),
  }))
  check(
    ferryResults && ferryScreen.screen === 'results' && !ferryScreen.lines.includes('THE END'),
    "beating the Ferrier shows the results screen, not World 1's ending",
    JSON.stringify({ screen: ferryScreen.screen, menu: ferryScreen.menu, lines: ferryScreen.lines }),
  )
  await storedSaveWhen(
    page,
    (save) => save.unlockedLevels?.includes('3-1') === true && Object.keys(save.bestTimes ?? {}).some((key) => key.startsWith('2-B')),
  )
  const ferrySave = await page.evaluate((old) => {
    const now = JSON.parse(localStorage.getItem('echo-sky-run.v1') ?? 'null')
    if (old === null) localStorage.removeItem('echo-sky-run.v1')
    else localStorage.setItem('echo-sky-run.v1', old)
    return now
  }, savedBeforeFerry)
  check(
    ferrySave?.baronDefeated === false && ferrySave.unlockedLevels.includes('3-1') && Object.keys(ferrySave.bestTimes ?? {}).some((key) => key.startsWith('2-B')),
    'beating the Ferrier saves his time, opens 3-1 and does not count as beating the Baron',
    JSON.stringify(ferrySave),
  )
  check(
    JSON.stringify(ferryScreen.menu?.items) === JSON.stringify(['CONTINUE', 'RETRY', 'SHARE', 'MENU']) &&
      ferryScreen.menu?.index === 0,
    'the Ferrier results screen leads with CONTINUE above its three exits, selected',
    JSON.stringify(ferryScreen.menu),
  )
  // CONTINUE, the first row and already selected, starts World 3's first level.
  await page.keyboard.press('Space')
  const afterFerryContinue = await seen(() => window.__echoSkyRun.screen() === 'level')
  // The overlay's level field is pushed on the frame loop, so let two frames land before reading it.
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
  const atWorld3 = await page.evaluate(() => ({ screen: window.__echoSkyRun.screen(), level: window.__echoSkyRun.debug().fields.level }))
  check(
    afterFerryContinue && atWorld3.screen === 'level' && atWorld3.level === '3-1',
    'CONTINUE after the Ferrier starts 3-1',
    JSON.stringify(atWorld3),
  )

  // ---- the Baron opens World 2 --------------------------------------------------------------------
  // One save up to him: 2-1 is shut before the fight and open after it (the sixth hit), also after a
  // reload. Then an older save in which the Baron is already beaten but 2-1 was never unlocked.
  const TO_BARON = { version: 5, bestSeconds: null, unlockedLevels: ['1-1', '1-2', '1-3', '1-4', '1-B'], baronDefeated: false }
  const openLevels = async (save) => {
    if (save !== null) await page.evaluate((s) => localStorage.setItem('echo-sky-run.v1', JSON.stringify(s)), save)
    await page.goto(URL, { waitUntil: 'load' })
    await page.waitForFunction(() => window.__echoSkyRun?.menu() != null, null, { timeout: 15000 })
    const menu = await page.evaluate(() => window.__echoSkyRun.menu())
    return menu.items.filter((_, i) => !menu.locked[i])
  }
  const savedBefore = await page.evaluate(() => localStorage.getItem('echo-sky-run.v1'))
  const beforeBaron = await openLevels(TO_BARON)
  check(!beforeBaron.includes('2-1') && !beforeBaron.includes('3-1') && !beforeBaron.includes('4-1') && beforeBaron.includes('1-B'), 'Worlds 2, 3 and 4 are shut before the Baron falls', JSON.stringify(beforeBaron))
  await page.goto(`${URL}?level=1-B`, { waitUntil: 'load' })
  await page.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
  await page.evaluate(async () => {
    window.__echoSkyRun.hideControls()
    window.__echoSkyRun.reset()
    window.__echoSkyRun.winBoss()
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
  })
  await storedSaveWhen(page, (save) => save.unlockedLevels?.includes('2-1') === true)
  const afterBaron = await openLevels(null)
  check(afterBaron.includes('2-1') && !afterBaron.includes('3-1') && !afterBaron.includes('4-1'), 'beating the Baron opens 2-1 and not Worlds 3 or 4, and a reload keeps it', JSON.stringify(afterBaron))
  const oldWinner = await openLevels({ ...TO_BARON, baronDefeated: true })
  check(oldWinner.includes('2-1') && !oldWinner.includes('3-1') && !oldWinner.includes('4-1'), 'a save in which the Baron is already beaten finds 2-1 open and not Worlds 3 or 4', JSON.stringify(oldWinner))
  const skipper = await openLevels({ ...TO_BARON, skipped: ['1-B'] })
  check(skipper.includes('2-1') && !skipper.includes('3-1') && !skipper.includes('4-1'), 'a save in which the Baron was skipped finds 2-1 open and not Worlds 3 or 4', JSON.stringify(skipper))
  // World 4 opens through the Prism Keeper now, not the Baron. A save that already has 4-1 keeps it.
  const keeperWinner = await openLevels({ ...TO_BARON, unlockedLevels: [...TO_BARON.unlockedLevels, '2-1', '3-1', '3-2', '3-3', '3-4', '3-B'], bestTimes: { '3-B': 40 }, baronDefeated: true })
  check(keeperWinner.includes('4-1') && keeperWinner.includes('3-B'), 'a save that beat the Prism Keeper finds 4-1 open', JSON.stringify(keeperWinner))
  const keeperSkipper = await openLevels({ ...TO_BARON, unlockedLevels: [...TO_BARON.unlockedLevels, '2-1', '3-1', '3-2', '3-3', '3-4', '3-B'], skipped: ['3-B'], baronDefeated: true })
  check(keeperSkipper.includes('4-1'), 'a save that skipped the Prism Keeper finds 4-1 open', JSON.stringify(keeperSkipper))
  const before34 = await openLevels({ ...TO_BARON, unlockedLevels: [...TO_BARON.unlockedLevels, '2-1', '3-1', '3-2', '3-3', '3-4'], bestTimes: { '3-4': 80 }, baronDefeated: true })
  check(before34.includes('3-B') && !before34.includes('4-1'), 'a save that finished 3-4 before 3-B existed finds 3-B open and not 4-1', JSON.stringify(before34))
  const had41 = await openLevels({ ...TO_BARON, unlockedLevels: [...TO_BARON.unlockedLevels, '2-1', '4-1'], baronDefeated: true })
  check(had41.includes('4-1'), 'a save that already has 4-1 keeps it', JSON.stringify(had41))
  // A time of Gale Crossing, the level that was 4-1 before and was reached by link only: 4-1 is open for it.
  const galePlayer = await openLevels({ ...TO_BARON, relics: { '4-1': 3 }, bestTimes: { '4-1': 7.1 } })
  check(galePlayer.includes('4-1') && !galePlayer.includes('2-1'), 'a save with a time of Gale Crossing finds 4-1 open', JSON.stringify(galePlayer))
  // 2-2 finished before 2-3 existed: 2-3 is open on load, and only 2-3.
  const before23 = await openLevels({ ...TO_BARON, unlockedLevels: [...TO_BARON.unlockedLevels, '2-1', '2-2'], bestTimes: { '2-2': 70 }, baronDefeated: true })
  check(before23.includes('2-3') && !before23.includes('2-B'), 'a save that finished 2-2 before 2-3 existed finds 2-3 open', JSON.stringify(before23))
  const had31 = await openLevels({ ...TO_BARON, unlockedLevels: [...TO_BARON.unlockedLevels, '2-1', '3-1'], baronDefeated: true })
  check(had31.includes('3-1'), 'a save that already has 3-1 keeps it', JSON.stringify(had31))
  // The checks after this one go on with the save they had.
  await page.evaluate((s) => (s === null ? localStorage.removeItem('echo-sky-run.v1') : localStorage.setItem('echo-sky-run.v1', s)), savedBefore)

  // ---- level 3-B, the Prism Keeper on the map, is cleared in the browser --------------------------
  // The shipped level (not the test room, whose results bypass the save write): a save open up to 3-B
  // but with 4-1 locked opens 3-B. The entrance is skipped, the fight is won through the real step
  // with the scripted player, the Keeper's end scene plays out (a key does not skip it), and only
  // then does the results screen come. The run's real save write must hold a best time for 3-B and
  // open 4-1, and both must survive a reload. Positive control: the seed has no 4-1 and no 3-B time,
  // so the checks below can only pass if the win itself wrote them.
  const TO_KEEPER = {
    version: 5,
    bestSeconds: null,
    unlockedLevels: ['1-1', '1-2', '1-3', '1-4', '1-B', '2-1', '2-2', '2-3', '2-4', '2-B', '3-1', '3-2', '3-3', '3-4', '3-B'],
    baronDefeated: true,
  }
  await page.evaluate((s) => localStorage.setItem('echo-sky-run.v1', JSON.stringify(s)), TO_KEEPER)
  await page.goto(`${URL}?level=3-B`, { waitUntil: 'load' })
  await page.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
  const keeperWin = await page.evaluate(() => {
    const game = window.__echoSkyRun
    game.hideControls()
    game.reset()
    const entranceBefore = game.boss()?.entrance === true
    const seed = JSON.parse(localStorage.getItem('echo-sky-run.v1') ?? 'null')
    game.skipEntrance()
    const won = game.winKeeper()
    return {
      won,
      entranceBefore,
      level: game.boss()?.endingKind,
      seed41: seed?.unlockedLevels?.includes('4-1') === true,
      seedBest: seed?.bestTimes?.['3-B'] ?? null,
    }
  })
  check(
    keeperWin.won === true && keeperWin.entranceBefore === true,
    'level 3-B: the Prism Keeper fight is won in the shipped level through the real step',
    JSON.stringify({ won: keeperWin.won, entranceBefore: keeperWin.entranceBefore, level: keeperWin.level }),
  )
  const keeperResults = await page
    .waitForFunction(() => window.__echoSkyRun.screen() === 'results', null, { timeout: 60000 })
    .then(() => true, () => false)
  const keeperScreen = await page.evaluate(() => ({
    screen: window.__echoSkyRun.screen(),
    menu: window.__echoSkyRun.menu(),
    lines: window.__echoSkyRun.overlayLines(),
  }))
  check(
    keeperResults && keeperScreen.screen === 'results',
    "level 3-B: the Keeper's end scene plays out, then shows the results screen",
    JSON.stringify({ screen: keeperScreen.screen, menu: keeperScreen.menu }),
  )
  check(
    JSON.stringify(keeperScreen.menu?.items) === JSON.stringify(['CONTINUE', 'RETRY', 'SHARE', 'MENU']) &&
      keeperScreen.menu?.index === 0,
    'level 3-B: the results screen leads with CONTINUE above its three exits, selected',
    JSON.stringify(keeperScreen.menu),
  )
  // CONTINUE, the first row and already selected, starts World 4's first level.
  await page.keyboard.press('Space')
  const afterKeeperContinue = await seen(() => window.__echoSkyRun.screen() === 'level')
  // The overlay's level field is pushed on the frame loop, so let two frames land before reading it.
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
  const atWorld4 = await page.evaluate(() => ({ screen: window.__echoSkyRun.screen(), level: window.__echoSkyRun.debug().fields.level }))
  check(
    afterKeeperContinue && atWorld4.screen === 'level' && atWorld4.level === '4-1',
    'level 3-B: CONTINUE after the Keeper starts 4-1',
    JSON.stringify(atWorld4),
  )
  await storedSaveWhen(
    page,
    (save, key) => typeof save.bestTimes?.[key] === 'number' && save.unlockedLevels?.includes('4-1') === true,
    timesKey('3-B'),
  )
  const keeperSave = await page.evaluate(() => JSON.parse(localStorage.getItem('echo-sky-run.v1') ?? 'null'))
  check(
    typeof keeperSave?.bestTimes?.[timesKey('3-B')] === 'number' &&
      keeperSave.unlockedLevels?.includes('4-1') === true &&
      keeperWin.seed41 === false &&
      keeperWin.seedBest === null,
    'level 3-B: the clear writes a best time for 3-B and opens 4-1 in the save',
    JSON.stringify({ best: keeperSave?.bestTimes?.[timesKey('3-B')] ?? null, unlockedLevels: keeperSave?.unlockedLevels ?? null, seed41: keeperWin.seed41, seedBest: keeperWin.seedBest }),
  )
  const afterKeeperReload = await openLevels(null)
  check(
    afterKeeperReload.includes('4-1') && afterKeeperReload.includes('3-B'),
    'level 3-B: 4-1 is still open after a reload',
    JSON.stringify({ open: afterKeeperReload }),
  )
  // The checks after this one go on with the save they had.
  await page.evaluate((s) => (s === null ? localStorage.removeItem('echo-sky-run.v1') : localStorage.setItem('echo-sky-run.v1', s)), savedBefore)

  // ---- the old 1-4's no-fail decoy rehearsal: the deck over the lead-in Chaser-Bot ---------------
  // The rehearsal the removed cage used to carry, restored in a new form: the bot is on the OPEN
  // floor under a one-way deck, not walled into an alcove. The deck is the fail-free space — a
  // Chaser-Bot moves horizontally only and never climbs, so Pip on the deck can be chased by a bot
  // that can never touch him. Three behaviours, driven through the same seam the vitest runs use:
  //   1. the pull   — an Echo placed mid-air becomes the bot's target and it parks under the Echo;
  //   2. the return — when the Echo expires the bot turns back and follows Pip again;
  //   3. the retry  — a missed placement costs nothing: Pip lands on the deck and can place again.
  // The spawn URL puts Pip on the deck (row 8 top 128, Small Pip is 16 tall).
  const rehearsalUrl = `${URL}?level=test-old-1-4&x=96&y=112&audiolog=1`
  await page.goto(rehearsalUrl, { waitUntil: 'load' })
  await page.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })

  const rehearsal = await page.evaluate(() => {
    const game = window.__echoSkyRun
    game.hideControls()
    game.reset()
    // The lead-in bot is the only enemy left of col 25 — the Gear-Goombas sit at cols 76 and 110.
    const leadBotX = () => {
      const xs = game.enemyXs().filter((x) => x < 400)
      return xs.length === 1 ? xs[0] : null
    }
    let jumpFrame = -1
    let placedAt = -1
    let echoX = null
    let maxPipY = 0
    let atPlacement = null
    let duringEcho = null
    let afterExpiry = null
    for (let f = 0; f < 460; f++) {
      const s = game.state()
      maxPipY = Math.max(maxPipY, s.y)
      const walkRight = jumpFrame < 0 && s.x < 9.5 * 16
      const holdJump = jumpFrame >= 0 && f - jumpFrame < 10
      const jumpPressed = jumpFrame < 0 && s.grounded && s.x >= 9.5 * 16 - 1
      if (jumpPressed) jumpFrame = f
      // Place on the way down, low enough that the floor bot is within its 96 px lock range.
      const falling = jumpFrame >= 0 && !s.grounded && s.vy > 1 && s.y >= 6.6 * 16
      const press = placedAt < 0 && falling
      // Walk back left while the Echo lives, so "the bot stopped following Pip" is measurable.
      const walkLeft = placedAt >= 0 && s.grounded && s.x > 10 * 16
      game.step({ left: walkLeft, right: walkRight, jump: holdJump, jumpPressed, echoPressed: press })
      if (press) {
        placedAt = f
        const echo = game.elements().find((e) => e.name === 'echo-platform')
        echoX = echo ? echo.x : null
        atPlacement = { pipX: game.state().x, botX: leadBotX() }
      }
      if (placedAt >= 0 && f === placedAt + 120) {
        duringEcho = { pipX: game.state().x, botX: leadBotX(), echoes: game.state().echoes }
      }
      if (placedAt >= 0 && f === placedAt + 300) {
        afterExpiry = { pipX: game.state().x, botX: leadBotX(), echoes: game.state().echoes }
      }
    }
    return { placedAt, echoX, maxPipY, atPlacement, duringEcho, afterExpiry, deaths: game.state().deaths }
  })

  check(
    rehearsal.placedAt >= 0 && rehearsal.echoX !== null && rehearsal.atPlacement !== null,
    'the old 1-4: an Echo placed from the rehearsal deck appears in mid-air',
    JSON.stringify({ placedAt: rehearsal.placedAt, echoX: rehearsal.echoX }),
  )
  check(
    rehearsal.duringEcho !== null &&
      rehearsal.atPlacement !== null &&
      rehearsal.duringEcho.echoes === 1 &&
      rehearsal.duringEcho.botX > rehearsal.atPlacement.botX + 8 &&
      rehearsal.duringEcho.botX > rehearsal.duringEcho.pipX + 32,
    'the old 1-4: the Echo pulls the Chaser-Bot — it leaves Pip and parks under the Echo',
    JSON.stringify({ atPlacement: rehearsal.atPlacement, duringEcho: rehearsal.duringEcho }),
  )
  check(
    rehearsal.afterExpiry !== null &&
      rehearsal.duringEcho !== null &&
      rehearsal.afterExpiry.echoes === 0 &&
      rehearsal.afterExpiry.botX < rehearsal.duringEcho.botX - 24,
    'the old 1-4: when the Echo expires the bot turns back after Pip',
    JSON.stringify(rehearsal.afterExpiry),
  )
  check(
    rehearsal.deaths === 0 && rehearsal.maxPipY < 8 * 16,
    'the old 1-4: the rehearsal deck is fail-free — Pip never leaves it and never dies',
    JSON.stringify({ deaths: rehearsal.deaths, maxPipY: rehearsal.maxPipY }),
  )

  // The missed placement, then the retry on the same deck.
  const retry = await page.evaluate(() => {
    const game = window.__echoSkyRun
    game.reset()
    let jumpFrame = -1
    let jumps = 0
    let placedAt = -1
    let afterFirstJump = null
    let maxEchoes = 0
    for (let f = 0; f < 460; f++) {
      const s = game.state()
      // Once the first jump has landed, record the miss and arm the retry: jump again from the deck.
      if (jumps === 1 && jumpFrame >= 0 && s.grounded && f > jumpFrame + 20) {
        if (afterFirstJump === null) {
          afterFirstJump = { echoes: s.echoes, deaths: s.deaths, pipY: s.y }
        }
        jumpFrame = -1
      }
      const walkRight = jumps === 0 && jumpFrame < 0 && s.x < 9.5 * 16
      const holdJump = jumpFrame >= 0 && f - jumpFrame < 10
      const jumpPressed = jumpFrame < 0 && s.grounded && (s.x >= 9.5 * 16 - 1 || jumps === 1)
      if (jumpPressed) {
        jumpFrame = f
        jumps += 1
      }
      // First jump places nothing (the miss); the second jump places on the way down.
      const falling = jumpFrame >= 0 && !s.grounded && s.vy > 1 && s.y >= 6.6 * 16
      const press = jumps === 2 && placedAt < 0 && falling
      const walkLeft = placedAt >= 0 && s.grounded && s.x > 10 * 16
      game.step({ left: walkLeft, right: walkRight, jump: holdJump, jumpPressed, echoPressed: press })
      if (press) placedAt = f
      maxEchoes = Math.max(maxEchoes, game.state().echoes)
    }
    return { jumps, placedAt, afterFirstJump, maxEchoes, deaths: game.state().deaths, echoes: game.state().echoes }
  })
  check(
    retry.jumps === 2 &&
      retry.afterFirstJump !== null &&
      retry.afterFirstJump.echoes === 0 &&
      retry.afterFirstJump.deaths === 0 &&
      retry.placedAt >= 0 &&
      retry.maxEchoes === 1 &&
      retry.deaths === 0,
    'the old 1-4: a missed placement is safe and the retry places the Echo',
    JSON.stringify(retry),
  )

  // And the same placement through the shipped input path: real keys, live frame loop.
  await page.goto(rehearsalUrl, { waitUntil: 'load' })
  await page.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
  await page.evaluate(() => {
    window.__echoSkyRun.hideControls()
    window.__echoSkyRun.reset()
  })
  await page.keyboard.down('ArrowRight')
  await page.waitForFunction(() => window.__echoSkyRun.state().x >= 9.4 * 16, null, { polling: 'raf', timeout: 5000 })
  await page.keyboard.up('ArrowRight')
  await page.keyboard.down('Space')
  await page.waitForTimeout(180)
  await page.keyboard.up('Space')
  await page.waitForFunction(
    () => {
      const s = window.__echoSkyRun.state()
      return !s.grounded && s.vy > 1 && s.y >= 5 * 16
    },
    null,
    { polling: 'raf', timeout: 3000 },
  )
  const rehearsalBefore = await page.evaluate(() => ({
    logLen: (window.__echoSkyRun.audio().log ?? []).length,
    botX: window.__echoSkyRun.enemyXs().filter((x) => x < 400)[0] ?? null,
  }))
  await page.keyboard.press('KeyC')
  await page.waitForFunction(() => window.__echoSkyRun.state().echoes > 0, null, { polling: 'raf', timeout: 2000 })
  // Freeze the live loop on the seam and let the bot react for a second of simulation.
  const rehearsalReal = await page.evaluate((logLen) => {
    const game = window.__echoSkyRun
    const echo = game.elements().find((e) => e.name === 'echo-platform') ?? null
    for (let i = 0; i < 60; i++) game.step({})
    const fresh = (game.audio().log ?? []).slice(logLen)
    return {
      echoes: game.state().echoes,
      airCharges: game.state().airCharges,
      deaths: game.state().deaths,
      echo,
      botX: game.enemyXs().filter((x) => x < 400)[0] ?? null,
      placeSound: fresh.filter((e) => e.event === 'echo-place' && e.played === true).length,
    }
  }, rehearsalBefore.logLen)
  await page.screenshot({ path: '/tmp/echo-sky-run-old-1-4-rehearsal.png' })
  console.log('rehearsal screenshot: /tmp/echo-sky-run-old-1-4-rehearsal.png')
  check(
    rehearsalReal.echoes === 1 &&
      rehearsalReal.airCharges === 0 &&
      rehearsalReal.echo !== null &&
      rehearsalReal.botX !== null &&
      rehearsalBefore.botX !== null &&
      rehearsalReal.botX > rehearsalBefore.botX &&
      rehearsalReal.deaths === 0 &&
      rehearsalReal.placeSound === 1,
    'the old 1-4: a real C key mid-air places the rehearsal Echo, sounds it, and the bot moves to it',
    JSON.stringify({ rehearsalBefore, rehearsalReal }),
  )

  // ---- the windmill gym: the lift's regression room, proved in the shipped bundle --------------
  // `src/game/windmill-gym.test.ts` pins the physics; this proves the same room at the URL the
  // operator plays, so a build-only fault cannot hide behind a green vitest run. Every seam case
  // loads `?freeze=1`, so the frame loop cannot advance the simulation before the check's first
  // step, and drives `step()` — the same fixed step the loop uses.
  const GYM = new globalThis.URL('?level=test-windmill-gym&freeze=1', URL).toString()
  const GYM_SHOT = '/tmp/echo-sky-run-windmill-gym.png'

  const gymLoad = async (query) => {
    await page.goto(`${GYM}${query}`, { waitUntil: 'load' })
    await page.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
  }
  const gymRun = (steps, input = {}) =>
    page.evaluate(
      ({ steps, input }) => {
        const api = window.__echoSkyRun
        const pip = () => api.elements().find((e) => e.name === 'pip')
        let minFeet = Infinity
        let maxFeet = -Infinity
        let maxRight = -Infinity
        let seated = false
        let through = false
        const trace = []
        for (let i = 0; i < steps; i++) {
          const s = api.step(input)
          const p = pip()
          const feet = p.y + p.h
          minFeet = Math.min(minFeet, feet)
          maxFeet = Math.max(maxFeet, feet)
          maxRight = Math.max(maxRight, p.x + p.w)
          const echo = api.elements().find((e) => e.name === 'echo-platform')
          if (echo) {
            const over = p.x + p.w > echo.x + 0.5 && p.x < echo.x + echo.w - 0.5
            if (over) {
              if (feet > echo.y + 0.5) through = true
              if (Math.abs(feet - echo.y) <= 0.5) seated = true
            }
          }
          trace.push([s.x, s.y])
        }
        const s = api.state()
        return {
          minFeet, maxFeet, maxRight, seated, through, trace,
          deaths: s.deaths, power: s.power, invuln: s.invuln, x: s.x, y: s.y, frames: s.frames,
        }
      },
      { steps, input },
    )

  await gymLoad('&debug=1')
  const gymBoot = await page.evaluate(() => ({
    screen: window.__echoSkyRun.screen(),
    level: window.__echoSkyRun.debug().fields.level,
    visible: window.__echoSkyRun.debug().visible,
  }))
  check(
    gymBoot.screen === 'level' && gymBoot.level === 'test-windmill-gym' && gymBoot.visible,
    'the windmill gym loads from ?level=test-windmill-gym and the overlay names it',
    JSON.stringify(gymBoot),
  )

  // The Echo gym — `src/game/test-echo-gym.test.ts` pins the physics, and this proves the same room
  // at the URL the operator plays, so a build-only fault cannot hide behind a green vitest run. This
  // is SC1's observable: the room loads and the overlay names it.
  await page.goto(new globalThis.URL('?level=test-echo-gym&freeze=1&debug=1', URL).toString(), { waitUntil: 'load' })
  await page.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
  const echoGymBoot = await page.evaluate(() => ({
    screen: window.__echoSkyRun.screen(),
    level: window.__echoSkyRun.debug().fields.level,
    visible: window.__echoSkyRun.debug().visible,
  }))
  check(
    echoGymBoot.screen === 'level' && echoGymBoot.level === 'test-echo-gym' && echoGymBoot.visible,
    'the Echo gym loads from ?level=test-echo-gym and the overlay names it',
    JSON.stringify(echoGymBoot),
  )

  // Real keys: the shipped input path reaches the room. Loaded unfrozen, since a frozen page never
  // runs the frame loop the keys feed.
  await page.goto(new globalThis.URL('?level=test-windmill-gym', URL).toString(), { waitUntil: 'load' })
  await page.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
  const gymKeyX = await page.evaluate(() => window.__echoSkyRun.state().x)
  await page.keyboard.down('ArrowRight')
  await page.waitForTimeout(400)
  await page.keyboard.up('ArrowRight')
  const gymKeyX2 = await page.evaluate(() => window.__echoSkyRun.state().x)
  check(gymKeyX2 > gymKeyX + 2, 'real ArrowRight keys move Pip in the gym', `x ${gymKeyX.toFixed(1)} -> ${gymKeyX2.toFixed(1)}`)

  // 1 — ride a tread up and over the crest (station 1, tread 2 at frame 0).
  await gymLoad('&x=34&y=74')
  const gymUp = await gymRun(300)
  check(
    gymUp.minFeet <= 24.5 && gymUp.maxFeet >= 151.5 && gymUp.deaths === 0,
    'a tread carries Pip up to the crest, around the arc and back down, with no death',
    JSON.stringify({ minFeet: gymUp.minFeet, maxFeet: gymUp.maxFeet, deaths: gymUp.deaths }),
  )
  await page.screenshot({ path: GYM_SHOT })

  // 3 — ride down onto the wall top (station 2, the 1-3 mill wall).
  await gymLoad('&x=258&y=74')
  const gymDown = await gymRun(300)
  check(
    Math.abs(gymDown.y + 14 - 32) <= 0.5 && gymDown.deaths === 0,
    'the descending tread sets him on the wall top, not through it',
    JSON.stringify({ feet: gymDown.y + 14, deaths: gymDown.deaths }),
  )

  // 4 — step off at the bottom onto the walkway (station 1).
  await gymLoad('&x=34&y=74')
  const gymBottom = await page.evaluate(() => {
    const api = window.__echoSkyRun
    const pip = () => api.elements().find((e) => e.name === 'pip')
    for (let i = 0; i < 225; i++) api.step({})
    const atBottom = pip().y + pip().h
    for (let i = 0; i < 40; i++) api.step({ right: true })
    const p = pip()
    return { atBottom, feet: p.y + p.h, grounded: api.state().grounded, deaths: api.state().deaths }
  })
  check(
    Math.abs(gymBottom.atBottom - 152) <= 0.5 &&
      Math.abs(gymBottom.feet - 160) <= 0.5 &&
      gymBottom.grounded &&
      gymBottom.deaths === 0,
    'walking off the low tread lands him on the walkway floor',
    JSON.stringify(gymBottom),
  )

  // 5 — stand on the hub: it is scenery, so he falls through to the walkway.
  await gymLoad('&x=98&y=66')
  const gymHub = await gymRun(60)
  check(
    Math.abs(gymHub.y + 14 - 160) <= 0.5,
    'the hub is scenery: a player standing on it falls through to the floor',
    JSON.stringify({ feet: gymHub.y + 14 }),
  )

  // 6 — a tread carries Pip into the crest wall (station 3).
  await gymLoad('&x=514&y=74')
  const gymWall = await gymRun(300)
  check(
    gymWall.maxRight <= 592.5 && gymWall.deaths === 0,
    'the crest wall stops him and he never enters it',
    JSON.stringify({ maxRight: gymWall.maxRight, deaths: gymWall.deaths }),
  )

  // 7 — an Echo on a tread: the descending tread seats him on it, never through it.
  await gymLoad('&x=770&y=74&echo=888,88')
  const gymEcho = await gymRun(300)
  check(
    gymEcho.seated && !gymEcho.through && gymEcho.deaths === 0,
    'the descending tread sets the rider on the Echo top, never through its one-way top',
    JSON.stringify({ seated: gymEcho.seated, through: gymEcho.through, deaths: gymEcho.deaths }),
  )

  // 8 — the blade path: a full revolution takes no hit (the wheel is a lift since 2ae085d).
  await gymLoad('&x=98&y=146')
  const gymBlade = await gymRun(300)
  check(
    gymBlade.deaths === 0 && gymBlade.power === 'small' && gymBlade.invuln === 0,
    'standing in the blade path for a full cycle takes no hit',
    JSON.stringify({ deaths: gymBlade.deaths, power: gymBlade.power, invuln: gymBlade.invuln }),
  )

  // 9 — the 300-frame cycle is deterministic across a repeat run.
  await gymLoad('&x=34&y=74')
  const gymCycleA = await gymRun(300)
  await gymLoad('&x=34&y=74')
  const gymCycleB = await gymRun(300)
  check(
    JSON.stringify(gymCycleA.trace) === JSON.stringify(gymCycleB.trace),
    'the 300-frame cycle repeats exactly',
    `frames=${gymCycleA.frames}/${gymCycleB.frames}`,
  )

  // ---- the latching Echo door, on the old 1-2 (spec § 5) -------------------------------------
  // No shipped level has a door that latches; 1-2's own gates are read during its clear above.
  // The corridor door follows the Echo's life: shut with nothing on the plate, open on the frame a
  // mid-air Echo lands on it, and shut again on the frame that Echo expires. Read from the door's own
  // state (`doors()`), never from the `echo-door` cue alone — that cue is one aggregate count across
  // the layout's three doors, so it corroborates the two transitions but cannot stand in for the state.
  const DOOR_X = 17 * 16
  const DOOR_SHOT = process.env.DOOR_SHOT_PATH || '/tmp/echo-sky-run-1-2-door.png'
  const doorPage = await browser.newPage({ viewport: { width: 960, height: 540 } })
  try {
    const doorOpen = async (name) => {
      await doorPage.goto(`${URL}?level=test-old-1-2&freeze=1&audiolog=1${name}`, { waitUntil: 'load' })
      await doorPage.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
      await doorPage.evaluate(() => window.__echoSkyRun.hideControls())
      // The sound engine is locked until a real gesture, and a locked engine records nothing. Shift is
      // not a game key, and `freeze=1` means the press cannot advance the simulation.
      await doorPage.keyboard.press('Shift')
      await doorPage.waitForFunction(() => window.__echoSkyRun.audio().ready, null, { timeout: 10000 })
      await doorPage.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
    }
    const corridor = () => doorPage.evaluate((x) => window.__echoSkyRun.doors().find((d) => d.x === x), DOOR_X)

    // 1 — shut with nothing on the plate, Pip on the near side.
    await doorOpen('&x=160&y=192')
    const doorShut = await corridor()
    check(
      doorShut !== null && doorShut.open === false && doorShut.latches === true,
      'the corridor door is shut before any Echo',
      JSON.stringify(doorShut),
    )

    // 2 — jump and drop the Echo while the feet are level with the plate, and read the door on that
    // very frame: the placement presses the plate itself, so nothing else can have opened it.
    const placed = await doorPage.evaluate((x) => {
      const game = window.__echoSkyRun
      const idle = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false }
      for (let i = 0; i < 30; i++) game.step(idle)
      for (let i = 0; i < 90; i++) {
        const s = game.state()
        const feet = s.y + 16
        const wantEcho = !s.grounded && feet >= 176 && feet <= 190 && s.airCharges > 0
        const next = game.step({ ...idle, jump: i < 10, jumpPressed: i === 0, echoPressed: wantEcho })
        if (wantEcho) {
          const door = game.doors().find((d) => d.x === x)
          return { placed: true, frame: next.frames, echoes: next.echoes, feet, open: door?.open }
        }
      }
      return { placed: false, echoes: game.state().echoes }
    }, DOOR_X)
    check(
      placed.placed === true && placed.echoes === 1 && placed.open === true,
      'the door opens on the frame the Echo lands on the switch',
      JSON.stringify(placed),
    )

    // 3 — walk off the Echo's platform first (a rider would keep pressing the plate from on top of
    // it), then hold still: the Echo's 240-frame life runs out and the door shuts on that frame, with
    // Pip on the near side and never past it, so the occupancy latch has nothing to hold open.
    const expired = await doorPage.evaluate((x) => {
      const game = window.__echoSkyRun
      const idle = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false }
      const walkRight = { ...idle, right: true }
      for (let i = 0; i < 80; i++) {
        const next = game.step(walkRight)
        if (next.x >= 200) break
      }
      const cleared = { x: game.state().x, openWhileAlive: game.doors().find((d) => d.x === x)?.open }
      for (let i = 0; i < 400; i++) {
        const next = game.step(idle)
        if (next.echoes === 0) {
          const door = game.doors().find((d) => d.x === x)
          return { cleared, expiredAt: next.frames, open: door?.open, latched: door?.latched, playerX: next.x }
        }
      }
      return { cleared, expiredAt: null }
    }, DOOR_X)
    check(
      expired.cleared?.openWhileAlive === true &&
        expired.expiredAt !== null &&
        expired.open === false &&
        expired.latched === false,
      "the door shuts on the Echo's expiry frame",
      JSON.stringify(expired),
    )

    // 4 — the cue fires on both transitions, read from the real audio trace.
    const doorCues = await doorPage.evaluate(
      () => (window.__echoSkyRun.audio().log ?? []).filter((e) => e.event === 'echo-door').length,
    )
    check(doorCues === 2, 'the echo-door cue fires on both transitions', `count=${doorCues}`)

    await doorPage.screenshot({ path: DOOR_SHOT })

    // 5 — the occupancy latch still lets a player out of the reward pocket. Pip starts on the reward
    // side with an Echo on the plate; when the Echo expires the door must stay open (latched) until
    // he is fully clear, and he must be able to walk out through it.
    await doorOpen('&x=320&y=192&echo=160,176')
    const pocket = await doorPage.evaluate((x) => {
      const game = window.__echoSkyRun
      const idle = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false }
      for (let i = 0; i < 300; i++) game.step(idle)
      const afterExpiry = game.doors().find((d) => d.x === x)
      const heldOpen = afterExpiry?.open === true && afterExpiry?.latched === true
      const walkLeft = { ...idle, left: true }
      let out = false
      for (let i = 0; i < 240; i++) {
        const next = game.step(walkLeft)
        if (next.x + 12 <= x) {
          out = true
          break
        }
      }
      return { heldOpen, out, echoes: game.state().echoes }
    }, DOOR_X)
    check(
      pocket.heldOpen === true && pocket.out === true,
      'the occupancy latch keeps the reward pocket escapable',
      JSON.stringify(pocket),
    )
  } finally {
    await doorPage.close()
  }

  // ---- world 3's warp, played in the room at ?level=test-warp -------------------------------
  // The five rules from the game description, driven through real key events against the production
  // build: the rope's availability, a hold that warps, the Echo consumed, the arrival, and the
  // refusal with no Echo alive. The unit suites pin the arithmetic; this proves the room is playable
  // and the accessors are wired in the shipped bundle.
  await page.goto(`${URL}?level=test-warp`, { waitUntil: 'load' })
  await page.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
  await page.evaluate(() => window.__echoSkyRun.reset())
  await page.waitForTimeout(200)

  check(
    (await page.evaluate(() => window.__echoSkyRun.tetherVisible())) === false,
    'the warp room starts with no rope — no Echo is alive',
  )

  // Run and jump, then a short press of the Echo key: a placement, not a warp.
  await page.keyboard.down('ArrowRight')
  await page.keyboard.down('ArrowUp')
  await page.waitForTimeout(120)
  await page.keyboard.up('ArrowUp')
  await page.waitForTimeout(60)
  await page.keyboard.down('KeyC')
  await page.waitForTimeout(40)
  await page.keyboard.up('KeyC')
  await page.waitForTimeout(60)

  // Where the Echo itself stands, not where Pip has run on to by the time this is read: he arrives
  // centred on its 32 px platform, 10 px in from its left edge.
  const warpPlacedAt = await page.evaluate(() => ({
    x: (window.__echoSkyRun.elements().find((e) => e.name === 'echo-platform')?.x ?? Number.NaN) + 10,
    tether: window.__echoSkyRun.tetherVisible(),
  }))
  check(warpPlacedAt.tether === true, 'placing an Echo raises the rope', JSON.stringify(warpPlacedAt))
  check(
    (await page.evaluate(() => window.__echoSkyRun.warp().hint)) === 'HOLD C: BACK TO YOUR GHOST',
    'the first rope brings the hint with the key it needs',
  )

  // Run on so the warp has somewhere to come back from, then hold the Echo key past the threshold.
  await page.waitForTimeout(320)
  const warpRanTo = await page.evaluate(() => window.__echoSkyRun.state().x)
  await page.keyboard.up('ArrowRight')
  await page.keyboard.down('KeyC')
  await page.waitForTimeout(260)
  await page.keyboard.up('KeyC')
  await page.waitForTimeout(80)

  const warpArrived = await page.evaluate(() => {
    const s = window.__echoSkyRun.state()
    return { x: s.x, vx: s.vx, vy: s.vy, tether: window.__echoSkyRun.tetherVisible() }
  })
  check(warpArrived.tether === false, 'the warp consumes the Echo — the rope is gone', JSON.stringify(warpArrived))
  check(
    Math.abs(warpArrived.x - warpPlacedAt.x) <= 1 && Math.abs(warpRanTo - warpPlacedAt.x) > 4,
    'the hold warps Pip back to the Echo, not forward',
    `placed=${warpPlacedAt.x} ran=${warpRanTo} warped=${warpArrived.x}`,
  )
  // Zero arrival velocity, horizontal half: he was running right at ~2.25 px/f and the warp must not
  // carry it. Only `vx` is checkable here — `vy` is read several frames after the arrival and is
  // legitimately back at MAX_FALL by then, so a threshold on it measures the read's timing, not the
  // rule. The arrival frame's own `vy` is what `zero-velocity-arrival` asserts in the unit suite.
  check(
    warpArrived.vx === 0,
    'the warp lands Pip with no horizontal carry',
    JSON.stringify(warpArrived),
  )

  // A hold with nothing left to warp to is refused, and the bubble says what to do about it. Let him
  // land first: a grounded press is the case the bubble exists for.
  await page.waitForTimeout(500)
  const warpRestAt = await page.evaluate(() => {
    const s = window.__echoSkyRun.state()
    return { x: s.x, y: s.y }
  })
  await page.keyboard.down('KeyC')
  await page.waitForTimeout(260)
  const warpCueState = await page.evaluate(() => {
    const cue = window.__echoSkyRun.refusalCue()
    const s = window.__echoSkyRun.state()
    return { active: cue !== null && cue.active, text: cue === null ? null : cue.text, tether: window.__echoSkyRun.tetherVisible(), x: s.x, y: s.y, grounded: s.grounded }
  })
  await page.keyboard.up('KeyC')
  await page.waitForTimeout(60)
  check(
    warpCueState.active === true && warpCueState.text === 'JUMP THEN C',
    'a refused warp raises the bubble instead of failing silently',
    JSON.stringify(warpCueState),
  )
  check(
    warpCueState.x === warpRestAt.x && warpCueState.y === warpRestAt.y,
    'a refused warp leaves Pip exactly where he was',
    `before=${JSON.stringify(warpRestAt)} after=${JSON.stringify({ x: warpCueState.x, y: warpCueState.y })}`,
  )

  // The press that leaves an Echo never warps, however long it is held; and a press on the ground while
  // that Echo is alive is the start of a hold, so it does not answer `JUMP THEN C`.
  await page.evaluate(() => window.__echoSkyRun.reset())
  await page.waitForTimeout(300)
  await page.keyboard.down('ArrowRight')
  await page.keyboard.down('ArrowUp')
  await page.waitForTimeout(150)
  await page.keyboard.down('KeyC')
  await page.waitForTimeout(700)
  await page.keyboard.up('ArrowUp')
  await page.keyboard.up('ArrowRight')
  const placingHeld = await page.evaluate(() => ({ ...window.__echoSkyRun.warp(), echoes: window.__echoSkyRun.state().echoes }))
  await page.keyboard.up('KeyC')
  check(
    placingHeld.echoes === 1 && placingHeld.rope === true && placingHeld.tension === 0 && placingHeld.trip === -1,
    'the press that leaves an Echo does not warp when held, and its rope stays slack',
    JSON.stringify(placingHeld),
  )
  await page.waitForFunction(() => window.__echoSkyRun.state().grounded, null, { timeout: 2000 })
  const tapped = await page.evaluate(async () => {
    const api = window.__echoSkyRun
    // A tap: the press may begin a warp hold (an Echo is alive and the room has the warp), so
    // nothing is shown at the press; the reason appears on the release.
    const press = api.step({ echoPressed: true, echoHeldF: 1 })
    const atPress = api.refusalCue()?.active === true ? api.refusalCue().text : null
    const release = api.step({ echoHeldF: 0 })
    for (let i = 0; i < 4; i++) api.step({})
    // The seam steps do not draw: hold the loop and let a frame paint, then read the bubble on the canvas.
    api.hold()
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
    const cue = api.refusalCue()
    let painted = false
    if (cue !== null && cue.active === true && cue.w >= 8 && cue.h >= 8) {
      const { data, width } = document
        .querySelector('#game')
        .getContext('2d')
        .getImageData(Math.round(cue.x - api.drawnCameraX()), Math.round(cue.y - api.drawnCameraY()), cue.w, cue.h)
      const rim = [data[0], data[1], data[2], data[3]]
      let rimRow = 0
      let panel = 0
      let letters = 0
      const height = data.length / 4 / width
      for (let i = 0; i < data.length; i += 4) {
        const col = (i / 4) % width
        const row = Math.floor(i / 4 / width)
        if (row === 0) {
          if (data[i] === rim[0] && data[i + 1] === rim[1] && data[i + 2] === rim[2]) rimRow++
        } else if (data[i] === 0x1c && data[i + 1] === 0x18 && data[i + 2] === 0x26) panel++
        // The letters inside the panel: any opaque interior pixel that is not the panel's fill.
        else if (col >= 1 && col <= width - 2 && row <= height - 2 && data[i + 3] === 255) letters++
      }
      painted = rim[3] === 255 && rimRow === width && panel > 0 && letters >= 10
    }
    return {
      grounded: release.grounded,
      echoes: release.echoes,
      atPress,
      refusedCue: api.juice().refusedCue,
      text: cue?.text ?? null,
      painted,
    }
  })
  check(
    tapped.grounded && tapped.echoes === 1 && tapped.atPress === null && tapped.refusedCue > 0 && tapped.text === 'JUMP THEN C' && tapped.painted,
    'a grounded tap with an Echo alive shows nothing at the press and JUMP THEN C in the painted bubble at the release',
    JSON.stringify(tapped),
  )

  // ---- an interrupted hold drops its waiting reason: pause, blur, hidden tab, a pad disconnect ----
  // A press with an Echo alive and the warp in the room holds its reason back while the key is down;
  // a pause, a lost focus, a hidden tab or a disconnected pad is not the player letting go, so the
  // reason is dropped, not said (the release with no interruption says it — the tap check above).
  await page.goto(`${URL}?level=test-warp`, { waitUntil: 'load' })
  await page.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
  await page.evaluate(() => window.__echoSkyRun.hideControls())
  const holdReady = await page.evaluate(() => {
    const api = window.__echoSkyRun
    api.reset()
    for (let i = 0; i < 120 && !api.state().grounded; i++) api.step({})
    api.step({ jump: true, jumpPressed: true })
    for (let i = 0; i < 6; i++) api.step({ jump: true })
    api.step({ jump: true, echoPressed: true })
    for (let i = 0; i < 240 && !(api.state().grounded && api.state().airCharges === 1); i++) api.step({ right: true })
    return { echoes: api.state().echoes, grounded: api.state().grounded, airCharges: api.state().airCharges }
  })
  check(
    holdReady.echoes === 1 && holdReady.grounded && holdReady.airCharges === 1,
    'the interrupted-hold checks start with an Echo alive on solid ground',
    JSON.stringify(holdReady),
  )
  const pressHold = () =>
    page.evaluate(() => {
      const api = window.__echoSkyRun
      api.step({ echoPressed: true, echoHeldF: 1 })
      return api.refusalCue()?.active === true ? api.refusalCue().text : null
    })
  const afterRelease = () =>
    page.evaluate(() => {
      const api = window.__echoSkyRun
      api.step({ echoHeldF: 0 })
      for (let i = 0; i < 3; i++) api.step({})
      return { active: api.refusalCue()?.active === true, text: api.refusalCue()?.active === true ? api.refusalCue().text : null }
    })
  // Pause: the real P key while the press is held.
  const atPausePress = await pressHold()
  await page.keyboard.press('p')
  const pausedInHold = await page.evaluate(() => window.__echoSkyRun.paused())
  await page.keyboard.press('p')
  const afterPause = await afterRelease()
  check(
    pausedInHold && atPausePress === null && !afterPause.active,
    'a pause during the hold drops its waiting reason',
    JSON.stringify({ pausedInHold, atPausePress, ...afterPause }),
  )
  // Lost focus: the tab blur drops every held key.
  const atBlurPress = await pressHold()
  await page.evaluate(() => window.dispatchEvent(new Event('blur')))
  const afterBlur = await afterRelease()
  check(atBlurPress === null && !afterBlur.active, 'a lost focus during the hold drops its waiting reason', JSON.stringify({ atBlurPress, ...afterBlur }))
  // Hidden tab: the spec pauses on visibilitychange.
  const atHiddenPress = await pressHold()
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true })
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => false })
    document.dispatchEvent(new Event('visibilitychange'))
  })
  const afterHidden = await afterRelease()
  check(atHiddenPress === null && !afterHidden.active, 'a hidden tab during the hold drops its waiting reason', JSON.stringify({ atHiddenPress, ...afterHidden }))
  // A pad that disconnects while the press is held: the poll reports the disconnect.
  await page.evaluate(() => {
    window.__pads = [window.__makePad()]
  })
  await page.waitForFunction(() => window.__echoSkyRun.pad().id !== null, null, { timeout: 5000 })
  const atPadPress = await pressHold()
  await page.evaluate(() => {
    window.__pads = []
  })
  await page.waitForFunction(() => window.__echoSkyRun.pad().id === null, null, { timeout: 5000 })
  const afterPad = await afterRelease()
  check(atPadPress === null && !afterPad.active, 'a pad disconnect during the hold drops its waiting reason', JSON.stringify({ atPadPress, ...afterPad }))

  // Beat (d): a rod's solid body around the Echo's box refuses the warp with `NO ROOM`, and Pip does
  // not move. Driven through the test API's own fixed step, so the beat does not depend on frame
  // timing: place the Echo above the retracted head, walk clear, wait for the body's solid half, hold.
  //
  // The rod cannot be *clipped* by this Echo: `pistonStopUnder` stops a rod under an Echo whose bottom
  // is above the rod's base, and this one sits below it, so the rod runs its full stroke and its
  // 32-px body is what blocks the spot. The wait keys on `tetherVisible()` turning false rather than
  // on a phase, so the frame the overlap begins is the frame the loop stops — deterministic under a
  // fixed step, and it fails loudly if the body stops being solid.
  const warpBlocked = await page.evaluate(() => {
    const api = window.__echoSkyRun
    const idle = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false }
    api.reset()
    let s = api.state()
    // Walk to the piston's column (col 20 → x 320).
    for (let i = 0; i < 600 && s.x < 320; i++) s = api.step({ ...idle, right: true })
    // Jump straight up and place an Echo at the apex, above the retracted head.
    let placed = false
    for (let i = 0; i < 45; i++) {
      const atApex = s.vy >= 0 && s.y < 120 && !placed
      s = api.step({ ...idle, jump: i < 2, jumpPressed: i === 0, echoPressed: atApex })
      if (atApex) placed = true
    }
    // Walk clear of the column so the rising rod does not engulf Pip, then settle him at rest.
    for (let i = 0; i < 40; i++) s = api.step({ ...idle, left: true })
    for (let i = 0; i < 120 && Math.abs(s.vx) > 0.01; i++) s = api.step(idle)
    // Wait until the rod has risen into the Echo's box: the tether predicate turns false while the
    // Echo is still alive, which is the refusal becoming reachable. Bounded, so a broken rod fails.
    let guard = 0
    while (guard++ < 240 && s.echoes > 0 && api.tetherVisible()) s = api.step(idle)
    const before = { x: s.x, y: s.y }
    for (let i = 1; i <= 12; i++) s = api.step({ ...idle, echoHeldF: i })
    const cue = api.refusalCue()
    return {
      before,
      after: { x: s.x, y: s.y },
      tether: api.tetherVisible(),
      echoes: s.echoes,
      active: cue !== null && cue.active,
      text: cue === null ? null : cue.text,
    }
  })
  check(
    warpBlocked.active === true && warpBlocked.text === 'NO ROOM',
    'a warp into a spot a rod has moved into refuses with NO ROOM',
    JSON.stringify(warpBlocked),
  )
  check(
    warpBlocked.before.x === warpBlocked.after.x && warpBlocked.before.y === warpBlocked.after.y,
    'a blocked-spot warp leaves Pip exactly where he was',
    `before=${JSON.stringify(warpBlocked.before)} after=${JSON.stringify(warpBlocked.after)}`,
  )

  }

  if (inPart(5)) {
  // Part 5 is the play log and the per-section review artifacts: the two blocks that need the full
  // `npm run build` (`npm run fun` writes artifacts/sections, about 4.5 minutes of the job) and the
  // two blocks that run longest. They moved out of part 3, which ran past CI's 20-minute job limit;
  // the play log loads its own URLs and the strips only read artifacts/, so nothing they need is
  // left in part 3. The settings-from-level-selection checks moved here from part 1 for the same
  // reason: they open several fresh pages, and part 1 hit its 20-minute job limit with them. They run
  // last in this part, after the frame-budget readings, so the pages they open cannot disturb them.

  // ---- the opt-in death recorder: ?record=1 buffers a real death and exports it as a file -------
  // Both halves of the contract, in a real browser. On: a death through the real fixed step lands in
  // the buffer and E writes a file whose contents match it. Off: the same level with no flag has no
  // recorder at all.
  //
  // The death is a real one — Pip is spawned over the old 1-2's first pit (columns 34–36) at the level's own
  // ground height, so he falls in and the pit kill the simulation already performs does the rest. No
  // probe sets `deaths`, and nothing here writes the exported file by hand.
  await page.goto(`${URL}?level=test-old-1-2`)
  await page.waitForFunction(() => typeof window.__echoSkyRun?.deaths === 'function', null, { timeout: 30000 })
  const groundY = await page.evaluate(() => window.__echoSkyRun.state().y)

  await page.goto(`${URL}?level=test-old-1-2&record=1&x=560&y=${groundY}`)
  await page.waitForFunction(() => typeof window.__echoSkyRun?.deaths === 'function', null, { timeout: 30000 })
  const recorderStart = await page.evaluate(() => window.__echoSkyRun.deaths())
  check(Array.isArray(recorderStart) && recorderStart.length === 0, 'with ?record=1 the recorder starts empty', JSON.stringify(recorderStart))

  await page.waitForFunction(() => (window.__echoSkyRun.deaths() ?? []).length > 0, null, { timeout: 8000 })
  const buffered = await page.evaluate(() => window.__echoSkyRun.deaths())
  const firstDeath = buffered[0]
  check(
    firstDeath.level === 'test-old-1-2' && firstDeath.cause === 'pit' && firstDeath.y > groundY,
    'a real pit death is recorded with its level, position and cause',
    JSON.stringify(firstDeath),
  )

  await page.evaluate(() => window.__echoSkyRun.hideControls())
  const [download] = await Promise.all([page.waitForEvent('download'), page.keyboard.press('KeyE')])
  const savedPath = await download.path()
  const saved = JSON.parse(readFileSync(savedPath, 'utf8'))
  check(
    saved.format === 'echo-sky-run-deaths' &&
      saved.events.length === buffered.length &&
      saved.events[0].x === firstDeath.x &&
      saved.events[0].y === firstDeath.y &&
      saved.events[0].cause === firstDeath.cause &&
      saved.events[0].level === firstDeath.level,
    'E exports a file whose events match the buffer',
    JSON.stringify(saved.events?.[0]),
  )

  await page.goto(`${URL}?level=test-old-1-2`)
  await page.waitForFunction(() => typeof window.__echoSkyRun?.deaths === 'function', null, { timeout: 30000 })
  const recorderOff = await page.evaluate(() => window.__echoSkyRun.deaths())
  check(recorderOff === null, 'without ?record=1 there is no recorder', String(recorderOff))

  // ---- the whole-session log: ?track=1 records, SAVE LOG downloads, FEEDBACK notes ------------
  // The recording contract in a real browser:
  //  * with ?track=1 (and ?record=1 as its old name) a real play records inputs, events and key
  //    frames; SAVE LOG downloads one file that parses, names the build commit and holds the
  //    session's own events; E still exports deaths; the game goes on after the click; the rebuild
  //    command replays the saved file with zero mismatches.
  //  * the SAVE LOG button is shown during play, in the pause menu and on the results screen, at
  //    16:9 and 4:3, clear of the game's own texts, and never takes keyboard focus; without the
  //    parameter it is absent, E downloads nothing and no log object exists.
  //  * FEEDBACK is offered in the pause menu and on the results screen only with the parameter:
  //    typing keys that are also the game's keys moves nothing, Enter keeps the note into the log,
  //    Esc goes back without it.
  //  * the log makes no network request, carries no personal detail, and closing the page unsaved
  //    asks first; its p99 frame work stays within 5 % of the same run without it and under 18 ms.
  const saveLogButton = () =>
    page.evaluate(() => {
      const button = document.getElementById('save-log-button')
      if (button === null) return { present: false, visible: false, box: null, tabIndex: null }
      const rect = button.getBoundingClientRect()
      const visible = getComputedStyle(button).display !== 'none' && rect.width > 0 && rect.height > 0
      return {
        present: true,
        visible,
        text: button.textContent,
        tabIndex: button.tabIndex,
        box: { x: rect.left, y: rect.top, w: rect.width, h: rect.height },
      }
    })
  // The game's own text boxes in CSS pixels: the drawn menu panel (the pause menu, the results
  // tally) mapped from the picture's logical pixels, and any visible DOM hint, toast or card.
  const ownTextBoxes = () =>
    page.evaluate(() => {
      const canvas = document.getElementById('game')
      const rect = canvas.getBoundingClientRect()
      const viewW = 224 * (rect.width / rect.height)
      const scale = rect.width / viewW
      const boxes = []
      const overlay = window.__echoSkyRun.overlayBox()
      if (overlay !== null) {
        boxes.push({
          name: 'panel',
          x: rect.left + overlay.x * scale,
          y: rect.top + overlay.y * scale,
          w: overlay.w * scale,
          h: overlay.h * scale,
        })
      }
      for (const id of ['echo-toast', 'echo-hint', 'controls-card']) {
        const el = document.getElementById(id)
        if (el === null || getComputedStyle(el).display === 'none') continue
        const r = el.getBoundingClientRect()
        if (r.width === 0 || r.height === 0) continue
        boxes.push({ name: id, x: r.left, y: r.top, w: r.width, h: r.height })
      }
      return boxes
    })
  const buttonClearOfTexts = async () => {
    const button = await saveLogButton()
    if (!button.visible) return { visible: false, hits: ['not visible'] }
    const boxes = await ownTextBoxes()
    const hits = boxes
      .filter(
        (b) =>
          button.box.x < b.x + b.w &&
          b.x < button.box.x + button.box.w &&
          button.box.y < b.y + b.h &&
          b.y < button.box.y + button.box.h,
      )
      .map((b) => b.name)
    return { visible: true, hits }
  }
  const selectMenuRow = async (label) => {
    for (let i = 0; i < 14; i++) {
      const menu = await page.evaluate(() => window.__echoSkyRun.menu())
      if (menu === null) return false
      const index = menu.items.indexOf(label)
      if (index === -1) return false
      if (menu.index === index) return true
      await page.keyboard.press('ArrowDown')
    }
    return false
  }
  const nextPaint = () =>
    page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))

  // One window of the recorder's cost while Pip runs, jumps and places an Echo (not idle): the p99 of
  // a frame's own work, on a page already opened on 1-1 with or without ?track=1 and the controls hidden.
  const movingP99 = async () => {
    await page.evaluate(() => {
      window.__echoSkyRun.reset()
      window.__echoSkyRun.resume()
    })
    await page.waitForTimeout(300)
    await page.evaluate(() => window.__echoSkyRun.resetFrameTimings())
    await page.keyboard.down('ArrowRight')
    await page.waitForTimeout(350)
    await page.keyboard.press('Space')
    await page.waitForTimeout(350)
    await page.keyboard.press('KeyC')
    await page.waitForFunction((frames) => window.__echoSkyRun.frameTimings().samples >= frames, 120, {
      timeout: 30000,
      polling: 100,
    })
    await page.keyboard.up('ArrowRight')
    const timings = await page.evaluate(() => window.__echoSkyRun.frameTimings())
    return timings.work.p99Ms
  }
  // Open 1-1 with or without the recorder and measure one window.
  const openForP99 = async (track) => {
    await page.setViewportSize({ width: 960, height: 540 })
    await page.goto(`${URL}?level=1-1&vol=0${track ? '&track=1' : ''}`, { waitUntil: 'load' })
    await page.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
    await page.evaluate(() => window.__echoSkyRun.hideControls())
    return movingP99()
  }
  const median = (values) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)]
  // The recorder's cost rule: the tracked p99 stays under the frame budget and at most 0.5 ms above
  // the untracked one, both on the medians of the windows and on the median of the paired differences
  // (with minus without, each pair measured back to back so the runner's own drift touches both alike).
  const holdsRecorderCost = (without, withTrack) => {
    const trackP99 = median(withTrack)
    const noTrackP99 = median(without)
    const pairDiffs = withTrack.map((value, i) => value - without[i])
    const medianDiff = median(pairDiffs)
    return {
      ok: trackP99 < PLAY_FRAME_LIMIT.ms && trackP99 <= noTrackP99 + 0.5 && medianDiff <= 0.5,
      trackP99,
      noTrackP99,
      pairDiffs,
      medianDiff,
    }
  }

  // Without the parameter: no log object, no button, E downloads nothing, the pause menu keeps its rows.
  await page.goto(`${URL}?level=test-old-1-2`, { waitUntil: 'load' })
  await page.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
  await page.evaluate(() => window.__echoSkyRun.hideControls())
  const offState = await page.evaluate(() => ({
    log: window.__echoSkyRun.sessionLog(),
    deaths: window.__echoSkyRun.deaths(),
    button: document.getElementById('save-log-button')?.style.display ?? 'absent',
  }))
  check(
    offState.log === null && offState.deaths === null && offState.button === 'absent',
    'without ?track=1 there is no session log object and no SAVE LOG button',
    JSON.stringify(offState),
  )
  const noDownload = page.waitForEvent('download', { timeout: 800 }).then(() => 'downloaded').catch(() => null)
  await page.keyboard.press('KeyE')
  check((await noDownload) === null, 'without ?track=1 E downloads nothing')
  await page.keyboard.press('Escape')
  await page.waitForFunction(() => window.__echoSkyRun.screen() === 'pause', null, { timeout: 5000 })
  const offMenu = await page.evaluate(() => window.__echoSkyRun.menu().items)
  check(
    offMenu.join(',') === 'RESUME,RESTART,SETTINGS,QUIT',
    'without ?track=1 the pause menu keeps its old rows only',
    JSON.stringify(offMenu),
  )

  // ?record=1 is the old name of ?track=1: the whole-session log records under it too.
  await page.goto(`${URL}?level=test-old-1-2&record=1`, { waitUntil: 'load' })
  await page.waitForFunction(() => typeof window.__echoSkyRun?.sessionLog === 'function', null, { timeout: 15000 })
  await page.waitForFunction(
    () => {
      const b = document.getElementById('save-log-button')
      return b !== null && getComputedStyle(b).display !== 'none'
    },
    null,
    { timeout: 5000 },
  ).catch(() => {})
  const oldName = await saveLogButton()
  check(
    oldName.visible && oldName.text === 'SAVE LOG' && (await page.evaluate(() => window.__echoSkyRun.sessionLog())) !== null,
    '?record=1 is the old name of ?track=1: the log and its button are there too',
    JSON.stringify(oldName),
  )

  // ---- ?track=1 at 16:9: play, pause menu with a FEEDBACK note, SAVE LOG, E, rebuild -----------
  const seenRequests = []
  const onRequest = (req) => seenRequests.push(req.url())
  page.on('request', onRequest)
  await page.goto(`${URL}?level=1-1&track=1&vol=0`, { waitUntil: 'load' })
  await page.waitForFunction(() => typeof window.__echoSkyRun?.sessionLog === 'function', null, { timeout: 15000 })
  await page.evaluate(() => window.__echoSkyRun.hideControls())
  await page.waitForTimeout(200)
  const loadRequestCount = seenRequests.length
  seenRequests.length = 0
  const trackBoot = await page.evaluate(() => ({
    log: window.__echoSkyRun.sessionLog(),
    commit: document.querySelector('meta[name="commit"]')?.getAttribute('content') ?? '',
  }))
  check(
    trackBoot.log !== null && trackBoot.commit.length > 0,
    '?track=1 starts the whole-session log',
    JSON.stringify(trackBoot),
  )
  const playButton = await buttonClearOfTexts()
  check(
    playButton.visible && playButton.hits.length === 0,
    "the SAVE LOG button shows during play, clear of the game's own texts at 16:9",
    JSON.stringify(playButton),
  )

  // Pause mid-level: the button is clear of the pause panel, and FEEDBACK is one more row.
  await page.keyboard.press('Escape')
  await page.waitForFunction(() => window.__echoSkyRun.screen() === 'pause', null, { timeout: 5000 })
  await nextPaint()
  const pipBefore = await page.evaluate(() => {
    const s = window.__echoSkyRun.state()
    return { x: s.x, y: s.y, frames: s.frames }
  })
  const pauseButton = await buttonClearOfTexts()
  const pauseMenu = await page.evaluate(() => window.__echoSkyRun.menu())
  check(
    pauseButton.visible && pauseButton.hits.length === 0 && pauseMenu.items.includes('FEEDBACK'),
    'in the pause menu the SAVE LOG button is clear of the panel and FEEDBACK is offered',
    JSON.stringify({ pauseButton, items: pauseMenu.items }),
  )

  // FEEDBACK: Esc goes back without the note, Enter keeps it — and typing the game's own keys moves nothing.
  const eventsBefore = await page.evaluate(() => window.__echoSkyRun.sessionLog().events)
  check(await selectMenuRow('FEEDBACK'), 'FEEDBACK is selectable in the pause menu')
  await page.keyboard.press('Enter')
  await page.waitForFunction(() => document.getElementById('feedback-box')?.style.display !== 'none', null, {
    timeout: 5000,
  })
  const feedbackOpen = await page.evaluate(() => ({
    active: document.activeElement?.id ?? '',
    box: document.getElementById('feedback-box')?.style.display ?? 'absent',
    screen: window.__echoSkyRun.screen(),
  }))
  check(
    feedbackOpen.box === '' && feedbackOpen.screen === 'pause' && feedbackOpen.active === 'feedback-input',
    'FEEDBACK opens a focused text field over the paused game',
    JSON.stringify(feedbackOpen),
  )
  // A click on the menu behind the open box does nothing.
  const behindRow = await page.evaluate(() => {
    const rect = document.getElementById('game').getBoundingClientRect()
    const viewW = 224 * (rect.width / rect.height)
    const scale = rect.width / viewW
    const row = window.__echoSkyRun.menuRows().rows[0]
    return { x: rect.left + (row.x + row.w / 2) * scale, y: rect.top + (row.y + row.h / 2) * scale }
  })
  await page.mouse.click(behindRow.x, behindRow.y)
  await page.waitForTimeout(80)
  const behindClick = await page.evaluate(() => ({
    box: document.getElementById('feedback-box').style.display,
    screen: window.__echoSkyRun.screen(),
    active: document.activeElement?.id ?? '',
  }))
  check(
    behindClick.box === '' && behindClick.screen === 'pause' && behindClick.active === 'feedback-input',
    'a click behind the FEEDBACK box does nothing',
    JSON.stringify(behindClick),
  )
  await page.keyboard.type('discard this')
  await page.keyboard.press('Escape')
  const cancelled = await page.evaluate(() => ({
    box: document.getElementById('feedback-box').style.display,
    screen: window.__echoSkyRun.screen(),
    events: window.__echoSkyRun.sessionLog().events,
  }))
  check(
    cancelled.box === 'none' && cancelled.screen === 'pause' && cancelled.events === eventsBefore,
    'Esc goes back without keeping the note',
    JSON.stringify(cancelled),
  )
  // The controller's B goes back like Esc, without keeping the note.
  await page.keyboard.press('Enter')
  await page.waitForFunction(() => document.getElementById('feedback-box')?.style.display !== 'none', null, {
    timeout: 5000,
  })
  await page.keyboard.type('pad back')
  await page.evaluate(() => {
    window.__pads = [window.__makePad([1])]
  })
  await page.waitForTimeout(250)
  await page.evaluate(() => {
    window.__pads = []
  })
  await page.waitForTimeout(250)
  const padCancel = await page.evaluate(() => ({
    box: document.getElementById('feedback-box').style.display,
    screen: window.__echoSkyRun.screen(),
    events: window.__echoSkyRun.sessionLog().events,
    pad: window.__echoSkyRun.pad().id,
  }))
  check(
    padCancel.box === 'none' && padCancel.screen === 'pause' && padCancel.events === eventsBefore && padCancel.pad === null,
    "the controller's B goes back from FEEDBACK without keeping the note",
    JSON.stringify(padCancel),
  )
  await page.keyboard.press('Enter')
  await page.waitForFunction(() => document.getElementById('feedback-box')?.style.display !== 'none', null, {
    timeout: 5000,
  })
  await page.keyboard.type('c e h m p')
  await page.keyboard.press('Backquote')
  await page.keyboard.type(' note')
  const noteText = 'c e h m p` note'
  const typed = await page.evaluate(() => ({
    value: document.getElementById('feedback-input').value,
    screen: window.__echoSkyRun.screen(),
    state: window.__echoSkyRun.state(),
  }))
  check(
    typed.value === noteText &&
      typed.screen === 'pause' &&
      typed.state.x === pipBefore.x &&
      typed.state.y === pipBefore.y &&
      typed.state.frames === pipBefore.frames,
    "typing the game's own keys into FEEDBACK moves nothing and leaves the game paused",
    JSON.stringify({ value: typed.value, screen: typed.screen, frames: typed.state.frames, before: pipBefore.frames }),
  )
  await page.keyboard.press('Enter')
  await page.waitForTimeout(100)
  const kept = await page.evaluate(() => ({
    box: document.getElementById('feedback-box').style.display,
    screen: window.__echoSkyRun.screen(),
    toast: document.getElementById('echo-toast')?.textContent ?? '',
    events: window.__echoSkyRun.sessionLog().events,
  }))
  check(
    kept.box === 'none' && kept.screen === 'pause' && kept.toast === 'NOTED' && kept.events === eventsBefore + 1,
    'Enter keeps the note: NOTED confirms it and the game stays paused',
    JSON.stringify(kept),
  )

  // Closing the page before the log is saved asks first. Saving while paused (no new frames) clears
  // the question; resuming and playing brings it back as soon as new frames are recorded.
  const leavePrompt = () =>
    page.evaluate(() => {
      const event = new Event('beforeunload', { cancelable: true })
      window.dispatchEvent(event)
      return event.defaultPrevented
    })
  check((await leavePrompt()) === true, 'closing the page before the log is saved asks first')
  const [logDownload] = await Promise.all([page.waitForEvent('download'), page.click('#save-log-button')])
  const logPath = await logDownload.path()
  const logText = readFileSync(logPath, 'utf8')
  const savedLog = JSON.parse(logText)
  const savedMeta = await page.evaluate(() => ({
    commit: document.querySelector('meta[name="commit"]')?.getAttribute('content') ?? '',
    active: document.activeElement?.id ?? '',
  }))
  const savedNote = savedLog.events.find((e) => e.kind === 'note')
  check(
    savedLog.format === 'echo-sky-run-session' &&
      savedLog.version === 2 &&
      savedLog.meta.commit === savedMeta.commit &&
      savedLog.meta.window.w === 960 &&
      savedLog.meta.window.h === 540 &&
      savedLog.meta.device === 'keyboard',
    'SAVE LOG downloads one file that names the format, the build commit and the window',
    JSON.stringify({ format: savedLog.format, version: savedLog.version, commit: savedLog.meta.commit, window: savedLog.meta.window, device: savedLog.meta.device }),
  )
  check(
    savedNote !== undefined &&
      savedNote.text === noteText &&
      savedNote.level === '1-1' &&
      typeof savedNote.frame === 'number' &&
      typeof savedNote.x === 'number' &&
      typeof savedNote.y === 'number' &&
      typeof savedNote.section === 'number' &&
      typeof savedNote.at === 'number',
    'the FEEDBACK note is in the saved file with its level, section, frame, position and real time',
    JSON.stringify(savedNote),
  )
  check(
    savedLog.events.some((e) => e.kind === 'menu' && e.screen === 'pause') &&
      savedLog.events.some((e) => e.kind === 'note') &&
      savedLog.marks.some((m) => m.kind === 'pause') &&
      savedLog.marks.some((m) => m.kind === 'device') &&
      savedLog.runs.some((r) => r.level === '1-1' && r.keyframes.length > 0),
    "the saved file holds the session's own events, marks and key frames",
    JSON.stringify({ events: savedLog.events.length, runs: savedLog.runs.length }),
  )
  const lastRun = savedLog.runs[savedLog.runs.length - 1]
  const decodedFrames = decodeInputs(lastRun.inputs).length
  check(
    decodedFrames === lastRun.frames && lastRun.frames > 0,
    "the saved inputs decode to the run's frame count",
    JSON.stringify({ decodedFrames, frames: lastRun.frames }),
  )
  check(!/benjamin|borbe|@/i.test(logText), 'the saved log carries no name, e-mail or @ sign')
  check(savedMeta.active !== 'save-log-button', 'the SAVE LOG click leaves no keyboard focus on the button', savedMeta.active)
  check((await leavePrompt()) === false, 'after SAVE LOG with no new frames the leave prompt is gone')
  // An open FEEDBACK box with typed text is unsaved too; Esc discards it and the prompt is gone again.
  await page.keyboard.press('Enter')
  await page.waitForFunction(() => document.getElementById('feedback-box')?.style.display !== 'none', null, {
    timeout: 5000,
  })
  await page.keyboard.type('draft')
  const draftPrompt = await leavePrompt()
  await page.keyboard.press('Escape')
  await page.waitForTimeout(80)
  const draftClosed = await page.evaluate(() => document.getElementById('feedback-box').style.display)
  check(
    draftPrompt === true && draftClosed === 'none' && (await leavePrompt()) === false,
    'an open FEEDBACK box with typed text counts as unsaved; Esc discards it',
    JSON.stringify({ draftPrompt, draftClosed }),
  )
  await page.keyboard.press('Escape')
  await page.waitForFunction(() => window.__echoSkyRun.screen() === 'level', null, { timeout: 5000 })
  await page.waitForTimeout(300)
  check((await leavePrompt()) === true, 'new frames after SAVE LOG bring the leave prompt back')
  const beforeSaveFrames = await page.evaluate(() => window.__echoSkyRun.state().frames)
  const [logDownload2] = await Promise.all([page.waitForEvent('download'), page.click('#save-log-button')])
  const afterSaveActive = await page.evaluate(() => document.activeElement?.id ?? '')
  await page.waitForTimeout(300)
  const afterClickFrames = await page.evaluate(() => window.__echoSkyRun.state().frames)
  check(
    afterClickFrames > beforeSaveFrames && afterSaveActive !== 'save-log-button',
    'the game goes on after a SAVE LOG click during play and the button takes no focus',
    JSON.stringify({ before: beforeSaveFrames, after: afterClickFrames, active: afterSaveActive }),
  )

  // E still exports the death recording under ?track=1.
  const [deathsDownload] = await Promise.all([page.waitForEvent('download'), page.keyboard.press('KeyE')])
  const deathsFile = JSON.parse(readFileSync(await deathsDownload.path(), 'utf8'))
  check(
    deathsFile.format === 'echo-sky-run-deaths' && Array.isArray(deathsFile.events),
    'E still exports the death recording under ?track=1',
    JSON.stringify({ format: deathsFile.format, events: deathsFile.events.length }),
  )
  // The log caused no network request; the page's own asset requests on load are the positive control.
  await page.waitForTimeout(200)
  page.off('request', onRequest)
  check(
    loadRequestCount > 0 && seenRequests.length === 0,
    'the session log makes no network request (positive control: the page assets were requested on load)',
    JSON.stringify({ loadRequestCount, after: seenRequests.slice(0, 5) }),
  )

  // The rebuild command replays the saved file with zero mismatches and marks the note on the map.
  const rebuildDir = mkdtempSync(join(tmpdir(), 'esr-e2e-rebuild-'))
  let rebuild = { status: -1, stdout: '', stderr: '' }
  let rebuiltMap = ''
  try {
    const copied = join(rebuildDir, 'session.json')
    copyFileSync(logPath, copied)
    try {
      rebuild = {
        status: 0,
        stdout: execFileSync(process.execPath, ['--experimental-strip-types', 'src/toolkit/session-rebuild-cli.ts', copied, '--out', rebuildDir], {
          encoding: 'utf8',
          stdio: ['ignore', 'pipe', 'pipe'],
          maxBuffer: 16 * 1024 * 1024,
        }),
        stderr: '',
      }
    } catch (error) {
      rebuild = { status: error.status ?? -1, stdout: error.stdout ?? '', stderr: error.stderr ?? '' }
    }
    const mapPath = join(rebuildDir, 'session-1-1.svg')
    if (existsSync(mapPath)) rebuiltMap = readFileSync(mapPath, 'utf8')
  } finally {
    rmSync(rebuildDir, { recursive: true, force: true })
  }
  check(
    rebuild.status === 0 && rebuild.stdout.includes('rebuild OK') && rebuild.stdout.includes(noteText) && rebuiltMap.includes('data-note-frame='),
    'the rebuild command replays the saved session with zero mismatches and marks the note on the map',
    JSON.stringify({ status: rebuild.status, tail: (rebuild.stdout + rebuild.stderr).split('\n').slice(-3).join(' | ') }),
  )

  // ---- the results screen: the button, FEEDBACK and the clear event ---------------------------
  const trackedClear = await clearLevel(0)
  check(trackedClear.won === true, 'the tracked 1-1 run is cleared through the seam', JSON.stringify(trackedClear))
  await page.waitForFunction(() => window.__echoSkyRun.screen() === 'results', null, { timeout: 15000 })
  await nextPaint()
  const resultsButton = await buttonClearOfTexts()
  const resultsMenu = await page.evaluate(() => window.__echoSkyRun.menu())
  check(
    resultsButton.visible && resultsButton.hits.length === 0 && resultsMenu.items.includes('FEEDBACK'),
    'on the results screen the SAVE LOG button is clear of the tally and FEEDBACK is offered',
    JSON.stringify({ resultsButton, items: resultsMenu.items }),
  )
  check(await selectMenuRow('FEEDBACK'), 'FEEDBACK is selectable on the results screen')
  await page.keyboard.press('Enter')
  await page.waitForFunction(() => document.getElementById('feedback-box')?.style.display !== 'none', null, {
    timeout: 5000,
  })
  await page.keyboard.type('results note')
  await page.keyboard.press('Enter')
  await page.waitForTimeout(100)
  const [resultsDownload] = await Promise.all([page.waitForEvent('download'), page.click('#save-log-button')])
  const resultsSaved = JSON.parse(readFileSync(await resultsDownload.path(), 'utf8'))
  const resultsNote = resultsSaved.events.find((e) => e.kind === 'note' && e.text === 'results note')
  const clearEvent = resultsSaved.events.find((e) => e.kind === 'clear')
  check(
    resultsNote !== undefined &&
      resultsNote.level === '1-1' &&
      typeof resultsNote.frame === 'number' &&
      clearEvent !== undefined &&
      Array.isArray(clearEvent.sections) &&
      clearEvent.sections.length > 0 &&
      resultsSaved.events.some((e) => e.kind === 'echo') &&
      resultsSaved.runs.some((r) => r.level === '1-1' && r.keyframes.length > 0),
    'the results FEEDBACK note, the level clear with its section times and the run\'s Echo events are in the saved file',
    JSON.stringify({
      note: resultsNote,
      clear: clearEvent === undefined ? null : { frame: clearEvent.frame, sections: clearEvent.sections.length },
      echoes: resultsSaved.events.filter((e) => e.kind === 'echo').length,
      runs: resultsSaved.runs.length,
    }),
  )

  // ---- 4:3: the same three places, clear of the game's own texts ------------------------------
  await page.setViewportSize({ width: 720, height: 540 })
  await nextPaint()
  const results43 = await buttonClearOfTexts()
  check(
    results43.visible && results43.hits.length === 0,
    'the SAVE LOG button stays clear of the results tally at 4:3',
    JSON.stringify(results43),
  )
  await page.keyboard.press('Escape')
  await page.waitForFunction(() => window.__echoSkyRun.screen() === 'tiles', null, { timeout: 5000 })
  await page.keyboard.press('Enter')
  await page.waitForFunction(() => window.__echoSkyRun.screen() === 'level', null, { timeout: 5000 })
  await page.waitForTimeout(150)
  const play43 = await buttonClearOfTexts()
  check(
    play43.visible && play43.hits.length === 0,
    "the SAVE LOG button stays clear of the game's texts during play at 4:3",
    JSON.stringify(play43),
  )
  await page.keyboard.press('Escape')
  await page.waitForFunction(() => window.__echoSkyRun.screen() === 'pause', null, { timeout: 5000 })
  await nextPaint()
  const pause43 = await buttonClearOfTexts()
  check(
    pause43.visible && pause43.hits.length === 0,
    'the SAVE LOG button stays clear of the pause panel at 4:3',
    JSON.stringify(pause43),
  )

  // ---- the recorder's cost: p99 of the frame's own work with ?track=1 vs without --------------
  // Measured as five interleaved pairs — one window without the parameter, then one with it, the
  // order alternating — so the runner's own drift between the two touches both sides alike. In two
  // blocks (three "without" windows first, three "with" windows later) a drift of half a millisecond
  // between the blocks decided the difference; a 120-frame window's p99 is its second-largest
  // sample, so one slow frame decides one window, and the median of five paired windows is the
  // reading.
  const withoutP99s = []
  const trackP99s = []
  for (let i = 0; i < 5; i++) {
    if (i % 2 === 0) {
      withoutP99s.push(await openForP99(false))
      trackP99s.push(await openForP99(true))
    } else {
      trackP99s.push(await openForP99(true))
      withoutP99s.push(await openForP99(false))
    }
  }
  const cost = holdsRecorderCost(withoutP99s, trackP99s)
  check(
    cost.ok,
    "p99 of a frame's own work with ?track=1 stays under 18 ms and at most 0.5 ms above the run without it (Pip moving and acting)",
    JSON.stringify({ without: withoutP99s, with: trackP99s, ...cost }),
  )
  // Counter-proof: the difference rule must fail when the tracked frames really cost more. One
  // warmed page with ?track=1 — a first window settles it — then a window, 3 ms added to every frame
  // (`slowFrames(3)`), and a second window on the same page: the difference between the two windows
  // is exactly the signal the rule reads. The rule itself (holdsRecorderCost) is applied to that
  // pair: it must say no, and with the slowed window still under the 18 ms frame budget, so the
  // difference and not the budget fails it; the same rule on two equal numbers must say yes, so a
  // rule that always says no is noticed too.
  await page.setViewportSize({ width: 960, height: 540 })
  await page.goto(`${URL}?level=1-1&vol=0&track=1`, { waitUntil: 'load' })
  await page.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
  await page.evaluate(() => window.__echoSkyRun.hideControls())
  await movingP99()
  const slowedBefore = await movingP99()
  await page.evaluate(() => window.__echoSkyRun.slowFrames(3))
  const slowedAfter = await movingP99()
  await page.evaluate(() => window.__echoSkyRun.slowFrames(0))
  const slowedDiff = slowedAfter - slowedBefore
  const slowedCost = holdsRecorderCost([slowedBefore], [slowedAfter])
  const equalCost = holdsRecorderCost([slowedBefore], [slowedBefore])
  check(
    slowedDiff > 0.5 && slowedCost.ok === false && slowedAfter < PLAY_FRAME_LIMIT.ms,
    "an artificial 3 ms in every tracked frame shows in the p99 difference — the rule fails on it, under the 18 ms budget",
    JSON.stringify({ before: slowedBefore, after: slowedAfter, difference: slowedDiff, ruleOnThePair: slowedCost.ok, limit: PLAY_FRAME_LIMIT.ms }),
  )
  check(
    equalCost.ok === true,
    'the recorder\'s cost rule passes two equal numbers',
    JSON.stringify({ value: slowedBefore, rule: equalCost.ok }),
  )

  // ---- a skipped boss entrance rebuilds: 1-B, save in the entrance, play ten seconds, save again --
  const rebuildFile = (path, name) => {
    const dir = mkdtempSync(join(tmpdir(), 'esr-e2e-rebuild-'))
    try {
      const copied = join(dir, name)
      copyFileSync(path, copied)
      try {
        const stdout = execFileSync(process.execPath, ['--experimental-strip-types', 'src/toolkit/session-rebuild-cli.ts', copied, '--out', dir], {
          encoding: 'utf8',
          stdio: ['ignore', 'pipe', 'pipe'],
          maxBuffer: 16 * 1024 * 1024,
        })
        return { status: 0, stdout, stderr: '' }
      } catch (error) {
        return { status: error.status ?? -1, stdout: error.stdout ?? '', stderr: error.stderr ?? '' }
      }
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  }
  await page.goto(`${URL}?level=1-B&track=1&vol=0`, { waitUntil: 'load' })
  await page.waitForFunction(() => typeof window.__echoSkyRun?.sessionLog === 'function', null, { timeout: 15000 })
  await page.evaluate(() => window.__echoSkyRun.hideControls())
  await page.waitForFunction(() => window.__echoSkyRun.boss()?.entrance === true, null, { timeout: 8000 })
  const [entranceDownload] = await Promise.all([page.waitForEvent('download'), page.click('#save-log-button')])
  const entrancePath = await entranceDownload.path()
  await page.keyboard.press('Space')
  await page.waitForFunction(() => window.__echoSkyRun.boss()?.entrance !== true, null, { timeout: 5000 })
  const bossPlay = await page.evaluate(() => {
    const game = window.__echoSkyRun
    for (let i = 0; i < 600; i++) {
      game.step({ right: i % 2 === 0, jump: i % 30 === 0, jumpPressed: i % 30 === 0, echoPressed: i % 90 === 45 })
    }
    return { frames: game.state().frames, screen: game.screen() }
  })
  const [bossDownload] = await Promise.all([page.waitForEvent('download'), page.click('#save-log-button')])
  const bossPath = await bossDownload.path()
  const bossSaved = JSON.parse(readFileSync(bossPath, 'utf8'))
  const skipMark = bossSaved.marks.find((m) => m.kind === 'entrance-skip')
  check(
    bossPlay.frames >= 600 &&
      bossSaved.runs.some((r) => r.level === '1-B' && r.frames >= 600) &&
      skipMark !== undefined &&
      typeof skipMark.input === 'number',
    'the skipped boss entrance is marked with its input number',
    JSON.stringify({ play: bossPlay, runs: bossSaved.runs.map((r) => ({ level: r.level, frames: r.frames })), skip: skipMark }),
  )
  const entranceRebuild = rebuildFile(entrancePath, 'entrance.json')
  const bossRebuild = rebuildFile(bossPath, 'boss.json')
  check(
    entranceRebuild.status === 0 &&
      entranceRebuild.stdout.includes('rebuild OK') &&
      bossRebuild.status === 0 &&
      bossRebuild.stdout.includes('rebuild OK') &&
      bossRebuild.stdout.includes('0 mismatches'),
    'a save during the boss entrance and a second save after the fight both rebuild with zero mismatches',
    JSON.stringify({
      entrance: { status: entranceRebuild.status, tail: (entranceRebuild.stdout + entranceRebuild.stderr).split('\n').slice(-2).join(' | ') },
      fight: { status: bossRebuild.status, tail: (bossRebuild.stdout + bossRebuild.stderr).split('\n').slice(-2).join(' | ') },
    }),
  )

  // ---- C held through a death, a restart and a level start (real keys), save, rebuild --------
  await page.goto(`${URL}?level=test-old-1-2`, { waitUntil: 'load' })
  await page.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
  const heldGroundY = await page.evaluate(() => window.__echoSkyRun.state().y)
  await page.goto(`${URL}?level=test-old-1-2&track=1&vol=0&x=560&y=${heldGroundY}`, { waitUntil: 'load' })
  await page.waitForFunction(() => typeof window.__echoSkyRun?.sessionLog === 'function', null, { timeout: 15000 })
  await page.evaluate(() => window.__echoSkyRun.hideControls())
  await page.keyboard.down('KeyC')
  await page.waitForFunction(() => window.__echoSkyRun.state().deaths > 0, null, { timeout: 8000 })
  await page.keyboard.press('KeyR')
  await page.waitForTimeout(250)
  await page.keyboard.press('Escape')
  await page.waitForFunction(() => window.__echoSkyRun.screen() === 'pause', null, { timeout: 5000 })
  for (let i = 0; i < 14; i++) {
    const menu = await page.evaluate(() => window.__echoSkyRun.menu())
    if (menu.items[menu.index] === 'QUIT') break
    await page.keyboard.press('ArrowDown')
  }
  await page.keyboard.press('Enter')
  await page.waitForFunction(() => window.__echoSkyRun.screen() === 'tiles', null, { timeout: 5000 })
  await page.waitForTimeout(150)
  await page.keyboard.press('Enter')
  await page.waitForFunction(() => window.__echoSkyRun.screen() === 'level', null, { timeout: 5000 })
  await page.waitForTimeout(300)
  await page.keyboard.up('KeyC')
  const [heldDownload] = await Promise.all([page.waitForEvent('download'), page.click('#save-log-button')])
  const heldRebuild = rebuildFile(await heldDownload.path(), 'held.json')
  check(
    heldRebuild.status === 0 && heldRebuild.stdout.includes('rebuild OK') && heldRebuild.stdout.includes('0 mismatches'),
    'C held through a death, a restart and a level start saves and rebuilds with zero mismatches',
    JSON.stringify({ status: heldRebuild.status, tail: (heldRebuild.stdout + heldRebuild.stderr).split('\n').slice(-3).join(' | ') }),
  )

  // ---- a refused C is named by the simulation's own outcome --------------------------------
  await page.goto(`${URL}?level=test-warp&track=1&vol=0`, { waitUntil: 'load' })
  await page.waitForFunction(() => typeof window.__echoSkyRun?.sessionLog === 'function', null, { timeout: 15000 })
  await page.evaluate(() => window.__echoSkyRun.hideControls())
  await page.keyboard.down('KeyC')
  await page.waitForTimeout(400)
  await page.keyboard.up('KeyC')
  const [refusalDownload] = await Promise.all([page.waitForEvent('download'), page.click('#save-log-button')])
  const refusalSaved = JSON.parse(readFileSync(await refusalDownload.path(), 'utf8'))
  const refusalReasons = refusalSaved.events.filter((e) => e.kind === 'refused').map((e) => e.reason)
  check(
    refusalReasons.includes('ground') && refusalReasons.includes('warp-no-echo'),
    "a refused C carries the simulation's own reason (ground on the press, warp-no-echo on the refused long hold)",
    JSON.stringify(refusalReasons),
  )

  // The per-section review artifacts. `npm run build` writes one strip and one timeline per section
  // (scripts/section-artifacts.mjs), so by the time this check runs they are on disk. This is the
  // check a no-op cannot pass: a frame left transparent fails the per-frame opacity, one frame
  // copied into every slot fails distinctness, and a `noDecision` restated as a constant fails the
  // per-section equality.
  try {
    const dir = process.env.SECTION_DIR || 'artifacts/sections'
    const plan = JSON.parse(readFileSync(`${dir}/plan.json`, 'utf8'))
    const artifactPage = await browser.newPage({ viewport: { width: 320, height: 180 } })
    try {
      // Known-positive control, run before the real strips: the per-frame probe must reject the bug
      // it exists to catch. A strip with slot 0 painted and the rest transparent is exactly what the
      // old hardcoded `(0, 0)` offset produced, and it satisfied the whole-PNG spread check — so
      // without this, a probe that silently measured nothing would read as a pass on real strips too.
      const control = await artifactPage.evaluate(async (slotWidth) => {
        const W = slotWidth
        const H = 540
        const paint = (slots, everySlot) => {
          const strip = document.createElement('canvas')
          strip.width = W * slots
          strip.height = H
          const context = strip.getContext('2d')
          for (let k = 0; k < slots; k++) {
            if (k > 0 && !everySlot) continue
            context.fillStyle = `rgb(${20 + k * 30}, ${40 + k * 20}, ${60 + k * 10})`
            context.fillRect(k * W, 0, W, H)
          }
          return strip.toDataURL('image/png').split(',')[1]
        }
        return { frameZeroOnly: paint(6, false), painted: paint(6, true) }
      }, 960)
      const broken = await artifactPage.evaluate(analyseStrip, { data: control.frameZeroOnly, slotWidth: 960 })
      const good = await artifactPage.evaluate(analyseStrip, { data: control.painted, slotWidth: 960 })
      check(
        stripProblems(broken).length > 0,
        'the per-frame probe rejects a frame-0-only strip',
        stripProblems(broken).join('; ') || 'no problem reported',
      )
      check(
        stripProblems(good).length === 0,
        'the per-frame probe accepts a fully painted, distinct strip',
        stripProblems(good).join('; ') || 'clean',
      )

      for (const level of plan.levels) {
        const timeline = JSON.parse(readFileSync(`${dir}/${level.id}-timeline.json`, 'utf8'))
        const sections = timeline.sections
        const reached = sections.filter((s) => s.reached)
        const unreached = sections.filter((s) => !s.reached)

        check(
          sections.length === level.sections.length,
          `${level.id} timeline covers every section`,
          `${sections.length}/${level.sections.length}`,
        )

        // An unreached section declares itself: no strip, no rows. A silent empty is a failure, so
        // both halves are asserted — a build that quietly wrote nothing would otherwise pass.
        const declared = unreached.every((s) => s.strip === null && s.rows.length === 0)
        check(
          declared,
          `${level.id} unreached sections are declared, with no strip and no rows`,
          unreached.length === 0 ? 'none unreached' : `${unreached.length} unreached: S${unreached.map((s) => s.index).join(',S')}`,
        )

        const rowsOk = reached.every((s) => {
          if (s.rows.length < 1) return false
          const longest = Math.max(...s.rows.map((r) => r.seconds))
          return Math.abs(longest - s.noDecision) < 0.005
        })
        check(rowsOk, `${level.id} every reached section's longest row is its noDecision`)

        const totalRows = sections.reduce((n, s) => n + s.rows.length, 0)
        check(totalRows > 1, `${level.id} timeline has more than one row`, `rows=${totalRows}`)

        // Strips: present, native size, every frame slot painted and distinct, and no two strips the
        // same frame. The per-frame check replaces a whole-PNG spread/colour assertion that could not
        // fail on the bug it was meant to catch: a strip with only frame 0 painted still has plenty of
        // colour, so five transparent slots read as "not blank".
        const signatures = []
        for (const section of reached) {
          const path = `${dir}/${section.strip}`
          if (!existsSync(path)) {
            check(false, `${level.id} S${section.index} strip exists`, path)
            continue
          }
          const b64 = readFileSync(path).toString('base64')
          const shot = await artifactPage.evaluate(analyseStrip, { data: b64, slotWidth: 960 })
          signatures.push({ index: section.index, ...shot })
          check(
            shot.height === 540 && shot.width >= 960 && shot.width % 960 === 0,
            `${level.id} S${section.index} strip is at native render size`,
            `${shot.width}x${shot.height}`,
          )
          const problems = stripProblems(shot)
          check(
            problems.length === 0,
            `${level.id} S${section.index} every frame slot is painted and distinct`,
            problems.length === 0 ? `${shot.count} slots` : problems.join('; '),
          )
          check(
            shot.spread > 10 && shot.colours > 8,
            `${level.id} S${section.index} strip is not blank`,
            `spread=${shot.spread} colours=${shot.colours}`,
          )
        }
        const distinct = signatures.every((a, i) =>
          signatures.every((b, j) => i === j || JSON.stringify(a.signature) !== JSON.stringify(b.signature)),
        )
        check(
          distinct,
          `${level.id} no two strips are the same frame`,
          `${signatures.length} strips compared`,
        )
      }
    } finally {
      await artifactPage.close()
    }
  } catch (err) {
    check(false, 'the per-section artifacts are readable', String(err))
  }


  // ---- SETTINGS from the level selection ------------------------------------------------------
  // The first screen offers SETTINGS without scrolling and without starting a level: the fixed entry
  // sits in the tile panel's header line, after every tile in the menu's items. Keyboard, gamepad and
  // mouse select and open it, Esc opens it from the tile view, and leaving the settings returns to the
  // level selection with the same tile selected. A setting changed there holds in the next level and
  // after a reload, and the settings screen's footer line says how the selected row is changed.
  const FULL_LEVELS = tileGroups(() => true).flatMap((group) => group.items.map((item) => item.level))
  const FULL_SAVE = {
    version: 5,
    bestSeconds: null,
    unlockedLevels: FULL_LEVELS,
    relics: {},
    bestTimes: {},
    skipped: [],
    baronDefeated: true,
    secretExits: {},
  }
  /** The average colour of the bottom band of the drawn canvas (rows 204..223, below both panels). */
  const backdropBand = (target) =>
    target.evaluate(() => {
      const canvas = document.querySelector('#game')
      const { width, height } = canvas
      const y0 = Math.min(height, 204)
      const { data } = canvas.getContext('2d').getImageData(0, y0, width, Math.max(1, height - y0))
      let r = 0
      let g = 0
      let b = 0
      let n = 0
      for (let i = 0; i < data.length; i += 4) {
        r += data[i]
        g += data[i + 1]
        b += data[i + 2]
        n += 1
      }
      return { r: r / n, g: g / n, b: b / n }
    })
  const bandDistance = (a, b) => Math.hypot(a.r - b.r, a.g - b.g, a.b - b.b)
  // One page per save, resized to each window: two page loads instead of six, with the same three
  // sizes and the same assertions on the row, the panel and the view at every size.
  const settingsViews = []
  for (const [saveName, save] of [['fresh', null], ['full', FULL_SAVE]]) {
    const viewPage = await browser.newPage({ viewport: { width: 960, height: 540 } })
    if (save !== null) await viewPage.addInitScript((s) => localStorage.setItem('echo-sky-run.v1', JSON.stringify(s)), save)
    await viewPage.goto(URL, { waitUntil: 'load' })
    await viewPage.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
    await viewPage.waitForFunction(() => window.__echoSkyRun.menuRows().screen === 'tiles', null, { timeout: 10000 })
    for (const [w, h] of [[960, 540], [640, 480], [1706, 928]]) {
      await viewPage.setViewportSize({ width: w, height: h })
      // The canvas is refitted to the new window before the row is read, so the panel is laid out at
      // the new logical width rather than the old one.
      await viewPage.waitForFunction(
        ([wantW, wantH]) => {
          const canvas = document.querySelector('#game')
          const logicalW = Math.max(16, Math.round(innerWidth * 224 / Math.max(innerHeight, 1)))
          return innerWidth === wantW && innerHeight === wantH && canvas.width === logicalW && canvas.height === 224
        },
        [w, h],
        { timeout: 10000 },
      )
      await viewPage.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
      const seen = await viewPage.evaluate(() => {
        const api = window.__echoSkyRun
        const menu = api.menu()
        const index = menu.items.indexOf('SETTINGS')
        const row = api.menuRows().rows[index]
        const box = api.overlayBox()
        const canvas = document.querySelector('#game')
        return {
          index,
          row,
          box,
          view: { w: canvas.width, h: canvas.height },
          scroll: api.tileScroll(),
          lines: api.overlayLines(),
          items: menu.items.length,
        }
      })
      settingsViews.push({ w, h, save: saveName, ...seen })
    }
    await viewPage.close()
  }
  check(
    settingsViews.every(
      (v) =>
        v.index === v.items - 1 &&
        v.row !== undefined &&
        v.row.w > 0 &&
        v.row.h > 0 &&
        v.row.x >= v.box.x &&
        v.row.x + v.row.w <= v.box.x + v.box.w &&
        v.row.y >= v.box.y &&
        v.row.y + v.row.h <= v.box.y + v.box.h &&
        v.row.y >= 0 &&
        v.row.y + v.row.h <= v.view.h &&
        v.lines.includes('SETTINGS'),
    ),
    'SETTINGS stays inside the panel and the view at 960x540, 640x480 and 1706x928, on a fresh save and on a full save',
    JSON.stringify(settingsViews.map((v) => ({ at: `${v.w}x${v.h}`, save: v.save, index: v.index, row: v.row, box: v.box, scrollMax: v.scroll.max }))),
  )

  const settingsTilePage = await browser.newPage({ viewport: { width: 960, height: 540 } })
  await settingsTilePage.addInitScript(() => {
    window.__pads = []
    window.__makePad = (pressed = []) => ({
      id: 'Xbox Wireless Controller',
      connected: true,
      mapping: 'standard',
      axes: [0, 0, 0, 0],
      buttons: Array.from({ length: 16 }, (_, i) => ({ pressed: pressed.includes(i), value: pressed.includes(i) ? 1 : 0 })),
    })
    Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: () => window.__pads })
  })
  await settingsTilePage.goto(URL, { waitUntil: 'load' })
  await settingsTilePage.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
  await settingsTilePage.waitForFunction(() => window.__echoSkyRun.menuRows().screen === 'tiles', null, { timeout: 10000 })
  await settingsTilePage.evaluate(() => window.__echoSkyRun.hideControls())
  const settingsTileNow = () =>
    settingsTilePage.evaluate(async () => {
      for (let i = 0; i < 4; i++) await new Promise((resolve) => requestAnimationFrame(resolve))
      const api = window.__echoSkyRun
      const menu = api.menu()
      return {
        screen: api.screen(),
        index: menu?.index ?? -1,
        item: menu?.items?.[menu.index] ?? null,
        items: menu?.items ?? [],
        lines: api.overlayLines(),
      }
    })
  const freshEntry = await settingsTileNow()
  check(
    freshEntry.screen === 'tiles' &&
      freshEntry.item === FIRST_TILE &&
      freshEntry.index === 0 &&
      freshEntry.items.indexOf('SETTINGS') === SHIPPED_TILES.length &&
      freshEntry.lines.includes('SETTINGS'),
    'the level selection opens on the level, with SETTINGS visible as its last row',
    JSON.stringify(freshEntry),
  )

  // Keyboard: down through the set rows reaches SETTINGS (the tile before it was 5-1, the last row's
  // first tile), Space opens the settings, and Esc returns to that same tile. While SETTINGS has the
  // focus — and behind the settings opened from the level selection — the last tile's live preview
  // keeps playing: the preview target does not fall back to the scene behind the menu.
  await settingsTilePage.waitForFunction(
    (first) => window.__echoSkyRun.previewRun().level === first && window.__echoSkyRun.previewRun().frames > 0,
    FIRST_TILE,
    { timeout: 10000 },
  )
  const LAST_ROW_FIRST = SHIPPED_TILES[SHIPPED_TILES.length - 5]
  for (let i = 0; i < 5; i++) await settingsTilePage.keyboard.press('ArrowDown')
  await settingsTilePage.waitForTimeout(250)
  const settingsFocusBackdrop = await settingsTilePage.evaluate(() => ({
    run: window.__echoSkyRun.previewRun(),
    preview: window.__echoSkyRun.preview(),
    pip: window.__echoSkyRun.previewPipBox(),
  }))
  const settingsFocusBand = await backdropBand(settingsTilePage)
  const downToSettings = await settingsTileNow()
  await settingsTilePage.keyboard.press('Space')
  await settingsTilePage.waitForFunction(() => window.__echoSkyRun.screen() === 'settings', null, { timeout: 5000 })
  await settingsTilePage.waitForTimeout(250)
  const settingsBackdrop = await settingsTilePage.evaluate(() => ({
    screen: window.__echoSkyRun.screen(),
    run: window.__echoSkyRun.previewRun(),
    preview: window.__echoSkyRun.preview(),
    pip: window.__echoSkyRun.previewPipBox(),
  }))
  const settingsBackdropBand = await backdropBand(settingsTilePage)
  const openedByKey = await settingsTileNow()
  await settingsTilePage.keyboard.press('Escape')
  await settingsTilePage.waitForFunction(() => window.__echoSkyRun.screen() === 'tiles', null, { timeout: 5000 })
  const backByKey = await settingsTileNow()
  check(
    downToSettings.item === 'SETTINGS' &&
      downToSettings.index === SHIPPED_TILES.length &&
      openedByKey.screen === 'settings' &&
      openedByKey.items[0] === 'MUSIC' &&
      backByKey.screen === 'tiles' &&
      backByKey.index === SHIPPED_TILES.length - 5 &&
      backByKey.item === SHIPPED_TILES[SHIPPED_TILES.length - 5],
    'keyboard: down reaches SETTINGS, Space opens the settings, and Esc returns to the same tile',
    JSON.stringify({ downToSettings, openedByKey, backByKey }),
  )
  check(
    settingsFocusBackdrop.run.level === LAST_ROW_FIRST &&
      settingsFocusBackdrop.run.activeRuns === 1 &&
      settingsFocusBackdrop.run.frames > 0 &&
      settingsFocusBackdrop.preview.level === LAST_ROW_FIRST &&
      settingsFocusBackdrop.pip !== null &&
      settingsBackdrop.screen === 'settings' &&
      settingsBackdrop.run.level === LAST_ROW_FIRST &&
      settingsBackdrop.run.activeRuns === 1 &&
      settingsBackdrop.run.frames > 0 &&
      settingsBackdrop.preview.level === LAST_ROW_FIRST &&
      settingsBackdrop.pip !== null,
    'the last selected tile keeps its live preview with SETTINGS focused and behind the settings opened from the level selection',
    JSON.stringify({ settingsFocusBackdrop, settingsBackdrop }),
  )

  // Esc on the level selection opens the settings too, and Esc again returns to the same tile.
  await settingsTilePage.keyboard.press('Escape')
  await settingsTilePage.waitForFunction(() => window.__echoSkyRun.screen() === 'settings', null, { timeout: 5000 })
  const escFromTiles = await settingsTileNow()
  await settingsTilePage.keyboard.press('Escape')
  await settingsTilePage.waitForFunction(() => window.__echoSkyRun.screen() === 'tiles', null, { timeout: 5000 })
  const escBack = await settingsTileNow()
  check(
    escFromTiles.screen === 'settings' &&
      escBack.screen === 'tiles' &&
      escBack.index === SHIPPED_TILES.length - 5 &&
      escBack.item === SHIPPED_TILES[SHIPPED_TILES.length - 5],
    'Esc in the level selection opens the settings, and Esc again returns to the same tile',
    JSON.stringify({ escFromTiles, escBack }),
  )

  // Gamepad: D-pad down reaches SETTINGS, A opens the settings, B returns to the same tile.
  await settingsTilePage.evaluate(() => { window.__pads = [window.__makePad()] })
  const tapPad = async (button) => {
    await settingsTilePage.evaluate((b) => { window.__pads = [window.__makePad([b])] }, button)
    await settingsTilePage.waitForTimeout(100)
    await settingsTilePage.evaluate(() => { window.__pads = [window.__makePad()] })
    await settingsTilePage.waitForTimeout(100)
  }
  await tapPad(13) // D-pad down: SETTINGS
  const padOnSettings = await settingsTileNow()
  await tapPad(0) // A: open settings
  await settingsTilePage.waitForFunction(() => window.__echoSkyRun.screen() === 'settings', null, { timeout: 5000 })
  const padOpened = await settingsTileNow()
  await tapPad(1) // B: back
  await settingsTilePage.waitForFunction(() => window.__echoSkyRun.screen() === 'tiles', null, { timeout: 5000 })
  const padBack = await settingsTileNow()
  check(
    padOnSettings.item === 'SETTINGS' &&
      padOpened.screen === 'settings' &&
      padBack.screen === 'tiles' &&
      padBack.index === SHIPPED_TILES.length - 5 &&
      padBack.item === SHIPPED_TILES[SHIPPED_TILES.length - 5],
    'gamepad: D-pad down reaches SETTINGS, A opens the settings, and B returns to the same tile',
    JSON.stringify({ padOnSettings, padOpened, padBack }),
  )
  await settingsTilePage.evaluate(() => { window.__pads = [] })

  // Mouse: pointing at SETTINGS selects it and a click opens the settings (the settings screen's
  // own rows stay with the keyboard and the gamepad), and leaving returns to the tile selected before.
  const rowPointIn = async (label) =>
    settingsTilePage.evaluate((text) => {
      const api = window.__echoSkyRun
      const canvas = document.querySelector('#game')
      const row = api.menuRows().rows[api.menu().items.indexOf(text)]
      const toX = innerWidth / canvas.width
      const toY = innerHeight / canvas.height
      return { x: (row.x + row.w / 2) * toX, y: (row.y + row.h / 2) * toY }
    }, label)
  const settingsPoint = await rowPointIn('SETTINGS')
  await settingsTilePage.mouse.move(3, 3)
  await settingsTilePage.mouse.move(settingsPoint.x, settingsPoint.y)
  await settingsTilePage.waitForFunction(() => {
    const menu = window.__echoSkyRun.menu()
    return menu.items[menu.index] === 'SETTINGS'
  }, null, { timeout: 5000 })
  const hoverSettings = await settingsTileNow()
  await settingsTilePage.mouse.click(settingsPoint.x, settingsPoint.y)
  await settingsTilePage.waitForFunction(() => window.__echoSkyRun.screen() === 'settings', null, { timeout: 5000 })
  const mouseOpened = await settingsTileNow()
  await settingsTilePage.keyboard.press('Escape')
  await settingsTilePage.waitForFunction(() => window.__echoSkyRun.screen() === 'tiles', null, { timeout: 5000 })
  const mouseBack = await settingsTileNow()
  check(
    hoverSettings.item === 'SETTINGS' &&
      mouseOpened.screen === 'settings' &&
      mouseBack.screen === 'tiles' &&
      mouseBack.index === SHIPPED_TILES.length - 5 &&
      mouseBack.item === SHIPPED_TILES[SHIPPED_TILES.length - 5],
    'mouse: pointing at SETTINGS selects it, a click opens the settings, and leaving returns to the same tile',
    JSON.stringify({ hoverSettings, mouseOpened, mouseBack }),
  )

  // The settings screen's footer line says how the selected row is changed, on a volume row and on
  // every other row — not the volume wording alone.
  await settingsTilePage.keyboard.press('ArrowDown') // from 5-1 down to SETTINGS
  await settingsTilePage.keyboard.press('Space')
  await settingsTilePage.waitForFunction(() => window.__echoSkyRun.screen() === 'settings', null, { timeout: 5000 })
  const hintAt = async (steps) => {
    for (let i = 0; i < steps; i++) await settingsTilePage.keyboard.press('ArrowDown')
    return settingsTileNow()
  }
  const hintMusic = await hintAt(0)
  const hintSpeed = await hintAt(2)
  const hintInvincible = await hintAt(1)
  const hintReset = await hintAt(5)
  const hintControls = await hintAt(1)
  const hintBack = await hintAt(1)
  check(
    hintMusic.item === 'MUSIC' &&
      hintMusic.lines.includes('< >: VOLUME · ESC / B: BACK') &&
      hintSpeed.item === 'SPEED 100%' &&
      hintSpeed.lines.includes('< > / SPACE: CHANGE · ESC/B: BACK') &&
      !hintSpeed.lines.includes('< >: VOLUME · ESC / B: BACK') &&
      hintInvincible.item === 'INVINCIBLE OFF' &&
      hintInvincible.lines.includes('SPACE / A: CHANGE · ESC / B: BACK') &&
      hintReset.item === 'RESET DEFAULTS' &&
      hintReset.lines.includes('SPACE / A: RESET · ESC / B: BACK') &&
      hintControls.item === 'CONTROLS' &&
      hintControls.lines.includes('SPACE / A: OPEN · ESC / B: BACK') &&
      hintBack.item === 'BACK' &&
      hintBack.lines.includes('ESC / B: BACK'),
    'the settings screen says how the selected row is changed, on a volume row and on every other row',
    JSON.stringify({ hintMusic, hintSpeed, hintInvincible, hintReset, hintControls, hintBack }),
  )

  // The BACK row leaves the settings for the level selection with the same tile selected.
  await settingsTilePage.keyboard.press('Space')
  await settingsTilePage.waitForFunction(() => window.__echoSkyRun.screen() === 'tiles', null, { timeout: 5000 })
  const backRowReturn = await settingsTileNow()
  check(
    backRowReturn.screen === 'tiles' &&
      backRowReturn.index === SHIPPED_TILES.length - 5 &&
      backRowReturn.item === SHIPPED_TILES[SHIPPED_TILES.length - 5],
    'the BACK row leaves the settings for the level selection with the same tile selected',
    JSON.stringify(backRowReturn),
  )

  // A setting changed from the level selection holds in the next level and after a reload.
  // From MUSIC: down to INVINCIBLE toggles it on, up to SPEED steps it to 70 %.
  await settingsTilePage.keyboard.press('Escape')
  await settingsTilePage.waitForFunction(() => window.__echoSkyRun.screen() === 'settings', null, { timeout: 5000 })
  for (let i = 0; i < 3; i++) await settingsTilePage.keyboard.press('ArrowDown') // INVINCIBLE
  await settingsTilePage.keyboard.press('Space')
  await settingsTilePage.keyboard.press('ArrowUp') // SPEED
  await settingsTilePage.keyboard.press('ArrowRight')
  const changedInTiles = await settingsTileNow()
  await settingsTilePage.keyboard.press('Escape')
  await settingsTilePage.waitForFunction(() => window.__echoSkyRun.screen() === 'tiles', null, { timeout: 5000 })
  for (let i = 0; i < 4; i++) await settingsTilePage.keyboard.press('ArrowUp') // from 5-1 up to 1-1
  await settingsTilePage.keyboard.press('Space')
  await settingsTilePage.waitForFunction(() => window.__echoSkyRun.screen() === 'level', null, { timeout: 5000 })
  const appliedInLevel = await settingsTilePage.evaluate(() => ({
    level: window.__echoSkyRun.debug().fields.level,
    applied: window.__echoSkyRun.appliedSettings(),
    stored: JSON.parse(localStorage.getItem('echo-sky-run.settings.v1') ?? 'null'),
  }))
  await settingsTilePage.reload({ waitUntil: 'load' })
  await settingsTilePage.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
  await settingsTilePage.waitForFunction(() => window.__echoSkyRun.menuRows().screen === 'tiles', null, { timeout: 10000 })
  await settingsTilePage.keyboard.press('Escape')
  await settingsTilePage.waitForFunction(() => window.__echoSkyRun.screen() === 'settings', null, { timeout: 5000 })
  const reloadedSettings = await settingsTileNow()
  await settingsTilePage.keyboard.press('Escape')
  await settingsTilePage.waitForFunction(() => window.__echoSkyRun.screen() === 'tiles', null, { timeout: 5000 })
  await settingsTilePage.keyboard.press('Space')
  await settingsTilePage.waitForFunction(() => window.__echoSkyRun.screen() === 'level', null, { timeout: 5000 })
  const appliedAfterReload = await settingsTilePage.evaluate(() => ({
    level: window.__echoSkyRun.debug().fields.level,
    applied: window.__echoSkyRun.appliedSettings(),
  }))
  check(
    changedInTiles.items.includes('INVINCIBLE ON') &&
      changedInTiles.items.includes('SPEED 70%') &&
      appliedInLevel.level === FIRST_TILE &&
      appliedInLevel.applied.invincible === true &&
      appliedInLevel.applied.speed === 70 &&
      appliedInLevel.stored?.assists?.invincible === true &&
      appliedInLevel.stored?.speed === 70,
    'a setting changed from the level selection holds in the next level and is written to the settings store',
    JSON.stringify({ changedInTiles, appliedInLevel }),
  )
  check(
    reloadedSettings.items.includes('INVINCIBLE ON') &&
      reloadedSettings.items.includes('SPEED 70%') &&
      appliedAfterReload.level === FIRST_TILE &&
      appliedAfterReload.applied.invincible === true &&
      appliedAfterReload.applied.speed === 70,
    'the setting changed from the level selection is kept after a reload and applied to the next level',
    JSON.stringify({ reloadedSettings, appliedAfterReload }),
  )

  // Settings opened from a level's pause menu return to the pause menu on BACK and on Esc, and keep
  // the level behind them: no tile preview runs there.
  await settingsTilePage.keyboard.press('KeyP')
  await settingsTilePage.waitForFunction(() => window.__echoSkyRun.screen() === 'pause', null, { timeout: 5000 })
  // The invincible assist is on, so SKIP LEVEL leads the pause menu: three rows down to SETTINGS.
  for (let i = 0; i < 3; i++) await settingsTilePage.keyboard.press('ArrowDown')
  await settingsTilePage.keyboard.press('Space')
  await settingsTilePage.waitForFunction(() => window.__echoSkyRun.screen() === 'settings', null, { timeout: 5000 })
  await settingsTilePage.waitForFunction(() => window.__echoSkyRun.previewRun().activeRuns === 0, null, { timeout: 5000 })
  const pauseOriginSettings = await settingsTilePage.evaluate(() => ({
    screen: window.__echoSkyRun.screen(),
    run: window.__echoSkyRun.previewRun(),
  }))
  const pauseGameBand = await backdropBand(settingsTilePage)
  for (let i = 0; i < 10; i++) await settingsTilePage.keyboard.press('ArrowDown') // BACK
  await settingsTileNow()
  await settingsTilePage.keyboard.press('Space')
  await settingsTilePage.waitForFunction(() => window.__echoSkyRun.screen() === 'pause', null, { timeout: 5000 })
  const pauseAfterBackRow = await settingsTileNow()
  for (let i = 0; i < 3; i++) await settingsTilePage.keyboard.press('ArrowDown') // SKIP LEVEL, RESUME, RESTART -> SETTINGS
  await settingsTilePage.keyboard.press('Space')
  await settingsTilePage.waitForFunction(() => window.__echoSkyRun.screen() === 'settings', null, { timeout: 5000 })
  await settingsTilePage.keyboard.press('Escape')
  await settingsTilePage.waitForFunction(() => window.__echoSkyRun.screen() === 'pause', null, { timeout: 5000 })
  const pauseAfterEsc = await settingsTileNow()
  check(
    pauseOriginSettings.screen === 'settings' &&
      pauseOriginSettings.run.activeRuns === 0 &&
      pauseOriginSettings.run.level === null &&
      pauseAfterBackRow.screen === 'pause' &&
      pauseAfterBackRow.items[0] === 'SKIP LEVEL' &&
      pauseAfterEsc.screen === 'pause',
    'settings opened from a level pause menu return to the pause menu on BACK and on Esc, with no tile preview behind them',
    JSON.stringify({ pauseOriginSettings, pauseAfterBackRow, pauseAfterEsc }),
  )
  // Read off the drawn canvas below the panels: the settings opened from the level selection show
  // the last tile's preview backdrop (close to the preview with SETTINGS focused) and not the running
  // 1-1 game drawn behind the pause-origin settings (far from it).
  check(
    bandDistance(settingsFocusBand, settingsBackdropBand) <= 35 && bandDistance(settingsBackdropBand, pauseGameBand) >= 60,
    'the settings opened from the level selection draw the tile preview behind them, not the running game',
    JSON.stringify({
      settingsFocusBand,
      settingsBackdropBand,
      pauseGameBand,
      previewDistance: Math.round(bandDistance(settingsFocusBand, settingsBackdropBand)),
      gameDistance: Math.round(bandDistance(settingsBackdropBand, pauseGameBand)),
    }),
  )
  await settingsTilePage.close()

  // Echo key rebound on the first screen, used in the next level.
  const rebindPage = await browser.newPage({ viewport: { width: 960, height: 540 } })
  await rebindPage.goto(URL, { waitUntil: 'load' })
  await rebindPage.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
  await rebindPage.waitForFunction(() => window.__echoSkyRun.menuRows().screen === 'tiles', null, { timeout: 10000 })
  await rebindPage.evaluate(() => window.__echoSkyRun.hideControls())
  await rebindPage.keyboard.press('Escape')
  await rebindPage.waitForFunction(() => window.__echoSkyRun.screen() === 'settings', null, { timeout: 5000 })
  for (let i = 0; i < 7; i++) await rebindPage.keyboard.press('ArrowDown') // REBIND ECHO
  await rebindPage.keyboard.press('Space')
  await rebindPage.keyboard.press('q')
  await rebindPage.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
  const reboundFromTiles = await rebindPage.evaluate(() => ({
    items: window.__echoSkyRun.menu()?.items ?? [],
    bindings: JSON.parse(localStorage.getItem('echo-sky-run.settings.v1') ?? 'null')?.bindings ?? null,
  }))
  await rebindPage.keyboard.press('Escape')
  await rebindPage.waitForFunction(() => window.__echoSkyRun.screen() === 'tiles', null, { timeout: 5000 })
  await rebindPage.keyboard.press('Space')
  await rebindPage.waitForFunction(() => window.__echoSkyRun.screen() === 'level', null, { timeout: 5000 })
  await rebindPage.waitForTimeout(150)
  await rebindPage.keyboard.down('Space')
  await rebindPage.waitForTimeout(120)
  await rebindPage.keyboard.up('Space')
  await rebindPage.keyboard.press('q')
  await rebindPage.waitForTimeout(120)
  const reboundUsedInLevel = await rebindPage.evaluate(() => ({
    screen: window.__echoSkyRun.screen(),
    echoes: window.__echoSkyRun.state().echoes,
  }))
  check(
    reboundFromTiles.items.includes('REBIND ECHO: Q') &&
      JSON.stringify(reboundFromTiles.bindings?.echo ?? null) === JSON.stringify(['KeyQ']) &&
      reboundUsedInLevel.screen === 'level' &&
      reboundUsedInLevel.echoes > 0,
    'the Echo key rebound from the level selection places an Echo in the next level',
    JSON.stringify({ reboundFromTiles, reboundUsedInLevel }),
  )
  await rebindPage.close()

  // Esc stays a fixed menu key on the level selection and the settings opened from it, even when
  // Pause is rebound away from it; a waiting rebind row keeps its own Escape handling.
  const escPage = await browser.newPage({ viewport: { width: 960, height: 540 } })
  await escPage.goto(URL, { waitUntil: 'load' })
  await escPage.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
  await escPage.waitForFunction(() => window.__echoSkyRun.menuRows().screen === 'tiles', null, { timeout: 10000 })
  await escPage.evaluate(() => window.__echoSkyRun.hideControls())
  await escPage.keyboard.press('Escape')
  await escPage.waitForFunction(() => window.__echoSkyRun.screen() === 'settings', null, { timeout: 5000 })
  for (let i = 0; i < 7; i++) await escPage.keyboard.press('ArrowDown') // REBIND ECHO
  await escPage.keyboard.press('ArrowRight') // REBIND PAUSE
  await escPage.keyboard.press('Space') // ask for a key
  await escPage.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
  const captureWaiting = await escPage.evaluate(() => ({
    screen: window.__echoSkyRun.screen(),
    items: window.__echoSkyRun.menu()?.items ?? [],
  }))
  await escPage.keyboard.press('Escape') // cancels the capture, stays in the settings
  await escPage.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
  const captureCancel = await escPage.evaluate(() => ({
    screen: window.__echoSkyRun.screen(),
    items: window.__echoSkyRun.menu()?.items ?? [],
  }))
  await escPage.keyboard.press('Space') // ask again
  await escPage.keyboard.press('q') // Pause is now Q
  await escPage.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
  const pauseRebound = await escPage.evaluate(() => ({
    items: window.__echoSkyRun.menu()?.items ?? [],
    pause: JSON.parse(localStorage.getItem('echo-sky-run.settings.v1') ?? 'null')?.bindings?.pause ?? null,
  }))
  await escPage.keyboard.press('Escape') // fixed menu key: settings -> tiles
  await escPage.waitForFunction(() => window.__echoSkyRun.screen() === 'tiles', null, { timeout: 5000 })
  const escBackWithPauseRebound = await escPage.evaluate(() => ({
    screen: window.__echoSkyRun.screen(),
    item: window.__echoSkyRun.menu()?.items?.[window.__echoSkyRun.menu().index] ?? null,
  }))
  await escPage.keyboard.press('Escape') // fixed menu key: tiles -> settings
  await escPage.waitForFunction(() => window.__echoSkyRun.screen() === 'settings', null, { timeout: 5000 })
  const escOpenWithPauseRebound = await escPage.evaluate(() => window.__echoSkyRun.screen())
  for (let i = 0; i < 10; i++) await escPage.keyboard.press('ArrowDown') // BACK
  await escPage.keyboard.press('Space')
  await escPage.waitForFunction(() => window.__echoSkyRun.screen() === 'tiles', null, { timeout: 5000 })
  const backWithPauseRebound = await escPage.evaluate(() => window.__echoSkyRun.screen())
  // The rebound Pause key still pauses the level; Esc in the level does not.
  await escPage.keyboard.press('Space') // 1-1
  await escPage.waitForFunction(() => window.__echoSkyRun.screen() === 'level', null, { timeout: 5000 })
  await escPage.keyboard.press('Escape')
  await escPage.waitForTimeout(150)
  const levelAfterEsc = await escPage.evaluate(() => window.__echoSkyRun.screen())
  await escPage.keyboard.press('q')
  await escPage.waitForFunction(() => window.__echoSkyRun.screen() === 'pause', null, { timeout: 5000 })
  const levelAfterPauseKey = await escPage.evaluate(() => window.__echoSkyRun.screen())
  check(
    captureWaiting.screen === 'settings' &&
      captureWaiting.items.includes('PRESS A KEY') &&
      captureCancel.screen === 'settings' &&
      captureCancel.items.includes('REBIND PAUSE: ESC') &&
      !captureCancel.items.includes('PRESS A KEY') &&
      pauseRebound.items.includes('REBIND PAUSE: Q') &&
      !pauseRebound.items.includes('PRESS A KEY') &&
      JSON.stringify(pauseRebound.pause ?? null) === JSON.stringify(['KeyQ']) &&
      escBackWithPauseRebound.screen === 'tiles' &&
      escBackWithPauseRebound.item === FIRST_TILE &&
      escOpenWithPauseRebound === 'settings' &&
      backWithPauseRebound === 'tiles' &&
      levelAfterEsc === 'level' &&
      levelAfterPauseKey === 'pause',
    'Esc opens and leaves the settings with Pause rebound to another key, a waiting rebind row still cancels on Esc, and the rebound Pause key pauses the level',
    JSON.stringify({ captureWaiting, captureCancel, pauseRebound, escBackWithPauseRebound, escOpenWithPauseRebound, backWithPauseRebound, levelAfterEsc, levelAfterPauseKey }),
  )
  await escPage.close()

  // Reload while the settings are open: the page boots back to the level selection with SETTINGS
  // still visible, and opens them again.
  const reloadOpenPage = await browser.newPage({ viewport: { width: 960, height: 540 } })
  await reloadOpenPage.goto(URL, { waitUntil: 'load' })
  await reloadOpenPage.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
  await reloadOpenPage.waitForFunction(() => window.__echoSkyRun.menuRows().screen === 'tiles', null, { timeout: 10000 })
  await reloadOpenPage.evaluate(() => window.__echoSkyRun.hideControls())
  await reloadOpenPage.keyboard.press('Escape')
  await reloadOpenPage.waitForFunction(() => window.__echoSkyRun.screen() === 'settings', null, { timeout: 5000 })
  await reloadOpenPage.reload({ waitUntil: 'load' })
  await reloadOpenPage.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
  await reloadOpenPage.waitForFunction(() => window.__echoSkyRun.menuRows().screen === 'tiles', null, { timeout: 10000 })
  await reloadOpenPage.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
  const afterOpenReload = await reloadOpenPage.evaluate(() => {
    const menu = window.__echoSkyRun.menu()
    return {
      screen: window.__echoSkyRun.screen(),
      index: menu.index,
      item: menu.items[menu.index],
      items: menu.items,
      lines: window.__echoSkyRun.overlayLines(),
    }
  })
  await reloadOpenPage.keyboard.press('Escape')
  await reloadOpenPage.waitForFunction(() => window.__echoSkyRun.screen() === 'settings', null, { timeout: 5000 })
  const settingsAfterReload = await reloadOpenPage.evaluate(() => window.__echoSkyRun.screen())
  check(
    afterOpenReload.screen === 'tiles' &&
      afterOpenReload.item === FIRST_TILE &&
      afterOpenReload.items.at(-1) === 'SETTINGS' &&
      afterOpenReload.lines.includes('SETTINGS') &&
      settingsAfterReload === 'settings',
    'a reload while the settings are open boots back to the level selection with SETTINGS visible and opens them again',
    JSON.stringify({ afterOpenReload, settingsAfterReload }),
  )
  await reloadOpenPage.close()

  // A 1-S that appears while the settings are open moves the tiles behind it: the return lands on
  // the same level, resolved by its id rather than its index (index 5 would now be 1-S, not 2-1).
  const saveShiftPage = await browser.newPage({ viewport: { width: 960, height: 540 } })
  await saveShiftPage.addInitScript(() =>
    localStorage.setItem('echo-sky-run.v1', JSON.stringify({ unlockedLevels: ['1-1', '1-2', '1-3', '1-4', '1-B', '2-1'] })),
  )
  await saveShiftPage.goto(URL, { waitUntil: 'load' })
  await saveShiftPage.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
  await saveShiftPage.waitForFunction(() => window.__echoSkyRun.menuRows().screen === 'tiles', null, { timeout: 10000 })
  await saveShiftPage.evaluate(() => window.__echoSkyRun.hideControls())
  // Clear 1-1 through the seam so this visit has made a change the store must keep in step with.
  const saveShiftCleared = await saveShiftPage.evaluate(() => {
    const game = window.__echoSkyRun
    game.openScreen('level')
    game.reset()
    const inputs = game.routeInputs()
    for (let i = 0; i < inputs.length; i++) {
      const next = game.step(inputs[i])
      if (next.goalReached) return true
      if (next.deaths > 0) return false
    }
    return false
  })
  await storedSaveWhen(saveShiftPage, (save, key) => typeof save.bestTimes?.[key] === 'number', timesKey('1-1'))
  await saveShiftPage.evaluate(() => window.__echoSkyRun.openScreen('tiles'))
  await saveShiftPage.waitForFunction(() => window.__echoSkyRun.menuRows().screen === 'tiles', null, { timeout: 10000 })
  for (let i = 0; i < 5; i++) await saveShiftPage.keyboard.press('ArrowRight') // 1-1 -> 2-1
  await saveShiftPage.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
  const beforeShift = await saveShiftPage.evaluate(() => {
    const m = window.__echoSkyRun.menu()
    return { item: m.items[m.index], index: m.index, items: m.items }
  })
  await saveShiftPage.keyboard.press('Escape')
  await saveShiftPage.waitForFunction(() => window.__echoSkyRun.screen() === 'settings', null, { timeout: 5000 })
  await saveShiftPage.evaluate(() => {
    const save = JSON.parse(localStorage.getItem('echo-sky-run.v1') ?? '{}')
    save.unlockedLevels = [...(save.unlockedLevels ?? []), '1-S']
    const raw = JSON.stringify(save)
    localStorage.setItem('echo-sky-run.v1', raw)
    window.dispatchEvent(new StorageEvent('storage', { key: 'echo-sky-run.v1', newValue: raw }))
  })
  await saveShiftPage.waitForTimeout(250)
  await saveShiftPage.keyboard.press('Escape')
  await saveShiftPage.waitForFunction(() => window.__echoSkyRun.screen() === 'tiles', null, { timeout: 5000 })
  await saveShiftPage.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
  const afterShift = await saveShiftPage.evaluate(() => {
    const m = window.__echoSkyRun.menu()
    return { item: m.items[m.index], index: m.index, items: m.items }
  })
  check(
    saveShiftCleared &&
      beforeShift.item === '2-1' &&
      beforeShift.index === 5 &&
      afterShift.items.includes('1-S') &&
      afterShift.item === '2-1' &&
      afterShift.index === 6,
    'a 1-S that appears while the settings are open shifts the tiles behind it, and leaving the settings lands on the same level',
    JSON.stringify({ beforeShift, afterShift }),
  )
  await saveShiftPage.close()

  // The tile view's selection is an identity, not an index: when the catalogue grows or shrinks under
  // a storage event (another tab unlocks or loses 1-S), SETTINGS stays SETTINGS and a selected tile
  // stays the same level; a selected level that is gone falls back to the usual default.
  const catalogueShiftPage = await browser.newPage({ viewport: { width: 960, height: 540 } })
  await catalogueShiftPage.addInitScript(() =>
    localStorage.setItem(
      'echo-sky-run.v1',
      JSON.stringify({ unlockedLevels: ['1-1', '1-2', '1-3', '1-4', '1-B', '2-1', '2-2', '2-3', '2-4', '2-B', '3-1'] }),
    ),
  )
  await catalogueShiftPage.goto(URL, { waitUntil: 'load' })
  await catalogueShiftPage.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
  await catalogueShiftPage.waitForFunction(() => window.__echoSkyRun.menuRows().screen === 'tiles', null, { timeout: 10000 })
  await catalogueShiftPage.evaluate(() => window.__echoSkyRun.hideControls())
  // Clear 1-1 through the seam so this visit has a change the store must keep in step with.
  const catalogueShiftCleared = await catalogueShiftPage.evaluate(() => {
    const game = window.__echoSkyRun
    game.openScreen('level')
    game.reset()
    const inputs = game.routeInputs()
    for (let i = 0; i < inputs.length; i++) {
      const next = game.step(inputs[i])
      if (next.goalReached) return true
      if (next.deaths > 0) return false
    }
    return false
  })
  await storedSaveWhen(catalogueShiftPage, (save, key) => typeof save.bestTimes?.[key] === 'number', timesKey('1-1'))
  await catalogueShiftPage.evaluate(() => window.__echoSkyRun.openScreen('tiles'))
  await catalogueShiftPage.waitForFunction(() => window.__echoSkyRun.menuRows().screen === 'tiles', null, { timeout: 10000 })
  const shiftMenuNow = async () => {
    await catalogueShiftPage.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
    return catalogueShiftPage.evaluate(() => {
      const m = window.__echoSkyRun.menu()
      return { item: m.items[m.index], index: m.index, items: m.items }
    })
  }
  const shiftSave = async (source) => {
    await catalogueShiftPage.evaluate((body) => {
      const save = JSON.parse(localStorage.getItem('echo-sky-run.v1') ?? '{}')
      new Function('save', body)(save)
      const raw = JSON.stringify(save)
      localStorage.setItem('echo-sky-run.v1', raw)
      window.dispatchEvent(new StorageEvent('storage', { key: 'echo-sky-run.v1', newValue: raw }))
    }, source)
  }
  const addOneS = 'save.unlockedLevels = [...save.unlockedLevels, "1-S"]'
  const dropOneS = 'save.unlockedLevels = save.unlockedLevels.filter((id) => id !== "1-S")'
  // 2-1 selected; 1-S appears before it: 2-1 keeps its level, one index right.
  await catalogueShiftPage.keyboard.press('ArrowDown')
  const shiftTileBeforeGrow = await shiftMenuNow()
  await shiftSave(addOneS)
  await catalogueShiftPage.waitForFunction(() => {
    const m = window.__echoSkyRun.menu()
    return m.items.includes('1-S') && m.items[m.index] === '2-1'
  }, null, { timeout: 5000 })
  const shiftTileAfterGrow = await shiftMenuNow()
  // Down through the set rows to SETTINGS; 1-S removed: SETTINGS stays SETTINGS, one index left.
  for (let i = 0; i < 4; i++) await catalogueShiftPage.keyboard.press('ArrowDown')
  const shiftSettingsBeforeShrink = await shiftMenuNow()
  await shiftSave(dropOneS)
  await catalogueShiftPage.waitForFunction(() => {
    const m = window.__echoSkyRun.menu()
    return !m.items.includes('1-S') && m.items[m.index] === 'SETTINGS'
  }, null, { timeout: 5000 })
  const shiftSettingsAfterShrink = await shiftMenuNow()
  // 1-S back, then up to 2-1; 1-S removed again: the selected 2-1 keeps its level, one index left.
  await shiftSave(addOneS)
  await catalogueShiftPage.waitForFunction(() => {
    const m = window.__echoSkyRun.menu()
    return m.items.includes('1-S') && m.items[m.index] === 'SETTINGS'
  }, null, { timeout: 5000 })
  for (let i = 0; i < 4; i++) await catalogueShiftPage.keyboard.press('ArrowUp')
  const shiftTileBeforeShrink = await shiftMenuNow()
  await shiftSave(dropOneS)
  await catalogueShiftPage.waitForFunction(() => {
    const m = window.__echoSkyRun.menu()
    return !m.items.includes('1-S') && m.items[m.index] === '2-1'
  }, null, { timeout: 5000 })
  const shiftTileAfterShrink = await shiftMenuNow()
  // 1-S back, select 1-S, remove it: the level is gone, the selection falls back to the default (the newest open level, 3-1).
  await shiftSave(addOneS)
  await catalogueShiftPage.waitForFunction(() => {
    const m = window.__echoSkyRun.menu()
    return m.items.includes('1-S') && m.items[m.index] === '2-1'
  }, null, { timeout: 5000 })
  await catalogueShiftPage.keyboard.press('ArrowLeft')
  const shiftGoneBefore = await shiftMenuNow()
  await shiftSave(dropOneS)
  await catalogueShiftPage.waitForFunction(() => {
    const m = window.__echoSkyRun.menu()
    return !m.items.includes('1-S') && m.items[m.index] === '3-1'
  }, null, { timeout: 5000 })
  const shiftGoneAfter = await shiftMenuNow()
  check(
    catalogueShiftCleared &&
      shiftTileBeforeGrow.item === '2-1' &&
      shiftTileBeforeGrow.index === 5 &&
      shiftTileAfterGrow.item === '2-1' &&
      shiftTileAfterGrow.index === 6 &&
      shiftSettingsBeforeShrink.item === 'SETTINGS' &&
      shiftSettingsBeforeShrink.index === 26 &&
      shiftSettingsAfterShrink.item === 'SETTINGS' &&
      shiftSettingsAfterShrink.index === 25 &&
      shiftTileBeforeShrink.item === '2-1' &&
      shiftTileBeforeShrink.index === 6 &&
      shiftTileAfterShrink.item === '2-1' &&
      shiftTileAfterShrink.index === 5 &&
      shiftGoneBefore.item === '1-S' &&
      shiftGoneBefore.index === 5 &&
      shiftGoneAfter.item === '3-1' &&
      shiftGoneAfter.index === 10,
    'the tile view keeps SETTINGS and a selected level by identity when the catalogue grows or shrinks, and falls back to the default when the level is gone',
    JSON.stringify({
      shiftTileBeforeGrow,
      shiftTileAfterGrow,
      shiftSettingsBeforeShrink,
      shiftSettingsAfterShrink,
      shiftTileBeforeShrink,
      shiftTileAfterShrink,
      shiftGoneBefore,
      shiftGoneAfter,
    }),
  )
  await catalogueShiftPage.close()

  }

  if (inPart(4)) {
  // Part 4 is the short work that runs long: the six-row tile view (it opens its own pages), the preview checks
  // below, the per-level music tracks (each a fresh page playing for a second of real time, about 3.5 minutes)
  // and level 5-1's own route. The six rows, the music tracks and 5-1's route moved here from part 1 and part 2,
  // which ran past CI's 15-minute job limit; each opens its own page and starts from its own state, so nothing
  // they need is left in the part before.
  // ---- six rows: the tile view scrolls, follows the selection, and the wheel moves it ----------
  // `?tileRows=6` adds a test-only row below the shipped catalogue (never named BONUS WORLD, so it
  // cannot collide with the real bonus row the unlock adds), each tile starting a real level. The
  // shipped list is checked above without the parameter.
  const sixPage = await browser.newPage({ viewport: { width: 960, height: 540 } })
  await sixPage.goto(`${URL}?tileRows=6`, { waitUntil: 'load' })
  await sixPage.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
  await sixPage.waitForFunction(() => window.__echoSkyRun.menuRows().screen === 'tiles', null, { timeout: 10000 })
  const sixAtTop = await sixPage.evaluate(() => {
    const api = window.__echoSkyRun
    return {
      items: api.menu().items,
      scroll: api.tileScroll(),
      tiles: api.tileBoxes().length,
      lines: api.overlayLines().filter((l) => l === '▲' || l === '▼'),
    }
  })
  check(
    sixAtTop.items.length === SHIPPED_TILES.length + TEST_TILE_COUNT + 1 &&
      sixAtTop.items.at(-1) === SETTINGS_LABEL &&
      sixAtTop.items.includes('5-1') &&
      sixAtTop.items.includes('B-2') &&
      sixAtTop.scroll.rows === SIX_ROWS &&
      sixAtTop.scroll.offset === 0 &&
      sixAtTop.scroll.max > 0 &&
      sixAtTop.scroll.selectedVisible &&
      sixAtTop.lines.join() === '▼' &&
      sixAtTop.tiles < sixAtTop.items.length,
    'six rows: the tile view opens at the top with the selected level in view, a sign below, and only in-view tiles drawn',
    JSON.stringify(sixAtTop),
  )
  const sixTopSigns = await signReport(sixPage)
  check(
    sixTopSigns.up === 0 && sixTopSigns.down === true && signsClear(sixTopSigns),
    'the scroll sign at the top of six rows is a larger echo-blue triangle, clear of the title, hint and tiles',
    JSON.stringify(sixTopSigns),
  )
  const sixFrame = await measureFrames(sixPage)
  check(
    holdsLimit(sixFrame.work, MENU_FRAME_LIMIT),
    "six rows: a tile-view frame's own work still holds the 16.8 ms 60 Hz budget",
    describeFrames(sixFrame),
  )

  // Keyboard to the last row and back: the list follows the selection and the last tile is fully
  // on screen, then returning to the first row scrolls back to the top.
  for (let i = 0; i < SIX_ROWS - 1; i++) await sixPage.keyboard.press('ArrowDown')
  await sixPage.keyboard.press('ArrowRight')
  await sixPage.waitForFunction(
    ([last]) => {
      const api = window.__echoSkyRun
      return (
        api.menu().index === last &&
        api.overlayLines().filter((l) => l === '▲' || l === '▼').join() === '▲' &&
        api.menuRows().rows[last]?.h === 26 &&
        api.menuRows().rows[0]?.h === 0
      )
    },
    [SHIPPED_TILES.length + TEST_TILE_COUNT - 1],
    { timeout: 5000 },
  )
  const sixAtEnd = await sixPage.evaluate(() => {
    const api = window.__echoSkyRun
    const row = api.menuRows().rows[api.menu().index]
    return {
      scroll: api.tileScroll(),
      item: api.menu().items[api.menu().index],
      row,
      lines: api.overlayLines().filter((l) => l === '▲' || l === '▼'),
      run: api.previewRun(),
    }
  })
  const sixEndSigns = await signReport(sixPage)
  check(
    sixAtEnd.scroll.selectedRow === SIX_ROWS - 1 &&
      sixAtEnd.scroll.offset === sixAtEnd.scroll.max &&
      sixAtEnd.scroll.selectedVisible &&
      sixAtEnd.row.h === 26 &&
      sixAtEnd.lines.join() === '▲' &&
      sixEndSigns.up === 2 &&
      sixEndSigns.down === false &&
      signsClear(sixEndSigns) &&
      sixAtEnd.run.activeRuns === 1 &&
      sixAtEnd.run.level === '1-1',
    'keyboard: the last of six rows scrolls fully into view, with a clear sign above and its live preview playing',
    JSON.stringify({ sixAtEnd, sixEndSigns }),
  )
  for (let i = 0; i < SIX_ROWS - 1; i++) await sixPage.keyboard.press('ArrowUp')
  // World 5's row has one level so far, so the way up already ends in the first column.
  await sixPage.waitForFunction(() => window.__echoSkyRun.tileScroll().selectedRow === 0, null, { timeout: 5000 })
  if ((await sixPage.evaluate(() => window.__echoSkyRun.menu().index)) !== 0) await sixPage.keyboard.press('ArrowLeft')
  await sixPage.waitForFunction(
    ([last]) => {
      const api = window.__echoSkyRun
      return (
        api.menu().index === 0 &&
        api.overlayLines().filter((l) => l === '▲' || l === '▼').join() === '▼' &&
        api.menuRows().rows[0]?.h === 26 &&
        api.menuRows().rows[last]?.h === 0
      )
    },
    [SHIPPED_TILES.length + TEST_TILE_COUNT - 1],
    { timeout: 5000 },
  )
  const sixBackAtTop = await sixPage.evaluate(() => ({
    scroll: window.__echoSkyRun.tileScroll(),
    lines: window.__echoSkyRun.overlayLines().filter((l) => l === '▲' || l === '▼'),
  }))
  const sixBackSigns = await signReport(sixPage)
  check(
    sixBackAtTop.scroll.offset === 0 &&
      sixBackAtTop.scroll.selectedVisible &&
      sixBackAtTop.lines.join() === '▼' &&
      signsClear(sixBackSigns),
    'keyboard: moving back to the first of six rows scrolls back to the top',
    JSON.stringify({ sixBackAtTop, sixBackSigns }),
  )
  for (let i = 0; i < SIX_ROWS - 1; i++) await sixPage.keyboard.press('ArrowDown')
  await sixPage.keyboard.press('ArrowRight')
  await sixPage.keyboard.press('Space')
  await sixPage.waitForFunction(() => window.__echoSkyRun.screen() === 'level', null, { timeout: 5000 })
  check(
    (await sixPage.evaluate(() => window.__echoSkyRun.debug().fields.level)) === FIRST_TILE,
    'keyboard: Space starts the level from the last of six rows',
  )
  await sixPage.close()

  // The wheel scrolls the list to the end; a click on the last row starts its level, hovering
  // selects the tile under the mouse while scrolled, and a tile scrolled out of view is never hit.
  // The selected row scrolled out of view stops playing its live preview, and the frozen last frame
  // keeps Pip in the same band. Wheel events are judged by defaultPrevented, not by scrollY.
  const wheelPage = await browser.newPage({ viewport: { width: 960, height: 540 } })
  await wheelPage.goto(`${URL}?tileRows=6`, { waitUntil: 'load' })
  await wheelPage.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
  await wheelPage.waitForFunction(() => window.__echoSkyRun.menuRows().screen === 'tiles', null, { timeout: 10000 })
  await watchWheel(wheelPage)
  await wheelPage.mouse.move(480, 270)
  // One ordinary notch: the delta is converted to picture pixels (100 * 224 / 540 ≈ 41.48), the
  // fraction is kept for trackpads, and what is drawn is rounded so the signs and rims stay crisp.
  await wheelPage.mouse.wheel(0, 100)
  await wheelPage.waitForTimeout(150)
  const wheelMiddle = await wheelPage.evaluate(() => ({
    scroll: window.__echoSkyRun.tileScroll(),
    lines: window.__echoSkyRun.overlayLines().filter((l) => l === '▲' || l === '▼'),
    prevented: window.__wheelLog.at(-1)?.prevented,
  }))
  const wheelMiddleSigns = await signReport(wheelPage)
  check(
    wheelMiddle.scroll.offset > 41 &&
      wheelMiddle.scroll.offset < 42 &&
      wheelMiddle.lines.join() === '▲,▼' &&
      wheelMiddle.prevented === true &&
      wheelMiddleSigns.up === 2 &&
      wheelMiddleSigns.down === true &&
      signsClear(wheelMiddleSigns),
    'one wheel notch moves by picture pixels, keeps its fraction, and draws crisp echo-blue signs at a middle position',
    JSON.stringify({ wheelMiddle, wheelMiddleSigns }),
  )
  await wheelPage.mouse.wheel(0, 2000)
  await wheelPage.waitForTimeout(150)
  const wheelAtEnd = await wheelPage.evaluate(() => {
    const api = window.__echoSkyRun
    return {
      scroll: api.tileScroll(),
      index: api.menu().index,
      run: api.previewRun(),
      lines: api.overlayLines().filter((l) => l === '▲' || l === '▼'),
      prevented: window.__wheelLog.at(-1)?.prevented,
    }
  })
  const wheelSigns = await signReport(wheelPage)
  check(
    wheelAtEnd.scroll.offset === wheelAtEnd.scroll.max &&
      wheelAtEnd.index === 0 &&
      !wheelAtEnd.scroll.selectedVisible &&
      wheelAtEnd.run.activeRuns === 0 &&
      wheelAtEnd.lines.join() === '▲' &&
      wheelAtEnd.prevented === true &&
      wheelSigns.up === 2 &&
      wheelSigns.down === false &&
      signsClear(wheelSigns),
    'the wheel scrolls six rows to the end without moving the selection, keeps the page from scrolling, and the off-screen tile stops playing',
    JSON.stringify({ wheelAtEnd, wheelSigns }),
  )
  const wheelRowPoint = async (index) =>
    wheelPage.evaluate((i) => {
      const api = window.__echoSkyRun
      const canvas = document.querySelector('#game')
      const row = api.menuRows().rows[i]
      const sx = innerWidth / canvas.width
      const sy = innerHeight / canvas.height
      return { x: (row.x + row.w / 2) * sx, y: (row.y + row.h / 2) * sy, row }
    }, index)
  const lastRow = await wheelRowPoint(SHIPPED_TILES.length + TEST_TILE_COUNT - 1)
  await wheelPage.mouse.move(lastRow.x, lastRow.y)
  await wheelPage.waitForTimeout(150)
  const wheelHover = await wheelPage.evaluate(() => ({
    index: window.__echoSkyRun.menu().index,
    item: window.__echoSkyRun.menu().items[window.__echoSkyRun.menu().index],
    scroll: window.__echoSkyRun.tileScroll(),
    row: window.__echoSkyRun.menuRows().rows[window.__echoSkyRun.menu().index],
  }))
  check(
    wheelHover.index === SHIPPED_TILES.length + TEST_TILE_COUNT - 1 &&
      wheelHover.item === 'B-2' &&
      wheelHover.scroll.selectedVisible &&
      wheelHover.row.h === 26,
    'hovering the last tile while scrolled selects the tile drawn there and keeps it in view',
    JSON.stringify(wheelHover),
  )
  const hiddenRow = await wheelRowPoint(0)
  await wheelPage.mouse.move(hiddenRow.x, hiddenRow.row.y + 1)
  await wheelPage.waitForTimeout(150)
  const hoverHidden = await wheelPage.evaluate(() => window.__echoSkyRun.menu().index)
  check(
    hoverHidden === SHIPPED_TILES.length + TEST_TILE_COUNT - 1 && hiddenRow.row.h === 0,
    'a tile scrolled out of view has no hit area and never takes the selection',
    JSON.stringify({ hoverHidden, hiddenRow }),
  )
  await wheelPage.mouse.move(lastRow.x, lastRow.y)
  await wheelPage.mouse.click(lastRow.x, lastRow.y)
  await wheelPage.waitForFunction(() => window.__echoSkyRun.screen() === 'level', null, { timeout: 5000 })
  const wheelClick = await wheelPage.evaluate(() => ({
    level: window.__echoSkyRun.debug().fields.level,
    offset: window.__echoSkyRun.tileScroll().offset,
  }))
  await wheelPage.mouse.wheel(0, 500)
  await wheelPage.waitForTimeout(100)
  const wheelOutside = await wheelPage.evaluate(() => ({
    screen: window.__echoSkyRun.screen(),
    offset: window.__echoSkyRun.tileScroll().offset,
    prevented: window.__wheelLog.at(-1)?.prevented,
  }))
  check(
    wheelClick.level === FIRST_TILE && wheelOutside.prevented === false,
    'clicking the last tile while scrolled starts its level, and the wheel outside the menu is left to the browser',
    JSON.stringify({ wheelClick, wheelOutside }),
  )
  check(
    wheelOutside.screen === 'level' && wheelOutside.offset === wheelClick.offset,
    'the wheel does nothing outside the tile view',
    JSON.stringify(wheelOutside),
  )
  await wheelPage.close()

  // Space while the selected tile is out of view brings it back into view and starts nothing; the
  // next Space starts it.
  const spacePage = await browser.newPage({ viewport: { width: 960, height: 540 } })
  await spacePage.goto(`${URL}?tileRows=6`, { waitUntil: 'load' })
  await spacePage.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
  await spacePage.waitForFunction(() => window.__echoSkyRun.menuRows().screen === 'tiles', null, { timeout: 10000 })
  await spacePage.mouse.move(480, 270)
  await spacePage.mouse.wheel(0, 2000)
  await spacePage.waitForTimeout(150)
  const spaceBefore = await spacePage.evaluate(() => window.__echoSkyRun.tileScroll())
  await spacePage.keyboard.press('Space')
  await spacePage.waitForFunction(() => window.__echoSkyRun.tileScroll().offset === 0, null, { timeout: 5000 })
  const spaceAfter = await spacePage.evaluate(() => ({
    screen: window.__echoSkyRun.screen(),
    index: window.__echoSkyRun.menu().index,
    scroll: window.__echoSkyRun.tileScroll(),
  }))
  await spacePage.keyboard.press('Space')
  await spacePage.waitForFunction(() => window.__echoSkyRun.screen() === 'level', null, { timeout: 5000 })
  const spaceStarted = await spacePage.evaluate(() => window.__echoSkyRun.debug().fields.level)
  check(
    !spaceBefore.selectedVisible &&
      spaceAfter.screen === 'tiles' &&
      spaceAfter.index === 0 &&
      spaceAfter.scroll.selectedVisible &&
      spaceAfter.scroll.offset === 0 &&
      spaceStarted === FIRST_TILE,
    'Space with the selected tile out of view brings it back and starts nothing; the next Space starts it',
    JSON.stringify({ spaceBefore, spaceAfter, spaceStarted }),
  )
  await spacePage.close()

  // The same for a selected tile that is still locked: Space brings it back into view and starts nothing.
  const lockedTilePage = await browser.newPage({ viewport: { width: 960, height: 540 } })
  await lockedTilePage.goto(`${URL}?tileRows=6`, { waitUntil: 'load' })
  await lockedTilePage.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
  await lockedTilePage.waitForFunction(() => window.__echoSkyRun.menuRows().screen === 'tiles', null, { timeout: 10000 })
  await lockedTilePage.keyboard.press('ArrowRight')
  await lockedTilePage.waitForFunction(() => window.__echoSkyRun.menu().index === 1, null, { timeout: 5000 })
  await lockedTilePage.mouse.move(480, 500)
  await lockedTilePage.mouse.wheel(0, 2000)
  await lockedTilePage.waitForFunction(() => !window.__echoSkyRun.tileScroll().selectedVisible, null, { timeout: 5000 })
  await lockedTilePage.keyboard.press('Space')
  await lockedTilePage.waitForTimeout(300)
  await lockedTilePage.keyboard.press('Space')
  await lockedTilePage.waitForTimeout(300)
  const lockedTileAfter = await lockedTilePage.evaluate(() => ({
    screen: window.__echoSkyRun.screen(),
    index: window.__echoSkyRun.menu().index,
    scroll: window.__echoSkyRun.tileScroll(),
  }))
  check(
    lockedTileAfter.screen === 'tiles' && lockedTileAfter.index === 1 && lockedTileAfter.scroll.selectedVisible,
    'Space with a locked tile out of view brings it back and never starts it',
    JSON.stringify(lockedTileAfter),
  )
  await lockedTilePage.close()

  // Pointing at a half-visible tile selects it without moving the list, so a click starts exactly
  // the tile under the mouse; the hidden part of a clipped tile is not a hit area.
  const halfPage = await browser.newPage({ viewport: { width: 960, height: 540 } })
  await halfPage.addInitScript(
    (levels) => localStorage.setItem('echo-sky-run.v1', JSON.stringify({ unlockedLevels: levels })),
    [SHIPPED_TILES[0], SHIPPED_TILES[1], SHIPPED_TILES[2]],
  )
  await halfPage.goto(URL, { waitUntil: 'load' })
  await halfPage.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
  await halfPage.waitForFunction(() => window.__echoSkyRun.menuRows().screen === 'tiles', null, { timeout: 10000 })
  await halfPage.mouse.move(480, 270)
  await halfPage.mouse.wheel(0, 80)
  await halfPage.waitForTimeout(150)
  const halfState = await halfPage.evaluate(() => {
    const api = window.__echoSkyRun
    const canvas = document.querySelector('#game')
    const sx = innerWidth / canvas.width
    const sy = innerHeight / canvas.height
    const row = api.menuRows().rows[1]
    const other = api.menuRows().rows[0]
    return {
      scroll: api.tileScroll(),
      index: api.menu().index,
      row,
      point: { x: (row.x + row.w / 2) * sx, y: (row.y + row.h / 2) * sy },
      hiddenOfOther: { x: (other.x + other.w / 2) * sx, y: (other.y - 3) * sy },
    }
  })
  await halfPage.mouse.click(halfState.hiddenOfOther.x, halfState.hiddenOfOther.y)
  await halfPage.waitForTimeout(120)
  const halfHiddenClick = await halfPage.evaluate(() => ({ screen: window.__echoSkyRun.screen(), index: window.__echoSkyRun.menu().index }))
  await halfPage.mouse.move(halfState.point.x, halfState.point.y)
  await halfPage.waitForTimeout(120)
  const halfHover = await halfPage.evaluate(() => ({
    index: window.__echoSkyRun.menu().index,
    offset: window.__echoSkyRun.tileScroll().offset,
  }))
  await halfPage.mouse.click(halfState.point.x, halfState.point.y)
  await halfPage.waitForFunction(
    ([expected]) => window.__echoSkyRun.screen() === 'level' && window.__echoSkyRun.debug().fields.level === expected,
    [SHIPPED_TILES[1]],
    { timeout: 5000 },
  )
  const halfStarted = await halfPage.evaluate(() => window.__echoSkyRun.debug().fields.level)
  check(
    halfState.row.h > 0 &&
      halfState.row.h < 26 &&
      halfHiddenClick.screen === 'tiles' &&
      halfHiddenClick.index === 2 &&
      halfHover.index === 1 &&
      Math.abs(halfHover.offset - halfState.scroll.offset) < 0.01 &&
      halfStarted === SHIPPED_TILES[1],
    'a half-visible tile keeps the list still under the mouse and starts the tile under it; its hidden part is not clickable',
    JSON.stringify({ halfState, halfHiddenClick, halfHover, halfStarted }),
  )
  await halfPage.close()

  // Four rows now show three at once and scroll to the fourth; the wheel moves them without
  // scrolling the page, and a sign marks the row below.
  const fourPage = await browser.newPage({ viewport: { width: 960, height: 540 } })
  await fourPage.goto(URL, { waitUntil: 'load' })
  await fourPage.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
  await fourPage.waitForFunction(() => window.__echoSkyRun.menuRows().screen === 'tiles', null, { timeout: 10000 })
  await watchWheel(fourPage)
  const fourAtTop = await fourPage.evaluate(() => ({
    scroll: window.__echoSkyRun.tileScroll(),
    tiles: window.__echoSkyRun.tileBoxes().length,
    items: window.__echoSkyRun.menu().items.length,
    lines: window.__echoSkyRun.overlayLines().filter((l) => l === '▲' || l === '▼'),
  }))
  // The wheel behind the open controls card does nothing.
  await fourPage.keyboard.press('KeyH')
  await fourPage.waitForFunction(() => window.__echoSkyRun.controls().visible, null, { timeout: 5000 })
  await fourPage.mouse.move(480, 270)
  await fourPage.mouse.wheel(0, 500)
  await fourPage.waitForTimeout(120)
  const behindCard = await fourPage.evaluate(() => ({
    offset: window.__echoSkyRun.tileScroll().offset,
    prevented: window.__wheelLog.at(-1)?.prevented,
  }))
  await fourPage.evaluate(() => window.__echoSkyRun.hideControls())
  check(
    behindCard.offset === 0 && behindCard.prevented === false,
    'the wheel does nothing behind the open controls card',
    JSON.stringify(behindCard),
  )
  // One notch: the last row is already fully in view though the offset is below the pitch limit, so
  // the lower sign goes off.
  await fourPage.mouse.move(480, 270)
  await fourPage.mouse.wheel(0, FOUR_NOTCH_DELTA)
  await fourPage.waitForTimeout(150)
  const fourNotch = await fourPage.evaluate((last) => ({
    scroll: window.__echoSkyRun.tileScroll(),
    lines: window.__echoSkyRun.overlayLines().filter((l) => l === '▲' || l === '▼'),
    lastRow: window.__echoSkyRun.menuRows().rows[last],
    prevented: window.__wheelLog.at(-1)?.prevented,
  }), SHIPPED_TILES.length - 1)
  const fourNotchSigns = await signReport(fourPage)
  check(
    fourNotch.scroll.offset > FOUR_NOTCH_TARGET - 1 &&
      fourNotch.scroll.offset < FOUR_NOTCH_TARGET + 1 &&
      fourNotch.scroll.offset < fourNotch.scroll.max &&
      fourNotch.lines.join() === '▲' &&
      fourNotch.lastRow.h === 26 &&
      fourNotch.prevented === true &&
      fourNotchSigns.up === 2 &&
      fourNotchSigns.down === false &&
      signsClear(fourNotchSigns),
    'one wheel notch puts the last row fully in view and takes the lower sign off, with crisp echo-blue signs',
    JSON.stringify({ fourNotch, fourNotchSigns }),
  )
  await fourPage.mouse.wheel(0, 500)
  await fourPage.waitForTimeout(150)
  const fourWheel = await fourPage.evaluate(() => ({
    scroll: window.__echoSkyRun.tileScroll(),
    lines: window.__echoSkyRun.overlayLines().filter((l) => l === '▲' || l === '▼'),
    prevented: window.__wheelLog.at(-1)?.prevented,
  }))
  const fourTopSigns = await signReport(fourPage)
  // Ctrl+wheel and Meta+wheel stay with the browser.
  await fourPage.evaluate(() => {
    window.dispatchEvent(new WheelEvent('wheel', { deltaY: 500, ctrlKey: true, cancelable: true }))
    window.dispatchEvent(new WheelEvent('wheel', { deltaY: 500, metaKey: true, cancelable: true }))
  })
  await fourPage.waitForTimeout(100)
  const fourCtrl = await fourPage.evaluate(() => ({
    offset: window.__echoSkyRun.tileScroll().offset,
    log: window.__wheelLog.slice(-2),
  }))
  await fourPage.mouse.wheel(0, -500)
  await fourPage.waitForTimeout(150)
  const fourTopSignsAfter = await signReport(fourPage)
  const fourEnd = await fourPage.evaluate(() => ({
    lines: window.__echoSkyRun.overlayLines().filter((l) => l === '▲' || l === '▼'),
    prevented: window.__wheelLog.at(-1)?.prevented,
  }))
  // A wheel that reports lines instead of pixels still moves the list by that many line steps.
  await fourPage.evaluate(() => {
    window.dispatchEvent(new WheelEvent('wheel', { deltaY: 3, deltaMode: 1, cancelable: true }))
  })
  await fourPage.waitForTimeout(120)
  const fourLines = await fourPage.evaluate(() => ({
    offset: window.__echoSkyRun.tileScroll().offset,
    prevented: window.__wheelLog.at(-1)?.prevented,
  }))
  check(
    fourAtTop.scroll.rows === SHIPPED_ROWS &&
      fourAtTop.scroll.offset === 0 &&
      fourAtTop.scroll.max === FOUR_MAX &&
      fourAtTop.tiles < fourAtTop.items &&
      fourAtTop.lines.join() === '▼' &&
      fourWheel.scroll.offset === FOUR_MAX &&
      fourWheel.prevented === true &&
      fourWheel.lines.join() === '▲' &&
      signsClear(fourTopSigns) &&
      fourTopSigns.up === 2 &&
      fourTopSigns.down === false &&
      fourCtrl.offset === FOUR_MAX &&
      fourCtrl.log.every((e) => e.prevented === false) &&
      fourEnd.prevented === true &&
      fourEnd.lines.join() === '▼' &&
      fourLines.offset > 10 &&
      fourLines.prevented === true &&
      signsClear(fourTopSignsAfter) &&
      fourTopSignsAfter.up === 0 &&
      fourTopSignsAfter.down === true,
    'four rows: the wheel scrolls to both ends, keeps Ctrl and Meta with the browser, reads line wheels, and clear signs mark both ends',
    JSON.stringify({ fourAtTop, fourWheel, fourCtrl, fourEnd, fourLines, fourTopSigns, fourTopSignsAfter }),
  )
  await fourPage.close()

  // Coming back from a level scrolls its tile into view, even the last row's 4-1.
  const returnPage = await browser.newPage({ viewport: { width: 960, height: 540 } })
  await returnPage.addInitScript(
    (levels) => localStorage.setItem('echo-sky-run.v1', JSON.stringify({ unlockedLevels: levels })),
    [FIRST_TILE, LAST_TILE],
  )
  await returnPage.goto(URL, { waitUntil: 'load' })
  await returnPage.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
  await returnPage.waitForFunction(() => window.__echoSkyRun.menuRows().screen === 'tiles', null, { timeout: 10000 })
  const startPoint = await returnPage.evaluate((last) => {
    const api = window.__echoSkyRun
    const canvas = document.querySelector('#game')
    const row = api.menuRows().rows[last]
    const sx = innerWidth / canvas.width
    const sy = innerHeight / canvas.height
    return { x: (row.x + row.w / 2) * sx, y: (row.y + row.h / 2) * sy }
  }, SHIPPED_TILES.length - 1)
  await returnPage.mouse.move(startPoint.x, startPoint.y)
  await returnPage.mouse.click(startPoint.x, startPoint.y)
  await returnPage.waitForFunction(() => window.__echoSkyRun.screen() === 'level', null, { timeout: 5000 })
  await returnPage.keyboard.press('KeyP')
  await returnPage.waitForFunction(() => window.__echoSkyRun.screen() === 'pause', null, { timeout: 5000 })
  for (let i = 0; i < 3; i++) await returnPage.keyboard.press('ArrowDown')
  await returnPage.keyboard.press('Space')
  await returnPage.waitForFunction(() => window.__echoSkyRun.screen() === 'tiles', null, { timeout: 5000 })
  await returnPage.waitForFunction(
    ([lastTile, lastIndex, max]) => {
      const api = window.__echoSkyRun
      return api.menu().items[api.menu().index] === lastTile && api.menuRows().rows[lastIndex]?.h === 26 && api.tileScroll().offset === max
    },
    [LAST_TILE, SHIPPED_TILES.length - 1, FOUR_MAX],
    { timeout: 5000 },
  )
  const returned = await returnPage.evaluate(() => ({
    item: window.__echoSkyRun.menu().items[window.__echoSkyRun.menu().index],
    scroll: window.__echoSkyRun.tileScroll(),
  }))
  check(
    returned.item === LAST_TILE && returned.scroll.selectedRow === SHIPPED_ROWS - 1 && returned.scroll.selectedVisible && returned.scroll.offset === FOUR_MAX,
    'returning from the last tile scrolls its last-row tile into view',
    JSON.stringify(returned),
  )
  await returnPage.close()

  // Where the list opens: a fresh save on 1-1; a save with several levels open on the newest one,
  // scrolled into view with its preview running; an old save without the list on the first tile.
  const freshWhere = await browser.newPage({ viewport: { width: 960, height: 540 } })
  await freshWhere.goto(URL, { waitUntil: 'load' })
  await freshWhere.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
  const freshAt = await freshWhere.evaluate(() => ({
    item: window.__echoSkyRun.menu().items[window.__echoSkyRun.menu().index],
    scroll: window.__echoSkyRun.tileScroll(),
  }))
  await freshWhere.close()
  const newestWhere = await browser.newPage({ viewport: { width: 960, height: 540 } })
  await newestWhere.addInitScript(
    (levels) => localStorage.setItem('echo-sky-run.v1', JSON.stringify({ unlockedLevels: levels })),
    [FIRST_TILE, SHIPPED_TILES[Math.floor(SHIPPED_TILES.length / 2)], LAST_TILE],
  )
  await newestWhere.goto(URL, { waitUntil: 'load' })
  await newestWhere.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
  await newestWhere.waitForFunction(([last]) => window.__echoSkyRun.previewRun().level === last && window.__echoSkyRun.previewRun().frames > 0, [LAST_TILE], { timeout: 10000 })
  const newestAt = await newestWhere.evaluate(() => ({
    item: window.__echoSkyRun.menu().items[window.__echoSkyRun.menu().index],
    scroll: window.__echoSkyRun.tileScroll(),
    run: window.__echoSkyRun.previewRun(),
  }))
  await newestWhere.close()
  const oldWhere = await browser.newPage({ viewport: { width: 960, height: 540 } })
  await oldWhere.addInitScript(() => localStorage.setItem('echo-sky-run.v1', JSON.stringify({ bestSeconds: null })))
  await oldWhere.goto(URL, { waitUntil: 'load' })
  await oldWhere.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
  const oldAt = await oldWhere.evaluate(() => ({
    item: window.__echoSkyRun.menu().items[window.__echoSkyRun.menu().index],
    scroll: window.__echoSkyRun.tileScroll(),
  }))
  await oldWhere.close()
  check(
    freshAt.item === FIRST_TILE && oldAt.item === FIRST_TILE && oldAt.scroll.offset === 0,
    'the list opens on 1-1 for a fresh save and on the first tile for an old save without a list',
    JSON.stringify({ freshAt, oldAt }),
  )
  check(
    newestAt.item === LAST_TILE &&
      newestAt.scroll.selectedRow === SHIPPED_ROWS - 1 &&
      newestAt.scroll.selectedVisible &&
      newestAt.scroll.offset === FOUR_MAX &&
      newestAt.run.activeRuns === 1 &&
      newestAt.run.frames > 0,
    'the list opens on the newest open level, its row in view with its live preview running',
    JSON.stringify(newestAt),
  )

  // Gamepad: the D-pad reaches the last row, the list follows it, and A starts the level.
  const padPage = await browser.newPage({ viewport: { width: 960, height: 540 } })
  await padPage.addInitScript(() => {
    window.__pads = []
    window.__makePad = (pressed = []) => ({
      id: 'Xbox Wireless Controller',
      connected: true,
      mapping: 'standard',
      axes: [0, 0, 0, 0],
      buttons: Array.from({ length: 16 }, (_, i) => ({ pressed: pressed.includes(i), value: pressed.includes(i) ? 1 : 0 })),
    })
    Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: () => window.__pads })
  })
  await padPage.goto(`${URL}?tileRows=6`, { waitUntil: 'load' })
  await padPage.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
  await padPage.waitForFunction(() => window.__echoSkyRun.menuRows().screen === 'tiles', null, { timeout: 10000 })
  await padPage.evaluate(() => { window.__pads = [window.__makePad()] })
  const padPress = async (button) => {
    await padPage.evaluate((b) => { window.__pads = [window.__makePad([b])] }, button)
    await padPage.waitForTimeout(80)
    await padPage.evaluate(() => { window.__pads = [window.__makePad()] })
    await padPage.waitForTimeout(80)
  }
  for (let i = 0; i < SIX_ROWS - 1; i++) await padPress(13) // D-pad down
  await padPress(15) // D-pad right
  const padEnd = await padPage.evaluate(() => ({
    index: window.__echoSkyRun.menu().index,
    scroll: window.__echoSkyRun.tileScroll(),
    row: window.__echoSkyRun.menuRows().rows[window.__echoSkyRun.menu().index],
  }))
  check(
    padEnd.index === SHIPPED_TILES.length + TEST_TILE_COUNT - 1 && padEnd.scroll.selectedRow === SIX_ROWS - 1 && padEnd.scroll.selectedVisible && padEnd.row.h === 26,
    'gamepad: the D-pad reaches the last of six rows and scrolls it fully into view',
    JSON.stringify(padEnd),
  )
  await padPress(0) // A
  await padPage.waitForFunction(() => window.__echoSkyRun.screen() === 'level', null, { timeout: 5000 })
  check(
    (await padPage.evaluate(() => window.__echoSkyRun.debug().fields.level)) === FIRST_TILE,
    'gamepad: A starts the level from the last of six rows',
  )
  await padPage.close()

  // ---- the level selection over every preview --------------------------------------------------
  // Four slow checks, five minutes in all: the list never covers Pip in the preview, with four rows and with
  // six, at 960x540 and at 1024x768: each preview level plays for 5 s (300 frames driven deterministically) and
  // on every frame Pip's box stays clear of the panel and inside the view. At 5 s the wheel turns to hide the
  // selected tile where it can; the frozen last frame must keep Pip in the same band without a jump.
  const previewClear = async (query, width, height) => {
    const clearPage = await browser.newPage({ viewport: { width, height } })
    await clearPage.addInitScript(() => {
      window.__now = 1000
      window.__q = []
      window.requestAnimationFrame = (cb) => { window.__q.push(cb); return window.__q.length }
      window.cancelAnimationFrame = () => {}
      Object.defineProperty(performance, 'now', { configurable: true, value: () => window.__now })
      window.__drive = (n) => {
        for (let i = 0; i < n; i++) {
          window.__now += 1000 / 60
          const q = window.__q
          window.__q = []
          for (const cb of q) cb(window.__now)
        }
      }
    })
    await clearPage.goto(`${URL}${query}`, { waitUntil: 'load' })
    await clearPage.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000, polling: 50 })
    // Every item but the fixed SETTINGS entry is a tile with a live preview.
    const count = await clearPage.evaluate(() => window.__echoSkyRun.menu().items.filter((label) => label !== 'SETTINGS').length)
    const results = []
    const checkedLevels = new Set()
    for (let i = 0; i < count; i++) {
      if (i > 0) await clearPage.keyboard.press('ArrowRight')
      await clearPage.evaluate(() => window.__drive(2))
      const level = await clearPage.evaluate(() => window.__echoSkyRun.previewRun().level)
      if (level !== null && checkedLevels.has(level)) continue
      if (level !== null) checkedLevels.add(level)
      results.push(
        await clearPage.evaluate((n) => {
          const api = window.__echoSkyRun
          const item = api.menu().items[api.menu().index]
          let overlaps = 0
          let missing = 0
          let out = 0
          let played = 0
          let minGap = Infinity
          let hidden = 0
          let stopped = 0
          let frozen = 0
          let jump = 0
          let before = null
          for (let f = 0; f < n; f++) {
            if (f === 300) {
              before = api.previewPipBox()
              const sc = api.tileScroll()
              const visibleRows = Math.max(1, Math.floor(sc.viewport / sc.pitch))
              const target = sc.selectedRow < sc.rows - visibleRows ? sc.max : 0
              const deltaY = ((target - sc.offset) * innerHeight) / 224
              window.dispatchEvent(new WheelEvent('wheel', { deltaY, bubbles: true, cancelable: true }))
            }
            window.__drive(1)
            const box = api.overlayBox()
            const pip = api.previewPipBox()
            const run = api.previewRun()
            if (run.frames > 0) played++
            if (!box || !pip) {
              missing++
              continue
            }
            if (pip.x < box.x + box.w && pip.x + pip.w > box.x && pip.y < box.y + box.h && pip.y + pip.h > box.y) overlaps++
            if (pip.y < 0 || pip.y + pip.h > 224) out++
            minGap = Math.min(minGap, pip.y - (box.y + box.h))
            if (f === 300 && !api.tileScroll().selectedVisible) {
              hidden++
              if (run.activeRuns === 0) stopped++
              if (before && pip) {
                jump = Math.max(jump, Math.abs(pip.x - before.x) + Math.abs(pip.y - before.y))
                if (pip.x === before.x && pip.y === before.y && pip.h === before.h) frozen++
              }
            }
          }
          return { item, level: api.previewRun().level, overlaps, missing, out, played, minGap, hidden, stopped, frozen, jump }
        }, 305),
      )
    }
    await clearPage.close()
    return results
  }
  const clearAll = async (query, width, height, hiddenExpected) => {
    const rows = await previewClear(query, width, height)
    const hidden = rows.reduce((sum, r) => sum + r.hidden, 0)
    const stopped = rows.reduce((sum, r) => sum + r.stopped, 0)
    const frozen = rows.reduce((sum, r) => sum + r.frozen, 0)
    check(
      rows.length === SHIPPED_TILES.length &&
        rows.every((r) => r.overlaps === 0 && r.missing === 0 && r.out === 0 && r.played >= 290 && r.minGap > 0 && r.jump === 0) &&
        hidden === hiddenExpected &&
        stopped === hiddenExpected &&
        frozen === hiddenExpected,
      `${query ? 'six' : 'four'} rows at ${width}x${height}: the list never overlaps Pip in any preview level, and a wheel notch hides the tile without moving or covering him`,
      JSON.stringify({ hidden, stopped, frozen, rows }),
    )
  }
  await clearAll('', 960, 540, FOUR_HIDDEN)
  await clearAll('?tileRows=6', 960, 540, SIX_HIDDEN)
  await clearAll('', 1024, 768, FOUR_HIDDEN)
  await clearAll('?tileRows=6', 1024, 768, SIX_HIDDEN)

  // ---- each world's own music track (moved from part 2, so part 2 stays inside CI's time limit) ----
  // Each world's own track: the harbour room starts World 2's and never World 1's, 2-2 and its room its slower
  // one, 2-4 and its room their own, and 1-1 the other way round. Every level opens its own page.
  for (const [level, track] of [['test-harbour', 'world-2'], ['test-2-2', 'heavy-lifting'], ['2-2', 'heavy-lifting'], ['2-3', 'world-2'], ['test-2-4', 'last-departure'], ['2-4', 'last-departure'], ['3-1', 'world-3'], ['3-2', 'world-3'], ['3-3', 'world-3'], ['3-4', 'world-3'], ['test-4-1', 'world-4'], ['4-1', 'world-4'], ['4-2', 'world-4'], ['4-3', 'world-4'], ['4-4', 'world-4'], ['5-1', 'world-5'], ['5-2', 'world-5'], ['5-3', 'world-5'], ['1-1', 'world-1']]) {
    const heard = await browser.newPage({ viewport: { width: 960, height: 540 } })
    heard.on('pageerror', (err) => errors.push(`${level}: ${err}`))
    heard.on('console', (msg) => msg.type() === 'error' && errors.push(`${level}: ${msg.text()}`))
    await heard.goto(`${URL}?level=${level}&audiolog=1`, { waitUntil: 'load' })
    await heard.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
    await heard.keyboard.press('ArrowUp')
    const runs = await heard
      .waitForFunction(() => window.__echoSkyRun.audio().musicTime > 1, null, { timeout: 15000 })
      .then(() => true, () => false)
    const sound = await heard.evaluate(() => window.__echoSkyRun.audio())
    check(
      runs && sound.tracksStarted.length > 0 && sound.tracksStarted.every((started) => started === track),
      `${level} plays ${track} and no other track`,
      JSON.stringify({ tracks: sound.tracksStarted, musicTime: sound.musicTime, music: sound.levels.music }),
    )
    await heard.close()
  }

  // ---- level 5-1 on its own route (moved from part 2 with the music tracks) --------------------
  // World 5's first level: one borrowed ghost in each of its seven rooms, played by its route's keys.
  await page.goto(`${URL}?level=5-1`, { waitUntil: 'load' })
  await page.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
  const borrowed = await page.evaluate(() => {
    const game = window.__echoSkyRun
    game.reset()
    const inputs = game.routeInputs()
    for (let i = 0; i < inputs.length; i++) {
      const next = game.step(inputs[i])
      if (next.goalReached) return { won: true, frames: i + 1, x: next.x }
      if (next.deaths > 0) return { won: false, died: true, frames: i + 1, x: next.x }
    }
    return { won: false, timedOut: true, steps: inputs.length }
  })
  check(borrowed.won, 'level 5-1 is cleared in the browser on its own route', JSON.stringify(borrowed))
  const after51Save = await storedSaveWhen(
    page,
    (save, key) => typeof save.bestTimes?.[key] === 'number' && save.bestTimes[key] > 30,
    timesKey('5-1'),
  )
  const after51 = await page.evaluate(() => ({ screen: window.__echoSkyRun.screen(), items: window.__echoSkyRun.menu()?.items }))
  check(
    after51.screen === 'results' && after51.items?.includes('CONTINUE') && after51Save?.bestTimes?.[timesKey('5-1')] > 30,
    '5-1 ends on its results with a first best time, and CONTINUE offers 5-2',
    JSON.stringify({ screen: after51.screen, items: after51.items, bestTimes: after51Save?.bestTimes }),
  )

  // ---- level 5-2 on its own route -------------------------------------------------------------
  // World 5's second level: one ghost per lamp room, the crossing on the containers, the lift under the Chaser, and the
  // ride and the throw on the island.
  await page.goto(`${URL}?level=5-2`, { waitUntil: 'load' })
  await page.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
  const minute = await page.evaluate(() => {
    const game = window.__echoSkyRun
    game.reset()
    const inputs = game.routeInputs()
    for (let i = 0; i < inputs.length; i++) {
      const next = game.step(inputs[i])
      if (next.goalReached) return { won: true, frames: i + 1, x: next.x }
      if (next.deaths > 0) return { won: false, died: true, frames: i + 1, x: next.x }
    }
    return { won: false, timedOut: true, steps: inputs.length }
  })
  check(minute.won, 'level 5-2 is cleared in the browser on its own route', JSON.stringify(minute))
  const after52Save = await storedSaveWhen(
    page,
    (save, key) => typeof save.bestTimes?.[key] === 'number' && save.bestTimes[key] > 30,
    timesKey('5-2'),
  )
  const after52 = await page.evaluate(() => ({ screen: window.__echoSkyRun.screen(), items: window.__echoSkyRun.menu()?.items }))
  check(
    after52.screen === 'results' && after52.items?.includes('CONTINUE') && after52Save?.bestTimes?.[timesKey('5-2')] > 30,
    '5-2 ends on its results with a first best time, and CONTINUE offers 5-3',
    JSON.stringify({ screen: after52.screen, items: after52.items, bestTimes: after52Save?.bestTimes }),
  )

  // ---- level 5-3 on its own route -------------------------------------------------------------
  // World 5's third level: the great pendulum carries the ghosts and throws Pip.
  await page.goto(`${URL}?level=5-3`, { waitUntil: 'load' })
  await page.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
  const pendulum = await page.evaluate(() => {
    const game = window.__echoSkyRun
    game.reset()
    const inputs = game.routeInputs()
    for (let i = 0; i < inputs.length; i++) {
      const next = game.step(inputs[i])
      if (next.goalReached) return { won: true, frames: i + 1, x: next.x }
      if (next.deaths > 0) return { won: false, died: true, frames: i + 1, x: next.x }
    }
    return { won: false, timedOut: true, steps: inputs.length }
  })
  check(pendulum.won, 'level 5-3 is cleared in the browser on its own route', JSON.stringify(pendulum))
  const after53Save = await storedSaveWhen(
    page,
    (save, key) => typeof save.bestTimes?.[key] === 'number' && save.bestTimes[key] > 30,
    timesKey('5-3'),
  )
  const after53 = await page.evaluate(() => ({ screen: window.__echoSkyRun.screen(), items: window.__echoSkyRun.menu()?.items }))
  check(
    after53.screen === 'results' && after53.items?.includes('CONTINUE') && after53Save?.bestTimes?.[timesKey('5-3')] > 30,
    '5-3 ends on its results with a first best time, and CONTINUE offers 5-4',
    JSON.stringify({ screen: after53.screen, items: after53.items, bestTimes: after53Save?.bestTimes }),
  )

  }

  // ---- level 5-4 on its own route -------------------------------------------------------------
  // World 5's fourth level: the ghost changes at every flag and the crown's pendulum strikes at the last. The Clockmaker's 5-B follows it.
  await page.goto(`${URL}?level=5-4`, { waitUntil: 'load' })
  await page.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
  const eleventh = await page.evaluate(() => {
    const game = window.__echoSkyRun
    game.reset()
    const inputs = game.routeInputs()
    for (let i = 0; i < inputs.length; i++) {
      const next = game.step(inputs[i])
      if (next.goalReached) return { won: true, frames: i + 1, x: next.x }
      if (next.deaths > 0) return { won: false, died: true, frames: i + 1, x: next.x }
    }
    return { won: false, timedOut: true, steps: inputs.length }
  })
  check(eleventh.won, 'level 5-4 is cleared in the browser on its own route', JSON.stringify(eleventh))
  await page.waitForFunction(() => window.__echoSkyRun.screen() === 'results', null, { timeout: 60000 }).catch(() => {})
  const after54Save = await storedSaveWhen(
    page,
    (save, key) => typeof save.bestTimes?.[key] === 'number' && save.bestTimes[key] > 30,
    timesKey('5-4'),
  )
  const after54 = await page.evaluate(() => ({ screen: window.__echoSkyRun.screen(), items: window.__echoSkyRun.menu()?.items }))
  check(
    after54.screen === 'results' && after54.items?.includes('RETRY') && after54.items.includes('CONTINUE') && after54Save?.bestTimes?.[timesKey('5-4')] > 30,
    '5-4 ends on its results with a first best time, and CONTINUE offers the Clockmaker',
    JSON.stringify({ screen: after54.screen, items: after54.items, bestTimes: after54Save?.bestTimes }),
  )

  // ---- CONTINUE on 5-4's results starts the Clockmaker ----------------------------------------
  // The results take no key in their first moments: press until the level is there (in it the key is only a jump).
  const clockmakerThere = () => page.evaluate(() => Boolean(window.__echoSkyRun?.boss?.()?.clockmaker))
  for (let i = 0; i < 120 && !(await clockmakerThere()); i++) {
    await page.keyboard.press('Space')
    await page.waitForTimeout(500)
  }
  const clockmaker = await page.evaluate(() => ({ screen: window.__echoSkyRun.screen(), boss: window.__echoSkyRun.boss() }))
  check(clockmaker.screen === 'level' && Boolean(clockmaker.boss?.clockmaker) && clockmaker.boss.hitsLanded === 0, 'CONTINUE after 5-4 starts the Clockmaker, unbeaten', JSON.stringify({ screen: clockmaker.screen, hits: clockmaker.boss?.hitsLanded }))

  check(errors.length === 0, 'no console errors', errors.slice(0, 3).join(' | '))
  if (inPart(6)) {
  // ---- graphics reset: the picture comes back whole, and the game waits meanwhile --------------------------
  // The checks live in scripts/graphics-reset.mjs: a real GPU process crash where the runner has one, the
  // store's own loss where it has not, the running level (pause, plain line, keys, music, state and save)
  // and the picture digest before and after in the listed levels and in the level selection.
  await graphicsResetChecks({ browser, URL, check })
  }

} catch (err) {
  failed = true
  console.log(`FAIL  run threw — ${err}`)
} finally {
  await browser.close()
}

process.exit(failed ? 1 : 0)
