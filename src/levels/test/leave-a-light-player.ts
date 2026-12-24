// A scripted player for the room `test-leave-a-light` (3-1, layout A), for its tests and measurements.
// It reads only where Pip is and what the sim state is, so it can take over from anywhere.
//
// With `warp` it leaves a ghost in every chamber, drops in, takes the treasure and holds the Echo key
// to warp back. Without, it never warps and takes the slow way out of every well: the chimneys of
// one-way slabs, and in step 4 the long route round the bottom. It never sprints and never touches a
// power-up; step 3 crosses the beetle beds the way the plan draws them, the wide one over an Echo.
import { EchoHold } from '../../echo/echo.ts'
import type { SimInput, SimState } from '../../game/sim.ts'
import { ACCEL, PLAYER_W, TILE } from '../../physics/constants.ts'
import { CELLS, FLOOR_ROW } from './test-leave-a-light.level.ts'

export interface LeaveALightOptions {
  readonly warp: boolean
  /** Frames from taking a treasure until the Echo key goes down for the warp. */
  readonly reactF?: number
  /** Frame into the hop in a chamber when the Echo is placed. */
  readonly tapF?: number
  /** Frames he waits on each slab of a chimney before jumping on again. 0 is the quick climb. */
  readonly climbPauseF?: number
  /**
   * Take Relic Coin 3 on the slab ledge above the beetle stretch too: after the bed's Echo fades, a jump with
   * an Echo in it and a second jump off that Echo. Absent keeps the room's own clear, which leaves it.
   */
  readonly coins?: boolean
  /**
   * Take over from wherever Pip stands, as the trap sweep starts him at every standing spot: the step
   * follows where he is (height as well as column), and a spot on the path past the hop point, or on an
   * overhang with its gate still shut, is walked back or off to the place the room's own route starts
   * from. Off, the room's own clear runs as recorded.
   */
  readonly anywhere?: boolean
}

type Step = 'step0' | 'cell0' | 'cell1' | 'step3' | 'cell2' | 'cell3' | 'run'
type Step0Phase = 0 | 1 | 2 | 3 | 4
type Step3Phase = 'approach' | 'hop' | 'kerb59' | 'echoJump' | 'onEcho' | 'kerbs' | 'coinFloor' | 'coinJump' | 'coinGrab' | 'coinDrop'
type DetourPhase = 'floor28' | 'slab25' | 'slab23' | 'slab20' | 'slab18' | 'slab15' | 'slab12'

const PATH_FEET = (FLOOR_ROW - 3) * TILE
const FLOOR_FEET = FLOOR_ROW * TILE
const KERB_FEET = 9 * TILE
const BLOCK_FEET = 4 * TILE
/** Frames into the hop onto kerb 59 that the run key stays held: it lands near x = 947. */
const HOP_RIGHT_F = 16
/** Frame into the jump from kerb 59 when the Echo over the beetle bed is placed: near the far side. */
const BED_TAP_F = 38
/** Frames the jump key is held for the hop that leaves a ghost in a chamber. */
const CHAMBER_HOP_F = 8
/** The wide bed's near kerb, and the pixel span in which he leaps from kerb to kerb. */
const BED_KERB_COL = 77
const KERBS_FROM = 1388
const KERBS_TO = 1608

interface Action {
  readonly left?: boolean
  readonly right?: boolean
  readonly wantJump?: boolean
  readonly holdFrames?: number
  readonly echo?: boolean
}

/** How to walk to `targetX` and stop there: brake at the exact stopping distance, then settle. */
function stopAt(p: { readonly x: number; readonly vx: number }, targetX: number, tol = 2): Action & { stopped: boolean } {
  const dx = targetX - p.x
  if (Math.abs(dx) <= tol && Math.abs(p.vx) <= 0.2) return { stopped: true }
  const toRight = dx > 0
  if (p.vx * Math.sign(dx) > 0) {
    // Moving toward the target: brake once the remaining distance is the stopping distance.
    const brakeDist = (p.vx * p.vx) / (2 * 0.09375) + Math.abs(p.vx)
    if (Math.abs(dx) <= brakeDist) return toRight ? { left: true, stopped: false } : { right: true, stopped: false }
    return toRight ? { right: true, stopped: false } : { left: true, stopped: false }
  }
  if (Math.abs(p.vx) > 0.2) return p.vx > 0 ? { left: true, stopped: false } : { right: true, stopped: false }
  return toRight ? { right: true, stopped: false } : { left: true, stopped: false }
}

export class LeaveALightPlayer {
  private readonly warp: boolean
  private readonly reactF: number
  private readonly tapF: number
  private readonly climbPauseF: number
  private readonly coins: boolean
  private readonly anywhere: boolean
  private coinCollectedAt = 0

  private step: Step = 'step0'
  private step0Phase: Step0Phase = 0
  private step3Phase: Step3Phase = 'approach'
  private detourPhase: DetourPhase = 'floor28'

  private airF = 0
  private holdF = 0
  private jumpWasDown = false
  private readonly echoHold = new EchoHold()
  private echoWasDown = false
  private grabbedF = 0
  private placedForCell = -1
  private jumpingCell = -1
  private climbWaitF = 0
  private warpWasFired = false
  private hopLeftGround = false
  private holdWaitF = 0
  private jumpingLeft = false

  /** How many warps this run has fired. */
  warps = 0
  /** Frames each well's treasure was taken and each warp fired, for the measurements. */
  readonly grabbedAt: (number | undefined)[] = []
  readonly warpedAt: number[] = []
  /** The frame and step of every Echo placement, for the measurements. */
  readonly placedAt: { readonly frame: number; readonly step: string }[] = []
  private echoCount = 0

  constructor(options: LeaveALightOptions) {
    this.warp = options.warp
    this.reactF = options.reactF ?? 18
    this.tapF = options.tapF ?? 8
    this.climbPauseF = options.climbPauseF ?? 0
    this.coins = options.coins === true
    this.anywhere = options.anywhere === true
  }

  /** The step the place belongs to, for a player taking over in the middle: the detour under the beetle stretch is well 2's. */
  private stepAt(cx: number, feet: number): Step {
    if (cx < CELLS[0].first * TILE) return 'step0'
    if (cx < CELLS[1].first * TILE) return 'cell0'
    if (cx < (CELLS[1].pathEnd + 1) * TILE) return 'cell1'
    if (cx < CELLS[2].first * TILE) return feet <= 12 * TILE ? 'step3' : 'cell2'
    if (cx < CELLS[3].first * TILE) return 'cell2'
    if (cx < (CELLS[3].pathEnd + 1) * TILE) return 'cell3'
    return 'run'
  }

  input(sim: SimState): SimInput {
    const p = sim.player
    const cx = p.x + PLAYER_W / 2
    const feet = p.y + p.h
    this.airF = p.grounded ? 0 : this.airF + 1

    // Record the treasure and warp frames once.
    for (let i = 0; i < sim.wells.length; i++) {
      if (sim.wells[i].coin.collected && this.grabbedAt[i] === undefined) this.grabbedAt[i] = sim.frames
    }
    if (sim.warpFired && !this.warpWasFired) {
      this.warps += 1
      this.warpedAt.push(sim.frames)
    }
    this.warpWasFired = sim.warpFired
    if (sim.field.echoes.length > this.echoCount) this.placedAt.push({ frame: sim.frames, step: this.step })
    this.echoCount = sim.field.echoes.length

    // Advance the step as Pip passes each boundary, left to right. A player taking over from the middle
    // reads it from where he is instead, so a place below the beetle stretch is still well 2's.
    if (this.anywhere) this.step = this.stepAt(cx, feet)
    else if (this.step === 'step0' && cx >= CELLS[0].first * TILE) this.step = 'cell0'
    else if (this.step === 'cell0' && cx >= CELLS[1].first * TILE) this.step = 'cell1'
    else if (this.step === 'cell1' && cx >= (CELLS[1].pathEnd + 1) * TILE) this.step = 'step3'
    else if (this.step === 'step3' && cx >= CELLS[2].first * TILE) this.step = 'cell2'
    else if (this.step === 'cell2' && cx >= CELLS[3].first * TILE) this.step = 'cell3'
    else if (this.step === 'cell3' && cx >= (CELLS[3].pathEnd + 1) * TILE) this.step = 'run'

    let action: Action = {}
    if (this.step === 'step0') action = this.step0(sim, feet)
    else if (this.step === 'step3') action = this.step3(sim, feet)
    else if (this.step === 'run') action = this.anywhere && p.x > sim.goal.x ? { left: true } : { right: true }
    else {
      const i = this.step === 'cell0' ? 0 : this.step === 'cell1' ? 1 : this.step === 'cell2' ? 2 : 3
      action = this.cell(sim, i, cx, feet)
    }

    const justSet = action.wantJump === true && p.grounded && this.holdF <= 0
    if (justSet) {
      this.holdF = action.holdFrames ?? 28
      this.holdWaitF = 0
    }
    const jump = this.holdF > 0
    const jumpPressed = jump && !this.jumpWasDown
    this.jumpWasDown = jump
    if (this.holdF > 0) {
      // The hold is counted from the frame the jump starts: a press taken a frame or two late leaves Pip
      // on the ground with the key already down, and that must not eat into the hold. A jump that never
      // starts (a ceiling right above him) lets go in the end; no route gets there.
      if (justSet || !p.grounded) {
        this.holdF -= 1
        this.holdWaitF = 0
      } else if (++this.holdWaitF > 8) {
        this.holdF -= 1
        this.holdWaitF = 0
      }
    }

    const echo = action.echo === true
    const echoPressed = echo && !this.echoWasDown
    this.echoWasDown = echo
    const echoHeldF = this.echoHold.frames(echo, echoPressed, sim.frames)

    return {
      left: action.left === true,
      right: action.right === true,
      jump,
      jumpPressed,
      sprint: false,
      echoPressed,
      echoHeldF,
    }
  }

  private step0(sim: SimState, feet: number): Action {
    const p = sim.player
    const echo = sim.field.echoes[0]
    if (this.step0Phase === 0) {
      const s = stopAt(p, 155)
      if (s.stopped && p.grounded) {
        this.step0Phase = 1
        return { wantJump: true }
      }
      return s
    }
    if (this.step0Phase === 1) {
      if (echo === undefined) {
        if (p.grounded && feet >= 150) return { wantJump: true }
        return { echo: this.airF === 12 }
      }
      if (p.grounded) this.step0Phase = 2
      return {}
    }
    if (this.step0Phase === 2) {
      if (echo === undefined) {
        this.step0Phase = 0
        return {}
      }
      if (p.grounded && feet < 150) {
        this.step0Phase = 3
        return {}
      }
      if (p.grounded) return { wantJump: true }
      return {}
    }
    if (this.step0Phase === 3) {
      if (echo === undefined) {
        this.step0Phase = 0
        return {}
      }
      if (p.grounded && feet <= BLOCK_FEET + 0.5 && p.x > 190) {
        this.step0Phase = 4
        return { right: true }
      }
      if (p.grounded && feet >= 150) {
        this.step0Phase = 2
        return {}
      }
      if (p.grounded) return { right: true, wantJump: true }
      return { right: true }
    }
    return { right: true }
  }

  private step3(sim: SimState, feet: number): Action {
    const p = sim.player
    const grounded = p.grounded
    if (this.step3Phase === 'approach') {
      if (grounded && feet >= 159 && p.x >= BED_KERB_COL * TILE - PLAYER_W - 1 && Math.abs(p.vx) <= 0.1) {
        this.step3Phase = 'hop'
        this.hopLeftGround = false
        return { right: true, wantJump: true, holdFrames: 2 }
      }
      return { right: true }
    }
    if (this.step3Phase === 'hop') {
      // Landed means grounded again after having left the ground: a press taken a frame or two late is
      // still standing on the first frames, and that is not a landing.
      if (!grounded) this.hopLeftGround = true
      if (grounded && this.hopLeftGround) {
        this.step3Phase = 'kerb59'
        return {}
      }
      return { right: this.airF < HOP_RIGHT_F }
    }
    if (this.step3Phase === 'kerb59') {
      if (!grounded) return {}
      if (Math.abs(p.vx) > 0.05) return {}
      this.step3Phase = 'echoJump'
      return { right: true, wantJump: true }
    }
    if (this.step3Phase === 'echoJump') {
      if (grounded && feet < 140) {
        this.step3Phase = 'onEcho'
        return {}
      }
      if (grounded && feet >= 159 && sim.field.echoes.length > 0) {
        this.step3Phase = 'kerb59'
        return {}
      }
      const echo = this.airF === BED_TAP_F && sim.field.echoes.length === 0
      return { right: this.airF < BED_TAP_F, echo }
    }
    if (this.step3Phase === 'onEcho') {
      if (grounded && feet <= KERB_FEET + 1 && p.x >= KERBS_FROM) {
        if (this.coins) {
          this.step3Phase = 'coinFloor'
          return { right: true }
        }
        this.step3Phase = 'kerbs'
        return { right: true, wantJump: true }
      }
      if (grounded && feet >= 159) {
        this.step3Phase = 'kerb59'
        return {}
      }
      if (grounded) return { right: true, wantJump: true }
      return { right: true }
    }
    if (this.step3Phase === 'coinFloor') {
      // Walk off kerb 88 to the floor under the slab, wait out the bed's Echo, and jump with a new Echo in it.
      if (!grounded) return { right: true }
      const s = stopAt(p, 92 * TILE)
      if (!s.stopped) return s
      if (sim.field.echoes.length > 0) return {}
      this.step3Phase = 'coinJump'
      return { wantJump: true }
    }
    if (this.step3Phase === 'coinJump') {
      if (grounded) {
        if (feet < 140) {
          // Landed on the Echo: jump off it to the left, onto the slab ledge and through the coin.
          this.step3Phase = 'coinGrab'
          this.coinCollectedAt = sim.relicCoins.collected
          return { left: true, wantJump: true, holdFrames: 28 }
        }
        this.step3Phase = 'coinFloor'
        return {}
      }
      return { echo: this.airF === 16 && sim.field.echoes.length === 0 }
    }
    if (this.step3Phase === 'coinGrab') {
      if (sim.relicCoins.collected > this.coinCollectedAt) this.step3Phase = 'coinDrop'
      return { left: p.x > 90.2 * TILE }
    }
    if (this.step3Phase === 'coinDrop') {
      // Off the slab's left end, back to the floor between kerb 88 and kerb 94, then up onto kerb 94.
      if (grounded && feet >= 159) {
        this.step3Phase = 'kerbs'
        return { right: true, wantJump: true }
      }
      return { left: p.x > 89.6 * TILE }
    }
    // 'kerbs': leap the kerbs on the way on, then walk on.
    if (grounded && p.x >= KERBS_FROM && p.x < KERBS_TO) return { right: true, wantJump: true }
    return { right: true }
  }

  private cell(sim: SimState, i: number, cx: number, feet: number): Action {
    const p = sim.player
    const cell = CELLS[i]
    const taken = sim.wells[i].coin.collected
    const inWell = feet > FLOOR_FEET + 2
    const onPath = feet <= PATH_FEET + 2 && cx > (cell.last - 0.5) * TILE
    if (!taken || !inWell || !(this.warp && sim.field.echoes.length > 0)) this.grabbedF = 0

    if (!taken) {
      if (inWell) {
        // Well 2 (the detour well): above its bottom floor the treasure is reached only the way the
        // room's route goes on — up the detour to the path, right off the path into the shaft's hole
        // and down; off the overhang with its gate still shut, the way is off the overhang's left edge.
        if (this.anywhere && cell.detour === true && feet < 440) {
          if (onPath) return { left: true }
          if (feet <= FLOOR_FEET + 1 && p.x < 119 * TILE) return { right: true }
          if (p.x < 115 * TILE && feet > FLOOR_FEET + 1) return this.detour(sim, feet)
        }
        // On a chimney's slabs with the treasure still down: climb the chimney to the path, where the
        // room's own route leaves the ghost and drops in. (A Super Pip cannot walk into the chamber
        // from its top slab: the rock over the mouth is at his head.)
        if (this.anywhere && cell.detour !== true && p.grounded && cell.slabs.some((row) => Math.abs(feet - row * TILE) < 1)) {
          const mid = ((cell.chimney[0] + cell.chimney[1] + 1) / 2) * TILE
          const s = stopAt(p, mid - PLAYER_W / 2)
          if (!s.stopped) return s
          return { wantJump: true }
        }
        // Steer to where he would come to rest, so a fall does not swing to and fro over the treasure.
        const tx = (cell.treasure.col + 0.5) * TILE
        const rest = cx + (Math.sign(p.vx) * p.vx * p.vx) / (2 * ACCEL)
        return { left: rest > tx + 2, right: rest < tx - 2 }
      }
      // Back on his own ghost below the path: step off it to the left, into the chamber.
      if (p.grounded && feet < FLOOR_FEET - 2 && feet > PATH_FEET + 2) return { left: true }
      if (onPath) return { left: true }
      if (!this.warp) return { right: true }
      if (this.placedForCell === i) return { right: true }
      // He jumps a little before the lamp's column, so the ghost stands under it.
      const threshold = cell.lamp * TILE - 40
      if (this.jumpingCell === i) {
        if (sim.field.echoes.length > 0) {
          this.placedForCell = i
          this.jumpingCell = -1
          return { right: true }
        }
        if (this.airF === this.tapF) return { right: true, echo: true }
        // Landed means grounded again after having left the ground: a hop press taken a frame or two late
        // still leaves him standing on the first frame, and cancelling the hop there loses the Echo.
        if (!p.grounded) this.jumpingLeft = true
        else if (this.jumpingLeft) this.jumpingCell = -1
        return { right: true }
      }
      // Taking over past the hop point, a hop from here would leave the ghost over the hole: walk back
      // to the point the room's own route hops from, and hop there.
      if (this.anywhere && p.grounded && sim.field.echoes.length === 0 && cx > threshold + 4) return { left: true }
      if (sim.field.echoes.length > 0) {
        // An older Echo is still up (one Echo at a time): wait for it to fade before the drop.
        return { right: cx < threshold }
      }
      if (p.grounded && cx >= threshold) {
        this.jumpingCell = i
        this.jumpingLeft = false
        // A short hop: the ghost stays under the path, and he comes down in the chamber before the roof.
        return { right: true, wantJump: true, holdFrames: CHAMBER_HOP_F }
      }
      return { right: true }
    }

    if (inWell) {
      if (this.warp && sim.field.echoes.length > 0) {
        this.grabbedF += 1
        return { echo: this.grabbedF > this.reactF }
      }
      if (cell.detour === true) return this.detour(sim, feet)
      const mid = ((cell.chimney[0] + cell.chimney[1] + 1) / 2) * TILE
      if (!p.grounded) return {}
      const s = stopAt(p, mid - PLAYER_W / 2)
      if (!s.stopped) return s
      if (this.climbWaitF < this.climbPauseF) {
        this.climbWaitF += 1
        return {}
      }
      this.climbWaitF = 0
      return { wantJump: true }
    }

    if (onPath) return { right: true }
    if (p.grounded && feet > PATH_FEET + 2) {
      if (cx > (cell.last + 1) * TILE) return { left: true }
      if (cx > (cell.last - 1) * TILE && p.vx >= -0.05) return { right: true, wantJump: true }
      if (cx > (cell.last - 0.5) * TILE && Math.abs(p.vx) < 0.5) return { left: true }
      return { right: true }
    }
    return { right: true }
  }

  /** Step 4's slow way: left along the bottom, up, right, up, left, up. */
  private detour(sim: SimState, feet: number): Action {
    const p = sim.player
    if (p.grounded) {
      if (feet >= 440) this.detourPhase = 'floor28'
      else if (Math.abs(feet - 400) < 2) this.detourPhase = 'slab25'
      else if (Math.abs(feet - 368) < 2) this.detourPhase = 'slab23'
      else if (Math.abs(feet - 320) < 2) this.detourPhase = 'slab20'
      else if (Math.abs(feet - 288) < 2) this.detourPhase = 'slab18'
      else if (Math.abs(feet - 240) < 2) this.detourPhase = 'slab15'
      else if (Math.abs(feet - 192) < 2) this.detourPhase = 'slab12'
    }
    const leftMid = ((92 + 94 + 1) / 2) * TILE - PLAYER_W / 2
    const rightMid = ((110 + 112 + 1) / 2) * TILE - PLAYER_W / 2
    const topMid = ((105 + 107 + 1) / 2) * TILE - PLAYER_W / 2
    if (this.detourPhase === 'floor28' || this.detourPhase === 'slab25') {
      const s = stopAt(p, leftMid)
      if (!s.stopped || !p.grounded) return s
      return { wantJump: true }
    }
    if (this.detourPhase === 'slab23' || this.detourPhase === 'slab20') {
      const s = stopAt(p, rightMid)
      if (!s.stopped || !p.grounded) return s
      return { wantJump: true }
    }
    if (this.detourPhase === 'slab18') {
      // Walk left along the slab and the rock ledge beside it, then jump up the shaft at cols 87-89.
      if (!p.grounded) {
        const s = stopAt(p, topMid)
        return s.stopped ? {} : s
      }
      if (p.x > rightMid - 24) return { left: true }
      const s = stopAt(p, topMid)
      if (!s.stopped) return s
      return { wantJump: true }
    }
    if (this.detourPhase === 'slab15' || this.detourPhase === 'slab12') {
      const s = stopAt(p, topMid)
      if (!s.stopped || !p.grounded) return s
      return { wantJump: true }
    }
    void sim
    return {}
  }
}
