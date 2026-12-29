import { medalTimes, type MedalTimes } from '../../game/medals.ts'

/**
 * The recorded designer run's clear of B-4 "The Thirteenth Hour" on the room's own rows, straight to the
 * bell with the paper's 30-frame pause at every wait, measured through the real `stepSim`
 * (`test-b-4.route.ts`, 2376 f = 39.6 s; the paper's own no-pause clear is 2016 f). It is the base the
 * medal thresholds multiply by the measured human factor, as on every level the general autopilot cannot
 * play.
 */
export const TEST_B_4_AUTOPILOT_FRAMES = 2376

/**
 * The four stored B-4 medal thresholds, in frames: author 2693, gold 3590, silver 4488, bronze 5386
 * (44.9 s, 59.8 s, 74.8 s, 89.8 s at 60 Hz), derived from the designer run (2376 f) by `medalTimes`.
 * The paper's own estimate for the paused run is 74.8 s (silver). The operator's first clear was 2:00.2
 * with 11 deaths and a fresh AI player's 1:48.7 with 3 deaths — first clears with deaths, recorded beside
 * the thresholds as on 3-3 (the owner's first clear of its plain room was 2:13.7).
 */
export const TEST_B_4_MEDAL_TIMES: MedalTimes = medalTimes(TEST_B_4_AUTOPILOT_FRAMES)
