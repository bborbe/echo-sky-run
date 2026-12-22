import { describe, expect, it } from 'vitest'
import { cargoPeriodF, createCargoField, type HungCargo } from '../../game/cargo.ts'
import { createSim, stepSim, type SimInput, type SimState } from '../../game/sim.ts'
import { overlapsSolid } from '../../physics/collision.ts'
import { PLAYER_W, TILE, WALK_MAX } from '../../physics/constants.ts'
import { NO_INPUT } from '../../physics/player.ts'
import { parseLevel } from '../../physics/tilemap.ts'
import { cloneSim } from '../../toolkit/reachability.ts'
import { profileRules } from '../level-rules.ts'
import { CARGO, LEVEL_META, LEVEL_ROWS, RISING_ROOM } from './test-rising.level.ts'

// The rising container, played through the real fixed step with key presses alone. A launch is timed
// from the frame the container lands in the yard, which is the cue a player sees.

const IDLE: SimInput = { ...NO_INPUT, echoPressed: false }
const MAP = parseLevel(LEVEL_ROWS)
const RULES = profileRules(LEVEL_META)
const DOCK_Y = RISING_ROOM.dockRow * TILE
/** Frames until the container next lands after its first lift: the cue. Its whole cycle, in frames. */
const PERIOD_F = cargoPeriodF((CARGO[0] as HungCargo).path)
/** How Pip comes to the bollard, and the frames of run-up that takes. */
const RUN_UP_F = { stand: 0, 'run-up': 86, 'short run-up': 62 } as const
const FROM_COL = { stand: RISING_ROOM.launchMark, 'run-up': 1, 'short run-up': 5.5 } as const

interface Launch {
  readonly from: keyof typeof RUN_UP_F
  /** The run key: held, the Echo is as fast as Pip; not held, it walks. */
  readonly fast: boolean
  /** Frames from the container's landing in the yard to the jump. */
  readonly after: number
  readonly echoAt: number
  /** Right stays held until he stands on the Echo. */
  readonly held?: boolean
  /** Jump is let go before the Echo's press. */
  readonly jumpOff?: boolean
  /** Frame he sets off again to leave the Echo, counted from the jump, and whether he hops off it. */
  readonly leaveAt: number
  readonly hop?: boolean
}

interface Outcome {
  readonly landed: 'dock' | 'yard' | 'echo'
  /** Frames from the launch's jump to the landing. */
  readonly frames: number
  readonly echoVx: number
}

function room(from: Launch['from']): SimState {
  const sim = createSim(MAP, undefined, RULES)
  // Every way takes off beside the bollard.
  sim.player.x = FROM_COL[from] * TILE
  sim.player.y = DOCK_Y - sim.player.h
  return sim
}

/** Play one launch until Pip stands on the far dock or in the yard, and check him on every frame. */
function launch(sim: SimState, ride: Launch): Outcome {
  approach(sim, ride)
  return fly(sim, ride)
}

/** Wait for the cue and run up, to the frame before the jump. */
function approach(sim: SimState, { from, fast, after }: Pick<Launch, 'from' | 'fast' | 'after'>): void {
  // The next landing whose launch, run-up included, is still ahead.
  let jump = after
  while (jump - RUN_UP_F[from] <= sim.frames) jump += PERIOD_F
  while (sim.frames < jump) {
    stepSim(sim, sim.frames >= jump - RUN_UP_F[from] ? { ...IDLE, right: true, sprint: fast } : IDLE)
  }
}

/** The keys on frame `t` after the jump. */
function keys(ride: Launch, t: number, grounded: boolean): SimInput {
  const run = { ...IDLE, right: true, sprint: ride.fast }
  if (t <= ride.echoAt) {
    return { ...run, jump: ride.jumpOff !== true || t < ride.echoAt, jumpPressed: t === 0, echoPressed: t === ride.echoAt }
  }
  if (t >= ride.leaveAt) return { ...run, jump: ride.hop === true, jumpPressed: ride.hop === true && t === ride.leaveAt }
  return ride.held === true && !grounded ? run : IDLE
}

/** The launch itself from frame `from` after the jump on, until he lands or frame `until`. */
function fly(sim: SimState, ride: Launch, from = 0, until = 420): Outcome {
  let echoVx = 0
  const p = sim.player
  for (let t = from; t < until; t++) {
    stepSim(sim, keys(ride, t, p.grounded))
    if (t === ride.echoAt) echoVx = sim.field.echoes[0]?.vx ?? 0
    if (sim.deaths > 0) throw new Error('he died')
    if (overlapsSolid({ x: p.x, y: p.y, w: PLAYER_W, h: p.h }, sim.map)) throw new Error('he is inside a wall')
    // Flying into the flag ends the run and freezes the sim.
    if (sim.goalReached) return { landed: 'dock', frames: t, echoVx }
    if (t < 4 || !p.grounded || p.onPlatform) continue
    if (p.y + p.h === RISING_ROOM.yardRow * TILE) return { landed: 'yard', frames: t, echoVx }
    if (p.x + PLAYER_W > RISING_ROOM.right[0] * TILE) return { landed: 'dock', frames: t, echoVx }
  }
  return { landed: 'echo', frames: until, echoVx }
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

/** On the cue: a jump a quarter of a second after the container lands, and an Echo without the run key. */
const CUE: Launch = { from: 'stand', fast: false, after: 16, echoAt: 22, held: true, leaveAt: 137, hop: true }
const LIMIT_F = 180

/**
 * The Echo presses, in frames after the jump, for which some way off the Echo reaches the dock within
 * `limit` frames. Every press from `firstPress` to `lastPress` is tried with every `every`-th moment to leave.
 */
function pressesThatCross(
  ride: Omit<Launch, 'echoAt' | 'leaveAt'>,
  { limit = LIMIT_F, firstPress = 1, lastPress = 45, every = 4, echoes = (_vx: number): boolean => true } = {},
): number[] {
  const presses: number[] = []
  const ready = room(ride.from)
  approach(ready, ride)
  for (let echoAt = firstPress; echoAt <= lastPress; echoAt++) {
    // One ride with nobody leaving the Echo, and off it a branch for every moment he might.
    const riding = cloneSim(ready)
    const waiting: Launch = { ...ride, echoAt, leaveAt: Infinity }
    if (fly(riding, waiting, 0, echoAt + 1).landed !== 'echo') continue
    if (!echoes(riding.field.echoes[0]?.vx ?? 0)) continue
    let at = echoAt + 1
    let crosses = false
    for (let leaveAt = echoAt + 2; leaveAt < limit && !crosses; leaveAt += every) {
      const landed = fly(riding, waiting, at, leaveAt).landed
      if (landed !== 'echo') {
        crosses = landed === 'dock' && leaveAt <= limit
        break
      }
      at = leaveAt
      for (const hop of [false, true]) {
        const outcome = fly(cloneSim(riding), { ...waiting, leaveAt, hop }, leaveAt)
        crosses ||= outcome.landed === 'dock' && outcome.frames <= limit
      }
    }
    if (crosses) presses.push(echoAt)
  }
  return presses
}

/** Frames after the jump by which he has fallen to the yard, whatever he does: the last press swept. */
const LAST_PRESS = 60

/**
 * The presses 1 to `LAST_PRESS` in bands of `size`, each with right held and let go. A sweep over all of
 * them is millions of steps, too long for one test on a slow machine, so every band is a test of its own.
 */
function sweepBands(size: number): { held: boolean; firstPress: number; lastPress: number }[] {
  const bands: { held: boolean; firstPress: number; lastPress: number }[] = []
  for (const held of [true, false]) {
    for (let firstPress = 1; firstPress <= LAST_PRESS; firstPress += size) {
      bands.push({ held, firstPress, lastPress: Math.min(LAST_PRESS, firstPress + size - 1) })
    }
  }
  return bands
}

/** The whole life of the Echo to leave it in, and only Echoes that move faster than a walk. */
const FAST_SWEEP = { limit: 420, echoes: (vx: number): boolean => vx > WALK_MAX }

describe('the rising container', () => {
  it('a slow Echo launched as it lands carries Pip under it once it lifts, within 180 frames', () => {
    const sim = room('stand')
    const outcome = launch(sim, CUE)
    expect(outcome.landed).toBe('dock')
    expect(outcome.echoVx).toBe(WALK_MAX)
    expect(outcome.frames).toBeLessThanOrEqual(LIMIT_F)
  })

  it('leaves room to be early or late with either press', () => {
    for (const late of [-3, 0, 3]) {
      for (const echo of [-3, 0, 3]) {
        const outcome = launch(room('stand'), { ...CUE, after: CUE.after + late, echoAt: CUE.echoAt + echo })
        expect(outcome.landed, `launch ${late}, echo ${echo}`).toBe('dock')
      }
    }
    // Off the Echo he may go at any time from here on; the dock stays in reach for as long as it lives.
    let inTime = 0
    for (let leaveAt = 129; leaveAt < 215; leaveAt++) {
      const outcome = launch(room('stand'), { ...CUE, leaveAt })
      expect(outcome.landed, `off at ${leaveAt}`).toBe('dock')
      if (outcome.frames <= LIMIT_F) inTime += 1
    }
    expect(inTime).toBeGreaterThanOrEqual(10)
  })

  it.each([
    ['from a stand, right held', { from: 'stand', held: true }, 30],
    ['from a stand, right let go', { from: 'stand' }, 20],
    ['with a run-up, right held', { from: 'run-up', held: true }, 30],
    ['with a run-up, right let go', { from: 'run-up' }, 30],
  ] as const)('a slow Echo has room at the press: %s', (name, keys, atLeast) => {
    const presses = pressesThatCross({ fast: false, after: CUE.after, ...keys })
    expect(presses.length, `slow ${name}`).toBeGreaterThanOrEqual(atLeast)
  })

  // Whenever the Echo is pressed and however he leaves it. Once the container has stopped him he may still
  // drop a standing Echo on the way down and climb out on that: a second Echo, which is left in.
  describe.each([
    ['at a run', 'short run-up'],
    ['at a sprint', 'run-up'],
  ] as const)('one fast Echo from a run-up never crosses on the cue: %s', (_name, from) => {
    it.each(sweepBands(10))('right held $held, pressed at $firstPress to $lastPress', ({ held, firstPress, lastPress }) => {
      const sweep = { ...FAST_SWEEP, firstPress, lastPress, every: 3 }
      expect(pressesThatCross({ from, fast: true, after: CUE.after, held }, sweep)).toEqual([])
    })
  })

  // Left in on purpose, and from 36 on easy rather than skilled. Up to 15 he is barely faster than a walk;
  // from 36 on he drops off the dock first and arrives late and low. Any other press that crosses is a new
  // hole in the room.
  describe('from a stand with the run key held, exactly the known presses cross', () => {
    const crosses = (press: number): boolean => press === 14 || press === 15 || press >= 36
    it.each(sweepBands(5))('right held $held, pressed at $firstPress to $lastPress', ({ held, firstPress, lastPress }) => {
      const sweep = { ...FAST_SWEEP, firstPress, lastPress, every: 1 }
      const known = Array.from({ length: lastPress - firstPress + 1 }, (_, i) => firstPress + i).filter(crosses)
      expect(pressesThatCross({ from: 'stand', fast: true, after: CUE.after, held }, sweep)).toEqual(known)
    })
  })

  it('too early fails, and he climbs back and makes it on the next lift', () => {
    const sim = room('stand')
    expect(launch(sim, { ...CUE, after: -50 }).landed).toBe('yard')
    climbBack(sim)
    expect(launch(sim, CUE).landed).toBe('dock')
    expect(sim.deaths).toBe(0)
  })

  it('stops an Echo at its side while it is down', () => {
    const sim = room('stand')
    const c = sim.cargo.cargo[0]
    // Straight off the first rest in the yard, at a run: the Echo arrives with the container still low.
    for (let t = 0; t < 90; t++) {
      const x = c.x
      const low = c.y + c.h
      stepSim(sim, { ...IDLE, right: t <= 24, sprint: true, jump: t <= 24, jumpPressed: t === 1, echoPressed: t === 24 })
      for (const echo of sim.field.echoes) if (low > echo.y) expect(echo.x + echo.w).toBeLessThanOrEqual(x)
    }
    expect(sim.field.echoes).toHaveLength(1)
  })

  it('no launch at any moment, at any pace, kills or traps him', () => {
    for (const from of ['stand', 'short run-up', 'run-up'] as const) {
      for (const fast of [false, true]) {
        for (let after = 0; after < PERIOD_F; after += 9) {
          const sim = room(from)
          // The checks on every frame are inside `launch`.
          const outcome = launch(sim, { from, fast, after, echoAt: 16, leaveAt: 125 })
          if (outcome.landed === 'yard') climbBack(sim)
        }
      }
    }
  })

  it('may not be solid on a sideways path, where it would have to push him', () => {
    const spec = CARGO[0] as HungCargo
    expect(() => createCargoField([{ ...spec, path: { ...spec.path, axis: 'x' } }])).toThrow(/up and down/)
  })

  it('comes down over a standing Pip without a crush, and lets him walk out', () => {
    const sim = room('stand')
    const p = sim.player
    const c = sim.cargo.cargo[0]
    const down = (RISING_ROOM.yardRow - 11) * TILE
    p.x = 24 * TILE
    p.y = RISING_ROOM.yardRow * TILE - p.h
    // Wait for it to go up, walk under it, wait for it to come down.
    for (let f = 0; f < 700 && !(c.y < c.prevY && c.y < -64); f++) stepSim(sim, IDLE)
    walkTo(sim, 19.6 * TILE)
    for (let f = 0; f < 700 && c.y < down; f++) stepSim(sim, IDLE)
    expect(p.y + p.h).toBe(c.y + c.h)
    expect(p.x + PLAYER_W > c.x && p.x < c.x + c.w).toBe(true)
    expect(sim.deaths).toBe(0)
    for (let f = 0; f < 34; f++) stepSim(sim, { ...IDLE, right: true })
    expect(c.y).toBe(down)
    expect(p.x).toBeGreaterThan(c.x + c.w)
    // From outside, the same body is a wall: he runs at it as it lands and stops at its side.
    walkTo(sim, 24 * TILE)
    for (let f = 0; f < 700 && !(c.y > c.prevY && c.y > down - 40); f++) stepSim(sim, IDLE)
    for (let f = 0; f < 45; f++) stepSim(sim, { ...IDLE, left: true })
    expect(c.y).toBe(down)
    expect(p.x).toBe(c.x + c.w)
  })
})
