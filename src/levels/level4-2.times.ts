import type { MedalTimes } from '../game/medals.ts'

/**
 * The careful scripted route's clear of 4-2 on the populated level: no run key, a stop before every hard spot, and a
 * wait for the crab, the eels and the fan. It is the base the medal thresholds were multiplied by the measured human
 * factor, as on every level the general autopilot cannot play. With `wholeGhostPresses` the gates open 14 and 26
 * frames sooner and the route is 26 frames faster (2164 → 2138); the stored thresholds stay as they were.
 */
export const LEVEL_4_2_AUTOPILOT_FRAMES = 2138

/**
 * The four stored 4-2 medal thresholds, in frames: author 2453, gold 3270, silver 4088, bronze 4905
 * (40.9 s, 54.5 s, 68.1 s, 81.8 s at 60 Hz). Frozen: derived from the 2164-frame base before the whole-ghost press.
 */
export const LEVEL_4_2_MEDAL_TIMES: MedalTimes = { author: 2453, gold: 3270, silver: 4088, bronze: 4905 }
