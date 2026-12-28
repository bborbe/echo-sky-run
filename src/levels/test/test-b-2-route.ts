// The scripted clear of test-b-2 (B-2 "The Sleeping Fountain"), the designer's own route from the paper's
// pilot.ts, played through the real simulation. One step per checkpoint: each step starts from a fresh sim
// at its step's column, with its Super tier, and the camera follows with the level's own looks. Tests only:
// the game never imports this file.
//
// The route's columns are the paper's design columns; `px(c)` maps a design column to its map column: the
// rows were built with the design columns from 43 on shifted by `OFF` (5), and steps 4 to 7 sit further
// right by their own shift (`SH`): step 4 by 8, steps 5 to 7 by 35.
import {
  Camera,
  CAMERA_LOOK_MARGIN_X,
  lookBottomMargin,
  lookInAir,
  lookRight,
  lookTop,
  lookTopDown,
} from '../../render/camera.ts'
import { viewSettles } from '../../render/view-rest.ts'
import { createSim, setTier, stepSim, type SimInput, type SimState } from '../../game/sim.ts'
import { NO_INPUT } from '../../physics/player.ts'
import { parseLevel } from '../../physics/tilemap.ts'
import { TILE } from '../../physics/constants.ts'
import { cloneSim } from '../../toolkit/reachability.ts'
import { flagRules } from '../level-rules.ts'
import { LEVEL_META, LEVEL_ROWS, LOOKS } from './test-b-2.level.ts'

export const MAP = parseLevel(LEVEL_ROWS)
export const RULES = flagRules(LEVEL_META as never)
export const T = TILE
const OFF = 5
const G = 14
const W = 15
const IDLE: SimInput = { ...NO_INPUT, echoPressed: false }

/** A sim at the step's start: the player on the bank at `col` (a map column, feet on row `row`), the checkpoint advanced, Super if asked. */
export function mk(col?: number, big = false, row = G): SimState {
  const s = createSim(MAP, undefined, RULES) as any
  if (col !== undefined) {
    s.player.x = col * T
    s.player.y = row * T - s.player.h
    while (s.nextCheckpoint && s.nextCheckpoint.x < col * T - 1 && s.nextCheckpointIndex < s.checkpoints.length - 1) {
      s.respawn = { x: s.nextCheckpoint.x, y: s.nextCheckpoint.y }
      s.nextCheckpointIndex++
      s.nextCheckpoint = s.checkpoints[s.nextCheckpointIndex]
    }
  }
  if (big) setTier(s, 'super')
  return s as SimState
}

/** The route's pilot: steps the real sim, drives the two cameras (4:3 and 16:9) with the level's looks, and notes each Echo press. */
export class Pilot {
  s: any
  cams: Camera[]
  log: { w: string; f: number; x: number; feet: number; open: boolean[]; cams: number[][] }[] = []
  onStep: (() => void) | null = null
  big: boolean
  pause = 0
  constructor(s: SimState, big = false) {
    this.s = s
    this.big = big
    this.cams = [299, 398].map((w) => {
      const c = new Camera()
      c.setViewWidth(w)
      return c
    })
  }
  get x(): number {
    return this.s.player.x
  }
  get feet(): number {
    return this.s.player.y + this.s.player.h
  }
  get p(): any {
    return this.s.player
  }
  step(k: Partial<SimInput> = {}): void {
    stepSim(this.s, { ...IDLE, ...k })
    const p = this.p
    const L = LOOKS as any
    const kr = lookRight(L, p.x, p.y)
    for (const c of this.cams)
      c.update(
        p.x,
        p.y,
        p.h,
        MAP.cols * T,
        MAP.rows * T,
        p.vx,
        viewSettles(p, this.s.field.echoes),
        1,
        undefined,
        kr,
        lookTop(L, p.x, p.y),
        kr === undefined ? undefined : CAMERA_LOOK_MARGIN_X,
        lookTopDown(L, p.x, p.y),
        lookInAir(L, p.x, p.y),
        lookBottomMargin(L, p.x, p.y),
        this.s.cameraStop,
      )
    if (k.echoPressed) {
      if (!this.s.echoPlacedThisStep) throw new Error('C refused ' + JSON.stringify(this.s.echoRefusal) + this.at())
      this.note('C')
    }
    this.onStep?.()
  }
  at(): string {
    return ` f${this.s.frames} x${(this.x / T).toFixed(2)} feet${(this.feet / T).toFixed(2)}`
  }
  note(w: string): void {
    this.log.push({
      w,
      f: this.s.frames,
      x: this.x,
      feet: this.feet,
      open: this.s.switches.doors.map((d: any) => d.open),
      cams: this.cams.map((c) => [c.x, c.y, c.width]),
    })
  }
  until(w: string, done: () => boolean, k: Partial<SimInput> | ((i: number) => Partial<SimInput>) = {}, lim = 600): void {
    for (let i = 0; i < lim; i++) {
      if (done()) return
      const d = this.s.deaths
      this.step(typeof k === 'function' ? k(i) : k)
      if (this.s.deaths > d) throw new Error(w + ' died' + this.at())
    }
    throw new Error(w + ' timeout' + this.at())
  }
  wait(n: number): void {
    for (let i = 0; i < n; i++) this.step()
  }
  think(): void {
    this.wait(this.pause)
  }
  /** brake to rest at x (px) */
  to(x: number, lim = 900): void {
    this.until(
      'to ' + x / T,
      () => Math.abs(this.x - x) <= 2 && this.p.vx === 0 && this.p.grounded,
      () => {
        const p = this.p
        const g = p.onPlatform ? 3 : 0.125
        const a = x - p.x - (p.vx * Math.abs(p.vx)) / g
        return { right: a > 1.5, left: a < -1.5 }
      },
      lim,
    )
  }
  /** jump holding dir; hold frames; stop at land/in water */
  jump(dir: number, hold = 40, until?: () => boolean, aim?: number, sprint = false): void {
    this.until(
      'jump',
      () => (until ? until() : this.s.__j > 3 && this.p.grounded),
      (i: number) => {
        this.s.__j = i + 1
        const p = this.p
        let d = dir
        if (aim !== undefined) {
          const a = aim - p.x - (p.vx * Math.abs(p.vx)) / 0.125
          d = a > 1.5 ? 1 : a < -1.5 ? -1 : 0
        }
        return { right: d > 0, left: d < 0, jump: i < hold, jumpPressed: i === 0, sprint }
      },
      200,
    )
    this.s.__j = 0
  }
  c(k: Partial<SimInput> = {}): void {
    this.step({ ...k, echoPressed: true })
  }
}

let SH = 0
/** Set the design-column shift for a test that drives part of a step itself (steps 4: 8, 5-7: 35). */
export const setSH = (n: number): void => {
  SH = n
}
export const px = (c: number): number => (c >= 43 ? c + OFF + SH : c) * T
export const inWater = (q: Pilot): boolean => q.feet >= W * T - 1
export function boat(q: Pilot, bankEnd: number): void {
  // walk off the bank into the water, leave the boat
  q.until('in water', () => q.x >= px(bankEnd) + 14 && q.feet >= W * T - 0.6, () => ({ right: q.x < px(bankEnd) + 14 }))
  q.c()
  q.until('aboard', () => q.p.grounded && q.p.onPlatform, {}, 40)
}
export function gearA(q: Pilot, gearCol: number): void {
  // stand under the gear, hop, leave a ghost on it, come down
  q.to(px(gearCol) + 2)
  q.think()
  let i = 0
  q.until('hop', () => i++ >= 9, (n: number) => ({ jump: n < 5, jumpPressed: n === 0 }))
  q.c()
  q.until('stand', () => q.p.grounded, {}, 60)
}
export function hang(q: Pilot, brink: number): void {
  q.until('hang', () => q.s.field.echoes.some((e: any) => e.x >= px(brink) - 0.01 && Math.abs(q.feet - e.y) < 0.02), {}, 400)
}
export function boatFlush(q: Pilot, edge: number): void {
  // level bank: walk in, leave the boat, hop back, refill
  q.until('in water', () => q.x >= px(edge) + 14, () => ({ right: true }))
  q.until('settle', () => q.feet >= G * T - 0.6, {}, 60)
  q.c()
  q.until('aboard', () => q.p.grounded && q.p.onPlatform, {}, 40)
}
/** From the boat up through the deck (new ghost), along it, and down onto the boat as it comes out. */
export function overDeck(q: Pilot, c0: number, c1: number): void {
  const b = q.s.field.echoes.at(-1)
  q.until('below', () => q.x >= px(c0) - 4, {}, 100)
  q.jump(1, 14, undefined, px(c0) + 18)
  if (q.p.onPlatform || q.s.field.airCharges !== 1) throw new Error('no charge on deck' + q.at())
  q.to(px(c1) + 2)
  q.until('boat out', () => b.x >= px(c1 + 1) - 8, {}, 200)
  q.until('step off', () => q.p.grounded && q.p.onPlatform, () => ({ right: q.x < b.x + 14 }), 80)
}
const eater = (q: Pilot): any => q.s.enemies.enemies.find((z: any) => z.kind === 'dream-eater')
export const steps: Record<string, (q: Pilot) => void> = {
  1(q) {
    SH = 0
    q.think()
    gearA(q, 8)
    q.think()
    q.until('run', () => q.x >= px(15), { right: true })
    let k = 0
    q.jump(1, 40, () => k++ >= 20, px(17))
    q.c({ jump: true })
    q.until('on', () => q.p.grounded, {}, 80)
    q.think()
    q.jump(1, 40)
    q.until('gate1', () => q.x > px(22), { right: true })
    q.until('flag', () => q.x >= px(28.5), { right: true })
  },
  2(q) {
    SH = 0
    q.think()
    q.jump(1, 40, undefined, px(34))
    q.to(px(34))
    q.think()
    boatFlush(q, 36)
    hang(q, 43)
    q.think()
    q.jump(1, 40)
    q.until('flag3', () => q.x >= px(50.5), { right: true })
  },
  3(q) {
    SH = 0
    gearA(q, 56)
    q.pause && q.wait(10)
    q.until('off A', () => q.p.grounded && !q.p.onPlatform, () => ({ right: q.p.vx < 1.2 }), 200)
    boatFlush(q, 60)
    hang(q, 65)
    q.jump(1, 40)
    q.until('gate3', () => q.x > px(72), { right: true })
    q.until('f', () => q.x >= px(75), { right: true })
  },
  4(q) {
    SH = 8
    q.think()
    q.to(px(85.1))
    q.think()
    let k = 0
    q.until('hop', () => k++ >= 17, (i: number) => ({ jump: true, jumpPressed: i === 0 }))
    q.c({ jump: true })
    q.until('on', () => q.p.grounded, {}, 60)
    q.until('down', () => q.p.grounded && !q.p.onPlatform, { left: true }, 200)
    gearA(q, 79)
    q.pause && q.wait(10)
    q.until('off A', () => q.p.grounded && !q.p.onPlatform, () => ({ right: q.p.vx < 1.2 }), 200)
    q.to(px(85.1))
    q.jump(1, 40, undefined, px(85.1))
    if (!q.p.onPlatform) throw new Error('not on the step' + q.at())
    q.jump(1, 40, undefined, px(87) + 2)
    q.until('into the yard', () => q.p.grounded && q.x > px(90), { right: true }, 200)
    q.to(px(92))
    q.pause && q.wait(10)
    k = 0
    q.until('hop', () => k++ >= 17, (i: number) => ({ jump: true, jumpPressed: i === 0 }))
    q.c({ jump: true })
    q.until('on', () => q.p.grounded, {}, 60)
    q.jump(1, 40)
    q.until('gate4', () => q.x > px(95), { right: true })
    q.until('f', () => q.x >= px(102), { right: true })
  },
  5(q) {
    SH = 35
    q.to(px(77.8))
    q.think()
    boatFlush(q, 79)
    overDeck(q, 81, 83)
    const g = px(94)
    q.until('under gear', () => q.x >= g - 26, {}, 300)
    let k = 0
    q.until('hop4', () => k++ >= 14, (i: number) => ({ right: q.x < g - 6, jump: true, jumpPressed: i === 0 }))
    q.c({ jump: true })
    q.until('on A', () => q.p.grounded, {}, 80)
    q.pause && q.wait(10)
    const b = q.s.field.echoes[0]
    q.until('down', () => q.p.grounded && Math.abs(q.feet - b.y) < 1, () => ({ right: q.x < b.x + 12, left: q.x > b.x + 22 }), 200)
    hang(q, 97)
    q.jump(1, 40)
    q.until('gate4', () => q.x > px(104), { right: true })
    q.until('f', () => q.x >= px(107), { right: true })
  },
  6(q) {
    SH = 35
    q.think()
    q.to(px(112))
    q.think()
    const hit = (z: Pilot): void => {
      z.until(
        'stomp',
        () => !eater(z),
        (i: number) => {
          const t = eater(z).x + 2
          const a = t - z.x - (z.p.vx * Math.abs(z.p.vx)) / 0.1875
          return { right: a > 1, left: a < -1, jump: i < 40, jumpPressed: i === 0 }
        },
        70,
      )
    }
    const ok = (): boolean => {
      const z = new Pilot(cloneSim(q.s), q.big)
      const w = z.s.power
      try {
        hit(z)
        return z.s.power === w
      } catch {
        return false
      }
    }
    q.until('eater near', () => !eater(q) || ok(), {}, 900)
    if (eater(q)) hit(q)
    q.until('land', () => q.p.grounded, {}, 100)
    q.think()
    q.until('ashore', () => q.p.grounded && !q.p.onPlatform && q.feet > px(13.5) && q.x < px(112.5), { left: true }, 300)
    q.to(px(111.5))
    boatFlush(q, 113)
    q.until('below', () => q.x >= px(115) - 4, {}, 100)
    q.jump(1, 14, undefined, px(116) + 6)
    q.to(px(117) - 4)
    const b = q.s.field.echoes[0]
    let h = 0
    q.until('hop', () => h++ >= 8, (i: number) => ({ jump: i < 1, jumpPressed: i === 0 }))
    q.c()
    q.until('on A', () => q.p.grounded, {}, 60)
    q.until('deck', () => q.p.grounded && !q.p.onPlatform, { right: true }, 60)
    q.until(
      'step off',
      () => q.p.grounded && Math.abs(q.feet - b.y) < 1,
      () => {
        const w = b.x + 10 < px(120) ? Math.min(px(120), b.x + 40) : b.x + 12
        const a = w - q.x - (q.p.vx - 1) * Math.abs(q.p.vx - 1) / 0.19
        return { right: a > 0, left: a < -4 }
      },
      160,
    )
    if (q.s.field.airCharges !== 1) throw new Error('no charge aboard')
    hang(q, 127)
    q.think()
    let k = 0
    q.until('up', () => k++ >= 24, (i: number) => ({ right: q.x < px(130), jump: true, jumpPressed: i === 0 }))
    q.c({ jump: true })
    q.until('on third', () => q.p.grounded, {}, 60)
    q.jump(1, 40)
    q.until('gate5', () => q.x > px(133), { right: true })
    q.until('f', () => q.x >= px(138), { right: true })
  },
  7(q) {
    SH = 35
    q.think()
    q.until('brink', () => q.x >= px(153) - 6, { right: true, sprint: true }, 400)
    let k = 0
    q.until('fall', () => k++ >= 10, { right: true, sprint: true })
    q.c({ right: true, sprint: true })
    q.until('on', () => q.p.grounded, { right: true, sprint: true }, 40)
    q.jump(1, 40, undefined, undefined, true)
    q.until('bell', () => q.s.goalReached, { right: true, sprint: true })
  },
}
