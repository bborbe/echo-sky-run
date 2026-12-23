/**
 * A search for ways round the gulls and the water of `test-2-3`, through the whole game's fixed step, without a
 * moving Echo: with no Echo at all, or with Echoes that stand still, as a step.
 *
 * It is coarse, not a proof: keys are held `HOLD_F` frames at a time and states a few pixels apart count as one.
 * "Not found" means no way at that grain; "found" is a real way.
 */
import { createSim, stepSim, type SimInput, type SimRules, type SimState } from '../../game/sim.ts'
import { TILE } from '../../physics/constants.ts'
import { cloneSim } from '../../toolkit/reachability.ts'
import { IDLE, MAP } from './test-2-3-player.ts'

const HOLD_F = 8

export interface Search {
  /** Where he stands: his left edge in px and the row of the floor. */
  readonly x: number
  readonly row: number
  readonly tall: boolean
  /** Echoes that stand still may be left. */
  readonly standing: boolean
  /** The columns the search stays between. */
  readonly cols: readonly [number, number]
  readonly past: (sim: SimState) => boolean
  readonly maxStates?: number
  /** The rules to search under: the room's own, or for the control without a rule. */
  readonly rules: SimRules
}

export interface Found {
  readonly found: boolean
  /** True when every state was tried: only then does "not found" say anything at this grain. */
  readonly exhausted: boolean
  readonly states: number
}

interface Act {
  readonly keys: Partial<SimInput>
  readonly jump: boolean
  readonly echo: boolean
}

function actions(standing: boolean): Act[] {
  const out: Act[] = []
  for (const dir of [-1, 0, 1]) {
    for (const [jump, up] of [[false, false], [true, false], [false, true], [true, true]]) {
      for (const sprint of [false, true]) {
        const keys = { left: dir < 0, right: dir > 0, jump, up, sprint }
        out.push({ keys, jump, echo: false })
        if (standing && !up) out.push({ keys, jump, echo: true })
      }
    }
  }
  return out
}

function key(sim: SimState, jumping: boolean): string {
  const p = sim.player
  const e = sim.field.echoes[0]
  return [
    Math.round(p.x / 4), Math.round(p.y / 4), Math.round(p.vx), Math.round(p.vy), +p.climb, +p.climbLock, +p.grounded, +jumping,
    sim.field.airCharges, e === undefined ? '' : `${Math.round(e.x / 8)},${Math.round(e.y / 8)},${Math.ceil(e.life / 60)}`,
    sim.power, Math.ceil(sim.invuln / 30), Math.floor(p.meter / 56),
  ].join()
}

export function searchWayRound(o: Search): Found {
  const start = createSim(MAP, undefined, o.rules)
  if (o.tall) {
    start.power = 'super'
    start.player.h = 26
  }
  start.player.x = o.x
  start.player.y = o.row * TILE - start.player.h
  for (let f = 0; f < 10; f++) stepSim(start, IDLE)
  const acts = actions(o.standing)
  const seen = new Set([key(start, false)])
  const stack: { sim: SimState; jumping: boolean }[] = [{ sim: start, jumping: false }]
  const max = o.maxStates ?? 60_000
  while (stack.length > 0) {
    const node = stack.pop()!
    for (const act of acts) {
      if (act.echo && node.sim.field.airCharges === 0) continue
      const sim = cloneSim(node.sim)
      let ok = true
      for (let f = 0; f < HOLD_F && ok; f++) {
        const before = sim.field.echoes.length
        stepSim(sim, { ...IDLE, ...act.keys, jumpPressed: act.jump && !node.jumping && f === 0, echoPressed: act.echo && f === 0 })
        // A press that left nothing is the same as no press, and a moving Echo is not this search's business.
        if (act.echo && f === 0 && (sim.field.echoes.length === before || (sim.field.echoes.at(-1)!.vx ?? 0) !== 0)) ok = false
        const col = sim.player.x / TILE
        if (sim.deaths > node.sim.deaths || col < o.cols[0] || col > o.cols[1]) ok = false
        if (ok && o.past(sim)) return { found: true, exhausted: false, states: seen.size }
      }
      if (!ok) continue
      const k = key(sim, act.jump)
      if (seen.has(k)) continue
      seen.add(k)
      stack.push({ sim, jumping: act.jump })
    }
    if (seen.size > max) return { found: false, exhausted: false, states: seen.size }
  }
  return { found: false, exhausted: true, states: seen.size }
}
