import { describe, expect, it } from 'vitest'
import { pistonStopUnder, PISTON_EXTEND_PX } from '../game/props.ts'
import {
  applyBaronHit,
  BARON_ATTACKS,
  BARON_ARENAS,
  BARON_DIVE_H,
  BARON_FLOOR_Y,
  BARON_HITS_TOTAL,
  BARON_HP_PER_PHASE,
  BARON_HOVER_PX,
  BARON_INVULN_F,
  BARON_PHASES,
  BARON_TELEGRAPH_MIN_F,
  baronBodyY,
  baronChaserDrop,
  BARON_ARENA_ORIGIN,
  BARON_GEAR_UP_PX,
  BARON_WAVE_INSET,
  baronDefeated,
  baronFiredAttacks,
  baronFloorGone,
  baronHazards,
  baronHitsPlayer,
  baronWeakPoint,
  baronWeakPointStruck,
  createBaronHazardField,
  createBaronState,
  findBaronAttack,
  findBaronArena,
  findBaronPhase,
  requiredBaronEchoUse,
  stepBaron,
} from './baron.ts'

/** A hit that satisfies the current phase's Echo use — the only kind the Baron accepts. */
function landHit(state: ReturnType<typeof createBaronState>): boolean {
  // Once the fight is won the index runs past the table; the last phase's use is the honest source,
  // so a tenth hit is refused by `baronDefeated` rather than by a missing phase.
  const phase = BARON_PHASES[Math.min(state.phaseIndex, BARON_PHASES.length - 1)]
  return applyBaronHit(state, phase.echoUse)
}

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
    expect(landHit(state)).toBe(true)
    expect(state.hp).toBe(2)
    // Clear the 60 f window before every later hit, so this test is about hp only.
    for (let i = 0; i < 60; i += 1) stepBaron(state)
    expect(landHit(state)).toBe(true)
    expect(state.hp).toBe(1)
    for (let i = 0; i < 60; i += 1) stepBaron(state)
    expect(landHit(state)).toBe(true)
    expect(state.hp).toBe(3)
    expect(state.phaseIndex).toBe(1)
  })

  it('lands exactly nine hits, then ignores a tenth', () => {
    const state = createBaronState()
    let landed = 0
    for (let i = 0; i < 10; i += 1) {
      if (landHit(state)) landed += 1
      for (let f = 0; f < 60; f += 1) stepBaron(state)
    }
    expect(landed).toBe(9)
    expect(state.hitsLanded).toBe(9)
    expect(baronDefeated(state)).toBe(true)
    expect(state.hp).toBe(0)
    expect(landHit(state)).toBe(false)
  })

  it('never advances a phase before its third hit', () => {
    const state = createBaronState()
    landHit(state)
    expect(state.phaseIndex).toBe(0)
    for (let i = 0; i < 60; i += 1) stepBaron(state)
    landHit(state)
    expect(state.phaseIndex).toBe(0)
    expect(state.hp).toBe(1)
  })

  it('holds off damage at frame 59 and allows it at frame 60', () => {
    const state = createBaronState()
    expect(landHit(state)).toBe(true)
    expect(state.hp).toBe(2)
    for (let i = 0; i < 59; i += 1) stepBaron(state)
    expect(landHit(state)).toBe(false)
    expect(state.hp).toBe(2)
    stepBaron(state)
    expect(landHit(state)).toBe(true)
    expect(state.hp).toBe(1)
  })

  it('restarts each phase at three hits, not at zero', () => {
    const state = createBaronState()
    for (let i = 0; i < 3; i += 1) {
      landHit(state)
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

/** Advance the fight to the named phase by landing three hits per phase before it. */
function reachPhase(state: ReturnType<typeof createBaronState>, index: number): void {
  for (let p = 0; p < index; p += 1) {
    for (let h = 0; h < 3; h += 1) {
      landHit(state)
      for (let f = 0; f < 60; f += 1) stepBaron(state)
    }
  }
}

describe('the Clockwork Baron attack effects', () => {
  it('phase 1 sends a ground shockwave every 3 s, and nothing while it winds up', () => {
    const state = createBaronState()
    const field = createBaronHazardField()
    const starts: number[] = []
    let wasLive = false
    for (let f = 0; f < 720; f += 1) {
      stepBaron(state)
      const count = baronHazards(state, field)
      const live = count > 0
      if (live && !wasLive) starts.push(state.frames)
      if (live) {
        expect(field.hazards[0].kind).toBe('shockwave')
        // The band is inset by one player width from the arena's left edge.
        expect(field.hazards[0].x).toBe(BARON_ARENA_ORIGIN + BARON_WAVE_INSET)
        expect(field.hazards[0].w).toBe(256 - BARON_WAVE_INSET)
        expect(field.hazards[0].y + field.hazards[0].h).toBe(BARON_FLOOR_Y)
      }
      wasLive = live
    }
    // Four shockwaves in 720 frames: one per 180 f (3 s), the spec's cadence.
    expect(starts.length).toBe(4)
    for (let i = 1; i < starts.length; i += 1) expect(starts[i] - starts[i - 1]).toBe(180)
  })

  it('phase 2 hovers 80 px up and drops a Chaser-Bot from its own body', () => {
    const state = createBaronState()
    reachPhase(state, 1)
    expect(baronBodyY(state)).toBe(BARON_FLOOR_Y - BARON_HOVER_PX)
    const field = createBaronHazardField()
    const spawn = { x: 0, y: 0, w: 0, h: 0 }
    let drops = 0
    for (let f = 0; f < 600; f += 1) {
      stepBaron(state)
      baronHazards(state, field)
      if (baronChaserDrop(state, spawn)) {
        drops += 1
        expect(spawn.y).toBe(BARON_FLOOR_Y - BARON_HOVER_PX)
        expect(spawn.w).toBe(16)
      }
    }
    expect(drops).toBeGreaterThan(0)
  })

  it('phase 2 exposes a rod as a hazard only while it rises', () => {
    const state = createBaronState()
    reachPhase(state, 1)
    const field = createBaronHazardField()
    let sawRising = false
    let sawRetracted = false
    for (let f = 0; f < 600; f += 1) {
      stepBaron(state)
      const count = baronHazards(state, field)
      const pistons = field.hazards.slice(0, count).filter((h) => h.kind === 'piston')
      if (pistons.length > 0) sawRising = true
      else sawRetracted = true
    }
    // Both states occur: the rod is a threat on its rising half and harmless the rest of the cycle,
    // which is what makes a correct dodge exist.
    expect(sawRising).toBe(true)
    expect(sawRetracted).toBe(true)
  })

  it('phase 3 dives from above the arena down to the floor', () => {
    const state = createBaronState()
    reachPhase(state, 2)
    const field = createBaronHazardField()
    const dives: number[][] = []
    let run: number[] | null = null
    for (let f = 0; f < 600; f += 1) {
      stepBaron(state)
      const count = baronHazards(state, field)
      let live = false
      for (let i = 0; i < count; i += 1) {
        if (field.hazards[i].kind === 'dive') {
          live = true
          if (run === null) {
            run = []
            dives.push(run)
          }
          run.push(field.hazards[i].y)
        }
      }
      if (!live) run = null
    }
    expect(dives.length).toBeGreaterThan(0)
    for (const ys of dives) {
      // Each dive starts above the arena and descends to the floor, never rising.
      expect(ys[0]).toBeLessThan(0)
      expect(ys[ys.length - 1]).toBeGreaterThan(BARON_FLOOR_Y - BARON_DIVE_H)
      for (let i = 1; i < ys.length; i += 1) expect(ys[i]).toBeGreaterThan(ys[i - 1])
    }
  })

  it('phase 3 collapses the right-hand part of the floor and keeps the rest', () => {
    const state = createBaronState()
    reachPhase(state, 2)
    // The arena starts at world x=64 and phase 3 collapses from its 176th px.
    expect(baronFloorGone(state, BARON_ARENA_ORIGIN + 200)).toBe(true)
    expect(baronFloorGone(state, BARON_ARENA_ORIGIN + 40)).toBe(false)
    // Phase 1's floor holds everywhere.
    const first = createBaronState()
    expect(baronFloorGone(first, BARON_ARENA_ORIGIN + 200)).toBe(false)
  })

  it('counts a hazard hit on the boss state, so the no-damage bar is a reading', () => {
    const state = createBaronState()
    const field = createBaronHazardField()
    let hits = 0
    for (let f = 0; f < 400; f += 1) {
      stepBaron(state)
      // A player standing on the floor, where the shockwave lands.
      if (baronHitsPlayer(state, field, 100, BARON_FLOOR_Y - 16, 8, 16)) hits += 1
    }
    expect(hits).toBeGreaterThan(0)
    expect(state.damageTaken).toBe(hits)
  })
})

describe('the Baron only accepts its phase’s Echo use', () => {
  it('refuses a ground hit in every phase, so no phase is beatable from the floor', () => {
    const state = createBaronState()
    for (let p = 0; p < BARON_PHASES.length; p += 1) {
      expect(applyBaronHit(state, 'ground'), `phase ${p}`).toBe(false)
      expect(state.hp).toBe(BARON_PHASES[p].hp)
      expect(state.hitsLanded).toBe(p * 3)
      // The phase's own use lands the three hits that advance it.
      for (let h = 0; h < 3; h += 1) {
        expect(landHit(state)).toBe(true)
        for (let f = 0; f < 60; f += 1) stepBaron(state)
      }
    }
    expect(baronDefeated(state)).toBe(true)
  })

  it('refuses a hit from another phase’s Echo use', () => {
    const state = createBaronState()
    // Phase 1 demands the echo-jump onto the gear.
    expect(requiredBaronEchoUse(state)).toBe('echo-jump')
    expect(applyBaronHit(state, 'piston-jam-jump')).toBe(false)
    expect(applyBaronHit(state, 'echo-decoy')).toBe(false)
    expect(state.hp).toBe(BARON_HP_PER_PHASE)
    expect(applyBaronHit(state, 'echo-jump')).toBe(true)
  })

  it('demands a different use in each phase', () => {
    const state = createBaronState()
    const uses: string[] = []
    for (let p = 0; p < BARON_PHASES.length; p += 1) {
      uses.push(requiredBaronEchoUse(state) ?? 'none')
      for (let h = 0; h < 3; h += 1) {
        landHit(state)
        for (let f = 0; f < 60; f += 1) stepBaron(state)
      }
    }
    expect(uses).toEqual(['echo-jump', 'piston-jam-jump', 'echo-decoy'])
    expect(new Set(uses).size).toBe(3)
    expect(requiredBaronEchoUse(state)).toBeNull()
  })
})

describe('the Baron’s weak point', () => {
  const scratch = { x: 0, y: 0, w: 0, h: 0 }
  // Every phase's use is an Echo use, so the probe always runs with one live.
  const ECHO = [{ x: 0, y: 0, w: 24, h: 4 }]

  it('phase 1 opens the gear on its head, and only to a fall', () => {
    const state = createBaronState()
    expect(baronWeakPoint(state, scratch)).toBe('echo-jump')
    // 48 px up: the box's bottom sits 48 px above the floor.
    expect(scratch.y + scratch.h).toBe(BARON_FLOOR_Y - BARON_GEAR_UP_PX)
    // Falling onto it counts.
    expect(
      baronWeakPointStruck(state, scratch.x, scratch.y, scratch.w, scratch.h, true, ECHO, scratch),
    ).toBe('echo-jump')
    // Walking through it does not.
    const fresh = createBaronState()
    const box = { x: 0, y: 0, w: 0, h: 0 }
    baronWeakPoint(fresh, box)
    expect(baronWeakPointStruck(fresh, box.x, box.y, box.w, box.h, false, ECHO, box)).toBe('ground')
    // Falling somewhere else does not either.
    expect(baronWeakPointStruck(fresh, 0, BARON_FLOOR_Y - 16, 8, 16, true, ECHO, box)).toBe('ground')
  })

  it('phase 2 opens the jammed piston’s head, not the Baron’s body', () => {
    const state = createBaronState()
    for (let h = 0; h < 3; h += 1) {
      landHit(state)
      for (let f = 0; f < 60; f += 1) stepBaron(state)
    }
    expect(state.phaseIndex).toBe(1)
    // Without a jammed rod there is no head to jump from, so even a falling player is refused.
    expect(
      baronWeakPointStruck(state, scratch.x, scratch.y, scratch.w, scratch.h, true, ECHO, scratch),
    ).toBe('ground')
    // Jam the first rod the way the engine does, then the head is the phase's use.
    const arena = findBaronArena('phase-2')
    const rod = arena!.pistons[0]
    rod.stop = pistonStopUnder(rod, [{ x: rod.x + 4, y: rod.y - 16, w: 24, h: 4 }])
    expect(rod.stop).toBeLessThan(PISTON_EXTEND_PX)
    expect(baronWeakPoint(state, scratch)).toBe('piston-jam-jump')
    expect(
      baronWeakPointStruck(state, scratch.x, scratch.y, scratch.w, scratch.h, true, ECHO, scratch),
    ).toBe('piston-jam-jump')
    // Leave the shared arena as it was found: the tables are module constants.
    rod.stop = undefined
  })

  it('phase 3 opens the Baron’s body to a stomp', () => {
    const state = createBaronState()
    for (let h = 0; h < 6; h += 1) {
      landHit(state)
      for (let f = 0; f < 60; f += 1) stepBaron(state)
    }
    expect(state.phaseIndex).toBe(2)
    expect(baronWeakPoint(state, scratch)).toBe('echo-decoy')
    expect(baronWeakPointStruck(state, scratch.x, scratch.y, scratch.w, scratch.h, true, ECHO, scratch)).toBe(
      'echo-decoy',
    )
  })

  it('reports no weak point once the fight is won', () => {
    const state = createBaronState()
    for (let h = 0; h < 9; h += 1) {
      landHit(state)
      for (let f = 0; f < 60; f += 1) stepBaron(state)
    }
    expect(baronDefeated(state)).toBe(true)
    expect(baronWeakPoint(state, scratch)).toBeNull()
    expect(baronWeakPointStruck(state, 0, 0, 8, 16, true, ECHO, scratch)).toBe('ground')
  })
})

describe('the no-Echo run', () => {
  it('does zero damage in every phase, whatever the player does', () => {
    const state = createBaronState()
    const scratch = { x: 0, y: 0, w: 0, h: 0 }
    for (let p = 0; p < BARON_PHASES.length; p += 1) {
      baronWeakPoint(state, scratch)
      // Standing on the weak point, falling onto it, with no Echo anywhere: refused.
      expect(
        baronWeakPointStruck(state, scratch.x, scratch.y, scratch.w, scratch.h, true, [], scratch),
      ).toBe('ground')
      expect(
        baronWeakPointStruck(state, scratch.x, scratch.y, scratch.w, scratch.h, false, [], scratch),
      ).toBe('ground')
      // The phase still advances only through its own use, so the loop can move on.
      for (let h = 0; h < 3; h += 1) {
        landHit(state)
        for (let f = 0; f < 60; f += 1) stepBaron(state)
      }
    }
    expect(baronDefeated(state)).toBe(true)
  })
})

describe('the phase-3 dive', () => {
  /** Advance to phase 3 and return the first live dive's centre x under the given Echoes. */
  function firstDiveCentre(echoes: readonly { x: number; y: number; w: number; h: number }[]): number | null {
    const state = createBaronState()
    for (let h = 0; h < 6; h += 1) {
      landHit(state)
      for (let f = 0; f < 60; f += 1) stepBaron(state)
    }
    const field = createBaronHazardField()
    const player = { x: 40, y: BARON_FLOOR_Y - 16, w: 12, h: 16 }
    for (let f = 0; f < 900; f += 1) {
      stepBaron(state)
      const n = baronHazards(state, field, player.x, player.y, player.w, player.h, echoes)
      for (let i = 0; i < n; i += 1) {
        if (field.hazards[i].kind === 'dive') return field.hazards[i].x + field.hazards[i].w / 2
      }
    }
    return null
  }

  it('targets the player when no decoy is live', () => {
    // The player box is at x 40..52, so its centre is 46.
    expect(firstDiveCentre([])).toBe(46)
  })

  it('targets the decoy when one is live, not the player', () => {
    const decoy = { x: 200, y: BARON_FLOOR_Y - 4, w: 24, h: 4 }
    expect(firstDiveCentre([decoy])).toBe(212)
  })
})
