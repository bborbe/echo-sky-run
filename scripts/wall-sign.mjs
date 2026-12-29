// The sign of an Echo a wall refuses, in the real game: a real C key in the air beside a wall. Run by the
// browser check (e2e.mjs), or alone against a served build, on a slowed processor if asked:
//
//   E2E_URL=http://localhost:4173/echo-sky-run/ SLOW=6 node scripts/wall-sign.mjs

import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright'
import { ECHO_REFUSED_F } from '../src/render/juice.ts'

const JUMPS = 6

/**
 * The old 1-2 with Pip against its left wall. The Echo is wider than he is, so the wall refuses it at every
 * height of the jump, and a key that arrives late on a slow machine still arrives at a refused spot. Only
 * one that arrives after he has landed proves nothing (it is told to jump), and then he jumps again.
 * `loaded` runs once the page and its sounds are ready.
 */
export async function pressBesideWall(page, url, loaded = async () => {}) {
  await page.goto(`${url}?audiolog=1&level=test-old-1-2&x=17&y=242`, { waitUntil: 'load' })
  await page.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 60000 })
  // A real key unlocks the sound.
  await page.keyboard.press('ArrowLeft')
  await page.waitForFunction(() => window.__echoSkyRun.audio().ready, null, { timeout: 60000 })
  await loaded()
  await page.evaluate(() => {
    const game = window.__echoSkyRun
    const seen = { sign: null, red: 0, gone: false, echoes: 0, cue: null, painted: false }
    window.__wallSeen = seen
    // True when the bubble the state names is painted on the canvas: the box's first row is one
    // opaque rim colour (refusal red, or the level palette's brass for the flag reason) and the
    // panel fill (#1C1826) is painted inside it. Palette-independent: brass differs per level.
    const paintedBubble = (cue) => {
      if (cue === null || cue.active !== true || cue.w < 8 || cue.h < 8) return false
      const { data, width } = document
        .querySelector('#game')
        .getContext('2d')
        .getImageData(Math.round(cue.x - game.drawnCameraX()), Math.round(cue.y - game.drawnCameraY()), cue.w, cue.h)
      const rim = [data[0], data[1], data[2], data[3]]
      if (rim[3] !== 255) return false
      if (rim[0] === 0x1c && rim[1] === 0x18 && rim[2] === 0x26) return false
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
      return rimRow === width && panel > 0 && letters >= 10
    }
    // Every drawn frame: the first one with the sign, and what the canvas shows at its plate then.
    // The bubble fades in over its first 3 frames, so its painted check is taken 5 frames later.
    let paintedAt = -1
    const look = () => {
      const sign = game.wallSign()
      seen.echoes = Math.max(seen.echoes, game.state().echoes)
      if (sign !== null && seen.sign === null) {
        seen.sign = sign
        const cue = game.refusalCue()
        seen.cue = cue?.active === true ? cue.text : null
        paintedAt = 5
        const part = sign.parts[0]
        const x = Math.round(part.x + part.w) - 14 - Math.round(game.drawnCameraX())
        const y = Math.round(part.y + part.h / 2) - 7 - Math.round(game.drawnCameraY())
        const { data } = document.querySelector('#game').getContext('2d').getImageData(x, y, 15, 15)
        for (let i = 0; i < data.length; i += 4) {
          if (Math.abs(data[i] - 0xff) + Math.abs(data[i + 1] - 0x5a) + Math.abs(data[i + 2] - 0x4d) < 12) seen.red++
        }
      }
      if (paintedAt > 0) {
        paintedAt -= 1
        if (paintedAt === 0) seen.painted = paintedBubble(game.refusalCue())
      }
      if (sign === null && seen.sign !== null) seen.gone = true
      requestAnimationFrame(look)
    }
    requestAnimationFrame(look)
  })
  let refuseSounds = 0
  let placeSounds = 0
  let jumps = 0
  let signed = false
  while (!signed && jumps < JUMPS) {
    jumps += 1
    // The bubble of a press that came too late has to be gone before the next one is judged.
    await page.waitForFunction(() => window.__echoSkyRun.state().grounded && window.__echoSkyRun.refusalCue()?.active !== true, null, { timeout: 30000 })
    const from = await page.evaluate(() => window.__echoSkyRun.audio().log.length)
    await page.keyboard.down('Space')
    const rising = await page.waitForFunction(() => !window.__echoSkyRun.state().grounded, null, { timeout: 5000 }).then(
      () => true,
      () => false,
    )
    if (rising) await page.keyboard.press('KeyC')
    await page.keyboard.up('Space')
    if (!rising) continue
    // The press is answered by the sound, whatever the picture does; the sign is up on that very frame.
    await page
      .waitForFunction((n) => window.__echoSkyRun.audio().log.slice(n).some((e) => e.event.startsWith('echo-')), from, { timeout: 10000 })
      .catch(() => {})
    // Long enough for a second sound, a late Echo and the end of the sign (75 frames and its fade).
    await page.evaluate(async () => {
      const game = window.__echoSkyRun
      const until = game.state().frames + 90
      const deadline = performance.now() + 20000
      while (game.state().frames < until && performance.now() < deadline) await new Promise((r) => requestAnimationFrame(r))
    })
    const heard = await page.evaluate((n) => window.__echoSkyRun.audio().log.slice(n).filter((e) => e.event.startsWith('echo-')), from)
    refuseSounds = heard.filter((e) => e.event === 'echo-refuse' && e.played).length
    placeSounds = heard.filter((e) => e.event === 'echo-place').length
    signed = await page.evaluate(() => window.__wallSeen.sign !== null)
  }
  return { ...(await page.evaluate(() => window.__wallSeen)), jumps, refuseSounds, placeSounds }
}

/** Step by step, where the wall would refuse too: a press on the ground, and one in the air with the charge spent. */
export async function pressForOtherReasons(page, url) {
  await page.goto(`${url}?level=test-old-1-2&x=78&y=242`, { waitUntil: 'load' })
  await page.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 60000 })
  return page.evaluate(async () => {
    const game = window.__echoSkyRun
    // True when the bubble the state names is painted on the canvas: the box's first row is one
    // opaque rim colour (refusal red, or the level palette's brass for the flag reason) and the
    // panel fill (#1C1826) is painted inside it. Palette-independent: brass differs per level.
    const paintedBubble = (cue) => {
      if (cue === null || cue.active !== true || cue.w < 8 || cue.h < 8) return false
      const { data, width } = document
        .querySelector('#game')
        .getContext('2d')
        .getImageData(Math.round(cue.x - game.drawnCameraX()), Math.round(cue.y - game.drawnCameraY()), cue.w, cue.h)
      const rim = [data[0], data[1], data[2], data[3]]
      if (rim[3] !== 255) return false
      if (rim[0] === 0x1c && rim[1] === 0x18 && rim[2] === 0x26) return false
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
      return rimRow === width && panel > 0 && letters >= 10
    }
    // The seam steps do not draw, so let the bubble's 3-frame fade-in finish, hold the loop, let a
    // frame paint, then read the painted bubble.
    const said = async () => {
      for (let i = 0; i < 4; i++) game.step({})
      game.hold()
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
      const cue = game.refusalCue()
      return { sign: game.wallSign() !== null, cue: cue?.active === true ? cue.text : null, painted: paintedBubble(cue) }
    }
    for (let i = 0; i < 5; i++) game.step({})
    game.step({ echoPressed: true })
    const ground = await said()
    for (let i = 0; i < 80; i++) game.step({})
    /** The tenth step of a jump is beside the wall. With `spend`, the third has left an Echo below it. */
    const jump = async (spend) => {
      for (let i = 0; i < 10; i++) game.step({ jump: true, jumpPressed: i === 0, echoPressed: spend && i === 3 })
      const { airCharges } = game.state()
      game.step({ jump: true, echoPressed: true })
      return { airCharges, ...(await said()) }
    }
    const wall = await jump(false)
    for (let i = 0; i < 120; i++) game.step({})
    return { ground, wall, spent: await jump(true) }
  })
}

/** In 1-S an Echo lives longer than elsewhere: a press beside its left wall, and a good one right after it. */
export async function pressTwiceInTheVault(page, url) {
  await page.goto(`${url}?level=1-S`, { waitUntil: 'load' })
  await page.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 60000 })
  return page.evaluate(() => {
    const game = window.__echoSkyRun
    game.reset()
    for (let i = 0; i < 60; i++) game.step({ left: true })
    for (let i = 0; i < 6; i++) game.step({ jump: true, jumpPressed: i === 0, right: true, sprint: true })
    game.step({ jump: true, right: true, sprint: true, echoPressed: true })
    const refused = { sign: game.wallSign() !== null, echoes: game.state().echoes }
    for (let i = 0; i < 14; i++) game.step({ jump: true, right: true, sprint: true })
    const between = game.wallSign() !== null
    game.step({ jump: true, right: true, sprint: true, echoPressed: true })
    return { refused, between, placed: { sign: game.wallSign() !== null, echoes: game.state().echoes } }
  })
}

/**
 * Where a room has a number of Echoes: on its last platform, falling past the edge, once with one left and
 * once with none. The spent ones have faded, so the key is no warp, and the way on needs no Echo, so the
 * room does not start over.
 */
export async function pressWithoutSupply(page, url) {
  const press = async (spend) => {
    await page.goto(`${url}?level=test-fair-warp&x=1960&y=34`, { waitUntil: 'load' })
    await page.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 60000 })
    return page.evaluate(async (spend) => {
      const game = window.__echoSkyRun
      // True when the bubble the state names is painted on the canvas: the box's first row is one
      // opaque rim colour and the panel fill (#1C1826) is painted inside it.
      const paintedBubble = (cue) => {
        if (cue === null || cue.active !== true || cue.w < 8 || cue.h < 8) return false
        const { data, width } = document
          .querySelector('#game')
          .getContext('2d')
          .getImageData(Math.round(cue.x - game.drawnCameraX()), Math.round(cue.y - game.drawnCameraY()), cue.w, cue.h)
        const rim = [data[0], data[1], data[2], data[3]]
        if (rim[3] !== 255) return false
        if (rim[0] === 0x1c && rim[1] === 0x18 && rim[2] === 0x26) return false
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
        return rimRow === width && panel > 0 && letters >= 10
      }
      const EDGE = 119 * 16
      for (let i = 0; i < 20; i++) game.step({})
      for (let n = 0; n < spend; n++) {
        for (let i = 0; i < 12; i++) game.step({ jump: true, jumpPressed: i === 0, echoPressed: i === 10 })
        // On the Echo until it fades, then down to the floor for the next charge.
        for (let i = 0; i < 300; i++) game.step({})
      }
      for (let i = 0; i < 200 && game.state().y < 38; i++) game.step({ left: game.state().x + 12 > EDGE })
      const { echoesLeft, airCharges, echoes, x, y } = game.state()
      game.step({ echoPressed: true })
      // Let the bubble's 3-frame fade-in finish, then hold the loop so a frame paints.
      for (let i = 0; i < 4; i++) game.step({})
      game.hold()
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
      const cue = game.refusalCue()
      return {
        echoesLeft, airCharges, echoes, x, y,
        sign: game.wallSign() !== null,
        cue: cue?.active === true ? cue.text : null,
        painted: paintedBubble(cue),
      }
    }, spend)
  }
  return { left: await press(1), spent: await press(2) }
}

/** At the start of a finished level with a ghost lamp: C before the lamp is touched, which names the lamp. */
export async function pressBeforeTheLamp(page, url) {
  await page.goto(`${url}?level=5-2`, { waitUntil: 'load' })
  await page.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 60000 })
  return page.evaluate(() => {
    const game = window.__echoSkyRun
    const said = () => (game.refusalCue()?.active === true ? game.refusalCue().text : null)
    for (let i = 0; i < 400 && game.state().echoRoom < 0; i++) game.step({ right: true })
    for (let i = 0; i < 40; i++) game.step({})
    const { lampGhost, echoesLeft, echoRoom } = game.state()
    game.step({ echoPressed: true })
    return { lampGhost, echoesLeft, echoRoom, cue: said() }
  })
}

/** The pad and its buttons, stubbed before the page's own scripts run (headless Chromium has no pad). */
const PAD_STUB = () => {
  window.__pads = []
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
  Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: () => window.__pads })
}

/**
 * 1-B, a fake clock and real keys or pad: small Pip walks into the arena, the Baron's slam kills him, and
 * the death pop holds the world. A press made during the hold stays quiet on the first step after it; a
 * fresh press on the first step after the next death shows the wall's NO ROOM mark, its bubble at full
 * strength and painted, on the step it is refused. `device` is 'keyboard' (C) or 'pad' (RT).
 */
export async function pressAfterDeath(browser, url, device) {
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } })
  const errors = []
  page.on('pageerror', (err) => errors.push(`${device}: ${err}`))
  page.on('console', (msg) => msg.type() === 'error' && errors.push(`${device}: ${msg.text()}`))
  await page.addInitScript(PAD_STUB)
  await page.clock.install({ time: 0 })
  await page.goto(`${url}?level=1-B`, { waitUntil: 'load' })
  await page.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
  await page.clock.pauseAt(60000)
  await page.evaluate(() => {
    const api = window.__echoSkyRun
    api.hideControls()
    api.skipEntrance()
    // Into the arena with seam steps, where the Baron's slam reaches small Pip; the real frame loop then runs.
    for (let i = 0; i < 400 && api.state().x < 110; i++) api.step({ right: true })
    api.resume()
  })
  const read = () =>
    page.evaluate(() => {
      const api = window.__echoSkyRun
      const s = api.state()
      const j = api.juice()
      const cue = api.refusalCue()
      return {
        frames: s.frames,
        deaths: s.deaths,
        deathHold: j.deathHold,
        grounded: s.grounded,
        echoes: s.echoes,
        wall: api.wallSign() !== null,
        cue: cue?.active === true ? cue.text : null,
        refusedCue: j.refusedCue,
      }
    })
  let now = await read()
  const next = async () => {
    await page.clock.runFor(16)
    now = await read()
    return now
  }
  // A press the shell sees on one frame: the keyboard's own keydown, or the pad held across one poll.
  const pressDown = async () => {
    if (device === 'pad') await page.evaluate(() => { window.__pads = [window.__makePad([7])] })
    else await page.keyboard.down('KeyC')
  }
  const pressUp = async () => {
    if (device === 'pad') await page.evaluate(() => { window.__pads = [window.__makePad()] })
    else await page.keyboard.up('KeyC')
  }
  // The first death: the slam catches small Pip inside the arena, and the pop holds the world.
  let f = 0
  while (now.deaths === 0 && f++ < 1200) await next()
  const deathFrame = now.frames
  const popHeld = now.deathHold > 0
  // A press made during the hold: the pad must be seen by one poll, so it stays down over one held frame.
  await pressDown()
  if (device === 'pad') {
    await next()
    await pressUp()
  } else await pressUp()
  // The first step after the hold is the respawn step; watch it and the few after it for any mark or bubble.
  f = 0
  while (now.frames === deathFrame && f++ < 40) await next()
  const queuedSteps = []
  for (let i = 0; i < 4; i++) {
    queuedSteps.push({ wall: now.wall, cue: now.cue, refusedCue: now.refusedCue, echoes: now.echoes })
    await next()
  }
  const queued = {
    deaths: 1,
    popHeld,
    quiet: queuedSteps.every((s) => !s.wall && s.cue === null && s.refusedCue === 0 && s.echoes === 0),
    steps: queuedSteps,
  }
  // The second death: the pop runs out, and a fresh press lands on the first step after the hold.
  f = 0
  while (now.deaths === 1 && f++ < 1200) await next()
  f = 0
  while (now.deathHold > 0 && f++ < 40) await next()
  const heldOut = now.frames
  await pressDown()
  const freshSteps = []
  for (let i = 0; i < 4; i++) {
    await next()
    freshSteps.push({ frames: now.frames - heldOut, grounded: now.grounded, wall: now.wall, cue: now.cue, refusedCue: now.refusedCue, echoes: now.echoes })
    if (device === 'pad' && i === 0) await pressUp()
  }
  if (device !== 'pad') await pressUp()
  const shown = freshSteps.find((s) => s.cue !== null) ?? null
  const painted = await page.evaluate(() => {
    const api = window.__echoSkyRun
    const cue = api.refusalCue()
    if (cue === null || cue.active !== true) return null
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
    return { rimAlpha: rim[3], rimRow, width, panel, letters }
  })
  await page.close()
  return { queued, fresh: shown, freshSteps, painted, errors }
}

export const DEATH_PRESS_RULE =
  '1-B: a C press queued during the death pop leaves no NO ROOM mark or bubble on the first step after it; a fresh press on the first step after a death shows the mark, NO ROOM at full strength and painted, on the step it is refused'
export const holdsDeathPressRule = (r) =>
  r.errors.length === 0 &&
  r.queued.deaths === 1 && r.queued.popHeld && r.queued.quiet &&
  r.fresh !== null && r.fresh.frames <= 2 && !r.fresh.grounded && r.fresh.wall && r.fresh.cue === 'NO ROOM' &&
  r.fresh.refusedCue === ECHO_REFUSED_F && r.fresh.echoes === 0 &&
  r.painted !== null && r.painted.rimAlpha === 255 && r.painted.rimRow === r.painted.width && r.painted.panel > 0 && r.painted.letters >= 10

export const LAMP_SIGN_RULE = 'C with empty hands while the lamp burns names the lamp, in a finished level too'
export const holdsLampSignRule = (r) => r.lampGhost === 'home' && r.echoesLeft === 0 && r.cue === 'TOUCH THE LAMP'

export const SUPPLY_SIGN_RULE = 'with the room\'s Echoes used up the wall gets no blame; with one left it does, and says NO ROOM painted'
export const holdsSupplySignRule = (r) =>
  r.left.echoesLeft === 1 && r.left.sign && r.left.cue === 'NO ROOM' && r.left.painted && r.spent.echoesLeft === 0 && !r.spent.sign && r.spent.cue === 'NO ECHOES'

export const VAULT_SIGN_RULE = 'in 1-S too the wall sign goes at once when the next press places an Echo'
export const holdsVaultSignRule = (r) => r.refused.sign && r.refused.echoes === 0 && r.between && !r.placed.sign && r.placed.echoes === 1

export const WALL_SIGN_RULE =
  'a real C key in the air beside a wall is refused: the sign is on the canvas on that frame, the bubble says NO ROOM and is painted, the refuse sound comes once, no Echo'
export const holdsWallSignRule = (r) =>
  r.sign !== null && r.sign.parts.length === 1 && r.red > 20 && r.gone && r.cue === 'NO ROOM' && r.painted === true && r.echoes === 0 && r.refuseSounds === 1 && r.placeSounds === 0

export const OTHER_REASONS_RULE =
  'the wall sign is for the wall alone: on the ground it is JUMP THEN C, with the charge spent TOUCH THE GROUND, both painted; beside a wall NO ROOM painted'
export const holdsOtherReasonsRule = (r) =>
  !r.ground.sign && r.ground.cue === 'JUMP THEN C' && r.ground.painted && r.wall.sign && r.wall.cue === 'NO ROOM' && r.wall.painted && r.spent.airCharges === 0 && !r.spent.sign && r.spent.cue === 'TOUCH THE GROUND' && r.spent.painted

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const url = process.env.E2E_URL || 'http://localhost:4173/echo-sky-run/'
  const browser = await chromium.launch({ args: ['--mute-audio'] })
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } })
  const cdp = await page.context().newCDPSession(page)
  const slowTo = (rate) => cdp.send('Emulation.setCPUThrottlingRate', { rate })
  const wall = await pressBesideWall(page, url, () => slowTo(Number(process.env.SLOW ?? 1)))
  await slowTo(1)
  const other = await pressForOtherReasons(page, url)
  const vault = await pressTwiceInTheVault(page, url)
  const supply = await pressWithoutSupply(page, url)
  const lamp = await pressBeforeTheLamp(page, url)
  const afterDeath = await pressAfterDeath(browser, url, 'keyboard')
  const afterDeathPad = await pressAfterDeath(browser, url, 'pad')
  await browser.close()
  const results = [
    [holdsWallSignRule(wall), WALL_SIGN_RULE, wall],
    [holdsOtherReasonsRule(other), OTHER_REASONS_RULE, other],
    [holdsVaultSignRule(vault), VAULT_SIGN_RULE, vault],
    [holdsSupplySignRule(supply), SUPPLY_SIGN_RULE, supply],
    [holdsLampSignRule(lamp), LAMP_SIGN_RULE, lamp],
    [holdsDeathPressRule(afterDeath), `keyboard: ${DEATH_PRESS_RULE}`, afterDeath],
    [holdsDeathPressRule(afterDeathPad), `pad: ${DEATH_PRESS_RULE}`, afterDeathPad],
  ]
  for (const [ok, rule, seen] of results) console.log(`${ok ? 'PASS' : 'FAIL'}  ${rule}: ${JSON.stringify(seen)}`)
  process.exit(results.every(([ok]) => ok) ? 0 : 1)
}
