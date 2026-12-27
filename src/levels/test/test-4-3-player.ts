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
import { BANK_A, BELT_A, BLOCK, BLOCK_ROW, CORRIDOR, DRAFT_BANK, DRAFT_BANK_ROW, EXIT, EXIT_ROW, FEED_BELT, GROUND, LEDGE, LEDGE_COL, LEVEL_META, LEVEL_ROWS, LONE_BELT, PISTON_COL, POST, RETURN, TROUGH_FLOOR, WALL_A } from './test-4-3.level.ts'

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
  /** Called after every step. */
  watch?: () => void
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

  /** On firm ground, not on an Echo. */
  get onSolid(): boolean {
    return this.sim.player.grounded && (!this.sim.player.onPlatform || this.sim.cargoRiding >= 0)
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
    this.watch?.()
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

/** Step 1: a ride on the pull over the dips, with a hop to the coin, and off where the belt ends. */
export function pullRide(p: Pilot, { coin = false, echoAt = 20 } = {}): void {
  const echo = mount(p, 8.4, echoAt)
  if (coin) {
    p.until('the coin', () => p.col > 14.4, () => p.steer(echo.x + 10))
    for (let t = 0; t < 4 || !p.sim.player.grounded; t++) p.step({ ...p.steer(echo.x + 10), jump: t < 40, jumpPressed: t === 0 })
  }
  p.until('the ride', () => p.col > 18.4, () => (p.sim.player.onPlatform ? p.steer(echo.x + 10) : { right: true }))
}

/** Steps 1 and 2: over the dips, on an Echo or in jumps, and against the second belt up to the corridor. */
export function belts(p: Pilot, { ride, coin }: { ride: boolean; coin: boolean }): void {
  if (ride || coin) pullRide(p, { coin })
  else {
    p.pass(10.6)
    p.jump(18, { hold: 40 })
  }
  p.pass(28.8)
  p.jump(34, { hold: 40 })
}

/** Hold `keys` and jump whenever he stands. */
function jumping(p: Pilot, keys: Partial<SimInput>): () => Partial<SimInput> {
  return () => ({ ...keys, sprint: p.run, jump: true, jumpPressed: p.sim.player.grounded })
}

/** Step 3: stand before the saw and walk through while it is in. */
export function oneSaw(p: Pilot): void {
  p.walkTo(39.6)
  p.whenClear('the saw', (q) => {
    q.pass(44.2, 120)
  }, 200)
  p.pass(50.4)
  landOn(p, 'the calm ground', GROUND)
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

/** Step 5b: an Echo over the belt, up in the wind on it, over to the bank, and down behind it. */
export function feedDraft(p: Pilot, { from = FEED_BELT[0] - 1, echoAt = 24 } = {}): void {
  if (p.run || p.col > from) p.walkTo(FEED_BELT[0] - 1.8)
  const echo = calmly(p, () => mount(p, from, echoAt))
  p.until('up in the wind', () => echo.y <= (DRAFT_BANK_ROW + 0.8) * TILE, () => p.steer(echo.x + 10), 230)
  p.jump(DRAFT_BANK[0] + 1.5, { hold: 40 })
  if (p.feet !== DRAFT_BANK_ROW * TILE) throw new Error('not on the bank')
}

/** Who has fallen into the trough goes back under the belt and up through the boards. */
export function outOfTrough(p: Pilot): void {
  p.walkTo(RETURN[0] + 0.6)
  while (p.feet > LEDGE * TILE) p.jump(RETURN[0] + 0.6, { hold: 40 })
}

/** Without the run key: the way up to these belts is short. */
function calmly<T>(p: Pilot, go: () => T): T {
  const { run } = p
  p.run = false
  const got = go()
  p.run = run
  return got
}

/** The block is cargo, not a part of the map. */
const onBlock = (p: Pilot): boolean => p.sim.cargoRiding >= 0 && p.feet === BLOCK_ROW * TILE

/** Whether his Echo has come out behind the block, far enough for him to step on it. */
const cameOut = (p: Pilot): boolean => p.sim.field.echoes.some((e) => e.x + e.w > (BLOCK[1] + 1) * TILE + 14)

export interface Under {
  /** Where he jumps off, and how many frames later he leaves the Echo. */
  readonly from?: number
  readonly echoAt?: number
  /** How long he stands at the block before he hops onto it. */
  readonly wait?: number
  /** Frames he looks on from the block once the Echo has come out. */
  readonly look?: number
  /** He also takes the coin over the exit. */
  readonly coin?: boolean
}

/** Step 6: ride to the block, hop onto it, walk through, and down onto the Echo as it comes out; up to the exit. */
export function overBlock(p: Pilot, { from = LONE_BELT[0] - 0.6, echoAt = 24, wait = 0, look = 0, coin = false }: Under = {}): void {
  if (p.run || p.col > from) p.walkTo(LONE_BELT[0] - 1.4)
  const echo = calmly(p, () => mount(p, from, echoAt))
  const edge = BLOCK[0] * TILE - PLAYER_W
  p.until('the block', () => p.sim.player.x > edge - 2, () => p.steer(echo.x + 10), 200)
  p.step({ right: true })
  p.step({ right: true })
  if (p.sim.player.x > edge) {
    // The Echo hangs low, or he is small: he rides through below the block.
    upFromEcho(p)
    if (coin) p.jump(EXIT + 1, { hold: 40 })
    return
  }
  for (let f = 0; f < wait; f++) p.step({ right: true })
  p.until('on the block', () => onBlock(p), jumping(p, { right: true }), 90)
  p.until('the Echo comes out', () => cameOut(p), () => p.steer((BLOCK[1] + 0.2) * TILE), 200)
  p.wait(look)
  p.until('down on the Echo', () => p.sim.player.onPlatform && p.sim.cargoRiding < 0, () => ({ right: true }), 90)
  upFromEcho(p)
  if (coin) p.jump(EXIT + 1, { hold: 40 })
}

/** From the Echo in the open up to the exit. */
function upFromEcho(p: Pilot): void {
  p.until('under the open sky', () => p.col >= EXIT - 2.5, () => (p.sim.player.onPlatform ? p.steer(((p.sim.field.echoes.at(-1)?.x ?? 0) + 14)) : {}), 120)
  p.jump(EXIT + 1, { hold: 40 })
  if (p.feet !== EXIT_ROW * TILE) throw new Error('not on the exit')
}

/** Who has fallen, or walked below, is carried to the belt's end and leaves a fresh Echo there. */
export function fromBelow(p: Pilot): void {
  p.until('the belt’s end', () => p.onSolid && p.feet === LEDGE * TILE && p.col >= EXIT - 2, () => ({ right: p.col < EXIT - 2 }), 300)
  p.walkTo(EXIT - 1.5)
  p.jump(EXIT - 1.5, { hold: 40, echoAt: 24 })
  if (!p.sim.player.onPlatform) throw new Error('the end: he missed his Echo')
  p.jump(EXIT + 1, { hold: 40 })
  if (p.feet !== EXIT_ROW * TILE) throw new Error('the end: not on the exit')
}

/** Step 7: an Echo over the holes, a ride to the wall, and over the saw's slot as soon as that costs nothing. */
export function lastRide(p: Pilot, { from = BELT_A[0] - 0.6, echoAt = 24 } = {}): void {
  if (p.run || p.col > from) p.walkTo(BELT_A[0] - 3)
  offAtWall(p, calmly(p, () => mount(p, from, echoAt)))
}

/** Who has come down on the belt and not in a hole leaves a fresh Echo at the foot of the wall. */
export function lastFromBelow(p: Pilot): void {
  if (p.col < WALL_A - 2) p.until('the foot of the wall', () => p.onSolid && p.col >= WALL_A - 2, jumping(p, { right: true }), 200)
  p.walkTo(WALL_A - 1.5)
  p.jump(WALL_A - 1.5, { hold: 40, echoAt: 24 })
  const echo = p.sim.field.echoes.at(-1)
  if (echo === undefined) throw new Error('the wall: he missed his Echo')
  offAtWall(p, echo)
}

/** Wait on the Echo at the wall until the saw is in, and over its slot. */
function offAtWall(p: Pilot, echo: Echo): void {
  p.whenClear('the last saw', (q) => {
    q.until('the wall', () => q.sim.player.x === WALL_A * TILE - PLAYER_W, () => ({ right: true }), 40)
    q.jump(WALL_A + 3.2, { hold: 40 })
    if (!q.onSolid || q.feet !== BANK_A * TILE) throw new Error('not on the bank')
    if (q.col < WALL_A + 2) q.pass(WALL_A + 2, 60)
  }, 240, () => p.steer(echo.x + 10))
}

export interface Way {
  readonly run: boolean
  readonly coins: boolean
  /** No detours. */
  readonly direct: boolean
}

/** From wherever he stands to the flag: every step that still lies ahead of him, in order. */
export function playOn(p: Pilot, { coins, direct }: Way): void {
  const ahead = (col: number): boolean => p.col < col
  if (ahead(8)) belts(p, { ride: !direct, coin: coins })
  if (ahead(31.5)) p.until('the corridor', () => p.onSolid && p.feet === CORRIDOR * TILE && p.col > 31.5, jumping(p, { right: true }))
  if (ahead(42)) oneSaw(p)
  if (ahead(LEDGE_COL)) {
    onPiston(p)
    if (coins) secondCoin(p)
    rise(p)
  }
  if (ahead(DRAFT_BANK[0] - 0.75)) {
    if (p.feet > LEDGE * TILE && p.feet <= TROUGH_FLOOR * TILE) outOfTrough(p)
    feedDraft(p)
  }
  if (ahead(DRAFT_BANK[1] + 1)) p.until('down behind the bank', () => p.onSolid && p.feet === LEDGE * TILE, () => ({ right: true }), 300)
  if (ahead(EXIT - 0.75) || (ahead(EXIT + 2) && p.feet === LEDGE * TILE)) {
    if (onBlock(p)) p.until('down from the block', () => p.onSolid && p.feet > BLOCK_ROW * TILE, () => ({ right: true }), 200)
    if (ahead(POST - 0.7)) overBlock(p, { coin: coins })
    else fromBelow(p)
  }
  if (ahead(BELT_A[0] - 0.7)) lastRide(p)
  else if (ahead(WALL_A - 0.7)) lastFromBelow(p)
  p.until('the flag', () => p.sim.goalReached, () => ({ right: true, sprint: p.run }), 300)
}

/** The whole room from start to flag. */
export function playRoom(way: Way): Pilot {
  const p = new Pilot(way.run)
  playOn(p, way)
  return p
}
