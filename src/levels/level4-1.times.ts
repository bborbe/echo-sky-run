import { medalTimes, type MedalTimes } from '../game/medals.ts'

/**
 * The careful scripted route's clear of 4-1 on the populated level: no run key, the first ride taken, a stop
 * before every hard spot, and a wait for the fan, the goomba and the Gust-Wing. It is the base the medal
 * thresholds multiply by the measured human factor, as on every level the general autopilot cannot play.
 */
export const LEVEL_4_1_AUTOPILOT_FRAMES = 3534

/**
 * The four stored 4-1 medal thresholds, in frames: author 4005, gold 5340, silver 6675, bronze 8010
 * (66.8 s, 89.0 s, 111.3 s, 133.5 s at 60 Hz).
 */
export const LEVEL_4_1_MEDAL_TIMES: MedalTimes = medalTimes(LEVEL_4_1_AUTOPILOT_FRAMES)
