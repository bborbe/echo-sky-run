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

export type GameScreen = 'tiles' | 'level' | 'pause' | 'settings' | 'results' | 'ending'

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
  // The ending's only exit is back to the map: the world is finished, so there is no RETRY or
  // CONTINUE. The row id is `menu`, which `activate` already routes to the tile view.
  ending: [{ id: 'menu', label: 'MAP' }],
}

const NO_ITEMS: readonly MenuItem[] = []

/** What a screen needs to build rows that depend on the run rather than on the screen alone. */
export interface MenuContext {
  /**
   * The level `CONTINUE` starts: the finished level's successor, already gated on the save's unlock
   * by the caller (see `continueLevel`). Absent when there is nothing to continue into, which is what
   * keeps the row off the last level and off a successor the save has not reached.
   */
  readonly next?: string
  /**
   * True when the skip-a-level assist is on. The pause menu then leads with a SKIP LEVEL row, which
   * marks the level skipped and returns to the tile view with its successor unlocked.
   */
  readonly assistSkip?: boolean
  /** The live settings values, so the settings screen's labels are built from them. */
  readonly settings?: SettingsView
}

/**
 * The results screen's rows: `CONTINUE` first when there is a level to continue into, then the three
 * fixed rows. `CONTINUE` carries the level it starts in `level`, exactly as a tile does, so the shell
 * needs no path of its own for it — confirming a row already starts whatever level that row names.
 */
function resultsRows(next: string | undefined): readonly MenuItem[] {
  if (next === undefined) return MENUS.results
  return [{ id: 'continue', label: 'CONTINUE', level: next }, ...MENUS.results]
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
    { id: 'rebind', label: view.capturing ? 'PRESS A KEY' : `REBIND ${view.rebindAction.toUpperCase()}` },
    { id: 'reset', label: 'RESET DEFAULTS' },
    { id: 'controls', label: 'CONTROLS' },
    { id: 'back', label: 'BACK' },
  ]
}

/**
 * The rows a screen shows. `tiles` returns the catalogue's rows, supplied by the shell; every other
 * screen reads its static `MENUS` entry, and the results screen additionally takes the level it may
 * continue into. The pause menu leads with SKIP LEVEL only when the assist is on, and the settings
 * screen builds its rows from the live values.
 */
export function menuFor(
  screen: GameScreen,
  tiles: readonly MenuItem[] = [],
  context: MenuContext = {},
): readonly MenuItem[] {
  if (screen === 'level') return NO_ITEMS
  if (screen === 'tiles') return tiles
  if (screen === 'results') return resultsRows(context.next)
  if (screen === 'pause' && context.assistSkip === true) return [SKIP_ROW, ...MENUS.pause]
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
 * The vertical scroll offset (pixels) that keeps row `index` inside a `viewport` tall window.
 * `rows` are the row heights in drawing order, not tile counts; `current` is the offset already
 * applied, so a row already in view does not make the panel jump. The offset stays between 0 and the
 * point where the content's end meets the viewport's bottom.
 */
export function scrollToRow(rows: readonly number[], index: number, viewport: number, current = 0): number {
  const total = rows.reduce((sum, n) => sum + n, 0)
  if (rows.length === 0 || viewport <= 0 || total <= viewport) return 0
  const row = Math.max(0, Math.min(index, rows.length - 1))
  const top = rowStart(rows, row)
  const bottom = top + rows[row]
  const max = total - viewport
  let offset = Math.max(0, Math.min(current, max))
  if (top < offset) offset = top
  else if (bottom > offset + viewport) offset = bottom - viewport
  return Math.max(0, Math.min(offset, max))
}

/** The furthest the content can scroll: its end meeting the viewport's bottom, never negative. */
export function maxScroll(rows: readonly number[], viewport: number): number {
  if (rows.length === 0 || viewport <= 0) return 0
  let total = 0
  for (const height of rows) total += height
  return Math.max(0, total - viewport)
}

/**
 * The scroll offset after a wheel or drag of `delta` pixels: the same clamping as `scrollToRow`,
 * but the selection is not consulted — the list moves where the player asks it to. A delta that
 * would leave the content stops at the top or bottom edge.
 */
export function scrollByRows(rows: readonly number[], viewport: number, current: number, delta: number): number {
  const max = maxScroll(rows, viewport)
  return Math.max(0, Math.min(current + delta, max))
}

/** True when row `index` has any pixel inside the viewport at `offset`. */
export function rowVisible(rows: readonly number[], index: number, viewport: number, offset: number): boolean {
  if (index < 0 || index >= rows.length || viewport <= 0) return false
  const top = rowStart(rows, index)
  return top + rows[index] > offset && top < offset + viewport
}

/** `scrollToRow` for a list of uniform rows, without building an array every frame. */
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

/** `scrollByRows` for uniform rows, without allocating a heights array on a wheel event. */
export function scrollUniformBy(count: number, pitch: number, viewport: number, current: number, delta: number): number {
  if (count <= 0 || pitch <= 0 || viewport <= 0) return 0
  const max = Math.max(0, count * pitch - viewport)
  return Math.max(0, Math.min(current + delta, max))
}

/** `rowVisible` for uniform rows, without allocating a heights array every frame. */
export function uniformRowVisible(count: number, pitch: number, index: number, viewport: number, offset: number): boolean {
  if (index < 0 || index >= count || pitch <= 0 || viewport <= 0) return false
  const top = index * pitch
  return top + pitch > offset && top < offset + viewport
}

/** True when the row is one of the settings screen's volume sliders. */
export function isVolumeRow(item: MenuItem | undefined): boolean {
  return item?.id === 'music' || item?.id === 'effects'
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
export function activate(screen: GameScreen, id: MenuId): Activation {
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
      return { screen: 'pause', restart: false, controls: false }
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
 * Where the back key (Esc / pad B) goes from each screen. Null means it does nothing there — the
 * tile view is the root, so it has nowhere to go back to.
 */
export function backTarget(screen: GameScreen): GameScreen | null {
  switch (screen) {
    case 'level':
      return 'pause'
    case 'pause':
      return 'level'
    case 'settings':
      return 'pause'
    case 'results':
      return 'tiles'
    case 'ending':
      return 'tiles'
    case 'tiles':
      return null
  }
}
