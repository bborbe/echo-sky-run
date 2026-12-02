import { medalTimes, type MedalTimes } from '../game/medals.ts'

/**
 * The autopilot's no-sprint clear of 1-3 — the base the medal thresholds multiply by the measured
 * human factor. 1-3 has no recorded designer run yet, so the 1-1 operator run behind `MEDAL_FACTOR`
 * (1020 f ÷ 540 f) is the only human-pace measurement; applying it to this base is the guide's
 * sanctioned route when no designer run exists, and passing a designer-equivalent here as well would
 * apply the factor twice.
 */
export const LEVEL_1_3_AUTOPILOT_FRAMES = 2069

/**
 * The four stored 1-3 medal thresholds, in frames — author 2345, gold 3126, silver 3908, bronze 4690
 * (39.1 s, 52.1 s, 65.1 s, 78.2 s at 60 Hz).
 */
export const LEVEL_1_3_MEDAL_TIMES: MedalTimes = medalTimes(LEVEL_1_3_AUTOPILOT_FRAMES)
