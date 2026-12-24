/**
 * A cheat for `test-4-4`: a seeded random search over key presses through the real step. It keeps every new
 * place he gets to and goes on from there, always with a full meter, so a sprint is a sprint from the start.
 */
import { createSim, stepSim, type SimState } from '../../game/sim.ts'
import { METER_MAX, SUPER_H, TILE } from '../../physics/constants.ts'
import { parseLevel } from '../../physics/tilemap.ts'
import { cloneSim } from '../../toolkit/reachability.ts'
import { LEVEL_ROWS } from './test-4-4.level.ts'
import { IDLE, RULES } from './test-4-4-player.ts'

export interface Hunt {
  /** Where he starts: his left edge's column and the row his feet stand on. */
  readonly from: readonly [col: number, row: number]
  /** He stays between these columns. */
  readonly cols: readonly [number, number]
  /** True as soon as he has what he wants. */
  readonly goal: (sim: SimState) => boolean
  /** How many Echoes he may leave in all. */
  readonly echoes?: number
  /** Characters to take out of the room. */
  readonly without?: string
  /** True: the timed doors never open. */
  readonly shut?: boolean
  /** Give up a try as soon as this is true. */
  readonly foul?: (sim: SimState) => boolean
  readonly tall?: boolean
  /** False: he never sprints. */
  readonly run?: boolean
  /** Whether the room's 240-frame clock tells two places apart: where a door, a fan or an eel counts. */
  readonly clock?: boolean
  readonly steps: number
  readonly seed?: number
}

interface Node {
  readonly sim: SimState
  readonly left: number
}

/** The run that got there, or null after `steps` fixed steps. */
export function hunt({ from, cols, goal, echoes = Infinity, without = '', shut = false, foul, tall = false, run = true, clock = false, steps, seed: first = 12345 }: Hunt): SimState | null {
  const gone = new Set(without)
  // A door is written in its lowest tile and three tiles tall.
  const isDoor = (col: number, row: number): boolean => [0, 1, 2].some((below) => 'TUVW'.includes(LEVEL_ROWS[row + below]?.[col] ?? '.'))
  const map = parseLevel(LEVEL_ROWS.map((line, row) => [...line].map((ch, col) => (shut && isDoor(col, row) ? '#' : gone.has(ch) ? '.' : ch)).join('')))
  const key = ({ sim, left }: Node): string => {
    const p = sim.player
    const e = sim.field.echoes.at(-1)
    const echo = e === undefined ? '-' : `${Math.floor(e.x / TILE)}/${Math.floor(e.y / TILE)}`
    const at = clock ? Math.floor((sim.frames % 240) / 20) : 0
    return [Math.floor(p.x / 6), Math.floor(p.y / 6), Math.round(p.vx * 1.5), Math.sign(Math.round(p.vy / 2)), p.grounded, sim.field.airCharges, left, echo, at].join()
  }
  let seed = first
  const random = (): number => {
    seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff
    return seed / 0x7fffffff
  }
  const start = createSim(map, undefined, RULES)
  if (tall) {
    start.power = 'super'
    start.player.h = SUPER_H
  }
  start.player.x = from[0] * TILE
  start.player.y = from[1] * TILE - start.player.h
  if (run) start.player.meter = METER_MAX
  const pool: Node[] = [{ sim: start, left: echoes }]
  const seen = new Set([key(pool[0])])
  for (let done = 0; done < steps; ) {
    const at = random() < 0.5 ? random() : 1 - random() * random()
    const node = pool[Math.min(pool.length - 1, Math.floor(at * pool.length))]
    const sim = cloneSim(node.sim)
    let left = node.left
    tries: for (let move = 0; move < 4; move++) {
      const way = random()
      const keys = { right: way < 0.5, left: way >= 0.5 && way < 0.85, sprint: run && random() < 0.8 }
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
        // A hit is not a reason to give up: Super Pip who takes one goes on small, and a way through at the price of a hit counts.
        if (sim.deaths > 0 || p.x < cols[0] * TILE || p.x > cols[1] * TILE) break tries
        if (foul?.(sim) === true) break tries
        if (goal(sim)) return sim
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
