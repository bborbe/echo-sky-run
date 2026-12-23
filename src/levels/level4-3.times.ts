import { medalTimes, type MedalTimes } from '../game/medals.ts'

/**
 * The careful scripted route's clear of 4-3 on the populated level: no run key, a stop before every hard spot, and a
 * wait for the saws and the lift. It is the base the medal thresholds multiply by the measured human factor, as on
 * every level the general autopilot cannot play.
 */
export const LEVEL_4_3_AUTOPILOT_FRAMES = 1401

/**
 * The four stored 4-3 medal thresholds, in frames: author 1588, gold 2117, silver 2646, bronze 3176
 * (26.5 s, 35.3 s, 44.1 s, 52.9 s at 60 Hz).
 */
export const LEVEL_4_3_MEDAL_TIMES: MedalTimes = medalTimes(LEVEL_4_3_AUTOPILOT_FRAMES)
