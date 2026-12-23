import { medalTimes, type MedalTimes } from '../game/medals.ts'

/**
 * The careful scripted route's clear of 3-2 on the populated level: a warp back at every door and the
 * wall, with 0.6 s to react before the Echo key goes down. It is the base the medal thresholds multiply
 * by the measured human factor, as on every level the general autopilot cannot play.
 */
export const LEVEL_3_2_AUTOPILOT_FRAMES = 2140

/**
 * The four stored 3-2 medal thresholds, in frames: author 2425, gold 3234, silver 4042, bronze 4851
 * (40.4 s, 53.9 s, 67.4 s, 80.8 s at 60 Hz). No hand-played run is recorded on this level yet, so nothing
 * but the scripted routes has been held against them.
 */
export const LEVEL_3_2_MEDAL_TIMES: MedalTimes = medalTimes(LEVEL_3_2_AUTOPILOT_FRAMES)
