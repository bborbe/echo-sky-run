// A scripted player for the Stormwright: the fight's own "can it be finished" test.
//
// Each frame it reads the attack the Stormwright is cycling and does the one thing that attack
// asks: stand in the wind's calm eye during `gale-sweep`, step off the water column during
// `sluice-surge` and off the blade row during `saw-row`, stay off the belt during `belt-drag`, and
// in the recovery window jump in place to stomp the weak point. It drives the real `stepSim` on the arena level, so a win here is a win in
// the game. The same script run passive (no avoiding, no jumping) is the negative baseline: a boss
// that cannot hurt the player fails it.

import { parseLevel } from '../physics/tilemap.ts'
import { createSim, stepSim, type SimInput, type SimState } from '../game/sim.ts'
import { LEVEL_ROWS } from '../levels/level4-B.level.ts'
import { createStormwrightField, type StormwrightField } from './stormwright-field.ts'
import { stormwrightCurrentAttack, stormwrightDefeated } from './stormwright.ts'

export interface StormwrightAutopilotRun {
  readonly won: boolean
  readonly hits: number
  readonly damageTaken: number
  readonly frames: number
  /** Every phase the run entered, in order — a test can read the progression off it. */
  readonly phases: readonly number[]
}

/** A sim on the arena level with a boss attached, the way `simRulesFor('4-B')` builds one. */
export function createStormwrightSim(): { sim: SimState; field: StormwrightField } {
  const field = createStormwrightField()
  const sim = createSim(parseLevel(LEVEL_ROWS), undefined, { boss: field })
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

/** The stomp spot under the weak point: box 180..192 sits inside the 176..208 weak point. */
const STOMP_X = 180
/** Where the player stands clear of the water column (176..208) during `sluice-surge`. */
const SLUICE_SAFE_X = 150

/** The one thing the fight asks for, as this frame's input. `passive` runs the negative baseline. */
export function stormwrightInput(sim: SimState, field: StormwrightField, passive: boolean): SimInput {
  if (passive) return NO_INPUT
  const p = sim.player
  const state = field.state
  if (stormwrightDefeated(state)) return NO_INPUT
  const attack = stormwrightCurrentAttack(state)
  // Windup and active frames are the danger window; recovery is when the weak point is open.
  const dangerous =
    attack !== null && state.attackFrame > 0 && state.attackFrame <= attack.windupFrames + attack.activeFrames
  // The water column and the blade row both stand at the weak point's column (176..208): step left
  // of them for those two; the wind's eye and the belt leave the stomp spot safe.
  const avoidColumn = dangerous && (attack.id === 'sluice-surge' || attack.id === 'saw-row')
  const targetX = avoidColumn ? SLUICE_SAFE_X : STOMP_X
  const dx = targetX - p.x
  const jumpPressed = !dangerous && p.grounded && Math.abs(dx) <= 6
  return {
    ...NO_INPUT,
    left: dx < -2,
    right: dx > 2,
    jump: p.vy < 0,
    jumpPressed,
  }
}

/** Run the fight with the scripted player. Deterministic: the same run twice gives the same result. */
export function runStormwrightAutopilot(maxFrames = 6000, passive = false): StormwrightAutopilotRun {
  const { sim, field } = createStormwrightSim()
  const phases: number[] = []
  let frames = 0
  let status = field.status()
  while (frames < maxFrames && status.phase < 3) {
    if (status.phase !== phases[phases.length - 1]) phases.push(status.phase)
    stepSim(sim, stormwrightInput(sim, field, passive))
    status = field.status()
    frames += 1
    if (sim.deaths > 0) break
  }
  return {
    won: status.phase >= 3,
    hits: status.hitsLanded,
    damageTaken: status.damageTaken,
    frames,
    phases,
  }
}
