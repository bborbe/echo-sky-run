// The Prism Keeper's round 1 cleared in the browser with real keys, on a paused clock, with its time,
// and the eight stills of the fight in /tmp/world-3-keeper-shots/.
//
//   node --experimental-strip-types scripts/keeper-clear.mjs
//
// The scripted player (src/boss/keeper-player.ts) is the same controller the tests drive; here its
// keys go through Playwright's real keyboard (ArrowLeft/ArrowRight/Space/ShiftLeft/KeyC) into the
// built game, one 16 ms picture at a time on a paused clock. The browser is muted and closed as soon
// as the run ends; the preview server it starts is killed by its own pid.

import { spawn } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { createServer } from 'node:net'
import { chromium } from 'playwright'
import { KeeperPlayer } from '../src/boss/keeper-player.ts'

const OUT_DIR = '/tmp/world-3-keeper-shots'
mkdirSync(OUT_DIR, { recursive: true })

function freePort() {
  return new Promise((resolve, reject) => {
    const srv = createServer()
    srv.once('error', reject)
    srv.listen(0, '127.0.0.1', () => {
      const { port } = srv.address()
      srv.close(() => resolve(port))
    })
  })
}

const port = await freePort()
const server = spawn('node_modules/.bin/vite', ['preview', '--port', String(port), '--strictPort'], {
  cwd: process.cwd(),
  stdio: 'ignore',
})
const URL = `http://localhost:${port}/echo-sky-run/`
for (let i = 0; i < 60; i++) {
  try {
    const r = await fetch(URL)
    if (r.ok) break
  } catch {
    // not up yet
  }
  await new Promise((r) => setTimeout(r, 250))
}

const browser = await chromium.launch({ args: ['--mute-audio'] })
const page = await browser.newPage({ viewport: { width: 960, height: 540 } })
await page.clock.install({ time: 0 })
await page.goto(`${URL}?level=test-keeper&vol=0`, { waitUntil: 'load' })
await page.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 30000 })
await page.clock.pauseAt(60000)
await page.evaluate(() => {
  window.__echoSkyRun.hideControls()
  window.__echoSkyRun.resume()
})

const CODES = { left: 'ArrowLeft', right: 'ArrowRight', jump: 'Space', sprint: 'ShiftLeft', echo: 'KeyC' }
const held = new Set()
async function applyKeys(k) {
  const want = new Set()
  if (k.left) want.add('left')
  if (k.right) want.add('right')
  if (k.jump) want.add('jump')
  if (k.sprint) want.add('sprint')
  if (k.echoHeld) want.add('echo')
  for (const name of ['left', 'right', 'jump', 'sprint', 'echo']) {
    if (want.has(name) && !held.has(name)) {
      await page.keyboard.down(CODES[name])
      held.add(name)
    } else if (!want.has(name) && held.has(name)) {
      await page.keyboard.up(CODES[name])
      held.delete(name)
    }
  }
}

async function read() {
  return page.evaluate(() => {
    const g = window.__echoSkyRun
    const s = g.state()
    const b = g.boss()
    const sp = b.sprites ?? []
    const find = (name) => sp.find((x) => x.name === name)
    const body = find('keeper-body')
    const wall = find('keeper-wall')
    const domeLit = find('keeper-dome-lit')
    const domeDark = find('keeper-dome-dark')
    const dome = domeLit ?? domeDark
    return {
      state: s,
      phase: b.telegraph,
      hits: b.hitsLanded,
      hp: b.hp,
      bossX: b.bossX,
      dir: body?.flip ? -1 : 1,
      wallOn: wall !== undefined,
      wallX: wall?.x ?? 0,
      domeX: dome !== undefined ? dome.x + dome.w / 2 : 0,
      domeLit: domeLit !== undefined,
      shardsUp: find('keeper-shards') !== undefined,
      strikeAnnounce: find('keeper-corner-glow') !== undefined,
    }
  })
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

/** Advance the paused clock until the sim has taken exactly one more step. */
async function nextStep(frames) {
  for (let i = 0; i < 8; i++) {
    await page.clock.runFor(16)
    const r = await read()
    if (r.state.frames > frames) return r
  }
  return read()
}

async function shot(name) {
  await page.screenshot({ path: `${OUT_DIR}/${name}.png` })
}

// ---- the scripted clear with real keys ----
const player = new KeeperPlayer(36, true)
const shots = new Set()
let ghostX = -1
let r = await read()
let prevHits = 0
let prevPhase = ''
let searchStart = -1
let hitFrame = -1
let behindFrame = -1
let clearFrames = -1
let steps = 0
for (let i = 0; i < 1400 && !r.state.goalReached; i++) {
  const s = r.state
  const view = {
    px: s.x,
    py: s.y,
    pw: 12,
    ph: s.power === 'super' ? 26 : 14,
    vx: s.vx,
    vy: s.vy,
    grounded: s.grounded,
    frames: s.frames,
    echoes: s.echoes,
    echoX: -1,
    phase: r.phase,
    dir: r.dir,
    bodyX: r.bossX,
    wallX: r.wallX,
    wallOn: r.wallOn,
    domeX: r.domeX,
    domeLit: r.domeLit,
    shardsUp: r.shardsUp,
    strikeAnnounce: r.strikeAnnounce,
    hits: r.hits,
  }
  const keys = player.next(view)
  if (keys.echoPressed) ghostX = s.x + 6
  await applyKeys(keys)
  const before = s.frames
  r = await nextStep(before)
  steps += 1
  if (r.state.frames === before) continue
  // The stills of the clear.
  if (r.phase === 'push-announce' && !shots.has('announce') && r.state.frames > 20) {
    shots.add('announce')
    await shot('announce')
  }
  if (r.phase === 'push' && r.wallOn && r.state.frames > 100 && !shots.has('push')) {
    shots.add('push')
    await shot('push')
  }
  if (ghostX > 0 && r.state.echoes > 0 && r.wallX < ghostX + 16 && r.wallX + 16 > ghostX - 16 && !shots.has('wall-over-ghost')) {
    shots.add('wall-over-ghost')
    await shot('wall-over-ghost')
  }
  if (r.phase === 'push' && r.wallOn && r.dir < 0 && r.state.x > r.wallX + 16 && behindFrame < 0 && r.hits === 0) {
    behindFrame = r.state.frames
    if (!shots.has('behind-him')) {
      shots.add('behind-him')
      await shot('behind-him')
    }
  }
  if (r.hits > prevHits) {
    hitFrame = r.state.frames
    if (!shots.has('hit')) {
      shots.add('hit')
      await shot('hit')
    }
  }
  if (r.phase === 'turn' && hitFrame >= 0 && r.state.frames === hitFrame + 8 && !shots.has('turn')) {
    shots.add('turn')
    await shot('turn')
  }
  if (r.phase === 'search' && prevPhase === 'push') searchStart = r.state.frames
  if (r.phase === 'search' && searchStart >= 0 && r.state.frames === searchStart + 30 && !shots.has('search')) {
    shots.add('search')
    await shot('search')
  }
  prevHits = r.hits
  prevPhase = r.phase
  if (r.state.goalReached) clearFrames = r.state.frames
}
await applyKeys({ left: false, right: false, jump: false, sprint: false, echoHeld: false })
const clear = { goal: r.state.goalReached, frames: clearFrames, seconds: clearFrames / 60, hits: r.hits, deaths: r.state.deaths, power: r.state.power }
console.log('browser clear:', JSON.stringify(clear), 'stills:', [...shots].join(','), 'steps:', steps)

// ---- the shards: a second run where Pip stands still in the corner ----
await page.clock.install({ time: 0 })
await page.goto(`${URL}?level=test-keeper&vol=0`, { waitUntil: 'load' })
await page.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 30000 })
await page.clock.pauseAt(60000)
await page.evaluate(() => {
  window.__echoSkyRun.hideControls()
  window.__echoSkyRun.resume()
})
let sr = await read()
let shardFrame = -1
let clawAt = -1
let jumping = false
for (let i = 0; i < 1200 && shardFrame < 0; i++) {
  const before = sr.state.frames
  // Hop the shards the way a player does: jump while the claw is up, shortly before they stand.
  if (sr.strikeAnnounce && clawAt < 0) clawAt = sr.state.frames
  if (!sr.strikeAnnounce) clawAt = -1
  const jump = clawAt >= 0 && sr.state.frames - clawAt >= 55 && sr.state.frames - clawAt < 95
  await applyKeys({ left: false, right: false, jump, sprint: false, echoHeld: false })
  if (jump) jumping = true
  sr = await nextStep(before)
  if (sr.shardsUp && shardFrame < 0) {
    shardFrame = sr.state.frames
    await shot('shards')
  }
}
console.log('shards still at frame', shardFrame, 'deaths', sr.state.deaths, 'jumped', jumping)

await browser.close()
server.kill('SIGTERM')
process.exit(0)
