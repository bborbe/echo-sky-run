// Rounds 2 (the clap) and 3 (the charge) of FISTS, driven through the real `stepSim` in the test
// room `test-fists`, plus the rules unit checks that are easier read off the state machine.

import { describe, expect, it } from 'vitest'
import { parseLevel } from '../physics/tilemap.ts'
import { overlapsSolid } from '../physics/collision.ts'
import { PLAYER_W, TILE } from '../physics/constants.ts'
import { createSim, stepSim, type BossSprite, type SimInput, type SimState } from '../game/sim.ts'
import { NO_ASSISTS } from '../game/assists.ts'
import { simRulesFor } from '../levels/sim-rules.ts'
import { LEVEL_ROWS } from '../levels/test/test-fists.level.ts'
import { runFistsAutopilot } from './fists.autopilot.ts'
import {
  createFistsState,
  FISTS_BETWEEN_F,
  FISTS_CAUGHT_ECHO_X_LEFT,
  FISTS_CAUGHT_ECHO_Y,
  FISTS_CENTER_X,
  FISTS_CLAP_AFTER_F,
  FISTS_CLAP_CLOSE_F,
  FISTS_FIRST_ANNOUNCE_F,
  FISTS_FLOOR_Y,
  FISTS_HITS_PER_ROUND,
  FISTS_HITS_TOTAL,
  FISTS_LOOSE_F,
  FISTS_LYING_LAMP_TOP_Y,
  FISTS_OPEN_ANNOUNCE_F,
  FISTS_OPEN_CLOCK_F,
  FISTS_OPEN_WAIT_F,
  FISTS_REST_F,
  FISTS_ROOM_LEFT,
  FISTS_ROOM_RIGHT,
  FISTS_ROUND_CHANGE_REST_F,
  FISTS_STUCK_FAR_X_LEFT,
  FISTS_STUCK_FIST_Y,
  FISTS_STUCK_NEAR_X_LEFT,
  fistsFistBox,
  fistsHitsPlayer,
  fistsLampLit,
  fistsPhase,
  setFistsRound,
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

/** A sim on the FISTS test room at round `roundIndex` (0, 1, 2), the entrance skipped. */
function room(roundIndex: number, invincible = false): { sim: SimState; field: FistsField } {
  const assists = invincible ? { ...NO_ASSISTS, invincible: true } : NO_ASSISTS
  const sim = createSim(parseLevel(LEVEL_ROWS), assists, simRulesFor('test-fists'))
  const field = sim.boss as FistsField
  field.setPhase?.(roundIndex)
  return { sim, field }
}

/** Put Pip standing at `middle` with his feet at `feet`. */
function put(sim: SimState, middle: number, feet = FISTS_FLOOR_Y): void {
  sim.player.x = middle - 6
  sim.player.y = feet - sim.player.h
  sim.player.vx = 0
  sim.player.vy = 0
  sim.player.grounded = true
  sim.player.onPlatform = false
}

/** Leave an Echo whose box top is `height` px over the floor, its middle at `middle`. */
function placeEcho(sim: SimState, middle: number, height: number, life = 240): void {
  sim.field.echoes.push({ x: middle - 16, y: FISTS_FLOOR_Y - height, w: 32, h: 4, life })
}

/** Step once, then keep Pip at `middle` on the floor (an onlooker, for waiting on the boss). */
function stepHeld(sim: SimState, middle: number, frames: number, input: SimInput = NO_INPUT): void {
  for (let i = 0; i < frames; i += 1) {
    stepSim(sim, input)
    put(sim, middle)
  }
}

/** Wait until `done` holds (stepping with Pip held at `middle`), or fail after `max` frames. */
function waitHeld(sim: SimState, middle: number, done: () => boolean, max = 500): number {
  for (let i = 1; i <= max; i += 1) {
    stepSim(sim, NO_INPUT)
    put(sim, middle)
    if (done()) return i
  }
  throw new Error('waited in vain')
}

/** Walk to `target` x with a brake (Pip's x, not his middle). */
function steer(x: number, vx: number, target: number): SimInput {
  const dx = target - x
  const stop = (vx * vx) / (2 * 0.09375) + 1.5
  let left = false
  let right = false
  if (dx > stop) right = true
  else if (dx < -stop) left = true
  else if (vx > 0.2) left = true
  else if (vx < -0.2) right = true
  else if (dx > 1.2) right = true
  else if (dx < -1.2) left = true
  return { ...NO_INPUT, left, right }
}

/** Walk Pip to x `target` on the floor and stop dead there. */
function walkToX(sim: SimState, target: number, max = 160): boolean {
  for (let i = 0; i < max; i += 1) {
    const p = sim.player
    if (Math.abs(p.x - target) <= 1.5 && p.vx === 0 && p.grounded) return true
    stepSim(sim, steer(p.x, p.vx, target))
  }
  return false
}

function names(field: FistsField): string[] {
  return (field.status().sprites ?? []).map((s: BossSprite) => s.name)
}

/** The frame the opening has the lamp lit (stuck in round 2, lying in round 3). */
function opening(field: FistsField): boolean {
  const state = field.state
  return fistsLampLit(state) && (state.stage === 'stuck' || state.stage === 'lying')
}

describe('the announcement and the opening clock', () => {
  it('round 2: 75 frames from the Echo press to the first harmful frame, the ring there all the time', () => {
    const { sim, field } = room(1, true)
    put(sim, 140)
    stepHeld(sim, 140, 10) // in the rest before the first attack, waiting for an Echo
    expect(field.state.stage).toBe('cover')
    placeEcho(sim, 140, 64)
    const press = sim.frames
    put(sim, 140, 128) // standing on the Echo, in the clap's way
    let firstHarm = -1
    for (let i = 0; i < 200 && firstHarm < 0; i += 1) {
      stepSim(sim, NO_INPUT)
      const sprites = field.status().sprites ?? []
      const ring = sprites.find((s) => s.name === 'fists-ring')
      expect(ring, `ring frame ${i + 1}`).toBeDefined()
      expect(ring?.x).toBe(140 - 16)
      if (field.state.damageTaken > 0) firstHarm = sim.frames
    }
    expect(firstHarm).toBeGreaterThan(0)
    expect(firstHarm - press).toBeGreaterThanOrEqual(FISTS_OPEN_ANNOUNCE_F)
  })

  it('round 3: 75 frames from the Echo press to the first harmful frame, the stripes on his way all the time', () => {
    const { sim, field } = room(2, true)
    put(sim, 140)
    stepHeld(sim, 140, 10)
    expect(field.state.stage).toBe('ready')
    placeEcho(sim, 140, 4)
    const press = sim.frames
    put(sim, 140)
    let firstHarm = -1
    for (let i = 0; i < 200 && firstHarm < 0; i += 1) {
      stepSim(sim, NO_INPUT)
      put(sim, 140)
      const sprites = field.status().sprites ?? []
      const stripes = sprites.filter((s) => s.name === 'fists-ring')
      expect(stripes.some((s) => s.x <= 140 && 140 < s.x + s.w), `stripes frame ${i + 1}`).toBe(true)
      if (field.state.damageTaken > 0) firstHarm = sim.frames
    }
    expect(firstHarm).toBeGreaterThan(0)
    expect(firstHarm - press).toBeGreaterThanOrEqual(FISTS_OPEN_ANNOUNCE_F)
  })

  it('an opening lasts its own 180 frames, one hit at most, and the lamp stays lit until it ends', () => {
    for (const [index, stage] of [[1, 'stuck'], [2, 'lying']] as const) {
      const { sim, field } = room(index)
      const state = field.state
      put(sim, 40)
      placeEcho(sim, 140, 64)
      waitHeld(sim, 40, () => state.stage === stage)
      expect(fistsLampLit(state)).toBe(true)
      // The Echo is consumed when it opens him, yet the lamp stays lit.
      expect(sim.field.echoes).toHaveLength(0)
      let frames = 0
      while (state.stage === stage && frames < 400) {
        stepSim(sim, NO_INPUT)
        put(sim, 40)
        frames += 1
        if (state.stage === stage) expect(fistsLampLit(state)).toBe(true)
      }
      expect(frames).toBe(FISTS_OPEN_CLOCK_F)
      expect(fistsLampLit(state)).toBe(false)
    }
  })

  it('one opening gives at most one hit', () => {
    const { sim, field } = room(1)
    const state = field.state
    put(sim, 40)
    placeEcho(sim, 140, 64)
    waitHeld(sim, 40, () => state.stage === 'stuck')
    const before = state.hitsLanded
    // First landing on the lit lamp: a hit, and the opening ends (fists come loose).
    sim.player.x = 192 - 6
    sim.player.y = 95 - sim.player.h
    sim.player.vy = 1.5
    sim.player.grounded = false
    stepSim(sim, NO_INPUT)
    expect(state.hitsLanded).toBe(before + 1)
    expect(state.stage).toBe('loose')
    // A second landing on the lamp in the same opening is not a hit.
    sim.player.x = 192 - 6
    sim.player.y = 95 - sim.player.h
    sim.player.vy = 1.5
    sim.player.grounded = false
    stepSim(sim, NO_INPUT)
    expect(state.hitsLanded).toBe(before + 1)
  })

  it('a hit on the lamp while the Echo has gone still counts: lit is always a hit', () => {
    for (const [index, stage] of [[1, 'stuck'], [2, 'lying']] as const) {
      const { sim, field } = room(index)
      const state = field.state
      put(sim, 40)
      placeEcho(sim, 140, 64)
      waitHeld(sim, 40, () => state.stage === stage)
      // Almost the whole opening later, with no Echo alive anywhere.
      for (let i = 0; i < FISTS_OPEN_CLOCK_F - 5; i += 1) {
        stepSim(sim, NO_INPUT)
        put(sim, 40)
      }
      expect(sim.field.echoes).toHaveLength(0)
      expect(fistsLampLit(state)).toBe(true)
      const before = state.hitsLanded
      const cx = state.bossX
      const feetY = stage === 'stuck' ? 95 : FISTS_LYING_LAMP_TOP_Y + 3
      sim.player.x = cx - 6
      sim.player.y = feetY - sim.player.h
      sim.player.vy = 1.5
      sim.player.grounded = false
      stepSim(sim, NO_INPUT)
      expect(state.hitsLanded).toBe(before + 1)
    }
  })
})

describe('an opening waits for a Pip on his way to the lamp', () => {
  /** Open him and let the clock run to `at` with Pip on the near fist, or on the floor `off` px beside the lying lamp. */
  function readyAt(round: 2 | 3, at: number, off = 55): { sim: SimState; state: FistsState; stage: string } {
    const { sim, field } = room(round - 1)
    const state = field.state
    const stage = round === 2 ? 'stuck' : 'lying'
    placeEcho(sim, 140, 64)
    waitHeld(sim, 340, () => state.stage === stage)
    const middle = round === 2 ? FISTS_CENTER_X - 46 : state.bossX + off
    const feet = round === 2 ? FISTS_STUCK_FIST_Y : FISTS_FLOOR_Y
    while (state.stageFrame < at) {
      put(sim, middle, feet)
      stepSim(sim, NO_INPUT)
    }
    put(sim, middle, feet)
    return { sim, state, stage }
  }

  it.each([2, 3] as const)('round %i: a jump in its very last frame still lands on a lit lamp; without one it ends on time', (round) => {
    const { sim, state, stage } = readyAt(round, FISTS_OPEN_CLOCK_F - 2)
    const before = state.hitsLanded
    for (let i = 0; i < 80 && state.hitsLanded === before; i += 1) {
      const to = state.bossX - sim.player.x - 6
      stepSim(sim, { ...NO_INPUT, jump: true, jumpPressed: i === 0, left: to < -10, right: to > 10 })
    }
    expect(state.hitsLanded).toBe(before + 1)

    const other = readyAt(round, FISTS_OPEN_CLOCK_F - 2)
    stepSim(other.sim, NO_INPUT)
    expect(other.state.stage).toBe(stage)
    stepSim(other.sim, NO_INPUT)
    expect(other.state.stage).not.toBe(stage)
  })

  it.each([2, 3] as const)('round %i: it ends when he comes down beside the lamp, and for certain after 60 frames', (round) => {
    const down = readyAt(round, FISTS_OPEN_CLOCK_F - 10, 80)
    let end = -1
    let landed = -1
    for (let i = 0; i < 120 && end < 0; i += 1) {
      stepSim(down.sim, { ...NO_INPUT, jump: i < 20, jumpPressed: i === 0 })
      if (landed < 0 && i > 3 && down.sim.player.grounded) landed = i
      if (down.state.stage !== down.stage) end = i
    }
    expect(landed).toBeGreaterThan(10)
    expect(end).toBe(landed + 1)

    // Somebody who never comes down: held in the air by the test.
    const up = readyAt(round, FISTS_OPEN_CLOCK_F - 10)
    let over = -1
    for (let i = 0; i < 120 && over < 0; i += 1) {
      stepSim(up.sim, { ...NO_INPUT, jump: true, jumpPressed: i === 0 })
      if (i > 5) {
        up.sim.player.y = 40
        up.sim.player.vy = 0
      }
      if (up.state.stage !== up.stage) over = i
    }
    expect(over).toBe(10 + FISTS_OPEN_WAIT_F - 1)
  })

  it('only a jump for the lamp counts: not one far from the lying Baron, not one off the floor in round 2, not one he is knocked out of', () => {
    const ends = (round: 2 | 3, off: number, knock: boolean): boolean => {
      const { sim, state, stage } = readyAt(round, FISTS_OPEN_CLOCK_F - 10, off)
      if (round === 2) put(sim, 40)
      for (let i = 0; i < 12; i += 1) {
        stepSim(sim, { ...NO_INPUT, jump: true, jumpPressed: i === 0 })
        if (knock && i === 5) {
          put(sim, state.bossX + 25, 150)
          sim.player.vy = 1
          sim.player.grounded = false
        }
      }
      expect(sim.player.grounded).toBe(false)
      return state.stage !== stage
    }
    expect(ends(3, 55, false)).toBe(false)
    expect(ends(3, 130, false)).toBe(true)
    expect(ends(2, 0, false)).toBe(true)
    expect(ends(3, 55, true)).toBe(true)
  })
})

describe('between rounds', () => {
  it('is a harmless change of at most 90 frames, lamp dark, and no attack for 120 frames after it', () => {
    const { sim, field } = room(0, true)
    const state = field.state
    put(sim, 40)
    // Round 1: two hits on the lamp, 90 frames apart.
    const hit = (): void => {
      sim.player.x = 192 - 6
      sim.player.y = 95 - sim.player.h
      sim.player.vy = 1.5
      sim.player.grounded = false
      stepSim(sim, NO_INPUT)
    }
    hit()
    for (let i = 0; i < 100; i += 1) stepSim(sim, NO_INPUT)
    hit()
    expect(state.round).toBe(2)
    expect(state.stage).toBe('between')
    let betweenFrames = 0
    while (state.stage === 'between' && betweenFrames < 200) {
      expect(fistsLampLit(state)).toBe(false)
      stepSim(sim, NO_INPUT)
      betweenFrames += 1
    }
    expect(betweenFrames).toBeLessThanOrEqual(90)
    expect(betweenFrames).toBe(FISTS_BETWEEN_F)
    // From the end of the change, no attack starts for 120 frames.
    let quiet = 0
    while (state.stage === 'cover' && quiet < 300) {
      stepSim(sim, NO_INPUT)
      quiet += 1
    }
    expect(quiet).toBeGreaterThanOrEqual(FISTS_ROUND_CHANGE_REST_F)
    expect(state.stage).toBe('clap-announce')
  })
})

describe('with no Echo he goes for Pip, just as clearly announced; a miss opens nothing', () => {
  it('round 2: the clap goes for Pip, misses, he shakes himself and the lamp never lights', () => {
    const { sim, field } = room(1, true)
    const state = field.state
    put(sim, 140)
    waitHeld(sim, 140, () => state.stage === 'clap-announce', 200)
    expect(state.targetX).toBe(140)
    // Pip leaves the ring after it freezes (24 frames of following, then it stays).
    let left = false
    let missed = false
    for (let i = 0; i < 200 && !missed; i += 1) {
      const p = sim.player
      const input = left ? steer(p.x, p.vx, 40) : NO_INPUT
      stepSim(sim, input)
      if (state.stage === 'clap-announce' && state.stageFrame >= 24) left = true
      if (state.stage === 'miss') missed = true
      expect(fistsLampLit(state)).toBe(false)
    }
    expect(missed).toBe(true)
    expect(state.hitsLanded).toBe(2)
    expect(state.damageTaken).toBe(0)
    expect(sim.deaths).toBe(0)
  })

  it('round 3: the charge goes for Pip from his side, runs into the wall and shakes himself', () => {
    const { sim, field } = room(2, true)
    const state = field.state
    put(sim, 90)
    waitHeld(sim, 90, () => state.stage === 'charge-announce', 200)
    expect(state.chargeDir).toBe(-1)
    // Pip leaves the way: walks past the middle while the stripes show (75 frames).
    let sawCrash = false
    for (let i = 0; i < 300 && !sawCrash; i += 1) {
      const p = sim.player
      stepSim(sim, steer(p.x, p.vx, 330))
      expect(fistsLampLit(state)).toBe(false)
      if (state.stage === 'crash') sawCrash = true
    }
    expect(sawCrash).toBe(true)
    expect(state.hitsLanded).toBe(4)
    expect(state.damageTaken).toBe(0)
  })
})

describe('wrong landings name the missing step, or the clock while dark after a hit', () => {
  it('round 2: the fist over the hat clangs from the side too, and names the Echo between the fists', () => {
    const { sim, field } = room(1)
    const state = field.state
    put(sim, 40)
    stepHeld(sim, 40, 5)
    // From the side of the covering fist, outside the lamp's 20 px: middle 210, feet 104.
    sim.player.x = 210 - 6
    sim.player.y = 104 - sim.player.h
    sim.player.vy = 1.5
    sim.player.grounded = false
    stepSim(sim, NO_INPUT)
    expect(state.clangs).toBe(1)
    expect(state.lastBump).toBe('clap-echo')
    expect(state.damageTaken).toBe(0)
    expect(state.hitsLanded).toBe(2)
  })

  it('round 2: after a hit every wrong landing gives the clock, also a fall past his side', () => {
    const { sim, field } = room(1)
    const state = field.state
    put(sim, 40)
    placeEcho(sim, 140, 64)
    waitHeld(sim, 40, () => state.stage === 'stuck')
    sim.player.x = 192 - 6
    sim.player.y = 95 - sim.player.h
    sim.player.vy = 1.5
    sim.player.grounded = false
    stepSim(sim, NO_INPUT)
    expect(state.hitsLanded).toBe(3)
    for (let i = 0; i < 60; i += 1) {
      stepSim(sim, NO_INPUT)
      put(sim, 40)
    }
    // A fall past his side, into the torso, while the lamp is dark after the hit.
    sim.player.x = 174 - 6
    sim.player.y = 150 - sim.player.h
    sim.player.vy = 1.5
    sim.player.grounded = false
    stepSim(sim, NO_INPUT)
    expect(state.clonks).toBe(1)
    expect(state.lastBump).toBe('lamp-dark')
    // The bubble the reason picks is the clock, not the Echo.
    expect(names(field)).toContain('fists-bubble-clang')
    expect(names(field)).not.toContain('fists-bubble-clonk')
  })

  it('round 3: before any hit the dark lamp and the body name the Echo in his way', () => {
    const { sim, field } = room(2)
    const state = field.state
    put(sim, 40)
    stepHeld(sim, 40, 5)
    sim.player.x = 192 - 6
    sim.player.y = 95 - sim.player.h
    sim.player.vy = 1.5
    sim.player.grounded = false
    stepSim(sim, NO_INPUT)
    expect(state.clangs).toBe(1)
    expect(state.lastBump).toBe('charge-echo')
    for (let i = 0; i < 30; i += 1) {
      stepSim(sim, NO_INPUT)
      put(sim, 40)
    }
    sim.player.x = 174 - 6
    sim.player.y = 150 - sim.player.h
    sim.player.vy = 1.5
    sim.player.grounded = false
    stepSim(sim, NO_INPUT)
    expect(state.clonks).toBe(1)
    expect(state.lastBump).toBe('charge-echo')
  })

  it('round 3: after a hit the wrong landing gives the clock', () => {
    const { sim, field } = room(2)
    const state = field.state
    put(sim, 40)
    placeEcho(sim, 140, 64)
    waitHeld(sim, 40, () => state.stage === 'lying')
    const bx = state.bossX
    sim.player.x = bx - 6
    sim.player.y = FISTS_LYING_LAMP_TOP_Y + 3 - sim.player.h
    sim.player.vy = 1.5
    sim.player.grounded = false
    stepSim(sim, NO_INPUT)
    expect(state.hitsLanded).toBe(5)
    for (let i = 0; i < 60; i += 1) {
      stepSim(sim, NO_INPUT)
      put(sim, 40)
    }
    sim.player.x = 174 - 6
    sim.player.y = 150 - sim.player.h
    sim.player.vy = 1.5
    sim.player.grounded = false
    stepSim(sim, NO_INPUT)
    expect(state.lastBump).toBe('lamp-dark')
  })
})

describe('round 2: the caught Echo and the near fist', () => {
  it('draws the Echo between the fists, pulls it to the fixed place and removes it from the live list', () => {
    const { sim, field } = room(1)
    const state = field.state
    put(sim, 40)
    placeEcho(sim, 140, 64)
    waitHeld(sim, 40, () => state.stage === 'stuck')
    expect(state.stuckSide).toBe(-1)
    expect(sim.field.echoes).toHaveLength(0)
    const sprites = field.status().sprites ?? []
    const platform = sprites.find((s) => s.name === 'echo-platform')
    expect(platform).toBeDefined()
    expect([platform?.x, platform?.y]).toEqual([FISTS_CAUGHT_ECHO_X_LEFT, FISTS_CAUGHT_ECHO_Y])
    const left = sprites.find((s) => s.name === 'fists-fist' && s.flip !== true)
    const right = sprites.find((s) => s.name === 'fists-fist' && s.flip === true)
    expect([left?.x, left?.y]).toEqual([FISTS_STUCK_FAR_X_LEFT, FISTS_STUCK_FIST_Y])
    expect([right?.x, right?.y]).toEqual([FISTS_STUCK_NEAR_X_LEFT, FISTS_STUCK_FIST_Y])
  })

  it('the near fist is solid from above; a jump from it reaches the hat 20 to 24 of 30 hold lengths', () => {
    const fromMid = 146
    let hits = 0
    let stood = 0
    for (let hold = 1; hold <= 30; hold += 1) {
      const { sim, field } = room(1)
      const state = field.state
      put(sim, 40)
      placeEcho(sim, 140, 64)
      waitHeld(sim, 40, () => state.stage === 'stuck')
      // Drop onto the near fist (x 130..162, top 140).
      sim.player.x = fromMid - 6
      sim.player.y = 132 - sim.player.h
      sim.player.vx = 0
      sim.player.vy = 0
      sim.player.grounded = false
      for (let i = 0; i < 30 && !(sim.player.grounded && sim.player.onPlatform); i += 1) stepSim(sim, NO_INPUT)
      const onFist = sim.player.onPlatform && sim.player.y + sim.player.h === FISTS_STUCK_FIST_Y
      if (onFist) stood += 1
      const before = state.hitsLanded
      for (let i = 0; i < 60 && state.hitsLanded === before; i += 1) {
        stepSim(sim, { ...NO_INPUT, right: true, jump: i < hold, jumpPressed: i === 0 })
        if (sim.player.grounded && i > 3) break
      }
      if (onFist && state.hitsLanded > before) hits += 1
    }
    expect(stood).toBe(30)
    expect(hits).toBeGreaterThanOrEqual(20)
    expect(hits).toBeLessThanOrEqual(24)
  })

  it('the clap hurts only in the closing frames and the 6 after, and only inside the fists boxes', () => {
    const state: FistsState = createFistsState()
    setFistsRound(state, 1)
    state.targetX = 140
    state.targetY = FISTS_FLOOR_Y - 14
    state.targetSide = 0
    const scratch = { x: 0, y: 0, w: 0, h: 0 }
    const at = { px: 140 - 6, py: FISTS_FLOOR_Y - 14, pw: 12, ph: 14 }
    // Announcement: harmless, every frame.
    state.stage = 'clap-announce'
    for (let i = 0; i < FISTS_OPEN_ANNOUNCE_F; i += 1) {
      state.stageFrame = i
      expect(fistsHitsPlayer(state, at.px, at.py, at.pw, at.ph, scratch), `announce ${i}`).toBe(false)
    }
    // The closing frames and the 6 after: harmful inside the fists' boxes, frame by frame.
    state.stage = 'clap-close'
    for (let i = 0; i < FISTS_CLAP_CLOSE_F; i += 1) {
      state.stageFrame = i
      fistsFistBox(state, -1, scratch)
      const fx = scratch.x + (scratch.w - 12) / 2
      const fy = scratch.y + scratch.h - 14
      expect(fistsHitsPlayer(state, fx, fy, 12, 14, scratch), `close ${i}`).toBe(true)
    }
    state.stage = 'clap-after'
    for (let i = 0; i < FISTS_CLAP_AFTER_F; i += 1) {
      state.stageFrame = i
      fistsFistBox(state, 1, scratch)
      const fx = scratch.x + (scratch.w - 12) / 2
      const fy = scratch.y + scratch.h - 14
      expect(fistsHitsPlayer(state, fx, fy, 12, 14, scratch), `after ${i}`).toBe(true)
    }
    // Stuck (an opening), miss and cover: harmless.
    state.stage = 'stuck'
    expect(fistsHitsPlayer(state, at.px, at.py, at.pw, at.ph, scratch)).toBe(false)
    state.stage = 'miss'
    expect(fistsHitsPlayer(state, at.px, at.py, at.pw, at.ph, scratch)).toBe(false)
    state.stage = 'cover'
    expect(fistsHitsPlayer(state, at.px, at.py, at.pw, at.ph, scratch)).toBe(false)
    // Only inside the fists' boxes: just outside the closing fists is safe.
    state.stage = 'clap-close'
    state.stageFrame = FISTS_CLAP_CLOSE_F - 1
    expect(fistsHitsPlayer(state, 300, FISTS_FLOOR_Y - 14, 12, 14, scratch)).toBe(false)
  })

  it('when the opening ends the fists come loose without hurting a Pip who stands on one', () => {
    const { sim, field } = room(1)
    const state = field.state
    put(sim, 40)
    placeEcho(sim, 140, 64)
    waitHeld(sim, 40, () => state.stage === 'stuck')
    // Stand Pip on the near fist, then let the opening run out.
    sim.player.x = 146 - 6
    sim.player.y = 132 - sim.player.h
    sim.player.vx = 0
    sim.player.vy = 0
    sim.player.grounded = false
    for (let i = 0; i < 30 && !sim.player.onPlatform; i += 1) stepSim(sim, NO_INPUT)
    expect(sim.player.onPlatform).toBe(true)
    let loose = 0
    while (state.stage === 'stuck' && loose < 400) {
      stepSim(sim, NO_INPUT)
      loose += 1
    }
    expect(state.stage).toBe('loose')
    for (let i = 0; i < FISTS_LOOSE_F + 20; i += 1) {
      stepSim(sim, NO_INPUT)
      expect(state.damageTaken).toBe(0)
      expect(sim.deaths).toBe(0)
    }
  })
})

describe('round 3: the charge and the lying lamp', () => {
  it('an Echo in his way trips him: he falls flat, lamp lit 53 px over the floor, lying harmless', () => {
    const { sim, field } = room(2)
    const state = field.state
    put(sim, 340)
    placeEcho(sim, 140, 64)
    waitHeld(sim, 340, () => state.stage === 'lying')
    expect(fistsLampLit(state)).toBe(true)
    const sprites = field.status().sprites ?? []
    const lamp = sprites.find((s) => s.name === 'fists-lamp-lit')
    expect(lamp?.y).toBe(FISTS_LYING_LAMP_TOP_Y)
    expect(FISTS_LYING_LAMP_TOP_Y).toBe(FISTS_FLOOR_Y - 53)
    // Lying harmless: standing in his body hurts nothing.
    const before = state.damageTaken
    for (let i = 0; i < 60; i += 1) {
      stepSim(sim, NO_INPUT)
      put(sim, state.bossX)
    }
    expect(state.damageTaken).toBe(before)
    expect(sim.deaths).toBe(0)
  })

  it('a plain jump from 40 to 70 px beside the lying lamp reaches it', () => {
    const numbers: Record<number, number> = {}
    for (const dist of [40, 50, 60, 70]) {
      let hits = 0
      for (let hold = 1; hold <= 30; hold += 1) {
        const { sim, field } = room(2)
        const state = field.state
        put(sim, 340)
        placeEcho(sim, 140, 64)
        waitHeld(sim, 340, () => state.stage === 'lying')
        const bx = state.bossX
        put(sim, bx - dist)
        const before = state.hitsLanded
        for (let i = 0; i < 60 && state.hitsLanded === before; i += 1) {
          stepSim(sim, { ...NO_INPUT, right: true, jump: i < hold, jumpPressed: i === 0 })
          if (sim.player.grounded && i > 3) break
        }
        if (state.hitsLanded > before) hits += 1
      }
      numbers[dist] = hits
      expect(hits, `${dist} px beside`).toBeGreaterThanOrEqual(8)
    }
    expect(numbers[40]).toBeGreaterThanOrEqual(18)
    expect(numbers[50]).toBeGreaterThanOrEqual(18)
  })

  it('after an opening he gets up without hurting a Pip who stands beside or on him, and walks back', () => {
    const { sim, field } = room(2)
    const state = field.state
    put(sim, 340)
    placeEcho(sim, 140, 64)
    waitHeld(sim, 340, () => state.stage === 'lying')
    const bx = state.bossX
    // Pip stands beside and on him (24 px off his middle, inside his lying body) while the opening
    // runs out and he gets up.
    put(sim, bx + 24)
    for (let i = 0; i < 300 && (state.stage === 'lying' || state.stage === 'getup'); i += 1) {
      stepSim(sim, NO_INPUT)
      expect(state.damageTaken).toBe(0)
      expect(sim.deaths).toBe(0)
    }
    expect(state.hitsLanded).toBe(4)
    expect(state.bossX).toBe(FISTS_CENTER_X)
    expect(state.stage).toBe('ready')
  })

  it('can be jumped over or left: both are tested ways, staying in the way is not', () => {
    // Left: Pip walks away from him (left) once the Echo is placed.
    {
      const { sim, field } = room(2)
      const state = field.state
      put(sim, 140)
      placeEcho(sim, 140, 4)
      for (let i = 0; i < 200; i += 1) {
        stepSim(sim, steer(sim.player.x, sim.player.vx, 20))
        if (state.damageTaken > 0 || sim.deaths > 0) break
      }
      expect(state.damageTaken).toBe(0)
      expect(sim.deaths).toBe(0)
      expect(state.stage).toBe('lying')
    }
    // Jumped over: Pip jumps 6 frames before the charge starts and clears the lowered head.
    {
      const { sim, field } = room(2)
      const state = field.state
      put(sim, 140)
      placeEcho(sim, 140, 4)
      let jumped = false
      for (let i = 0; i < 300; i += 1) {
        let input: SimInput = NO_INPUT
        if (!jumped && state.stage === 'charge-announce' && state.stageFrame === FISTS_OPEN_ANNOUNCE_F - 6) {
          jumped = true
        }
        if (jumped) input = { ...NO_INPUT, jump: true, jumpPressed: i === 0 || state.stage === 'charge-announce' && state.stageFrame === FISTS_OPEN_ANNOUNCE_F - 6 }
        stepSim(sim, input)
        if (state.damageTaken > 0 || sim.deaths > 0) break
        if (state.stage === 'lying') break
      }
      expect(state.damageTaken).toBe(0)
      expect(state.stage).toBe('lying')
    }
    // Staying in the way (standing on the floor at the Echo) is hurt.
    {
      const { sim, field } = room(2)
      const state = field.state
      put(sim, 140)
      placeEcho(sim, 140, 4)
      for (let i = 0; i < 200 && state.damageTaken === 0 && sim.deaths === 0; i += 1) stepSim(sim, NO_INPUT)
      expect(state.damageTaken).toBeGreaterThan(0)
      expect(sim.deaths).toBe(1)
    }
  })
})

describe('the newest Echo, and an Echo from the round before', () => {
  it('round 2: with two Echoes alive he claps at the newest (the last entry)', () => {
    const { sim, field } = room(1)
    const state = field.state
    put(sim, 40)
    stepHeld(sim, 40, 130)
    placeEcho(sim, 140, 64) // older, left
    placeEcho(sim, 244, 64) // newest, right
    waitHeld(sim, 40, () => state.stage === 'stuck')
    expect(state.stuckSide).toBe(1)
  })

  it('round 3: with two Echoes alive he charges at the newest and the older stays alive', () => {
    const { sim, field } = room(2)
    const state = field.state
    put(sim, 40)
    stepHeld(sim, 40, 130)
    placeEcho(sim, 140, 64)
    placeEcho(sim, 244, 64)
    waitHeld(sim, 40, () => state.stage === 'lying')
    expect(state.chargeDir).toBe(1)
    expect(sim.field.echoes).toHaveLength(1)
    expect(sim.field.echoes[0].x).toBe(140 - 16)
  })

  it('an Echo from the round before opens nothing in round 2 or 3', () => {
    // Round 1 -> 2: an Echo left alive when round 1's second hit lands is stale in round 2.
    {
      const { sim, field } = room(0, true)
      const state = field.state
      put(sim, 40)
      const hit = (): void => {
        sim.player.x = 192 - 6
        sim.player.y = 95 - sim.player.h
        sim.player.vy = 1.5
        sim.player.grounded = false
        stepSim(sim, NO_INPUT)
      }
      hit()
      for (let i = 0; i < 100; i += 1) stepSim(sim, NO_INPUT)
      placeEcho(sim, 140, 64)
      hit()
      expect(state.round).toBe(2)
      expect(sim.field.echoes).toHaveLength(1)
      for (let i = 0; i < 260; i += 1) {
        stepSim(sim, NO_INPUT)
        put(sim, 40)
        expect(fistsLampLit(state)).toBe(false)
        expect(state.stage).not.toBe('stuck')
      }
      expect(state.hitsLanded).toBe(2)
    }
    // Round 2 -> 3: an Echo left alive when round 2's second hit lands is stale in round 3.
    {
      const { sim, field } = room(1, true)
      const state = field.state
      put(sim, 40)
      placeEcho(sim, 140, 64)
      waitHeld(sim, 40, () => state.stage === 'stuck')
      sim.player.x = 192 - 6
      sim.player.y = 95 - sim.player.h
      sim.player.vy = 1.5
      sim.player.grounded = false
      stepSim(sim, NO_INPUT)
      expect(state.hitsLanded).toBe(3)
      waitHeld(sim, 40, () => state.stage === 'cover', 400)
      placeEcho(sim, 140, 64)
      waitHeld(sim, 40, () => state.stage === 'stuck')
      placeEcho(sim, 244, 64) // left alive across the round change
      sim.player.x = 192 - 6
      sim.player.y = 95 - sim.player.h
      sim.player.vy = 1.5
      sim.player.grounded = false
      stepSim(sim, NO_INPUT)
      expect(state.round).toBe(3)
      expect(state.hitsLanded).toBe(4)
      expect(sim.field.echoes.some((e) => e.x === 244 - 16)).toBe(true)
      for (let i = 0; i < 240; i += 1) {
        stepSim(sim, NO_INPUT)
        put(sim, 40)
        expect(fistsLampLit(state)).toBe(false)
        expect(state.stage).not.toBe('lying')
      }
      expect(state.hitsLanded).toBe(4)
    }
  })
})

describe('the Echo placement matrix: heights from the floor to the top of a full jump, both sides', () => {
  const HEIGHTS = [4, 20, 36, 52, 64]
  const PLACES: readonly { name: string; middle: number }[] = [
    { name: 'near-left', middle: 140 },
    { name: 'near-right', middle: 244 },
    { name: 'mid-left', middle: 172 },
    { name: 'mid-right', middle: 212 },
    { name: 'center', middle: 192 },
    { name: 'wall-left', middle: 32 },
    { name: 'wall-right', middle: 352 },
    { name: 'by-wall-left', middle: 40 },
    { name: 'by-wall-right', middle: 344 },
  ]

  it('round 3: he opens every time', () => {
    const misses: string[] = []
    let tries = 0
    for (const place of PLACES) {
      for (const height of HEIGHTS) {
        tries += 1
        const { sim, field } = room(2)
        const pipMiddle = place.middle < 192 ? 340 : 40
        put(sim, pipMiddle)
        placeEcho(sim, place.middle, height)
        let opened = false
        for (let i = 0; i < 400 && !opened; i += 1) {
          stepSim(sim, NO_INPUT)
          put(sim, pipMiddle)
          if (opening(field)) opened = true
        }
        if (!opened) misses.push(`${place.name}@${height}`)
      }
    }
    expect(tries).toBe(45)
    expect(misses).toEqual([])
  })

  it('round 2: he opens every time, also with the Echo right at a wall', () => {
    const misses: string[] = []
    let tries = 0
    for (const place of PLACES) {
      for (const height of HEIGHTS) {
        tries += 1
        const { sim, field } = room(1)
        const pipMiddle = place.middle < 192 ? 340 : 40
        put(sim, pipMiddle)
        placeEcho(sim, place.middle, height)
        let opened = false
        for (let i = 0; i < 400 && !opened; i += 1) {
          stepSim(sim, NO_INPUT)
          put(sim, pipMiddle)
          if (opening(field)) opened = true
        }
        if (!opened) misses.push(`${place.name}@${height}`)
      }
    }
    expect(tries).toBe(45)
    expect(misses).toEqual([])
  })
})

describe('someone who places the Echo and walks away at once with a reaction of up to 30 frames', () => {
  it('round 2: never hurt with up to 30 frames of reaction; staying is hurt', () => {
    for (const reaction of [-1, 0, 5, 10, 15, 20, 25, 30]) {
      const { sim, field } = room(1)
      const state = field.state
      put(sim, 140)
      let pressedAt = -1
      for (let i = 0; i < 300; i += 1) {
        const p = sim.player
        let input: SimInput = NO_INPUT
        if (i < 45) input = { ...NO_INPUT, jump: true, jumpPressed: i === 0, echoPressed: i === 20 }
        if (i === 20) pressedAt = i
        if (reaction >= 0 && pressedAt >= 0 && i >= pressedAt + reaction) {
          input = { ...input, left: true }
          if (p.onPlatform && p.grounded) input = { ...input, jumpPressed: true, jump: true }
        }
        stepSim(sim, input)
        if (state.hitsLanded > 2 || state.damageTaken > 0 || sim.deaths > 0) break
      }
      if (reaction < 0) {
        expect(state.damageTaken, 'staying').toBeGreaterThan(0)
      } else {
        expect(state.damageTaken, `reaction ${reaction}`).toBe(0)
        expect(sim.deaths, `reaction ${reaction}`).toBe(0)
      }
    }
  })

  it('round 3: never hurt with up to 30 frames of reaction; staying on the Echo is safe too', () => {
    for (const reaction of [-1, 0, 5, 10, 15, 20, 25, 30]) {
      const { sim, field } = room(2)
      const state = field.state
      put(sim, 140)
      let pressedAt = -1
      for (let i = 0; i < 300; i += 1) {
        const p = sim.player
        let input: SimInput = NO_INPUT
        if (i < 45) input = { ...NO_INPUT, jump: true, jumpPressed: i === 0, echoPressed: i === 39 }
        if (i === 39) pressedAt = i
        if (reaction >= 0 && pressedAt >= 0 && i >= pressedAt + reaction) {
          input = { ...input, left: true }
          if (p.onPlatform && p.grounded) input = { ...input, jumpPressed: true, jump: true }
        }
        stepSim(sim, input)
        if (state.damageTaken > 0 || sim.deaths > 0) break
      }
      expect(state.damageTaken, `reaction ${reaction}`).toBe(0)
      expect(sim.deaths, `reaction ${reaction}`).toBe(0)
    }
  })
})

describe('round 3: whoever stands on the Echo he runs into is safe', () => {
  /** Leave an Echo and hold Pip on it (or `off` px beside its middle at `feet`) until he has tripped or passed. */
  function wait(middle: number, height: number, place: (sim: SimState, state: FistsState) => void): { hurt: number; tripped: boolean } {
    const { sim, field } = room(2, true)
    const state = field.state
    put(sim, middle)
    placeEcho(sim, middle, height)
    let tripped = false
    let after = 0
    for (let i = 0; i < 300 && after < 10; i += 1) {
      place(sim, state)
      stepSim(sim, NO_INPUT)
      if (state.stage === 'lying') tripped = true
      if (after > 0 || tripped || state.stage === 'crash') after += 1
    }
    expect(after).toBe(10)
    return { hurt: state.damageTaken, tripped }
  }
  const on = (sim: SimState, middle: number, height: number, off: number): void => {
    // Only until the Echo is gone: from then on he falls as he would.
    if (sim.field.echoes.length > 0) put(sim, middle + off, FISTS_FLOOR_Y - height)
  }

  it('at every height, on its middle and on both edges, also on the frame he trips', () => {
    let tries = 0
    for (const middle of [32, 70, 140, 192, 212, 300, 352]) {
      for (const height of [4, 10, 20, 30, 39, 41, 52, 64]) {
        for (const off of [-20, 0, 20]) {
          if (middle + off < 22 || middle + off > 362) continue
          const { hurt, tripped } = wait(middle, height, (sim) => on(sim, middle, height, off))
          expect([hurt, tripped], `Echo at ${middle}, ${height} px up, Pip ${off} px beside its middle`).toEqual([0, true])
          tries += 1
        }
      }
    }
    expect(tries).toBe(152)
  })

  it('off it nothing has changed: on the floor under it, in the air at its side, and on an Echo from the round before', () => {
    const under = wait(100, 30, (sim) => put(sim, 100))
    expect(under.hurt).toBeGreaterThan(0)
    const beside = wait(100, 30, (sim) => {
      if (sim.field.echoes.length > 0) put(sim, 100 + 24, FISTS_FLOOR_Y - 30)
    })
    expect(beside.hurt).toBeGreaterThan(0)
    const old = wait(100, 20, (sim, state) => {
      // It opens nothing, so it saves nobody either.
      state.staleEcho = sim.field.echoes[0]
      put(sim, 100, FISTS_FLOOR_Y - 20)
    })
    expect(old.tripped).toBe(false)
    expect(old.hurt).toBeGreaterThan(0)
  })
})

describe('the sweeps: without an Echo no hit, with one Echo many', () => {
  const OFFSETS = [34, 42, 50, 58, 66, 74]
  const PRESSES = [10, 18, 26, 34]
  const HOLDS = [20, 35, 45]

  /**
   * The same try without an Echo, kept up: he jumps at the lamp again and again until the round's first
   * attack is over and he stands free once more. Pip cannot be hurt here, so no try ends before that.
   */
  function hitsWithoutEcho(round: 2 | 3, side: -1 | 1, offset: number, press: number, hold: number): boolean {
    const { sim, field } = room(round - 1, true)
    const state = field.state
    const before = state.hitsLanded
    put(sim, FISTS_CENTER_X + side * offset)
    let attacked = false
    let jumpAt = press
    for (let i = 0; i < 500; i += 1) {
      const p = sim.player
      if (p.grounded && i > jumpAt + 3) jumpAt = i + press
      const toHim = state.bossX - p.x - 6
      const inAir = i >= jumpAt
      stepSim(sim, { ...NO_INPUT, left: inAir && toHim < -2, right: inAir && toHim > 2, jump: inAir && i < jumpAt + hold, jumpPressed: i === jumpAt })
      if (state.hitsLanded > before) return true
      if (state.stage === 'miss' || state.stage === 'crash') attacked = true
      if (attacked && (state.stage === 'cover' || state.stage === 'ready')) return false
    }
    throw new Error('no attack came')
  }

  /** Jump, leave an Echo at `press`, then try to open him and hit the lamp. */
  function round2Try(side: -1 | 1, offset: number, press: number, hold: number): boolean {
    const { sim, field } = room(1)
    const state = field.state
    const mid = FISTS_CENTER_X + side * offset
    put(sim, mid)
    let pressed = false
    for (let i = 0; i < 80; i += 1) {
      const p = sim.player
      const echoPressed = !pressed && i === press
      if (echoPressed) pressed = true
      stepSim(sim, { ...NO_INPUT, jump: i < hold, jumpPressed: i === 0, echoPressed })
      if (p.grounded && i > 3) break
    }
    // Leave the Echo and the clap's way: walk to the wall on the Echo's side.
    const safeX = side < 0 ? 40 : 316
    for (let i = 0; i < 260 && state.stage !== 'stuck' && state.stage !== 'miss' && state.stage !== 'loose'; i += 1) {
      const p = sim.player
      stepSim(sim, steer(p.x, p.vx, safeX))
    }
    if (state.stage !== 'stuck') return state.hitsLanded > 2
    // Climb the near fist from its outer side and jump from it to the hat.
    const climbX = side < 0 ? 100 : 272
    if (!walkToX(sim, climbX)) return state.hitsLanded > 2
    const dir = side < 0 ? 'right' : 'left'
    for (let i = 0; i < 60 && !(sim.player.grounded && sim.player.onPlatform); i += 1) {
      const rising = sim.player.vy < 0
      stepSim(sim, { ...NO_INPUT, right: rising && dir === 'right', left: rising && dir === 'left', jump: true, jumpPressed: i === 0 })
    }
    if (!sim.player.onPlatform) return state.hitsLanded > 2
    const before = state.hitsLanded
    for (let i = 0; i < 60 && state.hitsLanded === before; i += 1) {
      const rising = sim.player.vy < 0
      stepSim(sim, { ...NO_INPUT, right: rising && dir === 'right', left: rising && dir === 'left', jump: true, jumpPressed: i === 0 })
      if (sim.player.grounded && i > 3) break
    }
    return state.hitsLanded > before
  }

  function round3Try(side: -1 | 1, offset: number, press: number, hold: number): boolean {
    const { sim, field } = room(2)
    const state = field.state
    const mid = FISTS_CENTER_X + side * offset
    put(sim, mid)
    let pressed = false
    for (let i = 0; i < 80; i += 1) {
      const p = sim.player
      const echoPressed = !pressed && i === press
      if (echoPressed) pressed = true
      stepSim(sim, { ...NO_INPUT, jump: i < hold, jumpPressed: i === 0, echoPressed })
      if (p.grounded && i > 3) break
    }
    // Wait on the Echo (or the floor) for the charge to trip.
    for (let i = 0; i < 260 && state.stage !== 'lying' && state.stage !== 'crash'; i += 1) stepSim(sim, NO_INPUT)
    if (state.stage !== 'lying') return state.hitsLanded > 4
    const bx = state.bossX
    const jumpX = bx - 50 >= 28 ? bx - 50 : bx + 50
    if (!walkToX(sim, jumpX - 6)) return state.hitsLanded > 4
    const dirRight = jumpX < bx
    const before = state.hitsLanded
    for (let i = 0; i < 60 && state.hitsLanded === before; i += 1) {
      const rising = sim.player.vy < 0
      stepSim(sim, { ...NO_INPUT, right: rising && dirRight, left: rising && !dirRight, jump: i < hold, jumpPressed: i === 0 })
      if (sim.player.grounded && i > 3) break
    }
    return state.hitsLanded > before
  }

  function sweep(round: 2 | 3, withEcho: boolean): { tries: number; hits: number } {
    let tries = 0
    let hits = 0
    for (const side of [-1, 1] as const) {
      for (const offset of OFFSETS) {
        for (const press of PRESSES) {
          for (const hold of HOLDS) {
            tries += 1
            const hit = !withEcho
              ? hitsWithoutEcho(round, side, offset, press, hold)
              : round === 2 ? round2Try(side, offset, press, hold) : round3Try(side, offset, press, hold)
            if (hit) hits += 1
          }
        }
      }
    }
    return { tries, hits }
  }

  it('round 2: 144 tries without an Echo land zero hits; the same sweep with one Echo lands many', () => {
    const none = sweep(2, false)
    const one = sweep(2, true)
    console.log('round 2 sweep', JSON.stringify({ none, one }))
    expect(none.tries).toBeGreaterThanOrEqual(120)
    expect(none.hits).toBe(0)
    expect(one.tries).toBe(none.tries)
    expect(one.hits).toBeGreaterThan(30)
  }, 30_000)

  // He waits on the Echo each time, however low it hangs.
  it('round 3: 144 tries without an Echo land zero hits; the same sweep with one Echo lands many', () => {
    const none = sweep(3, false)
    const one = sweep(3, true)
    console.log('round 3 sweep', JSON.stringify({ none, one }))
    expect(none.tries).toBeGreaterThanOrEqual(120)
    expect(none.hits).toBe(0)
    expect(one.tries).toBe(none.tries)
    expect(one.hits).toBeGreaterThan(130)
  }, 30_000)
})

describe('no soft lock', () => {
  /** A small deterministic generator: the same run twice gives the same input. */
  function rng(seed: number): () => number {
    let s = seed >>> 0
    return () => {
      s = (s * 1664525 + 1013904223) >>> 0
      return s / 0x100000000
    }
  }

  for (const [index, round] of [[0, 1], [1, 2], [2, 3]] as const) {
    it(`round ${round}: 5,000 frames of random input, another chance for a hit afterwards, Pip never stuck`, () => {
      const { sim, field } = room(index)
      const state = field.state
      const next = rng(0x51f75 + index)
      let overlapRun = 0
      let maxOverlapRun = 0
      let jumpHeld = false
      for (let f = 0; f < 5000; f += 1) {
        const r = next()
        const left = r < 0.3
        const right = r >= 0.3 && r < 0.6
        const wantJump = next() < 0.35
        const jumpPressed = wantJump && !jumpHeld
        jumpHeld = wantJump
        const input: SimInput = {
          ...NO_INPUT,
          left,
          right,
          jump: wantJump,
          jumpPressed,
          echoPressed: next() < 0.03,
          sprint: next() < 0.2,
        }
        stepSim(sim, input)
        const p = sim.player
        // Never inside a solid tile.
        expect(overlapsSolid({ x: p.x, y: p.y, w: PLAYER_W, h: p.h }, sim.map), `frame ${f}`).toBe(false)
        // Never held inside his body or a fist for long: a bump always pushes Pip off.
        const cx = state.round === 3 ? state.bossX : FISTS_CENTER_X
        const inBody = p.x < cx + 28 && p.x + PLAYER_W > cx - 28 && p.y < FISTS_FLOOR_Y && p.y + p.h > 97
        if (inBody) {
          overlapRun += 1
          if (overlapRun > maxOverlapRun) maxOverlapRun = overlapRun
        } else overlapRun = 0
      }
      expect(maxOverlapRun).toBeLessThan(60)
      // Another chance for a hit afterwards: wait for the boss to be idle, leave a fresh Echo, and
      // the opening comes again.
      put(sim, 40)
      const idle = (): boolean => (state.stage === 'cover' || state.stage === 'ready') && state.echoHold === 0
      let waited = 0
      while (!idle() && waited < 1200) {
        stepSim(sim, NO_INPUT)
        put(sim, 40)
        waited += 1
      }
      expect(idle()).toBe(true)
      if (round !== 1) placeEcho(sim, 140, 64)
      let opened = false
      for (let i = 0; i < 400 && !opened; i += 1) {
        stepSim(sim, NO_INPUT)
        put(sim, 40)
        if (round === 1 ? fistsLampLit(state) : opening(field)) opened = true
      }
      expect(opened).toBe(true)
      expect(sim.deaths).toBeLessThan(50)
    })
  }
})

describe('deaths in every phase of every round restore the round cleanly', () => {
  /** Walk Pip away from the ring once it has frozen (round 1), so a death is the one we choose. */
  function driveRound1(sim: SimState, field: FistsField, target: string): boolean {
    const state = field.state
    put(sim, 40)
    for (let i = 0; i < 800; i += 1) {
      if (fistsPhase(state) === target) return true
      const phase = fistsPhase(state)
      const p = sim.player
      let input: SimInput = NO_INPUT
      if (phase === 'announce' && state.cycleFrameNow - (state.cycle === 0 ? FISTS_FIRST_ANNOUNCE_F : FISTS_REST_F) >= 24) input = steer(p.x, p.vx, 300)
      else if (phase === 'slam' || phase === 'floor') input = steer(p.x, p.vx, 300)
      stepSim(sim, input)
      if (fistsPhase(state) === target) return true
    }
    return fistsPhase(state) === target
  }

  /** Bring round 2 to `target` stage with Pip safe, then return true. */
  function driveRound2(sim: SimState, field: FistsField, target: string): boolean {
    const state = field.state
    put(sim, 40)
    if (target === 'cover') return state.stage === 'cover'
    if (target === 'between') {
      // Two openings, two hits: the second hit changes to round 3.
      for (let hit = 0; hit < 2; hit += 1) {
        for (let i = 0; i < 400 && state.stage !== 'stuck'; i += 1) {
          stepSim(sim, NO_INPUT)
          put(sim, 40)
          if (state.stage === 'cover' && sim.field.echoes.length === 0) placeEcho(sim, 140, 64)
        }
        if (state.stage !== 'stuck') return false
        sim.player.x = 192 - 6
        sim.player.y = 95 - sim.player.h
        sim.player.vy = 1.5
        sim.player.grounded = false
        stepSim(sim, NO_INPUT)
        if (hit === 0) {
          for (let i = 0; i < 120 && field.state.stage !== 'cover'; i += 1) {
            stepSim(sim, NO_INPUT)
            put(sim, 40)
          }
        }
      }
      return state.stage === 'between'
    }
    if (target === 'miss') {
      for (let i = 0; i < 400 && state.stage !== 'miss'; i += 1) {
        const p = sim.player
        const leaving = state.stage === 'clap-announce' && state.stageFrame >= 24
        stepSim(sim, leaving ? steer(p.x, p.vx, 300) : NO_INPUT)
      }
      return state.stage === 'miss'
    }
    // Echo-driven stages: clap-announce, clap-close, clap-after, stuck, loose.
    placeEcho(sim, 140, 64)
    for (let i = 0; i < 400; i += 1) {
      if (state.stage === target) return true
      stepSim(sim, NO_INPUT)
      put(sim, 40)
      if (target === 'loose' && state.stage === 'stuck') {
        sim.player.x = 192 - 6
        sim.player.y = 95 - sim.player.h
        sim.player.vy = 1.5
        sim.player.grounded = false
        stepSim(sim, NO_INPUT)
      }
    }
    return state.stage === target
  }

  /** Bring round 3 to `target` stage with Pip safe. */
  function driveRound3(sim: SimState, field: FistsField, target: string): boolean {
    const state = field.state
    put(sim, 40)
    if (target === 'ready') return state.stage === 'ready'
    if (target === 'charge' || target === 'crash' || target === 'getup') {
      // No Echo: he charges at Pip from the left; Pip walks past the middle while the stripes show.
      put(sim, 90)
      for (let i = 0; i < 400; i += 1) {
        if (state.stage === target) return true
        const p = sim.player
        stepSim(sim, state.stage === 'charge-announce' || state.stage === 'charge' ? steer(p.x, p.vx, 330) : NO_INPUT)
      }
      return state.stage === target
    }
    placeEcho(sim, 140, 64)
    for (let i = 0; i < 400; i += 1) {
      if (state.stage === target) return true
      stepSim(sim, NO_INPUT)
      put(sim, 340)
    }
    return state.stage === target
  }

  const CASES: readonly { index: number; round: number; phase: string; drive: 'r1' | 'r2' | 'r3' }[] = [
    { index: 0, round: 1, phase: 'rest', drive: 'r1' },
    { index: 0, round: 1, phase: 'announce', drive: 'r1' },
    { index: 0, round: 1, phase: 'slam', drive: 'r1' },
    { index: 0, round: 1, phase: 'floor', drive: 'r1' },
    { index: 0, round: 1, phase: 'lie', drive: 'r1' },
    { index: 0, round: 1, phase: 'back', drive: 'r1' },
    { index: 1, round: 2, phase: 'cover', drive: 'r2' },
    { index: 1, round: 2, phase: 'clap-announce', drive: 'r2' },
    { index: 1, round: 2, phase: 'clap-close', drive: 'r2' },
    { index: 1, round: 2, phase: 'clap-after', drive: 'r2' },
    { index: 1, round: 2, phase: 'stuck', drive: 'r2' },
    { index: 1, round: 2, phase: 'loose', drive: 'r2' },
    { index: 1, round: 2, phase: 'miss', drive: 'r2' },
    { index: 1, round: 3, phase: 'between', drive: 'r2' },
    { index: 2, round: 3, phase: 'ready', drive: 'r3' },
    { index: 2, round: 3, phase: 'charge-announce', drive: 'r3' },
    { index: 2, round: 3, phase: 'charge', drive: 'r3' },
    { index: 2, round: 3, phase: 'lying', drive: 'r3' },
    { index: 2, round: 3, phase: 'crash', drive: 'r3' },
    { index: 2, round: 3, phase: 'getup', drive: 'r3' },
  ]

  it.each(CASES)('round $round, phase $phase', ({ index, round, phase, drive }) => {
    const { sim, field } = room(index)
    const state = field.state
    const reached =
      drive === 'r1' ? driveRound1(sim, field, phase) : drive === 'r2' ? driveRound2(sim, field, phase) : driveRound3(sim, field, phase)
    expect(reached, `reached ${phase}`).toBe(true)
    expect(fistsPhase(state)).toBe(phase)
    const hitsBefore = state.hitsLanded
    const deathsBefore = sim.deaths
    // The sim's own death path: a pit death (below the map), which counts the death and runs
    // `respawnPlayer` — the same respawn every death takes.
    sim.player.y = sim.map.rows * TILE + 8
    sim.player.vy = 1
    sim.player.grounded = false
    stepSim(sim, NO_INPUT)
    expect(sim.lastDeath).toBe('pit')
    expect(sim.deaths).toBe(deathsBefore + 1)
    // The round keeps its number and gets its two hits back; he stands in the middle again, all
    // openings, charges and claps are cleared, no entrance.
    expect(state.round).toBe(round)
    expect(state.hp).toBe(FISTS_HITS_PER_ROUND)
    expect(state.hitsLanded).toBe(hitsBefore)
    expect(state.bossX).toBe(FISTS_CENTER_X)
    expect(state.stage === 'cover' || state.stage === 'ready' || state.stage === 'rest' || state.stage === 'between' || round === 1).toBe(true)
    expect(field.status().entrance).toBe(false)
    expect(state.echoCaught).toBeNull()
    expect(state.stuckSide).toBe(0)
    expect(fistsLampLit(state)).toBe(round === 1)
    // And another chance: a fresh Echo opens him again (round 1: its next announcement comes).
    put(sim, 40)
    if (round === 1) {
      let steps = 0
      while (fistsPhase(state) !== 'announce' && steps < 300) {
        stepSim(sim, NO_INPUT)
        put(sim, 40)
        steps += 1
      }
      expect(fistsPhase(state)).toBe('announce')
    } else {
      // Clear any Echo left over, then leave a fresh one.
      sim.field.echoes.length = 0
      placeEcho(sim, 140, 64)
      let opened = false
      for (let i = 0; i < 500 && !opened; i += 1) {
        stepSim(sim, NO_INPUT)
        put(sim, 40)
        if (opening(field)) opened = true
      }
      expect(opened).toBe(true)
    }
  })
})

describe('the goal stays sealed until the sixth hit', () => {
  it('the autopilot sets goalReached only on the sixth hit', () => {
    const run = runFistsAutopilot()
    expect(run.won).toBe(true)
    expect(run.hits).toBe(FISTS_HITS_TOTAL)
    expect(run.goalReached).toBe(true)
    expect(run.goalAtHits).toBe(FISTS_HITS_TOTAL)
  })

  /**
   * Runs for the goal tile in a round: hold right, jump, Echo at the top, jump again when grounded. Sealed, every
   * run is played; without the seal the first one that gets there is enough.
   */
  function endsEarly(index: number, sealed: boolean): number {
    let ends = 0
    for (const sprint of [false, true]) {
      for (let jumpAt = -1; jumpAt < 120; jumpAt += 2) {
        const holds = jumpAt < 0 ? [0] : [8, 45]
        for (const hold of holds) {
          const echoAts = jumpAt < 0 ? [null] : [null, 12, 24, 36]
          for (const echoAt of echoAts) {
            const sim = createSim(parseLevel(LEVEL_ROWS), undefined, simRulesFor('test-fists'))
            const field = sim.boss as FistsField
            field.setPhase?.(index)
            const boss = Object.assign(sim.boss as FistsField, { sealsGoal: sealed })
            let pressedAt = -1
            for (let f = 0; f < 260; f += 1) {
              const again = echoAt !== null && pressedAt >= 0 && f > pressedAt + hold && sim.player.grounded
              const jumpPressed = f === jumpAt || again
              if (jumpPressed) pressedAt = f
              const jump = pressedAt >= 0 && f - pressedAt < hold
              const echoPressed = echoAt !== null && pressedAt >= 0 && f === pressedAt + echoAt
              stepSim(sim, { ...NO_INPUT, right: true, sprint, jump, jumpPressed, echoPressed })
              if (sim.goalReached) {
                if (!boss.defeated()) ends += 1
                if (!sealed && ends > 0) return ends
                break
              }
            }
          }
        }
      }
    }
    return ends
  }

  it('rounds 2 and 3: no run for the goal ends the level; without the seal the same runs do', () => {
    for (const index of [1, 2]) {
      expect(endsEarly(index, true), `round ${index + 1} sealed`).toBe(0)
      expect(endsEarly(index, false), `round ${index + 1} unsealed`).toBeGreaterThan(0)
    }
  }, 30_000)
})

describe('the round 1 hint belongs to round 1 only', () => {
  it('shows no hint or key cap in rounds 2 and 3', () => {
    for (const index of [1, 2]) {
      const { sim, field } = room(index, true)
      put(sim, 40)
      for (let i = 0; i < 600; i += 1) {
        stepSim(sim, NO_INPUT)
        put(sim, 40)
        const hintSprites = names(field).filter((n) => n.startsWith('fists-hint') || n.startsWith('fists-cap'))
        expect(hintSprites, `round ${index + 1} frame ${i}`).toEqual([])
      }
    }
  })
})

describe('setPhase starts in the chosen round, as the old Baron has it', () => {
  it('0, 1 and 2 start in rounds 1, 2 and 3 with the hits of the rounds before counted', () => {
    const { field } = room(0)
    expect(field.state.round).toBe(1)
    expect(field.state.hitsLanded).toBe(0)
    expect(field.status().phase).toBe(0)
    field.setPhase?.(1)
    expect(field.state.round).toBe(2)
    expect(field.state.hitsLanded).toBe(2)
    expect(field.state.hp).toBe(FISTS_HITS_PER_ROUND)
    expect(field.status().phase).toBe(1)
    expect(field.status().entrance).toBe(false)
    field.setPhase?.(2)
    expect(field.state.round).toBe(3)
    expect(field.state.hitsLanded).toBe(4)
    expect(field.status().phase).toBe(2)
    expect(field.state.stage).toBe('ready')
  })
})

describe('the round 1 cycle', () => {
  it('rests 260 frames first, then announces 54 and slams 8 + 6', () => {
    const { sim, field } = room(0)
    const state = field.state
    put(sim, 40)
    let announceAt = -1
    let slamAt = -1
    for (let f = 0; f < 400; f += 1) {
      stepSim(sim, NO_INPUT)
      if (announceAt < 0 && fistsPhase(state) === 'announce') announceAt = f
      if (slamAt < 0 && fistsPhase(state) === 'slam') slamAt = f
    }
    expect(announceAt).toBe(260)
    expect(slamAt - announceAt).toBe(54)
    void FISTS_ROOM_LEFT
    void FISTS_ROOM_RIGHT
  })
})
