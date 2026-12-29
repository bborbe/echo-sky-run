// World 5's pendulum (5-3 § 5), each numbered rule driven through the real `stepSim` or the pure
// function: the swing and its period, the bob's box and reach, the blow (stood, airborne, grown,
// invincible, keys dead while rising, the Echo key alive, 40 f before a second blow, 40 f after a
// warp), the ghost carried in front of the bob and set down at the other turning point (through tiles,
// one at a time, once), the warp refused while the bob holds it, the harmless pass, the swing on the
// level's clock across a death, and the tick at each turning point.

import { describe, expect, it } from 'vitest'
import { NO_ASSISTS } from './assists.ts'
import { createSim, PENDULUM_PASS_F, respawnPlayer, stepSim, type SimInput, type SimState } from './sim.ts'
import { parseLevel, PENDULUM_PIVOT, PENDULUM_PIVOT_IN_WALL, isSolid, findPendulumSpawns } from '../physics/tilemap.ts'
import { TILE } from '../physics/constants.ts'
import { SoundWatcher } from '../audio/events.ts'
import {
  PENDULUM,
  PENDULUM_BLOW_GAP_F,
  PENDULUM_BLOW_VX,
  PENDULUM_BLOW_VY,
  PENDULUM_HANG_DX,
  pendulumAt,
  pendulumBob,
  pendulumDirection,
  pendulumDropPoints,
  pendulumFramesToRelease,
  pendulumHangX,
  pendulumHangY,
  pendulumLaunchesRight,
  pendulumReleaseAt,
  pendulumSideFor,
  pendulumTurning,
} from './pendulum.ts'

const IDLE: SimInput = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false }
const RIGHT: SimInput = { ...IDLE, right: true }
const LEFT: SimInput = { ...IDLE, left: true }

/**
 * Map A, the throw floor: floor row 11 (y 176), pivot `o` at (12,2) = (200,40). The bob's box at its
 * lowest is y 152..184, so a standing Pip under the pivot is inside it: a blow when the bob comes by.
 */
const THROW_ROWS = [
  '#......................#',
  '#......................#',
  '#...........o..........#',
  '#......................#',
  '#......................#',
  '#......................#',
  '#......................#',
  '#......................#',
  '#......................#',
  '#...........S.........F#',
  '########################',
  '########################',
  '########################',
]
const THROW_MAP = parseLevel(THROW_ROWS)


/**
 * Map B, the walk-safe floor: floor row 14 (y 224), pivot `o` at (12,2) = (200,40). The bob's box at
 * its lowest is y 152..184, 40 px over the floor: walking Pip is never touched. A solid block at rows
 * 7..8, cols 19..21 stands in the bob's and the carried ghost's way, to prove tiles do not stop them.
 */
const SAFE_ROWS = [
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
]
const SAFE_MAP = parseLevel(SAFE_ROWS)

const PIVOT = { x: 200, y: 40 }

/** Step with a settle-style walk to `x` (the run key's stopping distance is ~40 px, so brake early). */
function walkTo(sim: SimState, x: number, cap = 600): void {
  for (let i = 0; i < cap; i++) {
    const p = sim.player
    if (Math.abs(p.x - x) < 0.6 && p.vx === 0) return
    const stop = p.x + Math.sign(p.vx) * ((p.vx * p.vx) / (2 * 0.0625))
    const dir = Math.abs(stop - x) < 2 ? 0 : stop < x ? 1 : -1
    stepSim(sim, dir > 0 ? RIGHT : dir < 0 ? LEFT : IDLE)
  }
}

/** Step until the frame count reaches `frame` (never backwards). */
function until(sim: SimState, frame: number): void {
  while (sim.frames < frame) stepSim(sim, IDLE)
}

/** Step until the swing (frame mod 160) reaches `swing`. */
function untilSwing(sim: SimState, swing: number): void {
  while (sim.frames % 160 !== swing) stepSim(sim, IDLE)
}

/** Wait for the swing to reach `jumpSwing`, then jump with jump held and press Echo `echoAfter` frames later. */
function jumpAndEcho(sim: SimState, jumpSwing: number, echoAfter: number): void {
  untilSwing(sim, (jumpSwing - 1 + 160) % 160)
  for (let k = 0; k < echoAfter + 1; k++) {
    stepSim(sim, { ...IDLE, jump: true, jumpPressed: k === 0, echoPressed: k === echoAfter })
  }
}

/** The first frame at or after `from` whose swing is `swing` (the next cycle when it is already there). */
function nextSwing(from: number, swing: number): number {
  const delta = (((swing - (from % 160)) % 160) + 160) % 160
  return from + (delta === 0 ? 160 : delta)
}

/** Step with jump held until the Echo is taken by the bob; returns the frame it was taken on. */
function waitTaken(sim: SimState, cap = 60): number {
  for (let f = 0; f < cap; f++) {
    stepSim(sim, { ...IDLE, jump: true })
    if (sim.field.echoes[0]?.pendulumSide !== undefined) return sim.frames
  }
  return -1
}

describe('pendulum rule 1: one size, a pure function of the frame', () => {
  it('is the same function of the frame every time, period 160, left end at 0 and right end at 80', () => {
    for (const f of [0, 1, 13, 40, 79, 80, 119, 160, 241]) {
      const a = pendulumAt(f)
      const b = pendulumAt(f + PENDULUM.period)
      expect(b.x).toBe(a.x)
      expect(b.y).toBe(a.y)
      expect(b.turn).toBeCloseTo(a.turn, 12)
    }
    // Left end at 0: the bob 98.06 px left of the pivot, 46 px above its lowest.
    const left = pendulumAt(0)
    expect(left.x).toBeCloseTo(-98.06, 2)
    expect(left.y).toBeCloseTo(82.28, 2)
    // Right end at 80.
    const right = pendulumAt(80)
    expect(right.x).toBeCloseTo(98.06, 2)
    expect(right.y).toBeCloseTo(82.28, 2)
    // Lowest at 40: straight under the pivot, 128 px down.
    const low = pendulumAt(40)
    expect(low.x).toBeCloseTo(0, 5)
    expect(low.y).toBeCloseTo(PENDULUM.rod, 5)
    // Rounded to 1/32 px.
    for (let f = 0; f < PENDULUM.period; f++) {
      const at = pendulumAt(f)
      expect(Math.abs(at.x * 32 - Math.round(at.x * 32))).toBeLessThan(1e-9)
      expect(Math.abs(at.y * 32 - Math.round(at.y * 32))).toBeLessThan(1e-9)
    }
  })

  it('swings 98 px to each side and 46 px up, fastest 4.4 px/f, and ticks at 0 and 80 only', () => {
    let minX = Infinity
    let maxX = -Infinity
    let minY = Infinity
    let maxY = -Infinity
    let fastest = 0
    for (let f = 0; f < PENDULUM.period; f++) {
      const at = pendulumAt(f)
      minX = Math.min(minX, at.x)
      maxX = Math.max(maxX, at.x)
      minY = Math.min(minY, at.y)
      maxY = Math.max(maxY, at.y)
      fastest = Math.max(fastest, Math.abs(pendulumAt(f + 1).x - at.x))
    }
    expect(maxX - minX).toBeCloseTo(2 * 98.06, 1)
    expect(maxY - minY).toBeCloseTo(45.73, 1)
    expect(fastest).toBeCloseTo(4.4, 1)
    for (let f = 0; f < PENDULUM.period; f++) expect(pendulumTurning(f), `frame ${f}`).toBe(f === 0 || f === 80)
    expect(pendulumTurning(160)).toBe(true)
    expect(pendulumTurning(240)).toBe(true)
  })

  it('reads its pivots from the o (in the air) and O (in a wall) tiles, the O cell solid', () => {
    const rows = ['....O...', '....o...', '########']
    const map = parseLevel(rows)
    expect(findPendulumSpawns(map)).toEqual([
      { col: 4, row: 0, x: 4 * TILE + 8, y: 8 },
      { col: 4, row: 1, x: 4 * TILE + 8, y: TILE + 8 },
    ])
    expect(isSolid(PENDULUM_PIVOT_IN_WALL)).toBe(true)
    expect(isSolid(PENDULUM_PIVOT)).toBe(false)
  })
})

describe('pendulum rule 2: the bob box', () => {
  it('is 32 x 32 round the bob centre at (200, 40), lowest box y 152..184 and x 184..216', () => {
    const low = pendulumBob(PIVOT, 40)
    expect(low).toEqual({ x: 184, y: 152, w: 32, h: 32 })
    const left = pendulumBob(PIVOT, 0)
    expect(left.x).toBe(PIVOT.x - 98.0625 - 16)
    expect(left.y).toBe(PIVOT.y + 82.28125 - 16)
  })
})

describe('pendulum rule 3: Pip is thrown, never hurt', () => {
  it('throws a standing Pip right at 2 px/f and -8 px/f, 166 px high with no key held, and does not hurt him', () => {
    const sim = createSim(THROW_MAP, NO_ASSISTS, {})
    // He spawns under the pivot and is thrown as the bob first comes low (frame 36, going right).
    let blownAt = -1
    for (let f = 0; f < 60 && blownAt < 0; f++) {
      stepSim(sim, IDLE)
      if (sim.thrown) blownAt = sim.frames
    }
    expect(blownAt).toBe(35)
    expect(sim.player.vx).toBe(PENDULUM_BLOW_VX)
    expect(sim.player.vy).toBe(PENDULUM_BLOW_VY)
    expect(sim.player.grounded).toBe(false)
    // Power, deaths and invincibility are untouched: the blow never hurts.
    expect([sim.power, sim.deaths, sim.invuln]).toEqual(['small', 0, 0])
    const y0 = sim.player.y
    // With no key held the throw still rises to 166 px above where he was thrown from: holding Jump is
    // not part of being thrown.
    let top = y0
    for (let f = 0; f < 60 && sim.thrown; f++) {
      stepSim(sim, IDLE)
      top = Math.min(top, sim.player.y)
    }
    expect(y0 - top).toBeCloseTo(166.7, 0)
    // He lands unhurt, with the jump key free again.
    for (let f = 0; f < 120 && !sim.player.grounded; f++) stepSim(sim, IDLE)
    expect(sim.deaths).toBe(0)
    expect(sim.power).toBe('small')
  })

  it('an airborne Pip keeps his own vertical speed and is nudged sideways once: vx 2 along the bob, vy untouched (never lifted), and the air-touch cue names the way of the push', () => {
    const sim = createSim(SAFE_MAP, NO_ASSISTS, {})
    walkTo(sim, 194)
    // Jump into the bob near its lowest pass: he is in the air when it touches him.
    jumpAndEcho(sim, 12, 1)
    let knocked = false
    let vyBefore = 0
    for (let f = 0; f < 40 && !knocked; f++) {
      vyBefore = sim.player.vy
      stepSim(sim, { ...IDLE, jump: true })
      if (!sim.player.grounded && sim.player.vx === PENDULUM_BLOW_VX) {
        knocked = true
        // The jump into the bob keeps its arc: vy is not reset to 0, only the gravity of this step applied.
        expect(sim.player.vy).toBeLessThan(0)
        expect(Math.abs(sim.player.vy - (vyBefore + 0.1875))).toBeLessThan(1e-9)
        expect(sim.thrown).toBe(false)
        // Pushed sideways, never lifted: the cue is up for its whole life, at the contact, and its
        // direction is the bob's (the push's way); the throw's -8 is never applied.
        expect(sim.pendulumPassF).toBe(PENDULUM_PASS_F)
        expect(sim.pendulumPassX).toBeGreaterThan(0)
        expect(Math.abs(sim.pendulumPassDir)).toBe(1)
        expect(sim.player.vy).not.toBe(PENDULUM_BLOW_VY)
        expect(sim.deaths).toBe(0)
      }
    }
    expect(knocked).toBe(true)
    expect(sim.deaths).toBe(0)
    // It fades out over its life: the sim's own frames, one fewer each step, then clear.
    for (let f = 0; f < PENDULUM_PASS_F - 1; f++) stepSim(sim, IDLE)
    expect(sim.pendulumPassF).toBe(1)
    stepSim(sim, IDLE)
    expect(sim.pendulumPassF).toBe(0)
  })

  it('a standing throw sets no pass cue', () => {
    const sim = createSim(THROW_MAP, NO_ASSISTS, {})
    let blown = false
    for (let f = 0; f < 60 && !blown; f++) {
      stepSim(sim, IDLE)
      expect(sim.pendulumPassF).toBe(0)
      if (sim.thrown) blown = true
    }
    expect(blown).toBe(true)
    expect(sim.pendulumPassF).toBe(0)
  })

  it('sweeps small and grown across neutral, braking and reversing during the rise, and lands unhurt', () => {
    for (const grown of [false, true]) {
      for (const mode of ['neutral', 'brake', 'reverse'] as const) {
        const sim = createSim(THROW_MAP, NO_ASSISTS, {})
        if (grown) {
          sim.power = 'super'
          sim.player.h = 26
          sim.player.y = 10 * TILE - 26
          sim.player.grounded = true
        }
        for (let f = 0; f < 60 && !sim.thrown; f++) stepSim(sim, IDLE)
        expect(sim.thrown, `${mode} grown ${grown}: thrown`).toBe(true)
        const y0 = sim.player.y
        let top = y0
        let vxWhileRising = 2
        for (let f = 0; f < 80 && sim.thrown; f++) {
          stepSim(sim, mode === 'neutral' ? IDLE : LEFT)
          top = Math.min(top, sim.player.y)
          if (sim.thrown) vxWhileRising = sim.player.vx
        }
        // The full height is the same whatever the keys: 166.7 px.
        expect(y0 - top, `${mode} grown ${grown}: peak`).toBeCloseTo(166.7, 0)
        if (mode === 'neutral') expect(vxWhileRising, 'neutral keeps the blow speed').toBe(2)
        if (mode === 'brake') expect(vxWhileRising, 'braking slows him').toBeLessThan(2)
        if (mode === 'reverse') expect(vxWhileRising, 'reversing turns him round').toBeLessThan(0)
        for (let f = 0; f < 120 && !sim.player.grounded; f++) stepSim(sim, IDLE)
        expect([sim.deaths, sim.power], `${mode} grown ${grown}: unhurt`).toEqual([0, grown ? 'super' : 'small'])
      }
    }
  })

  it('blows on either side of a turn: the direction is the way the bob is going at the touch', () => {
    // Floor row 9 (y 144): the bob at its end hangs 8 px over the floor, so a standing Pip is touched at a turn.
    const TURN_ROWS = [
      '#......................#',
      '#......................#',
      '#...........o..........#',
      '#......................#',
      '#......................#',
      '#......................#',
      '#......................#',
      '#......................#',
      '#..S...................F#',
      '########################',
    ]
    const TURN_MAP = parseLevel(TURN_ROWS)
    // A standing Pip placed in the bob's box just before a turn is thrown the incoming way; placed
    // just after it, the leaving way.
    for (const [x, atSwing, expectDir] of [
      [292, 76, 1],
      [292, 80, -1],
      [90, 150, -1],
      [90, 0, 1],
    ] as const) {
      const sim = createSim(TURN_MAP, NO_ASSISTS, {})
      for (let f = 0; f < 300 && sim.frames % 160 !== atSwing; f++) stepSim(sim, IDLE)
      sim.player.x = x
      sim.player.y = 9 * TILE - sim.player.h
      sim.player.grounded = true
      sim.player.vx = 0
      let blownAt = -1
      for (let f = 0; f < 20 && blownAt < 0; f++) {
        stepSim(sim, IDLE)
        if (sim.thrown) blownAt = sim.frames
      }
      expect(blownAt, `placed at swing ${atSwing}`).toBeGreaterThan(0)
      expect(sim.player.vx, `placed at swing ${atSwing}: blow direction`).toBe(PENDULUM_BLOW_VX * expectDir)
    }
  })

  it('throws grown and invincible Pip alike', () => {
    for (const grown of [false, true]) {
      for (const invincible of [false, true]) {
        const sim = createSim(THROW_MAP, { ...NO_ASSISTS, invincible }, {})
        if (grown) {
          sim.power = 'super'
          sim.player.h = 26
          sim.player.y = 176 - 26
        }
        let blown = false
        for (let f = 0; f < 60 && !blown; f++) {
          stepSim(sim, { ...IDLE, jump: true })
          blown = sim.thrown
        }
        expect([blown, sim.player.vx, sim.player.vy, sim.power, sim.deaths], `grown ${grown} invincible ${invincible}`).toEqual([
          true,
          PENDULUM_BLOW_VX,
          PENDULUM_BLOW_VY,
          grown ? 'super' : 'small',
          0,
        ])
      }
    }
  })

  it('while rising left and right steer or brake at once, with neither pressed he coasts, the Echo key works', () => {
    const sim = createSim(THROW_MAP, NO_ASSISTS, {})
    for (let f = 0; f < 60 && !sim.thrown; f++) stepSim(sim, IDLE)
    expect(sim.thrown).toBe(true)
    expect(sim.player.vx).toBe(2)
    // With no key held he coasts on the blow's arc: the speed stays 2 px/f.
    const x0 = sim.player.x
    stepSim(sim, IDLE)
    expect(sim.player.vx).toBe(2)
    expect(sim.player.x - x0).toBeCloseTo(2, 5)
    // Holding left brakes at once: the speed drops by one acceleration step on the first frame.
    const vBefore = sim.player.vx
    stepSim(sim, LEFT)
    expect(sim.player.vx).toBeCloseTo(vBefore - 0.09375, 9)
    // A jump press mid-air does nothing.
    stepSim(sim, { ...IDLE, jump: true, jumpPressed: true })
    expect(sim.player.vy).toBeLessThan(0)
    // The Echo key works: a ghost is placed at his feet in the air.
    const before = sim.field.echoes.length
    stepSim(sim, { ...IDLE, echoPressed: true })
    expect(sim.field.echoes).toHaveLength(before + 1)
    // Holding right steers back up towards the run cap.
    const vLow = sim.player.vx
    stepSim(sim, RIGHT)
    expect(sim.player.vx).toBeGreaterThan(vLow)
    // Once he is falling the keys are his again: holding left turns the speed round.
    for (let f = 0; f < 80 && sim.thrown; f++) stepSim(sim, IDLE)
    expect(sim.thrown).toBe(false)
    const vFall = sim.player.vx
    stepSim(sim, LEFT)
    expect(sim.player.vx).toBeLessThan(vFall)
  })

  it('no second blow for 40 f: overlapping again inside the window does nothing, after it he is thrown', () => {
    const sim = createSim(THROW_MAP, NO_ASSISTS, {})
    for (let f = 0; f < 60 && !sim.thrown; f++) stepSim(sim, { ...IDLE, jump: true })
    expect(sim.thrown).toBe(true)
    expect(sim.blowCooldownF).toBe(PENDULUM_BLOW_GAP_F)
    // Put him back under the bob, standing still, inside the 40 f window: the bob is still over him on
    // frames 37..44 and he is not thrown again.
    sim.player.x = 192
    sim.player.y = 162
    sim.player.vx = 0
    sim.player.vy = 0
    sim.player.grounded = true
    sim.thrown = false
    for (let f = 0; f < 8; f++) {
      stepSim(sim, IDLE)
      expect(sim.thrown, `frame ${sim.frames}`).toBe(false)
      expect(sim.player.vx, `frame ${sim.frames}`).toBe(0)
    }
    // The window runs out 40 f after the blow (frame 76); the next low pass (frame 116) throws him.
    let blownAt = -1
    for (let f = 0; f < 120 && blownAt < 0; f++) {
      stepSim(sim, IDLE)
      if (sim.thrown) blownAt = sim.frames
    }
    expect(blownAt).toBeGreaterThanOrEqual(76)
    expect(blownAt).toBeLessThan(160)
  })

  it('no second blow for 40 f after a warp', () => {
    const sim = createSim(THROW_MAP, NO_ASSISTS, { warp: true })
    // Jump from the spawn under the pivot and leave the Echo high, out of the bob's low sweep.
    stepSim(sim, { ...IDLE, jump: true, jumpPressed: true })
    for (let k = 2; k <= 20; k++) stepSim(sim, { ...IDLE, jump: true, echoPressed: k === 20 })
    expect(sim.field.echoes).toHaveLength(1)
    const echo = sim.field.echoes[0]!
    // Hold the Echo key at once: the warp fires at frame 32, just before the blow would come at 35.
    let warpedAt = -1
    for (let held = 1; held <= 16 && warpedAt < 0; held++) {
      stepSim(sim, { ...IDLE, echoHeldF: held })
      if (sim.field.echoes.length === 0) warpedAt = sim.frames
    }
    expect(warpedAt, 'warped to the Echo').toBe(32)
    expect(sim.player.x).toBe(echo.x + 10)
    expect(sim.blowCooldownF).toBe(PENDULUM_BLOW_GAP_F)
    // Put him under the bob at once, inside the 40 f window: the bob passes over, no blow.
    sim.player.x = 192
    sim.player.y = 162
    sim.player.vx = 0
    sim.player.vy = 0
    sim.player.grounded = true
    sim.thrown = false
    for (let f = 0; f < 12; f++) {
      stepSim(sim, IDLE)
      expect(sim.thrown, `frame ${sim.frames}`).toBe(false)
    }
    // The window runs out 40 f after the warp (frame 72); the next low pass throws him.
    let blownAt = -1
    for (let f = 0; f < 140 && blownAt < 0; f++) {
      stepSim(sim, IDLE)
      if (sim.thrown) blownAt = sim.frames
    }
    expect(blownAt).toBeGreaterThanOrEqual(warpedAt + PENDULUM_BLOW_GAP_F)
    expect(blownAt).toBeLessThan(160)
  })
})

describe('pendulum rule 4 and 5: a ghost it touches is taken along, through tiles', () => {
  /** A ghost left right of the pivot at the top of a jump is picked up by the bob and carried. */
  it('picks up a ghost right of the pivot, hangs it 4 px left of the bob, and sets it down at the left turning point', () => {
    const sim = createSim(SAFE_MAP, NO_ASSISTS, {})
    walkTo(sim, 219)
    jumpAndEcho(sim, 12, 25)
    expect(sim.field.echoes).toHaveLength(1)
    // Let the bob come round and take it.
    const takenAt = waitTaken(sim)
    expect(takenAt).toBeGreaterThan(0)
    const echo = sim.field.echoes[0]!
    expect(echo.pendulumSide).toBe(-1)
    expect(echo.pendulumReleaseAt).toBe(pendulumReleaseAt(-1))
    const releaseFrame = nextSwing(takenAt, 0)
    // Carried: 4 px in front of the bob on the side away from the pickup (the left), its top at the bob's centre.
    // The solid block at cols 19..21 stands in its way and does not stop it.
    while (sim.frames < releaseFrame - 1) {
      stepSim(sim, IDLE)
      const bob = pendulumBob(PIVOT, sim.frames)
      expect(sim.field.echoes[0]!.x).toBe(pendulumHangX(bob.x, -1))
      expect(sim.field.echoes[0]!.y).toBe(pendulumHangY(bob.y))
    }
    // Set down at the left turning point: the bob's left end, 36 px to its left, top at its centre.
    expect(sim.field.echoes[0]!.pendulumSide).toBe(-1)
    stepSim(sim, IDLE)
    expect(sim.frames).toBe(releaseFrame)
    const end = pendulumBob(PIVOT, releaseFrame)
    expect(sim.field.echoes[0]!.pendulumSide).toBeUndefined()
    expect(sim.field.echoes[0]!.x).toBe(pendulumHangX(end.x, -1))
    expect(sim.field.echoes[0]!.y).toBe(pendulumHangY(end.y))
    // It stays hanging there: the next frames do not move it, and the bob passing it does not take it again.
    const hx = sim.field.echoes[0]!.x
    const hy = sim.field.echoes[0]!.y
    for (let f = 0; f < 160; f++) {
      stepSim(sim, IDLE)
      if (sim.field.echoes.length === 0) break
      expect(sim.field.echoes[0]!.x).toBe(hx)
      expect(sim.field.echoes[0]!.y).toBe(hy)
    }
  })

  it('picks up a ghost left of the pivot, hangs it 4 px right of the bob, and sets it down at the right turning point', () => {
    const sim = createSim(SAFE_MAP, NO_ASSISTS, {})
    walkTo(sim, 181)
    jumpAndEcho(sim, 12, 25)
    const takenAt = waitTaken(sim)
    expect(takenAt).toBeGreaterThan(0)
    const echo = sim.field.echoes[0]!
    expect(echo.pendulumSide).toBe(1)
    expect(echo.pendulumReleaseAt).toBe(pendulumReleaseAt(1))
    const releaseFrame = nextSwing(takenAt, 80)
    while (sim.frames < releaseFrame - 1) stepSim(sim, IDLE)
    expect(sim.field.echoes[0]!.pendulumSide).toBe(1)
    stepSim(sim, IDLE)
    expect(sim.frames).toBe(releaseFrame)
    const end = pendulumBob(PIVOT, releaseFrame)
    expect(sim.field.echoes[0]!.pendulumSide).toBeUndefined()
    expect(sim.field.echoes[0]!.x).toBe(pendulumHangX(end.x, 1))
    expect(sim.field.echoes[0]!.y).toBe(pendulumHangY(end.y))
    // 4 px in front of the bob's right edge, top at its centre.
    expect(sim.field.echoes[0]!.x).toBe(end.x + 32 + 4)
    expect(sim.field.echoes[0]!.y).toBe(end.y + 16)
  })

  it('every ghost of one side ends in the same spot, whatever frame it was picked up on', () => {
    const spots: string[] = []
    for (const [jumpAt, echoAfter] of [[12, 25], [22, 18]] as const) {
      const sim = createSim(SAFE_MAP, NO_ASSISTS, {})
      walkTo(sim, 219)
      jumpAndEcho(sim, jumpAt, echoAfter)
      const takenAt = waitTaken(sim)
      expect(takenAt, `jump at ${jumpAt}`).toBeGreaterThan(0)
      const releaseFrame = nextSwing(takenAt, 0)
      until(sim, releaseFrame)
      const e = sim.field.echoes[0]!
      expect(e.pendulumSide).toBeUndefined()
      spots.push(`${e.x},${e.y}`)
    }
    expect(spots[0]).toBe(spots[1])
  })

  it('takes one ghost at a time, and a ghost is taken once', () => {
    const sim = createSim(SAFE_MAP, NO_ASSISTS, {})
    // Place two ghosts in the bob's path: one right of the pivot, then a second after the first is hung.
    walkTo(sim, 219)
    jumpAndEcho(sim, 12, 25)
    const first = waitTaken(sim)
    expect(first).toBeGreaterThan(0)
    const firstRelease = nextSwing(first, 0)
    until(sim, firstRelease)
    expect(sim.field.echoes[0]!.pendulumSide).toBeUndefined()
    // A second ghost left at the peak of a later jump, right of the pivot again.
    jumpAndEcho(sim, 60, 25)
    expect(sim.field.echoes).toHaveLength(2)
    // The second is taken when the bob comes by; never two carried at once.
    let carried = 0
    let secondTaken = -1
    for (let f = 0; f < 80; f++) {
      stepSim(sim, { ...IDLE, jump: true })
      const n = sim.field.echoes.filter((e) => e.pendulumSide !== undefined).length
      expect(n).toBeLessThanOrEqual(1)
      carried = Math.max(carried, n)
      if (secondTaken < 0 && n === 1) secondTaken = sim.frames
    }
    expect(carried).toBe(1)
    expect(secondTaken).toBeGreaterThan(0)
    // Once hung, the second is not taken again by the bob passing it.
    until(sim, nextSwing(secondTaken, 80))
    for (const e of sim.field.echoes) expect(e.pendulumTaken).toBe(true)
    expect(sim.field.echoes.filter((e) => e.pendulumSide !== undefined)).toHaveLength(0)
  })
})

describe('pendulum rule 4: a smooth bob lets Echoes pass through', () => {
  it('a smooth bob never takes a ghost in its path, leaves it where it was placed, and still throws a standing Pip', () => {
    const smooth = { smoothPendulums: [{ col: 12, row: 2 }] }
    const sim = createSim(SAFE_MAP, NO_ASSISTS, smooth)
    expect(sim.pendulums[0]!.carries).toBe(false)
    walkTo(sim, 219)
    jumpAndEcho(sim, 12, 25)
    expect(sim.field.echoes).toHaveLength(1)
    const x = sim.field.echoes[0]!.x
    const y = sim.field.echoes[0]!.y
    for (let f = 0; f < 160; f++) {
      stepSim(sim, IDLE)
      const e = sim.field.echoes[0]
      if (e === undefined) break
      expect(e.pendulumSide, `frame ${sim.frames}`).toBeUndefined()
      expect(e.pendulumTaken, `frame ${sim.frames}`).toBeUndefined()
      expect(e.x).toBe(x)
      expect(e.y).toBe(y)
    }
    // A standing Pip under the same smooth bob is thrown all the same.
    const thrown = createSim(THROW_MAP, NO_ASSISTS, smooth)
    let blownAt = -1
    for (let f = 0; f < 60 && blownAt < 0; f++) {
      stepSim(thrown, IDLE)
      if (thrown.thrown) blownAt = thrown.frames
    }
    expect(blownAt).toBe(35)
    expect(thrown.player.vy).toBe(PENDULUM_BLOW_VY)
  })
})

describe('pendulum rule 6: the warp is refused while the bob holds the ghost', () => {
  it('refuses a hold while carried and warps from the frame it is set down', () => {
    const sim = createSim(SAFE_MAP, NO_ASSISTS, { warp: true })
    walkTo(sim, 219)
    jumpAndEcho(sim, 12, 25)
    const takenAt = waitTaken(sim)
    expect(takenAt).toBeGreaterThan(0)
    const releaseFrame = nextSwing(takenAt, 0)
    // Hold the Echo key well before the release: the warp is refused (rope slack) and the ghost stays.
    until(sim, releaseFrame - 30)
    let refused = false
    for (let held = 1; held <= 16 && !refused; held++) {
      stepSim(sim, { ...IDLE, echoHeldF: held })
      if (sim.warpRefused) refused = true
    }
    expect(refused).toBe(true)
    expect(sim.field.echoes).toHaveLength(1)
    expect(sim.field.echoes[0]!.pendulumSide).toBe(-1)
    // At the release frame the ghost is set down; a fresh hold from that frame warps to it.
    until(sim, releaseFrame)
    expect(sim.field.echoes[0]!.pendulumSide).toBeUndefined()
    let warped = false
    for (let held = 1; held <= 16 && !warped; held++) {
      stepSim(sim, { ...IDLE, echoHeldF: held })
      if (sim.field.echoes.length === 0) warped = true
    }
    expect(warped).toBe(true)
  })
})

describe('pendulum rule 7: harmless outside its box, and the swing goes on with the level clock', () => {
  it('never touches a walking Pip under it: no blow, no death, no power lost, across a whole swing', () => {
    const sim = createSim(SAFE_MAP, NO_ASSISTS, {})
    walkTo(sim, 200)
    for (let f = 0; f < 200; f++) {
      stepSim(sim, IDLE)
      expect(sim.thrown).toBe(false)
      expect(sim.deaths).toBe(0)
    }
    expect(sim.power).toBe('small')
    // Walking under the whole swing, back and forth, untouched too.
    for (let f = 0; f < 200; f++) stepSim(sim, f % 80 < 40 ? LEFT : RIGHT)
    expect([sim.thrown, sim.deaths, sim.power]).toEqual([false, 0, 'small'])
  })

  it('keeps its clock across a death: the bob is where the frame says, and the ghost is gone', () => {
    const sim = createSim(SAFE_MAP, NO_ASSISTS, {})
    walkTo(sim, 219)
    jumpAndEcho(sim, 12, 25)
    const takenAt = waitTaken(sim)
    expect(takenAt).toBeGreaterThan(0)
    until(sim, takenAt + 20)
    const frame = sim.frames
    respawnPlayer(sim)
    expect(sim.frames).toBe(frame)
    expect(sim.field.echoes).toHaveLength(0)
    stepSim(sim, IDLE)
    // The swing is a pure function of the frame: the bob after the death is the bob of frame + 1.
    expect(pendulumBob(PIVOT, sim.frames)).toEqual(pendulumBob(PIVOT, frame + 1))
    expect(pendulumAt(sim.frames).x).toBe(pendulumAt(frame + 1).x)
    expect(pendulumAt(sim.frames).y).toBe(pendulumAt(frame + 1).y)
  })
})

describe('pendulum rule 8: a tick at each turning point', () => {
  it('raises clock-tick at frames 80 and 160 when the pendulum is in earshot, and at no other frame', () => {
    const sim = createSim(SAFE_MAP, NO_ASSISTS, {})
    const watcher = new SoundWatcher()
    const ticks: number[] = []
    for (let f = 0; f < 200; f++) {
      watcher.before(sim, IDLE)
      stepSim(sim, IDLE)
      const events = watcher.after(sim, IDLE)
      if (events.includes('clock-tick')) ticks.push(sim.frames)
    }
    expect(ticks).toEqual([80, 160])
  })

  it('stays silent when every pendulum is out of earshot', () => {
    const far = parseLevel(['S' + '.'.repeat(40) + 'o' + '.'.repeat(10) + 'F', '#'.repeat(53)])
    const sim = createSim(far, NO_ASSISTS, {})
    const watcher = new SoundWatcher()
    const ticks: number[] = []
    for (let f = 0; f < 170; f++) {
      watcher.before(sim, IDLE)
      stepSim(sim, IDLE)
      if (watcher.after(sim, IDLE).includes('clock-tick')) ticks.push(sim.frames)
    }
    expect(ticks).toEqual([])
  })
})

describe('the pendulum helpers', () => {
  it('gives both drop points of a carrier bob, and the frames until the next release (1..160)', () => {
    const drops = pendulumDropPoints(PIVOT)
    const leftBob = pendulumBob(PIVOT, 0)
    const rightBob = pendulumBob(PIVOT, 80)
    expect(drops.left).toEqual({ x: pendulumHangX(leftBob.x, -1), y: pendulumHangY(leftBob.y), side: -1 })
    expect(drops.right).toEqual({ x: pendulumHangX(rightBob.x, 1), y: pendulumHangY(rightBob.y), side: 1 })
    expect(pendulumFramesToRelease(0, 80)).toBe(80)
    expect(pendulumFramesToRelease(79, 80)).toBe(1)
    // Picked up on the release frame itself, the ghost waits a whole swing (the pickup follows the release).
    expect(pendulumFramesToRelease(80, 80)).toBe(160)
    expect(pendulumFramesToRelease(100, 0)).toBe(60)
  })

  it('lights the launch chevron only on the rightward pass that can strike a standing Pip on the strip', () => {
    // Map A's floor is row 10 (y 160); pivot (200, 40). A 3-tile strip under the pivot: cols 10..12.
    const lit: number[] = []
    for (let f = 0; f < 160; f++) if (pendulumLaunchesRight(PIVOT, f, 10, 12, 10)) lit.push(f)
    // Rightward pass only: the return pass (frames 80..159) can only throw left.
    expect(lit.length).toBeGreaterThan(0)
    expect(lit.every((f) => f < 80)).toBe(true)
    // Every frame of the rightward pass in which the bob overlaps a standing Pip's band is lit, and no
    // frame where the bob is too high to touch him or already past the strip is.
    for (let f = 0; f < 80; f++) {
      const bob = pendulumBob(PIVOT, f)
      const hit = bob.x + bob.w > 10 * TILE && bob.x < 13 * TILE && bob.y + bob.h > 10 * TILE - 14 && bob.y < 10 * TILE
      expect(pendulumLaunchesRight(PIVOT, f, 10, 12, 10), `frame ${f}`).toBe(hit)
    }
    expect(lit[0]).toBeGreaterThan(0)
    expect(lit[lit.length - 1]).toBeLessThan(80)
  })

  it('reads the side and the release frame from the pickup side', () => {
    expect(pendulumSideFor({ x: 100, w: 32 }, 200)).toBe(1)
    expect(pendulumSideFor({ x: 260, w: 32 }, 200)).toBe(-1)
    expect(pendulumReleaseAt(1)).toBe(80)
    expect(pendulumReleaseAt(-1)).toBe(0)
    expect(PENDULUM_HANG_DX).toBe(36)
    expect(pendulumDirection(0)).toBe(1)
    expect(pendulumDirection(40)).toBe(1)
    expect(pendulumDirection(80)).toBe(-1)
    expect(pendulumDirection(120)).toBe(-1)
    expect(pendulumDirection(160)).toBe(1)
  })
})
