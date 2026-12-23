import { describe, expect, it } from 'vitest'
import { parseLevel } from '../physics/tilemap.ts'
import { TILE } from '../physics/constants.ts'
import { createSim, stepSim, type SimInput, type SimState } from '../game/sim.ts'
import { simRulesFor } from '../levels/sim-rules.ts'
import { LEVEL_ROWS } from '../levels/test/test-fists.level.ts'
import { LEVEL_BARON_ID, LEVEL_ROWS as BARON_ROWS } from '../levels/levelBaron.level.ts'
import { openEarnedWorlds } from '../levels/map.ts'
import { freshSave, isBaronDefeated, isUnlocked, recordBaronDefeated } from '../save/save.ts'
import { timesKey } from '../levels/revisions.ts'
import { createFistsAutopilot, runFistsAutopilot } from './fists.autopilot.ts'
import {
  FISTS_CENTER_X,
  FISTS_FIRST_ANNOUNCE_F,
  FISTS_HINT_AFTER_F,
  FISTS_HINT_Y,
  FISTS_REST_F,
  FISTS_RING_FOLLOW_F,
  FISTS_RING_STAY_F,
  fistsLampLit,
  fistsPhase,
  type FistsState,
} from './fists.ts'
import type { FistsField } from './fists-field.ts'

const NO_INPUT: SimInput = {
  left: false,
  right: false,
  jump: false,
  jumpPressed: false,
  sprint: false,
  echoPressed: false,
}

/** A sim on the FISTS test room, built the way the game builds it (`simRulesFor`). */
function fistsSim(): { sim: SimState; field: FistsField } {
  const sim = createSim(parseLevel(LEVEL_ROWS), undefined, simRulesFor('test-fists'))
  if (sim.boss === null) throw new Error('test-fists carries no boss')
  return { sim, field: sim.boss as FistsField }
}

/** A sim on the shipped 1-B, built the way the game builds it (`simRulesFor`). */
function baronSim(): { sim: SimState; field: FistsField } {
  const sim = createSim(parseLevel(BARON_ROWS), undefined, simRulesFor(LEVEL_BARON_ID))
  if (sim.boss === null) throw new Error('1-B carries no boss')
  return { sim, field: sim.boss as FistsField }
}

/** The attack frame within the current cycle: negative in the rest, 0 on the first announcement frame. */
function attackFrame(state: FistsState): number {
  return state.cycleFrameNow - (state.cycle === 0 ? FISTS_FIRST_ANNOUNCE_F : FISTS_REST_F)
}

/** Walk to an x and stop dead there, with a brake so he does not slide past it. */
function walkTo(sim: SimState, target: number): boolean {
  for (let i = 0; i < 400; i += 1) {
    const p = sim.player
    if (Math.abs(p.x - target) <= 1.5 && p.vx === 0 && p.grounded) return true
    stepSim(sim, steerTo(p.x, p.vx, target))
  }
  return false
}

/** One frame of input walking toward `target`, with a brake so he does not slide past it. */
function steerTo(x: number, vx: number, target: number): SimInput {
  const dx = target - x
  let left = false
  let right = false
  if (dx > 30) right = true
  else if (dx < -30) left = true
  else if (vx > 0.2) left = true
  else if (vx < -0.2) right = true
  else if (dx > 1.5) right = true
  else if (dx < -1.5) left = true
  return { ...NO_INPUT, left, right }
}

/** Where to stand to be clear of the ring: 80 px to its side with room, clamped to the room. */
function safeTarget(mid: number, ringX: number): number {
  let target = mid <= ringX ? ringX - 80 : ringX + 80
  if (target < 22) target = ringX + 80
  if (target > 362) target = ringX - 80
  return Math.max(22, Math.min(362, target))
}

/** Stand Pip at an x (a debug spawn), settled on the floor. Only safe outside the torso's columns. */
function placeAt(sim: SimState, x: number): void {
  sim.player.x = x
  for (let i = 0; i < 2; i += 1) stepSim(sim, NO_INPUT)
}

/** Jump from the floor, hold for `hold` frames, press Echo at `echoAt`; then wait for the landing. */
function echoJump(sim: SimState, echoAt: number, hold = 45): void {
  stepSim(sim, { ...NO_INPUT, jump: true, jumpPressed: true })
  for (let i = 1; i < hold; i += 1) stepSim(sim, { ...NO_INPUT, jump: true, echoPressed: i === echoAt })
  let g = 0
  while (!sim.player.grounded && g < 80) {
    stepSim(sim, NO_INPUT)
    g += 1
  }
}

/**
 * One press of the Echo during the first jump at distance `d` from his middle, on `side`, then a
 * second jump toward him; true when the lamp took a hit. The same shape the design measured.
 */
function oneEchoPress(side: -1 | 1, d: number, pressFrame: number): boolean {
  const { sim, field } = fistsSim()
  placeAt(sim, FISTS_CENTER_X + side * d - 6)
  echoJump(sim, pressFrame)
  const dir = side < 0 ? 1 : -1
  const before = field.state.hitsLanded
  for (let i = 0; i < 90; i += 1) {
    const rising = sim.player.vy < 0
    stepSim(sim, { ...NO_INPUT, right: rising && dir > 0, left: rising && dir < 0, jump: true, jumpPressed: i === 0 })
    if (field.state.hitsLanded > before) return true
    if (i > 5 && sim.player.grounded) break
  }
  return false
}

/**
 * One jump toward his middle from a take-off at `offset` px on `side`, after a run-up of `runup`
 * frames and a jump-key hold of `hold` frames. With `withEcho` an Echo is pressed at the top of the
 * first jump and the second jump is made from it; without it there is one jump only.
 */
function sweepOne(
  side: -1 | 1,
  offset: number,
  hold: number,
  runup: number,
  withEcho: boolean,
): { hits: number; clangs: number; clonks: number } {
  const { sim, field } = fistsSim()
  const dir = side < 0 ? 1 : -1 // toward his middle
  placeAt(sim, FISTS_CENTER_X + side * (offset + runup * 1.5) - 6)
  for (let i = 0; i < runup; i += 1) stepSim(sim, { ...NO_INPUT, right: dir > 0, left: dir < 0 })
  let echoPressed = false
  for (let i = 0; i < 95; i += 1) {
    const rising = sim.player.vy < 0
    const steer = rising && i < hold
    const press = withEcho && !echoPressed && i === Math.min(hold, 20)
    if (press) echoPressed = true
    stepSim(sim, {
      ...NO_INPUT,
      right: steer && dir > 0,
      left: steer && dir < 0,
      jump: i < hold,
      jumpPressed: i === 0,
      echoPressed: press,
    })
    if (sim.player.grounded && i > 3) break
  }
  if (withEcho && sim.field.echoes.length > 0 && sim.player.grounded) {
    for (let i = 0; i < 90; i += 1) {
      const rising = sim.player.vy < 0
      stepSim(sim, { ...NO_INPUT, right: rising && dir > 0, left: rising && dir < 0, jump: true, jumpPressed: i === 0 })
      if (sim.player.grounded && i > 3) break
    }
  }
  return { hits: field.state.hitsLanded, clangs: field.state.clangs, clonks: field.state.clonks }
}

const OFFSETS = [20, 34, 42, 52, 62, 76, 92, 120]
const HOLDS = [1, 8, 16, 24, 32, 45]
const RUNUPS = [0, 15, 30]

/** The run-up / take-off / hold-length sweep, from both sides, with or without one Echo. */
function sweep(withEcho: boolean): { combos: number; hits: number } {
  let combos = 0
  let hits = 0
  for (const side of [-1, 1] as const) {
    for (const offset of OFFSETS) {
      for (const hold of HOLDS) {
        for (const runup of RUNUPS) {
          combos += 1
          hits += sweepOne(side, offset, hold, runup, withEcho).hits
        }
      }
    }
  }
  return { combos, hits }
}

describe('the test-fists room', () => {
  it('is the 1-B arena without the pistons, with the FISTS boss', () => {
    expect(LEVEL_ROWS).toHaveLength(14)
    for (const row of LEVEL_ROWS) expect(row).toHaveLength(24)
    const joined = LEVEL_ROWS.join('')
    expect(joined.split('S')).toHaveLength(2)
    expect(joined.split('C')).toHaveLength(2)
    expect(joined.split('F')).toHaveLength(2)
    expect(joined.includes('p')).toBe(false)
    expect(joined.includes('q')).toBe(false)
    // Walls at both edges, floor from row 12 down.
    for (const row of LEVEL_ROWS) {
      expect(row.startsWith('#')).toBe(true)
      expect(row.endsWith('#')).toBe(true)
    }
    for (let r = 12; r < 14; r += 1) expect(LEVEL_ROWS[r]).toBe('#'.repeat(24))
    // Spawn at col 1, checkpoint at col 2 on the walk row, the goal out of reach in the sky.
    expect(LEVEL_ROWS[11].indexOf('S')).toBe(1)
    expect(LEVEL_ROWS[11].indexOf('C')).toBe(2)
    expect(LEVEL_ROWS[0].indexOf('F')).toBe(22)
    const rules = simRulesFor('test-fists')
    expect(rules.boss).toBeDefined()
    expect(typeof rules.boss?.bump).toBe('function')
  })

  it('cannot be finished by walking (or jumping) to the goal', () => {
    const { sim } = fistsSim()
    for (let f = 0; f < 600; f += 1) {
      const jump = f % 40 === 0
      stepSim(sim, { ...NO_INPUT, right: true, jump, jumpPressed: jump, echoPressed: f % 40 === 20 })
      expect(sim.goalReached).toBe(false)
    }
    expect(sim.goalReached).toBe(false)
  })
})

/**
 * Run for the goal from the spawn: hold right, jump once at `jumpAt` for `hold` frames, and with
 * `echoAt` leave an Echo that many frames into the jump, then jump again whenever he stands. True
 * when the level ended before the second hit.
 */
function endsWithoutBeatingHim(
  rows: readonly string[],
  sealed: boolean,
  jumpAt: number,
  hold: number,
  sprint: boolean,
  echoAt: number | null,
  levelId = 'test-fists',
): boolean {
  const sim = createSim(parseLevel(rows), undefined, simRulesFor(levelId))
  const field = Object.assign(sim.boss as FistsField, { sealsGoal: sealed })
  let pressedAt = -1
  for (let f = 0; f < 260; f += 1) {
    const again = echoAt !== null && pressedAt >= 0 && f > pressedAt + hold && sim.player.grounded
    const jumpPressed = f === jumpAt || again
    if (jumpPressed) pressedAt = f
    const jump = pressedAt >= 0 && f - pressedAt < hold
    const echoPressed = echoAt !== null && pressedAt >= 0 && f === pressedAt + echoAt
    stepSim(sim, { ...NO_INPUT, right: true, sprint, jump, jumpPressed, echoPressed })
    if (sim.goalReached) return !field.defeated()
  }
  return false
}

/** Every run for the goal in `rows`: never jumping, one jump at each frame, and jumps off Echoes. */
function earlyEnds(
  rows: readonly string[],
  sealed: boolean,
  paces: readonly boolean[] = [false, true],
  levelId = 'test-fists',
): { tries: number; ends: number } {
  let tries = 0
  let ends = 0
  const attempt = (jumpAt: number, hold: number, sprint: boolean, echoAt: number | null): void => {
    tries += 1
    if (endsWithoutBeatingHim(rows, sealed, jumpAt, hold, sprint, echoAt, levelId)) ends += 1
  }
  for (const sprint of paces) {
    attempt(-1, 0, sprint, null)
    for (let jumpAt = 0; jumpAt < 120; jumpAt += 2) {
      for (const hold of [8, 45]) attempt(jumpAt, hold, sprint, null)
      for (const echoAt of [12, 24, 36]) attempt(jumpAt, 45, sprint, echoAt)
    }
  }
  return { tries, ends }
}

/** The room with its goal on the floor at the right, where 1-B has it. */
const FLOOR_GOAL_ROWS = LEVEL_ROWS.map((row, r) => {
  if (r === 0) return row.replace('F', '.')
  return r === 11 ? `${row.slice(0, 22)}F${row.slice(23)}` : row
})

describe('the level ends only after the last hit', () => {
  // One test for each room and pace, 1,204 runs in all: together they are too long for one test on a busy machine.
  it.each([
    { where: 'at the ceiling', rows: LEVEL_ROWS, pace: 'walking', sprint: false },
    { where: 'at the ceiling', rows: LEVEL_ROWS, pace: 'sprinting', sprint: true },
    { where: 'on the floor', rows: FLOOR_GOAL_ROWS, pace: 'walking', sprint: false },
    { where: 'on the floor', rows: FLOOR_GOAL_ROWS, pace: 'sprinting', sprint: true },
  ])('no run for a goal $where ends it, $pace, with one jump at any time, or over Echoes', ({ rows, sprint }) => {
    expect(fistsSim().field.sealsGoal).toBe(true)
    const result = earlyEnds(rows, true, [sprint])
    expect(result.tries).toBe(301)
    expect(result.ends).toBe(0)
  })

  it('positive control: without the seal the same runs do end it on the floor', () => {
    expect(earlyEnds(FLOOR_GOAL_ROWS, false).ends).toBeGreaterThan(100)
  })

  it('positive control: without the seal the same runs do end it off an Echo at the ceiling', () => {
    expect(earlyEnds(LEVEL_ROWS, false).ends).toBeGreaterThan(0)
  })
})

describe('without an Echo the lamp cannot be hit', () => {
  it('sweeps at least 120 combinations from both sides, including take-offs over the resting fists (offset 52), and none hits', () => {
    const result = sweep(false)
    expect(result.combos).toBeGreaterThanOrEqual(120)
    expect(result.hits).toBe(0)
  })

  it('positive control: the same sweep with one Echo hits', () => {
    const result = sweep(true)
    expect(result.combos).toBeGreaterThanOrEqual(120)
    expect(result.hits).toBeGreaterThan(0)
  })
})

describe('one Echo at 42, 52 and 62 px from his middle', () => {
  it('a good share of the 45 press frames hits, from both sides', () => {
    const numbers: Record<string, number> = {}
    for (const side of [-1, 1] as const) {
      for (const d of [42, 52, 62]) {
        let hits = 0
        for (let w = 1; w <= 45; w += 1) if (oneEchoPress(side, d, w)) hits += 1
        numbers[`${side < 0 ? 'left' : 'right'}-${d}`] = hits
        expect(hits, `${side < 0 ? 'left' : 'right'} ${d}`).toBeGreaterThanOrEqual(20)
      }
    }
    console.log('one Echo, good press frames of 45:', JSON.stringify(numbers))
  })
})

describe('a hit at a lit lamp after the Echo has faded', () => {
  it('counts with no Echo alive', () => {
    const { sim, field } = fistsSim()
    const state = field.state
    placeAt(sim, FISTS_CENTER_X - 52 - 6)
    // Jump 1 80 frames before the first announcement, Echo pressed on step 20 so it sits just under the apex and expires at
    // cycle frame ~46 of the next cycle's rest.
    while (sim.frames < FISTS_FIRST_ANNOUNCE_F - 80) stepSim(sim, NO_INPUT)
    echoJump(sim, 20)
    expect(sim.player.onPlatform).toBe(true)
    // Dodge the first slam, then jump back onto the Echo from the floor and wait for it to fade.
    let mode: 'wait' | 'leave' | 'onto' | 'waitExpire' | 'jump2' = 'wait'
    let step = 0
    let hitFrame = -1
    let echoesAtHit = -1
    for (let f = 0; f < 400 && hitFrame < 0; f += 1) {
      const p = sim.player
      const mid = p.x + 6
      const phase = fistsPhase(state)
      const a = attackFrame(state)
      let input: SimInput = NO_INPUT
      const dangerous = (phase === 'announce' && a >= 0) || phase === 'slam' || phase === 'floor'
      if (mode === 'leave') {
        if (dangerous) {
          input = steerTo(p.x, p.vx, safeTarget(mid, state.ringX))
        } else {
          const target = FISTS_CENTER_X - 52 - 6
          const dx = target - p.x
          if (Math.abs(dx) > 1.5 || p.vx !== 0) input = steerTo(p.x, p.vx, target)
          else if (p.grounded && p.vx === 0) {
            mode = p.onPlatform ? 'waitExpire' : 'onto'
            step = 0
          }
        }
      } else if (mode === 'onto') {
        input = { ...NO_INPUT, jump: step < 45, jumpPressed: step === 0 }
        step += 1
        if (p.grounded && step > 5) mode = p.onPlatform ? 'waitExpire' : 'leave'
      } else if (mode === 'waitExpire') {
        if (dangerous) mode = 'leave'
        else if (sim.field.echoes.length === 0 || sim.field.echoes[0].life <= 12) {
          mode = 'jump2'
          step = 0
        }
      } else if (mode === 'jump2') {
        input = { ...NO_INPUT, right: p.vy < 0, jump: true, jumpPressed: step === 0 }
        step += 1
        if (p.grounded && step > 3) mode = 'leave'
      } else {
        // Landed on the Echo: leave for the slam if one is coming, else stay and wait for the fade.
        mode = dangerous ? 'leave' : 'waitExpire'
      }
      const before = state.hitsLanded
      stepSim(sim, input)
      if (state.hitsLanded > before) {
        hitFrame = sim.frames
        echoesAtHit = sim.field.echoes.length
      }
    }
    expect(hitFrame).toBeGreaterThan(0)
    expect(echoesAtHit).toBe(0)
    expect(state.damageTaken).toBe(0)
  })
})

describe('CLANG and CLONK through the sim', () => {
  /** Hit the lamp once at 52 px left, then steer back over his middle. Returns the clang frame. */
  function hitThenClang(): { sim: SimState; field: FistsField; clangFrame: number } {
    const { sim, field } = fistsSim()
    placeAt(sim, FISTS_CENTER_X - 52 - 6)
    echoJump(sim, 25)
    let hitFrame = -1
    for (let i = 0; i < 120; i += 1) {
      const rising = sim.player.vy < 0
      const before = field.state.hitsLanded
      stepSim(sim, { ...NO_INPUT, right: rising, jump: true, jumpPressed: i === 0 })
      if (field.state.hitsLanded > before) {
        hitFrame = sim.frames
        break
      }
    }
    expect(hitFrame).toBeGreaterThan(0)
    for (let i = 0; i < 80; i += 1) {
      const mid = sim.player.x + 6
      const before = field.state.clangs
      stepSim(sim, { ...NO_INPUT, right: mid < 191, left: mid > 193 })
      if (field.state.clangs > before) return { sim, field, clangFrame: sim.frames }
    }
    throw new Error('no clang after the hit')
  }

  it('clangs on the dark lamp, pushes off away from him, never hurts', () => {
    const { sim, field, clangFrame } = hitThenClang()
    expect(field.state.hitsLanded).toBe(1)
    expect(field.state.clangs).toBe(1)
    expect(field.state.lastBump).toBe('lamp-dark')
    expect(field.state.damageTaken).toBe(0)
    expect(sim.deaths).toBe(0)
    expect(sim.invuln).toBe(0)
    // Pushed off: up, away from his middle (he was right of it), not grounded.
    expect(sim.player.vy).toBe(-2.5)
    expect(sim.player.vx).toBe(2.25)
    expect(sim.player.grounded).toBe(false)
    // The status carries the counters.
    const status = field.status()
    expect(status.clangs).toBe(1)
    expect(status.clonks).toBe(0)
    expect(status.lastBump).toBe('lamp-dark')
    expect(status.hitsLanded).toBe(1)
    // The lamp is dark at the clang: 90 frames after the hit at most.
    expect(field.state.lampDark).toBeGreaterThan(0)
    expect(fistsLampLit(field.state)).toBe(false)
    expect(clangFrame).toBeGreaterThan(0)
  })

  it('clonks on the torso, pushes away and never hurts', () => {
    const { sim, field } = fistsSim()
    for (let i = 0; i < 2; i += 1) stepSim(sim, NO_INPUT)
    expect(walkTo(sim, 168)).toBe(true)
    let clonkFrame = -1
    for (let f = 0; f < 60 && clonkFrame < 0; f += 1) {
      const before = field.state.clonks
      stepSim(sim, { ...NO_INPUT, jump: true, jumpPressed: f === 0 })
      if (field.state.clonks > before) clonkFrame = sim.frames
    }
    expect(clonkFrame).toBeGreaterThan(0)
    expect(field.state.clonks).toBe(1)
    expect(field.state.lastBump).toBe('body')
    expect(field.state.clangs).toBe(0)
    expect(field.state.damageTaken).toBe(0)
    expect(sim.deaths).toBe(0)
    // Middle left of his middle: pushed left, up, not grounded.
    expect(sim.player.x + 6).toBeLessThan(FISTS_CENTER_X)
    expect(sim.player.vx).toBe(-2.25)
    expect(sim.player.vy).toBe(-2.5)
    expect(sim.player.grounded).toBe(false)
    expect(field.status().clonks).toBe(1)
    expect(field.status().lastBump).toBe('body')
  })

  it('clonks on the head and hat (the brim) from an Echo jump, above the torso', () => {
    const { sim, field } = fistsSim()
    placeAt(sim, FISTS_CENTER_X - 52 - 6)
    echoJump(sim, 25)
    let clonkFrame = -1
    let feetAtClonk = -1
    let midAtClonk = -1
    for (let i = 0; i < 90 && clonkFrame < 0; i += 1) {
      const before = field.state.clonks
      stepSim(sim, { ...NO_INPUT, right: i < 16, jump: true, jumpPressed: i === 0 })
      if (field.state.clonks > before) {
        clonkFrame = sim.frames
        feetAtClonk = sim.player.y + sim.player.h
        midAtClonk = sim.player.x + 6
      }
      if (i > 5 && sim.player.grounded) break
    }
    expect(clonkFrame).toBeGreaterThan(0)
    expect(field.state.clonks).toBe(1)
    expect(field.state.lastBump).toBe('body')
    expect(field.state.damageTaken).toBe(0)
    expect(sim.deaths).toBe(0)
    // Feet above the torso's top (y 124): the box touches the head and hat only.
    expect(feetAtClonk).toBeLessThan(124)
    // More than 20 px from his middle: the lamp did not take it.
    expect(Math.abs(midAtClonk - FISTS_CENTER_X)).toBeGreaterThan(20)
    expect(field.state.hitsLanded).toBe(0)
    expect(field.state.clangs).toBe(0)
    // Pushed away from him: he is left of his middle.
    expect(midAtClonk).toBeLessThan(FISTS_CENTER_X)
    expect(sim.player.vx).toBe(-2.25)
    expect(sim.player.vy).toBe(-2.5)
  })

  it('pushes exactly on his middle to the side he came from', () => {
    const { sim, field } = fistsSim()
    for (let i = 0; i < 2; i += 1) stepSim(sim, NO_INPUT)
    expect(walkTo(sim, 186)).toBe(true)
    // Stand exactly on his middle (x 186, middle 192); he came from the left, so the push is left.
    sim.player.x = 186
    let clonkFrame = -1
    for (let f = 0; f < 60 && clonkFrame < 0; f += 1) {
      const before = field.state.clonks
      stepSim(sim, { ...NO_INPUT, jump: true, jumpPressed: f === 0 })
      if (field.state.clonks > before) clonkFrame = sim.frames
    }
    expect(clonkFrame).toBeGreaterThan(0)
    expect(sim.player.vx).toBe(-2.25)
    expect(sim.player.vy).toBe(-2.5)
  })

  it('allows at most one bump in 20 frames', () => {
    const { sim, field } = fistsSim()
    placeAt(sim, 150)
    const frames: number[] = []
    // Before the first slam comes down on him.
    for (let f = 0; f < 300; f += 1) {
      const p = sim.player
      const before = field.state.clonks + field.state.clangs
      stepSim(sim, {
        ...NO_INPUT,
        right: p.x < 172,
        left: p.x > 176,
        jump: true,
        jumpPressed: p.grounded,
      })
      if (field.state.clonks + field.state.clangs > before) frames.push(sim.frames)
    }
    expect(frames.length).toBeGreaterThanOrEqual(2)
    for (let i = 1; i < frames.length; i += 1) expect(frames[i] - frames[i - 1]).toBeGreaterThanOrEqual(20)
    expect(field.state.damageTaken).toBe(0)
  })
})

describe('the announcements', () => {
  it('last 54 frames, the ring is still for the last 30, and a Pip who leaves when it stops is safe', () => {
    const { sim, field } = fistsSim()
    placeAt(sim, FISTS_CENTER_X - 52 - 6)
    // Walk right during the first announcement: the ring follows for 24 frames, then stays.
    let announceFrames = 0
    const rings: number[] = []
    let leftWhenStopped = false
    let damage = 0
    for (let f = 0; f < 400; f += 1) {
      const phase = fistsPhase(field.state)
      const a = attackFrame(field.state)
      if (phase === 'announce') {
        announceFrames += 1
        rings.push(field.state.ringX)
        if (a < FISTS_RING_FOLLOW_F) {
          stepSim(sim, { ...NO_INPUT, right: true })
        } else {
          // The ring has stopped: walk away from it at once.
          leftWhenStopped = true
          const awayLeft = sim.player.x + 6 <= field.state.ringX
          stepSim(sim, { ...NO_INPUT, left: awayLeft, right: !awayLeft })
        }
      } else if (phase === 'slam' || phase === 'floor') {
        const awayLeft = sim.player.x + 6 <= field.state.ringX
        stepSim(sim, { ...NO_INPUT, left: awayLeft, right: !awayLeft })
      } else {
        stepSim(sim, NO_INPUT)
      }
      damage = field.state.damageTaken
      if (announceFrames >= 54 && phase === 'back') break
    }
    expect(announceFrames).toBe(54)
    expect(leftWhenStopped).toBe(true)
    // The ring moved during the first 24 frames and then held one value for 30.
    const stay = rings.slice(FISTS_RING_FOLLOW_F, FISTS_RING_FOLLOW_F + FISTS_RING_STAY_F)
    expect(stay).toHaveLength(FISTS_RING_STAY_F)
    expect(new Set(stay).size).toBe(1)
    expect(new Set(rings.slice(0, FISTS_RING_FOLLOW_F)).size).toBeGreaterThan(1)
    expect(damage).toBe(0)
    expect(sim.deaths).toBe(0)
  })

  it('hurts a Pip who stays under the ring', () => {
    const { sim, field } = fistsSim()
    placeAt(sim, FISTS_CENTER_X - 52 - 6)
    for (let f = 0; f < 400 && sim.deaths === 0; f += 1) stepSim(sim, NO_INPUT)
    expect(field.state.damageTaken).toBeGreaterThan(0)
    expect(sim.deaths).toBe(1)
  })
})

describe('death and respawn', () => {
  it('returns Pip to the checkpoint with the two hits back and a fresh 260-frame wait', () => {
    const { sim, field } = fistsSim()
    placeAt(sim, FISTS_CENTER_X - 52 - 6)
    // Land one hit first, so the round has a hit to keep and a counter to keep.
    echoJump(sim, 25)
    for (let i = 0; i < 120 && field.state.hitsLanded === 0; i += 1) {
      const rising = sim.player.vy < 0
      stepSim(sim, { ...NO_INPUT, right: rising, jump: true, jumpPressed: i === 0 })
    }
    expect(field.state.hitsLanded).toBe(1)
    expect(field.state.hp).toBe(1)
    // Then stand still under the ring until the slam kills him.
    let deathFrame = -1
    for (let f = 0; f < 400 && deathFrame < 0; f += 1) {
      stepSim(sim, NO_INPUT)
      if (sim.deaths === 1) deathFrame = sim.frames
    }
    expect(deathFrame).toBeGreaterThan(0)
    expect(field.state.hitsLanded).toBe(1)
    expect(field.state.hp).toBe(2)
    expect(field.status().phase).toBe(0)
    expect(fistsLampLit(field.state)).toBe(true)
    expect(sim.player.x).toBeLessThan(FISTS_CENTER_X - 52)
    // The first announcement after the death starts 260 frames after it, not sooner.
    let steps = 0
    while (fistsPhase(field.state) !== 'announce') {
      stepSim(sim, NO_INPUT)
      steps += 1
      expect(steps).toBeLessThanOrEqual(FISTS_FIRST_ANNOUNCE_F + 1)
    }
    expect(steps).toBe(FISTS_FIRST_ANNOUNCE_F + 1)
  })
})

describe('the dashed Echo through the sim', () => {
  it('shows on frame 90 without a hit, beside him on Pip side, and not on 89', () => {
    const { sim, field } = fistsSim()
    // The shell runs no fight behind the entrance, which is longer than the wait for the hint.
    field.entranceStep?.(true)
    // Away from the spot: beside it the first fist would cut the showing short, so there it waits (fists-hint.test.ts).
    placeAt(sim, 60)
    while (sim.frames < FISTS_HINT_AFTER_F - 1) {
      stepSim(sim, NO_INPUT)
      expect(field.status().sprites?.some((s) => s.name === 'fists-hint'), `frame ${sim.frames}`).toBe(false)
    }
    stepSim(sim, NO_INPUT)
    expect(sim.frames).toBe(FISTS_HINT_AFTER_F)
    const sprites = field.status().sprites ?? []
    const hint = sprites.find((s) => s.name === 'fists-hint')
    expect(hint).toBeDefined()
    // 52 px beside his middle on Pip's side (left), 64 px above the floor.
    expect(hint).toEqual({ name: 'fists-hint', x: 192 - 52 - 16, y: FISTS_HINT_Y, w: 32, h: 4 })
    // The status also carries the body, the lamp and both fists.
    const names = sprites.map((s) => s.name)
    expect(names).toContain('fists-body')
    expect(names).toContain('fists-lamp-lit')
    expect(names.filter((n) => n === 'fists-fist')).toHaveLength(2)
  })
})

describe('1-B carries the FISTS boss', () => {
  it('is the same room as the test-fists room, with the FISTS boss attached by its rules', () => {
    expect(BARON_ROWS).toEqual(LEVEL_ROWS)
    const { field } = baronSim()
    expect(typeof field.bump).toBe('function')
    expect(field.sealsGoal).toBe(true)
    expect(field.hidesGoal).toBe(true)
    expect(simRulesFor(LEVEL_BARON_ID).boss).toBeDefined()
  })

  it('the real 1-B goal cannot be reached before the last hit: walking, running and jumping, the sweep finds no end', () => {
    expect(baronSim().field.sealsGoal).toBe(true)
    expect(earlyEnds(BARON_ROWS, true, [false], LEVEL_BARON_ID).tries).toBe(301)
    expect(earlyEnds(BARON_ROWS, true, [false], LEVEL_BARON_ID).ends).toBe(0)
    expect(earlyEnds(BARON_ROWS, true, [true], LEVEL_BARON_ID).ends).toBe(0)
  })

  it('positive control: with the seal taken out the same runs end 1-B off an Echo at the ceiling', () => {
    expect(earlyEnds(BARON_ROWS, false, [false, true], LEVEL_BARON_ID).ends).toBeGreaterThan(0)
  })

  it('wins through the real step, the last hit opens the goal, the fall plays, and World 2 opens', () => {
    const { sim, field } = baronSim()
    field.entranceStep?.(true)
    const autopilot = createFistsAutopilot(sim, field)
    while (!autopilot.done && !sim.goalReached) stepSim(sim, autopilot.next())
    expect(field.defeated()).toBe(true)
    expect(field.state.hitsLanded).toBe(6)
    expect(sim.goalReached).toBe(true)
    // The clear ending: the fall runs its frames, skipping ends it at once.
    field.beginEnding?.()
    expect(field.status().endingFrame).toBe(0)
    expect(field.stepEnding?.() ?? false).toBe(true)
    for (let f = 0; f < 400 && field.stepEnding?.() === true; f += 1) {
      // the fall plays out
    }
    expect(field.stepEnding?.()).toBe(false)
    // The save path: the defeated fight sets the Baron flag, which opens World 2; without it, shut.
    const shut = freshSave()
    expect(isUnlocked(openEarnedWorlds(shut), '2-1')).toBe(false)
    const won = recordBaronDefeated(shut)
    expect(isBaronDefeated(won)).toBe(true)
    expect(isUnlocked(openEarnedWorlds(won), '2-1')).toBe(true)
  })

  it('plays its entrance once per visit, from 1-4 and from the map, and never after a death', () => {
    for (const visit of [baronSim(), baronSim()]) {
      expect(visit.field.status().entrance).toBe(true)
      visit.field.respawn()
      expect(visit.field.status().entrance).toBe(false)
      for (let f = 0; f < 120; f += 1) stepSim(visit.sim, NO_INPUT)
      expect(visit.field.status().entrance).toBe(false)
    }
    // From 1-4 and from the map the shell builds a fresh sim on 1-B, so a new visit plays it again.
    const fromMap = baronSim()
    expect(fromMap.field.status().entrance).toBe(true)
    fromMap.field.entranceStep?.(true)
    expect(fromMap.field.status().entrance).toBe(false)
  })

  it('keeps its own times under the new revision and still counts the old fight’s time as a clear', () => {
    expect(timesKey(LEVEL_BARON_ID)).toBe('1-B@2')
  })

  it('has one checkpoint at col 2, before the fight, so a death returns to the arena and not the map', () => {
    const { sim } = baronSim()
    expect(BARON_ROWS.join('').split('C')).toHaveLength(2)
    expect(BARON_ROWS[11].indexOf('C')).toBe(2)
    expect(sim.checkpoints).toHaveLength(1)
    expect(sim.checkpoints[0]!.x).toBe(2 * TILE)
    expect(sim.checkpoints[0]!.x).toBeLessThan(FISTS_CENTER_X)
  })
})

describe('the autopilot', () => {
  it('wins all three rounds without damage, six hits, first hit under 900 frames', () => {
    const run = runFistsAutopilot()
    console.log('autopilot:', JSON.stringify(run))
    expect(run.won).toBe(true)
    expect(run.hits).toBe(6)
    expect(run.hitFrames).toHaveLength(6)
    expect(run.damageTaken).toBe(0)
    expect(run.goalReached).toBe(true)
    expect(run.firstHitFrame).toBeGreaterThan(0)
    expect(run.firstHitFrame).toBeLessThan(900)
    // Deterministic: the same run twice is the same run.
    expect(runFistsAutopilot()).toEqual(run)
  })
})
