import { medalTimes, type MedalTimes } from '../game/medals.ts'

/**
 * The scripted route's clear of 5-2 on the populated level, straight to the goal, without the Relic Coins off the way.
 * It is the base the medal thresholds multiply by the measured human factor, as on every level the general autopilot
 * cannot play.
 */
export const LEVEL_5_2_AUTOPILOT_FRAMES = 2806

/**
 * The four stored 5-2 medal thresholds, in frames: author 3180, gold 4240, silver 5300, bronze 6360
 * (53.0 s, 70.7 s, 88.3 s, 106.0 s at 60 Hz). The room's page puts a clean run at about 43 s (2580 f); the scripted
 * clear measures 46.8 s.
 */
export const LEVEL_5_2_MEDAL_TIMES: MedalTimes = medalTimes(LEVEL_5_2_AUTOPILOT_FRAMES)
