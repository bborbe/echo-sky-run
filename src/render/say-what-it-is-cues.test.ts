// The secret switch's first touch and the Nimbus glide hint, from the game's own fixed step through
// the shared cue facts (cue-facts.ts, the same function main.ts calls) and the juice to the switch's
// sunk plate, golden flash and the bubbles the painter draws — read off the canvas calls it hands out.
import { beforeAll, describe, expect, it } from 'vitest'
import { createSim, stepSim, type SimInput, type SimState } from '../game/sim.ts'
import { TILE } from '../physics/constants.ts'
import { NO_INPUT } from '../physics/player.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { INK } from './art/palette.ts'
import { stepSecretNimbus } from './cue-facts.ts'
import { missingGlyphs } from './art/font.ts'
import { NIMBUS_CUE_F, SECRET_FLASH_F, SECRET_FOUND_F, SECRET_FOUND_TEXT, Juice, nimbusGlideText, type StepFacts } from './juice.ts'
import { WorldPainter, SECRET_SWITCH_SINK_PX, type WorldState } from './world.ts'
import { DEFAULT_BINDINGS, rebind, type Bindings } from '../ui/bindings.ts'
import { controlName } from '../ui/gamepad.ts'
import { isPracticeStart } from '../debug/practice-start.ts'
import { findLevel } from '../levels/catalogue.ts'
import { recordFoundExit, secretExitFound } from '../levels/completion.ts'
import { secretLevelOpen, unlockSecretLevel } from '../levels/map.ts'
import { freshSave, loadSave, storeSave } from '../save/save.ts'

type Rect = { readonly x: number; readonly y: number; readonly w: number; readonly h: number; readonly style: string; readonly alpha: number }
type ImageCall = { readonly x: number; readonly y: number; readonly srcH: number | null; readonly h: number }
const rects: Rect[] = []
const images: ImageCall[] = []

function context(): CanvasRenderingContext2D {
  const target: Record<string, unknown> = {
    fillStyle: '',
    globalAlpha: 1,
    fillRect: (x: number, y: number, w: number, h: number): void => {
      if (Number(target.globalAlpha) <= 0) return
      rects.push({ x, y, w, h, style: String(target.fillStyle), alpha: Number(target.globalAlpha) })
    },
    drawImage: (img: { height: number }, ...a: number[]): void => {
      if (Number(target.globalAlpha) <= 0) return
      if (a.length > 4) images.push({ x: a[4], y: a[5], srcH: a[3], h: a[7] })
      else images.push({ x: a[0], y: a[1], srcH: null, h: img.height })
    },
    createLinearGradient: (): unknown => ({ addColorStop: (): void => {} }),
    createRadialGradient: (): unknown => ({ addColorStop: (): void => {} }),
    createImageData: (w: number, h: number): unknown => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    getImageData: (_x: number, _y: number, w: number, h: number): unknown => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
  }
  return new Proxy(target, { get: (o, key) => (key in o ? o[key as string] : (): void => {}) }) as unknown as CanvasRenderingContext2D
}

/** A secret switch one tile right of the spawn: walking right touches it once. */
const SWITCH_MAP = parseLevel(['..........', '..........', '..........', '.SX......F', '##########'])
/** Nimbus under the spawn: Pip falls onto it. */
const NIMBUS_MAP = parseLevel(['..S.......', '..........', '..n.......', '.F........', '##########'])
const IDLE: SimInput = { ...NO_INPUT, echoPressed: false }

function facts(over: Partial<StepFacts> = {}): StepFacts {
  return {
    inputDir: 0,
    grounded: true,
    wasGrounded: true,
    prevVy: 0,
    vx: 0,
    vy: 0,
    player: { x: 0, y: 0, w: 12, h: 14 },
    stomps: [],
    died: false,
    deathBox: { x: 0, y: 0, w: 12, h: 14 },
    deathSuper: false,
    bigHit: false,
    baronHit: false,
    echoPlaced: null,
    echoRefused: false,
    blockHit: null,
    pose: 'idle',
    poseFrame: 0,
    facing: 1,
    superForm: false,
    ...over,
  }
}

let painter: WorldPainter | null = null

/** One fixed step the way main.ts runs it: step, the shared cue facts, the juice. */
class Run {
  readonly sim: SimState
  readonly juice = new Juice()
  readonly secretKnown: boolean
  readonly isPad: boolean
  readonly bindings: Bindings
  constructor(map: ReturnType<typeof parseLevel>, options: { secretKnown?: boolean; isPad?: boolean; bindings?: Bindings } = {}) {
    this.sim = createSim(map)
    this.secretKnown = options.secretKnown ?? false
    this.isPad = options.isPad ?? false
    this.bindings = options.bindings ?? DEFAULT_BINDINGS
  }
  step(input: SimInput = IDLE): void {
    const switchBefore = this.sim.secretSwitchTouched
    const nimbusBefore = this.sim.nimbus.mounted
    stepSim(this.sim, input)
    const cues = stepSecretNimbus(
      { switchTouched: switchBefore, nimbusMounted: nimbusBefore },
      { switchTouched: this.sim.secretSwitchTouched, nimbusMounted: this.sim.nimbus.mounted, secretKnown: this.secretKnown },
    )
    this.juice.tick()
    this.juice.observe(
      facts({
        grounded: this.sim.player.grounded,
        secretTouched: cues.secretTouched,
        secretFound: cues.secretFound,
        nimbusMounted: cues.nimbusMounted,
        nimbusRiding: this.sim.nimbus.mounted,
      }),
    )
  }
}

function stateOf(run: Run): WorldState {
  const sim = run.sim
  return {
    map: sim.map,
    player: sim.player,
    prevX: sim.player.x,
    prevY: sim.player.y,
    echoes: sim.field.echoes,
    enemies: [],
    mushrooms: [],
    switches: sim.switches,
    nimbus: sim.nimbus,
    props: sim.props,
    frames: sim.frames,
    usedBlocks: sim.usedBlocks,
    tick: 0,
    alpha: 1,
    power: sim.power,
    invuln: 0,
    checkpointClaimed: false,
    respawnX: 0,
    superCheckpoint: sim.superCheckpoint,
    secretSwitchDown: sim.secretSwitchTouched,
    jumpKey: controlName(run.isPad, run.bindings, 'jump'),
    pose: 'idle',
    poseFrame: 0,
    facing: 1,
    juice: run.juice,
  }
}

function draw(state: WorldState): WorldPainter {
  if (painter === null) painter = new WorldPainter(INK)
  rects.length = 0
  images.length = 0
  painter.draw(context(), 398, 0, 0, state)
  return painter
}

/** The switch tile (col 2, row 3) in world pixels: its top-left and floor. */
const SWITCH_X = 2 * TILE
const SWITCH_TOP = 3 * TILE
const SWITCH_FLOOR = 4 * TILE

/** The switch image blits drawn at the switch's cell: the clipped plate when sunk, the full plate when up. */
function switchBlits(): ImageCall[] {
  return images.filter((i) => i.x === SWITCH_X && i.y >= SWITCH_TOP && i.y < SWITCH_FLOOR)
}

/** The golden flash fills round the switch's centre. */
function flashRects(): Rect[] {
  return rects.filter((r) => r.style === INK.brassLight || r.style === INK.white).filter((r) => r.x >= SWITCH_X && r.x <= SWITCH_X + TILE && r.y >= SWITCH_TOP && r.y <= SWITCH_FLOOR)
}

/** The glyph images drawn on one row of a bubble. */
function glyphsAt(y: number, box: { x: number; w: number }): number {
  return images.filter((img) => img.y === y && img.x >= box.x && img.x < box.x + box.w).length
}

beforeAll(() => {
  ;(globalThis as unknown as { document: unknown }).document = {
    createElement: () => ({ width: 0, height: 0, getContext: () => context() }),
  }
})

describe('the secret switch’s first touch, from the real step to the drawn switch and bubble', () => {
  it('sinks the plate, flashes gold and says SECRET LEVEL FOUND when the exit was not known', () => {
    const run = new Run(SWITCH_MAP, { secretKnown: false })
    // Before the touch the plate stands whole on its cell.
    const up = draw(stateOf(run))
    expect(up.secretCue()).toBeNull()
    expect(switchBlits().map((b) => [b.srcH, b.h])).toEqual([[null, TILE]])
    for (let i = 0; i < 60 && !run.sim.secretSwitchTouched; i++) run.step({ ...IDLE, right: true })
    expect(run.sim.secretSwitchTouched).toBe(true)
    expect([run.juice.secretFlash, run.juice.secretCue]).toEqual([SECRET_FLASH_F, SECRET_FOUND_F])
    draw(stateOf(run))
    // The plate is sunk by SECRET_SWITCH_SINK_PX, its foot clipped, and the flash plays round it.
    expect(switchBlits().map((b) => [b.y, b.srcH, b.h])).toEqual([[SWITCH_TOP + SECRET_SWITCH_SINK_PX, TILE - SECRET_SWITCH_SINK_PX, TILE - SECRET_SWITCH_SINK_PX]])
    expect(flashRects().length).toBeGreaterThan(0)
    expect(flashRects().some((r) => r.style === INK.brassLight)).toBe(true)
    expect(flashRects().some((r) => r.style === INK.white)).toBe(true)
    // The bubble fades in over 3 frames: draw it at full opacity.
    for (let i = 0; i < 3; i++) run.step()
    const shown = draw(stateOf(run))
    // SECRET LEVEL FOUND, in the brass bubble FLAG MAKES YOU BIG uses, with every glyph drawn.
    const box = shown.secretCue()!
    expect(box.text).toBe(SECRET_FOUND_TEXT)
    expect(glyphsAt(box.y + 3, box)).toBe(SECRET_FOUND_TEXT.length)
    expect(rects.some((r) => r.style === INK.brass && r.w === box.w && r.h === box.h)).toBe(true)
    expect(flashRects().length).toBeGreaterThan(0)
    // It stays sunk on later frames, and the flash and message run out on their own clocks.
    for (let i = 0; i < SECRET_FLASH_F - 3; i++) run.step()
    expect(run.juice.secretFlash).toBe(0)
    expect(run.juice.secretCue).toBe(SECRET_FOUND_F - SECRET_FLASH_F)
    const later = draw(stateOf(run))
    expect(switchBlits().map((b) => [b.y, b.srcH])).toEqual([[SWITCH_TOP + SECRET_SWITCH_SINK_PX, TILE - SECRET_SWITCH_SINK_PX]])
    expect(flashRects()).toHaveLength(0)
    expect(later.secretCue()?.text).toBe(SECRET_FOUND_TEXT)
  })

  it('a save that already knows the exit gets the sunk plate and the flash, and no message', () => {
    const run = new Run(SWITCH_MAP, { secretKnown: true })
    for (let i = 0; i < 60 && !run.sim.secretSwitchTouched; i++) run.step({ ...IDLE, right: true })
    expect(run.sim.secretSwitchTouched).toBe(true)
    expect([run.juice.secretFlash, run.juice.secretCue]).toEqual([SECRET_FLASH_F, 0])
    const p = draw(stateOf(run))
    expect(p.secretCue()).toBeNull()
    expect(switchBlits().map((b) => b.srcH)).toEqual([TILE - SECRET_SWITCH_SINK_PX])
    expect(flashRects().length).toBeGreaterThan(0)
  })

  it('still flashes under reduced motion, and counts the flash down', () => {
    const run = new Run(SWITCH_MAP, { secretKnown: false })
    run.juice.reducedMotion = true
    for (let i = 0; i < 60 && !run.sim.secretSwitchTouched; i++) run.step({ ...IDLE, right: true })
    expect(run.juice.secretFlash).toBe(SECRET_FLASH_F)
    draw(stateOf(run))
    expect(flashRects().length).toBeGreaterThan(0)
    for (let i = 0; i < SECRET_FLASH_F; i++) run.step()
    expect(run.juice.secretFlash).toBe(0)
    expect(run.juice.secretCue).toBe(SECRET_FOUND_F - SECRET_FLASH_F)
  })
})

describe('the Nimbus glide hint, from the real mount to the drawn bubble', () => {
  it('shows HOLD <jump key> TO GLIDE on the step Pip gets on, with the bound key’s name, and not again while riding', () => {
    expect(nimbusGlideText(controlName(false, DEFAULT_BINDINGS, 'jump'))).toBe('HOLD SPACE TO GLIDE')
    const run = new Run(NIMBUS_MAP)
    let mountStep = -1
    for (let i = 0; i < 120 && mountStep < 0; i++) {
      const before = run.sim.nimbus.mounted
      run.step()
      if (!before && run.sim.nimbus.mounted) mountStep = i
    }
    expect(mountStep).toBeGreaterThanOrEqual(0)
    expect(run.juice.nimbusCue).toBe(NIMBUS_CUE_F)
    for (let i = 0; i < 3; i++) run.step()
    const p = draw(stateOf(run))
    const box = p.nimbusCue()!
    expect(box.text).toBe('HOLD SPACE TO GLIDE')
    expect(glyphsAt(box.y + 3, box)).toBe('HOLD SPACE TO GLIDE'.length)
    expect(rects.some((r) => r.style === INK.brass && r.w === box.w && r.h === box.h)).toBe(true)
    // The words are built when drawn from the jump control in hand: a rebind or another device
    // changes them at once, without a new mount.
    const rebound = draw({ ...stateOf(run), jumpKey: 'A' })
    expect(rebound.nimbusCue()?.text).toBe('HOLD A TO GLIDE')
    const relaid = draw({ ...stateOf(run), jumpKey: 'K' })
    expect(relaid.nimbusCue()?.text).toBe('HOLD K TO GLIDE')
    // The steps while he rides raise no second hint.
    for (let i = 0; i < 10; i++) run.step()
    expect(run.juice.nimbusCue).toBe(NIMBUS_CUE_F - 13)
  })

  it('never shows on a level without Nimbus', () => {
    const run = new Run(parseLevel(['..........', '..........', '..........', '.S.......F', '##########']))
    for (let i = 0; i < 60; i++) run.step({ ...IDLE, right: true })
    expect(run.juice.nimbusCue).toBe(0)
    expect(draw(stateOf(run)).nimbusCue()).toBeNull()
  })
})

describe('the secret message through the real save: once per save for 1-S', () => {
  const storage = () => {
    const data = new Map<string, string>()
    return {
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => {
        data.set(k, v)
      },
    }
  }
  const touch = (secretKnown: boolean) =>
    stepSecretNimbus(
      { switchTouched: false, nimbusMounted: false },
      { switchTouched: true, nimbusMounted: false, secretKnown },
    )

  it('says SECRET LEVEL FOUND on the first switch, and the other level’s switch does not say it again', () => {
    const store = storage()
    storeSave(store, freshSave())
    let save = loadSave(store)
    expect(secretLevelOpen(save)).toBe(false)
    // The first touch (in 1-3) really opens the secret level: the message shows, and the shell
    // records the exit and unlocks 1-S in the real save.
    expect(touch(secretLevelOpen(save)).secretFound).toBe(true)
    save = unlockSecretLevel(recordFoundExit(save, '1-3'))
    storeSave(store, save)
    // The save round-trips through the real storage key.
    const reloaded = loadSave(store)
    expect(secretLevelOpen(reloaded)).toBe(true)
    expect(secretExitFound(reloaded, findLevel('1-3')!)).toBe(true)
    expect(secretExitFound(reloaded, findLevel('1-4')!)).toBe(false)
    // Touching 1-4's switch now finds the exit, but 1-S was already open: no message, and the
    // flash and chime still happen (the touch is still the run's first).
    const second = touch(secretLevelOpen(reloaded))
    expect(second.secretFound).toBe(false)
    expect(second.secretTouched).toBe(true)
    const after = unlockSecretLevel(recordFoundExit(reloaded, '1-4'))
    storeSave(store, after)
    const twice = loadSave(store)
    expect(secretExitFound(twice, findLevel('1-3')!)).toBe(true)
    expect(secretExitFound(twice, findLevel('1-4')!)).toBe(true)
    expect(secretLevelOpen(twice)).toBe(true)
  })

  it('opens the secret level the same way when 1-4 is touched first', () => {
    const store = storage()
    storeSave(store, freshSave())
    const save = loadSave(store)
    expect(touch(secretLevelOpen(save)).secretFound).toBe(true)
    const after = unlockSecretLevel(recordFoundExit(save, '1-4'))
    storeSave(store, after)
    const reloaded = loadSave(store)
    expect(secretLevelOpen(reloaded)).toBe(true)
    expect(secretExitFound(reloaded, findLevel('1-4')!)).toBe(true)
    // 1-3's switch later does not say it again.
    expect(touch(secretLevelOpen(reloaded)).secretFound).toBe(false)
  })

  it('a save with no unlock list already knows the secret level, so it never says it', () => {
    const untracked = { ...freshSave() }
    delete (untracked as { unlockedLevels?: readonly string[] }).unlockedLevels
    expect(secretLevelOpen(untracked)).toBe(true)
    expect(touch(secretLevelOpen(untracked)).secretFound).toBe(false)
    expect(touch(secretLevelOpen(untracked)).secretTouched).toBe(true)
  })

  it('never says it in a practice start, though the flash and the chime stay, and records nothing', () => {
    const practice = isPracticeStart({
      spawn: true, echoPose: false, freeze: false, fixture: false, phase: false, autopilot: false, agent: false, imperfect: false, bonusPreview: false,
    })
    expect(practice).toBe(true)
    const store = storage()
    storeSave(store, freshSave())
    const save = loadSave(store)
    // A practice start records nothing, so the save still has no secret level; the message is off
    // anyway, while the touch still flashes and chimes.
    const touchPractice = stepSecretNimbus(
      { switchTouched: false, nimbusMounted: false },
      { switchTouched: true, nimbusMounted: false, secretKnown: secretLevelOpen(save) || practice },
    )
    expect(touchPractice.secretTouched).toBe(true)
    expect(touchPractice.secretFound).toBe(false)
    expect(secretLevelOpen(loadSave(store))).toBe(false)
  })
})

describe('the glide hint names the device in use and follows a rebind', () => {
  it('names the bound keyboard key, follows a rebind, and names the pad button when a pad is in use', () => {
    expect(controlName(false, DEFAULT_BINDINGS, 'jump')).toBe('SPACE')
    expect(nimbusGlideText(controlName(false, DEFAULT_BINDINGS, 'jump'))).toBe('HOLD SPACE TO GLIDE')
    const rebound = rebind(DEFAULT_BINDINGS, 'jump', ['KeyK'])
    expect(controlName(false, rebound, 'jump')).toBe('K')
    expect(nimbusGlideText(controlName(false, rebound, 'jump'))).toBe('HOLD K TO GLIDE')
    expect(controlName(true, DEFAULT_BINDINGS, 'jump')).toBe('A')
    expect(nimbusGlideText(controlName(true, DEFAULT_BINDINGS, 'jump'))).toBe('HOLD A TO GLIDE')
    for (const text of ['HOLD SPACE TO GLIDE', 'HOLD K TO GLIDE', 'HOLD A TO GLIDE']) {
      expect(missingGlyphs(text), text).toEqual([])
    }
  })

  it('shows the pad’s button on a real mount with a pad, and a rebound key with the keyboard', () => {
    for (const [options, expected] of [
      [{ isPad: true }, 'HOLD A TO GLIDE'],
      [{ bindings: rebind(DEFAULT_BINDINGS, 'jump', ['KeyK']) }, 'HOLD K TO GLIDE'],
    ] as const) {
      const run = new Run(NIMBUS_MAP, options)
      for (let i = 0; i < 120 && !run.sim.nimbus.mounted; i++) run.step()
      expect(run.sim.nimbus.mounted).toBe(true)
      for (let i = 0; i < 3; i++) run.step()
      expect(draw(stateOf(run)).nimbusCue()?.text).toBe(expected)
    }
  })
})

describe('a queued glide hint is not visible and does not count as shown', () => {
  it('draws the secret bubble first while the hint waits, and the hint only after', () => {
    const run = new Run(NIMBUS_MAP)
    // Queue the hint behind the secret-found bubble on the same step, riding Nimbus.
    run.juice.observe(facts({
      secretTouched: true, secretFound: true,
      nimbusMounted: true, nimbusRiding: true,
    }))
    expect(run.juice.secretCue).toBe(SECRET_FOUND_F)
    expect(run.juice.nimbusCue).toBe(NIMBUS_CUE_F)
    const queued = draw(stateOf(run))
    expect(queued.secretCue()?.text).toBe(SECRET_FOUND_TEXT)
    expect(queued.nimbusCue()).toBeNull()
    // The hint's clock stands still while it is queued: it has not been shown.
    for (let i = 0; i < 10; i++) {
      run.juice.tick()
      run.juice.observe(facts({ nimbusRiding: true }))
    }
    expect(run.juice.nimbusCue).toBe(NIMBUS_CUE_F)
    // After the secret message runs out, the hint comes up and is drawn.
    for (let i = 0; i < SECRET_FOUND_F - 10; i++) {
      run.juice.tick()
      run.juice.observe(facts({ nimbusRiding: true }))
    }
    expect(run.juice.secretCue).toBe(0)
    run.juice.tick()
    run.juice.observe(facts({ nimbusRiding: true }))
    const shown = draw(stateOf(run))
    expect(shown.nimbusCue()?.text).toBe('HOLD SPACE TO GLIDE')
    expect(shown.secretCue()).toBeNull()
  })
})
