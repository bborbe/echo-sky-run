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
import { BELT, BLOCK_ROW, FLOOD, FLOOR, GALLERY, GATE, HALL, LEDGE, LEVEL_META, LEVEL_ROWS, LIFT, LOCH, OPEN_SKY, PIT, POOL, RIM, SHAFT, STAIR, STEPS, STREAM, TUBE } from './test-4-4.level.ts'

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
  /** He holds the jump key: before he can press it again he lets go of it for a frame. */
  private held = false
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

  step(wanted: Partial<SimInput> = {}): void {
    const keys = wanted.jumpPressed === true && this.held ? { ...wanted, jump: false, jumpPressed: false } : wanted
    this.held = keys.jump === true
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
  jump(col: number, { hold = 40, echoAt = -1, over = () => col }: { hold?: number; echoAt?: number; over?: () => number } = {}): void {
    const { deaths } = this.sim
    if (this.held) this.step(this.steer(col))
    for (let t = 0; t < 400; t++) {
      this.step({ ...this.steer(over()), sprint: this.run, jump: t < hold, jumpPressed: t === 0, echoPressed: t === echoAt })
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

/** Step 1: an Echo in the shaft, up past the saw, and off at the top. */
export interface Rise {
  /** The frame of the saw's clock at which he jumps. */
  readonly call?: number
  readonly echoAt?: number
  readonly at?: number
  /** Off to the left first, for the coin. */
  readonly coin?: boolean
}
export function shaft(p: Pilot, { call = 50, echoAt = 22, at = SHAFT.from + 1.2, coin = false }: Rise = {}): void {
  p.walkTo(at)
  clock(p, 'the saw', SAW_PERIOD_F, call)
  p.jump(at, { hold: 30, echoAt })
  if (p.onSolid) throw new Error('shaft: he missed his Echo')
  p.until('the ledge', () => p.row <= FLOOR, () => p.steer(p.echoCol + 0.6), 240)
  if (coin) {
    p.jump(SHAFT.from - 2.4, { hold: 10 })
    p.pass(SHAFT.from - 2.6)
    p.pass(SHAFT.from - 1.5)
    p.jump(SHAFT.end + 1, { hold: 24 })
  } else p.jump(SHAFT.end + 1, { hold: 10 })
  if (!p.onSolid || p.col < SHAFT.end - 0.7) throw new Error('shaft: not on the ledge')
  p.echoDone()
}

/** Step 2: against the belt to the door, and through when it opens. */
export function belt(p: Pilot, { from = BELT.end - 0.8 }: { from?: number } = {}): void {
  p.until('the door', () => p.col >= BELT.door + 1, () => ({ right: p.col < from || doorOpen(p) || p.col > BELT.end - 0.7 }), 500)
}
const doorOpen = (p: Pilot): boolean => timedDoorOpen(p.sim.timedDoors[0], p.sim.frames)

/** Step 3: from the bank up the chimney, over the gap on the wind, and along the belt to the ledge. */
export interface Lift {
  /** The frame of the fan's clock at which he jumps. */
  readonly call?: number
  readonly echoAt?: number
  /** Where in the chimney he leaves his Echo. */
  readonly at?: number
  /** He jumps off as soon as he is this far. */
  readonly off?: number
  /** In the wrong wind he steps onto the chimney's wall, and leaves a second Echo there. */
  readonly second?: boolean | 'if needed'
}
export function lift(p: Pilot, { call = 170, echoAt = 24, at = LIFT.from + 1.4, off = LIFT.ledge - 3, second = 'if needed' }: Lift = {}): void {
  if (p.row <= FLOOR) p.walkTo(LIFT.from - 1.2)
  clock(p, 'the wind', FAN_PERIOD_F, call)
  p.jump(at, { hold: 30, echoAt })
  if (p.onSolid) throw new Error('lift: he missed his Echo')
  p.until('the top', () => p.row <= LIFT.top, () => p.steer(p.echoCol + 0.6), 240)
  const ride = (q: Pilot): void => overGap(q, off)
  if (second === true || (second === 'if needed' && !works(new Pilot(p.run, cloneSim(p.sim)), ride))) {
    // On with the wind as far as it blows, and then onto the wall or the belt: there he may leave another Echo.
    p.until('the wind is over', () => fanWind(p) <= 0, () => p.steer(p.echoCol + 1), 240)
    p.echoDone()
    p.jump(p.col < LIFT.wall - 1 ? LIFT.wall + 0.1 : LIFT.belt + 0.6, { hold: 8 })
    if ((p.row !== LIFT.foot && p.row !== LIFT.run) || !p.onSolid) throw new Error('lift: not on the wall or the belt')
    if (p.col < LIFT.belt - 1) whenClear(p, 'the wind', (q) => fromWall(q, off), () => p.steer(LIFT.wall + 0.1))
    else fromBelt(p, off)
  } else ride(p)
  p.echoDone()
  overSaw(p)
}
const fanWind = (p: Pilot): number => {
  const f = p.sim.frames % FAN_PERIOD_F
  return f < 90 ? 1 : f >= 120 && f < 210 ? -1 : 0
}
/** On his Echo to the ledge. */
function overGap(p: Pilot, off: number): void {
  p.until('the ride', () => p.col >= off, () => p.steer(p.echoCol + 1.2), 240)
  p.jump(LIFT.ledge + 0.5, { hold: 40 })
  if (p.row > LEDGE) throw new Error('lift: not on the ledge')
}
/** A fresh Echo from the chimney's wall. */
function fromWall(p: Pilot, off: number): void {
  p.jump(LIFT.gap + 0.6, { hold: 30, echoAt: 22 })
  if (p.onSolid) throw new Error('lift: he missed his second Echo')
  overGap(p, off)
}
/** A fresh Echo over the belt, which takes both on. */
function fromBelt(p: Pilot, off: number): void {
  p.jump(LIFT.belt + 1.4, { hold: 30, echoAt: 22 })
  if (p.onSolid) throw new Error('lift: he missed his second Echo')
  overGap(p, off)
}
/** On the ledge: over the saw once it is in. */
export function overSaw(p: Pilot): void {
  if (p.col < LIFT.saw) {
    p.walkTo(LIFT.saw - 1.6)
    whenClear(p, 'the saw', (q) => q.jump(LIFT.sawEnd + 0.6, { hold: 14 }))
  }
}

/** Step 4: on an Echo under the wall, and with it up out of the water. */
export interface Loch {
  /** Where in the stream he leaves his Echo. */
  readonly at?: number
  /** Off as soon as his feet are this many rows over the next bank (below it when negative). */
  readonly off?: number
}
export function loch(p: Pilot, { at = LOCH.from + 0.9, off = -1 }: Loch = {}): void {
  if (p.row < LOCH.level) p.until('the bank', () => p.onSolid && p.row === LOCH.level, () => ({ right: true }), 500)
  if (p.col < LOCH.from + 0.4) p.until('the stream', () => p.col >= at && Math.abs(p.row - LOCH.level) < 0.03, () => p.steer(at + 0.1), 200)
  p.until('the surface', () => (p.onSolid && p.row <= LOCH.level) || Math.abs(p.row - LOCH.level) < 0.03, () => ({}), 200)
  if (p.col > LOCH.wall - 0.8) {
    // Too far for it: swim on to the dry tiles.
    p.walkTo(LOCH.beach + 0.7)
    p.jump(LOCH.beach + 0.4, { hold: 30, echoAt: 20 })
  } else {
    p.echo()
    p.until('his Echo', () => p.sim.player.grounded, () => ({}), 40)
  }
  p.until('the lift', () => p.row <= FLOOR - off, () => p.steer(p.echoCol + 1), 240)
  p.jump(LOCH.end + 1, { hold: 20 })
  if (!p.onSolid || p.row > FLOOR) throw new Error('loch: not on the bank')
  p.echoDone()
}

/** Step 5: off the bank with a run, the Echo in the air, over on the fan, and off to the ledge. */
export interface Glide {
  /** The frame of the fan's clock at which he starts to run. */
  readonly call?: number
  /** Where his toes are as he jumps, in tiles from the edge. */
  readonly edge?: number
  /** Frames from the jump to the Echo; he holds the jump key until then. */
  readonly hold?: number
  readonly coin?: boolean
}
export function fan(p: Pilot, { call = 200, edge = -0.4, hold = 28, coin = false }: Glide = {}): void {
  p.walkTo(PIT.from - 4.5)
  clock(p, 'the fan', FAN_PERIOD_F, call)
  p.until('the edge', () => p.col + 0.75 >= PIT.from + edge, () => ({ right: true, sprint: p.run }), 200)
  for (let t = 0; t < hold; t++) p.step({ right: true, sprint: p.run, jump: true, jumpPressed: t === 0 })
  p.echo()
  p.until('his Echo', () => p.sim.player.grounded, () => ({}), 60)
  if (p.onSolid) throw new Error('fan: he missed his Echo')
  const [echo] = p.sim.field.echoes.slice(-1)
  if (coin) {
    const { relicCoins } = p.sim
    const before = relicCoins.collected
    p.until('under the coin', () => p.col > PIT.from + 5.2, () => p.steer(p.echoCol + 0.6), 200)
    // Up, and down on the Echo again, which has gone on meanwhile.
    p.jump(p.col, { hold: 30, over: () => p.echoCol + 0.6 })
    if (relicCoins.collected === before) throw new Error('fan: he missed the coin')
  }
  // Off when the ledge is near, or the wind is over.
  const off = (): boolean => {
    const f = p.sim.frames % FAN_PERIOD_F
    return echo.x + echo.w >= (PIT.end - 2.5) * TILE || echo.life < 36 || (f >= 74 && f < 120)
  }
  // He rides at its back, for a run over it into the last jump.
  p.until('the ride', off, () => p.steer(p.echoCol + 0.1), 240)
  p.until('its front', () => p.sim.player.x >= echo.x + 22 || !p.sim.player.grounded, () => ({ right: true, sprint: p.run }), 40)
  p.jump(PIT.end + 0.6, { hold: 30 })
  if (!p.onSolid || p.row > PIT.ledge) throw new Error('fan: not over')
  p.echoDone()
}

/** Out of the pit again: onto its step, and up to the bank. */
export function outOfPit(p: Pilot): void {
  p.until('the pit’s floor', () => p.onSolid)
  if (p.row === PIT.floor) {
    p.walkTo(PIT.from + 2.6)
    p.jump(PIT.from + 1, { hold: 30 })
  }
  p.jump(PIT.from - 1.5, { hold: 30 })
  if (p.row > FLOOR) throw new Error('pit: not out')
}

/** Step 6: the Echo into the stream, back onto the step, up and through the gate. */
export interface Race {
  readonly call?: number
  readonly at?: number
  /** Frames he hesitates on the Echo. */
  readonly late?: number
}
export function stream(p: Pilot, { call = 0, at = STREAM.from + 1, late = 0 }: Race = {}): void {
  // From the gallery he drops down; from the way in he goes up the two steps.
  p.until('the bank', () => p.onSolid && p.row === POOL && p.col > STREAM.edge, () => ({ right: p.col < STREAM.edge + 1.4, left: p.col > STREAM.from - 0.9, jump: p.row > POOL && p.col > STREAM.edge - 0.9, jumpPressed: p.onSolid && p.row > POOL && p.col > STREAM.edge - 0.9 }), 400)
  p.walkTo(STREAM.from - 0.9)
  clock(p, 'the eel', EEL_PERIOD_F, call)
  p.until('the stream', () => p.col >= at && p.row >= POOL - 0.03, () => p.steer(at + 0.1), 200)
  p.echo()
  p.until('his Echo', () => p.sim.player.grounded, () => ({}), 30)
  p.wait(late)
  const t0 = p.sim.frames
  // Off the Echo to the bank, or into the water before it; and with a second jump onto the gallery.
  p.until('the bank', () => p.sim.frames > t0 + 4 && p.onSolid, () => ({ left: true, sprint: p.run, jump: p.sim.frames < t0 + 14, jumpPressed: p.sim.frames === t0 }), 300)
  p.until('the gallery', () => p.onSolid && p.row <= GALLERY, () => ({ left: true, sprint: p.run, jump: true, jumpPressed: p.onSolid }), 200)
  p.until('the gate', () => p.col < GATE - 0.8, () => ({ left: true, sprint: p.run }), 200)
  p.echoDone()
}

/** Behind the gate: up the step and into the hall. */
export function stair(p: Pilot): void {
  // Straight up through both boards, and off to the right.
  p.until('the hall', () => p.onSolid && p.row <= HALL, () => ({ right: p.row <= HALL + 1 && p.col < STAIR.hall + 0.6, jump: true, jumpPressed: p.onSolid }), 300)
}

/** Step 7's coin: up from an Echo. */
export function hallCoin(p: Pilot): void {
  p.walkTo(111.6)
  p.jump(112, { hold: 30, echoAt: 20 })
  p.jump(112.2, { hold: 40 })
  p.until('the floor', () => p.onSolid, () => p.steer(114))
}

/** Step 8: up the stairs and out to the rim. */
export function out(p: Pilot): void {
  if (p.row === HALL) {
    p.walkTo(STEPS.from - 1.8)
    p.jump(STEPS.from + 0.8, { hold: 30 })
  }
  if (p.row === HALL - 3) p.jump(STEPS.second + 0.8, { hold: 30 })
  if (p.row > RIM) p.jump(STEPS.rim + 0.8, { hold: 30 })
  p.pass(STEPS.rim + 0.8)
  if (p.row > RIM) throw new Error('out: not on the rim')
}

/** Step 8: an Echo into the flood, over the block, past the eel, and off at the brink. */
export interface Ride {
  readonly call?: number
  readonly at?: number
  readonly hold?: number
  /** Frames he stands still at the block. */
  readonly late?: number
  /** How far the Echo's front is out behind the block, in px, when he steps down. */
  readonly out?: number
  readonly off?: number
}
export function flood(p: Pilot, { call = 230, at = FLOOD.from + 0.8, hold = 16, late = 0, out = 22, off = OPEN_SKY + 0.1 }: Ride = {}): void {
  p.walkTo(TUBE.from - 1)
  clock(p, 'the eel', EEL_PERIOD_F, call)
  p.until('the flood', () => p.col >= at && p.row >= RIM - 0.03, () => p.steer(at + 0.1), 200)
  p.echo()
  p.until('his Echo', () => p.sim.player.grounded, () => ({}), 30)
  p.until('the block', () => p.sim.player.x + PLAYER_W >= FLOOD.block * TILE - 0.01, () => ({ right: true }), 90)
  for (let f = 0; f < late; f++) p.step({ right: true })
  const [echo] = p.sim.field.echoes.slice(-1)
  p.jump(FLOOD.block + 0.3, { hold })
  if (p.row !== BLOCK_ROW) throw new Error('flood: not on the block')
  p.until('the Echo', () => echo.x + echo.w >= FLOOD.blockEnd * TILE + out, () => p.steer(FLOOD.blockEnd - 0.6), 120)
  p.until('down again', () => p.row > BLOCK_ROW + 1 && p.sim.player.grounded, () => ({ right: p.col < FLOOD.blockEnd + 0.02 }), 60)
  if (!p.sim.player.onPlatform) throw new Error('flood: he missed his Echo')
  p.until('the brink', () => p.col >= off, () => p.steer(p.echoCol + 1.2), 200)
  p.jump(FLOOD.far + 1, { hold: 40 })
  if (!p.onSolid || p.row > RIM || p.col < FLOOD.far - 1) throw new Error('flood: not on the far bank')
  p.echoDone()
}

/** Back below the flood, and up at the rim. */
export function underFlood(p: Pilot): void {
  if (p.col >= FLOOD.from - 0.5 && p.row < RIM + 3) p.until('the rim', () => p.onSolid && p.row <= RIM, () => ({ left: true }), 300)
  p.until('the rim', () => p.onSolid && p.row <= RIM, () => (p.row < RIM + 0.8 ? { left: true } : p.steer(TUBE.from + 0.6)), 900)
}

export interface Way {
  readonly run: boolean
  readonly coins: boolean
}

/** From wherever he stands or swims to the flag: every step that still lies ahead of him, in order. */
export function playOn(p: Pilot, { run, coins }: Way, log: (what: string, p: Pilot) => void = () => {}): void {
  if (p.col < SHAFT.end - 0.7 && p.row > FLOOR) shaft(p, { coin: coins })
  else if (p.col < SHAFT.from) {
    p.walkTo(SHAFT.from - 2.6)
    p.pass(SHAFT.from - 1.5)
    p.jump(SHAFT.end + 1, { hold: 24 })
  }
  log('1 shaft', p)
  if (p.col < BELT.door) belt(p)
  log('2 belt', p)
  if (p.col < LIFT.ledge && p.col > LIFT.belt - 0.7 && p.row > LIFT.top && p.row <= LIFT.run) {
    fromBelt(p, LIFT.ledge - 3)
    overSaw(p)
  } else if (p.col < LIFT.belt && p.row > LEDGE) {
    if (p.row > FLOOR && p.col > LIFT.wall - 0.8) p.walkTo(LIFT.from + 1.4)
    if (p.row > FLOOR) p.jump(LIFT.from - 1.2, { hold: 40 })
    lift(p)
  } else if (p.row === LEDGE && p.col < LIFT.down) overSaw(p)
  log('3 lift', p)
  if (p.col < LOCH.end - 0.7) loch(p)
  log('4 loch', p)
  // On the gallery's side of the gate, or on the step behind it.
  const behind = p.col < GATE - 0.7 && p.col > STAIR.from - 0.1 && p.row <= GALLERY
  if (p.row > FLOOR && p.col < PIT.end) outOfPit(p)
  if (p.col < PIT.end - 0.7 && !behind) fan(p, { coin: coins })
  log('5 fan', p)
  const below = p.row > HALL && p.col < STREAM.end
  if (below && !behind) {
    if (p.col >= STREAM.from) p.until('the bank', () => p.onSolid && p.col < STREAM.from, () => ({ left: true }), 400)
    stream(p)
  }
  if (below) stair(p)
  log('6 stream', p)
  if (coins && p.col < 111) hallCoin(p)
  log('7 hall', p)
  if (p.col < STEPS.rim - 0.7) out(p)
  log('8a out', p)
  // On top of the roof: over it, and down at the brink.
  if (p.row <= RIM - 3 && p.col < FLOOD.end) p.until('down from the roof', () => p.row > RIM, () => ({ right: p.col < FLOOD.end + 1, jump: p.col < FLOOD.from, jumpPressed: p.onSolid && p.col < FLOOD.from }), 500)
  if (p.row > BLOCK_ROW && p.col > FLOOD.block && p.col < FLOOD.end) p.until('the brink', () => p.row > RIM + 3, () => ({ right: true }), 300)
  if (p.col > TUBE.from - 0.7 && p.col < FLOOD.far && p.row > BLOCK_ROW) underFlood(p)
  if (p.col < FLOOD.far - 0.8) flood(p)
  log('8b flood', p)
  p.until('the flag', () => p.sim.goalReached, () => ({ right: p.col < FLOOD.far + 2, left: p.col > FLOOD.far + 2.6, sprint: run }), 300)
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
  const doors = LEVEL_ROWS.flatMap((line, row) => [...line].flatMap((ch, col) => ('TD'.includes(ch) ? [{ col, row }] : [])))
  for (let row = 2; row < MAP.rows; row++) {
    for (let col = 1; col < MAP.cols - 1; col++) {
      const ch = tileAt(MAP, col, row)
      const water = '~}{Z'.includes(ch)
      const free = !isSolid(tileAt(MAP, col, row - 1)) && !isSolid(tileAt(MAP, col, row - 2))
      // Not inside a shut door.
      const inSaw = tileAt(MAP, col, row - 1) === 'z'
      const inDoor = doors.some((door) => door.col === col && row > door.row - 3 && row <= door.row + 1)
      if (free && !inDoor && !inSaw && (water || isSolid(ch) || ch === '=')) places.push({ col, row, water })
    }
  }
  return places
}
