// The Stormwright: World 4's boss, from the game description § 4 ("Boss: The Stormwright (World 4)").
//
// Three phases, two hits each, every attack telegraphed for at least 18 frames, and every attack
// spawns the world's own force its table row names — wind, water, a conveyor or a saw blade. The
// attack table is the single source the state machine reads: an attack that is not an entry in
// `STORMWRIGHT_ATTACKS` cannot fire. Pure data and pure helpers — no DOM, no clock, no randomness —
// so the same frame number always yields the same attack and the same hazard, which is what the
// headless tests rest on.

import type { BoxOut } from '../game/props.ts'

/** Hits to clear one phase. Three phases, so six in total. */
export const STORMWRIGHT_HP_PER_PHASE = 2
/** Six hits: two per phase. */
export const STORMWRIGHT_HITS_TOTAL = STORMWRIGHT_HP_PER_PHASE * 3
/** 1 s of invulnerability after every hit, counted per hit, so it holds across a phase change too. */
export const STORMWRIGHT_INVULN_F = 60
/** No attack may wind up in fewer frames than this: the floor a telegraph has to be readable. */
export const STORMWRIGHT_TELEGRAPH_MIN_F = 18

export type StormwrightPhaseId = 'phase-1' | 'phase-2' | 'phase-3'

export type StormwrightAttackId = 'gale-sweep' | 'sluice-surge' | 'belt-drag' | 'saw-row'

/** The force an attack spawns — the world 4 force vocabulary. */
export type StormwrightForce = 'wind' | 'water' | 'conveyor' | 'saw-blade'

export interface StormwrightAttack {
  readonly id: StormwrightAttackId
  readonly phases: readonly StormwrightPhaseId[]
  /** The force the attack spawns, as the spec's attack table names it. */
  readonly force: StormwrightForce
  /** Frames of readable warning before the attack can hurt. Never below `STORMWRIGHT_TELEGRAPH_MIN_F`. */
  readonly windupFrames: number
  /** Frames the attack is live and can hurt. */
  readonly activeFrames: number
  /** Frames it cannot hurt again before the next attack may start. */
  readonly recoveryFrames: number
}

/**
 * Every attack the Stormwright can fire, and nothing else. The state machine indexes this table, so
 * a `StormwrightAttackId` with no entry here is unreachable by construction. Mirrored in
 * `spec/world-4-boss.md`, which `stormwright.test.ts` parses and asserts against this table.
 */
export const STORMWRIGHT_ATTACKS: readonly StormwrightAttack[] = [
  { id: 'gale-sweep', phases: ['phase-1', 'phase-3'], force: 'wind', windupFrames: 24, activeFrames: 24, recoveryFrames: 132 },
  { id: 'sluice-surge', phases: ['phase-1', 'phase-2'], force: 'water', windupFrames: 30, activeFrames: 24, recoveryFrames: 126 },
  { id: 'belt-drag', phases: ['phase-2', 'phase-3'], force: 'conveyor', windupFrames: 36, activeFrames: 24, recoveryFrames: 120 },
  { id: 'saw-row', phases: ['phase-3'], force: 'saw-blade', windupFrames: 18, activeFrames: 18, recoveryFrames: 54 },
]

export interface StormwrightPhase {
  readonly id: StormwrightPhaseId
  /** The attacks this phase fires, in cycle order. Each must be a `STORMWRIGHT_ATTACKS` entry. */
  readonly attacks: readonly StormwrightAttackId[]
  readonly hp: number
}

/** The three phases, in order. A player meets them 1 → 2 → 3 and never skips one. */
export const STORMWRIGHT_PHASES: readonly StormwrightPhase[] = [
  { id: 'phase-1', attacks: ['gale-sweep', 'sluice-surge'], hp: STORMWRIGHT_HP_PER_PHASE },
  { id: 'phase-2', attacks: ['sluice-surge', 'belt-drag'], hp: STORMWRIGHT_HP_PER_PHASE },
  { id: 'phase-3', attacks: ['belt-drag', 'saw-row', 'gale-sweep'], hp: STORMWRIGHT_HP_PER_PHASE },
]

/** The arena, arena-local px: a 384 px deck with the centre platform and a gap at either side. */
export const STORMWRIGHT_ARENA_WIDTH = 384
export const STORMWRIGHT_FLOOR_Y = 192
/** The centre platform the player fights from: x 128..256 at the floor line. */
export const STORMWRIGHT_PLATFORM_X = 128
export const STORMWRIGHT_PLATFORM_W = 128
/** The wind's calm eye on the centre platform — the only safe spot during `gale-sweep`. */
export const STORMWRIGHT_WIND_EYE_X = 160
export const STORMWRIGHT_WIND_EYE_W = 64

/** The weak point — the vane housing above the centre platform, 32 px up. */
export const STORMWRIGHT_WEAK_POINT = { x: 176, y: 104, w: 32, h: 32 } as const

/** The attack table indexed by id, built once so the fixed step allocates no closure per lookup. */
const ATTACK_BY_ID: ReadonlyMap<StormwrightAttackId, StormwrightAttack> = new Map(
  STORMWRIGHT_ATTACKS.map((attack) => [attack.id, attack] as const),
)

/** The phase table indexed by id, built once for the same reason. */
const PHASE_BY_ID: ReadonlyMap<StormwrightPhaseId, StormwrightPhase> = new Map(
  STORMWRIGHT_PHASES.map((phase) => [phase.id, phase] as const),
)

/** The attack table entry for an id, or undefined when the id is not in the table. */
export function findStormwrightAttack(id: StormwrightAttackId): StormwrightAttack | undefined {
  return ATTACK_BY_ID.get(id)
}

/** The phase entry for an id, or undefined when the id is not a phase. */
export function findStormwrightPhase(id: StormwrightPhaseId): StormwrightPhase | undefined {
  return PHASE_BY_ID.get(id)
}

/** One fired attack, with the two frame stamps the telegraph test measures. */
export interface StormwrightAttackEvent {
  id: StormwrightAttackId
  telegraphStart: number
  hitboxActive: number
}

/** The fixed event log: a fight fires at most one attack per 180 frames, so this is never exceeded. */
export const STORMWRIGHT_EVENT_MAX = 64

export interface StormwrightState {
  phaseIndex: number
  hp: number
  invulnFrames: number
  attackIndex: number
  attackFrame: number
  telegraph: StormwrightAttackId | null
  /**
   * The fixed event log, with its telegraph window — the enumeration SC4 reads. A pool of
   * `STORMWRIGHT_EVENT_MAX` entries with `eventCount` live ones, so the fixed step allocates nothing;
   * read the live ones through `stormwrightAttackEvents`.
   */
  readonly events: StormwrightAttackEvent[]
  eventCount: number
  hitsLanded: number
  frames: number
  damageTaken: number
}

/** A fresh fight, at phase 1 with a full phase's hits. Allocates once, never in the step. */
export function createStormwrightState(): StormwrightState {
  const events: StormwrightAttackEvent[] = []
  for (let i = 0; i < STORMWRIGHT_EVENT_MAX; i += 1) {
    events.push({ id: 'gale-sweep', telegraphStart: 0, hitboxActive: -1 })
  }
  return {
    phaseIndex: 0,
    hp: STORMWRIGHT_PHASES[0].hp,
    invulnFrames: 0,
    attackIndex: 0,
    attackFrame: 0,
    telegraph: null,
    events,
    eventCount: 0,
    hitsLanded: 0,
    frames: 0,
    damageTaken: 0,
  }
}

/** Close the newest event if its hitbox never opened: a phase advance or a respawn ends the windup. */
function closeOpenEvent(state: StormwrightState): void {
  if (state.eventCount === 0) return
  const last = state.events[state.eventCount - 1]
  if (last.hitboxActive < 0) last.hitboxActive = state.frames
}

/** True once the sixth hit has landed: the fight is over and no further attack fires. */
export function stormwrightDefeated(state: StormwrightState): boolean {
  return state.phaseIndex >= STORMWRIGHT_PHASES.length
}

/** The phase the fight is in, or null once it is won. */
export function stormwrightPhase(state: StormwrightState): StormwrightPhase | null {
  return state.phaseIndex < STORMWRIGHT_PHASES.length ? STORMWRIGHT_PHASES[state.phaseIndex] : null
}

/** The attack currently cycling, or null once the fight is won. */
export function stormwrightCurrentAttack(state: StormwrightState): StormwrightAttack | null {
  const phase = stormwrightPhase(state)
  if (phase === null) return null
  return findStormwrightAttack(phase.attacks[state.attackIndex]) ?? null
}

/** Which window the current attack is in, or null between attacks or once the fight is won. */
export function stormwrightAttackWindow(state: StormwrightState): 'windup' | 'active' | 'recovery' | null {
  const attack = stormwrightCurrentAttack(state)
  if (attack === null) return null
  if (state.attackFrame === 0) return null
  if (state.attackFrame <= attack.windupFrames) return 'windup'
  if (state.attackFrame <= attack.windupFrames + attack.activeFrames) return 'active'
  return 'recovery'
}

/** Advance the attack cycle one fixed step. */
export function stepStormwright(state: StormwrightState): void {
  state.frames += 1
  if (state.invulnFrames > 0) state.invulnFrames -= 1
  const phase = stormwrightPhase(state)
  if (phase === null) {
    state.telegraph = null
    return
  }
  const attack = findStormwrightAttack(phase.attacks[state.attackIndex])
  if (attack === undefined) {
    state.telegraph = null
    return
  }
  state.attackFrame += 1
  state.telegraph = state.attackFrame <= attack.windupFrames ? attack.id : null
  if (state.attackFrame === 1 && state.eventCount < STORMWRIGHT_EVENT_MAX) {
    const event = state.events[state.eventCount]
    event.id = attack.id
    event.telegraphStart = state.frames
    event.hitboxActive = -1
    state.eventCount += 1
  }
  if (state.attackFrame === attack.windupFrames + 1) {
    const last = state.eventCount > 0 ? state.events[state.eventCount - 1] : undefined
    // Only the event this attack opened is closed: with a full pool the newest slot is an older,
    // already-closed event, and writing its hitboxActive again would corrupt its measurement.
    if (last !== undefined && last.hitboxActive < 0) last.hitboxActive = state.frames
  }
  const cycle = attack.windupFrames + attack.activeFrames + attack.recoveryFrames
  if (state.attackFrame >= cycle) {
    state.attackFrame = 0
    state.attackIndex = (state.attackIndex + 1) % phase.attacks.length
  }
}

/**
 * Land a hit on the Stormwright. Returns false while invulnerable or once the fight is won. On the
 * second hit of a phase the fight advances to the next phase with a fresh two hits.
 */
export function applyStormwrightHit(state: StormwrightState): boolean {
  if (state.invulnFrames > 0) return false
  if (stormwrightDefeated(state)) return false
  state.hp -= 1
  state.hitsLanded += 1
  state.invulnFrames = STORMWRIGHT_INVULN_F
  if (state.hp <= 0) {
    closeOpenEvent(state)
    state.phaseIndex += 1
    state.attackIndex = 0
    state.attackFrame = 0
    state.telegraph = null
    const next = stormwrightPhase(state)
    state.hp = next === null ? 0 : next.hp
  }
  return true
}

/** Restore the current phase after a death: the phase keeps its own two hits. */
export function respawnStormwright(state: StormwrightState): void {
  const phase = stormwrightPhase(state)
  if (phase === null) return
  closeOpenEvent(state)
  state.hp = phase.hp
  state.attackIndex = 0
  state.attackFrame = 0
  state.telegraph = null
  state.invulnFrames = 0
}

/** A live hazard box, in arena-local px. `kind` is the force the attack spawned. */
export interface StormwrightHazard {
  kind: StormwrightForce
  x: number
  y: number
  w: number
  h: number
}

/** Two wind bands, a water column, a belt and a saw row: four is the most any one frame holds. */
export const STORMWRIGHT_HAZARD_MAX = 4

export interface StormwrightHazardField {
  readonly hazards: StormwrightHazard[]
  count: number
}

export function createStormwrightHazardField(): StormwrightHazardField {
  const hazards: StormwrightHazard[] = []
  for (let i = 0; i < STORMWRIGHT_HAZARD_MAX; i += 1) {
    hazards.push({ kind: 'wind', x: 0, y: 0, w: 0, h: 0 })
  }
  return { hazards, count: 0 }
}

function pushHazard(
  out: StormwrightHazardField,
  kind: StormwrightForce,
  x: number,
  y: number,
  w: number,
  h: number,
): void {
  if (out.count >= STORMWRIGHT_HAZARD_MAX) return
  const slot = out.hazards[out.count]
  slot.kind = kind
  slot.x = x
  slot.y = y
  slot.w = w
  slot.h = h
  out.count += 1
}

/**
 * The hazards live on this frame, written into `out` in place. Empty while an attack is winding up
 * or recovering, so the telegraph window is genuinely safe. Returns the count.
 */
export function stormwrightHazards(state: StormwrightState, out: StormwrightHazardField): number {
  out.count = 0
  const attack = stormwrightCurrentAttack(state)
  if (attack === null) return 0
  const activeFrom = attack.windupFrames + 1
  const activeTo = attack.windupFrames + attack.activeFrames
  if (state.attackFrame < activeFrom || state.attackFrame > activeTo) return 0
  const floor = STORMWRIGHT_FLOOR_Y
  switch (attack.id) {
    case 'gale-sweep': {
      // Two wind bands push toward the nearest gap; the calm eye between them is
      // STORMWRIGHT_WIND_EYE_X..STORMWRIGHT_WIND_EYE_X + STORMWRIGHT_WIND_EYE_W (160..224).
      const bandW = STORMWRIGHT_WIND_EYE_X - STORMWRIGHT_PLATFORM_X
      pushHazard(out, 'wind', STORMWRIGHT_PLATFORM_X, floor - 64, bandW, 64)
      pushHazard(out, 'wind', STORMWRIGHT_WIND_EYE_X + STORMWRIGHT_WIND_EYE_W, floor - 64, bandW, 64)
      break
    }
    case 'sluice-surge':
      pushHazard(out, 'water', 176, floor - 48, 32, 48)
      break
    case 'belt-drag':
      pushHazard(out, 'conveyor', STORMWRIGHT_PLATFORM_X + 80, floor - 8, 48, 8)
      break
    case 'saw-row':
      // The blade row sits on the platform under the weak point (176..208), so it threatens a
      // player fighting there — the safe spot is the same clear column as the sluice's (150).
      pushHazard(out, 'saw-blade', 176, floor - 16, 32, 16)
      break
  }
  return out.count
}

/** Axis-aligned overlap, the same test the engine's collision uses. */
function overlaps(
  ax: number,
  ay: number,
  aw: number,
  ah: number,
  bx: number,
  by: number,
  bw: number,
  bh: number,
): boolean {
  return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by
}

/**
 * True when a live hazard is touching the player this frame. Counts the hit on `damageTaken`, so
 * the no-damage bar the autopilot is held to is a reading of the boss state.
 */
export function stormwrightHitsPlayer(
  state: StormwrightState,
  field: StormwrightHazardField,
  px: number,
  py: number,
  pw: number,
  ph: number,
): boolean {
  const count = stormwrightHazards(state, field)
  for (let i = 0; i < count; i += 1) {
    const h = field.hazards[i]
    if (overlaps(px, py, pw, ph, h.x, h.y, h.w, h.h)) {
      state.damageTaken += 1
      return true
    }
  }
  return false
}

/** The phase's weak point, written into `out` in place. */
export function stormwrightWeakPoint(state: StormwrightState, out: BoxOut): boolean {
  if (stormwrightDefeated(state)) return false
  out.x = STORMWRIGHT_WEAK_POINT.x
  out.y = STORMWRIGHT_WEAK_POINT.y
  out.w = STORMWRIGHT_WEAK_POINT.w
  out.h = STORMWRIGHT_WEAK_POINT.h
  return true
}

/**
 * Whether the player's fall this frame landed on the weak point. The Stormwright is hurt by a stomp,
 * never by a walk-through, so a ground-bound player is refused by construction.
 */
export function stormwrightWeakPointStruck(
  state: StormwrightState,
  px: number,
  py: number,
  pw: number,
  ph: number,
  falling: boolean,
  scratch: BoxOut,
): boolean {
  if (!falling) return false
  if (!stormwrightWeakPoint(state, scratch)) return false
  return overlaps(px, py, pw, ph, scratch.x, scratch.y, scratch.w, scratch.h)
}

/**
 * The attacks fired this fight, in order — a copy of the live entries as fresh objects, so a caller
 * cannot mutate the log the fixed step writes. Allocates on read, never in the step.
 */
export function stormwrightAttackEvents(state: StormwrightState): readonly StormwrightAttackEvent[] {
  return state.events.slice(0, state.eventCount).map((event) => ({ ...event }))
}
