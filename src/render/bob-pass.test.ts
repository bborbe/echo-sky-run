// 5-3's pass-through cue: a pendulum bob touching an airborne Pip says "nothing took hold" — a soft
// pale ring and four white motes at the contact, no red, no shake — driven through the real sim, and
// drawn only while the sim's observation field is up.

import { beforeAll, describe, expect, it } from 'vitest'
import { NO_ASSISTS } from '../game/assists.ts'
import { createSim, PENDULUM_PASS_F, stepSim, type SimInput, type SimState } from '../game/sim.ts'
import { PENDULUM_BLOW_VX } from '../game/pendulum.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { INK } from './art/palette.ts'
import { Juice } from './juice.ts'
import { WorldPainter, type WorldState } from './world.ts'

const IDLE: SimInput = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false }
const RIGHT: SimInput = { ...IDLE, right: true }
const LEFT: SimInput = { ...IDLE, left: true }

/** Floor row 14 (y 224), pivot `o` at (12,2) = (200,40): the bob hangs 40 px over the floor, so a jumping Pip meets it. */
const SAFE_MAP = parseLevel([
  '#......................#',
  '#......................#',
  '#...........o..........#',
  '#......................#',
  '#......................#',
  '#......................#',
  '#......................#',
  '#..................###.#',
  '#..................###.#',
  '#......................#',
  '#......................#',
  '#......................#',
  '#......................#',
  '#......................#',
  '#.S...................F#',
  '########################',
])

type Rect = { readonly x: number; readonly y: number; readonly w: number; readonly h: number; readonly style: string }
type Stroke = { readonly x: number; readonly y: number; readonly r: number; readonly style: string; readonly width: number }
const rects: Rect[] = []
const strokes: Stroke[] = []

function context(): CanvasRenderingContext2D {
  let arc: { x: number; y: number; r: number } | null = null
  const target: Record<string, unknown> = {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    globalAlpha: 1,
    fillRect: (x: number, y: number, w: number, h: number): void => {
      rects.push({ x, y, w, h, style: String(target.fillStyle) })
    },
    beginPath: (): void => {
      arc = null
    },
    arc: (x: number, y: number, r: number): void => {
      arc = { x, y, r }
    },
    stroke: (): void => {
      if (arc !== null) strokes.push({ ...arc, style: String(target.strokeStyle), width: Number(target.lineWidth) })
    },
    createLinearGradient: (): unknown => ({ addColorStop: (): void => {} }),
    createRadialGradient: (): unknown => ({ addColorStop: (): void => {} }),
    createImageData: (w: number, h: number): unknown => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    getImageData: (_x: number, _y: number, w: number, h: number): unknown => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
  }
  return new Proxy(target, { get: (o, key) => (key in o ? o[key as string] : (): void => {}) }) as unknown as CanvasRenderingContext2D
}

let painter: WorldPainter | null = null

/** Paint one frame of the sim with the cue the shell would pass for it. */
function paint(sim: SimState): { rects: Rect[]; strokes: Stroke[] } {
  const state: WorldState = {
    map: sim.map,
    player: sim.player,
    prevX: sim.player.x,
    prevY: sim.player.y,
    echoes: sim.field.echoes,
    enemies: sim.enemies.enemies,
    mushrooms: [],
    switches: sim.switches,
    nimbus: sim.nimbus,
    props: sim.props,
    pendulums: sim.pendulums,
    frames: sim.frames,
    bobPass:
      sim.pendulumPassF > 0
        ? { x: sim.pendulumPassX, y: sim.pendulumPassY, t: (PENDULUM_PASS_F - sim.pendulumPassF) / PENDULUM_PASS_F }
        : undefined,
    usedBlocks: sim.usedBlocks,
    tick: 0,
    alpha: 1,
    power: sim.power,
    invuln: 0,
    checkpointClaimed: false,
    respawnX: 0,
    pose: 'idle',
    poseFrame: 0,
    facing: 1,
    juice: new Juice(),
  }
  painter ??= new WorldPainter(INK)
  rects.length = 0
  strokes.length = 0
  painter.draw(context(), 400, 0, 0, state)
  return { rects: [...rects], strokes: [...strokes] }
}

function walkTo(sim: SimState, x: number): void {
  for (let i = 0; i < 600; i++) {
    const p = sim.player
    if (Math.abs(p.x - x) < 0.6 && p.vx === 0) return
    const stop = p.x + Math.sign(p.vx) * ((p.vx * p.vx) / (2 * 0.0625))
    const dir = Math.abs(stop - x) < 2 ? 0 : stop < x ? 1 : -1
    stepSim(sim, dir > 0 ? RIGHT : dir < 0 ? LEFT : IDLE)
  }
}

/** Jump into the bob so it touches an airborne Pip; returns the sim with the pass cue up. */
function airbornePass(): SimState {
  const sim = createSim(SAFE_MAP, NO_ASSISTS, {})
  walkTo(sim, 194)
  while (sim.frames % 160 !== 11) stepSim(sim, IDLE)
  for (let k = 0; k < 2; k++) stepSim(sim, { ...IDLE, jump: true, jumpPressed: k === 0, echoPressed: k === 1 })
  for (let f = 0; f < 40; f++) {
    stepSim(sim, { ...IDLE, jump: true })
    if (!sim.player.grounded && sim.player.vx === PENDULUM_BLOW_VX) return sim
  }
  throw new Error('the bob never touched the jumping Pip')
}

describe('the pass-through cue (5-3)', () => {
  beforeAll(() => {
    ;(globalThis as unknown as { document: unknown }).document = {
      createElement: () => ({ width: 0, height: 0, getContext: () => context() }),
    }
  })

  it('draws a pale cyan ring and four white motes at the contact, and nothing red or hurt-coloured', () => {
    const sim = airbornePass()
    expect(sim.thrown).toBe(false)
    expect(sim.pendulumPassF).toBe(PENDULUM_PASS_F)
    const { rects: r, strokes: s } = paint(sim)
    const cx = sim.pendulumPassX
    const cy = sim.pendulumPassY
    // The ring: echoRim, 2 px, centred on the contact, r 10 at t 0.
    const ring = s.find((k) => k.style === INK.echoRim && Math.abs(k.x - cx) <= 1 && Math.abs(k.y - cy) <= 1)
    expect(ring, 'the pale ring at the contact').toBeDefined()
    expect(ring?.r).toBe(10)
    expect(ring?.width).toBe(2)
    // Four white motes around the contact.
    const motes = r.filter((q) => q.style === INK.white && q.w === 2 && q.h === 2 && Math.abs(q.x + 1 - cx) <= 10 && Math.abs(q.y + 1 - cy) <= 10)
    expect(motes).toHaveLength(4)
    // Never a hit: no refusal red, no rose, no hazard or amber ink anywhere in the cue's colours.
    const inks = new Set([...r.map((q) => q.style), ...s.map((k) => k.style)])
    for (const red of [INK.refuse, INK.rose, INK.roseLight, INK.hazard, INK.amber]) expect(inks.has(red), red).toBe(false)
  })

  it('spreads and fades over its life, and is gone when the sim clears it', () => {
    const sim = airbornePass()
    const first = paint(sim).strokes.find((k) => k.style === INK.echoRim && k.width === 2 && Math.abs(k.x - sim.pendulumPassX) <= 1)!
    const r0 = first.r
    for (let f = 0; f < 9; f++) stepSim(sim, IDLE)
    expect(sim.pendulumPassF).toBe(PENDULUM_PASS_F - 9)
    const later = paint(sim).strokes.find((k) => k.style === INK.echoRim && k.width === 2 && Math.abs(k.x - sim.pendulumPassX) <= 1)!
    expect(later.r).toBeGreaterThan(r0)
    for (let f = 0; f < PENDULUM_PASS_F; f++) stepSim(sim, IDLE)
    expect(sim.pendulumPassF).toBe(0)
    const done = paint(sim)
    expect(done.strokes.some((k) => k.style === INK.echoRim && k.width === 2 && Math.abs(k.x - sim.pendulumPassX) <= 1 && Math.abs(k.y - sim.pendulumPassY) <= 1)).toBe(false)
    expect(done.rects.filter((q) => q.style === INK.white && q.w === 2 && q.h === 2 && Math.abs(q.x + 1 - sim.pendulumPassX) <= 30 && Math.abs(q.y + 1 - sim.pendulumPassY) <= 30)).toEqual([])
  })
})
