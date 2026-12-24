import { medalTimes, type MedalTimes } from '../game/medals.ts'

/**
 * The scripted route's clear of 5-1 on the populated level, straight to the goal, without the two Relic Coins off the
 * way. It is the base the medal thresholds multiply by the measured human factor, as on every level the general
 * autopilot cannot play.
 */
export const LEVEL_5_1_AUTOPILOT_FRAMES = 2503

/**
 * The four stored 5-1 medal thresholds, in frames: author 2837, gold 3782, silver 4728, bronze 5673
 * (47.3 s, 63.0 s, 78.8 s, 94.6 s at 60 Hz). A new player's first smooth run of the room took 75.2 s: silver.
 */
export const LEVEL_5_1_MEDAL_TIMES: MedalTimes = medalTimes(LEVEL_5_1_AUTOPILOT_FRAMES)
