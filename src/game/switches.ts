// The Echo switch (blue gear) and its door, from the game description § 5. A door is open while a
// switch is pressed by Pip or by an Echo; an Echo counts for as long as it exists, so a door held by
// an Echo closes on the frame that Echo expires. Pure and DOM-free.

import type { Box } from '../physics/collision.ts'
import { EPS, PLAYER_W, TILE } from '../physics/constants.ts'
import { overlaps, type Enemy } from './enemies.ts'

/** The default enemy list for callers that pass none, so the hot path allocates nothing. */
const NO_ENEMIES: readonly Enemy[] = []

export const ECHO_SWITCH_W = 16
export const ECHO_SWITCH_H = 16
/** A door is three tiles tall — the art is 16×48 — so its collision box matches what is drawn. */
export const DOOR_W = 16
export const DOOR_H = 48

/** What a switch reads of an Echo: its plank box, and the ghost body's height when it has one. */
export interface EchoPressBox extends Box {
  readonly ghostH?: number
}

export interface EchoSwitch {
  x: number
  y: number
  w: number
  h: number
  /** Placed by its cell (`SimRules.plates`): drawn as a flat plate, not as the gear of an `s` tile. */
  readonly plate?: boolean
  /** Hung from the ceiling (`PlateSpec.hangs`). Drawing only: it presses like any other. */
  readonly hangs?: boolean
  /**
   * Only a resting Mirror-Slime presses it (`PlateSpec.slimeOnly`): Pip, an Echo and every other enemy
   * do not, and an Echo on it is refused (the shell's refusal bubble and sound, `sim.plateRefused`).
   * 5-4 step 3's plate: the slime brought to it by the warp is the only way to open the gate.
   */
  slimeOnly?: boolean
  /**
   * The whole ghost presses it, not the plank alone (`SimRules.wholeGhostPresses`). It lies on the switch so that the
   * door, the drawing, the sounds and the level check, which all ask about a switch, cannot give different answers.
   */
  wholeGhost?: boolean
}

/** Where a plate lies: its first cell, and how many tiles wide it is (1 when absent). */
export interface PlateSpec {
  readonly col: number
  readonly row: number
  readonly tiles?: number
  /**
   * It hangs in the air, one tile under a ceiling. Pip brushes it in a jump and falls off again; only a ghost left there
   * holds it. It presses like any other plate and is drawn so that this shows: the ghost's outline waits at it.
   */
  readonly hangs?: boolean
  /**
   * Only a resting Mirror-Slime presses it: Pip, an Echo and the other enemies do not. Named on an `s`
   * tile's cell it makes that switch slime-only (5-4 step 3's plate, so a ghost left on it cannot open
   * the gate in place of the warp).
   */
  readonly slimeOnly?: boolean
}

/**
 * A gate cue declared by its cell pair: a switch that is not a wide plate (B-1's gear at column 171)
 * and the gate it holds (column 178) get the plate's cable, the one white flash when the gate shuts and
 * the `gate-shut` sound. Only a pair a level declares; every other gear keeps the plain door click.
 */
export interface GateCue {
  /** The switch's column, as an `s` tile or a plate cell. */
  readonly switchCol: number
  /** The gate's column, the `D` tile. */
  readonly gateCol: number
  /**
   * The cable bends along the gate's wall to the gate's edge (B-2's four pairs whose gear row misses
   * the gate): it runs at the gear's row to the gate's column, turns and ends at the gate's top or
   * bottom edge. Without it the cable runs straight to the gate's side, as B-1 and the live levels do.
   */
  readonly bend?: boolean
}

export interface Door {
  x: number
  y: number
  w: number
  h: number
  /** Open while the switch nearest this door is pressed. */
  open: boolean
  /**
   * Whether this door latches open once the player is past it. Off by default; a level opts a door in
   * by writing the `d` tile instead of `D`. See `stepSwitches`.
   */
  latches: boolean
  /** The latch state. Only meaningful when `latches` is true. */
  latched: boolean
  /**
   * The frame the door last shut from an open state while a step ran (`stepSwitches`), for the cable
   * flash and the `gate-shut` cue. Absent until it first shuts, and cleared on a respawn, so a death
   * or a room restart never flashes or speaks for a gate that closed with the reset.
   */
  shutF?: number
  /** The frame the door last opened from a shut state (`stepSwitches`): the cable flash of a level that declares `gateFlashOnPress` (B-3). */
  openF?: number
}

export interface SwitchField {
  switches: EchoSwitch[]
  doors: Door[]
  /**
   * Set by `respawnPlayer` (a death or a room restart) and consumed by the next `stepSwitches`: the
   * doors that close with that reset are not a gate shutting, so no `shutF` is recorded for them.
   */
  resetStep?: boolean
}

export function createSwitchField(): SwitchField {
  return { switches: [], doors: [] }
}

export function createSwitch(x: number, y: number): EchoSwitch {
  return { x, y, w: ECHO_SWITCH_W, h: ECHO_SWITCH_H }
}

export function createPlate(spec: PlateSpec): EchoSwitch {
  return {
    x: spec.col * TILE,
    y: spec.row * TILE,
    w: (spec.tiles ?? 1) * ECHO_SWITCH_W,
    h: ECHO_SWITCH_H,
    plate: true,
    ...(spec.hangs === true ? { hangs: true } : {}),
    ...(spec.slimeOnly === true ? { slimeOnly: true } : {}),
  }
}

export function createDoor(x: number, y: number, w = DOOR_W, h = DOOR_H, latches = false): Door {
  return { x, y, w, h, open: false, latches, latched: false }
}

/**
 * True when this door's gate is one the heavier cues follow: a wide low plate (B-1's glass-case and bell
 * plates: the plate is at least two tiles wide, stands on the ground and answers every press) or a
 * switch-and-gate pair a level declares in `gateCues` (B-1's gear 171 and gate 178). The drawing, the
 * cable flash and the `gate-shut` sound all ask here, so they can never disagree.
 */
export function gateCued(
  field: SwitchField,
  door: Door,
  rules: { readonly gateCues?: readonly GateCue[] },
): boolean {
  const sw = switchOf(field, door)
  if (sw === null) return false
  if (sw.plate === true && sw.hangs !== true && sw.slimeOnly !== true && sw.w >= 2 * TILE) return true
  const cues = rules.gateCues
  if (cues === undefined) return false
  const swCol = Math.round(sw.x / TILE)
  const gateCol = Math.round(door.x / TILE)
  for (let i = 0; i < cues.length; i++) if (cues[i]!.switchCol === swCol && cues[i]!.gateCol === gateCol) return true
  return false
}

/**
 * True when the door's cue declares the bent cable (`GateCue.bend`): the painter turns at the gate's
 * column and ends at the gate's edge. Only the declared pairs; every other cued gate keeps the straight
 * run. Drawing only.
 */
export function gateBent(
  field: SwitchField,
  door: Door,
  rules: { readonly gateCues?: readonly GateCue[] },
): boolean {
  const sw = switchOf(field, door)
  if (sw === null) return false
  const cues = rules.gateCues
  if (cues === undefined) return false
  const swCol = Math.round(sw.x / TILE)
  const gateCol = Math.round(door.x / TILE)
  for (let i = 0; i < cues.length; i++) if (cues[i]!.switchCol === swCol && cues[i]!.gateCol === gateCol) return cues[i]!.bend === true
  return false
}

/** True when a resting Mirror-Slime overlaps this switch: it presses while it sits there (resting or
 * announcing its leap), not while it is mid-leap or squashed flat. */
export function mirrorSlimePresses(sw: EchoSwitch, enemies: readonly Enemy[]): boolean {
  for (let i = 0; i < enemies.length; i++) {
    const e = enemies[i]
    if (e.kind !== 'mirror-slime') continue
    if (e.slimeState === 'leap' || e.slimeState === 'squashed') continue
    if (overlaps(e, sw)) return true
  }
  return false
}

/**
 * True when Pip, an Echo, a resting Mirror-Slime or a raised Royal Beetle overlaps this switch. An
 * Echo is a valid press because it is in the Echo list until it expires; once `tickEchoes` drops it
 * the press is gone. A Mirror-Slime presses while it sits there — resting or announcing its leap —
 * and not while it is mid-leap or squashed flat. A Royal Beetle presses only raised (spiked): folded,
 * it walks under a switch set for its raised height. No other enemy presses a switch, so every
 * existing level behaves as before. A slime-only plate (`slimeOnly`) answers the Mirror-Slime alone.
 *
 * One rule, shared by `stepSwitches` and the renderer's lit read, so the plate can never show
 * pressed while the door it holds was stepped from a different answer.
 */
export function switchPressed(
  sw: EchoSwitch,
  player: Box,
  echoes: readonly EchoPressBox[],
  enemies: readonly Enemy[] = NO_ENEMIES,
  wholeGhost = false,
): boolean {
  // A slime-only plate answers the resting Mirror-Slime alone: not Pip, not an Echo, not the others.
  if (sw.slimeOnly === true) return mirrorSlimePresses(sw, enemies)
  if (overlaps(player, sw)) return true
  if (ghostPressesSwitch(sw, echoes, wholeGhost)) return true
  for (let i = 0; i < enemies.length; i++) {
    const e = enemies[i]
    // A Royal Chaser presses a plate only while he stands still on it (level 5-2 § 5 rule 9): with
    // his run over the plate he would open the gate for 10 frames and let whoever waits slip in.
    if (e.kind === 'royal-chaser') {
      if ((e.chaserWay ?? 0) === 0 && overlaps(e, sw)) return true
      continue
    }
    if (e.kind === 'mirror-slime') {
      if (e.slimeState === 'leap' || e.slimeState === 'squashed') continue
      if (overlaps(e, sw)) return true
      continue
    }
    // A raised Royal Beetle presses a switch it touches; folded, it walks under one.
    if (e.kind === 'royal-beetle' && (e.royalState ?? 'walk') === 'spiked' && overlaps(e, sw)) return true
  }
  return false
}

/**
 * True when an Echo presses this switch: its plank overlaps it, or in a level with echoRooms, and at a
 * switch marked `wholeGhost`, the whole ghost does — the body standing on the plank, as wide as Pip (centred on the plank) and as tall as
 * Pip was when he left it. Nothing sideways. Shared by `switchPressed` and the slime-only plate's
 * refusal read, so the refusal is exactly the press a slime-only plate would have taken.
 */
export function ghostPressesSwitch(sw: EchoSwitch, echoes: readonly EchoPressBox[], wholeGhost = false): boolean {
  for (let i = 0; i < echoes.length; i++) if (ghostPresses(sw, echoes[i], wholeGhost)) return true
  return false
}

/** The same for one Echo: the closing warning of a gate asks which of them holds it, and for how long yet. */
export function ghostPresses(sw: EchoSwitch, e: EchoPressBox, wholeGhost = false): boolean {
  if (overlaps(e, sw)) return true
  if ((!wholeGhost && sw.wholeGhost !== true) || e.ghostH === undefined || e.ghostH <= 0) return false
  const bx = e.x + (e.w - PLAYER_W) / 2
  return bx + PLAYER_W > sw.x + EPS && bx < sw.x + sw.w - EPS && e.y + e.h > sw.y + EPS && e.y - e.ghostH < sw.y + sw.h - EPS
}

/** How near a folded Royal Beetle's middle must be to a switch's middle for him to stretch up at it, in px. */
export const BEETLE_REACH_PX = 10
/** How far he must have stretched (0..1) before the switch jolts. */
export const BEETLE_BUMP_AT = 0.5

/**
 * How far a folded Royal Beetle stretches up at a switch that hangs right over his back, 0 (not at all) to
 * 1 (right under it). Drawing and sound only, never a press: it shows whose switch it is, and that he is
 * too low for it until his spikes come up.
 */
export function beetleReach(sw: EchoSwitch, e: Enemy): number {
  if (e.kind !== 'royal-beetle' || e.dead || (e.royalState ?? 'walk') !== 'walk') return 0
  if (Math.abs(sw.y + sw.h - e.y) > 1) return 0
  return Math.max(0, 1 - Math.abs(e.x + e.w / 2 - (sw.x + sw.w / 2)) / BEETLE_REACH_PX)
}

/**
 * True when the weight on the switch is felt but does not press it: a folded Royal Beetle bumps the
 * switch from below, or a Royal Chaser is on the switch but rolling over it (rule 9: only one who
 * stands still presses). Drawing and sound only: the plate sinks a little and the gate lifts a few
 * pixels and falls back, a hint that the weight is felt while the door stays shut.
 */
export function switchNudged(sw: EchoSwitch, enemies: readonly Enemy[] = NO_ENEMIES): boolean {
  for (let i = 0; i < enemies.length; i++) {
    const e = enemies[i]
    if (beetleReach(sw, e) >= BEETLE_BUMP_AT) return true
    if (e.kind !== 'royal-chaser') continue
    if ((e.chaserWay ?? 0) !== 0 && overlaps(e, sw)) return true
  }
  return false
}

/** The switch a door answers: the nearest, measured horizontally from centre to centre. */
export function switchOf(field: SwitchField, door: Pick<Door, 'x' | 'w'>): EchoSwitch | null {
  let nearest: EchoSwitch | null = null
  let best = Number.POSITIVE_INFINITY
  for (let s = 0; s < field.switches.length; s++) {
    const sw = field.switches[s]
    const distance = Math.abs(sw.x + sw.w / 2 - (door.x + door.w / 2))
    if (distance < best) {
      best = distance
      nearest = sw
    }
  }
  return nearest
}

/**
 * Set each door's `open` from the switch nearest it.
 *
 * The rule used to be one global press — any plate opened every door — which made the response
 * arbitrary: the operator pressed the plate in front of a door and could not tell what had moved,
 * because a plate ninety tiles away moved it too. A door now answers the plate it stands beside, so
 * the cause and the effect are one object apart and the pairing is the one the level draws.
 *
 * Distance is horizontal centre-to-centre. Ties go to the first switch in the level's order, which
 * is deterministic; a level with one switch and many doors (or the reverse) is unchanged.
 */
export function stepSwitches(
  field: SwitchField,
  player: Box,
  echoes: readonly EchoPressBox[],
  enemies: readonly Enemy[] = NO_ENEMIES,
  wholeGhost = false,
  frame?: number,
  pairedLatch = false,
): void {
  for (let d = 0; d < field.doors.length; d++) WAS_OPEN[d] = field.doors[d].open
  for (let d = 0; d < field.doors.length; d++) {
    const door = field.doors[d]
    const nearest = switchOf(field, door)
    const pressed = nearest !== null && switchPressed(nearest, player, echoes, enemies, wholeGhost)
    if (door.latches) {
      // Occupancy latch with hysteresis: set once the player is fully past the door's right edge
      // while nothing presses the switch, cleared only once the player is fully clear of its left
      // edge. The two edges are what keep a leftward walk out of the pocket from re-shutting the
      // door under him — `moveBox` snaps a blocked step flush and never depenetrates, so a single
      // threshold would oscillate at the door's right edge.
      if (!pressed && player.x >= door.x + door.w) door.latched = true
      if (player.x + player.w <= door.x) door.latched = false
      // A paired latch (B-4 step 5's gates 143 and 145): the latch holds only until the player is
      // fully past a later door on the same switch, so the pair changes together.
      if (pairedLatch && nearest !== null) {
        for (let e = 0; e < field.doors.length; e++) {
          const next = field.doors[e]
          if (next.x <= door.x) continue
          if (switchOf(field, next) !== nearest) continue
          if (player.x >= next.x + next.w) door.latched = false
        }
      }
    }
    door.open = pressed || (door.latches && door.latched)
    // A door never closes on the player. `moveBox` resolves a solid box by snapping the player flush
    // to its edge, and a box already overlapping him is snapped to the FAR edge — so a door that shut
    // while he stood in the doorway would eject him through it, the teleport the fuzz reported as an
    // `inside-solid`. Holding it open while he overlaps keeps him where he is; it shuts the frame he
    // steps clear.
    if (overlaps(player, door)) door.open = true
  }
  // Doors side by side are one gate, so the whole gate waits for him. Pip is narrower than a door: held
  // open one by one, the outer doors would shut while he is wholly inside the middle one, and wall him in.
  for (let d = 0; d < field.doors.length; d++) {
    if (overlaps(player, field.doors[d])) openBeside(field, field.doors[d])
  }
  // The frame a gate shut from an open state, for the cable flash and the `gate-shut` cue. After the
  // overlap and side-by-side passes, so a door kept open by either is not a close. A reset step (the
  // doors shutting with a death or a room restart) records nothing: `respawnPlayer` set `resetStep`.
  const resetStep = field.resetStep === true
  field.resetStep = false
  if (frame !== undefined && !resetStep) {
    for (let d = 0; d < field.doors.length; d++) {
      const door = field.doors[d]
      if (WAS_OPEN[d] === true && !door.open) door.shutF = frame
      if (WAS_OPEN[d] === false && door.open) door.openF = frame
    }
  }
}

/** Scratch for the doors' open state before a step, reused between frames. */
const WAS_OPEN: boolean[] = []

/** Open the shut doors that stand flush beside this one, and those beside them. */
function openBeside(field: SwitchField, door: Door): void {
  for (let d = 0; d < field.doors.length; d++) {
    const other = field.doors[d]
    if (other.open || other.y !== door.y || other.h !== door.h) continue
    if (other.x + other.w !== door.x && door.x + door.w !== other.x) continue
    other.open = true
    openBeside(field, other)
  }
}

/**
 * The closed doors, as solid boxes, into a caller-owned array. A level wires these into its
 * collision; the engine keeps the switch→door rule itself free of the collision layer.
 */
export function closedDoors(field: SwitchField, out: Box[]): Box[] {
  out.length = 0
  for (const d of field.doors) if (!d.open) out.push(d)
  return out
}

/**
 * True when an Echo — not Pip — is pressing one of the level's switches, i.e. that Echo is still doing
 * work: the door it holds shuts the frame it expires. `level-check` reads this to know an Echo's
 * sequence has not ended just because Pip is back on solid ground.
 */
export function echoHoldsSwitch(field: SwitchField, echoes: readonly EchoPressBox[]): boolean {
  for (let s = 0; s < field.switches.length; s++) if (ghostPressesSwitch(field.switches[s], echoes)) return true
  return false
}

/** True when this one Echo is pressing one of the level's switches. */
export function echoPressesSwitch(field: SwitchField, echo: EchoPressBox): boolean {
  for (let s = 0; s < field.switches.length; s++) if (ghostPresses(field.switches[s], echo)) return true
  return false
}
