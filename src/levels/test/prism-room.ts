// The room both Prism Hollow looks are shown in, so that the look is the only thing that differs between
// `?level=test-prism-a` and `?level=test-prism-b`.
//
// Three screens, played from high to low and up again. The first is the postcard: Pip on a ledge at the
// top of the cavern, the ground stepping down in front of him into the hollow. The second climbs out over
// a slab on chains to an island in the middle of the drop. The third steps down once more and up to
// the goal. Two overhangs close the roof in, so the open cavern between them reads as height.
//
// One character per tile: '.' empty, '#' solid, '=' one-way slab, 'S' spawn, 'F' goal, '?' block,
// 'g' Gear-Goomba.

/** The rows both rooms load. */
export const PRISM_ROOM_ROWS: readonly string[] = [
  '######.....................########..................###########............',
  '###..........................####.......................#####...............',
  '............................................................................',
  '............................................................................',
  '............................................................................',
  '.............................................?..............................',
  '....................................====.................................F..',
  '...S.............................................===.................#######',
  '########............?............##..................................#######',
  '########.........................##......########............#####...#######',
  '#############...........##...######......########........g...#####...#######',
  '#############.........g.##...######......########...##############...#######',
  '#############....##################......########...##############...#######',
  '#############....##################......########...##############...#######',
]
