import type { SimInput, SimRules } from '../game/sim.ts'
import { anyRoomWarp } from '../game/echo-rooms.ts'
import { createSim, stepSim } from '../game/sim.ts'
import {
  CHASER_BOT,
  CRATE_CRAB,
  GEAR_GOOMBA,
  GLOW_BAT,
  GUST_WING,
  HOOK_GULL,
  HOOK_GULL_ON_NET,
  MIRROR_SLIME,
  parseLevel,
  QUESTION,
  RIGGING,
  SPIKE_BEETLE,
  STEAM_TURTLE,
  type TileMap,
  DREAM_EATER,
  } from '../physics/tilemap.ts'
import { runAutopilot, type AutopilotRun } from '../toolkit/autopilot.ts'
import type { LevelToolkitProfile } from '../toolkit/level.ts'
import { decodeInputs, encodeInputs } from './replay-format.ts'
import { replayLocked } from './replay-lock.ts'

/** The state a recorded run finished in — every field a physics change would move. */
export interface RecordedFinish {
  readonly x: number
  readonly y: number
  readonly vx: number
  readonly vy: number
  readonly score: number
  readonly deaths: number
}

/**
 * Where a recorded run crossed one of the level's declared section bounds. It is the per-section
 * checkpoint the lock check reads: a divergence is reported against the section it happened in,
 * rather than only against the level's final frame.
 */
export interface RecordedSection {
  /** Index into the level's `sectionBounds`. */
  readonly index: number
  /** The x pixel this section ends at. */
  readonly bound: number
  /** The frame the player first reached `bound`, or `null` when the run never did. */
  readonly frame: number | null
}

/**
 * A recorded run: the input stream that produced it, how many frames it took, and the exact state
 * on the frame the flag was touched. This is the shape `level1-1.replay.ts` is frozen as, so a
 * recorder that produces it is what makes the fixture regenerable.
 */
export interface RecordedRun {
  /** Per-frame input, RLE-encoded as `<count>x<code>` runs. */
  readonly inputs: string
  /** Frames the run took to touch the flag. */
  readonly frames: number
  /** The exact state on the frame the flag was touched. */
  readonly finish: RecordedFinish
  /**
   * The frame each declared section bound was crossed at, in bound order. Omitted when the level
   * declares no `sectionBounds`, so a fixture without them keeps its existing shape.
   */
  readonly sections?: readonly RecordedSection[]
}

/**
 * Record a run by driving the simulation's own step function with a per-frame input plan.
 *
 * It reads nothing back from a fixture: the inputs go in, the finish comes out of the physics. That
 * is the property that makes it a recorder rather than a copy — a run it cannot reproduce is a run
 * the simulation no longer plays, which is exactly what the golden replay exists to catch.
 */
export function recordRun(
  map: TileMap,
  inputs: readonly SimInput[],
  sectionBounds: readonly number[],
  rules: SimRules,
  sectionClaimBounds: readonly number[] = [],
): RecordedRun {
  const lock = replayLocked(map, inputs, sectionBounds, rules, sectionClaimBounds)
  return {
    inputs: encodeInputs(inputs, anyRoomWarp(rules.echoRooms, rules.warp)),
    frames: lock.frames,
    finish: lock.finish,
    ...(sectionBounds.length > 0 ? { sections: lock.sections } : {}),
  }
}

/** The enemy and `?` tiles a recorded run strips; a gull in front of a net leaves the net, the same ones `level1-1.test.ts` strips. */
const STRIPPED = new Set([
  GEAR_GOOMBA, STEAM_TURTLE, SPIKE_BEETLE, GUST_WING, CHASER_BOT, CRATE_CRAB, HOOK_GULL, GLOW_BAT, MIRROR_SLIME, DREAM_EATER, QUESTION,
])

/**
 * A level's rows with its enemies and `?` blocks removed — the map a golden replay is recorded on.
 *
 * Enemies and items change a scripted run's shape, and both have their own tests; the shipped level's
 * playthrough is the browser check's job (`AGENTS.md` § Re-recording uses the enemy-free map). The
 * props stay: a piston or a windmill is deterministic, so it belongs in a frame-exact fixture.
 */
export function enemyFreeRows(rows: readonly string[]): string[] {
  return rows.map((row) => [...row].map((ch) => (STRIPPED.has(ch) ? '.' : ch === HOOK_GULL_ON_NET ? RIGGING : ch)).join(''))
}

/**
 * Record a level's golden replay: the autopilot's own input stream, played on the enemy-free map and
 * then re-derived through `recordRun`, so `frames` and `finish` come out of the physics rather than
 * out of the run that produced them.
 *
 * The encoded stream is replayed back before the fixture is returned: the format is lossy by
 * construction (it is a bit field), so a run that uses an input the encoder does not carry would
 * otherwise freeze a fixture that does not clear. That check is what makes the recorder safe for a
 * level it has never been run on.
 *
 * `play` replaces the general autopilot for a level that has its own scripted route (1-1 to 1-4).
 *
 * `rows` overrides the map the run is recorded on. The default is the enemy-free map; 3-3 passes its own
 * populated rows, because its Mirror-Slimes are the level's mechanism: with them stripped, step 5's plate
 * cannot be held while Pip goes round to the gate, so the level cannot be cleared at all.
 *
 * Throws when the autopilot cannot clear the enemy-free map: a level with no recorded clear has no
 * golden replay to freeze, and a fixture written from a losing run would pin a broken state.
 */
export function recordLevelRun(
  profile: LevelToolkitProfile,
  play: (rows: readonly string[], record: SimInput[]) => AutopilotRun = (rows, record) =>
    runAutopilot({ ...profile, rows }, { record }),
  rows: readonly string[] = enemyFreeRows(profile.rows),
): RecordedRun {
  const inputs: SimInput[] = []
  const run = play(rows, inputs)
  if (!run.won || run.deaths > 0) {
    throw new Error(`level ${profile.id}: the autopilot does not clear the enemy-free map (won=${run.won}, deaths=${run.deaths})`)
  }
  const recorded = recordRun(parseLevel(rows), inputs, profile.sectionBounds ?? [], profile.rules, profile.sectionClaimBounds ?? [])
  const replay = createSim(parseLevel(rows), undefined, profile.rules)
  for (const input of decodeInputs(recorded.inputs)) stepSim(replay, input)
  const reproduced =
    replay.goalReached &&
    replay.frames === recorded.frames &&
    replay.player.x === recorded.finish.x &&
    replay.player.y === recorded.finish.y &&
    replay.player.vx === recorded.finish.vx &&
    replay.player.vy === recorded.finish.vy
  if (!reproduced) {
    throw new Error(`level ${profile.id}: the encoded replay does not reproduce the recorded run (the format lost an input)`)
  }
  return recorded
}
