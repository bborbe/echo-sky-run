/**
 * Scripted players for `test-4-3`. They play the room through the real fixed step with key presses alone, and
 * the camera follows them, so a head out of the picture is seen.
 */
import { FAN_PERIOD_F, SAW_CUT_F, SAW_PERIOD_F } from '../../game/forces.ts'
import { createSim, stepSim, type SimInput, type SimRules, type SimState } from '../../game/sim.ts'
import { PLAYER_W, TILE } from '../../physics/constants.ts'
import { NO_INPUT } from '../../physics/player.ts'
import { parseLevel } from '../../physics/tilemap.ts'
import { Camera, VIEW_H, logicalViewWidth } from '../../render/camera.ts'
import { cloneSim } from '../../toolkit/reachability.ts'
import { profileRules } from '../level-rules.ts'
import { BANK_A, BANK_B, BED_A, BED_B, CORRIDOR, GROUND, LEDGE, LEDGE_COL, LEVEL_META, LEVEL_ROWS, PISTON_COL, SHAFT, SHAFT_TOP, SLOT_BELT, WALL_A, WALL_B } from './test-4-3.level.ts'

export const MAP = parseLevel(LEVEL_ROWS)
export const RULES: SimRules = profileRules(LEVEL_META)
export const IDLE: SimInput = { ...NO_INPUT, echoPressed: false }

/** One Echo he left: where, when, and the frames until he next stood on something solid. */
export interface EchoUse {
  readonly col: number
  readonly row: number
  readonly at: number
  toSolid: number | null
}

export class Pilot {
  readonly sim: SimState
  readonly camera = new Camera()
  readonly echoes: EchoUse[] = []
  outOfPicture = 0
  /** Hold the run key whenever he moves. */
  run: boolean

  constructor(run = false, sim: SimState = createSim(MAP, undefined, RULES)) {
    this.run = run
    this.sim = sim
    this.camera.setViewWidth(logicalViewWidth(1920, 1080))
  }

  get col(): number {
    return this.sim.player.x / TILE
  }

  get feet(): number {
    return this.sim.player.y + this.sim.player.h
  }

  /** On the map's own ground, not on an Echo. */
  get onSolid(): boolean {
    return this.sim.player.grounded && !this.sim.player.onPlatform
  }

  step(keys: Partial<SimInput> = {}): void {
    const before = this.sim.field.echoes.length
    const charge = this.sim.field.airCharges
    const { x } = this.sim.player
    const { feet } = this
    stepSim(this.sim, { ...IDLE, ...keys })
    const p = this.sim.player
    if (keys.echoPressed === true && (this.sim.field.echoes.length > before || this.sim.field.airCharges < charge)) {
      this.echoes.push({ col: x / TILE, row: feet / TILE, at: this.sim.frames, toSolid: null })
    }
    const last = this.echoes.at(-1)
    if (last !== undefined && last.toSolid === null && this.onSolid) last.toSolid = this.sim.frames - last.at
    this.camera.update(p.x, p.y, p.h, MAP.cols * TILE, MAP.rows * TILE, p.vx, p.grounded)
    if (p.y < this.camera.y || p.y + p.h > this.camera.y + VIEW_H) this.outOfPicture += 1
  }

  wait(frames: number): void {
    for (let f = 0; f < frames; f++) this.step()
  }

  /** Step with `keys` until `done`, at most `limit` frames. */
  until(what: string, done: () => boolean, keys: () => Partial<SimInput> = () => ({}), limit = 600): void {
    for (let f = 0; f < limit; f++) {
      if (done()) return
      this.step(keys())
    }
    throw new Error(`${what}: not after ${limit} frames, at ${this.col.toFixed(2)},${(this.feet / TILE).toFixed(2)}`)
  }

  /** The keys that bring him to rest at `x`, braking in time. */
  steer(x: number): Partial<SimInput> {
    const p = this.sim.player
    const grip = p.onPlatform ? 3 : 0.125
    const ahead = x - p.x - (p.vx * Math.abs(p.vx)) / grip
    return { right: ahead > 1.5, left: ahead < -1.5 }
  }

  /** Walk to the column (his left edge) and stand there; on a belt he only has to be there. */
  walkTo(col: number, limit = 1500): void {
    this.until(`walk to ${col}`, () => Math.abs(this.sim.player.x - col * TILE) <= 3 && Math.abs(this.sim.player.vx) < 0.1 && this.sim.player.grounded, () => this.steer(col * TILE), limit)
  }

  /** Go right, or left, until his left edge has passed the column. */
  pass(col: number, limit = 1500): void {
    const right = this.col < col
    this.until(`pass ${col}`, () => (right ? this.col >= col : this.col <= col), () => ({ right, left: !right, sprint: this.run }), limit)
  }

  /**
   * Jump and steer towards `col` in the air, holding jump for `hold` frames, with an Echo `echoAt` frames
   * after the jump. Ends as he stands on something.
   */
  jump(col: number, { hold = 40, echoAt = -1 }: { hold?: number; echoAt?: number } = {}): void {
    for (let t = 0; t < 400; t++) {
      this.step({ ...this.steer(col * TILE), sprint: this.run, jump: t < hold, jumpPressed: t === 0, echoPressed: t === echoAt })
      if (t > 3 && this.sim.player.grounded) return
    }
    throw new Error(`jump to ${col}: never landed`)
  }

  /** Watch until the way ahead is clear, then go: `go` is first tried on a copy, and may cost neither a hit nor a life. */
  whenClear(what: string, go: (q: Pilot) => void, limit = 900, keys: () => Partial<SimInput> = () => ({})): void {
    // He looks every third frame: often enough, and a third of the work.
    const clear = (): boolean => this.sim.frames % 3 === 0 && works(new Pilot(this.run, cloneSim(this.sim)), go)
    this.until(what, clear, keys, limit)
    go(this)
  }
}

/** Whether `go` gets where it should, unhurt. */
export function works(q: Pilot, go: (q: Pilot) => void): boolean {
  const { deaths, power } = q.sim
  try {
    go(q)
  } catch {
    return false
  }
  return q.sim.deaths === deaths && q.sim.power === power
}

/** Frames until the blades are next in; 0 when they have just gone in. */
export const sawT = (p: Pilot): number => p.sim.frames % SAW_PERIOD_F
export const sawIn = (p: Pilot): boolean => sawT(p) >= SAW_CUT_F

/** Go right on foot until the column, hopping nothing. */
function landOn(p: Pilot, what: string, row: number, limit = 300): void {
  p.until(what, () => p.onSolid && p.feet === row * TILE, () => ({ right: true, sprint: p.run }), limit)
}

/** Step 1's coin: an Echo in the air over the belt, and a second jump from it. */
export function firstCoin(p: Pilot, echoAt = 24): void {
  p.pass(20.2)
  p.jump(21, { hold: 40, echoAt })
  if (p.onSolid) throw new Error('coin: he missed his Echo')
  p.jump(21, { hold: 40 })
}

/** Steps 1 and 2: an Echo from the plate, ridden to the hatch or not, then over the chamber. */
export function belts(p: Pilot, { ride, coin }: { ride: boolean; coin: boolean }): void {
  p.walkTo(4.6)
  p.jump(6.8, { hold: 20 })
  if (ride) {
    p.walkTo(10.6)
    p.step({ echoPressed: true })
    p.until('the ride', () => p.col > 20.3, () => {
      const echo = p.sim.field.echoes[0]
      return echo === undefined ? {} : p.steer(echo.x + 10)
    })
  } else {
    p.pass(12.6)
    p.jump(20, { hold: 40 })
  }
  if (coin) firstCoin(p)
  p.pass(21.8)
  p.until('the roof', () => p.onSolid && p.feet === (GROUND - 3) * TILE, jumping(p, { right: true }))
  p.pass(33.6)
  landOn(p, 'the second belt', GROUND)
  p.pass(40.8)
  p.jump(46, { hold: 40 })
}

/** Hold `keys` and jump whenever he stands. */
function jumping(p: Pilot, keys: Partial<SimInput>): () => Partial<SimInput> {
  return () => ({ ...keys, sprint: p.run, jump: true, jumpPressed: p.sim.player.grounded })
}

/** Step 3: stand before the saw and walk through while it is in. */
export function oneSaw(p: Pilot): void {
  p.walkTo(51.6)
  p.whenClear('the saw', (q) => {
    q.pass(56.2, 120)
  }, 200)
  p.pass(62.4)
  landOn(p, 'the wide floor', GROUND)
}

/** Step 4: an Echo draws the bot under it; off its top over the bot, and away while it stays there. */
export function pastBot(p: Pilot): void {
  if (p.col < 73) {
    p.walkTo(69)
    p.jump(69, { hold: 40, echoAt: 24 })
  }
  p.whenClear('the bot', (q) => {
    if (q.col < 80) q.jump(90, { hold: 40 })
    if (q.col < 82) q.pass(82)
    q.jump(90, { hold: 24 })
  })
}

/** Step 5: up on the piston, an Echo from the top of the jump, and up on the ledge. */
export interface Rise {
  /** Frames into the piston's stroke at which he jumps; 60 is its top. */
  readonly call: number
  readonly echoAt: number
}
export const RISE: Rise = { call: 58, echoAt: 22 }
const PISTON_PERIOD_F = 120

export function onPiston(p: Pilot): void {
  if (p.col < PISTON_COL - 2) {
    p.pass(PISTON_COL - 2.6)
    p.until('the piston is low', () => p.sim.frames % PISTON_PERIOD_F > 100 || p.sim.frames % PISTON_PERIOD_F < 4, () => ({ right: p.col < PISTON_COL - 2.4, left: p.col > PISTON_COL - 2 }))
  }
  p.jump(PISTON_COL + 0.6, { hold: 40 })
  p.until('stand on the head', () => p.sim.player.vx === 0)
}

export function rise(p: Pilot, { call, echoAt }: Rise = RISE): void {
  p.until('the head', () => p.sim.frames % PISTON_PERIOD_F === call)
  p.jump(p.col, { hold: 40, echoAt })
  if (p.onSolid) throw new Error('rise: he missed his Echo')
  p.jump(LEDGE_COL + 2, { hold: 40 })
  if (p.feet !== LEDGE * TILE) throw new Error('rise: not on the ledge')
}

/** Step 5's coin: off the head to the other side, down, and up on the head again. */
export function secondCoin(p: Pilot): void {
  p.walkTo(PISTON_COL - 0.3)
  p.until('the head', () => p.sim.frames % PISTON_PERIOD_F === 54)
  p.jump(PISTON_COL - 2.8, { hold: 40 })
  onPiston(p)
}

/** Step 6: an Echo from the plate, down and under the belt, and up the shaft over the Echo. */
export function throughSlot(p: Pilot, { press = 0, late = 0 }: { press?: number; late?: number } = {}): void {
  if (p.col < 104) p.pass(104.4)
  else {
    // From under the belt, back over the step.
    if (p.col > 107 && p.feet === LEDGE * TILE) {
      p.walkTo(108.4)
      p.jump(104, { hold: 30 })
    }
    p.walkTo(104.4)
  }
  p.jump(106.4, { hold: 20 })
  p.jump(110, { hold: 40 })
  p.walkTo(110)
  p.wait(press)
  p.step({ echoPressed: true })
  p.wait(late)
  p.until('off the plate', () => p.feet > SLOT_BELT * TILE + 2, () => ({ left: true }))
  // Right again all the way: under the belt, to the shaft's far wall, and up along it.
  p.until('the far wall', () => p.onSolid && p.sim.player.x === (SHAFT + 1) * TILE - PLAYER_W, () => ({ right: true }))
  p.until('the Echo', () => p.sim.field.echoes.some((e) => e.x === (SHAFT - 1) * TILE), () => ({ right: true }), 120)
  p.jump(SHAFT + 3, { hold: 40 })
  if (!p.sim.player.onPlatform) throw new Error('slot: not on the Echo')
  p.jump(SHAFT + 3, { hold: 40 })
  if (p.feet !== SHAFT_TOP * TILE) throw new Error('slot: not out')
}

/** Off an Echo over a tall blade's place onto the bank behind it, as soon as that costs nothing. */
function hopUp(p: Pilot, wallCol: number, bank: number, keys?: () => Partial<SimInput>): void {
  p.whenClear('the tall blade', (q) => {
    if (!q.sim.player.onPlatform) throw new Error('not on the Echo')
    q.jump(wallCol + 3, { hold: 40 })
    if (!q.onSolid || q.feet !== bank * TILE) throw new Error('not on the bank')
    if (q.col < wallCol + 1.2) q.pass(wallCol + 1.2, 60)
  }, 240, keys)
}

/** A ride on the fan: `call` is the frame of its clock at which he sets off, `echoAt` the press after his jump. */
export interface Ride {
  readonly call: number
  readonly echoAt: number
}

/** Step 7a: an Echo over the blades, and up. */
export function rowA(p: Pilot, { fromCol = BED_A[0] - 1.5, echoAt = 24 } = {}): void {
  if (p.col > fromCol) p.walkTo(WALL_A - 12.5)
  p.pass(fromCol)
  p.jump(WALL_A - 2.6, { hold: 40, echoAt })
  if (p.onSolid) throw new Error('row a: he missed his Echo')
  hopUp(p, WALL_A, BANK_A)
}

/** Step 7b: the ride over the wide bed, and up. */
export const ROW_RIDE: Ride = { call: 170, echoAt: 24 }

export function rowB(p: Pilot, { call, echoAt }: Ride = ROW_RIDE, coin = false): void {
  p.walkTo(BED_B[0] - 2.5)
  p.until('the fan', () => p.sim.frames % FAN_PERIOD_F === call)
  p.pass(BED_B[0] - 0.5)
  p.jump(BED_B[0] + 2, { hold: 40, echoAt })
  if (p.onSolid) throw new Error('row b: he missed his Echo')
  if (coin) {
    // A hop as the coin comes over him, and down on the travelling Echo.
    const echo = p.sim.field.echoes.at(-1)!
    p.until('the coin', () => p.col > 156.9)
    for (let t = 0; t < 4 || !p.sim.player.grounded; t++) p.step({ ...p.steer(echo.x + 10), jump: true, jumpPressed: t === 0 })
  }
  hopUp(p, WALL_B, BANK_B)
}

export interface Way {
  readonly run: boolean
  readonly coins: boolean
  /** Skip what nobody needs: the ride from the plate. */
  readonly direct: boolean
}

/** From wherever he stands to the flag: every step that still lies ahead of him, in order. */
export function playOn(p: Pilot, { coins, direct }: Way): void {
  const ahead = (col: number): boolean => p.col < col
  if (ahead(8)) belts(p, { ride: !direct, coin: coins })
  if (ahead(43.5)) p.until('the corridor', () => p.onSolid && p.feet === CORRIDOR * TILE && p.col > 43.5, jumping(p, { right: true }))
  if (ahead(54)) oneSaw(p)
  if (ahead(84)) pastBot(p)
  if (ahead(LEDGE_COL)) {
    onPiston(p)
    if (coins) secondCoin(p)
    rise(p)
  }
  if (ahead(SHAFT + 0.8)) throughSlot(p)
  if (ahead(WALL_A)) rowA(p)
  if (ahead(WALL_B)) rowB(p, ROW_RIDE, coins)
  p.until('the flag', () => p.sim.goalReached, () => ({ right: true, sprint: p.run }), 300)
}

/** The whole room from start to flag. */
export function playRoom(way: Way): Pilot {
  const p = new Pilot(way.run)
  playOn(p, way)
  return p
}
