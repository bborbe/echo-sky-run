/**
 * Check K: random-input fuzz. Seeded, so a failure is reproducible from the seed alone — the physics
 * is deterministic and this driver adds no clock or `Math.random` of its own.
 *
 * Three invariants, each a way a level can be unshippable while still passing the scripted autopilot:
 *
 *   1. Pip never overlaps a solid tile — a collision resolution that can push him inside the level
 *      would strand a player the autopilot's single route never visits.
 *   2. He is never position-frozen for a long window while input is applied — the soft-lock shape,
 *      where a chamber or a corner traps him and nothing he presses moves him.
 *   3. A run never throws — a level that crashes the fixed step on one input sequence is a crash a
 *      scripted route can miss.
 *
 * It does NOT assert that every random run finishes: random input is not a player, and a level where
 * a coin-flip reaches the goal would be trivial. "The level can be finished" is the autopilot's
 * assertion, in the level's toolkit test.
 */

import { moveBox, overlapsSolid } from '../physics/collision.ts'
import { PLAYER_W, TILE } from '../physics/constants.ts'
import { createSim, stepSim, type SimInput, type SimRules, type SimState } from '../game/sim.ts'
import { roomStartSupply } from '../game/echo-rooms.ts'
import { WARP_HOLD_F } from '../echo/echo.ts'
import { isRigging, parseLevel, tileAt, type TileMap } from '../physics/tilemap.ts'

/** Runs and length. Sixteen runs of 40 s reaches the late stretch on a lucky line. */
export const FUZZ_RUNS = 16
export const FUZZ_FRAMES = 2400
/** A run of frames with no net movement that counts as stuck — 5 s of held input. */
export const FROZEN_LIMIT_F = 300
/**
 * How far Pip may drift and still count as stuck. A 12 px body in a 16 px cell can always jiggle a
 * pixel or two against a wall, so an exact-equality freeze test would never fire on the one shape it
 * exists to catch; a 3 px band is still far short of any real movement.
 */
export const FROZEN_SLACK_PX = 3

export interface FuzzOptions {
  readonly runs?: number
  readonly frames?: number
  /**
   * The level's own sim rules, built once per run: a boss in them is one run's fight, so sixteen runs
   * need sixteen.
   */
  readonly rulesFor: () => SimRules
  /**
   * Spread the runs over the level: the first begins at the start, the next at the first flag, and so on through
   * the flags and then these spots (a column, and the row his feet are at), with every flag claimed. For a level
   * a random player does not get far into. Absent begins every run at the start.
   */
  readonly spots?: readonly { readonly col: number; readonly row: number }[]
  /**
   * Real starting states, one per run (cycled): a caller that reached a room's entry through the level's own
   * route hands a fresh sim in here, so each run starts from that room's real state — its flags claimed, its lamp,
   * Echo supply and enemies as they stand. Takes the place of `spots`: a spot placed on a level with per-room Echo
   * rules inherits the last room's state (`beginAt`), which is not the room's own.
   */
  readonly entries?: readonly (() => SimState)[]
  /**
   * Also hold the Echo key for a while, long enough to cross the warp threshold (`WARP_HOLD_F`): a hold
   * with no press on it warps back to the newest Echo where the room's rule allows a warp. Off by
   * default, so every existing fuzz run keeps the exact random stream it always had.
   */
  readonly holdEcho?: boolean
  /** Sees the sim after every step: how a test reads where the runs got to. */
  readonly watch?: (sim: SimState) => void
}

export type FuzzKind = 'inside-solid' | 'frozen' | 'threw'

export interface FuzzFinding {
  readonly seed: number
  readonly frame: number
  readonly kind: FuzzKind
  readonly detail: string
}

/** A tiny seeded PRNG, so a failure is reproducible from `seed` alone. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/**
 * One random input. Every flag draws its own value, so the six choices are independent: a single
 * shared draw makes `left` and `right` mutually exclusive and the fuzz never actually moves Pip left,
 * which is exactly the input shape a soft-lock hides in.
 */
export function randomInput(rand: () => number): SimInput {
  return {
    left: rand() < 0.25,
    right: rand() < 0.75,
    jump: rand() < 0.6,
    jumpPressed: rand() < 0.35,
    sprint: rand() < 0.5,
    echoPressed: rand() < 0.1,
  }
}

/** A random input for a map with nets: Up and Down draw after the six keys, Up more often, or he never gets up one. */
export function randomClimbInput(rand: () => number): SimInput {
  return { ...randomInput(rand), up: rand() < 0.6, down: rand() < 0.15 }
}

/** True when the map holds a rope net. */
function hasNet(map: TileMap): boolean {
  for (let row = 0; row < map.rows; row++) for (let col = 0; col < map.cols; col++) if (isRigging(tileAt(map, col, row))) return true
  return false
}

/** Put Pip at place `n` of the start, the flags and `spots`, with the flags up to it claimed. */
function beginAt(sim: SimState, n: number, spots: NonNullable<FuzzOptions['spots']>): void {
  if (n === 0) return
  const spot = spots[n - 1 - sim.checkpoints.length]
  const flag = sim.checkpoints[Math.min(n, sim.checkpoints.length) - 1]
  sim.player.x = spot === undefined ? flag!.x : spot.col * TILE + (TILE - PLAYER_W) / 2
  sim.player.y = (spot === undefined ? flag!.y + TILE : spot.row * TILE) - sim.player.h
  if (flag === undefined) return
  sim.respawn = { x: flag.x, y: flag.y }
  sim.checkpoint = flag
  sim.nextCheckpointIndex = Math.min(n, sim.checkpoints.length - 1)
  sim.nextCheckpoint = sim.checkpoints[sim.nextCheckpointIndex] ?? null
  // The per-room Echo rule follows the flags already claimed: the room and its supply move on too.
  if (sim.rules.echoRooms !== undefined) {
    const claimed = Math.min(n, sim.checkpoints.length)
    sim.echoRoom = Math.min(claimed, sim.rules.echoRooms.length - 1)
    sim.echoesLeft = roomStartSupply(sim.rules.echoRooms, sim.echoRoom)
  }
}

/**
 * True when the player cannot move more than `FROZEN_SLACK_PX` in either horizontal direction.
 *
 * The frozen invariant is "nothing he presses moves him" — a chamber or a corner that traps him. Net
 * displacement alone cannot tell that from a walker who simply never picked the one direction that
 * works, which is the shape a level with an open escape beside a wall produces: parked against the
 * wall, holding right, and never choosing left for the whole window. Probing both ways through the
 * same `moveBox` the step uses (a wall, a one-way lip and the world edge all count) keeps the check
 * on its own definition. The `FROZEN_SLACK_PX` band is reused so the two halves share one tolerance,
 * and the `WELL_FIXTURE` control — a one-cell well with no horizontal escape — still fires.
 */
function trappedHorizontally(
  p: { readonly x: number; readonly y: number; readonly h: number },
  map: TileMap,
): boolean {
  const box = { x: p.x, y: p.y, w: PLAYER_W, h: p.h }
  const left = moveBox(box, -PLAYER_W * 2, 0, map)
  const gainedLeft = p.x - left.x
  const right = moveBox(box, PLAYER_W * 2, 0, map)
  const gainedRight = right.x - p.x
  return gainedLeft <= FROZEN_SLACK_PX && gainedRight <= FROZEN_SLACK_PX
}

/** Drive `rows` through seeded random-input sequences and collect every finding. */
export function fuzzLevel(rows: readonly string[], options: FuzzOptions): FuzzFinding[] {
  const runs = options.runs ?? FUZZ_RUNS
  const frames = options.frames ?? FUZZ_FRAMES
  const map = parseLevel(rows)
  // Only a map with a net draws Up and Down, so every other level keeps the random stream it always had.
  const nextInput = hasNet(map) ? randomClimbInput : randomInput
  const findings: FuzzFinding[] = []

  for (let run = 0; run < runs; run++) {
    const seed = 0x13 + run * 7919
    const rand = mulberry32(seed)
    let input = nextInput(rand)
    let framesSinceChange = 0
    // The held-Echo stretch (holdEcho only): frames left, frames held so far, and whether the hold
    // opens with a press (which spends it on placing an Echo instead of warping).
    let holdLeft = 0
    let heldF = 0
    let holdPresses = false
    // The window's anchor: the spot Pip has to leave to prove he is not stuck.
    let anchorX = Number.NaN
    let anchorY = Number.NaN
    let frozenF = 0

    try {
      const { spots, entries } = options
      const sim = entries !== undefined ? entries[run % entries.length]!() : createSim(map, undefined, options.rulesFor())
      if (entries === undefined && spots !== undefined) beginAt(sim, run % (1 + sim.checkpoints.length + spots.length), spots)
      for (let frame = 0; frame < frames; frame++) {
        // Hold an input for a stretch, then pick a new one: frame-by-frame noise is not a player.
        if (holdLeft === 0 && framesSinceChange >= 8 + Math.floor(rand() * 12)) {
          input = nextInput(rand)
          framesSinceChange = 0
          if (options.holdEcho === true && rand() < 0.4) {
            holdLeft = WARP_HOLD_F + 2 + Math.floor(rand() * 24)
            heldF = 0
            holdPresses = rand() < 0.4
          }
        }
        framesSinceChange += 1

        let step = input
        if (holdLeft > 0) {
          heldF += 1
          holdLeft -= 1
          step = { ...input, echoPressed: holdPresses && heldF === 1, echoHeldF: heldF }
        }
        stepSim(sim, step)
        options.watch?.(sim)

        const p = sim.player
        if (overlapsSolid({ x: p.x, y: p.y, w: PLAYER_W, h: p.h }, map)) {
          findings.push({ seed, frame, kind: 'inside-solid', detail: `x=${p.x} y=${p.y} h=${p.h}` })
          break
        }

        // A finished run is frozen by design: `stepSim` stops advancing once the goal is reached, so
        // continuing to step it would report the finish itself as a soft-lock.
        if (sim.goalReached) break

        // A pit death respawns Pip to a new spot; that is movement, not a freeze. A body in a
        // one-cell cage can still jiggle against its walls, so the test is net displacement, not
        // frame-to-frame equality.
        if (
          Number.isNaN(anchorX) ||
          Math.abs(p.x - anchorX) > FROZEN_SLACK_PX ||
          Math.abs(p.y - anchorY) > FROZEN_SLACK_PX
        ) {
          anchorX = p.x
          anchorY = p.y
          frozenF = 0
        } else {
          frozenF += 1
        }
        // The invariant is "nothing he presses moves him" (the soft-lock shape), not "he did not
        // press the one direction that works". A player parked against a wall with open ground on
        // the other side is free to walk out; the random walker simply did not pick that direction
        // for the whole window. Only a spot with no horizontal escape at all is a soft-lock, so the
        // freeze is confirmed against the map before it is reported. A trapped player is still
        // reported (the `WELL_FIXTURE` control has no horizontal escape on either side).
        if (frozenF > FROZEN_LIMIT_F && trappedHorizontally(p, map)) {
          findings.push({ seed, frame, kind: 'frozen', detail: `x=${p.x} y=${p.y} for ${frozenF} f` })
          break
        }
      }
    } catch (err) {
      findings.push({ seed, frame: -1, kind: 'threw', detail: String(err) })
    }
  }
  return findings
}

/**
 * The positive control: a one-cell well Pip cannot leave. Solid on both sides, a floor below and a
 * ceiling directly above his head, so nothing he presses moves him on either axis — the freeze
 * detector must fire. A check that cannot fire is worse than no check.
 */
export const WELL_FIXTURE: readonly string[] = [
  '##########',
  '#.......F#',
  '#..#.#...#',
  '#..###...#',
  '#..#S#...#',
  '##########',
]
