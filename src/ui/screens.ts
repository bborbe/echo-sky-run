/**
 * The game loop's screens as a pure state machine: tiles → level → results → retry or tiles, and the
 * pause menu that reaches the settings screen. DOM-free and canvas-free, so the navigation rules are
 * unit tests and the shell and the renderer only apply what this decides.
 *
 * `GameScreen` rather than `Screen`: the DOM already owns that name.
 *
 * `tiles` is the level-select screen that replaced the old title: one row per catalogue level, so the
 * first screen is the game's shop window rather than a START button that always begins 1-1.
 */

import { OVERLAY_TEXT } from '../render/art/font.ts'

export type GameScreen = 'tiles' | 'level' | 'pause' | 'settings' | 'results' | 'ending' | 'clockending'

/** What a menu row does. `music` and `effects` are the settings screen's volume sliders. */
export type MenuId =
  | 'level'
  | 'controls'
  | 'resume'
  | 'restart'
  | 'settings'
  | 'music'
  | 'effects'
  | 'back'
  | 'continue'
  | 'retry'
  | 'share'
  | 'menu'
  | 'skip'
  | 'speed'
  | 'invincible'
  | 'longEcho'
  | 'recharge'
  | 'reducedMotion'
  | 'rebind'
  | 'reset'
  | 'feedback'

/** A level's Relic-Coin tally: collected against the coins its map places. */
export interface MenuItemCoins {
  readonly found: number
  readonly total: number
}

export interface MenuItem {
  readonly id: MenuId
  /** The label the pixel font draws. Uppercase: the font has no lowercase. */
  readonly label: string
  /** The level a tile row starts. Absent on every non-tile row. */
  readonly level?: string
  /**
   * True when the tile is locked: the tile view draws it dimmed and confirming it starts nothing.
   * A locked tile stays focusable, so its still preview still shows.
   */
  readonly locked?: boolean
  /**
   * True on a found secret level's tile: the tile view draws its `✦` star on the corner, so a secret
   * reads as a secret rather than as one more level in the row. Absent on every other tile.
   */
  readonly secret?: boolean
  /**
   * The level's Relic Coins found of those it places, when it places any. Absent on a level without
   * coins (and on every non-tile row), so its tile draws nothing instead of an empty tally.
   */
  readonly coins?: MenuItemCoins
  /**
   * True once this level's secret exit is found, false while it is still hidden. Absent on a level
   * that holds no secret exit (and on every non-tile row), so only a level with one wears the mark.
   */
  readonly secretExit?: boolean
  /**
   * True on a bonus-world tile whose level module does not exist yet (none today: B-1 to B-4 are
   * built): the tile is drawn as a placeholder reading NOT BUILT YET. It is locked too, so it can be
   * focused but never started.
   */
  readonly unbuilt?: boolean
}

/**
 * The rows each menu screen shows, in drawing order. The tile view's rows are the catalogue itself
 * (see `menuFor`'s `tiles` argument), so its static entry is empty — it exists so the screen is part
 * of this model rather than a special case beside it.
 *
 * The results screen's `CONTINUE` row is not here: it depends on which level finished and whether the
 * save holds its successor, so `menuFor` prepends it. These are the three rows that are always there.
 */
export const MENUS: Readonly<Record<Exclude<GameScreen, 'level'>, readonly MenuItem[]>> = {
  tiles: [],
  pause: [
    { id: 'resume', label: 'RESUME' },
    { id: 'restart', label: 'RESTART' },
    { id: 'settings', label: 'SETTINGS' },
    { id: 'menu', label: 'QUIT' },
  ],
  settings: [
    { id: 'music', label: 'MUSIC' },
    { id: 'effects', label: 'EFFECTS' },
    { id: 'controls', label: 'CONTROLS' },
    { id: 'back', label: 'BACK' },
  ],
  results: [
    { id: 'retry', label: 'RETRY' },
    { id: 'share', label: 'SHARE' },
    { id: 'menu', label: 'MENU' },
  ],
  // The ending's own exit is back to the map; there is no RETRY. Its `CONTINUE` row is not here: it
  // depends on whether the next world's first level is open (the Baron opens World 2), so `menuFor`
  // prepends it. The row id is `menu`, which `activate` already routes to the tile view.
  ending: [{ id: 'menu', label: 'MAP' }],
  // The Clockmaker's own ending has no rows: any key skips it to the map once its first second has
  // passed, and without a key it returns to the map by itself when the credits have run out.
  clockending: [],
}

/**
 * The level selection's fixed SETTINGS entry. It lives in the tile panel's chrome rather than in the
 * scrolling catalogue, so a player finds it on the first screen before starting a level; the shell
 * appends it after the catalogue's tiles, so every tile keeps its index.
 */
export const TILES_SETTINGS_ROW: MenuItem = { id: 'settings', label: 'SETTINGS' }

const NO_ITEMS: readonly MenuItem[] = []

/** What a screen needs to build rows that depend on the run rather than on the screen alone. */
export interface MenuContext {
  /**
   * The level `CONTINUE` starts: the finished level's successor, already gated on the save's unlock
   * by the caller (see `continueLevel`). Absent when there is nothing to continue into, which is what
   * keeps the row off the last level (the Clockmaker) and off a successor the save has not reached.
   * The results and ending screens both read it.
   */
  readonly next?: string
  /**
   * True when the skip-a-level assist is on. The pause menu then leads with a SKIP LEVEL row, which
   * marks the level skipped and returns to the tile view with its successor unlocked.
   */
  readonly assistSkip?: boolean
  /** The live settings values, so the settings screen's labels are built from them. */
  readonly settings?: SettingsView
  /**
   * True while a session log is recording (`?track=1`): the pause menu and the results screen then
   * offer a FEEDBACK row that writes a note into the log. Absent on every other screen, and false
   * when tracking is off, so a normal player sees the old rows only.
   */
  readonly feedback?: boolean
}

/** The FEEDBACK row, offered only while a session log is recording. */
const FEEDBACK_ROW: MenuItem = { id: 'feedback', label: 'FEEDBACK' }

/**
 * The results screen's rows: `CONTINUE` first when there is a level to continue into, then the three
 * fixed rows, and FEEDBACK last while a session log is recording. `CONTINUE` carries the level it
 * starts in `level`, exactly as a tile does, so the shell needs no path of its own for it —
 * confirming a row already starts whatever level that row names.
 */
function resultsRows(next: string | undefined, feedback = false): readonly MenuItem[] {
  const rows = next === undefined ? MENUS.results : [{ id: 'continue' as const, label: 'CONTINUE', level: next }, ...MENUS.results]
  return feedback ? [...rows, FEEDBACK_ROW] : rows
}

/**
 * The ending screen's rows: `CONTINUE` first when the next world's first level is open, then the MAP
 * exit. The Baron's ending stands over World 2's first level, so the same row the results screen
 * carries leads on from there; the Clockmaker's `clockending` has no rows of its own.
 */
function endingRows(next: string | undefined): readonly MenuItem[] {
  if (next === undefined) return MENUS.ending
  return [{ id: 'continue', label: 'CONTINUE', level: next }, ...MENUS.ending]
}

/** The skip-a-level row, offered only when the assist is on. */
const SKIP_ROW: MenuItem = { id: 'skip', label: 'SKIP LEVEL' }

/**
 * What the settings screen shows for the values it edits. Kept as plain data so the row labels — the
 * only place a setting is visible — are a pure function the screen test can read.
 */
export interface SettingsView {
  readonly speed: number
  readonly invincible: boolean
  readonly longEcho: boolean
  readonly recharge: boolean
  readonly reducedMotion: boolean
  /** The action the REBIND row will capture, as its label name. */
  readonly rebindAction: string
  /** The key that action uses now, as its keycap name: the row names it so nobody has to look it up. */
  readonly rebindKey: string
  /** True while the REBIND row is waiting for the next press. */
  readonly capturing: boolean
}

/**
 * The settings screen's rows, in drawing order: the two volume sliders, then speed, each assist,
 * reduced motion, rebind, reset, the controls card and back. Values ride in the label so a player
 * reads the setting without opening anything.
 */
export function settingsRows(view: SettingsView): readonly MenuItem[] {
  return [
    { id: 'music', label: 'MUSIC' },
    { id: 'effects', label: 'EFFECTS' },
    { id: 'speed', label: `SPEED ${view.speed}%` },
    { id: 'invincible', label: `INVINCIBLE ${view.invincible ? 'ON' : 'OFF'}` },
    { id: 'longEcho', label: `ECHO LIFE ${view.longEcho ? 'LONG' : 'NORMAL'}` },
    { id: 'recharge', label: `RECHARGE ${view.recharge ? 'ON' : 'OFF'}` },
    { id: 'reducedMotion', label: `REDUCED MOTION ${view.reducedMotion ? 'ON' : 'OFF'}` },
    { id: 'rebind', label: view.capturing ? 'PRESS A KEY' : `REBIND ${view.rebindAction.toUpperCase()}: ${view.rebindKey}` },
    { id: 'reset', label: 'RESET DEFAULTS' },
    { id: 'controls', label: 'CONTROLS' },
    { id: 'back', label: 'BACK' },
  ]
}

/**
 * The rows a screen shows. `tiles` returns the catalogue's rows, supplied by the shell; every other
 * screen reads its static `MENUS` entry, and the results and ending screens additionally take the
 * level they may continue into. The pause menu leads with SKIP LEVEL only when the assist is on, and
 * the settings screen builds its rows from the live values.
 */
export function menuFor(
  screen: GameScreen,
  tiles: readonly MenuItem[] = [],
  context: MenuContext = {},
): readonly MenuItem[] {
  if (screen === 'level') return NO_ITEMS
  if (screen === 'tiles') return tiles
  if (screen === 'results') return resultsRows(context.next, context.feedback === true)
  if (screen === 'ending') return endingRows(context.next)
  if (screen === 'pause' && (context.assistSkip === true || context.feedback === true)) {
    const rows = context.assistSkip === true ? [SKIP_ROW, ...MENUS.pause] : MENUS.pause
    return context.feedback === true ? [...rows, FEEDBACK_ROW] : rows
  }
  if (screen === 'settings' && context.settings !== undefined) return settingsRows(context.settings)
  return MENUS[screen]
}

/** A selection that wraps at both ends, so a short list never dead-ends. */
export function moveSelection(count: number, index: number, dir: -1 | 1): number {
  if (count <= 0) return 0
  return (((index + dir) % count) + count) % count
}

/**
 * True when confirming the row may act. Every row can, except a locked tile: the tile view keeps it
 * focusable so its preview still shows, but confirming it must neither start the level nor leave the
 * screen.
 */
export function canActivate(item: MenuItem | undefined): boolean {
  return item !== undefined && item.locked !== true
}

/** A direction the tile view's focus moves in. */
export type FocusDirection = 'up' | 'down' | 'left' | 'right'

/** The first flat index of `row`, from the per-row counts. */
function rowStart(rows: readonly number[], row: number): number {
  let start = 0
  for (let r = 0; r < row; r++) start += rows[r]
  return start
}

/**
 * The row (set) a flat tile index sits in, given how many tiles each row holds. Returns 0 for an
 * empty grid or an index past the end, so a caller never reads a missing row.
 */
export function rowOfIndex(rows: readonly number[], index: number): number {
  let start = 0
  for (let r = 0; r < rows.length; r++) {
    start += rows[r]
    if (index < start) return r
  }
  return 0
}

/**
 * Move the tile view's focus one step in `dir` across a grid with one row per set.
 *
 * The model is the flat `selected` index the game already uses, extended to two dimensions:
 *  - left / right walk the tiles in reading order and wrap at the catalogue's ends — left at the
 *    very first tile lands on the last, right at the last lands on the first. That is what carries
 *    focus from one set into the next at a row's edge.
 *  - up / down move between rows (sets), keeping the column where the target row is long enough and
 *    clamping to its last tile where it is not, wrapping from the first row to the last and back.
 * A single row or a single tile stays put, which is the shape the one-level catalogue has today.
 */
export function moveFocus(rows: readonly number[], index: number, dir: FocusDirection): number {
  const total = rows.reduce((sum, n) => sum + n, 0)
  if (total <= 0) return 0
  const from = index < 0 || index >= total ? 0 : index
  if (dir === 'left') return (from - 1 + total) % total
  if (dir === 'right') return (from + 1) % total
  const row = rowOfIndex(rows, from)
  const col = from - rowStart(rows, row)
  const target = dir === 'up' ? (row - 1 + rows.length) % rows.length : (row + 1) % rows.length
  const targetCol = Math.min(col, Math.max(0, rows[target] - 1))
  return rowStart(rows, target) + targetCol
}

/**
 * The focus rows of the tile screen: the catalogue's set rows, and — when the screen carries the fixed
 * SETTINGS entry — one more row of its own for it. `moveFocus` over these rows reaches SETTINGS by
 * pressing down from a set row or right from the last tile, and returns from it to the last set row.
 */
export function tileFocusRows(setRows: readonly number[], withSettings: boolean): readonly number[] {
  return withSettings ? [...setRows, 1] : setRows
}

/**
 * The vertical scroll offset (pixels) that keeps row `index` inside a `viewport` tall window, for
 * a list of uniform rows without building a heights array every frame. `current` is the offset
 * already applied, so a row already in view does not make the panel jump; the offset stays between
 * 0 and the point where the content's end meets the viewport's bottom.
 */
export function scrollToUniformRow(count: number, pitch: number, index: number, viewport: number, current = 0): number {
  if (count <= 0 || pitch <= 0 || viewport <= 0) return 0
  const total = count * pitch
  if (total <= viewport) return 0
  const row = Math.max(0, Math.min(index, count - 1))
  const top = row * pitch
  const bottom = top + pitch
  const max = total - viewport
  let offset = Math.max(0, Math.min(current, max))
  if (top < offset) offset = top
  else if (bottom > offset + viewport) offset = bottom - viewport
  return Math.max(0, Math.min(offset, max))
}

/**
 * The scroll offset after a wheel or drag of `delta` pixels: the selection is not consulted — the
 * list moves where the player asks it to, and a delta that would leave the content stops at the top
 * or bottom edge. The fraction is kept for trackpads; the renderer rounds it where it draws.
 */
export function scrollUniformBy(count: number, pitch: number, viewport: number, current: number, delta: number): number {
  if (count <= 0 || pitch <= 0 || viewport <= 0) return 0
  const max = Math.max(0, count * pitch - viewport)
  return Math.max(0, Math.min(current + delta, max))
}


/** True when the row is one of the settings screen's volume sliders. */
export function isVolumeRow(item: MenuItem | undefined): boolean {
  return item?.id === 'music' || item?.id === 'effects'
}

/**
 * The settings screen's footer line for the selected row: how that row is changed, so a player reads
 * the way to change it off the screen itself instead of guessing. The volume rows keep their slider
 * line; every other row names the keys that change it, and the BACK row says only that it goes back.
 */
export function settingsHintFor(
  item: MenuItem | undefined,
  keys?: { readonly controls?: string; readonly back?: string; readonly pad?: boolean; readonly capturing?: boolean },
): string {
  if (keys?.capturing === true) return keys.pad === true ? 'B: CANCEL' : 'ESC: CANCEL'
  const base = settingsHintBase(item)
  if (keys?.pad === true) {
    // Pad labels: A confirms, B goes back; the keyboard's Space and Esc do not belong on a pad.
    return base.replace(/SPACE \/ A/g, 'A').replace(/SPACE: /g, 'A: ').replace(/ESC \/ B/g, 'B').replace(/ESC\/B/g, 'B')
  }
  if (keys?.back === undefined) return base
  return base.replace(/ESC/g, keys.back)
}

function settingsHintBase(item: MenuItem | undefined): string {
  if (item === undefined) return OVERLAY_TEXT.settingsHint
  if (isVolumeRow(item)) return OVERLAY_TEXT.settingsHint
  switch (item.id) {
    case 'speed':
    case 'rebind':
      return OVERLAY_TEXT.settingsHintStep
    case 'controls':
      return OVERLAY_TEXT.settingsHintOpen
    case 'reset':
      return OVERLAY_TEXT.settingsHintReset
    case 'back':
      return OVERLAY_TEXT.settingsHintBack
    case 'invincible':
    case 'longEcho':
    case 'recharge':
    case 'reducedMotion':
      return OVERLAY_TEXT.settingsHintToggle
    default:
      // A row this screen does not know keeps the generic line rather than claiming a toggle.
      return OVERLAY_TEXT.settingsHint
  }
}

/** What confirming a row does. */
export interface Activation {
  /** The screen after the press. */
  readonly screen: GameScreen
  /** True when the level must start again from the top. */
  readonly restart: boolean
  /** True when the press opens the controls card instead of changing the screen. */
  readonly controls: boolean
}

/**
 * Confirm the selected row. `controls` opens the DOM card over whatever screen is up, so the screen
 * itself does not change — that is what lets the pause menu keep its own "H / SELECT: CONTROLS" line and
 * the settings screen offer the card as a row.
 *
 * A tile row's level is carried by its `MenuItem.level`, not by this switch: `activate` says "start a
 * level", and the shell resolves which one from the selected row. `CONTINUE` is the same shape — its
 * row carries the successor, so continuing is a plain start of that level, never a retry of the one
 * that just finished.
 */
export function activate(screen: GameScreen, id: MenuId, settingsOrigin: GameScreen | null = null): Activation {
  switch (id) {
    case 'level':
    case 'restart':
    case 'retry':
    case 'continue':
      return { screen: 'level', restart: true, controls: false }
    case 'resume':
      return { screen: 'level', restart: false, controls: false }
    case 'settings':
      return { screen: 'settings', restart: false, controls: false }
    case 'back':
      // BACK leaves the settings for the screen they were opened from: the pause menu inside a
      // level, or the level selection when they were opened from there.
      return { screen: screen === 'settings' && settingsOrigin === 'tiles' ? 'tiles' : 'pause', restart: false, controls: false }
    case 'menu':
      return { screen: 'tiles', restart: true, controls: false }
    case 'skip':
      // Skipping leaves the level for the tile view; the shell marks the save skipped on the way.
      return { screen: 'tiles', restart: false, controls: false }
    case 'controls':
      return { screen, restart: false, controls: true }
    case 'share':
      // The share row acts without leaving the results screen; the shell builds the link.
      return { screen, restart: false, controls: false }
    case 'feedback':
      // The feedback row opens the note field over the screen without leaving it.
      return { screen, restart: false, controls: false }
    case 'music':
    case 'effects':
      return { screen, restart: false, controls: false }
    case 'speed':
    case 'invincible':
    case 'longEcho':
    case 'recharge':
    case 'reducedMotion':
    case 'rebind':
    case 'reset':
      // The settings rows edit a value in place; the screen never changes.
      return { screen, restart: false, controls: false }
  }
}

/**
 * Where the back key (Esc / pad B) goes from each screen. Null means it is not a back step there —
 * the tile view is the root, so its back key opens the settings screen instead. `settingsOrigin` is
 * the screen the settings were opened from: the pause menu or the level selection.
 */
export function backTarget(screen: GameScreen, settingsOrigin: GameScreen | null = null): GameScreen | null {
  switch (screen) {
    case 'level':
      return 'pause'
    case 'pause':
      return 'level'
    case 'settings':
      return settingsOrigin === 'tiles' ? 'tiles' : 'pause'
    case 'results':
      return 'tiles'
    case 'ending':
    case 'clockending':
      return 'tiles'
    case 'tiles':
      return null
  }
}
