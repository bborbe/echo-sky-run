// The runs for the goal tile of a boss level, for the test that the level ends only after the last
// hit. It plays the level's own rows under the level's own rules through the real `stepSim`.

import { parseLevel } from '../physics/tilemap.ts'
import { createSim, stepSim, type SimInput, type SimRules } from '../game/sim.ts'
import { simRulesFor } from '../levels/sim-rules.ts'

/**
 * One run for the goal from the spawn: hold right, jump at `jumpAt` for `hold` frames, and with
 * `echoAt` leave an Echo that many frames into the jump, then jump again whenever Pip stands.
 */
export interface GoalRun {
  readonly jumpAt: number
  readonly hold: number
  readonly sprint: boolean
  readonly echoAt: number | null
}

/** Long enough for the latest early end known: 2-B's, off its third Echo, at frame 311. */
const RUN_FRAMES = 330

const NO_INPUT: SimInput = {
  left: false,
  right: false,
  jump: false,
  jumpPressed: false,
  sprint: false,
  echoPressed: false,
}

/**
 * True when the run ends the level before the boss is beaten. `sealed` overrides the boss's seal.
 * `makeRules` builds the level's rules; it defaults to the level's own, and a test of a fight that no
 * longer ships on its id passes its own.
 */
export function endsEarly(
  levelId: string,
  rows: readonly string[],
  sealed: boolean,
  run: GoalRun,
  makeRules: () => SimRules = () => simRulesFor(levelId),
): boolean {
  const sim = createSim(parseLevel(rows), undefined, makeRules())
  if (sim.boss === null) throw new Error(`${levelId} has no boss`)
  const boss = Object.assign(sim.boss, { sealsGoal: sealed })
  const { jumpAt, hold, sprint, echoAt } = run
  let pressedAt = -1
  for (let f = 0; f < RUN_FRAMES; f += 1) {
    const again = echoAt !== null && pressedAt >= 0 && f > pressedAt + hold && sim.player.grounded
    const jumpPressed = f === jumpAt || again
    if (jumpPressed) pressedAt = f
    const jump = pressedAt >= 0 && f - pressedAt < hold
    const echoPressed = echoAt !== null && pressedAt >= 0 && f === pressedAt + echoAt
    stepSim(sim, { ...NO_INPUT, right: true, sprint, jump, jumpPressed, echoPressed })
    if (sim.goalReached) return !boss.defeated()
  }
  return false
}

/**
 * Every run for the goal, with and without sprint: never jumping, one jump at every second frame,
 * and jumps off Echoes.
 */
export function earlyEnds(
  levelId: string,
  rows: readonly string[],
  sealed: boolean,
  makeRules?: () => SimRules,
): { tries: number; ends: number } {
  let tries = 0
  let ends = 0
  const attempt = (run: GoalRun): void => {
    tries += 1
    if (endsEarly(levelId, rows, sealed, run, makeRules)) ends += 1
  }
  for (const sprint of [false, true]) {
    attempt({ jumpAt: -1, hold: 0, sprint, echoAt: null })
    for (let jumpAt = 0; jumpAt < 120; jumpAt += 2) {
      for (const hold of [8, 45]) attempt({ jumpAt, hold, sprint, echoAt: null })
      for (const echoAt of [12, 24, 30, 36]) attempt({ jumpAt, hold: 45, sprint, echoAt })
    }
  }
  return { tries, ends }
}
