import { medalTimes, type MedalTimes } from '../game/medals.ts'

/**
 * The careful scripted route's clear of 2-1 on the populated level: slow Echoes, and the run key for the moment
 * alone. It is the base the medal thresholds multiply by the measured human factor, as on every level the
 * general autopilot cannot play.
 */
export const LEVEL_2_1_AUTOPILOT_FRAMES = 1745

/**
 * The four stored 2-1 medal thresholds, in frames: author 1978, gold 2637, silver 3296, bronze 3955
 * (33.0 s, 43.9 s, 54.9 s, 65.9 s at 60 Hz). No hand-played run is recorded on this level yet, so nothing but
 * the scripted routes has been held against them.
 */
export const LEVEL_2_1_MEDAL_TIMES: MedalTimes = medalTimes(LEVEL_2_1_AUTOPILOT_FRAMES)
