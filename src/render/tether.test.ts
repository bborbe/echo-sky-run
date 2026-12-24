// The rope to the ghost, the trip back and the hint, read off a recording context: a canvas needs a
// browser, so the evidence is what the painter hands it — the same shape `piston.test.ts` uses.

import { beforeEach, describe, expect, it } from 'vitest'
import { SoundWatcher } from '../audio/events.ts'
import { ECHO_BLINK_F, ECHO_LIFE_F, WARP_HOLD_F } from '../echo/echo.ts'
import { NO_ASSISTS } from '../game/assists.ts'
import { createSim, stepSim, type SimInput, type SimRules, type SimState } from '../game/sim.ts'
import { createDoor } from '../game/switches.ts'
import { NO_INPUT } from '../physics/player.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { INK } from './art/palette.ts'
import { CAMERA_MARGIN_Y, VIEW_H } from './camera.ts'
import { Juice } from './juice.ts'
import { drawRope } from './rope.ts'
import { TRIP_F, WarpFx, tripShare, viewShare, warpHintText } from './warp-fx.ts'
import { WorldPainter, type WorldState } from './world.ts'

/** A ledge to leave a ghost over, and a long drop to its right. */
const MAP = parseLevel([
  ...Array.from({ length: 6 }, () => '........................................'),
  '..S.....................................',
  '####....................................',
  ...Array.from({ length: 12 }, () => '........................................'),
  '......................................F.',
  '########################################',
])

interface Dab { readonly x: number; readonly y: number; readonly w: number; readonly ink: string }

/** A context that records filled boxes and sprites; everything else is a no-op. */
function makeContext(): { ctx: CanvasRenderingContext2D; dabs: Dab[]; sprites: { x: number; y: number }[] } {
  const dabs: Dab[] = []
  const sprites: { x: number; y: number }[] = []
  const target: Record<string, unknown> = {
    fillStyle: '', strokeStyle: '', font: '', globalAlpha: 1,
    fillRect: (x: number, y: number, w: number): void => { dabs.push({ x, y, w, ink: String(target.fillStyle) }) },
    drawImage: (_: unknown, x: number, y: number): void => { sprites.push({ x, y }) },
  }
  const ctx = new Proxy(target, { get: (o, k) => (k in o ? o[k as string] : (): void => {}) })
  return { ctx: ctx as unknown as CanvasRenderingContext2D, dabs, sprites }
}

/** A canvas stub: the atlas bakes through `document.createElement('canvas')`. */
class StubCanvas {
  width = 0
  height = 0
  readonly context = makeContext().ctx
  getContext(): CanvasRenderingContext2D {
    return this.context
  }
}

beforeEach(() => {
  ;(globalThis as unknown as { document: unknown }).document = {
    createElement: (): StubCanvas => new StubCanvas(),
  }
})

/** Baking the art is the slow part, so the tests share one painter. */
let PAINTER: WorldPainter | null = null
const IDLE: SimInput = { ...NO_INPUT, echoPressed: false }

/** The shell's own order: step the simulation, then let the effects read it. */
class Run {
  readonly sim: SimState
  readonly fx = new WarpFx()
  private held = 0

  constructor(rules: SimRules = { warp: true }) {
    this.sim = createSim(MAP, NO_ASSISTS, rules)
  }

  step(input: Partial<SimInput> = {}, echo = false): void {
    const { x, y } = this.sim.player
    const full = { ...IDLE, ...input, echoPressed: echo && this.held === 0, echoHeldF: echo ? ++this.held : (this.held = 0) }
    stepSim(this.sim, full)
    this.fx.step(this.sim, full, x, y, 'fall', 1)
  }

  /** Jump off the ledge, leave a ghost over it, and fall until `frames` have passed since. */
  dropFor(frames: number): this {
    for (let i = 0; i < 20; i++) this.step()
    for (let i = 0; i < 10; i++) this.step({ jump: true, jumpPressed: i === 0, right: true })
    this.step({ jump: true, right: true }, true)
    for (let i = 1; i < frames; i++) this.step({ right: true })
    return this
  }

  draw(alpha = 1): ReturnType<typeof makeContext> & { painter: WorldPainter } {
    const context = makeContext()
    const painter = (PAINTER ??= new WorldPainter())
    painter.draw(context.ctx, 320, 0, 0, this.state(alpha))
    return { ...context, painter }
  }

  state(alpha: number): WorldState {
    const sim = this.sim
    return {
      map: sim.map, player: sim.player, prevX: sim.player.x, prevY: sim.player.y, echoes: sim.field.echoes,
      warp: this.fx, wells: sim.wells, enemies: sim.enemies.enemies, mushrooms: sim.powers.mushrooms,
      switches: sim.switches, nimbus: sim.nimbus, props: sim.props, frames: sim.frames, usedBlocks: sim.usedBlocks,
      tick: 0, alpha, power: sim.power, invuln: 0, checkpointClaimed: false, respawnX: 0,
      pose: 'idle', poseFrame: 0, facing: 1, juice: new Juice(),
    }
  }
}

/** The rope as drawn on its own: where its strands lie, and in which inks. */
function rope(tension: number, life = ECHO_LIFE_F, b: readonly [number, number] = [200, 0]): { strands: Dab[]; count: number; bulge: number } {
  const { ctx, dabs } = makeContext()
  const count = drawRope(ctx, INK, 0, 0, b[0], b[1], { tension, life, clock: 0 })
  const strands = dabs.filter((d) => d.w <= 3 && d.ink !== INK.echoEdge)
  const length = Math.hypot(...b)
  const bulge = Math.max(0, ...strands.map((d) => Math.abs(d.x * b[1] - d.y * b[0]) / length))
  return { strands, count, bulge }
}

describe('the rope', () => {
  it('runs from Pip to the ghost platform, unbroken', () => {
    const { strands } = rope(0)
    for (const [x, y] of [[0, 0], [200, 0]]) expect(strands.some((d) => Math.hypot(d.x - x, d.y - y) <= 2)).toBe(true)
    for (let x = 0; x <= 196; x += 4) expect(strands.some((d) => Math.abs(d.x - x) <= 3), `gap at ${x}`).toBe(true)
  })

  it('hangs slack, no slacker over a long way than a short one, and pulls tight and white on a hold', () => {
    expect(rope(0).bulge).toBeGreaterThan(8)
    expect(rope(0, ECHO_LIFE_F, [0, 600]).bulge).toBeLessThan(16)
    expect(rope(0.5).bulge).toBeLessThan(rope(0.2).bulge)
    expect(rope(1).bulge).toBeLessThanOrEqual(2)
    expect(rope(1).strands.some((d) => d.ink === INK.white)).toBe(true)
  })

  it('frays in the ghost’s last second: strands break and redden', () => {
    const whole = rope(0, ECHO_BLINK_F + 1)
    const worn = rope(0, 6)
    expect(worn.count).toBeLessThan(whole.count * 0.8)
    expect(worn.strands.some((d) => d.ink === INK.refuse)).toBe(true)
    expect(whole.strands.some((d) => d.ink === INK.refuse)).toBe(false)
  })

  it('is there exactly while there is a ghost to go back to', () => {
    const run = new Run()
    for (let i = 0; i < 20; i++) run.step()
    expect(run.fx.rope.on).toBe(false)
    run.dropFor(1)
    expect(run.fx.rope.on).toBe(true)
    let up = 0
    let frayed = 0
    while (run.fx.rope.on) {
      up += 1
      if (run.fx.fraying()) frayed += 1
      run.step()
    }
    expect(up).toBe(ECHO_LIFE_F - 1)
    expect(frayed).toBe(ECHO_BLINK_F)
    expect(run.sim.field.echoes).toHaveLength(0)
  })

  it('is never drawn, nor the hint, in a level without the warp', () => {
    const run = new Run({}).dropFor(40)
    expect(run.sim.field.echoes).toHaveLength(1)
    expect(run.fx.rope.on).toBe(false)
    expect(run.fx.hintF).toBe(0)
    expect(run.draw().painter.warpHint()).toBeNull()
  })

  it('goes while something solid stands in the ghost’s spot, and comes back when that has left', () => {
    const run = new Run().dropFor(40)
    expect(run.fx.rope.on).toBe(true)
    // A door that shuts on the platform: the box `stepSim` hands the warp as a moving solid.
    const { x, y } = run.sim.field.echoes[0]
    const door = createDoor(x + 8, y - 24)
    run.sim.switches.doors.push(door)
    run.step()
    expect(run.fx.rope.on).toBe(false)
    expect(run.fx.hintF).toBe(0)
    run.sim.switches.doors.length = 0
    run.step()
    expect(run.fx.rope.on).toBe(true)
  })

  it('tightens over the frames of a hold and falls slack when the key is let go', () => {
    const run = new Run().dropFor(60)
    let last = 0
    for (let i = 1; i < WARP_HOLD_F; i++) {
      run.step({}, true)
      expect(run.fx.tension).toBeGreaterThan(last)
      last = run.fx.tension
    }
    for (let i = 0; i < 6; i++) run.step()
    expect(run.fx.tension).toBe(0)
    expect(run.fx.rope.on).toBe(true)
  })
})

describe('the trip back', () => {
  it('is seen for ten frames, from where he was to where he is, and then the platform goes', () => {
    const run = new Run().dropFor(70)
    const from = { x: run.sim.player.x, y: run.sim.player.y }
    const ghost = { x: run.fx.rope.x, y: run.fx.rope.y }
    for (let i = 0; i < WARP_HOLD_F; i++) run.step({}, true)
    // The simulation is there already.
    expect(run.sim.field.echoes).toHaveLength(0)
    expect(Math.abs(run.sim.player.y + run.sim.player.h - ghost.y)).toBeLessThan(2)
    expect(run.fx.trip).toMatchObject({ age: 0, toX: ghost.x, toY: ghost.y })
    expect(run.fx.trip.fromY).toBeGreaterThan(from.y)
    expect(run.draw(0).sprites.length).toBeGreaterThan(7)
    let seen = 0
    while (run.fx.travelling()) {
      seen += 1
      run.step()
    }
    expect(seen).toBe(TRIP_F)
    expect(run.fx.arrived()).toBe(true)
    run.step()
    expect(run.fx.arrived()).toBe(false)
  })

  it('is seen to its end while an end scene holds the sim, so a warp that wins leaves no Pip in mid-flight', () => {
    const run = new Run().dropFor(70)
    for (let i = 0; i < WARP_HOLD_F; i++) run.step({}, true)
    expect(run.fx.travelling()).toBe(true)
    const frames = run.sim.frames
    let arrivals = 0
    for (let i = 0; i < 60; i++) {
      run.fx.ageTrip()
      if (run.fx.arrived()) arrivals += 1
    }
    expect(run.sim.frames).toBe(frames)
    expect(arrivals).toBe(1)
    expect(run.fx.trip.age).toBe(-1)
  })

  it('moves Pip and the view forwards only, and ends both on him', () => {
    for (const share of [tripShare, viewShare]) {
      expect(share(0)).toBe(0)
      expect(share(30)).toBe(1)
      for (let f = 1; f <= 30; f++) expect(share(f)).toBeGreaterThanOrEqual(share(f - 1))
    }
    // Pip leads the view and stays on it: up the deepest well, 18 tiles, from the lowest he is ever drawn.
    for (let f = 0; f <= 30; f++) expect(VIEW_H - CAMERA_MARGIN_Y - 288 * (tripShare(f) - viewShare(f))).toBeGreaterThan(80)
  })

  it('stays slack while the press that left the ghost is held, and so does the hint’s bar', () => {
    const run = new Run().dropFor(1)
    for (let i = 0; i < 60; i++) {
      run.step({ right: true }, true)
      expect(run.fx.tension).toBe(0)
    }
    expect(run.fx.rope.on).toBe(true)
    expect(run.fx.trips).toBe(0)
    expect(run.draw().painter.warpHint()).not.toBeNull()
    run.step()
    for (let i = 0; i < 3; i++) run.step({}, true)
    expect(run.fx.tension).toBeCloseTo(3 / WARP_HOLD_F)
  })

  it('sounds once on the warp, and a press with the rope up is no refusal', () => {
    const run = new Run().dropFor(70)
    const ears = new SoundWatcher()
    const heard: string[] = []
    for (let i = 1; i <= WARP_HOLD_F + 5; i++) {
      const input = { ...IDLE, echoPressed: i === 1, echoHeldF: i }
      ears.before(run.sim, input)
      stepSim(run.sim, input)
      heard.push(...ears.after(run.sim, input))
    }
    expect(heard.filter((e) => e === 'warp')).toHaveLength(1)
    expect(heard).not.toContain('echo-refuse')
  })
})

describe('the hint', () => {
  it('names the key while the first rope is up, and never again after a trip', () => {
    const run = new Run().dropFor(40)
    const { painter } = run.draw()
    expect(painter.warpHint()?.text).toBe('HOLD C: BACK TO YOUR GHOST')
    expect(warpHintText('RT')).toBe('HOLD RT: BACK TO YOUR GHOST')
    for (let i = 0; i < 40; i++) run.step({}, true)
    for (let i = 0; i < 60; i++) run.step()
    run.dropFor(30)
    expect(run.fx.rope.on).toBe(true)
    expect(run.fx.hintF).toBe(0)
    expect(run.draw().painter.warpHint()).toBeNull()
  })
})

it('drawing changes nothing: the same run with and without it ends in the same state', () => {
  const play = (drawn: boolean): string => {
    const run = new Run()
    const painter = (PAINTER ??= new WorldPainter())
    const { ctx } = makeContext()
    for (let f = 0; f < 260; f++) {
      const input = { right: f < 90, jump: f > 20 && f < 45, jumpPressed: f === 21 }
      run.step(input, f === 30 || (f > 95 && f < 115))
      if (drawn && f % 5 === 0) painter.draw(ctx, 320, 0, 0, run.state(0.5))
    }
    const { player, field, frames, deaths, warpFired, relicCoins } = run.sim
    return JSON.stringify({ player, field, frames, deaths, warpFired, relicCoins })
  }
  expect(play(true)).toBe(play(false))
})

it('the effects keep their objects: nothing new per frame', () => {
  const run = new Run()
  const { rope: tied, trip } = run.fx
  run.dropFor(70)
  for (let i = 0; i < 40; i++) run.step({}, true)
  expect(run.fx.rope).toBe(tied)
  expect(run.fx.trip).toBe(trip)
})
