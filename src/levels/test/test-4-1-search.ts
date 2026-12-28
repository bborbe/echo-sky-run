/**
 * A cheat for `test-4-1`: a seeded random search over key presses through the real step. It keeps every new
 * place he gets to and goes on from there, always with a full meter, so a sprint is a sprint from the start.
 */
import { createSim, stepSim, type SimState } from '../../game/sim.ts'
import { METER_MAX, PLAYER_W, RUN_MAX, SPRINT_MAX, SUPER_H, TILE } from '../../physics/constants.ts'
import { parseLevel, UPDRAFT } from '../../physics/tilemap.ts'
import { cloneSim } from '../../toolkit/reachability.ts'
import { HANG, LEVEL_ROWS, RIGHT_LEDGE } from './test-4-1.level.ts'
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

/** How many key sequences were tried, and how many of them ended on the bank of step 3b. */
export interface Count {
  tries: number
  lands: number
}

const place = (sim: SimState, tall: boolean, col: number, row: number): void => {
  if (tall) {
    sim.power = 'super'
    sim.player.h = SUPER_H
  }
  sim.player.x = col * TILE
  sim.player.y = row * TILE - sim.player.h
  sim.player.grounded = true
  sim.player.meter = METER_MAX
}
const stands = ({ player: p }: SimState, row: number): boolean =>
  p.grounded && !p.onPlatform && p.y + p.h === row * TILE && p.x + PLAYER_W > HANG.bank.fromCol * TILE
const fallen = (sim: SimState): boolean => sim.deaths > 0 || sim.player.y + sim.player.h > HANG.lip.row * TILE + 1

/**
 * A sprint off the tower's top with the shell of the map's own Steam-Turtle in his hands, if the map has one, and
 * never an Echo. The run key is let go for one frame twice: a dropped shell he lands on throws him up and is caught again.
 */
export function doubleDrop(rows: readonly string[], tall: boolean, count: Count): void {
  const run = createSim(parseLevel(rows), undefined, RULES)
  place(run, tall, 47.5, RIGHT_LEDGE)
  const turtle = run.enemies.enemies.find((e) => e.kind === 'steam-turtle')
  if (turtle !== undefined) {
    turtle.h = 16
    turtle.mode = 'carried'
    run.enemies.carried = turtle
  }
  const keys = { ...IDLE, right: true, sprint: true }
  for (let start = 0; start < 62; start++) {
    if (start >= 52) {
      for (let first = 15; first <= 25; first++) {
        const once = cloneSim(run)
        for (let t = 0; t <= first; t++) stepSim(once, { ...keys, sprint: t !== first, jump: true, jumpPressed: t === 0 })
        for (let second = 20; second <= 34; second++) {
          const sim = cloneSim(once)
          count.tries += 1
          for (let t = 0; t < 200 && !fallen(sim); t++) {
            stepSim(sim, { ...keys, sprint: t !== second, jump: true })
            if (!stands(sim, HANG.bank.row)) continue
            count.lands += 1
            break
          }
        }
      }
    }
    stepSim(run, keys)
  }
}

/**
 * From every quarter tile of the lip, walking or at a full sprint: a jump, C on every frame of it, and a second jump off that Echo,
 * at once or up to 24 frames later. Only Echoes in the still air count: one that touches the wind is left out.
 */
export function stepInStillAir(rows: readonly string[], bankRow: number, tall: boolean, count: Count): void {
  const base = createSim(parseLevel(rows.map((row) => row.replace(/[tgw]/g, '.'))), undefined, RULES)
  for (const sprint of [false, true]) {
    for (let from = 64; from < HANG.lip.col + 1; from += 0.25) {
      // He comes down the tower's steps at speed, so he has it on the lip's first tile already.
      const out = cloneSim(base)
      place(out, tall, from, HANG.lip.row)
      out.player.vx = sprint ? SPRINT_MAX : RUN_MAX
      for (let t = 0; t < 60; t++) {
        stepSim(out, { ...IDLE, right: true, sprint, jump: true, jumpPressed: t === 0 })
        if (out.player.grounded && t > 3) break
        const sim = cloneSim(out)
        stepSim(sim, { ...IDLE, right: true, sprint, jump: true, echoPressed: true })
        const echo = sim.field.echoes[0]
        if (echo === undefined || echo.x + echo.w > HANG.wind.fromCol * TILE) continue
        for (const right of [true, false]) {
          const down = cloneSim(sim)
          for (let f = 0; f < 60 && !down.player.onPlatform && !fallen(down); f++) stepSim(down, { ...IDLE, right, sprint })
          if (!down.player.onPlatform) continue
          for (let wait = 0; wait <= 24 && down.player.onPlatform; wait++) {
            const up = cloneSim(down)
            count.tries += 1
            for (let f = 0; f < 160 && !fallen(up); f++) {
              stepSim(up, { ...IDLE, right: true, sprint, jump: true, jumpPressed: f === 0 })
              if (!stands(up, bankRow)) continue
              count.lands += 1
              break
            }
            stepSim(down, { ...IDLE, sprint })
          }
        }
      }
    }
  }
}
