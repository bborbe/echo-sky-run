import { medalTimes, type MedalTimes } from '../game/medals.ts'

/**
 * The careful scripted route's clear of 2-3 on the populated level: no run key, a stop before every hard spot,
 * and a wait for the container and the lift. It is the base the medal thresholds multiply by the measured human
 * factor, as on every level the general autopilot cannot play.
 */
export const LEVEL_2_3_AUTOPILOT_FRAMES = 3036

/**
 * The four stored 2-3 medal thresholds, in frames: author 3441, gold 4588, silver 5735, bronze 6882
 * (57.4 s, 76.5 s, 95.6 s, 114.7 s at 60 Hz). No hand-played run is recorded on this level yet, so nothing
 * but the scripted routes has been held against them.
 */
export const LEVEL_2_3_MEDAL_TIMES: MedalTimes = medalTimes(LEVEL_2_3_AUTOPILOT_FRAMES)
