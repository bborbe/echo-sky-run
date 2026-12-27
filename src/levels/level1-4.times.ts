import { medalTimes, type MedalTimes } from '../game/medals.ts'

/**
 * The careful scripted route's clear of 1-4 on the populated level, without a sprint: the base the medal
 * thresholds multiply by the measured human factor. The general autopilot cannot play a level that climbs to
 * and fro, so its automatic clear is `runLevel14Route`. `MEDAL_FACTOR` already carries the 1-1 operator run
 * (1020 f ÷ 540 f), so applying it to this base is the project's derivation, not a hand-picked time.
 */
export const LEVEL_1_4_AUTOPILOT_FRAMES = 1813

/**
 * The recorded casual run: 2170 f at 60 Hz, no death, no hit, no sprint, four Echoes and the mushroom. It is
 * frozen as the input stream `RUN` in `level1-4.runs.ts`. The level's builder recorded it; it is not a run of
 * the operator's, so the rater is not given it as one.
 */
export const LEVEL_1_4_CASUAL_FRAMES = 2170

/**
 * The four stored 1-4 medal thresholds, in frames: author 2055, gold 2740, silver 3425, bronze 4109
 * (34.2 s, 45.7 s, 57.1 s, 68.5 s at 60 Hz).
 */
export const LEVEL_1_4_MEDAL_TIMES: MedalTimes = medalTimes(LEVEL_1_4_AUTOPILOT_FRAMES)
