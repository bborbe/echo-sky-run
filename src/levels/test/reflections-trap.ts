// The trap sweep of 3-3 Reflections: every place Pip can stand on the shipped map, Small and Super, with
// the glow seed taken or not (the gate past the pit needs it), and the Mirror-Slime of the step he stands
// in at home, flat, or strayed where a warp can leave it. From each place one of the three ways out must
// be found (`world3-trap-sweep.ts`): the scripted player (`ReflectionsPlayer`, which decides from what is
// on screen and so takes over from anywhere), random keys, or a death and the scripted player from the
// flag he comes back to.
//
// This widens the five places of `reflections-proofs.test.ts` "nobody is stuck" to the whole map. The
// slimes' strayed spots are that test's own list, plus two for step 1's slime (the pit's floor and the
// hall's floor).
import { NO_ASSISTS } from '../../game/assists.ts'
import { createSim, stepSim, type SimState } from '../../game/sim.ts'
import { PLAYER_W, SMALL_H, SUPER_H, TILE } from '../../physics/constants.ts'
import { parseLevel } from '../../physics/tilemap.ts'
import { LEVEL_ROWS } from '../level3-3.level.ts'
import { simRulesFor } from '../sim-rules.ts'
import { ReflectionsPlayer } from './reflections-player.ts'
import { findEscape, reachableSpots, type Spot } from './world3-trap-sweep.ts'

const RULES = simRulesFor('3-3')
const STILL = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false }
const GATE1_COL = 23

type SlimeWhere = 'home' | 'flat' | { readonly col: number; readonly floorRow: number }
type SlimeWhich = 'none' | 's1' | 's2' | 's3' | 's5'

export interface TrapState {
  readonly seed: boolean
  readonly which: SlimeWhich
  readonly where: SlimeWhere
  /** Step 4's Chaser-Bot: the column of its home it starts in (59, 61 or 63), or absent for its own. */
  readonly bot?: number
}

/** The strayed spots of each slime: `reflections-proofs.test.ts`'s list, and two for step 1's. */
const STRAYED: Record<Exclude<SlimeWhich, 'none'>, readonly (readonly [number, number])[]> = {
  s1: [[18, 17], [12, 12]],
  s2: [[32, 16], [34, 16], [38, 16], [41, 15]],
  s3: [[46, 15], [52, 15], [52, 20], [49, 20], [48, 20]],
  s5: [[97, 21], [100, 21], [92, 18], [89, 25], [76, 19], [79, 25], [99, 15]],
}

/** Which slime the place's step belongs to: 1 before column 30, 2 before 46, 3 before 57, 5 from 70. */
export function statesFor(spot: Spot): TrapState[] {
  const seeds: readonly boolean[] = spot.x >= GATE1_COL * TILE ? [true] : [false, true]
  const which: SlimeWhich =
    spot.x < 30 * TILE ? 's1' : spot.x < 46 * TILE ? 's2' : spot.x < 57 * TILE ? 's3' : spot.x < 70 * TILE ? 'none' : 's5'
  const wheres: readonly SlimeWhere[] =
    which === 'none'
      ? ['home']
      : ['home', 'flat', ...STRAYED[which].map(([col, floorRow]) => ({ col, floorRow }))]
  const out: TrapState[] = []
  // Step 4's guard walks the lane (floor row 19, columns 59-63): start it at its home or at either end.
  const bots: readonly (number | undefined)[] = which === 'none' ? [undefined, 59, 63] : [undefined]
  for (const seed of seeds) for (const where of wheres) for (const bot of bots) out.push({ seed, which, where, bot })
  return out
}

/** The five slimes, by their home cells. */
function slimes(sim: SimState): Record<'s1' | 's2a' | 's2b' | 's3' | 's5', SimState['enemies']['enemies'][number]> {
  const all = sim.enemies.enemies.filter((e) => e.kind === 'mirror-slime')
  const at = (col: number, row: number): SimState['enemies']['enemies'][number] => {
    const e = all.find((x) => x.baseX === col * TILE && x.baseY === row * TILE)
    if (e === undefined) throw new Error(`no slime at ${col},${row}`)
    return e
  }
  return { s1: at(21, 14), s2a: at(36, 14), s2b: at(37, 15), s3: at(49, 14), s5: at(81, 19) }
}

/** A fresh start at the place in the state, or null when the game never leaves him alive so. */
export function start(rows: readonly string[], spot: Spot, h: number, state: TrapState): SimState | null {
  const sim = createSim(parseLevel(rows), NO_ASSISTS, RULES)
  Object.assign(sim.player, { x: spot.x, y: spot.feet - h, h, grounded: true })
  sim.power = h > SMALL_H ? 'super' : 'small'
  // Claim the flags he has passed, in order, as the game does: a plain flag on its column, an `atHeight`
  // flag only on its own floor or above it and not from a route underneath (the bridge passes over 52,24).
  for (const c of sim.checkpoints) {
    if (c.x > spot.x) break
    if (c.atHeight && !(spot.feet <= c.y + TILE && spot.feet > c.ceiling)) break
    sim.respawn = { x: c.x, y: c.y }
    sim.nextCheckpointIndex = Math.min(sim.nextCheckpointIndex + 1, sim.checkpoints.length - 1)
  }
  sim.nextCheckpoint = sim.checkpoints[sim.nextCheckpointIndex]
  sim.wells[0].coin.collected = state.seed
  if (state.bot !== undefined) {
    const bot = sim.enemies.enemies.find((e) => e.kind === 'chaser-bot')
    if (bot !== undefined) Object.assign(bot, { x: state.bot * TILE, y: bot.baseY, vx: 0, vy: 0 })
  }
  const sl = slimes(sim)
  const set = (e: SimState['enemies']['enemies'][number], where: SlimeWhere): void => {
    if (where === 'flat') e.slimeState = 'squashed'
    else if (where !== 'home') Object.assign(e, { x: where.col * TILE, y: (where.floorRow - 1) * TILE, slimeState: 'rest' })
  }
  if (state.which === 's1') set(sl.s1, state.where)
  else if (state.which === 's2') {
    set(sl.s2a, state.where)
    set(sl.s2b, state.where)
  } else if (state.which === 's3') set(sl.s3, state.where)
  else if (state.which === 's5') set(sl.s5, state.where)
  const inside = (e: { x: number; y: number; w: number; h: number }): boolean =>
    spot.x + PLAYER_W > e.x - 1 && spot.x < e.x + e.w + 1 && spot.feet - h < e.y + e.h && spot.feet > e.y
  stepSim(sim, STILL)
  if (sim.deaths > 0 || sim.invuln > 0) return null
  if (sim.enemies.enemies.some(inside)) return null
  if (sim.gateBoxes.some(inside)) return null
  if (sim.switches.doors.some((d) => inside(d))) return null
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

export interface SweepOptions33 {
  readonly rows?: readonly string[]
  readonly heights?: readonly number[]
  readonly region?: (spot: Spot) => boolean
  readonly tries?: number
  readonly seed?: number
}

/** The sweep of 3-3: every reachable standing place, height and state, and the way out found from it. */
export function sweep33(opts: SweepOptions33 = {}): SweepSummary {
  const rows = opts.rows ?? LEVEL_ROWS
  const heights = opts.heights ?? [SMALL_H, SUPER_H]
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
      for (const state of statesFor(spot)) {
        const label = `seed ${state.seed ? 'taken' : 'in'} · ${state.which} ${JSON.stringify(state.where)}${state.bot !== undefined ? ` · bot @${state.bot}` : ''}`
        const escape = findEscape({
          start: () => start(rows, spot, h, state),
          makePlayer: () => new ReflectionsPlayer({ reactF: 18, look: false }),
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
