/**
 * A cheat for `test-4-3`: a seeded random search over key presses through the real step. It keeps every new
 * place he gets to and goes on from there, always with a full meter, so a sprint is a sprint from the start.
 */
import { createSim, stepSim, type SimState } from '../../game/sim.ts'
import { METER_MAX, TILE } from '../../physics/constants.ts'
import { parseLevel } from '../../physics/tilemap.ts'
import { cloneSim } from '../../toolkit/reachability.ts'
import { LEVEL_ROWS } from './test-4-3.level.ts'
import { IDLE, RULES } from './test-4-3-player.ts'

export interface Hunt {
  /** Where he starts: his left edge's column and the row his feet stand on. */
  readonly from: readonly [col: number, row: number]
  /** He stays between these columns. */
  readonly cols: readonly [number, number]
  /** The ground he wants: standing on this row, from this column on. */
  readonly goal: readonly [col: number, row: number]
  /** How many Echoes he may leave in all. */
  readonly echoes?: number
  /** Tiles taken out of the room. */
  readonly without?: string
  /** Give up a try as soon as an Echo is past this column, close over the belt of this row: it goes through the slot. */
  readonly noSlot?: readonly [col: number, row: number]
  readonly steps: number
  /** He never sprints. */
  readonly walks?: boolean
  /** Another search over the same room. */
  readonly start?: number
}

interface Node {
  readonly sim: SimState
  readonly left: number
}

/** The frames he needed, or null after `steps` fixed steps. */
export function hunt({ from, cols, goal, echoes = Infinity, without = '', noSlot, steps, walks = false, start: first = 12345 }: Hunt): number | null {
  // The bot stays out: it would only stop him.
  const rows = LEVEL_ROWS.map((row) => [...row].map((ch) => (`r${without}`.includes(ch) ? '.' : ch)).join(''))
  // The clock that counts in this stretch: the piston's, or the saws'.
  const near = rows.map((row) => row.slice(cols[0], cols[1])).join('')
  const clock = near.includes('p') ? 120 : near.includes('z') ? 90 : 1
  const key = ({ sim, left }: Node): string => {
    const p = sim.player
    const e = sim.field.echoes.at(-1)
    const echo = e === undefined ? '-' : `${Math.floor(e.x / TILE)}/${Math.floor(e.y / TILE)}`
    const at = Math.floor((sim.frames % clock) / 12)
    return [Math.floor(p.x / 6), Math.floor(p.y / 6), Math.round(p.vx * 1.5), Math.sign(Math.round(p.vy / 2)), p.grounded, sim.field.airCharges, left, echo, at].join()
  }
  let seed = first
  const random = (): number => {
    seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff
    return seed / 0x7fffffff
  }
  const start = createSim(parseLevel(rows), undefined, RULES)
  start.player.x = from[0] * TILE
  start.player.y = from[1] * TILE - start.player.h
  if (!walks) start.player.meter = METER_MAX
  const pool: Node[] = [{ sim: start, left: echoes }]
  const seen = new Set([key(pool[0])])
  for (let done = 0; done < steps; ) {
    const at = random() < 0.5 ? random() : 1 - random() * random()
    const node = pool[Math.min(pool.length - 1, Math.floor(at * pool.length))]
    const sim = cloneSim(node.sim)
    let left = node.left
    tries: for (let move = 0; move < 4; move++) {
      const way = random()
      const keys = { right: way < 0.45, left: way >= 0.45 && way < 0.85, sprint: random() < 0.8 && !walks }
      const jump = random() < 0.5
      const press = random() < 0.35 && left > 0
      const frames = 1 + Math.floor(random() * 18)
      const hold = 3 + Math.floor(random() * 30)
      for (let t = 0; t < frames; t++) {
        const alive = sim.field.echoes.length
        const echoPressed = press && t === frames - 1
        stepSim(sim, { ...IDLE, ...keys, jump: jump && t < hold, jumpPressed: jump && t === 0, echoPressed })
        done += 1
        if (echoPressed && sim.field.echoes.length > alive) left -= 1
        const p = sim.player
        if (sim.deaths > 0 || p.x < cols[0] * TILE || p.x > cols[1] * TILE) break tries
        if (noSlot !== undefined && sim.field.echoes.some((e) => e.x + e.w > noSlot[0] * TILE && Math.abs(e.y + e.h - noSlot[1] * TILE) <= TILE / 2)) break tries
        if (p.x > goal[0] * TILE - 12 && p.grounded && !p.onPlatform && p.y + p.h === goal[1] * TILE) return sim.frames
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
