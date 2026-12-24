// The trap sweep of 3-1 Leave a Light: every place Pip can stand on the shipped map, Small and Super,
// with the beetles at five moments of their patrol and the wells' gates and lights in the states the
// game can leave them in. From each place one of the three ways out must be found (`world3-trap-sweep.ts`):
// the scripted player (`LeaveALightPlayer` taking over from anywhere), random keys, or a death and the
// scripted player from the flag he comes back to.
//
// A place is not a state the game leaves him alive in — inside a shut gate, a beetle, or light already on
// him — and is skipped, as 3-4's sweep skips a place inside an enemy or the wall.
import { NO_ASSISTS } from '../../game/assists.ts'
import { LIGHT_GRACE_PX, wellLastsF } from '../../game/glow-well.ts'
import { createSim, stepSim, type SimState } from '../../game/sim.ts'
import { PLAYER_W, SMALL_H, SUPER_H, TILE } from '../../physics/constants.ts'
import { parseLevel } from '../../physics/tilemap.ts'
import { CELLS, LEVEL_ROWS, WELLS } from '../level3-1.level.ts'
import { simRulesFor } from '../sim-rules.ts'
import { LeaveALightPlayer } from './leave-a-light-player.ts'
import { findEscape, reachableSpots, type Spot } from './world3-trap-sweep.ts'

const RULES = simRulesFor('3-1')
const STILL = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false }

/** One well's state: its treasure taken or not, and the frames since it was taken (the light's clock). */
export interface WellState {
  readonly collected: boolean
  readonly sinceF: number
}

export interface TrapState {
  readonly wells: readonly WellState[]
  readonly clock: number
}

/** The moments of the beetles' patrol the sweep starts at: the two long walkers turn every 576 f, the short one every 320 f. */
export const BEETLE_CLOCKS: readonly number[] = [0, 64, 128, 192, 256]

/** The light's clocks, in frames since its treasure was taken, ending with the frame the light is gone. */
function lightClocks(cell: number, lasts: number): readonly number[] {
  return cell === 1 ? [0, 60, 150, 250, 330, lasts] : [0, 60, 150, 300, 450, 560, 650, lasts]
}

/** The beetle positions after `clock` frames of their patrol, from a dummy run with Pip at the spawn. */
const beetleCache = new Map<number, { x: number; y: number; vx: number; vy: number; age: number; windup: number }[]>()
function beetles(clock: number): { x: number; y: number; vx: number; vy: number; age: number; windup: number }[] {
  let snap = beetleCache.get(clock)
  if (snap !== undefined) return snap
  const sim = createSim(parseLevel(LEVEL_ROWS), NO_ASSISTS, RULES)
  for (let f = 0; f < clock; f++) stepSim(sim, STILL)
  snap = sim.enemies.enemies.map((e) => ({ x: e.x, y: e.y, vx: e.vx, vy: e.vy, age: e.age, windup: e.windup }))
  beetleCache.set(clock, snap)
  return snap
}

/**
 * The states the place can be in. A well whose gate column is at or left of the place has been passed:
 * its treasure is taken and its light long gone. The well the place belongs to (the first whose gate is
 * right of him) may have its treasure still in the well, or taken — and then its light is at one of its
 * clocks when the place lies where that light can reach. A well further on is untouched.
 */
export function statesFor(spot: Spot, clocks: readonly number[] = BEETLE_CLOCKS): TrapState[] {
  const feet = spot.feet
  const dummy = createSim(parseLevel(LEVEL_ROWS), NO_ASSISTS, RULES)
  const lasts = dummy.wells.map((w) => wellLastsF(w))
  const base: WellState[] = WELLS.map((w, i) =>
    spot.x >= w.gate.col * TILE ? { collected: true, sinceF: lasts[i] } : { collected: false, sinceF: -1 },
  )
  const cur = WELLS.findIndex((w) => spot.x < w.gate.col * TILE)
  const beetleClocks = spot.x < 104 * TILE ? clocks : [0]
  const out: TrapState[] = []
  if (cur < 0) {
    for (const clock of beetleClocks) out.push({ wells: base, clock })
    return out
  }
  const c = CELLS[cur]
  // Well 2's detour runs under the beetle stretch from column 92, left of its chamber's first column.
  const first = cur === 2 ? 92 : c.first
  const inRegion = spot.x >= first * TILE && spot.x <= (c.pathEnd + 1) * TILE
  const options: WellState[] = [{ collected: false, sinceF: -1 }]
  const light = WELLS[cur].light
  if (light === undefined) {
    options.push({ collected: true, sinceF: lasts[cur] })
  } else {
    const reach = spot.x + PLAYER_W > light.firstCol * TILE && spot.x < (light.lastCol + 1) * TILE && feet > light.topY + LIGHT_GRACE_PX
    if (reach) for (const ck of lightClocks(cur, lasts[cur])) options.push({ collected: true, sinceF: ck })
    else options.push({ collected: true, sinceF: lasts[cur] })
  }
  if (!inRegion) options.length = 0
  const variants: WellState[][] = options.length === 0 ? [base] : options.map((ws) => base.map((b, i) => (i === cur ? ws : b)))
  for (const wells of variants) for (const clock of beetleClocks) out.push({ wells, clock })
  return out
}

/** A fresh start at the place in the state, or null when the game never leaves him alive so. */
export function start(rows: readonly string[], spot: Spot, h: number, state: TrapState): SimState | null {
  const sim = createSim(parseLevel(rows), NO_ASSISTS, RULES)
  sim.frames = state.clock
  Object.assign(sim.player, { x: spot.x, y: spot.feet - h, h, grounded: true })
  sim.power = h > SMALL_H ? 'super' : 'small'
  for (const c of sim.checkpoints) {
    if (c.x > spot.x) continue
    sim.respawn = { x: c.x, y: c.y }
    sim.nextCheckpointIndex = Math.min(sim.nextCheckpointIndex + 1, sim.checkpoints.length - 1)
  }
  sim.nextCheckpoint = sim.checkpoints[sim.nextCheckpointIndex]
  for (let i = 0; i < sim.wells.length; i++) {
    sim.wells[i].coin.collected = state.wells[i].collected
    sim.wells[i].sinceF = state.wells[i].sinceF
  }
  const snap = beetles(state.clock)
  for (let i = 0; i < sim.enemies.enemies.length; i++) Object.assign(sim.enemies.enemies[i], snap[i])
  const inside = (e: { x: number; y: number; w: number; h: number }): boolean =>
    spot.x + PLAYER_W > e.x - 1 && spot.x < e.x + e.w + 1 && spot.feet - h < e.y + e.h && spot.feet > e.y
  stepSim(sim, STILL)
  if (sim.deaths > 0 || sim.invuln > 0) return null
  if (sim.gateBoxes.some(inside) || sim.enemies.enemies.some(inside)) return null
  return sim
}

export interface TrappedSpot {
  readonly height: number
  readonly col: number
  readonly feetRow: number
  readonly state: string
}

export interface SweepSummary {
  readonly spots: number
  readonly starts: number
  readonly skipped: number
  readonly byVia: Readonly<Record<string, number>>
  readonly respawns: readonly string[]
  readonly trapped: readonly TrappedSpot[]
}

export interface SweepOptions31 {
  readonly rows?: readonly string[]
  readonly heights?: readonly number[]
  readonly clocks?: readonly number[]
  /** Only the places this says yes to (the planted-trap control runs one chamber). */
  readonly region?: (spot: Spot) => boolean
  readonly tries?: number
  readonly seed?: number
}

/** The sweep of 3-1: every reachable standing place, height and state, and the way out found from it. */
export function sweep31(opts: SweepOptions31 = {}): SweepSummary {
  const rows = opts.rows ?? LEVEL_ROWS
  const heights = opts.heights ?? [SMALL_H, SUPER_H]
  const clocks = opts.clocks ?? BEETLE_CLOCKS
  let spots = 0
  let starts = 0
  let skipped = 0
  const byVia: Record<string, number> = {}
  const respawns = new Set<string>()
  const trapped: TrappedSpot[] = []
  for (const h of heights) {
    for (const spot of reachableSpots(rows, h)) {
      if (opts.region !== undefined && !opts.region(spot)) continue
      spots++
      for (const state of statesFor(spot, clocks)) {
        const label = `wells ${state.wells.map((w) => (w.collected ? `taken@${w.sinceF}` : 'in')).join(' ')} · beetles @${state.clock}`
        const escape = findEscape({
          start: () => start(rows, spot, h, state),
          makePlayer: () => new LeaveALightPlayer({ warp: true, reactF: 36, anywhere: true }),
          scriptedLimitF: 4000,
          tries: opts.tries,
          seed: opts.seed,
        })
        if (escape.skipped) {
          skipped++
          continue
        }
        starts++
        for (const r of escape.respawns) respawns.add(r)
        if (escape.via === null) trapped.push({ height: h, col: spot.col, feetRow: spot.row, state: label })
        else byVia[escape.via] = (byVia[escape.via] ?? 0) + 1
      }
    }
  }
  return { spots, starts, skipped, byVia, respawns: [...respawns].sort(), trapped }
}

/**
 * The shipped rows with one wall planted: the slab over the first well's chimney (row 10, columns
 * 42-44) becomes rock. The chamber below still opens only through its hole under the overhang, which a
 * jump (64 px) cannot reach; it holds no hazard and no light. A Pip left in it can neither finish nor
 * die: the trap the control sweep must find.
 */
export function plantedTrapRows(): string[] {
  return LEVEL_ROWS.map((row, r) => (r === 10 ? `${row.slice(0, 42)}###${row.slice(45)}` : row))
}
