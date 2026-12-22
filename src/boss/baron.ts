// The Clockwork Baron: World 1's finale, from the game description § 4 ("Boss: Clockwork Baron").
//
// Three phases, three hits each, every attack telegraphed before it lands. The phase table is the
// single source the state machine reads: an attack that is not an entry in `BARON_ATTACKS` cannot
// fire, and every entry's windup is long enough to read. The module is pure data and pure helpers —
// no DOM, no clock, no randomness — so the same frame number always yields the same arena and the
// same attack, which is what the headless tests rest on.

import { PLAYER_W } from '../physics/constants.ts'
import {
  createPiston,
  PISTON_EXTEND_PX,
  PISTON_H,
  pistonBox,
  pistonCrushing,
  pistonDrawn,
  type BoxOut,
  type Prop,
} from '../game/props.ts'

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

export interface BaronArena {
  readonly id: BaronPhaseId
  readonly width: number
  /** The floor's top edge, in arena-local px. Every phase stands on the same floor height. */
  readonly floorY: number
  /**
   * The pistons phase 2 requires, jammed by an Echo and jumped from. Real `Prop`s built by
   * `createPiston`, so the boss reads the same stroke the rest of the engine does — a boss-local
   * copy of the 2 s cycle would be a second implementation of the piston.
   */
  readonly pistons: readonly Prop[]
  /** The x the floor starts collapsing from in phase 3, or null when the floor holds. */
  readonly collapseFrom: number | null
  /** How far above the floor the Baron hovers, or null when it walks. Phase 2 fixes 80 px. */
  readonly hoverY: number | null
}

/**
 * Where the arena starts in level coordinates. The arena's geometry is arena-local (0..width); this
 * is the one place it is translated into the level's world, so the checkpoint can sit left of the
 * arena's left edge — SC5's literal wording — and phase 1's floor band cannot reach it.
 */
export const BARON_ARENA_ORIGIN = 64

/**
 * How far the floor band is inset from the arena's left edge: one player width, so a player standing
 * at the arena's mouth is never clipped by it. The band is what the phase is fought against; the
 * entrance is not part of that fight.
 */
export const BARON_WAVE_INSET = PLAYER_W

/** The Baron's body box and the arena both stand on this floor line. */
export const BARON_FLOOR_Y = 192
/** Spec § 4 phase 2: the Baron hovers 80 px above the floor. */
export const BARON_HOVER_PX = 80
/** How far before the arena's left edge (arena-local x 0) the checkpoint stands. */
export const BARON_CHECKPOINT_OFFSET = 48
/**
 * The checkpoint immediately before the arena. Dying inside the arena returns here with the current
 * phase's hits restored, so the fight is never restarted from phase 1.
 */
export const BARON_CHECKPOINT = { x: -BARON_CHECKPOINT_OFFSET, y: BARON_FLOOR_Y } as const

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
    // Half a cycle apart, so one rod is always on its way down while the other rises: the player
    // reads the rhythm from the checkpoint lane before committing to a column.
    pistons: [
      createPiston(80, BARON_FLOOR_Y - PISTON_H, 0),
      createPiston(160, BARON_FLOOR_Y - PISTON_H, 60),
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
  /** Fixed steps the fight has run. The pistons' stroke is a pure function of it. */
  frames: number
  /** Hits the player has taken this fight. Zero is the autopilot's no-damage bar. */
  damageTaken: number
  /**
   * True once the phase-2 piston-jam intro has been shown. Set when the stage ends and never cleared,
   * so a death in phase 2 returns straight to phase 2 instead of replaying the teach.
   */
  introDone: boolean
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
    frames: 0,
    damageTaken: 0,
    introDone: false,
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
  state.frames += 1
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
  // `attackFrame` counts the frames of this attack that have elapsed, so frame 1 is the first frame
  // of the windup. The telegraph is exactly the windup, and the attack first hurts on the frame after
  // it — so a windup of 30 shows for 30 frames and lands on the 31st.
  state.attackFrame += 1
  state.telegraph = state.attackFrame <= attack.windupFrames ? attack.id : null
  if (state.attackFrame === attack.windupFrames + 1) {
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
 * What landed the hit. The three Echo uses are the only ones the Baron can be hurt by; `ground` is
 * every other attack — a stomp from the floor, a shell, a bot's contact — and the fight refuses it.
 * That refusal is what makes each phase an exam rather than a damage race.
 */
export type BaronHitSource = BaronEchoUseId | 'ground'

/**
 * Land a hit, but only one the phase's own Echo use produced. Returns false while invulnerable, once
 * the fight is won, and for any attack that is not the phase's required Echo use — so a phase cannot
 * be beaten from the ground. On the third hit of a phase the fight advances to the next phase with a
 * fresh three hits, never to zero, so a phase-2 death still has three hits to land in phase 2.
 */
export function applyBaronHit(state: BaronState, source: BaronHitSource): boolean {
  if (state.invulnFrames > 0) return false
  if (baronDefeated(state)) return false
  const phase = baronPhase(state)
  if (phase === null || source !== phase.echoUse) return false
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

/** The Echo use the current phase demands, or null once the fight is won. */
export function requiredBaronEchoUse(state: BaronState): BaronEchoUseId | null {
  return baronPhase(state)?.echoUse ?? null
}

/** The attacks fired this fight, in order — a copy, so a caller cannot mutate the log. */
export function baronFiredAttacks(state: BaronState): readonly BaronAttackId[] {
  return state.firedLog.slice(0, state.firedCount)
}

export type BaronHazardKind = 'shockwave' | 'dive' | 'piston'

/** A live hazard box, in arena-local px. Filled in place by `baronHazards`. */
export interface BaronHazard {
  kind: BaronHazardKind
  x: number
  y: number
  w: number
  h: number
}

/** A shockwave is a floor-hugging band, tall enough that a walking player cannot step over it. */
export const BARON_SHOCKWAVE_H = 16
/** The dive's body box. It falls from above the arena to the floor across its active frames. */
export const BARON_DIVE_W = 32
export const BARON_DIVE_H = 32
/** Two pistons plus a shockwave plus the dive: eight is more than any one frame can hold. */
export const BARON_HAZARD_MAX = 8

/** A fixed-capacity hazard buffer, built once at level load. The step never allocates. */
export interface BaronHazardField {
  readonly hazards: BaronHazard[]
  count: number
  readonly scratch: BoxOut
}

export function createBaronHazardField(): BaronHazardField {
  const hazards: BaronHazard[] = []
  for (let i = 0; i < BARON_HAZARD_MAX; i += 1) {
    hazards.push({ kind: 'shockwave', x: 0, y: 0, w: 0, h: 0 })
  }
  return { hazards, count: 0, scratch: { x: 0, y: 0, w: 0, h: 0 } }
}

function pushHazard(
  out: BaronHazardField,
  kind: BaronHazardKind,
  x: number,
  y: number,
  w: number,
  h: number,
): void {
  if (out.count >= BARON_HAZARD_MAX) return
  const slot = out.hazards[out.count]
  slot.kind = kind
  slot.x = x
  slot.y = y
  slot.w = w
  slot.h = h
  out.count += 1
}

/** Where the Baron's body is this frame: the phase-2 hover line, or the floor for a walker. */
export function baronBodyY(state: BaronState): number {
  const phase = baronPhase(state)
  if (phase === null) return BARON_FLOOR_Y
  const arena = findBaronArena(phase.id)
  return arena?.hoverY ?? arena?.floorY ?? BARON_FLOOR_Y
}

/**
 * The Baron's body box for a phase index, in level coordinates — what the renderer paints. Derived
 * from the arena table alone, so the drawn body and the weak-point box read the same geometry.
 */
export function baronBodyBox(phaseIndex: number): { x: number; y: number; w: number; h: number } | null {
  const phase = BARON_PHASES[phaseIndex]
  if (phase === undefined) return null
  const arena = findBaronArena(phase.id)
  if (arena === undefined) return null
  return {
    x: BARON_ARENA_ORIGIN + arena.width / 2 - BARON_DIVE_W / 2,
    y: (arena.hoverY ?? arena.floorY) - BARON_DIVE_H,
    w: BARON_DIVE_W,
    h: BARON_DIVE_H,
  }
}

/** Which window the current attack is in — the renderer picks the recovery pose from it. */
export function baronAttackWindow(state: BaronState): 'windup' | 'active' | 'recovery' | null {
  const phase = baronPhase(state)
  if (phase === null) return null
  const attack = findBaronAttack(phase.attacks[state.attackIndex])
  if (attack === undefined) return null
  if (state.attackFrame <= attack.windupFrames) return 'windup'
  if (state.attackFrame <= attack.windupFrames + attack.activeFrames) return 'active'
  return 'recovery'
}

/**
 * The hazards live on this frame, written into `out` in place. The list is empty while an attack is
 * winding up or recovering, so the telegraph window is genuinely safe — an attack that has not
 * fired cannot hurt. Returns the count, which is also `out.count`.
 */
export function baronHazards(
  state: BaronState,
  out: BaronHazardField,
  px = 0,
  py = 0,
  pw = 0,
  ph = 0,
  echoes: readonly { readonly x: number; readonly y: number; readonly w: number; readonly h: number }[] = [],
  props: readonly Prop[] = [],
): number {
  out.count = 0
  const phase = baronPhase(state)
  if (phase === null) return 0
  const arena = findBaronArena(phase.id)
  if (arena === undefined) return 0
  const attack = findBaronAttack(phase.attacks[state.attackIndex])
  if (attack === undefined) return 0
  const activeFrom = attack.windupFrames + 1
  const activeTo = attack.windupFrames + attack.activeFrames
  if (state.attackFrame < activeFrom || state.attackFrame > activeTo) return 0
  const progress = (state.attackFrame - activeFrom) / Math.max(1, attack.activeFrames - 1)
  switch (attack.id) {
    case 'shockwave':
    case 'shockwave-fast':
      pushHazard(
        out,
        'shockwave',
        BARON_ARENA_ORIGIN + BARON_WAVE_INSET,
        arena.floorY - BARON_SHOCKWAVE_H,
        arena.width - BARON_WAVE_INSET,
        BARON_SHOCKWAVE_H,
      )
      break
    case 'piston-drop': {
      // The LEVEL's rods, not the arena's layout copies: `updatePistonStops` narrows the sim's props
      // every step, and a hazard read off the layout list sits at the wrong x and never jams.
      const rods = props.filter((prop) => prop.kind === 'piston')
      for (const piston of rods.length > 0 ? rods : arena.pistons) {
        // Only a RISING rod is a hazard. Pushing the box for the attack's whole active window made a
        // retracted rod lethal, so a player standing clear of the stroke was still hit and no correct
        // dodge existed. The rising half is when a rod kills, and its own 18-frame warning lamp is
        // the telegraph SC2's clause needs.
        // A head an Echo is drawing down sinks on the clock's rising half: it is not a rising rod.
        if (!pistonCrushing(piston, state.frames) || pistonDrawn(piston)) continue
        const box = pistonBox(piston, state.frames, out.scratch)
        pushHazard(out, 'piston', box.x, box.y, box.w, box.h)
      }
      break
    }
    case 'dive': {
      // The dive targets the Echo decoy when one is live, and the player when none is. A dive at a
      // fixed point would let a player stand anywhere and take no more risk than anywhere else.
      const target = echoes.length > 0 ? echoes[0] : { x: px, y: py, w: pw, h: ph }
      const x = target.x + target.w / 2 - BARON_DIVE_W / 2
      const y = -BARON_DIVE_H + progress * (arena.floorY + BARON_DIVE_H)
      pushHazard(out, 'dive', x, y, BARON_DIVE_W, BARON_DIVE_H)
      break
    }
    case 'chaser-drop':
      // The Chaser-Bot is an enemy, not a hazard box: `baronChaserDrop` reports the spawn point.
      break
  }
  return out.count
}

/**
 * True on the one frame the chaser-drop attack fires, with `out` set to the spawn point — the
 * Baron's own body position, so the bot drops out of it. False on every other frame, so a caller
 * spawns exactly one bot per attack.
 */
export function baronChaserDrop(state: BaronState, out: BoxOut): boolean {
  const phase = baronPhase(state)
  if (phase === null) return false
  const attack = findBaronAttack(phase.attacks[state.attackIndex])
  if (attack === undefined || attack.id !== 'chaser-drop') return false
  if (state.attackFrame !== attack.windupFrames + 1) return false
  const arena = findBaronArena(phase.id)
  const x = BARON_ARENA_ORIGIN + (arena?.width ?? 256) / 2 - 8
  const y = baronBodyY(state)
  out.x = x
  out.y = y
  out.w = 16
  out.h = 16
  return true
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
export function baronHitsPlayer(
  state: BaronState,
  field: BaronHazardField,
  px: number,
  py: number,
  pw: number,
  ph: number,
  echoes: readonly { readonly x: number; readonly y: number; readonly w: number; readonly h: number }[] = [],
  props: readonly Prop[] = [],
): boolean {
  const count = baronHazards(state, field, px, py, pw, ph, echoes, props)
  for (let i = 0; i < count; i += 1) {
    const h = field.hazards[i]
    if (overlaps(px, py, pw, ph, h.x, h.y, h.w, h.h)) {
      state.damageTaken += 1
      return true
    }
  }
  return false
}

/** True once phase 3's floor has given way at `x`: the right-hand third of the arena. */
export function baronFloorGone(state: BaronState, x: number): boolean {
  const phase = baronPhase(state)
  if (phase === null) return false
  const arena = findBaronArena(phase.id)
  if (arena === undefined || arena.collapseFrom === null) return false
  return x >= BARON_ARENA_ORIGIN + arena.collapseFrom
}

/**
 * True while phase 2 must still open with the jam intro: the fight is in phase 2 and the teach has
 * not been shown. Phase 2's first attack does not start until this is false.
 */
export function baronInIntro(state: BaronState): boolean {
  return state.phaseIndex === 1 && !state.introDone
}

/** Close the intro stage. Called once the teach is shown, and never undone for this fight. */
export function baronIntroShown(state: BaronState): void {
  state.introDone = true
}

/**
 * Restore the current phase after a death. The phase keeps its own three hits — a death in phase 2
 * returns three hits to land in phase 2, never a restart of the whole fight — and the intro is not
 * replayed, because `introDone` is deliberately left alone.
 */
export function respawnBaron(state: BaronState): void {
  const phase = baronPhase(state)
  if (phase === null) return
  state.hp = phase.hp
  state.attackIndex = 0
  state.attackFrame = 0
  state.telegraph = null
  state.invulnFrames = 0
}

/** The gear on the Baron's head: the phase-1 weak point, 48 px above the floor. */
export const BARON_GEAR_W = 24
export const BARON_GEAR_H = 16
export const BARON_GEAR_UP_PX = 48

/**
 * The phase's weak point, written into `out` in place. Phase 1 is the gear on the head; phase 2 is
 * the head of the jammed piston (the one an Echo has narrowed); phase 3 is the Baron's own body,
 * which is only open while it recovers from the dive. Returns the Echo use the box belongs to, or
 * null once the fight is won.
 */
export function baronWeakPoint(
  state: BaronState,
  out: BoxOut,
  props: readonly Prop[] = [],
): BaronEchoUseId | null {
  const phase = baronPhase(state)
  if (phase === null) return null
  const arena = findBaronArena(phase.id)
  if (arena === undefined) return null
  if (phase.echoUse === 'echo-jump') {
    out.x = BARON_ARENA_ORIGIN + arena.width / 2 - BARON_GEAR_W / 2
    out.y = arena.floorY - BARON_GEAR_UP_PX - BARON_GEAR_H
    out.w = BARON_GEAR_W
    out.h = BARON_GEAR_H
    return 'echo-jump'
  }
  if (phase.echoUse === 'piston-jam-jump') {
    // The level's own rods are the truth: `updatePistonStops` narrows *their* `stop` every step, so a
    // boss-local copy would never see the jam. `props` is the sim's prop field; the arena's own list
    // is only the layout, used when no sim is present (a unit test driving the table alone).
    const rods = props.filter((prop) => prop.kind === 'piston')
    const candidates = rods.length > 0 ? rods : arena.pistons
    // The jammed rod is the one an Echo has narrowed; with none jammed the first head still reads, so
    // a player who has not learned the jam gets a target that cannot be reached from the floor.
    let jammed = candidates[0]
    for (const piston of candidates) {
      if ((piston.stop ?? PISTON_EXTEND_PX) < PISTON_EXTEND_PX) {
        jammed = piston
        break
      }
    }
    // The jam is the MEANS, not the target. Spec § 4's weak-point column reads "an Echo placed above
    // a piston's head stops the rod at its underside, then jump from the piston" — the rod is the
    // platform you jump FROM, and the thing you land on is the Baron. Aiming at the rod's head made
    // the hazard the target, so standing where you must stand was also standing in the crush path;
    // seven autopilot levers failed on exactly that. The jam is still required (the guard below),
    // so the phase still cannot be won without it.
    void jammed
    out.x = BARON_ARENA_ORIGIN + arena.width / 2 - BARON_DIVE_W / 2
    out.y = baronBodyY(state) - BARON_DIVE_H
    out.w = BARON_DIVE_W
    out.h = BARON_DIVE_H
    return 'piston-jam-jump'
  }
  out.x = BARON_ARENA_ORIGIN + arena.width / 2 - BARON_DIVE_W / 2
  // The body stands on the floor, so the stomp target is the box above it, not the floor line.
  out.y = baronBodyY(state) - BARON_DIVE_H
  out.w = BARON_DIVE_W
  out.h = BARON_DIVE_H
  return 'echo-decoy'
}

/**
 * Whether the player's fall this frame landed on the phase's weak point, and therefore whether the
 * Baron can be hurt. `falling` is the caller's own read of the player's vertical speed: the Baron is
 * hurt by a stomp, never by a walk-through, so a ground-bound player is refused by construction.
 * Zero allocation — `scratch` is the caller's box, filled in place.
 */
export function baronWeakPointStruck(
  state: BaronState,
  px: number,
  py: number,
  pw: number,
  ph: number,
  falling: boolean,
  echoes: readonly { readonly x: number; readonly y: number; readonly w: number; readonly h: number }[],
  scratch: BoxOut,
  props: readonly Prop[] = [],
): BaronHitSource {
  if (!falling) return 'ground'
  const phase = baronPhase(state)
  if (phase === null) return 'ground'
  // Every phase's use is an Echo use, so no Echo means no way to hurt the Baron at all. That is what
  // makes the no-Echo run a structural zero rather than a tuned one.
  if (echoes.length === 0) return 'ground'
  // Phase 2 additionally needs the rod actually held: without a jammed piston there is no head to
  // jump from, so the phase refuses even a falling player.
  if (phase.echoUse === 'piston-jam-jump') {
    const arena = findBaronArena(phase.id)
    const rods = props.filter((prop) => prop.kind === 'piston')
    const candidates = rods.length > 0 ? rods : (arena?.pistons ?? [])
    const jammed = candidates.some((p) => (p.stop ?? PISTON_EXTEND_PX) < PISTON_EXTEND_PX)
    if (!jammed) return 'ground'
  }
  const use = baronWeakPoint(state, scratch, props)
  if (use === null) return 'ground'
  if (!overlaps(px, py, pw, ph, scratch.x, scratch.y, scratch.w, scratch.h)) return 'ground'
  return use
}
