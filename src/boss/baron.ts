// The Clockwork Baron: World 1's finale, from the game description § 4 ("Boss: Clockwork Baron").
//
// Three phases, three hits each, every attack telegraphed before it lands. The phase table is the
// single source the state machine reads: an attack that is not an entry in `BARON_ATTACKS` cannot
// fire, and every entry's windup is long enough to read. The module is pure data and pure helpers —
// no DOM, no clock, no randomness — so the same frame number always yields the same arena and the
// same attack, which is what the headless tests rest on.

/** Hits to clear one phase. Three phases, so nine in total. */
export const BARON_HP_PER_PHASE = 3
/** Nine hits: three per phase. */
export const BARON_HITS_TOTAL = BARON_HP_PER_PHASE * 3
/** 1 s of invulnerability after every hit, counted per hit, so it holds across a phase change too. */
export const BARON_INVULN_F = 60
/** No attack may wind up in fewer frames than this: the floor a telegraph has to be readable. */
export const BARON_TELEGRAPH_MIN_F = 18

export type BaronPhaseId = 'phase-1' | 'phase-2' | 'phase-3'

export type BaronAttackId = 'shockwave' | 'shockwave-fast' | 'piston-drop' | 'chaser-drop' | 'dive'

export type BaronWeakPointId = 'gear-48' | 'piston-jam' | 'echo-decoy'

export type BaronEchoUseId = 'echo-jump' | 'piston-jam-jump' | 'echo-decoy'

export interface BaronAttack {
  readonly id: BaronAttackId
  readonly phase: BaronPhaseId
  /** Frames of readable warning before the attack can hurt. Never below `BARON_TELEGRAPH_MIN_F`. */
  readonly windupFrames: number
  /** Frames the attack is live and can hurt. */
  readonly activeFrames: number
  /** Frames it cannot hurt again before the next attack may start. */
  readonly recoveryFrames: number
}

/**
 * Every attack the Baron can fire, and nothing else. The state machine indexes this table, so a
 * `BaronAttackId` with no entry here is unreachable by construction.
 */
export const BARON_ATTACKS: readonly BaronAttack[] = [
  // Phase 1: a ground shockwave every 3 s (180 f). The windup is the 0.5 s the floor lights up.
  { id: 'shockwave', phase: 'phase-1', windupFrames: 30, activeFrames: 24, recoveryFrames: 126 },
  // Phase 2: the pistons drop their heads on their own 2 s cycle; a Chaser-Bot falls on the offbeat.
  { id: 'piston-drop', phase: 'phase-2', windupFrames: 24, activeFrames: 48, recoveryFrames: 48 },
  { id: 'chaser-drop', phase: 'phase-2', windupFrames: 24, activeFrames: 1, recoveryFrames: 35 },
  // Phase 3: the shockwaves double in tempo, then the Baron dives at the Echo and recovers open.
  { id: 'shockwave-fast', phase: 'phase-3', windupFrames: 18, activeFrames: 18, recoveryFrames: 54 },
  { id: 'dive', phase: 'phase-3', windupFrames: 36, activeFrames: 30, recoveryFrames: 90 },
]

export interface BaronPhase {
  readonly id: BaronPhaseId
  /** The arena's width in px. Spec § 4 fixes phase 1 at 256 px. */
  readonly arenaWidth: number
  /** The attacks this phase fires, in cycle order. Each must be a `BARON_ATTACKS` entry. */
  readonly attacks: readonly BaronAttackId[]
  readonly weakPoint: BaronWeakPointId
  readonly echoUse: BaronEchoUseId
  readonly hp: number
}

/** The three phases, in order. A player meets them 1 → 2 → 3 and never skips one. */
export const BARON_PHASES: readonly BaronPhase[] = [
  {
    id: 'phase-1',
    arenaWidth: 256,
    attacks: ['shockwave'],
    weakPoint: 'gear-48',
    echoUse: 'echo-jump',
    hp: BARON_HP_PER_PHASE,
  },
  {
    id: 'phase-2',
    arenaWidth: 256,
    attacks: ['piston-drop', 'chaser-drop'],
    weakPoint: 'piston-jam',
    echoUse: 'piston-jam-jump',
    hp: BARON_HP_PER_PHASE,
  },
  {
    id: 'phase-3',
    arenaWidth: 256,
    attacks: ['shockwave-fast', 'dive'],
    weakPoint: 'echo-decoy',
    echoUse: 'echo-decoy',
    hp: BARON_HP_PER_PHASE,
  },
]

export interface BaronPiston {
  /** The piston's left edge, in arena-local px. */
  readonly x: number
  /** The fixed phase offset of its 2 s cycle, in frames. */
  readonly phase: number
}

export interface BaronArena {
  readonly id: BaronPhaseId
  readonly width: number
  /** The floor's top edge, in arena-local px. Every phase stands on the same floor height. */
  readonly floorY: number
  /** The pistons phase 2 requires, jammed by an Echo and jumped from. Empty in phases 1 and 3. */
  readonly pistons: readonly BaronPiston[]
  /** The x the floor starts collapsing from in phase 3, or null when the floor holds. */
  readonly collapseFrom: number | null
  /** How far above the floor the Baron hovers, or null when it walks. Phase 2 fixes 80 px. */
  readonly hoverY: number | null
}

/** The Baron's body box and the arena both stand on this floor line. */
export const BARON_FLOOR_Y = 192
/** Spec § 4 phase 2: the Baron hovers 80 px above the floor. */
export const BARON_HOVER_PX = 80

/**
 * The three arenas, keyed by phase. Phase 1 is a flat 256 px floor; phase 2 adds the two pistons the
 * jam is taught and used on; phase 3 collapses the right-hand third and the Baron dives from above.
 */
export const BARON_ARENAS: readonly BaronArena[] = [
  {
    id: 'phase-1',
    width: 256,
    floorY: BARON_FLOOR_Y,
    pistons: [],
    collapseFrom: null,
    hoverY: null,
  },
  {
    id: 'phase-2',
    width: 256,
    floorY: BARON_FLOOR_Y,
    pistons: [
      { x: 64, phase: 0 },
      { x: 160, phase: 60 },
    ],
    collapseFrom: null,
    hoverY: BARON_FLOOR_Y - BARON_HOVER_PX,
  },
  {
    id: 'phase-3',
    width: 256,
    floorY: BARON_FLOOR_Y,
    pistons: [],
    collapseFrom: 176,
    hoverY: null,
  },
]

/** The attack table entry for an id, or undefined when the id is not in the table. */
export function findBaronAttack(id: BaronAttackId): BaronAttack | undefined {
  return BARON_ATTACKS.find((attack) => attack.id === id)
}

/** The phase entry for an id, or undefined when the id is not a phase. */
export function findBaronPhase(id: BaronPhaseId): BaronPhase | undefined {
  return BARON_PHASES.find((phase) => phase.id === id)
}

/** The arena for an id, or undefined when the id is not a phase. */
export function findBaronArena(id: BaronPhaseId): BaronArena | undefined {
  return BARON_ARENAS.find((arena) => arena.id === id)
}

/**
 * The boss's whole mutable state. Built once at level load and mutated in place by the fixed step —
 * the step must not allocate, so the fired-attack log is a fixed-size buffer rather than a growing
 * array, and nothing here builds a new object per frame.
 */
export interface BaronState {
  /** Index into `BARON_PHASES`. Reaches `BARON_PHASES.length` once the fight is won. */
  phaseIndex: number
  /** Hits left in the current phase. Each phase starts at `BARON_HP_PER_PHASE`. */
  hp: number
  /** Frames of invulnerability left. Set to `BARON_INVULN_F` on every hit, per hit. */
  invulnFrames: number
  /** Index into the current phase's `attacks`. */
  attackIndex: number
  /** Frames elapsed inside the current attack's full windup+active+recovery cycle. */
  attackFrame: number
  /** The attack currently winding up, or null while it is live or recovering. */
  telegraph: BaronAttackId | null
  /** Every attack this fight has fired, in order — the enumeration the SC3 test reads. */
  readonly firedLog: BaronAttackId[]
  /** How many entries of `firedLog` are live. Never exceeds `BARON_FIRED_LOG_MAX`. */
  firedCount: number
  /** Hits landed on the Baron this fight, 0..9. */
  hitsLanded: number
}

/** The log's fixed capacity: comfortably more than a nine-hit fight can fire. */
export const BARON_FIRED_LOG_MAX = 256

/** A fresh fight, at phase 1 with a full phase's hits. Allocates once, never in the step. */
export function createBaronState(): BaronState {
  return {
    phaseIndex: 0,
    hp: BARON_PHASES[0].hp,
    invulnFrames: 0,
    attackIndex: 0,
    attackFrame: 0,
    telegraph: null,
    firedLog: new Array<BaronAttackId>(BARON_FIRED_LOG_MAX).fill('shockwave'),
    firedCount: 0,
    hitsLanded: 0,
  }
}

/** True once the ninth hit has landed: the fight is over and no further attack fires. */
export function baronDefeated(state: BaronState): boolean {
  return state.phaseIndex >= BARON_PHASES.length
}

/** The phase the fight is in, or null once it is won. */
export function baronPhase(state: BaronState): BaronPhase | null {
  return state.phaseIndex < BARON_PHASES.length ? BARON_PHASES[state.phaseIndex] : null
}

/**
 * Advance the attack cycle one fixed step. The machine only ever fires an attack that is an entry in
 * `BARON_ATTACKS`, because it indexes the phase's own `attacks` list and every id there is checked
 * against the table. Nothing allocates: the log is written in place.
 */
export function stepBaron(state: BaronState): void {
  if (state.invulnFrames > 0) state.invulnFrames -= 1
  const phase = baronPhase(state)
  if (phase === null) {
    state.telegraph = null
    return
  }
  const attack = findBaronAttack(phase.attacks[state.attackIndex])
  if (attack === undefined) {
    state.telegraph = null
    return
  }
  // The telegraph is the windup: the readable window before the attack can hurt.
  state.telegraph = state.attackFrame < attack.windupFrames ? attack.id : null
  state.attackFrame += 1
  if (state.attackFrame === attack.windupFrames) {
    // The windup just ended: the attack fires. Record it, bounded by the log's capacity.
    if (state.firedCount < BARON_FIRED_LOG_MAX) {
      state.firedLog[state.firedCount] = attack.id
      state.firedCount += 1
    }
  }
  const cycle = attack.windupFrames + attack.activeFrames + attack.recoveryFrames
  if (state.attackFrame >= cycle) {
    state.attackFrame = 0
    state.attackIndex = (state.attackIndex + 1) % phase.attacks.length
  }
}

/**
 * Land a hit. Returns false while invulnerable or once the fight is won, so a caller cannot damage
 * the Baron through its 1 s window or after the ninth hit. On the third hit of a phase the fight
 * advances to the next phase with a fresh three hits — never to zero, so a phase-2 death still has
 * three hits to land in phase 2.
 */
export function applyBaronHit(state: BaronState): boolean {
  if (state.invulnFrames > 0) return false
  if (baronDefeated(state)) return false
  state.hp -= 1
  state.hitsLanded += 1
  state.invulnFrames = BARON_INVULN_F
  if (state.hp <= 0) {
    state.phaseIndex += 1
    state.attackIndex = 0
    state.attackFrame = 0
    state.telegraph = null
    const next = baronPhase(state)
    state.hp = next === null ? 0 : next.hp
  }
  return true
}

/** The attacks fired this fight, in order — a copy, so a caller cannot mutate the log. */
export function baronFiredAttacks(state: BaronState): readonly BaronAttackId[] {
  return state.firedLog.slice(0, state.firedCount)
}
