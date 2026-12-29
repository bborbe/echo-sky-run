// World 4's four environmental forces, from the game description's world 4 section
// (`spec/world-4-forces.md`). Each force acts on Pip and on a live Echo. The constants below are the
// numbers the spec's table quotes, and `forces.test.ts` asserts them against that file, so a tuning
// change without the spec fails the suite.
//
// Pure and DOM-free: a zone's effect is a function of the box and the frame, so the fixed step stays
// deterministic. No shipped level places a force tile, so every golden replay is unaffected.

import { EPS, GRAVITY_FALL, GRAVITY_HELD, PLAYER_W, TILE } from '../physics/constants.ts'
import { moveBox, type Box } from '../physics/collision.ts'
import type { Echo } from '../echo/echo.ts'
import { findSaws, sawTouches, type Saw } from './saw-blade.ts'
import {
  CONVEYOR_LEFT,
  CONVEYOR_RIGHT,
  FAN_LEFT,
  FAN_RIGHT,
  FLOW_LEFT,
  FLOW_RIGHT,
  SAW_BLADE,
  SPARK_EEL,
  UPDRAFT,
  WATER,
  WIND_LEFT,
  WIND_RIGHT,
  isOneWay,
  isSolid,
  tileAt,
  type TileMap,
} from '../physics/tilemap.ts'

export type ForceKind = 'wind' | 'water' | 'flowing-water' | 'conveyor' | 'saw-blade' | 'updraft' | 'fan' | 'spark-eel'

/** Wind pushes Pip this far along the wind, px/f. */
export const WIND_PIP_PX_F = 0.25
/** Wind drifts a static Echo this far, px/f. */
export const WIND_ECHO_DRIFT_PX_F = 0.25
/** Wind accelerates a momentum Echo by this much, px/f². */
export const WIND_ECHO_ACCEL_PX_F2 = 0.09375
/** Water floats Pip up at this speed, px/f. */
export const WATER_PIP_FLOAT_PX_F = 0.5
/** Water floats an Echo up at this speed, px/f. */
export const WATER_ECHO_FLOAT_PX_F = 0.5
/** Flowing water floats Pip up at this speed, px/f, as still water does. */
export const FLOW_PIP_FLOAT_PX_F = 0.5
/** Flowing water pushes Pip with the current at this speed, px/f. */
export const FLOW_PIP_PUSH_PX_F = 0.5
/** Flowing water floats an Echo up at this speed, px/f, as still water does. */
export const FLOW_ECHO_FLOAT_PX_F = 0.5
/** Flowing water drifts a static Echo with the current at this speed, px/f. */
export const FLOW_ECHO_DRIFT_PX_F = 1
/** Flowing water accelerates a momentum Echo with the current by this much, px/f². */
export const FLOW_ECHO_ACCEL_PX_F2 = 0.09375
/** A Spark-Eel's shock is one hit, the same as an enemy's. */
export const EEL_DAMAGE = 1
/** One Spark-Eel cycle: calm, then the announcement, then the shock. */
export const EEL_PERIOD_F = 240
export const EEL_CALM_F = 150
export const EEL_ANNOUNCE_F = 45
export const EEL_SHOCK_F = 45
/** A Spark-Eel's stretch reaches this many tiles either side of it. */
export const EEL_REACH_TILES = 2
/** A conveyor carries Pip at this speed, px/f. */
export const CONVEYOR_PIP_SPEED_PX_F = 1
/** A conveyor carries a static Echo at this speed, px/f. */
export const CONVEYOR_ECHO_SPEED_PX_F = 1
/** A conveyor accelerates a momentum Echo by this much, px/f². */
export const CONVEYOR_ECHO_ACCEL_PX_F2 = 1
/** A belt also pulls an Echo that hangs up to this far above it, px: four tiles. */
export const CONVEYOR_PULL_PX = 64
/** A saw blade's contact is one hit, the same as an enemy's. */
export const SAW_DAMAGE = 1
/**
 * One blade cycle: out for `SAW_CUT_F` frames, then in, and in the last `SAW_WARN_F` it announces the next cut.
 * It hurts only while it is out, so it can be passed for three quarters of the cycle.
 */
export const SAW_PERIOD_F = 180
export const SAW_CUT_F = 45
export const SAW_WARN_F = 45
/** An updraft lifts an airborne Pip by this much, px/f. */
export const UPDRAFT_PIP_PX_F = 0.25
/** An updraft raises every Echo by this much, px/f — also one with its own speed. */
export const UPDRAFT_ECHO_RISE_PX_F = 1
/** A fan pushes Pip by this much along the way it blows, px/f. */
export const FAN_PIP_PX_F = 0.25
/** A fan drifts a static Echo by this much, px/f. */
export const FAN_ECHO_DRIFT_PX_F = 1
/** A fan accelerates a momentum Echo by this much, px/f². */
export const FAN_ECHO_ACCEL_PX_F2 = 0.09375
/** One fan cycle: `FAN_BLOW_F` one way, `FAN_STILL_F` still, `FAN_BLOW_F` the other way, `FAN_STILL_F` still. */
export const FAN_PERIOD_F = 240
export const FAN_BLOW_F = 90
export const FAN_STILL_F = 30

/**
 * One room's fan clock: how many frames the air blows one way, how many it stands still, and a phase
 * offset added to the frame before the cycle is read. Every level runs on `FAN_CLOCK`; a boss that
 * owns his own clock (the Stormwright's wind: 120 f right, 30 still, 120 left, 30 still) hands the
 * sim, the picture and every tool his own, so all of them read the same function and the same clock.
 */
export interface FanClock {
  readonly blowF: number
  readonly stillF: number
  readonly offset?: number
}

/** Every level's clock: 90 f one way, 30 still, 90 the other way, 30 still. */
export const FAN_CLOCK: FanClock = { blowF: FAN_BLOW_F, stillF: FAN_STILL_F }

/**
 * What a boss changes about the level's forces this frame (the Stormwright's round 2: the belts that
 * turn round, stop, and pull him at half speed; his room: the updraft that lifts an Echo faster).
 * Absent everywhere else, so no other level's forces change at all.
 */
export interface ForceControl {
  /** The direction a conveyor zone runs this frame, or undefined for its own tile's. */
  beltDir?(zone: ForceZone): 1 | -1 | undefined
  /** True when a conveyor zone is stopped this frame: it carries and pulls nothing. */
  beltStopped?(zone: ForceZone): boolean
  /** How fast a conveyor carries Pip this frame, px: the boss's own when he sets one. Echoes keep the belt's own. */
  beltPipSpeed?(zone: ForceZone): number | undefined
  /** An updraft's lift of an Echo this frame, px: the boss's own when he sets one. */
  echoRise?(zone: ForceZone): number | undefined
  /** A wind zone's push on Pip this frame, px: the boss's own when he sets one (0 stops the wind). */
  windPipSpeed?(zone: ForceZone): number | undefined
  /** A wind zone's drift of a static Echo this frame, px: the boss's own when he sets one (0 stops the wind). */
  windEchoSpeed?(zone: ForceZone): number | undefined
  /**
   * True when a wind zone slides a static Echo out from under Pip instead of carrying him with it
   * (the Clockmaker's room 4: a ghost his own feet stopped would never reach the lever). Off unless set.
   */
  windEchoSlipsPip?(zone: ForceZone): boolean
}

/** The way a belt runs this frame: the boss's own direction when it sets one. */
function beltWay(z: ForceZone, control: ForceControl | undefined): 1 | -1 {
  return control?.beltDir?.(z) ?? z.dir
}

/** True while a belt stands still this frame. */
function beltStopped(z: ForceZone, control: ForceControl | undefined): boolean {
  return control?.beltStopped?.(z) === true
}

/** The frame's place in the clock's cycle, 0 to its period, with the clock's own offset applied. */
export function fanCycleAt(frame: number, clock: FanClock): number {
  const period = 2 * (clock.blowF + clock.stillF)
  const at = frame + (clock.offset ?? 0)
  return ((at % period) + period) % period
}

/**
 * Which way a fan blows on `frame` (the simulation's own frame count): +1 right, -1 left, 0 still.
 * `dir` is the fan's starting direction — `E` starts right (+1), `e` left (-1) — and every fan of a
 * room runs on that room's clock, `FAN_CLOCK` unless a boss owns one. The sim, the picture and later
 * tools all read this one function, so what is drawn cannot disagree with what moves.
 */
export function fanDirection(frame: number, dir: 1 | -1, clock: FanClock = FAN_CLOCK): -1 | 0 | 1 {
  const t = fanCycleAt(frame, clock)
  const half = clock.blowF + clock.stillF
  if (t < clock.blowF) return dir
  if (t < half) return 0
  if (t < half + clock.blowF) return -dir as 1 | -1
  return 0
}

/**
 * How far a fan's air has travelled by `frame`, in px: it advances one px per blowing frame, holds
 * still in the still time, and comes back in the second half, so it is continuous across cycles.
 * The picture uses it to slide its streaks with the air; the simulation never reads it.
 */
export function fanTravel(frame: number, dir: 1 | -1, clock: FanClock = FAN_CLOCK): number {
  const t = fanCycleAt(frame, clock)
  const half = clock.blowF + clock.stillF
  if (t < clock.blowF) return dir * t
  if (t < half) return dir * clock.blowF
  if (t < half + clock.blowF) return dir * (clock.blowF - (t - half))
  return 0
}

/** A Spark-Eel's clock: what its stretch is doing on `frame` (the simulation's own frame count). */
export type EelPhase = 'calm' | 'announcement' | 'shock'

/**
 * Which part of its cycle a Spark-Eel is in on `frame`: calm for the first `EEL_CALM_F` frames,
 * then the announcement, then the shock. The sim, the picture and later tools all read this one
 * function, so what is drawn cannot disagree with what hurts. All eels of a level run on the same clock.
 */
export function eelPhase(frame: number): EelPhase {
  const t = (((frame % EEL_PERIOD_F) + EEL_PERIOD_F) % EEL_PERIOD_F)
  if (t < EEL_CALM_F) return 'calm'
  if (t < EEL_CALM_F + EEL_ANNOUNCE_F) return 'announcement'
  return 'shock'
}

/** True for a water cell of any kind: still, flowing, or an eel's own cell. */
function isWater(ch: string): boolean {
  return ch === WATER || ch === FLOW_RIGHT || ch === FLOW_LEFT || ch === SPARK_EEL
}

/**
 * Which way the stream at a cell flows: `}` is right (+1), `{` is left (-1). An eel's own cell (`Z`)
 * takes the direction of its neighbour in the row — left first, then right, across any eels beside
 * it — and a cell with no flow neighbour reads right.
 */
export function flowDirection(map: TileMap, col: number, row: number): 1 | -1 {
  for (let c = col - 1; c >= 0; c--) {
    const ch = tileAt(map, c, row)
    if (ch === FLOW_RIGHT) return 1
    if (ch === FLOW_LEFT) return -1
    if (ch !== SPARK_EEL) break
  }
  for (let c = col + 1; c < map.cols; c++) {
    const ch = tileAt(map, c, row)
    if (ch === FLOW_RIGHT) return 1
    if (ch === FLOW_LEFT) return -1
    if (ch !== SPARK_EEL) break
  }
  return 1
}

/** The vertical run of water through `row` in column `col`, or null when that cell is not water. */
function waterRun(map: TileMap, col: number, row: number): { top: number; bottom: number } | null {
  if (!isWater(tileAt(map, col, row))) return null
  let top = row
  while (isWater(tileAt(map, col, top - 1))) top -= 1
  let bottom = row
  while (isWater(tileAt(map, col, bottom + 1))) bottom += 1
  return { top, bottom }
}

/** Every vertical run of water in column `col`, top to bottom. */
function waterRuns(map: TileMap, col: number): { top: number; bottom: number }[] {
  const runs: { top: number; bottom: number }[] = []
  for (let r = 0; r < map.rows; r++) {
    if (!isWater(tileAt(map, col, r))) continue
    let bottom = r
    while (isWater(tileAt(map, col, bottom + 1))) bottom += 1
    runs.push({ top: r, bottom })
    r = bottom
  }
  return runs
}

/** True when two vertical runs share at least one row. */
function runsTouch(a: { top: number; bottom: number }, b: { top: number; bottom: number }): boolean {
  return a.top <= b.bottom && b.top <= a.bottom
}

/**
 * Every water run of column `col` that shares a row with the electric water `prev` of the column
 * before — all of them, so a ledge under the water does not leave the water beside the eel safe.
 * Empty when nothing here connects: a wall or a gap ends the stretch.
 */
function connectedRuns(map: TileMap, col: number, prev: readonly { top: number; bottom: number }[]): { top: number; bottom: number }[] {
  const out: { top: number; bottom: number }[] = []
  for (const run of waterRuns(map, col)) {
    if (prev.some((p) => runsTouch(p, run))) out.push(run)
  }
  return out
}

/**
 * A Spark-Eel's stretch: from the eel's own column out to `EEL_REACH_TILES` columns on either side,
 * stopping at the first column whose water does not connect to the column before it, so nothing
 * behind a wall is electric. Each column is electric over every water run of its own that shares a
 * row with the electric water of the column before — its full depth, also where the bed steps or a
 * ledge splits the water in two.
 */
export function eelStretchCells(map: TileMap, col: number, row: number): Box[] {
  const cells: Box[] = []
  // The eel's own column: its water run through the eel's row.
  const own = waterRun(map, col, row)
  if (own === null) return cells
  const columns: { col: number; runs: { top: number; bottom: number }[] }[] = [{ col, runs: [own] }]
  let prev: { top: number; bottom: number }[] = [own]
  for (let c = col - 1, n = 0; n < EEL_REACH_TILES; c--, n++) {
    const runs = connectedRuns(map, c, prev)
    if (runs.length === 0) break
    columns.unshift({ col: c, runs })
    prev = runs
  }
  prev = [own]
  for (let c = col + 1, n = 0; n < EEL_REACH_TILES; c++, n++) {
    const runs = connectedRuns(map, c, prev)
    if (runs.length === 0) break
    columns.push({ col: c, runs })
    prev = runs
  }
  for (const column of columns) {
    for (const run of column.runs) {
      for (let r = run.top; r <= run.bottom; r++) cells.push({ x: column.col * TILE, y: r * TILE, w: TILE, h: TILE })
    }
  }
  return cells
}

/** A rectangular field of one force, built from the level's tiles once at load. */
export interface ForceZone {
  readonly kind: ForceKind
  readonly x: number
  readonly y: number
  readonly w: number
  readonly h: number
  /** +1 right, -1 left. Wind, flowing water and conveyors read it; still water and a blade do not. */
  readonly dir: 1 | -1
  /** A fixed per-zone phase in frames, so a row of blades or belts can be staggered. */
  readonly phase: number
  /** The round blade of a saw. Its box is the cells it stands in; what hurts is the circle. Absent on every other zone. */
  readonly saw?: Saw
  /** A Spark-Eel's stretch, as its water cells in level px. Absent on every other zone. */
  readonly stretch?: readonly Box[]
}

export interface ForceField {
  readonly zones: readonly ForceZone[]
}

/**
 * An updraft area a level declares beside its tiles (5-3 § 6 point 4): a rectangle of cells whose wind
 * holds whatever else the map has there — the one-way plank `a`, a Glow-Bat `G` — so the column has no
 * hole in it. Read as one updraft zone over the whole rectangle, in level px.
 */
export interface UpdraftSpec {
  readonly col: number
  readonly row: number
  readonly cols: number
  readonly rows: number
}

/**
 * A wind area a level declares beside its tiles (the Clockmaker's room 4): a rectangle of cells whose
 * wind pushes Pip and drifts Echoes, with a direction (+1 right, -1 left). The strength comes from the
 * boss's `forceControl`, or the world's own when none sets one.
 */
export interface WindSpec {
  readonly col: number
  readonly row: number
  readonly cols: number
  readonly rows: number
  readonly dir: 1 | -1
}

/** The force zones for a level's declared wind areas, one per rectangle. */
export function windZones(specs: readonly WindSpec[]): ForceZone[] {
  const zones: ForceZone[] = []
  for (const spec of specs) {
    if (spec.cols < 1 || spec.rows < 1) continue
    zones.push({
      kind: 'wind',
      dir: spec.dir,
      phase: 0,
      x: spec.col * TILE,
      y: spec.row * TILE,
      w: spec.cols * TILE,
      h: spec.rows * TILE,
    })
  }
  return zones
}

/** The force zones for a level's declared updraft areas, one per rectangle. */
export function updraftZones(specs: readonly UpdraftSpec[]): ForceZone[] {
  const zones: ForceZone[] = []
  for (const spec of specs) {
    if (spec.cols < 1 || spec.rows < 1) continue
    zones.push({
      kind: 'updraft',
      dir: 1,
      phase: 0,
      x: spec.col * TILE,
      y: spec.row * TILE,
      w: spec.cols * TILE,
      h: spec.rows * TILE,
    })
  }
  return zones
}

/** Every force character and what it is. The conveyor characters are solid — a belt is a floor. */
const CHARS: readonly (readonly [string, ForceKind, 1 | -1])[] = [
  [WIND_RIGHT, 'wind', 1],
  [WIND_LEFT, 'wind', -1],
  [WATER, 'water', 1],
  [FLOW_RIGHT, 'flowing-water', 1],
  [FLOW_LEFT, 'flowing-water', -1],
  [CONVEYOR_RIGHT, 'conveyor', 1],
  [CONVEYOR_LEFT, 'conveyor', -1],
  [UPDRAFT, 'updraft', 1],
  [FAN_RIGHT, 'fan', 1],
  [FAN_LEFT, 'fan', -1],
]

/**
 * Read the level's force zones. Each row's run of one force character becomes one zone, so a flooded
 * room is one zone per row rather than one per tile. A Spark-Eel (`Z`) is one zone of its own cell,
 * which is flowing water in the direction of its neighbour in the row, plus its hazard zone whose
 * stretch is the water around it. Called once at level load, never per frame.
 */
export function findForceZones(map: TileMap): ForceZone[] {
  const zones: ForceZone[] = []
  // Neighbouring saw cells are one blade, put where the scan meets its first cell.
  const saws = findSaws(map)
  for (let row = 0; row < map.rows; row++) {
    let col = 0
    while (col < map.cols) {
      const ch = tileAt(map, col, row)
      if (ch === SPARK_EEL) {
        const dir = flowDirection(map, col, row)
        const cell = { x: col * TILE, y: row * TILE, w: TILE, h: TILE }
        // Its own cell is flowing water too, then the hazard on the stretch around it.
        zones.push({ kind: 'flowing-water', dir, phase: 0, ...cell })
        zones.push({ kind: 'spark-eel', dir, phase: 0, ...cell, stretch: eelStretchCells(map, col, row) })
        col += 1
        continue
      }
      if (ch === SAW_BLADE) {
        const at = saws.findIndex((s) => s.y === row * TILE && s.x <= col * TILE && s.x + s.w > col * TILE)
        if (at >= 0) {
          const [saw] = saws.splice(at, 1)
          zones.push({ kind: 'saw-blade', dir: 1, phase: 0, x: saw.x, y: saw.y, w: saw.w, h: saw.h, saw })
        }
        col += 1
        continue
      }
      const spec = CHARS.find(([c]) => c === ch)
      if (spec === undefined) {
        col += 1
        continue
      }
      let end = col + 1
      while (end < map.cols && tileAt(map, end, row) === ch) end += 1
      zones.push({
        kind: spec[1],
        dir: spec[2],
        phase: 0,
        x: col * TILE,
        y: row * TILE,
        w: (end - col) * TILE,
        h: TILE,
      })
      col = end
    }
  }
  return zones
}

/** True when the two boxes overlap on both axes. Touching exactly does not count. */
function overlapsBox(a: Box, b: Box): boolean {
  return a.x + a.w > b.x + EPS && a.x < b.x + b.w - EPS && a.y + a.h > b.y + EPS && a.y < b.y + b.h - EPS
}

/** No platforms and no dynamic solids: the shape every force move that has nothing extra to read passes. */
const NO_BOXES: readonly Box[] = []

/** One bit per force kind, so a frame applies each kind at most once (zones are one per row). */
function kindBit(kind: ForceKind): number {
  switch (kind) {
    case 'wind':
      return 1
    case 'water':
      return 2
    case 'conveyor':
      return 4
    case 'saw-blade':
      return 8
    case 'updraft':
      return 16
    case 'fan':
      return 32
    case 'flowing-water':
      return 64
    case 'spark-eel':
      return 128
  }
}

/** The first zone of one kind the box overlaps, or null. */
export function zoneOfKind(box: Box, zones: readonly ForceZone[], kind: ForceKind): ForceZone | null {
  for (let i = 0; i < zones.length; i++) {
    const z = zones[i]
    if (z.kind === kind && overlapsBox(box, z)) return z
  }
  return null
}

/** What a saw does: out it cuts, in and in its warning it is harmless. */
export type SawState = 'out' | 'in' | 'warning'

/** The state of a saw on `frame`, for the rule and the picture alike. Every blade of a level runs on this one clock. */
export function sawState(frame: number, phase = 0): SawState {
  const t = (((frame + phase) % SAW_PERIOD_F) + SAW_PERIOD_F) % SAW_PERIOD_F
  if (t < SAW_CUT_F) return 'out'
  return t < SAW_PERIOD_F - SAW_WARN_F ? 'in' : 'warning'
}

/** True when a body is on the zone: in its box, or, for a saw, on the round blade. */
function inZone(box: Box, z: ForceZone): boolean {
  return z.saw === undefined ? overlapsBox(box, z) : sawTouches(z.saw, box)
}

/** True while a blade is out. */
export function sawCutting(zone: ForceZone, frame: number): boolean {
  return sawState(frame, zone.phase) === 'out'
}

/**
 * True when a Spark-Eel's stretch holds this box: it overlaps one of the stretch's water cells, or —
 * with `onSurface`, for an Echo — lies on the water's surface there, its underside touching a cell's
 * top. A box on the bank, on a bridge above or in the air over the water touches no cell.
 */
export function eelStrikes(zone: ForceZone, box: Box, onSurface: boolean): boolean {
  const cells = zone.stretch
  if (cells === undefined) return false
  for (let i = 0; i < cells.length; i++) {
    const c = cells[i]
    if (overlapsBox(box, c)) return true
    if (onSurface && Math.abs(box.y + box.h - c.y) <= 0.5 && box.x + box.w > c.x + EPS && box.x < c.x + c.w - EPS) return true
  }
  return false
}

/** True when a flowing-water zone acts on this Echo: it overlaps it, or lies on its surface. */
function flowOnEcho(echo: Echo, z: ForceZone): boolean {
  if (overlapsBox(echo, z)) return true
  return Math.abs(echo.y + echo.h - z.y) <= 0.5 && echo.x + echo.w > z.x + EPS && echo.x < z.x + z.w - EPS
}

/** True when a flowing-water zone overlaps this Echo, so it would float it too. */
function flowOverlapsEcho(echo: Echo, zones: readonly ForceZone[]): boolean {
  for (let i = 0; i < zones.length; i++) {
    const o = zones[i]
    if (o.kind === 'flowing-water' && overlapsBox(echo, o)) return true
  }
  return false
}

/** True when a current the other way acts on the same Echo this frame: the two currents cancel out. */
function oppositeFlowOnEcho(echo: Echo, zones: readonly ForceZone[], dir: 1 | -1): boolean {
  for (let i = 0; i < zones.length; i++) {
    const o = zones[i]
    if (o.kind === 'flowing-water' && o.dir !== dir && flowOnEcho(echo, o)) return true
  }
  return false
}

/** True when a current the other way acts on the same player box this frame: the two cancel out. */
function oppositeFlowOnPip(box: Box, zones: readonly ForceZone[], dir: 1 | -1): boolean {
  for (let i = 0; i < zones.length; i++) {
    const o = zones[i]
    if (o.kind === 'flowing-water' && o.dir !== dir && overlapsBox(box, o)) return true
  }
  return false
}

/** How far an Echo may lie off a belt's or a stream's top and still touch it, px. */
const TOUCH_PX = 0.5

/** The widest free stretch the last `beltActs` found between the belt and the Echo, for the picture. */
const PULL = { from: 0, to: 0 }

/** True when a solid tile or a one-way top in this column cuts the line from `bottom` down to `beltY`. */
function columnBlocked(map: TileMap, col: number, bottom: number, beltY: number): boolean {
  for (let row = Math.floor(bottom / TILE); row * TILE < beltY - EPS; row++) {
    const ch = tileAt(map, col, row)
    if (isSolid(ch) || (isOneWay(ch) && row * TILE >= bottom - EPS)) return true
  }
  return false
}

/** The right end of whatever box cuts the line at `x`, or `x` itself when none does. */
function pastBlockers(x: number, bottom: number, beltY: number, blockers: readonly Box[]): number {
  for (let i = 0; i < blockers.length; i++) {
    const b = blockers[i]
    if (b.x <= x + EPS && b.x + b.w > x + EPS && b.y < beltY - EPS && b.y + b.h > bottom + EPS) return b.x + b.w
  }
  return x
}

/**
 * True when this belt acts on the Echo: it lies on it, or it hangs up to `CONVEYOR_PULL_PX` above it and at
 * least one part of it has a free line straight down to the belt. Solid tiles and one-way tops cut the line,
 * and so do `blockers`: the frame's shut doors, pistons, treads and cargo. The widest free stretch in one piece
 * is left in `PULL`, so the band is never drawn across what cuts the line.
 */
function beltActs(echo: Echo, z: ForceZone, map: TileMap, blockers: readonly Box[]): boolean {
  const bottom = echo.y + echo.h
  const gap = z.y - bottom
  if (gap < -TOUCH_PX || gap > CONVEYOR_PULL_PX + EPS) return false
  const left = Math.max(echo.x, z.x)
  const right = Math.min(echo.x + echo.w, z.x + z.w)
  if (right - left <= EPS) return false
  if (gap <= TOUCH_PX) return true
  let free = false
  // Where the free stretch that is being followed began.
  let from = left
  let x = left
  while (x < right - EPS) {
    const col = Math.floor((x + EPS) / TILE)
    const next = Math.min(right, (col + 1) * TILE)
    const past = columnBlocked(map, col, bottom, z.y) ? next : pastBlockers(x, bottom, z.y, blockers)
    if (past > x) {
      x = past
      from = past
      continue
    }
    // Free here, up to the next column or the next box that cuts in.
    let end = next
    for (let i = 0; i < blockers.length; i++) {
      const b = blockers[i]
      if (b.x > x && b.x < end && b.y < z.y - EPS && b.y + b.h > bottom + EPS) end = b.x
    }
    if (!free || end - from > PULL.to - PULL.from) {
      PULL.from = from
      PULL.to = end
    }
    free = true
    x = end
  }
  return free
}

/** True when a belt the other way acts on the same Echo this frame: the two cancel out. */
function oppositeBeltOnEcho(echo: Echo, zones: readonly ForceZone[], dir: 1 | -1, map: TileMap, blockers: readonly Box[], control?: ForceControl): boolean {
  for (let i = 0; i < zones.length; i++) {
    const o = zones[i]
    if (o.kind === 'conveyor' && !beltStopped(o, control) && beltWay(o, control) !== dir && beltActs(echo, o, map, blockers)) return true
  }
  return false
}

/** How close Pip's feet must be to an Echo's top to count as standing on it — the sim's RIDE_EPS. */
const RIDE_EPS = 0.01

/**
 * The player and the frame's shared carry state for the force pass. One instance is reused by the
 * step, so the carry allocates nothing; `carrier` and `dx` are written by `moveEcho` and read back
 * by the sim, so only one Echo carries Pip and the horizontal carry joins the momentum Echo's own.
 */
export interface ForceRider {
  p: { x: number; y: number; vx: number; vy: number; h: number; grounded: boolean; climb: boolean }
  /** True on the frame Pip jumps: he is not carried. */
  jumping: boolean
  /** True while the jump key is held this frame: the step's gravity, for the catch's rise test. */
  jumpHeld: boolean
  /** True while Pip belongs to cargo: no Echo carries him, and he does not stop one. */
  onCargo: boolean
  /** The solid boxes that stop Pip this frame (dynamic solids and solid cargo). */
  solids: readonly Box[]
  /** The Echo that carried Pip this frame, or null. */
  carrier: Echo | null
  /**
   * The Echo whose rise lifted Pip onto it this frame, or null. It counts as standing on that Echo
   * for the rest of the frame, so a second move of the same Echo (a fan beside an updraft) carries
   * him sideways too, though `grounded` is not set until his own step runs.
   */
  caught: Echo | null
  /** The Echo Pip stood on before the force pass, or null: a Pip already standing on one is not caught. */
  standingOn: Echo | null
  /** Total horizontal distance forces carried Pip this frame. */
  dx: number
  /** Bitmask of force kinds that carried Pip this frame (see `kindBit`). */
  carriedKinds: number
  /** On the jump frame, the horizontal drift a sideways force offers (0 when none). */
  jumpDx: number
  /** The Echo that first handed Pip drift on the jump frame, or null: two level Echoes are one floor. */
  jumpCarrier: Echo | null
  /** Pip's own horizontal speed before the jump frame's own step, for that drift rule. */
  jumpVx: number
}

/** The player box the carry moves. Reused, so the fixed step allocates nothing. */
const CARRY_BOX = { x: 0, y: 0, w: PLAYER_W, h: 0 }

/**
 * Move an Echo by a force. A wall contact zeroes its speed, exactly as the momentum carry does, so a
 * forced Echo cannot tunnel a one-tile wall. `solids` are the frame's dynamic solids (shut doors,
 * extended pistons), so a force cannot push the Echo through one.
 *
 * When a standing Pip rides this Echo, he travels by exactly the distance it moved, up and sideways.
 * If a ceiling, a wall or a shut door stops Pip, the Echo stops with him at the distance he could go;
 * he is never squeezed or pushed through anything. On the frame he jumps he is not carried, but a
 * sideways force hands him its drift when his own speed is slower than it. An Echo a force did not
 * move carries nobody and touches nothing. A rising Echo that would pass through the feet of a Pip
 * not yet standing on it catches him instead (`catchRisingPip`), and in the jump frame stops at his
 * feet when a ceiling leaves him no room above.
 *
 * Returns true when this move carried Pip along with the Echo.
 */
function moveEcho(
  echo: Echo,
  dx: number,
  dy: number,
  map: TileMap,
  solids: readonly Box[],
  ride?: ForceRider,
): boolean {
  if (dx === 0 && dy === 0) return false
  const beforeX = echo.x
  const beforeY = echo.y
  const p = ride?.p
  const standing =
    ride !== undefined &&
    p !== undefined &&
    !ride.onCargo &&
    !p.climb &&
    (p.grounded || ride.caught === echo) &&
    Math.abs(p.y + p.h - echo.y) <= RIDE_EPS &&
    p.x + PLAYER_W > echo.x + EPS &&
    p.x < echo.x + echo.w - EPS
  // Two Echoes level under his feet are one floor: once one has carried him, another does not.
  if (standing && ride !== undefined && p !== undefined && (ride.carrier === null || ride.carrier === echo)) {
    if (ride.jumping) {
      // Not carried on the jump frame. Sideways, a moving Echo hands him its drift when he is
      // slower than it; otherwise he keeps his own speed. Up, it is an ordinary jump. The sim
      // applies the speed after its own step, because the Echo's grip friction would clear it here.
      // The drift is the distance the Echo really moved: every sideways force of the frame adds up,
      // and one a wall holds still gives none.
      const moved = moveBox(echo, dx, dy, map, NO_BOXES, solids)
      echo.x = moved.x
      echo.y = moved.y
      const movedDx = moved.x - beforeX
      if (movedDx !== 0 && (ride.jumpCarrier === null || ride.jumpCarrier === echo)) {
        ride.jumpCarrier = echo
        ride.jumpDx += movedDx
        ride.jumpVx = p.vx
      }
      if (echo.vx !== undefined && (moved.hitLeft || moved.hitRight)) echo.vx = 0
      // The Echo still rises into him on the jump frame. With a ceiling above there is no room to be
      // lifted, so it stops at his feet rather than passing through them.
      if (moved.y < beforeY) catchRisingPip(echo, beforeY, ride, p, map, true)
      return false
    }
    const echoMoved = moveBox(echo, dx, dy, map, NO_BOXES, solids)
    const eDx = echoMoved.x - beforeX
    const eDy = echoMoved.y - beforeY
    if (eDx === 0 && eDy === 0) {
      if (echo.vx !== undefined && (echoMoved.hitLeft || echoMoved.hitRight)) echo.vx = 0
      return false
    }
    // How far Pip can go with the Echo's displacement: his blocker stops the Echo with him.
    CARRY_BOX.x = p.x
    CARRY_BOX.y = p.y
    CARRY_BOX.h = p.h
    const pMoved = moveBox(CARRY_BOX, eDx, eDy, map, NO_BOXES, ride.solids)
    const pDx = pMoved.x - p.x
    const pDy = pMoved.y - p.y
    const finalMoved = moveBox(echo, pDx, pDy, map, NO_BOXES, solids)
    echo.x = finalMoved.x
    echo.y = finalMoved.y
    if (echo.vx !== undefined && (finalMoved.hitLeft || finalMoved.hitRight)) echo.vx = 0
    const fDx = echo.x - beforeX
    const fDy = echo.y - beforeY
    if (fDx !== 0 || fDy !== 0) {
      p.x += fDx
      p.y += fDy
      ride.carrier = echo
      ride.dx += fDx
      return true
    }
    return false
  }
  const moved = moveBox(echo, dx, dy, map, NO_BOXES, solids)
  echo.x = moved.x
  echo.y = moved.y
  if (echo.vx !== undefined && (moved.hitLeft || moved.hitRight)) echo.vx = 0
  if (moved.y < beforeY && ride !== undefined && p !== undefined) {
    const wasCaught = ride.caught === echo
    catchRisingPip(echo, beforeY, ride, p, map, ride.jumping)
    return !wasCaught && ride.caught === echo
  }
  return false
}

/**
 * Catch a Pip the Echo's rise has just passed through: its top went from at or below his feet (or
 * level) to above them, and he is not rising faster than the Echo. He is lifted onto it unless a
 * ceiling blocks him, and then the Echo stops at his feet instead — he is never dropped through it.
 * A Pip already lower than the top before the move is not pulled up, a Pip on cargo or climbing is
 * never caught, one already standing on another Echo is left on it, and once one Echo has carried
 * him this frame another does not. On the jump frame
 * (`jumpOnly`) the catch only stops the Echo under a ceiling: with room above it is an ordinary jump
 * and he is not carried.
 */
function catchRisingPip(
  echo: Echo,
  beforeY: number,
  ride: ForceRider,
  p: ForceRider['p'],
  map: TileMap,
  jumpOnly: boolean,
): void {
  if (ride.onCargo || p.climb) return
  if (ride.carrier !== null && ride.carrier !== echo) return
  // A Pip who already stands on another Echo is not caught: an Echo just below it would take him
  // over and leave him under the one he stood on when the older one dies.
  if (ride.standingOn !== null && ride.standingOn !== echo) return
  // The span he covers this frame, stopped by a wall or a solid: the Echo is caught when it lies
  // under it, so a Pip crossing the Echo's edge in the frame of the rise is caught too — but one
  // running away leaves it behind, and one a wall stops before it never reaches it.
  CARRY_BOX.x = p.x
  CARRY_BOX.y = p.y
  CARRY_BOX.h = p.h
  const reach = moveBox(CARRY_BOX, p.vx, 0, map, NO_BOXES, ride.solids).x - p.x
  const left = p.x + Math.min(0, reach)
  const right = p.x + Math.max(0, reach) + PLAYER_W
  if (right <= echo.x + EPS || left >= echo.x + echo.w - EPS) return
  const feet = p.y + p.h
  // On the jump frame a second vertical force of the same frame must be judged against the whole
  // rise from the frame's own start, not just this move: otherwise an Echo that rose once already
  // slips past his feet when the ceiling leaves him no room for the rest of the rise.
  const startY = jumpOnly && echo.prevY !== undefined ? echo.prevY : beforeY
  if (feet > startY + RIDE_EPS || feet <= echo.y + RIDE_EPS) return
  // Rising faster than the Echo, he leaves it behind on his own. Judged by the height he gains this
  // frame — the step's own gravity included — so a Pip just past the top of his jump, whose speed at
  // the start of the frame is still above the Echo's rise but who slows below it, is caught.
  const gravity = p.vy < 0 && ride.jumpHeld ? GRAVITY_HELD : GRAVITY_FALL
  if (p.vy + gravity < echo.y - startY) return
  CARRY_BOX.x = p.x
  CARRY_BOX.y = p.y
  CARRY_BOX.h = p.h
  const lifted = moveBox(CARRY_BOX, 0, echo.y - feet, map, NO_BOXES, ride.solids)
  if (lifted.hitTop) {
    // A ceiling blocks the lift: the Echo stops at his feet and he stays where he is.
    echo.y = feet
    return
  }
  if (jumpOnly) return
  p.y = echo.y - p.h
  ride.carrier = echo
  ride.caught = echo
}

/**
 * Apply every zone the Echo overlaps this frame. A static Echo (no `vx`) is displaced by the force; a
 * momentum Echo (a `vx`, even 0) has its speed changed instead — that is the world 2 rule and the
 * reason the two states answer a force differently, except that an updraft raises both and keeps a
 * momentum Echo's speed. A zone is one row of tiles, so an Echo spanning two rows overlaps two zones
 * of the same kind; each kind applies at most once a frame.
 *
 * A belt acts on an Echo that lies on it and on one that hangs up to four tiles above it with a free line
 * between (`beltActs`); `blockers` are the boxes besides the tiles that cut that line, the `solids` when absent.
 *
 * Returns true when a saw blade destroyed the Echo this frame; the caller drops it from the field.
 */
export function applyForcesToEcho(
  echo: Echo,
  zones: readonly ForceZone[],
  map: TileMap,
  frame: number,
  solids: readonly Box[] = NO_BOXES,
  ride?: ForceRider,
  blockers: readonly Box[] = solids,
  clock: FanClock = FAN_CLOCK,
  control?: ForceControl,
): boolean {
  let applied = 0
  if (echo.pullY !== undefined) echo.pullY = undefined
  // Still and flowing water side by side are one float: the float counts at most once a frame.
  let floated = false
  for (let i = 0; i < zones.length; i++) {
    let carried = 0
    const z = zones[i]
    const bit = kindBit(z.kind)
    if ((applied & bit) !== 0) continue
    // A belt carries what stands on it, so a touching Echo counts: its box ends exactly at the
    // belt's top and never overlaps it. Flowing water's current also moves an Echo that lies on
    // its surface, and an eel's stretch reaches one lying on its water.
    // A belt also pulls one that hangs above it.
    const onSurface = z.kind === 'conveyor' ? !beltStopped(z, control) && beltActs(echo, z, map, blockers) : z.kind === 'flowing-water' && flowOnEcho(echo, z)
    const inEel = z.kind === 'spark-eel' && eelStrikes(z, echo, true)
    if (!onSurface && !inEel && !inZone(echo, z)) continue
    applied |= bit
    switch (z.kind) {
      case 'wind': {
        const speed = control?.windEchoSpeed?.(z) ?? WIND_ECHO_DRIFT_PX_F
        if (speed === 0) break
        if (echo.vx === undefined) {
          const slips = control?.windEchoSlipsPip?.(z) === true
          if (moveEcho(echo, speed * z.dir, 0, map, solids, slips ? undefined : ride)) carried = bit
        } else echo.vx += WIND_ECHO_ACCEL_PX_F2 * z.dir
        break
      }
      case 'conveyor': {
        // A belt the boss has stopped this frame carries and pulls nothing (round 2's flip).
        if (beltStopped(z, control)) break
        const dir = beltWay(z, control)
        const { from, to } = PULL
        const gap = z.y - echo.y - echo.h
        // A right and a left belt acting on the same Echo cancel out, as opposite currents do.
        if (oppositeBeltOnEcho(echo, zones, dir, map, blockers, control)) break
        if (gap > TOUCH_PX) {
          echo.pullY = z.y
          echo.pullFrom = from
          echo.pullTo = to
        }
        if (echo.vx === undefined) {
          if (moveEcho(echo, CONVEYOR_ECHO_SPEED_PX_F * dir, 0, map, solids, ride)) carried = bit
        } else echo.vx += CONVEYOR_ECHO_ACCEL_PX_F2 * dir
        break
      }
      case 'water':
        // The float is still water's, once a frame: a flowing-water zone beside it does not add another.
        // Where a flowing-water zone also overlaps this Echo, that zone does the float instead, so
        // the current is judged on the jump frame before a float here lifts the Echo off Pip's feet.
        if (!floated && !flowOverlapsEcho(echo, zones)) {
          if (moveEcho(echo, 0, -WATER_ECHO_FLOAT_PX_F, map, solids, ride)) carried = bit
          floated = true
        }
        break
      case 'flowing-water': {
        // A right and a left current acting on the same Echo cancel out: it lies still on the water,
        // and only the float stays. The current comes before the float, so a jump from an Echo still
        // floating up in the stream takes the current's drift along as from one lying on the surface
        // (the float would lift the Echo off his feet before the drift was judged). A momentum Echo
        // is accelerated instead, by the spec's 0.09375 px/f².
        if (!oppositeFlowOnEcho(echo, zones, z.dir)) {
          if (echo.vx === undefined) {
            if (moveEcho(echo, FLOW_ECHO_DRIFT_PX_F * z.dir, 0, map, solids, ride)) carried = bit
          } else echo.vx += FLOW_ECHO_ACCEL_PX_F2 * z.dir
        }
        if (!floated && overlapsBox(echo, z)) {
          if (moveEcho(echo, 0, -FLOW_ECHO_FLOAT_PX_F, map, solids, ride)) carried = bit
          floated = true
        }
        break
      }
      case 'saw-blade':
        if (sawCutting(z, frame)) return true
        break
      case 'updraft': {
        const rise = control?.echoRise?.(z) ?? UPDRAFT_ECHO_RISE_PX_F
        if (moveEcho(echo, 0, -rise, map, solids, ride)) carried = bit
        break
      }
      case 'fan': {
        const d = fanDirection(frame, z.dir, clock)
        if (d === 0) break
        if (echo.vx === undefined) {
          if (moveEcho(echo, FAN_ECHO_DRIFT_PX_F * d, 0, map, solids, ride)) carried = bit
        } else echo.vx += FAN_ECHO_ACCEL_PX_F2 * d
        break
      }
      case 'spark-eel':
        // The stretch destroys an Echo in its water or lying on it while the shock runs.
        if (eelPhase(frame) === 'shock') return true
        break
    }
    if (carried !== 0 && ride !== undefined) ride.carriedKinds |= carried
  }
  return false
}

/**
 * The force kinds that act on a momentum Echo this frame, as a `kindBit` mask. A momentum Echo is not
 * displaced by wind, a belt or flowing water — its speed is changed and `stepMomentumEchoes` moves it
 * — so this is how the sim learns which kind carried Pip when that Echo takes him along. A belt that pulls it
 * from below counts like one it lies on: `pullY`, set by this frame's force pass, says so.
 */
export function momentumForceKinds(echo: Echo, zones: readonly ForceZone[], control?: ForceControl): number {
  let mask = echo.pullY === undefined ? 0 : kindBit('conveyor')
  for (let i = 0; i < zones.length; i++) {
    const z = zones[i]
    if (z.kind !== 'wind' && z.kind !== 'conveyor' && z.kind !== 'flowing-water') continue
    if (z.kind === 'conveyor' && beltStopped(z, control)) continue
    const onSurface =
      (z.kind === 'conveyor' || z.kind === 'flowing-water') &&
      Math.abs(echo.y + echo.h - z.y) <= 0.5 &&
      echo.x + echo.w > z.x + EPS &&
      echo.x < z.x + z.w - EPS
    if (!onSurface && !overlapsBox(echo, z)) continue
    mask |= kindBit(z.kind)
  }
  return mask
}

/** The player box the force pass moves. Reused, so the fixed step allocates nothing. */
const PIP_BOX = { x: 0, y: 0, w: PLAYER_W, h: 0 }

/** What a force pass did to Pip this frame. */
export interface PipForceResult {
  /** A blade's cutting edge touched him. */
  readonly hit: boolean
  /** The player box ended inside water, so the caller suspends gravity next frame. */
  readonly inWater: boolean
}

/** The one result object `applyForcesToPip` writes and returns, so the fixed step allocates nothing. */
const PIP_RESULT = { hit: false, inWater: false }

/**
 * Where a warp to this Echo would land: the Echo's own top-left. A force moves the Echo, so it moves
 * the warp destination with it. The warp input itself is the world 3 task's.
 */
export function warpLanding(echo: { readonly x: number; readonly y: number }): { x: number; y: number } {
  return { x: echo.x, y: echo.y }
}

/**
 * Apply every zone the player overlaps, after his own step. Wind pushes, water lifts, flowing water
 * lifts and pushes with its current, a conveyor carries a standing player, a blade cuts and a
 * Spark-Eel shocks. Each move goes through `moveBox`, so a force cannot push him through a wall or a
 * dynamic solid. A zone is one row of tiles, so a box spanning two rows overlaps two zones of the
 * same kind; each kind applies at most once a frame, at the spec's speed.
 *
 * The water lift is the whole of his vertical motion there: the caller suspends gravity in water and
 * this pass zeroes `vy`, so the 0.5 px/f displacement is not doubled by the next step's own move.
 * Still and flowing water beside each other are one float: it counts at most once a frame.
 *
 * `carriedKinds` is the mask of force kinds that already carried him on an Echo this frame (see
 * `ForceRider.carriedKinds`): that same kind does not move him a second time, and an Echo that
 * carried him in either kind of water means neither the float nor the current moves him again. On an
 * Echo no force moved, it is 0 and he is pushed as before.
 */
export function applyForcesToPip(
  p: { x: number; y: number; vx: number; vy: number; h: number; grounded: boolean; climb?: boolean },
  zones: readonly ForceZone[],
  map: TileMap,
  frame: number,
  solids: readonly Box[] = NO_BOXES,
  onEcho = false,
  carriedKinds = 0,
  clock: FanClock = FAN_CLOCK,
  control?: ForceControl,
): PipForceResult {
  let hit = false
  let inWater = false
  let applied = 0
  // Still and flowing water side by side are one float: the float counts at most once a frame.
  let floated = false
  // An Echo that carried him in either kind of water takes him along by the riding rule, and then
  // neither the float nor the current moves him a second time.
  const waterKinds = kindBit('water') | kindBit('flowing-water')
  for (let i = 0; i < zones.length; i++) {
    const z = zones[i]
    const bit = kindBit(z.kind)
    if ((applied & bit) !== 0) continue
    PIP_BOX.x = p.x
    PIP_BOX.y = p.y
    PIP_BOX.h = p.h
    // A belt carries only a player standing on its top, whose box never overlaps the solid belt.
    const onBelt =
      z.kind === 'conveyor' &&
      !beltStopped(z, control) &&
      p.grounded &&
      Math.abs(p.y + p.h - z.y) <= 0.01 &&
      p.x + PLAYER_W > z.x + EPS &&
      p.x < z.x + z.w - EPS
    const inEel = z.kind === 'spark-eel' && eelStrikes(z, PIP_BOX, false)
    if (!onBelt && !inEel && !inZone(PIP_BOX, z)) continue
    applied |= bit
    switch (z.kind) {
      case 'wind': {
        if ((carriedKinds & bit) !== 0) break
        const speed = control?.windPipSpeed?.(z) ?? WIND_PIP_PX_F
        if (speed === 0) break
        const moved = moveBox(PIP_BOX, speed * z.dir, 0, map, NO_BOXES, solids)
        p.x = moved.x
        p.y = moved.y
        break
      }
      case 'water': {
        inWater = true
        if ((carriedKinds & waterKinds) === 0 && !floated) {
          const moved = moveBox(PIP_BOX, 0, -WATER_PIP_FLOAT_PX_F, map, NO_BOXES, solids)
          p.x = moved.x
          p.y = moved.y
          floated = true
        }
        // The displacement above (or the Echo's own float that carried him) is the whole float;
        // zeroing vy keeps the next step's own move from adding to it, and the caller's fall cap
        // holds gravity off while he is in water.
        p.vy = 0
        break
      }
      case 'flowing-water': {
        inWater = true
        if ((carriedKinds & waterKinds) === 0) {
          // A right and a left current acting on him in one frame cancel out: he lies still there.
          // Decided before the float, so a Pip floating alone at the surface still finds both: the
          // float would lift him out of the water and leave one of them behind.
          const opposite = oppositeFlowOnPip(PIP_BOX, zones, z.dir)
          if (!floated) {
            const up = moveBox(PIP_BOX, 0, -FLOW_PIP_FLOAT_PX_F, map, NO_BOXES, solids)
            PIP_BOX.x = up.x
            PIP_BOX.y = up.y
            p.x = up.x
            p.y = up.y
            floated = true
          }
          if (!opposite) {
            const pushed = moveBox(PIP_BOX, FLOW_PIP_PUSH_PX_F * z.dir, 0, map, NO_BOXES, solids)
            p.x = pushed.x
            p.y = pushed.y
          }
        }
        p.vy = 0
        break
      }
      case 'conveyor': {
        if (!onBelt || (carriedKinds & bit) !== 0) break
        const speed = control?.beltPipSpeed?.(z) ?? CONVEYOR_PIP_SPEED_PX_F
        const moved = moveBox(PIP_BOX, speed * beltWay(z, control), 0, map, NO_BOXES, solids)
        p.x = moved.x
        p.y = moved.y
        break
      }
      case 'saw-blade':
        if (sawCutting(z, frame)) hit = true
        break
      case 'spark-eel':
        if (eelPhase(frame) === 'shock') hit = true
        break
      case 'updraft': {
        // Heavy Pip: an updraft lifts him only while he is in the air, against his own fall. On the
        // ground or standing on an Echo it does nothing. It is a displacement, not a float: gravity
        // still acts, so waiting in one never carries him up.
        if (p.grounded || p.climb === true || onEcho) break
        const moved = moveBox(PIP_BOX, 0, -UPDRAFT_PIP_PX_F, map, NO_BOXES, solids)
        p.x = moved.x
        p.y = moved.y
        break
      }
      case 'fan': {
        // Standing on an Echo the Echo carries him; everywhere else the fan pushes him.
        if (onEcho) break
        const d = fanDirection(frame, z.dir, clock)
        if (d === 0) break
        const moved = moveBox(PIP_BOX, FAN_PIP_PX_F * d, 0, map, NO_BOXES, solids)
        p.x = moved.x
        p.y = moved.y
        break
      }
    }
  }
  PIP_RESULT.hit = hit
  PIP_RESULT.inWater = inWater
  return PIP_RESULT
}
