// The crossings of `test-ferrier` tried by key presses through the real step, for its sweeps: run to the
// pier's edge, jump, leave an Echo, ride it, hop off. The player aims as a person does: he steers over the
// middle of his Echo and holds the way he wants to go.

import { createFerryField } from '../../boss/ferry-field.ts'
import { FERRY_DECK_Y, FERRY_FLAG_COLS, FERRY_LAMP_PX, ferryPhase } from '../../boss/ferry.ts'
import { createSim, stepSim, type SimInput, type SimState } from '../../game/sim.ts'
import { PLAYER_W, SMALL_H, SUPER_H, TILE } from '../../physics/constants.ts'
import { parseLevel } from '../../physics/tilemap.ts'
import { flagRules } from '../level-rules.ts'
import { CARGO_INDEX, FERRIER_ROOM, LEVEL_META, LEVEL_ROWS } from './test-ferrier.level.ts'

export const FERRIER_MAP = parseLevel(LEVEL_ROWS)
export const IDLE: SimInput = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false }

export type EchoKind = 'none' | 'standing' | 'slow' | 'fast'

export interface Crossing {
  readonly round: 1 | 2
  readonly echo: EchoKind
  /** The run key on the pier and in the jump, and a run meter that is full already. */
  readonly sprint: boolean
  readonly full: boolean
  readonly tall: boolean
  /** Frames after he has come to the last 6 px of the pier. */
  readonly late: number
  /** Frames he holds jump, the frame of the Echo's press after the jump, and the hop after the landing on it. */
  readonly hold: number
  readonly echoAt: number
  readonly hopAt: number
  /** He leans forward in the last frames before the hop. */
  readonly steer: boolean
  /** Tiles of run-up; from the round's flag when absent. */
  readonly runUp?: number
  readonly longEcho?: boolean
}

export interface Landed {
  readonly sim: SimState
  /** Frames from the jump and from the Echo's press to her deck. */
  readonly fromJump: number
  readonly fromEcho: number
}

/** A fresh room with Pip standing at a round's flag. `standing` turns the moving Echo off. */
export function ferrierSim(round: 0 | 1 | 2, options: { tall?: boolean; standing?: boolean; longEcho?: boolean; x?: number } = {}): SimState {
  const rules = { ...flagRules(LEVEL_META), boss: createFerryField() }
  if (options.standing === true) rules.momentumEcho = false
  const assists = { recharge: false, invincible: false, longEcho: options.longEcho === true, skip: false }
  const sim = createSim(FERRIER_MAP, assists, rules)
  sim.power = options.tall === true ? 'super' : 'small'
  sim.player.h = options.tall === true ? SUPER_H : SMALL_H
  sim.player.x = options.x ?? FERRY_FLAG_COLS[round] * TILE + 2
  sim.player.y = FERRY_DECK_Y - sim.player.h
  sim.respawn = { x: FERRY_FLAG_COLS[round] * TILE, y: FERRY_DECK_Y - TILE }
  return sim
}

/** Try one crossing; null when he does not come to stand on her deck. `reuse` runs it on a fight already under way. */
export function cross(p: Crossing, limit = 700, each?: (sim: SimState) => void, reuse?: SimState): Landed | null {
  const edge = ((p.round === 1 ? FERRIER_ROOM.pierB[1] : FERRIER_ROOM.pierC[1]) + 1) * TILE
  // From beside the midpoint flag, or it would make a small Pip Super.
  const x = p.runUp !== undefined ? edge - p.runUp * TILE : (FERRY_FLAG_COLS[p.round] + 1) * TILE + 1
  const sim = reuse ?? ferrierSim(p.round, { tall: p.tall, standing: p.echo === 'standing', longEcho: p.longEcho, x })
  if (reuse !== undefined) {
    sim.player.x = x
    sim.player.y = FERRY_DECK_Y - sim.player.h
    sim.player.vx = 0
    sim.player.vy = 0
  }
  if (p.full) sim.player.meter = 112
  let mark = -1
  let launch = -1
  let pressed = -1
  let landed = -1
  for (let f = 0; f < limit; f++) {
    const q = sim.player
    const echo = sim.field.echoes.at(-1)
    let right = f >= 3
    let left = false
    let sprint = p.sprint
    let jump = false
    let jumpPressed = false
    let echoPressed = false
    if (launch < 0) {
      if (mark < 0 && q.x + PLAYER_W >= edge - 6) mark = f
      if (mark >= 0 && f >= mark + p.late) {
        launch = f
        jump = jumpPressed = true
      }
    } else if (landed < 0) {
      const t = f - launch
      jump = t < p.hold
      if (p.echo !== 'none' && t === p.echoAt) {
        echoPressed = true
        sprint = p.echo === 'fast'
        pressed = f
      } else if (pressed >= 0 && echo !== undefined) {
        const off = echo.x + 16 - (q.x + 6) + ((echo.vx ?? 0) - q.vx) * 8
        right = off > 2
        left = off < -2
        jump = false
      }
    } else {
      const u = f - landed
      if (u < p.hopAt && echo !== undefined) {
        const off = echo.x + 16 - (q.x + 6) - q.vx * 8
        right = off > 2
        left = off < -2
        if (p.steer && u > p.hopAt - 12) {
          right = true
          left = false
        }
      } else {
        right = true
        jump = u < p.hopAt + 30
        jumpPressed = u === p.hopAt
      }
    }
    stepSim(sim, { left, right, sprint, jump, jumpPressed, echoPressed })
    each?.(sim)
    if (sim.deaths > 0) return null
    if (launch >= 0 && f > launch + 2) {
      if (sim.cargoRiding === CARGO_INDEX.ferry) return { sim, fromJump: f - launch, fromEcho: f - pressed }
      if (landed < 0 && sim.player.grounded && pressed >= 0) landed = f
    }
  }
  return null
}

const HOPS = [0, 2, 6, 14, 24, 36, 48, 60, 72, 84, 96, 108, 120, 135, 150, 170, 190] as const

/** Every way to cross that a sweep tries with one kind of Echo. */
export function* crossings(round: 1 | 2, echo: EchoKind, longEcho = false): Generator<Crossing> {
  for (const sprint of [false, true]) {
    for (const full of sprint ? [false, true] : [false]) {
      for (const tall of [false, true]) {
        for (const late of [0, 4, 8]) {
          for (const hold of [8, 16, 40]) {
            const base = { round, echo, sprint, full, tall, late, hold, longEcho }
            if (echo === 'none') {
              yield { ...base, echoAt: 0, hopAt: 0, steer: false }
              continue
            }
            for (const echoAt of [8, 14, 20, 26, 32, 38, 44]) {
              for (const hopAt of HOPS) for (const steer of [false, true]) yield { ...base, echoAt, hopAt, steer }
            }
          }
        }
      }
    }
  }
}

export interface TakeOff {
  readonly late: number
  readonly echoAt: number
  /** The longest run of hop frames that all land within the limit, in frames from first to last. */
  readonly windowF: number
  readonly firstHop: number
  readonly slowest: number
}

/** The 24 take-offs of the concept: three moments at the edge, eight for the Echo. */
export function takeOffs(base: Omit<Crossing, 'late' | 'echoAt' | 'hopAt' | 'steer' | 'hold' | 'full'>, within = 180, every = 4): TakeOff[] {
  const out: TakeOff[] = []
  for (const late of [0, 4, 8]) {
    for (let echoAt = 10; echoAt <= 38; echoAt += 4) {
      let best = { windowF: -1, firstHop: -1, slowest: 0 }
      let from = -1
      let slowest = 0
      for (let hopAt = 0; hopAt <= 220; hopAt += every) {
        const won = cross({ ...base, full: false, hold: 40, steer: true, late, echoAt, hopAt }, 460)
        if (won === null || won.fromEcho > within) {
          from = -1
          slowest = 0
          continue
        }
        if (from < 0) from = hopAt
        slowest = Math.max(slowest, won.fromEcho)
        if (hopAt - from > best.windowF) best = { windowF: hopAt - from, firstHop: from, slowest }
      }
      out.push({ late, echoAt, ...best })
    }
  }
  return out
}

/** The state a player of the whole room keeps between two frames. */
interface Player {
  launch: number
  hopped: boolean
  /** He has seen the crate or the barrel go by and runs for the boiler. */
  go: boolean
}

/**
 * A careful player of the whole room, one input per call: he waits at the stern until what is thrown has gone
 * by, then runs and jumps on the lamp. In round 2 he leaves his Echo without the run key, in round 3 with it.
 */
export function carefulPlayer(sim: SimState): () => SimInput {
  const ferry = sim.cargo.cargo[CARGO_INDEX.ferry]
  const box = sim.cargo.cargo[CARGO_INDEX.container]
  const fight = sim.boss as ReturnType<typeof createFerryField>
  const m: Player = { launch: -1, hopped: false, go: false }
  let tries = 0
  const towards = (off: number): Partial<SimInput> => ({ right: off > 2, left: off < -2 })
  return () => {
    // A death and a finished round both put him at a flag, to start afresh.
    if (sim.deaths + fight.state.round !== tries) {
      tries = sim.deaths + fight.state.round
      Object.assign(m, { launch: -1, hopped: false, go: false })
    }
    const p = sim.player
    const round = fight.state.round
    const deck = p.x - ferry.x
    const act = (i: Partial<SimInput>): SimInput => ({ ...IDLE, ...i })
    if (sim.cargoRiding === CARGO_INDEX.ferry) {
      m.launch = -1
      const phase = ferryPhase(fight.state)
      if (!m.go) {
        m.go = phase === 'wreck' || (phase === 'rest' && fight.state.attackF > 0)
        return act(m.go ? { right: true } : towards(24 - deck - p.vx * 12))
      }
      return act({ right: true, jump: deck > 100, jumpPressed: deck > 100 })
    }
    if (m.go) return act({ ...towards(FERRY_LAMP_PX - 6 - deck - (p.vx - (ferry.x - ferry.prevX)) * 4), jump: p.vy < 0 })
    if (round === 0) {
      if (sim.cargoRiding !== CARGO_INDEX.container) return act({ right: true })
      // He stands in the container's middle until it lies at her stern.
      return act(box.callState === 2 ? { right: true } : towards(box.x + 42 - p.x - p.vx * 10))
    }
    if (ferry.passing || fight.state.flightF >= 0) return act({})
    const edge = ((round === 1 ? FERRIER_ROOM.pierB[1] : FERRIER_ROOM.pierC[1]) + 1) * TILE
    const sprint = round === 2
    if (m.launch < 0) {
      if (!p.grounded || p.x + PLAYER_W < edge) return act({ right: true, sprint })
      m.launch = sim.frames
      return act({ right: true, sprint, jump: true, jumpPressed: true })
    }
    const t = sim.frames - m.launch
    if (t < 30) return act({ right: true, sprint, jump: t < 26 })
    if (t === 30) return act({ right: true, sprint, echoPressed: true })
    const echo = sim.field.echoes.at(-1)
    if (!m.hopped && echo !== undefined) {
      if (p.grounded && ferry.x - p.x < 24) {
        m.hopped = true
        return act({ right: true, sprint, jump: true, jumpPressed: true })
      }
      // On the Echo he lets go of the keys: it grips, and he rides.
      return p.grounded ? act({ sprint }) : act(towards(echo.x + 10 - p.x + ((echo.vx ?? 0) - p.vx) * 8))
    }
    return act(towards(30 - deck - (p.vx - (ferry.x - ferry.prevX)) * 6))
  }
}

/** The careful player's run from the spawn, or from a round's flag. `each` sees every step. */
export function playRoom(round: 0 | 1 | 2 = 0, options: { standing?: boolean; limit?: number; each?: (sim: SimState) => void } = {}): { sim: SimState; inputs: SimInput[] } {
  const sim = ferrierSim(round, { standing: options.standing, x: round === 0 ? 2 * TILE : undefined })
  const player = carefulPlayer(sim)
  const inputs: SimInput[] = []
  while (!sim.goalReached && inputs.length < (options.limit ?? 4000)) {
    const input = player()
    inputs.push(input)
    stepSim(sim, input)
    options.each?.(sim)
  }
  return { sim, inputs }
}
