// A scripted player for the Drift Relay: the set piece's own "can it be finished" test.
//
// It does the one thing every beat asks for — run at the beat's speed, jump at the lip, place an Echo
// at the top of the arc, ride it across, and step off on the far ledge — through the real `stepSim`.
// The same player is run again with the momentum rule off, and there it cannot cross a single beat:
// that is the failing variant the set piece is proved by.

import { parseLevel } from '../physics/tilemap.ts'
import { createSim, stepSim, type SimInput, type SimState } from '../game/sim.ts'
import { PLAYER_W } from '../physics/constants.ts'
import { LEVEL_ROWS } from './level2-setpiece.level.ts'
import { SETPIECE_BEATS, setpieceBeatAt, type SetpieceBeat, type SetpieceBeatId } from './setpiece.ts'

export interface SetpieceRun {
  readonly won: boolean
  readonly died: boolean
  readonly frames: number
  readonly deaths: number
  /** Every beat whose far edge the player actually passed, in the order he passed them. */
  readonly crossed: readonly SetpieceBeatId[]
}

/** A sim on the set-piece room, the way `simRulesFor('2-S')` builds one. */
export function createSetpieceSim(momentum = true): SimState {
  return createSim(parseLevel(LEVEL_ROWS), undefined, momentum ? { momentumEcho: true } : {})
}

const NO_INPUT: SimInput = {
  left: false,
  right: false,
  jump: false,
  jumpPressed: false,
  sprint: false,
  echoPressed: false,
}

/** How close to a gap's lip the run takes off. */
const TAKEOFF_MARGIN = 12
/** The beat the player is working on: the first whose far edge he has not passed. */
export function currentBeat(x: number): SetpieceBeat {
  for (const beat of SETPIECE_BEATS) {
    if (x < beat.gapTo) return beat
  }
  return SETPIECE_BEATS[SETPIECE_BEATS.length - 1]
}

/**
 * The one thing a beat asks for, as this frame's input.
 *
 * The Echo is placed at the TOP of the arc (`vy >= 0`) so the platform sits where the rider can land
 * on it immediately; placed on the way up it would be under him and he would never touch it.
 */
export function setpieceInput(sim: SimState, beat: SetpieceBeat): SimInput {
  const p = sim.player
  const sprint = beat.sprint

  if (p.onPlatform) {
    // The ride ends where the ground resumes: over a deck or ledge he holds the key and walks off the
    // 32 px platform, which drops him onto solid ground and refills the air charge. Read from the
    // geometry rather than from the beat index, because the index has already advanced to the NEXT
    // beat by the time he is over the ledge he just reached.
    const overSolid = setpieceBeatAt(p.x) === null
    const steer = !p.grounded || overSolid
    return { ...NO_INPUT, right: steer, jump: p.vy < 0, sprint }
  }

  if (p.grounded) {
    const atLip = p.x + PLAYER_W >= beat.gapFrom - TAKEOFF_MARGIN
    return { ...NO_INPUT, right: true, jumpPressed: atLip, sprint }
  }

  // In the air over the gap: place with the charge at the top of the arc, and keep the speed the
  // placement captures — the Echo enters moving because it is only ever placed from a jump.
  return {
    ...NO_INPUT,
    right: true,
    jump: p.vy < 0,
    sprint,
    echoPressed: sim.field.airCharges > 0 && p.vy >= 0,
  }
}

/** Run the room with the scripted player. Deterministic: the same run twice gives the same result. */
export function runSetpieceAutopilot(maxFrames = 12000, momentum = true): SetpieceRun {
  const sim = createSetpieceSim(momentum)
  const crossed: SetpieceBeatId[] = []
  let frames = 0
  while (frames < maxFrames) {
    const beat = currentBeat(sim.player.x)
    stepSim(sim, setpieceInput(sim, beat))
    frames += 1
    for (const candidate of SETPIECE_BEATS) {
      if (sim.player.x > candidate.gapTo && !crossed.includes(candidate.id)) crossed.push(candidate.id)
    }
    if (sim.goalReached || sim.deaths > 0) break
  }
  return {
    won: sim.goalReached,
    died: sim.deaths > 0,
    frames,
    deaths: sim.deaths,
    crossed,
  }
}
