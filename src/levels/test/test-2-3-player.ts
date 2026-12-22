/**
 * A player for `test-2-3`: it plays the room through the real fixed step with key presses alone, and keeps
 * every key it pressed. The camera follows on every step, so a head out of the picture is seen.
 */
import { createSim, stepSim, type SimInput, type SimRules, type SimState } from '../../game/sim.ts'
import { NO_INPUT } from '../../physics/player.ts'
import { PLAYER_W, TILE } from '../../physics/constants.ts'
import { parseLevel } from '../../physics/tilemap.ts'
import { Camera, VIEW_H, logicalViewWidth } from '../../render/camera.ts'
import { cloneSim } from '../../toolkit/reachability.ts'
import { profileRules } from '../level-rules.ts'
import {
  BOT, BOT_DECK_ROW, CARGO_INDEX, DOCK_ROW, GULL_DOCK_ROW, HATCH, LEVEL_META, LEVEL_ROWS, MOMENT, QUAY_ROW, RIDE, RIDE_DECK_ROW,
  SHIP, SHIP_ROW, STACK_ROW, BOOM_ROW,
} from './test-2-3.level.ts'

export const MAP = parseLevel(LEVEL_ROWS)
export const RULES: SimRules = profileRules(LEVEL_META)
export const IDLE: SimInput = { ...NO_INPUT, echoPressed: false }
export type Keys = Partial<SimInput>

/** The x that puts his box in the middle of a column. */
export const mid = (col: number): number => col * TILE + (TILE - PLAYER_W) / 2
export const feet = ({ player: p }: SimState): number => p.y + p.h

/** A run: the sim, the camera that follows it, and every key of every frame. */
export class Run {
  readonly camera = new Camera()
  readonly keys: SimInput[] = []
  outOfPicture = 0
  /** Frames on which his hit window was open: a hit was taken. */
  hurtF = 0
  readonly sim: SimState

  constructor(sim: SimState = createSim(MAP, undefined, RULES)) {
    this.sim = sim
    this.camera.setViewWidth(logicalViewWidth(1920, 1080))
  }

  step(keys: Keys = {}): void {
    const input = { ...IDLE, ...keys }
    this.keys.push(input)
    stepSim(this.sim, input)
    const p = this.sim.player
    this.camera.update(p.x, p.y, p.h, MAP.cols * TILE, MAP.rows * TILE, p.vx, p.grounded)
    if (p.y < this.camera.y || p.y + p.h > this.camera.y + VIEW_H) this.outOfPicture += 1
    if (this.sim.invuln > 0) this.hurtF += 1
  }

  /** Press `keys` until `done`, at most `most` frames. False when it never came true. */
  until(done: () => boolean, keys: Keys | (() => Keys), most = 600): boolean {
    for (let f = 0; f < most; f++) {
      if (done()) return true
      this.step(typeof keys === 'function' ? keys() : keys)
    }
    return done()
  }

  must(what: string, done: () => boolean, keys: Keys | (() => Keys), most = 600): void {
    const deaths = this.sim.deaths
    if (!this.until(() => done() || this.sim.deaths > deaths, keys, most) || this.sim.deaths > deaths) {
      const p = this.sim.player
      throw new Error(`${what}: at ${(p.x / TILE).toFixed(1)},${(feet(this.sim) / TILE).toFixed(1)} deaths ${this.sim.deaths}`)
    }
  }

  wait(frames: number, keys: Keys = {}): void {
    for (let f = 0; f < frames; f++) this.step(keys)
  }

  /** The keys that bring him to `x` and let him stop there. */
  toward(x: number): Keys {
    const p = this.sim.player
    const ahead = x - p.x - (p.vx * Math.abs(p.vx)) / 0.125
    return { right: ahead > 1.5, left: ahead < -1.5 }
  }

  /** Walk or run to `x` and stand there. */
  walkTo(x: number): void {
    const p = this.sim.player
    this.must(`walk to ${x}`, () => Math.abs(p.x - x) <= 2 && p.vx === 0 && p.grounded, () => this.toward(x))
  }

  /** Grab the net in front of him and climb until his feet are at `row`. */
  climbTo(row: number): void {
    this.must(`climb to ${row}`, () => this.sim.player.climb && feet(this.sim) <= row * TILE, { up: true })
  }

  /** Step off the top of a net onto the floor beside it. */
  stepOff(dir: 'left' | 'right'): void {
    const p = this.sim.player
    this.must('step off the net', () => p.grounded && !p.climb, { [dir]: true })
  }
}

/** Notes the frame, counted from the last Echo's press, on which `past` first holds in a run. */
export class Watched {
  private echoF = -1
  pastF = -1

  constructor(run: Run, past: (run: Run) => boolean) {
    const step = run.step.bind(run)
    run.step = (keys: Keys = {}): void => {
      step(keys)
      if (keys.echoPressed === true) this.echoF = run.keys.length
      if (this.echoF >= 0 && this.pastF < 0 && past(run)) this.pastF = run.keys.length - this.echoF
    }
  }
}

/** Put him down standing on the floor `row` at `x`, as if he had walked there. */
export function standingAt(x: number, row: number, tall = false): Run {
  const run = new Run()
  const { sim } = run
  if (tall) {
    sim.power = 'super'
    sim.player.h = 26
  }
  sim.player.x = x
  sim.player.y = row * TILE - sim.player.h
  run.wait(20)
  run.keys.length = 0
  return run
}

export interface Options {
  /** Take the coin of the beat on the way. */
  readonly coin?: boolean
}

export function beat1(run: Run): void {
  run.walkTo(mid(11) - 2)
  run.climbTo(STACK_ROW)
  run.stepOff('right')
  run.walkTo(mid(16))
}

export function beat2(run: Run, { coin = false }: Options = {}): void {
  const { sim } = run
  const p = sim.player
  const box = sim.cargo.cargo[CARGO_INDEX.container]
  run.must('off the stack', () => p.grounded && feet(sim) === DOCK_ROW * TILE, { right: true })
  run.walkTo(mid(24))
  run.climbTo(STACK_ROW)
  run.must('the container is home', () => box.x === 25 * TILE && box.prevX === box.x, {})
  run.must('onto the container', () => sim.cargoRiding === CARGO_INDEX.container, { right: true })
  if (coin) {
    run.must('under the coin', () => p.x >= 31 * TILE - 30, {}, 900)
    run.must('the coin', () => sim.relicCoins.collected === 1, (() => {
      let f = 0
      // The container goes on under him in the air: a few frames of right keep him over it.
      return () => ({ right: f < 14, jump: f < 30, jumpPressed: f++ === 0 })
    })(), 60)
    run.must('back on the container', () => p.grounded && sim.cargoRiding === CARGO_INDEX.container, {})
  }
  run.must('the far end', () => box.x === 33 * TILE, {}, 900)
  run.must('the second net', () => p.climb, () => ({ right: true, up: p.x > 37 * TILE - PLAYER_W + 2 }))
  run.climbTo(GULL_DOCK_ROW)
  run.stepOff('right')
  run.walkTo(mid(45))
}

/** The one gesture: jump, leave an Echo that glides off, and do something else. */
export interface Lure {
  /** Where he stands to jump. */
  readonly from: number
  /** Frames after the jump for the Echo. */
  readonly echoAt: number
  /** False leaves out the Echo: the same keys without the bait. */
  readonly bait?: boolean
  /**
   * Absent, he stands at `from` and jumps. Given, he comes running from three tiles back and presses jump
   * this many frames after (before, when negative) the frame he reaches `from`.
   */
  readonly running?: number
  /** Frames after the Echo's press before Up goes down. */
  readonly upAfter?: number
}

/** Jump toward `dir` and press the Echo `echoAt` frames later. */
export function lure(run: Run, dir: 'left' | 'right', { echoAt, bait = true }: Pick<Lure, 'echoAt' | 'bait'>): void {
  for (let f = 0; f <= echoAt; f++) run.step({ [dir]: true, jump: true, jumpPressed: f === 0, echoPressed: bait && f === echoAt })
}

export const HATCH_LURE: Lure = { from: mid(55) - 10, echoAt: 26 }

/** Stand at the take-off, or come running and be at the frame of the jump press. */
export function approach(run: Run, { from, running }: Lure): void {
  if (running === undefined) {
    run.walkTo(from)
    return
  }
  run.walkTo(from - 3 * TILE)
  const probe = new Run(cloneSim(run.sim))
  let reach = 0
  while (probe.sim.player.x < from && reach < 200) {
    probe.step({ right: true })
    reach += 1
  }
  run.wait(reach + running, { right: true })
}

/** Keys that hold Up only from `upAfter` frames after the Echo's press. */
function upFrom(upAfter: number): () => Keys {
  let f = 0
  return () => ({ right: true, up: ++f > upAfter })
}

/** Beat 3: lure the gull to the right and climb through the hatch. */
export function beat3(run: Run, keys: Lure = HATCH_LURE, { coin = false }: Options = {}): void {
  const p = run.sim.player
  approach(run, keys)
  lure(run, 'right', keys)
  run.must('to the hatch net', () => p.climb, upFrom(keys.upAfter ?? 0), 120)
  // Up under the deck first, then across into the hatch.
  run.climbTo(HATCH.gullRow + 1)
  run.must('under the hatch', () => p.x >= mid(HATCH.col) - 1, { right: true }, 120)
  run.climbTo(BOT_DECK_ROW)
  run.stepOff('right')
  if (coin) {
    // Back over the open hatch for the coin, and over it again.
    const hop = (dir: 'left' | 'right'): void => {
      run.walkTo(mid(dir === 'left' ? HATCH.col + 1 : HATCH.col - 2))
      let f = 0
      run.must(`over the hatch ${dir}`, () => f > 5 && p.grounded, () => ({ [dir]: true, jump: f < 30, jumpPressed: f++ === 0 }))
    }
    hop('left')
    run.walkTo(mid(53))
    hop('right')
  }
  run.walkTo(mid(63))
}

export const BOT_LURE: Lure = { from: mid(84), echoAt: 28 }

/** Beat 4: jump the bot, wait at the deck's end, send the ghost back, take the lift and the net. */
export function beat4(run: Run, { from, echoAt, bait }: Lure = BOT_LURE): void {
  const { sim } = run
  const p = sim.player
  const liftNow = sim.cargo.cargo[CARGO_INDEX.lift]
  const home = BOT_DECK_ROW * TILE
  const bot = sim.enemies.enemies.find((e) => e.kind === 'chaser-bot')!
  run.must('near the bot', () => bot.x - p.x < 56, { right: true })
  let f = 0
  run.must('over the bot', () => p.grounded && f > 5, () => ({ right: true, jump: f < 30, jumpPressed: f++ === 0 }))
  run.walkTo(from)
  lure(run, 'left', { echoAt, bait })
  run.must('back on the deck end', () => p.grounded && !p.onPlatform, () => run.toward(from), 200)
  run.walkTo(from)
  run.must('the lift', () => liftNow.y === home && liftNow.prevY === home, {}, 900)
  run.must('onto the lift', () => sim.cargoRiding === CARGO_INDEX.lift, () => run.toward(mid(BOT.liftCol + 2)))
  run.must('the lift top', () => liftNow.y === home - 6 * TILE, () => run.toward(mid(BOT.liftCol + 2)))
  run.must('the third net', () => p.climb, () => ({ right: true, up: p.x > BOT.netCol * TILE - PLAYER_W + 2 }))
  run.climbTo(RIDE_DECK_ROW)
  run.stepOff('right')
  // Over the flag, not through it: touching it would make him Super. It claims all the same.
  let hop = 0
  run.walkTo(mid(91) + 4)
  run.must('over the flag', () => hop > 5 && p.grounded, () => ({ right: p.x < mid(98), jump: hop < 30, jumpPressed: hop++ === 0 }))
  run.walkTo(mid(97))
}

export interface Ride extends Lure {
  /** Where he jumps off the Echo to the net: the first frame his x is past this. */
  readonly leaveX: number
  /** Or the frames after the Echo's press for that jump, when the press itself is measured. */
  readonly leaveAt?: number
}
export const RIDE_KEYS: Ride = { from: mid(103) - 2, echoAt: 22, leaveX: 108 * TILE }

/** Beat 5: ride the slow Echo over the water and leave it for the net before the gull is there. */
export function beat5(run: Run, { from, echoAt, leaveX, leaveAt, bait }: Ride = RIDE_KEYS): void {
  const { sim } = run
  const p = sim.player
  run.walkTo(from)
  lure(run, 'right', { echoAt, bait })
  let t = 0
  const there = (): boolean => (leaveAt === undefined ? p.x >= leaveX && p.grounded : t >= leaveAt)
  run.must('ride', there, () => {
    t += 1
    // Still in the air from the take-off, he steers over the middle of his Echo and comes down on it.
    const ghost = sim.field.echoes[0]
    const steer = t < 45 && !p.grounded && ghost !== undefined && p.x + PLAYER_W / 2 < ghost.x + ghost.w / 2
    return { right: steer }
  }, 220)
  let f = 0
  run.must('the far net', () => p.climb, () => ({ right: true, up: true, jump: f < 30, jumpPressed: f++ === 0 }), 200)
  run.climbTo(QUAY_ROW)
  run.stepOff('right')
  run.walkTo(mid(123))
}

export const MOMENT_LURE: Lure = { from: mid(130), echoAt: 30 }

/** Beat 6: send the ghost over the sea, grab the rigging while the gull follows it down, climb to the ship. */
export function beat6(run: Run, keys: Lure = MOMENT_LURE, { coin = false }: Options = {}): void {
  const { sim } = run
  const p = sim.player
  approach(run, keys)
  lure(run, 'right', keys)
  run.must('the rigging foot', () => p.climb, upFrom(keys.upAfter ?? 0), 120)
  run.climbTo(MOMENT.gullRow + 1)
  run.must('through the boom', () => feet(run.sim) <= (BOOM_ROW - 1) * TILE, { up: true, right: true })
  if (coin) {
    run.climbTo(17)
    run.must('to the edge', () => p.x <= MOMENT.rigging.from * TILE + 1, { left: true })
    let f = 0
    run.must('the coin', () => sim.relicCoins.collected === 3, () => ({ left: true, jump: f < 30, jumpPressed: f++ === 0 }), 60)
    run.must('down on the boom', () => p.grounded, { right: true }, 200)
    run.walkTo(mid(134))
  }
  run.climbTo(SHIP_ROW)
  run.stepOff('right')
}

export function beat7(run: Run): void {
  run.must('the goal', () => run.sim.goalReached, { right: true }, 900)
}

export { BOT, DOCK_ROW, GULL_DOCK_ROW, HATCH, MOMENT, RIDE, SHIP }
