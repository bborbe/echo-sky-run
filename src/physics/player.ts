import { groundUnder, moveBox, type Box } from './collision.ts'
import {
  ACCEL,
  CLIMB_SPEED,
  CORNER_CORRECTION_PX,
  COYOTE_F,
  EPS,
  FRICTION,
  GRAVITY_FALL,
  GRAVITY_HELD,
  JUMP_BUFFER_F,
  JUMP_OFF_VX,
  JUMP_V,
  JUMP_V_SPRINT,
  MAX_FALL,
  METER_GAIN,
  METER_MAX,
  PLATFORM_FRICTION,
  PLAYER_H,
  PLAYER_W,
  RUN_MAX,
  SPRINT_MAX,
  TILE,
} from './constants.ts'
import { isRigging, tileAt, type TileMap } from './tilemap.ts'

export interface PlayerInput {
  readonly left: boolean
  readonly right: boolean
  /** Jump held this frame — the variable jump reads the hold, not the press. */
  readonly jump: boolean
  /** Jump went down this frame only. */
  readonly jumpPressed: boolean
  readonly sprint: boolean
  /**
   * Up held: grabs rigging the box touches, and climbs it. Absent means false, so every recording
   * and replay that predates climbing plays back exactly as before.
   */
  readonly up?: boolean
  /** Down held: climbs down rigging; with a jump press it drops off instead of jumping. */
  readonly down?: boolean
}

export interface PlayerState {
  x: number
  y: number
  vx: number
  vy: number
  /** Hitbox height, which depends on the power tier: 14 small, 26 super. */
  h: number
  /** P-meter, 0..METER_MAX. Full unlocks the sprint speed. */
  meter: number
  grounded: boolean
  /** Frames of jump grace left after leaving the ground. */
  coyote: number
  /** Frames a jump press stays remembered while airborne. */
  jumpBuffer: number
  /** Set the frame the head met a ceiling — the caller uses it to trigger a ? block. */
  hitCeiling: boolean
  /** True when the ground under Pip is a ghost Echo rather than the level's tiles. */
  onPlatform: boolean
  /** True while holding on to rigging: no gravity, climbing instead of walking. */
  climb: boolean
  /**
   * Latched when Pip leaves rigging (jump off, drop, past the bottom, hurt): no grab again until his
   * box is clear of the net or he is back on the ground, so a jump off never re-grabs mid-air.
   */
  climbLock: boolean
  /**
   * True from letting go of rigging without a jump — a step off, a drop, the last rung, a hit — until he
   * stands, holds a net again or presses jump. The keys he held belonged to the climb: a jump key among
   * them, as ArrowUp is, does not jump again where he lands.
   */
  letGo: boolean
}

/**
 * A player box. `h` defaults to PLAYER_H so the physics tests keep a fixed box; the game passes the
 * current tier's height instead.
 */
export function createPlayer(x: number, y: number, h: number = PLAYER_H): PlayerState {
  return {
    x,
    y,
    vx: 0,
    vy: 0,
    h,
    meter: 0,
    grounded: false,
    coyote: 0,
    jumpBuffer: 0,
    hitCeiling: false,
    onPlatform: false,
    climb: false,
    climbLock: false,
    letGo: false,
  }
}

export const NO_INPUT: PlayerInput = {
  left: false,
  right: false,
  jump: false,
  jumpPressed: false,
  sprint: false,
}

/** One shared box for the player's own move and ground probe, so the 60 Hz step allocates nothing. */
const PLAYER_BOX = { x: 0, y: 0, w: PLAYER_W, h: PLAYER_H }

interface CornerFix {
  readonly x: number
  readonly y: number
  readonly hitLeft: boolean
  readonly hitRight: boolean
}

/**
 * Slip a rising Pip past a ceiling corner: try a sideways nudge of 1..CORNER_CORRECTION_PX in each
 * direction and take the first that lets the head rise. Null when nothing within the budget frees
 * it, so a real head bump stays a bump. The nudge is bounded by the platformer guide's 4 px, which
 * is why this cannot tunnel through a gap the level meant to be solid.
 */
function ceilingCornerFix(
  startX: number,
  startY: number,
  vx: number,
  vy: number,
  h: number,
  map: TileMap,
  platforms: readonly Box[],
  solids: readonly Box[],
): CornerFix | null {
  const probe = { x: startX, y: startY, w: PLAYER_W, h }
  for (let k = 1; k <= CORNER_CORRECTION_PX; k++) {
    for (const dx of [k, -k]) {
      const moved = moveBox(probe, vx + dx, vy, map, platforms, solids)
      // `moved` is reused, so copy the fields out before the next probe overwrites them.
      if (!moved.hitTop) return { x: moved.x, y: moved.y, hitLeft: moved.hitLeft, hitRight: moved.hitRight }
    }
  }
  return null
}

// ---------------------------------------------------------------------------------------------------
// Rigging: the rope-net tile. A net is every `R` cell the player's box touches; holding up grabs it,
// up/down climb it, left/right slide across it while it is wide enough, jump leaves it, and down plus
// jump drops straight off. Every helper is allocation-free for the fixed-step budget.
// ---------------------------------------------------------------------------------------------------

/** Scratch extent of the net at the player's current height: left edge and right edge in px. */
const EXTENT = { minX: 0, maxX: 0 }
/** Scratch vertical span of the net at the player's column: top edge and bottom edge in px. */
const SPAN = { topY: 0, bottomY: 0 }

function rowHasRigging(map: TileMap, c0: number, c1: number, row: number): boolean {
  for (let c = c0; c <= c1; c++) if (isRigging(tileAt(map, c, row))) return true
  return false
}

function colHasRigging(map: TileMap, col: number, r0: number, r1: number): boolean {
  for (let r = r0; r <= r1; r++) if (isRigging(tileAt(map, col, r))) return true
  return false
}

/**
 * True when the box overlaps a rigging cell. Strict on the bottom edge: standing on a deck whose top
 * is level with a net's top is NOT touching the net below his feet, so walking on the deck never
 * re-grabs. That is the only test a fresh grab uses.
 */
function touchesRigging(x: number, y: number, h: number, map: TileMap): boolean {
  const c0 = Math.floor(x / TILE)
  const c1 = Math.floor((x + PLAYER_W - EPS) / TILE)
  const r0 = Math.floor(y / TILE)
  const r1 = Math.floor((y + h - EPS) / TILE)
  for (let r = r0; r <= r1; r++) if (rowHasRigging(map, c0, c1, r)) return true
  return false
}

/**
 * True while Pip is still supported by the net he holds: an overlap, or his feet exactly level with
 * the top edge of a net cell in his column — the top-rung hold, where his box sits above the net.
 */
function holdsRigging(x: number, y: number, h: number, map: TileMap): boolean {
  if (touchesRigging(x, y, h, map)) return true
  const feet = y + h
  const row = Math.floor(feet / TILE)
  if (Math.abs(feet - row * TILE) > EPS) return false
  return rowHasRigging(map, Math.floor(x / TILE), Math.floor((x + PLAYER_W - EPS) / TILE), row)
}

/** Fill EXTENT with the horizontal extent of the net at the player's height. False when none is there. */
function riggingExtent(x: number, y: number, h: number, map: TileMap): boolean {
  const r0 = Math.floor(y / TILE)
  const r1 = Math.floor((y + h) / TILE)
  const c0 = Math.floor(x / TILE)
  const c1 = Math.floor((x + PLAYER_W - EPS) / TILE)
  let lo = -1
  let hi = -1
  for (let c = c0; c <= c1; c++) {
    if (!colHasRigging(map, c, r0, r1)) continue
    if (lo < 0) lo = c
    hi = c
  }
  if (lo < 0) return false
  while (colHasRigging(map, lo - 1, r0, r1)) lo--
  while (colHasRigging(map, hi + 1, r0, r1)) hi++
  EXTENT.minX = lo * TILE
  EXTENT.maxX = (hi + 1) * TILE
  return true
}

/** Fill SPAN with the vertical extent of the net at the player's column. False when none is there. */
function riggingSpan(x: number, y: number, h: number, map: TileMap): boolean {
  const c0 = Math.floor(x / TILE)
  const c1 = Math.floor((x + PLAYER_W - EPS) / TILE)
  const rLow = Math.floor(y / TILE)
  const rHigh = Math.floor((y + h) / TILE)
  let anchor = -1
  for (let r = rHigh; r >= rLow; r--) {
    if (rowHasRigging(map, c0, c1, r)) {
      anchor = r
      break
    }
  }
  if (anchor < 0) return false
  let top = anchor
  let bottom = anchor
  while (rowHasRigging(map, c0, c1, top - 1)) top--
  while (rowHasRigging(map, c0, c1, bottom + 1)) bottom++
  SPAN.topY = top * TILE
  SPAN.bottomY = (bottom + 1) * TILE
  return true
}

/**
 * True while he holds on to a net's last rung: his feet are at its top and up climbs no further. There a
 * press of a key that is both up and jump can only mean the jump (`readLevelInput`).
 */
export function atRiggingTop(s: PlayerState, map: TileMap): boolean {
  return s.climb && riggingSpan(s.x, s.y, s.h, map) && s.y + s.h <= SPAN.topY + EPS
}

/**
 * The rigging state machine for one fixed step.
 *
 * Returns 0 when Pip is not on rigging and the normal step should run as always; 1 when the frame was
 * spent climbing; 2 when Pip just left the net this frame (jump off, drop, past the bottom, step off
 * onto ground) and the normal step should continue — without arming the jump buffer, which would
 * otherwise make a buffered press bounce him off the ground he lands on.
 */
function stepRigging(
  s: PlayerState,
  input: PlayerInput,
  map: TileMap,
  platforms: readonly Box[],
  solids: readonly Box[],
): 0 | 1 | 2 {
  const up = input.up === true
  const down = input.down === true
  const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0)

  let justGrabbed = false
  if (!s.climb) {
    if (s.climbLock && (s.grounded || !touchesRigging(s.x, s.y, s.h, map))) s.climbLock = false
    if (!up || s.climbLock || !touchesRigging(s.x, s.y, s.h, map)) return 0
    // Deliberate grab: up held in front of the net. The press that grabbed is spent — a jump key
    // shared with up (ArrowUp) must not also fire a jump off on the same frame.
    justGrabbed = true
    s.climb = true
    s.letGo = false
    s.vx = 0
    s.vy = 0
    s.grounded = false
    s.onPlatform = false
    s.coyote = 0
  }

  // Jump off in the held direction; down plus jump drops straight off with no jump.
  if (input.jumpPressed && !justGrabbed) {
    s.climb = false
    s.climbLock = true
    s.grounded = false
    s.onPlatform = false
    s.coyote = 0
    if (down) {
      s.letGo = true
      s.vx = 0
      s.vy = 0
      return 2
    }
    const sprinting = input.sprint && s.meter >= METER_MAX
    s.vy = -(sprinting ? JUMP_V_SPRINT : JUMP_V)
    s.vx = dir * JUMP_OFF_VX
    return 2
  }

  // --- sideways: slide within the net's width, or step off its edge onto ground at feet level
  if (riggingExtent(s.x, s.y, s.h, map)) {
    const lo = EXTENT.minX
    const hi = EXTENT.maxX - PLAYER_W
    // Ease onto the net at climb speed instead of snapping: grabbing at a net's edge pulls Pip in
    // by at most CLIMB_SPEED a frame, through the collision step so a solid still stops him. The
    // sideways input is skipped on an easing frame — with left/right held, its clamp to the net's
    // edge would otherwise jump him the rest of the way in one frame.
    let easing = false
    if (s.x < lo || s.x > hi) {
      const target = s.x < lo ? lo : hi
      const step = Math.max(-CLIMB_SPEED, Math.min(CLIMB_SPEED, target - s.x))
      PLAYER_BOX.x = s.x
      PLAYER_BOX.y = s.y
      PLAYER_BOX.h = s.h
      const eased = moveBox(PLAYER_BOX, step, 0, map, platforms, solids)
      s.x = eased.x
      easing = true
    }
    if (dir !== 0 && !easing) {
      const want = s.x + dir * CLIMB_SPEED
      const inside = want < lo ? lo : want > hi ? hi : want
      PLAYER_BOX.x = s.x
      PLAYER_BOX.y = s.y
      PLAYER_BOX.h = s.h
      if (inside !== s.x) {
        const moved = moveBox(PLAYER_BOX, inside - s.x, 0, map, platforms, solids)
        s.x = moved.x
      } else {
        const moved = moveBox(PLAYER_BOX, dir * CLIMB_SPEED, 0, map, platforms, solids)
        if (!moved.hitLeft && !moved.hitRight) {
          PLAYER_BOX.x = moved.x
          if (groundUnder(PLAYER_BOX, map, platforms, solids) !== 'none') {
            s.x = moved.x
            s.climb = false
            s.climbLock = false
            s.letGo = true
            return 2
          }
        }
      }
    }
  }

  // --- up and down, clamped to the net's span
  const dy = up && !down ? -CLIMB_SPEED : down && !up ? CLIMB_SPEED : 0
  if (dy !== 0 && riggingSpan(s.x, s.y, s.h, map)) {
    if (dy > 0 && s.y + s.h + dy > SPAN.bottomY) {
      // Climbed past the bottom (or the feet were already below a low grab's last rung): let go and
      // fall from where he is — never move him, and only ever let go downwards.
      s.climb = false
      s.climbLock = true
      s.letGo = true
      s.vx = 0
      s.vy = 0
      return 2
    }
    let ny = s.y + dy
    if (dy < 0 && ny + s.h < SPAN.topY) ny = SPAN.topY - s.h
    if (ny !== s.y) {
      PLAYER_BOX.x = s.x
      PLAYER_BOX.y = s.y
      PLAYER_BOX.h = s.h
      const moved = moveBox(PLAYER_BOX, 0, ny - s.y, map, platforms, solids)
      s.y = moved.y
      if (moved.hitBottom) {
        // A one-way top or Echo inside the column caught his feet: stand on it.
        s.climb = false
        s.climbLock = false
        s.letGo = true
        return 2
      }
    }
  }

  // No net under the box any more (a solid blocked the move, or the span ended): let go.
  if (!holdsRigging(s.x, s.y, s.h, map)) {
    s.climb = false
    s.climbLock = true
    s.letGo = true
    return 2
  }
  s.vx = 0
  s.vy = 0
  s.grounded = false
  s.onPlatform = false
  return 1
}

/**
 * True when the jump condition holds this step: a press this frame, or one still held in the jump
 * buffer, while he stands on the ground or is inside the coyote window (and never while he is already
 * climbing, `s.climb`). It reads the state before the step, so it does not see the net: with up and
 * jump pressed together in front of rigging he grabs the net and does not jump, though this says
 * true. `stepPlayer` uses it for the jump itself after its own rigging step, and the force pass asks
 * it before the step, so the two agree on the frame he really jumps (a press remembered in the buffer
 * fires a frame or more after the key went down).
 */
export function jumpsThisFrame(s: PlayerState, input: PlayerInput): boolean {
  if (s.climb) return false
  if (s.jumpBuffer <= 0 && !input.jumpPressed) return false
  return s.grounded || s.coyote > 0
}

/**
 * Advance the player one fixed step. Mutates and returns `state`; the simulation is a plain fold over
 * this function, which is what makes it deterministic for identical input sequences.
 *
 * `fallCap` bounds the downward speed before the move — the default MAX_FALL leaves ordinary play
 * unchanged, and Nimbus's glide passes 1 px/f so the cap applies to the frame it is set, not the one
 * after.
 *
 * `solids` are boxes that block from every side — the level's closed Echo doors.
 *
 * `thrownRising` is World 5's pendulum throw: while he is rising from a blow left and right steer or
 * brake at once, with neither pressed he coasts on the arc the blow gave him (no friction), a jump
 * press does nothing, and the rise always uses the held-jump gravity — the blow's full height does
 * not depend on holding Jump.
 */
export function stepPlayer(
  s: PlayerState,
  input: PlayerInput,
  map: TileMap,
  platforms: readonly Box[] = [],
  fallCap: number = MAX_FALL,
  solids: readonly Box[] = [],
  thrownRising = false,
): PlayerState {
  // Rigging first: it owns the frame while Pip holds on, and a release hands the frame to the normal
  // step below. A jump off or drop must not arm the jump buffer — the press was spent leaving.
  const rig = thrownRising ? 0 : stepRigging(s, input, map, platforms, solids)
  if (rig === 1) {
    s.jumpBuffer = 0
    s.hitCeiling = false
    return s
  }
  if (!thrownRising && rig === 0 && input.jumpPressed) {
    s.jumpBuffer = JUMP_BUFFER_F
    s.letGo = false
  }

  // Read before the move: a fresh landing is the transition from airborne to grounded, and the
  // Echo's two landing rules below hang on it.
  const wasGrounded = s.grounded

  // --- horizontal: accelerate toward the cap, or friction down to a stop
  const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0)
  const sprinting = input.sprint && s.meter >= METER_MAX
  const maxSpeed = sprinting ? SPRINT_MAX : RUN_MAX

  // An Echo grips harder than the level's tiles, so a landing at speed stops on the platform instead
  // of sliding off the end of it.
  const friction = s.onPlatform ? PLATFORM_FRICTION : FRICTION

  if (thrownRising) {
    // Rising from a pendulum's throw: left and right steer or brake at once; with neither pressed he
    // coasts on the arc the blow gave him — no friction, so a neutral launch keeps its designed flight.
    if (dir !== 0) {
      s.vx += dir * ACCEL
      if (Math.abs(s.vx) > maxSpeed) s.vx = Math.sign(s.vx) * maxSpeed
    }
  } else if (dir !== 0) {
    s.vx += dir * ACCEL
    if (Math.abs(s.vx) > maxSpeed) s.vx = Math.sign(s.vx) * maxSpeed
  } else if (Math.abs(s.vx) <= friction) {
    s.vx = 0
  } else {
    s.vx -= Math.sign(s.vx) * friction
  }

  // --- the P-meter fills only while running at max speed
  if (!thrownRising && Math.abs(s.vx) >= RUN_MAX) {
    s.meter = Math.min(METER_MAX, s.meter + METER_GAIN)
  }

  // --- jump: a buffered press fires on the ground or inside the coyote window
  if (!thrownRising && jumpsThisFrame(s, input)) {
    s.vy = -(sprinting ? JUMP_V_SPRINT : JUMP_V)
    s.grounded = false
    s.coyote = 0
    s.jumpBuffer = 0
  }

  // --- gravity: holding jump while rising halves it, which is the whole variable jump; a pendulum's
  // throw always rises on the held gravity, so its full height comes without any key held.
  const gravity = s.vy < 0 && (input.jump || thrownRising) ? GRAVITY_HELD : GRAVITY_FALL
  s.vy = Math.min(s.vy + gravity, MAX_FALL, fallCap)

  // --- move, resolving each axis against the tile grid
  const startX = s.x
  const startY = s.y
  PLAYER_BOX.x = startX
  PLAYER_BOX.y = startY
  PLAYER_BOX.h = s.h
  const moved = moveBox(PLAYER_BOX, s.vx, s.vy, map, platforms, solids)
  let nextX = moved.x
  let nextY = moved.y
  let hitLeft = moved.hitLeft
  let hitRight = moved.hitRight
  let hitTop = moved.hitTop
  const hitBottom = moved.hitBottom

  // --- corner correction: a rising jump that clips a ceiling corner by a few pixels slips past it
  if (hitTop && s.vy < 0) {
    const fix = ceilingCornerFix(startX, startY, s.vx, s.vy, s.h, map, platforms, solids)
    if (fix !== null) {
      nextX = fix.x
      nextY = fix.y
      hitLeft = fix.hitLeft
      hitRight = fix.hitRight
      hitTop = false
    }
  }

  s.x = nextX
  s.y = nextY
  s.hitCeiling = hitTop
  if (hitLeft || hitRight) s.vx = 0
  if (hitTop || hitBottom) s.vy = 0

  // --- ground state and the two timers
  PLAYER_BOX.x = s.x
  PLAYER_BOX.y = s.y
  PLAYER_BOX.h = s.h
  const ground = groundUnder(PLAYER_BOX, map, platforms, solids)
  s.grounded = ground !== 'none'
  s.onPlatform = ground === 'platform'
  if (s.grounded) s.coyote = COYOTE_F
  else if (s.coyote > 0) s.coyote -= 1

  // --- the Echo is a foothold, not a runway
  //
  // The Echo grips harder than the level's tiles (PLATFORM_FRICTION), so a release stops Pip within a
  // few pixels instead of carrying him off the 32 px top — the "I normally slide off the echo" report
  // (play gate 3, row 2). The grip is the whole fix: no positional clamp is needed, and he leaves the
  // Echo by walking or jumping under his own input rather than being pinned at its edge.
  //
  // A landing he does not steer is stopped dead, the way a solid floor's would be — the report's own
  // case, where the speed he arrived with carries him off with no key held.
  //
  // The same landing re-arms the jump buffer while jump is still held: the press that carried him
  // onto the Echo is a single keydown edge, already spent, so without this the only way off is a
  // release-and-press — the second half of the same report. A key he held on a net he let go of carried
  // him nowhere, so it does not count.
  if (ground === 'platform') {
    if (!wasGrounded && dir === 0) s.vx = 0
    if (!wasGrounded && input.jump && !s.letGo) s.jumpBuffer = JUMP_BUFFER_F
  }
  if (s.grounded) s.letGo = false

  if (s.jumpBuffer > 0) s.jumpBuffer -= 1

  return s
}
