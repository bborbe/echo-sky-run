// One painter per level, for the whole tree.
//
// `WorldPainter` bakes every sprite, the Echo rings and the spawn rings from a level's palette at
// construction, so a second instance is a second bake — memory and a drift risk the moment the two
// disagree about a palette. The tile-thumbnail test enforces this: exactly one module constructs a
// painter, and every caller shares it.
//
// The map renderer (`level-map.ts`) and the live renderer both go through here. The cache is keyed by
// level id, so a `test-` room and a shipped level never share a painter. What they do share is the sprites:
// they depend on the colours alone, and a kit's levels all have the same.

import { artKitFor } from '../levels/art-kit.ts'
import { paletteFor, type Palette } from './art/palette.ts'
import { WorldPainter, bakeSprites, type Sprites } from './world.ts'

const painters = new Map<string, WorldPainter>()

/** The baked sprites by their colours, not by the palette object: each level has a table of its own. */
const baked = new Map<string, Sprites>()

/** The sprites in a palette's colours, baked once for every level that has the same ones. */
export function spritesFor(palette: Palette): Sprites {
  const colours = JSON.stringify(palette)
  let sprites = baked.get(colours)
  if (sprites === undefined) {
    sprites = bakeSprites(palette)
    baked.set(colours, sprites)
  }
  return sprites
}

/** The level's own painter, baked from its palette on first use and kept for every later frame. */
export function painterForLevel(levelId: string): WorldPainter {
  let painter = painters.get(levelId)
  if (painter === undefined) {
    const palette = paletteFor(levelId)
    painter = new WorldPainter(palette, artKitFor(levelId), spritesFor(palette))
    painters.set(levelId, painter)
  }
  return painter
}

/** A new run starts every level's storm over: a painter is kept for the whole session, across runs. */
export function resetStorms(): void {
  for (const painter of painters.values()) painter.resetStorm()
}
