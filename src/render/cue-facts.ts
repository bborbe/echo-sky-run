// The shell's cue facts, read off the simulation after one fixed step: whether a Relic Coin was
// taken, and whether the spent-Echo lift sign is raised or should end. Pure and DOM-free, so the
// shell (main.ts) and its tests read the very same facts from the game's own step.
import { WARP_HOLD_F } from '../echo/echo.ts'
import { pistonBox } from '../game/props.ts'
import { simRoomWarp, type SimState } from '../game/sim.ts'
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
 * True when a room that declares `warpOffCue` (5-4 step 5, the pendulum room, after the rooms that warp) and
 * has no warp of its own should say NO WARP HERE: the Echo key is held past the warp hold (`WARP_HOLD_F`
 * frames) and no placement is under way. A tap (held less than the hold) never says it: the room's own
 * refusal stays NO ECHOES. Drawing and text only: the simulation's rules are untouched.
 */
export function warpOffCueShown(sim: SimState, echoHeldF: number | undefined): boolean {
  return (
    sim.rules.echoRooms?.[sim.echoRoom]?.warpOffCue === true &&
    !simRoomWarp(sim) &&
    !sim.placingHold &&
    (echoHeldF ?? 0) >= WARP_HOLD_F
  )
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
