// The shell's cue facts, read off the simulation after one fixed step: whether a Relic Coin was
// taken, and whether the spent-Echo lift sign is raised or should end. Pure and DOM-free, so the
// shell (main.ts) and its tests read the very same facts from the game's own step.
import { WARP_HOLD_F } from '../echo/echo.ts'
import { pistonBox } from '../game/props.ts'
import type { SimState } from '../game/sim.ts'
import { PLAYER_W } from '../physics/constants.ts'

/** What the step raised for the coin cue and the spent-Echo lift sign. */
export interface CueFacts {
  /** A Relic Coin was taken this step: the coin cue shows. */
  readonly relicTaken: boolean
  /** The spent-Echo sign is raised this step: a landing on a lift with a spent Echo, or its charge refusal. */
  readonly liftSpent: boolean
  /** Pip rests on a lift with a spent Echo right now — the sign ends the moment this is false. */
  readonly onSpentLift: boolean
  /** Pip rests on a piston head right now; the caller keeps it for the next step's landing test. */
  readonly onLift: boolean
}

/** One shared box for the lift read, so the per-step check allocates nothing. */
const LIFT_HEAD = { x: 0, y: 0, w: 0, h: 0 }

/**
 * True when Pip's feet rest on a piston head (a lift) this frame. A read for the spent-Echo cue
 * only — the simulation's own rule is untouched: a lift never refills the Echo air charge.
 */
export function standsOnLift(sim: SimState): boolean {
  const p = sim.player
  const feet = p.y + p.h
  const props = sim.props.props
  for (let i = 0; i < props.length; i++) {
    const prop = props[i]
    if (prop.kind !== 'piston') continue
    const head = pistonBox(prop, sim.frames, LIFT_HEAD)
    if (p.x + PLAYER_W > head.x + 1e-6 && p.x < head.x + head.w - 1e-6 && Math.abs(feet - head.y) <= 1e-6) return true
  }
  return false
}

/**
 * The press the shell is following in a room that declares `warpOffCue` (5-4 step 5, the pendulum room,
 * which has no warp of its own and follows the rooms that warp):
 * - `phase` `'none'`: no press is held; `'held'`: a press is being held (the hold may still reach the
 *   warp hold); `'fired'`: this press's hold cue was raised, once.
 * - `tapPending`: the press was refused for lack of Echoes (the sim's own refusal); the refusal waits for
 *   the release, as it does in the rooms with a warp.
 * The simulation is untouched: it sets `echoLimitRefused` on the press step, and the shell holds that
 * refusal back and speaks for it (a tap's NO ECHOES on release, a hold's NO WARP HERE once).
 */
export interface NoWarpCueState {
  readonly phase: 'none' | 'held' | 'fired'
  readonly tapPending: boolean
}

export const NO_WARP_CUE_IDLE: NoWarpCueState = { phase: 'none', tapPending: false }

/** One step's inputs for the warp-off cue: the room, the key and the sim's own press result. */
export interface NoWarpCueStep {
  /** The room declares `warpOffCue` and has no warp of its own. */
  readonly roomOff: boolean
  /** A new press this step (the press edge, not a rope-swallowed one). */
  readonly echoPressed: boolean
  /** The Echo key's held frames this step (0 on release). */
  readonly echoHeldF: number
  /** The press placed an Echo this step (`sim.placingHold`): it was not a hold. */
  readonly placed: boolean
  /** The sim's own refusal of this step (on the press step in a room with no warp). */
  readonly simLimitRefused: boolean
  /** The press is spent: a death, a room restart, a room change or the level's end. */
  readonly reset: boolean
}

/**
 * One fixed step of the warp-off cue. Returns the next state and what the shell feeds the juice this step:
 * - `warpOffCue`: raise NO WARP HERE this step, once per press, on the step the held key reaches the warp
 *   hold (`WARP_HOLD_F`); the bubble then ages on its own while the key stays held;
 * - `limitRefused`: show the tap's refusal (NO ECHOES) this step: the sim's own refusal in every other
 *   room, and in this room only on the release of a press that never became a hold.
 */
export function stepNoWarpCue(
  state: NoWarpCueState,
  s: NoWarpCueStep,
): { readonly state: NoWarpCueState; readonly warpOffCue: boolean; readonly limitRefused: boolean } {
  if (s.reset) return { state: NO_WARP_CUE_IDLE, warpOffCue: false, limitRefused: s.simLimitRefused && !s.roomOff }
  if (!s.roomOff) return { state: NO_WARP_CUE_IDLE, warpOffCue: false, limitRefused: s.simLimitRefused }
  let phase = state.phase
  let tapPending = state.tapPending
  if (s.echoPressed) {
    // A press is a new hold: a placement is no hold at all, and a refused press waits for the release.
    if (s.placed) return { state: NO_WARP_CUE_IDLE, warpOffCue: false, limitRefused: false }
    phase = 'held'
    tapPending = s.simLimitRefused
  } else if (phase === 'held' && s.simLimitRefused) {
    tapPending = true
  }
  const held = s.echoHeldF > 0
  if (phase === 'held' && held && s.echoHeldF >= WARP_HOLD_F) {
    // Past the warp hold: the one bubble, once for this press; the tap's refusal is dropped.
    return { state: { phase: 'fired', tapPending: false }, warpOffCue: true, limitRefused: false }
  }
  if (!held) {
    // Released: a press that never became a hold shows its tap refusal now (NO ECHOES), once.
    const tap = phase === 'held' && tapPending
    return { state: NO_WARP_CUE_IDLE, warpOffCue: false, limitRefused: tap }
  }
  // Still held under the hold: nothing to say yet, and the sim's press-step refusal is held back.
  return { state: { phase, tapPending }, warpOffCue: false, limitRefused: false }
}

/** What one step raised for the secret switch's first touch and the Nimbus glide hint. */
export interface SecretNimbusCues {
  /** The secret switch was touched for the first time in this run: its golden flash plays. */
  readonly secretTouched: boolean
  /** The touch really opened the secret level: the SECRET LEVEL FOUND message shows. */
  readonly secretFound: boolean
  /** Pip got on Nimbus this step: the glide hint shows, once per level run. */
  readonly nimbusMounted: boolean
}

/**
 * The secret switch's first touch and Nimbus's mount, from the simulation's state before and after
 * one fixed step. The touch is the run's latch rising; the message only when this touch really opens
 * the secret level — the save has no secret level open yet, and this is no practice start (the
 * shell reads the save before recording this touch); the hint only on the step the mount rises.
 * Pure, so the shell and its tests read the very same facts.
 */
export function stepSecretNimbus(
  before: { readonly switchTouched: boolean; readonly nimbusMounted: boolean },
  after: { readonly switchTouched: boolean; readonly nimbusMounted: boolean; readonly secretKnown: boolean },
): SecretNimbusCues {
  const secretTouched = !before.switchTouched && after.switchTouched
  return {
    secretTouched,
    secretFound: secretTouched && !after.secretKnown,
    nimbusMounted: !before.nimbusMounted && after.nimbusMounted,
  }
}

/**
 * The cue facts of one fixed step, read after `stepSim` from the simulation's own state:
 * - `relicTaken`: the run's Relic Coin count rose this step (any number of coins in the step is one
 *   chime and one cue);
 * - `onSpentLift`: Pip rests on a lift with the Echo air charge spent — the state the sign lives in;
 * - `liftSpent`: he has just landed on the lift with a spent Echo (he was not on a piston head the
 *   step before), or the game's own refusal of a press on it this step is the charge refusal. A press
 *   that spends a fresh charge, a press still held as a possible warp (a pending refusal, not yet
 *   made) and any other refusal never raise it.
 */
export function cueFacts(
  sim: SimState,
  before: { readonly relicsBefore: number; readonly died: boolean; readonly onLiftBefore: boolean },
): CueFacts {
  const onLift = standsOnLift(sim)
  const onSpentLift = !before.died && onLift && sim.field.airCharges <= 0
  const refusedCharge = sim.echoRefusal?.reason === 'charge'
  const liftSpent = onSpentLift && (!before.onLiftBefore || refusedCharge)
  const relicTaken = sim.relicCoins.collected > before.relicsBefore
  return { relicTaken, liftSpent, onSpentLift, onLift }
}
