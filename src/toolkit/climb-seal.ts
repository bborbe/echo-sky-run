/**
 * A static proof that a target cannot be reached without an Echo, when the barrier is HEIGHT rather
 * than a door.
 *
 * `proveDoorSealed` answers one geometry: a target walled off behind an Echo door. This answers the
 * other one: a target above a climb the engine cannot make without the Echo's mid-air platform.
 *
 * ## The invariant
 *
 * Without an Echo, Pip can only move between places he can STAND — "footholds": a solid or one-way
 * tile with open space above. Every hop starts on one foothold and ends on another, and the engine
 * bounds both dimensions of that hop:
 *
 *   - the RISE it can gain is bounded by the strongest jump the engine can produce. That is measured
 *     here, not copied: `measureHop` drives `stepPlayer` on a flat map and records the peak, so a
 *     retuned jump moves the bound with it instead of silently outrunning a hard-coded number.
 *   - the HORIZONTAL distance it covers depends on the rise it must make: a jump that climbs more
 *     carries less far. `reachAt` reads that curve from the same measurement rather than assuming
 *     one flat reach, which is what keeps a tall step from being treated as a wide one.
 *
 * The set of footholds reachable from the spawn without an Echo is therefore the closure of one
 * relation: `A → B` when B is higher than A by at most the measured rise AND within the measured
 * horizontal reach for that rise, or when B is at or below A (a drop is always available).
 *
 * ## Why the closure is an OVER-approximation
 *
 * The relation ignores everything that makes a real hop harder: ceilings, walls, trajectory
 * clearance, the runway needed to reach sprint speed (it assumes full sprint at every takeoff), and
 * the exact landing point (it treats the whole foothold tile as reachable). It admits more hops than
 * the engine does, never fewer. That is the direction soundness needs: if a target is outside the
 * closure, no Echo-free input sequence reaches it.
 *
 * ## When it refuses
 *
 * A prop (windmill, piston) or a mount (Nimbus) is a lift this closure does not model. If the closure
 * reaches a foothold inside one of those devices' influence, the device might carry Pip past the
 * barrier, so the proof cannot rule the target out — it returns null and the search's `inconclusive`
 * stands. It also returns null whenever the target is inside the closure, and when the map has no
 * spawn. A checkpoint claims when Pip passes its column at any height, so a death can put him back
 * at a flag he never stood on (a lift): every flag whose claim band is within reach of the closure
 * is added as a respawn start (repeated until no new flag comes into reach), and the proof has to
 * hold from there too; when a flag's landing foothold cannot be found, the proof refuses. It never
 * proves `reachable`; that stays the search's job.
 */

import { STOMP_BOUNCE } from '../game/enemies.ts'
import { COYOTE_F, METER_MAX, PLAYER_H, SPRINT_MAX, SUPER_H, TILE } from '../physics/constants.ts'
import { createPlayer, stepPlayer } from '../physics/player.ts'
import {
  findCheckpoints,
  findPistonSpawns,
  findTile,
  findTiles,
  findWindmillSpawns,
  GOAL,
  isOneWay,
  isSolid,
  NIMBUS,
  parseLevel,
  SPAWN,
  tileAt,
  type TileMap,
} from '../physics/tilemap.ts'
import type { ReachTarget } from './reachability.ts'

/** A wide, flat floor for measuring one hop: one empty row above one solid row. */
const FLAT_COLS = 400
/** The frames a measured hop may take before the measurement gives up. */
const MEASURE_FRAMES = 600

/**
 * How far around a prop or mount a reachable foothold makes the proof refuse, in tiles. The windmill
 * reaches four tiles and a piston extends three; twelve leaves room for the boarding hop on top of
 * that, so the refusal is never the thing that makes the proof wrong.
 */
const DEVICE_INFLUENCE_TILES = 12

/** One frame of a measured hop: how far it has risen, and how far it has travelled sideways. */
interface HopSample {
  readonly rise: number
  readonly dx: number
}

interface Hop {
  /** The peak rise this hop reaches, in px. */
  readonly maxRisePx: number
  readonly samples: readonly HopSample[]
}

/** Drive one hop through the real `stepPlayer` and record its whole arc. */
function measureHop(vx: number, vy: number, holdJump: boolean): Hop {
  const map = parseLevel(['.'.repeat(FLAT_COLS), '#'.repeat(FLAT_COLS)])
  const player = createPlayer(TILE, TILE - PLAYER_H)
  player.vx = vx
  player.meter = METER_MAX
  player.vy = vy
  player.grounded = vy === 0
  const startX = player.x
  const startY = player.y

  let maxRisePx = 0
  const samples: HopSample[] = []
  for (let frame = 0; frame < MEASURE_FRAMES; frame++) {
    stepPlayer(player, { left: false, right: true, jump: holdJump, jumpPressed: frame === 0, sprint: true }, map)
    const rise = startY - player.y
    if (rise > maxRisePx) maxRisePx = rise
    samples.push({ rise, dx: player.x - startX })
    if (frame > 0 && player.grounded) break
  }
  return { maxRisePx, samples }
}

interface Bounds {
  /** The strongest Echo-free rise the engine can produce, in px. */
  readonly maxRisePx: number
  /** Every hop measured: the sprint jump, and a stomp bounce (weaker, kept for completeness). */
  readonly hops: readonly Hop[]
}

let cachedBounds: Bounds | null = null

function bounds(): Bounds {
  if (cachedBounds === null) {
    const hops = [measureHop(SPRINT_MAX, 0, true), measureHop(SPRINT_MAX, -STOMP_BOUNCE, false)]
    const maxRisePx = Math.max(...hops.map((hop) => hop.maxRisePx))
    cachedBounds = { maxRisePx, hops }
  }
  return cachedBounds
}

/** The farthest sideways a hop carries while still at least `risePx` up; -1 when it cannot get there. */
function reachAt(hopList: readonly Hop[], risePx: number): number {
  let best = -1
  for (const hop of hopList) {
    for (const sample of hop.samples) if (sample.rise >= risePx - 1e-9) best = Math.max(best, sample.dx)
  }
  return best
}

/** The farthest sideways any measured hop carries, at any rise. */
function maxReach(hopList: readonly Hop[]): number {
  let best = 0
  for (const hop of hopList) for (const sample of hop.samples) best = Math.max(best, sample.dx)
  return best
}

interface Foothold {
  readonly col: number
  readonly row: number
}

/** Every cell Pip could stand on: a solid or one-way tile with open space above it. */
function footholds(map: TileMap): Foothold[] {
  const out: Foothold[] = []
  for (let row = 0; row < map.rows; row++) {
    for (let col = 0; col < map.cols; col++) {
      const ch = tileAt(map, col, row)
      if (!isSolid(ch) && !isOneWay(ch)) continue
      if (isSolid(tileAt(map, col, row - 1))) continue
      out.push({ col, row })
    }
  }
  return out
}

/**
 * The footholds reachable from the spawn without an Echo.
 *
 * `coyotePx` widens the horizontal reach by the frames of coyote time at sprint speed: the engine lets
 * Pip jump a few frames after leaving a ledge, which shifts the arc sideways without raising it.
 */
function closure(map: TileMap, start: Foothold, hopList: readonly Hop[], coyotePx: number): Map<string, Foothold> {
  const all = footholds(map)
  const reached = new Map<string, Foothold>()
  const queue: Foothold[] = []
  const push = (f: Foothold): void => {
    const key = `${f.col},${f.row}`
    if (reached.has(key)) return
    reached.set(key, f)
    queue.push(f)
  }
  push(start)

  while (queue.length > 0) {
    const from = queue.pop() as Foothold
    for (const to of all) {
      const key = `${to.col},${to.row}`
      if (reached.has(key)) continue
      const rise = from.row - to.row
      if (rise <= 0) {
        // A drop: always available, and sideways drift while falling only helps.
        push(to)
        continue
      }
      const reach = reachAt(hopList, rise * TILE)
      if (reach < 0) continue
      if (Math.abs(from.col - to.col) * TILE <= reach + coyotePx) push(to)
    }
  }
  return reached
}

/** True when any reachable foothold sits inside a prop's or mount's influence. */
function deviceInReach(map: TileMap, reached: Map<string, Foothold>): boolean {
  const devices = [
    ...findWindmillSpawns(map).map((p) => ({ x: p.x, y: p.y })),
    ...findPistonSpawns(map).map((p) => ({ x: p.x, y: p.y })),
    ...findTiles(map, NIMBUS).map((p) => ({ x: p.x, y: p.y })),
  ]
  for (const device of devices) {
    const col = Math.floor(device.x / TILE)
    const row = Math.floor(device.y / TILE)
    for (const f of reached.values()) {
      if (Math.abs(f.col - col) <= DEVICE_INFLUENCE_TILES && Math.abs(f.row - row) <= DEVICE_INFLUENCE_TILES) {
        return true
      }
    }
  }
  return false
}

interface Box {
  readonly x: number
  readonly y: number
  readonly w: number
  readonly h: number
}

function targetBox(map: TileMap, target: ReachTarget): Box | null {
  if (target.kind === 'goal') {
    const goal = findTile(map, GOAL)
    return goal === null ? null : { x: goal.x, y: goal.y, w: TILE, h: TILE }
  }
  return { x: target.x, y: target.y, w: target.w, h: target.h }
}

/**
 * Could a player standing on `f` touch `box`, either directly or with one Echo-free hop?
 *
 * Deliberately generous: the vertical window is the full measured rise above his head, and the
 * horizontal window is the full measured reach either side. Generosity here only makes the proof
 * refuse more often; it can never make it prove a reachable target unreachable.
 */
function touches(f: Foothold, box: Box, maxRisePx: number, reachPx: number): boolean {
  const fx = f.col * TILE
  const fy = f.row * TILE
  const tallest = Math.max(PLAYER_H, SUPER_H)
  if (fx + PLAYER_H < box.x - reachPx) return false
  if (fx > box.x + box.w + reachPx) return false
  // The box's underside must not be higher than his head plus one hop.
  if (box.y + box.h < fy - tallest - maxRisePx) return false
  // Nor may the box sit so far below the foothold that he could never drop into it.
  if (box.y > fy + maxRisePx) return false
  return true
}

export interface ClimbSealProof {
  /** The highest row (smallest number) the Echo-free climb reaches. */
  readonly barrierRow: number
  /** The strongest Echo-free hop measured, in px. */
  readonly maxRisePx: number
  /** How many footholds the climb reached. */
  readonly footholdsReached: number
  readonly reason: string
}

/**
 * Prove that `target` cannot be reached without the Echo, or return null when the proof does not
 * apply. It only ever proves `unreachable`; it never claims `reachable`.
 */
export function proveClimbSealed(map: TileMap, target: ReachTarget): ClimbSealProof | null {
  const spawn = findTile(map, SPAWN)
  if (spawn === null) return null
  const start: Foothold = { col: Math.floor(spawn.x / TILE), row: Math.floor(spawn.y / TILE) + 1 }

  const { maxRisePx, hops } = bounds()
  const coyotePx = COYOTE_F * SPRINT_MAX
  const reachPx = maxReach(hops) + coyotePx
  const reached = closure(map, start, hops, coyotePx)

  // A checkpoint claims when Pip passes its column (at any height for a plain flag; within its
  // height band for an at-height flag), so a death can respawn him at a flag he only passed (a
  // lift). A flag is a lift risk only when it can be claimed without an Echo: its claim band must
  // be within reach of the Echo-free closure. Add such flags' landing footholds one at a time until
  // no new flag comes into reach, because a lift to one flag can bring another into reach.
  const all = footholds(map)
  const flags = findCheckpoints(map).map((c) => {
    const col = Math.floor(c.x / TILE)
    const flagRow = Math.floor(c.y / TILE)
    const r0 = c.atHeight ? Math.floor(c.ceiling / TILE) : 0
    const r1 = c.atHeight ? flagRow : map.rows - 1
    const band = { x: col * TILE, y: r0 * TILE, w: TILE, h: (r1 - r0 + 1) * TILE }
    let landing: Foothold | null = null
    for (const f of all) {
      if (f.col !== col || f.row <= flagRow) continue
      if (landing === null || f.row < landing.row) landing = f
    }
    return { band, landing }
  })
  const added = new Set<number>()
  let liftedExtra = false
  for (;;) {
    let grew = false
    for (let i = 0; i < flags.length; i++) {
      if (added.has(i)) continue
      const flag = flags[i]
      // A flag with no foothold below it lands wherever it falls: refuse to prove.
      if (flag.landing === null) return null
      let claimable = false
      for (const f of reached.values()) {
        if (touches(f, flag.band, maxRisePx, reachPx)) {
          claimable = true
          break
        }
      }
      if (!claimable) continue
      added.add(i)
      grew = true
      for (const [key, f] of closure(map, flag.landing, hops, coyotePx)) {
        if (!reached.has(key)) {
          reached.set(key, f)
          liftedExtra = true
        }
      }
    }
    if (!grew) break
  }
  if (deviceInReach(map, reached)) return null

  const box = targetBox(map, target)
  if (box === null) return null

  for (const f of reached.values()) {
    if (touches(f, box, maxRisePx, reachPx)) return null
  }

  let barrierRow = map.rows
  for (const f of reached.values()) if (f.row < barrierRow) barrierRow = f.row

  const targetRow = Math.floor(box.y / TILE)
  return {
    barrierRow,
    maxRisePx,
    footholdsReached: reached.size,
    reason:
      `static proof: without an Echo the climb from the spawn${liftedExtra ? ' and every checkpoint a death could lift Pip to' : ''} closes at row ${barrierRow}, and the target ` +
      `at row ${targetRow} is above it — the strongest Echo-free hop gains ${maxRisePx.toFixed(1)} px ` +
      `(measured through stepPlayer), and no chain of such hops from the ${reached.size} reachable ` +
      'footholds spans the gap',
  }
}
