import { medalTimes, type MedalTimes } from '../../game/medals.ts'

/**
 * The recorded designer run's clear of B-1 "The Bell Stair" on the populated room, straight to the bell
 * with the seven steps' Echoes, measured through the real `stepSim` (`test-b-1.route.ts`, 2587 f =
 * 43.1 s). The designer's paper route (`~/.local/share/echo-sky-run-plain-rooms/b-1/route.mjs`) was
 * modelled at 2405-2409 f; the engine's own step read 2382 f before step 3's low corridor was made
 * jitter-safe (the route waits on the flag's floor for the corridor's Dream-Eater, so the Echo is left
 * only when it is needed). It is the base the medal thresholds multiply by the measured human factor,
 * as on every level the general autopilot cannot play.
 */
export const TEST_B_1_AUTOPILOT_FRAMES = 2587

/**
 * The four stored B-1 medal thresholds, in frames: author 2932, gold 3909, silver 4887, bronze 5864
 * (48.9 s, 65.2 s, 81.5 s, 97.7 s at 60 Hz), derived from the designer run (2587 f) by `medalTimes`.
 * The normal clear — silver — is 81.5 s, inside the designer's 75 to 84 s estimate; bronze is 98 s.
 */
export const TEST_B_1_MEDAL_TIMES: MedalTimes = medalTimes(TEST_B_1_AUTOPILOT_FRAMES)
