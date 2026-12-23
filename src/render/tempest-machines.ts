// The machines of Tempest Works: water and its Spark-Eel, belts, saws, switches, gates and timed doors.
//
// Everything a machine does it says beforehand, and it says it by shape first: what flows carries curls of foam that
// lean its way, what runs wears chevrons of a road sign, and only the wind has arrows. A row of lamps always means the same: it fills up until something happens. Orange warns, white is electric.
//
// It all reads the simulation's own clocks (`forces.ts`, `switches.ts`, `timed-door.ts`) and changes nothing. What
// stands still is painted once for a map; what moves is a few pictures laid over it.

import type { Cargo } from '../game/cargo.ts'
import { CONVEYOR_PIP_SPEED_PX_F, EEL_CALM_F, EEL_PERIOD_F, FLOW_ECHO_DRIFT_PX_F, SAW_CUT_F, SAW_PERIOD_F, eelPhase, eelStretchCells, flowDirection, type EelPhase } from '../game/forces.ts'
import { switchOf, switchPressed, type Door, type EchoSwitch } from '../game/switches.ts'
import { SWITCH_TIMED_DOOR_OPEN_F, TIMED_DOOR_OPEN_F, TIMED_DOOR_PERIOD_F, timedDoorCycle, timedDoorOpen, type TimedDoor } from '../game/timed-door.ts'
import { PLAYER_W, TILE } from '../physics/constants.ts'
import {
  CONVEYOR_LEFT, CONVEYOR_RIGHT, DOOR, ECHO_SWITCH, FLOW_LEFT, FLOW_RIGHT, LATCHED_DOOR, RELIC_COIN, SAW_BLADE, SPARK_EEL, SWITCH_TIMED_DOOR,
  TIMED_DOOR, TIMED_DOOR_PHASE_1, TIMED_DOOR_PHASE_2, TIMED_DOOR_PHASE_3, WATER, isSolid, tileAt, type TileMap,
} from '../physics/tilemap.ts'
import { INK, TEMPEST_PAINT as P, TEMPEST_TERRAIN as T, TEMPEST_THEME } from './art/palette.ts'
import { VIEW_H } from './camera.ts'
import type { WorldState } from './world.ts'

type Ctx = CanvasRenderingContext2D

/** The dark edge of everything here, the kit's own. The Echo's inks are the same in every world. */
const OUTLINE = { ...INK, ...TEMPEST_THEME.ink }.outline

/** The tiles this file draws, so the painter leaves them out of its own pass. */
export const MACHINE_TILES: ReadonlySet<string> = new Set([
  WATER, FLOW_RIGHT, FLOW_LEFT, SPARK_EEL, CONVEYOR_RIGHT, CONVEYOR_LEFT, SAW_BLADE, ECHO_SWITCH, DOOR, LATCHED_DOOR,
  TIMED_DOOR, TIMED_DOOR_PHASE_1, TIMED_DOOR_PHASE_2, TIMED_DOOR_PHASE_3, SWITCH_TIMED_DOOR,
])

function canvasOf(w: number, h: number): [HTMLCanvasElement, Ctx] {
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(w))
  canvas.height = Math.max(1, Math.round(h))
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('no 2d context')
  return [canvas, ctx]
}
function rect(ctx: Ctx, ink: string, x: number, y: number, w: number, h: number): void {
  ctx.fillStyle = ink
  ctx.fillRect(x, y, w, h)
}
/** A picture from rows of letters, `.` clear. */
function paintMask(ctx: Ctx, mask: readonly string[], inks: Readonly<Record<string, string>>, x: number, y: number): void {
  mask.forEach((row, j) => {
    for (let i = 0; i < row.length; i++) if (row[i] !== '.') rect(ctx, inks[row[i]], x + i, y + j, 1, 1)
  })
}
const mirror = (mask: readonly string[]): string[] => mask.map((row) => [...row].reverse().join(''))

// ---------------------------------------------------------------------------------------------------
// Where the machines of a map stand
// ---------------------------------------------------------------------------------------------------

/** A stretch of one row, in tiles. */
interface Run {
  readonly row: number
  readonly fromCol: number
  readonly toCol: number
  readonly dir: 1 | -1
  /** Of water: true when air lies on it. */
  readonly surface?: boolean
}
interface Eel {
  readonly col: number
  readonly row: number
  readonly dir: 1 | -1
  readonly cells: readonly { readonly x: number; readonly y: number }[]
}
export interface MachineMap {
  readonly still: readonly Run[]
  readonly flow: readonly Run[]
  /** The flowing water that shows its marks: all but an eel's stretch, which has enough to say of its own. */
  readonly marked: readonly Run[]
  readonly belts: readonly Run[]
  readonly saws: readonly { readonly col: number; readonly row: number; readonly top: boolean }[]
  readonly eels: readonly Eel[]
}

const isWater = (ch: string): boolean => ch === WATER || ch === FLOW_RIGHT || ch === FLOW_LEFT || ch === SPARK_EEL

/**
 * Water as it is seen: a coin that lies in a pool has its own tile, and the pool goes on behind it. With open air over
 * the coin there is none: the simulation has no water in that tile, and who swims there floats a tile lower.
 */
function wet(map: TileMap, col: number, row: number): string | null {
  if (row < 0 || row >= map.rows || col < 0 || col >= map.cols) return null
  const ch = tileAt(map, col, row)
  if (isWater(ch)) return ch
  if (ch !== RELIC_COIN || row === 0) return null
  const above = tileAt(map, col, row - 1)
  if (!isWater(above) && !isSolid(above)) return null
  for (const side of [-1, 1]) {
    const beside = tileAt(map, col + side, row)
    if (isWater(beside)) return beside
  }
  return null
}

/** Read a map's machines, once. */
export function findMachines(map: TileMap): MachineMap {
  const still: Run[] = []
  const flow: Run[] = []
  const belts: Run[] = []
  const saws: { col: number; row: number; top: boolean }[] = []
  const eels: Eel[] = []
  /** What runs together in one row: a letter for each kind, or null. */
  const kind = (col: number, row: number): string | null => {
    const water = wet(map, col, row)
    if (water !== null) {
      const above = wet(map, col, row - 1) !== null
      const lid = row > 0 && isSolid(tileAt(map, col, row - 1))
      const way = water === WATER ? 's' : (water === SPARK_EEL ? flowDirection(map, col, row) : water === FLOW_RIGHT ? 1 : -1) > 0 ? 'r' : 'l'
      return `${way}${above || lid ? '-' : '^'}`
    }
    const ch = tileAt(map, col, row)
    return ch === CONVEYOR_RIGHT ? '>' : ch === CONVEYOR_LEFT ? '<' : null
  }
  for (let row = 0; row < map.rows; row++) {
    for (let col = 0; col < map.cols; col++) {
      const ch = tileAt(map, col, row)
      if (ch === SAW_BLADE) saws.push({ col, row, top: row === 0 || tileAt(map, col, row - 1) !== SAW_BLADE })
      if (ch === SPARK_EEL) eels.push({ col, row, dir: flowDirection(map, col, row), cells: eelStretchCells(map, col, row) })
    }
    for (let col = 0; col < map.cols; ) {
      const what = kind(col, row)
      let end = col + 1
      while (end < map.cols && kind(end, row) === what) end++
      if (what !== null) {
        const run: Run = { row, fromCol: col, toCol: end - 1, dir: what[0] === 'l' || what === '<' ? -1 : 1, surface: what[1] === '^' }
        if (what === '>' || what === '<') belts.push(run)
        else if (what[0] === 's') still.push(run)
        else flow.push(run)
      }
      col = end
    }
  }
  const charged = new Set(eels.flatMap((eel) => eel.cells.map((c) => (c.y / TILE) * map.cols + c.x / TILE)))
  const marked = flow.flatMap((run): Run[] => {
    const parts: Run[] = []
    for (let col = run.fromCol; col <= run.toCol; ) {
      const dark = charged.has(run.row * map.cols + col)
      let end = col + 1
      while (end <= run.toCol && charged.has(run.row * map.cols + end) === dark) end++
      if (!dark) parts.push({ ...run, fromCol: col, toCol: end - 1 })
      col = end
    }
    return parts
  })
  return { still, flow, marked, belts, saws, eels }
}

// ---------------------------------------------------------------------------------------------------
// Signs that pair a switch with its gate
// ---------------------------------------------------------------------------------------------------

/** One sign for each switch of a level, in its order; a level with more than these starts over. Told apart by shape alone. */
export const PAIR_SIGNS: readonly (readonly string[])[] = [
  ['...#...', '..###..', '..###..', '.#####.', '.#####.', '#######', '#######'],
  ['..###..', '.#####.', '#######', '#######', '#######', '.#####.', '..###..'],
  ['##...##', '###.###', '.#####.', '..###..', '.#####.', '###.###', '##...##'],
  ['#######', '#######', '##...##', '##...##', '##...##', '#######', '#######'],
]
/** The plate a sign is shown on: cream with a dark sign, Echo blue while it is held. */
const PLATE = 11
function paintPlate(ctx: Ctx, sign: number, held: boolean): void {
  const [x, y] = [0, 0]
  rect(ctx, OUTLINE, x, y, PLATE, PLATE)
  rect(ctx, held ? INK.echo : T.panel, x + 1, y + 1, PLATE - 2, PLATE - 2)
  paintMask(ctx, PAIR_SIGNS[sign % PAIR_SIGNS.length], { '#': T.hole }, x + 2, y + 2)
}

// ---------------------------------------------------------------------------------------------------
// What a machine says about its next step
// ---------------------------------------------------------------------------------------------------

/** How long a saw announces its cut, as the plain picture does. */
export const SAW_SHOWN_F = 20
export function sawSays(frame: number): 'out' | 'in' | 'warning' {
  const t = ((frame % SAW_PERIOD_F) + SAW_PERIOD_F) % SAW_PERIOD_F
  return t < SAW_CUT_F ? 'out' : t < SAW_PERIOD_F - SAW_SHOWN_F ? 'in' : 'warning'
}

/** The lamps in a door's jambs, and in the posts at the ends of an eel's stretch. */
export const DOOR_LAMPS = 6
export const POST_LAMPS = 4

export interface DoorSays {
  readonly open: boolean
  /** How many of its lamps are lit: while it is open, the time that is left; while it is shut, how near its opening is. */
  readonly lamps: number
  /** 0 until the last second before a door on its own clock opens, then up to 1. */
  readonly soon: number
}
/** How long before it opens a shut door says so loudly. */
export const DOOR_SOON_F = 60
export function doorSays(door: TimedDoor, frame: number): DoorSays {
  const open = timedDoorOpen(door, frame)
  if (door.switched === true) return { open, soon: 0, lamps: open ? Math.min(DOOR_LAMPS, Math.ceil(((door.openUntil - frame) / SWITCH_TIMED_DOOR_OPEN_F) * DOOR_LAMPS)) : 0 }
  const t = timedDoorCycle(door, frame)
  if (open) return { open, soon: 0, lamps: Math.ceil(((TIMED_DOOR_OPEN_F - t) / TIMED_DOOR_OPEN_F) * DOOR_LAMPS) }
  const soon = Math.max(0, 1 - (TIMED_DOOR_PERIOD_F - t) / DOOR_SOON_F)
  return { open, soon, lamps: Math.floor(((t - TIMED_DOOR_OPEN_F) / (TIMED_DOOR_PERIOD_F - TIMED_DOOR_OPEN_F)) * DOOR_LAMPS) }
}

/** Frames of one blink of an eel's announcement: two fit in, the shock is the third change to bright. */
const EEL_BLINK_F = 24
export interface EelSays {
  readonly phase: EelPhase
  /** The lamps lit in its posts: they fill up while it is calm. */
  readonly lamps: number
  /** False in the dim half of an announcement's blink. */
  readonly bright: boolean
}
export function eelSays(frame: number, still: boolean): EelSays {
  const phase = eelPhase(frame)
  const t = ((frame % EEL_PERIOD_F) + EEL_PERIOD_F) % EEL_PERIOD_F
  const lamps = phase === 'calm' ? Math.floor((t / EEL_CALM_F) * POST_LAMPS) : POST_LAMPS
  return { phase, lamps, bright: still || phase !== 'announcement' || (t - EEL_CALM_F) % EEL_BLINK_F < EEL_BLINK_F / 2 }
}

// ---------------------------------------------------------------------------------------------------
// Pictures that slide
// ---------------------------------------------------------------------------------------------------

/** From one mark of the current to the next, and from one chevron of a belt to the next: no spot changes more than three times a second. */
const FLOW_GAP = 64
const BELT_GAP = 24
const WAVE_GAP = 32
/** From one crest of a current to the next. */
const CREST_GAP = 64
/** How long a sliding picture is, over its period: longer runs take a second one. */
const STRIP = 512

/**
 * Foam in a current to the right: a long thin back that rises to a curl, which leans over its steep front. Water has no
 * signs in it; chevrons belong to the belts.
 */
const FLOW_MARK = [
  '..................######................',
  '.............#############..............',
  '........########......######............',
  '....######...............####...........',
  '..###.....................###...........',
  '#....########.............##............',
  '........................##..............',
]
/** The skin of a current to the right: one line, with crests that lean the way it runs and break at the front. */
const FLOW_WAVE = [
  '................########........................................',
  '...........###############......................................',
  '......################..###...................#######...........',
  '################################################################',
]
/** The skin of standing water: flat, with a glint here and there. */
const STILL_WAVE = ['................................', '....#######...........####......', '################################']
/** A belt's chevron: a road sign, broad and full. */
const BELT_MARK = ['###......', '.###.....', '..###....', '...###...', '....###..', '...###...', '..###....', '.###.....', '###......']

/** An eel's place in its picture. */
const EEL_W = 40
const EEL_H = 22

/** The part of a map's machines that never moves, cut to what is painted; `x`/`y` is where its corner lies in the level. */
interface StillPicture {
  readonly canvas: HTMLCanvasElement
  readonly x: number
  readonly y: number
}

/** The machines of a Tempest Works level. One for each painter; what it paints for a map is kept with the map. */
export class TempestMachines {
  private readonly maps = new WeakMap<TileMap, { readonly found: MachineMap; readonly picture: StillPicture | null }>()
  private readonly strips = new Map<string, HTMLCanvasElement>()
  private readonly pictures = new Map<string, HTMLCanvasElement>()

  /** All machines, over the walls and behind coins, flags, enemies, Echoes and Pip. */
  draw(ctx: Ctx, state: WorldState, viewW: number, camX: number, camY: number): void {
    const { map, frames } = state
    const still = state.juice.reducedMotion
    let kept = this.maps.get(map)
    if (kept === undefined) {
      const found = findMachines(map)
      kept = { found, picture: this.paintStill(map, found) }
      this.paintAhead(found, state)
      this.maps.set(map, kept)
    }
    const { found, picture } = kept
    const seen = (x: number, y: number, w: number, h: number): boolean => x + w > camX && x < camX + viewW && y + h > camY && y < camY + VIEW_H
    if (picture !== null) {
      // The part of it that is in view, and a pixel more for a camera between two.
      const x = Math.max(picture.x, Math.floor(camX))
      const y = Math.max(picture.y, Math.floor(camY))
      const w = Math.min(picture.x + picture.canvas.width, Math.floor(camX) + Math.ceil(viewW) + 1) - x
      const h = Math.min(picture.y + picture.canvas.height, Math.floor(camY) + VIEW_H + 1) - y
      if (w > 0 && h > 0) ctx.drawImage(picture.canvas, x - picture.x, y - picture.y, w, h, x, y, w, h)
    }
    const moved = still ? 0 : frames
    for (const run of found.still) if (run.surface === true) this.slide(ctx, 'still-wave', WAVE_GAP, 3, run, 0, 0, viewW, camX, camY)
    const flown = FLOW_ECHO_DRIFT_PX_F * moved
    for (const run of found.marked) this.slide(ctx, run.dir > 0 ? 'flow-right' : 'flow-left', FLOW_GAP, 7, run, 6, run.dir * flown + run.row * 25, viewW, camX, camY)
    for (const run of found.flow) if (run.surface === true) this.slide(ctx, run.dir > 0 ? 'wave-right' : 'wave-left', CREST_GAP, FLOW_WAVE.length, run, -1, run.dir * flown, viewW, camX, camY)
    for (const eel of found.eels) this.drawEel(ctx, eel, state, seen)
    for (const run of found.belts) this.slide(ctx, run.dir > 0 ? 'belt-right' : 'belt-left', BELT_GAP, 9, run, 3, run.dir * CONVEYOR_PIP_SPEED_PX_F * moved, viewW, camX, camY)
    const saw = sawSays(frames)
    if (saw !== 'in') {
      // From tooth to tooth in 36 frames, so with its coming and going no spot changes more than three times a second.
      const step = saw === 'warning' || still ? 0 : Math.floor(frames / 6) % SAW_STEPS
      for (const s of found.saws) {
        const [x, y] = [s.col * TILE, s.row * TILE]
        if (!seen(x - 1, y - 1, TILE + 2, TILE + 2)) continue
        ctx.drawImage(this.sawPicture(saw, step), x, y)
      }
      for (const s of found.saws) if (s.top && seen(s.col * TILE, s.row * TILE, TILE, TILE)) this.drawSawLamp(ctx, s.col, s.row, saw)
    }
    this.drawSwitches(ctx, state, seen)
    for (const door of state.timedDoors ?? []) if (seen(door.x, door.y, door.w, door.h)) this.drawTimedDoor(ctx, state, door)
  }

  // -------------------------------------------------------------------------------------------------
  // The part that never moves
  // -------------------------------------------------------------------------------------------------

  /** Paint every picture this map's machines can need, so that none is painted in the middle of play. */
  private paintAhead(found: MachineMap, state: WorldState): void {
    for (const eel of found.eels) {
      for (const phase of ['calm', 'announcement', 'shock'] as const) {
        if (phase !== 'calm') this.chargePicture(phase)
        for (let sway = 0; sway < (phase === 'calm' ? EEL_FRAMES : 1); sway++) this.eelPicture(phase, eel.dir, sway)
      }
    }
    if (found.saws.length > 0) {
      this.sawPicture('warning', 0)
      for (let step = 0; step < SAW_STEPS; step++) this.sawPicture('out', step)
    }
    for (let i = 0; i < Math.min(PAIR_SIGNS.length, state.switches.switches.length); i++) for (const held of [false, true]) this.platePicture(i, held)
    if ((state.timedDoors ?? []).length > 0) this.shutterFoot(TILE - 2 * JAMB)
    for (const cargo of state.cargo ?? []) if (cargo.spec.look !== 'ship') this.blockPicture(Math.round(cargo.w), heightOf(cargo))
    for (const run of found.marked) this.strip(run.dir > 0 ? 'flow-right' : 'flow-left', FLOW_GAP, 7)
    for (const run of found.flow) if (run.surface === true) this.strip(run.dir > 0 ? 'wave-right' : 'wave-left', CREST_GAP, FLOW_WAVE.length)
    if (found.still.some((run) => run.surface === true)) this.strip('still-wave', WAVE_GAP, 3)
    for (const run of found.belts) this.strip(run.dir > 0 ? 'belt-right' : 'belt-left', BELT_GAP, 9)
  }

  /** Pools, belts, slots and the posts of an eel's stretch. Null when a map has none of them. */
  private paintStill(map: TileMap, found: MachineMap): StillPicture | null {
    const runs = [...found.still, ...found.flow, ...found.belts, ...found.saws.map((s) => ({ row: s.row, fromCol: s.col, toCol: s.col }))]
    if (runs.length === 0) return null
    const [left, top] = [Math.min(...runs.map((r) => r.fromCol)) * TILE, Math.min(...runs.map((r) => r.row)) * TILE]
    const [right, foot] = [(Math.max(...runs.map((r) => r.toCol)) + 1) * TILE, (Math.max(...runs.map((r) => r.row)) + 1) * TILE]
    const [canvas, ctx] = canvasOf(right - left, foot - top)
    ctx.translate(-left, -top)
    for (const run of [...found.still, ...found.flow]) {
      const [x, y, w] = [run.fromCol * TILE, run.row * TILE, (run.toCol - run.fromCol + 1) * TILE]
      ctx.globalAlpha = 0.9
      rect(ctx, P.pool, x, y + (run.surface === true ? 2 : 0), w, TILE - (run.surface === true ? 2 : 0))
      ctx.globalAlpha = 1
      for (let col = run.fromCol; col <= run.toCol; col++) {
        // Darker towards the bed, in a fine weave.
        let under = 0
        while (under < 3 && wet(map, col, run.row + 1 + under) !== null) under++
        if (under < 2) for (let j = under === 0 ? 0 : TILE / 2; j < TILE; j++) for (let i = (j & 1) * 2; i < TILE; i += 4) rect(ctx, P.poolDeep, col * TILE + i, y + j, under === 0 && j > 6 ? 3 : 2, 1)
      }
    }
    for (const eel of found.eels) this.paintStretch(ctx, eel)
    for (const run of found.belts) this.paintBelt(ctx, run)
    for (const s of found.saws) this.paintSlot(ctx, map, s.col, s.row)
    return { canvas, x: left, y: top }
  }

  /** A belt's frame: a black band between two drums, steel and rollers under it. Its top is a floor, so it has the floor's bright line. */
  private paintBelt(ctx: Ctx, run: Run): void {
    const [x, y, w] = [run.fromCol * TILE, run.row * TILE, (run.toCol - run.fromCol + 1) * TILE]
    rect(ctx, OUTLINE, x, y, w, TILE)
    rect(ctx, T.lip, x, y, w, 1)
    rect(ctx, T.trim, x, y + 1, w, 1)
    rect(ctx, T.bore, x, y + 2, w, 11)
    rect(ctx, T.trimDark, x, y + 13, w, 2)
    for (let i = 4; i < w; i += 8) rect(ctx, T.trim, x + i, y + 13, 3, 2)
    for (const end of [x, x + w - 3]) {
      rect(ctx, T.trimLit, end, y + 2, 3, 11)
      rect(ctx, T.trimDark, end + 1, y + 6, 1, 3)
    }
  }

  /** The slot a blade comes out of: a dark slit in a steel strip with striped ends, plain to see while the blade is in. */
  private paintSlot(ctx: Ctx, map: TileMap, col: number, row: number): void {
    const [x, y] = [col * TILE, row * TILE]
    const saw = (r: number): boolean => r >= 0 && r < map.rows && tileAt(map, col, r) === SAW_BLADE
    rect(ctx, OUTLINE, x + 3, y, 10, TILE)
    rect(ctx, P.pipeLit, x + 4, y, 1, TILE)
    rect(ctx, P.pipe, x + 5, y, 6, TILE)
    rect(ctx, P.pipeDark, x + 11, y, 1, TILE)
    rect(ctx, T.hole, x + 7, y, 2, TILE)
    for (const [end, at] of [[saw(row - 1), y], [saw(row + 1), y + TILE - 4]] as const) {
      if (end) continue
      rect(ctx, OUTLINE, x + 1, at, 14, 4)
      for (let i = 0; i < 12; i++) for (let j = 0; j < 2; j++) if (Math.floor((i + j) / 2) % 2 === 0) rect(ctx, T.hazard, x + 2 + i, at + 1 + j, 1, 1)
    }
    if (!saw(row - 1)) {
      rect(ctx, OUTLINE, x + 4, y + 3, 8, 6)
      rect(ctx, T.bodyDeep, x + 5, y + 4, 6, 4)
    }
  }

  /** An eel's home: darker water with a dotted bed, and a post with lamps at either end. */
  private paintStretch(ctx: Ctx, eel: Eel): void {
    ctx.globalAlpha = 0.45
    for (const c of eel.cells) rect(ctx, T.hole, c.x, c.y + 3, TILE, TILE - 3)
    ctx.globalAlpha = 1
    for (const post of postsOf(eel)) {
      rect(ctx, OUTLINE, post.x, post.y, POST_W, post.h)
      rect(ctx, T.trimLit, post.x + 1, post.y, 1, post.h)
      rect(ctx, T.trimDark, post.x + 2, post.y, POST_W - 3, post.h)
    }
  }

  // -------------------------------------------------------------------------------------------------
  // What slides
  // -------------------------------------------------------------------------------------------------

  private strip(name: string, gap: number, h: number): HTMLCanvasElement {
    let strip = this.strips.get(name)
    if (strip === undefined) {
      const [canvas, ctx] = canvasOf(STRIP + gap, h)
      const [mask, ink]: readonly [readonly string[], string] =
        name === 'flow-right' ? [FLOW_MARK, P.foam]
        : name === 'flow-left' ? [mirror(FLOW_MARK), P.foam]
        : name === 'wave-right' ? [FLOW_WAVE, P.waterLit]
        : name === 'wave-left' ? [mirror(FLOW_WAVE), P.waterLit]
        : name === 'still-wave' ? [STILL_WAVE, P.waterLit]
        : [name === 'belt-right' ? BELT_MARK : mirror(BELT_MARK), T.panel]
      for (let x = 0; x < STRIP + gap; x += gap) paintMask(ctx, mask, { '#': ink }, x, 0)
      strip = canvas
      this.strips.set(name, strip)
    }
    return strip
  }

  /** Lay a sliding picture over a run, `down` px under its top, moved on by `travel`: over what is in view, and never past the run's ends. */
  private slide(ctx: Ctx, name: string, gap: number, h: number, run: Run, down: number, travel: number, viewW: number, camX: number, camY: number): void {
    const y = run.row * TILE + down
    if (y + h <= camY || y >= camY + VIEW_H) return
    const from = Math.max(run.fromCol * TILE, Math.floor(camX))
    const to = Math.min((run.toCol + 1) * TILE, Math.ceil(camX + viewW))
    const strip = this.strip(name, gap, h)
    for (let x = from; x < to; x += STRIP) {
      const w = Math.min(STRIP, to - x)
      const at = (((x - travel) % gap) + gap) % gap
      ctx.drawImage(strip, at, 0, w, h, x, y, w, h)
    }
  }

  // -------------------------------------------------------------------------------------------------
  // The Spark-Eel
  // -------------------------------------------------------------------------------------------------

  private drawEel(ctx: Ctx, eel: Eel, state: WorldState, seen: (x: number, y: number, w: number, h: number) => boolean): void {
    const left = Math.min(...eel.cells.map((c) => c.x))
    const right = Math.max(...eel.cells.map((c) => c.x)) + TILE
    const top = Math.min(...eel.cells.map((c) => c.y))
    const foot = Math.max(...eel.cells.map((c) => c.y)) + TILE
    if (!seen(left, top, right - left, foot - top)) return
    const still = state.juice.reducedMotion
    const { phase, lamps, bright } = eelSays(state.frames, still)
    if (phase !== 'calm') {
      ctx.globalAlpha = phase === 'shock' ? 1 : bright ? 0.9 : 0.35
      const picture = this.chargePicture(phase)
      for (const c of eel.cells) {
        // Under the water's skin, not over it.
        const skin = c.y === top || tileAt(state.map, c.x / TILE, c.y / TILE - 1) === '.' ? 3 : 0
        ctx.drawImage(picture, ((c.x / TILE) % CHARGE_TILES) * TILE, ((c.y / TILE) % 2) * TILE + skin, TILE, TILE - skin, c.x, c.y + skin, TILE, TILE - skin)
      }
      ctx.globalAlpha = 1
    }
    for (const post of postsOf(eel)) {
      const n = Math.min(POST_LAMPS, Math.floor((post.h - 2) / 4))
      // A short post has fewer lamps; the last one still waits for the announcement.
      const lit = Math.floor((lamps / POST_LAMPS) * n)
      for (let i = 0; i < n; i++) rect(ctx, i >= lit ? P.pipeDark : phase === 'shock' ? '#FFFFFF' : phase === 'announcement' || i === n - 1 ? T.hazard : T.glassLit, post.x + 1, post.y + post.h - 4 - i * 4, POST_W - 2, 3)
    }
    // It lives in the middle of its stretch, and hangs there against the current. It never leaves the water.
    const sway = phase !== 'calm' || still ? 0 : Math.floor(state.frames / 20) % EEL_FRAMES
    const picture = this.eelPicture(phase, eel.dir, sway)
    const x = eel.col * TILE + TILE / 2 - EEL_W / 2
    const y = eel.row * TILE + TILE / 2 - EEL_H / 2
    const cut = { left: Math.max(0, left - x), right: Math.max(0, x + EEL_W - right), top: Math.max(0, top + 2 - y), foot: Math.max(0, y + EEL_H - foot) }
    const [w, h] = [EEL_W - cut.left - cut.right, EEL_H - cut.top - cut.foot]
    ctx.drawImage(picture, cut.left, cut.top, w, h, x + cut.left, y + cut.top, w, h)
  }

  /** The water of a stretch while it is charged: orange hatching before the shock, a net of white bolts in it. */
  private chargePicture(phase: EelPhase): HTMLCanvasElement {
    let picture = this.pictures.get(phase)
    if (picture === undefined) {
      const [canvas, ctx] = canvasOf(CHARGE_TILES * TILE, 2 * TILE)
      const [w, h] = [CHARGE_TILES * TILE, 2 * TILE]
      if (phase === 'announcement') {
        for (let y = 0; y < h; y++) for (let x = -(y % 16); x < w; x += 16) rect(ctx, T.hazard, x, y, 5, 1)
      } else {
        ctx.globalAlpha = 0.5
        rect(ctx, P.water, 0, 0, w, h)
        ctx.globalAlpha = 1
        // Two bolts for each row of water, their corners at fixed places: one picture for the whole shock.
        for (let row = 0; row < 2; row++) {
          for (const [base, lean] of [[4, 1], [12, -1]] as const) {
            for (let x = 0; x < w; x++) {
              const k = x % 16
              const y = row * TILE + base + lean * (k < 8 ? Math.floor(k / 2) - 2 : 2 - Math.floor((k - 8) / 2) + (k === 8 ? 1 : 0))
              rect(ctx, T.hole, x, y - 1, 1, 4)
              rect(ctx, '#FFFFFF', x, y, 1, 2)
            }
          }
        }
      }
      picture = canvas
      this.pictures.set(phase, picture)
    }
    return picture
  }

  private eelPicture(phase: EelPhase, dir: 1 | -1, sway: number): HTMLCanvasElement {
    const key = `eel ${phase} ${dir} ${phase === 'shock' ? 0 : sway}`
    let picture = this.pictures.get(key)
    if (picture === undefined) {
      const [canvas, ctx] = canvasOf(EEL_W, EEL_H)
      paintEel(ctx, phase, dir, sway)
      picture = canvas
      this.pictures.set(key, picture)
    }
    return picture
  }

  // -------------------------------------------------------------------------------------------------
  // The saw
  // -------------------------------------------------------------------------------------------------

  /** One tile of a blade: whole and toothed to the tile's edge while it cuts, only the tips of its teeth before. */
  private sawPicture(look: 'out' | 'warning', step: number): HTMLCanvasElement {
    const key = `saw ${look} ${step}`
    let picture = this.pictures.get(key)
    if (picture === undefined) {
      const [canvas, ctx] = canvasOf(TILE, TILE)
      if (look === 'warning') {
        // Three tips on either side of the slot, dark-edged: small, and pointing out.
        for (let y = 1; y < TILE; y += 5) {
          for (const side of [-1, 1]) {
            const at = (k: number): number => (side < 0 ? 4 - k : 11 + k)
            for (let k = 0; k < 3; k++) rect(ctx, OUTLINE, at(k), y + k, 1, 5 - k * 2 > 0 ? 5 - k * 2 : 1)
            for (let k = 0; k < 2; k++) rect(ctx, T.trimLit, at(k), y + 1 + k, 1, 3 - k * 2)
          }
        }
      } else {
        const c = (TILE - 1) / 2
        for (let y = 0; y < TILE; y++) {
          for (let x = 0; x < TILE; x++) {
            const [dx, dy] = [x - c, y - c]
            const d = Math.hypot(dx, dy)
            // Eight hooked teeth: each rises slowly and breaks off.
            const turn = ((((Math.atan2(dy, dx) / (Math.PI * 2)) * SAW_TEETH - step / SAW_STEPS) % 1) + 1) % 1
            const rim = 8.6 - turn * 2.4
            if (d > rim) continue
            rect(ctx, d > rim - 1.1 ? OUTLINE : d > 5 ? T.panelLit : d > 4 ? T.trimDark : d > 2.4 ? T.trim : d > 1.2 ? T.bodyDeep : T.trimLit, x, y, 1, 1)
          }
        }
      }
      picture = canvas
      this.pictures.set(key, picture)
    }
    return picture
  }

  /** A saw's lamp: orange from the first of its warning to the last of its cut, then in the hub of its topmost blade. */
  private drawSawLamp(ctx: Ctx, col: number, row: number, look: 'out' | 'warning'): void {
    if (look === 'out') {
      const [cx, cy] = [col * TILE + 8, row * TILE + 8]
      for (const [dy, half] of [[-3, 1], [-2, 2], [-1, 3], [0, 3], [1, 2], [2, 1]]) rect(ctx, T.hazard, cx - half, cy + dy, half * 2, 1)
      rect(ctx, P.lampLit, cx - 1, cy - 2, 2, 1)
      return
    }
    const [x, y] = [col * TILE + 5, row * TILE + 4]
    rect(ctx, OUTLINE, x - 1, y - 1, 8, 6)
    rect(ctx, T.hazard, x, y, 6, 4)
    rect(ctx, P.lampLit, x + 1, y + 1, 2, 1)
  }

  // -------------------------------------------------------------------------------------------------
  // Switches, gates and doors
  // -------------------------------------------------------------------------------------------------

  private drawSwitches(ctx: Ctx, state: WorldState, seen: (x: number, y: number, w: number, h: number) => boolean): void {
    const { switches: field, player } = state
    const pip = { x: player.x, y: player.y, w: PLAYER_W, h: player.h }
    field.switches.forEach((sw, i) => {
      if (seen(sw.x, sw.y - TILE, sw.w, sw.h + TILE)) this.drawSwitch(ctx, state, sw, i, switchPressed(sw, pip, starts(state, sw) ? [] : state.echoes, starts(state, sw) ? [] : state.enemies))
    })
    for (const door of field.doors) if (seen(door.x, door.y, door.w, door.h)) this.drawGate(ctx, door, signOf(state, door))
  }

  /** A switch: a blue button on a steel stand that sinks in while it is held, its gate's sign on the wall over it. */
  private drawSwitch(ctx: Ctx, state: WorldState, sw: EchoSwitch, sign: number, held: boolean): void {
    const foot = sw.y + sw.h
    rect(ctx, OUTLINE, sw.x + 1, foot - 7, 14, 7)
    rect(ctx, T.trimLit, sw.x + 2, foot - 6, 12, 1)
    rect(ctx, T.trim, sw.x + 2, foot - 5, 12, 3)
    rect(ctx, T.trimDark, sw.x + 2, foot - 2, 12, 1)
    const up = held ? 2 : 6
    rect(ctx, OUTLINE, sw.x + 3, foot - 7 - up, 10, 1)
    rect(ctx, OUTLINE, sw.x + 2, foot - 6 - up, 12, up)
    rect(ctx, held ? INK.echoRim : INK.echo, sw.x + 3, foot - 6 - up, 10, up)
    if (!held) rect(ctx, INK.echoRim, sw.x + 4, foot - 6 - up, 5, 1)
    if (!held) rect(ctx, INK.echoDeep, sw.x + 3, foot - 8, 10, 1)
    // The sign hangs over whoever is as tall as Pip, when there is room. An Echo's timer covers it; its gate shows it, lit.
    const col = Math.floor(sw.x / TILE)
    const row = Math.floor(sw.y / TILE)
    const free = [1, 2].every((k) => row - k >= 0 && !isSolid(tileAt(state.map, col, row - k)))
    this.drawPlate(ctx, sign, sw.x + 3, free ? sw.y - 26 : sw.y - PLATE + 2, held)
  }

  /** The gate of a switch: upright bars with the switch's sign on them. Open, the bars are gone into the lintel and the way is free. */
  private drawGate(ctx: Ctx, door: Door, sign: number): void {
    const { x, y, w, h } = door
    this.drawJambs(ctx, x, y, w, h)
    if (door.open) {
      rect(ctx, OUTLINE, x + JAMB, y, w - 2 * JAMB, 5)
      for (let i = JAMB + 1; i < w - JAMB; i += 3) rect(ctx, T.trimLit, x + i, y, 1, 4)
      this.drawPlate(ctx, sign, x + 3, y, true)
      return
    }
    rect(ctx, T.hole, x + JAMB, y, w - 2 * JAMB, h)
    for (let i = JAMB; i < w - JAMB; i += 3) {
      rect(ctx, T.trimLit, x + i, y, 1, h)
      rect(ctx, T.trim, x + i + 1, y, 1, h)
    }
    for (const at of [3, h - 8]) {
      rect(ctx, OUTLINE, x + JAMB, y + at - 1, w - 2 * JAMB, 5)
      rect(ctx, T.trim, x + JAMB, y + at, w - 2 * JAMB, 3)
    }
    this.drawPlate(ctx, sign, x + 3, y + 18, false)
  }

  /**
   * A timed door: a roller shutter between two rows of lamps. While it is open they count down what is left, the last
   * two in orange, and it shuts as the last goes out. A door on its own clock fills them again while it is shut, in bars
   * across the whole shutter; in the last second they glow and the shutter begins to lift.
   */
  private drawTimedDoor(ctx: Ctx, state: WorldState, door: TimedDoor): void {
    const { x, y, w, h } = door
    const { open, lamps, soon } = doorSays(door, state.frames)
    const step = (h - 4) / DOOR_LAMPS
    const filling = soon > 0 ? T.glassLit : T.glass
    this.drawJambs(ctx, x, y, w, h)
    if (open) {
      rect(ctx, OUTLINE, x + JAMB, y, w - 2 * JAMB, 4)
      rect(ctx, T.trim, x + JAMB, y, w - 2 * JAMB, 2)
    } else {
      const lift = Math.round(soon * SHUTTER_LIFT)
      rect(ctx, OUTLINE, x + JAMB, y, w - 2 * JAMB, h - lift)
      for (let j = 0; j < h - 7 - lift; j += 4) {
        rect(ctx, T.panelDark, x + JAMB, y + j, w - 2 * JAMB, 2)
        rect(ctx, T.trimDark, x + JAMB, y + j + 2, w - 2 * JAMB, 1)
      }
      ctx.drawImage(this.shutterFoot(w - 2 * JAMB), x + JAMB, y + h - 6 - lift)
      for (let i = 0; i < lamps; i++) {
        const at = Math.round(y + h - 3 - (i + 1) * step) + 2 - lift
        rect(ctx, OUTLINE, x + 1, at - 1, w - 2, Math.floor(step))
        rect(ctx, filling, x + 1, at, w - 2, Math.floor(step) - 2)
      }
    }
    for (let i = 0; i < DOOR_LAMPS; i++) {
      const lit = i < lamps
      if (lit && !open) continue
      const ink = !lit ? T.hole : lamps <= 2 ? T.hazard : T.glassLit
      const at = Math.round(y + h - 3 - (i + 1) * step) + 2
      for (const side of [x + 1, x + w - JAMB + 1]) rect(ctx, ink, side, at, JAMB - 2, Math.floor(step) - 2)
    }
    if (door.switched === true) this.drawPlate(ctx, signOf(state, door), x + 3, open ? y : y + 18, open)
  }

  /** A small picture that is painted once and kept. */
  private picture(key: string, w: number, h: number, paint: (ctx: Ctx) => void): HTMLCanvasElement {
    let picture = this.pictures.get(key)
    if (picture === undefined) {
      const [canvas, ctx] = canvasOf(w, h)
      paint(ctx)
      picture = canvas
      this.pictures.set(key, picture)
    }
    return picture
  }

  private drawPlate(ctx: Ctx, sign: number, x: number, y: number, held: boolean): void {
    ctx.drawImage(this.platePicture(sign % PAIR_SIGNS.length, held), x, y)
  }

  private platePicture(sign: number, held: boolean): HTMLCanvasElement {
    return this.picture(`plate ${sign} ${held}`, PLATE, PLATE, (c) => paintPlate(c, sign, held))
  }

  /** The striped foot of a shutter. */
  private shutterFoot(w: number): HTMLCanvasElement {
    return this.picture('shutter foot', w, 5, (c) => {
      for (let i = 0; i < w; i++) for (let j = 0; j < 5; j++) rect(c, Math.floor((i + j) / 3) % 2 === 0 ? T.hazard : T.hazardDark, i, j, 1, 1)
    })
  }

  private drawJambs(ctx: Ctx, x: number, y: number, w: number, h: number): void {
    for (const side of [x, x + w - JAMB]) {
      rect(ctx, OUTLINE, side, y, JAMB, h)
      rect(ctx, T.bodyDeep, side + 1, y, JAMB - 2, h)
    }
  }

  // -------------------------------------------------------------------------------------------------
  // Plates that hang still
  // -------------------------------------------------------------------------------------------------

  /** A plate or a block on its cable, in the works' own steel: what one can stand on has the floor's bright line. */
  drawCargo(ctx: Ctx, cargo: Cargo, alpha: number, camY: number): void {
    const x = Math.round(cargo.prevX + (cargo.x - cargo.prevX) * alpha)
    const y = Math.round(cargo.prevY + (cargo.y - cargo.prevY) * alpha)
    const w = Math.round(cargo.w)
    const h = heightOf(cargo)
    if (y > camY) {
      for (const cx of w > 20 ? [x + 3, x + w - 5] : [x + Math.floor(w / 2) - 1]) {
        rect(ctx, P.pipeDark, cx, camY, 2, y - camY)
        rect(ctx, P.pipeLit, cx, camY, 1, y - camY)
      }
    }
    ctx.drawImage(this.blockPicture(w, h), x, y)
  }

  private blockPicture(w: number, h: number): HTMLCanvasElement {
    return this.picture(`block ${w} ${h}`, w, h, (c) => paintBlock(c, w, h))
  }
}

/** A plate, when it is no thicker than one, or a block with a striped foot, its corner at (0, 0). */
function paintBlock(ctx: Ctx, w: number, h: number): void {
  rect(ctx, OUTLINE, 0, 0, w, h)
  rect(ctx, T.lip, 0, 0, w, 1)
  rect(ctx, T.wet, 1, 1, w - 2, 1)
  if (h <= PLATE_H) {
    rect(ctx, T.grate, 1, 2, w - 2, 3)
    for (let i = 3; i < w - 2; i += 4) rect(ctx, T.hole, i, 3, 2, 1)
    return
  }
  rect(ctx, T.trimLit, 1, 2, w - 2, h - 3)
  rect(ctx, T.trimDark, 2, 3, w - 3, h - 4)
  rect(ctx, T.body, 2, 3, w - 4, h - 5)
  if (w >= 12) for (const [rx, ry] of [[4, 5], [w - 5, 5], [4, h - 5], [w - 5, h - 5]]) rect(ctx, T.trimLit, rx, ry, 1, 1)
  for (let i = 0; i < w - 2; i++) for (let j = 0; j < 4; j++) rect(ctx, Math.floor((i + j) / 4) % 2 === 0 ? T.hazard : T.hazardDark, 1 + i, h - 5 + j, 1, 1)
}

/** How thick a hanging plate is drawn. */
const PLATE_H = 6
const heightOf = (cargo: Cargo): number => (cargo.spec.look === 'pallet' ? PLATE_H : Math.round(cargo.h))
/** The width of a door's jamb. */
const JAMB = 4
/** How far a shutter has lifted when its door opens. */
const SHUTTER_LIFT = 6
const SAW_TEETH = 8
/** Pictures from one tooth's place to the next one's. */
const SAW_STEPS = 6
/** Pictures of its sway while it dozes; it holds still otherwise. */
const EEL_FRAMES = 4
/** The charged water repeats over this many tiles. */
const CHARGE_TILES = 4
const POST_W = 6

/** The posts at both ends of an eel's stretch, from under the surface to the bed. */
function postsOf(eel: Eel): readonly { readonly x: number; readonly y: number; readonly h: number }[] {
  const xs = eel.cells.map((c) => c.x)
  return [Math.min(...xs), Math.max(...xs)].map((x, i) => {
    const ys = eel.cells.filter((c) => c.x === x).map((c) => c.y)
    const top = Math.min(...ys) + 3
    return { x: i === 0 ? x : x + TILE - POST_W, y: top, h: Math.max(...ys) + TILE - top }
  })
}

/** True for a switch that only starts a timed door: nobody but Pip can press it. */
function starts(state: WorldState, sw: EchoSwitch): boolean {
  const pairs = (door: Pick<Door, 'x' | 'w'>): boolean => switchOf(state.switches, door) === sw
  return !state.switches.doors.some(pairs) && (state.timedDoors ?? []).some((door) => door.switched === true && pairs(door))
}

/** The number of the sign a door shares with its switch: the simulation's own pairing. */
function signOf(state: WorldState, door: Pick<Door, 'x' | 'w'>): number {
  const sw = switchOf(state.switches, door)
  return sw === null ? 0 : state.switches.switches.indexOf(sw)
}

/**
 * The Spark-Eel, `EEL_W` by `EEL_H`: a fat noodle with a big head. Calm it dozes with half-shut eyes; before the shock
 * it holds its breath, cheeks blown up and eyes wide; in the shock it is a stiff zigzag with its eyes pressed shut and
 * its teeth together. Its three shapes differ as much as their colours do.
 */
function paintEel(ctx: Ctx, phase: EelPhase, dir: 1 | -1, sway: number): void {
  const headR = phase === 'announcement' ? 8 : 6
  const headX = 30
  const midY = EEL_H / 2
  const back = (x: number): number => {
    const u = (headX - x) / 26
    if (phase === 'shock') return midY + (Math.abs((((x / 7) % 2) + 2) % 2 - 1) - 0.5) * 9 * Math.min(1, u * 3)
    return midY + Math.sin(x * 0.42 + (sway / EEL_FRAMES) * Math.PI * 2) * 3 * Math.min(1, u * 2.4)
  }
  const thick = (x: number): number => 1.2 + 2.6 * Math.min(1, (x - 3) / 12)
  const inside = (x: number, y: number, grow: number): boolean => {
    if (Math.hypot((x - headX) * (phase === 'announcement' ? 0.92 : 1), y - midY) <= headR + grow) return true
    for (let i = 3; i <= headX; i += 0.5) if (Math.hypot(x - i, y - back(i)) <= thick(i) + grow) return true
    return false
  }
  const dot = (ink: string, x: number, y: number, w = 1, h = 1): void => rect(ctx, ink, dir > 0 ? x : EEL_W - x - w, y, w, h)
  for (let y = 0; y < EEL_H; y++) {
    for (let x = 0; x < EEL_W; x++) {
      if (!inside(x, y, 1)) continue
      if (!inside(x, y, 0)) {
        dot(phase === 'shock' ? '#FFFFFF' : OUTLINE, x, y)
        continue
      }
      const head = Math.hypot(x - headX, y - midY) <= headR
      const under = y > (head ? midY + 2 : back(x) + 0.8)
      const stripe = !head && Math.floor(x / 4) % 2 === 0
      dot(phase === 'shock' ? (stripe ? T.hole : P.eel) : under ? P.eelBelly : stripe ? P.eelDark : P.eel, x, y)
    }
  }
  if (phase === 'shock') for (let y = 1; y < EEL_H - 1; y++) for (let x = 0; x < EEL_W; x++) if (Math.hypot(x - headX, y - midY) <= headR) dot(P.eel, x, y)
  // The face, two eyes side by side: they are what one looks at.
  for (const ex of [headX - 5, headX + 1]) {
    if (phase === 'calm') {
      // Shut, and quite content.
      for (const [k, dy] of [[0, -2], [1, -1], [2, -1], [3, -2]]) dot(T.hole, ex + k, midY + dy)
    } else if (phase === 'announcement') {
      dot(OUTLINE, ex, midY - 6, 4, 6)
      dot(OUTLINE, ex - 1, midY - 5, 6, 4)
      dot('#FFFFFF', ex, midY - 5, 4, 4)
      dot(T.hole, ex + 1, midY - 4, 2, 2)
    } else {
      // Pressed shut: > <
      for (const [k, dy] of [[0, -4], [1, -3], [2, -2], [1, -1], [0, 0]]) dot(T.hole, ex + (ex < headX ? k : 3 - k), midY + dy, 1, 1)
    }
  }
  if (phase === 'calm') {
    for (const [k, dy] of [[0, 2], [1, 3], [2, 3], [3, 2]]) dot(T.hole, headX - 2 + k, midY + dy)
  }
  else if (phase === 'announcement') {
    // Cheeks full of air, and a very small mouth.
    dot(P.lamp, headX - 6, midY + 2, 3, 2)
    dot(P.lamp, headX + 4, midY + 2, 3, 2)
    dot(T.hole, headX, midY + 4, 2, 2)
  } else {
    dot(T.hole, headX - 4, midY + 1, 9, 4)
    dot('#FFFFFF', headX - 3, midY + 2, 7, 2)
    for (let i = -2; i <= 3; i += 2) dot(T.hole, headX + i, midY + 2, 1, 2)
  }
}
