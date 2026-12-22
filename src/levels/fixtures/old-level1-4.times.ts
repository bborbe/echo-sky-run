import { medalTimes, type MedalTimes } from '../../game/medals.ts'

/**
 * The autopilot's casual clear of 1-4 — the base the medal thresholds multiply by the measured human
 * factor.
 *
 * 1-4 has no no-sprint clear: a walker dies at the second intro piston (the autopilot's piston wait
 * parks him a fraction of a pixel inside the rod's column, and the descending head presses him into
 * the floor). So the casual reference is the slowest *surviving* walking-pace plan — sprint the
 * lead-in, release before the second piston, walk the remaining 268 columns
 * (`oldLevel14CasualSprintAt` in `old-level1-4.route.ts`). It clears in 2130 f.
 *
 * 1-4 has no recorded designer run yet, so the 1-1 operator run behind `MEDAL_FACTOR` (1020 f ÷ 540 f)
 * is the only human-pace measurement; applying it to this base is the guide's sanctioned route when no
 * designer run exists, and passing a designer-equivalent here as well would apply the factor twice.
 */
export const OLD_LEVEL_1_4_AUTOPILOT_FRAMES = 2130

/**
 * The four stored 1-4 medal thresholds, in frames — author 2414, gold 3219, silver 4023, bronze 4828
 * (40.2 s, 53.7 s, 67.1 s, 80.5 s at 60 Hz).
 */
export const OLD_LEVEL_1_4_MEDAL_TIMES: MedalTimes = medalTimes(OLD_LEVEL_1_4_AUTOPILOT_FRAMES)
