import { describe, expect, it } from 'vitest'
import { createCargoField, type HungCargo } from '../../game/cargo.ts'
import { createSim, stepSim, type SimInput, type SimState } from '../../game/sim.ts'
import { overlapsSolid } from '../../physics/collision.ts'
import { PLAYER_W, TILE } from '../../physics/constants.ts'
import { NO_INPUT } from '../../physics/player.ts'
import { parseLevel } from '../../physics/tilemap.ts'
import { CARGO, LEVEL_ROWS, RISING_ROOM } from './test-rising.level.ts'

// The rising container, played through the real fixed step with key presses alone. A launch is timed
// from the frame the container starts to lift, which is the cue a player sees.

const IDLE: SimInput = { ...NO_INPUT, echoPressed: false }
const MAP = parseLevel(LEVEL_ROWS)
const DOCK_Y = RISING_ROOM.dockRow * TILE
/** The container's cycle: 60 f down, 96 f up, 60 f up there, 96 f down. */
const PERIOD_F = 312
const LIFT_AT = 60
/** Frames of run-up each pace needs before the take-off at the dock's end. */
const RUN_UP_F = { walk: 0, run: 62, sprint: 86 } as const
type Pace = keyof typeof RUN_UP_F

function room(pace: Pace): SimState {
  const sim = createSim(MAP, undefined, { momentumEcho: true, cargo: CARGO })
  // Every pace takes off beside the bollard.
  sim.player.x = { walk: RISING_ROOM.launchMark, run: 5.5, sprint: 1 }[pace] * TILE
  sim.player.y = DOCK_Y - sim.player.h
  return sim
}

interface Launch {
  readonly pace: Pace
  /** Frames after the lift starts, negative before it. */
  readonly after: number
  readonly echoAt: number
}

interface Outcome {
  readonly landed: 'dock' | 'yard'
  /** Frames from the launch's jump to the landing. */
  readonly frames: number
  readonly echoVx: number
}

/** Play one launch until Pip stands on the far dock or in the yard, and check him on every frame. */
function launch(sim: SimState, { pace, after, echoAt }: Launch): Outcome {
  const wait = LIFT_AT + after - RUN_UP_F[pace]
  // The next time the cycle comes round to the launch.
  const from = sim.frames + ((((wait - sim.frames) % PERIOD_F) + PERIOD_F) % PERIOD_F)
  const jump = from + RUN_UP_F[pace]
  const run = { right: true, sprint: pace === 'sprint' }
  let echoVx = 0
  while (sim.frames < jump + 700) {
    const t = sim.frames - jump
    let input: SimInput = IDLE
    if (t >= 0 && t <= echoAt) input = { ...IDLE, ...run, jump: true, jumpPressed: t === 0, echoPressed: t === echoAt }
    // Once under and past it, off the Echo's front.
    else if (t >= 125 || (t < 0 && sim.frames >= from)) input = { ...IDLE, ...run }
    stepSim(sim, input)
    if (t === echoAt) echoVx = sim.field.echoes[0]?.vx ?? 0
    const p = sim.player
    expect(sim.deaths).toBe(0)
    expect(overlapsSolid({ x: p.x, y: p.y, w: PLAYER_W, h: p.h }, sim.map)).toBe(false)
    // Flying into the flag ends the run and freezes the sim.
    if (sim.goalReached) return { landed: 'dock', frames: t, echoVx }
    if (t < 4 || !p.grounded || p.onPlatform) continue
    if (p.y + p.h === RISING_ROOM.yardRow * TILE) return { landed: 'yard', frames: t, echoVx }
    if (p.x + PLAYER_W > RISING_ROOM.right[0] * TILE) return { landed: 'dock', frames: t, echoVx }
  }
  throw new Error(`never came down: x=${sim.player.x} y=${sim.player.y}`)
}

/** Walk to a spot and stand there. */
function walkTo(sim: SimState, x: number): void {
  const p = sim.player
  for (let f = 0; f < 400 && (Math.abs(p.x - x) > 5 || p.vx !== 0); f++) {
    // Let go early enough to slide in.
    const ahead = x - p.x - (p.vx * Math.abs(p.vx)) / 0.125
    stepSim(sim, { ...IDLE, right: ahead > 3, left: ahead < -3 })
  }
  expect(Math.abs(p.x - x)).toBeLessThanOrEqual(5)
}

/** Out of the yard by the pallets and back to the bollard, on foot. */
function climbBack(sim: SimState): void {
  const p = sim.player
  const jumpUp = (): void => {
    const feet = p.y + p.h
    for (let f = 0; f < 90; f++) {
      stepSim(sim, { ...IDLE, jump: f < 40, jumpPressed: f === 0 })
      if (p.grounded && p.y + p.h < feet) return
    }
    throw new Error('the pallets are out of reach')
  }
  walkTo(sim, 15 * TILE)
  jumpUp()
  jumpUp()
  for (let f = 0; f < 200 && p.x > 13 * TILE; f++) stepSim(sim, { ...IDLE, left: true, jump: f < 40, jumpPressed: f === 0 })
  walkTo(sim, RISING_ROOM.launchMark * TILE)
  expect(p.y + p.h).toBe(DOCK_Y)
}

const CUE: Launch = { pace: 'walk', after: 14, echoAt: 14 }

describe('the rising container', () => {
  it('a slow Echo launched as it starts to lift carries Pip under it, within 180 frames', () => {
    const sim = room('walk')
    const outcome = launch(sim, CUE)
    expect(outcome.landed).toBe('dock')
    expect(outcome.echoVx).toBeGreaterThan(1)
    expect(outcome.echoVx).toBeLessThan(1.5)
    expect(outcome.frames).toBeLessThanOrEqual(180)
  })

  it('leaves room to be early or late with either press', () => {
    for (const late of [-3, 0, 3]) {
      for (const echo of [-3, 0, 3]) {
        const outcome = launch(room('walk'), { ...CUE, after: CUE.after + late, echoAt: CUE.echoAt + echo })
        expect(outcome.landed, `launch ${late}, echo ${echo}`).toBe('dock')
      }
    }
    // The launch's whole window with the Echo pressed on time.
    const works = (after: number): boolean => launch(room('walk'), { ...CUE, after }).landed === 'dock'
    let first = CUE.after
    let last = CUE.after
    while (first > -PERIOD_F && works(first - 1)) first -= 1
    while (last < PERIOD_F && works(last + 1)) last += 1
    expect(first).toBeLessThanOrEqual(0)
    expect(last - first).toBeGreaterThanOrEqual(60)
  })

  it('too fast on the same cue fails: he meets its side and drops to the yard', () => {
    for (const pace of ['run', 'sprint'] as const) {
      const outcome = launch(room(pace), { ...CUE, pace })
      expect(outcome.echoVx).toBeGreaterThan(2)
      expect(outcome.landed, pace).toBe('yard')
    }
  })

  it('too early fails, and he climbs back and makes it on the next lift', () => {
    const sim = room('walk')
    expect(launch(sim, { ...CUE, after: -60 }).landed).toBe('yard')
    climbBack(sim)
    expect(launch(sim, CUE).landed).toBe('dock')
    expect(sim.deaths).toBe(0)
  })

  it('stops an Echo at its side while it is down', () => {
    const sim = room('walk')
    const c = sim.cargo.cargo[0]
    // Launched in the first frames of the rest at the bottom: the Echo arrives with the container down.
    for (let t = -10; t < 90; t++) {
      stepSim(sim, t < 0 ? IDLE : { ...IDLE, right: t <= 14, jump: t <= 14, jumpPressed: t === 0, echoPressed: t === 14 })
      for (const echo of sim.field.echoes) expect(echo.x + echo.w).toBeLessThanOrEqual(c.x)
    }
    expect(sim.field.echoes[0].x + sim.field.echoes[0].w).toBe(c.x)
    expect(sim.field.echoes[0].vx).toBe(0)
  })

  it('no launch at any moment, at any pace, kills or traps him', () => {
    for (const pace of ['walk', 'run', 'sprint'] as const) {
      for (let after = 0; after < PERIOD_F; after += 8) {
        const sim = room(pace)
        // The checks on every frame are inside `launch`.
        const outcome = launch(sim, { pace, after, echoAt: 16 })
        if (outcome.landed === 'yard') climbBack(sim)
      }
    }
  })

  it('may not be solid on a sideways path, where it would have to push him', () => {
    const spec = CARGO[0] as HungCargo
    expect(() => createCargoField([{ ...spec, path: { ...spec.path, axis: 'x' } }])).toThrow(/up and down/)
  })

  it('comes down over a standing Pip without a crush, and lets him walk out', () => {
    // Down to the yard's floor, over a Pip who stands under it.
    const spec: HungCargo = { ...(CARGO[0] as HungCargo), row: 9, path: { axis: 'y', tiles: -4, speed: 1, holdF: 200 } }
    const sim = createSim(MAP, undefined, { cargo: [spec] })
    const p = sim.player
    p.x = 19.5 * TILE
    p.y = RISING_ROOM.yardRow * TILE - p.h
    const c = sim.cargo.cargo[0]
    // Walk aside, wait for it to go up, walk under it, wait for it to come down.
    walkTo(sim, 23 * TILE)
    for (let f = 0; f < 700 && !(c.y < c.prevY && c.y <= 6 * TILE); f++) stepSim(sim, IDLE)
    walkTo(sim, 19.6 * TILE)
    for (let f = 0; f < 700 && c.y < 9 * TILE; f++) stepSim(sim, IDLE)
    expect(p.y + p.h).toBeLessThanOrEqual(c.y + c.h)
    expect(p.x + PLAYER_W > c.x && p.x < c.x + c.w).toBe(true)
    expect(sim.deaths).toBe(0)
    for (let f = 0; f < 60; f++) stepSim(sim, { ...IDLE, right: true })
    expect(p.x).toBeGreaterThan(c.x + c.w)
    // From outside, the same body is a wall.
    for (let f = 0; f < 120; f++) stepSim(sim, { ...IDLE, left: true })
    expect(c.y).toBe(9 * TILE)
    expect(p.x).toBe(c.x + c.w)
  })
})
