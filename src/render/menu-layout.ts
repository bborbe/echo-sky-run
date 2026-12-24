/**
 * The menu panels' layout, pure and DOM-free: the panel padding every screen shares, the tile view's
 * row and tile sizes, and the band the tile view leaves free at the bottom for the preview's Pip.
 *
 * The tile view shows as many rows at once as leave a band tall enough for Pip below the panel
 * (`tileVisibleRows`), so a taller catalogue scrolls instead of covering the level that plays behind
 * it. The number comes from the layout — the view height, the panel chrome, the row pitch and Pip's
 * tallest tier — never from a fixed guess. The still previews and the preview camera read the same
 * band, so the drawn panel and the Pip kept clear of it cannot disagree.
 */
import { SUPER_H, TILE } from '../physics/constants.ts'
import { VIEW_H } from './camera.ts'

/** Padding inside every menu panel, above the heading and below the hint. */
export const PANEL_PAD_TOP = 9
export const PANEL_PAD_BOTTOM = 9

/** The tile view's tile boxes: a wide crop of the level's hero spot over its label. */
export const TILE_W = 44
export const TILE_H = 26
export const TILE_GAP = 6
/** The selected tile's frame outside its own rim, and the dark line around that frame. */
export const SELECT_FRAME = 2
export const SELECT_LINE = 1
/** Both leave the selected tile's frame two pixels of air, to the heading above it and to the next one. */
export const TILE_ROW_H = TILE_H + SELECT_FRAME + SELECT_LINE + 2
export const SET_HEADING_H = 12
/** One world row's pitch in the tile view: its set heading and its tiles. */
export const TILE_ROW_PITCH = SET_HEADING_H + TILE_ROW_H
/** How solid the tile view's box is: the level that plays behind it shows through. Every other box is solid. */
export const TILES_BOX_ALPHA = 0.8
/** The thumbnail's box inside a tile's rim, and the label line beneath it. */
export const THUMB_X = 2
export const THUMB_Y = 2
export const THUMB_W = TILE_W - 4
export const THUMB_H = 15
/** The label's top edge: one pixel under the thumbnail, two above the rim. */
export const LABEL_Y = THUMB_Y + THUMB_H
/** How far a locked tile's thumbnail fades into the panel: darker, so the tile reads unstartable. */
export const LOCKED_THUMB_ALPHA = 0.45

/** The tile panel's top edge on the view: the panel sits at the top, leaving the band below for Pip. */
export const TILE_PANEL_TOP = 2
/** The panel's fixed chrome around the rows: heading, hint and padding. */
export const TILE_PANEL_CHROME = PANEL_PAD_TOP + 10 + 4 + 8 + 7 + PANEL_PAD_BOTTOM
/** The free band at the bottom of the tile view must hold Pip's tallest tier plus a tile of air. */
export const TILE_PIP_BAND_MIN = SUPER_H + TILE

/** How many rows the tile view shows at once, from the layout: as many as leave Pip's band free. */
export function tileVisibleRows(): number {
  let rows = 0
  while (TILE_PANEL_TOP + TILE_PANEL_CHROME + (rows + 1) * TILE_ROW_PITCH <= VIEW_H - TILE_PIP_BAND_MIN) rows += 1
  return Math.max(1, rows)
}

/** The tile panel's height for a catalogue of `rowCount` rows: it never grows past the rows shown at once. */
export function tilePanelHeight(rowCount: number): number {
  const shown = Math.min(Math.max(0, rowCount), tileVisibleRows())
  return TILE_PANEL_CHROME + shown * TILE_ROW_PITCH
}

/** The tile view's scrolling window, in logical pixels: exactly the rows shown at once. */
export function tileViewportHeight(rowCount: number): number {
  return Math.max(0, tilePanelHeight(rowCount) - TILE_PANEL_CHROME)
}

/** The band of the view the tile panel leaves free for the preview's Pip: below the tallest panel. */
export function tilePreviewBand(): { readonly top: number; readonly bottom: number } {
  return { top: TILE_PANEL_TOP + tilePanelHeight(tileVisibleRows()), bottom: VIEW_H }
}

/** Where the preview camera centres Pip: the middle of the free band. */
export function tilePreviewBandCenter(): number {
  const band = tilePreviewBand()
  return (band.top + band.bottom) / 2
}

/** True when a row's tile boxes (not only its heading) have any pixel inside the scrolling window. */
export function tileRowInView(row: number, viewport: number, offset: number): boolean {
  const top = row * TILE_ROW_PITCH + SET_HEADING_H
  return top + TILE_H > offset && top < offset + viewport
}
