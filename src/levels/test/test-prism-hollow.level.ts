// Test room "PRISM HOLLOW" — World 3's art kit, music and enemies on three playable screens, loaded from
// `?level=test-prism-hollow`. The warp is on, as it is all through World 3.
//
// The room is played from high to low and up again. The first screen is the postcard: Pip on a ledge at
// the top of the cavern, the ground stepping down in front of him into the hollow. The second climbs out
// over a slab on chains to an island in the middle of the drop. The third steps down once more and up to
// the goal. Two overhangs close the roof in, so the open cavern between them reads as height.
//
// Few lights, far apart, and each one matters: a family of glowcaps or a lamp on a chain marks every
// place the ground changes height. A Glow-Bat hangs over the hollow and a Mirror-Slime rests on the last
// low floor, each in the open, where its announcement can be judged against the dark.
//
// One character per tile: '.' empty, '#' solid, '=' one-way slab, 'S' spawn, 'F' goal, '?' block,
// 'g' Gear-Goomba, 'G' Glow-Bat, 'M' Mirror-Slime.
import type { PrismKit } from '../art-kit.ts'

/** The rows the test-room loader reads. */
export const LEVEL_ROWS: readonly string[] = [
  '######.....................########..................###########............',
  '###..........................####.......................#####...............',
  '............................................................................',
  '............................................................................',
  '......................G.....................................................',
  '.............................................?..............................',
  '....................................====.................................F..',
  '...S.............................................===.................#######',
  '########............?............##..................................#######',
  '########.........................##......########............#####...#######',
  '#############...........##...######......########.........M..#####...#######',
  '#############.........g.##...######......########...##############...#######',
  '#############....##################......########...##############...#######',
  '#############....##################......########...##############...#######',
]

const ART_KIT: PrismKit = {
  name: 'prism-hollow',
  decor: [
    { kind: 'chain', col: 4.4, row: 0, length: 26, lamp: 'cyan' },
    { kind: 'glowcaps', col: 1.4, floorRow: 8, count: 4, height: 22 },
    { kind: 'glowcaps', col: 11.4, floorRow: 10, count: 3, height: 15 },
    { kind: 'crystals', col: 18.6, floorRow: 12, height: 24, tint: 'cyan' },
    { kind: 'glowcaps', col: 27, floorRow: 12, count: 5, height: 26 },

    { kind: 'chain', col: 27.6, row: 0, length: 44 },
    { kind: 'chain', col: 30.6, row: 1, length: 30, lamp: 'rose' },
    { kind: 'chain', col: 33.8, row: 0, length: 22 },
    { kind: 'glowcaps', col: 30.2, floorRow: 10, count: 3, height: 16 },
    { kind: 'sling', col: 36, row: 6, tiles: 4 },
    { kind: 'glowcaps', col: 42.4, floorRow: 9, count: 4, height: 20 },
    { kind: 'crystals', col: 47.4, floorRow: 9, height: 16, tint: 'rose' },
    { kind: 'sling', col: 49, row: 7, tiles: 3 },

    { kind: 'chain', col: 54.4, row: 0, length: 36 },
    { kind: 'chain', col: 58.2, row: 1, length: 34, lamp: 'cyan' },
    { kind: 'glowcaps', col: 53.6, floorRow: 11, count: 3, height: 14 },
    { kind: 'glowcaps', col: 63.4, floorRow: 9, count: 5, height: 24 },
    { kind: 'crystals', col: 70, floorRow: 7, height: 18, tint: 'cyan' },
    { kind: 'glowcaps', col: 74.8, floorRow: 7, count: 2, height: 16 },
  ],
}

/** The room's id and name, the kit and the music it exists to show, and World 3's warp. */
export const LEVEL_META = { id: 'test-prism-hollow', name: 'PRISM HOLLOW', warp: true, artKit: ART_KIT, music: 'world-3' } as const
