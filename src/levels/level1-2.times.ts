import { medalTimes, type MedalTimes } from '../game/medals.ts'

/**
 * The autopilot's no-sprint clear of 1-2 — the base the medal thresholds multiply by the measured
 * human factor. 1-2 has no recorded designer run yet, so unlike 1-1 (`LEVEL_1_1_CASUAL_FRAMES`) there
 * is no per-level casual number to divide by: `MEDAL_FACTOR` already carries the 1-1 operator run
 * (1020 f ÷ 540 f), and applying it to this base is the guide's sanctioned route when no designer run
 * exists. Passing a designer-equivalent here as well would apply the factor twice.
 */
export const LEVEL_1_2_AUTOPILOT_FRAMES = 2112

/**
 * The four stored 1-2 medal thresholds, in frames — author 2394, gold 3191, silver 3989, bronze 4787
 * (39.9 s, 53.2 s, 66.5 s, 79.8 s at 60 Hz).
 */
export const LEVEL_1_2_MEDAL_TIMES: MedalTimes = medalTimes(LEVEL_1_2_AUTOPILOT_FRAMES)
