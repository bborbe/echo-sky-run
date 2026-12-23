import { medalTimes, type MedalTimes } from '../game/medals.ts'

/**
 * The careful scripted route's clear of 2-2 on the populated level: slow Echoes at the practice ride and
 * the moment, the run key only where a jump needs it. It is the base the medal thresholds multiply by the
 * measured human factor, as on every level the general autopilot cannot play.
 */
export const LEVEL_2_2_AUTOPILOT_FRAMES = 2071

/**
 * The four stored 2-2 medal thresholds, in frames: author 2347, gold 3130, silver 3912, bronze 4694
 * (39.1 s, 52.2 s, 65.2 s, 78.2 s at 60 Hz). No hand-played run is recorded on this level yet, so nothing
 * but the scripted routes has been held against them.
 */
export const LEVEL_2_2_MEDAL_TIMES: MedalTimes = medalTimes(LEVEL_2_2_AUTOPILOT_FRAMES)
