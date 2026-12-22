// Test room "HOOK-GULL MOORING" — the Hook-Gull's own room in the Brasswater Harbour look, loaded
// from `?level=test-hook-gull`.
//
// The room declares the world 2 momentum Echo, so a ghost placed while running keeps Pip's speed and
// travels along the dock. The gull hovers above the middle of the dock: it ignores a standing Echo
// and a Pip on the ground, locks on to a moving Echo with a visible amber sight line, then dives
// along that Echo's projected path — so a moving ghost can be thrown out as bait.
//
// One character per tile: '.' empty, '#' solid, '=' one-way pallet, 'S' spawn, 'F' goal, 'g'
// Gear-Goomba, 'k' Hook-Gull. Docks stand at row 11, the quay at row 9.
import type { ArtKit } from '../art-kit.ts'

/** The rows the test-room loader reads. */
export const LEVEL_ROWS: readonly string[] = [
  '................................................',
  '................................................',
  '................................................',
  '................................................',
  '........................k.......................',
  '................................................',
  '..........=====.....................=====.......',
  '................................................',
  '......................................g.........',
  '....................................#######.....',
  '...S................................#######.F...',
  '################################################',
  '................................................',
  '................................................',
]

const ART_KIT: ArtKit = {
  name: 'brasswater-harbour',
  cargo: [{ fromCol: 36, toCol: 42, fromRow: 9, toRow: 11, finish: 'navy' }],
  decor: [
    { kind: 'piles', col: 0, row: 11, tiles: 36 },
    { kind: 'piles', col: 43, row: 11, tiles: 5 },

    { kind: 'rope', col: 1.4, floorRow: 11 },
    { kind: 'bollard', col: 5.2, floorRow: 11 },
    { kind: 'rope', col: 7.2, floorRow: 11 },
    { kind: 'flags', col: 12.4, floorRow: 11, tiles: 4, height: 36 },
    { kind: 'lamp', col: 18.2, floorRow: 11, height: 34 },
    { kind: 'hoist', col: 10, row: 6, tiles: 5 },
    { kind: 'hoist', col: 36, row: 6, tiles: 5 },
    { kind: 'bollard', col: 24.2, floorRow: 11, tiles: 4 },
    { kind: 'rope', col: 30.4, floorRow: 11 },
    { kind: 'flags', col: 31.6, floorRow: 11, tiles: 3.4, height: 40 },
    { kind: 'rope', col: 44.4, floorRow: 11 },
  ],
}

/** The room's id and name, the kit it shows, and the momentum Echo it needs to show the dive. */
export const LEVEL_META = {
  id: 'test-hook-gull',
  name: 'HOOK-GULL MOORING',
  artKit: ART_KIT,
  music: 'world-2',
  echoMomentum: true,
} as const
