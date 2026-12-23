// The FISTS hint: how the first hit is shown to somebody who has read nothing. Presentation only — the
// fight's rules (`fists.ts`) never read it.
//
// The move is stand, jump, leave the Echo, land on it, jump again and steer onto the lamp. Two things
// decide whether it works, both measured in the real sim: where he stands (36 to 78 px beside the
// Baron's middle; nearer he falls into the coat, from 90 px on no Echo reaches the lamp) and that the
// second jump is steered towards him (straight up it never lands). How high the Echo hangs matters
// little: every press from 31 px up to the top of the jump works, so the hint leaves it at the top.
//
// Rounds 2 and 3 are taught in two halves. First the bait: jump and leave the Echo at the top; in round 2
// get away to the outside, in round 3 land on it and wait, because there the charge does not hurt. Then, once he is open, the way onto the lamp: in round 2 from under the near
// fist up through it and over; in round 3 straight from the floor beside him.
//
// Nothing here is drawn by hand: both paths are stepped by the player's own physics. The whole move is
// recorded once when the room is built; the way from an Echo the player left himself is stepped once
// when that Echo appears, into arrays that exist already.

import { echoBoxAt, ECHO_H, ECHO_W } from '../echo/echo.ts'
import { LEVEL_ROWS } from '../levels/test/test-fists.level.ts'
import { SMALL_H, SMALL_W } from '../physics/constants.ts'
import { createPlayer, stepPlayer, type PlayerInput, type PlayerState } from '../physics/player.ts'
import { parseLevel, type TileMap } from '../physics/tilemap.ts'
import {
  FISTS_CENTER_X,
  FISTS_FIST_H,
  FISTS_FIST_REST_OFFSET,
  FISTS_FIST_W,
  FISTS_FLOOR_Y,
  FISTS_HINT_OFFSET,
  FISTS_LYING_BODY_TOP_Y,
  FISTS_LYING_LAMP_BOTTOM_Y,
  FISTS_LYING_LAMP_TOP_Y,
  FISTS_NEAR_FIST_OFFSET,
  FISTS_STUCK_FIST_Y,
  FISTS_TORSO_W,
  fistsBandAt,
  fistsBodyOverlap,
  fistsLampBand,
  fistsNearFistX,
  type FistsRound,
} from './fists.ts'

/** The step of the jump on which the Echo is left: the top. */
export const FISTS_MOVE_ECHO_F = 24
/** Frames the figure stands on the mark before it jumps, and on its Echo before it jumps again. */
export const FISTS_MOVE_STAND_F = 34
export const FISTS_MOVE_REST_F = 18
/** He steers towards the Baron until his middle is this close to the lamp's. */
export const FISTS_MOVE_STEER_PX = 10
/** Round 2's bait ends when he is this far from the mark: out of the clap. */
export const FISTS_BAIT_AWAY_PX = 72
/** Round 3: the jump onto the lying lamp starts this far beside its middle. */
export const FISTS_LYING_SPOT_PX = 55
/** The most steps a path may take; the arrays are this long. */
const PATH_MAX_F = 200

/** A walked path: Pip's middle and his feet, one entry per fixed step, and where its parts begin. */
export interface FistsPath {
  readonly mid: Float64Array
  readonly feet: Float64Array
  /** Steps in the path; 0 while it holds none. The last one lands on the lamp. */
  length: number
  /** The step the first jump is pressed on (0 in a path that starts on an Echo). */
  jumpAt: number
  /** The step the Echo is left on. */
  echoAt: number
  /** The step he stands on the Echo from. */
  landAt: number
  /** The step the second jump is pressed on. */
  leapAt: number
}

function emptyPath(): FistsPath {
  return {
    mid: new Float64Array(PATH_MAX_F),
    feet: new Float64Array(PATH_MAX_F),
    length: 0,
    jumpAt: 0,
    echoAt: 0,
    landAt: 0,
    leapAt: 0,
  }
}

/** One step's input, written in place. `echo` is the Echo key, which the physics step does not know. */
interface MoveInput extends PlayerInput {
  left: boolean
  right: boolean
  jump: boolean
  jumpPressed: boolean
  echo: boolean
}

/** True when his box is in the lying body or in one of the two fists beside it. */
function lyingOverlap(p: PlayerState, bossX: number): boolean {
  const off = Math.abs(p.x + SMALL_W / 2 - bossX)
  const feet = p.y + p.h
  if (off < (FISTS_TORSO_W + SMALL_W) / 2 && feet > FISTS_LYING_BODY_TOP_Y) return true
  return Math.abs(off - FISTS_FIST_REST_OFFSET) < (FISTS_FIST_W + SMALL_W) / 2 && feet > FISTS_FLOOR_Y - FISTS_FIST_H
}

/** The input of a leap: jump held, steered towards the lamp until he is over it. */
function leapInput(out: MoveInput, first: boolean, mid: number, lampX: number): void {
  out.jump = true
  out.jumpPressed = first
  out.echo = false
  out.right = lampX - mid > FISTS_MOVE_STEER_PX
  out.left = mid - lampX > FISTS_MOVE_STEER_PX
}

/** The six moves every room shows, once the first room has stepped them. */
let recorded: Readonly<Record<'left' | 'right' | 'baitLeft' | 'baitRight' | 'climbLeft' | 'climbRight', FistsPath>> | null = null

/** Steps the hint's paths. One per room: its player, its Echo and its input are reused for every path. */
export class FistsMoves {
  /** The whole move from the mark, left and right of him. */
  readonly left: FistsPath
  readonly right: FistsPath
  /** Round 2: leave the Echo and get away. `leapAt` is the step he turns to go on. */
  readonly baitLeft: FistsPath
  readonly baitRight: FistsPath
  /** Round 3: leave the Echo and stand on it: the whole move up to its second jump. */
  readonly waitLeft: FistsPath
  readonly waitRight: FistsPath
  /** Round 2: from the floor under the near fist onto it, and from it onto the lamp. */
  readonly climbLeft: FistsPath
  readonly climbRight: FistsPath
  /** The way from the Echo the player left himself: `length` is 0 when none leads onto the lamp. */
  readonly own: FistsPath = emptyPath()

  private readonly map: TileMap = parseLevel(LEVEL_ROWS)
  private readonly player: PlayerState = createPlayer(0, 0, SMALL_H)
  private readonly echo = { x: 0, y: 0, w: ECHO_W, h: ECHO_H }
  private readonly tops = [this.echo]
  private readonly input: MoveInput = {
    left: false,
    right: false,
    jump: false,
    jumpPressed: false,
    sprint: false,
    echo: false,
  }

  constructor() {
    // The six moves are the same in every room and never written again: stepped once, then shared.
    recorded ??= {
      left: this.record(-1),
      right: this.record(1),
      baitLeft: this.recordBait(-1),
      baitRight: this.recordBait(1),
      climbLeft: this.recordClimb(-1),
      climbRight: this.recordClimb(1),
    }
    this.left = recorded.left
    this.right = recorded.right
    this.baitLeft = recorded.baitLeft
    this.baitRight = recorded.baitRight
    this.waitLeft = { ...recorded.left, length: recorded.left.leapAt }
    this.waitRight = { ...recorded.right, length: recorded.right.leapAt }
    this.climbLeft = recorded.climbLeft
    this.climbRight = recorded.climbRight
  }

  /** The recorded move on a side of him. */
  onSide(side: -1 | 1): FistsPath {
    return side < 0 ? this.left : this.right
  }

  bait(side: -1 | 1, round: FistsRound): FistsPath {
    if (round === 3) return side < 0 ? this.waitLeft : this.waitRight
    return side < 0 ? this.baitLeft : this.baitRight
  }

  climb(side: -1 | 1): FistsPath {
    return side < 0 ? this.climbLeft : this.climbRight
  }

  /**
   * Round 3: step the jump from the floor beside the lying lamp at `bossX` into `own`. True when it lands
   * on it.
   */
  aimLying(bossX: number, side: -1 | 1): boolean {
    this.echo.y = -100
    this.place(bossX + side * FISTS_LYING_SPOT_PX, FISTS_FLOOR_Y)
    const path = this.own
    path.length = 0
    if (!this.leap(path, bossX, true)) path.length = 0
    return path.length > 0
  }

  /** Step the leap from an Echo that stands at `x`, `y` into `own`. True when it lands on the lamp. */
  aimFrom(x: number, y: number): boolean {
    this.echo.x = x
    this.echo.y = y
    this.echo.w = ECHO_W
    this.echo.h = ECHO_H
    this.place(x + ECHO_W / 2, y)
    const path = this.own
    path.length = 0
    if (!this.leap(path)) path.length = 0
    return path.length > 0
  }

  private place(mid: number, feet: number): void {
    const p = this.player
    p.x = mid - SMALL_W / 2
    p.y = feet - p.h
    p.vx = 0
    p.vy = 0
    p.meter = 0
    p.grounded = true
    p.onPlatform = feet < FISTS_FLOOR_Y
    p.coyote = 0
    p.jumpBuffer = 0
  }

  private note(path: FistsPath): void {
    path.mid[path.length] = this.player.x + SMALL_W / 2
    path.feet[path.length] = this.player.y + this.player.h
    path.length += 1
  }

  /** Jump from where he stands; false when the way ends anywhere but on the lamp at `lampX`. */
  private leap(path: FistsPath, lampX = FISTS_CENTER_X, lying = false): boolean {
    const p = this.player
    path.leapAt = path.length
    for (let first = true; path.length < PATH_MAX_F; first = false) {
      const before = p.y + p.h
      leapInput(this.input, first, p.x + SMALL_W / 2, lampX)
      stepPlayer(p, this.input, this.map, this.tops)
      this.note(path)
      const falling = p.vy > 0
      const landed = lying
        ? fistsBandAt(p.x, p.y, SMALL_W, p.h, falling, before, lampX, FISTS_LYING_LAMP_TOP_Y, FISTS_LYING_LAMP_BOTTOM_Y)
        : fistsLampBand(p.x, p.y, SMALL_W, p.h, falling, before)
      if (landed) return true
      if (p.grounded) return false
      if (falling && (lying ? lyingOverlap(p, lampX) : fistsBodyOverlap(p.x, p.y, SMALL_W, p.h))) return false
    }
    return false
  }

  /** Stand on the mark, jump, leave the Echo at the top, and off to the outside. */
  private recordBait(side: -1 | 1): FistsPath {
    const path = emptyPath()
    const p = this.player
    const input = this.input
    const from = FISTS_CENTER_X + side * FISTS_HINT_OFFSET
    this.place(from, FISTS_FLOOR_Y)
    this.echo.y = -100
    path.jumpAt = FISTS_MOVE_STAND_F
    path.echoAt = path.jumpAt + FISTS_MOVE_ECHO_F
    path.landAt = path.echoAt + 1
    path.leapAt = path.echoAt + 1
    while (path.length < PATH_MAX_F) {
      const f = path.length
      input.jumpPressed = f === path.jumpAt
      input.jump = f >= path.jumpAt && f <= path.echoAt
      input.left = f > path.echoAt && side < 0
      input.right = f > path.echoAt && side > 0
      if (f === path.echoAt) this.leaveEcho()
      stepPlayer(p, input, this.map, this.tops)
      this.note(path)
      if (f > path.echoAt && p.grounded && !p.onPlatform && (p.x + SMALL_W / 2 - from) * side >= FISTS_BAIT_AWAY_PX) return path
    }
    throw new Error('the FISTS bait does not get away')
  }

  /** Stand under the near fist, jump up through it, and from it onto the lamp. */
  private recordClimb(side: -1 | 1): FistsPath {
    const path = emptyPath()
    const p = this.player
    const input = this.input
    this.place(FISTS_CENTER_X + side * FISTS_NEAR_FIST_OFFSET, FISTS_FLOOR_Y)
    this.echo.x = fistsNearFistX(side)
    this.echo.y = FISTS_STUCK_FIST_Y
    this.echo.w = FISTS_FIST_W
    this.echo.h = FISTS_FIST_H
    input.left = false
    input.right = false
    path.jumpAt = FISTS_MOVE_STAND_F
    path.echoAt = path.jumpAt
    for (let rest = 0; rest < FISTS_MOVE_REST_F; ) {
      const f = path.length
      if (f >= PATH_MAX_F) throw new Error('the FISTS hint does not get onto the near fist')
      input.jumpPressed = f === path.jumpAt
      input.jump = f >= path.jumpAt && f < path.jumpAt + FISTS_MOVE_ECHO_F
      stepPlayer(p, input, this.map, this.tops)
      this.note(path)
      if (f <= path.jumpAt || !p.onPlatform) continue
      if (rest === 0) path.landAt = f
      rest += 1
    }
    const ok = this.leap(path)
    this.echo.w = ECHO_W
    this.echo.h = ECHO_H
    if (!ok) throw new Error('the FISTS hint does not get from the near fist onto the lamp')
    return path
  }

  /** The Echo appears where he is, as it does in the game. */
  private leaveEcho(): void {
    const p = this.player
    const box = echoBoxAt({ x: p.x, y: p.y, w: SMALL_W, h: p.h })
    this.echo.x = box.x
    this.echo.y = box.y
  }

  private record(side: -1 | 1): FistsPath {
    const path = emptyPath()
    const p = this.player
    const input = this.input
    this.place(FISTS_CENTER_X + side * FISTS_HINT_OFFSET, FISTS_FLOOR_Y)
    // Out of reach until he leaves it.
    this.echo.y = -100
    input.left = false
    input.right = false
    path.jumpAt = FISTS_MOVE_STAND_F
    path.echoAt = path.jumpAt + FISTS_MOVE_ECHO_F
    for (let rest = 0; rest < FISTS_MOVE_REST_F; ) {
      const f = path.length
      input.jumpPressed = f === path.jumpAt
      input.jump = f >= path.jumpAt && f <= path.echoAt
      if (f === path.echoAt) this.leaveEcho()
      stepPlayer(p, input, this.map, this.tops)
      this.note(path)
      if (f <= path.echoAt || !p.grounded) continue
      if (rest === 0) path.landAt = f
      rest += 1
    }
    if (!this.leap(path)) throw new Error('the FISTS hint does not end on the lamp')
    return path
  }
}
