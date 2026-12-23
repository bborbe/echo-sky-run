import { medalTimes, type MedalTimes } from '../game/medals.ts'

/**
 * The careful scripted route's clear of 3-1 on the populated level: a warp back from every well, with
 * 0.6 s to react to the treasure before the Echo key goes down. It is the base the medal thresholds
 * multiply by the measured human factor, as on every level the general autopilot cannot play.
 */
export const LEVEL_3_1_AUTOPILOT_FRAMES = 1919

/**
 * The four stored 3-1 medal thresholds, in frames: author 2175, gold 2900, silver 3625, bronze 4350
 * (36.2 s, 48.3 s, 60.4 s, 72.5 s at 60 Hz). No hand-played run is recorded on this level yet, so nothing
 * but the scripted routes has been held against them.
 */
export const LEVEL_3_1_MEDAL_TIMES: MedalTimes = medalTimes(LEVEL_3_1_AUTOPILOT_FRAMES)
