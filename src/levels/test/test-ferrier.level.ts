// Test room "THE FERRIER": level 2-B's room — the Ferrier's three rounds — with its own id so
// `?level=test-ferrier&x=80&y=306` (round 1), `&x=914&y=306` (round 2) and `&x=1810&y=306` (round 3)
// can try one round. The rows, cargo and art kit are imported from 2-B, so the room and the shipped
// level can never drift apart.
//
//   1. RIDE: a container waits for Pip at the quay and takes him to the moored ferry. Nimbus is here.
//   2. GLIDE: a low hall reaches out over the water, and a load hangs shut in front of the ferry. It lifts
//      once Pip has jumped off the pier: a slow Echo comes when it is up, a fast one runs into it.
//   3. CHASE: the ferry casts off as Pip jumps off the pier. Only a fast Echo catches her.

import { CARGO, LEVEL_2_B_ART_KIT, LEVEL_2_B_HERO, LEVEL_2_B_PATH_PX } from '../level2-B.level.ts'

export { CARGO, CARGO_INDEX, FERRIER_CLOCK, FERRIER_ROOM, LEVEL_ROWS } from '../level2-B.level.ts'

export const LEVEL_FERRIER_ID = 'test-ferrier'

/** The walked path length: the room's full width. */
export const LEVEL_FERRIER_PATH_PX = LEVEL_2_B_PATH_PX

/** The spot the tile view frames: the ferry in her first berth. */
export const LEVEL_FERRIER_HERO = LEVEL_2_B_HERO

/** Catalogue metadata: the room's id and name, the harbour kit, the Ferrier and its music. */
export const LEVEL_META = {
  id: LEVEL_FERRIER_ID,
  name: 'THE FERRIER',
  hero: LEVEL_FERRIER_HERO,
  echoMomentum: true,
  echoByRunKey: true,
  cargo: CARGO,
  artKit: LEVEL_2_B_ART_KIT,
  music: 'ferrier',
  boss: true,
  bossId: 'ferry',
} as const
