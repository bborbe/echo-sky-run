// The whole-level map: one image of a level at native scale — 16 px per tile, the size it plays —
// with column ticks, a legend, the overlays that carry the evidence, and the two SHAs that make a
// render reproducible.
//
// It exists because nothing else shows a level whole. `scripts/shots.mjs` photographs what the camera
// shows at one moment, `make agent-video` records a run, and `make review` bundles per-section strips;
// none of them lets a reader see repeated geometry, a long empty connector or a badly placed branch
// at a glance. This draws the level's own tile rows through the same `WorldPainter` the game uses, so
// the map is the real level, not a second rendering of it.
//
// Two properties are load-bearing and both come from `previewSourceForRows`:
//
//   - **Frozen props.** The source is an unstepped sim, so a piston is always at its cycle's frame 0.
//     Two renders of one build are byte-identical.
//   - **Two SHAs.** `rendererSha` names the code that drew it; `levelRev` names the revision the tile
//     rows were read from. One stamp cannot name both, because the pre-rebuild geometry predates this
//     renderer.
//
// The layout half (`cropWindows`, `tickColumns`, `stampText`, `LEGEND`, `overlayLegend`) is pure and
// unit-tested; only `renderLevelMap` touches a canvas.

import { findLevel } from '../levels/catalogue.ts'
import { simRulesFor } from '../levels/sim-rules.ts'
import { findTestRoom } from '../levels/test-rooms.ts'
import { TILE } from '../physics/constants.ts'
import { isCheckpoint } from '../physics/tilemap.ts'
import type { MapPoint, MapTrace } from '../toolkit/level-map-trace.ts'
import { paletteFor } from './art/palette.ts'
import { VIEW_H } from './camera.ts'
import { painterForLevel } from './painters.ts'
import { levelDrawMeta } from './draw-meta.ts'
import { previewSourceForRows, type PreviewSource } from './preview.ts'

/** The map's native scale: one tile is exactly the 16 px it plays at. */
export const MAP_TILE_PX = TILE

/** The column-tick strip above the level, in pixels. */
export const TICK_STRIP_H = 16
/** The legend strip below the level, in pixels. */
export const LEGEND_STRIP_H = 20
/** How many columns one section crop spans, and how many it shares with its neighbour. */
export const CROP_COLS = 120
export const CROP_OVERLAP = 10

/** One section crop: the columns it covers and where they sit in the overview. */
export interface CropWindow {
  readonly index: number
  readonly fromCol: number
  readonly toCol: number
  /** Left edge in the overview, in pixels. */
  readonly x: number
  readonly width: number
}

/**
 * The overlapping section crops of a level. Overlap is deliberate: a feature that straddles a crop's
 * edge must be whole in at least one crop, so a reader is never shown half a gap.
 */
export function cropWindows(cols: number, cropCols = CROP_COLS, overlap = CROP_OVERLAP): CropWindow[] {
  if (cols <= 0) return []
  const step = Math.max(1, cropCols - overlap)
  const windows: CropWindow[] = []
  for (let start = 0, index = 0; start < cols; index++) {
    const fromCol = start
    const toCol = Math.min(cols - 1, start + cropCols - 1)
    windows.push({ index, fromCol, toCol, x: fromCol * TILE, width: (toCol - fromCol + 1) * TILE })
    if (toCol >= cols - 1) break
    start += step
  }
  return windows
}

/** Every column the tick strip labels, 0-based, at `every`-column spacing. */
export function tickColumns(cols: number, every = 10): number[] {
  const out: number[] = []
  for (let col = 0; col < cols; col += every) out.push(col)
  return out
}

/** What each mark on the map means, in the order the legend lists them. */
export const LEGEND: readonly { readonly key: string; readonly label: string }[] = [
  { key: '#', label: 'solid' },
  { key: '=', label: 'one-way' },
  { key: 'S', label: 'spawn' },
  { key: 'F', label: 'goal' },
  { key: 'C', label: 'checkpoint' },
  { key: 'g', label: 'Gear-Goomba' },
  { key: 't', label: 'Steam-Turtle' },
  { key: 'b', label: 'Spike-Beetle' },
  { key: 'r', label: 'Chaser-Bot' },
  { key: 'p', label: 'piston' },
  { key: '?', label: '? block' },
]

/** The overlay inks: fixed, high-contrast, deliberately outside every level palette. */
export const OVERLAY_INK = {
  section: '#FFD400',
  checkpoint: '#FFD400',
  path: '#2EE6A8',
  echoPlace: '#9FE8FF',
  echoUse: '#FFFFFF',
  echoExpire: '#4FA9CC',
  deathPit: '#FF5A4D',
  deathHazard: '#B3122B',
  human: '#C77DFF',
} as const

/** Which overlays are drawn. Each is independent, so one can be toggled to prove it reaches the PNG. */
export interface MapOverlayOptions {
  readonly sections?: boolean
  readonly checkpoints?: boolean
  readonly path?: boolean
  readonly echoes?: boolean
  readonly deaths?: boolean
  readonly human?: boolean
}

/** Every overlay on — the map a reviewer reads. */
export const OVERLAY_ALL: Required<MapOverlayOptions> = {
  sections: true,
  checkpoints: true,
  path: true,
  echoes: true,
  deaths: true,
  human: true,
}

/** The evidence the overlays draw. Every field is optional: a level without a trace draws no path. */
export interface MapOverlayData {
  readonly trace?: MapTrace
  readonly deaths?: readonly { readonly x: number; readonly y: number; readonly cause: string }[]
  readonly humanPath?: readonly MapPoint[]
}

/**
 * The legend entries the enabled overlays add. Exported because the legend is the map's only index —
 * an overlay drawn but not named is one a reader has to guess at.
 */
export function overlayLegend(options: MapOverlayOptions): { key: string; label: string }[] {
  const entries: { key: string; label: string }[] = []
  if (options.sections === true) entries.push({ key: '|', label: 'section' })
  if (options.checkpoints === true) entries.push({ key: '[C]', label: 'checkpoint' })
  if (options.path === true) entries.push({ key: '~', label: 'sprint path' })
  if (options.echoes === true) entries.push({ key: '*', label: 'echo place/use/expiry' })
  if (options.deaths === true) entries.push({ key: 'x', label: 'death pit/hazard' })
  if (options.human === true) entries.push({ key: '-', label: 'human trace' })
  return entries
}

/**
 * The stamp every map carries. Both SHAs, because one is the renderer and the other is the geometry:
 * a render of `225bedf` on top of a newer renderer is a different image from the same level at HEAD.
 */
export function stampText(levelId: string, cols: number, rendererSha: string, levelRev: string): string {
  return `${levelId} · ${cols} cols · ${MAP_TILE_PX}px/tile · renderer ${rendererSha} · level ${levelRev}`
}

/** One level's rendered map and its crops. */
export interface LevelMap {
  readonly id: string
  readonly cols: number
  readonly rows: number
  readonly overview: HTMLCanvasElement
  readonly crops: readonly { readonly window: CropWindow; readonly canvas: HTMLCanvasElement }[]
}

/**
 * The level's tile rows, from the shipped catalogue or the `test-` room namespace. Returns null for an
 * id neither holds, so the caller reports it rather than drawing an empty map.
 */
export function levelRowsFor(id: string): readonly string[] | null {
  const shipped = findLevel(id)
  if (shipped !== undefined) return shipped.rows
  const room = findTestRoom(id)
  return room === undefined ? null : room.rows
}

/** The opening state the map paints, under the level's own rules, or null for an unknown id. */
export function levelMapSource(id: string): Omit<PreviewSource, 'level'> | null {
  const rows = levelRowsFor(id)
  if (rows === null) return null
  const meta = levelDrawMeta(id)
  return previewSourceForRows(rows, simRulesFor(id), {
    returnPuff: meta.returnPuff === true,
    glassCases: meta.glassCases,
    doorRattle: meta.doorRattle === true,
    signs: meta.signs,
    roomPictures: meta.roomPictures,
    holeLamps: meta.holeLamps,
    sawWarningOutline: meta.sawWarningOutline === true,
    cableEdge: meta.cableEdge === true,
  })
}

function canvasOf(width: number, height: number): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (ctx === null) throw new Error('level-map: no 2d context')
  ctx.imageSmoothingEnabled = false
  return { canvas, ctx }
}

/** The tick strip: a mark every 10 columns and its number every 20. */
function drawTicks(ctx: CanvasRenderingContext2D, cols: number, ink: { panel: string; cream: string }): void {
  ctx.fillStyle = ink.panel
  ctx.fillRect(0, 0, cols * TILE, TICK_STRIP_H)
  ctx.fillStyle = ink.cream
  ctx.font = '9px monospace'
  ctx.textBaseline = 'top'
  for (const col of tickColumns(cols)) {
    const x = col * TILE
    ctx.fillRect(x, TICK_STRIP_H - 5, 1, 5)
    if (col % 20 === 0) ctx.fillText(String(col), x + 1, 1)
  }
}

/** The legend strip: the tile keys, the enabled overlays, then the two-SHA stamp at the right. */
function drawLegend(
  ctx: CanvasRenderingContext2D,
  width: number,
  y: number,
  stamp: string,
  ink: { panel: string; cream: string },
  extra: readonly { readonly key: string; readonly label: string }[],
): void {
  ctx.fillStyle = ink.panel
  ctx.fillRect(0, y, width, LEGEND_STRIP_H)
  ctx.fillStyle = ink.cream
  ctx.font = '10px monospace'
  ctx.textBaseline = 'middle'
  let x = 4
  for (const entry of [...LEGEND, ...extra]) {
    const text = `${entry.key} ${entry.label}`
    ctx.fillText(text, x, y + LEGEND_STRIP_H / 2)
    x += ctx.measureText(text).width + 10
  }
  ctx.textAlign = 'right'
  ctx.fillText(stamp, width - 4, y + LEGEND_STRIP_H / 2)
  ctx.textAlign = 'left'
}

/** Every overlay, drawn in world coordinates inside a band the caller has already translated to. */
function drawOverlays(
  ctx: CanvasRenderingContext2D,
  tiles: readonly string[],
  cols: number,
  rows: number,
  options: MapOverlayOptions,
  data: MapOverlayData,
): void {
  const height = rows * TILE

  if (options.sections === true && data.trace !== undefined) {
    ctx.strokeStyle = OVERLAY_INK.section
    ctx.lineWidth = 1
    ctx.setLineDash([4, 4])
    ctx.fillStyle = OVERLAY_INK.section
    ctx.font = '9px monospace'
    ctx.textBaseline = 'top'
    for (const section of data.trace.sections) {
      const x = section.fromCol * TILE
      ctx.beginPath()
      ctx.moveTo(x, 0)
      ctx.lineTo(x, height)
      ctx.stroke()
      ctx.fillText(`S${section.index}`, x + 2, 2)
    }
    ctx.setLineDash([])
  }

  if (options.checkpoints === true) {
    ctx.strokeStyle = OVERLAY_INK.checkpoint
    ctx.lineWidth = 1
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        if (!isCheckpoint(tiles[row]?.[col] ?? '')) continue
        ctx.strokeRect(col * TILE - 1, row * TILE - 1, TILE + 2, TILE + 2)
      }
    }
  }

  if (options.path === true && data.trace !== undefined && data.trace.path.length > 1) {
    const points = data.trace.path
    ctx.strokeStyle = OVERLAY_INK.path
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.moveTo(points[0]!.x, points[0]!.y)
    for (const point of points) ctx.lineTo(point.x, point.y)
    ctx.stroke()
  }

  if (options.echoes === true && data.trace !== undefined) {
    for (const echo of data.trace.echoes) {
      const colour =
        echo.kind === 'place'
          ? OVERLAY_INK.echoPlace
          : echo.kind === 'use'
            ? OVERLAY_INK.echoUse
            : OVERLAY_INK.echoExpire
      ctx.strokeStyle = colour
      ctx.fillStyle = colour
      ctx.lineWidth = 1
      ctx.beginPath()
      if (echo.kind === 'place') {
        ctx.arc(echo.x, echo.y, 5, 0, Math.PI * 2)
        ctx.fill()
      } else if (echo.kind === 'use') {
        ctx.arc(echo.x, echo.y, 6, 0, Math.PI * 2)
        ctx.stroke()
      } else {
        ctx.moveTo(echo.x - 4, echo.y - 4)
        ctx.lineTo(echo.x + 4, echo.y + 4)
        ctx.moveTo(echo.x + 4, echo.y - 4)
        ctx.lineTo(echo.x - 4, echo.y + 4)
        ctx.stroke()
      }
    }
  }

  if (options.deaths === true && data.deaths !== undefined) {
    for (const death of data.deaths) {
      ctx.strokeStyle = death.cause === 'pit' ? OVERLAY_INK.deathPit : OVERLAY_INK.deathHazard
      ctx.fillStyle = ctx.strokeStyle
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.arc(death.x, death.y, 4, 0, Math.PI * 2)
      if (death.cause === 'pit') ctx.stroke()
      else ctx.fill()
    }
  }

  if (options.human === true && data.humanPath !== undefined && data.humanPath.length > 1) {
    const points = data.humanPath
    ctx.strokeStyle = OVERLAY_INK.human
    ctx.lineWidth = 2
    ctx.setLineDash([3, 3])
    ctx.beginPath()
    ctx.moveTo(points[0]!.x, points[0]!.y)
    for (const point of points) ctx.lineTo(point.x, point.y)
    ctx.stroke()
    ctx.setLineDash([])
  }
}

/**
 * Render one level's whole-level map. Returns null when the id is neither a shipped level nor a test
 * room. The overview is the full level; each crop is a `CROP_COLS`-wide window of it, ticks and legend
 * included, so a crop read alone still says which columns it shows and which build it came from.
 */
export function renderLevelMap(
  id: string,
  rendererSha: string,
  levelRev: string,
  overlays: { readonly options?: MapOverlayOptions; readonly data?: MapOverlayData } = {},
): LevelMap | null {
  const source = levelMapSource(id)
  if (source === null) return null

  const { map, state } = source
  const palette = paletteFor(id)
  const painter = painterForLevel(id)
  const ink = { panel: palette.panel, cream: palette.cream }
  const options = overlays.options ?? OVERLAY_ALL
  const data = overlays.data ?? {}

  const width = map.cols * TILE
  const height = TICK_STRIP_H + VIEW_H + LEGEND_STRIP_H
  const { canvas, ctx } = canvasOf(width, height)

  drawTicks(ctx, map.cols, ink)
  ctx.save()
  ctx.translate(0, TICK_STRIP_H)
  // `draw` clears the band it is translated into, so the tick strip above it survives.
  painter.draw(ctx, width, 0, 0, state)
  drawOverlays(ctx, map.tiles, map.cols, map.rows, options, data)
  ctx.restore()

  const stamp = stampText(id, map.cols, rendererSha, levelRev)
  drawLegend(ctx, width, TICK_STRIP_H + VIEW_H, stamp, ink, overlayLegend(options))

  const crops = cropWindows(map.cols).map((window) => {
    const crop = canvasOf(window.width, height)
    crop.ctx.drawImage(canvas, window.x, 0, window.width, height, 0, 0, window.width, height)
    // Each crop carries the stamp too: a crop is what a reviewer opens, and a stamp only on the
    // overview would leave every crop unattributable to a build.
    crop.ctx.fillStyle = ink.cream
    crop.ctx.font = '10px monospace'
    crop.ctx.textBaseline = 'middle'
    crop.ctx.textAlign = 'right'
    crop.ctx.fillText(stamp, window.width - 4, TICK_STRIP_H + VIEW_H + LEGEND_STRIP_H / 2)
    crop.ctx.textAlign = 'left'
    return { window, canvas: crop.canvas }
  })

  return { id, cols: map.cols, rows: map.rows, overview: canvas, crops }
}
