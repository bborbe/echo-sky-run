// The Ferrier: World 2's finale, from the game description § 4 ("Boss: The Ferrier (World 2)").
//
// Three phases, two hits each, every attack telegraphed before it lands. The phase table is the single
// source the state machine reads: an attack that is not an entry in `FERRIER_ATTACKS` cannot fire.
//
// The exam is world 2's property, so the fight refuses any hit the momentum Echo did not produce. The
// refusal is structural, not geometric alone: `ferrierWeakPointStruck` requires a live Echo whose
// horizontal speed is at least `FERRIER_MIN_ECHO_SPEED`, and a static Echo carries no speed at all. A
// phase therefore cannot be cleared with world 1's Echo, which is what makes the static-Echo negative
// test a failing variant rather than a review observation.
//
// Like `baron.ts` this module is pure data and pure helpers — no DOM, no clock, no randomness — so the
// same frame number always yields the same arena and the same attack.

import { PLAYER_W, RUN_MAX } from '../physics/constants.ts'
import type { BoxOut } from '../game/props.ts'

/** Hits to clear one phase. Three phases, so six in total. */
export const FERRIER_HP_PER_PHASE = 2
/** Six hits: two per phase. */
export const FERRIER_HITS_TOTAL = FERRIER_HP_PER_PHASE * 3
/** 1 s of invulnerability after every hit, counted per hit, so it holds across a phase change too. */
export const FERRIER_INVULN_F = 60
/** No attack may wind up in fewer frames than this: the floor a telegraph has to be readable. */
export const FERRIER_TELEGRAPH_MIN_F = 18
/**
 * The slowest Echo that can hurt the Ferrier: run speed. A static Echo carries no speed, so every
 * phase refuses it — the structural half of "every phase needs the momentum Echo".
 */
export const FERRIER_MIN_ECHO_SPEED = RUN_MAX

// --- Arena geometry, in arena-local px -----------------------------------------------------------
//
// Declared before the tables that read them: `FERRIER_PHASES` holds station at these coordinates, and a
// `const` used above its own declaration is a temporal-dead-zone error at module load.

/** Where the arena starts in level coordinates. The arena's own geometry is 0..width. */
export const FERRIER_ARENA_ORIGIN = 96
/** The Ferrier's body box and both decks stand on this floor line. */
export const FERRIER_FLOOR_Y = 192
/** Each deck is this wide: enough run-up for a sprint, which is what the placement needs. */
export const FERRIER_DECK_PX = 208
/** The pit's width. Wider than the measured sprint-jump reach, so no jump crosses it. */
export const FERRIER_PIT_PX = 400
export const FERRIER_PIT_FROM = FERRIER_DECK_PX
export const FERRIER_PIT_TO = FERRIER_DECK_PX + FERRIER_PIT_PX
export const FERRIER_PIT_CENTRE = (FERRIER_PIT_FROM + FERRIER_PIT_TO) / 2
export const FERRIER_ARENA_WIDTH = FERRIER_DECK_PX * 2 + FERRIER_PIT_PX
/** How far above the floor the hull's underside sits. A jump from an Echo reaches it. */
export const FERRIER_HULL_UP_PX = 120
export const FERRIER_HULL_W = 64
export const FERRIER_HULL_H = 32
/**
 * The two stations the hull works from: one each side of the pit. It moves to the OPPOSITE station
 * after every hit, so a rider who lands on the far deck and turns round finds it ahead of him rather
 * than behind — and each crossing buys exactly one hit.
 */
export const FERRIER_HULL_LEFT_X = FERRIER_PIT_FROM + 124
export const FERRIER_HULL_RIGHT_X = FERRIER_PIT_TO - 124 - FERRIER_HULL_W
/** How far before the arena's left edge (arena-local x 0) the checkpoint stands. */
export const FERRIER_CHECKPOINT_OFFSET = 48
/** The checkpoint immediately before the arena: a death returns to the fight, never the map. */
export const FERRIER_CHECKPOINT = { x: -FERRIER_CHECKPOINT_OFFSET, y: FERRIER_FLOOR_Y } as const
/** The deck edges a rider lands on, in level px. */
export const FERRIER_LEFT_DECK_EDGE = FERRIER_ARENA_ORIGIN + FERRIER_PIT_FROM
export const FERRIER_RIGHT_DECK_EDGE = FERRIER_ARENA_ORIGIN + FERRIER_PIT_TO
/** The width a rider needs to stand on: the player's own. */
export const FERRIER_LANDING_PX = PLAYER_W

export type FerrierPhaseId = 'phase-1' | 'phase-2' | 'phase-3'

export type FerrierAttackId = 'gust-sweep' | 'cargo-drop' | 'chain-haul' | 'bell-toll'

export type FerrierWeakPointId = 'under-hull' | 'hatch' | 'bell-housing'

/** The momentum use each phase demands. All three are momentum uses, never world 1's static Echo. */
export type FerrierEchoUseId = 'carry' | 'relay' | 'launch-carry'

export interface FerrierAttack {
  readonly id: FerrierAttackId
  /** The phases that fire this attack, in cycle order. */
  readonly phases: readonly FerrierPhaseId[]
  /** Frames of readable warning before the attack can hurt. Never below `FERRIER_TELEGRAPH_MIN_F`. */
  readonly windupFrames: number
  /** Frames the attack is live and can hurt. */
  readonly activeFrames: number
  /** Frames it cannot hurt again before the next attack may start. */
  readonly recoveryFrames: number
}

/**
 * Every attack the Ferrier can fire, and nothing else. The state machine indexes this table, so a
 * `FerrierAttackId` with no entry here is unreachable by construction.
 */
export const FERRIER_ATTACKS: readonly FerrierAttack[] = [
  // Phases 1 and 2: a wind wall across the pit's walking band. An Echo rider above it is clear.
  { id: 'gust-sweep', phases: ['phase-1', 'phase-2'], windupFrames: 24, activeFrames: 30, recoveryFrames: 96 },
  // Phases 1 and 3: a crate falls onto the spot the player stood on when the telegraph opened.
  { id: 'cargo-drop', phases: ['phase-1', 'phase-3'], windupFrames: 30, activeFrames: 24, recoveryFrames: 66 },
  // Phases 2 and 3: a hook drags a platform along the deck's floor toward Pip.
  { id: 'chain-haul', phases: ['phase-2', 'phase-3'], windupFrames: 36, activeFrames: 48, recoveryFrames: 66 },
  // Phase 3 only: a shockwave ring leaves the hull in both directions.
  { id: 'bell-toll', phases: ['phase-3'], windupFrames: 18, activeFrames: 30, recoveryFrames: 72 },
]

export interface FerrierPhase {
  readonly id: FerrierPhaseId
  /** The attacks this phase fires, in cycle order. Each must be a `FERRIER_ATTACKS` entry. */
  readonly attacks: readonly FerrierAttackId[]
  readonly weakPoint: FerrierWeakPointId
  readonly echoUse: FerrierEchoUseId
  readonly hp: number
  /**
   * Which station the hull opens on: `right` for the first crossing, `left` for the return. The hull
   * alternates after every hit whatever the phase, so each crossing buys exactly one hit.
   */
  readonly openingStation: 'left' | 'right'
}

/** The three phases, in order. A player meets them 1 → 2 → 3 and never skips one. */
export const FERRIER_PHASES: readonly FerrierPhase[] = [
  {
    id: 'phase-1',
    attacks: ['gust-sweep', 'cargo-drop'],
    weakPoint: 'under-hull',
    echoUse: 'carry',
    hp: FERRIER_HP_PER_PHASE,
    openingStation: 'right',
  },
  {
    id: 'phase-2',
    attacks: ['chain-haul', 'gust-sweep'],
    weakPoint: 'hatch',
    echoUse: 'relay',
    hp: FERRIER_HP_PER_PHASE,
    openingStation: 'left',
  },
  {
    id: 'phase-3',
    attacks: ['cargo-drop', 'chain-haul', 'bell-toll'],
    weakPoint: 'bell-housing',
    echoUse: 'launch-carry',
    hp: FERRIER_HP_PER_PHASE,
    openingStation: 'right',
  },
]

export interface FerrierArena {
  readonly id: FerrierPhaseId
  readonly width: number
  /** The deck's top edge, in arena-local px. Both decks stand on the same height. */
  readonly floorY: number
  /** The open-sky band: solid deck before `pitFrom`, nothing until `pitTo`, deck after it. */
  readonly pitFrom: number
  readonly pitTo: number
}

/** The arena geometry. All three phases share it; only the hull's station differs. */
export const FERRIER_ARENAS: readonly FerrierArena[] = FERRIER_PHASES.map((phase) => ({
  id: phase.id,
  width: FERRIER_ARENA_WIDTH,
  floorY: FERRIER_FLOOR_Y,
  pitFrom: FERRIER_PIT_FROM,
  pitTo: FERRIER_PIT_TO,
}))

/** The attack table entry for an id, or undefined when the id is not in the table. */
export function findFerrierAttack(id: FerrierAttackId): FerrierAttack | undefined {
  return FERRIER_ATTACKS.find((attack) => attack.id === id)
}

/** The phase entry for an id, or undefined when the id is not a phase. */
export function findFerrierPhase(id: FerrierPhaseId): FerrierPhase | undefined {
  return FERRIER_PHASES.find((phase) => phase.id === id)
}

/** The arena for an id, or undefined when the id is not a phase. */
export function findFerrierArena(id: FerrierPhaseId): FerrierArena | undefined {
  return FERRIER_ARENAS.find((arena) => arena.id === id)
}

/**
 * One attack as the fight actually played it: the frame its telegraph opened and the frame its hitbox
 * went live. The difference is the telegraph the player had to read, measured from the state machine
 * rather than copied from the table — so a table constant the code no longer honours cannot pass the
 * telegraph-floor test.
 */
export interface FerrierAttackEvent {
  id: FerrierAttackId
  telegraphStart: number
  hitboxActive: number
}

/** The log's fixed capacity: comfortably more than a six-hit fight can fire. */
export const FERRIER_EVENT_LOG_MAX = 128

/**
 * The boss's whole mutable state. Built once at level load and mutated in place by the fixed step —
 * the step must not allocate, so the event log is a fixed-size buffer and nothing here builds a new
 * object per frame.
 */
export interface FerrierState {
  /** Index into `FERRIER_PHASES`. Reaches `FERRIER_PHASES.length` once the fight is won. */
  phaseIndex: number
  /** Hits left in the current phase. Each phase starts at `FERRIER_HP_PER_PHASE`. */
  hp: number
  /** Frames of invulnerability left. Set to `FERRIER_INVULN_F` on every hit, per hit. */
  invulnFrames: number
  /** Index into the current phase's `attacks`. */
  attackIndex: number
  /** Frames elapsed inside the current attack's full windup+active+recovery cycle. */
  attackFrame: number
  /** The attack currently winding up, or null while it is live or recovering. */
  telegraph: FerrierAttackId | null
  /** Every attack this fight has played, with its measured telegraph. The SC4 test reads this. */
  readonly eventLog: FerrierAttackEvent[]
  /** How many entries of `eventLog` are live. Never exceeds `FERRIER_EVENT_LOG_MAX`. */
  eventCount: number
  /** Hits landed on the Ferrier this fight, 0..6. */
  hitsLanded: number
  /** Fixed steps the fight has run. The hull's sweep is a pure function of it. */
  frames: number
  /** Hits the player has taken this fight. Zero is the autopilot's no-damage bar. */
  damageTaken: number
}

/** A fresh fight, at phase 1 with a full phase's hits. Allocates once, never in the step. */
export function createFerrierState(): FerrierState {
  const eventLog: FerrierAttackEvent[] = []
  for (let i = 0; i < FERRIER_EVENT_LOG_MAX; i += 1) {
    eventLog.push({ id: 'gust-sweep', telegraphStart: 0, hitboxActive: 0 })
  }
  return {
    phaseIndex: 0,
    hp: FERRIER_PHASES[0].hp,
    invulnFrames: 0,
    attackIndex: 0,
    attackFrame: 0,
    telegraph: null,
    eventLog,
    eventCount: 0,
    hitsLanded: 0,
    frames: 0,
    damageTaken: 0,
  }
}

/** True once the sixth hit has landed: the fight is over and no further attack fires. */
export function ferrierDefeated(state: FerrierState): boolean {
  return state.phaseIndex >= FERRIER_PHASES.length
}

/** The phase the fight is in, or null once it is won. */
export function ferrierPhase(state: FerrierState): FerrierPhase | null {
  return state.phaseIndex < FERRIER_PHASES.length ? FERRIER_PHASES[state.phaseIndex] : null
}

/**
 * Advance the attack cycle one fixed step. The machine only ever fires an attack that is an entry in
 * `FERRIER_ATTACKS`, because it indexes the phase's own `attacks` list and every id there is checked
 * against the table. Nothing allocates: the log is written in place.
 */
export function stepFerrier(state: FerrierState): void {
  state.frames += 1
  if (state.invulnFrames > 0) state.invulnFrames -= 1
  const phase = ferrierPhase(state)
  if (phase === null) {
    state.telegraph = null
    return
  }
  const attack = findFerrierAttack(phase.attacks[state.attackIndex])
  if (attack === undefined) {
    state.telegraph = null
    return
  }
  // `attackFrame` counts the frames of this attack that have elapsed, so frame 1 is the first frame of
  // the windup. The telegraph is exactly the windup, and the attack first hurts on the frame after it.
  state.attackFrame += 1
  state.telegraph = state.attackFrame <= attack.windupFrames ? attack.id : null
  if (state.attackFrame === 1 && state.eventCount < FERRIER_EVENT_LOG_MAX) {
    // The windup just opened: start this attack's record. Its hitbox frame is filled in below, on the
    // frame the hazards go live — both readings come from the code the player is actually hit by.
    const slot = state.eventLog[state.eventCount]
    slot.id = attack.id
    slot.telegraphStart = state.frames
    slot.hitboxActive = 0
  }
  if (state.attackFrame === attack.windupFrames + 1 && state.eventCount < FERRIER_EVENT_LOG_MAX) {
    // The windup just ended: the hitbox goes live. Close the record with the frame it happened on.
    state.eventLog[state.eventCount].hitboxActive = state.frames
    state.eventCount += 1
  }
  const cycle = attack.windupFrames + attack.activeFrames + attack.recoveryFrames
  if (state.attackFrame >= cycle) {
    state.attackFrame = 0
    state.attackIndex = (state.attackIndex + 1) % phase.attacks.length
  }
}

/** The attacks this fight has played, with their measured telegraphs. A copy the caller cannot mutate. */
export function ferrierAttackEvents(state: FerrierState): readonly FerrierAttackEvent[] {
  const out: FerrierAttackEvent[] = []
  for (let i = 0; i < state.eventCount; i += 1) out.push(state.eventLog[i])
  return out
}

/**
 * What landed the hit. The three momentum uses are the only ones the Ferrier can be hurt by; `ground`
 * is every other attack — a stomp from the deck, a shell, a bot's contact — and the fight refuses it.
 */
export type FerrierHitSource = FerrierEchoUseId | 'ground'

/**
 * Land a hit, but only one the phase's own momentum use produced. Returns false while invulnerable,
 * once the fight is won, and for any attack that is not the phase's required use — so a phase cannot
 * be beaten from the ground. On the second hit of a phase the fight advances with a fresh pair of hits.
 */
export function applyFerrierHit(state: FerrierState, source: FerrierHitSource): boolean {
  if (state.invulnFrames > 0) return false
  if (ferrierDefeated(state)) return false
  const phase = ferrierPhase(state)
  if (phase === null || source !== phase.echoUse) return false
  state.hp -= 1
  state.hitsLanded += 1
  state.invulnFrames = FERRIER_INVULN_F
  if (state.hp <= 0) {
    state.phaseIndex += 1
    state.attackIndex = 0
    state.attackFrame = 0
    state.telegraph = null
    const next = ferrierPhase(state)
    state.hp = next === null ? 0 : next.hp
  }
  return true
}

/** The momentum use the current phase demands, or null once the fight is won. */
export function requiredFerrierEchoUse(state: FerrierState): FerrierEchoUseId | null {
  return ferrierPhase(state)?.echoUse ?? null
}

/**
 * Where the hull's left edge is this frame, arena-local. It works from two stations and moves to the
 * opposite one after every hit: the rider who lands on the far deck and turns round finds it ahead of
 * him rather than behind, so each crossing buys exactly one hit.
 */
export function ferrierHullX(state: FerrierState): number {
  const phase = ferrierPhase(state)
  if (phase === null) return FERRIER_HULL_RIGHT_X
  const opensRight = phase.openingStation === 'right'
  const even = state.hitsLanded % 2 === 0
  return opensRight === even ? FERRIER_HULL_RIGHT_X : FERRIER_HULL_LEFT_X
}

/** The hull's top edge this frame, arena-local. Constant: the hull holds one height. */
export function ferrierHullY(): number {
  return FERRIER_FLOOR_Y - FERRIER_HULL_UP_PX - FERRIER_HULL_H
}

export type FerrierHazardKind = 'gust' | 'crate' | 'chain' | 'bell'

/** A live hazard box, in arena-local px. Filled in place by `ferrierHazards`. */
export interface FerrierHazard {
  kind: FerrierHazardKind
  x: number
  y: number
  w: number
  h: number
}

/** A gust wall is the pit's whole walking band, tall enough that a deck-bound player cannot step over. */
export const FERRIER_GUST_H = 48
/** A crate's body. It falls from above onto the spot Pip stood on when the telegraph opened. */
export const FERRIER_CRATE_W = 32
export const FERRIER_CRATE_H = 32
/** A hauled platform: 48 px wide, one tile tall, sweeping the deck's floor band. */
export const FERRIER_CHAIN_W = 48
export const FERRIER_CHAIN_H = 16
/** The bell's ring: a 16 px tall band leaving the hull in both directions. */
export const FERRIER_BELL_H = 16
/** Four hazards plus a crate plus both bell arms: eight is more than any one frame can hold. */
export const FERRIER_HAZARD_MAX = 8

/** A fixed-capacity hazard buffer, built once at level load. The step never allocates. */
export interface FerrierHazardField {
  readonly hazards: FerrierHazard[]
  count: number
  readonly scratch: BoxOut
}

export function createFerrierHazardField(): FerrierHazardField {
  const hazards: FerrierHazard[] = []
  for (let i = 0; i < FERRIER_HAZARD_MAX; i += 1) {
    hazards.push({ kind: 'gust', x: 0, y: 0, w: 0, h: 0 })
  }
  return { hazards, count: 0, scratch: { x: 0, y: 0, w: 0, h: 0 } }
}

function pushHazard(
  out: FerrierHazardField,
  kind: FerrierHazardKind,
  x: number,
  y: number,
  w: number,
  h: number,
): void {
  if (out.count >= FERRIER_HAZARD_MAX) return
  const slot = out.hazards[out.count]
  slot.kind = kind
  slot.x = x
  slot.y = y
  slot.w = w
  slot.h = h
  out.count += 1
}

/**
 * The hazards live on this frame, written into `out` in place. The list is empty while an attack is
 * winding up or recovering, so the telegraph window is genuinely safe. Returns the count.
 *
 * `crateTargetX` is the spot the crate was aimed at — the player's x on the frame the windup opened,
 * which is why moving away is the answer. It is level px, not arena-local.
 */
export function ferrierHazards(
  state: FerrierState,
  out: FerrierHazardField,
  crateTargetX = 0,
): number {
  out.count = 0
  const phase = ferrierPhase(state)
  if (phase === null) return 0
  const arena = findFerrierArena(phase.id)
  if (arena === undefined) return 0
  const attack = findFerrierAttack(phase.attacks[state.attackIndex])
  if (attack === undefined) return 0
  const activeFrom = attack.windupFrames + 1
  const activeTo = attack.windupFrames + attack.activeFrames
  if (state.attackFrame < activeFrom || state.attackFrame > activeTo) return 0
  const progress = (state.attackFrame - activeFrom) / Math.max(1, attack.activeFrames - 1)
  const hullX = FERRIER_ARENA_ORIGIN + ferrierHullX(state)
  switch (attack.id) {
    case 'gust-sweep':
      // The pit's walking band: a deck-bound player crossing it is caught, an Echo rider above is not.
      pushHazard(
        out,
        'gust',
        FERRIER_ARENA_ORIGIN + arena.pitFrom,
        arena.floorY - FERRIER_GUST_H,
        arena.pitTo - arena.pitFrom,
        FERRIER_GUST_H,
      )
      break
    case 'cargo-drop': {
      // The crate falls from above onto the spot the player occupied when the windup opened.
      const x = crateTargetX - FERRIER_CRATE_W / 2
      const y = -FERRIER_CRATE_H + progress * (arena.floorY + FERRIER_CRATE_H)
      pushHazard(out, 'crate', x, y, FERRIER_CRATE_W, FERRIER_CRATE_H)
      break
    }
    case 'chain-haul': {
      // The hauled platform sweeps the deck's floor band from the far deck toward the near one.
      const x = FERRIER_ARENA_ORIGIN + arena.pitTo - progress * (arena.pitTo - arena.pitFrom)
      pushHazard(out, 'chain', x, arena.floorY - FERRIER_CHAIN_H, FERRIER_CHAIN_W, FERRIER_CHAIN_H)
      break
    }
    case 'bell-toll': {
      // The ring leaves the hull in both directions along the hull's own line.
      const arm = progress * (arena.width / 2)
      const y = ferrierHullY() + FERRIER_HULL_H - FERRIER_BELL_H
      pushHazard(out, 'bell', hullX - arm, y, arm, FERRIER_BELL_H)
      pushHazard(out, 'bell', hullX + FERRIER_HULL_W, y, arm, FERRIER_BELL_H)
      break
    }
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
 * True when a hazard is touching the player this frame. Counts the hit on `damageTaken`, so the
 * no-damage bar the autopilot is held to is a reading of the boss state rather than a test-local
 * variable.
 */
export function ferrierHitsPlayer(
  state: FerrierState,
  field: FerrierHazardField,
  px: number,
  py: number,
  pw: number,
  ph: number,
  crateTargetX = px,
): boolean {
  const count = ferrierHazards(state, field, crateTargetX)
  for (let i = 0; i < count; i += 1) {
    const h = field.hazards[i]
    if (overlaps(px, py, pw, ph, h.x, h.y, h.w, h.h)) {
      state.damageTaken += 1
      return true
    }
  }
  return false
}

/** True once the player is over the open-sky band: the pit that only a moving Echo crosses. */
export function ferrierOverPit(x: number): boolean {
  return x >= FERRIER_ARENA_ORIGIN + FERRIER_PIT_FROM && x <= FERRIER_ARENA_ORIGIN + FERRIER_PIT_TO
}

/**
 * The phase's weak point, written into `out` in place: the hull's own box, so the target is the thing
 * the player can see. Returns the momentum use the box belongs to, or null once the fight is won.
 */
export function ferrierWeakPoint(state: FerrierState, out: BoxOut): FerrierEchoUseId | null {
  const phase = ferrierPhase(state)
  if (phase === null) return null
  out.x = FERRIER_ARENA_ORIGIN + ferrierHullX(state)
  out.y = ferrierHullY()
  out.w = FERRIER_HULL_W
  out.h = FERRIER_HULL_H
  return phase.echoUse
}

/** An Echo as the boss reads it: a box plus the horizontal speed a momentum Echo carries. */
export interface FerrierEchoBox {
  readonly x: number
  readonly y: number
  readonly w: number
  readonly h: number
  readonly vx?: number
}

/** True when at least one live Echo is moving at run speed or faster — the momentum requirement. */
export function ferrierHasMovingEcho(echoes: readonly FerrierEchoBox[]): boolean {
  for (const echo of echoes) {
    if (Math.abs(echo.vx ?? 0) >= FERRIER_MIN_ECHO_SPEED) return true
  }
  return false
}

/**
 * Whether the player's fall this frame landed on the phase's weak point, and therefore whether the
 * Ferrier can be hurt. `falling` is the caller's own read of the player's vertical speed: the Ferrier
 * is hurt by a stomp, never by a walk-through.
 *
 * Three refusals, in order: a player who is not falling; no Echo moving at run speed or faster (the
 * momentum gate, which a static Echo fails by construction); and a box that does not overlap. Zero
 * allocation — `scratch` is the caller's box, filled in place.
 */
export function ferrierWeakPointStruck(
  state: FerrierState,
  px: number,
  py: number,
  pw: number,
  ph: number,
  falling: boolean,
  echoes: readonly FerrierEchoBox[],
  scratch: BoxOut,
): FerrierHitSource {
  if (!falling) return 'ground'
  const phase = ferrierPhase(state)
  if (phase === null) return 'ground'
  // Every phase's use is a momentum use, so no moving Echo means no way to hurt the Ferrier at all.
  // That is what makes the static-Echo run a structural zero rather than a tuned one.
  if (!ferrierHasMovingEcho(echoes)) return 'ground'
  const use = ferrierWeakPoint(state, scratch)
  if (use === null) return 'ground'
  if (!overlaps(px, py, pw, ph, scratch.x, scratch.y, scratch.w, scratch.h)) return 'ground'
  return use
}

/**
 * Restore the current phase after a death. The phase keeps its own pair of hits — a death in phase 2
 * returns two hits to land in phase 2, never a restart of the whole fight.
 */
export function respawnFerrier(state: FerrierState): void {
  const phase = ferrierPhase(state)
  if (phase === null) return
  state.hp = phase.hp
  state.attackIndex = 0
  state.attackFrame = 0
  state.telegraph = null
  state.invulnFrames = 0
}
