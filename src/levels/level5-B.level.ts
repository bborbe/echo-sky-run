// Level 5-B "THE CLOCKMAKER", World 5's boss and the game's last level: the accepted room `?level=test-5-B` in the
// Crown of Hours. The room module is the single source of the map and its rules; this file adds the look, the music
// and the catalogue entry.
import type { CrownKit, HallWindow } from './art-kit.ts'
import { TILE } from '../physics/constants.ts'
import { CM_JOINED_LAYOUT } from '../boss/clockmaker-joined.ts'
import { CM3_WELL_FIRST } from '../boss/clockmaker.ts'
import { LEVEL_META as ROOM_META, LEVEL_ROWS as ROOM_ROWS } from './test/test-5-B.level.ts'

/**
 * The room's own rows without its sign tiles: the Crown would paint a second board on each of them, and every sign of
 * this level is an echo room's own board (`echoRooms[].sign`). A sign tile touches nothing, so the way is the same.
 */
export const LEVEL_ROWS: readonly string[] = ROOM_ROWS.map((row) => row.replaceAll('i', '.'))
export const LEVEL_5_B_ID = '5-B'

/** The first column of each of his four rooms. */
const [R1, R2, R3, R4] = CM_JOINED_LAYOUT.rooms.map((r) => r.col) as [number, number, number, number]
const FLOOR = 12

/** The tile view's picture: room 1's hammer floor with him at its end. */
export const LEVEL_5_B_HERO = { x: (R1 + 20) * TILE, y: FLOOR * TILE } as const

const arch = (col: number, row: number, tiles: number, height: number): HallWindow => ({ col, row, tiles, height, arch: true })

/** The clock tower's top: his workshop's rooms one after the other, open to the great dial. */
export const LEVEL_5_B_ART_KIT: CrownKit = {
  name: 'crown-of-hours',
  halls: [
    // The entrance and the ways between the rooms are indoors: low, quiet, nothing to learn there.
    { fromCol: 1, toCol: R1 - 1, fromRow: 7, toRow: FLOOR - 1, cornice: true, posts: [1.4], windows: [arch(7.4, 7.6, 2, 2.6)] },
    { fromCol: R1 + 30, toCol: R2 - 1, fromRow: 7, toRow: FLOOR - 1, cornice: true },
    { fromCol: R2 + 34, toCol: R3 - 1, fromRow: 7, toRow: FLOOR - 1, cornice: true },
  ],
  // Room 3's wall: ball, box and ghost pass between its bars, Pip does not. They stand as high as the swing crosses it.
  fences: [{ fromCol: R3 + CM3_WELL_FIRST, toCol: R3 + CM3_WELL_FIRST, fromRow: 6, toRow: 10 }],
  decor: [
    { kind: 'clock', col: 4.6, row: 9.2, reach: 20 },
    { kind: 'hourglass', col: R1 + 11.5, floorRow: FLOOR },
    { kind: 'banner', col: R1 + 4, row: 0.4, height: 40 },
    { kind: 'banner', col: R1 + 17, row: 0.4, height: 40 },
    { kind: 'banner', col: R2 + 30, row: 0.4, height: 40 },
    { kind: 'banner', col: R3 + 24, row: 0.4, height: 36 },
    { kind: 'hourglass', col: R4 + 30, floorRow: FLOOR },
  ],
}

export const LEVEL_META = {
  ...ROOM_META,
  id: LEVEL_5_B_ID,
  name: 'THE CLOCKMAKER',
  set: 'WORLD 5',
  role: 'exam',
  hero: LEVEL_5_B_HERO,
  artKit: LEVEL_5_B_ART_KIT,
  music: 'boss',
} as const
