// A scripted player for The Stormworks (4-S): the set piece's own "can it be finished" test.
//
// It does the one thing each beat asks for — jump the wind gap, ride the flooded shaft up, hop an
// Echo onto the belt and ride it across the pit, and wait until the saw blade is in — through
// the real `stepSim`. The same script is run again with each enabling force removed (wind off, water
// off, conveyor off) and there it cannot clear the room; that is the failing variant the set piece is
// proved by.

import { parseLevel } from '../physics/tilemap.ts'
import { SAW_CUT_F, SAW_PERIOD_F } from '../game/forces.ts'
import { createSim, stepSim, type SimInput, type SimState } from '../game/sim.ts'
import {
  LEVEL_4_S_BEAT_EDGES,
  LEVEL_ROWS,
  type StormworksBeatId,
} from './level4-S.level.ts'

export interface StormworksRun {
  readonly won: boolean
  readonly died: boolean
  readonly frames: number
  readonly deaths: number
  /** Every beat whose far edge the player passed, in the order he passed them. */
  readonly crossed: readonly StormworksBeatId[]
  /** True when a saw blade hit the player at least once. */
  readonly sawHit: boolean
}

/** Which forces the room keeps on this run — the negative controls turn one off at a time. */
export interface StormworksForces {
  readonly wind: boolean
  readonly water: boolean
  readonly conveyor: boolean
  /** When false the script walks straight into the blade row instead of waiting out its cycle. */
  readonly waitForSaw: boolean
}

export const ALL_FORCES: StormworksForces = {
  wind: true,
  water: true,
  conveyor: true,
  waitForSaw: true,
}

/** The rows with one enabling force removed: the negative-control room. */
export function rowsWithout(force: 'wind' | 'water' | 'conveyor'): readonly string[] {
  return LEVEL_ROWS.map((row) => {
    if (force === 'wind') return row.replace(/A/g, '.')
    if (force === 'water') return row.replace(/~/g, '.')
    return row.replace(/>/g, '#')
  })
}

/** A sim on the set-piece room, the way `simRulesFor('4-S')` builds one. */
export function createStormworksSim(rows: readonly string[] = LEVEL_ROWS): SimState {
  return createSim(parseLevel(rows), undefined, { momentumEcho: true })
}

const NO_INPUT: SimInput = {
  left: false,
  right: false,
  jump: false,
  jumpPressed: false,
  sprint: false,
  echoPressed: false,
}

/** The lip of beat-gale's pit: the player jumps when his box reaches this x. */
const GALE_LIP_X = 146
/** The belt (cols 48-56, x = 768..912): where to stop, hop and wait. */
const BELT_STOP_X = 800
/** Walk left off the belt only far enough that the coast stops just past its left edge (x = 768). */
const BELT_WAIT_X = 796
/** The feet window the belt accepts an Echo at: the belt top (y = 80) minus the Echo's 4 px. */
const BELT_ECHO_FEET_MIN = 75.5
const BELT_ECHO_FEET_MAX = 76
/** The saw blade row (cols 74-75, x = 1184..1216): stop short of it, cross once it is in. */
const SAW_STOP_X = 1128
const SAW_CLEAR_X = 1232

type Phase =
  | 'run'
  | 'belt-stop'
  | 'belt-hop'
  | 'belt-left'
  | 'belt-wait'
  | 'belt-jump'
  | 'belt-air'
  | 'belt-echo'
  | 'belt-leap'
  | 'saw-wait'

interface Driver {
  phase: Phase
  hopFrame: number
  echoPlaced: boolean
  sawStartFrame: number
  sawDone: boolean
  jumpFrame: number
}

/**
 * The scripted decision for one step. A small state machine keyed on the player's own x and state so
 * the same script serves every force variant without a per-row branch.
 */
export function stormworksInput(sim: SimState, driver: Driver, forces: StormworksForces): SimInput {
  const p = sim.player
  const x = p.x
  const feet = p.y + p.h

  // --- beat 4: the saw gate. Stop short of the blade row, wait until it is in, cross. ---
  if (x >= 1024) {
    if (!driver.sawDone && forces.waitForSaw) {
      if (driver.phase !== 'saw-wait') {
        driver.phase = 'saw-wait'
        driver.sawStartFrame = -1
      }
      if (x < SAW_STOP_X) return { ...NO_INPUT, right: true }
      // Coast to a stop before the blade row, then wait until the blade has gone in.
      if (driver.sawStartFrame < 0) {
        if (Math.abs(p.vx) > 0.01) return NO_INPUT
        if (sim.frames % SAW_PERIOD_F !== SAW_CUT_F) return NO_INPUT
        driver.sawStartFrame = sim.frames
      }
      if (x < SAW_CLEAR_X) return { ...NO_INPUT, right: true }
      driver.sawDone = true
      driver.phase = 'run'
    }
    return { ...NO_INPUT, right: true }
  }

  // --- beat 3: the belt. Stop on the belt, hop and place a static Echo at the one height the belt
  // takes it, wait off the belt for the Echo to reach the belt's end, then hop onto it. ---
  if (!driver.echoPlaced && x >= 768 && x < 912) {
    if (driver.phase === 'run') {
      driver.phase = 'belt-stop'
    }
    if (driver.phase === 'belt-stop') {
      if (x < BELT_STOP_X) return { ...NO_INPUT, right: true }
      // Coast to a stop on the belt (the belt carries a standing Pip 1 px/f while vx decays).
      if (Math.abs(p.vx) > 0.01) return NO_INPUT
      driver.phase = 'belt-hop'
      driver.hopFrame = 0
      return { ...NO_INPUT, jumpPressed: true, jump: true }
    }
    if (driver.phase === 'belt-hop') {
      driver.hopFrame += 1
      const jump = driver.hopFrame <= 1
      const place = p.vy > 0 && feet >= BELT_ECHO_FEET_MIN && feet <= BELT_ECHO_FEET_MAX
      if (place) {
        driver.echoPlaced = true
        driver.phase = 'belt-left'
      }
      return { ...NO_INPUT, jump, echoPressed: place }
    }
  }

  if (driver.echoPlaced && x < 1024) {
    const echo = sim.field.echoes[0]
    if (driver.phase === 'belt-left') {
      // Walk back off the belt onto the plateau so the belt does not carry the player into the pit;
      // the coast from RUN_MAX carries him the rest of the way off.
      if (x > BELT_WAIT_X) return { ...NO_INPUT, left: true }
      driver.phase = 'belt-wait'
      return NO_INPUT
    }
    if (driver.phase === 'belt-wait') {
      if (echo === undefined) return NO_INPUT
      if (echo.x >= 900) {
        driver.phase = 'belt-jump'
        driver.jumpFrame = 0
      }
      return NO_INPUT
    }
    if (driver.phase === 'belt-jump') {
      // Run right onto the belt and jump before the belt's end so the arc lands on the Echo.
      if (x >= 876) {
        driver.phase = 'belt-air'
        driver.jumpFrame = 0
        return { ...NO_INPUT, right: true, jumpPressed: true, jump: true }
      }
      return { ...NO_INPUT, right: true, jump: p.vy < 0 }
    }
    if (driver.phase === 'belt-air') {
      if (!p.grounded) {
        driver.jumpFrame += 1
        // Release right one frame after take-off: the air friction stops the arc on the Echo.
        return { ...NO_INPUT, right: driver.jumpFrame <= 1, jump: p.vy < 0 }
      }
      driver.phase = p.onPlatform ? 'belt-echo' : 'belt-jump'
      return NO_INPUT
    }
    if (driver.phase === 'belt-echo') {
      // On the Echo: run right and jump from its edge to the far ledge.
      if (!p.onPlatform) {
        driver.phase = 'belt-air'
        driver.jumpFrame = 99
        return NO_INPUT
      }
      if (x >= 928) {
        driver.phase = 'belt-leap'
        return { ...NO_INPUT, right: true, jumpPressed: true, jump: true }
      }
      return { ...NO_INPUT, right: true }
    }
    if (driver.phase === 'belt-leap') {
      return { ...NO_INPUT, right: true, jump: p.vy < 0 }
    }
  }

  // --- beat 1: the wind gap. Run at the lip and jump with right held; the wind carries the jump. ---
  if (x < 300 && p.grounded && x >= GALE_LIP_X && x < GALE_LIP_X + 4) {
    return { ...NO_INPUT, right: true, jumpPressed: true, jump: true }
  }

  // --- default: run right, holding the jump while rising so the jump is the full height. ---
  return { ...NO_INPUT, right: true, jump: p.vy < 0 }
}

/** Run the room with the scripted player. Deterministic: the same run twice gives the same result. */
export function runStormworksAutopilot(
  rows: readonly string[] = LEVEL_ROWS,
  forces: StormworksForces = ALL_FORCES,
  maxFrames = 12000,
): StormworksRun {
  const sim = createStormworksSim(rows)
  const driver: Driver = {
    phase: 'run',
    hopFrame: 0,
    echoPlaced: false,
    sawStartFrame: -1,
    sawDone: false,
    jumpFrame: 0,
  }
  const crossed: StormworksBeatId[] = []
  let frames = 0
  let sawHit = false
  while (frames < maxFrames) {
    stepSim(sim, stormworksInput(sim, driver, forces))
    frames += 1
    if (sim.forceHit) sawHit = true
    for (const [id, edge] of LEVEL_4_S_BEAT_EDGES) {
      if (sim.player.x > edge && !crossed.includes(id)) crossed.push(id)
    }
    if (sim.goalReached || sim.deaths > 0) break
  }
  return {
    won: sim.goalReached,
    died: sim.deaths > 0,
    frames,
    deaths: sim.deaths,
    crossed,
    sawHit,
  }
}
