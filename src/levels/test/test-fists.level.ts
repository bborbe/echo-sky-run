// Test room "FISTS": the three rounds of the Clockwork Baron in the arena of levelBaron.level.ts —
// the same rows, art kit and measures, with its own id so `?level=test-fists&phase=2|3` can try a
// single round. Rules in src/boss/fists.ts (round 1 the slam, round 2 the clap, round 3 the charge),
// its entrance, pictures and fall in fists-field.ts, fists-pose.ts and fists-fall.ts, and the hints
// that teach each round in fists-hint.ts and fists-hint-show.ts. `?phase=2` and `?phase=3` start in
// those rounds (setPhase).
//
// The room is a copy of no rows: `LEVEL_ROWS`, the art kit and the hero spot are imported from 1-B,
// so the room and the shipped arena can never drift apart.

import { LEVEL_BARON_ART_KIT, LEVEL_BARON_HERO, LEVEL_BARON_PATH_PX, LEVEL_ROWS } from '../levelBaron.level.ts'

export const LEVEL_FISTS_ID = 'test-fists'

/** The rows the test-room loader reads. Every room module exports this name. */
export { LEVEL_ROWS }

/** The walked path length: the room's full width. */
export const LEVEL_FISTS_PATH_PX = LEVEL_BARON_PATH_PX

/** The spot the tile view frames: the middle of the arena, where he stands. */
export const LEVEL_FISTS_HERO = LEVEL_BARON_HERO

/** Catalogue metadata: the room's id and name, the clock room, and the FISTS boss. */
export const LEVEL_META = {
  id: LEVEL_FISTS_ID,
  name: 'FISTS',
  hero: LEVEL_FISTS_HERO,
  artKit: LEVEL_BARON_ART_KIT,
  boss: true,
  bossId: 'fists',
} as const
