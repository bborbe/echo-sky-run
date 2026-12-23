import { medalTimes, type MedalTimes } from '../game/medals.ts'

/**
 * The careful scripted route's clear of 3-3 on the populated level: a ghost before every step that asks
 * for one, with 0.6 s to react before the Echo key goes down. It is the base the medal thresholds multiply
 * by the measured human factor, as on every level the general autopilot cannot play.
 */
export const LEVEL_3_3_AUTOPILOT_FRAMES = 2449

/**
 * The four stored 3-3 medal thresholds, in frames: author 2776, gold 3701, silver 4626, bronze 5551
 * (46.3 s, 61.7 s, 77.1 s, 92.5 s at 60 Hz). The scripted clear with the real keys is 40.8 s; the plan is
 * 90 s, a first-time player is estimated at 95 to 110 s, and the owner's first clear of the plain room was
 * 2:13.7. Nothing but the scripted routes has been held against the thresholds.
 */
export const LEVEL_3_3_MEDAL_TIMES: MedalTimes = medalTimes(LEVEL_3_3_AUTOPILOT_FRAMES)
