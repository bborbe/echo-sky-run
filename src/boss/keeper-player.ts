// A scripted player for the Prism Keeper's round 1, in real keys. Pure and DOM-free: the same
// controller drives the simulation in the tests and the keyboard in the browser check.
//
// It plays the plan's round 1 the way the plan describes it: jump, leave a ghost in the wall's path,
// back into the corner, wait until the wall has passed the ghost, hold the Echo key to warp back
// behind him, and jump on the dome. If it is already on the dome's side of the wall and the dome is
// lit (after the turn), it goes straight for the dome. Reaction is a delay in frames after the wall
// clears the ghost and after a warp, as in the paper model.
//
// Two ways to leave the ghost: the proof player jumps where it stands (`placeInPlace`, like the
// paper model's player); the recovery player runs to a safe spot first, for a fight a random run
// left in any state.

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
  readonly phase: 'push-announce' | 'push' | 'search' | 'back' | 'turn' | 'done'
  readonly dir: -1 | 1
  readonly bodyX: number
  readonly wallX: number
  readonly wallOn: boolean
  readonly domeX: number
  readonly domeLit: boolean
  readonly shardsUp: boolean
  readonly strikeAnnounce: boolean
  readonly hits: number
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
  private lastPhase: KeeperView['phase'] | '' = ''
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

  readonly react: number
  /** The proof player jumps where it stands, like the paper model; the recovery player runs to a spot first. */
  readonly placeInPlace: boolean
  /** The jump frame the ghost is left on: 22 is the top of a standing jump, lower is under the dome. */
  readonly echoAirF: number

  constructor(react: number, placeInPlace = true, echoAirF = KEEPER_ECHO_AIR_F) {
    this.react = react
    this.placeInPlace = placeInPlace
    this.echoAirF = echoAirF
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

  private strikeDome(v: KeeperView): KeeperKeys {
    const center = v.px + v.pw / 2
    const d = v.domeX - center
    const move = steer(v.px, v.pw, v.vx, v.domeX)
    const jumpNow = v.grounded && Math.abs(d) <= 26 && !this.holdingJump
    if (jumpNow) {
      this.holdingJump = true
      this.jumpStartedAt = v.frames
    }
    const hold = this.holdingJump && v.vy < 0
    if (this.holdingJump && v.grounded && v.frames > this.jumpStartedAt + 2) this.holdingJump = false
    return keys({
      left: jumpNow ? false : move.left,
      right: jumpNow ? false : move.right,
      jump: jumpNow || hold,
      jumpPressed: jumpNow,
      sprint: true,
    })
  }

  next(v: KeeperView): KeeperKeys {
    if (v.hits !== this.lastHits || v.dir !== this.lastDir || (v.phase === 'push-announce' && this.lastPhase === 'back')) {
      this.resetSweep()
      this.lastHits = v.hits
      this.lastDir = v.dir
    }
    this.lastPhase = v.phase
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

    if (v.phase === 'turn' || v.phase === 'done' || v.phase === 'back') {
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
      if (wallReachFrames(v, center) > 40) {
        if (Math.abs(v.vx) <= 0.5) {
          this.jumpFrame = 0
          return keys({ jump: true, jumpPressed: true })
        }
        return NO_KEYS
      }
      // Too close to the wall to leave it here: run for the corner.
      const move = steer(v.px, v.pw, v.vx, keeperCornerTargetX(v.dir))
      return keys({ ...move, sprint: true })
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
