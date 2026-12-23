// A scripted player for the room `test-reflections` (3-3), for its tests and measurements. It decides from what
// is on screen now (where Pip, his ghost, the slimes and the gates are), so it can take over from anywhere.
// It never sprints and needs no power-up.
import { EchoHold, WARP_HOLD_F } from '../../echo/echo.ts'
import { MIRROR_SLIME_RANGE, type Enemy } from '../../game/enemies.ts'
import type { SimInput, SimState } from '../../game/sim.ts'
import { ACCEL, PLAYER_W, SMALL_H, TILE } from '../../physics/constants.ts'
import { REFLECTIONS } from './test-reflections.level.ts'

const C = REFLECTIONS

export interface ReflectionsOptions {
  /** Frames he needs to react: from standing on the spot, or from seeing a change, to the next key. */
  readonly reactF?: number
  /** Where he leaves the ghost of steps 1, 2 and 5, as the column of his left edge. */
  readonly ghost1?: number
  readonly ghost2?: number
  readonly ghost5?: number
  /** Frame into the hop at which he leaves it, and how long he holds the jump. */
  readonly tapF?: number
  readonly hopF?: number
  /** Look at step 5's plate before he takes the long way up, as a first-time player does. */
  readonly look?: boolean
}

export type ReflectionsStep = 'step1' | 'step2' | 'step3' | 'step4' | 'step5'

/** What a warp step took: the frames of the ghost, the warp and the way through. */
export interface StepTimes {
  ghostAt: number
  warpedAt: number
  throughAt: number
}

interface Action {
  readonly left?: boolean
  readonly right?: boolean
  /** Start a jump and hold it this many frames. */
  readonly jump?: number
  readonly echo?: boolean
}

const RIGHT: Action = { right: true }
const LEFT: Action = { left: true }

export class ReflectionsPlayer {
  private readonly reactF: number
  private readonly ghost1: number
  private readonly ghost2: number
  private readonly ghost5: number
  private readonly tapF: number
  private readonly hopF: number
  private look: boolean

  private holdF = 0
  private jumpWasDown = false
  private airF = 0
  /** The height of the last floor he stood on. */
  private leftAt = 0
  private echoWasDown = false
  private readonly echoHold = new EchoHold()
  private warpWasFired = false
  private echoCount = 0
  private wantedF = 0
  private hopping = false
  private pushF = 0
  private runUp = false
  private overDir = 0
  private hunted: Enemy | null = null
  private runAt: Enemy | null = null
  private missed = 0
  private warpKeyF = 0

  step: ReflectionsStep = 'step1'
  warps = 0
  readonly times: Partial<Record<ReflectionsStep, StepTimes>> = {}
  /** The frame each step was first entered. */
  readonly enteredAt: Partial<Record<ReflectionsStep, number>> = {}

  constructor(options: ReflectionsOptions = {}) {
    this.reactF = options.reactF ?? 36
    this.ghost1 = options.ghost1 ?? C.pitFirst - 2.2
    this.ghost2 = options.ghost2 ?? C.neck - 3
    this.ghost5 = options.ghost5 ?? 102
    this.tapF = options.tapF ?? 7
    this.hopF = options.hopF ?? 8
    this.look = options.look ?? true
  }

  input(sim: SimState): SimInput {
    const p = sim.player
    const cx = p.x + PLAYER_W / 2
    this.airF = p.grounded ? 0 : this.airF + 1
    if (p.grounded) this.leftAt = p.y + p.h
    this.step = this.stepAt(cx)
    this.enteredAt[this.step] ??= sim.frames
    this.record(sim, cx)

    const wanted = this.wantedF
    const action = this.overSteps(sim, this.overSlimes(sim, this.decide(sim, cx, p.y + p.h)))
    if (this.wantedF === wanted) this.wantedF = 0
    if (action.echo !== true) this.warpKeyF = 0

    if (action.jump !== undefined && p.grounded && this.holdF <= 0 && !this.jumpWasDown) this.holdF = action.jump
    const jump = this.holdF > 0
    const jumpPressed = jump && !this.jumpWasDown
    this.jumpWasDown = jump
    if (this.holdF > 0) this.holdF -= 1
    const echo = action.echo === true
    const echoPressed = echo && !this.echoWasDown
    this.echoWasDown = echo
    return {
      left: action.left === true,
      right: action.right === true,
      jump,
      jumpPressed,
      sprint: false,
      echoPressed,
      echoHeldF: this.echoHold.frames(echo, echoPressed, sim.frames),
    }
  }

  private stepAt(cx: number): ReflectionsStep {
    if (cx < (C.gate1.col + 1) * TILE) return 'step1'
    if (cx < C.pocketEnd * TILE) return 'step2'
    if (cx < C.yardWall * TILE) return 'step3'
    if (cx < (C.gate4.col + 1) * TILE) return 'step4'
    return 'step5'
  }

  private record(sim: SimState, cx: number): void {
    const n = sim.field.echoes.length
    if (n > this.echoCount) this.times[this.step] = { ghostAt: sim.frames, warpedAt: 0, throughAt: 0 }
    this.echoCount = n
    const t = this.times[this.step]
    if (sim.warpFired && !sim.warpRefused && !this.warpWasFired) {
      this.warps += 1
      if (t !== undefined) t.warpedAt = sim.frames
    }
    this.warpWasFired = sim.warpFired
    for (const [step, col] of [['step1', C.gate1.col + 1], ['step5', C.gate5.col + 1]] as const) {
      const done = this.times[step]
      if (done !== undefined && done.throughAt === 0 && cx > col * TILE && (step === 'step1' || sim.player.y > C.gateFloor5 * TILE)) done.throughAt = sim.frames
    }
  }

  // --- the parts a step is made of

  /** Walk to `x` and stand there. Null once he does. */
  private stand(sim: SimState, x: number, tol = 1.5): Action | null {
    const p = sim.player
    const dx = x - p.x
    if (Math.abs(dx) <= tol && Math.abs(p.vx) <= 0.1) return null
    const brake = (p.vx * Math.abs(p.vx)) / (2 * ACCEL) + p.vx
    const rest = dx - brake
    if (Math.abs(rest) <= tol && Math.abs(p.vx) <= 0.4) return {}
    return rest > 0 ? RIGHT : LEFT
  }

  /** Count the frames he has been ready, and say when his reaction time is over. */
  private reacted(frames = this.reactF): boolean {
    this.wantedF += 1
    return this.wantedF > frames
  }

  /** Hop on the spot at `x` and leave the ghost there. */
  private leaveGhost(sim: SimState, x: number): Action {
    const p = sim.player
    if (!p.grounded) return this.hopping ? { echo: this.airF === this.tapF } : (this.stand(sim, x) ?? {})
    this.hopping = false
    const there = this.stand(sim, x)
    if (there !== null) return there
    this.hopping = true
    return { jump: this.hopF }
  }

  /** Hold the Echo key until the warp has fired. */
  private warp(): Action {
    this.warpKeyF += 1
    return { echo: this.warpKeyF <= WARP_HOLD_F + 2 }
  }

  /**
   * A slime in his way on his own floor: he jumps, and comes down on it or behind it. Coming down right beside
   * one, he does not steer into its side.
   */
  private overSlimes(sim: SimState, decided: Action): Action {
    const p = sim.player
    if (p.grounded) this.overDir = 0
    if (this.hunted !== null && (!p.grounded || this.hunted.slimeState !== 'rest' || this.pushF > 3)) this.hunted = null
    if (p.h <= SMALL_H || sim.enemies.enemies.some((e) => e.slimeState === 'squashed')) this.missed = 0
    if (this.hunted !== null) return this.goAt(sim, this.hunted)
    // Once he has jumped at one he keeps going that way until he is down.
    const action = this.overDir === 0 ? decided : { ...decided, left: this.overDir < 0, right: this.overDir > 0 }
    const steer = (action.right === true ? 1 : 0) - (action.left === true ? 1 : 0)
    const dir = Math.abs(p.vx) > 0.3 ? Math.sign(p.vx) : steer
    if (dir === 0 || (p.grounded && action.jump !== undefined)) return action
    for (const e of sim.enemies.enemies) {
      if (e.kind !== 'mirror-slime' || e.slimeState === 'squashed' || e.slimeState === 'leap') continue
      const gap = dir > 0 ? e.x - (p.x + PLAYER_W) : p.x - (e.x + e.w)
      if (!p.grounded) {
        const feet = p.y + p.h
        const beside = feet > e.y + 6 || (feet > e.y - 24 && Math.abs(p.vx) < 1 && p.vy > 0)
        if (steer === dir && gap >= -1 && gap < 8 && beside && p.y < e.y + e.h) return { echo: action.echo }
        continue
      }
      if (e.y >= p.y + p.h + 9 || e.y + e.h <= p.y) continue
      if (this.missed <= 1 && gap > -14 && gap < 8 + Math.abs(p.vx) * 6) {
        if (Math.abs(p.vx) < 1 && e.slimeState === 'rest' && this.pushF === 0) {
          // Right beside it and hardly moving: back for a run-up first.
          this.hunted = e
          return this.goAt(sim, e)
        }
        if (p.h > SMALL_H) this.missed += 1
        this.overDir = dir
        return { left: dir < 0, right: dir > 0, jump: 5 }
      }
    }
    return action
  }

  /** He pushes at a step and gets nowhere: he jumps it. */
  private overSteps(sim: SimState, action: Action): Action {
    const p = sim.player
    const pushing = p.grounded && action.jump === undefined && (action.left === true || action.right === true) && Math.abs(p.vx) < 0.01
    this.pushF = pushing ? this.pushF + 1 : 0
    return this.pushF > 3 ? { ...action, jump: 14 } : action
  }

  /** Stop two tiles before `slime` and hop on it from there: at a run he would clear it. The hop is low, for a low roof. */
  private goAt(sim: SimState, slime: Enemy): Action {
    const p = sim.player
    const sx = slime.x + slime.w / 2 - PLAYER_W / 2
    const dir = sx > p.x ? 1 : -1
    const toward = dir > 0 ? RIGHT : LEFT
    if (!p.grounded) {
      this.runAt = null
      return Math.abs(sx - p.x) < 3 ? {} : toward
    }
    // Not back through the gate of step 4 for a run-up: there he would be about something else.
    const inStep5 = (x: number): number => (this.step === 'step5' && slime.x > (C.gate4.col + 1) * TILE ? Math.max(x, (C.gate4.col + 1) * TILE) : x)
    if (p.h <= SMALL_H) return this.stand(sim, inStep5(sx - dir * 34), 3) ?? { ...toward, jump: 2 }
    // Super Pip's head meets a low roof at once, and a standing hop is over before it gets him there: he runs.
    const gap = Math.abs(sx - p.x) - (slime.w + PLAYER_W) / 2
    if (this.runAt === slime) {
      // Under the very edge of a roof he cannot get over it: after two tries he takes the hit, and is Small and past it.
      if (gap >= 20 || this.missed > 1) return toward
      this.missed += 1
      return { ...toward, jump: 5 }
    }
    const back = this.stand(sim, inStep5(sx - dir * 66), 6)
    if (back !== null && this.pushF <= 3) return back
    this.runAt = slime
    this.pushF = 0
    return toward
  }

  private decide(sim: SimState, cx: number, feet: number): Action {
    switch (this.step) {
      case 'step1':
        return this.step1(sim, cx, feet)
      case 'step2':
        return this.step2(sim, cx, feet)
      case 'step3':
        return this.step3(sim, cx, feet)
      case 'step4':
        return this.step4(sim, cx, feet)
      case 'step5':
        return this.step5(sim, cx, feet)
    }
  }

  private step1(sim: SimState, cx: number, feet: number): Action {
    const p = sim.player
    const taken = sim.wells[0].coin.collected
    const ghost = sim.field.echoes[0]
    const inPit = feet > C.floor1 * TILE + 2
    if (inPit) {
      if (!taken) {
        const seed = (C.seed.col + 0.5) * TILE - PLAYER_W / 2
        return this.stand(sim, seed) ?? {}
      }
      if (ghost !== undefined && ghost.y < C.floor1 * TILE) return this.reacted() ? this.warp() : {}
      return this.climbOut(sim, (C.pitFirst + 2) * TILE, feet)
    }
    if (!taken) {
      if (ghost !== undefined || cx > C.pitFirst * TILE) {
        // Past the pit without the seed: back into it.
        return cx > C.pitLast * TILE ? LEFT : RIGHT
      }
      return this.leaveGhost(sim, this.ghost1 * TILE)
    }
    // A slime where he would land behind the pit: he warps on this side, and it comes over to him.
    const beyond = sim.enemies.enemies.some((e) => e.kind === 'mirror-slime' && e.slimeState === 'rest' && e.y < C.floor1 * TILE && e.x > (C.pitLast + 0.5) * TILE && e.x < C.gate1.col * TILE)
    if (beyond && cx < C.pitFirst * TILE + 4) {
      if (ghost === undefined) return this.leaveGhost(sim, (C.pitFirst - 5) * TILE)
      return this.stand(sim, (C.pitFirst - 1.5) * TILE) ?? (this.reacted() ? this.warp() : {})
    }
    // Over the pit at a run: back for one if he is too slow at its edge.
    if (cx < (C.pitFirst - 4) * TILE) this.runUp = false
    if (this.runUp) return LEFT
    if (p.grounded && cx > (C.pitFirst - 1) * TILE && cx < C.pitFirst * TILE + 4) {
      if (p.vx > 1.5) return { ...RIGHT, jump: 28 }
      this.runUp = true
      return LEFT
    }
    return RIGHT
  }

  /** Out of a hole deeper than a jump: a ghost at the top of one jump is the step for the next. */
  private climbOut(sim: SimState, x: number, feet: number): Action {
    const p = sim.player
    if (p.onPlatform) return { ...RIGHT, jump: 28 }
    if (!p.grounded) {
      if (sim.field.echoes.length === 0 && p.vy > -0.6 && p.vy < 0.6) {
        // Let go of the jump: held on, it would fire again as he lands on the ghost, for the few frames left of it.
        this.holdF = 0
        return { echo: true }
      }
      return sim.field.echoes.length > 0 && feet < sim.field.echoes[0].y - 20 ? RIGHT : {}
    }
    if (sim.field.echoes.length > 0) return {}
    return this.stand(sim, x) ?? { jump: 28 }
  }

  private step2(sim: SimState, cx: number, feet: number): Action {
    const p = sim.player
    const slime = sim.enemies.enemies.find((e) => e.baseX === C.neck * TILE && e.kind === 'mirror-slime')!
    if (feet <= C.slabRow * TILE + 1) return RIGHT
    const up = C.neck * TILE + 2
    const atHome = slime.y < C.slabRow * TILE && (slime.slimeState === 'rest' || slime.slimeState === 'announce') && Math.abs(slime.x - slime.baseX) < 18
    const backSoon = slime.slimeState === 'squashed' && slime.slimeTimer > 100
    if (!atHome && !backSoon) {
      if (slime.slimeState === 'leap') return {}
      if (!p.grounded) return Math.abs(cx - (up + 6)) > 1.5 && feet > (C.slabRow + 1) * TILE ? (cx < up + 6 ? RIGHT : LEFT) : {}
      if (feet > C.blockRow * TILE + 1 && Math.abs(cx - (C.neck + 0.5) * TILE) < 44 && Math.abs(cx - (C.neck + 0.5) * TILE) > 24) {
        return cx < up ? { ...RIGHT, jump: 10 } : { ...LEFT, jump: 10 }
      }
      return this.stand(sim, up, 1) ?? { jump: 28 }
    }
    if (backSoon) return this.stand(sim, this.ghost2 * TILE, 4) ?? {}
    const ghost = sim.field.echoes[0]
    if (ghost === undefined || slime.slimeState === 'announce') {
      if (slime.slimeState === 'announce') return {}
      return this.leaveGhost(sim, this.ghost2 * TILE)
    }
    if (p.grounded && feet > C.blockRow * TILE + 1 && cx > (C.neck - 2) * TILE && cx < (C.neck - 1) * TILE) return { ...RIGHT, jump: 10 }
    const there = this.stand(sim, C.pocket * TILE + 2, 6)
    if (there !== null) return there
    return this.reacted() ? this.warp() : {}
  }

  private step3(sim: SimState, cx: number, feet: number): Action {
    const p = sim.player
    const bot = sim.enemies.enemies.find((e) => e.kind === 'chaser-bot')
    const onLedge = feet <= C.slabRow * TILE + 1 && cx < (C.ledgeLast + 1) * TILE + 6
    if (onLedge) {
      const back = (C.yardFirst + 1.5) * TILE
      if (bot === undefined) return RIGHT
      const ghost = sim.field.echoes[0]
      if (ghost !== undefined) {
        // He waits by the ghost until the bot is under it: from then on the ghost is the nearer of the two.
        const drawn = Math.abs(bot.x + bot.w / 2 - (ghost.x + ghost.w / 2)) < 20
        return drawn || ghost.life < 100 || cx > (C.yardFirst + 4) * TILE ? RIGHT : {}
      }
      if (cx > (C.yardFirst + 4) * TILE && this.times.step3 !== undefined) return RIGHT
      return this.leaveGhost(sim, back)
    }
    if (!p.grounded) return RIGHT
    if (bot !== undefined && feet > bot.y && Math.abs(bot.x + 8 - cx) < 40 && bot.x + 8 > cx - 8) return { ...RIGHT, jump: 22 }
    if (cx > (C.yardWall - 3) * TILE) return { ...RIGHT, jump: 24 }
    return RIGHT
  }

  private step4(sim: SimState, cx: number, feet: number): Action {
    const p = sim.player
    const slime = sim.enemies.enemies.find((e) => e.baseX === C.shaft4 * TILE)!
    const gate = sim.switches.doors.find((d) => d.x === C.gate4.col * TILE)!
    if (feet <= C.top4 * TILE + 1 || (feet < (C.top4 + 2) * TILE && cx < (C.shaft4 + 1) * TILE)) return RIGHT
    const guest = sim.enemies.enemies.find((e) => e.kind === 'mirror-slime' && e !== slime && e.slimeState === 'rest' && e.y > C.top4 * TILE && e.x > C.shaft4 * TILE && e.x < (C.gate4.col + 1) * TILE)
    if (guest !== undefined) return this.goAt(sim, guest)
    const home = slime.x === slime.baseX && slime.y === slime.baseY && slime.slimeState === 'rest'
    if (home) {
      if (cx < (C.shaft4 + 1) * TILE + 2) return RIGHT
      return gate.open && this.reacted() ? RIGHT : (this.stand(sim, (C.shaft4 + 3) * TILE, 3) ?? {})
    }
    const ghost = sim.field.echoes[0]
    if (ghost !== undefined && gate.open && ghost.x < (C.shaft4 + 1) * TILE) return RIGHT
    if (slime.slimeState === 'squashed') return this.stand(sim, (C.shaft4 + 3) * TILE, 3) ?? {}
    if (slime.slimeState !== 'rest') return {}
    if (slime.y > C.top4 * TILE && slime.x < C.gate4.col * TILE && slime.x > (C.shaft4 + 1) * TILE) return this.goAt(sim, slime)
    // It is out of reach: a ghost on the plate holds the gate for as long as it takes to walk through.
    if (ghost !== undefined) return {}
    if (!p.grounded) return { echo: this.airF >= 2 && feet < C.floor4 * TILE - 5 && feet > C.floor4 * TILE - 18 }
    return this.stand(sim, (C.shaft4 + 1) * TILE + 2, 2) ?? { jump: 2 }
  }

  private step5(sim: SimState, cx: number, feet: number): Action {
    const p = sim.player
    const slime = sim.enemies.enemies.find((e) => e.baseX === C.slime5 * TILE)!
    const gate = sim.switches.doors.find((d) => d.x === C.gate5.col * TILE)!
    const ghost = sim.field.echoes[0]
    const slimeOnPlate = slime.slimeState === 'rest' && slime.x + 16 > C.plate5.col * TILE && slime.x < (C.plate5.col + 1) * TILE && slime.y > (C.floor4 - 2) * TILE
    if (feet > C.gateFloor5 * TILE && cx > C.gate5.col * TILE - 2) return RIGHT

    // A slime lies on the gate's floor, where he comes down from the lower gallery: straight down, not onto its side.
    const below = sim.enemies.enemies.some((e) => e.slimeState === 'rest' && e.y + e.h === C.gateFloor5 * TILE && e.x > C.rim5.col * TILE && e.x < C.shaft5 * TILE)
    if (below && !p.grounded && this.leftAt <= C.lowerGallery * TILE && feet > C.lowerGallery * TILE && feet < C.gateFloor5 * TILE && cx > (C.rim5.col + 2) * TILE) return p.vx < -0.4 ? RIGHT : {}
    const strayed = slime.slimeState === 'rest' && !slimeOnPlate && !this.hearsPlate(slime)
    if (strayed) {
      const fetch = this.fetch(sim, slime, cx, feet)
      if (fetch !== null) return fetch
    }

    const inChamber = feet > (C.gateFloor5 + 1) * TILE && cx < (C.slime5 + 2) * TILE
    if (inChamber) {
      if (ghost !== undefined && ghost.x > C.rim5.col * TILE && !slimeOnPlate && !strayed) {
        // On the plate the gate has opened, and he reacts to that while he is still coming to a stop.
        const spot = C.plate5.col * TILE + 2
        const there = p.grounded ? (this.stand(sim, spot, 5) ?? {}) : LEFT
        const ready = p.grounded && Math.abs(p.x - spot) < 9 && this.reacted()
        return ready ? { ...there, ...this.warp() } : there
      }
      if (this.look && !slimeOnPlate && !strayed) {
        const there = this.stand(sim, C.plate5.col * TILE + 2, 5)
        if (there !== null) return there
        if (this.reacted(this.reactF * 2)) this.look = false
        return {}
      }
      return this.climb(sim)
    }
    // The chimney, up to the gallery.
    if (cx < (C.chimney5 + 2) * TILE && feet > C.slabs5[3] * TILE + 1) return this.climb(sim)
    // The upper gallery, right; the lower one, left.
    if (feet <= C.slabs5[3] * TILE + 1) return RIGHT
    if (feet <= C.lowerGallery * TILE + 1 && cx > (C.shaft5 + 1) * TILE) {
      // A slime where he would come down at a run: off the edge slowly.
      if (below && cx < (C.shaft5 + 4) * TILE && p.vx < -0.8) return RIGHT
      return p.grounded || cx < C.galleryEnd * TILE ? LEFT : {}
    }
    // The gate's floor. The shaft: wait on its floor until the gate opens.
    const inShaft = feet > C.gateFloor5 * TILE + 1
    if (slimeOnPlate || gate.open || slime.slimeState === 'announce' || slime.slimeState === 'leap') {
      if (inShaft) return gate.open && this.reacted() ? RIGHT : {}
      return RIGHT
    }
    if (inShaft) return { ...LEFT, jump: 28 }
    if (cx < C.rim5.col * TILE) return {}
    if (!strayed && (ghost === undefined || ghost.x < C.rim5.col * TILE)) {
      if (cx < (C.rim5.col + 1) * TILE) return RIGHT
      return this.leaveGhost(sim, this.ghost5 * TILE)
    }
    if (!p.grounded) return LEFT
    if (cx < (C.rim5.col + 3) * TILE && feet > (C.rim5.row + 1) * TILE) return { ...LEFT, jump: 26 }
    return LEFT
  }

  /** True when a warp off step 5's plate brings this slime. */
  private hearsPlate(slime: Enemy): boolean {
    return Math.hypot(slime.x + 8 - (C.plate5.col + 0.5) * TILE, slime.y + 8 - (C.floor4 * TILE - 10)) < MIRROR_SLIME_RANGE - 8
  }

  /**
   * Step 5's slime has gone where a warp off the plate does not reach it. He walks round until he is on its
   * floor and lands on it, and three seconds later it is home. Over the chimney or behind the gate, where he
   * cannot get at it, he warps near it first and it comes to him. Null: go on round.
   */
  private fetch(sim: SimState, slime: Enemy, cx: number, feet: number): Action | null {
    const p = sim.player
    const inChimney = (x: number): boolean => x > (C.chimney5 - 1) * TILE && x < (C.chimney5 + 2) * TILE
    const sx = slime.x + slime.w / 2
    const above = inChimney(sx) && inChimney(cx) && slime.y + slime.h < feet - 1 && p.grounded
    const behind = sx > C.gate5.col * TILE && slime.y > C.gateFloor5 * TILE
    const overIt = behind && feet <= C.lowerGallery * TILE + 1 && feet > C.slabs5[3] * TILE + 1 && Math.abs(cx - sx) < 40
    const near = Math.hypot(sx - cx, slime.y + 8 - (feet - p.h / 2)) < MIRROR_SLIME_RANGE - 12
    const ghost = sim.field.echoes[0]
    if (((above && near) || overIt || (this.hopping && !p.grounded && this.airF <= this.tapF)) && ghost === undefined) return this.leaveGhost(sim, above ? (C.chimney5 - 1) * TILE + 13 : p.x)
    if (ghost !== undefined && ((above && near) || overIt)) {
      const from = ghost.x + 10 + (above || sx > ghost.x + 16 ? 24 : -24)
      return this.stand(sim, from, 3) ?? (this.reacted() ? this.warp() : {})
    }
    // In the shaft before the gate: down on it.
    if (Math.abs(sx - (C.shaft5 + 0.5) * TILE) < 8 && slime.y > C.gateFloor5 * TILE && cx > C.rim5.col * TILE && feet > C.lowerGallery * TILE) return RIGHT
    if (Math.abs(slime.y + slime.h - feet) < 2 || (Math.abs(sx - cx) < 60 && feet < slime.y + slime.h && feet > slime.y - 40 && !p.grounded)) return this.goAt(sim, slime)
    return null
  }

  /** Up step 5's chimney, slab by slab. */
  private climb(sim: SimState): Action {
    const p = sim.player
    const mid = (C.chimney5 + 0.5) * TILE - PLAYER_W / 2
    if (!p.grounded) return Math.abs(p.x - mid) > 12 && this.hunted === null ? (p.x < mid ? RIGHT : LEFT) : {}
    // Whoever lies where he wants to jump from goes first.
    const there = sim.enemies.enemies.find((e) => e.slimeState === 'rest' && e.kind === 'mirror-slime' && Math.abs(e.x - mid) < 30 && Math.abs(e.y + e.h - p.y - p.h) < 2)
    return there !== undefined ? this.goAt(sim, there) : (this.stand(sim, mid, 8) ?? { jump: 26 })
  }
}
