// The Prism Keeper's three rounds and the end cleared in the browser with real keys, on a paused
// clock, with the time, and the stills of the fight: round 1 in /tmp/world-3-keeper-shots/, round 2 in
// /tmp/world-3-keeper-shots/round2/ (ring, cage closed, hammer up, warp out, stuck with the dome lit,
// hit, cage on nothing, Pip hit, mushroom) and round 3 with the end in
// /tmp/world-3-keeper-shots/round3/ (shutter shut with the wire's first light, wall thrown, dial rung
// with the shutter open and its lamps, warped behind the wall, hit, the clock reset, dome cracked,
// light running, armour falling, the small mole, the bow, the exit open). The results screen must wait
// for the end scene: the level stays on screen through the bow and the open exit, and only then does
// the results screen come.
//
//   node --experimental-strip-types scripts/keeper-clear.mjs
//
// Round 2's active pieces go to /tmp/world-3-keeper-shots/round2-active/: the ring following with no
// ghost (JUMP THEN C), the lesson cage closing fast, the picture beside the cage, the free blow, the
// HOLD C label in the cage with a ghost outside it, and the stuck hammer. The browser clear itself is
// still six hits and no deaths; the times are printed.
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

// `KEEPER_SHOTS` names another folder. With it every tenth frame of the run (or `KEEPER_EVERY`) is kept as well, in `all/`.
const OUT_DIR = process.env.KEEPER_SHOTS ?? '/tmp/world-3-keeper-shots'
const EVERY = process.env.KEEPER_SHOTS === undefined ? 0 : Number(process.env.KEEPER_EVERY ?? 10)
const R2_DIR = `${OUT_DIR}/round2`
const R3_DIR = `${OUT_DIR}/round3`
const R2_ACTIVE_DIR = `${OUT_DIR}/round2-active`
mkdirSync(OUT_DIR, { recursive: true })
mkdirSync(R2_DIR, { recursive: true })
mkdirSync(R3_DIR, { recursive: true })
mkdirSync(R2_ACTIVE_DIR, { recursive: true })
if (EVERY > 0) mkdirSync(`${OUT_DIR}/all`, { recursive: true })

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

async function openRoom(query) {
  await page.clock.install({ time: 0 })
  await page.goto(`${URL}?level=test-keeper&vol=0${query}`, { waitUntil: 'load' })
  await page.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 30000 })
  await page.clock.pauseAt(60000)
  await page.evaluate(() => {
    window.__echoSkyRun.hideControls()
    // The fight at frame 0: the entrance is skipped, as any key does.
    window.__echoSkyRun.skipEntrance()
    window.__echoSkyRun.resume()
  })
}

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
    const ring = find('keeper-ring')
    const cage = sp.filter((x) => x.name.startsWith('keeper-cage-wall'))
    const hammer = find('keeper-hammer')
    const mushroom = find('keeper-mushroom')
    const mushroomFlat = find('keeper-mushroom-flat')
    return {
      state: s,
      phase: b.telegraph,
      hits: b.hitsLanded,
      hp: b.hp,
      bossX: b.bossX,
      dir: body?.flip ? -1 : 1,
      bodyFrame: body?.frame ?? 0,
      wallOn: wall !== undefined,
      wallX: wall?.x ?? 0,
      domeX: dome !== undefined ? dome.x + dome.w / 2 : 0,
      domeLit: domeLit !== undefined,
      arrow: find('keeper-dome-arrow') !== undefined,
      target: find('keeper-dome-target') !== undefined,
      shardsUp: find('keeper-shards') !== undefined,
      strikeAnnounce: find('keeper-corner-glow') !== undefined,
      ringX: ring !== undefined ? ring.x + ring.w / 2 : 0,
      ringOn: ring !== undefined,
      cageHint: find('keeper-cage-hint') !== undefined,
      hint: g.warp().hint,
      refusal: g.refusalCue()?.text ?? null,
      shutterShut: b.keeperClock?.shut ?? false,
      shutterLeft: b.keeperClock?.left ?? 0,
      pulse: b.keeperClock?.pulse ?? -1,
      lamps: b.keeperClock?.lamps ?? 0,
      endingFrame: b.endingFrame ?? -1,
      screen: g.screen(),
      cageOn: cage.length > 0,
      cageH: cage.length > 0 ? cage[0].h : 0,
      hammerY: hammer?.y ?? -1,
      hammerOn: hammer !== undefined,
      mushroomFlat: mushroomFlat !== undefined,
      mushroom: mushroom !== undefined,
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

async function shot(dir, name) {
  await page.screenshot({ path: `${dir}/${name}.png` })
}

const ROUND1_PHASES = new Set(['push-announce', 'push', 'search', 'back', 'turn', 'interlude'])
const ROUND2_PHASES = new Set([
  'ring-follow', 'ring-stay', 'cage-rise', 'hammer-up', 'hammer-down', 'stuck', 'scratch', 'burst', 'recover',
])
function viewOf(r, placedFrame, ghostX) {
  const s = r.state
  return {
    px: s.x,
    py: s.y,
    pw: 12,
    ph: s.power === 'super' ? 26 : 14,
    vx: s.vx,
    vy: s.vy,
    grounded: s.grounded,
    frames: s.frames,
    echoes: s.echoes,
    echoX: s.echoes > 0 ? ghostX : -1,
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
    round: ROUND1_PHASES.has(r.phase) ? 1 : ROUND2_PHASES.has(r.phase) ? 2 : 3,
    shutterLeft: r.shutterLeft,
    ringX: r.ringX,
    ringOn: r.ringOn,
    ghostAge: placedFrame >= 0 ? s.frames - placedFrame : 0,
    ghostX,
    cageCaught: false,
  }
}

// ---- the scripted clear of both rounds with real keys ----
await openRoom('')
const player = new KeeperPlayer(36, true)
const shots = new Set()
let ghostX = -1
let placedFrame = -1
let r = await read()
let prevHits = 0
let prevPhase = ''
let searchStart = -1
let hitFrame = -1
let behindFrame = -1
let clearFrames = -1
let steps = 0
let stuckAt = -1
let impactAt = -1
let hitR3At = -1
let backStart = -1
let round2At = -1
for (let i = 0; i < 6000 && !r.state.goalReached; i++) {
  const s = r.state
  const keys = player.next(viewOf(r, placedFrame, ghostX))
  if (keys.echoPressed) {
    ghostX = s.x + 6
    placedFrame = s.frames + 1
  } else if (s.echoes === 0) {
    ghostX = -1
    placedFrame = -1
  }
  await applyKeys(keys)
  const before = s.frames
  r = await nextStep(before)
  steps += 1
  if (r.state.frames === before) continue
  if (EVERY > 0 && r.state.frames % EVERY === 0) await shot(`${OUT_DIR}/all`, `f${String(r.state.frames).padStart(4, '0')}-${r.phase}`)
  if (process.env.KEEPER_TRACE && r.phase !== prevPhase) {
    console.log(`f${r.state.frames} ${prevPhase}->${r.phase} x=${r.state.x.toFixed(1)} echoes=${r.state.echoes} placed=${placedFrame} ringX=${r.ringX} cageH=${r.cageH} hammerY=${r.hammerY} hits=${r.hits} hp=${r.hp}`)
  }
  // Round 1's stills.
  if (r.phase === 'push-announce' && !shots.has('announce') && r.state.frames > 20) {
    shots.add('announce')
    await shot(OUT_DIR, 'announce')
  }
  if (r.phase === 'push' && r.wallOn && r.state.frames > 100 && !shots.has('push')) {
    shots.add('push')
    await shot(OUT_DIR, 'push')
  }
  if (ghostX > 0 && r.state.echoes > 0 && r.wallX < ghostX + 16 && r.wallX + 16 > ghostX - 16 && !shots.has('wall-over-ghost')) {
    shots.add('wall-over-ghost')
    await shot(OUT_DIR, 'wall-over-ghost')
  }
  if (r.phase === 'push' && r.wallOn && r.dir < 0 && r.state.x > r.wallX + 16 && behindFrame < 0 && r.hits === 0) {
    behindFrame = r.state.frames
    if (!shots.has('behind-him')) {
      shots.add('behind-him')
      await shot(OUT_DIR, 'behind-him')
    }
  }
  if (r.hits > prevHits) {
    hitFrame = r.state.frames
    if (r.hits === 1 && !shots.has('hit')) {
      shots.add('hit')
      await shot(OUT_DIR, 'hit')
    }
  }
  if (r.phase === 'turn' && hitFrame >= 0 && r.state.frames === hitFrame + 8 && !shots.has('turn')) {
    shots.add('turn')
    await shot(OUT_DIR, 'turn')
  }
  if (r.phase === 'search' && prevPhase === 'push') searchStart = r.state.frames
  if (r.phase === 'search' && searchStart >= 0 && r.state.frames === searchStart + 30 && !shots.has('search')) {
    shots.add('search')
    await shot(OUT_DIR, 'search')
  }
  // The last frames of the search: he coils before he backs off, and then the hurried retreat with its dust.
  if (r.phase === 'search' && searchStart >= 0 && r.state.frames === searchStart + 172 && !shots.has('search-coil')) {
    shots.add('search-coil')
    await shot(OUT_DIR, 'search-coil')
  }
  // The first frames of round 2, straight out of the interlude: the JUMP THEN C label (fading in on the
  // first frame, opaque by the third) and the picture beside the ring are up.
  if (r.phase === 'ring-follow' && prevPhase !== 'ring-follow' && round2At < 0) {
    round2At = r.state.frames
    console.log('round 2 first frame (natural):', JSON.stringify({ frames: r.state.frames, hint: r.hint, picture: r.cageHint, refusal: r.refusal }))
  }
  if (round2At >= 0 && r.state.frames === round2At + 27 && !shots.has('round2-first-natural')) {
    // The interlude's cage comes down in splinters for 26 f, so the still is taken just after they settle.
    shots.add('round2-first-natural')
    await shot(R2_ACTIVE_DIR, 'round2-start-natural')
  }
  if (r.phase === 'back' && prevPhase !== 'back') backStart = r.state.frames
  if (r.phase === 'back' && backStart >= 0 && r.state.frames === backStart + 22 && !shots.has('back-off')) {
    shots.add('back-off')
    await shot(OUT_DIR, 'back-off')
  }
  // Round 2's stills, in /tmp/world-3-keeper-shots/round2/.
  if (r.phase === 'interlude' && r.cageOn && r.hammerOn && r.hammerY < 130 && !shots.has('mushroom')) {
    shots.add('mushroom')
    await shot(R2_DIR, 'mushroom')
  }
  if (r.phase === 'ring-follow' && r.ringOn && r.state.frames - placedFrame > 60 && !shots.has('ring')) {
    shots.add('ring')
    await shot(R2_DIR, 'ring')
  }
  if (r.phase === 'hammer-up' && r.cageH >= 128 && r.state.frames - placedFrame < 200 && !shots.has('cage-closed')) {
    shots.add('cage-closed')
    await shot(R2_DIR, 'cage-closed')
  }
  if (r.phase === 'hammer-up' && r.hammerOn && r.hammerY <= 70 && !shots.has('hammer-up')) {
    shots.add('hammer-up')
    await shot(R2_DIR, 'hammer-up')
  }
  if (r.phase === 'stuck' || (r.phase === 'hammer-up' && r.state.echoes === 0 && r.ringOn && shots.has('hammer-up') && !shots.has('warp-out'))) {
    if (r.phase === 'hammer-up' && !shots.has('warp-out')) {
      shots.add('warp-out')
      await shot(R2_DIR, 'warp-out')
    }
  }
  if (r.phase === 'hammer-up' && typeof r.hint === 'string' && r.hint.startsWith('HOLD') && !shots.has('hold-c')) {
    // The HOLD C label in the cage with a ghost outside it (the active round 2's second hint).
    shots.add('hold-c')
    await shot(R2_ACTIVE_DIR, 'hold-c-in-cage')
  }
  if (r.phase === 'stuck') {
    if (stuckAt < 0) {
      stuckAt = r.state.frames
      impactAt = stuckAt
    }
    if (!shots.has('stuck-dome-lit') && r.domeLit && r.arrow) {
      shots.add('stuck-dome-lit')
      await shot(R2_DIR, 'stuck-dome-lit')
      await shot(R2_ACTIVE_DIR, 'stuck')
    }
  }
  if (stuckAt >= 0 && r.hits === 3 && !shots.has('round2-hit')) {
    shots.add('round2-hit')
    await shot(R2_DIR, 'round2-hit')
  }
  if (r.phase === 'ring-follow' && stuckAt >= 0 && r.state.frames > stuckAt + 240) stuckAt = -1
  // Round 3's stills, in /tmp/world-3-keeper-shots/round3/.
  if (r.phase === 'clock-announce' && r.pulse >= 0 && r.pulse > 0.2 && r.pulse < 0.8 && !shots.has('wire-first-light')) {
    shots.add('wire-first-light')
    await shot(R3_DIR, 'wire-first-light')
  }
  if (r.phase === 'clock-throw' && r.wallOn && r.wallX < 250 && r.wallX > 150 && !shots.has('wall-thrown')) {
    shots.add('wall-thrown')
    await shot(R3_DIR, 'wall-thrown')
  }
  // The dial rung: the shutter open with its lamps, the ghost still alive, before the warp.
  if (r.shutterLeft >= 230 && r.state.echoes > 0 && r.lamps >= 4 && !shots.has('dial-rung')) {
    shots.add('dial-rung')
    await shot(R3_DIR, 'dial-rung')
  }
  // And a moment later: the light has broken out, the dome is simply open.
  if (r.shutterLeft > 0 && r.shutterLeft <= 210 && !shots.has('shutter-open')) {
    shots.add('shutter-open')
    await shot(R3_DIR, 'shutter-open')
  }
  // Warped back behind the wall while the shutter is still open.
  if (r.shutterLeft > 0 && r.shutterLeft < 200 && r.state.echoes === 0 && r.phase === 'clock-watch' && !shots.has('behind-wall')) {
    shots.add('behind-wall')
    await shot(R3_DIR, 'behind-wall')
  }
  // The hit on the dome (the first hit of round 3).
  if (r.hits > prevHits && r.hits === 5 && !shots.has('hit-round3')) {
    shots.add('hit-round3')
    hitR3At = r.state.frames
    await shot(R3_DIR, 'hit-round3')
  }
  // The wall fallen after that hit, growing again in front of the Keeper.
  if (hitR3At >= 0 && r.phase === 'clock-reset' && r.wallOn === false && r.state.frames > hitR3At + 2 && !shots.has('clock-reset')) {
    shots.add('clock-reset')
    await shot(R3_DIR, 'clock-reset')
  }
  prevHits = r.hits
  prevPhase = r.phase
  if (r.state.goalReached) clearFrames = r.state.frames
}
await applyKeys({ left: false, right: false, jump: false, sprint: false, echoHeld: false })
const clear = { goal: r.state.goalReached, frames: clearFrames, seconds: clearFrames / 60, hits: r.hits, deaths: r.state.deaths, power: r.state.power }
console.log('browser clear:', JSON.stringify(clear), 'stills:', [...shots].join(','), 'steps:', steps)

// ---- the end: the level stays on screen through the bow and the open exit; the results come after.
// A key press during the end does not skip it (keys keep controlling Pip), and Pip moves: the idle
// player's Pip steps left clear of the mole's spot, and a held right key moves him right.
{
  let lastLevelEndingFrame = -1
  let resultsAt = -1
  let resultsEndingFrame = -1
  let prevEndingFrame = -1
  let maxEndingJump = 0
  let keyTapped = false
  let rightHeld = false
  let xIdleStart = -1
  let xIdleEnd = -1
  let xBeforeRight = -1
  let xAfterRight = -1
  for (let i = 0; i < 600 && resultsAt < 0; i++) {
    const pre = await read()
    const preF = pre.endingFrame
    if (pre.screen === 'level' && preF >= 4 && !keyTapped) {
      // A fresh key press while the end plays: must not skip the scene.
      await page.keyboard.down('ArrowRight')
      await page.keyboard.up('ArrowRight')
      keyTapped = true
    }
    if (pre.screen === 'level' && preF >= 60 && !rightHeld) {
      await page.keyboard.down('ArrowRight')
      rightHeld = true
    }
    if (pre.screen === 'level' && preF >= 85 && rightHeld) {
      await page.keyboard.up('ArrowRight')
      rightHeld = false
    }
    await page.clock.runFor(16)
    const st = await read()
    const f = st.endingFrame
    if (EVERY > 0 && st.screen === 'level' && i % 8 === 0) await shot(`${OUT_DIR}/all`, `g${String(f).padStart(4, '0')}-end`)
    if (st.screen === 'level') {
      if (prevEndingFrame >= 0 && f > prevEndingFrame) maxEndingJump = Math.max(maxEndingJump, f - prevEndingFrame)
      if (f >= 0) prevEndingFrame = Math.max(prevEndingFrame, f)
      lastLevelEndingFrame = Math.max(lastLevelEndingFrame, f)
      // Idle: the end scene's own left step runs from ending frame 18 to 38.
      if (f >= 17 && f <= 19 && xIdleStart < 0) xIdleStart = st.state.x
      if (f >= 44 && f <= 46 && xIdleEnd < 0) xIdleEnd = st.state.x
      // Held right from frame 60 to 85: the player keeps control of Pip through the end.
      if (f >= 59 && f <= 61 && xBeforeRight < 0) xBeforeRight = st.state.x
      if (f >= 84 && f <= 86 && xAfterRight < 0) xAfterRight = st.state.x
      if (f >= 2 && f < 16 && !shots.has('end-cracked')) {
        shots.add('end-cracked')
        await shot(R3_DIR, 'end-cracked')
      }
      if (f >= 40 && f < 70 && !shots.has('end-light')) {
        shots.add('end-light')
        await shot(R3_DIR, 'end-light')
      }
      if (f >= 90 && f < 115 && !shots.has('end-armour')) {
        shots.add('end-armour')
        await shot(R3_DIR, 'end-armour')
      }
      if (f >= 128 && f < 148 && !shots.has('end-mole')) {
        shots.add('end-mole')
        await shot(R3_DIR, 'end-mole')
      }
      if (f >= 160 && f < 188 && !shots.has('end-bow')) {
        shots.add('end-bow')
        await shot(R3_DIR, 'end-bow')
      }
      if (f >= 200 && !shots.has('end-exit-open')) {
        shots.add('end-exit-open')
        await shot(R3_DIR, 'end-exit-open')
      }
    } else if (st.screen === 'results') {
      resultsAt = i
      resultsEndingFrame = f
    }
  }
  if (rightHeld) await page.keyboard.up('ArrowRight')
  console.log(
    'browser end:',
    JSON.stringify({
      lastLevelEndingFrame,
      resultsAt,
      resultsEndingFrame,
      goalAt: clearFrames,
      maxEndingJump,
      xIdleStart,
      xIdleEnd,
      xBeforeRight,
      xAfterRight,
    }),
  )
  const endFailures = []
  if (!keyTapped) endFailures.push('no key was pressed during the end')
  if (maxEndingJump > 2) endFailures.push(`a key press skipped the end: ending frame jumped ${maxEndingJump} in one step`)
  if (lastLevelEndingFrame < 330) endFailures.push(`the end was cut short at frame ${lastLevelEndingFrame}`)
  if (resultsEndingFrame < 340) endFailures.push(`the results came at ending frame ${resultsEndingFrame}`)
  if (!(xIdleEnd < xIdleStart - 4)) endFailures.push(`Pip did not step left in the end scene: x ${xIdleStart} -> ${xIdleEnd}`)
  if (!(xAfterRight > xBeforeRight + 2)) endFailures.push(`Pip did not move right on the held key in the end scene: x ${xBeforeRight} -> ${xAfterRight}`)
  if (endFailures.length > 0) throw new Error(`keeper end check failed: ${endFailures.join('; ')}`)
}

// ---- round 1, nobody moving: the last frames of his search (he coils before he goes), then the hurried
// retreat right with its dust, facing the corner he searched.
await openRoom('')
{
  let rr = await read()
  let prev = rr.phase
  let searchStart = -1
  let backStart = -1
  let coil = false
  let back = false
  for (let i = 0; i < 800 && !back; i++) {
    const before = rr.state.frames
    rr = await nextStep(before)
    if (rr.state.frames === before) continue
    if (rr.phase === 'search' && prev !== 'search') searchStart = rr.state.frames
    if (!coil && rr.phase === 'search' && searchStart >= 0 && rr.state.frames === searchStart + 172) {
      coil = true
      await shot(OUT_DIR, 'search-coil')
    }
    if (rr.phase === 'back' && prev !== 'back') backStart = rr.state.frames
    if (rr.phase === 'back' && backStart >= 0 && rr.state.frames === backStart + 22) {
      back = true
      await shot(OUT_DIR, 'back-off')
    }
    prev = rr.phase
  }
  console.log('round 1 idle:', JSON.stringify({ coil, back, frames: rr.state.frames, phase: rr.phase, bodyX: rr.bossX }))
}

/** The scripted round-2 approach in the browser, with the KeeperPlayer's own keys, up to the locked ring. */
async function round2Approach(onStep) {
  const p = new KeeperPlayer(36, true)
  let gx = -1
  let placed = -1
  let rr = await read()
  for (let i = 0; i < 500; i++) {
    const s = rr.state
    const keys = p.next(viewOf(rr, placed, gx))
    if (keys.echoPressed) {
      gx = s.x + 6
      placed = s.frames + 1
    } else if (s.echoes === 0) {
      gx = -1
      placed = -1
    }
    await applyKeys(keys)
    const before = s.frames
    rr = await nextStep(before)
    if (await onStep(rr)) break
  }
  return rr
}

// ---- a cage closed on nothing: the ring locks around Pip, he runs out, he scratches his head ----
await openRoom('&phase=2')
{
  const rr = await round2Approach(async (st) => st.phase === 'ring-stay')
  const ring = rr.ringX
  let shotDone = false
  for (let i = 0; i < 200 && !shotDone; i++) {
    // Run towards the room's middle, out of the cage (the ring locks where Pip stands, possibly clamped at a rock).
    const dir = ring >= 192 ? -1 : 1
    const moving = rr.phase === 'ring-stay' || rr.phase === 'cage-rise'
    await applyKeys({ left: moving && dir < 0, right: moving && dir > 0, jump: false, sprint: moving, echoHeld: false })
    const before = rr.state.frames
    const st = await nextStep(before)
    if (st.phase === 'scratch' && st.cageOn) {
      await shot(R2_DIR, 'cage-on-nothing')
      shotDone = true
      console.log('cage on nothing: scratch at frame', st.state.frames)
    }
  }
  if (!shotDone) console.log('cage on nothing: no scratch shot, ended at', rr.phase)
}

// ---- Pip hit: he stays in the ring and the hammer falls on him ----
await openRoom('&phase=2')
{
  const rr = await round2Approach(async (st) => st.phase === 'ring-stay')
  let shotDone = false
  for (let i = 0; i < 200 && !shotDone; i++) {
    await applyKeys({ left: false, right: false, jump: false, sprint: false, echoHeld: false })
    const before = rr.state.frames
    const st = await nextStep(before)
    if (st.phase === 'hammer-down' && st.hammerY >= 150) {
      await shot(R2_DIR, 'pip-hit')
      shotDone = true
      console.log('pip hit: hammer down at frame', st.state.frames)
    }
    if (st.state.deaths > 0) break
  }
  if (!shotDone) console.log('pip hit: no shot, ended at', rr.phase)
}

// ---- round 2 active: a player who never presses C. The ring follows with no ghost (JUMP THEN C),
// the lesson cage closes fast (14 f from lock to the walls' rise), the picture beside the cage shows
// Pip in it with his ghost outside, and the first blow on him costs nothing.
await openRoom('&phase=2')
{
  const seen = []
  let shotRing = false
  let shotClosing = false
  let shotHint = false
  let shotBlow = false
  let lockAt = -1
  let riseAt = -1
  let blowAt = -1
  let rr = await read()
  // The first frame of the round on the ?phase=2 link, and the third (the bubble's fade-in done).
  console.log('round 2 first frame (link):', JSON.stringify({ frames: rr.state.frames, phase: rr.phase, hint: rr.hint, refusal: rr.refusal, picture: rr.cageHint }))
  for (let i = 0; i < 3; i++) rr = await nextStep(rr.state.frames)
  await shot(R2_ACTIVE_DIR, 'round2-first-frames')
  for (let i = 0; i < 320 && !shotBlow; i++) {
    const before = rr.state.frames
    rr = await nextStep(before)
    if (rr.state.frames === before) continue
    if (!shotRing && rr.phase === 'ring-follow' && rr.ringOn && rr.state.frames >= 60 && rr.refusal === 'JUMP THEN C') {
      shotRing = true
      seen.push('ring-following')
      await shot(R2_ACTIVE_DIR, 'ring-following-no-ghost')
    }
    if (rr.phase === 'ring-stay' && lockAt < 0) lockAt = rr.state.frames
    if (!shotClosing && rr.phase === 'cage-rise' && rr.cageH > 0) {
      riseAt = rr.state.frames
      shotClosing = true
      seen.push('fast-cage-closing')
      await shot(R2_ACTIVE_DIR, 'fast-cage-closing')
    }
    if (!shotHint && rr.phase === 'hammer-up' && rr.cageHint) {
      shotHint = true
      seen.push('cage-hint')
      await shot(R2_ACTIVE_DIR, 'hint-picture-in-cage')
    }
    if (rr.phase === 'burst') {
      blowAt = rr.state.frames
      shotBlow = true
      seen.push('free-blow')
      await shot(R2_ACTIVE_DIR, 'free-blow')
    }
  }
  console.log('round 2 active:', JSON.stringify({ seen, lockToRise: riseAt - lockAt, riseToBlow: blowAt - riseAt, deaths: rr.state.deaths, power: rr.state.power }))
}

// ---- the ?phase=3 link: round 3 from its start (the wall beside the Keeper, the shutter shut).
await openRoom('&phase=3')
{
  const st = await read()
  console.log('phase=3 link:', JSON.stringify({ phase: st.phase, round: viewOf(st, -1, -1).round, shutterShut: st.shutterShut, wallOn: st.wallOn, wallX: st.wallX }))
}

await browser.close()
server.kill('SIGTERM')
process.exit(0)
