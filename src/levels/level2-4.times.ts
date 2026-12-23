import { medalTimes, type MedalTimes } from '../game/medals.ts'

/**
 * The careful scripted route's clear of 2-4 on the populated level: no run key except where an Echo must
 * be fast, a stop before every hard spot, and a wait for each container and each ship. It is the base the
 * medal thresholds multiply by the measured human factor, as on every level the general autopilot cannot
 * play.
 */
export const LEVEL_2_4_AUTOPILOT_FRAMES = 3203

/**
 * The four stored 2-4 medal thresholds, in frames: author 3630, gold 4840, silver 6050, bronze 7260
 * (60.5 s, 80.7 s, 100.8 s, 121.0 s at 60 Hz). No hand-played run is recorded on this level yet, so nothing
 * but the scripted routes has been held against them.
 */
export const LEVEL_2_4_MEDAL_TIMES: MedalTimes = medalTimes(LEVEL_2_4_AUTOPILOT_FRAMES)
