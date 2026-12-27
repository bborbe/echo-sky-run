// Level 4-4 "EYE OF THE STORM", World 4's last linear level, the twist before the Stormwright's rig. It is the accepted room `?level=test-4-4` as a level: the same map,
// the same forces and the same clocks, with its catalogue entry, its medal table, its routes, its replay and its tests.
// The room module is the single source of the map and the kit, so the two cannot drift apart; what each step is and
// why its measures are what they are stands there.
//
//   1. updraft and saw: an Echo in the shaft is cut while the saw is out, and carries him to the ledge above.
//   2. belt and timed door: the floor before the door runs back, so he walks on the spot until it opens.
//   3. one Echo, handed from force to force: the updraft lifts it out of the chimney, the fan blows it over the gap,
//      and the belt pulls it on to the ledge with the saw.
//   4. two steps down to a stream: the stream takes him and his Echo under a wall, and the updraft behind it lifts
//      both out of the water, up to the next bank.
//   5. a high hall with windows: a breath before the eel. The second coin hangs in it, one jump from an Echo high.
//   6. stream, eel, switch and gate, all in the picture from the flag on: the Echo goes off alone to the right, under
//      a wall and past the eel to the switch, and he races back to the left, onto the gallery he came in under, and
//      through the gate.
//   7. a quiet hall with the third coin, and stairs out to the rim.
//   8. down the flood on an Echo. A block at the height of his body stops him; he hops onto it while the Echo slides
//      on below, steps down on it again, rides past the eel under a low roof and leaps from the brink to the flag.
//
// The moment is the flood: while he rides it, lightning reveals the whole works. It is scenery: it hurts nobody, and
// with reduced motion it stays calm.
import { TILE } from '../physics/constants.ts'
import type { TempestKit } from './art-kit.ts'
import { FLOOD, LEVEL_META as ROOM_META, LEVEL_ROWS as ROOM_ROWS, RIM } from './test/test-4-4.level.ts'

/** The rows the catalogue loads: the room's own rows, never copied. */
export const LEVEL_ROWS: readonly string[] = ROOM_ROWS
export const LEVEL_4_4_ROWS = LEVEL_ROWS

/** The flags' columns: before the saw's shaft, on the saw's ledge, behind the stream's wall, before the eel's stream, in the hall, and on the rim. */
export const FLAG_COLS: readonly number[] = [29, 43, 59, 83, 91, 113]

/** Where the level's sections end, in x pixels: at each flag. */
export const LEVEL_4_4_SECTION_BOUNDS: readonly number[] = FLAG_COLS.map((col) => col * TILE)

/** The spot the tile view's thumbnail is framed on: the flood, where the lightning shows the works. */
export const LEVEL_4_4_HERO = { x: (FLOOD.from + 2) * TILE, y: RIM * TILE } as const

/**
 * The room's look, with the storm of the moment: while he rides the flood, between these columns and above the
 * flood's surface, lightning lights the whole works, its bolt landing on the roof over the flood (row 10, the roof
 * tile over the block's side; row 12 is air under it). Everything else is the accepted room's own kit.
 */
const ART_KIT: TempestKit = {
  ...ROOM_META.artKit,
  storm: { fromCol: FLOOD.from, toCol: FLOOD.end, row: RIM - 5, surfaceRow: RIM },
}

/**
 * Catalogue metadata: the level's id, the name the tile view draws and the set it is grouped under. Its Echo is the
 * plain one: World 4 is about what moves it.
 */
export const LEVEL_META = {
  id: '4-4',
  name: 'EYE OF THE STORM',
  set: 'WORLD 4',
  role: 'twist',
  hero: LEVEL_4_4_HERO,
  sectionBounds: LEVEL_4_4_SECTION_BOUNDS,
  hint: ROOM_META.hint,
  hintGoneAtCol: ROOM_META.hintGoneAtCol,
  hintGoneAtGhost: ROOM_META.hintGoneAtGhost,
  signText: true,
  // What the level takes from earlier worlds, and the forces on its map: `world4.test.ts` takes each away in turn.
  combines: ['platform', 'switch-holder'],
  forces: ['updraft', 'fan', 'water', 'flowing-water', 'conveyor', 'saw-blade', 'spark-eel'],
  music: ROOM_META.music,
  artKit: ART_KIT,
} as const
