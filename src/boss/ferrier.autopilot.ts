// A scripted player for the Ferrier: the fight's own "can it be finished, and without a scratch" test.
//
// The general toolkit autopilot walks right and jumps gaps — it has no idea what a phase wants. This
// one is boss-shaped: it rides a momentum Echo across the pit, jumps off it onto the hull, and lands
// back on the same Echo because the Echo keeps the speed it was placed with (M4). It drives the real
// `stepSim`, so a win here is a win in the game.

import { parseLevel } from '../physics/tilemap.ts'
import { createSim, stepSim, type SimInput, type SimState } from '../game/sim.ts'
import { PLAYER_W } from '../physics/constants.ts'
import { LEVEL_ROWS } from '../levels/level2-B.level.ts'
import {
  FERRIER_ARENA_ORIGIN,
  FERRIER_HULL_W,
  FERRIER_LEFT_DECK_EDGE,
  FERRIER_RIGHT_DECK_EDGE,
  ferrierDefeated,
  ferrierHullX,
  ferrierPhase,
  type FerrierState,
} from './ferrier.ts'
import { createFerrierField, type FerrierField } from './ferrier-field.ts'

export interface FerrierAutopilotRun {
  readonly won: boolean
  readonly hits: number
  readonly damageTaken: number
  readonly frames: number
  /** Every phase the run entered, in order — a test can read the progression off it. */
  readonly phases: readonly number[]
  /** True when the real step set `goalReached` on the last hit: the level's only way to end. */
  readonly goalReached: boolean
}

/**
 * A sim on the arena level with the Ferrier attached, the way `simRulesFor('2-B')` builds one.
 *
 * `momentum` is the negative control: with it off the sim plays world 1's static Echo, and the same
 * scripted player cannot cross the pit at all. That is the failing variant SC3 is proved by — a
 * passing variant alone proves nothing.
 */
export function createFerrierSim(momentum = true): { sim: SimState; field: FerrierField } {
  const field = createFerrierField()
  const sim = createSim(parseLevel(LEVEL_ROWS), undefined, {
    boss: field,
    ...(momentum ? { momentumEcho: true } : {}),
  })
  return { sim, field }
}

const NO_INPUT: SimInput = {
  left: false,
  right: false,
  jump: false,
  jumpPressed: false,
  sprint: false,
  echoPressed: false,
}

/** Which way the current crossing goes: +1 rides the Echo left-to-right, -1 right-to-left. */
export type Crossing = 1 | -1

/** How close to a deck's lip the run takes off. One tile of run-up left when the jump goes in. */
const TAKEOFF_MARGIN = 12
/** Frames from the jump off the Echo to the frame the descent passes through the hull's band. */
const ARRIVAL_F = 46
/** How close the predicted arrival point has to be before he commits to the jump. */
const ARRIVAL_SLACK = 14

/**
 * The one thing the fight asks for, as this frame's input.
 *
 * `crossing` is threaded in and out rather than held here: the caller owns it for the run, exactly as
 * the toolkit autopilot's `echoUsed` is threaded, so a second call does not re-decide it.
 */
export function ferrierInput(
  sim: SimState,
  state: FerrierState,
  crossing: Crossing,
): { readonly input: SimInput; readonly crossing: Crossing } {
  const p = sim.player
  if (ferrierDefeated(state)) return { input: NO_INPUT, crossing }
  const phase = ferrierPhase(state)
  if (phase === null) return { input: NO_INPUT, crossing }

  const onEcho = p.onPlatform

  // --- on the Echo: ride it, and jump so the DESCENT meets the hull. Holding the crossing key
  // through the jump is what lands him back on the same Echo: both he and the Echo keep the same
  // speed, so a straight jump returns him to the same local offset (M4). While GROUNDED on the
  // platform the key is released — holding it walks him off the 32 px ledge and the ride ends there.
  if (onEcho) {
    // The hull is a moving target in phase 2, so the jump is timed against where the hull WILL be when
    // the descent arrives, not where it is now. `ferrierHullXAt` is the same pure function the fight
    // uses, so the prediction cannot drift from the boss.
    const centreNow = p.x + PLAYER_W / 2
    // Where HE will be when the descent arrives — the hull has to meet him there, not where he stands
    // now. The player's own `vx` reads 0 while a moving Echo carries him, so the ride speed is read
    // off the Echo: the platform is what is moving him.
    const rideSpeed = Math.abs(sim.field.echoes[0]?.vx ?? 0)
    const centreAtArrival = centreNow + crossing * rideSpeed * ARRIVAL_F
    const hullCentre = FERRIER_ARENA_ORIGIN + ferrierHullX(state) + FERRIER_HULL_W / 2
    const jumpNow = p.grounded && Math.abs(hullCentre - centreAtArrival) <= ARRIVAL_SLACK
    // Past the far deck the ride is over: hold the key and walk off the 32 px ledge, then drop onto
    // the deck. Left on the platform he would ride it into the arena wall and wedge there.
    const pastDeckEdge =
      crossing === 1
        ? p.x + PLAYER_W > FERRIER_RIGHT_DECK_EDGE + 16
        : p.x < FERRIER_LEFT_DECK_EDGE - 16
    const steer = !p.grounded || pastDeckEdge
    return {
      input: {
        ...NO_INPUT,
        left: steer && crossing === -1,
        right: steer && crossing === 1,
        jump: p.vy < 0,
        jumpPressed: jumpNow,
        sprint: true,
      },
      crossing,
    }
  }

  // --- on a deck: run for the lip, and take off just before it.
  if (p.grounded) {
    const nextCrossing: Crossing =
      crossing === 1 && p.x >= FERRIER_RIGHT_DECK_EDGE
        ? -1
        : crossing === -1 && p.x <= FERRIER_LEFT_DECK_EDGE - PLAYER_W
          ? 1
          : crossing
    const nearLip =
      nextCrossing === 1
        ? p.x + PLAYER_W >= FERRIER_LEFT_DECK_EDGE - TAKEOFF_MARGIN
        : p.x <= FERRIER_RIGHT_DECK_EDGE + TAKEOFF_MARGIN
    return {
      input: {
        ...NO_INPUT,
        left: nextCrossing === -1,
        right: nextCrossing === 1,
        jump: false,
        jumpPressed: nearLip,
        sprint: true,
      },
      crossing: nextCrossing,
    }
  }

  // --- in the air over the pit: place the Echo at the top of the arc, so the platform sits where the
  // hull's own jump height reaches it. A placement only ever happens from a jump, so the Echo enters
  // moving — which is what the phase demands.
  const place = sim.field.airCharges > 0 && p.vy >= 0
  return {
    input: {
      ...NO_INPUT,
      left: crossing === -1,
      right: crossing === 1,
      jump: p.vy < 0,
      jumpPressed: false,
      sprint: true,
      echoPressed: place,
    },
    crossing,
  }
}

/** Run the fight with the scripted player. Deterministic: the same run twice gives the same result. */
export function runFerrierAutopilot(maxFrames = 12000, momentum = true): FerrierAutopilotRun {
  const { sim, field } = createFerrierSim(momentum)
  const phases: number[] = []
  let crossing: Crossing = 1
  let frames = 0
  let status = field.status()
  while (frames < maxFrames && status.phase < 3) {
    if (status.phase !== phases[phases.length - 1]) phases.push(status.phase)
    const decided = ferrierInput(sim, field.state, crossing)
    crossing = decided.crossing
    stepSim(sim, decided.input)
    status = field.status()
    frames += 1
  }
  return {
    won: status.phase >= 3,
    hits: status.hitsLanded,
    damageTaken: status.damageTaken,
    frames,
    phases,
    goalReached: sim.goalReached,
  }
}
