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
  | { readonly kind: 'cottage'; readonly col: number; readonly floorRow: number; readonly tiles: number; readonly height: number; readonly roof: 'red' | 'slate' }
  | { readonly kind: 'room'; readonly col: number; readonly floorRow: number; readonly tiles: number; readonly height: number; readonly style: 'plaster' | 'vault' }
  | { readonly kind: 'barrels'; readonly col: number; readonly floorRow: number; readonly count: number }
  | { readonly kind: 'sacks'; readonly col: number; readonly floorRow: number; readonly count: number }
  | { readonly kind: 'signpost'; readonly col: number; readonly floorRow: number; readonly points: 'left' | 'right' }
  | { readonly kind: 'winch'; readonly col: number; readonly floorRow: number }
  | ArchSpan

/**
 * The chain from an Echo switch to the gate it lifts, as corner points in tiles: the first is the
 * switch, the last the gate. It lights up and runs while the gate at `door` is held open, so the pair
 * is one thing on the screen.
 */
export interface ChainRun {
  readonly door: { readonly col: number; readonly row: number }
  readonly points: readonly (readonly [col: number, row: number])[]
}

/** A turning cog of the mill's gearing, painted on a house's back wall: its hub in tiles, its reach in px. */
export interface Cog {
  readonly col: number
  readonly row: number
  readonly reach: number
  readonly turns: 'left' | 'right'
}

/** A mill's water wheel, painted behind the terrain, and the flume that feeds it from `flumeTo`. */
export interface WaterWheel {
  readonly col: number
  readonly row: number
  readonly flumeTo: number
}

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

export interface ArtKit {
  readonly name: ArtKitName
  readonly horizon?: Horizon
  /** Solid tiles built of mill stone rather than earth: staircases, landings, walls. */
  readonly stone?: readonly TileRegion[]
  readonly decor?: readonly Decor[]
  readonly chains?: readonly ChainRun[]
  readonly wheels?: readonly WaterWheel[]
  readonly cogs?: readonly Cog[]
}

/** The kit a level or test room declares, or undefined for the original look. */
export function artKitFor(levelId: string): ArtKit | undefined {
  return findLevel(levelId)?.artKit ?? findTestRoom(levelId)?.artKit
}
