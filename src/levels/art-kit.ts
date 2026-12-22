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

/**
 * Every kit the renderer can draw: World 1's, and the two candidate looks for World 3's Prism Hollow.
 * Once one of the two is picked, the other's name and its table entries go.
 */
export type ArtKitName = 'windmill-meadows' | PrismKitName
export type PrismKitName = 'prism-hollow-a' | 'prism-hollow-b'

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

export type CrystalTint = 'rose' | 'cyan' | 'violet'

/** One piece of Prism Hollow decoration. `floorRow` is the solid row it stands on, as in `Decor`. */
export type PrismDecor =
  /** A family of glowing mushrooms, `height` px to the tallest cap. */
  | { readonly kind: 'glowcaps'; readonly col: number; readonly floorRow: number; readonly count: number; readonly height: number }
  /** A cluster of crystals fanning up from the ground, `height` px to its tallest point. */
  | { readonly kind: 'crystals'; readonly col: number; readonly floorRow: number; readonly height: number; readonly tint: CrystalTint }
  /** The same cluster growing down out of the rock: `row` is the solid row it hangs from. */
  | { readonly kind: 'hanging-crystals'; readonly col: number; readonly row: number; readonly height: number; readonly tint: CrystalTint }
  /** A chain hanging `length` px from solid row `row`, bare or with a crystal lamp on its end. */
  | { readonly kind: 'chain'; readonly col: number; readonly row: number; readonly length: number; readonly lamp?: CrystalTint }
  /** The two chains a one-way slab hangs from, up out of the view: `row` is the slab's own row. */
  | { readonly kind: 'sling'; readonly col: number; readonly row: number; readonly tiles: number }

/** World 3's look: fractured basalt in a lightless cavern, lit by what grows there. */
export interface PrismKit {
  readonly name: PrismKitName
  readonly horizon?: Pick<Horizon, 'sink'>
  readonly decor?: readonly PrismDecor[]
}

/** A level's choice of kit. The name says which one, and so which parts the level may place. */
export type ArtKit = MeadowKit | PrismKit

/** The kit a level or test room declares, or undefined for the original look. */
export function artKitFor(levelId: string): ArtKit | undefined {
  return findLevel(levelId)?.artKit ?? findTestRoom(levelId)?.artKit
}
