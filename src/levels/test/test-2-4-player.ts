/**
 * A player for `test-2-4`: it plays the room through the real fixed step with key presses alone, and keeps
 * every key it pressed. The camera follows on every step, so a head out of the picture is seen.
 */
import { createSim, stepSim, type SimInput, type SimRules, type SimState } from '../../game/sim.ts'
import { NO_INPUT } from '../../physics/player.ts'
import { METER_MAX, PLAYER_W, TILE } from '../../physics/constants.ts'
import { parseLevel } from '../../physics/tilemap.ts'
import { Camera, VIEW_H, logicalViewWidth } from '../../render/camera.ts'
import { profileRules } from '../level-rules.ts'
import { CARGO_INDEX, COIN_COLS, DOCK_ROW, DOWN, GATE, GOODS_ROW, LEDGE_ROW, LEVEL_META, LEVEL_ROWS, LIFT, MOMENT, PRACTICE, SHALLOWS_ROW, WATER, YARD } from './test-2-4.level.ts'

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
  /** Frame counts, in keys, of the accepted Echo presses. */
  readonly echoAt: number[] = []
  readonly sim: SimState

  constructor(sim: SimState = createSim(MAP, undefined, RULES)) {
    this.sim = sim
    this.camera.setViewWidth(logicalViewWidth(1920, 1080))
  }

  step(keys: Keys = {}): void {
    const input = { ...IDLE, ...keys }
    this.keys.push(input)
    const charges = this.sim.field.airCharges
    stepSim(this.sim, input)
    if (input.echoPressed && charges > 0 && this.sim.field.echoes.length > 0) this.echoAt.push(this.keys.length)
    const p = this.sim.player
    this.camera.update(p.x, p.y, p.h, MAP.cols * TILE, MAP.rows * TILE, p.vx, p.grounded)
    if (p.y < this.camera.y || p.y + p.h > this.camera.y + VIEW_H) this.outOfPicture += 1
    if (this.sim.invuln > 0) this.hurtF += 1
  }

  /** Frames since the last Echo was left. */
  sinceEcho(): number {
    return this.keys.length - (this.echoAt.at(-1) ?? this.keys.length)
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

  /** Jump, with `keys` held, and come down again. */
  hop(what: string, keys: Keys | (() => Keys), hold = 30): void {
    let f = 0
    this.must(what, () => f > 3 && this.sim.player.grounded, () => ({ ...(typeof keys === 'function' ? keys() : keys), jump: f < hold, jumpPressed: f++ === 0 }), 200)
  }

  /** Jump over or up to `x` and come down there. */
  hopTo(what: string, x: number): void {
    this.hop(what, () => this.toward(x))
  }
}

/** Put him down standing on the floor `row` at `x`, as if he had walked there. `full` fills the run meter. */
export function standingAt(x: number, row: number, { tall = false, full = false } = {}): Run {
  const run = new Run()
  const { sim } = run
  if (tall) {
    sim.power = 'super'
    sim.player.h = 26
  }
  if (full) sim.player.meter = METER_MAX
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

/** A launch: where he starts to run, where he jumps, how long after it the Echo comes, and the run key. */
export interface Launch {
  readonly runFrom: number
  readonly jumpAt: number
  readonly echoAt: number
  /** The run key held as the Echo is left: a fast one. */
  readonly fast: boolean
  /** The run key held during the run-up and the jump as well. */
  readonly sprint?: boolean
}

/** Run up, jump at `jumpAt` and leave the Echo; then come down on it and stand. */
export function launch(run: Run, { runFrom, jumpAt, echoAt, fast, sprint = false }: Launch): void {
  const p = run.sim.player
  run.walkTo(runFrom)
  run.must('the take-off', () => p.x >= jumpAt, { right: true, sprint })
  for (let f = 0; f <= echoAt; f++) {
    run.step({ right: true, sprint: sprint || (fast && f === echoAt), jump: true, jumpPressed: f === 0, echoPressed: f === echoAt })
  }
  // The jump key may still be down as he lands, and then he hops once more: he is down when he has stood a while.
  let stood = 0
  run.must('down on the Echo', () => (stood = p.grounded ? stood + 1 : 0) > 4, () => overEcho(run), 160)
}

/** Keys that hold him over the middle of his last Echo. */
export function overEcho(run: Run): Keys {
  const p = run.sim.player
  const ghost = run.sim.field.echoes.at(-1)
  if (ghost === undefined) return {}
  const off = ghost.x + ghost.w / 2 - (p.x + PLAYER_W / 2)
  // On it, letting go is what stops him: the Echo carries him and grips. Then he edges back to its middle.
  if (p.grounded) return Math.abs(p.vx) > 0.2 ? {} : { right: off > 6, left: off < -6 }
  const drift = (ghost.vx ?? 0) - p.vx
  return { right: off + drift * 8 > 2, left: off + drift * 8 < -2, sprint: true }
}

const coinTaken = (run: Run, col: number): boolean => run.sim.relicCoins.coins.some((c) => c.x === col * TILE && c.collected)

const riding = (run: Run, index: number): boolean => run.sim.cargoRiding === index

export function beat1(run: Run): void {
  const { sim } = run
  const p = sim.player
  run.walkTo(mid(LIFT.col) + 8)
  // Up with the lift, and off it near the top.
  run.must('the lift is up', () => p.grounded && feet(sim) <= (DOCK_ROW - 1.6) * TILE, {}, 300)
  let f = 0
  run.must('the net', () => p.climb, () => ({ right: true, up: true, jump: f < 30, jumpPressed: f++ === 0 }), 60)
  run.must('up the net', () => p.climb && feet(sim) <= GOODS_ROW * TILE, { up: true })
  run.must('onto the goods', () => p.grounded && !p.climb, { right: true })
  run.walkTo(mid(22))
}

export const FERRY: Launch = { runFrom: mid(23), jumpAt: mid(YARD.fromCol - 1), echoAt: 22, fast: false }

export function beat2(run: Run, { coin = false }: Options = {}, keys: Launch = FERRY): void {
  const { sim } = run
  const p = sim.player
  launch(run, keys)
  run.must('near the far goods', () => p.x > (YARD.toCol - 3) * TILE, {}, 240)
  run.hop('onto the far goods', { right: true })
  if (coin) {
    // Down to the coin from the far side, back past the beetles and out by the planks, then the ferry again.
    yardCoin(run)
    launch(run, keys)
    run.must('near the far goods', () => p.x > (YARD.toCol - 3) * TILE, {}, 240)
    run.hop('onto the far goods', { right: true })
  }
  run.walkTo(mid(DOWN.col + 1))
  run.must('down', () => feet(sim) === DOCK_ROW * TILE, {}, 300)
  run.walkTo(mid(61))
}

/** From the far goods down into the yard for its coin, and out again on the near side. */
export function yardCoin(run: Run): void {
  const { sim } = run
  const p = sim.player
  const beetles = sim.enemies.enemies.filter((e) => e.kind === 'spike-beetle')
  run.walkTo(mid(YARD.toCol + 1))
  run.must('no beetle near the coin', () => beetles.every((b) => b.x < (YARD.toCol - 5) * TILE) && Math.abs(beetles[0].x - beetles[1].x) < 2 * TILE, {}, 1800)
  run.must('down for the coin', () => coinTaken(run, COIN_COLS.yard) || p.x < (YARD.toCol - 2) * TILE, () => ({ left: p.vx > -1 }), 120)
  climbOut(run)
}

/** Back over the yard to its planks, jumping whatever comes, and up onto the near goods. */
export function climbOut(run: Run): void {
  const { sim } = run
  const p = sim.player
  const beetles = sim.enemies.enemies.filter((e) => e.kind === 'spike-beetle')
  let f = 99
  run.must('back to the planks', () => p.grounded && p.x < mid(YARD.fromCol + 1) + 2, () => {
    f += 1
    if (p.grounded && f > 20 && beetles.some((b) => p.x - b.x > 0 && p.x - b.x < 44)) f = 0
    return { left: true, jump: f < 26, jumpPressed: f === 0 }
  }, 400)
  run.walkTo(mid(YARD.fromCol) + 4)
  run.hop('the planks', {})
  run.hop('the near goods', { left: true })
}

export function beat3(run: Run): void {
  const { sim } = run
  const p = sim.player
  const crab = sim.enemies.enemies.find((e) => e.kind === 'crate-crab')!
  const box = sim.cargo.cargo[CARGO_INDEX.crab]
  run.walkTo(mid(WATER.fromCol - 1))
  run.must('the crab is away', () => crab.x > box.x + 4 * TILE && crab.vx > 0, {}, 400)
  run.hop('aboard', { right: true }, 8)
  // He waits for it, and jumps on it.
  let f = -1
  run.must('the crab is stomped', () => crab.dead, () => {
    if (f < 0 && crab.vx < 0 && crab.x - p.x < 40 && p.grounded) f = 0
    if (f < 0) return {}
    return { right: p.x < crab.x, left: p.x > crab.x + 6, jump: f < 14, jumpPressed: f++ === 0 }
  }, 600)
  run.must('back on deck', () => p.grounded, {}, 60)
  run.must('across', () => box.x === (WATER.fromCol + 12) * TILE, () => run.toward(box.x + 60), 600)
  run.must('to the edge', () => p.x > box.x + box.w - 20, { right: true })
  run.hop('ashore', { right: true })
  run.walkTo(mid(87))
}

export const MESSENGER: Launch = { runFrom: mid(92), jumpAt: mid(GATE.ledgeEnd) - 8, echoAt: 24, fast: false }

export function beat4(run: Run, { coin = false }: Options = {}, keys: Launch = MESSENGER): void {
  const { sim } = run
  const p = sim.player
  // Two steps up to the ledge.
  run.walkTo(mid(87))
  run.hopTo('the step', mid(GATE.ledgeEnd - 6) + 8)
  run.hopTo('the ledge', mid(GATE.ledgeEnd - 3))
  if (coin) {
    run.walkTo(mid(GATE.ledgeEnd) - 20)
    run.must('the edge', () => p.x >= GATE.ledgeEnd * TILE, { right: true })
    run.hop('over to the roof', { right: true })
    run.must('the coin', () => coinTaken(run, COIN_COLS.roof), { right: true })
    run.must('off the roof', () => p.grounded && feet(sim) > LEDGE_ROW * TILE, { left: true })
    if (feet(sim) === DOCK_ROW * TILE) {
      run.walkTo(mid(GATE.ledgeEnd + 2))
      run.hopTo('the plank', mid(GATE.ledgeEnd + 1))
    }
    run.hopTo('back on the ledge', mid(GATE.ledgeEnd - 1))
  }
  run.walkTo(keys.runFrom)
  run.must('the take-off', () => p.x >= keys.jumpAt, { right: true })
  for (let f = 0; f <= keys.echoAt; f++) run.step({ right: true, sprint: keys.fast, jump: true, jumpPressed: f === 0, echoPressed: f === keys.echoAt })
  run.must('down to the gate', () => p.grounded && feet(sim) === DOCK_ROW * TILE, () => run.toward(mid(GATE.col - 1) - 4), 200)
  run.must('through the gate', () => p.x > (GATE.col + 1) * TILE, { right: true }, 240)
  run.walkTo(mid(121))
}

export const CATCH: Launch = { runFrom: mid(121), jumpAt: PRACTICE.dockEnd * TILE + 2, echoAt: 20, fast: true }

/** Ride until he is a tile short of the deck of `ship`, and step off: he comes down past her stern. */
export function boardShip(run: Run, ship: number): void {
  const p = run.sim.player
  const deck = run.sim.cargo.cargo[ship]
  run.must('at her stern', () => p.x > deck.x - TILE - 4, {}, 240)
  // Off the front of the Echo, and steering for the middle of her deck.
  run.must('aboard', () => riding(run, ship), () => {
    const off = deck.x + deck.w / 2 - p.x - p.vx * 12
    return p.grounded || off > 0 ? { right: true } : { left: true }
  }, 90)
  run.must('steady', () => p.vx === 0, {}, 90)
}

export function beat5(run: Run, _options: Options = {}, keys: Launch = CATCH): void {
  const { sim } = run
  launch(run, keys)
  boardShip(run, CARGO_INDEX.tender)
  const tender = sim.cargo.cargo[CARGO_INDEX.tender]
  run.must('she calls at the pier', () => tender.sailed === PRACTICE.tiles * TILE, {}, 600)
  run.must('ashore', () => sim.player.grounded && sim.player.x > (PRACTICE.pierCol + 1) * TILE, { right: true })
  // Over the flag, not through it: touching it would make him Super. It claims all the same.
  run.walkTo(mid(179))
  run.hopTo('over the flag', mid(185))
  run.walkTo(mid(184))
}

/** The moment's two launches. The second is counted from the container's own left edge. */
export interface Moment {
  readonly out: Launch
  readonly on: Launch
}
const BOX_FAR = (MOMENT.boxCol + MOMENT.boxTiles) * TILE
export const DEPARTURE: Moment = {
  out: { runFrom: mid(184), jumpAt: MOMENT.pierEnd * TILE + 2, echoAt: 20, fast: true },
  on: { runFrom: BOX_FAR + 10, jumpAt: BOX_FAR + (MOMENT.boxCols - 1) * TILE + 8, echoAt: 20, fast: true },
}

/** From anywhere on the mole onto the container. */
export function hopAboard(run: Run): void {
  run.walkTo(mid(MOMENT.mole.to))
  run.hop('onto the container', { right: true }, 8)
  if (!riding(run, CARGO_INDEX.box)) throw new Error('not on the container')
}

/** The first half: out to the container, and with it to the far end. */
export function toBox(run: Run, keys: Launch = DEPARTURE.out, { coin = false }: Options = {}): void {
  const { sim } = run
  const p = sim.player
  const box = sim.cargo.cargo[CARGO_INDEX.box]
  launch(run, keys)
  if (coin) {
    // Straight up off the Echo: it goes on under him at the speed he took from it.
    const speed = Math.abs(sim.field.echoes.at(-1)!.vx ?? 0)
    run.must('under the coin', () => p.x >= COIN_COLS.channel * TILE - 22 * speed, {}, 240)
    run.hop('the coin', () => ({ right: p.vx < speed }))
    if (!coinTaken(run, COIN_COLS.channel)) throw new Error('no coin over the channel')
  }
  run.must('near the mole', () => p.x > (MOMENT.mole.from - 4) * TILE, {}, 240)
  // Off the front of the Echo and down onto the mole; then on foot under the beam to its end.
  run.must('on the mole', () => p.grounded && feet(sim) === DOCK_ROW * TILE, () => ({ right: p.grounded || p.x < mid(MOMENT.mole.from + 1) }), 240)
  hopAboard(run)
  run.must('out over the channel', () => box.x === BOX_FAR, {}, 400)
}

export function beat6(run: Run, options: Options = {}, { out, on }: Moment = DEPARTURE): void {
  toBox(run, out, options)
  launch(run, on)
  boardShip(run, CARGO_INDEX.ship)
}

export function beat7(run: Run): void {
  const ship = run.sim.cargo.cargo[CARGO_INDEX.ship]
  run.must('the quay', () => ship.sailed === MOMENT.shipTiles * TILE, {}, 600)
  run.must('the goal', () => run.sim.goalReached, { right: true }, 900)
}

export const BEATS: readonly ((run: Run, options?: Options) => void)[] = [beat1, beat2, beat3, beat4, beat5, beat6, beat7]

/** A practice launch that comes to nothing, and the way back up to the dock. */
export function missAndReturn(run: Run, keys: Launch): void {
  const { sim } = run
  const p = sim.player
  run.walkTo(keys.runFrom)
  run.must('the take-off', () => p.x >= keys.jumpAt, { right: true })
  let f = 0
  run.must('in the shallows', () => p.grounded && feet(sim) === SHALLOWS_ROW * TILE, () => ({ right: f < 40, jump: f < 30, jumpPressed: f++ === 0 }), 300)
  returnToDock(run)
}

/** From anywhere in the shallows under the dock and up its planks. */
export function returnToDock(run: Run): void {
  const { sim } = run
  run.walkTo(mid(PRACTICE.hatch.from + 1))
  for (let step = 0; step < 4; step++) run.hop(`plank ${step}`, {})
  if (feet(sim) !== DOCK_ROW * TILE) throw new Error(`not back on the dock: ${feet(sim) / TILE}`)
}

/** One try at a crossing, for the sweeps: a jump, an Echo of some kind or none, and how he leaves it. */
export interface Try {
  /** `fast` and `slow` by the run key at the Echo's press, `standing` braked to a stop in the air first, `none` without. */
  readonly echo: 'fast' | 'slow' | 'standing' | 'none'
  /** The run key held during the run-up and the jump. */
  readonly sprint: boolean
  readonly jumpAt: number
  /** Frames after the jump for the Echo; for a standing one, when he starts to brake. */
  readonly echoAt: number
  /** Frames on the Echo before he jumps off it, or `step`: he steps off its front a tile and a half before `deck`, and comes down on it. */
  readonly leave: number | 'step'
}

/** Where a crossing ends: the box he means to come down on, and what counts as there. */
export interface Aim {
  readonly deck: { readonly x: number; readonly w: number }
  readonly there: (sim: SimState) => boolean
}

/** Play one try. Frames from the jump until he is there, and from the Echo; null when he never is. */
export function attempt(run: Run, { echo, sprint, jumpAt, echoAt, leave }: Try, { deck, there }: Aim): { readonly f: number; readonly echoF: number } | null {
  const { sim } = run
  const p = sim.player
  const deaths = sim.deaths
  run.until(() => p.x >= jumpAt, { right: true, sprint }, 300)
  let left = -1
  let onF = -1
  let off = false
  let g = 0
  for (let f = 0; f < 420; f++) {
    if (there(sim)) return { f, echoF: left < 0 ? f : f - left }
    if (sim.deaths > deaths || p.y > (DOCK_ROW + 3) * TILE) return null
    if (left < 0) {
      const braking = echo === 'standing' && f > echoAt
      const press = echo !== 'none' && (echo === 'standing' ? braking && Math.abs(p.vx) <= 0.1 : f >= echoAt)
      if (press) left = f
      run.step({ right: !braking, left: braking && p.vx > 0.1, sprint: press ? echo === 'fast' : sprint, jump: true, jumpPressed: f === 0, echoPressed: press })
      continue
    }
    if (onF < 0 && p.grounded) onF = f
    if (onF >= 0 && leave !== 'step' && f - onF >= leave) {
      run.step({ right: true, sprint: true, jump: g < 30, jumpPressed: g++ === 0 })
      continue
    }
    off ||= onF >= 0 && leave === 'step' && p.grounded && p.x > deck.x - 1.5 * TILE
    run.step(off ? { right: p.x < deck.x + deck.w - 30, sprint: true } : overEcho(run))
  }
  return null
}

/** A way at a ship with an Echo that stands still: how it is left, and how he jumps off it. */
export interface StandingTry {
  /** Px before the edge at which he first jumps. */
  readonly before: number
  /** Frames after that jump at which he starts to brake; the Echo comes as he stands still in the air. */
  readonly brakeAt: number
  /** Absent, he comes down on the Echo and stands `waitF` frames. Given, he drops back to the floor first, and comes running from `runUp` px before the edge to jump onto it, `under` px before its near end. */
  readonly again?: { readonly runUp: number; readonly under: number }
  readonly waitF: number
}

/** Play a standing-Echo try with the run key held throughout. True when he gets there. */
export function attemptStanding(run: Run, edge: number, { before, brakeAt, again, waitF }: StandingTry, there: (sim: SimState) => boolean): boolean {
  const { sim } = run
  const p = sim.player
  const deaths = sim.deaths
  const lost = (): boolean => sim.deaths > deaths || p.y > (DOCK_ROW + 3) * TILE
  run.until(() => p.x >= edge - before, { right: true, sprint: true }, 200)
  for (let f = 0; f < 70 && sim.field.echoes.length === 0; f++) {
    const braking = f > brakeAt
    const press = braking && Math.abs(p.vx) <= 0.1
    run.step({ right: !braking, left: braking && p.vx > 0.1, sprint: !press, jump: true, jumpPressed: f === 0, echoPressed: press })
  }
  const ghost = sim.field.echoes[0]
  if (ghost === undefined) return false
  if (again === undefined) {
    let stood = 0
    if (!run.until(() => lost() || (stood = p.grounded ? stood + 1 : 0) > waitF, () => overEcho(run), 230) || lost()) return false
  } else {
    // Off it to the left, back for a run-up, and up onto it at full speed.
    if (!run.until(() => lost() || (p.grounded && Math.abs(p.x - (edge - again.runUp)) < 4), () => run.toward(edge - again.runUp), 200) || lost()) return false
    run.wait(waitF)
    if (!run.until(() => lost() || p.x + PLAYER_W >= ghost.x - again.under, { right: true, sprint: true }, 120) || lost()) return false
    let f = 0
    run.until(() => lost() || (f > 3 && p.grounded), () => ({ right: true, sprint: true, jump: f < 30, jumpPressed: f++ === 0 }), 90)
    if (lost() || Math.abs(feet(sim) - ghost.y) > 1) return false
  }
  // Over the Echo to its far end at a run, and off.
  run.until(() => lost() || p.x >= ghost.x + ghost.w - 6 || !p.grounded, { right: true, sprint: true }, 60)
  let f = 0
  return run.until(() => lost() || there(sim), () => ({ right: true, sprint: true, jump: f < 30, jumpPressed: f++ === 0 }), 140) && !lost()
}

/** Two hundred tries by a player who is roughly right and never exact, the same two hundred each time. */
export const CARELESS_TRIES = 200

/** One of them, told apart by its number. */
export interface Careless {
  /** Px before the edge at which he jumps. */
  readonly before: number
  readonly echoAt: number
  /** How far past (before, when negative) the near edge of the landing place he has to be to start walking off the Echo; he waits for it, or `stays` until it fades. */
  readonly offAt: number
  /** Frames the jump key stays down after the Echo's press. */
  readonly heldF: number
}

export function carelessTries(): Careless[] {
  let s = 7
  const next = (): number => (s = (s * 48271) % 2147483647) / 2147483647
  return Array.from({ length: CARELESS_TRIES }, () => ({ before: 4 + next() * 50, echoAt: Math.round(6 + next() * 26), offAt: -90 + next() * 110, heldF: Math.round(next() * 40) }))
}

export interface CarelessWay {
  readonly sprint: boolean
  /** He lets go of the jump key late, by the try's own number of frames, instead of with the Echo. */
  readonly holds?: boolean
  /** He never walks off: he stands until the Echo is gone. */
  readonly stays?: boolean
}

/** Play one careless try. True when he gets there alive. */
export function attemptCareless(run: Run, edge: number, t: Careless, way: CarelessWay, { deck, there }: Aim): boolean {
  const { sim } = run
  const p = sim.player
  const deaths = sim.deaths
  run.until(() => p.x >= edge - t.before, { right: true, sprint: way.sprint }, 300)
  for (let f = 0; f <= t.echoAt; f++) {
    run.step({ right: true, sprint: way.sprint || f === t.echoAt, jump: true, jumpPressed: f === 0, echoPressed: f === t.echoAt })
  }
  let off = false
  let on = false
  for (let f = 0; f < 420; f++) {
    if (there(sim)) return true
    if (sim.deaths > deaths || p.y > (DOCK_ROW + 3) * TILE) return false
    on ||= p.grounded
    off ||= way.stays !== true && on && p.grounded && p.x > deck.x + t.offAt
    const jump = way.holds === true && f < t.heldF
    run.step(off ? { right: p.x < deck.x + deck.w - 30, sprint: true } : { ...overEcho(run), jump })
  }
  return false
}
