import { medalTimes, type MedalTimes } from '../game/medals.ts'

/**
 * The careful scripted route's clear of 2-1 on the populated level: slow Echoes, and the run key for the moment
 * alone. It is the base the medal thresholds multiply by the measured human factor, as on every level the
 * general autopilot cannot play.
 */
export const LEVEL_2_1_AUTOPILOT_FRAMES = 2039

/**
 * The four stored 2-1 medal thresholds, in frames: author 2311, gold 3081, silver 3851, bronze 4622
 * (38.5 s, 51.4 s, 64.2 s, 77.0 s at 60 Hz). No hand-played run is recorded on this level yet, so nothing but
 * the scripted routes has been held against them.
 */
export const LEVEL_2_1_MEDAL_TIMES: MedalTimes = medalTimes(LEVEL_2_1_AUTOPILOT_FRAMES)
