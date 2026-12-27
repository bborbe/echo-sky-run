import { medalTimes, type MedalTimes } from '../game/medals.ts'

/**
 * The careful scripted route's clear of 4-3 on the populated level: no run key, a stop before every hard spot, and a
 * wait for the saws and the lift. It is the base the medal thresholds multiply by the measured human factor, as on
 * every level the general autopilot cannot play.
 */
export const LEVEL_4_3_AUTOPILOT_FRAMES = 1761

/**
 * The four stored 4-3 medal thresholds, in frames: author 1996, gold 2661, silver 3326, bronze 3992
 * (33.3 s, 44.4 s, 55.4 s, 66.5 s at 60 Hz).
 */
export const LEVEL_4_3_MEDAL_TIMES: MedalTimes = medalTimes(LEVEL_4_3_AUTOPILOT_FRAMES)
