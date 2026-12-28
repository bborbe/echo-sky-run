// Debug overlay: a thin readout of the state you cannot see on the canvas, on by default in the dev
// build and a backtick away, with O copying the current spot as a spawn URL so a visual bug can be
// reproduced exactly. Modelled on Driftline's src/debug/overlay.ts for the visibility rule.
//
// It is a small monospace strip along the top edge, not a game-styled panel (operator, 2026-11-01:
// "the debug infos should a the border ... small .. so they dont distract the view — does not have
// to match the game style ... is only for debugging while development"). It sits over the sky, never
// over the ground where Pip runs.
import { APP_VERSION, COMMIT_SHA } from '../build-info.ts'
import type { MusicTrack } from '../audio/score.ts'
import { CAMERA_LEAD_X } from '../render/camera.ts'

/** The query parameter that forces the overlay on (`1`) or off (`0`) at load. */
export const DEBUG_PARAM = 'debug'
/** Driftline's alias: `?dev=1` shows it exactly like `?debug=1`. */
export const DEV_PARAM = 'dev'

/**
 * Driftline's rule, plus the dev build's own default: `?debug=0` always hides, `?debug=1` or
 * `?dev=1` always shows, and otherwise a dev build shows it while a production build hides it — so
 * the dev server is useful without a parameter and a shipped screenshot carries no debug noise.
 */
export function debugVisible(search: string, devBuild: boolean): boolean {
  const params = new URLSearchParams(search)
  if (params.get(DEBUG_PARAM) === '0') return false
  if (params.get(DEBUG_PARAM) === '1' || params.get(DEV_PARAM) === '1') return true
  return devBuild
}

/** True when a keydown toggles the overlay: backtick, no repeat, no modifier, not typed into a field. */
export const debugToggle = (
  code: string,
  repeat: boolean,
  modified: boolean,
  inField: boolean,
): boolean => code === 'Backquote' && !repeat && !modified && !inField

/**
 * The key that copies a spawn URL. It used to be P, which meant a visible overlay stole the pause
 * key — with the overlay on by default in dev that would have cost every play gate its pause.
 */
export const DEBUG_COPY_KEY = 'KeyO'

export interface DebugStats {
  readonly fps: number
  /** The last frame's duration in ms. */
  readonly frameMs: number
  /** The 99th percentile frame duration over the recent window, in ms. */
  readonly frameP99Ms: number
  /** Fixed simulation steps the last frame ran. */
  readonly steps: number
  readonly x: number
  readonly y: number
  readonly vx: number
  readonly vy: number
  readonly grounded: boolean
  /** `small` or `super` — the Mushroom tier. */
  readonly power: string
  /** The P-meter, 0..112. */
  readonly meter: number
  readonly echoes: number
  readonly charge: number
  /** Frames left on the oldest Echo, or 0 with none. */
  readonly life: number
  /** The level id from `?level=`, `1-1` by default. */
  readonly level: string
  /** The camera's active look-ahead in pixels, so a play-test can see which `?lead=` it is running. */
  readonly lead: number
  /**
   * Whether the level has a midpoint flag at all, and whether Pip has claimed it. The flag's own
   * coordinates are a level constant, so they say nothing a screenshot needs.
   */
  readonly checkpoint: { readonly exists: boolean; readonly claimed: boolean }
  /** `playing`, `clear` or `dead`. */
  readonly runState: string
}

export interface DebugOverlay {
  update(stats: DebugStats): void
  visible(): boolean
  /** The overlay's own key handling; the shell calls it from its keydown listener. */
  onKeyDown(event: KeyboardEvent): void
  /** The last spawn URL copied, so a check can assert it without the clipboard. */
  lastSpawnUrl(): string | null
  /** The rendered field values, keyed by field — what a check reads instead of the DOM text. */
  values(): Readonly<Record<string, string>>
}

/** The query that spawns Pip at a spot: the level, and where to start him. */
export function spawnQuery(x: number, y: number): string {
  return `?level=1-1&x=${Math.round(x)}&y=${Math.round(y)}`
}

export interface SpawnPoint {
  readonly x: number
  readonly y: number
}

/** The spawn point from a `?level=1-1&x=&y=` URL, or null when the URL names no complete spot. */
export function readSpawn(search: string): SpawnPoint | null {
  const params = new URLSearchParams(search)
  const rawX = params.get('x')
  const rawY = params.get('y')
  // `Number(null)` and `Number('')` are both 0, so the raw strings are checked before converting —
  // otherwise a URL with no spot at all would spawn Pip at the world origin.
  if (rawX === null || rawY === null || rawX.trim() === '' || rawY.trim() === '') return null
  const x = Number(rawX)
  const y = Number(rawY)
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null
  return { x, y }
}

/** The level id from `?level=`, `1-1` when absent or blank — the only level that ships today. */
export function readLevel(search: string): string {
  const raw = new URLSearchParams(search).get('level')
  return raw === null || raw.trim() === '' ? '1-1' : raw.trim()
}

/**
 * `?music=a`, `?music=b` or `?music=c` plays one of the bonus world's three candidate waltzes on any
 * level — the operator's way to hear them side by side on `?level=test-thirteenth-hour&music=a`.
 * Null when absent or anything else, so a typo plays the level's own track.
 */
export function readMusic(search: string): MusicTrack | null {
  const raw = new URLSearchParams(search).get('music')
  if (raw === null) return null
  const key = raw.trim().toLowerCase()
  return key === 'a' || key === 'b' || key === 'c' ? `thirteenth-hour-${key}` : null
}

/**
 * `?echo=<x>,<y>` places one Echo with its platform top at that spot when the level starts — the
 * screenshot tool's way to show an Echo over a chosen background without scripting a jump. Pixel
 * coordinates, like the spawn. Null when absent or malformed.
 */
export function readEchoSpot(search: string): SpawnPoint | null {
  const raw = new URLSearchParams(search).get('echo')
  if (raw === null) return null
  const parts = raw.split(',')
  if (parts.length !== 2 || parts.some((p) => p.trim() === '')) return null
  const x = Number(parts[0])
  const y = Number(parts[1])
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null
  return { x, y }
}

/**
 * `?freeze=1` starts the page paused. A screenshot taken from a spawn URL needs a still frame: the
 * debug overlay's O copies a spot, and a moving target would make every shot a different one.
 */
export function readFreeze(search: string): boolean {
  return new URLSearchParams(search).get('freeze') === '1'
}

/**
 * `?autopilot=1` hands the level to the scripted autopilot, so it plays itself in the browser — the
 * operator's way to watch a level clear without holding a key. Off unless exactly `1`.
 */
export function readAutopilot(search: string): boolean {
  return new URLSearchParams(search).get('autopilot') === '1'
}

/**
 * `?agent=1` hands the level to the trained learned policy, so it plays itself from the weights the
 * trainer produced — the playback half of "the game plays itself", and the sibling of `?autopilot=1`.
 * Off unless exactly `1`.
 */
export function readAgent(search: string): boolean {
  return new URLSearchParams(search).get('agent') === '1'
}

/**
 * `?imperfect=<seed>` hands the level to the imperfect runner for that seed, so the operator can
 * watch the human-shaped run a test measured and record it with `make agent-video`. Returns the seed,
 * or null when absent or not a finite number. The runner is seeded end to end, so one seed replays the
 * identical input stream a test produced.
 */
export function readImperfect(search: string): number | null {
  const raw = new URLSearchParams(search).get('imperfect')
  if (raw === null || raw === '') return null
  const seed = Number(raw)
  return Number.isFinite(seed) ? seed : null
}

/**
 * Whether an `?autopilot=1` run loops. Looping is opt-in via `?loop=1`, so a plain `?autopilot=1`
 * stays a single recorded clear on its results screen; add `loop=1` to watch the level clear over and
 * over. A run without the autopilot never loops, so `loop` on its own turns nothing on.
 */
export function readLoop(search: string): boolean {
  const params = new URLSearchParams(search)
  return params.get('autopilot') === '1' && params.get('loop') === '1'
}

/** `?ghost=1` races the checked-in 1-1 recording beside the live attempt. */
export function readGhost(search: string): boolean {
  return new URLSearchParams(search).get('ghost') === '1'
}

/**
 * `?ghosts=author,gold` — which recorded ghosts to draw. Absent, empty or unrecognised draws none,
 * so "all off" is the default and a typo shows nothing rather than guessing a tier.
 */
export function readGhosts(search: string): readonly string[] {
  const raw = new URLSearchParams(search).get('ghosts')
  if (raw === null) return []
  const tiers = raw.split(',').map((tier) => tier.trim().toLowerCase())
  return tiers.filter((tier) => GHOST_TIERS.includes(tier))
}

/** The tiers a `?ghosts=` value may name, fastest first. */
export const GHOST_TIERS: readonly string[] = ['author', 'gold', 'silver', 'bronze']

/**
 * `?tileRows=<n>`: test-only total number of rows the tile view should show, adding the not-yet-shipped
 * rows (World 5 and the bonus world) below the shipped catalogue so the scrolling check can exercise
 * six rows. Absent, malformed, or not more than the shipped rows leaves the shipped list alone.
 */
export const TILE_ROWS_PARAM = 'tileRows'
export function readTileRows(search: string): number {
  const raw = new URLSearchParams(search).get(TILE_ROWS_PARAM)
  if (raw === null || raw.trim() === '') return 0
  const rows = Number(raw)
  return Number.isInteger(rows) && rows > 0 ? Math.min(rows, 8) : 0
}

/** The query parameter that dials the camera's look-ahead, in pixels. */
export const LEAD_PARAM = 'lead'

/**
 * The widest look-ahead a URL may ask for. A guard, not a tuning choice: 160 is about 40% of the
 * 398 px view, well past the 30%-of-view version the operator rejected, so the dial can bracket
 * "too much" from both sides. It is deliberately generous — a clamp that sits inside the range the
 * operator is testing silently answers "not much" for every value past it.
 */
const LEAD_MAX_X = 160

/**
 * The camera's look-ahead from `?lead=<px>`, `CAMERA_LEAD_X` when the parameter is absent. Zero is a
 * real choice (no lead), so only an absent or unreadable value falls back to the default; a negative
 * or absurd one is clamped rather than trusted, so a stray URL cannot throw the framing.
 */
export function readLead(search: string): number {
  const raw = new URLSearchParams(search).get(LEAD_PARAM)
  if (raw === null || raw.trim() === '') return CAMERA_LEAD_X
  const px = Number(raw)
  if (!Number.isFinite(px)) return CAMERA_LEAD_X
  return Math.max(0, Math.min(LEAD_MAX_X, px))
}

/** One chip per field: the short label a reader scans, and the key a check reads it by. */
const ROWS: readonly (readonly [string, string])[] = [
  ['version', 'VER'],
  ['commit', 'SHA'],
  ['level', 'LVL'],
  ['lead', 'LEAD'],
  ['checkpoint', 'CP'],
  ['state', 'STATE'],
  ['fps', 'FPS'],
  ['frame', 'MS'],
  ['p99', 'P99'],
  ['steps', 'STEPS'],
  ['x', 'X'],
  ['y', 'Y'],
  ['vx', 'VX'],
  ['vy', 'VY'],
  ['grounded', 'GND'],
  ['power', 'PWR'],
  ['charge', 'CHG'],
  ['timer', 'TMR'],
  ['speed', 'MTR'],
]

const STYLE_ID = 'debug-overlay-style'

/**
 * A strip along the top edge. Deliberately not in the game's style — it is a development readout,
 * so it stays small and dim and out of the playfield (operator: "small .. so they dont distract the
 * view"). The sky is up here; Pip runs along the ground, never under it.
 */
const STYLES = `
#debug-overlay {
  position: fixed; top: 0; left: 0; right: 0;
  display: flex; flex-wrap: wrap; gap: 0 12px;
  padding: 2px 8px;
  background: rgba(10, 14, 20, 0.66); color: #cfe3ee;
  font: 10px/1.55 ui-monospace, SFMono-Regular, Menlo, monospace;
  pointer-events: none; z-index: 11;
}
#debug-overlay.hidden { display: none; }
#debug-overlay .k { color: #7fb8cc; margin-right: 3px; }
#debug-toast {
  position: fixed; left: 50%; bottom: 24px; transform: translateX(-50%);
  padding: 8px 14px; border-radius: 8px;
  background: rgba(20, 30, 40, 0.92); color: #f2f2f2;
  font: 12px ui-monospace, monospace; z-index: 12;
  opacity: 0; transition: opacity 120ms ease;
}
#debug-toast.show { opacity: 1; }
`

function installStyles(): void {
  if (document.getElementById(STYLE_ID) !== null) return
  const style = document.createElement('style')
  style.id = STYLE_ID
  style.textContent = STYLES
  document.head.append(style)
}

export interface DebugOptions {
  search: string
  /** Where O's spawn URL points, and the toast it shows once copied. */
  spawnLink: () => { query: string; copied: string }
  /** True on the dev server. Production hides the overlay unless `?debug=1` is set. */
  devBuild: boolean
}

const fmt = (n: number, digits = 1): string => (Number.isFinite(n) ? n.toFixed(digits) : '-')

/** The overlay's text for one field. Every value is a string so a check can compare it directly. */
function formatRow(field: string, stats: DebugStats): string {
  switch (field) {
    case 'version':
      return APP_VERSION
    case 'commit':
      return COMMIT_SHA.slice(0, 7)
    case 'level':
      return stats.level
    case 'lead':
      return String(Math.round(stats.lead))
    case 'checkpoint':
      if (!stats.checkpoint.exists) return 'NONE'
      return stats.checkpoint.claimed ? 'CLAIMED' : 'UNCLAIMED'
    case 'state':
      return stats.runState.toUpperCase()
    case 'fps':
      return fmt(stats.fps, 0)
    case 'frame':
      return fmt(stats.frameMs, 2)
    case 'p99':
      return fmt(stats.frameP99Ms, 2)
    case 'steps':
      return String(stats.steps)
    case 'x':
      return stats.x.toFixed(0)
    case 'y':
      return stats.y.toFixed(0)
    case 'vx':
      return fmt(stats.vx, 2)
    case 'vy':
      return fmt(stats.vy, 2)
    case 'grounded':
      return stats.grounded ? 'Y' : 'N'
    case 'power':
      return stats.power.toUpperCase()
    case 'charge':
      return String(stats.charge)
    case 'timer':
      return String(stats.life)
    case 'speed':
      return String(Math.round(stats.meter))
    default:
      return '-'
  }
}

export function mountDebugOverlay(options: DebugOptions): DebugOverlay {
  installStyles()

  const root = document.createElement('div')
  root.id = 'debug-overlay'
  const values: Record<string, string> = {}
  const slots = new Map<string, HTMLSpanElement>()
  for (const [field, label] of ROWS) {
    const chip = document.createElement('span')
    const key = document.createElement('span')
    key.className = 'k'
    key.textContent = label
    const value = document.createElement('span')
    value.textContent = '-'
    chip.append(key, value)
    root.append(chip)
    slots.set(field, value)
    values[field] = '-'
  }
  document.body.append(root)

  let shown = debugVisible(options.search, options.devBuild)
  const applyShown = (): void => {
    root.classList.toggle('hidden', !shown)
  }
  applyShown()

  let toast: HTMLDivElement | null = null
  let toastTimer = 0
  let copied: string | null = null

  const show = (message: string): void => {
    if (toast === null) {
      toast = document.createElement('div')
      toast.id = 'debug-toast'
      document.body.append(toast)
    }
    toast.textContent = message
    toast.classList.add('show')
    clearTimeout(toastTimer)
    toastTimer = window.setTimeout(() => toast?.classList.remove('show'), 1500)
  }

  const copySpawn = (): void => {
    const { query, copied: message } = options.spawnLink()
    copied = `${location.origin}${location.pathname}${query}`
    navigator.clipboard?.writeText(copied).then(
      () => show(message),
      () => show(copied ?? ''),
    )
  }

  return {
    update(stats) {
      for (const [field] of ROWS) {
        const text = formatRow(field, stats)
        values[field] = text
        slots.get(field)!.textContent = text
      }
    },
    visible: () => shown,
    onKeyDown(event) {
      const inField = event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement
      if (debugToggle(event.code, event.repeat, event.ctrlKey || event.metaKey || event.altKey, inField)) {
        shown = !shown
        applyShown()
        return
      }
      // O is the overlay's own key, so it never competes with P, the spec's pause.
      if (event.code === DEBUG_COPY_KEY && !event.repeat && shown) copySpawn()
    },
    lastSpawnUrl: () => copied,
    values: () => values,
  }
}
