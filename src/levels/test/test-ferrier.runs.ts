// The crossings of `test-ferrier` tried by key presses through the real step, for its sweeps: run to the
// pier's edge, jump, leave an Echo, ride it, hop off. The player aims as a person does: he steers over the
// middle of his Echo and holds the way he wants to go.

import { createFerryField, type FerryField } from '../../boss/ferry-field.ts'
import { carefulPlayer } from '../../boss/ferry.autopilot.ts'
import { FERRY_DECK_Y, FERRY_FLAG_COLS, FERRY_LAMP_PX, ferryLampLit } from '../../boss/ferry.ts'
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

export interface Arrival {
  readonly sim: SimState
  /** He is on an Echo over her deck, not yet on the deck itself. */
  readonly onEcho: boolean
  readonly frame: number
}

/**
 * Try one round-3 crossing; the fight at the first frame Pip is on the ferry: standing on her deck, or
 * grounded on an Echo over it (which is how a fast Echo can carry him to her boiler). Null when the
 * crossing never comes to her or he dies on the way.
 */
export function arriveAt(p: Crossing, limit = 600): Arrival | null {
  const edge = (FERRIER_ROOM.pierC[1] + 1) * TILE
  const x = p.runUp !== undefined ? edge - p.runUp * TILE : (FERRY_FLAG_COLS[p.round] + 1) * TILE + 1
  const sim = ferrierSim(p.round, { tall: p.tall, standing: p.echo === 'standing', longEcho: p.longEcho, x })
  if (p.full) sim.player.meter = 112
  let mark = -1
  let launch = -1
  let pressed = -1
  let landed = -1
  const ship = (): (typeof sim.cargo.cargo)[number] => sim.cargo.cargo[CARGO_INDEX.ferry]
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
    if (sim.deaths > 0) return null
    if (launch >= 0 && f > launch + 2) {
      const her = ship()
      const middle = sim.player.x + PLAYER_W / 2
      const over = !her.passing && middle > her.x && middle < her.x + her.w && Math.abs(sim.player.y + sim.player.h - FERRY_DECK_Y) < 120
      if (sim.cargoRiding === CARGO_INDEX.ferry || (over && sim.player.grounded)) {
        return { sim, onEcho: sim.cargoRiding !== CARGO_INDEX.ferry, frame: sim.frames }
      }
      if (landed < 0 && sim.player.grounded && pressed >= 0) landed = f
    }
  }
  return null
}

/**
 * A careful player from the moment he is on her: off an Echo and back to the stern, where nothing reaches,
 * until the lamp is lit; then the run and the jump onto it. In the chase the lamp lights only once one
 * whole attack has passed.
 */
export function carefulFrom(sim: SimState): () => SimInput {
  return () => {
    const p = sim.player
    const fight = sim.boss as FerryField
    const deck = p.x - fight.state.x
    const riding = sim.cargoRiding === CARGO_INDEX.ferry
    if (!ferryLampLit(fight.state)) {
      if (riding) return { ...IDLE, left: deck > 26, right: deck < 22, sprint: deck > 26 }
      // On an Echo or in the air over her: walk off it onto her deck.
      return { ...IDLE, right: true }
    }
    if (riding) return { ...IDLE, right: true, jump: deck > 100, jumpPressed: deck > 100 }
    return { ...IDLE, right: deck < FERRY_LAMP_PX - 6, left: deck > FERRY_LAMP_PX - 2, jump: p.vy < 0 }
  }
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

export { carefulPlayer }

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
