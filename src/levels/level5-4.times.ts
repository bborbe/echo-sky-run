import { medalTimes, type MedalTimes } from '../game/medals.ts'

/**
 * The scripted route's clear of 5-4 on the populated level, straight to the goal, without the Relic Coins off the way.
 * It is the base the medal thresholds multiply by the measured human factor, as on every level the general autopilot
 * cannot play. The page puts a clean run at 46.7 s (2800 f) and a normal clear at about 89 s: the scripted clear
 * measures 46.6 s (2799 f), the page's clean run.
 */
export const LEVEL_5_4_AUTOPILOT_FRAMES = 2799

/**
 * The four stored 5-4 medal thresholds, in frames: author 3172, gold 4230, silver 5287, bronze 6344
 * (52.9 s, 70.5 s, 88.1 s, 105.7 s at 60 Hz). The silver time is the page's normal clear (about 89 s).
 */
export const LEVEL_5_4_MEDAL_TIMES: MedalTimes = medalTimes(LEVEL_5_4_AUTOPILOT_FRAMES)
