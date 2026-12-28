/**
 * Scripted players for `test-4-2`. They play the room through the real fixed step with key presses alone,
 * and the camera follows them, so a head out of the picture is seen.
 */
import { createSim, stepSim, type SimInput, type SimRules, type SimState } from '../../game/sim.ts'
import { EEL_PERIOD_F, FAN_PERIOD_F } from '../../game/forces.ts'
import { NO_INPUT } from '../../physics/player.ts'
import { SUPER_H, TILE } from '../../physics/constants.ts'
import { isSolid, parseLevel, tileAt } from '../../physics/tilemap.ts'
import { Camera, VIEW_H, logicalViewWidth } from '../../render/camera.ts'
import { cloneSim } from '../../toolkit/reachability.ts'
import { profileRules } from '../level-rules.ts'
import { BRINK, DECK, EEL_1, EEL_2, FIRST, GATES, GROUND, LAST, LEDGE, LEVEL_META, LEVEL_ROWS, LOFT, POOL, STREAM, WALK } from './test-4-2.level.ts'

export const MAP = parseLevel(LEVEL_ROWS)
/** The debug room's own rules: the pilot keeps them as its default; the shipped level's searches pass `simRulesFor('4-2')`. */
export const RULES: SimRules = profileRules(LEVEL_META)
export const IDLE: SimInput = { ...NO_INPUT, echoPressed: false }

/** One Echo he left: where, when, and the frames until it had done its work. */
export interface EchoUse {
  readonly col: number
  readonly at: number
  done: number | null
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

  /** His left edge, in columns. */
  get col(): number {
    return this.sim.player.x / TILE
  }

  /** His feet, in rows. */
  get row(): number {
    return (this.sim.player.y + this.sim.player.h) / TILE
  }

  /** On the map's own ground, not on an Echo. */
  get onSolid(): boolean {
    return this.sim.player.grounded && !this.sim.player.onPlatform
  }

  step(keys: Partial<SimInput> = {}): void {
    const before = this.sim.field.airCharges
    stepSim(this.sim, { ...IDLE, ...keys })
    const p = this.sim.player
    if (keys.echoPressed === true && this.sim.field.airCharges < before) this.echoes.push({ col: this.col, at: this.sim.frames, done: null })
    this.camera.update(p.x, p.y, p.h, MAP.cols * TILE, MAP.rows * TILE, p.vx, p.grounded)
    if (p.y < this.camera.y || p.y + p.h > this.camera.y + VIEW_H) this.outOfPicture += 1
  }

  /** His last Echo has done what it was for. */
  echoDone(): void {
    const last = this.echoes.at(-1)
    if (last !== undefined) last.done = this.sim.frames - last.at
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
    throw new Error(`${what}: not after ${limit} frames, at ${this.col.toFixed(2)},${this.row.toFixed(2)}`)
  }

  /** The keys that bring him to rest at the column, braking in time. */
  steer(col: number): Partial<SimInput> {
    const p = this.sim.player
    const grip = p.onPlatform ? 3 : 0.125
    const ahead = col * TILE - p.x - (p.vx * Math.abs(p.vx)) / grip
    return { right: ahead > 1.5, left: ahead < -1.5 }
  }

  /** Walk to the column (his left edge) and stand there. */
  walkTo(col: number, limit = 1500): void {
    const { player } = this.sim
    this.until(`walk to ${col}`, () => Math.abs(player.x - col * TILE) <= 3 && player.vx === 0 && player.grounded, () => this.steer(col), limit)
  }

  /** Go right, or left, until his left edge has passed the column. */
  pass(col: number, limit = 1500): void {
    const right = this.col < col
    this.until(`pass ${col}`, () => (right ? this.col >= col : this.col <= col), () => ({ right, left: !right, sprint: this.run }), limit)
  }

  /** Go right into the water up to the column, and leave an Echo there. An Echo left over the water would hang in the air. */
  float(col: number, surface: number): void {
    this.until(`into the water at ${col}`, () => this.col >= col && this.row >= surface - 0.03, () => ({ right: this.col < col, sprint: this.run }), 300)
    this.echo()
    this.until('his Echo', () => this.sim.player.grounded, () => ({}), 30)
  }

  /** Jump and steer towards `col` in the air, holding jump for `hold` frames. Ends as he stands on something. */
  jump(col: number, hold = 40): void {
    for (let t = 0; t < 400; t++) {
      this.step({ ...this.steer(col), sprint: this.run, jump: t < hold, jumpPressed: t === 0 })
      if (t > 3 && this.sim.player.grounded) return
    }
    throw new Error(`jump to ${col}: never landed`)
  }

  /** Jump off an Echo towards `col`, until he stands on something or is in the water again. */
  jumpOff(col: number, surface: number): void {
    const { player } = this.sim
    for (let t = 0; t < 90; t++) {
      this.step({ ...this.steer(col), sprint: this.run, jump: t < 30, jumpPressed: t === 0 })
      if (t > 3 && (player.grounded || this.row >= surface)) return
    }
    throw new Error(`off to ${col}: never down`)
  }

  /** Press the Echo key; the Echo must appear. */
  echo(keys: Partial<SimInput> = {}): void {
    const before = this.echoes.length
    this.step({ ...keys, echoPressed: true })
    if (this.echoes.length === before) throw new Error(`no Echo at ${this.col.toFixed(2)},${this.row.toFixed(2)}`)
  }
}

export interface Way {
  readonly run: boolean
  readonly coins: boolean
}

/** Watch until the way ahead is clear, then go: `go` is first tried on a copy, and it must cost neither a hit nor a life. */
export function whenClear(p: Pilot, what: string, go: (q: Pilot) => void): void {
  const clear = (): boolean => {
    const q = new Pilot(p.run, cloneSim(p.sim))
    const { deaths, power } = q.sim
    try {
      go(q)
    } catch {
      return false
    }
    return q.sim.deaths === deaths && q.sim.power === power
  }
  p.until(what, clear, () => ({}), 900)
  go(p)
}

/** Step 1: down the shaft, under the wall, up with the water. */
export function dive(p: Pilot, coin = false): void {
  if (p.row <= GROUND && p.col < 12) p.pass(9.2)
  p.until('under the wall', () => p.col >= 16.2, () => ({ right: true }))
  if (coin) p.until('the coin', () => p.sim.relicCoins.collected > 0, () => ({ left: true }), 400)
  p.until('the far bank', () => p.onSolid && p.col > 19, () => ({ right: p.row <= GROUND + 0.1 || p.col < 17 }), 600)
}

/** Step 2: leave an Echo in the stream, ride it past the roof's end and jump onto the wall. */
export function rideOut(p: Pilot, { at = FIRST.from + 2, off = FIRST.end - 4 }: { at?: number; off?: number } = {}): void {
  p.float(at, GROUND)
  p.until('the ride', () => p.col >= off, () => ({}), 240)
  p.jump(FIRST.end + 1, 30)
  if (p.row > DECK) throw new Error('he did not get out of the first stream')
  p.echoDone()
}

/** Step 3: over the crab. */
export function overCrab(p: Pilot): void {
  if (p.col < 43.8) p.walkTo(43.8)
  whenClear(p, 'the crab', (q) => {
    if (q.col < 46) q.jump(48, 14)
    q.until('near the crab', () => q.sim.enemies.enemies.every((e) => e.kind !== 'crate-crab' || e.x - q.sim.player.x < 50 || e.x < q.sim.player.x), () => ({ right: true }), 200)
    q.jump(58, 30)
    if (q.col < 56.2) {
      if (q.col < 54) q.pass(54)
      q.jump(58, 20)
    }
  })
}

/** Step 4: an Echo into the pool, back onto the ledge, up onto the walk and through the gate. */
export function pool(p: Pilot, { at = POOL.from + 0.8, late = 0 }: { at?: number; late?: number } = {}): void {
  p.float(at, DECK)
  // Off the Echo to the left, against its drift: onto the ledge, or into the water and up from the bank.
  p.jumpOff(63, DECK)
  if (p.row > DECK - 2) {
    backTo(p, POOL.from)
    p.jump(63, 30)
  }
  if (p.row > DECK - 2) throw new Error('not on the ledge')
  p.until('the turn', () => p.sim.player.vx >= 0, () => ({ right: true }), 40)
  p.wait(late)
  p.jump(POOL.walk + 1.6, 30)
  if (p.row > LOFT) throw new Error('not on the walk')
  if (p.row > LOFT - 1) p.jump(POOL.end - 1, 12)
  p.pass(GATES[0] + 1, 300)
  p.echoDone()
}

/** Step 5, first half: from an Echo onto the grating. */
export function grating(p: Pilot, { at = EEL_1.from + 3 }: { at?: number } = {}): void {
  p.float(at, STREAM)
  p.until('near the grating', () => p.col >= EEL_1.walk - 2.5, () => ({}), 240)
  p.jump(EEL_1.walk + 0.6, 30)
  if (p.row > WALK) throw new Error('not on the grating')
  p.echoDone()
}

/** Wait on the bank until the eel's clock shows `call`. */
export function eelClock(p: Pilot, call: number): void {
  p.until('the eel', () => p.sim.frames % EEL_PERIOD_F === call)
}

/** Step 5, second half: through the second eel's water right after its shock. */
export function swim(p: Pilot, { call = 2 }: { call?: number } = {}): void {
  p.walkTo(EEL_2.from - 1.5)
  eelClock(p, call)
  p.until('the far bank', () => p.col >= EEL_2.end && p.onSolid, () => ({ right: true, sprint: p.run }), 240)
}

/** On his Echo over the pit: along to its end, and off it when the ledge is near, the air has blown its time, or it is about to go. */
export function rideOver(p: Pilot): void {
  const { player, field } = p.sim
  const echo = field.echoes.at(-1)!
  const from = echo.x
  const near = (): boolean => {
    const f = p.sim.frames % FAN_PERIOD_F
    return echo.x + 32 >= (BRINK.far - 2.5) * TILE || echo.life < 20 || (f >= 88 && f < 100 && echo.x - from > 30)
  }
  p.until('the ride', near, () => ({ right: player.x < echo.x + 16 }), 240)
  for (let t = 0; t < 160 && !p.onSolid && p.row < STREAM + 1; t++) p.step({ right: true, sprint: p.run, jump: t < 30, jumpPressed: t === 0 })
  if (!p.onSolid || p.row > LEDGE) throw new Error('he fell into the pit')
  p.echoDone()
}

/** Step 6: off the bank with a run, the Echo in the air `hold` frames later, and over the pit on it. `edge` is where his toes are as he jumps. */
export function brink(p: Pilot, { call = 200, edge = -0.4, hold = 28 }: { call?: number; edge?: number; hold?: number } = {}): void {
  p.walkTo(BRINK.from - 4.5)
  p.until('the fan', () => p.sim.frames % FAN_PERIOD_F === call)
  p.until('the edge', () => p.col + 0.75 >= BRINK.from + edge, () => ({ right: true, sprint: p.run }), 200)
  for (let t = 0; t < hold; t++) p.step({ right: true, sprint: p.run, jump: true, jumpPressed: t === 0 })
  p.echo()
  p.until('his Echo', () => p.sim.player.grounded, () => ({}), 60)
  if (!p.sim.player.onPlatform) throw new Error('beside his Echo')
  rideOver(p)
}

/** The same from the pool: an Echo in the water, which waits at the brink for the fan. */
export function brinkAfloat(p: Pilot, { call = 145, at = BRINK.from + 1.4 }: { call?: number; at?: number } = {}): void {
  p.walkTo(BRINK.from - 1.5)
  p.until('the fan', () => p.sim.frames % FAN_PERIOD_F === call)
  p.float(at, STREAM)
  rideOver(p)
}

/** Step 7: the Echo in right after the shock, off it onto the walk, along above it and through the gate. */
export function race(p: Pilot, { call = 0, at = LAST.walk - 3, late = 0 }: { call?: number; at?: number; late?: number } = {}): void {
  p.walkTo(LAST.from - 1.5)
  eelClock(p, call)
  p.float(at, STREAM)
  p.jump(LAST.walk + 0.5, 30)
  if (p.row > WALK) throw new Error('not on the walk')
  p.wait(late)
  p.pass(LAST.end - 5)
  p.jump(LAST.end, 12)
  p.pass(GATES[1] + 1, 300)
  p.echoDone()
}

/** The third coin: ride the Echo under the walk into the pocket at its end, and swim back past the eel. */
export function rideIn(p: Pilot): void {
  p.walkTo(LAST.from - 1.5)
  eelClock(p, 0)
  p.float(LAST.walk - 3, STREAM)
  const { relicCoins } = p.sim
  const before = relicCoins.collected
  p.until('the coin', () => relicCoins.collected > before, () => p.steer((p.sim.field.echoes.at(-1)?.x ?? 0) / TILE + 0.9), 240)
  p.until('the corner', () => p.row >= STREAM && p.col > LAST.end - 0.8, () => ({ right: true }), 240)
  p.until('the eel', () => p.sim.frames % EEL_PERIOD_F === 0, () => ({ right: true }))
  p.until('the bank', () => p.onSolid, () => ({ left: true }), 400)
}

/** The whole room from start to flag. */
export function playRoom(way: Way): Pilot {
  const p = new Pilot(way.run)
  playOn(p, way)
  return p
}

/** Swim or walk left to the bank before a stream, from its water or from the walk over it. */
function backTo(p: Pilot, bank: number): void {
  p.until(`the bank at ${bank}`, () => p.onSolid && p.col < bank, () => ({ left: true }), 900)
}

/** Out of the pit of step 6: back under the bank with its stream, and up. */
function outOfPit(p: Pilot): void {
  p.until('the bank over the pit', () => p.onSolid && p.row <= STREAM, () => ({ left: true }), 900)
  p.pass(BRINK.from - 2)
}

/** Out onto the end of the first stream's roof, for the second coin, and out of the stream again. */
function overRoof(p: Pilot): void {
  p.walkTo(42.5)
  p.until('the edge', () => p.col <= FIRST.end - 0.4, () => ({ left: true }))
  p.jump(33, 40)
  p.pass(30.5)
  p.pass(36.2)
  p.float(37, GROUND)
  p.jump(FIRST.end + 1, 30)
}

/** From wherever he stands or swims to the flag: every step that still lies ahead of him, in order. */
export function playOn(p: Pilot, { run, coins }: Way, log: (what: string, p: Pilot) => void = () => {}): void {
  if (p.col < 19.5) dive(p, coins)
  log('1 dive', p)
  if (p.col < FIRST.end - 0.5 || p.row > DECK && p.col < FIRST.end + 1) {
    if (p.col >= FIRST.from) {
      if (p.row <= GROUND - 5) p.pass(36.2)
      backTo(p, FIRST.from)
    }
    rideOut(p)
    if (coins) overRoof(p)
  }
  log('2 stream', p)
  if (p.col < 57) overCrab(p)
  log('3 crab', p)
  if (p.col < GATES[0]) {
    // Off the walk, the ledge or out of the pool, down to the bank.
    if (p.col >= POOL.from - 4) p.until('the pool’s bank', () => p.onSolid && p.row >= DECK && p.col < POOL.from, () => ({ left: true }), 900)
    pool(p)
  }
  log('4 pool', p)
  const onGrating = p.col > EEL_1.walk - 1 && p.row <= WALK
  if (p.col < EEL_1.end && !onGrating) {
    if (p.col >= EEL_1.from) backTo(p, EEL_1.from)
    grating(p)
  }
  log('5a grating', p)
  if (p.col < EEL_1.end + 2) p.pass(EEL_1.end + 2)
  if (p.col < EEL_2.end) {
    if (p.col >= EEL_2.from) backTo(p, EEL_2.from)
    swim(p)
  }
  log('5b swim', p)
  if (p.col < BRINK.far - 0.7) {
    if (p.row > STREAM + 0.1) outOfPit(p)
    if (p.col >= BRINK.from) backTo(p, BRINK.from)
    brink(p)
  }
  log('6 brink', p)
  if (p.col < GATES[1]) {
    if (p.col >= LAST.from) backTo(p, LAST.from)
    if (coins) rideIn(p)
    race(p)
  }
  log('7 race', p)
  p.until('the flag', () => p.sim.goalReached, () => ({ right: p.col < 163, left: p.col > 163, sprint: run }), 300)
}

/** Pip at a place, small or Super, under the rules the caller names: the room's own (`RULES`) or the shipped level's. */
export function standing(col: number, row: number, rules: SimRules, tall = false, run = false): Pilot {
  const p = new Pilot(run, createSim(MAP, undefined, rules))
  const { player } = p.sim
  if (tall) {
    p.sim.power = 'super'
    player.h = SUPER_H
  }
  player.x = col * TILE
  player.y = row * TILE - player.h
  return p
}

/** A cell he can stand on or swim in. */
export interface Place {
  readonly col: number
  readonly row: number
  readonly water: boolean
}

export function allPlaces(): Place[] {
  const places: Place[] = []
  for (let row = 2; row < MAP.rows; row++) {
    for (let col = 1; col < MAP.cols - 1; col++) {
      const ch = tileAt(MAP, col, row)
      const free = !isSolid(tileAt(MAP, col, row - 1)) && !isSolid(tileAt(MAP, col, row - 2))
      const water = '~}{Z'.includes(ch)
      // Not inside a shut gate, and not in the water under the grating's wall: nobody sinks, so nobody gets there.
      if (!free || col === GATES[0] || col === GATES[1] || (col === EEL_1.end && row > WALK)) continue
      if (water || isSolid(ch) || ch === '=') places.push({ col, row, water })
    }
  }
  return places
}

/** Whether he gets from a place to the flag without losing a life. */
export function leadsOn({ col, row, water }: Place, tall: boolean, rules: SimRules): boolean {
  const p = standing(col + 0.1, water ? row + 0.2 : row, rules, tall)
  playOn(p, { run: false, coins: false })
  return p.sim.goalReached && p.sim.deaths === 0
}
