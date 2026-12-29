import { FONT, GLYPH_GAP, GLYPH_H, GLYPH_W, OVERLAY_TEXT, textWidth } from './art/font.ts'
import { INK, SKY, THEMES, skyFor, type InkName } from './art/palette.ts'
import { paint } from './atlas.ts'
import { context2d } from './art-store.ts'
import { animation } from './art/catalogue.ts'
import { artKitFor } from '../levels/art-kit.ts'
import { LEVEL_CATALOGUE } from '../levels/catalogue.ts'
import { Background, preloadScenery, type NearMill } from './background.ts'
import { VIEW_CATCH_UP_F, viewShare } from './warp-fx.ts'
import { Camera, CAMERA_LEAD_X, logicalViewWidth, VIEW_H } from './camera.ts'
import { PLAYER_W, SMALL_W, TILE } from '../physics/constants.ts'
import type { TileMap } from '../physics/tilemap.ts'
import { viewSettles } from './view-rest.ts'
import { focusedLevelId, PreviewCache, PreviewCamera, tileSkyBand, type PreviewSource } from './preview.ts'
import { ghostFrameAt } from '../game/ghost.ts'
import { WorldPainter, nearMills, type WorldState } from './world.ts'
import { painterForLevel, resetStorms } from './painters.ts'
import { drawClockmakerEnding, drawFinishedMark } from './clockmaker-ending.ts'
import { clipRow, type RowBox } from '../ui/pointer.ts'
import { isVolumeRow, settingsHintFor, type GameScreen, type MenuItem } from '../ui/screens.ts'
import {
  LABEL_Y,
  LOCKED_THUMB_ALPHA,
  PANEL_PAD_BOTTOM,
  PANEL_PAD_TOP,
  SELECT_FRAME,
  SELECT_LINE,
  SET_HEADING_H,
  THUMB_H,
  THUMB_X,
  THUMB_Y,
  TILES_BOX_ALPHA,
  TILE_GAP,
  TILE_H,
  TILE_PANEL_TOP,
  TILE_ROW_PITCH,
  TILE_W,
  tilePanelHeight,
  tileViewportHeight,
} from './menu-layout.ts'
import { BONUS_LOOK, drawBonusGridBand, drawBonusMapPanel } from './bonus-look.ts'
import {
  BONUS_AREA,
  layoutMap,
  MAP_DISC_H,
  RELIC_FOUND_GLYPH,
  RELIC_MISSING_GLYPH,
  relicGlyphs,
  SECRET_EXIT_OPEN_GLYPH,
  SECRET_EXIT_SHUT_GLYPH,
  SECRET_FOUND_GLYPH,
  type MapArea,
  type MapCounts,
  type MapNode,
  type MapNodeBox,
} from '../levels/map.ts'
import type { WorldCompletion } from '../levels/completion.ts'

/**
 * The logical view height is fixed at 14 tiles. The scale is `window height / VIEW_H` and may be
 * fractional; the logical width follows from the window's aspect, so a wider window shows more of
 * the level rather than bigger pixels. Nothing is letterboxed.
 */
export { VIEW_H }

/**
 * The colours the browser check looks for on the canvases. Exported so the check asserts these
 * instead of repeating literals — a colour tweak then cannot fail the check for the wrong reason.
 * `sky` is on the painted `#sky` canvas; the rest are on the pixel `#game` canvas.
 */
export const PALETTE = {
  sky: SKY.top,
  ground: INK.earth,
  groundTop: INK.grass,
  pip: INK.fur,
  echoFill: INK.echo,
  echoOutline: INK.echoEdge,
} as const

/** Every colour the painted background uses — the Echo's dark edge must read against each one. */
export const BACKGROUND_COLOURS: readonly string[] = Object.values(SKY)

/** What the renderer draws: the world, plus the shell's menu and run numbers. */
export interface RenderState extends WorldState {
  /** The level being played, so the frame draws with that level's own palette. */
  readonly level: string
  /** The player paused, or the tab is hidden. */
  readonly paused: boolean
  readonly runSeconds: number
  /** The best time from localStorage, or null before the first finish. */
  readonly bestSeconds: number | null
  /** True when a fixed step since the last draw lost Pip's speed at once (`SimState.cameraStop`). */
  readonly cameraStop?: boolean
  /** The menu screen that is up, or null while the game plays. */
  readonly menu?: MenuView | null
  /**
   * The tile view's live run of its focused level, or null while there is none. The tile view paints
   * this instead of the cached still, so the menu shows the game rather than a photograph of it.
   */
  readonly preview?: WorldState | null
}

/** One set's tiles, for the tile view's headings. */
export interface MenuGroupView {
  readonly set: string
  readonly items: readonly MenuItem[]
  /** The world's collection totals, drawn beside its heading. Absent when the caller has none. */
  readonly completion?: WorldCompletion
  /** The row's own look: the bonus world's snow, night and lamps. Absent on every world's row. */
  readonly look?: 'thirteenth-hour'
}

/** What a menu screen shows: its rows, which one is selected, and the numbers it needs. */
export interface MenuView {
  readonly screen: Exclude<GameScreen, 'level'>
  readonly items: readonly MenuItem[]
  readonly index: number
  /** The settings screen's two sliders, 0..1. */
  readonly music: number
  readonly effects: number
  /** The results screen's run time, and the best time or null before the first finish. */
  readonly runSeconds: number
  readonly bestSeconds: number | null
  /**
   * The medal the clear earned, or null when the level has a medal table and the run missed bronze.
   * Undefined when the level has no medal table at all — then no medal line is drawn.
   */
  readonly medal?: string | null
  /**
   * True when the run started somewhere other than the level's own start (a practice start): the
   * results screen draws one short line instead of a medal, because the run records nothing.
   */
  readonly practiceStart?: boolean
  /** The results screen's per-section splits, in play order. Empty when the level has no sections. */
  readonly sections?: readonly SectionLine[]
  /**
   * The results screen's Relic Coin line: found of the coins the level places, drawn as the level
   * selection's own slots after the word COINS. Absent on a level that places none, and on every
   * other screen.
   */
  readonly coins?: { readonly found: number; readonly total: number }
  /**
   * The world this clear finished, when the finished level was the last of its own set (see
   * `isLastLevelOfWorld`). The results screen reads it for a heading and a line that make a world
   * clear read as an ending; undefined on every other clear and on every other screen.
   */
  readonly world?: string
  /**
   * The level the tile view's preview plays, when the shell knows it rather than reading the selected
   * row: the last tile selected while SETTINGS has the focus, and the tile behind the settings screen
   * opened from the level selection. Absent on every other screen.
   */
  readonly previewLevel?: string | null
  /**
   * The footer line the tile view and the map draw instead of their own hint, when the shell has one:
   * the test-only `?bonus=1` preview says on one line that nothing it shows is saved. Absent on every
   * ordinary page.
   */
  readonly hint?: string
  /**
   * True when the settings screen was opened from the level selection: the renderer draws the tile
   * view's preview backdrop behind the settings panel instead of the running level. Absent otherwise.
   */
  readonly tileBackdrop?: boolean
  /** The tile view's sets, in drawing order. Absent on every other screen. */
  readonly groups?: readonly MenuGroupView[]
  /** The tile view's vertical scroll, in logical pixels, kept by the shell so the wheel can move it. */
  readonly tileScroll?: number
  /** Seconds into The Clockmaker's ending, while the `clockending` screen is up. */
  readonly endingClock?: number
  /** The control names the menu hints show: the controls key, the back key, and the device. */
  readonly keys?: { readonly controls: string; readonly back: string; readonly pad?: boolean }
  /** True while a rebind row waits for a key press: the footer names the cancel keys. */
  readonly capturing?: boolean
  /**
   * True once The Clockmaker is beaten: the tile screen draws the finished mark by its title and on
   * the finished level's tile (`finishedNode`), the screen a normal player really sees.
   */
  readonly finished?: boolean
  /** The finished level's id: the tile that carries the finished mark on the tile screen. */
  readonly finishedNode?: string
  /**
   * The overworld map, when the tile screen is showing the map (`?map=1`) rather than the catalogue
   * grid. The nodes come from the save, so an unlock or a new best time shows on the next frame.
   */
  readonly map?: {
    readonly nodes: readonly MapNode[]
    /** The world the nodes are of: its spots and its trail; World 1 when absent. */
    readonly area?: MapArea
    readonly counts: MapCounts
    /** The title drawn over the map; World 1's own heading when absent. */
    readonly heading?: string
    /** True once The Clockmaker is beaten: the finished mark sits by the title and on the last level's tile. */
    readonly finished?: boolean
    /** The finished level's node id: the tile the finished mark sits on. */
    readonly finishedNode?: string
    /** True when every world-1 level is cleared, so the map draws its 100 % marker. */
    readonly cleared?: boolean
    /**
     * The drawn world's collection totals — Relic Coins and secret exits — for the header's `n/m`.
     * Absent on a caller that has no catalogue to measure against.
     */
    readonly completion?: WorldCompletion
    /** True when every world has collected everything, so the map draws its bonus-world line. */
    readonly bonusUnlocked?: boolean
    /**
     * Which way the bonus area steps off this map, when it can: `in` draws a clickable arrow at the
     * right edge (the base area steps into the bonus area), `out` one at the left edge (B-1 steps
     * back). Absent when the bonus world is locked — then no arrow is drawn and no click answers.
     */
    readonly bonusStep?: 'in' | 'out'
    /**
     * "Does this node's level hold a secret exit, and has it been found?" — `null` for a level with
     * none, so only the levels that carry one grow a marker. Resolved by the caller because the
     * answer lives in the catalogue's rows, which the renderer does not read.
     */
    readonly secretExit?: (id: string) => boolean | null
  }
}

/** One section of a run on the results screen: its time and its delta against the stored best. */
export interface SectionLine {
  /** `S1` … `S4`, the section's position in play order. */
  readonly label: string
  /** The section's duration in seconds. */
  readonly seconds: number
  /** Seconds lost (+) or gained (−) against the best, or null before a best exists. */
  readonly delta: number | null
}

/** Each screen's heading and its one footer line. */
const MENU_HEADING: Readonly<Record<Exclude<GameScreen, 'level' | 'clockending'>, string>> = {
  tiles: OVERLAY_TEXT.gameTitle,
  pause: OVERLAY_TEXT.paused,
  settings: OVERLAY_TEXT.settings,
  results: OVERLAY_TEXT.clear,
  ending: OVERLAY_TEXT.ending,
}

/**
 * The pause menu's controls line: today's keyboard line with the Controls key set, or a pad's own
 * button only (never SELECT / SELECT).
 */
export function pauseHintFor(keys: { readonly controls: string; readonly pad?: boolean } | undefined): string {
  if (keys === undefined) return OVERLAY_TEXT.pausedControls
  return keys.pad === true ? `${keys.controls}: CONTROLS` : OVERLAY_TEXT.pausedControls.replace('H', keys.controls)
}

const MENU_HINT: Readonly<Record<Exclude<GameScreen, 'level' | 'clockending'>, string>> = {
  tiles: OVERLAY_TEXT.selectHint,
  pause: OVERLAY_TEXT.pausedControls,
  settings: OVERLAY_TEXT.settingsHint,
  results: OVERLAY_TEXT.selectHint,
  ending: OVERLAY_TEXT.selectHint,
}

/** Break a menu footer line into lines that fit `maxW` pixels (at spaces, or inside a long word). */
export function wrapMenuText(text: string, maxW: number): string[] {
  const lines: string[] = []
  let line = ''
  for (const word of text.split(' ')) {
    const candidate = line === '' ? word : `${line} ${word}`
    if (textWidth(candidate) <= maxW) {
      line = candidate
      continue
    }
    if (line !== '') {
      lines.push(line)
      line = ''
    }
    if (textWidth(word) <= maxW) {
      line = word
      continue
    }
    let part = ''
    for (const ch of word) {
      if (part !== '' && textWidth(part + ch) > maxW) {
        lines.push(part)
        part = ch
      } else part += ch
    }
    line = part
  }
  if (line !== '' || lines.length === 0) lines.push(line)
  return lines
}

/**
 * The results screen's heading: a world clear names the world, so finishing a world reads as more
 * than finishing another level. Every other clear keeps the level-clear heading.
 */
export function resultsHeading(world: string | undefined): string {
  return world === undefined ? OVERLAY_TEXT.clear : OVERLAY_TEXT.worldClear
}

/**
 * The line under a world clear's stats, naming the world that was finished; null on any other clear,
 * which draws nothing extra. A text/layout moment: no art or cutscene rides on it.
 */
export function worldClearLine(world: string | undefined): string | null {
  return world === undefined ? null : `${world} COMPLETE`
}

/**
 * The results screen's Relic Coin line: the word, then the level selection's own slots (`COINS ◆◆◇`,
 * a found coin in its gold and a missing one dim). Null when the level places no coins, so such a
 * level draws no line at all.
 */
export function coinsLine(coins: { readonly found: number; readonly total: number } | undefined): string | null {
  return coins === undefined || coins.total <= 0 ? null : `${OVERLAY_TEXT.coins} ${relicGlyphs(coins.found, coins.total)}`
}

/** Rows are this far apart, so a menu never crowds and the panel height is arithmetic. */
const ROW_H = 12

/** The spacing of one panel: the full layout, or the compact one when the full would not fit the view. */
export interface PanelMetrics {
  readonly padTop: number
  readonly padBottom: number
  /** The gap between the stat lines and the menu rows. */
  readonly statGap: number
  /** The gap between the menu rows and the hint line. */
  readonly rowGap: number
}
const FULL_PANEL: PanelMetrics = { padTop: PANEL_PAD_TOP, padBottom: PANEL_PAD_BOTTOM, statGap: 4, rowGap: 8 }
const COMPACT_PANEL: PanelMetrics = { padTop: 4, padBottom: 4, statGap: 2, rowGap: 3 }

/** One panel's height for its line count (heading, subtitle, stat lines) and its menu rows. */
export function panelHeight(lines: number, rows: number, m: PanelMetrics): number {
  return m.padTop + 10 + lines * 10 + m.statGap + rows * ROW_H + m.rowGap + 7 + m.padBottom
}

/**
 * The spacing a panel uses: the full layout when it fits the 224 px view with 2 px to spare, else the
 * compact one — so a tracked clear (`?track=1` adds the FEEDBACK row) with eight sections, the medal,
 * COINS and the five rows still fits at 16:9 and 4:3. The mouse rows are pushed at the same pitch
 * the rows are drawn at, so they follow the compact layout too.
 */
export function panelMetrics(lines: number, rows: number): PanelMetrics {
  return panelHeight(lines, rows, FULL_PANEL) <= VIEW_H - 2 ? FULL_PANEL : COMPACT_PANEL
}

/** The scroll signs' names in the overlay line log, and their pixel shapes at the right edge. */
const SCROLL_UP_SIGN = '▲'
const SCROLL_DOWN_SIGN = '▼'
const SCROLL_SIGN_W = 7
const SCROLL_SIGN_H = 5
/** Free pixels kept between a scroll sign and the nearest tile or text. */
const SCROLL_SIGN_GAP = 3
const SCROLL_SIGN_ROWS: readonly string[] = ['...#...', '..###..', '.#####.', '#######', '#######']
/** The tile hint's bottom padding inside the box: 4 px, leaving room for the lower scroll sign. */
const TILE_HINT_PAD_BOTTOM = 4
/** A tile scrolled out of view: zero height, so the mouse can never hit it. */
const ZERO_ROW: RowBox = { x: 0, y: 0, w: 0, h: 0 }

/**
 * The gap between the tiles of one row: `TILE_GAP`, or less when the row is wider than the panel's
 * inside (`w - 2`). Six tiles are 264 px of tile plus 30 px of gap — 294 in all — and a 4:3 view
 * (299 px wide) leaves the panel 283 px, so the gap closes to the room the panel has rather than
 * clipping the outer tiles at the clip's edge. The selected tile's frame reaches
 * `SELECT_FRAME + SELECT_LINE` px past the tile on every side, so that overhang is kept free at
 * both ends of the row AND in every gap: the selected frame stays whole inside the clip and never
 * touches the tile beside it. The panel is given 4 px more room (`viewW - 12`) for this: at 4:3
 * 287 px leaves six tiles at gap 3 (279 px) and their frame whole. Five tiles or fewer keep
 * `TILE_GAP` everywhere.
 */
function tileRowGap(count: number, inside: number, tileW: number = TILE_W): number {
  if (count <= 1) return TILE_GAP
  const overhang = SELECT_FRAME + SELECT_LINE
  const room = Math.floor((inside - 2 * overhang - count * tileW) / (count - 1))
  return Math.max(0, Math.min(TILE_GAP, room))
}

/** The bonus row's tiles are wider than a world's: wide enough for NOT BUILT on one line. */
const BONUS_TILE_W = 60

/** A row's tile width: the bonus world's wider tiles, every world's the shared TILE_W. */
function tileWidthFor(look: 'thirteenth-hour' | undefined): number {
  return look === 'thirteenth-hour' ? BONUS_TILE_W : TILE_W
}

/** One tile as drawn this frame — the browser check reads the thumbnail's own pixels from it. */
export interface TileRect {
  readonly level: string
  readonly x: number
  readonly y: number
  readonly w: number
  readonly h: number
  /** The thumbnail's box inside the tile, or null when no still could be drawn for that level. */
  readonly thumb: { readonly x: number; readonly y: number; readonly w: number; readonly h: number } | null
  readonly locked: boolean
}

/** Segments in a volume bar, one per slider step. */
const BAR_SEGMENTS = 10
const SEGMENT_W = 4
const SEGMENT_H = 5

/**
 * A world's one-line tally: Relic Coins found of those placed and secret exits found of those placed,
 * each half drawn only when the world places something in it. A world with neither draws an empty
 * line — the caller draws nothing — so World 1 never reads a pointless `◆ 0/0`.
 *
 * Built here rather than as an `OVERLAY_TEXT` constant because both halves are numbers, and it is
 * the same line the browser check reads out of `overlayLines`, so the drawn text and the asserted
 * text cannot drift.
 */
export function completionLine(completion: WorldCompletion): string {
  const parts: string[] = []
  if (completion.relics.total > 0) parts.push(`${RELIC_FOUND_GLYPH} ${completion.relics.found}/${completion.relics.total}`)
  if (completion.secretExits.total > 0) {
    parts.push(`${SECRET_EXIT_OPEN_GLYPH} ${completion.secretExits.found}/${completion.secretExits.total}`)
  }
  return parts.join(' · ')
}

/**
 * The ink a tally glyph wears: a found Relic Coin in the coin's gold, a missing one as a dim outline.
 * Every other character keeps the line's base ink; the secret-exit door is a picture, not a glyph.
 */
export function tallyInk(ch: string, base: InkName): InkName {
  if (ch === RELIC_FOUND_GLYPH) return 'brassLight'
  if (ch === RELIC_MISSING_GLYPH) return 'steelLight'
  return base
}

/**
 * The secret-exit door picture, 9 px wide — clearly wider than a 5 px font digit, with a flat top
 * and a 9 px threshold line at its foot, so it reads as a door rather than a zero. Shut: a closed
 * leaf with its knob. Open: the leaf swung to the left and a bright opening on its right.
 */
const DOOR_W = 9
const DOOR_H = 9
const DOOR_SHUT_ROWS: readonly string[] = [
  '.#######.',
  '.#######.',
  '.#######.',
  '.#######.',
  '.#####.#.',
  '.#######.',
  '.#######.',
  '.#######.',
  '#########',
]
const DOOR_OPEN_ROWS: readonly string[] = [
  '...#####.',
  '##.#ooo#.',
  '##.#ooo#.',
  '##.#ooo#.',
  '##.#ooo#.',
  '##.#ooo#.',
  '##.#ooo#.',
  '##.#ooo#.',
  '#########',
]

/** A character's drawn width: the door picture is 7 px, every font glyph 5 px. */
function glyphWidth(ch: string): number {
  return ch === SECRET_EXIT_OPEN_GLYPH || ch === SECRET_EXIT_SHUT_GLYPH ? DOOR_W : GLYPH_W
}

/** A mixed line's width in pixels, accounting for the wider door picture. */
export function lineWidth(line: string): number {
  if (line.length === 0) return 0
  let width = 0
  for (const ch of line) width += glyphWidth(ch) + GLYPH_GAP
  return width - GLYPH_GAP
}

/** A world's tile-row heading: its set name, then its tally when the world places coins or exits. */
export function worldHeading(set: string, completion: WorldCompletion | undefined): string {
  const tally = completion === undefined ? '' : completionLine(completion)
  return tally === '' ? set : `${set} ${tally}`
}

/**
 * The corner mark a tile wears: the star `✦` on a found secret level's tile, the open door `◫` once
 * the level's secret exit is found and the shut door `▯` while it is still hidden, null for none.
 */
export function exitMark(item: MenuItem): string | null {
  if (item.secret === true) return SECRET_FOUND_GLYPH
  if (item.secretExit === undefined) return null
  return item.secretExit ? SECRET_EXIT_OPEN_GLYPH : SECRET_EXIT_SHUT_GLYPH
}

/**
 * One tile's recorded line: its label, then its Relic Coins as slots and its secret-exit mark when
 * the level has them. A level without coins or an exit records its bare label, so nothing is shown
 * where there is nothing to count.
 */
export function tileMeta(item: MenuItem): string {
  const parts = [item.label]
  if (item.unbuilt === true) {
    parts.push('NOT BUILT YET')
    return parts.join(' ')
  }
  if (item.coins !== undefined && item.coins.total > 0) parts.push(relicGlyphs(item.coins.found, item.coins.total))
  const exit = exitMark(item)
  if (exit !== null) parts.push(exit)
  return parts.join(' ')
}

const NO_MILLS: readonly NearMill[] = []

/**
 * The painted-layer inputs a still tile preview must pass to the background: a kit level's own mills
 * and its height, the same pair the live preview passes. A still that omits them shows no mill and
 * jumps when the live run takes over.
 */
export function stillBackdrop(
  levelId: string | null,
  source: PreviewSource | null,
): { readonly mills: readonly NearMill[]; readonly height: number } {
  if (levelId === null || source === null || artKitFor(levelId) === undefined) return { mills: NO_MILLS, height: 0 }
  return { mills: nearMills(source.map, source.state.props, 0), height: source.map.rows * TILE }
}

/** A band the shake opened past the level's own edge: the strip to copy and where it goes, in screen px. */
export interface ShakeEdgeBand {
  readonly edge: 'top' | 'bottom' | 'left' | 'right'
  readonly sx: number
  readonly sy: number
  readonly sw: number
  readonly sh: number
  readonly dx: number
  readonly dy: number
  readonly dw: number
  readonly dh: number
}

/**
 * The bands the screen shake opens past the level's own edge, in screen pixels. Only the pixels the
 * shake itself newly covers are filled — at most `|shakeX|` columns and `|shakeY|` rows — and only
 * where the view has moved past the level's painted extent, so a frame without a shake opens
 * nothing and the fill can never cover painted wall. The extent is the map plus `pad` columns each
 * side, as the painter really baked it (`drawnPad`); the rows have no pad, so a map exactly one view
 * tall opens a band top and bottom whenever the shake moves the view. Each band copies the outermost
 * drawn row or column of the level into the gap, so the picture moves with the shake and no sky
 * shows at an edge.
 */
export function shakeEdgeBands(
  camX: number,
  camY: number,
  map: TileMap,
  viewW: number,
  viewH: number,
  shakeX: number,
  shakeY: number,
  pad: number,
): ShakeEdgeBand[] {
  const bands: ShakeEdgeBand[] = []
  const padPx = pad * TILE
  // The shake moved the view up: the rows it newly covers are 0..shakeY-1, of which only those above
  // the level's first row need the level's edge repeated.
  if (shakeY > 0) {
    const top = -camY
    const rows = Math.min(shakeY, Math.max(0, top))
    if (rows > 0 && top < viewH) bands.push({ edge: 'top', sx: 0, sy: top, sw: viewW, sh: 1, dx: 0, dy: 0, dw: viewW, dh: rows })
  }
  // The shake moved the view down: the newly covered rows are viewH+shakeY..viewH-1.
  if (shakeY < 0) {
    const last = map.rows * TILE - camY - 1
    const rows = Math.min(-shakeY, Math.max(0, viewH - 1 - last))
    if (rows > 0) bands.push({ edge: 'bottom', sx: 0, sy: last, sw: viewW, sh: 1, dx: 0, dy: last + 1, dw: viewW, dh: rows })
  }
  // The shake moved the view left: the newly covered columns are 0..shakeX-1.
  if (shakeX > 0) {
    const left = -padPx - camX
    const cols = Math.min(shakeX, Math.max(0, left))
    if (cols > 0) bands.push({ edge: 'left', sx: left, sy: 0, sw: 1, sh: viewH, dx: 0, dy: 0, dw: cols, dh: viewH })
  }
  // The shake moved the view right: the newly covered columns are viewW+shakeX..viewW-1.
  if (shakeX < 0) {
    const last = (map.cols + pad) * TILE - camX - 1
    const cols = Math.min(-shakeX, Math.max(0, viewW - 1 - last))
    if (cols > 0) bands.push({ edge: 'right', sx: last, sy: 0, sw: 1, sh: viewH, dx: last + 1, dy: 0, dw: cols, dh: viewH })
  }
  return bands
}

export class Renderer {
  private readonly canvas: HTMLCanvasElement
  private readonly ctx: CanvasRenderingContext2D
  private readonly background: Background
  private viewW = VIEW_H
  /** Scroll offset, in its own pure module so the framing is a unit test. */
  private readonly camera: Camera
  /** The still previews, each drawn by the painter that owns that level's palette. */
  private readonly previews = new PreviewCache((levelId) => this.painterFor(levelId))
  /** The live preview's own camera, carried from frame to frame while the tile view is up. */
  private readonly livePreviewCamera = new PreviewCamera()
  /** When the live preview's camera was last updated, in ms — null before the first live frame. */
  private lastPreviewMs: number | null = null
  /** The level the last live frame drew, so the refusal cue reads the same painter. */
  private lastLevel = '1-1'
  /** The level whose sky the painted layer last showed, so a repaint happens only on a change. */
  private lastSkyLevel = ''
  /** What the tile view is previewing: its level and whether a still is cached. */
  private lastPreview: { level: string | null; ready: boolean } = { level: null, ready: false }
  /** Font glyphs baked per ink, on first use. */
  private readonly glyphs = new Map<InkName, Map<string, HTMLCanvasElement>>()

  constructor(canvas: HTMLCanvasElement, sky: HTMLCanvasElement, leadPx: number = CAMERA_LEAD_X) {
    this.canvas = canvas
    this.ctx = context2d(canvas)
    this.camera = new Camera(leadPx)
    this.background = new Background(sky)
    this.fit()
    // Bake every level's art at load, never inside a frame: a level's atlas is a full sprite bake,
    // and doing it the first time the tile view shows that level costs a frame's budget. World 1's levels
    // have one kit's colours, so all of them together are one bake (`painters.ts`).
    const world1 = LEVEL_CATALOGUE.filter((level) => level.set === 'WORLD 1').map((level) => level.id)
    for (const levelId of [...world1, ...Object.keys(THEMES)]) this.painterFor(levelId)
    // The kit's scenery too, once a shipped level uses it. A test room paints it on its first frame.
    // The Thirteenth Hour's scenery is the bonus world's, shown only once the unlock is there: it is
    // left out of the boot bake and prepared by `prepareBonusScenery()` when the shell sees the unlock
    // (measured: about 420 ms of the page load here; a linked bonus level still paints it lazily).
    for (const kit of new Set(LEVEL_CATALOGUE.flatMap((level) => level.artKit?.name ?? []))) {
      if (kit !== 'thirteenth-hour') preloadScenery(kit)
    }
  }

  /** Prepare The Thirteenth Hour's scenery, once the bonus world is unlocked (or previewed). */
  prepareBonusScenery(): void {
    preloadScenery('thirteenth-hour')
  }

  /** Current logical view width in pixels. */
  get width(): number {
    return this.viewW
  }

  /** A new run starts the storms over (4-4's lightning): the painters are kept across runs. */
  resetRun(): void {
    resetStorms()
  }

  /** A new run of any level: nothing of the last one's looks stays in the view (`Camera.startRun`). */
  startCameraRun(): void {
    this.camera.startRun()
  }

  /**
   * A respawn drops the shift over to the boss at once, so the view starts from Pip's plain
   * framing. Only the shift: the view's height glides on, or every respawn would jump.
   */
  resetCameraShift(): void {
    this.camera.resetShift()
  }

  /** A warp or a room restart cuts any glide at once: the view lands on today's place, no glide across it. */
  resetCameraLag(): void {
    this.camera.resetLag()
  }

  /** Opaque pixels per parallax layer above and below the haze line — the browser check's layer probe. */
  layerCoverage(): { name: string; above: number; below: number }[] {
    return this.background.layerCoverage()
  }

  /** The camera's scroll, for the browser check's flicker probe. */
  get cameraX(): number {
    return Math.round(this.camera.x)
  }

  /** The camera's vertical scroll, for the browser check's flicker probe. */
  get cameraY(): number {
    return Math.round(this.camera.y)
  }

  /** The camera the last frame was actually drawn at — the flicker probe's race-free reference. */
  private lastCam = { x: 0, y: 0 }
  /** When the camera was last updated, in ms — null before the first draw. */
  private lastCameraMs: number | null = null

  /** Where the view stood when the last warp fired, and which warp that was. */
  private readonly warpView = { x: 0, y: 0, trips: 0 }

  /** X the current canvas was drawn at, so the probe never pairs pixels with a newer camera. */
  get drawnCameraX(): number {
    return this.lastCam.x
  }

  /** Y the current canvas was drawn at. */
  get drawnCameraY(): number {
    return this.lastCam.y
  }

  /**
   * Size the canvases to the window. The pixel canvas's backing store is `viewW x 224` logical
   * pixels, stretched over the whole window and drawn nearest-neighbour, so there are never bars.
   */
  fit(): void {
    const viewW = logicalViewWidth(window.innerWidth, window.innerHeight)

    this.viewW = viewW
    this.camera.setViewWidth(viewW)
    this.canvas.width = viewW
    this.canvas.height = VIEW_H
    this.canvas.style.width = `${window.innerWidth}px`
    this.canvas.style.height = `${window.innerHeight}px`
    // `imageSmoothingEnabled` governs drawImage inside the canvas; the browser's upscale of the
    // element is a separate filter, and `auto` would bilinearly blur every pixel.
    this.canvas.style.imageRendering = 'pixelated'
    this.ctx.imageSmoothingEnabled = false
    this.background.fit(viewW, window.innerWidth, window.innerHeight)
  }

  /**
   * After the browser restored a lost context its state is back to defaults: set the two views' own
   * again (nearest-neighbour for the pixel layer, smooth for the painted sky). The pictures themselves
   * repaint on their first drawImage after the reset (art-store).
   */
  restoreContexts(): void {
    this.ctx.imageSmoothingEnabled = false
    this.background.restoreContexts()
  }

  /** Blank both view canvases: a frame that met a still-lost picture is never shown half. */
  clearViews(): void {
    const ctx = this.ctx
    ctx.save()
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.globalAlpha = 1
    ctx.globalCompositeOperation = 'source-over'
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height)
    ctx.restore()
    this.background.clear()
  }

  draw(state: RenderState): void {
    // The Clockmaker's ending fills the whole view with its own picture: no world behind it.
    if (state.menu?.screen === 'clockending') {
      this.overlayBox = null
      this.overlayLines.length = 0
      this.endingArt.length = 0
      this.tileRects.length = 0
      this.menuRows = { screen: 'clockending', rows: [] }
      this.drawClockmakerEnding(state.menu)
      return
    }
    // The tile view shows its focused level — live when a preview run is up, a rendered still before
    // the run's first step and for any level it cannot drive. The settings opened from the tile view
    // keep that same menu backdrop behind their panel; opened from a level's pause menu, the level stays.
    const menu = state.menu ?? null
    const tileBackdrop = menu !== null && (menu.screen === 'tiles' || (menu.screen === 'settings' && menu.tileBackdrop === true))
    if (tileBackdrop && menu !== null && this.drawTilePreview(menu, state.preview ?? null)) return
    // The tile view is gone: its live preview's camera starts over the next time the view opens.
    this.livePreviewCamera.close()
    this.lastPreviewMs = null
    this.frozenPreview.state = null

    const juice = state.juice
    // Draw between the last two fixed steps, so a display faster than 60 Hz does not judder.
    const px = state.prevX + (state.player.x - state.prevX) * state.alpha
    const py = state.prevY + (state.player.y - state.prevY) * state.alpha

    // The death pop plays where Pip fell: the camera waits for it rather than jumping to the respawn.
    // A warp may cross more than a screen. The view starts where it was drawn last and catches up quickly.
    const warp = state.warp
    const view = this.warpView
    if (warp !== undefined && warp.trips !== view.trips) {
      if (warp.trips > 0) {
        view.x = this.lastCam.x
        view.y = this.lastCam.y
      }
      view.trips = warp.trips
    }
    if (!juice.dying()) {
      // The view eases by real time, not by draw count, so a 120 Hz display settles as fast as a 60 Hz one.
      const now = performance.now()
      const dt = this.lastCameraMs === null ? 1 : Math.min((now - this.lastCameraMs) / (1000 / 60), 3)
      this.lastCameraMs = now
      this.camera.update(
        px,
        py,
        state.player.h,
        state.map.cols * TILE,
        state.map.rows * TILE,
        state.player.vx,
        viewSettles(state.player, state.echoes, state.cargo),
        dt,
        state.keepY,
        state.keepRight,
        state.keepTop,
        state.keepRightMargin,
        state.keepTopDown === true,
        state.keepTopInAir === true,
        state.keepBottomMargin,
        state.cameraStop === true,
        state.keepRightHold === true,
      )
    }
    const shake = juice.shakeOffset()
    const warpAge = warp === undefined || warp.trip.age < 0 ? VIEW_CATCH_UP_F : warp.trip.age + state.alpha
    const caught = viewShare(warpAge)
    // A boss who shows himself far from Pip has the view for his entrance, and gives it back.
    const share = state.viewShare ?? 0
    const there = Math.max(0, Math.min((state.viewAt ?? 0) - this.viewW / 2, state.map.cols * TILE - this.viewW))
    const homeX = share > 0 ? this.camera.x + (there - this.camera.x) * share : this.camera.x
    const camX = Math.round(view.x + (homeX - view.x) * caught) - shake.x
    const camY = Math.round(view.y + (this.camera.y - view.y) * caught) - shake.y
    this.lastCam = { x: camX, y: camY }

    // Repaint the painted layer only when the level changes: the sky is a per-level table, and a
    // per-frame repaint would rebuild the gradient and three parallax strips every frame.
    this.lastLevel = state.level
    this.useSky(state.level)
    this.background.draw(
      camX,
      camY,
      juice.dying() ? [] : state.echoes,
      juice.reducedMotion ? 0 : state.frames,
      this.nearMills(state.level, state),
      state.map.rows * TILE,
      state.dusk ?? 0,
    )
    this.painterFor(state.level).draw(this.ctx, this.viewW, camX, camY, state)
    // The shake can push the view a few pixels past the level's own edge: repeat the edge of what
    // was just drawn into that band, so the picture still moves and no sky shows at an edge. Only a
    // frame the shake moved is filled, and only up to the edge the painter really drew.
    this.fillShakeEdge(camX, camY, state.map, state.level, shake.x, shake.y)

    this.overlayBox = null
    this.overlayLines.length = 0
    this.drawGhostLabels(state, camX, camY)
    if (state.menu) this.drawMenu(state.menu)
  }

  /** Repeat the drawn level's edge into any band the screen shake opened past it; nothing without a shake. */
  private fillShakeEdge(camX: number, camY: number, map: TileMap, levelId: string, shakeX: number, shakeY: number): void {
    if (shakeX === 0 && shakeY === 0) return
    const pad = this.painterFor(levelId).drawnPad(map, this.viewW)
    for (const b of shakeEdgeBands(camX, camY, map, this.viewW, VIEW_H, shakeX, shakeY, pad)) {
      this.ctx.drawImage(this.canvas, b.sx, b.sy, b.sw, b.sh, b.dx, b.dy, b.dw, b.dh)
    }
  }

  /** A meadow level's windmills for the painted layer; none on every other level, which bakes its own wheel. */
  private nearMills(levelId: string, state: WorldState): readonly NearMill[] {
    return artKitFor(levelId)?.name !== 'windmill-meadows' ? NO_MILLS : nearMills(state.map, state.props, state.frames)
  }

  /**
   * A name tag above each recorded ghost. The label is the only thing that tells four ghosts apart —
   * they share one tint and alpha by the self-copy rule — so it is drawn through `centred()`, which
   * also records the exact string in `overlayLines` for the test to assert.
   */
  private drawGhostLabels(state: WorldState, camX: number, camY: number): void {
    const ghosts = state.ghosts
    if (ghosts === undefined) return
    for (const ghost of ghosts) {
      if (ghost.label === '') continue
      const at = ghostFrameAt(ghost.trace, state.frames)
      if (at === null) continue
      this.centred(ghost.label, at.x - camX + SMALL_W / 2, at.y - camY - 10, 'brassLight')
    }
  }

  /**
   * Draw the focused tile's still behind the tile view. Returns false when there is no frame to
   * show (no focused level, or no canvas context), so the live world draws behind the panel
   * instead. The still is cached per level, so a focus move is a blit; a level never seen before is
   * rendered here, in the same frame, so there is no gap or flash of the previous level.
   */
  private drawTilePreview(view: MenuView, live: WorldState | null): boolean {
    // The shell names the preview level when it is not the selected row (SETTINGS focused, or the
    // settings opened from the tile view); otherwise the selected tile's own level is the preview.
    const levelId = view.previewLevel !== undefined ? view.previewLevel : focusedLevelId(view)
    if (live !== null) {
      // The preview's own camera follows the running Pip as the game's camera does, carried from
      // frame to frame, so the tiles sit over a level framed as the game would frame it.
      const now = performance.now()
      const dt = this.lastPreviewMs === null ? 1 : Math.min((now - this.lastPreviewMs) / (1000 / 60), 3)
      this.lastPreviewMs = now
      this.livePreviewCamera.update(levelId ?? '', live, this.viewW, dt)
      const camX = this.livePreviewCamera.x
      const camY = this.livePreviewCamera.y
      const pip = live.player
      this.previewPip.x = pip.x - camX
      this.previewPip.y = pip.y - camY
      this.previewPip.w = PLAYER_W
      this.previewPip.h = pip.h
      this.previewPipLive = true
      this.frozenPreview.level = levelId ?? ''
      this.frozenPreview.state = live
      this.frozenPreview.camX = camX
      this.frozenPreview.camY = camY
      this.lastPreview = { level: levelId, ready: true }
      const painterLevel = levelId ?? this.lastLevel
      this.useSky(painterLevel)
      const frames = live.juice.reducedMotion ? 0 : live.frames
      this.background.draw(camX, camY, live.echoes, frames, this.nearMills(painterLevel, live), live.map.rows * TILE)
      this.painterFor(painterLevel).draw(this.ctx, this.viewW, camX, camY, live)
      this.overlayBox = null
      this.overlayLines.length = 0
      this.drawMenu(view)
      return true
    }
    // The selected tile scrolled out of view: the live run stops, and the last live frame stays up
    // frozen in the same band framing, so Pip does not move or vanish behind the list.
    if (levelId !== null && this.frozenPreview.state !== null && this.frozenPreview.level === levelId) {
      const state = this.frozenPreview.state
      const camX = this.frozenPreview.camX
      const camY = this.frozenPreview.camY
      const pip = state.player
      this.previewPip.x = pip.x - camX
      this.previewPip.y = pip.y - camY
      this.previewPip.w = PLAYER_W
      this.previewPip.h = pip.h
      this.previewPipLive = true
      this.lastPreview = { level: levelId, ready: true }
      this.useSky(levelId)
      const frames = state.juice.reducedMotion ? 0 : state.frames
      this.background.draw(camX, camY, state.echoes, frames, this.nearMills(levelId, state), state.map.rows * TILE)
      this.painterFor(levelId).draw(this.ctx, this.viewW, camX, camY, state)
      this.overlayBox = null
      this.overlayLines.length = 0
      this.drawMenu(view)
      return true
    }
    this.previewPipLive = false
    const frame = levelId === null ? null : this.previews.frameFor(levelId, this.viewW)
    this.lastPreview = { level: levelId, ready: frame !== null }
    if (frame === null) return false
    // The parallax follows the preview's own camera, so the sky behind the still lines up with it.
    if (levelId !== null) this.useSky(levelId)
    // A kit level's still carries its own mill and height, exactly as the live preview's draw does:
    // without them the tile view shows no mill and jumps when the live run takes over.
    const source = levelId === null ? null : this.previews.sourceFor(levelId)
    const backdrop = stillBackdrop(levelId, source)
    this.background.draw(frame.cameraX, frame.cameraY, [], 0, backdrop.mills, backdrop.height)
    this.ctx.clearRect(0, 0, this.viewW, VIEW_H)
    this.ctx.drawImage(frame.canvas, 0, 0)
    this.overlayBox = null
    this.overlayLines.length = 0
    this.drawMenu(view)
    return true
  }

  /** What the tile view is previewing — for the browser check. */
  previewInfo(): { level: string | null; ready: boolean } {
    return this.lastPreview
  }

  /** Pip's box in the live preview, in view pixels, or null when no live run is drawn. */
  previewPipBox(): { x: number; y: number; w: number; h: number } | null {
    return this.previewPipLive ? { ...this.previewPip } : null
  }

  /** The tile view's scroll signs and its title and hint boxes, for the browser check's clearance. */
  scrollSigns(): {
    up: readonly { x: number; y: number; w: number; h: number }[]
    down: { x: number; y: number; w: number; h: number } | null
    title: { x: number; y: number; w: number; h: number }
    hint: { x: number; y: number; w: number; h: number }
  } {
    return {
      up: this.signUpOn ? [{ ...this.signUpLeftBox }, { ...this.signUpRightBox }] : [],
      down: this.signDownOn ? { ...this.signDownBox } : null,
      title: { ...this.signTitleBox },
      hint: { ...this.signHintBox },
    }
  }

  /** One line of pixel text, its top-left on whole pixels, every glyph pixel a palette ink. */
  private text(line: string, x: number, y: number, ink: InkName): void {
    let cache = this.glyphs.get(ink)
    if (!cache) {
      cache = new Map()
      this.glyphs.set(ink, cache)
    }
    let gx = Math.round(x)
    const gy = Math.round(y)
    for (const ch of line) {
      let img = cache.get(ch)
      if (!img) {
        const glyph = FONT[ch] ?? FONT[' ']
        img = paint(glyph, { '#': ink })
        cache.set(ch, img)
      }
      this.ctx.drawImage(img, gx, gy)
      gx += GLYPH_W + GLYPH_GAP
    }
  }

  /** A line of pixel text centred on `cx`. */
  private centred(line: string, cx: number, y: number, ink: InkName): void {
    this.overlayLines.push(line)
    this.text(line, Math.round(cx - textWidth(line) / 2), y, ink)
  }

  /** One line of pixel text with a per-character ink, drawing the door token as its own picture. */
  private richText(line: string, x: number, y: number, inkFor: (ch: string) => InkName): void {
    let gx = Math.round(x)
    const gy = Math.round(y)
    for (const ch of line) {
      if (ch === SECRET_EXIT_OPEN_GLYPH || ch === SECRET_EXIT_SHUT_GLYPH) {
        // Bottom-aligned with the text line, so the 9 px door sits on the same baseline.
        this.drawDoor(gx, gy + GLYPH_H - DOOR_H, ch === SECRET_EXIT_OPEN_GLYPH)
      } else this.text(ch, gx, gy, inkFor(ch))
      gx += glyphWidth(ch) + GLYPH_GAP
    }
  }

  /** A rich-ink line centred on `cx`, recorded in `overlayLines` like `centred`. */
  private centredRich(line: string, cx: number, y: number, inkFor: (ch: string) => InkName): void {
    this.overlayLines.push(line)
    this.richText(line, Math.round(cx - lineWidth(line) / 2), y, inkFor)
  }

  /** The secret-exit door picture: shut dim steel, or open with a bright echo-rim opening. */
  private drawDoor(x: number, y: number, open: boolean): void {
    const rows = open ? DOOR_OPEN_ROWS : DOOR_SHUT_ROWS
    const ctx = this.ctx
    for (let row = 0; row < DOOR_H; row++) {
      for (let col = 0; col < DOOR_W; col++) {
        const pixel = rows[row][col]
        if (pixel === '.') continue
        ctx.fillStyle = !open ? INK.steelLight : pixel === 'o' ? INK.echoRim : INK.echo
        ctx.fillRect(x + col, y + row, 1, 1)
      }
    }
  }

  /**
   * A panel with a solid brass rim. It is opaque, so text on it sits on one known colour, never on the world.
   * Only the tile view passes a lower `alpha`; even over pure white its box stays dark enough for its bright text.
   */
  private panel(x: number, y: number, w: number, h: number, alpha = 1): void {
    const ctx = this.ctx
    ctx.fillStyle = INK.brass
    ctx.fillRect(x, y, w, 1)
    ctx.fillRect(x, y + h - 1, w, 1)
    ctx.fillRect(x, y + 1, 1, h - 2)
    ctx.fillRect(x + w - 1, y + 1, 1, h - 2)
    const previous = ctx.globalAlpha
    ctx.globalAlpha = previous * alpha
    ctx.fillStyle = INK.panel
    ctx.fillRect(x + 1, y + 1, w - 2, h - 2)
    ctx.globalAlpha = previous
  }

  /**
   * Where the rows of the menu were drawn last, in the order of its items, and on which screen: what the mouse
   * points at. Empty for a menu whose rows the mouse does not reach.
   */
  menuRows: { screen: GameScreen; rows: RowBox[] } = { screen: 'level', rows: [] }
  /** The overlay panel's box, for the browser check's text probe. Null when no overlay is up. */
  overlayBox: { x: number; y: number; w: number; h: number } | null = null
  /** The lines the overlay drew this frame, for the browser check. */
  readonly overlayLines: string[] = []
  /** The ending sprites drawn last frame, for the browser/unit check. */
  readonly endingArt: string[] = []
  /** The picture of The Clockmaker's ending drawn last frame (1 to 5), or 0 when that screen is not up. */
  endingPicture = 0
  /** Finished marks drawn last frame, for the browser check: 0 on a game that is not finished. */
  finishedMarks = 0
  /** The ending sprites, painted once and cached — the screen is static, so a per-frame paint is waste. */
  private readonly endingArtCache = new Map<string, HTMLCanvasElement>()
  /** The tiles drawn this frame, for the browser check's thumbnail probe. */
  readonly tileRects: TileRect[] = []
  /** Scratch boxes reused every frame, so culling the scrolled tile list allocates nothing new. */
  private readonly tileClip = { x: 0, y: 0, w: 0, h: 0 }
  private readonly tileRowBox = { x: 0, y: 0, w: 0, h: 0 }
  /** Pip's box in the live preview, in view pixels, for the browser check that keeps the list off him. */
  private readonly previewPip = { x: 0, y: 0, w: 0, h: 0 }
  private previewPipLive = false
  /** The last live preview frame, kept so a hidden selected tile shows the same frozen picture. */
  private readonly frozenPreview = { level: '', state: null as WorldState | null, camX: 0, camY: 0 }
  /** The tile view's scroll signs and the title and hint boxes, for the browser check's clearance. */
  private readonly signUpLeftBox = { x: 0, y: 0, w: SCROLL_SIGN_W, h: SCROLL_SIGN_H }
  private readonly signUpRightBox = { x: 0, y: 0, w: SCROLL_SIGN_W, h: SCROLL_SIGN_H }
  private readonly signDownBox = { x: 0, y: 0, w: SCROLL_SIGN_W, h: SCROLL_SIGN_H }
  private readonly signTitleBox = { x: 0, y: 0, w: 0, h: 0 }
  private readonly signHintBox = { x: 0, y: 0, w: 0, h: 0 }
  /** The fixed SETTINGS row in the tile panel's header line, in the picture's pixels. */
  private readonly settingsRowBox = { x: 0, y: 0, w: 0, h: 0 }
  private signUpOn = false
  private signDownOn = false

  /**
   * The bonus map area's step arrow as drawn last frame, in logical pixels: its direction (`in` to
   * the bonus area, `out` back) and its clickable box. Null when the map shows no arrow.
   */
  mapStep: { dir: 'in' | 'out'; x: number; y: number; w: number; h: number } | null = null

  /** The tile view's tiles as drawn last frame — the browser check reads each thumbnail's pixels. */
  tileBoxes(): readonly TileRect[] {
    return this.tileRects
  }

  /** Switch the painted layer to a level's sky, once per level change (a repaint is not free). */
  private useSky(levelId: string): void {
    if (levelId === this.lastSkyLevel) return
    this.lastSkyLevel = levelId
    this.background.setSky(skyFor(levelId), artKitFor(levelId))
  }

  /** The level's own painter, shared with every other caller through `painters.ts`. */
  private painterFor(levelId: string): WorldPainter {
    return painterForLevel(levelId)
  }

  /** The refusal cue as drawn last frame, in world coordinates — null when none is up. */
  refusalCue(): { text: string; x: number; y: number; w: number; h: number } | null {
    return this.painterFor(this.lastLevel).refusalCue()
  }

  /** The flag-growth bubble as drawn last frame, in world coordinates — null when none is up. */
  grewCue(): { text: string; x: number; y: number; w: number; h: number } | null {
    return this.painterFor(this.lastLevel).grewCue()
  }

  /** The SECRET LEVEL FOUND bubble as drawn last frame, in world coordinates — null when none is up. */
  secretCue(): { text: string; x: number; y: number; w: number; h: number } | null {
    return this.painterFor(this.lastLevel).secretCue()
  }

  /** The Nimbus glide hint as drawn last frame, in world coordinates — null when none is up. */
  nimbusCue(): { text: string; x: number; y: number; w: number; h: number } | null {
    return this.painterFor(this.lastLevel).nimbusCue()
  }

  /** The warp hint as drawn last frame, in world coordinates — null when none is up. */
  warpHint(): { text: string; x: number; y: number; w: number; h: number } | null {
    return this.painterFor(this.lastLevel).warpHint()
  }

  /**
   * One panel per screen: the title, the pause menu, the settings sliders and the level-clear tally.
   * Every screen draws the same brass-rimmed panel in the same pixel font, so the loop reads as one
   * game rather than four overlays — play gate 1 found the old system-font text soft, and a screen
   * that looked different from the tally would read as a different product.
   *
   * The panel is sized from its own widest line and centred, which is also what keeps it clear of the
   * debug overlay's strip along the top edge.
   */
  private drawMenu(view: MenuView): void {
    this.tileRects.length = 0
    this.menuRows = { screen: view.screen, rows: [] }
    this.mapStep = null
    this.endingArt.length = 0
    this.endingPicture = 0
    this.finishedMarks = 0
    if (view.screen === 'tiles') {
      if (view.map) this.drawMap(view)
      else this.drawTiles(view)
      return
    }
    if (view.screen === 'clockending') {
      this.drawClockmakerEnding(view)
      return
    }
    const heading = view.screen === 'results' ? resultsHeading(view.world) : MENU_HEADING[view.screen]
    // The settings screen's footer line names how the selected row is changed; the panel is sized
    // for the widest line it can show, so moving the selection never resizes the panel.
    const keys = view.keys === undefined ? undefined : { ...view.keys, capturing: view.capturing === true }
    const measureKeys = keys === undefined ? undefined : { ...keys, capturing: false }
    const menuHint = (screen: Exclude<GameScreen, 'level' | 'clockending'>): string =>
      screen === 'pause' ? pauseHintFor(view.keys) : MENU_HINT[screen]
    const hint = view.screen === 'settings' ? settingsHintFor(view.items[view.index], keys) : menuHint(view.screen)
    const maxHintW = Math.max(40, this.viewW - 24)
    const hintLines = wrapMenuText(hint, maxHintW)
    const subtitle: string | null = null
    const stats = view.screen === 'results'
    const sliders = view.screen === 'settings'

    let contentW = Math.max(textWidth(heading), ...hintLines.map((l) => textWidth(l)))
    if (view.screen === 'settings') {
      for (const item of view.items) {
        for (const line of wrapMenuText(settingsHintFor(item, measureKeys), maxHintW)) contentW = Math.max(contentW, textWidth(line))
      }
    }
    if (subtitle !== null) contentW = Math.max(contentW, textWidth(subtitle))
    for (const item of view.items) {
      contentW = Math.max(
        contentW,
        sliders && isVolumeRow(item) ? this.volumeRowWidth() : this.menuRowWidth(item.label),
      )
    }
    // The results screen's stat block: the time, the best, the medal (or the practice-start line in
    // its place), the level's Relic Coins when it places any, and one line per section. A world clear
    // adds its own line under them, so the last level of a world reads as an ending.
    const worldLine = stats ? worldClearLine(view.world) : null
    const coinLine = stats ? coinsLine(view.coins) : null
    const statLines = stats
      ? [
          `${OVERLAY_TEXT.time} ${formatTime(view.runSeconds)}`,
          this.bestLine(view.bestSeconds),
          ...(view.practiceStart === true
            ? [OVERLAY_TEXT.practiceStart]
            : view.medal === undefined
              ? []
              : [medalLine(view.medal)]),
          ...(coinLine === null ? [] : [coinLine]),
          ...(view.sections ?? []).map(sectionLine),
          ...(worldLine === null ? [] : [worldLine]),
        ]
      : []
    for (const line of statLines) contentW = Math.max(contentW, textWidth(line))

    const w = Math.min(this.viewW - 16, contentW + 24)
    const lines = (subtitle === null ? 0 : 1) + statLines.length + (hintLines.length - 1)
    const m = panelMetrics(lines, view.items.length)
    const h = panelHeight(lines, view.items.length, m)
    const x = Math.round((this.viewW - w) / 2)
    const y = Math.round((VIEW_H - h) / 2)
    this.panel(x, y, w, h)
    this.overlayBox = { x, y, w, h }
    const cx = x + w / 2
    if (view.screen === 'ending') this.drawEndingArt(cx, y)

    let cy = y + m.padTop
    this.centred(heading, cx, cy, 'brassLight')
    cy += 10
    if (subtitle !== null) {
      this.centred(subtitle, cx, cy, 'echo')
      cy += 10
    }
    // `centred` records each line as it draws it, so the browser check reads the medal and the
    // section deltas off the screen. The Relic Coin line wears the level selection's own slot inks:
    // a found coin in its gold, a missing one dim.
    for (const line of statLines) {
      if (line === coinLine) this.centredRich(line, cx, cy, (ch) => tallyInk(ch, 'cream'))
      else this.centred(line, cx, cy, 'cream')
      cy += 10
    }
    cy += m.statGap
    for (let i = 0; i < view.items.length; i++) {
      const item = view.items[i]
      const selected = i === view.index
      if (sliders && isVolumeRow(item)) {
        this.volumeRow(item.label, item.id === 'music' ? view.music : view.effects, selected, cx, cy)
      } else {
        this.menuRow(item.label, selected, cx, cy)
      }
      // The whole line answers to the mouse, as wide as the panel and without a gap to the next one.
      this.menuRows.rows.push({ x: x + 1, y: cy - 2, w: w - 2, h: ROW_H })
      cy += ROW_H
    }
    cy += m.rowGap
    for (const line of hintLines) {
      this.centred(line, cx, cy, 'echo')
      cy += 10
    }
  }

  /** Draw The Clockmaker's ending at its own clock and record the lines it drew for the browser check. */
  private drawClockmakerEnding(view: MenuView): void {
    const drawn = drawClockmakerEnding(this.ctx, this.viewW, view.endingClock ?? 0)
    this.endingPicture = drawn.picture
    for (const line of drawn.lines) this.overlayLines.push(line)
  }

  /** Draw the ending's crown and star above the panel, recording each name for the check. */
  private drawEndingArt(cx: number, panelY: number): void {
    const names = ['ending-crown', 'ending-star']
    const imgs = names.map((name) => this.endingImage(name))
    const gap = 6
    const totalW = imgs.reduce((sum, img) => sum + img.width, 0) + gap * (imgs.length - 1)
    let x = Math.round(cx - totalW / 2)
    const y = Math.max(0, panelY - imgs[0].height - 4)
    for (let i = 0; i < imgs.length; i++) {
      this.ctx.drawImage(imgs[i], x, y)
      this.endingArt.push(names[i])
      x += imgs[i].width + gap
    }
  }

  /** An ending sprite, painted once and cached. */
  private endingImage(name: string): HTMLCanvasElement {
    let img = this.endingArtCache.get(name)
    if (img === undefined) {
      const anim = animation(name)
      img = paint(anim.frames[0], anim.keys)
      this.endingArtCache.set(name, img)
    }
    return img
  }

  /**
   * The level-select tile view: one box per catalogue level, grouped under its set heading. The
   * focused box carries a thick echo-blue frame, and the box behind the tiles lets the level show through.
   * A catalogue taller than the panel scrolls so the focused row is never off-screen; the shell owns
   * the offset, so the wheel can move the list and a focus move can follow the selection. Only the
   * rows and tiles inside the viewport are drawn, so the cost does not grow with the catalogue.
   */
  private drawTiles(view: MenuView): void {
    const groups = view.groups ?? []
    const heading = MENU_HEADING.tiles
    const hint = view.hint ?? MENU_HINT.tiles
    // The fixed SETTINGS entry is the tile screen's last item, drawn in the panel's header line beside
    // the title rather than in the scrolling catalogue, so it stays visible without scrolling on any
    // save. The panel is sized to hold the title, a gap and the entry on that one line.
    const settingsIndex = view.items.length - 1
    const settingsItem = settingsIndex >= 0 && view.items[settingsIndex].id === 'settings' ? view.items[settingsIndex] : undefined
    const settingsW = settingsItem === undefined ? 0 : this.menuRowWidth(settingsItem.label)
    let rowW = 0
    for (const group of groups) {
      const tileW = tileWidthFor(group.look)
      rowW = Math.max(rowW, group.items.length * tileW + Math.max(0, group.items.length - 1) * TILE_GAP)
    }
    const headerW = settingsItem === undefined ? textWidth(heading) : textWidth(heading) + 12 + settingsW
    const contentW = Math.max(textWidth(heading), textWidth(hint), rowW, headerW)
    // 6 px of screen margin each side rather than 8: at 4:3 the six-tile World 1 row (1-S found) and
    // its selected frame's overhang need 287 px, and `viewW - 16` (283) cannot hold them.
    const w = Math.min(this.viewW - 12, contentW + 24)

    // The panel shows only as many rows at once as leave the bottom band free for the preview's
    // Pip, so a taller catalogue scrolls instead of covering him.
    const h = tilePanelHeight(groups.length)
    const x = Math.round((this.viewW - w) / 2)
    const y = TILE_PANEL_TOP
    this.panel(x, y, w, h, TILES_BOX_ALPHA)
    this.overlayBox = { x, y, w, h }
    const cx = x + w / 2

    this.centred(heading, cx, y + PANEL_PAD_TOP, 'brassLight')
    // The finished mark sits by the title when the game is finished.
    if (view.finished === true) {
      drawFinishedMark(this.ctx, Math.round(cx - textWidth(heading) / 2) - 22, y + PANEL_PAD_TOP - 4)
      this.finishedMarks += 1
    }
    this.signTitleBox.x = Math.round(cx - textWidth(heading) / 2)
    this.signTitleBox.y = y + PANEL_PAD_TOP
    this.signTitleBox.w = textWidth(heading)
    this.signTitleBox.h = GLYPH_H
    if (settingsItem !== undefined) {
      const rowY = y + PANEL_PAD_TOP
      const rowX = x + w - 8 - settingsW
      this.menuRow(settingsItem.label, settingsIndex === view.index, rowX + settingsW / 2, rowY)
      this.settingsRowBox.x = rowX - 2
      this.settingsRowBox.y = rowY - 2
      this.settingsRowBox.w = settingsW + 4
      this.settingsRowBox.h = ROW_H
    }
    this.signUpOn = false
    this.signDownOn = false

    // The rows scroll between the heading and the footer hint. The clip keeps a tall catalogue from
    // spilling past the panel; the shell keeps the selected row in view when focus moves.
    const rowsTop = y + PANEL_PAD_TOP + 10 + 4
    // The hint sits four pixels above the box's inner bottom, leaving eleven pixels between the rows
    // and the hint for the lower scroll sign (five tall, three free above and below).
    const hintY = y + h - 2 - TILE_HINT_PAD_BOTTOM - GLYPH_H
    const viewport = tileViewportHeight(groups.length)
    const maxOffset = Math.max(0, groups.length * TILE_ROW_PITCH - viewport)
    // The shell keeps the wheel's fractional offset for trackpads; everything drawn here is on whole
    // picture pixels, so tiles, frames and signs never smear between two pixels.
    const offset = Math.round(Math.max(0, Math.min(view.tileScroll ?? 0, maxOffset)))
    const contentBottom = (groups.length - 1) * TILE_ROW_PITCH + SET_HEADING_H + TILE_H
    const moreBelow = contentBottom > offset + viewport
    const clip = this.tileClip
    clip.x = x + 1
    clip.y = rowsTop
    clip.w = w - 2
    clip.h = viewport
    const viewBottom = rowsTop + viewport

    const ctx = this.ctx
    ctx.save()
    ctx.beginPath()
    ctx.rect(x + 1, rowsTop, w - 2, viewport)
    ctx.clip()
    let cy = rowsTop - offset
    let index = 0
    let topHeadingWidth = -1
    let topHeadingY = 0
    let lastTileBottom = rowsTop
    for (const group of groups) {
      const rowTop = cy
      const rowBottom = cy + TILE_ROW_PITCH
      if (rowBottom > rowsTop && rowTop < viewBottom) {
        const heading = worldHeading(group.set, group.completion)
        if (topHeadingWidth < 0 && rowTop >= rowsTop) {
          topHeadingWidth = textWidth(heading)
          topHeadingY = rowTop
        }
        // The bonus world's row wears its own look: snow, night and lamps, a night-sky band behind
        // the heading and the tiles, and a snow-white heading. Every world's row keeps the brass one.
        const bonusLook = group.look === 'thirteenth-hour'
        // A row wider than the panel's inside closes its gaps rather than clipping the outer tiles or
        // their selected frame: World 1's row is six tiles once 1-S is found, 294 px, and a 4:3 view
        // leaves the panel 283 px.
        const tileW = tileWidthFor(group.look)
        const gap = tileRowGap(group.items.length, w - 2, tileW)
        const rowWidth = group.items.length * tileW + Math.max(0, group.items.length - 1) * gap
        let tx = Math.round(cx - rowWidth / 2)
        const tileTop = rowTop + SET_HEADING_H
        if (bonusLook) drawBonusGridBand(this.ctx, Math.round(cx - rowWidth / 2) - 8, rowTop - 1, rowWidth + 16, tileTop)
        this.centredRich(heading, cx, rowTop, (ch) => tallyInk(ch, bonusLook ? 'cream' : 'echo'))
        const tileBottom = tileTop + TILE_H
        const tileVisible = tileBottom > rowsTop && tileTop < viewBottom
        const visibleTileBottom = Math.min(tileBottom, viewBottom)
        if (tileVisible && visibleTileBottom > lastTileBottom) lastTileBottom = visibleTileBottom
        for (const item of group.items) {
          if (tileVisible) {
            this.tile(item, index === view.index, tx, tileTop, tileW, group.look)
            // The finished mark sits on the finished level's tile, over the thumbnail's corner so the number stays readable.
            if (view.finished === true && item.level === view.finishedNode) {
              drawFinishedMark(this.ctx, tx + tileW - 16, tileTop - 4)
              this.finishedMarks += 1
            }
            const box = this.tileRowBox
            box.x = tx
            box.y = tileTop
            box.w = tileW
            box.h = TILE_H
            this.menuRows.rows.push(clipRow(box, clip))
          } else {
            this.menuRows.rows.push(ZERO_ROW)
          }
          index += 1
          tx += tileW + gap
        }
      } else {
        for (let i = 0; i < group.items.length; i++) this.menuRows.rows.push(ZERO_ROW)
        index += group.items.length
      }
      cy += TILE_ROW_PITCH
    }
    ctx.restore()

    // The fixed SETTINGS row answers to the mouse last, at the index it holds in the tile screen's
    // items — after every tile, so a hidden tile's zero-height row never shifts it.
    if (settingsItem !== undefined) {
      this.menuRows.rows.push(this.settingsRowBox)
    }

    // The scroll signs are larger echo-blue triangles in the middle of the list: the upper pair
    // flanks the first visible world name ("▲ WORLD 3 ▲"), the lower one is centred between the last
    // visible row and the hint line. Each keeps three pixels clear of text and tiles. No blinking.
    if (maxOffset > 0) {
      if (offset > 0 && topHeadingWidth >= 0) {
        const headingX = Math.round(cx - topHeadingWidth / 2)
        const signY = topHeadingY + Math.round((GLYPH_H - SCROLL_SIGN_H) / 2)
        const leftX = headingX - SCROLL_SIGN_GAP - SCROLL_SIGN_W
        const rightX = headingX + topHeadingWidth + SCROLL_SIGN_GAP
        this.scrollSign(leftX, signY, false)
        this.scrollSign(rightX, signY, false)
        this.signUpLeftBox.x = leftX
        this.signUpLeftBox.y = signY
        this.signUpRightBox.x = rightX
        this.signUpRightBox.y = signY
        this.signUpOn = true
        this.overlayLines.push(SCROLL_UP_SIGN)
      }
      if (moreBelow) {
        const signY = Math.round((lastTileBottom + hintY - SCROLL_SIGN_H) / 2)
        const signX = Math.round(cx - SCROLL_SIGN_W / 2)
        this.scrollSign(signX, signY, true)
        this.signDownBox.x = signX
        this.signDownBox.y = signY
        this.signDownOn = true
        this.overlayLines.push(SCROLL_DOWN_SIGN)
      }
    }

    this.centred(hint, cx, hintY, 'echo')
    this.signHintBox.x = Math.round(cx - textWidth(hint) / 2)
    this.signHintBox.y = hintY
    this.signHintBox.w = textWidth(hint)
    this.signHintBox.h = GLYPH_H
  }

  /** One scroll sign: a solid echo-blue pixel triangle, pointing up or down. */
  private scrollSign(x: number, y: number, down: boolean): void {
    this.ctx.fillStyle = INK.echo
    for (let row = 0; row < SCROLL_SIGN_H; row++) {
      const pattern = down ? SCROLL_SIGN_ROWS[SCROLL_SIGN_H - 1 - row] : SCROLL_SIGN_ROWS[row]
      for (let col = 0; col < SCROLL_SIGN_W; col++) {
        if (pattern[col] === '#') this.ctx.fillRect(x + col, y + row, 1, 1)
      }
    }
  }

  /**
   * One tile: a brass rim around a panel, the level's hero crop inside it, and the label beneath.
   *
   * The crop is the level's set piece, drawn through the same still renderer the background preview
   * uses — so a tile shows what the level is about rather than the patch of ground every level opens
   * on. It is drawn even when the tile is locked: a locked tile keeps its picture, faded into the
   * panel and rimmed in steel, so it reads as unstartable without becoming anonymous.
   *
   * A locked tile is drawn in the steel inks instead of the brass ones, so it reads as dimmed next to
   * an unlocked tile at a glance — a different hue as well as a darker one, so the distinction
   * survives a greyscale check. The selected tile gets an echo-blue frame with a dark line around it.
   * An open tile's rim and label turn echo-blue with it; a locked one keeps its steel rim, its steel
   * label and its faded picture inside the frame, so it is marked and still reads as unstartable.
   *
   * The bonus world's row passes its own `look` and wider width: an open bonus tile wears a snow-white
   * rim, and a bonus tile whose level is not built yet (B-3, B-4) is a night placeholder reading NOT
   * BUILT / YET above its id, in the dim ice inks.
   */
  private tile(item: MenuItem, selected: boolean, x: number, y: number, w: number = TILE_W, look?: 'thirteenth-hour'): void {
    const ctx = this.ctx
    const locked = item.locked === true
    const unbuilt = item.unbuilt === true
    const bonus = look === 'thirteenth-hour'
    const thumbW = w - 4
    if (selected) {
      const out = SELECT_FRAME + SELECT_LINE
      ctx.fillStyle = INK.panel
      ctx.fillRect(x - out, y - out, w + 2 * out, TILE_H + 2 * out)
      ctx.fillStyle = INK.echo
      ctx.fillRect(x - SELECT_FRAME, y - SELECT_FRAME, w + 2 * SELECT_FRAME, TILE_H + 2 * SELECT_FRAME)
    }
    ctx.fillStyle = locked ? (bonus ? BONUS_LOOK.iceDark : INK.steel) : selected ? INK.echo : bonus ? BONUS_LOOK.snowShade : INK.brassDark
    ctx.fillRect(x, y, w, TILE_H)
    ctx.fillStyle = bonus ? BONUS_LOOK.nightTop : INK.panel
    ctx.fillRect(x + 1, y + 1, w - 2, TILE_H - 2)
    // The crop fills the tile's own width (56 px on a bonus tile, 40 px on a world's), so a wide
    // bonus tile never shows a narrow thumbnail with bare panel beside it.
    const thumb = item.level === undefined || unbuilt ? null : this.previews.thumbnailFor(item.level, this.viewW, thumbW, THUMB_H)
    if (thumb !== null) {
      const previous = ctx.globalAlpha
      if (locked) ctx.globalAlpha = LOCKED_THUMB_ALPHA
      // The still's sky is transparent — the live view shows the parallax behind it. A tile has no
      // parallax, so the crop gets a sky band behind it, fading to the level's horizon at the ground.
      // World 3's cave uses its own dark sky (tileSkyBand); every other level keeps the base band.
      const band = tileSkyBand(item.level)
      const sky = ctx.createLinearGradient(0, y + THUMB_Y, 0, y + THUMB_Y + THUMB_H)
      sky.addColorStop(0, band.mid)
      sky.addColorStop(1, band.horizon)
      ctx.fillStyle = sky
      ctx.fillRect(x + THUMB_X, y + THUMB_Y, thumbW, THUMB_H)
      ctx.drawImage(thumb, x + THUMB_X, y + THUMB_Y)
      ctx.globalAlpha = previous
    } else if (unbuilt) {
      // A level not built yet: one line of NOT BUILT over a night sky, in the ice inks; the number
      // sits on the label line below like every other tile's, so it never runs into a word.
      ctx.fillStyle = BONUS_LOOK.nightMid
      ctx.fillRect(x + THUMB_X, y + THUMB_Y, thumbW, THUMB_H)
      this.text('NOT BUILT', Math.round(x + (w - textWidth('NOT BUILT')) / 2), y + THUMB_Y, 'steelPale')
    }
    const exit = exitMark(item)
    if (exit !== null) {
      // A secret-exit door on the tile's top-right corner, on a dark chip so it reads over any level
      // picture: shut and dim while the exit is hidden, open and bright once it is found. A found
      // secret level keeps its own star.
      ctx.fillStyle = INK.panel
      if (exit === SECRET_FOUND_GLYPH) {
        ctx.fillRect(x + w - 11, y + THUMB_Y + 1, 9, 9)
        this.text(exit, x + w - 9, y + THUMB_Y + 3, 'echo')
      } else {
        ctx.fillRect(x + w - 13, y + THUMB_Y + 1, 11, 11)
        this.drawDoor(x + w - 12, y + THUMB_Y + 2, exit === SECRET_EXIT_OPEN_GLYPH)
      }
    }
    const ink = locked ? (bonus ? 'steelPale' : 'steelLight') : selected ? 'echo' : 'cream'
    const coins = item.coins !== undefined && item.coins.total > 0 ? relicGlyphs(item.coins.found, item.coins.total) : ''
    if (coins === '') {
      const lx = Math.round(x + (w - textWidth(item.label)) / 2)
      this.text(item.label, lx, y + LABEL_Y, ink)
    } else {
      // The label keeps the left of the bottom line and the coin slots sit on its right, so a level
      // with coins shows how many it has found without pushing its name off the tile. A found coin is
      // gold and a missing one a dim outline, so the difference reads without relying on colour alone.
      this.text(item.label, x + 2, y + LABEL_Y, ink)
      this.richText(coins, x + w - 2 - textWidth(coins), y + LABEL_Y, (ch) => tallyInk(ch, ink))
    }
    this.overlayLines.push(tileMeta(item))
    this.tileRects.push({
      level: item.level ?? item.label,
      x,
      y,
      w,
      h: TILE_H,
      thumb:
        thumb === null
          ? null
          : { x: x + THUMB_X, y: y + THUMB_Y, w: thumbW, h: THUMB_H },
      locked,
    })
  }

  /**
   * The overworld map: World 1's nodes along the winding trail the operator picked (mockup B), joined
   * by a dashed path. A node's own line carries its Relic Coins and best time when it is playable and
   * the reason it is not when it is not, so a map that never read the save cannot look right.
   */
  private drawMap(view: MenuView): void {
    const map = view.map
    if (map === undefined) return
    const heading = map.heading ?? OVERLAY_TEXT.world
    const hint = view.hint ?? MENU_HINT.tiles
    const w = Math.min(this.viewW - 16, 240)
    const h = Math.min(VIEW_H - 16, 200)
    const x = Math.round((this.viewW - w) / 2)
    const y = Math.round((VIEW_H - h) / 2)
    const bonus = map.area === BONUS_AREA
    // The bonus area is drawn in its own look: the hilltop town at the blue hour, with the clock face
    // stopped at 13 and the stair behind it as the way in. Every world's map keeps the brass panel.
    if (bonus) drawBonusMapPanel(this.ctx, x, y, w, h)
    else this.panel(x, y, w, h)
    this.overlayBox = { x, y, w, h }
    const cx = x + w / 2

    this.centred(heading, cx, y + PANEL_PAD_TOP, 'brassLight')
    // The finished mark sits by the title when the game is finished.
    if (map.finished === true) {
      drawFinishedMark(this.ctx, Math.round(cx - textWidth(heading) / 2) - 22, y + PANEL_PAD_TOP - 4)
      this.finishedMarks += 1
    }

    // The world's collection totals first — the map's answer to "what is left" for both dimensions.
    let rowsTop = y + PANEL_PAD_TOP + 12
    if (map.completion !== undefined) {
      const line = completionLine(map.completion)
      if (line !== '') {
        this.centredRich(line, cx, rowsTop, (ch) => tallyInk(ch, 'cream'))
        this.overlayLines.push(`${heading.split(' ·')[0]} ${line}`)
        rowsTop += 10
      }
    }
    // The payoff line: every world has collected everything the bonus world gates on. It stands on a
    // world's own map, where the gate opens; the bonus area itself carries only its title BONUS WORLD.
    if (map.bonusUnlocked === true && !bonus) {
      this.centred(OVERLAY_TEXT.bonusUnlocked, cx, rowsTop, 'brassLight')
      this.overlayLines.push(OVERLAY_TEXT.bonusUnlocked)
      rowsTop += 10
    }
    // The 100 % marker: only when every world-1 level is cleared, so the map shows the world is done.
    if (map.cleared === true) {
      this.centred(OVERLAY_TEXT.worldComplete, cx, rowsTop, 'brassLight')
      rowsTop += 10
    }
    const hintY = y + h - PANEL_PAD_BOTTOM - 7
    const box = { x: x + 8, y: rowsTop, w: w - 16, h: Math.max(0, hintY - 8 - rowsTop) }
    const layout = layoutMap(map.nodes, map.counts, box, map.area, map.secretExit)

    // The trail first, so every disc and every line of text sits over it. The bonus area's trail is
    // snow-white over the night panel; every world keeps the brass one.
    const ctx = this.ctx
    ctx.save()
    ctx.strokeStyle = bonus ? BONUS_LOOK.snowShade : INK.brass
    ctx.lineWidth = 1
    ctx.setLineDash([3, 2])
    for (const c of layout.connectors) {
      ctx.beginPath()
      ctx.moveTo(Math.round(c.x1), Math.round(c.y1))
      ctx.lineTo(Math.round(c.x2), Math.round(c.y2))
      ctx.stroke()
    }
    ctx.setLineDash([])
    ctx.restore()

    for (let i = 0; i < layout.nodes.length; i++) {
      const node = layout.nodes[i]
      this.mapNode(node, i === view.index, map.finished === true && node.id === map.finishedNode, bonus)
    }

    // The bonus area's step arrow: a clickable (or tappable) chip at the panel's edge, beside the
    // node the step starts from — right of the base area's last node to enter the bonus area, left of
    // B-1 to step back. The keyboard's Right/Left on those nodes does the same.
    if (map.bonusStep !== undefined && layout.nodes.length > 0) {
      const anchor = map.bonusStep === 'in' ? layout.nodes[layout.nodes.length - 1] : layout.nodes[0]
      const ay = Math.max(y + 14, Math.min(hintY - 16, anchor.y + 1))
      const ax = map.bonusStep === 'in' ? x + w - 15 : x + 3
      this.mapStepArrow(map.bonusStep, ax, ay, bonus)
      this.mapStep = { dir: map.bonusStep, x: ax, y: ay, w: 12, h: 14 }
      this.overlayLines.push(map.bonusStep === 'in' ? 'BONUS AREA >' : '< BONUS AREA')
    }

    this.centred(hint, cx, hintY, 'echo')
  }

  /**
   * The map's step arrow: a small chip with a pixel triangle pointing right (`in`) or left (`out`),
   * in the map's own inks — snow over night on the bonus area, brass over the panel on a world's map.
   */
  private mapStepArrow(dir: 'in' | 'out', x: number, y: number, bonus: boolean): void {
    const ctx = this.ctx
    ctx.fillStyle = bonus ? BONUS_LOOK.snowShade : INK.brass
    ctx.fillRect(x, y, 12, 14)
    ctx.fillStyle = bonus ? BONUS_LOOK.nightTop : INK.panel
    ctx.fillRect(x + 1, y + 1, 10, 12)
    const ink = bonus ? BONUS_LOOK.snow : INK.brassLight
    const rows = ['#....', '##...', '###..', '####.', '###..', '##...', '#....']
    ctx.fillStyle = ink
    for (let row = 0; row < rows.length; row++) {
      for (let col = 0; col < rows[row].length; col++) {
        if (rows[row][col] !== '#') continue
        const dx = dir === 'in' ? col : rows[row].length - 1 - col
        ctx.fillRect(x + 4 + dx, y + 4 + row, 1, 1)
      }
    }
  }

  /**
   * One map node: a disc carrying the level id, then its line underneath. An open node wears the
   * brass inks; a locked or unbuilt one wears steel, so it reads as unstartable at a glance. On the
   * bonus area an open node wears snow white (amber when selected) and its line stays snow white.
   */
  private mapNode(node: MapNodeBox, selected: boolean, finished = false, bonus = false): void {
    const playable = node.state === 'open'
    const discW = 30
    const dx = Math.round(node.x + (node.w - discW) / 2)
    const dy = node.y
    const rim = playable
      ? selected
        ? INK.brassLight
        : bonus
          ? BONUS_LOOK.snow
          : INK.brass
      : selected
        ? bonus
          ? BONUS_LOOK.snowShade
          : INK.steelLight
        : bonus
          ? BONUS_LOOK.iceDark
          : INK.steel
    const ctx = this.ctx
    ctx.fillStyle = rim
    ctx.fillRect(dx, dy, discW, MAP_DISC_H)
    ctx.fillStyle = bonus ? BONUS_LOOK.nightTop : INK.panel
    ctx.fillRect(dx + 1, dy + 1, discW - 2, MAP_DISC_H - 2)
    const lx = Math.round(dx + (discW - textWidth(node.label)) / 2)
    const ly = Math.round(dy + (MAP_DISC_H - GLYPH_H) / 2)
    this.text(node.label, lx, ly, playable ? (selected ? 'brassLight' : 'cream') : 'steelLight')
    const mx = Math.round(node.x + (node.w - lineWidth(node.meta)) / 2)
    this.richText(node.meta, mx, dy + MAP_DISC_H + 2, (ch) => tallyInk(ch, playable ? 'cream' : 'steelLight'))
    // The finished mark sits on the finished level's tile, just right of the disc so the level's number stays readable.
    if (finished) {
      drawFinishedMark(this.ctx, dx + 32, dy - 4)
      this.finishedMarks += 1
    }
    // One recorded line per node, so the browser check reads the map exactly as it is on screen.
    this.overlayLines.push(`${node.label} ${node.meta}`)
  }

  private bestLine(bestSeconds: number | null): string {
    return bestSeconds === null ? OVERLAY_TEXT.noBest : `${OVERLAY_TEXT.best} ${formatTime(bestSeconds)}`
  }

  private menuRowWidth(label: string): number {
    return textWidth('>') + 4 + textWidth(label)
  }

  /**
   * One plain row: a marker on the selected row, then the label. The drawn line is recorded, so the
   * browser check reads the menu exactly as it is on screen.
   */
  private menuRow(label: string, selected: boolean, cx: number, y: number): void {
    let gx = Math.round(cx - this.menuRowWidth(label) / 2)
    if (selected) this.text('>', gx, y, 'brassLight')
    gx += textWidth('>') + 4
    this.text(label, gx, y, selected ? 'brassLight' : 'cream')
    this.overlayLines.push(label)
  }

  private volumeRowWidth(): number {
    const labelW = textWidth(OVERLAY_TEXT.effects)
    const barW = BAR_SEGMENTS * (SEGMENT_W + 1) - 1
    return textWidth('>') + 4 + labelW + 6 + barW + 6 + textWidth('100')
  }

  /**
   * One slider: a marker on the selected row, the label, a 10-segment bar and the level as a number.
   * The drawn line is recorded as `MUSIC 50` so the browser check reads exactly what is on screen.
   */
  private volumeRow(label: string, level: number, selected: boolean, cx: number, y: number): void {
    const labelW = textWidth(OVERLAY_TEXT.effects)
    const barW = BAR_SEGMENTS * (SEGMENT_W + 1) - 1
    const number = String(Math.round(level * 100))
    let gx = Math.round(cx - this.volumeRowWidth() / 2)
    if (selected) this.text('>', gx, y, 'brassLight')
    gx += textWidth('>') + 4
    this.text(label, gx, y, selected ? 'brassLight' : 'cream')
    gx += labelW + 6
    const lit = Math.round(level * BAR_SEGMENTS)
    for (let i = 0; i < BAR_SEGMENTS; i++) {
      this.ctx.fillStyle = i < lit ? INK.brassLight : INK.brass
      const segH = i < lit ? SEGMENT_H : 1
      this.ctx.fillRect(gx + i * (SEGMENT_W + 1), y + 1 + SEGMENT_H - segH, SEGMENT_W, segH)
    }
    gx += barW + 6
    this.text(number, gx, y, 'cream')
    this.overlayLines.push(`${label} ${number}`)
  }
}

/** A run time as `M:SS.t` — the shape the spec's HUD shows. Integer maths throughout, because a
 *  float remainder truncates: 5.1 seconds renders `0:05.0` if you take `(rest - whole) * 10`. */
export function formatTime(seconds: number): string {
  const tenths = Math.floor(seconds * 10)
  const minutes = Math.floor(tenths / 600)
  const whole = Math.floor((tenths % 600) / 10)
  const tenth = tenths % 10
  return `${minutes}:${String(whole).padStart(2, '0')}.${tenth}`
}

/**
 * A results-screen delta in tenths of a second, signed: `+1.2` lost, `-0.3` gained, `0.0` even.
 * Rounded rather than truncated — a section that ends 0.04 s later is not worth a `+0.0`.
 */
export function formatDelta(seconds: number): string {
  const tenths = Math.round(seconds * 10)
  if (tenths === 0) return '0.0'
  const sign = tenths < 0 ? '-' : '+'
  const abs = Math.abs(tenths)
  return `${sign}${Math.floor(abs / 10)}.${abs % 10}`
}

/** The results screen's medal line: `MEDAL GOLD`, or `MEDAL --` when the run missed bronze. */
export function medalLine(medal: string | null): string {
  return medal === null ? OVERLAY_TEXT.noMedal : `${OVERLAY_TEXT.medal} ${medal}`
}

/** One results-screen section line: `S1 0:04.2 -0.3`, or `S1 0:04.2 --` before a best exists. */
export function sectionLine(section: SectionLine): string {
  const delta = section.delta === null ? '--' : formatDelta(section.delta)
  return `${section.label} ${formatTime(section.seconds)} ${delta}`
}
