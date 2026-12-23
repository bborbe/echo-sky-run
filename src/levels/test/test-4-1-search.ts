/**
 * A cheat for `test-4-1`: a seeded random search over key presses through the real step. It keeps every new
 * place he gets to and goes on from there, always with a full meter, so a sprint is a sprint from the start.
 */
import { createSim, stepSim, type SimState } from '../../game/sim.ts'
import { METER_MAX, TILE } from '../../physics/constants.ts'
import { parseLevel, UPDRAFT } from '../../physics/tilemap.ts'
import { cloneSim } from '../../toolkit/reachability.ts'
import { LEVEL_ROWS } from './test-4-1.level.ts'
import { IDLE, RULES } from './test-4-1-player.ts'

export interface Hunt {
  /** Where he starts: his left edge's column and the row his feet stand on. */
  readonly from: readonly [col: number, row: number]
  /** He stays between these columns. */
  readonly cols: readonly [number, number]
  /** The ground he wants: standing on this row, at this column or up to five further. */
  readonly goal: readonly [col: number, row: number]
  /** How many Echoes he may leave in all. */
  readonly echoes?: number
  /** Give up a try as soon as one of his Echoes is in an updraft. */
  readonly outsideWind?: boolean
  /** Take the fans out of the room. */
  readonly noFan?: boolean
  /** The map to search. Absent is the room's own. */
  readonly rows?: readonly string[]
  /** He rides Nimbus from the start: a jump held on the way down falls slowly. */
  readonly mounted?: boolean
  readonly steps: number
}

interface Node {
  readonly sim: SimState
  readonly left: number
}

/** The frame he got there on, or null after `steps` fixed steps. */
export function hunt({ from, cols, goal, echoes = Infinity, outsideWind = false, noFan = false, mounted = false, rows: own = LEVEL_ROWS, steps }: Hunt): number | null {
  // The enemies stay out: they would only stop him.
  const rows = own.map((row) => row.replace(/[tw]/g, '.')).map((row) => (noFan ? row.replaceAll('E', '.') : row))
  const map = parseLevel(rows)
  const windy = (e: { x: number; y: number; w: number; h: number }): boolean => {
    for (let row = Math.floor(e.y / TILE); row * TILE < e.y + e.h; row++) {
      for (let col = Math.floor(e.x / TILE); col * TILE < e.x + e.w; col++) if (rows[row]?.[col] === UPDRAFT) return true
    }
    return false
  }
  const key = ({ sim, left }: Node): string => {
    const p = sim.player
    const e = sim.field.echoes.at(-1)
    const echo = e === undefined ? '-' : `${Math.floor(e.x / TILE)}/${Math.floor(e.y / TILE)}`
    return [Math.floor(p.x / 6), Math.floor(p.y / 6), Math.round(p.vx * 1.5), Math.sign(Math.round(p.vy / 2)), p.grounded, sim.field.airCharges, left, echo].join()
  }
  let seed = 12345
  const random = (): number => {
    seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff
    return seed / 0x7fffffff
  }
  const start = createSim(map, undefined, RULES)
  if (mounted) start.nimbus.mounted = true
  start.player.x = from[0] * TILE
  start.player.y = from[1] * TILE - start.player.h
  start.player.meter = METER_MAX
  const pool: Node[] = [{ sim: start, left: echoes }]
  const seen = new Set([key(pool[0])])
  for (let done = 0; done < steps; ) {
    const at = random() < 0.5 ? random() : 1 - random() * random()
    const node = pool[Math.min(pool.length - 1, Math.floor(at * pool.length))]
    const sim = cloneSim(node.sim)
    let left = node.left
    tries: for (let move = 0; move < 4; move++) {
      const way = random()
      const keys = { right: way < 0.45, left: way >= 0.45 && way < 0.85, sprint: random() < 0.8 }
      const jump = random() < 0.5
      const press = random() < 0.35 && left > 0
      const frames = 1 + Math.floor(random() * 18)
      const hold = 3 + Math.floor(random() * 30)
      for (let t = 0; t < frames; t++) {
        const charge = sim.field.airCharges
        const echoPressed = press && t === frames - 1
        stepSim(sim, { ...IDLE, ...keys, jump: jump && t < hold, jumpPressed: jump && t === 0, echoPressed })
        done += 1
        if (echoPressed && charge > 0) left -= 1
        const p = sim.player
        if (sim.deaths > 0 || p.x < cols[0] * TILE || p.x > cols[1] * TILE) break tries
        if (outsideWind && sim.field.echoes.some(windy)) break tries
        const there = p.x > goal[0] * TILE - 12 && p.x < (goal[0] + 5) * TILE
        if (there && p.grounded && !p.onPlatform && p.y + p.h === goal[1] * TILE) return sim.frames
      }
      const next: Node = { sim: cloneSim(sim), left }
      const place = key(next)
      if (seen.has(place)) continue
      seen.add(place)
      pool.push(next)
    }
  }
  return null
}
