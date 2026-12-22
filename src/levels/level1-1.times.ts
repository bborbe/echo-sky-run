import { medalTimes, type MedalTimes } from '../game/medals.ts'

/**
 * The scripted route's no-sprint clear of 1-1 — the base the medal thresholds multiply by the
 * measured human factor. First Flight turns round and rides the mill, so the general autopilot cannot
 * play it; its automatic clear is `runLevel11Route` (1407 f), and the route is the run the base is
 * read from. The casual baseline is the recorded First Flight run in `level1-1.test.ts` (1598 f),
 * played on the populated level. `MEDAL_FACTOR` already carries the 1-1 operator run
 * (1020 f ÷ 540 f), so applying it to this base is the project's derivation, not a hand-picked time.
 */
export const LEVEL_1_1_AUTOPILOT_FRAMES = 1407

/**
 * The recorded First Flight run — 1598 f at 60 Hz, no death, no sprint, three Echoes and the three
 * stomps on the way home — frozen as the input stream `RUN` in `level1-1.test.ts`. It is the casual
 * baseline the route is compared against.
 */
export const LEVEL_1_1_CASUAL_FRAMES = 1598

/**
 * The four stored 1-1 medal thresholds, in frames — author 1595, gold 2126, silver 2658, bronze 3189
 * (26.6 s, 35.4 s, 44.3 s, 53.2 s at 60 Hz), derived from the route clear (1407 f) by `medalTimes`.
 */
export const LEVEL_1_1_MEDAL_TIMES: MedalTimes = medalTimes(LEVEL_1_1_AUTOPILOT_FRAMES)
