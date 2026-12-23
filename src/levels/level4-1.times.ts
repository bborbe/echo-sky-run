import { medalTimes, type MedalTimes } from '../game/medals.ts'

/**
 * The careful scripted route's clear of 4-1 on the populated level: no run key, the first ride taken, a stop
 * before every hard spot, and a wait for the fan, the turtle and the Gust-Wing. It is the base the medal
 * thresholds multiply by the measured human factor, as on every level the general autopilot cannot play.
 */
export const LEVEL_4_1_AUTOPILOT_FRAMES = 3116

/**
 * The four stored 4-1 medal thresholds, in frames: author 3531, gold 4709, silver 5886, bronze 7063
 * (58.9 s, 78.5 s, 98.1 s, 117.7 s at 60 Hz).
 */
export const LEVEL_4_1_MEDAL_TIMES: MedalTimes = medalTimes(LEVEL_4_1_AUTOPILOT_FRAMES)
