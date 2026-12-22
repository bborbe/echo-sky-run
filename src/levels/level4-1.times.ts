import { medalTimes, type MedalTimes } from '../game/medals.ts'

/**
 * The autopilot's casual (no-sprint) clear of 4-1 — the base the medal thresholds multiply by the
 * measured human factor. 4-1 has no recorded designer run yet, so the 1-1 operator run behind
 * `MEDAL_FACTOR` (1020 f ÷ 540 f) is the only human-pace measurement; applying it to this base is the
 * guide's sanctioned route when no designer run exists.
 */
export const LEVEL_4_1_AUTOPILOT_FRAMES = 490

/** The four stored 4-1 medal thresholds, in frames, from the autopilot base and `MEDAL_FACTOR`. */
export const LEVEL_4_1_MEDAL_TIMES: MedalTimes = medalTimes(LEVEL_4_1_AUTOPILOT_FRAMES)
