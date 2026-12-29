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
import { NIMBUS_CUE_F, SECRET_FLASH_F, SECRET_FOUND_F, SECRET_FOUND_TEXT, Juice, nimbusGlideText, type StepFacts } from './juice.ts'
import { WorldPainter, SECRET_SWITCH_SINK_PX, type WorldState } from './world.ts'
import { keyName, DEFAULT_BINDINGS } from '../ui/bindings.ts'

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
  constructor(map: ReturnType<typeof parseLevel>, readonly exitKnown = false) {
    this.sim = createSim(map)
  }
  step(input: SimInput = IDLE): void {
    const switchBefore = this.sim.secretSwitchTouched
    const nimbusBefore = this.sim.nimbus.mounted
    stepSim(this.sim, input)
    const cues = stepSecretNimbus(
      { switchTouched: switchBefore, nimbusMounted: nimbusBefore },
      { switchTouched: this.sim.secretSwitchTouched, nimbusMounted: this.sim.nimbus.mounted, secretExitKnown: this.exitKnown },
    )
    this.juice.tick()
    this.juice.observe(
      facts({
        grounded: this.sim.player.grounded,
        secretTouched: cues.secretTouched,
        secretFound: cues.secretFound,
        nimbusMounted: cues.nimbusMounted,
        ...(cues.nimbusMounted ? { nimbusText: nimbusGlideText(keyName(DEFAULT_BINDINGS.jump[0])) } : {}),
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
    const run = new Run(SWITCH_MAP, false)
    // Before the touch the plate stands whole on its cell.
    const up = draw(stateOf(run))
    expect(up.secretCue()).toBeNull()
    expect(switchBlits().map((b) => [b.srcH, b.h])).toEqual([[null, TILE]])
    for (let i = 0; i < 60 && !run.sim.secretSwitchTouched; i++) run.step({ ...IDLE, right: true })
    expect(run.sim.secretSwitchTouched).toBe(true)
    expect([run.juice.secretFlash, run.juice.secretCue]).toEqual([SECRET_FLASH_F, SECRET_FOUND_F])
    const p = draw(stateOf(run))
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
    const run = new Run(SWITCH_MAP, true)
    for (let i = 0; i < 60 && !run.sim.secretSwitchTouched; i++) run.step({ ...IDLE, right: true })
    expect(run.sim.secretSwitchTouched).toBe(true)
    expect([run.juice.secretFlash, run.juice.secretCue]).toEqual([SECRET_FLASH_F, 0])
    const p = draw(stateOf(run))
    expect(switchBlits().map((b) => b.srcH)).toEqual([TILE - SECRET_SWITCH_SINK_PX])
    expect(flashRects().length).toBeGreaterThan(0)
    expect(p.secretCue()).toBeNull()
  })

  it('still flashes under reduced motion, and counts the flash down', () => {
    const run = new Run(SWITCH_MAP, false)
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
    expect(nimbusGlideText(keyName(DEFAULT_BINDINGS.jump[0]))).toBe('HOLD SPACE TO GLIDE')
    const run = new Run(NIMBUS_MAP)
    let mountStep = -1
    for (let i = 0; i < 120 && mountStep < 0; i++) {
      const before = run.sim.nimbus.mounted
      run.step()
      if (!before && run.sim.nimbus.mounted) mountStep = i
    }
    expect(mountStep).toBeGreaterThanOrEqual(0)
    expect([run.juice.nimbusCue, run.juice.nimbusText]).toEqual([NIMBUS_CUE_F, 'HOLD SPACE TO GLIDE'])
    for (let i = 0; i < 3; i++) run.step()
    const p = draw(stateOf(run))
    const box = p.nimbusCue()!
    expect(box.text).toBe('HOLD SPACE TO GLIDE')
    expect(glyphsAt(box.y + 3, box)).toBe('HOLD SPACE TO GLIDE'.length)
    expect(rects.some((r) => r.style === INK.brass && r.w === box.w && r.h === box.h)).toBe(true)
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
