import { medalTimes, type MedalTimes } from '../game/medals.ts'

/**
 * The autopilot's no-sprint clear of 1-3 — the base the medal thresholds multiply by the measured
 * human factor. 1-3 has no recorded designer run yet, so the 1-1 operator run behind `MEDAL_FACTOR`
 * (1020 f ÷ 540 f) is the only human-pace measurement; applying it to this base is the guide's
 * sanctioned route when no designer run exists, and passing a designer-equivalent here as well would
 * apply the factor twice.
 */
export const LEVEL_1_3_AUTOPILOT_FRAMES = 2323

/**
 * The four stored 1-3 medal thresholds, in frames — author 2633, gold 3510, silver 4388, bronze 5265
 * (43.9 s, 58.5 s, 73.1 s, 87.8 s at 60 Hz).
 */
export const LEVEL_1_3_MEDAL_TIMES: MedalTimes = medalTimes(LEVEL_1_3_AUTOPILOT_FRAMES)
