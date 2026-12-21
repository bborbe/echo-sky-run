/**
 * Art kits: a world's shared look, opted into per level.
 *
 * A level turns a kit on by declaring `artKit` in its `LEVEL_META` — nothing else changes. A level that
 * declares none draws exactly as it did before kits existed. The kit owns the palette, the terrain
 * edges and the painted horizon; the level owns where its decoration stands, because decoration is
 * composition and composition is a level's job, never an automatic scatter.
 *
 * Decoration is art only. Nothing here reaches the simulation: a fence is not solid and a poppy does
 * not hurt.
 */
import { findLevel } from './catalogue.ts'
import { findTestRoom } from './test-rooms.ts'

/** Every kit the renderer can draw. World 1's is the first. */
export type ArtKitName = 'windmill-meadows'

/** A rectangle of whole tiles, corners inclusive. */
export interface TileRegion {
  readonly fromCol: number
  readonly toCol: number
  readonly fromRow: number
  readonly toRow: number
}

/**
 * One piece of decoration. `col` is its left edge in tiles (fractions allowed) and `floorRow` is the
 * row of the solid tile it stands on, so a piece is always planted on ground a reader can find in the
 * level's rows.
 */
export type Decor =
  | { readonly kind: 'poppies'; readonly col: number; readonly floorRow: number; readonly count: number }
  | { readonly kind: 'buttercups'; readonly col: number; readonly floorRow: number; readonly count: number }
  | { readonly kind: 'fence'; readonly col: number; readonly floorRow: number; readonly tiles: number }
  | { readonly kind: 'pinwheel'; readonly col: number; readonly floorRow: number; readonly height: number }
  | { readonly kind: 'arcade'; readonly col: number; readonly floorRow: number; readonly tiles: number; readonly height: number }

export interface ArtKit {
  readonly name: ArtKitName
  /** Solid tiles built of mill stone rather than earth: staircases, landings, walls. */
  readonly stone?: readonly TileRegion[]
  readonly decor?: readonly Decor[]
}

/** The kit a level or test room declares, or undefined for the original look. */
export function artKitFor(levelId: string): ArtKit | undefined {
  return findLevel(levelId)?.artKit ?? findTestRoom(levelId)?.artKit
}
