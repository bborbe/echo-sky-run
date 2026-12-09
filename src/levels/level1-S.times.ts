import { medalTimes, type MedalTimes } from '../game/medals.ts'

/**
 * The autopilot's casual (no-sprint) clear of 1-S — the base the medal thresholds multiply by the
 * measured human factor.
 *
 * 1-S has a no-sprint clear: both Echo gaps are thirteen tiles, and a walking-pace Echo jump clears
 * each, so the casual reference is the plain no-sprint autopilot run (2403 f). The fast route holds the
 * sprint and clears in 1823 f.
 *
 * 1-S has no recorded designer run yet, so the 1-1 operator run behind `MEDAL_FACTOR` (1020 f ÷ 540 f)
 * is the human-pace measurement, exactly as 1-2, 1-3 and 1-4 use it.
 */
export const LEVEL_1_S_AUTOPILOT_FRAMES = 2403

/**
 * The four stored 1-S medal thresholds, in frames — author 2723, gold 3631, silver 4539, bronze 5447
 * (45.4 s, 60.5 s, 75.7 s, 90.8 s at 60 Hz).
 */
export const LEVEL_1_S_MEDAL_TIMES: MedalTimes = medalTimes(LEVEL_1_S_AUTOPILOT_FRAMES)
