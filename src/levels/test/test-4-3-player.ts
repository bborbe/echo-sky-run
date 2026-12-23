/**
 * Scripted players for `test-4-3`. They play the room through the real fixed step with key presses alone, and
 * the camera follows them, so a head out of the picture is seen.
 */
import type { Echo } from '../../echo/echo.ts'
import { createSim, stepSim, type SimInput, type SimRules, type SimState } from '../../game/sim.ts'
import { PLAYER_W, TILE } from '../../physics/constants.ts'
import { NO_INPUT } from '../../physics/player.ts'
import { parseLevel } from '../../physics/tilemap.ts'
import { Camera, VIEW_H, logicalViewWidth } from '../../render/camera.ts'
import { cloneSim } from '../../toolkit/reachability.ts'
import { profileRules } from '../level-rules.ts'
import { BANK_A, BED_A, BELT_B, BOARD, BOARD_ROW, CORRIDOR, GROUND, LAST_BANK, LAST_ROW, LEDGE, LEDGE_COL, LEVEL_META, LEVEL_ROWS, PISTON_COL, PLATE, SHAFT, SHAFT_TOP, SLOT_BELT, WALL_A } from './test-4-3.level.ts'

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
    // On an Echo letting go is the brake.
    if (p.onPlatform && Math.abs(p.vx) > 0.3) return {}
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

/** Go right on foot until the column, hopping nothing. */
function landOn(p: Pilot, what: string, row: number, limit = 300): void {
  p.until(what, () => p.onSolid && p.feet === row * TILE, () => ({ right: true, sprint: p.run }), limit)
}

/** Leave an Echo over a belt: run up to `from`, jump, press `echoAt` frames later, letting go of jump, and brake on it. */
export function mount(p: Pilot, from: number, echoAt: number): Echo {
  p.pass(from)
  for (let t = 0; t < 120; t++) {
    const echo = p.echoes.length > 0 && t > echoAt ? p.sim.field.echoes.at(-1) : undefined
    p.step({ ...(echo === undefined ? { right: true } : p.steer(echo.x + 10)), sprint: p.run && t < echoAt, jump: t < echoAt, jumpPressed: t === 0, echoPressed: t === echoAt })
    if (t > 3 && p.sim.player.grounded) break
  }
  const echo = p.sim.field.echoes.at(-1)
  if (echo === undefined || !p.sim.player.onPlatform) throw new Error(`mount at ${from}: he missed his Echo`)
  return echo
}

/** Step 1: a ride on the pull over the dips, with a hop to the coin, and off before the plate. */
export function pullRide(p: Pilot, { coin = false, echoAt = 20 } = {}): void {
  const echo = mount(p, 8.4, echoAt)
  if (coin) {
    p.until('the coin', () => p.col > 14.4, () => p.steer(echo.x + 10))
    for (let t = 0; t < 4 || !p.sim.player.grounded; t++) p.step({ ...p.steer(echo.x + 10), jump: t < 40, jumpPressed: t === 0 })
  }
  p.until('the ride', () => p.col > 18.4, () => (p.sim.player.onPlatform ? p.steer(echo.x + 10) : { right: true }))
}

/** Steps 1 and 2: over the dips, an Echo into the saw or not, then over the chamber. */
export function belts(p: Pilot, { ride, coin }: { ride: boolean; coin: boolean }): void {
  if (ride || coin) pullRide(p, { coin })
  else {
    p.pass(10.6)
    p.jump(18, { hold: 40 })
  }
  if (ride) {
    p.until('the belt', () => p.onSolid, () => p.steer(20 * TILE))
    p.jump(21.4, { hold: 12 })
    p.until('the plate', () => p.sim.player.vx === 0 && p.feet === PLATE.row * TILE)
    p.step({ echoPressed: true })
    p.until('the cut', () => p.sim.field.echoes.length === 0, () => p.steer(21.4 * TILE), 260)
  }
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

/** Step 7a: an Echo over the blades, a ride to the wall, and up. */
export function rowA(p: Pilot, { fromCol = BED_A[0] - 1.9, echoAt = 20 } = {}): void {
  if (p.col > fromCol) p.walkTo(ROW_A_START)
  const echo = mount(p, fromCol, echoAt)
  hopUp(p, WALL_A, BANK_A, () => p.steer(echo.x + 10))
}
const ROW_A_START = 133.5

/** Hold still on the Echo `echo` where it takes him, until `go` works out; what is tried must cost nothing. */
function rideUntil(p: Pilot, what: string, echo: Echo, go: (q: Pilot) => void): void {
  p.whenClear(what, go, 240, () => p.steer(echo.x + 10))
}

/** Step 7b's first hop: over the blade, holding right as far as the board, or all the way into the post. */
export function overFirst(p: Pilot, held = false): void {
  for (let t = 0; t < 120; t++) {
    p.step({ right: held || p.col < BOARD[0], jump: t < 40, jumpPressed: t === 0 })
    if (t > 3 && p.sim.player.grounded) break
  }
  for (let f = 0; f < 15; f++) p.step({ right: held })
  if (!p.onSolid || p.feet !== BOARD_ROW * TILE) throw new Error('row b: not on the board')
}

/** Over the post and down on the Echo that has come out below. */
export function downAgain(p: Pilot, held = false): void {
  const echo = p.sim.field.echoes[0]
  if (echo === undefined) throw new Error('row b: the Echo is gone')
  for (let t = 0; t < 90; t++) {
    p.step({ right: held || p.sim.player.x < Math.max((BOARD[1] + 1) * TILE - 2, echo.x + 4), left: !held && p.sim.player.x > Math.max((BOARD[1] + 1) * TILE, echo.x + 20), jump: t < 8, jumpPressed: t === 0 })
    if (p.sim.player.onPlatform && p.feet > BOARD_ROW * TILE) break
  }
  p.wait(4)
  if (!p.sim.player.onPlatform) throw new Error('row b: not on the Echo again')
}

/** Off the Echo over the tall blade to the last bank. */
export function overLast(p: Pilot): void {
  for (let t = 0; t < 120; t++) {
    p.step({ right: true, sprint: p.run, jump: t < 40, jumpPressed: t === 0 })
    if (t > 3 && p.sim.player.grounded) break
  }
  if (!p.onSolid || p.feet !== LAST_ROW * TILE || p.col < LAST_BANK - 0.75) throw new Error('row b: not across')
}

/** To the post, where he watches the Echo go by below. */
const atPost = (p: Pilot): Partial<SimInput> => p.steer((BOARD[1] - 1) * TILE)

/** Step 7b: both saws on one Echo. */
export function rowB(p: Pilot, { echoAt = 20, held = false, coin = false } = {}): void {
  if (p.col > BELT_B[0] - 0.9) p.walkTo(BELT_B[0] - 4)
  const echo = mount(p, BELT_B[0] - 0.9, echoAt)
  rideUntil(p, 'the first saw', echo, (q) => overFirst(q, held))
  if (coin) {
    if (p.sim.power === 'small') p.jump(BOARD[1] + 0.1, { hold: 12 })
    p.jump(BOARD[1] - 1, { hold: 40 })
  }
  p.whenClear('the Echo below', (q) => downAgain(q, held), 240, () => atPost(p))
  rideUntil(p, 'the second saw', echo, overLast)
}

/** Who has missed the Echo leaves a fresh one in the air over the board and gets across from it. */
export function rowBAgain(p: Pilot, echoAt = 20): void {
  if (p.col > BOARD[0] + 0.4) p.walkTo(BOARD[0] + 0.2)
  const echo = mount(p, BOARD[0] + 0.3, echoAt)
  rideUntil(p, 'the second saw', echo, overLast)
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
  if (ahead(BOARD[0] - 0.75)) rowB(p, { coin: coins })
  else if (ahead(LAST_BANK - 0.75)) rowBAgain(p)
  p.until('the flag', () => p.sim.goalReached, () => ({ right: true, sprint: p.run }), 300)
}

/** The whole room from start to flag. */
export function playRoom(way: Way): Pilot {
  const p = new Pilot(way.run)
  playOn(p, way)
  return p
}
