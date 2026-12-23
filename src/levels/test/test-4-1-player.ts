/**
 * Scripted players for `test-4-1`. They play the room through the real fixed step with key presses alone,
 * and the camera follows them, so a head out of the picture is seen.
 */
import { createSim, stepSim, type SimInput, type SimRules, type SimState } from '../../game/sim.ts'
import { NO_INPUT } from '../../physics/player.ts'
import { PLAYER_W, TILE } from '../../physics/constants.ts'
import { parseLevel } from '../../physics/tilemap.ts'
import { Camera, VIEW_H, logicalViewWidth } from '../../render/camera.ts'
import { profileRules } from '../level-rules.ts'
import { LEVEL_META, LEVEL_ROWS } from './test-4-1.level.ts'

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

  get feet(): number {
    return this.sim.player.y + this.sim.player.h
  }

  /** On the map's own ground, not on an Echo. */
  get onSolid(): boolean {
    return this.sim.player.grounded && !this.sim.player.onPlatform
  }

  step(keys: Partial<SimInput> = {}): void {
    const before = this.sim.field.airCharges
    stepSim(this.sim, { ...IDLE, ...keys })
    const p = this.sim.player
    if (keys.echoPressed === true && this.sim.field.airCharges < before) {
      this.echoes.push({ col: p.x / TILE, row: this.feet / TILE, at: this.sim.frames, toSolid: null })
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
    const p = this.sim.player
    throw new Error(`${what}: not after ${limit} frames, at ${(p.x / TILE).toFixed(2)},${(this.feet / TILE).toFixed(2)}`)
  }

  /** The keys that bring him to rest at `x`, braking in time. */
  private steer(x: number): Partial<SimInput> {
    const p = this.sim.player
    const grip = p.onPlatform ? 3 : 0.125
    const ahead = x - p.x - (p.vx * Math.abs(p.vx)) / grip
    return { right: ahead > 1.5, left: ahead < -1.5 }
  }

  /** Walk to the column (his left edge) and stand there. */
  walkTo(col: number, limit = 1500): void {
    const p = (): SimState['player'] => this.sim.player
    this.until(`walk to ${col}`, () => Math.abs(p().x - col * TILE) <= 3 && p().vx === 0 && p().grounded, () => this.steer(col * TILE), limit)
  }

  /** Go right, or left, until his left edge has passed the column. */
  pass(col: number, limit = 1500): void {
    const x = col * TILE
    const right = this.sim.player.x < x
    this.until(`pass ${col}`, () => (right ? this.sim.player.x >= x : this.sim.player.x <= x), () => ({ right, left: !right, sprint: this.run }), limit)
  }

  /**
   * Jump and steer towards `col` in the air, holding jump for `hold` frames, with an Echo `echoAt` frames
   * after the jump. Ends as he stands on something.
   */
  jump(col: number, { hold = 40, echoAt = -1 }: { hold?: number; echoAt?: number } = {}): void {
    const press = (t: number): Partial<SimInput> => ({
      ...this.steer(col * TILE),
      sprint: this.run,
      jump: t < hold,
      jumpPressed: t === 0,
      echoPressed: t === echoAt,
    })
    for (let t = 0; t < 400; t++) {
      this.step(press(t))
      if (t > 3 && this.sim.player.grounded) return
    }
    throw new Error(`jump to ${col}: never landed`)
  }

  /** Stand on the Echo until his feet are at `row` or above, or it stops for `calm` frames. */
  rideTo(row: number): void {
    this.until(`ride to ${row}`, () => this.feet <= row * TILE, () => ({}), 240)
  }

  /** Steer to the column and stand on solid ground there. */
  stepTo(col: number): void {
    this.until(`step to ${col}`, () => this.onSolid && Math.abs(this.sim.player.x - col * TILE) < TILE, () => this.steer(col * TILE), 200)
  }
}

export const PLAYER_COLS = PLAYER_W / TILE
