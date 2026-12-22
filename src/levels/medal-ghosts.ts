import type { GhostTrace } from '../game/ghost.ts'
import { buildGhostTrace } from '../game/ghost.ts'
import type { Medal } from '../game/medals.ts'
import type { SimInput, SimRules } from '../game/sim.ts'
import { createSim, stepSim } from '../game/sim.ts'
import type { TileMap } from '../physics/tilemap.ts'

/** A frame with nothing held: the runner stands exactly where the plan left them. */
const IDLE: SimInput = {
  left: false,
  right: false,
  jump: false,
  jumpPressed: false,
  sprint: false,
  echoPressed: false,
}

/**
 * The frame each tier's ghost aims at. `author` is the recording itself; the rest sit at the top of
 * their band (`author` ≤ 1595, `gold` 1596–2126, `silver` 2127–2658, `bronze` 2659–3189) so each
 * lands unambiguously in its own tier rather than a neighbour's.
 */
export const MEDAL_GHOST_TARGETS: Readonly<Record<Medal, number>> = {
  author: 1407,
  gold: 2126,
  silver: 2658,
  bronze: 3189,
}

/**
 * Stretch a recorded run toward a target frame count by standing still **before** it starts, then
 * trim to the frame the flag is actually touched.
 *
 * The padding is not free: standing still fills the sprint meter, so the recorded run then plays a
 * few frames faster than it did cold and the flag is reached before the padded plan ends. Slicing to
 * `sim.frames` keeps the run a real one that ends on the goal touch, with no trailing frames past
 * `goalReached` — the property that stops a padded trace impersonating a slower medal.
 *
 * `rulesFor` builds the level's own rules, a function because a boss in them is one sim's own fight.
 */
export function stretchPlan(
  map: TileMap,
  inputs: readonly SimInput[],
  targetFrames: number,
  rulesFor: () => SimRules,
): SimInput[] {
  const idleFrames = Math.max(0, targetFrames - inputs.length)
  const padded: SimInput[] = []
  for (let i = 0; i < idleFrames; i++) padded.push({ ...IDLE })
  for (const input of inputs) padded.push(input)

  const sim = createSim(map, undefined, rulesFor())
  for (const input of padded) stepSim(sim, input)
  return padded.slice(0, Math.max(1, sim.frames))
}

/** One ghost trace per medal tier, each a run that finishes inside that tier's band. */
export function buildMedalGhostTraces(
  map: TileMap,
  inputs: readonly SimInput[],
  rulesFor: () => SimRules,
): ReadonlyMap<Medal, GhostTrace> {
  const traces = new Map<Medal, GhostTrace>()
  for (const [tier, target] of Object.entries(MEDAL_GHOST_TARGETS) as [Medal, number][]) {
    traces.set(tier, buildGhostTrace(map, stretchPlan(map, inputs, target, rulesFor), rulesFor()))
  }
  return traces
}
