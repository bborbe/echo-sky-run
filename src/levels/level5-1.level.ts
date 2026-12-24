// Level 5-1 "BORROWED TIME", World 5's first level. It is the accepted room `?level=test-5-1` as a level: the same map,
// lamps, signs and rules, in World 5's look, with its catalogue entry, its medal table, its routes, its replay and its
// tests. The room module is the single source of the map; what each room is and why its measures are what they are
// stands there.
//
//   1. one lamp: a ghost is borrowed, stood on, and goes home. The first Royal Beetle is met behind glass.
//   2. the bait: the switch would take the ghost the pit needs.
//   3. beetle first: over the beetle while he is folded, and only then leave the ghost.
//   4. make it big: only the beetle with his spikes up is tall enough for the switch in the glass case.
//   5. two jumps: up to a switch nine tiles high, and down again on the same ghost.
//   6. the shell: the ghost holds the gates, and a turtle's shell goes ahead.
//   7. the gallery, the moment: the ghost on the switch is also the spring up to the golden gallery, and the way out
//      is the hatch he holds open.
import { TILE } from '../physics/constants.ts'
import type { CrownKit, HallWindow } from './art-kit.ts'
import { LEVEL_META as ROOM_META, LEVEL_ROWS as ROOM_ROWS, ROOM_5_1_COLS as C } from './test/test-5-1.level.ts'

/** The rows the catalogue loads: the room's own rows, never copied. */
export const LEVEL_ROWS: readonly string[] = ROOM_ROWS
export const LEVEL_5_1_ROWS = LEVEL_ROWS

/** The six flags' columns, one at the end of each room but the last. */
export const FLAG_COLS: readonly number[] = [C.checkpoint0, C.checkpoint1, C.checkpoint2, C.checkpoint3, C.checkpoint4, C.checkpoint5]

/** Where the level's sections end, in x pixels: at each flag. */
export const LEVEL_5_1_SECTION_BOUNDS: readonly number[] = FLAG_COLS.map((col) => col * TILE)

/** The spot the tile view's thumbnail is framed on: the gallery with its hatch. */
export const LEVEL_5_1_HERO = { x: (C.galleryFirst + 2) * TILE, y: 13 * TILE } as const

/** A window of the gallery: tall, arched, its sill two tiles over the gallery's floor. */
const arch = (col: number, tiles: number): HallWindow => ({ col, row: 3.4, tiles, height: 5.6, arch: true })

/**
 * The palace of time over the clouds. The level runs along its terraces and goes inside where the map has a roof: the
 * beetle's tunnel, the passage between the two gates, and at the end the golden gallery with its great clock, whose
 * hatch leads down into the chamber with the goal.
 */
const ART_KIT: CrownKit = {
  name: 'crown-of-hours',
  horizon: { sink: 0.06 },
  halls: [
    { fromCol: C.tunnelFirst, toCol: C.gateWallLast, fromRow: 14, toRow: 17 },
    { fromCol: C.gateD3d, toCol: C.gateDD3d, fromRow: 15, toRow: 18 },
    {
      fromCol: C.switch4.col - 3, toCol: C.nookLast, fromRow: 0, toRow: 17,
      posts: [C.switch4.col - 3, C.galleryFirst - 0.6, C.nookLast - 0.4],
      windows: [arch(C.switch4.col - 1.6, 4), arch(C.hatchFirst + 0.1, 3)],
    },
    { fromCol: C.hatchFirst, toCol: C.rightWall - 1, fromRow: 15, toRow: 17 },
  ],
  decor: [
    { kind: 'hourglass', col: 8.5, floorRow: 18 },
    { kind: 'hourglass', col: 27, floorRow: 12 },
    { kind: 'hourglass', col: 78, floorRow: 18 },
    { kind: 'hourglass', col: 101.5, floorRow: 18 },
    { kind: 'hourglass', col: 126, floorRow: 18 },
    { kind: 'hourglass', col: 145.5, floorRow: 12 },
    { kind: 'hourglass', col: 179, floorRow: 18 },
    { kind: 'clock', col: 198.4, row: 5.4, reach: 22 },
    { kind: 'banner', col: C.galleryFirst + 0.6, row: 2.4, height: 48 },
    { kind: 'banner', col: C.hatchFirst - 0.8, row: 2.4, height: 48 },
    { kind: 'plaque', col: 208, row: 15.8 },
  ],
}

/** Catalogue metadata: the level's id, the name the tile view draws and the set it is grouped under. */
export const LEVEL_META = {
  id: '5-1',
  name: ROOM_META.name,
  set: 'WORLD 5',
  role: 'intro',
  hero: LEVEL_5_1_HERO,
  sectionBounds: LEVEL_5_1_SECTION_BOUNDS,
  glassCases: ROOM_META.glassCases,
  // Look 1 (from the back plank on, before the 19-tile pit): the view shows the bank on the far side of the pit.
  // Look 2 (from two tiles before "Make it big"'s start flag on): the view shows the switch and the gate the
  // caged beetle's raised press opens, so the gate's twitch is read in the same picture as the switch.
  looks: [
    { fromCol: C.plankBackFirst, showCol: C.farFirst + 4 },
    { fromCol: C.step3b, showCol: C.gate3b + 2 },
  ],
  echoRooms: ROOM_META.echoRooms,
  music: ROOM_META.music,
  artKit: ART_KIT,
} as const
