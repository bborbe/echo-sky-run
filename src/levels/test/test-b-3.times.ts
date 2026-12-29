import { medalTimes, type MedalTimes } from '../../game/medals.ts'

/**
 * The recorded designer run's clear of B-3 "The Clockmaker's Yard" on the populated room, straight to
 * the bell with the six steps' Echoes, measured through the real `stepSim` (`test-b-3.route.ts`,
 * 2120 f = 35.3 s). It is the designer's own route from the paper's `pilot.ts` (the per-step `Pilot`
 * scripts in `test-b-3-route.ts`), ported to a frame-by-frame driver so the whole room runs in one sim
 * from the spawn to the bell. It is the base the medal thresholds multiply by the measured human
 * factor, as on every level the general autopilot cannot play.
 */
export const TEST_B_3_AUTOPILOT_FRAMES = 2120

/**
 * The four stored B-3 medal thresholds, in frames: author 2403, gold 3204, silver 4004, bronze 4805
 * (40.0 s, 53.4 s, 66.7 s, 80.1 s at 60 Hz), derived from the designer run (2120 f) by `medalTimes`.
 */
export const TEST_B_3_MEDAL_TIMES: MedalTimes = medalTimes(TEST_B_3_AUTOPILOT_FRAMES)
