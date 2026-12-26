import { medalTimes, type MedalTimes } from '../game/medals.ts'

/**
 * The careful scripted route's clear of 1-3 on the populated level, without a sprint: the base the medal
 * thresholds multiply by the measured human factor. The general autopilot cannot play a level that goes back
 * for its hatch, so its automatic clear is `runLevel13Route`. `MEDAL_FACTOR` already carries the 1-1 operator
 * run (1020 f ÷ 540 f), so applying it to this base is the project's derivation, not a hand-picked time.
 */
export const LEVEL_1_3_AUTOPILOT_FRAMES = 1539

/**
 * The recorded casual run: 1883 f at 60 Hz, no death, no hit, no sprint, three Echoes and the mushroom. It is
 * frozen as the input stream `RUN` in `level1-3.runs.ts`. The level's builder recorded it; it is not a run of
 * the operator's, so the rater is not given it as one.
 */
export const LEVEL_1_3_CASUAL_FRAMES = 1883

/**
 * The four stored 1-3 medal thresholds, in frames: author 1744, gold 2326, silver 2907, bronze 3488
 * (29.1 s, 38.8 s, 48.5 s, 58.1 s at 60 Hz).
 */
export const LEVEL_1_3_MEDAL_TIMES: MedalTimes = medalTimes(LEVEL_1_3_AUTOPILOT_FRAMES)
