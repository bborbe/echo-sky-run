// The scripted clear of test-b-3 (B-3 "The Clockmaker's Yard"), the designer's own route from the
// paper's pilot.ts, played through the real simulation. One step per checkpoint: each step starts
// from a fresh sim at its step's flag column, with its Super tier, and the camera follows with the
// level's own looks. Tests only: the game never imports this file.
//
// The route's columns are the paper's design columns; `px(c)` maps a design column to its map column:
// the rows were built with the design columns from 53 on shifted by OFF (2), and steps 5 and 6 sit
// further right by SH (5).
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
import { switchOf } from '../../game/switches.ts'
import { flagRules } from '../level-rules.ts'
import { LEVEL_META, LEVEL_ROWS, LOOKS, STEP_START_COLS } from './test-b-3.level.ts'

export const MAP = parseLevel(LEVEL_ROWS)
export const RULES = flagRules(LEVEL_META as never)
export const T = TILE
const OFF = 2
const IDLE: SimInput = { ...NO_INPUT, echoPressed: false }

/** Where each step starts: [flag column, floor row] in map columns. */
export const STEP: readonly (readonly [number, number])[] = [
  [2, 13],
  [28, 9],
  [55, 9],
  [81, 16],
  [107, 12],
  [128, 9],
]
void STEP_START_COLS

/** A sim that starts at step n (1..6) on its flag: the checkpoint advanced, Super if asked. */
export function mk(n = 1, big = false): SimState {
  const s = createSim(MAP, undefined, RULES) as any
  if (n > 1) {
    const [c, r] = STEP[n - 1]!
    s.player.x = c * T
    s.player.y = r * T - s.player.h
    while (s.nextCheckpoint && s.nextCheckpointIndex < n - 1) {
      s.respawn = { x: s.nextCheckpoint.x, y: s.nextCheckpoint.y }
      s.nextCheckpointIndex++
      s.nextCheckpoint = s.checkpoints[s.nextCheckpointIndex] ?? null
    }
  }
  if (big) setTier(s, 'super')
  return s as SimState
}

/** The route's pilot: steps the real sim, drives the two cameras (4:3 and 16:9) with the level's looks. */
export class Pilot {
  s: any
  cams: Camera[]
  log: { w: string; f: number; x: number; feet: number; open: boolean[]; cams: number[][] }[] = []
  onStep: (() => void) | null = null
  pause = 0
  beatC = 0
  hes = 0
  constructor(s: SimState) {
    this.s = s
    this.cams = [299, 398].map((w) => {
      const c = new Camera()
      c.setViewWidth(w)
      return c
    })
  }
  get p(): any {
    return this.s.player
  }
  get x(): number {
    return this.s.player.x
  }
  get feet(): number {
    return this.s.player.y + this.s.player.h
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
    if (k.echoPressed && !this.s.echoPlacedThisStep) throw new Error('C refused ' + JSON.stringify(this.s.echoRefusal?.reason) + this.at())
    this.onStep?.()
  }
  at(): string {
    return ` f${this.s.frames} x${(this.x / T).toFixed(2)} feet${(this.feet / T).toFixed(2)}`
  }
  until(w: string, done: () => boolean, k: Partial<SimInput> | ((i: number) => Partial<SimInput>) = {}, lim = 600): void {
    for (let i = 0; i < lim; i++) {
      if (done()) return
      const d = this.s.deaths
      const pw = this.s.power
      this.step(typeof k === 'function' ? k(i) : k)
      if (this.s.deaths > d) throw new Error(w + ' died' + this.at())
      if (pw === 'super' && this.s.power !== pw) throw new Error(w + ' hit' + this.at())
    }
    throw new Error(w + ' timeout' + this.at())
  }
  wait(n: number): void {
    for (let i = 0; i < n; i++) this.step()
  }
  think(): void {
    this.wait(this.pause)
  }
  /** Come to rest at x (px). */
  to(x: number, lim = 400): void {
    this.until('to ' + x / T, () => Math.abs(this.x - x) <= 3 && this.p.vx === 0 && this.p.grounded, () => {
      const p = this.p
      const a = x - p.x - (p.vx * Math.abs(p.vx)) / (p.onPlatform ? 3 : 0.125)
      return { right: a > 2, left: a < -2 }
    }, lim)
  }
  /** Jump towards aim x (px), land. */
  hopTo(aim: number, hold = 40, lim = 120): void {
    let j = 0
    this.until('hopTo ' + aim / T, () => j > 3 && this.p.grounded, (i: number) => {
      j = i + 1
      const p = this.p
      const a = aim - p.x - (p.vx * Math.abs(p.vx)) / 0.125
      return { right: a > 1.5, left: a < -1.5, jump: i < hold, jumpPressed: i === 0 }
    }, lim)
  }
  c(k: Partial<SimInput> = {}): void {
    this.step({ ...k, echoPressed: true })
  }
}

let SH = 0
export const setSH = (n: number): void => {
  SH = n
}
/** A design column to its map px. */
export const px = (c: number): number => (c >= 53 ? c + OFF + SH : c) * T

/** Stand still over the belt, hop, C, then walk off the ghost to the left. */
export function slowGhost(q: Pilot, at: number, cAt = 6): void {
  q.to(px(at))
  let i = 0
  for (; i < cAt; i++) q.step({ jump: i < 5, jumpPressed: i === 0 })
  q.c()
  if (q.s.field.echoes.at(-1).vx !== undefined) throw new Error('slow ghost has speed')
}
export const bladeIn = (f: number): number => ((f % 180) + 180) % 180

/** Wait (standing) for the first moment from which the move goes well. */
export function sure(q: Pilot, move: (z: Pilot) => void, home?: number): void {
  const good = (): boolean => {
    const z = new Pilot(cloneSim(q.s))
    try {
      move(z)
      return true
    } catch {
      return false
    }
  }
  if (home !== undefined && !good())
    q.until('home', () => good() || (Math.abs(q.x - home) < 3 && q.p.vx === 0), () => {
      const a = home! - q.x - (q.p.vx * Math.abs(q.p.vx)) / 0.125
      return { right: a > 2, left: a < -2 }
    }, 120)
  q.until('beat', () => {
    const z = new Pilot(cloneSim(q.s))
    try {
      move(z)
      return true
    } catch {
      return false
    }
  }, {}, 200)
  move(q)
}

const eater = (q: Pilot): any => q.s.enemies.enemies.find((z: any) => z.kind === 'dream-eater')

/** Stomp the eater: wait until a jump from here lands on it. */
export function stomp(q: Pilot): void {
  const hit = (z: Pilot): void =>
    z.until('stomp', () => !eater(z), (i: number) => {
      const t = eater(z).x + 2
      const a = t - z.x - (z.p.vx * Math.abs(z.p.vx)) / 0.1875
      return { right: a > 1, left: a < -1, jump: i < 30, jumpPressed: i === 0 }
    }, 70)
  const ok = (): boolean => {
    const z = new Pilot(cloneSim(q.s))
    const w = z.s.power
    try {
      hit(z)
      return z.s.power === w
    } catch {
      return false
    }
  }
  q.until('eater near', () => !eater(q) || ok(), {}, 600)
  if (eater(q)) hit(q)
  q.until('land', () => q.p.grounded, {}, 100)
}

/** Hop up steps while holding a direction until the feet are at that row. */
export function climb(q: Pilot, dir: number, row: number): void {
  let h = 0
  q.until('climb', () => q.p.grounded && q.feet <= row * T + 0.5, () => {
    if (q.p.grounded && h <= 0) h = 30
    else h--
    const slow = q.p.vx * dir < 0.7
    return { right: dir > 0 && slow, left: dir < 0 && slow, jump: h > 0, jumpPressed: h === 30 }
  }, 300)
}

/** Run in, short hop, C while running. */
export function shot(q: Pilot, col: number): void {
  q.until('run', () => q.x >= px(col), { right: true })
  let i = 0
  q.until('hop', () => i++ >= 4, (n: number) => ({ right: true, jump: true, jumpPressed: n === 0 }))
  q.c({ right: true, jump: true })
}

/** Back to the left on foot; out of a trough with a jump. */
export function goLeft(q: Pilot, col: number, floor: number): void {
  let h = 0
  q.until('back', () => q.p.grounded && !q.p.onPlatform && q.feet <= floor * T + 0.5 && q.x < px(col), () => {
    const low = q.p.grounded && q.feet > floor * T + 1
    const H = q.feet > floor * T + 17 ? 26 : 8
    if (low && h <= 0) h = H
    else h--
    return { left: true, jump: h > 0, jumpPressed: low && h === H }
  }, 260)
}

/** Two hops: from floor to the board at row b (stand near x1), from there to row 9 (aim x2, leave from between lo and hi). */
function climb2(q: Pilot, b: number, x1: number, x2: number, lo: number, hi: number): void {
  let h = 0
  let second = false
  q.until('climb', () => q.p.grounded && q.feet <= 9 * T + 0.5, () => {
    const p = q.p
    if (b === 11 && p.grounded && !p.onPlatform && q.feet > 13 * T + 1 && q.x < 13 * T && h <= 0) h = 27
    if ((b === 11 && q.feet > 13 * T + 1) || (h > 0 && q.x > 7 * T)) {
      h--
      return { left: true, jump: h > 0, jumpPressed: h === 26 }
    }
    const on = p.grounded && q.feet <= b * T + 0.5
    if (p.grounded && h <= 0) second = on
    const aim = second ? (p.grounded && h <= 0 && (q.x < lo || q.x > hi) ? (lo + hi) / 2 : x2) : x1
    const a = aim - q.x - (p.vx * Math.abs(p.vx)) / 0.125
    let first = false
    if (p.grounded && h <= 0 && (second ? q.x >= lo && q.x <= hi : Math.abs(x1 - q.x) < 14)) {
      h = 24
      first = true
    } else h--
    return { right: a > 2, left: a < -2, jump: h > 0, jumpPressed: first }
  }, 400)
}

/** Step 1 (variant C): from the trough up the board at (4-5,11) to the ledge at row 9, then through the gate at g. */
export function roof(q: Pilot, g: number): void {
  climb2(q, 11, 4.6 * T, 6.6 * T, 3.4 * T, 5 * T)
  q.until('gate', () => q.x > (g + 1) * T, { right: true }, 330)
}

/** Step 1 (variant C): up the boards at (g,12) and (g-2..g-1,9) to the gate at g. */
export function ladder(q: Pilot, g: number): void {
  climb2(q, 12, g * T + 2, (g - 1.4) * T, (g - 0.7) * T, (g + 0.3) * T)
  q.until('gate', () => q.x > (g + 1) * T, { right: true }, 330)
}

/** Step 1 with a running cast at the belt (a newcomer runs, jumps and presses C), then over the roof. */
export function step1Run(q: Pilot): void {
  setSH(0)
  q.until('run', () => q.x >= 6.5 * T, { right: true })
  for (let i = 0; i < 6; i++) q.step({ right: true, jump: i < 5, jumpPressed: i === 0 })
  q.c({ right: true })
  roof(q, 19)
  q.until('flag', () => q.x >= 28 * T, { right: true })
}

/** Step 1 over the boards at (19,12) and (17-18,9): the ghost holds the gate, Pip climbs up through the boards. */
export function step1Boards(q: Pilot): void {
  setSH(0)
  q.think()
  slowGhost(q, 8.1)
  q.think()
  ladder(q, 19)
  q.until('flag', () => q.x >= 28 * T, { right: true })
}

const start4 = (q: Pilot): void => {
  q.until('off', () => q.p.grounded && !q.p.onPlatform, () => ({ left: q.p.onPlatform }), 80)
  q.think()
  climb(q, 1, 12)
  q.to(px(83.6))
  q.think()
  stomp(q)
  if (q.p.onPlatform || q.feet < 16.9 * T) q.until('down', () => q.feet > 16.9 * T && q.p.grounded, { right: true }, 90)
}
const end4 = (q: Pilot): void => {
  q.until('gate', () => q.x > px(103.2), { right: true })
  let j = 0
  q.until('flag', () => q.x >= px(105), () => ({ right: true, jump: j < 12, jumpPressed: j++ === 0 }))
}

/** The paper's six steps (and 7: step 4 on foot over the roof, the shot flies alone). */
export const steps: Record<number, (q: Pilot) => void> = {
  1(q) {
    setSH(0)
    q.think()
    slowGhost(q, 8.1)
    q.think()
    roof(q, 19)
    q.until('flag', () => q.x >= 28 * T, { right: true })
  },
  2(q) {
    setSH(0)
    q.to(px(30.5))
    sure(q, (q) => {
      q.until('run', () => q.x >= px(34.8), { right: true })
      let i = 0
      q.until('up', () => i++ >= 12, (n: number) => ({ right: true, jump: true, jumpPressed: n === 0 }))
      q.c({ right: true })
      q.until('on', () => q.p.grounded, {}, 40)
      q.until('ride', () => q.x >= px(48.9), {}, 200)
      q.until('wall', () => q.s.field.echoes.at(-1).vx === 0, {}, 60)
      climb(q, 1, 6)
    })
    if (q.pause) {
      q.until('down', () => q.feet > 8.9 * T && q.p.grounded, () => ({ right: q.p.vx < 1 }), 200)
      q.to(px(53.4))
    } else q.until('flag', () => q.x >= px(53), { right: true })
  },
  3(q) {
    setSH(0)
    q.until('edge', () => q.x >= px(55.5), { right: true })
    q.hopTo(px(61))
    q.think()
    if (q.beatC) q.until('plan', () => bladeIn(q.s.frames) === q.beatC, {}, 200)
    slowGhost(q, 61)
    if (q.pause) q.wait(10)
    q.until('off', () => q.x < px(59.9), { left: true }, 200)
    if (q.hes) q.wait(q.hes)
    q.until('fall', () => q.p.grounded && q.feet > 15.9 * T, () => ({ right: q.p.vx < -0.6 || q.x < px(58.3) }), 120)
    q.until('run', () => q.x >= px(60.3), { right: true })
    sure(q, (q) => {
      q.until('run', () => q.x >= px(62.3), { right: true })
      let i = 0
      q.until('up', () => i++ >= 8, (n: number) => ({ right: true, jump: n < 7, jumpPressed: n === 0 }))
      q.c({ right: true })
      q.until('on', () => q.p.grounded, {}, 40)
      q.until('dry', () => q.x > px(74.6), {}, 200)
    }, px(59.6))
    q.until('gate', () => q.x > px(78), { right: true })
    q.until('flag', () => q.x >= px(79), { right: true })
  },
  /** step 4: ride the shot, up through the boards. */
  4(q) {
    setSH(0)
    start4(q)
    q.to(px(86.4))
    q.until('run', () => q.x >= px(88.2), { right: true })
    let i = 0
    q.until('hop', () => i++ >= 8, (n: number) => ({ right: true, jump: n < 6, jumpPressed: n === 0 }))
    q.c({ right: true })
    q.until('wall', () => q.s.field.echoes.at(-1).vx === 0 && q.p.onPlatform, {}, 120)
    climb(q, 1, 13)
    end4(q)
  },
  /** slow first, then the ride on the same belt. */
  5(q) {
    setSH(5)
    q.think()
    q.to(px(110))
    sure(q, (q) => {
      slowGhost(q, 110)
      const e = q.s.field.echoes.at(-1)
      if (q.pause) q.wait(10)
      goLeft(q, 106, 12)
      q.until('gear', () => e.x >= px(112.98), () => ({ left: q.x > px(103.5) && q.p.vx > -1.5, right: q.p.vx < 0 && q.x < px(103.2) }), 200)
      if (!q.s.field.echoes.includes(e)) throw new Error('slow cut')
    })
    q.to(px(102.9))
    sure(q, (q) => {
      q.until('run', () => q.x >= px(104.4), { right: true })
      let i = 0
      q.until('hop', () => i++ >= 5, (n: number) => ({ right: true, jump: n < 5, jumpPressed: n === 0 }))
      q.c({ right: true })
      q.until('on', () => q.p.onPlatform, {}, 40)
      q.until('wall', () => q.s.field.echoes.at(-1).vx === 0 && q.x > px(114), {}, 120)
      climb(q, 1, 9)
    })
    q.until('gate', () => q.x > px(119.2), { right: true })
    q.until('flag', () => q.x >= px(121), { right: true })
  },
  /** the last ride. */
  6(q) {
    setSH(5)
    q.until('off', () => q.p.grounded && !q.p.onPlatform, () => ({ left: q.p.onPlatform }), 80)
    q.think()
    q.to(px(122.5))
    sure(q, (q) => {
      q.until('run', () => q.x >= px(126), { right: true })
      let i = 0
      q.until('up', () => i++ >= 12, (n: number) => ({ right: true, jump: n < 12, jumpPressed: n === 0 }))
      q.c({ right: true })
      q.until('on', () => q.p.grounded, {}, 40)
      q.until('stop', () => q.s.goalReached || (q.x > px(154) && q.s.field.echoes.at(-1).vx === 0), {}, 300)
      q.until('off', () => q.s.goalReached || (q.p.grounded && !q.p.onPlatform), () => ({ left: q.p.onPlatform, right: !q.p.onPlatform && q.p.vx < 0 }), 100)
      q.until('bell', () => q.s.goalReached, () => ({ right: q.x < px(158), left: q.x > px(158) }), 200)
    })
  },
  /** step 4 on foot over the roof: the shot flies alone. */
  7(q) {
    setSH(0)
    start4(q)
    shot(q, 91)
    goLeft(q, 88.2, 17)
    q.hopTo(px(86.4), 24)
    if (q.feet > 15.5 * T) q.hopTo(px(86.2), 24)
    q.hopTo(px(89.8), 26)
    end4(q)
  },
}

/** The whole level from the spawn to the bell: the steps in order, the views checked at each gate opening and each C. */
export interface ClearResult {
  readonly goalReached: boolean
  readonly frames: number
  readonly parts: number[]
  readonly deaths: number
  readonly endPower: string
  readonly views: string[]
  readonly error: string | null
}
export function clear(big: boolean, pause = 0, order: readonly number[] = [1, 2, 3, 4, 5, 6]): ClearResult {
  const q = new Pilot(mk(1, big))
  q.pause = pause
  let f0 = 0
  const parts: number[] = []
  const views: string[] = []
  const hist: any[] = []
  const was = q.s.switches.doors.map(() => false)
  const look = (tag: string, d: any, cs: any[]): void => {
    const g = switchOf(q.s.switches, d)!
    cs.forEach((c: any) => {
      const l = Math.max(0, c.x - Math.min(g.x, d.x))
      const r = Math.max(0, Math.max(d.x, g.x) + 16 - c.x - c.w)
      const t = Math.max(0, c.y - Math.min(d.y, g.y))
      const b = Math.max(0, Math.max(d.y + 48, g.y + 16) - c.y - 224)
      views.push(`${tag} g${d.x / T} ${c.w === 299 ? '4:3' : '16:9'} ${l + r + t + b > 0 ? `CUT l${l | 0} r${r | 0} t${t | 0} b${b | 0}` : 'ok'}`)
    })
  }
  q.onStep = () => {
    const cs = q.cams.map((c) => ({ x: c.x, y: c.y, w: c.width }))
    hist.push(cs)
    q.s.switches.doors.forEach((d: any, i: number) => {
      if (d.open && !was[i]) {
        look('-20f', d, hist.at(-20) ?? cs)
        look('open', d, cs)
      }
      was[i] = was[i] || d.open
    })
    if (q.s.echoPlacedThisStep) for (const d of q.s.switches.doors) if (d.x - q.x < 24 * T && d.x > q.x) look(`C@${(q.x / T).toFixed(0)}`, d, [cs[0]])
  }
  try {
    for (const k of order) {
      steps[k]!(q)
      parts.push(q.s.frames - f0)
      f0 = q.s.frames
    }
    return { goalReached: q.s.goalReached, frames: q.s.frames, parts, deaths: q.s.deaths, endPower: q.s.power, views, error: null }
  } catch (e: any) {
    return { goalReached: q.s.goalReached, frames: q.s.frames, parts, deaths: q.s.deaths, endPower: q.s.power, views, error: e.message }
  }
}
