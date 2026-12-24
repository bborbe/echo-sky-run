import { medalTimes, type MedalTimes } from '../game/medals.ts'

/**
 * The scripted route's clear of 5-2 on the populated level, straight to the goal, without the Relic Coins off the way.
 * It is the base the medal thresholds multiply by the measured human factor, as on every level the general autopilot
 * cannot play.
 */
export const LEVEL_5_2_AUTOPILOT_FRAMES = 2823

/**
 * The four stored 5-2 medal thresholds, in frames: author 3199, gold 4266, silver 5332, bronze 6399
 * (53.3 s, 71.1 s, 88.9 s, 106.6 s at 60 Hz). The room's page puts a clean run at about 43 s (2580 f); the scripted
 * clear measures 47.1 s.
 */
export const LEVEL_5_2_MEDAL_TIMES: MedalTimes = medalTimes(LEVEL_5_2_AUTOPILOT_FRAMES)
