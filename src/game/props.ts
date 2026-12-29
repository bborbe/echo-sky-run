// Pistons and windmills, from the game description § 4 and § 5. Both move on the fixed 60 Hz step
// from a fixed per-level phase, so the same frame number always yields the same extension or angle —
// that determinism is what the headless sim test asserts.

import type { Box } from '../physics/collision.ts'

export const PISTON_W = 32
export const PISTON_H = 32
/** A piston extends 48 px at full reach. */
export const PISTON_EXTEND_PX = 48
/** One 2 s cycle: 1 s out, 1 s in. */
export const PISTON_CYCLE_F = 120
export const PISTON_HALF_F = 60
/**
 * The warning window: the last 18 frames of the descent (`t` 102–119), 0.30 s before the rise. A
 * presentation cue only — the stroke is unchanged, so no autopilot baseline or medal time moves.
 */
export const PISTON_WARN_F = 18

/**
 * A windmill's own box is its hub cell — one tile, feet-anchored like every prop — and everything
 * else is measured from that box's centre. The hub and the sails are scenery: nothing on the wheel
 * hurts and nothing but a tread is stood on.
 */
export const WINDMILL_W = 16
export const WINDMILL_H = 16
/**
 * One turn per 5 s, clockwise on screen: the left side rises and the crest moves right, the way Pip
 * travels. Four treads make a boarding chance every 75 frames.
 */
export const WINDMILL_CYCLE_F = 300
/** How far a tread's top centre is from the hub's centre: four tiles, so the wheel is eight across. */
export const WINDMILL_RADIUS = 64
/** The treads a wheel carries, a quarter turn apart. */
export const WINDMILL_TREADS = 4
/** A tread is as wide as an Echo and as thin: a one-way top, stood on and never bumped into. */
export const WINDMILL_TREAD_W = 32
export const WINDMILL_TREAD_H = 4

export type PropKind = 'piston' | 'windmill'

export interface Prop {
  readonly kind: PropKind
  x: number
  y: number
  w: number
  h: number
  /** Fixed per-level phase offset, in frames. */
  readonly phase: number
  /**
   * How far the rod can travel before its head meets solid terrain, in px. Set once at level load
   * (`sim.createSim` reads the map); `undefined` means the full 48 px stroke — a hand-built prop, or a
   * piston under open sky. `pistonExtension` never returns more than this, so the drawn body, the
   * collision box and the autopilot's timing all read the same clipped stroke. Without it a rod
   * pierces a ceiling it should be pinned against (1-4 cols 178/226, measured 118 of 120 frames).
   */
  clearance?: number
  /**
   * What holds the rod this frame, in px of travel: `clearance` narrowed by any Echo platform above
   * the head. The sim rewrites it once per fixed step (`stepPistonStop`), so a rod rising under an
   * Echo stops at the Echo's underside instead of passing through it, and the next step releases it
   * when the Echo expires. `undefined` — a hand-built prop, or before the first step — falls back to
   * `clearance`, so a caller that never steps the sim reads the terrain-only stroke.
   */
  stop?: number
  /**
   * How far out the head may be this frame, in px of travel. It equals `stop` except while the head is on
   * its way there: after a release it climbs to `stop` at the rod's own speed, and under an Echo placed
   * below a head that is already out it sinks to it, so a head never appears somewhere else.
   * This is the one piece of a piston's state the frame number does not give. `undefined` until the
   * first step, which starts it at `stop`.
   */
  reach?: number
  /** The extension the head had on the previous step. Derived every step, so it is not state. */
  was?: number
}

export interface PropField {
  props: Prop[]
}

/** A cell a prop stands in, as `findPistonSpawns` / `findWindmillSpawns` report it. */
export interface PropSpawn {
  readonly x: number
  readonly y: number
  /** The piston's phase offset in frames, from its level tile. Absent means 0 — the whole row in step. */
  readonly phase?: number
}

/**
 * Build the level's props once, at level load, from the cells its tiles place. Never called from the
 * step loop: the prop state is a pure function of the frame, so nothing here changes after load.
 */
export function createPropField(
  pistons: readonly PropSpawn[] = [],
  windmills: readonly PropSpawn[] = [],
): PropField {
  const props: Prop[] = []
  for (const spawn of pistons) props.push(createPiston(spawn.x, spawn.y, spawn.phase))
  for (const spawn of windmills) props.push(createWindmill(spawn.x, spawn.y))
  return { props }
}

export function createPiston(x: number, y: number, phase = 0): Prop {
  return { kind: 'piston', x, y, w: PISTON_W, h: PISTON_H, phase }
}

export function createWindmill(x: number, y: number, phase = 0): Prop {
  return { kind: 'windmill', x, y, w: WINDMILL_W, h: WINDMILL_H, phase }
}

/** The frame's position in the prop's own cycle, always in [0, period). */
function cycle(frame: number, phase: number, period: number): number {
  return (((frame + phase) % period) + period) % period
}

/** How far a head travels in one frame of its stroke, either way. */
export const PISTON_STEP_PX = PISTON_EXTEND_PX / PISTON_HALF_F
/**
 * How fast an Echo draws a head down to it, in px a frame: as fast as Pip falls (`MAX_FALL`), so the head
 * is under the Echo before he can walk off it. At the stroke's own speed he stepped off into the rod and
 * was crushed, which made jamming a raised rod deadlier than it had been.
 */
export const PISTON_DRAW_PX = 4

/** The piston's own cycle position `t`, always in [0, 120), for a caller that needs the clock. */
export function pistonCycleT(p: Prop, frame: number): number {
  return cycle(frame, p.phase, PISTON_CYCLE_F)
}

/**
 * True in the last `PISTON_WARN_F` frames of the descent — the 0.30 s before the rise. A presentation
 * cue (lamp and hiss), never a timing change: the stroke reads the same clock it always did.
 */
export function pistonWarning(p: Prop, frame: number): boolean {
  return pistonCycleT(p, frame) >= PISTON_CYCLE_F - PISTON_WARN_F
}

/**
 * Piston extension in px: 0→48 over the first second, 48→0 over the second, clipped to the prop's
 * reach — the terrain clearance, narrowed this frame by any Echo above the head — so a rod stops at
 * what is above it instead of passing through it.
 */
export function pistonExtension(p: Prop, frame: number): number {
  const t = pistonCycleT(p, frame)
  const raw =
    t <= PISTON_HALF_F
      ? (t / PISTON_HALF_F) * PISTON_EXTEND_PX
      : ((PISTON_CYCLE_F - t) / PISTON_HALF_F) * PISTON_EXTEND_PX
  const stop = p.reach ?? p.stop ?? p.clearance
  return stop === undefined ? raw : Math.min(raw, stop)
}

/**
 * Give the rod this frame's stop and reach. Called once per fixed step, before anything reads the box.
 *
 * An Echo placed in the stroke of a rod that is already out past it draws the head down to its underside
 * at `PISTON_DRAW_PX` and holds it there. When the holder goes, the reach climbs at the stroke's speed.
 * The clock runs on meanwhile, so the head follows it by a fixed distance on the rising half and is back
 * on it where the descending clock comes down to meet it: always within the same stroke, with no second
 * correction and nothing for a respawn to reset.
 */
export function stepPistonStop(
  p: Prop,
  frame: number,
  echoes: readonly { readonly x: number; readonly y: number; readonly w: number; readonly h: number }[],
  eps = 1e-9,
): void {
  const reach = p.reach
  p.was = pistonExtension(p, frame - 1)
  p.stop = pistonStopUnder(p, echoes, eps)
  if (reach === undefined) p.reach = p.stop
  else if (p.stop < p.was - eps) p.reach = Math.max(p.stop, p.was - PISTON_DRAW_PX)
  else p.reach = Math.min(p.stop, reach + PISTON_STEP_PX)
}

/**
 * True on a frame an Echo is drawing a head down to it. On the rising half of the clock such a head sinks
 * although `pistonCrushing` holds, so nothing that asks for a rising rod may count it.
 */
export function pistonDrawn(p: Prop): boolean {
  return p.was !== undefined && p.stop !== undefined && p.was > p.stop + 1e-9
}

/** True on a frame a freed head is still climbing to the clock's extension, whichever half that is. */
export function pistonReleasing(p: Prop, frame: number): boolean {
  if (p.reach === undefined || p.stop === undefined || p.was === undefined) return false
  return p.reach < p.stop && pistonExtension(p, frame) > p.was
}

/** What the head really does on a frame — the symbol the lift's window shows. */
export type PistonMove = 'up' | 'down' | 'held' | 'standing'

/**
 * What the head does on this frame, from its real movement and not the clock alone: an Echo can pull a
 * raised head down under a rising clock (`down`), hold it still (`held`), or let it go to rise again
 * under a falling clock (`up`). `standing` is full reach with nothing moving; at rest (`t` 0) the head
 * waits to rise, so that reads `up`. A caller that never stepped the sim (`was` undefined) reads the
 * clock alone.
 */
export function pistonMove(p: Prop, frame: number): PistonMove {
  const t = pistonCycleT(p, frame)
  const was = p.was
  if (was === undefined) return t < PISTON_HALF_F ? 'up' : t === PISTON_HALF_F ? 'standing' : 'down'
  if (t === 0) return 'up'
  const delta = pistonExtension(p, frame) - was
  if (delta > 1e-9) return 'up'
  if (delta < -1e-9) return 'down'
  return t === PISTON_HALF_F ? 'standing' : 'held'
}

/**
 * The rod's body is solid from full extension through the retraction half (t ∈ [60, 120)), so it
 * blocks from the side only while it is out; it crushes only while extending, so solid and crushing
 * are disjoint. The decision (2026-11-22) widened this from the old "fully extended only" point so a
 * piston is a standable platform, as the spec reads.
 *
 * The body is not the whole story: the head is a one-way top on **every** frame — the sim fills it into
 * `platforms` and carries whoever stands on it — so a player rides it through the extend half even
 * while the body below is still intangible. A body that blocks on the extend half would trap a
 * walking player in the rod's cell; the one-way head does not.
 */
export function pistonSolid(p: Prop, frame: number): boolean {
  const t = cycle(frame, p.phase, PISTON_CYCLE_F)
  return t >= PISTON_HALF_F
}

/** Crushes while extending, before it reaches full reach. This is the rising half (`t` in (0, 60)). */
export function pistonCrushing(p: Prop, frame: number): boolean {
  const t = cycle(frame, p.phase, PISTON_CYCLE_F)
  return t > 0 && t < PISTON_HALF_F
}

/**
 * True while the head is descending: `t` in (60, 120), the stroke's second half, as the extension
 * shrinks from full reach back to rest. This is the predicate the reopened D5 rule keys on: the
 * underside of a **descending** head is solid and pushes a player beneath it down, while a rising
 * head (`pistonCrushing`, above) leaves its underside passable so the player can jump inside.
 *
 * It is not the same predicate as `pistonSolid` (`t >= 60`): `pistonSolid` names the body's side wall
 * and includes the apex at `t = 60`, where the head has stopped moving. The underside push is a
 * moving-solid carry, so it reads the descent, not the wall.
 */
export function pistonDescending(p: Prop, frame: number): boolean {
  const t = cycle(frame, p.phase, PISTON_CYCLE_F)
  return t > PISTON_HALF_F && t < PISTON_CYCLE_F
}

/**
 * A box a caller fills in place. The fixed step runs at 60 Hz under a zero-allocation budget, so a
 * caller that reads a box every frame passes a scratch one here instead of receiving a fresh object.
 */
export interface BoxOut {
  x: number
  y: number
  w: number
  h: number
}

/** The piston's collision box: the retracted rectangle moved up by however far it has extended. */
export function pistonBox(p: Prop, frame: number, out: BoxOut = { x: 0, y: 0, w: 0, h: 0 }): Box {
  out.x = p.x
  out.y = p.y - pistonExtension(p, frame)
  out.w = p.w
  out.h = p.h
  return out
}

/**
 * How far ahead a warp looks for the head, in frames: a warp is refused when the head would meet Pip's
 * arrival box within this many frames. 25 is the smallest measured value at which no accepted warp
 * ended inside a head or had the head pass through a Pip who gave no input (24 still did).
 */
export const WARP_PISTON_LOOKAHEAD_F = 25

/**
 * Everything the head covers from `frame` over the next `ahead` frames, on its own clock and clearance.
 * An Echo holding the rod is ignored: the warp consumes the newest one, and a held head is never
 * further out than the clock's.
 */
export function pistonSweepBox(p: Prop, frame: number, ahead: number, out: BoxOut): Box {
  let least = PISTON_EXTEND_PX
  let most = 0
  for (let k = 0; k <= ahead; k++) {
    const t = pistonCycleT(p, frame + k)
    const raw = ((t <= PISTON_HALF_F ? t : PISTON_CYCLE_F - t) / PISTON_HALF_F) * PISTON_EXTEND_PX
    const ext = Math.min(raw, p.clearance ?? PISTON_EXTEND_PX)
    if (ext < least) least = ext
    if (ext > most) most = ext
  }
  out.x = p.x
  out.y = p.y - most
  out.w = p.w
  out.h = p.h + most - least
  return out
}

/** The piston's collision box on the previous step, as it really was: see `Prop.was`. */
export function pistonBoxBefore(p: Prop, frame: number, out: BoxOut): Box {
  pistonBox(p, frame - 1, out)
  if (p.was !== undefined) out.y = p.y - p.was
  return out
}

/**
 * Where a rod stops given the Echo platforms above it: the terrain clearance from load, narrowed by
 * any Echo whose columns overlap the rod. The head's top meets the platform's underside, and an Echo
 * at or below the rest top is not above it, so it cannot pull the rod down. One implementation, used
 * by the level sim (`stepPistonStop`).
 */
export function pistonStopUnder(
  p: Prop,
  echoes: readonly { readonly x: number; readonly y: number; readonly w: number; readonly h: number }[],
  eps = 1e-9,
): number {
  let stop = p.clearance ?? PISTON_EXTEND_PX
  for (let i = 0; i < echoes.length; i++) {
    const echo = echoes[i]
    // Only an Echo over the rod's own columns can hold it.
    if (echo.x + echo.w <= p.x + eps || echo.x >= p.x + p.w - eps) continue
    const travel = p.y - (echo.y + echo.h)
    if (travel >= 0 && travel < stop) stop = travel
  }
  return stop
}

/** The wheel's angle in radians: atan2 with y down, so it grows clockwise on screen. */
export function windmillAngle(p: Prop, frame: number): number {
  return (2 * Math.PI * cycle(frame, p.phase, WINDMILL_CYCLE_F)) / WINDMILL_CYCLE_F
}

/**
 * Tread `k`'s box on `frame`. A tread hangs level from its sail's tip — it travels the circle and
 * never tilts — so its top is always a flat 32 px a player can read and land on. `out.y` is the top.
 */
export function windmillTreadBox(
  p: Prop,
  frame: number,
  k: number,
  out: BoxOut = { x: 0, y: 0, w: 0, h: 0 },
): Box {
  const angle = windmillAngle(p, frame) + (k * 2 * Math.PI) / WINDMILL_TREADS
  out.x = p.x + p.w / 2 + WINDMILL_RADIUS * Math.cos(angle) - WINDMILL_TREAD_W / 2
  out.y = p.y + p.h / 2 + WINDMILL_RADIUS * Math.sin(angle)
  out.w = WINDMILL_TREAD_W
  out.h = WINDMILL_TREAD_H
  return out
}
