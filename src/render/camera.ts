// The camera, as a pure value: it reads a player position and produces a scroll offset. Nothing here
// touches the DOM, so the framing is a unit test rather than a browser measurement.
//
// The camera FOLLOWS, and leans into the direction of travel. An earlier look-ahead pushed the view
// up to 30% of the screen ahead of a sprinting Pip and the operator rejected it ("the screen does now
// annoying things ... move in direction of the movement"); he later asked for a dialable version and
// chose 64 px by playing on 2026-11-21. The lean is `CAMERA_LEAD_X` added to the focus the dead zone
// is measured against, and it reaches its full value as soon as Pip is walking — so a slow descent
// gets the same look-ahead as a sprint rather than a shrunken one. It ramps in only over the first
// few frames from rest, and fades to nothing once Pip stops, so the view shifts smoothly rather than
// snapping when he turns.
import { ACCEL, PLAYER_W, TILE, WALK_MAX } from '../physics/constants.ts'

/** The logical view height is fixed at 14 tiles. */
export const VIEW_H = 224

/**
 * The logical view width for a window: the height is fixed at `VIEW_H`, so the width follows the
 * window's aspect and rounds to whole pixels. It lives beside `VIEW_H` rather than inside the
 * renderer so the level toolkit's blind-jump check measures the view the game actually draws,
 * instead of re-deriving the arithmetic and measuring a viewport that does not exist.
 */
export function logicalViewWidth(innerWidth: number, innerHeight: number): number {
  const scale = Math.max(innerHeight, 1) / VIEW_H
  return Math.max(TILE, Math.round(innerWidth / scale))
}

/**
 * The dead zone: Pip may drift this far either side of the view's centre before the camera follows.
 * It is the only thing that lets the camera rest, and it is symmetric — the camera stops at the same
 * place whether Pip walked into the edge from the left or the right.
 */
export const CAMERA_DEADZONE_X = 16

/** The camera scrolls vertically once Pip is this close to the top or bottom edge. */
export const CAMERA_MARGIN_Y = 48

/** How near Pip may come to the top of a view that keeps a line in the picture under him (`keepY`). */
export const CAMERA_KEEP_MARGIN_Y = 16

/** How near Pip may come to the left edge of a view that is held over to the right (`keepRight`). */
export const CAMERA_KEEP_MARGIN_X = 40

/**
 * How near Pip may come to the left edge of a view held over by a level's `looks` (`lookRight`). A look exists to
 * show what the level asks the player to read before he commits — the far bank of a wide pit, a switch and its
 * gate — and on a 16:10 or narrower window the boss's 40 px reserve stops the view short of it. The boss's
 * `keepRight` keeps its own 40 px.
 */
export const CAMERA_LOOK_MARGIN_X = 16

/**
 * A place from which the player must see further to the right than the plain view shows: a jump whose landing would
 * otherwise lie outside the picture. From `fromCol` on, the view is held over until the left edge of `showCol` is in it.
 * A look may also name `showRow`, a row above the plain view that must be in the picture too (5-2 step 3: the gull
 * hovering over the pit): the view top eases up to that row while Pip is in the look's range. A look that names a row
 * below the rest line must opt in with `showRowDown` (4b's deck: the Chaser below is in view); every other look only
 * ever lifts the view.
 */
export interface CameraLook {
  readonly fromCol: number
  readonly showCol: number
  /** A row whose top must be in the picture from the look's range on; absent leaves the view's height alone. */
  readonly showRow?: number
  /** True when `showRow` lies below the rest line and the view shifts down to it; absent keeps the look lift-only. */
  readonly showRowDown?: boolean
  /** True for a look at a height alone: `showCol` only ends its range, and the view is not held over to it. */
  readonly rowOnly?: boolean
  /** The look holds only while Pip's top is at or below this row: for a level whose way comes back overhead. */
  readonly belowRow?: number
  /**
   * The view goes on down to `showRow` while Pip is in the air too, and a jump lifts it only to keep him
   * `CAMERA_KEEP_MARGIN_Y` under its top: for a drop whose landing he must see before he falls into it.
   */
  readonly inAir?: boolean
  /**
   * How near Pip may come to the bottom edge while this look is in range, px: lets the view lift higher for a `showRow`
   * that needs more room than `CAMERA_MARGIN_Y` leaves. Absent keeps `CAMERA_MARGIN_Y`.
   */
  readonly bottomMargin?: number
  /**
   * Holds the view's left edge at the look's margin on Pip (`keepRightMargin`) while the look is in range,
   * even while the shift gives way slower than today's place moves on (a jump from a standstill: the
   * lead-ahead grows at ~4.8 px a frame while the shift can only give back 4). Off by default: the shipped
   * levels' camera is locked to master's frame for frame, so a look opts in where the gap is judged on Pip
   * staying in the picture (5-4 step 1).
   */
  readonly holdMargin?: boolean
}

/** The look in range of Pip at (`playerX`, `playerY`); without a height, a look's `belowRow` is not asked. */
function lookAt(looks: readonly CameraLook[] | undefined, playerX: number, playerY?: number): CameraLook | undefined {
  return looks?.find(
    (l) =>
      playerX >= l.fromCol * TILE &&
      playerX < l.showCol * TILE &&
      (l.belowRow === undefined || playerY === undefined || playerY >= l.belowRow * TILE),
  )
}

/** The `keepRight` a level's looks ask for with Pip at `playerX`, or undefined where none does. */
export function lookRight(looks: readonly CameraLook[] | undefined, playerX: number, playerY?: number): number | undefined {
  const look = lookAt(looks, playerX, playerY)
  return look === undefined || look.rowOnly === true ? undefined : look.showCol * TILE
}

/** The bottom margin a look in range asks for with Pip at (`playerX`, `playerY`), or undefined where none does. */
export function lookBottomMargin(looks: readonly CameraLook[] | undefined, playerX: number, playerY?: number): number | undefined {
  return lookAt(looks, playerX, playerY)?.bottomMargin
}

/** True when the look in range asks the view to hold its left edge at the margin on Pip (`looks[].holdMargin`). */
export function lookHoldMargin(looks: readonly CameraLook[] | undefined, playerX: number, playerY?: number): boolean {
  return lookAt(looks, playerX, playerY)?.holdMargin === true
}

/** The `keepTop` a level's looks ask for with Pip at `playerX` (the look's `showRow`), or undefined where none does. */
export function lookTop(looks: readonly CameraLook[] | undefined, playerX: number, playerY?: number): number | undefined {
  const look = lookAt(looks, playerX, playerY)
  return look?.showRow === undefined ? undefined : look.showRow * TILE
}

/** True when the look in range opts in to shifting the view down to its `showRow` (`showRowDown`). */
export function lookTopDown(looks: readonly CameraLook[] | undefined, playerX: number, playerY?: number): boolean {
  const look = lookAt(looks, playerX, playerY)
  return look?.showRow !== undefined && look.showRowDown === true
}

/** True when the look in range also holds the view on its `showRow` while Pip is in the air (`inAir`). */
export function lookInAir(looks: readonly CameraLook[] | undefined, playerX: number, playerY?: number): boolean {
  const look = lookAt(looks, playerX, playerY)
  return look?.showRow !== undefined && look.inAir === true
}

/** The share of the way over to `keepRight`, and back, that the view covers per 60 Hz frame. */
export const CAMERA_EASE_X = 0.09
/** And never faster than this many px per frame: a little over a sprint. */
export const CAMERA_GLIDE_X = 4

/**
 * Where Pip's feet rest on screen while he stands, measured down from the view's top: nine of the
 * view's fourteen tiles. The margin alone only scrolls when he is three tiles from an edge, so on a
 * climb he rode the top of the screen with three tiles of sky above him and the next ledge out of
 * view (operator, 2026-12-04: "the character is very close to the top ... and the frame move late
 * more up"). Standing on ground, the view now settles until nine tiles show above his feet — an
 * eight-tile wall's top included — and five below.
 */
export const CAMERA_REST_LINE_Y = 144

/**
 * The share of the remaining distance to the rest line the view covers per 60 Hz frame. A tenth
 * closes a four-tile step in about half a second: quick enough to show the next ledge before the
 * next jump, slow enough to read as the view settling rather than snapping.
 */
export const CAMERA_EASE_Y = 0.1

/**
 * How far the camera leans into the direction of travel at a full sprint, in pixels. The operator
 * chose 64 by playing on 2026-11-21: the dead zone takes 16 of it, so the view reaches 48 px ahead of
 * its centre at a sprint — 12% of the 398 px view, well short of the 30%-of-screen version he
 * rejected, and visibly more than the 16 px that made "even 32" feel like nothing.
 * `?lead=<px>` dials it on a running build, and the debug overlay's LEAD row shows the live value.
 */
export const CAMERA_LEAD_X = 64

/**
 * The speed at which the lead reaches its full `CAMERA_LEAD_X`, in px/f. It is a walking pace, so
 * every deliberate movement — walk, run or sprint — gets the same look-ahead and only the first few
 * frames from rest ramp it in. The earlier scaling used `SPRINT_MAX`, which made the lead shrink
 * with speed: a jump made on a slow descent or a sawtooth carried the landing outside the view the
 * player actually had, and the toolkit's blind-jump check flagged a jump the game showed. The lead
 * is now speed-independent across the running range.
 */
export const CAMERA_LEAD_RAMP = WALK_MAX

/**
 * The share of the look-ahead that fades per 60 Hz frame when Pip loses his speed at once: the pace
 * the lead itself ramps up from rest (the simulation's `ACCEL` over `CAMERA_LEAD_RAMP`). A wall, a
 * shut gate or a stopped Echo zeroes Pip's speed in one step; the lead then fades at this pace
 * instead of snapping, so the picture glides to its resting place — about 5 px a frame at the default
 * lead, inside the ~6 px a frame a normal run moves it — rather than jumping about 31 px.
 */
export const CAMERA_LEAD_FALL = ACCEL / CAMERA_LEAD_RAMP

function clamp(value: number, low: number, high: number): number {
  return Math.max(low, Math.min(value, high))
}

export class Camera {
  private viewW = VIEW_H
  /** The look-ahead at a full sprint, in pixels — `CAMERA_LEAD_X` unless a URL dialled it. */
  private readonly leadPx: number
  /** Left edge of the view, in world pixels. */
  x = 0
  /** Top edge of the view, in world pixels. */
  y = 0
  /** How far `x` is held over to the right of where Pip alone would have it. */
  private over = 0
  /** Today's horizontal place, before the glide lag: where `x` would be without a sudden stop to ease. */
  private place = 0
  /** How far the picture still trails `place` after Pip lost his speed at once, in pixels. */
  private lag = 0
  /**
   * True after a cut (warp, room restart, respawn, run start) until the next update has placed the
   * camera on the far side: a stop reported before then belongs to the cut's own jump, not a glide.
   */
  private anchorPending = false
  /** How far the view top is lifted above where Pip alone would have it (`looks[].showRow`). */
  private topLift = 0
  /** How near Pip may come to the view's top: `CAMERA_MARGIN_Y`, and less in a look that holds in the air. */
  private topMargin = CAMERA_MARGIN_Y
  /** The bottom edge margin in force now, eased towards the look's own (`looks[].bottomMargin`) or `CAMERA_MARGIN_Y`. */
  private bottomMargin = CAMERA_MARGIN_Y
  /** True until the first grounded update after a reset, which frames Pip on the rest line at once. */
  private unsettled = true

  constructor(leadPx: number = CAMERA_LEAD_X) {
    this.leadPx = leadPx
  }

  /** Current logical view width in pixels. */
  get width(): number {
    return this.viewW
  }

  setViewWidth(viewW: number): void {
    this.viewW = viewW
  }

  /** Reset to the level origin — used when a run restarts. */
  reset(): void {
    this.x = 0
    this.y = 0
    this.over = 0
    this.place = 0
    this.lag = 0
    this.anchorPending = true
    this.topLift = 0
    this.topMargin = CAMERA_MARGIN_Y
    this.bottomMargin = CAMERA_MARGIN_Y
    this.unsettled = true
  }

  /** Let go of the shift over to the right at once — a respawn starts from Pip's plain framing. */
  resetShift(): void {
    this.x = this.place
    this.over = 0
    this.lag = 0
    this.anchorPending = true
  }

  /**
   * Drop any glide at once — a warp or a room restart cuts the view to today's place; the warp's own
   * animation still plays on top of it. `resetShift` clears the shift over to the right as well.
   */
  resetLag(): void {
    this.lag = 0
    this.anchorPending = true
  }

  /**
   * A new run, of this level or another: whatever a look did to the view belongs to the place it was asked for.
   * The view's height itself is left where it is and glides on from there.
   */
  startRun(): void {
    this.resetShift()
    this.topLift = 0
    this.topMargin = CAMERA_MARGIN_Y
    this.bottomMargin = CAMERA_MARGIN_Y
  }

  /**
   * Follow Pip: a horizontal deadzone around the view centre, plus a vertical edge margin. Both axes
   * are clamped to the level so the view never shows past its edge.
   *
   * The horizontal focus is shifted by the look-ahead, which reaches `leadPx` at a walking speed and
   * stays there for every faster speed, so the framing does not depend on how fast Pip is moving.
   * `vx` defaults to 0 — no lean — which is what a still frame (a preview, a spawn URL) wants. The
   * autopilot passes Pip's real `vx`, so the blind-jump check measures the view the game draws.
   *
   * Vertically the view settles on a rest line while Pip stands (`settles`, which `view-rest.ts` answers), and holds
   * still while he is in the air or rides a moving Echo unless he nears an edge — so a jump does not bob the screen, and a landing on a
   * higher ledge brings the next one into view. `settles` defaults to false, which leaves a still
   * frame on the edge margin alone. `dt` is the time since the last update in 60 Hz frames: the
   * renderer draws faster than the simulation steps, and the ease must cover the same ground per
   * second on a 120 Hz display as on a 60 Hz one.
   *
   * `keepY` is a line that is to stay in the picture however high he jumps: the deck of the ferry he is about
   * to land on. The view then follows him up only until the line lies at its bottom edge, and past that only
   * to keep him `CAMERA_KEEP_MARGIN_Y` under its top. Absent, nothing changes.
   *
   * `keepRight` is an x that is to be in the picture to his right: the end of the boss's face while Pip waits on
   * his deck, or the far side of a wide pit (`lookRight`). The view glides over as far as it must, never so far that Pip comes nearer than
   * `keepRightMargin` to its left edge (`CAMERA_KEEP_MARGIN_X` unless a level's look asks for
   * `CAMERA_LOOK_MARGIN_X`), and glides back once it is gone. Absent, nothing changes.
   *
   * `keepTopInAir` lets the view go down to `keepTop` while he is in the air as well (`looks[].inAir`).
   *
   * `stop` is the fixed step's own stop event (`SimState.cameraStop`): true when Pip lost his speed
   * at once faster than the grip under him could brake it. The jump today's place would make becomes
   * `lag`, bounded by the look-ahead and faded at the pace the lead ramps up from rest; a rising speed,
   * a turn, a launch or a warp (which clears the lag explicitly) adds none, and while lag remains the
   * view moves with today's place at once.
   *
   * `holdMargin` (a look's `holdMargin`) holds the view's left edge at `keepRightMargin` on Pip: the shift
   * over to the look may not run off with Pip at the left edge while it gives way slower than today's
   * place moves on (a jump from a standstill: the lead-ahead grows at ~4.8 px a frame while the shift
   * can only give back 4).
   */
  update(
    playerX: number,
    playerY: number,
    playerH: number,
    worldW: number,
    worldH: number,
    vx = 0,
    settles = false,
    dt = 1,
    keepY?: number,
    keepRight?: number,
    keepTop?: number,
    keepRightMargin: number = CAMERA_KEEP_MARGIN_X,
    keepTopDown = false,
    keepTopInAir = false,
    bottomMargin: number = CAMERA_MARGIN_Y,
    stop = false,
    holdMargin = false,
  ): void {
    const target = this.leadPx * clamp(vx / CAMERA_LEAD_RAMP, -1, 1)
    const focus = playerX + PLAYER_W / 2 + target
    const viewCentre = this.place + this.viewW / 2
    const maxX = Math.max(0, worldW - this.viewW)

    let wantX = this.place
    if (focus > viewCentre + CAMERA_DEADZONE_X) wantX = focus - CAMERA_DEADZONE_X - this.viewW / 2
    else if (focus < viewCentre - CAMERA_DEADZONE_X) wantX = focus + CAMERA_DEADZONE_X - this.viewW / 2
    const place = clamp(wantX, 0, maxX)

    // The view follows today's place exactly — starting, braking, turning, a launch, a change of direction —
    // except for the stop the fixed step reports (`stop`): a wall, a shut gate or a dead stop on an Echo,
    // where the jump today's place would make becomes `lag`, bounded by the look-ahead (the one jump it
    // eases) and faded at the pace the lead ramps up from rest (about 5 px a frame at the default lead,
    // inside the ~6 px a frame a normal run moves the picture). While lag remains the view moves with
    // today's place at once and never stands further from it than the rest of the glide; the level's
    // limits and the look's margins are applied to the final view, lag and shift together.
    if (stop && !this.anchorPending) this.lag = clamp(this.lag + (place - this.place), -this.leadPx, this.leadPx)
    this.anchorPending = false
    const fall = this.leadPx * CAMERA_LEAD_FALL * Math.max(dt, 0)
    if (Math.abs(this.lag) <= fall + 1e-9) this.lag = 0
    else this.lag -= Math.sign(this.lag) * fall
    this.place = place
    if (keepRight !== undefined || this.over !== 0) {
      const most = maxX - place
      const over = keepRight === undefined ? 0 : clamp(Math.min(keepRight - this.viewW, playerX - keepRightMargin) - place, 0, most)
      const gap = over - this.over
      const share = gap * (1 - Math.pow(1 - CAMERA_EASE_X, Math.max(dt, 0)))
      const glide = CAMERA_GLIDE_X * Math.max(dt, 0)
      this.over = Math.abs(gap) < 0.25 ? over : Math.min(most, this.over + clamp(share, -glide, glide))
    }
    // The lag and the shift over to the right are combined before the level's limits apply to the final
    // view. A look's own limits hold too, measured from today's place (the base without the lag): the
    // lag may not push Pip nearer the left edge than `keepRightMargin` nor take the look's right edge
    // out of the picture beyond where today's view already has it. A look that asks for `holdMargin`
    // also caps the view at `playerX - keepRightMargin`, so the shift never runs off with Pip at the
    // left edge while it gives way slower than today's place moves on (a jump from a standstill).
    const baseX = place + this.over
    let outX = clamp(baseX - this.lag, 0, maxX)
    if (keepRight !== undefined) {
      if (holdMargin) {
        const highX = Math.min(maxX, Math.max(place, playerX - keepRightMargin))
        const lowX = Math.min(highX, Math.max(0, Math.min(baseX, keepRight - this.viewW)))
        outX = clamp(outX, lowX, highX)
      } else {
        const lowX = Math.max(0, Math.min(baseX, keepRight - this.viewW))
        const highX = Math.min(maxX, Math.max(baseX, playerX - keepRightMargin))
        outX = clamp(outX, lowX, highX)
      }
    }
    this.x = outX

    const top = playerY
    const bottom = playerY + playerH
    const rest = bottom - CAMERA_REST_LINE_Y
    // A look may also move the view to a row (`keepTop`): the top eases up until that row is in the picture, and
    // eases back once the look is gone. A row below the rest line moves the view down only for a look that opts in
    // (`keepTopDown`, 4b's deck, where the Chaser below must be seen looking up); every other look is lift-only.
    const lift = keepTop !== undefined && (keepTopDown || rest > keepTop) ? rest - keepTop : 0
    const liftGap = lift - this.topLift
    this.topLift = Math.abs(liftGap) < 0.5 ? lift : this.topLift + liftGap * (1 - Math.pow(1 - CAMERA_EASE_Y, Math.max(dt, 0)))
    let wantY = this.y
    if (settles) {
      // The lift belongs to the line the view settles on, so it is applied once to the rest line and
      // never subtracted again from a `wantY` that already carries last frame's lift.
      const target = rest - this.topLift
      const gap = target - wantY
      if (this.unsettled || Math.abs(gap) < 0.5) wantY = target
      else wantY += gap * (1 - Math.pow(1 - CAMERA_EASE_Y, Math.max(dt, 0)))
      this.unsettled = false
    } else if (keepTopInAir && keepTop !== undefined && wantY < keepTop) {
      wantY += (keepTop - wantY) * (1 - Math.pow(1 - CAMERA_EASE_Y, Math.max(dt, 0)))
    }
    // The bottom margin eases like the lift: a look that asks for its own comes in and goes out smoothly.
    const marginGap = bottomMargin - this.bottomMargin
    this.bottomMargin = Math.abs(marginGap) < 0.25 ? bottomMargin : this.bottomMargin + marginGap * (1 - Math.pow(1 - CAMERA_EASE_Y, Math.max(dt, 0)))
    // The edge margin holds on every frame, standing or not: the ease can never leave Pip nearer an
    // edge than the margin, and in the air it is the only thing that moves the view, unless a look holds there too.
    // Leaving such a look in mid-jump gives him the full margin back by the ease, never in one step.
    if (keepTopInAir) this.topMargin = CAMERA_KEEP_MARGIN_Y
    else this.topMargin += (CAMERA_MARGIN_Y - this.topMargin) * (1 - Math.pow(1 - CAMERA_EASE_Y, Math.max(dt, 0)))
    if (bottom > wantY + VIEW_H - this.bottomMargin) wantY = bottom - (VIEW_H - this.bottomMargin)
    else if (top < wantY + this.topMargin) wantY = top - this.topMargin
    if (keepY !== undefined && wantY < keepY - VIEW_H) wantY = Math.min(keepY - VIEW_H, Math.max(wantY, top - CAMERA_KEEP_MARGIN_Y))
    this.y = clamp(wantY, 0, Math.max(0, worldH - VIEW_H))
    // The lift follows the view through the air, so the landing settles on from where the view is.
    if (keepTopInAir && !settles) this.topLift = rest - this.y
  }
}
