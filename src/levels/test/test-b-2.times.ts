import { medalTimes, type MedalTimes } from '../../game/medals.ts'

/**
 * The recorded designer run's clear of B-2 "The Sleeping Fountain" on the populated room, straight to
 * the bell with the seven steps' Echoes, measured through the real `stepSim` (`test-b-2.route.ts`,
 * 2668 f = 44.5 s). It is the designer's own route from the paper's `pilot.ts` (the per-step `Pilot`
 * scripts in `test-b-2-route.ts`), ported to a frame-by-frame driver so the whole room runs in one sim
 * from the spawn to the bell. It is the base the medal thresholds multiply by the measured human
 * factor, as on every level the general autopilot cannot play.
 */
export const TEST_B_2_AUTOPILOT_FRAMES = 2668

/**
 * The four stored B-2 medal thresholds, in frames: author 3024, gold 4032, silver 5040, bronze 6047
 * (50.4 s, 67.2 s, 84.0 s, 100.8 s at 60 Hz), derived from the designer run (2668 f) by `medalTimes`.
 */
export const TEST_B_2_MEDAL_TIMES: MedalTimes = medalTimes(TEST_B_2_AUTOPILOT_FRAMES)
