// The scripted clear of test-b-4 (B-4 "The Thirteenth Hour"), the designer's own route from the paper's
// scripts (work2/run.ts, mill.ts, p4.ts, ride.ts, lib.ts), played through the real simulation. One step
// per stretch: 1a the biting steps, 1b the tunnel and the wall, 2 send, 3 ride, 4 race, 5 the blade
// under him, and the bell. Tests only: the game never imports this file.
//
// The route is the design's own: `dash` is its small breadth-first search for the step-1 jumps, and
// every other move is the paper's timing.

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
import { LEVEL_META, LEVEL_ROWS, LOOKS } from './test-b-4.level.ts'

export const MAP = parseLevel(LEVEL_ROWS)
export const RULES = flagRules(LEVEL_META as never)
export const T = TILE
export const G = 16

/** The paper's columns. */
export const F1 = 43
export const A = 68
export const B = 85
export const S3 = B + 6
export const REST = G - 8
export const LEDGE = G - 11
export const C4 = B + 18
export const LANE = 7
export const HO = 12
export const LB = 8
export const EDGE4 = C4 + 9
export const GATE4 = EDGE4 + LANE + 3
export const HOLE4 = C4 + HO
export const L = G + 5
export const LB4 = C4 + LB
export const D5 = C4 + 31

export const IDLE: SimInput = { ...NO_INPUT, echoPressed: false, echoHeldF: 0 }

/** A sim with Pip at rest at col, on row, claimed flags up to there, level clock at `phase` (0 = the bite begins). */
export function mk(col?: number, big = false, phase?: number, row = G): SimState {
  const s = createSim(MAP, undefined, RULES) as any
  if (phase !== undefined) s.frames = 180 + phase
  if (col !== undefined) {
    s.player.x = col * T
    s.player.y = row * T - s.player.h
    while (s.nextCheckpoint && s.nextCheckpoint.x <= col * T && s.respawn.x < s.nextCheckpoint.x) {
      s.respawn = { x: s.nextCheckpoint.x, y: s.nextCheckpoint.y }
      s.checkpoint = s.nextCheckpoint
      s.nextCheckpointIndex = Math.min(s.nextCheckpointIndex + 1, s.checkpoints.length - 1)
      s.nextCheckpoint = s.checkpoints[s.nextCheckpointIndex]
    }
  }
  if (big) setTier(s, 'super')
  return s as SimState
}

/** The route's pilot: steps the real sim, drives the two cameras (4:3 = 299 px, 16:9 = 398 px) with the level's looks. */
export class Pilot {
  s: any
  cams: Camera[]
  log: { w: string; f: number; x: number; feet: number; open: boolean[]; cams: number[][] }[] = []
  /** Every Echo placement: its frame, the beat phase it was placed at and Pip's x. */
  placements: { f: number; phase: number; x: number }[] = []
  notes: string[] = []
  onStep: ((k: any, press: boolean) => void) | null = null
  big: boolean
  held = 0
  allowDeath = false
  cam = true
  constructor(s: SimState, big = false) {
    this.s = s
    this.big = big
    this.cams = [299, 398].map((w) => {
      const c = new Camera()
      c.setViewWidth(w)
      return c
    })
  }
  copy(): Pilot {
    const q = new Pilot(cloneSim(this.s), this.big)
    q.held = this.held
    q.cam = false
    return q
  }
  get x(): number {
    return this.s.player.x
  }
  get p(): any {
    return this.s.player
  }
  get feet(): number {
    return this.p.y + this.p.h
  }
  get ph(): number {
    return this.s.frames % 180
  }
  get e(): any {
    return this.s.field.echoes.at(-1)
  }
  step(k: any = {}): void {
    const c = k.c || k.echoPressed
    const press = !!c && this.held === 0
    this.held = c ? this.held + 1 : 0
    const d = this.s.deaths
    const w0 = this.s.power
    stepSim(this.s, { ...IDLE, ...k, echoPressed: press, echoHeldF: this.held })
    if (this.cam) {
      const p = this.p
      const Lk = LOOKS as any
      const kr = lookRight(Lk, p.x, p.y)
      for (const cam of this.cams) {
        cam.update(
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
          lookTop(Lk, p.x, p.y),
          kr === undefined ? undefined : CAMERA_LOOK_MARGIN_X,
          lookTopDown(Lk, p.x, p.y),
          lookInAir(Lk, p.x, p.y),
          lookBottomMargin(Lk, p.x, p.y),
          this.s.cameraStop,
        )
      }
    }
    this.onStep?.(k, press)
    if (this.s.echoPlacedThisStep) this.placements.push({ f: this.s.frames, phase: this.ph, x: this.x })
    if (this.s.power !== w0) this.notes.push((w0 === 'super' ? 'HIT, now small' : 'grown') + this.at())
    if (this.s.deaths > d && !this.allowDeath) throw new Error('died ' + this.s.lastDeath + this.at())
  }
  at(): string {
    return ` f${this.s.frames} ph${this.ph} x${(this.x / T).toFixed(2)} feet${(this.feet / T).toFixed(2)}`
  }
  until(w: string, done: () => boolean, k: any = {}, lim = 600): void {
    for (let i = 0; i < lim; i++) {
      if (done()) return
      this.step(typeof k === 'function' ? k(i) : k)
    }
    throw new Error(w + ' timeout' + this.at())
  }
  wait(n: number, k: any = {}): void {
    for (let i = 0; i < n; i++) this.step(k)
  }
  to(x: number, lim = 900): void {
    this.until(
      'to ' + (x / T).toFixed(2),
      () => Math.abs(this.x - x) <= 2 && Math.abs(this.p.vx) < 0.1 && this.p.grounded,
      () => {
        const p = this.p
        const g = p.onPlatform ? 3 : 0.125
        const a = x - p.x - (p.vx * Math.abs(p.vx)) / g
        return { right: a > 1.5, left: a < -1.5 }
      },
      lim,
    )
  }
  jump(dir: number, hold = 40, aim?: number, k: any = {}): void {
    let j = 0
    this.until(
      'jump',
      () => j > 3 && this.p.grounded,
      (i: number) => {
        j = i + 1
        const p = this.p
        let d = dir
        if (aim !== undefined) {
          const a = aim - p.x - (p.vx * Math.abs(p.vx)) / 0.125
          d = a > 1.5 ? 1 : a < -1.5 ? -1 : 0
        }
        return { right: d > 0, left: d < 0, jump: i < hold, jumpPressed: i === 0, ...k }
      },
      200,
    )
  }
}

/** Hop at the belt's edge, leave the Echo, step back. edge = first belt col. */
export function send(q: Pilot, edge: number, rise = 9, hold = 9): void {
  q.to(edge * T - 13)
  let i = 0
  q.until('hop', () => i++ >= rise, (n: number) => ({ jump: n < hold, jumpPressed: n === 0 }))
  q.step({ c: true, left: true, jump: hold > rise })
  if (!q.s.echoPlacedThisStep) throw new Error('C refused ' + JSON.stringify(q.s.echoRefusal) + q.at())
}

/** Drop into the hole at col c whose lip is at row top. */
export function drop(q: Pilot, c: number, top = G): void {
  q.until(
    'drop',
    () => q.p.grounded && q.feet >= (top + 2) * T - 0.5,
    () => {
      const a = c * T + 2 - q.x - (q.p.vx * Math.abs(q.p.vx)) / 0.125
      return { right: a > 1, left: a < -1 }
    },
    300,
  )
}

/** Hold C: the warp. */
export function warp(q: Pilot, k: any = {}): void {
  const e = q.e
  if (!e) throw new Error('no Echo' + q.at())
  let i = 0
  q.until('warp', () => i++ >= 12, { ...k, c: true })
  if (q.s.warpRefused || q.s.field.echoes.includes(e)) throw new Error('warp refused' + q.at())
}

/** Jump from left of the hole at col c to right of it. */
export function over(q: Pilot, c: number): void {
  q.to((c - 1) * T - 2)
  q.jump(1, 6, (c + 1.6) * T)
}

export function onIsland(q: Pilot): void {
  q.to((C4 + 4) * T - 14)
  q.jump(1, 12, (C4 + 7.6) * T)
}

export function down(q: Pilot): void {
  q.until(
    'down',
    () => q.p.grounded && q.feet >= L * T - 0.5,
    () => {
      const a = (C4 + 6) * T + 1 - q.x - (q.p.vx * Math.abs(q.p.vx)) / 0.17
      return { left: a < -1, right: a > 1 }
    },
    200,
  )
}

/** Past a floor blade a..b, never into it while it is out. */
export function past(q: Pilot, a: number, b: number, goal: number, speed = 2.1): void {
  q.until(
    'past',
    () => q.x > goal,
    () => {
      const inF = (180 - q.ph) % 180
      const need = (b - q.x) / speed + 4
      const stop = q.x + 12 + (q.p.vx * Math.abs(q.p.vx)) / 0.12 + 3 >= a && q.x < b && (q.ph < 45 || (q.x + 12 < a + 2 && inF < need))
      return stop ? { left: q.p.vx > 0.1 } : { right: true }
    },
    500,
  )
}

export const run4 = (q: Pilot): void => {
  past(q, LB4 * T, (LB4 + 3) * T, (LB4 + 3.1) * T)
  drop(q, HOLE4, L)
}

/** Hop from the floor into the shaft, leave the Echo with his left edge at dx px from the shaft's left wall; rise = frames of the jump before C. */
export function cast(q: Pilot, dx: number, rise: number): void {
  const aim = S3 * T + dx
  q.to(aim)
  let i = 0
  q.until('hop', () => i++ >= rise, (n: number) => {
    const a = aim - q.x - (q.p.vx * Math.abs(q.p.vx)) / 0.125
    return { right: a > 0.5, left: a < -0.5, jump: true, jumpPressed: n === 0 }
  })
  q.step({ c: true, jump: true })
  if (!q.s.echoPlacedThisStep) throw new Error('C refused ' + q.s.echoRefusal?.reason + q.at())
}

export function rideUp(q: Pilot): void {
  const e = q.e
  q.until(
    'on',
    () => q.p.grounded && q.p.onPlatform,
    () => {
      const a = e.x + 10 - q.x - (q.p.vx * Math.abs(q.p.vx)) / 0.125
      return { right: a > 1, left: a < -1 }
    },
    60,
  )
  q.until(
    'top',
    () => e.y + 4 <= REST * T + 0.01,
    () => {
      if (!q.s.field.echoes.includes(e)) throw new Error('Echo cut' + q.at())
      if (!q.p.onPlatform && q.feet > e.y + 6) throw new Error('fell off' + q.at())
      return {}
    },
    240,
  )
}

export function hopOff(q: Pilot): void {
  q.jump(1, 40)
  if (q.feet > LEDGE * T + 1 || q.x < (S3 + 3) * T - 12) throw new Error('missed the ledge' + q.at())
}

/** One try of step 3: what became of it, the Echo's x from the shaft's left wall, and the life left at the top. */
export function trial(z: Pilot, dx: number, rise: number, ph: number): [string, number, number] {
  const q = z.copy()
  q.allowDeath = true
  q.to(S3 * T + dx)
  q.s.frames = 720 + ph - rise - 1
  const pw = q.s.power
  const d0 = q.s.deaths
  let ex = NaN
  let life = 0
  let r = ''
  try {
    cast(q, dx, rise)
    ex = q.e.x - S3 * T
    rideUp(q)
    life = q.e.life
    hopOff(q)
    r = 'ok'
  } catch (e: any) {
    r = /refused/.test(e.message)
      ? 'refused'
      : /cut/.test(e.message)
        ? 'cut'
        : /fell/.test(e.message)
          ? 'fell'
          : /top timeout/.test(e.message)
            ? 'stuck'
            : 'miss'
  }
  if (r !== 'ok') for (let i = 0; i < 260 && !(q.p.grounded && !q.p.onPlatform); i++) q.step()
  if (q.s.deaths > d0) r += '+dead'
  else if (q.s.power !== pw) r += '+hit'
  return [r, ex, life]
}

/** Right key held, jumps found by the search; waits at the start for a good beat. */
export function dash(q: Pilot, to: number): void {
  for (let w = 0; w < 200; w += 4) {
    const z = q.copy()
    try {
      z.wait(w)
    } catch {
      throw new Error('dash: hit while waiting' + z.at())
    }
    let list: any[] = [[z.s, []]]
    let got: number[] | null = null
    for (let d = 0; d < 80 && list.length && !got; d++) {
      const nx: any[] = []
      const seen = new Set<string>()
      for (const [s, p] of list) {
        for (const j of [0, 1]) {
          const y: any = cloneSim(s)
          const d0 = y.deaths
          const pw = y.power
          let bad = false
          for (let i = 0; i < 4; i++) {
            stepSim(y, { ...IDLE, right: true, jump: !!j, jumpPressed: !!j && !y.__j })
            y.__j = j
            if (y.deaths > d0 || (y.power !== pw && pw === 'super')) {
              bad = true
              break
            }
          }
          if (bad) continue
          const P = y.player
          const path = [...p, j]
          if ((P.x >= to * T && P.grounded) || y.goalReached) {
            got = path
            break
          }
          const k = [Math.round(P.x / 2), Math.round(P.y / 2), Math.round(P.vx * 4), Math.round(P.vy * 2), P.grounded, y.__j].join()
          if (seen.has(k)) continue
          seen.add(k)
          nx.push([y, path])
        }
        if (got) break
      }
      nx.sort((a, b) => b[0].player.x - a[0].player.x)
      list = nx.slice(0, 160)
    }
    if (!got) continue
    q.wait(w)
    let pj = 0
    for (const j of got) {
      for (let i = 0; i < 4; i++) {
        if (q.s.goalReached) return
        q.step({ right: true, jump: !!j, jumpPressed: !!j && !pj })
        pj = j
      }
    }
    return
  }
  throw new Error('no dash' + q.at())
}

const phaseIn = (q: Pilot, a: number, b: number): void => {
  q.until('phase', () => (a <= b ? q.ph >= a && q.ph <= b : q.ph >= a || q.ph <= b), {}, 200)
}

export type StepName = '1a' | '1b' | '2' | '3' | '4' | '5' | 'bell'

/** The paper's route, one function per step, with the pause `t` frames at each wait (0 or 30). */
export const steps: Record<StepName, (q: Pilot, t: number) => void> = {
  '1a': (q, t) => {
    q.wait(t)
    q.to(6.5 * T)
    dash(q, 12.5)
    q.to(15.5 * T)
    q.wait(t)
    dash(q, 39)
    q.until('flag', () => q.s.respawn.x >= F1 * T, { right: true })
  },
  '1b': (q, t) => {
    q.to((F1 + 1.6) * T)
    q.wait(t)
    dash(q, 64)
    q.until('flag', () => q.s.respawn.x >= A * T, { right: true })
  },
  '2': (q, t) => {
    q.wait(t)
    over(q, A + 4)
    q.wait(t)
    send(q, A + 7)
    drop(q, A + 4)
    q.until('Echo past', () => q.e.x + 10 > (A + 11) * T, {}, 200)
    warp(q)
    q.until('grounded', () => q.p.grounded, {}, 60)
    q.wait(t)
    q.until('flag', () => q.s.respawn.x >= B * T, { right: true })
  },
  '3': (q, t) => {
    q.wait(t)
    q.to(S3 * T + 18)
    q.wait(t)
    phaseIn(q, 45, 90)
    cast(q, 18, 12)
    rideUp(q)
    q.wait(t)
    hopOff(q)
    q.until('flag', () => q.s.respawn.x >= C4 * T, { right: true })
  },
  '4': (q, t) => {
    q.wait(t)
    onIsland(q)
    q.to(EDGE4 * T - 13)
    q.wait(t)
    phaseIn(q, 135, 160)
    send(q, EDGE4)
    down(q)
    run4(q)
    q.until('Echo past', () => q.e.x + 10 > (GATE4 + 1) * T, {}, 200)
    warp(q)
    q.until('flag', () => q.s.respawn.x >= D5 * T, { right: true })
  },
  '5': (q, t) => {
    q.wait(t)
    over(q, D5 + 4)
    q.to((D5 + 7) * T - 13)
    q.wait(t)
    phaseIn(q, 150, 170)
    send(q, D5 + 7)
    q.to((D5 + 6) * T - 4)
    q.until('bite over', () => q.ph >= 46 && q.ph < 58, {}, 200)
    drop(q, D5 + 4)
    q.until('Echo past', () => q.e.x + 10 > (D5 + 12) * T, {}, 200)
    warp(q)
  },
  bell: (q) => {
    q.until('run', () => q.x > (D5 + 12.5) * T, { right: true })
    let n = 0
    q.until('bell', () => q.s.goalReached, () => {
      n = q.p.grounded ? 0 : n + 1
      return { right: true, jump: true, jumpPressed: q.p.grounded }
    })
  },
}

export const STEP_ORDER: readonly StepName[] = ['1a', '1b', '2', '3', '4', '5', 'bell']

/** The whole scripted clear from the spawn: frames and per-step frames, 0 deaths. */
export function clearLevel(big: boolean, pause = 0): { q: Pilot; frames: number; parts: Record<StepName, number> } {
  const q = new Pilot(mk(undefined, big), big)
  let f = 0
  const parts = {} as Record<StepName, number>
  for (const name of STEP_ORDER) {
    steps[name](q, pause)
    parts[name] = q.s.frames - f
    f = q.s.frames
  }
  return { q, frames: q.s.frames, parts }
}
