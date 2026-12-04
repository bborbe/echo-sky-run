import { medalTimes, type MedalTimes } from '../game/medals.ts'

/**
 * The autopilot's no-sprint clear of 1-3 — the base the medal thresholds multiply by the measured
 * human factor. 1-3 has no recorded designer run yet, so the 1-1 operator run behind `MEDAL_FACTOR`
 * (1020 f ÷ 540 f) is the only human-pace measurement; applying it to this base is the guide's
 * sanctioned route when no designer run exists, and passing a designer-equivalent here as well would
 * apply the factor twice.
 */
export const LEVEL_1_3_AUTOPILOT_FRAMES = 2161

/**
 * The four stored 1-3 medal thresholds, in frames — author 2449, gold 3266, silver 4082, bronze 4898
 * (40.8 s, 54.4 s, 68.0 s, 81.6 s at 60 Hz).
 */
export const LEVEL_1_3_MEDAL_TIMES: MedalTimes = medalTimes(LEVEL_1_3_AUTOPILOT_FRAMES)
