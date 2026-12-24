// The trap sweep of 3-2 Closing Time: every place Pip can stand on the shipped map, Small and Super, with
// the moving wall at four moments of its sweep, the Glow-Bats at home and away, and the switch-started
// doors shut (the one whose doorway holds him open, as it can only be while he stands in it). From each
// place one of the three ways out must be found (`world3-trap-sweep.ts`): the scripted player
// (`ClosingTimeSweepPlayer`, taking over from anywhere), random keys, or a death and the scripted player
// from the flag he comes back to.
//
// A place is not a state the game leaves him alive in — inside the moving wall, a bat, or a shut door —
// and is skipped, as 3-4's sweep skips a place inside an enemy or the wall.
import { NO_ASSISTS } from '../../game/assists.ts'
import { ECHO_W } from '../../echo/echo.ts'
import { createSim, stepSim, type SimState } from '../../game/sim.ts'
import { SWITCH_TIMED_DOOR_OPEN_F } from '../../game/timed-door.ts'
import { movingWallX } from '../../game/walls.ts'
import { PLAYER_W, SMALL_H, SUPER_H, TILE } from '../../physics/constants.ts'
import { parseLevel } from '../../physics/tilemap.ts'
import { LEVEL_ROWS } from '../level3-2.level.ts'
import { simRulesFor } from '../sim-rules.ts'
import { ClosingTimeSweepPlayer } from './closing-time-sweep-player.ts'
import { findEscape, reachableSpots, type Spot } from './world3-trap-sweep.ts'

const RULES = simRulesFor('3-2')
const STILL = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false }

/** The moments of the moving wall's 300 f sweep: its right end, the middle going left, its left end, the middle going right. */
export const WALL_CLOCKS: readonly number[] = [0, 75, 150, 225]

export type BatState = 'home' | 'bait' | 'wall'

export interface TrapState {
  readonly clock: number
  readonly look: 'home' | 'away'
  readonly step: BatState
}

interface BatSnap {
  x: number
  y: number
  batState: 'recover'
  batTimer: number
  batTargetX: number
  batTargetY: number
  vx: number
  vy: number
  windup: number
}

/**
 * A bat away from home: paused after a dive at an Echo left at the shaft (`look`), on the floor in front
 * of the low wall where the route baits it (`bait`), or on the low wall's own top (`wall`). Each is
 * staged by a real dive in a dummy run: the Echo box is pushed into the field and the bat is stepped
 * until it recovers.
 */
const awayCache = new Map<string, BatSnap>()
function away(kind: 'look' | 'bait' | 'wall'): BatSnap {
  const hit = awayCache.get(kind)
  if (hit !== undefined) return hit
  const sim = createSim(parseLevel(LEVEL_ROWS), NO_ASSISTS, RULES)
  const col = kind === 'look' ? 51.3 : kind === 'bait' ? 72.2 : 78
  const baseX = (kind === 'look' ? 56 : 77) * TILE
  sim.field.echoes.push({ x: col * TILE, y: 150, w: ECHO_W, h: 4, life: 240 })
  for (let f = 0; f < 300; f++) {
    stepSim(sim, STILL)
    const bat = sim.enemies.enemies.find((e) => e.baseX === baseX)!
    if (bat.batState === 'recover') {
      const snap: BatSnap = {
        x: bat.x,
        y: bat.y,
        batState: 'recover',
        batTimer: 0,
        batTargetX: bat.batTargetX,
        batTargetY: bat.batTargetY,
        vx: 0,
        vy: 0,
        windup: 0,
      }
      awayCache.set(kind, snap)
      return snap
    }
  }
  throw new Error(`no recover for the ${kind} bat`)
}

/** The states a place can be in: the wall's clock, the bats' states where they are near, and the doors shut. */
export function statesFor(spot: Spot, clocks: readonly number[] = WALL_CLOCKS): TrapState[] {
  const looks: readonly ('home' | 'away')[] = spot.x >= 45 * TILE && spot.x < 65 * TILE ? ['home', 'away'] : ['home']
  const steps: readonly BatState[] = spot.x >= 65 * TILE && spot.x < 80 * TILE ? ['home', 'bait', 'wall'] : ['home']
  const out: TrapState[] = []
  for (const clock of clocks) for (const look of looks) for (const step of steps) out.push({ clock, look, step })
  return out
}

/** A fresh start at the place in the state, or null when the game never leaves him alive so. */
export function start(rows: readonly string[], spot: Spot, h: number, state: TrapState): SimState | null {
  const sim = createSim(parseLevel(rows), NO_ASSISTS, RULES)
  sim.frames = state.clock
  const wall = sim.walls[0]
  wall.x = wall.prevX = wall.box.x = movingWallX(wall, state.clock)
  Object.assign(sim.player, { x: spot.x, y: spot.feet - h, h, grounded: true })
  sim.power = h > SMALL_H ? 'super' : 'small'
  for (const c of sim.checkpoints) {
    if (c.x > spot.x) continue
    sim.respawn = { x: c.x, y: c.y }
    sim.nextCheckpointIndex = Math.min(sim.nextCheckpointIndex + 1, sim.checkpoints.length - 1)
  }
  sim.nextCheckpoint = sim.checkpoints[sim.nextCheckpointIndex]
  for (const bat of sim.enemies.enemies) {
    if (bat.kind !== 'glow-bat') continue
    const which = bat.baseX === 56 * TILE ? 'look' : 'step'
    if (which === 'look' && state.look === 'away') Object.assign(bat, away('look'), { batEchoes: [] })
    if (which === 'step' && state.step !== 'home') Object.assign(bat, away(state.step), { batEchoes: [] })
  }
  const inside = (e: { x: number; y: number; w: number; h: number }): boolean =>
    spot.x + PLAYER_W > e.x - 1 && spot.x < e.x + e.w + 1 && spot.feet - h < e.y + e.h && spot.feet > e.y
  // A door whose doorway holds him is open: that is the only way he can be standing in it.
  for (const d of sim.timedDoors) if (inside(d)) d.openUntil = sim.frames + SWITCH_TIMED_DOOR_OPEN_F
  stepSim(sim, STILL)
  if (sim.deaths > 0 || sim.invuln > 0) return null
  if (sim.enemies.enemies.some(inside)) return null
  if (sim.walls.some(inside)) return null
  if (sim.timedDoors.some((d) => inside(d) && d.openUntil <= sim.frames)) return null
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

export interface SweepOptions32 {
  readonly rows?: readonly string[]
  readonly heights?: readonly number[]
  readonly clocks?: readonly number[]
  readonly region?: (spot: Spot) => boolean
  readonly tries?: number
  readonly seed?: number
}

/** The sweep of 3-2: every reachable standing place, height and state, and the way out found from it. */
export function sweep32(opts: SweepOptions32 = {}): SweepSummary {
  const rows = opts.rows ?? LEVEL_ROWS
  const heights = opts.heights ?? [SMALL_H, SUPER_H]
  const clocks = opts.clocks ?? WALL_CLOCKS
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
        const label = `wall @${state.clock} · look bat ${state.look} · step bat ${state.step}`
        const escape = findEscape({
          start: () => start(rows, spot, h, state),
          makePlayer: () => new ClosingTimeSweepPlayer({ reactF: 36 }),
          scriptedLimitF: 6000,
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
 * The shipped rows with one wall planted: the low wall before the tunnel (columns 78-79, rows 11-13)
 * raised to the ceiling (rows 4-13), closing the only way from step 3's room to the tunnel. The Glow-Bat
 * still hangs in front of it and can still be baited, but the way on is shut; a death comes back at the
 * flag at column 66, on the room's side of the wall. The control sweep must find the room's places
 * trapped.
 */
export function plantedTrapRows(): string[] {
  return LEVEL_ROWS.map((row, r) => {
    if (r < 4 || r > 13) return row
    return `${row.slice(0, 78)}##${row.slice(80)}`
  })
}
