// A scripted player for the Prism Keeper's two rounds, in real keys. Pure and DOM-free: the same
// controller drives the simulation in the tests and the keyboard in the browser check.
//
// Round 1, as the plan describes it: jump, leave a ghost in the wall's path, back into the corner,
// wait until the wall has passed the ghost, hold the Echo key to warp back behind him, and jump on
// the dome. If it is already on the dome's side of the wall and the dome is lit (after the turn), it
// goes straight for the dome. Reaction is a delay in frames after the wall clears the ghost and after
// a warp, as in the paper model.
//
// Round 2, as the model's player: with the ring following and no ghost out, run to a launch spot in
// the middle band, jump while running and leave a ghost at the top of the jump, and keep running
// away from it until the ring locks (the moving jump alone carries him clear of the cage walls by
// the lock at ghost age 80, so the reaction delay is not needed to get there). Then stand in the
// locked ring and let the cage close, hold the Echo key the reaction delay after the walls are up
// (the warp fires on its twelfth frame), then react after the blow and run to the stuck dome and
// jump on it. A ghost already out when the ring follows is adopted and run away from.
//
// Two ways to leave the round 1 ghost: the proof player jumps where it stands (`placeInPlace`, like
// the paper model's player); the recovery player runs to a safe spot first, for a fight a random run
// left in any state.
//
// Round 3, as the plan describes it: leave a ghost in front of the wall, run left ahead of the wall,
// jump at the dial to ring the shutter open, hold the Echo key once the wall has passed the ghost,
// and after the reaction jump onto the dome before the shutter snaps shut. From any other state the
// same rules recover: behind the wall it waits for the wall to fall and grows again, or leaves the
// ghost from behind the stopped wall, and always rings the dial late enough that the warp can fire
// after the wall has passed the ghost.

import { keeperStopWallX, KEEPER_DIAL_X, KEEPER_DIAL_Y, KEEPER_DIAL_W, KEEPER_DIAL_H, KEEPER_R3_STOP_WALL_X, type KeeperPhase } from './keeper.ts'

export interface KeeperView {
  /** Pip's box and velocity. */
  readonly px: number
  readonly py: number
  readonly pw: number
  readonly ph: number
  readonly vx: number
  readonly vy: number
  readonly grounded: boolean
  /** Frames the sim has run. */
  readonly frames: number
  /** Live Echoes. */
  readonly echoes: number
  /** The middle of the newest live Echo, or -1 when none. */
  readonly echoX: number
  /** The Keeper, as his rules expose him. */
  readonly phase: KeeperPhase
  readonly dir: -1 | 1
  readonly bodyX: number
  readonly wallX: number
  readonly wallOn: boolean
  readonly domeX: number
  readonly domeLit: boolean
  readonly shardsUp: boolean
  readonly strikeAnnounce: boolean
  readonly hits: number
  /** The round the fight is in: 1 the wall, 2 the cage, 3 the clock. */
  readonly round: 1 | 2 | 3
  /** Round 3: frames the shutter over the dome stays open, 0 while it is shut. */
  readonly shutterLeft?: number
  /** Round 2: the ring's middle, and whether it is drawn. */
  readonly ringX: number
  readonly ringOn: boolean
  /** Round 2: frames since the ring's ghost was left. */
  readonly ghostAge: number
  /** Round 2: the ring's ghost middle, or -1 when none. */
  readonly ghostX: number
  /** Round 2: Pip was inside when the cage closed. */
  readonly cageCaught: boolean
}

export interface KeeperKeys {
  readonly left: boolean
  readonly right: boolean
  readonly jump: boolean
  readonly jumpPressed: boolean
  readonly sprint: boolean
  readonly echoPressed: boolean
  /** The Echo key is held this frame (the game counts the hold itself). */
  readonly echoHeld: boolean
}

const ACCEL = 0.09375
const ROOM_LEFT = 16
const ROOM_RIGHT = 368
const WALL_W = 16
const POCKET = 48
/** The frames after take-off at which the ghost is left: the top of the standing jump. */
export const KEEPER_ECHO_AIR_F = 22
/** Round 2: the band of ghost middles the scripted player leaves a ghost in, so the ring can lock. */
export const KEEPER_GHOST_BAND_LO = 112
export const KEEPER_GHOST_BAND_HI = 272

const NO_KEYS: KeeperKeys = {
  left: false,
  right: false,
  jump: false,
  jumpPressed: false,
  sprint: false,
  echoPressed: false,
  echoHeld: false,
}

function keys(partial: Partial<KeeperKeys>): KeeperKeys {
  return { ...NO_KEYS, ...partial }
}

/** Where the recovery player leaves the ghost, by push direction: in the wall's path, with time to spare. */
export function keeperGhostTargetX(dir: -1 | 1): number {
  return dir < 0 ? 150 : 270
}

/** Where to stand in the corner the wall leaves, by push direction. */
export function keeperCornerTargetX(dir: -1 | 1): number {
  return dir < 0 ? ROOM_LEFT + POCKET / 2 - 8 : ROOM_RIGHT - POCKET / 2 + 8
}

/** Steer toward a target middle: accelerate, and brake in time to stop on it. */
function steer(px: number, pw: number, vx: number, target: number): { left: boolean; right: boolean } {
  const want = target - (px + pw / 2) - (vx * Math.abs(vx)) / (2 * ACCEL)
  const go = Math.abs(want) > 1.5
  return { left: go && want < 0, right: go && want > 0 }
}

/** Frames until the wall's leading edge reaches the ghost left at middle `g`. */
function wallReachFrames(v: KeeperView, g: number): number {
  return v.dir < 0 ? (v.wallX - (g + 16)) / 1.2 : (g - 16 - (v.wallX + WALL_W)) / 1.2
}

/** True once the wall has fully passed a ghost at middle `g`. */
function wallPassedGhost(v: KeeperView, g: number): boolean {
  return v.dir < 0 ? v.wallX + WALL_W <= g - 16 : v.wallX >= g + 16
}

export class KeeperPlayer {
  private lastHits = -1
  private lastDir = 0 as -1 | 0 | 1
  private lastPhase: KeeperPhase | '' = ''
  private placed = false
  private ghostX = -1
  private jumpFrame = -1
  private pressedAt = -1
  private clearAt = -1
  private warpHold = 0
  private warpFrame = -1
  private announceAt = -1
  private holdingJump = false
  private jumpStartedAt = -1
  // --- round 2
  private r2Jump = -1
  private r2GhostX = -1
  private r2WalkDir = 1 as -1 | 1
  private r2Hold = 0
  private r2WarpFrame = -1
  private r2ClosedFrame = -1
  private r2StuckAt = -1
  private r2HeldGhost = false
  // --- round 3
  private r3Jump = -1
  private r3GhostX = -1
  private r3Hold = 0
  private r3HoldWait = 0
  private r3WarpFrame = -1
  private r3TouchAt = -1
  private r3LastRound = 0

  readonly react: number
  /** The proof player jumps where it stands, like the paper model; the recovery player runs to a spot first. */
  readonly placeInPlace: boolean
  /** The jump frame the ghost is left on: 22 is the top of a standing jump, lower is under the dome. */
  readonly echoAirF: number
  /** Round 2: walk towards the room's middle after the ghost instead of away from it. */
  readonly walkTowardMiddle: boolean

  constructor(react: number, placeInPlace = true, echoAirF = KEEPER_ECHO_AIR_F, walkTowardMiddle = false) {
    this.react = react
    this.placeInPlace = placeInPlace
    this.echoAirF = echoAirF
    this.walkTowardMiddle = walkTowardMiddle
  }

  private resetSweep(): void {
    this.placed = false
    this.ghostX = -1
    this.jumpFrame = -1
    this.pressedAt = -1
    this.clearAt = -1
    this.warpHold = 0
    this.warpFrame = -1
    this.announceAt = -1
    this.holdingJump = false
    this.jumpStartedAt = -1
  }

  private resetRound2(): void {
    this.r2Jump = -1
    this.r2GhostX = -1
    this.r2WalkDir = 1
    this.r2Hold = 0
    this.r2WarpFrame = -1
    this.r2ClosedFrame = -1
    this.r2StuckAt = -1
    this.r2HeldGhost = false
  }

  private resetRound3(): void {
    this.r3Jump = -1
    this.r3GhostX = -1
    this.r3Hold = 0
    this.r3HoldWait = 0
    this.r3WarpFrame = -1
    this.r3TouchAt = -1
  }

  /**
   * Frames until the wall has passed the ghost at middle `g`, as the round 3 rules will move it: now
   * when it already has, the pull and the throw when the wall still stands beside the Keeper, and
   * the melt, the growth and the pull when the wall has fallen. Infinity when the wall has stopped
   * and never passed it (a ghost in the corner), and when there is no ghost.
   */
  private r3PassIn(v: KeeperView, g: number): number {
    if (g < 0) return Infinity
    if (v.wallOn) {
      if (v.wallX + WALL_W <= g - 16) return 0
      if (v.wallX <= KEEPER_R3_STOP_WALL_X + 0.001) return Infinity
      const wait = v.phase === 'clock-throw' ? 0 : v.phase === 'clock-announce' ? 45 : 45
      return wait + Math.max(0, v.wallX - (g - 32)) / 1.2
    }
    // Fallen: it grows again in front of the Keeper, is pulled 45 f, then thrown.
    return 20 + 45 + Math.max(0, 296 - (g - 32)) / 1.2
  }

  /** The dial's middle, and whether Pip's box is on it. */
  private r3OnDial(v: KeeperView): boolean {
    return (
      v.px + v.pw > KEEPER_DIAL_X + 1e-9 &&
      v.px < KEEPER_DIAL_X + KEEPER_DIAL_W - 1e-9 &&
      v.py + v.ph > KEEPER_DIAL_Y + 1e-9 &&
      v.py < KEEPER_DIAL_Y + KEEPER_DIAL_H - 1e-9
    )
  }

  /** Jump at the dial: hold the jump while rising, at the dial's middle. */
  private r3DialJumpKeys(v: KeeperView): KeeperKeys {
    const mid = v.px + v.pw / 2
    const dialMid = KEEPER_DIAL_X + KEEPER_DIAL_W / 2
    if (Math.abs(mid - dialMid) > 10) {
      const move = steer(v.px, v.pw, v.vx, dialMid)
      return keys({ ...move, sprint: true })
    }
    if (v.grounded) {
      if (Math.abs(v.vx) > 1.2) return keys({ left: v.vx > 0, right: v.vx < 0 })
      return keys({ jump: true, jumpPressed: true })
    }
    if (v.vy < 0) return keys({ jump: true })
    return NO_KEYS
  }

  /** Round 3: the clock. */
  private nextRound3(v: KeeperView): KeeperKeys {
    if (v.phase === 'done') return NO_KEYS
    const mid = v.px + v.pw / 2
    const onDial = this.r3OnDial(v)
    // Ghost tracking: adopt whatever ghost is alive; forget it when it is used up or expires.
    if (v.echoes > 0) {
      if (this.r3GhostX < 0) this.r3GhostX = v.echoX
    } else {
      this.r3GhostX = -1
    }
    if (onDial) {
      if (this.r3TouchAt < 0) this.r3TouchAt = v.frames
    } else if (!v.domeLit) {
      this.r3TouchAt = -1
    }

    // After a warp: the reaction, then straight for the dome.
    if (this.r3WarpFrame >= 0) {
      if (v.domeLit) {
        if (v.frames >= this.r3WarpFrame + this.react) return this.strikeDome(v)
        return NO_KEYS
      }
      // The shutter closed before the landing: the try is over.
      this.r3WarpFrame = -1
      this.r3TouchAt = -1
    }

    // Holding the Echo key for the warp (12 frames).
    if (this.r3Hold > 0) {
      if (v.echoes === 0) {
        this.r3WarpFrame = v.frames
        this.r3Hold = 0
        this.r3TouchAt = -1
        return NO_KEYS
      }
      if (this.r3Hold < 12) {
        this.r3Hold += 1
        return keys({ echoHeld: true })
      }
      // Refused: release and try again when the wall has passed the ghost.
      this.r3Hold = 0
      this.r3HoldWait = v.frames + 4
      return NO_KEYS
    }

    // The jump that leaves the ghost.
    if (this.r3Jump >= 0) {
      this.r3Jump += 1
      const press = this.r3Jump === this.echoAirF
      if (press) this.r3GhostX = mid
      const hold = this.r3Jump <= this.echoAirF
      if (this.r3Jump > this.echoAirF + 24) this.r3Jump = -1
      return keys({ jump: hold, jumpPressed: this.r3Jump === 1, echoPressed: press, echoHeld: press })
    }

    const wallOn = v.wallOn
    const inFront = !wallOn || v.px + v.pw <= v.wallX + 0.001
    const wallAtStop = wallOn && v.wallX <= KEEPER_R3_STOP_WALL_X + 0.001
    const g = this.r3GhostX
    const usableGhost = g >= 144 && g <= 280
    const passIn = this.r3PassIn(v, g)
    // The dial is rung only late enough that the warp, after the reaction, can fire once the wall has
    // passed the ghost: touch >= pass - react - 12 (hold) - 12 (the jump up to the dial).
    const touchOk = passIn < Infinity && v.frames >= passIn - this.react - 24
    const holdDue = v.frames >= this.r3TouchAt + this.react && v.frames >= this.r3HoldWait && passIn <= 12

    // --- the shutter is open
    if (v.domeLit) {
      if (this.r3TouchAt >= 0) {
        if (usableGhost && holdDue) {
          this.r3Hold = 1
          return keys({ echoHeld: true, echoPressed: true })
        }
        // Wait in the corner (shards are off once the dial has rung), or hop if something else threatens.
        return this.r3Wait(v)
      }
      // Not rung yet by us: go and ring it when the timing is right.
      if (usableGhost && touchOk) return this.r3DialJumpKeys(v)
      return this.r3Wait(v)
    }

    // --- the shutter is shut
    // The corner with the shards coming and no ring: hop them, or ring the dial when allowed.
    if (!usableGhost) {
      // A ghost that cannot be used (in the corner, or gone): with one still alive only its own
      // expiry frees the Echo key, so wait it out.
      if (v.echoes > 0) return this.r3Wait(v)
      // Leave one where the wall will pass it, if the spot can be reached: in front of the wall
      // right of the spot, or behind the wall left of it (once the wall has stopped short of it).
      const target = mid >= 165 && mid <= 255 ? mid : 210
      const reachable = !wallOn || (inFront && v.wallX >= target + 16) || (!inFront && v.wallX + 16 <= target)
      if (!reachable) return this.r3Wait(v)
      if (!v.grounded) return NO_KEYS
      if (Math.abs(mid - target) > 4) {
        const move = steer(v.px, v.pw, v.vx, target)
        return keys({ ...move, sprint: true })
      }
      if (Math.abs(v.vx) > 0.5) return NO_KEYS
      // Jump in place and leave the ghost at the top of the jump.
      this.r3Jump = 0
      return keys({ jump: true, jumpPressed: true })
    }
    // A ghost the wall can pass is alive: ring the dial if on the dial's side and the timing is right.
    if (inFront) {
      if (touchOk) return this.r3DialJumpKeys(v)
      return this.r3Wait(v)
    }
    // Behind the wall: get in front of it. The wall falls and grows again in front of the Keeper; the
    // moment it has fallen, run left through where it stood into the corner.
    if (!wallOn) {
      const move = steer(v.px, v.pw, v.vx, 60)
      return keys({ ...move, sprint: true })
    }
    if (wallAtStop) return this.r3Wait(v)
    // The wall still stands at the Keeper (or is on its way): behind it, wait for it to stop.
    return this.r3Wait(v)
  }

  /** Waiting in round 3: stand still, and hop the corner shards when the claw is up or they stand. */
  private r3Wait(v: KeeperView): KeeperKeys {
    const mid = v.px + v.pw / 2
    const corner = KEEPER_R3_STOP_WALL_X
    const inCorner = mid < corner
    if (inCorner && (v.strikeAnnounce || v.shardsUp)) {
      if (v.grounded) return keys({ jump: true, jumpPressed: true })
      if (v.vy < 0) return keys({ jump: true })
    }
    if (!v.grounded && v.vy < 0) return keys({ jump: true })
    return NO_KEYS
  }

  private strikeDome(v: KeeperView): KeeperKeys {
    // The paper model's strike: jump when a full held jump lands on the spot, braking in time to
    // arrive over it, and steer over the spot in the air.
    if (this.holdingJump && v.grounded && v.frames > this.jumpStartedAt + 2) this.holdingJump = false
    const center = v.px + v.pw / 2
    const d = v.domeX - center
    const jumpNow = v.grounded && !this.holdingJump && Math.abs(d) <= Math.max(30, Math.abs(v.vx) * 30)
    if (jumpNow) {
      this.holdingJump = true
      this.jumpStartedAt = v.frames
    }
    const want = d - (v.vx * Math.abs(v.vx)) / (2 * ACCEL)
    const go = Math.abs(want) > 3
    return keys({
      left: go && want < 0,
      right: go && want > 0,
      jump: jumpNow || this.holdingJump,
      jumpPressed: jumpNow,
      sprint: true,
    })
  }

  /**
   * Where to launch the moving jump that leaves the ghost at the top of it: the ghost lands `G` in
   * the middle band, so the run away from it has room before the rock whichever way it goes.
   */
  private r2Launch(mid: number, dir: -1 | 1): number {
    const ghost = mid <= 192 ? 140 : 244
    return ghost - dir * 26
  }

  /** Round 2: the cage. */
  private nextRound2(v: KeeperView): KeeperKeys {
    if (v.phase === 'done' || v.phase === 'recover') return NO_KEYS
    if (v.phase === 'ring-follow') {
      if (this.r2Jump >= 0) {
        // The moving jump: running in the walk direction, the ghost left at the top of it.
        this.r2Jump += 1
        const press = this.r2Jump === this.echoAirF
        if (press) this.r2GhostX = v.px + v.pw / 2
        const hold = this.r2Jump <= this.echoAirF
        if (this.r2Jump > this.echoAirF + 30 || (!hold && v.echoes > 0)) this.r2Jump = -1
        return keys({ left: this.r2WalkDir < 0, right: this.r2WalkDir > 0, sprint: true, jump: hold, jumpPressed: false, echoPressed: press, echoHeld: press })
      }
      if (v.echoes > 0) {
        // A ghost is out: run away from it (or towards the middle) until the ring locks. One we did
        // not leave ourselves is adopted first.
        if (this.r2GhostX < 0) {
          this.r2GhostX = v.echoX
          const away = this.r2GhostX < 192 ? -1 : 1
          this.r2WalkDir = this.walkTowardMiddle ? (-away as -1 | 1) : away
        }
        return keys({ left: this.r2WalkDir < 0, right: this.r2WalkDir > 0, sprint: true })
      }
      // No ghost out: run to the launch spot and jump running, in the walk direction.
      const mid = v.px + v.pw / 2
      const left = mid <= 192
      const dir: -1 | 1 = this.walkTowardMiddle ? (left ? 1 : -1) : (left ? -1 : 1)
      const target = this.r2Launch(mid, dir)
      this.r2WalkDir = dir
      if (!v.grounded) return keys({ left: dir < 0, right: dir > 0, sprint: true })
      if (Math.abs(mid - target) > 3 || Math.abs(v.vx) > 0.5) {
        const move = steer(v.px, v.pw, v.vx, target)
        return keys({ ...move, sprint: true })
      }
      this.r2Jump = 0
      return keys({ left: dir < 0, right: dir > 0, sprint: true, jump: true, jumpPressed: true })
    }
    if (v.phase === 'ring-stay' || v.phase === 'cage-rise') {
      // Brake and come back to the middle of the ring: the cage closes around him there.
      const mid = v.px + v.pw / 2
      if (Math.abs(mid - v.ringX) > 4) {
        const move = steer(v.px, v.pw, v.vx, v.ringX)
        return keys({ ...move, sprint: false })
      }
      return NO_KEYS
    }
    if (v.phase === 'hammer-up') {
      if (this.r2ClosedFrame < 0) this.r2ClosedFrame = v.frames
      if (this.r2WarpFrame >= 0) return NO_KEYS
      if (this.r2Hold > 0) {
        if (this.r2HeldGhost && v.echoes === 0) {
          this.r2WarpFrame = v.frames
          this.r2Hold = 0
          return NO_KEYS
        }
        if (this.r2Hold < 12) {
          this.r2Hold += 1
          return keys({ echoHeld: true })
        }
        this.r2Hold = 0
        return keys({ echoHeld: false })
      }
      if (v.frames >= this.r2ClosedFrame + this.react) {
        // With no ghost out (the lesson cage) there is nothing to warp to: stay put.
        if (v.echoes === 0) return NO_KEYS
        this.r2HeldGhost = true
        this.r2Hold = 1
        return keys({ echoHeld: true })
      }
      return NO_KEYS
    }
    if (v.phase === 'stuck') {
      if (this.r2StuckAt < 0) this.r2StuckAt = v.frames
      if (v.frames < this.r2StuckAt + this.react) return NO_KEYS
      return this.strikeDome(v)
    }
    return NO_KEYS
  }

  next(v: KeeperView): KeeperKeys {
    if (v.hits !== this.lastHits || v.dir !== this.lastDir || (v.phase === 'push-announce' && this.lastPhase === 'back')) {
      this.resetSweep()
      this.lastHits = v.hits
      this.lastDir = v.dir
    }
    const prev = this.lastPhase
    this.lastPhase = v.phase
    if (v.round !== this.r3LastRound) {
      this.r3LastRound = v.round
      if (v.round === 3) this.resetRound3()
    }
    if (v.round === 3) return this.nextRound3(v)
    if (v.round === 2) {
      if (v.phase === 'ring-follow' && prev !== 'ring-follow') this.resetRound2()
      return this.nextRound2(v)
    }
    if (v.phase === 'interlude') return NO_KEYS
    if (v.strikeAnnounce && this.announceAt < 0) this.announceAt = v.frames
    if (!v.strikeAnnounce) this.announceAt = -1

    // A press that left no Echo (refused: a wall, the ground): forget it and try again.
    if (this.pressedAt >= 0 && v.frames > this.pressedAt && v.echoes === 0) {
      this.pressedAt = -1
      this.placed = false
      this.ghostX = -1
    }
    // A ghost left by an earlier try or a random run is adopted when we know where it is.
    if (!this.placed && this.jumpFrame < 0 && v.echoes > 0 && v.echoX >= 0) {
      this.placed = true
      this.ghostX = v.echoX
    }

    if (v.phase === 'turn' || v.phase === 'back') {
      this.holdingJump = false
      return NO_KEYS
    }

    const onDomeSide = v.wallOn && (v.dir < 0 ? v.px >= v.wallX + WALL_W : v.px + v.pw <= v.wallX)
    // A hold in progress is kept whatever the phase: its twelfth frame is the warp.
    if (this.warpHold > 0) {
      if (onDomeSide && this.warpFrame < 0) {
        // It warped: Pip is behind the wall, and the reaction clock starts.
        this.warpFrame = v.frames
        this.warpHold = 0
      } else if (this.warpHold < 12) {
        this.warpHold += 1
        return keys({ echoHeld: true })
      } else {
        // Twelve frames and no warp (refused): release and try again while it is clear.
        this.warpHold = 0
        return keys({ echoHeld: false })
      }
    }

    if (onDomeSide && v.domeLit) {
      if (this.warpFrame >= 0 && v.frames < this.warpFrame + this.react) return NO_KEYS
      return this.strikeDome(v)
    }

    if (v.phase === 'push-announce' || v.phase === 'push') {
      if (!this.placed) return this.placeGhost(v)
      return this.warpOrWait(v)
    }
    if (v.phase === 'search' && this.placed && v.echoes > 0 && this.ghostX >= 0 && wallPassedGhost(v, this.ghostX)) {
      // The wall passed the ghost as it stopped: the warp is still to come.
      return this.warpOrWait(v)
    }

    // search, in front of the wall: stay in the corner and hop the shards if they come.
    return this.surviveCorner(v)
  }

  private placeGhost(v: KeeperView): KeeperKeys {
    const center = v.px + v.pw / 2
    const target = keeperGhostTargetX(v.dir)
    if (this.jumpFrame >= 0) {
      this.jumpFrame += 1
      const press = this.jumpFrame === this.echoAirF
      if (press) {
        this.placed = true
        this.ghostX = center
        this.pressedAt = v.frames
      }
      // Hold the jump until the ghost is left, so the height is the full standing jump.
      const hold = this.jumpFrame <= this.echoAirF
      return keys({ jump: hold, jumpPressed: false, echoPressed: press, echoHeld: press })
    }
    if (this.placeInPlace) {
      // Jump where he stands and leave the ghost there, as the paper model's player does.
      if (!v.grounded) return NO_KEYS
      // The wall has to pass the ghost before it stops, so the ghost must be left where the wall
      // still comes to it: its middle inside the stop by 16 px (dir +1) or 32 px (dir -1).
      const passable = v.dir > 0 ? center <= keeperStopWallX(1) - 16 : center >= keeperStopWallX(-1) + 32
      if (wallReachFrames(v, center) > 14 && passable) {
        if (Math.abs(v.vx) <= 0.5) {
          this.jumpFrame = 0
          return keys({ jump: true, jumpPressed: true })
        }
        return NO_KEYS
      }
      // Too close to the wall to leave it here (the hit threw him in front of it): run for the ghost
      // target while there is still time to leave the ghost there; else stay safe and try next push.
      if (Math.abs(target - center) > 6 && wallReachFrames(v, target) > 14) {
        const move = steer(v.px, v.pw, v.vx, target)
        return keys({ ...move, sprint: true })
      }
      return this.surviveCorner(v)
    }
    // The recovery player: run to the safe spot if there is time to reach it and leave the ghost.
    const reach = wallReachFrames(v, target)
    const travel = Math.abs(center - target) / 2.4 + 8 + this.echoAirF + 4
    if (reach < travel && Math.abs(center - target) > 6) {
      const move = steer(v.px, v.pw, v.vx, keeperCornerTargetX(v.dir))
      return keys({ ...move, sprint: true })
    }
    const move = steer(v.px, v.pw, v.vx, target)
    const close = Math.abs(center - target) <= 3 && Math.abs(v.vx) <= 0.2
    if (v.grounded && close) {
      this.jumpFrame = 0
      return keys({ jump: true, jumpPressed: true })
    }
    return keys({ ...move, sprint: true })
  }

  private warpOrWait(v: KeeperView): KeeperKeys {
    const corner = keeperCornerTargetX(v.dir)
    if (v.echoes <= 0 || this.ghostX < 0) {
      // The ghost is gone: wait for the next push.
      this.placed = false
      this.ghostX = -1
      return this.surviveCorner(v)
    }
    if (wallPassedGhost(v, this.ghostX)) {
      if (this.clearAt < 0) this.clearAt = v.frames
      if (v.frames >= this.clearAt + this.react) {
        // Hold the Echo key; the warp fires on its twelfth frame.
        this.warpHold = 1
        return keys({ echoHeld: true, echoPressed: true })
      }
      // Wait in the corner; hop the shards if they are about to stand.
      return this.cornerWait(v, corner)
    }
    const move = steer(v.px, v.pw, v.vx, corner)
    const here = Math.abs(v.px + v.pw / 2 - corner) <= 2 && v.grounded
    return keys({ ...(here ? {} : move), sprint: true })
  }

  private surviveCorner(v: KeeperView): KeeperKeys {
    return this.cornerWait(v, keeperCornerTargetX(v.dir))
  }

  /** In the corner: hold still, and hop the shards while the claw is up or they stand. */
  private cornerWait(v: KeeperView, corner: number): KeeperKeys {
    const center = v.px + v.pw / 2
    const move = steer(v.px, v.pw, v.vx, corner)
    const inCorner = Math.abs(center - corner) <= 4
    if (inCorner && (v.strikeAnnounce || v.shardsUp)) {
      if (v.grounded) return keys({ jump: true, jumpPressed: true })
      if (v.vy < 0) return keys({ jump: true })
    }
    if (!v.grounded && v.vy < 0) return keys({ jump: true })
    return keys({ ...(inCorner ? {} : move), sprint: true })
  }
}
