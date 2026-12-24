import { medalTimes, type MedalTimes } from '../game/medals.ts'

/**
 * The careful scripted route's clear of 4-4 on the populated level: no run key, a stop before every hard spot, and a
 * wait for the saws, the door, the fan and the eels. It is the base the medal thresholds multiply by the measured
 * human factor, as on every level the general autopilot cannot play.
 */
export const LEVEL_4_4_AUTOPILOT_FRAMES = 2602

/**
 * The four stored 4-4 medal thresholds, in frames: author 2949, gold 3932, silver 4915, bronze 5898
 * (49.2 s, 65.5 s, 81.9 s, 98.3 s at 60 Hz).
 */
export const LEVEL_4_4_MEDAL_TIMES: MedalTimes = medalTimes(LEVEL_4_4_AUTOPILOT_FRAMES)
