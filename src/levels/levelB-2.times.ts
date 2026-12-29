import { medalTimes, type MedalTimes } from '../game/medals.ts'

/**
 * Level B-2 "The Sleeping Fountain": its medal table, from the accepted room's designer run — 2668 f
 * (44.5 s at 60 Hz) through the real `stepSim`, the run the B-2 toolkit pass records in
 * `test/test-b-2.times.ts`. The level and the room are the same map, so the thresholds are the same.
 */
export const LEVEL_B_2_AUTOPILOT_FRAMES = 2668

/**
 * The four B-2 medal thresholds, in frames: author 3024, gold 4032, silver 5040, bronze 6047
 * (50.4 s, 67.2 s, 84.0 s, 100.8 s at 60 Hz), derived from the designer run by `medalTimes`.
 */
export const LEVEL_B_2_MEDAL_TIMES: MedalTimes = medalTimes(LEVEL_B_2_AUTOPILOT_FRAMES)
