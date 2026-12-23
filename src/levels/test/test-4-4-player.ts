/**
 * Scripted players for `test-4-4`. They play the room through the real fixed step with key presses alone,
 * and the camera follows them, so a head out of the picture is seen.
 */
import { EEL_PERIOD_F, FAN_PERIOD_F, SAW_PERIOD_F } from '../../game/forces.ts'
import { timedDoorOpen } from '../../game/timed-door.ts'
import { createSim, stepSim, type SimInput, type SimRules, type SimState } from '../../game/sim.ts'
import { PLAYER_W, SUPER_H, TILE } from '../../physics/constants.ts'
import { NO_INPUT } from '../../physics/player.ts'
import { isSolid, parseLevel, tileAt } from '../../physics/tilemap.ts'
import { Camera, VIEW_H, logicalViewWidth } from '../../render/camera.ts'
import { cloneSim } from '../../toolkit/reachability.ts'
import { profileRules } from '../level-rules.ts'
import { BELT, DROP, FLOOD, FLOOR, GATE, HALL, LEVEL_META, LEVEL_ROWS, LOFT, LOW, PIT, RIM, ROOF_SHAFT, SHAFT, STREAM, TUBE, YARD } from './test-4-4.level.ts'

export const MAP = parseLevel(LEVEL_ROWS)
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
    const { deaths } = this.sim
    stepSim(this.sim, { ...IDLE, ...keys })
    const p = this.sim.player
    if (keys.echoPressed === true && this.sim.field.airCharges < before) this.echoes.push({ col: this.col, at: this.sim.frames, done: null })
    this.camera.update(p.x, p.y, p.h, MAP.cols * TILE, MAP.rows * TILE, p.vx, p.grounded)
    if (this.sim.deaths > deaths) return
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
    const { deaths } = this.sim
    for (let f = 0; f < limit; f++) {
      if (done()) return
      this.step(keys())
      if (this.sim.deaths > deaths) throw new Error(`${what}: he died`)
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
    this.until(`walk to ${col}`, () => Math.abs(this.sim.player.x - col * TILE) <= 3 && this.sim.player.vx === 0 && this.sim.player.grounded, () => this.steer(col), limit)
  }

  /** Go right, or left, until his left edge has passed the column. */
  pass(col: number, limit = 1500): void {
    const right = this.col < col
    this.until(`pass ${col}`, () => (right ? this.col >= col : this.col <= col), () => ({ right, left: !right, sprint: this.run }), limit)
  }

  /**
   * Jump and steer towards `col` in the air, holding jump for `hold` frames, with an Echo `echoAt` frames
   * after the jump. Ends as he stands on something, or floats.
   */
  jump(col: number, { hold = 40, echoAt = -1 }: { hold?: number; echoAt?: number } = {}): void {
    const { deaths } = this.sim
    for (let t = 0; t < 400; t++) {
      this.step({ ...this.steer(col), sprint: this.run, jump: t < hold, jumpPressed: t === 0, echoPressed: t === echoAt })
      if (this.sim.deaths > deaths) throw new Error(`jump to ${col}: he died`)
      if (t > 3 && this.sim.player.grounded) return
    }
    throw new Error(`jump to ${col}: never landed`)
  }

  /** Press the Echo key; the Echo must appear. */
  echo(keys: Partial<SimInput> = {}): void {
    const before = this.echoes.length
    this.step({ ...keys, echoPressed: true })
    if (this.echoes.length === before) throw new Error(`no Echo at ${this.col.toFixed(2)},${this.row.toFixed(2)}`)
  }

  /** The column of his newest Echo's left edge. */
  get echoCol(): number {
    return (this.sim.field.echoes.at(-1)?.x ?? Number.NaN) / TILE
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
  return q.sim.deaths === deaths && (power === 'small' || q.sim.power === power)
}

/** Watch until the way ahead is clear, then go: `go` is first tried on a copy, and may cost neither a hit nor a life. */
export function whenClear(p: Pilot, what: string, go: (q: Pilot) => void, keys: () => Partial<SimInput> = () => ({})): void {
  const clear = (): boolean => p.sim.frames % 3 === 0 && works(new Pilot(p.run, cloneSim(p.sim)), go)
  p.until(what, clear, keys, 900)
  go(p)
}

const clock = (p: Pilot, what: string, period: number, call: number, keys?: () => Partial<SimInput>): void =>
  p.until(what, () => p.sim.frames % period === call, keys)

/** Step 1: an Echo in the shaft, up past the blades on its right end, and off at the top. */
export interface Rise {
  /** The frame of the saw's clock at which he jumps. */
  readonly call?: number
  readonly echoAt?: number
  /** Where he jumps, and where he stands on the Echo as it passes the blades. */
  readonly at?: number
  readonly lean?: number
  /** Off into the pocket for the coin, and up on a second Echo. */
  readonly coin?: boolean
}
export function shaft(p: Pilot, { call = 84, echoAt = 20, at = 16.1, lean = 28, coin = false }: Rise = {}): void {
  p.walkTo(at)
  clock(p, 'the saw', SAW_PERIOD_F, call)
  p.jump(at, { hold: 30, echoAt })
  if (p.onSolid) throw new Error('shaft: he missed his Echo')
  if (coin) {
    p.until('the pocket', () => p.row <= SHAFT.saw - 1, () => p.steer(Math.min(p.echoCol + lean / TILE, SHAFT.end - 1.1)), 240)
    p.jump(11.4, { hold: 12 })
    if (!p.onSolid || p.col > SHAFT.from) throw new Error('shaft: not in the pocket')
    p.echoDone()
    p.walkTo(10.4)
    p.pass(12.3)
    p.jump(15.6, { hold: 20, echoAt: 18 })
    if (p.onSolid) throw new Error('shaft: he missed his second Echo')
  }
  p.until('near the ledge', () => p.row <= LOFT + 1.5, () => p.steer(Math.min(p.echoCol + lean / TILE, SHAFT.end - 1.1)), 240)
  p.jump(SHAFT.end + 0.8, { hold: 14 })
  p.until('the ledge', () => p.onSolid, () => ({ right: true }), 30)
  p.echoDone()
}

/** Step 2: down onto the belt, against it until the door is about to open, and through. */
export function belt(p: Pilot, { call = 230, hold = 20, from = BELT.from }: { call?: number; hold?: number; from?: number } = {}): void {
  if (p.col < BELT.first + 1) {
    p.walkTo(BELT.first - 1.2)
    p.until('the first door', () => timedDoorOpen(p.sim.timedDoors.find((d) => d.x === BELT.first * TILE)!, p.sim.frames))
  }
  p.until('the belt', () => p.onSolid && p.row === LOW, () => ({ right: p.col < BELT.from + 0.3, left: p.col > BELT.from + 0.8 }), 300)
  clock(p, 'the door', 240, call, () => p.steer(from))
  p.pass(BELT.end - 0.5, 60)
  p.jump(BELT.door + 2.5, { hold })
  if (p.col < BELT.door) throw new Error('belt: not through the door')
}

/** Step 3: over the kerb, an Echo for the bot, and over it while the belt takes the Echo away. */
export function yard(p: Pilot, { decoy = true }: { decoy?: boolean } = {}): void {
  if (p.col < YARD.in - 1.6) p.walkTo(YARD.in - 1.6)
  whenClear(p, 'the yard', (q) => yardGo(q, decoy))
}

export function yardGo(q: Pilot, decoy: boolean): void {
  const { deaths } = q.sim
  if (q.col < YARD.in + 1) q.jump(YARD.in + 2, { hold: 12 })
  if (decoy && q.col < YARD.in + 3) {
    q.pass(YARD.in + 3)
    q.jump(YARD.in + 6, { hold: 16, echoAt: 16 })
  }
  if (q.sim.player.onPlatform) q.jump(q.col + 5, { hold: 10 })
  for (let t = 0; t < 600 && q.col < YARD.out - 1.8; t++) {
    const bot = q.sim.enemies.enemies.find((e) => e.kind === 'chaser-bot' && !e.dead)
    const ahead = bot === undefined ? Infinity : bot.x - q.sim.player.x
    if (ahead > 0 && ahead < 44) q.jump(YARD.out, { hold: 10 })
    else q.step({ right: true, sprint: q.run })
    if (q.sim.deaths > deaths) throw new Error('yard: he died')
  }
  q.jump(YARD.end, { hold: 10 })
  if (q.row < FLOOR - 0.5) q.pass(YARD.out + 1.1, 60)
  if (q.col < YARD.out) throw new Error('yard: not out')
}

/** Step 4: out on the fan, and through the door at its far end. */
export function fan(p: Pilot, { call = 200, echoAt = 26, hold = 14, off = 85, coin = false, under = 5.2 }: { call?: number; echoAt?: number; hold?: number; off?: number; coin?: boolean; under?: number } = {}): void {
  p.walkTo(PIT.from - 1.5)
  clock(p, 'the fan', FAN_PERIOD_F, call)
  p.pass(PIT.from - 0.6)
  p.jump(PIT.from + 4, { hold, echoAt })
  if (p.onSolid) throw new Error('fan: he missed his Echo')
  if (coin) {
    const { relicCoins } = p.sim
    const before = relicCoins.collected
    p.until('under the coin', () => p.col > PIT.end - under, () => p.steer(p.echoCol + 1.2), 200)
    const t0 = p.sim.frames
    p.until('the coin', () => p.sim.frames > t0 + 4 && p.sim.player.grounded, () => ({ ...p.steer(p.echoCol + 0.8), jump: p.sim.frames < t0 + 14, jumpPressed: p.sim.frames === t0 }), 60)
    if (relicCoins.collected === before) throw new Error('fan: he missed the coin')
  }
  p.until('the end of the ride', () => p.sim.frames % FAN_PERIOD_F >= off && p.sim.frames % FAN_PERIOD_F < 120, () => p.steer(p.echoCol + 1.2), 240)
  // Close under the roof a jump ends on the Echo again, a step further on.
  for (let n = 0; n < 4 && !p.onSolid; n++) p.jump(PIT.end + 1.5)
  if (!p.onSolid || p.col < PIT.end) throw new Error('fan: not through the door')
  p.echoDone()
}

/** Step 5: the Echo into the stream, back into the tube, up and through the gate. */
export function stream(p: Pilot, { call = 0, at = STREAM.from + 1.1, late = 0, jump = true }: { call?: number; at?: number; late?: number; jump?: boolean } = {}): void {
  if (p.col > TUBE.from - 0.7 && p.col < TUBE.end) {
    p.until('up the tube', () => p.onSolid && p.row <= HALL, () => (p.row < HALL + 1.2 ? { left: true } : p.steer(TUBE.from + 0.6)), 300)
  }
  if (p.row <= HALL && p.col < TUBE.end + 1) {
    // Up here too early: left over the block and down the hole.
    p.until('the drop', () => p.row > HALL + 1 && p.col < TUBE.from, () => ({ left: p.col > DROP + 0.2, right: p.col < DROP, jump: p.row <= HALL, jumpPressed: p.onSolid }), 600)
    p.until('the bank', () => p.onSolid)
  }
  if (p.col < TUBE.end) {
    p.until('through the tube', () => p.onSolid && p.col > TUBE.end - 0.1 && p.row === FLOOR, () => ({ right: p.col < TUBE.end + 0.2 }), 300)
  }
  p.walkTo(STREAM.from - 1)
  clock(p, 'the eel', EEL_PERIOD_F, call)
  p.until('the stream', () => p.col >= at && p.row >= FLOOR - 0.03, () => p.steer(at + 0.1), 200)
  p.echo()
  p.until('his Echo', () => p.sim.player.grounded, () => ({}), 30)
  p.jump(STREAM.from - 1.4, { hold: 14 })
  p.until('the bank', () => p.onSolid, () => ({ left: true }), 200)
  p.wait(late)
  // A jump into the tube's side saves half of the way up.
  p.until('the bank’s end', () => p.col < TUBE.end + 1.2, () => ({ left: true }), 60)
  const t0 = p.sim.frames
  p.until('the tube', () => p.col < TUBE.end - 0.3, () => ({ left: true, jump, jumpPressed: jump && p.sim.frames === t0 }), 90)
  p.until('up the tube', () => p.row <= HALL, () => (p.row < HALL + 1.2 ? { right: true } : p.steer(TUBE.from + 0.8)), 300)
  p.pass(GATE + 1.1, 90)
  p.echoDone()
}

/** Step 6's coin: up from an Echo. */
export function hallCoin(p: Pilot): void {
  p.walkTo(102.6)
  p.jump(103, { hold: 40, echoAt: 24 })
  p.jump(103.2, { hold: 40 })
  p.until('the floor', () => p.onSolid, () => p.steer(105))
}

/** Step 7, first half: up through the roof and onto the rim. */
export function roof(p: Pilot, { at = 112.6, echoAt = 20 }: { at?: number; echoAt?: number } = {}): void {
  p.walkTo(at)
  p.jump(at, { hold: 30, echoAt })
  if (p.onSolid) throw new Error('roof: he missed his Echo')
  p.until('near the rim', () => p.row <= RIM + 2, () => ({}), 240)
  p.jump(ROOF_SHAFT.end + 1.5, { hold: 20 })
  if (!p.onSolid || p.row > RIM) throw new Error('roof: not on the rim')
  p.echoDone()
}

/** Step 7, second half: an Echo into the flood, over the bar, past the eel, and off at the brink. */
export function flood(p: Pilot, { call = 220, at = FLOOD.from + 1.2, hop = 8, off = FLOOD.end - 0.2, late = 0 }: { call?: number; at?: number; hop?: number; off?: number; late?: number } = {}): void {
  p.walkTo(FLOOD.from - 1.5)
  clock(p, 'the eel', EEL_PERIOD_F, call)
  p.until('the flood', () => p.col >= at && p.row >= RIM - 0.03, () => p.steer(at + 0.1), 200)
  p.echo()
  p.until('his Echo', () => p.sim.player.grounded, () => ({}), 30)
  p.until('the bar', () => p.sim.player.x + PLAYER_W >= FLOOD.bar * TILE, () => p.steer(p.echoCol + 0.9), 90)
  p.wait(late)
  const t0 = p.sim.frames
  p.until('over the bar', () => p.sim.frames > t0 + 4 && p.sim.player.grounded, () => {
    const t = p.sim.frames - t0
    const over = p.col > FLOOD.bar + 0.3
    return { ...(over ? p.steer(p.echoCol + 0.8) : { right: true }), jump: t < hop, jumpPressed: t === 0 }
  }, 90)
  if (!p.sim.player.onPlatform) throw new Error('flood: he missed his Echo')
  p.until('the brink', () => p.col >= off, () => p.steer(p.echoCol + 1.2), 200)
  p.jump(FLOOD.far + 1, { hold: 40 })
  if (!p.onSolid || p.col < FLOOD.far - 1) throw new Error('flood: not on the far bank')
  p.echoDone()
}

export interface Way {
  readonly run: boolean
  readonly coins: boolean
}

/** From wherever he stands or swims to the flag: every step that still lies ahead of him, in order. */
export function playOn(p: Pilot, { run, coins }: Way, log: (what: string, p: Pilot) => void = () => {}): void {
  if (p.col < SHAFT.end && p.row > LOFT) {
    if (p.row <= SHAFT.saw) {
      whenClear(p, 'the blades', (q) => q.until('the foot', () => q.onSolid && q.row > SHAFT.saw, () => q.steer(SHAFT.end - 1.2), 400))
    }
    shaft(p, { coin: coins })
  }
  log('1 shaft', p)
  if (p.col < BELT.door - 0.8) belt(p)
  log('2 belt', p)
  if (p.col < YARD.out) yard(p, { decoy: !run })
  log('3 yard', p)
  if (p.col < PIT.end - 0.8) fan(p, coins ? { coin: true, echoAt: 22 } : {})
  log('4 fan', p)
  if (p.col < GATE + 1 || (p.col < STREAM.end && p.row > HALL)) stream(p)
  log('5 stream', p)
  if (p.col < ROOF_SHAFT.from - 4) {
    if (coins) hallCoin(p)
    p.pass(ROOF_SHAFT.from - 4)
  }
  log('6 hall', p)
  if (p.row <= RIM && p.col < ROOF_SHAFT.from) {
    p.pass(ROOF_SHAFT.from - 0.7)
    p.jump(ROOF_SHAFT.end + 1)
  }
  if (p.col < ROOF_SHAFT.end - 0.8 && p.row > RIM) roof(p)
  log('7a roof', p)
  if (p.col < FLOOD.far - 0.8) flood(p)
  log('7b flood', p)
  p.until('the flag', () => p.sim.goalReached, () => ({ right: p.col < FLOOD.far + 1.5, left: p.col > FLOOD.far + 2.5, sprint: run }), 300)
}

/** The whole room from start to flag. */
export function playRoom(way: Way, log?: (what: string, p: Pilot) => void): Pilot {
  const p = new Pilot(way.run)
  playOn(p, way, log)
  return p
}

/** Pip at a place, small or Super. */
export function standing(col: number, row: number, tall = false, run = false): Pilot {
  const p = new Pilot(run)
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
  const doors = LEVEL_ROWS.flatMap((line, row) => [...line].flatMap((ch, col) => ('TUWD'.includes(ch) ? [{ col, row }] : [])))
  for (let row = 2; row < MAP.rows; row++) {
    for (let col = 1; col < MAP.cols - 1; col++) {
      const ch = tileAt(MAP, col, row)
      const water = '~}Z'.includes(ch)
      const free = !isSolid(tileAt(MAP, col, row - 1)) && !isSolid(tileAt(MAP, col, row - 2))
      // Not inside a shut door.
      const inDoor = doors.some((door) => door.col === col && row > door.row - 3 && row <= door.row + 1)
      if (free && !inDoor && (water || isSolid(ch))) places.push({ col, row, water })
    }
  }
  return places
}
