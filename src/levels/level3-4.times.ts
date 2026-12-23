import { medalTimes, type MedalTimes } from '../game/medals.ts'

/**
 * The careful scripted route's clear of 3-4 on the populated level: a ghost before every step that asks
 * for one, with 0.6 s to react before the Echo key goes down. It is the base the medal thresholds multiply
 * by the measured human factor, as on every level the general autopilot cannot play.
 */
export const LEVEL_3_4_AUTOPILOT_FRAMES = 1683

/**
 * The four stored 3-4 medal thresholds, in frames: author 1907, gold 2543, silver 3179, bronze 3815
 * (31.8 s, 42.4 s, 53.0 s, 63.6 s at 60 Hz). The scripted clear with the real keys is 28.1 s (1683 f);
 * a person is estimated at 77 to 91 s, and two test players took 1:43.0 (6 deaths) and 1:55.3 (1 death),
 * both slower than a person. Nothing but the scripted routes has been held against the thresholds.
 */
export const LEVEL_3_4_MEDAL_TIMES: MedalTimes = medalTimes(LEVEL_3_4_AUTOPILOT_FRAMES)
