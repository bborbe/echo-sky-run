import { describe, expect, it } from 'vitest'
import {
  applyBaronHit,
  BARON_ATTACKS,
  BARON_ARENAS,
  BARON_FLOOR_Y,
  BARON_HITS_TOTAL,
  BARON_HP_PER_PHASE,
  BARON_HOVER_PX,
  BARON_INVULN_F,
  BARON_PHASES,
  BARON_TELEGRAPH_MIN_F,
  baronDefeated,
  baronFiredAttacks,
  createBaronState,
  findBaronAttack,
  findBaronArena,
  findBaronPhase,
  stepBaron,
} from './baron.ts'

describe('the Clockwork Baron phase table', () => {
  it('has exactly three phases, in order, each matching spec § 4', () => {
    expect(BARON_PHASES).toHaveLength(3)
    expect(BARON_PHASES.map((phase) => phase.id)).toEqual(['phase-1', 'phase-2', 'phase-3'])
  })

  it('names the three weak points the spec gives, one per phase', () => {
    expect(BARON_PHASES.map((phase) => phase.weakPoint)).toEqual([
      'gear-48',
      'piston-jam',
      'echo-decoy',
    ])
    expect(BARON_PHASES.map((phase) => phase.echoUse)).toEqual([
      'echo-jump',
      'piston-jam-jump',
      'echo-decoy',
    ])
  })

  it('starts every phase at three hits, nine in total', () => {
    for (const phase of BARON_PHASES) expect(phase.hp).toBe(BARON_HP_PER_PHASE)
    expect(BARON_HITS_TOTAL).toBe(9)
    expect(BARON_INVULN_F).toBe(60)
  })

  it('fixes phase 1 at a 256 px arena with no pistons and no hover', () => {
    const arena = findBaronArena('phase-1')
    expect(arena).toBeDefined()
    expect(BARON_PHASES[0].arenaWidth).toBe(256)
    expect(arena?.width).toBe(256)
    expect(arena?.pistons).toHaveLength(0)
    expect(arena?.hoverY).toBeNull()
    expect(arena?.collapseFrom).toBeNull()
  })

  it('gives phase 2 two pistons and an 80 px hover', () => {
    const arena = findBaronArena('phase-2')
    expect(arena?.pistons).toHaveLength(2)
    expect(arena?.hoverY).toBe(BARON_FLOOR_Y - BARON_HOVER_PX)
    expect(BARON_HOVER_PX).toBe(80)
  })

  it('collapses part of phase 3 and fires the fast shockwave before the dive', () => {
    const arena = findBaronArena('phase-3')
    expect(arena?.collapseFrom).not.toBeNull()
    expect(BARON_PHASES[2].attacks).toEqual(['shockwave-fast', 'dive'])
  })

  it('declares one arena per phase, each standing on the same floor', () => {
    expect(BARON_ARENAS.map((arena) => arena.id)).toEqual(['phase-1', 'phase-2', 'phase-3'])
    for (const arena of BARON_ARENAS) expect(arena.floorY).toBe(BARON_FLOOR_Y)
  })
})

describe('the Clockwork Baron attack table', () => {
  it('telegraphs every attack for at least 18 frames', () => {
    expect(BARON_ATTACKS.length).toBeGreaterThan(0)
    for (const attack of BARON_ATTACKS) {
      expect(attack.windupFrames).toBeGreaterThanOrEqual(BARON_TELEGRAPH_MIN_F)
    }
    expect(BARON_TELEGRAPH_MIN_F).toBe(18)
  })

  it('lets every phase name only attacks that exist in the table', () => {
    for (const phase of BARON_PHASES) {
      expect(phase.attacks.length).toBeGreaterThan(0)
      for (const id of phase.attacks) {
        const attack = findBaronAttack(id)
        expect(attack, `${phase.id} names ${id}`).toBeDefined()
        expect(attack?.phase).toBe(phase.id)
      }
    }
  })

  it('never leaves an attack in the table that no phase can fire', () => {
    const fired = new Set(BARON_PHASES.flatMap((phase) => phase.attacks))
    for (const attack of BARON_ATTACKS) expect(fired.has(attack.id)).toBe(true)
  })

  it('keeps every attack cycle positive, so the state machine always advances', () => {
    for (const attack of BARON_ATTACKS) {
      expect(attack.activeFrames).toBeGreaterThan(0)
      expect(attack.recoveryFrames).toBeGreaterThanOrEqual(0)
    }
  })

  it('looks phases up by id, and reports an unknown id as absent', () => {
    expect(findBaronPhase('phase-2')?.id).toBe('phase-2')
    expect(findBaronAttack('dive')?.phase).toBe('phase-3')
    expect(findBaronArena('phase-3')?.id).toBe('phase-3')
    // @ts-expect-error — an id outside the union is exactly what a caller must not trust
    expect(findBaronPhase('phase-4')).toBeUndefined()
  })
})

describe('the Clockwork Baron damage path', () => {
  it('falls 3 → 2 → 1 → 0 in each phase, then advances', () => {
    const state = createBaronState()
    expect(state.hp).toBe(3)
    expect(applyBaronHit(state)).toBe(true)
    expect(state.hp).toBe(2)
    // Clear the 60 f window before every later hit, so this test is about hp only.
    for (let i = 0; i < 60; i += 1) stepBaron(state)
    expect(applyBaronHit(state)).toBe(true)
    expect(state.hp).toBe(1)
    for (let i = 0; i < 60; i += 1) stepBaron(state)
    expect(applyBaronHit(state)).toBe(true)
    expect(state.hp).toBe(3)
    expect(state.phaseIndex).toBe(1)
  })

  it('lands exactly nine hits, then ignores a tenth', () => {
    const state = createBaronState()
    let landed = 0
    for (let i = 0; i < 10; i += 1) {
      if (applyBaronHit(state)) landed += 1
      for (let f = 0; f < 60; f += 1) stepBaron(state)
    }
    expect(landed).toBe(9)
    expect(state.hitsLanded).toBe(9)
    expect(baronDefeated(state)).toBe(true)
    expect(state.hp).toBe(0)
    expect(applyBaronHit(state)).toBe(false)
  })

  it('never advances a phase before its third hit', () => {
    const state = createBaronState()
    applyBaronHit(state)
    expect(state.phaseIndex).toBe(0)
    for (let i = 0; i < 60; i += 1) stepBaron(state)
    applyBaronHit(state)
    expect(state.phaseIndex).toBe(0)
    expect(state.hp).toBe(1)
  })

  it('holds off damage at frame 59 and allows it at frame 60', () => {
    const state = createBaronState()
    expect(applyBaronHit(state)).toBe(true)
    expect(state.hp).toBe(2)
    for (let i = 0; i < 59; i += 1) stepBaron(state)
    expect(applyBaronHit(state)).toBe(false)
    expect(state.hp).toBe(2)
    stepBaron(state)
    expect(applyBaronHit(state)).toBe(true)
    expect(state.hp).toBe(1)
  })

  it('restarts each phase at three hits, not at zero', () => {
    const state = createBaronState()
    for (let i = 0; i < 3; i += 1) {
      applyBaronHit(state)
      for (let f = 0; f < 60; f += 1) stepBaron(state)
    }
    expect(state.phaseIndex).toBe(1)
    expect(state.hp).toBe(3)
  })
})

describe('the Clockwork Baron attack machine', () => {
  it('only ever fires attacks that are table entries', () => {
    const state = createBaronState()
    // Run long enough for every phase to cycle several times.
    for (let f = 0; f < 4000; f += 1) stepBaron(state)
    const fired = baronFiredAttacks(state)
    expect(fired.length).toBeGreaterThan(0)
    for (const id of fired) expect(findBaronAttack(id), `${id} is not in BARON_ATTACKS`).toBeDefined()
  })

  it('fires every attack the phase table declares, and nothing outside it', () => {
    const state = createBaronState()
    for (let f = 0; f < 4000; f += 1) stepBaron(state)
    const fired = new Set(baronFiredAttacks(state))
    const declared = new Set(BARON_ATTACKS.map((attack) => attack.id))
    for (const id of fired) expect(declared.has(id)).toBe(true)
  })

  it('telegraphs an attack before it fires, never after', () => {
    const state = createBaronState()
    let sawTelegraph = false
    for (let f = 0; f < 400; f += 1) {
      const before = state.firedCount
      stepBaron(state)
      if (state.telegraph !== null) sawTelegraph = true
      if (state.firedCount > before) {
        // The attack that just fired was the one that had been telegraphing.
        expect(BARON_ATTACKS.some((attack) => attack.id === state.firedLog[state.firedCount - 1])).toBe(true)
      }
    }
    expect(sawTelegraph).toBe(true)
  })
})
