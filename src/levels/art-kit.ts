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

/** Every kit the renderer can draw: World 1's, and Brasswater Harbour's. */
export type ArtKitName = 'windmill-meadows' | 'brasswater-harbour'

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
  | ArchSpan

/**
 * One great arch of the old aqueduct, hanging from the underside of a stone span: `row` is the last
 * solid row above it. Each side ends in a pier down to `leftFloor` / `rightFloor`, or, where none is
 * given, dies into the wall beside it.
 */
export interface ArchSpan {
  readonly kind: 'arch'
  readonly col: number
  readonly tiles: number
  readonly row: number
  readonly leftFloor?: number
  readonly rightFloor?: number
}

/** How a level stands in front of the shared horizon. */
export interface Horizon {
  /** How far the landmark hills are slid to the right, in px, so a landmark fits a gap in the terrain. */
  readonly shift?: number
  /**
   * Brings the horizon's great mill forward to the middle distance: it scrolls this fast and stands
   * there once, instead of on every copy of the hills. A level with a mill of its own uses it to have
   * the painted one gone before the real one comes into view.
   */
  readonly millFactor?: number
  /**
   * How far the hills sink on screen per px the camera stands above the level's floor. In a tall level
   * the high places then look out over the land instead of into blank haze. 0 when absent.
   */
  readonly sink?: number
}

/** World 1's look: grass, terracotta earth, and a great mill on the horizon. */
export interface MeadowKit {
  readonly name: 'windmill-meadows'
  readonly horizon?: Horizon
  /** Solid tiles built of mill stone rather than earth: staircases, landings, walls. */
  readonly stone?: readonly TileRegion[]
  readonly decor?: readonly Decor[]
}

/** One piece of dockside decoration, planted like a `Decor`. */
export type HarbourDecor =
  /** A coil of hemp rope. */
  | { readonly kind: 'rope'; readonly col: number; readonly floorRow: number }
  /** A mooring bollard; with `tiles`, a second one that far to the right and the line between them. */
  | { readonly kind: 'bollard'; readonly col: number; readonly floorRow: number; readonly tiles?: number }
  /** A line of small cargo flags strung between two poles. */
  | { readonly kind: 'flags'; readonly col: number; readonly floorRow: number; readonly tiles: number; readonly height: number }
  /** One pole with a cargo flag flying from it. */
  | { readonly kind: 'flagpole'; readonly col: number; readonly floorRow: number; readonly height: number }
  /** A brass dock lantern on a post. */
  | { readonly kind: 'lamp'; readonly col: number; readonly floorRow: number; readonly height: number }
  /** The sling and cable a one-way pallet hangs from: `row` is the pallet's own row. */
  | { readonly kind: 'hoist'; readonly col: number; readonly row: number; readonly tiles: number }
  /** The timber piles under a dock, standing in open water: `row` is the last solid row above them. */
  | { readonly kind: 'piles'; readonly col: number; readonly row: number; readonly tiles: number }

/** A rectangle of solid tiles drawn as one great cargo crate, in one of the dock's three finishes. */
export interface CargoCrate extends TileRegion {
  readonly finish: 'timber' | 'teal' | 'navy'
}

/** Brasswater Harbour's look: riveted docks over open turquoise water, an airship at its mooring. */
export interface HarbourKit {
  readonly name: 'brasswater-harbour'
  readonly horizon?: Pick<Horizon, 'sink'>
  readonly cargo?: readonly CargoCrate[]
  readonly decor?: readonly HarbourDecor[]
}

/** A level's choice of kit. The name says which one, and so which parts the level may place. */
export type ArtKit = MeadowKit | HarbourKit

/** The kit a level or test room declares, or undefined for the original look. */
export function artKitFor(levelId: string): ArtKit | undefined {
  return findLevel(levelId)?.artKit ?? findTestRoom(levelId)?.artKit
}
