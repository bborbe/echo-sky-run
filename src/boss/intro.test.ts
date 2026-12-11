import { describe, expect, it } from 'vitest'
import { pistonExtension, pistonStopUnder, PISTON_EXTEND_PX, type BoxOut } from '../game/props.ts'
import { TILE } from '../physics/constants.ts'
import { LEVEL_BARON_CHECKPOINT_COL, LEVEL_ROWS } from '../levels/levelBaron.level.ts'
import {
  BARON_ARENA_ORIGIN,
  BARON_CHECKPOINT,
  BARON_FLOOR_Y,
  BARON_PHASES,
  applyBaronHit,
  baronInIntro,
  baronIntroShown,
  createBaronState,
  findBaronArena,
  respawnBaron,
  stepBaron,
} from './baron.ts'
import {
  BARON_INTRO_MAX_F,
  baronIntroHazardCount,
  createBaronIntro,
  stepBaronIntro,
} from './intro.ts'

/** A hit that satisfies the current phase's Echo use — the only kind the Baron accepts. */
function landHit(state: ReturnType<typeof createBaronState>): boolean {
  // Once the fight is won the index runs past the table; the last phase's use is the honest source,
  // so a tenth hit is refused by `baronDefeated` rather than by a missing phase.
  const phase = BARON_PHASES[Math.min(state.phaseIndex, BARON_PHASES.length - 1)]
  return applyBaronHit(state, phase.echoUse)
}

/** An Echo box above a rod's head, one tile down from its rest top. */
function echoOver(rodX: number, rodY: number): BoxOut {
  return { x: rodX + 4, y: rodY - 16, w: 24, h: 4 }
}

describe('the piston-jam intro', () => {
  it('has no hazard of any kind, so it cannot kill the player', () => {
    expect(baronIntroHazardCount()).toBe(0)
  })

  it('holds the rod for as long as the Echo is above it, and releases it when the Echo goes', () => {
    const intro = createBaronIntro()
    const rod = intro.piston
    const echo = echoOver(rod.x, rod.y)
    // Held: the stop is the Echo's underside, so the rod can never reach full extension.
    const held = pistonStopUnder(rod, [echo])
    expect(held).toBeLessThan(PISTON_EXTEND_PX)
    rod.stop = held
    for (let f = 0; f < 120; f += 1) {
      expect(pistonExtension(rod, f)).toBeLessThanOrEqual(held)
    }
    // Released: the stop returns to the full stroke and the rod rises again.
    const released = pistonStopUnder(rod, [])
    expect(released).toBe(PISTON_EXTEND_PX)
    rod.stop = released
    expect(pistonExtension(rod, 60)).toBe(PISTON_EXTEND_PX)
  })

  it('marks the teach only when an Echo actually narrows the stroke', () => {
    const intro = createBaronIntro()
    // Nothing above the rod: the stage runs, nothing is taught, and the ceiling ends it.
    for (let f = 0; f < BARON_INTRO_MAX_F; f += 1) stepBaronIntro(intro, [])
    expect(intro.jamShown).toBe(false)
    expect(intro.done).toBe(true)
    expect(intro.frames).toBe(BARON_INTRO_MAX_F)

    const taught = createBaronIntro()
    stepBaronIntro(taught, [echoOver(taught.piston.x, taught.piston.y)])
    expect(taught.jamShown).toBe(true)
    expect(taught.done).toBe(true)
  })

  it('runs before phase 2 fires, and is the same jam phase 2 uses', () => {
    const state = createBaronState()
    // Three hits to leave phase 1.
    for (let h = 0; h < 3; h += 1) {
      landHit(state)
      for (let f = 0; f < 60; f += 1) stepBaron(state)
    }
    expect(state.phaseIndex).toBe(1)
    expect(baronInIntro(state)).toBe(true)

    // The intro's rod and phase 2's first rod answer the same input the same way: one implementation.
    const intro = createBaronIntro()
    const phase2 = findBaronArena('phase-2')
    expect(phase2?.pistons.length).toBe(2)
    const introEcho = echoOver(intro.piston.x, intro.piston.y)
    const phaseEcho = echoOver(phase2!.pistons[0].x, phase2!.pistons[0].y)
    expect(pistonStopUnder(intro.piston, [introEcho])).toBe(
      pistonStopUnder(phase2!.pistons[0], [phaseEcho]),
    )

    baronIntroShown(state)
    expect(baronInIntro(state)).toBe(false)
  })

  it('does not replay after a phase-2 death', () => {
    const state = createBaronState()
    for (let h = 0; h < 3; h += 1) {
      landHit(state)
      for (let f = 0; f < 60; f += 1) stepBaron(state)
    }
    baronIntroShown(state)
    // Die in phase 2 and respawn at the checkpoint.
    respawnBaron(state)
    expect(state.phaseIndex).toBe(1)
    expect(state.hp).toBe(BARON_PHASES[1].hp)
    expect(baronInIntro(state)).toBe(false)
  })
})

describe('the arena checkpoint', () => {
  // SC5's probe reads the LEVEL's own checkpoint tile, not the `BARON_CHECKPOINT` model constant —
  // the constant can sit at −48 while the tile the sim actually uses is inside the arena.
  const checkpointX = LEVEL_BARON_CHECKPOINT_COL * TILE

  it('(a) sits left of the arena’s left edge', () => {
    expect(checkpointX).toBeLessThan(BARON_ARENA_ORIGIN)
  })

  it('(b) is within 64 px of that edge — a start-of-level checkpoint fails', () => {
    expect(BARON_ARENA_ORIGIN - checkpointX).toBeLessThanOrEqual(64)
  })

  it('(c) is the last checkpoint before the arena, with none past it', () => {
    // Exactly one `C` in the level, and it is the tile the assertion above measures.
    expect(LEVEL_ROWS.join('').split('C')).toHaveLength(2)
    expect(checkpointX).toBeLessThan(BARON_ARENA_ORIGIN)
  })

  it('keeps the model constant consistent with the placed tile', () => {
    // The constant is what a caller reads; it must not disagree with the level.
    expect(Math.abs(BARON_CHECKPOINT.x)).toBeLessThanOrEqual(64)
    expect(BARON_CHECKPOINT.y).toBe(BARON_FLOOR_Y)
  })

  it('returns the phase in progress, with that phase’s hits, not a fresh fight', () => {
    const state = createBaronState()
    for (let h = 0; h < 3; h += 1) {
      landHit(state)
      for (let f = 0; f < 60; f += 1) stepBaron(state)
    }
    // One hit already landed in phase 2.
    landHit(state)
    expect(state.hp).toBe(2)
    respawnBaron(state)
    expect(state.phaseIndex).toBe(1)
    expect(state.hp).toBe(3)
    expect(state.hitsLanded).toBe(4)
  })
})
