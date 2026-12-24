import { describe, expect, it } from 'vitest'
import { WARP_HOLD_F } from '../echo/echo.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { createPlayer } from '../physics/player.ts'
import { heightOf } from '../game/power.ts'
import { createSim, stepSim, warpReady, type SimInput, type SimState } from '../game/sim.ts'
import { simRulesFor } from '../levels/sim-rules.ts'
import { LEVEL_ROWS } from '../levels/test/test-keeper.level.ts'
import { WarpFx } from '../render/warp-fx.ts'
import {
  keeperCageHoldHint,
  keeperCagePicture,
  KEEPER_BUMP_VX,
  KEEPER_BUMP_VY,
  KEEPER_CAGE_HALF,
  KEEPER_CAGE_RISE_F,
  KEEPER_FLOOR_Y,
  KEEPER_FOLLOW_GHOST_F,
  KEEPER_FOLLOW_MAX_F,
  KEEPER_GHOST_MIN_LIFE_F,
  KEEPER_HAMMER_SWING_F,
  KEEPER_LESSON_STAY_F,
  KEEPER_RING_STAY_F,
  KEEPER_ROOM_LEFT,
  KEEPER_ROOM_RIGHT,
  KEEPER_WARP_REACT_F,
} from './keeper.ts'
import type { KeeperField } from './keeper-field.ts'
import { CAGE_PLAYERS, watchRound2 } from './keeper-round2-players.ts'

// Round 2, whatever Pip does with his ghosts: the ring always locks in bounded time, the fast cage never
// hurts, and the labels say only what C will do.

const STILL: SimInput = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false, echoHeldF: 0 }

function makeSim(x0: number, tier: 'small' | 'super' = 'small'): { sim: SimState; field: KeeperField } {
  const sim = createSim(parseLevel(LEVEL_ROWS), undefined, simRulesFor('test-keeper'))
  const h = heightOf(tier)
  sim.player = createPlayer(x0, KEEPER_FLOOR_Y - h, h)
  sim.power = tier
  sim.boss?.setPhase?.(1)
  return { sim, field: sim.boss as KeeperField }
}

/** Keys that jump on step 0 and leave a ghost `at` steps later. */
function jumpAndLeave(step: number, at = 22): SimInput {
  return { ...STILL, jump: step <= at, jumpPressed: step === 0, echoPressed: step === at, echoHeldF: step === at ? 1 : 0 }
}

/** Put Pip on the floor with his middle at `mid`, at rest. */
function standAt(sim: SimState, mid: number): void {
  sim.player.x = mid - 6
  sim.player.y = KEEPER_FLOOR_Y - sim.player.h
  sim.player.vx = 0
  sim.player.vy = 0
  sim.player.grounded = true
}

/** A ghost left just before the ring begins to follow, too near until it has `life` frames left; then Pip is far away. */
function lockAtLife(life: number): { sim: SimState; field: KeeperField } {
  const { sim, field } = makeSim(60)
  for (let f = 0; f <= 22; f += 1) stepSim(sim, jumpAndLeave(f))
  field.setPhase?.(1)
  while (sim.field.echoes[0].life > life) stepSim(sim, STILL)
  expect(field.state.phase).toBe('ring-follow')
  standAt(sim, 250)
  stepSim(sim, STILL)
  return { sim, field }
}

describe('the ring always locks in bounded time', () => {
  for (const name of Object.keys(CAGE_PLAYERS)) {
    it(`${name}: 20 s from three places`, () => {
      for (const x0 of [60, 176, 300]) {
        const seen = watchRound2(makeSim(x0).sim, CAGE_PLAYERS[name](), 1200)
        expect(seen.longestFollow, `x0 ${x0}`).toBeLessThanOrEqual(KEEPER_FOLLOW_GHOST_F)
        expect(seen.cages, `x0 ${x0}`).toBeGreaterThanOrEqual(3)
        expect(seen.fastHurts, `x0 ${x0}`).toBe(0)
      }
    })
  }

  it('a ghost left on the last frame before the lock without a ghost still gets the normal clock: lock at its age 80', () => {
    const { sim, field } = makeSim(120)
    let leftAt = -1
    let lockAt = -1
    for (let f = 0; f < 300 && lockAt < 0; f += 1) {
      const input = f < 76 ? STILL : f <= 98 ? jumpAndLeave(f - 76) : { ...STILL, right: sim.player.x < 220 }
      stepSim(sim, input)
      if (leftAt < 0 && sim.field.echoes.length > 0) leftAt = f
      if (field.state.phase === 'ring-stay') lockAt = f
    }
    expect(leftAt).toBe(98)
    expect(lockAt - leftAt).toBe(80)
    expect(field.state.ringLockedOnGhost).toBe(true)
    expect(field.state.followFrame).toBeGreaterThan(KEEPER_FOLLOW_GHOST_F)
    expect(field.state.followFrame).toBeLessThanOrEqual(KEEPER_FOLLOW_MAX_F)
  })
})

describe('a ghost serves as long as a warp out needs it', () => {
  it('the limit is the walls up, 0.6 s and the hold; a ghost of just that much is warped to, one frame less is not locked on', () => {
    expect(KEEPER_GHOST_MIN_LIFE_F).toBe(KEEPER_RING_STAY_F + KEEPER_CAGE_RISE_F + 36 + WARP_HOLD_F + 1)
    const { sim, field } = lockAtLife(KEEPER_GHOST_MIN_LIFE_F)
    expect(field.state.phase).toBe('ring-stay')
    expect(field.state.ringLockedOnGhost).toBe(true)
    expect(field.state.ghostLife).toBe(KEEPER_GHOST_MIN_LIFE_F)
    while (field.state.phase !== 'hammer-up') stepSim(sim, STILL)
    expect(keeperCageHoldHint(field.state)).toBe(true)
    for (let i = 0; i < KEEPER_WARP_REACT_F; i += 1) stepSim(sim, STILL)
    for (let i = 1; i <= WARP_HOLD_F; i += 1) {
      expect(sim.field.echoes).toHaveLength(1)
      stepSim(sim, { ...STILL, echoPressed: i === 1, echoHeldF: i })
    }
    expect(sim.warpFired && !sim.warpRefused).toBe(true)
    while (field.state.phase === 'hammer-up' || field.state.phase === 'hammer-down') stepSim(sim, STILL)
    expect(field.state.phase).toBe('stuck')

    expect(lockAtLife(KEEPER_GHOST_MIN_LIFE_F - 1).field.state.phase).toBe('ring-follow')
  })
})

describe('the fast first cage never costs anything', () => {
  it('after a blow in a cage with a ghost every cage without one takes the normal 46 frames', () => {
    // The review's case: x 28, jump, C at the top, 70 px away, no warp; then he stands still.
    const { sim, field } = makeSim(28)
    for (let f = 0; field.state.bursts === 0; f += 1) stepSim(sim, f <= 22 ? jumpAndLeave(f) : { ...STILL, right: sim.player.x + 6 < 101 })
    expect(field.state.ringLockedOnGhost).toBe(true)
    expect(sim.deaths).toBe(0)
    const stays: number[] = []
    let phase = ''
    while (sim.deaths === 0) {
      stepSim(sim, STILL)
      if (field.state.phase === 'ring-stay' && phase !== 'ring-stay') stays.push(field.state.stayFrames)
      phase = field.state.phase
    }
    expect(stays.length).toBeGreaterThan(0)
    for (const stay of stays) expect(stay).toBe(KEEPER_RING_STAY_F)
    expect(KEEPER_LESSON_STAY_F).toBeLessThan(KEEPER_RING_STAY_F)
  })
})

describe('the blow', () => {
  it('the free blow throws Pip out of the broken cage towards the middle', () => {
    for (const [x0, dir] of [[90, 1], [280, -1]] as const) {
      const { sim, field } = makeSim(x0)
      while (field.state.phase !== 'burst') stepSim(sim, STILL)
      expect(sim.player.vx).toBe(dir * KEEPER_BUMP_VX)
      expect(sim.player.vy).toBe(KEEPER_BUMP_VY)
      expect(sim.player.grounded).toBe(false)
    }
  })

  it('he does not strike a cage that closed on nobody: he goes from the raised hammer straight to scratching his head', () => {
    const { sim, field } = makeSim(176)
    field.state.lessonCages = 1
    const phases: string[] = []
    while (field.state.phase !== 'scratch' && sim.frames < 600) {
      stepSim(sim, { ...STILL, sprint: true, right: field.state.phase !== 'ring-follow' })
      if (phases.at(-1) !== field.state.phase) phases.push(field.state.phase)
    }
    expect(phases).toEqual(['ring-follow', 'ring-stay', 'cage-rise', 'hammer-up', 'scratch'])
  })
})

describe('no ghost in the rock', () => {
  it('a ghost across a standing cage wall with no room behind it goes into the cage, on both sides', () => {
    for (const side of [-1, 1] as const) {
      // The ring's wall stands 24 px off the rock: Pip fits between them, a ghost does not.
      const rock = side < 0 ? KEEPER_ROOM_LEFT : KEEPER_ROOM_RIGHT
      const ring = rock - side * (24 + 16 + KEEPER_CAGE_HALF)
      const { sim, field } = makeSim(ring - 6)
      while (field.state.phase !== 'hammer-up') stepSim(sim, STILL)
      expect(field.state.ringX).toBe(ring)
      standAt(sim, rock - side * 17)
      for (let f = 0; f <= 22; f += 1) stepSim(sim, jumpAndLeave(f))
      expect(sim.field.echoes, `side ${side}`).toHaveLength(1)
      const ghost = sim.field.echoes[0]
      expect(ghost.x).toBeGreaterThanOrEqual(ring - KEEPER_CAGE_HALF)
      expect(ghost.x + ghost.w).toBeLessThanOrEqual(ring + KEEPER_CAGE_HALF)
      expect(warpReady(sim)).toBe(true)
    }
  })
})

describe('the labels say only what C will do', () => {
  /** Play and hand each step to the warp's own drawing state, as the shell does. */
  function play(sim: SimState, fx: WarpFx, input: SimInput): void {
    const { x, y } = sim.player
    stepSim(sim, input)
    fx.step(sim, input, x, y, 'idle', 1)
  }

  it('HOLD C reaches the screen in a cage with a ghost outside it, also after a first trip back', () => {
    const { sim, field } = makeSim(60)
    const fx = new WarpFx()
    fx.trips = 1
    for (let f = 0; field.state.phase !== 'hammer-up'; f += 1) {
      expect(fx.hintF).toBe(0)
      play(sim, fx, f <= 22 ? jumpAndLeave(f) : { ...STILL, right: sim.player.x < 180 })
    }
    expect(fx.hintF).toBe(1)
    play(sim, fx, STILL)
    expect(fx.hintF).toBe(2)
  })

  it('in a cage with the ghost inside it there is no HOLD C, not even before the first trip, but the picture', () => {
    const { sim, field } = makeSim(176)
    const fx = new WarpFx()
    for (let f = 0; field.state.phase !== 'hammer-up'; f += 1) play(sim, fx, f <= 22 ? jumpAndLeave(f) : STILL)
    expect(sim.field.echoes).toHaveLength(1)
    expect(warpReady(sim)).toBe(true)
    expect(fx.hintF).toBe(0)
    expect(keeperCagePicture(field.state)).toBe(true)
  })

  it('HOLD C goes when the ghost will not outlive a hold, and a hold begun later is refused', () => {
    const { sim, field } = lockAtLife(KEEPER_GHOST_MIN_LIFE_F)
    while (field.state.phase !== 'hammer-up') stepSim(sim, STILL)
    let shown = 0
    while (keeperCageHoldHint(field.state)) {
      shown += 1
      stepSim(sim, STILL)
    }
    expect(shown).toBe(KEEPER_WARP_REACT_F + 1)
    expect(sim.field.echoes[0].life).toBe(WARP_HOLD_F - 1)
    for (let i = 1; i <= WARP_HOLD_F; i += 1) stepSim(sim, { ...STILL, echoPressed: i === 1, echoHeldF: i })
    expect(sim.warpRefused).toBe(true)
  })

  it('HOLD C goes when the hammer lands before a hold is done: every hold begun while it shows gets Pip out, the next one does not', () => {
    // The hold begins `wait` frames after the walls are up, with the ghost of the normal clock.
    const holdAfter = (wait: number): { shown: boolean; bursts: number; stucks: number } => {
      const { sim, field } = makeSim(60)
      for (let f = 0; field.state.phase !== 'hammer-up'; f += 1) stepSim(sim, f <= 22 ? jumpAndLeave(f) : { ...STILL, right: sim.player.x < 180 })
      for (let i = 0; i < wait; i += 1) stepSim(sim, STILL)
      const shown = keeperCageHoldHint(field.state)
      for (let i = 1; field.state.bursts + field.state.stucks === 0; i += 1) stepSim(sim, { ...STILL, echoPressed: i === 1, echoHeldF: Math.min(i, WARP_HOLD_F) })
      return { shown, bursts: field.state.bursts, stucks: field.state.stucks }
    }
    const last = KEEPER_HAMMER_SWING_F - WARP_HOLD_F - 1
    for (const wait of [0, 40, last - 1, last]) expect(holdAfter(wait), `${wait}`).toEqual({ shown: true, bursts: 0, stucks: 1 })
    for (const wait of [last + 1, last + 2]) expect(holdAfter(wait), `${wait}`).toEqual({ shown: false, bursts: 1, stucks: 0 })
  })

  it('HOLD C is not shown, and the ring does not lock on the ghost, when the game would refuse the warp', () => {
    const { sim, field } = makeSim(60)
    for (let f = 0; field.state.phase !== 'hammer-up'; f += 1) stepSim(sim, f <= 22 ? jumpAndLeave(f) : { ...STILL, right: sim.player.x < 180 })
    expect(keeperCageHoldHint(field.state)).toBe(true)
    // Into the rock, as the push used to leave it.
    sim.field.echoes[0].x = KEEPER_ROOM_LEFT - 9
    stepSim(sim, STILL)
    expect(warpReady(sim)).toBe(false)
    expect(keeperCageHoldHint(field.state)).toBe(false)
    expect(keeperCagePicture(field.state)).toBe(true)
  })

  it('JUMP THEN C shows only while the air charge can leave a ghost', () => {
    const { sim, field } = makeSim(176)
    stepSim(sim, STILL)
    expect(field.status().ghostHint).toBe(true)
    // A ghost left and used by a warp in one jump: the ring follows with none out, but he has to land first.
    for (let f = 0; f <= 22; f += 1) stepSim(sim, jumpAndLeave(f))
    for (let i = 1; sim.field.echoes.length > 0; i += 1) stepSim(sim, { ...STILL, echoPressed: i === 1, echoHeldF: i })
    let without = 0
    while (!sim.player.grounded) {
      stepSim(sim, STILL)
      expect(field.state.phase).toBe('ring-follow')
      expect(field.status().ghostHint).toBe(sim.field.airCharges > 0)
      if (sim.field.airCharges === 0) without += 1
    }
    expect(without).toBeGreaterThan(5)
    expect(field.status().ghostHint).toBe(true)
  })
})
