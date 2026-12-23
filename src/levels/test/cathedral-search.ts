// Two ways to look for a way past a step of `test-cathedral` (3-4) without its idea.
//
// `searchPast` follows every state of the real sim, breadth first, until nothing new turns up or `cap` is reached.
// It is no proof, finished or not. States within 3 px and 0.75 px a frame of each other count as one, and the later one
// is dropped, so a way that needs more exact keys than that can be lost; keys change every 4 frames only. "Finished"
// says that it ran out of states at this key.
//
// `runPast` plays what players do who miss the idea: as far as they can to one side, wait, back again with or without
// the run key, a jump at every place on the way, a ghost left on the way out or none.
import { NO_ASSISTS } from '../../game/assists.ts'
import type { Enemy } from '../../game/enemies.ts'
import { createSim, stepSim, type SimState } from '../../game/sim.ts'
import { WARP_HOLD_F } from '../../echo/echo.ts'
import { METER_MAX, PLAYER_W, SMALL_H, TILE } from '../../physics/constants.ts'
import { parseLevel } from '../../physics/tilemap.ts'

export interface Without {
  readonly rows: readonly string[]
  /** The floor's row, and the columns Pip may start in. */
  readonly floor: number
  readonly from: number
  readonly to: number
  readonly height: number
  readonly warp: boolean
  /** The state shows the idea at work (the slime stirs, a bat dives): it is not followed. */
  readonly idea: (sim: SimState) => boolean
  readonly past: (sim: SimState) => boolean
}

const HOLD_F = 4
const CLOCK_F = 1000

function place(sim: SimState, x: number, w: Without): void {
  Object.assign(sim.player, { x, y: w.floor * TILE - w.height, h: w.height, vx: 0, vy: 0, grounded: true, coyote: 6, meter: METER_MAX })
  sim.power = w.height > SMALL_H ? 'super' : 'small'
}

/** A hit counts as the end: a Pip who pays for the way with it has not found one. */
const hurt = (sim: SimState, w: Without): boolean => sim.deaths > 0 || (w.height > SMALL_H && sim.power === 'small')

/** Keys by letter: l, r, j(ump), s(print), c. Returns the state of the keys for the next frame. */
interface Held {
  jump: boolean
  echo: boolean
  echoF: number
}

function press(sim: SimState, keys: string, held: Held): void {
  const jump = keys.includes('j')
  const echo = keys.includes('c')
  held.echoF = echo ? held.echoF + 1 : 0
  stepSim(sim, {
    left: keys.includes('l'),
    right: keys.includes('r'),
    jump,
    jumpPressed: jump && !held.jump,
    sprint: keys.includes('s'),
    echoPressed: echo && !held.echo,
    echoHeldF: held.echoF,
  })
  held.jump = jump
  held.echo = echo
}

export interface SearchResult {
  readonly past: boolean
  readonly finished: boolean
  readonly states: number
}

export function searchPast(w: Without, { ghosts = false, cap = 1_500_000 } = {}): SearchResult {
  const sim = createSim(parseLevel(w.rows), NO_ASSISTS, { warp: w.warp, oneEcho: true })
  const enemies = [...sim.enemies.enemies]
  const homes = enemies.map((e) => ({ ...e }))
  const save = (held: Held) => ({
    p: { ...sim.player },
    ghost: sim.field.echoes.length > 0 ? { ...sim.field.echoes[0] } : null,
    air: sim.field.airCharges,
    held: { ...held },
    fired: sim.warpFired,
    placing: sim.placingHold,
    windups: enemies.map((e) => e.windup),
  })
  type Node = ReturnType<typeof save>
  const load = (n: Node): Held => {
    Object.assign(sim.player, n.p)
    sim.power = w.height > SMALL_H ? 'super' : 'small'
    sim.invuln = 0
    sim.deaths = 0
    sim.frames = CLOCK_F
    sim.warpFired = n.fired
    sim.placingHold = n.placing
    sim.field.echoes.length = 0
    if (n.ghost !== null) sim.field.echoes.push({ ...n.ghost })
    sim.field.airCharges = n.air
    sim.enemies.enemies.length = 0
    enemies.forEach((e: Enemy, i) => {
      Object.assign(e, homes[i], { windup: n.windups[i], batEchoes: [] })
      sim.enemies.enemies.push(e)
    })
    return { ...n.held }
  }
  const q = (v: number, grain: number): number => Math.round(v / grain)
  let front: Node[] = []
  for (let x = w.from * TILE; x <= (w.to + 1) * TILE - PLAYER_W; x += 4) {
    for (const vx of [0, 3, -3]) {
      place(sim, x, w)
      sim.player.vx = vx
      enemies.forEach((e, i) => (e.windup = Math.abs(homes[i].x + 8 - (x + 6)) < 78 ? 18 : 0))
      front.push(save({ jump: false, echo: false, echoF: 0 }))
    }
  }
  const seen = new Set<string>()
  while (front.length > 0 && seen.size < cap) {
    const next: Node[] = []
    for (const node of front) {
      for (const dir of ['', 'l', 'r']) {
        for (const act of ghosts ? ['', 'j', 'c'] : ['', 'j']) {
          if (act === 'c' && node.ghost === null && (node.air < 1 || node.p.grounded)) continue
          const held = load(node)
          let end = false
          for (let f = 0; f < HOLD_F && !end; f++) {
            press(sim, `${dir}s${act}`, held)
            end = hurt(sim, w) || w.idea(sim)
            if (!end && w.past(sim)) return { past: true, finished: false, states: seen.size }
          }
          if (end) continue
          const n = save(held)
          const p = n.p
          const g = n.ghost
          const key = [
            q(p.x, 3), q(p.y, 3), q(p.vx, 0.75), q(p.vy, 0.75), p.grounded, p.coyote > 0, held.jump, q(Math.min(...n.windups), 4),
            ...(ghosts ? [n.air, q(Math.min(held.echoF, WARP_HOLD_F), 4), n.fired, n.placing, g === null ? '-' : `${q(g.x, 12)} ${q(g.y, 12)} ${q(g.life, 120)}`] : []),
          ].join()
          if (seen.has(key)) continue
          seen.add(key)
          next.push(n)
        }
      }
    }
    front = next
  }
  return { past: false, finished: front.length === 0, states: seen.size }
}

export interface RunResult {
  readonly tries: number
  readonly past: number
}

/** `grain` is the frames between two places of the jump; `clocks` the frames at which the try begins, for a moving wall. */
export function runPast(w: Without, { grain = 3, clocks = [0], startCol = (w.from + w.to) / 2 } = {}): RunResult {
  const map = parseLevel(w.rows)
  let tries = 0
  let past = 0
  const tryOne = (at: number, first: string, run: string, wait: number, ghost: number, jumpAt: number, again: number): void => {
    const sim = createSim(map, NO_ASSISTS, { warp: w.warp, oneEcho: true })
    sim.frames = at
    place(sim, startCol * TILE, w)
    const held: Held = { jump: false, echo: false, echoF: 0 }
    const back = first === 'l' ? 'r' : 'l'
    tries++
    const go = (frames: number, keys: (f: number) => string): boolean => {
      for (let f = 0; f < frames; f++) {
        press(sim, keys(f), held)
        if (hurt(sim, w) || w.idea(sim)) return false
        if (w.past(sim)) {
          past++
          return false
        }
      }
      return true
    }
    if (!go(75, (f) => `${first}${run}${ghost >= 0 && f >= ghost && f < ghost + 20 ? 'j' : ''}${f === ghost + 12 ? 'c' : ''}`)) return
    if (!go(wait, () => '')) return
    if (!go(jumpAt, () => `${back}${run}`)) return
    if (!go(30, () => `${back}${run}j`)) return
    if (!go(again, () => `${back}${run}`)) return
    go(90, (f) => `${back}${run}${f % 46 < 30 ? 'j' : ''}`)
  }
  for (const at of clocks) for (const run of ['', 's']) for (const first of ['l', 'r']) for (const wait of [0, 40, 90, 180])
    for (const ghost of [-100, 0, 10, 25]) for (let jumpAt = 0; jumpAt <= 60; jumpAt += grain) for (const again of [0, 14, 30]) tryOne(at, first, run, wait, ghost, jumpAt, again)
  return { tries, past }
}
