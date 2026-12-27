import { medalTimes, type MedalTimes } from '../game/medals.ts'

/**
 * The scripted route's no-sprint clear of 1-1 — the base the medal thresholds multiply by the
 * measured human factor. First Flight turns round and rides the mill, so the general autopilot cannot
 * play it; its automatic clear is `runLevel11Route` (1548 f), and the route is the run the base is
 * read from. The casual baseline is the recorded First Flight run in `level1-1.test.ts` (1792 f),
 * played on the populated level. `MEDAL_FACTOR` already carries the 1-1 operator run
 * (1020 f ÷ 540 f), so applying it to this base is the project's derivation, not a hand-picked time.
 */
export const LEVEL_1_1_AUTOPILOT_FRAMES = 1548

/**
 * The recorded First Flight run — 1792 f at 60 Hz, no death, no sprint, four Echoes and the three
 * stomps on the way home — frozen as the input stream `RUN` in `level1-1.test.ts`. It is the casual
 * baseline the route is compared against.
 */
export const LEVEL_1_1_CASUAL_FRAMES = 1792

/**
 * The four stored 1-1 medal thresholds, in frames — author 1754, gold 2339, silver 2924, bronze 3509
 * (29.2 s, 39.0 s, 48.7 s, 58.5 s at 60 Hz), derived from the route clear (1548 f) by `medalTimes`.
 */
export const LEVEL_1_1_MEDAL_TIMES: MedalTimes = medalTimes(LEVEL_1_1_AUTOPILOT_FRAMES)
