import { medalTimes, type MedalTimes } from '../game/medals.ts'

/**
 * The scripted route's clear of 5-3 on the populated level, straight to the goal, without the Relic Coins off the way.
 * It is the base the medal thresholds multiply by the measured human factor, as on every level the general autopilot
 * cannot play.
 */
export const LEVEL_5_3_AUTOPILOT_FRAMES = 3357

/**
 * The four stored 5-3 medal thresholds, in frames: author 3805, gold 5073, silver 6341, bronze 7609
 * (63.4 s, 84.6 s, 105.7 s, 126.8 s at 60 Hz). The page puts a clean run at about 47 s (2820 f) and a normal clear at
 * about 89 s; the scripted clear measures 56.0 s. The operator's first clear of the plain room was 5:30 (330 s): a first
 * clear, not the normal time.
 *
 * The fast route is for now the careful route with 3b part 2 thrown (3357 f total): there is no faster line than the
 * careful one yet. One more pass retimes rooms 0-2 for an earlier swing in room 6; if it fails, it goes on the
 * fine-tuning list.
 */
export const LEVEL_5_3_MEDAL_TIMES: MedalTimes = medalTimes(LEVEL_5_3_AUTOPILOT_FRAMES)
