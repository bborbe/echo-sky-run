// One painter per level, for the whole tree.
//
// `WorldPainter` bakes every sprite, the Echo rings and the spawn rings from a level's palette at
// construction, so a second instance is a second bake — memory and a drift risk the moment the two
// disagree about a palette. The tile-thumbnail test enforces this: exactly one module constructs a
// painter, and every caller shares it.
//
// The map renderer (`level-map.ts`) and the live renderer both go through here. The cache is keyed by
// level id, so a `test-` room and a shipped level never share a bake.

import { artKitFor } from '../levels/art-kit.ts'
import { paletteFor } from './art/palette.ts'
import { WorldPainter } from './world.ts'

const painters = new Map<string, WorldPainter>()

/** The level's own painter, baked from its palette on first use and kept for every later frame. */
export function painterForLevel(levelId: string): WorldPainter {
  let painter = painters.get(levelId)
  if (painter === undefined) {
    painter = new WorldPainter(paletteFor(levelId), artKitFor(levelId))
    painters.set(levelId, painter)
  }
  return painter
}
