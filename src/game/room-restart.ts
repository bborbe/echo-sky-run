// World 5's limited-room restart: a room whose Echo supply is spent and whose Echoes are all gone
// restarts at once with every Echo back, when Pip can no longer finish the room without an Echo.
// With Echoes still in the supply it restarts only a Pip standing on a floor deeper than all of
// them, used as steps, can climb (`canClimbOut`).
//
// "Can no longer finish" is decided by an Echo-free reachability, computed once at level load: the
// footholds from which the room's exit (its next checkpoint, or the goal) is reachable by walking
// and jumping alone. The jump envelope is the measured sprint jump (`src/physics/jump-envelope.ts`),
// not a copy of the tuning constants, so a physics retune moves it too. The gap a jump clears is
// measured cell-left to cell-left through `stepPlayer`, body overhang and the best coyote jump
// included, and by height: a jump is only counted when the landing floor is at or below its apex.
//
// The model over-approximates what the player can do — it uses the sprint envelope whatever the
// P-meter holds, and only the declared dynamic barriers (a shut switch-started door, a moving wall
// too tall to clear) and the tile grid's solid cells stop a jump — so it never calls a finishable
// spot dead in `test-fair-warp`, the only room with an Echo limit. Elsewhere it still can: it does
// not know water, piston lifts, one-way ladders, nets, or a floor that runs on under a checkpoint on a
// ledge, and then restarts too early. Teach it those before another room or a level declares
// `echoLimit`; `sim-rules.test.ts` keeps the catalogue free of it until then.
//
// A cyclic timed door is passable: it opens on its own. A moving wall's track is a
// barrier only when the wall is taller than the jump's apex; a player on the wall's exit side of it
// can still finish, and the runtime check says so.
//
// Pure and DOM-free.

import { PLAYER_W, SPRINT_MAX, TILE } from '../physics/constants.ts'
import { jumpDxMax, jumpEnvelope } from '../physics/jump-envelope.ts'
import { isSolid, tileAt, type TileMap } from '../physics/tilemap.ts'
import { timedDoorOpen, type TimedDoor } from './timed-door.ts'
import type { MovingWall } from './walls.ts'

/** Gravity while a held jump rises and while falling, from the physics tuning (`constants.ts`). */
const G_RISE = 0.1875
const G_FALL = 0.375

export interface RoomExit {
  /** The exit's column x: the checkpoint's tile x, or the goal's tile x. */
  readonly x: number
  /** The exit tile's top y: the checkpoint's or goal's tile y. */
  readonly y: number
  readonly kind: 'checkpoint' | 'goal'
}

export interface RoomRegions {
  readonly cols: number
  readonly rows: number
  readonly exits: readonly RoomExit[]
  /** Per exit: finishable footholds as a `cols * rows` bitmap (1 = the exit is reachable from there). */
  readonly bitmaps: readonly Uint8Array[]
  /** Per exit: the same footholds as a flat list, for the mid-air landing scan. */
  readonly footholds: readonly { readonly col: number; readonly row: number }[][]
  /** Barrier boxes the reachability treats as impassable: shut switch-started doors, tall wall tracks. */
  readonly barriers: readonly { readonly x: number; readonly y: number; readonly w: number; readonly h: number }[]
  /** `climbs[n - 1][exit]`: the lowest floor (largest y) Pip can still get out from with `n` Echoes. */
  readonly climbs: readonly (readonly number[])[]
}

/**
 * The lowest floor from which height alone still leads to `exitTop`, when one jump gains at most
 * `rise` px. Deliberately generous: any horizontal distance, any wall or door in between, since an
 * Echo and a warp may get past them. So a floor below the answer is lost for certain.
 */
function lowestFloor(tops: readonly number[], exitTop: number, rise: number): number {
  let lowest = exitTop
  // `tops` is sorted highest floor first, so each one only has to be within a jump of those above.
  for (const top of tops) if (top - lowest <= rise) lowest = Math.max(lowest, top)
  return lowest
}

interface Box {
  readonly x: number
  readonly y: number
  readonly w: number
  readonly h: number
}

/** A cell the player can stand in: a solid top with one open cell above for his body. */
function isFoothold(map: TileMap, col: number, row: number): boolean {
  if (col < 0 || col >= map.cols || row < 1 || row >= map.rows) return false
  return isSolid(tileAt(map, col, row)) && !isSolid(tileAt(map, col, row - 1))
}

function overlaps(a: Box, b: Box): boolean {
  return a.x + a.w > b.x && a.x < b.x + b.w && a.y + a.h > b.y && a.y < b.y + b.h
}

/** The standing box of a foothold: 12 wide centred in the cell, 14 tall with its feet on the top. */
function standingBox(col: number, row: number): Box {
  return { x: col * TILE + (TILE - PLAYER_W) / 2, y: row * TILE - 14, w: PLAYER_W, h: 14 }
}

/** True when a column has a free body-height gap for the feet at some height in [feetLow, feetHigh]. */
function columnPassable(col: number, feetLow: number, feetHigh: number, map: TileMap, barriers: readonly Box[]): boolean {
  const x0 = col * TILE + (TILE - PLAYER_W) / 2
  for (let feet = Math.ceil(feetLow); feet <= feetHigh; feet += 1) {
    const body = { x: x0, y: feet - 14, w: PLAYER_W, h: 14 }
    let blocked = false
    for (let row = Math.floor(body.y / TILE); row <= Math.floor((feet - 1) / TILE) && !blocked; row++) {
      if (isSolid(tileAt(map, col, row))) blocked = true
    }
    if (!blocked) for (const b of barriers) if (overlaps(body, b)) blocked = true
    if (!blocked) return true
  }
  return false
}

/** True when a jump or fall from (c0, r0) to (c1, r1) crosses no solid cell or barrier. */
function pathClear(
  c0: number,
  r0: number,
  c1: number,
  r1: number,
  map: TileMap,
  barriers: readonly Box[],
  apex: number,
): boolean {
  const top0 = r0 * TILE
  const top1 = r1 * TILE
  // A jump up or across sweeps the feet from the take-off top up to its apex; a fall sweeps them
  // from the take-off top down to the landing top.
  const gain = top0 - top1
  const feetLow = gain >= 0 ? top0 - apex : top0
  const feetHigh = gain >= 0 ? top0 : top1
  const first = Math.min(c0, c1)
  const last = Math.max(c0, c1)
  // Every column crossed (the end columns too, since the body leans into them) must have room for the
  // body somewhere in the reachable height band; the destination is a foothold, so it passes there.
  for (let col = first; col <= last; col++) {
    if (!columnPassable(col, feetLow, feetHigh, map, barriers)) return false
  }
  return true
}

/**
 * Build the per-exit Echo-free finishable regions for a level. Called once at load, only for a level
 * that opts into the Echo limit. `exits` is the checkpoints in level order followed by the goal.
 */
export function createRoomRegions(
  map: TileMap,
  timedDoors: readonly TimedDoor[],
  walls: readonly MovingWall[],
  exits: readonly RoomExit[],
  echoLimit = 0,
): RoomRegions {
  const env = jumpEnvelope()
  const apex = env.apexPx
  const barriers: Box[] = []
  for (const d of timedDoors) if (d.switched === true) barriers.push({ x: d.x, y: d.y, w: d.w, h: d.h })
  for (const w of walls) {
    if (w.h > apex) barriers.push({ x: w.minX, y: w.y, w: w.maxX + w.w - w.minX, h: w.h })
  }
  const cols = map.cols
  const rows = map.rows
  const footholdsAll: { col: number; row: number }[] = []
  for (let col = 0; col < cols; col++) {
    for (let row = 1; row < rows; row++) {
      if (!isFoothold(map, col, row)) continue
      const box = standingBox(col, row)
      if (barriers.some((b) => overlaps(box, b))) continue
      footholdsAll.push({ col, row })
    }
  }
  // Floors by height for the with-Echoes rule, shut doors and wall tracks included.
  const tops: number[] = []
  for (let col = 0; col < cols; col++) {
    for (let row = 1; row < rows; row++) if (isFoothold(map, col, row)) tops.push(row * TILE)
  }
  tops.sort((a, b) => a - b)
  const exitTops: number[] = []
  const bitmaps: Uint8Array[] = []
  const lists: { col: number; row: number }[][] = []
  for (const exit of exits) {
    const bitmap = new Uint8Array(cols * rows)
    const list: { col: number; row: number }[] = []
    // Targets: footholds from which the exit's floor at the exit column can be reached — the exit
    // stands on the first solid tile below its own cell, and a foothold on its left reaches it by a
    // jump of the measured width for that height difference (or by standing on it).
    const exitCol = Math.floor(exit.x / TILE)
    let exitFloorRow = Math.floor(exit.y / TILE) + 1
    for (let r = exitFloorRow; r < rows; r++) {
      if (isSolid(tileAt(map, exitCol, r))) {
        exitFloorRow = r
        break
      }
    }
    const exitTop = exitFloorRow * TILE
    exitTops.push(exitTop)
    const queue: { col: number; row: number }[] = []
    for (const f of footholdsAll) {
      if (f.col > exitCol) continue
      const dx = (exitCol - f.col) * TILE
      if (dx <= jumpDxMax(f.row * TILE - exitTop)) {
        bitmap[f.row * cols + f.col] = 1
        queue.push(f)
      }
    }
    for (let head = 0; head < queue.length; head++) {
      const cur = queue[head]
      list.push(cur)
      const curTop = cur.row * TILE
      for (const pre of footholdsAll) {
        if (bitmap[pre.row * cols + pre.col] === 1) continue
        const dx = Math.abs(pre.col - cur.col) * TILE
        const preTop = pre.row * TILE
        const gain = preTop - curTop // > 0: the destination is higher (a jump up)
        let ok = false
        if (dx === 0 && pre.row === cur.row) {
          ok = true
        } else if (dx <= TILE && pre.row === cur.row) {
          // Walk one column along the same surface.
          ok = true
        } else if (dx <= jumpDxMax(gain)) {
          // A held sprint jump across, up or down; the measured width includes the body overhang
          // and the coyote frames, and is -1 when the destination is above the jump's apex.
          ok = true
        }
        if (!ok) continue
        if (!pathClear(pre.col, pre.row, cur.col, cur.row, map, barriers, apex)) continue
        bitmap[cur.row * cols + cur.col] = 1
        bitmap[pre.row * cols + pre.col] = 1
        queue.push(pre)
      }
    }
    bitmaps.push(bitmap)
    lists.push(list)
  }
  // Each Echo adds at most one jump's height: it is left no higher than the apex, and jumped from.
  const climbs: number[][] = []
  for (let n = 1; n <= echoLimit; n++) climbs.push(exitTops.map((top) => lowestFloor(tops, top, (n + 1) * apex)))
  return { cols, rows, exits, bitmaps, footholds: lists, barriers, climbs }
}

/**
 * True when Pip, standing on a floor with `echoes` still in the supply and none alive, can still get
 * out by height: false only where even every Echo left, used as a step, falls short.
 */
export function canClimbOut(regions: RoomRegions, sim: RestartView, exitIndex: number, echoes: number): boolean {
  const table = regions.climbs[Math.min(echoes, regions.climbs.length) - 1]
  return table === undefined || sim.player.y + sim.player.h <= table[exitIndex] + 0.5
}

/** What the restart check reads off the live simulation. */
export interface RestartView {
  readonly map: TileMap
  readonly player: {
    readonly x: number
    readonly y: number
    readonly vx: number
    readonly vy: number
    readonly h: number
    readonly grounded: boolean
  }
  readonly timedDoors: readonly TimedDoor[]
  readonly walls: readonly MovingWall[]
  readonly frames: number
  readonly respawn: { readonly x: number; readonly y: number }
}

/** The exit of Pip's current room: the next checkpoint past his respawn point, or the goal. */
export function exitIndexFor(regions: RoomRegions, sim: RestartView): number {
  for (let i = 0; i < regions.exits.length; i++) {
    const exit = regions.exits[i]
    if (exit.kind === 'checkpoint' && exit.x > sim.respawn.x) return i
  }
  return regions.exits.length - 1
}

/**
 * Frames to carry Pip's leading edge to `targetX` from his current speed `vx`, holding right and
 * sprinting (the most optimistic case: ACCEL 0.09375 up to SPRINT_MAX 3.0, never slower than his
 * current rightward speed). A conservative upper bound: the check never calls a finish impossible
 * because it assumed Pip slower than he can be.
 */
function framesToReach(x: number, vx: number, targetX: number): number {
  let d = targetX - (x + PLAYER_W)
  if (d <= 0) return 0
  let v = Math.max(0, vx)
  let t = 0
  while (d > 0 && t < 240) {
    v = Math.min(v + 0.09375, SPRINT_MAX)
    d -= v
    t += 1
  }
  return t
}

/**
 * True when Pip can still finish his room without an Echo: he stands (or will land) in the exit's
 * Echo-free region, or a dynamic element puts the exit within reach — a moving wall he is on the
 * exit side of, or a switch-started door that is open (or that he overlaps, which a shut door never
 * holds him against) and reachable before it shuts.
 */
export function canFinishWithoutEcho(regions: RoomRegions, sim: RestartView, exitIndex: number): boolean {
  const exit = regions.exits[exitIndex]
  const p = sim.player
  const feet = p.y + p.h
  const bitmap = regions.bitmaps[exitIndex]
  let onRegion = false
  if (p.grounded) {
    const row = Math.round(feet / TILE)
    const c0 = Math.floor(p.x / TILE)
    const c1 = Math.floor((p.x + PLAYER_W - 0.01) / TILE)
    for (let col = c0; col <= c1; col++) {
      if (col >= 0 && col < regions.cols && row >= 0 && row < regions.rows && bitmap[row * regions.cols + col] === 1) {
        onRegion = true
      }
    }
  }
  if (!onRegion) {
    // Mid-air — or standing on something that just vanished (an Echo on its last frame): where will
    // he land? Conservative: sprint speed, held jump rise, and the landing path must cross no barrier.
    const rising = p.vy < 0
    const rise = rising ? (p.vy * p.vy) / (2 * G_RISE) : 0
    const topFeet = feet - rise
    const tRise = rising ? -p.vy / G_RISE : 0
    const cx = p.x + PLAYER_W / 2
    for (const f of regions.footholds[exitIndex]) {
      const top = f.row * TILE
      if (top < topFeet - 1) continue
      const fallDist = Math.max(0, top - topFeet)
      const t = tRise + Math.sqrt((2 * fallDist) / G_FALL)
      const maxDx = SPRINT_MAX * t + PLAYER_W / 2 + 2
      const fx = f.col * TILE
      if (Math.abs(fx + TILE / 2 - cx) > maxDx) continue
      // The swept body box from the apex of the fall to the landing foothold.
      const sweep = {
        x: Math.min(p.x, fx),
        y: topFeet - 14,
        w: Math.max(p.x + PLAYER_W, fx + PLAYER_W) - Math.min(p.x, fx),
        h: top + 14 - (topFeet - 14),
      }
      let blocked = false
      for (const b of regions.barriers) if (overlaps(sweep, b)) blocked = true
      if (!blocked) return true
    }
  } else {
    return true
  }
  // A moving wall taller than the jump: inside its track, on its exit side (the wall pushes Pip
  // toward the exit), or on top of it (he can walk off toward the exit).
  for (const wall of sim.walls) {
    if (wall.h <= jumpEnvelope().apexPx) continue
    const wallRight = wall.maxX + wall.w
    if (exit.x < wallRight) continue
    if (p.x >= wall.x + wall.w - 0.5 && p.x < wallRight) return true
    if (feet <= wall.y + 0.5 && p.x + PLAYER_W > wall.x && p.x < wallRight) return true
  }
  // A switch-started door: overlapping Pip (a shut door never holds him), or open and reachable
  // before it shuts from the door's own side of the room — from his current speed, sprinting.
  for (const door of sim.timedDoors) {
    if (door.switched !== true) continue
    if (exit.x <= door.x) continue
    const body = { x: p.x, y: p.y, w: PLAYER_W, h: p.h }
    if (overlaps(body, door)) return true
    if (p.x >= door.x + door.w) continue
    const doorBottom = door.y + door.h
    if (feet > doorBottom + 1) continue
    if (!timedDoorOpen(door, sim.frames)) continue
    const fallFrames = p.grounded ? 0 : Math.sqrt((2 * Math.max(0, doorBottom - feet)) / G_FALL)
    if (sim.frames + fallFrames + framesToReach(p.x, p.vx, door.x) <= door.openUntil) return true
  }
  return false
}
