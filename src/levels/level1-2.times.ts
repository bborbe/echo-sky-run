import { medalTimes, type MedalTimes } from '../game/medals.ts'

/**
 * The scripted route's clear of 1-2 on the populated level, without a sprint: the base the medal
 * thresholds multiply by the measured human factor. The general autopilot cannot play a level that turns
 * round, so its automatic clear is `runLevel12Route`. `MEDAL_FACTOR` already carries the 1-1 operator run
 * (1020 f ÷ 540 f), so applying it to this base is the project's derivation, not a hand-picked time.
 */
export const LEVEL_1_2_AUTOPILOT_FRAMES = 1396

/**
 * The recorded casual run: 1707 f at 60 Hz, no death, no sprint, four Echoes, a wait for the turtle and a
 * kick at it. It is frozen as the input stream `RUN` in `level1-2.test.ts`. The level's builder recorded it;
 * it is not a run of the operator's, so the rater is not given it as one.
 */
export const LEVEL_1_2_CASUAL_FRAMES = 1707

/**
 * The four stored 1-2 medal thresholds, in frames: author 1582, gold 2110, silver 2637, bronze 3164
 * (26.4 s, 35.2 s, 43.9 s, 52.7 s at 60 Hz).
 */
export const LEVEL_1_2_MEDAL_TIMES: MedalTimes = medalTimes(LEVEL_1_2_AUTOPILOT_FRAMES)
