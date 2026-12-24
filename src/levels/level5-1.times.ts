import { medalTimes, type MedalTimes } from '../game/medals.ts'

/**
 * The scripted route's clear of 5-1 on the populated level, straight to the goal, without the two Relic Coins off the
 * way. It is the base the medal thresholds multiply by the measured human factor, as on every level the general
 * autopilot cannot play.
 */
export const LEVEL_5_1_AUTOPILOT_FRAMES = 2800

/**
 * The four stored 5-1 medal thresholds, in frames: author 3173, gold 4231, silver 5289, bronze 6347
 * (52.9 s, 70.5 s, 88.2 s, 105.8 s at 60 Hz). A new player's first smooth run of the room took 75.2 s: silver.
 */
export const LEVEL_5_1_MEDAL_TIMES: MedalTimes = medalTimes(LEVEL_5_1_AUTOPILOT_FRAMES)
