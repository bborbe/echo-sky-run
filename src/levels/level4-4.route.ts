/**
 * Level 4-4's scripted routes. Eye of the Storm is the exam of World 4: it hands one Echo from force to force and
 * waits for a saw, a timed door, a fan, an eel and a flood, so the general rightward autopilot cannot play it. Its
 * routes are the room's own scripted player (`test/test-4-4-player.ts`), written here as a driver over the live sim.
 *
 * `runLevel44Route` is the careful one: it never presses the run key and stops before every hard spot. It is the
 * clear the medals, the preview and the tools read. `runLevel44FastRoute` is the expert's line: the run key held
 * through every walk and jump. `runLevel44CoinRoute` takes all three Relic Coins in one run. Every wait looks at
 * the thing it waits for: the saw, the door, the fan, the eel.
 *
 * Re-derive the moves after a change to the physics, a force, a force's clock or the layout.
 */

import { EEL_PERIOD_F, FAN_PERIOD_F, SAW_PERIOD_F } from '../game/forces.ts'
import type { SimInput, SimState } from '../game/sim.ts'
import { timedDoorOpen } from '../game/timed-door.ts'
import { PLAYER_W, TILE } from '../physics/constants.ts'
import { NO_INPUT } from '../physics/player.ts'
import type { AutopilotDriver } from '../autopilot-driver.ts'
import type { AutopilotRun } from '../toolkit/autopilot.ts'
import type { LevelToolkitProfile } from '../toolkit/level.ts'
import { LEVEL_4_4_ROWS, LEVEL_4_4_SECTION_BOUNDS, LEVEL_META } from './level4-4.level.ts'
import { profileRules } from './level-rules.ts'
import { driverRouteInputs, runWithDriver, type ScriptedRunOptions } from './scripted-route.ts'
import {
  BELT, BLOCK_ROW, FLOOD, FLOOR, GALLERY, GATE, HALL, LEDGE, LIFT, LOCH, OPEN_SKY, POOL, REST_END, RIM, SHAFT, STAIR, STEPS, STREAM, TUBE,
} from './test/test-4-4.level.ts'

/** One frame's keys, as a player presses them. */
interface Act {
  readonly left?: boolean
  readonly right?: boolean
  readonly jump?: boolean
  readonly jumpPressed?: boolean
  readonly sprint?: boolean
  readonly echoPressed?: boolean
}

type Script = Generator<SimInput, void, void>

const IDLE: SimInput = { ...NO_INPUT, echoPressed: false }

/**
 * The frames of a clock's cycle at which a step's jump works, measured with the room's own player
 * (`test/test-4-4-player.ts`) in both sizes and with and without the run key: the shaft's saw, the fan's lift, the
 * saw on the ledge, the eel before the switch, and the eel at the flood. The careful route waits for one fixed
 * frame; the expert's line takes the first frame of a window it arrives in.
 */
interface Window {
  readonly period: number
  readonly of: readonly (readonly [number, number])[]
}
const WINDOW = {
  shaft: { period: SAW_PERIOD_F, of: [[2, 85]] },
  lift: { period: FAN_PERIOD_F, of: [[176, 191]] },
  saw: { period: SAW_PERIOD_F, of: [[8, 140]] },
  stream: { period: EEL_PERIOD_F, of: [[0, 75], [201, 239]] },
  flood: { period: EEL_PERIOD_F, of: [[0, 42], [167, 239]] },
} as const satisfies Record<string, Window>

const inWindow = (frame: number, w: Window): boolean => {
  const t = ((frame % w.period) + w.period) % w.period
  return w.of.some(([lo, hi]) => t >= lo && t <= hi)
}

/** The player's options: the careful clear, the expert's line that holds the run key, and the all-coins run. */
export interface Level44Options {
  /** Hold the run key whenever he moves. */
  readonly run?: boolean
  /** Take all three Relic Coins on the way. */
  readonly coins?: boolean
}

/** The room's scripted player, driven frame by frame from the live sim: one input for each fixed step. */
export class Level44Player {
  readonly run: boolean
  readonly coins: boolean
  private script: Script | null = null
  /** He holds the jump key: before he can press it again he lets go of it for a frame. */
  private held = false
  private deaths = 0
  private halted = false
  /** Why the route stopped, when it did. */
  failure: string | null = null
  echoesPlaced = 0

  constructor(options: Level44Options = {}) {
    this.run = options.run === true
    this.coins = options.coins === true
  }

  /** The input for the next fixed step. A route that can go no further stops here and asks for nothing more. */
  input(sim: SimState): SimInput {
    if (this.halted) return IDLE
    if (sim.deaths !== this.deaths) {
      this.deaths = sim.deaths
      this.script = null
    }
    try {
      if (this.script === null) this.script = this.play(sim)
      const next = this.script.next()
      return next.done === true ? IDLE : next.value
    } catch (error) {
      this.halted = true
      this.failure = error instanceof Error ? error.message : String(error)
      return IDLE
    }
  }

  /** One frame with these keys; the same press rule as the room's player: a held jump key swallows the press. */
  private frame(wanted: Act): SimInput {
    const keys = wanted.jumpPressed === true && this.held ? { ...wanted, jump: false, jumpPressed: false } : wanted
    this.held = keys.jump === true
    const input: SimInput = { ...IDLE, ...keys }
    if (input.echoPressed === true) this.echoesPlaced += 1
    return input
  }

  private col(sim: SimState): number {
    return sim.player.x / TILE
  }

  private row(sim: SimState): number {
    return (sim.player.y + sim.player.h) / TILE
  }

  /** On the map's own ground, not on an Echo. */
  private onSolid(sim: SimState): boolean {
    return sim.player.grounded && !sim.player.onPlatform
  }

  private echoCol(sim: SimState): number {
    return (sim.field.echoes.at(-1)?.x ?? Number.NaN) / TILE
  }

  /** The keys that bring him to rest at the column, braking in time. */
  private steer(sim: SimState, col: number): Act {
    const p = sim.player
    const grip = p.onPlatform ? 3 : 0.125
    const ahead = col * TILE - p.x - (p.vx * Math.abs(p.vx)) / grip
    return { right: ahead > 1.5, left: ahead < -1.5 }
  }

  private *wait(frames: number): Script {
    for (let f = 0; f < frames; f++) yield this.frame({})
  }

  /** Step with `keys` until `done`, at most `limit` frames. */
  private *until(sim: SimState, what: string, done: () => boolean, keys: () => Act = () => ({}), limit = 600): Script {
    const deaths = sim.deaths
    for (let f = 0; f < limit; f++) {
      if (done()) return
      yield this.frame(keys())
      if (sim.deaths > deaths) throw new Error(`${what}: he died`)
    }
    throw new Error(`${what}: not after ${limit} frames, at ${this.col(sim).toFixed(2)},${this.row(sim).toFixed(2)}`)
  }

  /** Step until the level's own frame clock is at `call` of its `period`. */
  private *clock(sim: SimState, what: string, period: number, call: number, keys: () => Act = () => ({})): Script {
    yield* this.until(sim, what, () => sim.frames % period === call, keys)
  }

  /** Walk to the column (his left edge) and stand there. With the run key held he runs there. */
  private *walkTo(sim: SimState, col: number, limit = 1500): Script {
    yield* this.until(sim, `walk to ${col}`, () => Math.abs(sim.player.x - col * TILE) <= 3 && sim.player.vx === 0 && sim.player.grounded, () => ({ ...this.steer(sim, col), sprint: this.run }), limit)
  }

  /** Go right, or left, until his left edge has passed the column. */
  private *pass(sim: SimState, col: number, limit = 1500): Script {
    const right = this.col(sim) < col
    yield* this.until(sim, `pass ${col}`, () => (right ? this.col(sim) >= col : this.col(sim) <= col), () => ({ right, left: !right, sprint: this.run }), limit)
  }

  /** Jump and steer towards `col` in the air, holding jump for `hold` frames, with an Echo `echoAt` frames after the jump. */
  private *jump(sim: SimState, col: number, { hold = 40, echoAt = -1 }: { hold?: number; echoAt?: number } = {}): Script {
    const deaths = sim.deaths
    if (this.held) yield this.frame(this.steer(sim, col))
    for (let t = 0; t < 400; t++) {
      yield this.frame({ ...this.steer(sim, col), sprint: this.run, jump: t < hold, jumpPressed: t === 0, echoPressed: t === echoAt })
      if (sim.deaths > deaths) throw new Error(`jump to ${col}: he died`)
      if (t > 3 && sim.player.grounded) return
    }
    throw new Error(`jump to ${col}: never landed`)
  }

  /** A hop to the right: right held until his left edge reaches `col`, jump held for `hold` frames; ends on the ground or in the water. */
  private *hopTo(sim: SimState, col: number, hold = 30): Script {
    const deaths = sim.deaths
    if (this.held) yield this.frame({})
    for (let t = 0; t < 400; t++) {
      yield this.frame({ right: this.col(sim) < col, sprint: this.run, jump: t < hold, jumpPressed: t === 0 })
      if (sim.deaths > deaths) throw new Error('hop: he died')
      if (t > 3 && sim.player.grounded) return
      if (t > 3 && this.row(sim) >= POOL - 0.03 && this.col(sim) > STREAM.from) return
    }
    throw new Error('hop: never landed')
  }

  /** Press the Echo key; the Echo must appear. */
  private *echo(sim: SimState, keys: Act = {}): Script {
    const before = sim.field.echoes.length
    const charges = sim.field.airCharges
    yield this.frame({ ...keys, echoPressed: true })
    if (sim.field.echoes.length === before && sim.field.airCharges === charges) throw new Error(`no Echo at ${this.col(sim).toFixed(2)},${this.row(sim).toFixed(2)}`)
  }

  /** Step 1: an Echo in the shaft, up past the saw, and off at the top. */
  private *shaft(sim: SimState, { call = 50, echoAt = 22, at = SHAFT.from + 1.2, coin = false }: { call?: number; echoAt?: number; at?: number; coin?: boolean } = {}): Script {
    yield* this.walkTo(sim, at)
    if (this.run) yield* this.until(sim, 'the saw', () => inWindow(sim.frames, WINDOW.shaft))
    else yield* this.clock(sim, 'the saw', SAW_PERIOD_F, call)
    yield* this.jump(sim, at, { hold: 30, echoAt })
    if (this.onSolid(sim)) throw new Error('shaft: he missed his Echo')
    yield* this.until(sim, 'the ledge', () => this.row(sim) <= FLOOR, () => this.steer(sim, this.echoCol(sim) + 0.6), 240)
    if (coin) {
      yield* this.jump(sim, SHAFT.from - 2.4, { hold: 10 })
      yield* this.pass(sim, SHAFT.from - 2.6)
      yield* this.pass(sim, SHAFT.from - 1.5)
      yield* this.jump(sim, SHAFT.end + 1, { hold: 24 })
    } else yield* this.jump(sim, SHAFT.end + 1, { hold: 10 })
    if (!this.onSolid(sim) || this.col(sim) < SHAFT.end - 0.7) throw new Error('shaft: not on the ledge')
  }

  /** Step 2: against the belt to the door, and through when it opens. */
  private *belt(sim: SimState, { from = BELT.end - 0.8 }: { from?: number } = {}): Script {
    yield* this.until(sim, 'the door', () => this.col(sim) >= BELT.door + 1, () => ({ right: this.col(sim) < from || timedDoorOpen(sim.timedDoors[0], sim.frames) || this.col(sim) > BELT.end - 0.7 }), 500)
  }

  /** Step 3: from the bank up the chimney, over the gap on the wind, and along the belt to the ledge. */
  private *lift(sim: SimState, { call = 170, echoAt = 24, at = LIFT.from + 1.4, off = LIFT.ledge - 3 }: { call?: number; echoAt?: number; at?: number; off?: number } = {}): Script {
    if (this.row(sim) <= FLOOR) yield* this.walkTo(sim, LIFT.from - 1.2)
    if (this.run) yield* this.until(sim, 'the wind', () => inWindow(sim.frames, WINDOW.lift))
    else yield* this.clock(sim, 'the wind', FAN_PERIOD_F, call)
    yield* this.jump(sim, at, { hold: 30, echoAt })
    if (this.onSolid(sim)) throw new Error('lift: he missed his Echo')
    yield* this.until(sim, 'the top', () => this.row(sim) <= LIFT.top, () => this.steer(sim, this.echoCol(sim) + 0.6), 240)
    yield* this.overGap(sim, off)
    yield* this.overSaw(sim)
  }

  /** On his Echo to the ledge. */
  private *overGap(sim: SimState, off: number): Script {
    yield* this.until(sim, 'the ride', () => this.col(sim) >= off, () => this.steer(sim, this.echoCol(sim) + 1.2), 240)
    yield* this.jump(sim, LIFT.ledge + 0.5, { hold: 40 })
    if (this.row(sim) > LEDGE) throw new Error('lift: not on the ledge')
  }

  /** On the ledge: over the saw once it is in. */
  private *overSaw(sim: SimState, call = 50): Script {
    if (this.col(sim) < LIFT.saw) {
      yield* this.walkTo(sim, LIFT.saw - 1.6)
      if (this.run) yield* this.until(sim, 'the saw', () => inWindow(sim.frames, WINDOW.saw))
      else yield* this.clock(sim, 'the saw', SAW_PERIOD_F, call)
      yield* this.jump(sim, LIFT.sawEnd + 0.6, { hold: 14 })
    }
  }

  /** Step 4: on an Echo under the wall, and with it up out of the water. */
  private *loch(sim: SimState, { at = LOCH.from + 0.9, off = -1 }: { at?: number; off?: number } = {}): Script {
    if (this.row(sim) < LOCH.level) yield* this.until(sim, 'the bank', () => this.onSolid(sim) && this.row(sim) === LOCH.level, () => ({ right: true }), 500)
    if (this.col(sim) < LOCH.from + 0.4) yield* this.until(sim, 'the stream', () => this.col(sim) >= at && Math.abs(this.row(sim) - LOCH.level) < 0.03, () => this.steer(sim, at + 0.1), 200)
    yield* this.until(sim, 'the surface', () => (this.onSolid(sim) && this.row(sim) <= LOCH.level) || Math.abs(this.row(sim) - LOCH.level) < 0.03, () => ({}), 200)
    if (this.col(sim) > LOCH.wall - 0.8) {
      // Too far for it: swim on to the dry tiles.
      yield* this.walkTo(sim, LOCH.beach + 0.7)
      yield* this.jump(sim, LOCH.beach + 0.4, { hold: 30, echoAt: 20 })
    } else {
      yield* this.echo(sim)
      yield* this.until(sim, 'his Echo', () => sim.player.grounded, () => ({}), 40)
    }
    yield* this.until(sim, 'the lift', () => this.row(sim) <= FLOOR - off, () => this.steer(sim, this.echoCol(sim) + 1), 240)
    yield* this.jump(sim, LOCH.end + 1, { hold: 20 })
    if (!this.onSolid(sim) || this.row(sim) > FLOOR) throw new Error('loch: not on the bank')
  }

  /** Step 5's coin: up from an Echo. */
  private *restCoin(sim: SimState): Script {
    const before = sim.relicCoins.collected
    yield* this.walkTo(sim, LOCH.end + 3.6)
    yield* this.jump(sim, LOCH.end + 4, { hold: 30, echoAt: 20 })
    yield* this.jump(sim, LOCH.end + 4.2, { hold: 40 })
    yield* this.until(sim, 'the floor', () => this.onSolid(sim), () => this.steer(sim, LOCH.end + 6))
    if (sim.relicCoins.collected === before) throw new Error('he missed the coin')
  }

  /** Step 6: the Echo into the stream, back onto the step, up and through the gate. */
  private *stream(sim: SimState, { call = 0, at = STREAM.from + 1, late = 0 }: { call?: number; at?: number; late?: number } = {}): Script {
    // From the way in he walks to the step and hops at the bank; who bumps the gallery's underside lands on the step and hops again.
    // From the gallery he walks off its edge and drops onto the bank.
    const onBank = (): boolean => this.onSolid(sim) && this.row(sim) === POOL && this.col(sim) > STREAM.edge
    if (this.row(sim) > POOL && this.col(sim) < STREAM.edge) {
      for (let hop = 0; hop < 4 && !onBank(); hop++) {
        if (this.col(sim) < STREAM.edge - 0.9) yield* this.until(sim, 'the step', () => this.col(sim) >= STREAM.edge - 0.9, () => ({ right: true }), 400)
        yield* this.hopTo(sim, STREAM.edge + 1.4, 10)
      }
      if (!onBank()) throw new Error('stream: not on the bank')
    } else {
      yield* this.until(sim, 'the bank', onBank, () => ({ right: this.col(sim) < STREAM.edge + 1.4, left: this.col(sim) > STREAM.from - 0.9 }), 400)
    }
    yield* this.walkTo(sim, STREAM.from - 0.9)
    if (this.run) yield* this.until(sim, 'the eel', () => inWindow(sim.frames, WINDOW.stream))
    else yield* this.clock(sim, 'the eel', EEL_PERIOD_F, call)
    yield* this.until(sim, 'the stream', () => this.col(sim) >= at && this.row(sim) >= POOL - 0.03, () => this.steer(sim, at + 0.1), 200)
    yield* this.echo(sim)
    yield* this.until(sim, 'his Echo', () => sim.player.grounded, () => ({}), 30)
    yield* this.wait(late)
    const t0 = sim.frames
    // Off the Echo to the bank, or into the water before it; and with a second jump onto the gallery.
    yield* this.until(sim, 'the bank', () => sim.frames > t0 + 4 && this.onSolid(sim), () => ({ left: true, sprint: this.run, jump: sim.frames < t0 + 14, jumpPressed: sim.frames === t0 }), 300)
    yield* this.until(sim, 'the gallery', () => this.onSolid(sim) && this.row(sim) <= GALLERY, () => ({ left: true, sprint: this.run, jump: true, jumpPressed: this.onSolid(sim) }), 200)
    yield* this.until(sim, 'the gate', () => this.col(sim) < GATE - 0.8, () => ({ left: true, sprint: this.run }), 200)
  }

  /** Behind the gate: up the step and into the hall. */
  private *stair(sim: SimState): Script {
    // Straight up through both boards, and off to the right: a clean hop from wherever he stands, again if a board took him.
    for (let hop = 0; hop < 6 && !(this.onSolid(sim) && this.row(sim) <= HALL); hop++) {
      yield* this.jump(sim, STAIR.hall + 0.6, { hold: 30 })
      yield* this.wait(1)
    }
    if (!(this.onSolid(sim) && this.row(sim) <= HALL)) throw new Error('stair: not in the hall')
  }

  /** Step 7's coin: up from an Echo. */
  private *hallCoin(sim: SimState): Script {
    yield* this.walkTo(sim, 97.6)
    yield* this.jump(sim, 98, { hold: 30, echoAt: 20 })
    yield* this.jump(sim, 98.2, { hold: 40 })
    yield* this.until(sim, 'the floor', () => this.onSolid(sim), () => this.steer(sim, 100))
  }

  /** Step 8: up the stairs and out to the rim. */
  private *out(sim: SimState): Script {
    if (this.row(sim) === HALL) {
      yield* this.walkTo(sim, STEPS.from - 1.8)
      yield* this.jump(sim, STEPS.from + 0.8, { hold: 30 })
    }
    if (this.row(sim) === HALL - 3) yield* this.jump(sim, STEPS.second + 0.8, { hold: 30 })
    if (this.row(sim) > RIM) yield* this.jump(sim, STEPS.rim + 0.8, { hold: 30 })
    yield* this.pass(sim, STEPS.rim + 0.8)
    if (this.row(sim) > RIM) throw new Error('out: not on the rim')
  }

  /** Step 8: an Echo into the flood, over the block, past the eel, and off at the brink. */
  private *flood(sim: SimState, { call = 230, at = FLOOD.from + 0.8, hold = 16, late = 0, out = 22, off = OPEN_SKY + 0.1 }: { call?: number; at?: number; hold?: number; late?: number; out?: number; off?: number } = {}): Script {
    yield* this.walkTo(sim, TUBE.from - 1)
    if (this.run) yield* this.until(sim, 'the eel', () => inWindow(sim.frames, WINDOW.flood))
    else yield* this.clock(sim, 'the eel', EEL_PERIOD_F, call)
    yield* this.until(sim, 'the flood', () => this.col(sim) >= at && this.row(sim) >= RIM - 0.03, () => this.steer(sim, at + 0.1), 200)
    yield* this.echo(sim)
    yield* this.until(sim, 'his Echo', () => sim.player.grounded, () => ({}), 30)
    yield* this.until(sim, 'the block', () => sim.player.x + PLAYER_W >= FLOOD.block * TILE - 0.01, () => ({ right: true }), 90)
    for (let f = 0; f < late; f++) yield this.frame({ right: true })
    const [echo] = sim.field.echoes.slice(-1)
    yield* this.jump(sim, FLOOD.block + 0.3, { hold })
    if (this.row(sim) !== BLOCK_ROW) throw new Error('flood: not on the block')
    yield* this.until(sim, 'the Echo', () => echo.x + echo.w >= FLOOD.blockEnd * TILE + out, () => this.steer(sim, FLOOD.blockEnd - 0.6), 120)
    yield* this.until(sim, 'down again', () => this.row(sim) > BLOCK_ROW + 1 && sim.player.grounded, () => ({ right: this.col(sim) < FLOOD.blockEnd + 0.02 }), 60)
    if (!sim.player.onPlatform) throw new Error('flood: he missed his Echo')
    yield* this.until(sim, 'the brink', () => this.col(sim) >= off, () => this.steer(sim, this.echoCol(sim) + 1.2), 200)
    yield* this.jump(sim, FLOOD.far + 1, { hold: 40 })
    if (!this.onSolid(sim) || this.row(sim) > RIM || this.col(sim) < FLOOD.far - 1) throw new Error('flood: not on the far bank')
  }

  /** Back below the flood, and up at the rim. */
  private *underFlood(sim: SimState): Script {
    if (this.col(sim) >= FLOOD.from - 0.5 && this.row(sim) < RIM + 3) yield* this.until(sim, 'the rim', () => this.onSolid(sim) && this.row(sim) <= RIM, () => ({ left: true }), 300)
    yield* this.until(sim, 'the rim', () => this.onSolid(sim) && this.row(sim) <= RIM, () => (this.row(sim) < RIM + 0.8 ? { left: true } : this.steer(sim, TUBE.from + 0.6)), 900)
  }

  /** From the spawn to the flag: every step in order. */
  private *play(sim: SimState): Script {
    const coins = this.coins
    if (this.col(sim) < SHAFT.end - 0.7 && this.row(sim) > FLOOR) yield* this.shaft(sim, { coin: coins })
    else if (this.col(sim) < SHAFT.from) {
      yield* this.walkTo(sim, SHAFT.from - 2.6)
      yield* this.pass(sim, SHAFT.from - 1.5)
      yield* this.jump(sim, SHAFT.end + 1, { hold: 24 })
    }
    if (this.col(sim) < BELT.door) yield* this.belt(sim)
    if (this.col(sim) < LIFT.ledge && this.col(sim) > LIFT.belt - 0.7 && this.row(sim) > LIFT.top && this.row(sim) <= LIFT.run) {
      yield* this.fromBelt(sim, LIFT.ledge - 3)
      yield* this.overSaw(sim)
    } else if (this.col(sim) < LIFT.belt && this.row(sim) > LEDGE) {
      if (this.row(sim) > FLOOR && this.col(sim) > LIFT.wall - 0.8) yield* this.walkTo(sim, LIFT.from + 1.4)
      if (this.row(sim) > FLOOR) yield* this.jump(sim, LIFT.from - 1.2, { hold: 40 })
      yield* this.lift(sim)
    } else if (this.row(sim) === LEDGE && this.col(sim) < LIFT.down) yield* this.overSaw(sim)
    if (this.col(sim) < LOCH.end - 0.7) yield* this.loch(sim)
    // On the gallery's side of the gate, or on the step behind it.
    const behind = this.col(sim) < GATE - 0.7 && this.col(sim) > STAIR.from - 0.1 && this.row(sim) <= GALLERY
    if (coins && this.col(sim) < REST_END && this.row(sim) === FLOOR) yield* this.restCoin(sim)
    const below = this.row(sim) > HALL && this.col(sim) < STREAM.end
    if (below && !behind) {
      if (this.col(sim) >= STREAM.from) yield* this.until(sim, 'the bank', () => this.onSolid(sim) && this.col(sim) < STREAM.from, () => ({ left: true }), 400)
      yield* this.stream(sim)
    }
    if (below) yield* this.stair(sim)
    if (coins && this.col(sim) < 97) yield* this.hallCoin(sim)
    if (this.col(sim) < STEPS.rim - 0.7) yield* this.out(sim)
    // On top of the roof: over it, and down at the brink.
    if (this.row(sim) <= RIM - 3 && this.col(sim) < FLOOD.end) yield* this.until(sim, 'down from the roof', () => this.row(sim) > RIM, () => ({ right: this.col(sim) < FLOOD.end + 1, jump: this.col(sim) < FLOOD.from, jumpPressed: this.onSolid(sim) && this.col(sim) < FLOOD.from }), 500)
    if (this.row(sim) > BLOCK_ROW && this.col(sim) > FLOOD.block && this.col(sim) < FLOOD.end) yield* this.until(sim, 'the brink', () => this.row(sim) > RIM + 3, () => ({ right: true }), 300)
    if (this.col(sim) > TUBE.from - 0.7 && this.col(sim) < FLOOD.far && this.row(sim) > BLOCK_ROW) yield* this.underFlood(sim)
    if (this.col(sim) < FLOOD.far - 0.8) yield* this.flood(sim)
    yield* this.until(sim, 'the flag', () => sim.goalReached, () => ({ right: this.col(sim) < FLOOD.far + 2, left: this.col(sim) > FLOOD.far + 2.6, sprint: this.run }), 300)
  }

  /** A fresh Echo over the belt, which takes both on. */
  private *fromBelt(sim: SimState, off: number): Script {
    yield* this.jump(sim, LIFT.belt + 1.4, { hold: 30, echoAt: 22 })
    if (this.onSolid(sim)) throw new Error('lift: he missed his second Echo')
    yield* this.overGap(sim, off)
  }
}

/** The careful clear: never the run key. */
const CAREFUL: Level44Options = {}
/** The expert's line: the run key held through every walk and jump. */
const FAST: Level44Options = { run: true }
/** All three Relic Coins in one run. */
const COINS: Level44Options = { coins: true }

/** The fast route's measured clear, in frames. */
export const LEVEL_4_4_FAST_FRAMES = 2308

/** The toolkit profile the routes run against: the level's own rows, rules and declared section bounds. */
export const LEVEL_4_4_PROFILE: LevelToolkitProfile = {
  id: '4-4',
  rows: LEVEL_4_4_ROWS,
  // The level's first Echo is the one in the shaft.
  echoAtX: (SHAFT.from + 1.2) * TILE,
  sectionBounds: LEVEL_4_4_SECTION_BOUNDS,
  rules: profileRules(LEVEL_META),
}

/** A fresh driver for one run of the room's player with `options`. */
function level44Driver(options: Level44Options): AutopilotDriver {
  let player = new Level44Player(options)
  return {
    input(sim: SimState): SimInput {
      return player.input(sim)
    },
    reset(): void {
      player = new Level44Player(options)
    },
    get echoPlaced(): boolean {
      return player.echoesPlaced > 0
    },
    get echoesPlaced(): number {
      return player.echoesPlaced
    },
  }
}

/** A stateful driver for one careful run: the preview, `?autopilot=1` and the tests all use this. */
export function createLevel44RouteDriver(): AutopilotDriver {
  return level44Driver(CAREFUL)
}

/** A stateful driver for one fast run. */
export function createLevel44FastRouteDriver(): AutopilotDriver {
  return level44Driver(FAST)
}

/** Play 4-4 along the careful route through the real `stepSim`, recording take-offs for the toolkit. */
export function runLevel44Route(options: Partial<ScriptedRunOptions> = {}): AutopilotRun {
  return runWithDriver(level44Driver(CAREFUL), { rows: LEVEL_4_4_ROWS, rules: LEVEL_4_4_PROFILE.rules, ...options })
}

/** Play 4-4 along the expert's line. */
export function runLevel44FastRoute(options: Partial<ScriptedRunOptions> = {}): AutopilotRun {
  return runWithDriver(level44Driver(FAST), { rows: LEVEL_4_4_ROWS, rules: LEVEL_4_4_PROFILE.rules, ...options })
}

/** Play 4-4's coin route on the populated level: all three Relic Coins in one run. */
export function runLevel44CoinRoute(options: Partial<ScriptedRunOptions> = {}): AutopilotRun {
  return runWithDriver(level44Driver(COINS), { rows: LEVEL_4_4_ROWS, rules: LEVEL_4_4_PROFILE.rules, ...options })
}

/** The careful route's per-frame input stream, recorded through the real step, for replays and the browser. */
export function level44RouteInputs(rows: readonly string[] = LEVEL_4_4_ROWS): SimInput[] {
  return driverRouteInputs(level44Driver(CAREFUL), rows, LEVEL_4_4_PROFILE.rules)
}
