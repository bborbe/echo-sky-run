/**
 * A static proof that a target sealed behind an Echo door cannot be reached without an Echo.
 *
 * The search cannot answer this one: without an Echo the exact state space of a 300-tile level is still
 * far past any cap (measured: 1,500,000 states inside a 400-frame horizon, not exhausted), so the honest
 * search verdict is `inconclusive`. But the question has a geometric answer that needs no search:
 *
 *   - an Echo door is solid unless a switch is pressed (the engine's own rule in `stepSwitches`);
 *   - without an Echo, the only thing that can press a switch is Pip himself;
 *   - the door's open state is read from the frame BEFORE the player moves, so to walk through it he
 *     must have been within one frame's travel of the switch on the previous frame;
 *   - a single player box cannot be at the switch and at the door at once.
 *
 * So if the switch sits further from the door than one player box plus one frame of movement can span,
 * no input sequence can carry him through. This is a proof about the level's geometry and the engine's
 * constants — it does not simulate, and it re-implements no physics. It only ever proves `unreachable`;
 * when it cannot, it says nothing and the search's `inconclusive` stands.
 *
 * The reachability half of the proof (is the target even behind a door?) is a tile flood fill. The fill
 * treats one-way platforms as passable and closed doors as solid, so it OVER-approximates where Pip can
 * go. Over-approximating is the safe direction: if even the generous fill cannot leave the target's
 * chamber without a door, then Pip certainly cannot.
 */

import { createSim, type SimRules } from '../game/sim.ts'
import { MAX_FALL, PLAYER_H, PLAYER_W, SPRINT_MAX, TILE } from '../physics/constants.ts'
import { findCheckpoints, findTile, isSolid, SPAWN, tileAt, type TileMap } from '../physics/tilemap.ts'
import type { ReachTarget } from './reachability.ts'

/**
 * The distance a switch and a door must exceed, horizontally and vertically, to be provably unreachable.
 * Both bounds are read from the engine's own constants rather than copied: a hard-coded speed would
 * silently stop matching a retuned `SPRINT_MAX` and turn this proof into a false `unreachable`, which is
 * the one output this tool must never produce.
 */
const HORIZONTAL_GAP_LIMIT = PLAYER_W + SPRINT_MAX
const VERTICAL_GAP_LIMIT = PLAYER_H + MAX_FALL

export interface DoorSealProof {
  /** The closest switch to the door that seals the target, in pixels. */
  readonly switchDistancePx: number
  readonly door: { readonly x: number; readonly y: number; readonly w: number; readonly h: number }
  readonly reason: string
}

/** The gap between two boxes on one axis: 0 when they overlap. */
function axisGap(aMin: number, aMax: number, bMin: number, bMax: number): number {
  if (aMax < bMin) return bMin - aMax
  if (bMax < aMin) return aMin - bMax
  return 0
}

/** The grid cells a box covers. */
function cellsOf(box: { x: number; y: number; w: number; h: number }): { col: number; row: number }[] {
  const cells: { col: number; row: number }[] = []
  const c0 = Math.floor(box.x / TILE)
  const c1 = Math.floor((box.x + box.w - 1e-9) / TILE)
  const r0 = Math.floor(box.y / TILE)
  const r1 = Math.floor((box.y + box.h - 1e-9) / TILE)
  for (let row = r0; row <= r1; row++) for (let col = c0; col <= c1; col++) cells.push({ col, row })
  return cells
}

/**
 * Flood the free space from `start`, treating solids and closed doors as walls. Returns the set of cells
 * reached. The fill is 4-connected on the tile grid: an over-approximation of the player's movement. It takes
 * in one row over the map, because only a wall of `#` goes on up there (`tileAt`); anything else can be crossed.
 */
function flood(map: TileMap, start: { col: number; row: number }, blocked: Set<string>): Set<string> {
  const seen = new Set<string>()
  const stack = [start]
  while (stack.length > 0) {
    const cell = stack.pop() as { col: number; row: number }
    if (cell.col < 0 || cell.col >= map.cols || cell.row < -1 || cell.row >= map.rows) continue
    const key = `${cell.col},${cell.row}`
    if (seen.has(key) || blocked.has(key)) continue
    if (isSolid(tileAt(map, cell.col, cell.row))) continue
    seen.add(key)
    stack.push({ col: cell.col + 1, row: cell.row })
    stack.push({ col: cell.col - 1, row: cell.row })
    stack.push({ col: cell.col, row: cell.row + 1 })
    stack.push({ col: cell.col, row: cell.row - 1 })
  }
  return seen
}

/**
 * Prove that `target` cannot be reached without the Echo, or return null when the proof does not apply.
 *
 * The proof applies only when the target's chamber is closed off by doors Pip cannot open himself —
 * every switch is farther from each such door than one player box plus one frame of travel can span —
 * and no checkpoint inside the chamber can be claimed from a place a death can put Pip back in. A
 * door whose switch is close enough for Pip to span (he can walk through it) or that does not border
 * the chamber is treated as open. A checkpoint claims when Pip passes its column at any height, so a
 * death can put him back at a flag he never stood on (a lift); the reachable area is grown from every
 * flag that can be claimed from it, repeated until no new flag comes into reach, because one lift can
 * bring another flag into reach. If the grown area meets the chamber, the proof refuses.
 */
export function proveDoorSealed(map: TileMap, target: ReachTarget, rules: SimRules): DoorSealProof | null {
  const sim = createSim(map, undefined, rules)
  if (sim.switches.doors.length === 0 || sim.switches.switches.length === 0) return null

  // A door Pip cannot open himself: every switch is farther from it than one player box plus one
  // frame of travel can span. Every other door he can walk through, so it counts as open.
  const sealingDoors = sim.switches.doors.filter((door) =>
    sim.switches.switches.every((sw) => {
      const dx = axisGap(door.x, door.x + door.w, sw.x, sw.x + sw.w)
      const dy = axisGap(door.y, door.y + door.h, sw.y, sw.y + sw.h)
      return dx > HORIZONTAL_GAP_LIMIT || dy > VERTICAL_GAP_LIMIT
    }),
  )
  if (sealingDoors.length === 0) return null
  const sealingCells = new Set<string>()
  for (const door of sealingDoors) for (const cell of cellsOf(door)) sealingCells.add(`${cell.col},${cell.row}`)

  // A free cell inside the target, to start the fill from.
  const box =
    target.kind === 'goal'
      ? { x: sim.goal.x, y: sim.goal.y, w: TILE, h: TILE }
      : { x: target.x, y: target.y, w: target.w, h: target.h }
  const targetCells = cellsOf(box).filter(
    (cell) => !sealingCells.has(`${cell.col},${cell.row}`) && !isSolid(tileAt(map, cell.col, cell.row)),
  )
  if (targetCells.length === 0) return null

  const spawn = findTile(map, SPAWN)
  if (spawn === null) return null
  const spawnCell = { col: Math.floor(spawn.x / TILE), row: Math.floor(spawn.y / TILE) }

  // The target's chamber: every cell reachable from the target without passing a sealing door.
  const fromTarget = flood(map, targetCells[0], sealingCells)
  if (fromTarget.has(`${spawnCell.col},${spawnCell.row}`)) return null

  // Which sealing doors border the chamber? Those are the only ways in through a door.
  const bordering = sealingDoors.filter((door) =>
    cellsOf(door).some(
      (cell) =>
        fromTarget.has(`${cell.col},${cell.row}`) ||
        fromTarget.has(`${cell.col + 1},${cell.row}`) ||
        fromTarget.has(`${cell.col - 1},${cell.row}`) ||
        fromTarget.has(`${cell.col},${cell.row + 1}`) ||
        fromTarget.has(`${cell.col},${cell.row - 1}`),
    ),
  )
  if (bordering.length === 0) return null
  const borderingCells = new Set<string>()
  for (const door of bordering) for (const cell of cellsOf(door)) borderingCells.add(`${cell.col},${cell.row}`)

  // Where Pip can get without an Echo: the spawn's flood with only the bordering doors shut; every
  // other door (one he can open himself, or one that does not close off the target) is open.
  const reach = flood(map, spawnCell, borderingCells)
  if ([...reach].some((cell) => fromTarget.has(cell))) return null

  // Lifts: a death can put Pip back at any flag claimed from the reachable area, so grow the area
  // from every such flag until no new flag comes into reach.
  const flags = findCheckpoints(map).map((c) => {
    const col = Math.floor(c.x / TILE)
    const flagRow = Math.floor(c.y / TILE)
    const r0 = c.atHeight ? Math.floor(c.ceiling / TILE) : 0
    const r1 = c.atHeight ? flagRow : map.rows - 1
    const band: string[] = []
    for (let r = r0; r <= r1; r++) if (!isSolid(tileAt(map, col, r))) band.push(`${col},${r}`)
    return { col, row: flagRow, band }
  })
  const lifted = new Set<number>()
  for (;;) {
    let grew = false
    for (let i = 0; i < flags.length; i++) {
      if (lifted.has(i)) continue
      const flag = flags[i]
      if (!flag.band.some((cell) => reach.has(cell))) continue
      lifted.add(i)
      grew = true
      for (const cell of flood(map, { col: flag.col, row: flag.row }, borderingCells)) reach.add(cell)
    }
    if (!grew) break
  }
  // A lift to a flag inside the chamber (or anywhere its flood reaches the chamber) reaches the
  // target, so the proof refuses.
  if ([...reach].some((cell) => fromTarget.has(cell))) return null

  let closest = Number.POSITIVE_INFINITY
  for (const door of bordering) {
    for (const sw of sim.switches.switches) {
      const dx = axisGap(door.x, door.x + door.w, sw.x, sw.x + sw.w)
      const dy = axisGap(door.y, door.y + door.h, sw.y, sw.y + sw.h)
      const distance = Math.hypot(dx, dy)
      if (distance < closest) closest = distance
    }
  }
  if (!Number.isFinite(closest)) return null

  const door = bordering[0]
  return {
    switchDistancePx: Math.round(closest),
    door: { x: door.x, y: door.y, w: door.w, h: door.h },
    reason:
      `static proof: the target is sealed behind a door (${door.w}×${door.h} at ${door.x},${door.y}) whose nearest ` +
      `switch is ${Math.round(closest)} px away; a door opens only while pressed (a latched door opens ` +
      `only to a player already past it) and a single player box (${PLAYER_W}×${PLAYER_H}) plus one frame ` +
      `of travel cannot span both, so no Echo-free input reaches it`,
  }
}
