// 5-3 3b's air touch: a pendulum bob touching an airborne Pip only pushes him sideways, never lifts
// him. The cue is a flat dull streak in the way of the push and a short drop under the contact — no
// ring (a ring reads as a hit that counted), no red, no shake — and the short line STAND ON YOUR GHOST
// for 1.5 s, which hides the warp hint for that time. Driven through the real sim; the rule stays.

import { beforeAll, describe, expect, it } from 'vitest'
import { NO_ASSISTS } from '../game/assists.ts'
import { createSim, PENDULUM_PASS_F, stepSim, type SimInput, type SimState } from '../game/sim.ts'
import { PENDULUM_BLOW_VX } from '../game/pendulum.ts'
import { simRulesFor } from '../levels/sim-rules.ts'
import { applyRunStart } from '../game/run-start.ts'
import { airTouchLineAt } from '../game/echo-rooms.ts'
import { LEVEL_ROWS } from '../levels/test/test-5-3.level.ts'
import { forceTier } from '../levels/test/test-5-3-player.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { INK } from './art/palette.ts'
import { Juice, STAND_ON_GHOST_F, STAND_ON_GHOST_TEXT, STAND_ON_GROUND_TEXT, type StepFacts } from './juice.ts'
import { WarpFx } from './warp-fx.ts'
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
function paint(sim: SimState, over: Partial<WorldState> = {}): { rects: Rect[]; strokes: Stroke[]; painter: WorldPainter } {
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
        ? {
            x: sim.pendulumPassX,
            y: sim.pendulumPassY,
            dir: sim.pendulumPassDir,
            t: (PENDULUM_PASS_F - sim.pendulumPassF) / PENDULUM_PASS_F,
          }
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
    ...over,
  }
  painter ??= new WorldPainter(INK)
  rects.length = 0
  strokes.length = 0
  painter.draw(context(), 400, 0, 0, state)
  return { rects: [...rects], strokes: [...strokes], painter }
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

/** Jump into the bob so it touches an airborne Pip; returns the sim with the air-touch cue up. */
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

const facts = (over: Partial<StepFacts> = {}): StepFacts => ({
  inputDir: 0, grounded: true, wasGrounded: true, prevVy: 0, vx: 0, vy: 0, player: { x: 0, y: 0, w: 12, h: 14 }, stomps: [], died: false, deathBox: { x: 0, y: 0, w: 12, h: 14 },
  deathSuper: false, bigHit: false, baronHit: false, echoPlaced: null, echoRefused: false, blockHit: null,
  pose: 'idle', poseFrame: 0, facing: 1, superForm: false, ...over,
})

describe('the air-touch cue (5-3)', () => {
  beforeAll(() => {
    ;(globalThis as unknown as { document: unknown }).document = {
      createElement: () => ({ width: 0, height: 0, getContext: () => context() }),
    }
  })

  it('draws a flat dull streak in the way of the push and a short drop under the contact: no ring, no red, no white', () => {
    const sim = airbornePass()
    expect(sim.thrown).toBe(false)
    expect(sim.pendulumPassF).toBe(PENDULUM_PASS_F)
    // Pushed sideways, never lifted: the vertical speed stays the jump's own (falling or rising), never the throw's -8.
    expect(sim.player.vy).not.toBe(-8)
    expect(Math.abs(sim.pendulumPassDir)).toBe(1)
    const { rects: r, strokes: s } = paint(sim)
    const cx = sim.pendulumPassX
    const cy = sim.pendulumPassY
    // The flat streak: three dull steelPale bars at the contact's height, reaching to the side of the push.
    const bars = r.filter((q) => q.style === INK.steelPale && q.h === 2 && Math.abs(q.y - cy) <= 4 && q.w >= 6)
    expect(bars.length, 'the flat streak bars').toBeGreaterThanOrEqual(3)
    const dir = sim.pendulumPassDir
    for (const b of bars) {
      if (dir > 0) expect(b.x, 'the streak reaches the way of the push').toBeGreaterThanOrEqual(cx + 13)
      else expect(b.x + b.w, 'the streak reaches the way of the push').toBeLessThanOrEqual(cx - 13)
    }
    // The short drop under the bob's lower edge: dull steel dashes below it, not above.
    const drops = r.filter((q) => q.style === INK.steel && q.w === 2 && q.y > cy + 16 && Math.abs(q.x - (cx - 1)) <= 1)
    expect(drops.length, 'the short drop dashes').toBe(2)
    // No ring: no stroked circle at the contact in the Echo's bright rim; no white motes; no red or hazard ink.
    expect(s.some((k) => k.style === INK.echoRim && Math.abs(k.x - cx) <= 2 && Math.abs(k.y - cy) <= 2)).toBe(false)
    expect(r.some((q) => q.style === INK.white && q.w === 2 && q.h === 2 && Math.abs(q.x - cx) <= 24 && Math.abs(q.y - cy) <= 24)).toBe(false)
    const inks = new Set([...r.map((q) => q.style), ...s.map((k) => k.style)])
    for (const red of [INK.refuse, INK.rose, INK.roseLight, INK.hazard, INK.amber]) expect(inks.has(red), red).toBe(false)
    // No bright Echo-rim pixels in the cue's own area around the contact.
    expect(r.some((q) => q.style === INK.echoRim && Math.abs(q.x - cx) <= 30 && Math.abs(q.y - cy) <= 24)).toBe(false)
  })

  it('spreads and fades over its life, and is gone when the sim clears it', () => {
    const sim = airbornePass()
    const cx = sim.pendulumPassX
    const cue = (list: Rect[]): Rect[] =>
      list.filter((q) => q.style === INK.steelPale && q.h === 2 && q.w >= 6 && Math.abs(q.y - sim.pendulumPassY) <= 4 && Math.abs(q.x - cx) <= 50)
    const first = cue(paint(sim).rects)
    expect(first.length, 'the streak at the contact').toBeGreaterThanOrEqual(3)
    const longest = Math.max(...first.map((q) => q.w))
    for (let f = 0; f < 9; f++) stepSim(sim, IDLE)
    expect(sim.pendulumPassF).toBe(PENDULUM_PASS_F - 9)
    const later = cue(paint(sim).rects)
    expect(Math.max(...later.map((q) => q.w))).toBeGreaterThan(longest)
    for (let f = 0; f < PENDULUM_PASS_F; f++) stepSim(sim, IDLE)
    expect(sim.pendulumPassF).toBe(0)
    expect(cue(paint(sim).rects)).toEqual([])
  })

  it('says STAND ON YOUR GHOST or STAND ON THE GROUND for 1.5 s on an air touch, and not when Pip stood and was thrown', () => {
    for (const [line, text] of [['ghost', STAND_ON_GHOST_TEXT], ['ground', STAND_ON_GROUND_TEXT]] as const) {
      const air = new Juice()
      air.tick()
      air.observe(facts({ airTouch: line }))
      expect(air.refusedText).toBe(text)
      expect(air.refusedCue).toBe(STAND_ON_GHOST_F)
      // Counts down to zero over its 1.5 s.
      for (let i = 0; i < STAND_ON_GHOST_F; i++) air.tick()
      expect(air.refusedCue).toBe(0)
    }
    expect(STAND_ON_GHOST_TEXT).toBe('STAND ON YOUR GHOST')
    expect(STAND_ON_GROUND_TEXT).toBe('STAND ON THE GROUND')
    expect(STAND_ON_GHOST_F).toBe(90)
    // A standing throw carries no air-touch fact: no bubble.
    const stood = new Juice()
    stood.tick()
    stood.observe(facts())
    expect(stood.refusedCue).toBe(0)
    expect(stood.refusedText).not.toBe(STAND_ON_GHOST_TEXT)
    expect(stood.refusedText).not.toBe(STAND_ON_GROUND_TEXT)
  })

  it('hides HOLD C: BACK TO YOUR GHOST while the line is up, and lets it back when the line is gone', () => {
    const sim = airbornePass()
    const j = new Juice()
    j.tick()
    j.observe(facts({ airTouch: 'ghost' }))
    const warp = new WarpFx()
    warp.hintF = 30
    const whileUp = paint(sim, { juice: j, warp })
    expect(whileUp.painter.warpHint(), 'the warp hint is hidden while the line is up').toBeNull()
    expect(whileUp.painter.refusalCue()?.text).toBe(STAND_ON_GHOST_TEXT)
    const after = new Juice()
    after.tick()
    const whenGone = paint(sim, { juice: after, warp })
    expect(whenGone.painter.warpHint()?.text).toBe('HOLD C: BACK TO YOUR GHOST')
  })

  it('names the line per room (airTouchLine): the right chamber’s room names STAND ON THE GROUND, the left chamber’s STAND ON YOUR GHOST, and no other room names one', () => {
    const rooms = simRulesFor('test-5-3').echoRooms ?? []
    // Room 3 is the right chamber's room (its won place is the right chamber, its board thrownLeft);
    // room 4 is the left chamber's room (its board thrownStand at col 74).
    expect(rooms.map((r) => r.airTouchLine ?? null)).toEqual([null, null, null, 'ground', 'ghost', null, null, null])
    for (const id of ['5-4', '5-1', '5-2']) expect((simRulesFor(id).echoRooms ?? []).some((r) => r.airTouchLine !== undefined), id).toBe(false)
  })

  it('shows the right line in both chambers of 5-3 3b, driven through the real sim: the left chamber STAND ON YOUR GHOST, the right chamber STAND ON THE GROUND', () => {
    const map = parseLevel(LEVEL_ROWS)
    const touch = (col: number, floorRow: number, room: number | null): { sim: SimState; line: string | undefined } => {
      const sim = createSim(map, NO_ASSISTS, simRulesFor('test-5-3'))
      applyRunStart(sim, map, { x: col * 16, y: floorRow * 16 - 14 })
      if (room !== null) sim.echoRoom = room
      for (let f = 0; f < 200; f++) {
        stepSim(sim, f < 40 ? { ...IDLE, jump: true, jumpPressed: f === 0 } : IDLE)
        if (sim.pendulumPassF > 0) return { sim, line: airTouchLineAt(sim.rules.echoRooms, sim.echoRoom, sim.player.x, sim.player.y, sim.player.h) }
      }
      throw new Error(`no air touch at col ${col}`)
    }
    // The fresh start at the left-chamber flag (col 77) is room 4 through both chambers.
    const left = touch(79, 52, null)
    expect([left.sim.echoRoom, left.line], 'left chamber, fresh start (room 4): STAND ON YOUR GHOST').toEqual([4, 'ghost'])
    const rightFresh = touch(85, 50, null)
    expect([rightFresh.sim.echoRoom, rightFresh.line], 'right chamber, fresh start (room 4, room 3’s won place): STAND ON THE GROUND').toEqual([4, 'ground'])
    // The first arrival from the ceiling, before the left-chamber flag: room 3 in the right chamber.
    const rightFirst = touch(85, 50, 3)
    expect([rightFirst.sim.echoRoom, rightFirst.line], 'right chamber, first arrival (room 3): STAND ON THE GROUND').toEqual([3, 'ground'])
    // The first arrival in the left chamber, before its flag (col 77) is claimed: still room 3, and the
    // line is the left chamber's — the lamp is at hand there (col 78), so STAND ON YOUR GHOST.
    const leftFirst = touch(79, 52, 3)
    expect([leftFirst.sim.echoRoom, leftFirst.line], 'left chamber, first arrival (room 3): STAND ON YOUR GHOST').toEqual([3, 'ghost'])
  })

  it('confirms the way back from the right chamber from the rules: standing on the floor, holding left, the bob throws Pip up through the window into the left chamber, small and Super', () => {
    const map = parseLevel(LEVEL_ROWS)
    for (const grown of [false, true]) {
      const sim = createSim(map, NO_ASSISTS, simRulesFor('test-5-3'))
      applyRunStart(sim, map, { x: 85 * 16, y: 50 * 16 - (grown ? 26 : 14) })
      forceTier(sim, grown)
      let thrown = false
      let crossed = false
      for (let f = 0; f < 300 && sim.deaths === 0; f++) {
        stepSim(sim, LEFT)
        if (sim.thrown) thrown = true
        if (thrown && sim.player.x + 12 <= 82 * 16) { crossed = true; break }
      }
      expect(thrown, `grown ${grown}: the standing Pip is thrown`).toBe(true)
      expect(crossed, `grown ${grown}: thrown left through the window into the left chamber`).toBe(true)
    }
  })
})
