// A scripted player for the room `test-reflections` (3-3), for its tests and measurements. It decides from what
// is on screen now (where Pip, his ghost, the slimes and the gates are), so it can take over from anywhere.
// It never sprints and needs no power-up.
import { EchoHold, WARP_HOLD_F } from '../../echo/echo.ts'
import { MIRROR_SLIME_RANGE, type Enemy } from '../../game/enemies.ts'
import type { RelicCoin } from '../../game/relic-coins.ts'
import type { SimInput, SimState } from '../../game/sim.ts'
import { ACCEL, PLAYER_W, SMALL_H, TILE } from '../../physics/constants.ts'
import { REFLECTIONS } from './test-reflections.level.ts'

const C = REFLECTIONS

export interface ReflectionsOptions {
  /** Frames he needs to react: from standing on the spot, or from seeing a change, to the next key. */
  readonly reactF?: number
  /** Where he leaves the ghost of steps 1, 2, 4 and 5, as the column of his left edge. */
  readonly ghost1?: number
  readonly ghost2?: number
  readonly ghost4?: number
  readonly ghost5?: number
  /** Frame into the hop at which he leaves it, and how long he holds the jump. */
  readonly tapF?: number
  readonly hopF?: number
  /** Look at step 5's plate before he takes the long way up, as a first-time player does. */
  readonly look?: boolean
  /**
   * Take all three Relic Coins on the way: a ghost-jump over the bridge's left end, one in step 4's shaft,
   * and a plain jump on step 5's upper gallery.
   */
  readonly coins?: boolean
}

/** What a coin grab is doing: walking to its spot, riding up the ghost, bouncing off it, or back on the floor. */
type GrabPhase = 'walk' | 'rise' | 'bounce' | 'leave' | 'plain'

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
  private readonly ghost4: number
  private readonly ghost5: number
  private readonly tapF: number
  private readonly hopF: number
  private look: boolean
  private readonly coins: boolean
  private grab: { coin: RelicCoin; phase: GrabPhase; airborne: boolean } | null = null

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
  private back3 = false
  private warpKeyF = 0

  step: ReflectionsStep = 'step1'
  warps = 0
  readonly times: Partial<Record<ReflectionsStep, StepTimes>> = {}
  /** The frame each step was first entered. */
  readonly enteredAt: Partial<Record<ReflectionsStep, number>> = {}

  constructor(options: ReflectionsOptions = {}) {
    this.reactF = options.reactF ?? 36
    this.ghost1 = options.ghost1 ?? C.pitFirst - 3
    this.ghost2 = options.ghost2 ?? C.roomLast - 0.8
    this.ghost4 = options.ghost4 ?? C.ledgeFirst + 1
    this.ghost5 = options.ghost5 ?? C.shaftLast5 + 1.4
    this.tapF = options.tapF ?? 7
    this.hopF = options.hopF ?? 8
    this.look = options.look ?? true
    this.coins = options.coins === true
  }

  /**
   * The Relic Coin at `cell`: walk to the spot two pixels into its column, jump, and with `bounce` leave the
   * ghost at the top of the jump and jump off it. Null once the coin is his, or when he is not on it.
   */
  private grabCoin(sim: SimState, cell: { readonly col: number; readonly row: number }, bounce: boolean): Action | null {
    const coin = sim.relicCoins.coins.find((c) => c.x === cell.col * TILE && c.y === cell.row * TILE)
    if (coin === undefined || coin.collected) {
      this.grab = null
      return null
    }
    if (this.grab === null || this.grab.coin !== coin) this.grab = { coin, phase: 'walk', airborne: false }
    const g = this.grab
    const p = sim.player
    switch (g.phase) {
      case 'walk': {
        const there = this.stand(sim, cell.col * TILE + 2, 2)
        if (there !== null) return there
        g.phase = bounce ? 'rise' : 'plain'
        g.airborne = false
        return { jump: 28 }
      }
      case 'rise':
        if (p.grounded) {
          g.phase = 'bounce'
          return { jump: 28 }
        }
        return { echo: this.airF === 20 && sim.field.echoes.length === 0 }
      case 'bounce':
        if (!p.grounded) g.airborne = true
        else if (g.airborne) {
          g.phase = 'leave'
          return { right: true }
        }
        return {}
      case 'leave':
        if (p.grounded && !p.onPlatform) {
          this.grab = null
          return null
        }
        return { right: true }
      case 'plain':
        if (!p.grounded) g.airborne = true
        else if (g.airborne) {
          this.grab = null
          return null
        }
        return {}
    }
  }

  input(sim: SimState): SimInput {
    const p = sim.player
    const cx = p.x + PLAYER_W / 2
    this.airF = p.grounded ? 0 : this.airF + 1
    if (p.grounded) {
      this.leftAt = p.y + p.h
      this.hopping = false
    }
    this.step = this.stepAt(cx, p.y + p.h)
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

  private stepAt(cx: number, feet: number): ReflectionsStep {
    if (cx < (C.gate1.col + 1) * TILE) return 'step1'
    if (cx < C.out2 * TILE) return 'step2'
    if (cx < (C.downLast + 1) * TILE && feet <= (C.floor3 + 1) * TILE) return 'step3'
    if (cx < C.entry5 * TILE) return 'step4'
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
        // Lower in step 5, where the chamber's roof would stop him.
        return { left: dir < 0, right: dir > 0, jump: this.step === 'step5' ? 3 : 5 }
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
    // Not out of step 5 for a run-up: there he would be about something else.
    const onGateFloor = Math.abs(p.y + p.h - C.gateFloor5 * TILE) < 1
    const inChamber = p.y + p.h > (C.gateFloor5 + 1) * TILE && p.x < (C.shaftLast5 + 1) * TILE
    const inStep5 = (x: number): number => (this.step !== 'step5' ? x : Math.max(C.entry5 * TILE, onGateFloor ? Math.min(x, C.gatePit5 * TILE - PLAYER_W - 2) : inChamber ? Math.min(x, (C.shaftLast5 + 1) * TILE - PLAYER_W - 4) : x))
    // Step 5's walls leave no more room for it than that.
    if (p.h <= SMALL_H) return this.stand(sim, inStep5(sx - dir * (this.step === 'step5' ? 30 : 34)), 3) ?? { ...toward, jump: 2 }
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
    const slimes = sim.enemies.enemies.filter((e) => e.kind === 'mirror-slime' && C.slimes2.some((home) => e.baseX === home.col * TILE))
    const inPit = (e: Enemy): boolean => e.slimeState === 'rest' && e.y + e.h === C.floor2 * TILE && e.x < C.tunnelFirst * TILE
    if (feet <= C.floor1 * TILE + 1 && cx < (C.roomLast + 1) * TILE) {
      // In the corridor. A slime down where he would land at a run: off the edge slowly.
      return slimes.some((e) => inPit(e) && e.x > (C.roomFirst + 2) * TILE) && cx > (C.roomFirst - 2) * TILE && p.vx > 0.4 ? LEFT : RIGHT
    }
    if (!p.grounded && !this.hopping && slimes.some((e) => inPit(e) && e.x > p.x && e.x - p.x < 60)) return p.vx > 0.4 ? LEFT : {}
    if (cx > (C.tunnelLast + 1) * TILE) return RIGHT
    if (slimes.some((e) => e.slimeState === 'announce' || e.slimeState === 'leap')) return {}
    // In the tunnel, or just behind it where he would come up.
    const inWay = slimes.filter((e) => e.slimeState === 'rest' && e.x + e.w > Math.max(C.tunnelFirst * TILE, p.x) && e.x < (C.out2 + 4) * TILE && e.y + e.h > (C.floor2 - 2) * TILE)
    // Flat ones are home again in three seconds: he goes while there is time for it.
    if (inWay.length === 0 && slimes.every((e) => e.slimeState !== 'squashed' || e.slimeTimer < 100)) return RIGHT
    // From the pit's far side; for slimes too far off to hear that, from its near side, with the ghost on the other.
    const far = inWay.some((e) => e.x + e.w / 2 > C.roomFirst * TILE + 3 + MIRROR_SLIME_RANGE - 4)
    const from = far ? Math.max(C.roomLast * TILE, ...inWay.map((e) => e.x + e.w / 2 - MIRROR_SLIME_RANGE + 16)) : C.roomFirst * TILE + 3
    const ghost = sim.field.echoes[0]
    if (ghost === undefined) return cx > C.tunnelFirst * TILE + 4 ? LEFT : this.leaveGhost(sim, far ? (C.roomFirst + 1) * TILE : this.ghost2 * TILE)
    if (!p.grounded) return {}
    return this.stand(sim, from, 3) ?? (this.reacted() ? this.warp() : {})
  }

  private step3(sim: SimState, cx: number, feet: number): Action {
    const p = sim.player
    const slime = sim.enemies.enemies.find((e) => e.baseX === C.slime3 * TILE && e.kind === 'mirror-slime')!
    const gate = sim.switches.doors.find((d) => d.x === C.gate3.col * TILE)!
    const past = cx < C.gate3.col * TILE
    const onTop = feet <= C.slabRow * TILE + 1
    const onPlate = slime.slimeState === 'rest' && slime.x + 16 > C.plate3.col * TILE && slime.x < (C.plate3.col + 3) * TILE && slime.y < C.slabRow * TILE
    const ghost = sim.field.echoes[0]
    // The coin over the bridge's left end, before the slime on it.
    if (this.coins && (this.grab !== null || (onTop && p.grounded && cx < (C.slime3 - 2) * TILE))) {
      const grab = this.grabCoin(sim, C.coins[0], true)
      if (grab !== null) return grab
    }
    // The slime is whole and somewhere else: he lands on it if it lies up here, or leaves his ghost on the plate for it.
    const held = ghost !== undefined && ghost.x < (C.plate3.col + 3) * TILE && ghost.x + 32 > C.plate3.col * TILE && ghost.y < C.slabRow * TILE && ghost.y > (C.slabRow - 1) * TILE - 4
    const missing = slime.slimeState === 'rest' && !onPlate && !held
    if (missing && onTop) {
      if (cx > (C.bridgeLast + 0.8) * TILE) return LEFT
      if (Math.abs(slime.y + slime.h - C.slabRow * TILE) < 2) return this.goAt(sim, slime)
      if (ghost !== undefined) return {}
      if (!p.grounded) return { echo: Math.abs(p.x - C.slime3 * TILE) < 24 && this.airF >= 2 && feet > C.slabRow * TILE - 18 && feet < C.slabRow * TILE - 5 }
      return this.stand(sim, C.slime3 * TILE + 2) ?? { jump: 2 }
    }
    if (onTop) {
      if (cx >= (C.bridgeLast + 1) * TILE) return p.grounded ? RIGHT : {}
      const resting = slime.slimeState === 'rest' && slime.y < C.slabRow * TILE
      const gap = slime.x - (p.x + PLAYER_W)
      if (resting && p.grounded && gap > -4 && gap < 60) {
        // Over it, not on it: from a run, a tile and a half before it.
        if (this.back3) {
          if (gap > 50) this.back3 = false
          return LEFT
        }
        if (gap < 26) {
          if (p.vx > 1.6) return { ...RIGHT, jump: 26 }
          this.back3 = true
          return LEFT
        }
      }
      if (gap > 60) this.back3 = false
      return RIGHT
    }
    if (past) return feet > C.floor3 * TILE - 2 && p.grounded ? LEFT : { left: cx > (C.hole3First + 1.5) * TILE }
    // Below, on this side of the gate, or in its open doorway: down on it. A shut gate over it he has to open first.
    if (slime.slimeState === 'rest' && slime.y > C.slabRow * TILE && slime.y < C.floor3 * TILE && slime.x > (C.gate3.col + (gate.open ? -1 : 0.9)) * TILE) return this.goAt(sim, slime)
    if (gate.open) return LEFT
    // Shut: he waits a tile clear of where the slime comes back, or goes up again to see to it.
    if (!missing) return this.stand(sim, (C.bridgeLast + 0.5) * TILE, 3) ?? {}
    const slab = (C.downLast + 0.5) * TILE - PLAYER_W
    if (!p.grounded) return feet > C.slabRow * TILE - 6 ? {} : LEFT
    return this.stand(sim, slab, 4) ?? { jump: 28 }
  }

  private step4(sim: SimState, cx: number, feet: number): Action {
    const p = sim.player
    const bot = sim.enemies.enemies.find((e) => e.kind === 'chaser-bot')
    const ghost = sim.field.echoes[0]
    // The coin in the shaft over the lane, before he walks on under it.
    if (this.coins && (this.grab !== null || (p.grounded && feet <= C.laneRow4 * TILE + 1 && cx > (C.out4 - 0.5) * TILE && cx < (C.coins[1].col + 1.5) * TILE))) {
      const grab = this.grabCoin(sim, C.coins[1], true)
      if (grab !== null) return grab
    }
    // Up through the top slab, or in the lane: away to the right.
    if (feet <= C.laneRow4 * TILE + 1 && cx > C.laneFirst * TILE) return RIGHT
    const mid = (C.shaft4 + 1) * TILE - PLAYER_W / 2
    const inShaft = cx > C.shaft4 * TILE
    const clear = bot === undefined || Math.abs(bot.x + bot.w / 2 - cx) > 40
    const up = (): Action => {
      if (!inShaft) return RIGHT
      if (!p.grounded) return Math.abs(p.x - mid) > 6 ? (p.x < mid ? RIGHT : LEFT) : {}
      const there = this.stand(sim, mid, 6)
      if (there !== null) return there
      return clear || feet > C.slabs4[0] * TILE + 1 ? { jump: 28 } : {}
    }
    // A slime he has lured down here goes home first.
    const guest = sim.enemies.enemies.find((e) => e.kind === 'mirror-slime' && e.slimeState === 'rest' && e.y > C.laneRow4 * TILE && e.y < C.floor4 * TILE && e.x > (C.ledgeFirst - 6) * TILE && e.x < (C.shaft4 + 2) * TILE)
    if (guest !== undefined && !inShaft) return this.goAt(sim, guest)
    if (bot === undefined) return up()
    const x = this.ghost4 * TILE
    const useful = ghost !== undefined && ghost.x < C.pillar4 * TILE && ghost.x > (C.ledgeFirst - 2) * TILE
    if (!useful) {
      if (!p.grounded && this.hopping) return this.leaveGhost(sim, x)
      if (ghost !== undefined && !inShaft) return this.stand(sim, x) ?? {}
      const there = this.stand(sim, x)
      if (there !== null) return there
      // The bot is over him, or as near as its lane lets it.
      const over = Math.abs(bot.x + bot.w / 2 - cx) < 16 || (bot.x < (C.laneFirst + 0.2) * TILE && cx < (C.laneFirst + 1) * TILE)
      return over && this.reacted() ? this.leaveGhost(sim, x) : {}
    }
    // Too little of the ghost left for the way: back for another.
    if (ghost.life < (inShaft ? 40 : 100)) return LEFT
    return up()
  }

  private step5(sim: SimState, cx: number, feet: number): Action {
    const p = sim.player
    const slime = sim.enemies.enemies.find((e) => e.baseX === C.slime5.col * TILE)!
    const gate = sim.switches.doors.find((d) => d.x === C.gate5.col * TILE)!
    const ghost = sim.field.echoes[0]
    const gateFloor = (C.shaftLast5 + 1) * TILE
    const slimeOnPlate = slime.slimeState === 'rest' && slime.x + 16 > C.plate5.col * TILE && slime.x < (C.plate5.col + 1) * TILE && slime.y > (C.floor5 - 2) * TILE
    // The coin on the upper gallery, on the way along it.
    if (this.coins && (this.grab !== null || (p.grounded && feet <= C.slabs5[4] * TILE + 1 && cx > (C.coins[2].col - 4) * TILE && cx < (C.coins[2].col + 3) * TILE))) {
      const grab = this.grabCoin(sim, C.coins[2], false)
      if (grab !== null) return grab
    }
    if (feet > C.gateFloor5 * TILE && cx > C.gate5.col * TILE - 2) return RIGHT

    // A slime lies on the gate's floor, where he comes down from the lower gallery: down on it.
    const below = sim.enemies.enemies.find((e) => e.slimeState === 'rest' && e.y + e.h === C.gateFloor5 * TILE && e.x > gateFloor - TILE && e.x < C.gatePit5 * TILE)
    if (below !== undefined && !p.grounded && this.leftAt <= C.lowerGallery * TILE && feet > C.lowerGallery * TILE && feet < C.gateFloor5 * TILE) {
      // At the floor's very edge it is too far off for that: down beside it first.
      const at = below.x > gateFloor + TILE / 2 ? below.x + 2 : gateFloor + 1.8 * TILE
      const off = at - (p.x + p.vx * 6)
      return off < -2 ? LEFT : off > 2 ? RIGHT : {}
    }
    const strayed = slime.slimeState === 'rest' && !slimeOnPlate && !this.hearsPlate(slime)
    if (strayed) {
      const fetch = this.fetch(sim, slime, cx, feet)
      if (fetch !== null) return fetch
    }

    // It is on its way to him: he waits to see where it comes down.
    if (ghost === undefined && !gate.open && (slime.slimeState === 'announce' || slime.slimeState === 'leap') && feet >= C.floor5 * TILE) return {}

    const inChamber = feet > (C.gateFloor5 + 1) * TILE && cx < gateFloor
    if (inChamber) {
      if (ghost !== undefined && ghost.x > gateFloor - TILE && !slimeOnPlate && !strayed) {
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
    const top = C.slabs5[4] * TILE
    // The ladder, up to the gallery.
    if (cx < (C.ladder5 + 2) * TILE && feet > top + 1) return this.climb(sim)
    // The upper gallery, right; the lower one, left.
    if (feet <= top + 1) return RIGHT
    if (feet <= C.lowerGallery * TILE + 1 && (p.grounded || cx > (C.gatePit5 + 1) * TILE)) {
      // Off its edge slowly, so as not to fly over the gate's floor into the shaft.
      if (cx < (C.gatePit5 + 4) * TILE && p.vx < (below !== undefined && below.x > gateFloor + TILE / 2 && below.x < gateFloor + 1.5 * TILE ? -1.6 : -0.8)) return RIGHT
      return p.grounded || cx < C.galleryEnd * TILE ? LEFT : {}
    }
    // The gate's floor and the pit before the gate: he waits down there until it opens.
    const inPit = feet > C.gateFloor5 * TILE + 1
    if (slimeOnPlate || gate.open || slime.slimeState === 'announce' || slime.slimeState === 'leap') {
      if (inPit) return gate.open && this.reacted() ? RIGHT : {}
      return RIGHT
    }
    if (inPit) return { ...LEFT, jump: 28 }
    if (cx < gateFloor) return p.grounded && !strayed && (ghost === undefined || ghost.x < gateFloor - TILE) ? RIGHT : LEFT
    if (!strayed && (ghost === undefined || ghost.x < gateFloor - TILE)) return this.leaveGhost(sim, this.ghost5 * TILE)
    return LEFT
  }

  /** True when a warp off step 5's plate brings this slime. */
  private hearsPlate(slime: Enemy): boolean {
    return Math.hypot(slime.x + 8 - (C.plate5.col + 0.5) * TILE, slime.y + 8 - (C.floor5 * TILE - 10)) < MIRROR_SLIME_RANGE - 8
  }

  /**
   * Step 5's slime has gone where a warp off the plate does not reach it. He walks round until he is on its
   * floor and lands on it, and three seconds later it is home. On the ladder or behind the gate, where he cannot
   * get at it, he warps near it first and it comes to him. Null: go on round.
   */
  private fetch(sim: SimState, slime: Enemy, cx: number, feet: number): Action | null {
    const p = sim.player
    const onLadder = (x: number): boolean => x > (C.ladder5 - 1) * TILE && x < (C.ladder5 + 2) * TILE
    const sx = slime.x + slime.w / 2
    const onFloor = feet > C.slabs5[0] * TILE + 1
    const above = onLadder(sx) && (onLadder(cx) || (onFloor && cx < C.plate5.col * TILE)) && slime.y + slime.h < feet - 1 && p.grounded
    const behind = sx > C.gate5.col * TILE && slime.y > C.gateFloor5 * TILE
    const overIt = behind && feet <= C.lowerGallery * TILE + 1 && feet > C.slabs5[4] * TILE + 1 && Math.abs(cx - sx) < 40
    const near = Math.hypot(sx - cx, slime.y + 8 - (feet - p.h / 2)) < MIRROR_SLIME_RANGE - 12
    const ghost = sim.field.echoes[0]
    if (((above && near) || overIt || (this.hopping && !p.grounded && this.airF <= this.tapF)) && ghost === undefined) return this.leaveGhost(sim, above ? (C.ladder5 - 1) * TILE + 13 : p.x)
    if (ghost !== undefined && ((above && near) || overIt)) {
      // On the floor there is room to have it come down well away from him; on a slab there is not.
      const from = ghost.x + 10 + (above && onFloor ? 48 : above || sx > ghost.x + 16 ? 24 : -24)
      return this.stand(sim, from, 3) ?? (this.reacted() ? this.warp() : {})
    }
    // In the pit before the gate: down on it.
    if (Math.abs(sx - (C.gatePit5 + 0.5) * TILE) < 8 && slime.y > C.gateFloor5 * TILE && cx > (C.shaftLast5 + 1) * TILE && feet > C.lowerGallery * TILE) return RIGHT
    if (Math.abs(slime.y + slime.h - feet) < 2 || (Math.abs(sx - cx) < 60 && feet < slime.y + slime.h && feet > slime.y - 40 && !p.grounded)) return this.goAt(sim, slime)
    return null
  }

  /** Up step 5's ladder, slab by slab. */
  private climb(sim: SimState): Action {
    const p = sim.player
    const mid = (C.ladder5 + 0.5) * TILE - PLAYER_W / 2
    if (!p.grounded) return Math.abs(p.x - mid) > 12 && this.hunted === null ? (p.x < mid ? RIGHT : LEFT) : {}
    // Whoever lies where he wants to jump from goes first.
    const there = sim.enemies.enemies.find((e) => e.slimeState === 'rest' && e.kind === 'mirror-slime' && Math.abs(e.x - mid) < 30 && Math.abs(e.y + e.h - p.y - p.h) < 2)
    return there !== undefined ? this.goAt(sim, there) : (this.stand(sim, mid, 8) ?? { jump: 26 })
  }
}
