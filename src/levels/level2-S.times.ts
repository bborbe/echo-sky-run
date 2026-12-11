import { medalTimes, type MedalTimes } from '../game/medals.ts'

/**
 * The autopilot's casual clear of 2-S — the base the medal thresholds multiply by the measured human
 * factor. 906 f is the run the fun rubric measures (the same one `review/lists/d32329a/2-S.json`'s
 * strips come from), so the medals and the rubric are calibrated against one run rather than two.
 *
 * The human factor is `MEDAL_FACTOR`, measured on 1-1 from the operator's recorded casual run against
 * the 1-1 autopilot reference. It is a per-game constant, not a per-level one, so a level with no
 * operator recording yet still gets thresholds derived from its own autopilot base.
 */
export const LEVEL_2_S_AUTOPILOT_FRAMES = 906

/**
 * The four stored 2-S medal thresholds, in frames — author 1027, gold 1369, silver 1711, bronze 2054
 * (17.1 s, 22.8 s, 28.5 s, 34.2 s at 60 Hz). Silver is the autopilot's own casual pace, which is what
 * the factor means: a clean human run of the level.
 */
export const LEVEL_2_S_MEDAL_TIMES: MedalTimes = medalTimes(LEVEL_2_S_AUTOPILOT_FRAMES)
