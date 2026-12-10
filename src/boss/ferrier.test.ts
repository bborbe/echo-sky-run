import { describe, expect, it } from 'vitest'
import { RUN_MAX } from '../physics/constants.ts'
import {
  applyFerrierHit,
  createFerrierState,
  FERRIER_ATTACKS,
  FERRIER_HP_PER_PHASE,
  FERRIER_HITS_TOTAL,
  FERRIER_PHASES,
  FERRIER_TELEGRAPH_MIN_F,
  ferrierAttackEvents,
  ferrierDefeated,
  ferrierHitsPlayer,
  createFerrierHazardField,
  ferrierPhase,
  ferrierWeakPoint,
  ferrierWeakPointStruck,
  requiredFerrierEchoUse,
  respawnFerrier,
  stepFerrier,
  type FerrierEchoBox,
  type FerrierHitSource,
} from './ferrier.ts'

// The Ferrier, from the game description § 4 ("Boss: The Ferrier (World 2)"). Three properties are
// asserted here, and they are the ones the task's SC3–SC5 name: every phase needs a MOVING Echo, the
// telegraph floor is read from the state machine rather than the table, and the fight is six hits.

const MOMENTUM_USES = ['carry', 'relay', 'launch-carry']

/** A static Echo: world 1's, the one that must never hurt the Ferrier. */
const STATIC_ECHO: FerrierEchoBox = { x: 0, y: 0, w: 32, h: 4 }

/** A moving Echo at run speed — the slowest the Ferrier accepts. */
const MOVING_ECHO: FerrierEchoBox = { x: 0, y: 0, w: 32, h: 4, vx: RUN_MAX }

/** A slow-moving Echo, below the run-speed floor: still refused. */
const CRAWLING_ECHO: FerrierEchoBox = { x: 0, y: 0, w: 32, h: 4, vx: RUN_MAX - 0.01 }

describe('the Ferrier phase table', () => {
  it('has at least three phases, and every one demands a momentum use', () => {
    expect(FERRIER_PHASES.length).toBeGreaterThanOrEqual(3)
    for (const phase of FERRIER_PHASES) {
      expect(MOMENTUM_USES).toContain(phase.echoUse)
    }
  })

  it('declares at least three distinct attacks, all of them in the attack table', () => {
    const declared = new Set<string>()
    for (const phase of FERRIER_PHASES) {
      for (const id of phase.attacks) {
        const attack = FERRIER_ATTACKS.find((entry) => entry.id === id)
        expect(attack, `${id} must be in FERRIER_ATTACKS`).toBeDefined()
        expect(attack?.phases).toContain(phase.id)
        declared.add(id)
      }
    }
    expect(declared.size).toBeGreaterThanOrEqual(3)
  })

  it('gives every attack a telegraph at or above the floor', () => {
    for (const attack of FERRIER_ATTACKS) {
      expect(attack.windupFrames, `${attack.id} windup`).toBeGreaterThanOrEqual(FERRIER_TELEGRAPH_MIN_F)
    }
  })

  it('needs six hits in total, two per phase', () => {
    expect(FERRIER_HITS_TOTAL).toBe(FERRIER_HP_PER_PHASE * FERRIER_PHASES.length)
    expect(FERRIER_HITS_TOTAL).toBe(6)
  })
})

describe('the measured telegraph', () => {
  it('is the frames between the telegraph-start and hitbox-active events, and clears the floor', () => {
    const state = createFerrierState()
    // A full fight's worth of steps: long enough for every attack in every phase to fire.
    for (let i = 0; i < 4000; i += 1) stepFerrier(state)
    const events = ferrierAttackEvents(state)
    expect(events.length).toBeGreaterThan(0)
    for (const event of events) {
      const measured = event.hitboxActive - event.telegraphStart
      expect(measured, `${event.id} measured telegraph`).toBeGreaterThanOrEqual(FERRIER_TELEGRAPH_MIN_F)
      const declared = FERRIER_ATTACKS.find((entry) => entry.id === event.id)
      // The state machine honours the table: a shortened windup in code would show up as a smaller
      // measured value here, which is exactly what a table-only probe could not see.
      expect(measured).toBe(declared?.windupFrames)
    }
  })

  it('fires at least three distinct attacks across the whole fight', () => {
    const state = createFerrierState()
    // A phase only ends when its hits land, so the fight has to be driven to the last phase before
    // the attack set is the whole fight's — a free-running step never leaves phase 1.
    for (let guard = 0; guard < 100 && !ferrierDefeated(state); guard += 1) {
      const use = requiredFerrierEchoUse(state)
      if (use !== null) applyFerrierHit(state, use)
      for (let i = 0; i < 120; i += 1) stepFerrier(state)
    }
    const ids = new Set(ferrierAttackEvents(state).map((event) => event.id))
    expect(ids.size).toBeGreaterThanOrEqual(3)
  })

  it('changes the wind-up pose selector on the telegraph-start frame', () => {
    // SC4's pose clause, read where the renderer reads it: `state.telegraph` is the pose selector, and
    // it must be null before the windup, the attack's own id for exactly the windup, and null again
    // once the hitbox goes live. A synthetic event that never touched the pose would fail this.
    const state = createFerrierState()
    expect(state.telegraph).toBeNull()
    let seen: string | null = null
    let poseFrames = 0
    for (let i = 0; i < 400 && state.eventCount === 0; i += 1) {
      stepFerrier(state)
      if (state.telegraph !== null) {
        if (seen === null) seen = state.telegraph
        expect(state.telegraph, `frame ${state.frames} switched pose mid-windup`).toBe(seen)
        poseFrames += 1
      }
    }
    const event = ferrierAttackEvents(state)[0]
    expect(seen).toBe(event.id)
    // The pose was up for exactly the declared windup, and came down on the hitbox frame.
    expect(poseFrames).toBe(event.hitboxActive - event.telegraphStart)
    expect(state.telegraph).toBeNull()
  })

  it('leaves the windup window safe: no hazard exists while a telegraph is up', () => {
    const state = createFerrierState()
    const field = createFerrierHazardField()
    for (let i = 0; i < 600; i += 1) {
      stepFerrier(state)
      const count = ferrierHitsPlayer(state, field, 0, 0, 12, 26, 0)
      if (state.telegraph !== null) expect(count, `frame ${state.frames} while winding up`).toBe(false)
    }
  })
})

describe('the momentum gate', () => {
  const cases = FERRIER_PHASES.map((phase, index) => [phase.echoUse, index] as const)

  for (const [use, index] of cases) {
    it(`phase ${index + 1} (${use}) refuses a static Echo and accepts a moving one`, () => {
      const state = createFerrierState()
      state.phaseIndex = index
      state.hp = FERRIER_PHASES[index].hp
      const scratch = { x: 0, y: 0, w: 0, h: 0 }
      ferrierWeakPoint(state, scratch)
      const { x, y, w, h } = scratch

      // Falling onto the weak point with no Echo at all: refused.
      expect(ferrierWeakPointStruck(state, x, y, w, h, true, [], scratch)).toBe('ground')
      // With a static Echo live: still refused — this is SC3's failing variant.
      expect(ferrierWeakPointStruck(state, x, y, w, h, true, [STATIC_ECHO], scratch)).toBe('ground')
      // With an Echo slower than run speed: refused.
      expect(ferrierWeakPointStruck(state, x, y, w, h, true, [CRAWLING_ECHO], scratch)).toBe('ground')
      // With a run-speed Echo: the phase's own use is returned.
      expect(ferrierWeakPointStruck(state, x, y, w, h, true, [MOVING_ECHO], scratch)).toBe(use)
    })
  }

  it('refuses a hit from a player who is not falling', () => {
    const state = createFerrierState()
    const scratch = { x: 0, y: 0, w: 0, h: 0 }
    ferrierWeakPoint(state, scratch)
    expect(
      ferrierWeakPointStruck(state, scratch.x, scratch.y, scratch.w, scratch.h, false, [MOVING_ECHO], scratch),
    ).toBe('ground')
  })

  it('cannot be won with static Echoes: six attempts land nothing', () => {
    const state = createFerrierState()
    const scratch = { x: 0, y: 0, w: 0, h: 0 }
    for (let attempt = 0; attempt < 20; attempt += 1) {
      ferrierWeakPoint(state, scratch)
      const source = ferrierWeakPointStruck(
        state,
        scratch.x,
        scratch.y,
        scratch.w,
        scratch.h,
        true,
        [STATIC_ECHO],
        scratch,
      )
      if (source !== 'ground') applyFerrierHit(state, source)
    }
    expect(state.hitsLanded).toBe(0)
    expect(ferrierDefeated(state)).toBe(false)
  })
})

describe('the hit path', () => {
  it('advances a phase after its pair of hits and never accepts the wrong use', () => {
    const state = createFerrierState()
    const wrong: FerrierHitSource = 'ground'
    expect(applyFerrierHit(state, wrong)).toBe(false)
    expect(applyFerrierHit(state, 'relay')).toBe(false)

    expect(applyFerrierHit(state, requiredFerrierEchoUse(state) as FerrierHitSource)).toBe(true)
    // Invulnerable for a second: the next hit is refused until it expires.
    expect(applyFerrierHit(state, 'carry')).toBe(false)
    for (let i = 0; i < 60; i += 1) stepFerrier(state)
    expect(applyFerrierHit(state, 'carry')).toBe(true)
    expect(state.phaseIndex).toBe(1)
    expect(state.hp).toBe(FERRIER_HP_PER_PHASE)
  })

  it('ends the fight on the sixth hit', () => {
    const state = createFerrierState()
    let landed = 0
    for (let guard = 0; guard < 100 && !ferrierDefeated(state); guard += 1) {
      const use = requiredFerrierEchoUse(state)
      if (use === null) break
      if (applyFerrierHit(state, use)) landed += 1
      for (let i = 0; i < 60; i += 1) stepFerrier(state)
    }
    expect(landed).toBe(FERRIER_HITS_TOTAL)
    expect(ferrierDefeated(state)).toBe(true)
    expect(ferrierPhase(state)).toBeNull()
  })

  it('keeps the current phase on a death instead of restarting the fight', () => {
    const state = createFerrierState()
    state.phaseIndex = 2
    state.hp = 1
    respawnFerrier(state)
    expect(state.phaseIndex).toBe(2)
    expect(state.hp).toBe(FERRIER_HP_PER_PHASE)
  })
})
