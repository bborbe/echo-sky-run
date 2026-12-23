import { describe, expect, it } from 'vitest'
import { parseLevel } from '../physics/tilemap.ts'
import { createSim, respawnPlayer, stepSim, type SimInput } from '../game/sim.ts'
import {
  BARON_FLOOR_Y,
  BARON_PHASES,
  applyBaronHit,
  baronWeakPoint,
  createBaronState,
  stepBaron,
} from './baron.ts'
import { createBossField } from './field.ts'
import { earlyEnds, endsEarly } from './goal-sweep.ts'
import { OLD_BARON_ROWS } from './baron-room.ts'

/** A hit that satisfies the current phase's Echo use — the only kind the Baron accepts. */
function landHit(state: ReturnType<typeof createBaronState>): boolean {
  // Once the fight is won the index runs past the table; the last phase's use is the honest source,
  // so a tenth hit is refused by `baronDefeated` rather than by a missing phase.
  const phase = BARON_PHASES[Math.min(state.phaseIndex, BARON_PHASES.length - 1)]
  return applyBaronHit(state, phase.echoUse)
}

const STILL: SimInput = {
  left: false,
  right: false,
  jump: false,
  jumpPressed: false,
  sprint: false,
  echoPressed: false,
}

/**
 * A flat room whose floor is at `BARON_FLOOR_Y`: twelve empty rows, a spawn row, then the floor, so
 * the standing player's box sits exactly where phase 1's shockwave lands.
 */
function bossRoom(): ReturnType<typeof parseLevel> {
  const rows: string[] = []
  for (let i = 0; i < 11; i += 1) rows.push('............')
  // The spawn sits INSIDE the arena band (which starts at world x=76), so a standing player is in
  // the phase-1 floor band; a spawn left of it would test nothing.
  rows.push('........S...F')
  rows.push('############')
  return parseLevel(rows)
}

describe('a level carrying the Clockwork Baron', () => {
  it('carries the boss into the step through the rules', () => {
    const field = createBossField()
    const sim = createSim(bossRoom(), undefined, { boss: field })
    expect(sim.boss).toBe(field)
    // A level with no boss rule pays nothing and stays null.
    expect(createSim(bossRoom()).boss).toBeNull()
  })

  it('hurts a player standing in phase 1’s shockwave, through the real damage path', () => {
    const field = createBossField()
    const sim = createSim(bossRoom(), undefined, { boss: field })
    expect(field.state.damageTaken).toBe(0)
    for (let f = 0; f < 60; f += 1) stepSim(sim, STILL)
    expect(field.state.damageTaken).toBeGreaterThan(0)
  })

  it('lets the telegraph window pass without damage', () => {
    const field = createBossField()
    const sim = createSim(bossRoom(), undefined, { boss: field })
    // The shockwave winds up for 30 f; nothing may land inside that window.
    for (let f = 0; f < 30; f += 1) stepSim(sim, STILL)
    expect(field.state.damageTaken).toBe(0)
  })

  it('reports a fight that advances with the step, so a stubbed reader cannot pass', () => {
    const field = createBossField()
    const sim = createSim(bossRoom(), undefined, { boss: field })
    const first = field.status()
    expect(first.phase).toBe(0)
    expect(first.intro).toBe(false)
    for (let f = 0; f < 5; f += 1) stepSim(sim, STILL)
    const second = field.status()
    expect(second.frames).toBe(first.frames + 5)
    // The telegraph is a real reading of the running machine, not a constant.
    const telegraphs = new Set<string | null>()
    for (let f = 0; f < 200; f += 1) {
      stepSim(sim, STILL)
      telegraphs.add(field.status().telegraph)
    }
    expect(telegraphs.size).toBeGreaterThan(1)
  })

  it('restores the phase in progress when the player dies, not the whole fight', () => {
    const field = createBossField()
    const sim = createSim(bossRoom(), undefined, { boss: field })
    // Leave phase 1, then take a hit in phase 2 so the phase has something to restore.
    for (let h = 0; h < 3; h += 1) {
      landHit(field.state)
      for (let f = 0; f < 60; f += 1) stepBaron(field.state)
    }
    landHit(field.state)
    expect(field.state.phaseIndex).toBe(1)
    expect(field.state.hp).toBe(BARON_PHASES[1].hp - 1)
    respawnPlayer(sim)
    expect(field.state.phaseIndex).toBe(1)
    expect(field.state.hp).toBe(BARON_PHASES[1].hp)
    expect(BARON_FLOOR_Y).toBe(192)
  })
})

describe('the level ends only after the last hit', () => {
  it('no run for the goal ends 1-B, by running, by one jump at any time, or over Echoes', () => {
    expect(createBossField().sealsGoal).toBe(true)
    expect(earlyEnds('1-B', OLD_BARON_ROWS, true, () => ({ boss: createBossField() }))).toEqual({ tries: 722, ends: 0 })
  })

  it('positive control: without the seal the same runs do end it, one jump past the Baron among them', () => {
    const rules = () => ({ boss: createBossField() })
    expect(endsEarly('1-B', OLD_BARON_ROWS, false, { jumpAt: 22, hold: 45, sprint: false, echoAt: null }, rules)).toBe(true)
    expect(earlyEnds('1-B', OLD_BARON_ROWS, false, rules).ends).toBeGreaterThan(100)
  })
})

describe('striking the Baron through the level hook', () => {
  // The Baron only answers an Echo use, so the probe carries a live one.
  const ECHO = [{ x: 0, y: 0, w: 24, h: 4 }]

  it('accepts a fall onto the weak point and refuses a walk-through', () => {
    const field = createBossField()
    const box = { x: 0, y: 0, w: 0, h: 0 }
    expect(baronWeakPoint(field.state, box)).toBe('echo-jump')
    // Standing in the gear's box is not a hit: the Baron is hurt by a stomp.
    expect(field.strike(box.x, box.y, box.w, box.h, false, ECHO, [])).toBe(false)
    expect(field.state.hp).toBe(3)
    // Falling onto it is.
    expect(field.strike(box.x, box.y, box.w, box.h, true, ECHO, [])).toBe(true)
    expect(field.state.hp).toBe(2)
    // And the 1 s window refuses the next one, however it arrives.
    expect(field.strike(box.x, box.y, box.w, box.h, true, ECHO, [])).toBe(false)
  })
})
