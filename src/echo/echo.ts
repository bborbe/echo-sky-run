import { groundUnder, overlapsSolid, type Box } from '../physics/collision.ts'
import { EPS, GRAVITY_HELD, JUMP_V_SPRINT, PLAYER_H, PLAYER_W, TILE } from '../physics/constants.ts'
import { isSolid, tileAt, type TileMap } from '../physics/tilemap.ts'

/** The Echo stays solid for 240 frames, then is removed. */
export const ECHO_LIFE_F = 240
/** The lifetime assist stretches the Echo to 360 frames. */
export const ECHO_LIFE_ASSIST_F = 360

/** The Echo's life for a run: 360 with the lifetime assist on, 240 otherwise. */
export function echoLifeFor(longEcho: boolean): number {
  return longEcho ? ECHO_LIFE_ASSIST_F : ECHO_LIFE_F
}
/** Frames at the end of its life during which it blinks. */
export const ECHO_BLINK_F = 60
/** One mid-air Echo per airtime; the charge refreshes only on solid ground. */
export const ECHO_AIR_CHARGES = 1
/** The Echo's collision shape: a thin one-way top at the player's feet. */
export const ECHO_W = 32
export const ECHO_H = 4

/**
 * The Echo's top edge sits exactly at the player's feet, and it is deliberately WIDER than he is.
 * At exactly PLAYER_W the player covers the platform edge to edge, so any residual landing velocity
 * — friction needs ~48 frames to bleed off a sprint — carries him off it within a few frames. That
 * is the "I slide off them" report, and the margin is the fix.
 */
export function echoBoxAt(player: Box): Box {
  return { x: player.x - (ECHO_W - PLAYER_W) / 2, y: player.y + player.h, w: ECHO_W, h: ECHO_H }
}

/**
 * An Echo is its own collision box, so the physics step can use the live list directly instead of
 * copying it into fresh platform objects every frame — the performance budget allows no per-frame
 * allocation.
 */
export interface Echo {
  /** Mutable, unlike `Box`: a momentum Echo moves, and the step writes its new position back. */
  x: number
  y: number
  /**
   * `x` at the previous fixed step. The painter blends it into `x` by the same `alpha` it blends
   * Pip's own position by, so a moving Echo is drawn on the cadence he is. Without it the platform
   * snaps once per fixed step while the rider glides, and the two shimmer against each other on any
   * display faster than the sim. `placeEcho` sets it and `stepSim` stamps it every frame before the
   * movers run, so an Echo that does not move this frame has `prevX === x`; the optional type only
   * covers a hand-built fixture, which the painter draws at `x`.
   */
  prevX?: number
  /**
   * `y` at the previous fixed step, for the same blend on the vertical axis: an Echo raised by an
   * updraft is drawn on the rider's cadence instead of snapping a pixel per step. Stamped every frame
   * beside `prevX`, and wherever a mover writes `y`, so an Echo placed or moved by anything else is
   * drawn at its own box rather than gliding there. Optional only for hand-built fixtures.
   */
  prevY?: number
  readonly w: number
  readonly h: number
  /**
   * The height of the ghost's body standing on the plank: Pip's own height when he left it (14 small,
   * 26 grown). In a level that declares `echoRooms` the whole ghost presses a switch — the plank and
   * this body above it — so a ghost seen covering a switch presses it. Absent on a hand-built fixture.
   */
  readonly ghostH?: number
  /** Frames of life left. Reaching 0 removes the Echo. */
  life: number
  /**
   * The box the Echo was pressed at, when a declared duct mouth pulled it into its slit (5-B room 4).
   * The wind streaks read it for the first frames after the capture, from where the ghost really was;
   * absent on a ghost that was not pulled (a miss keeps no streaks).
   */
  pullFromX?: number
  pullFromY?: number
  /**
   * The life it was placed with. The renderer reads it for the spawn flash window, so a 360 f Echo
   * flashes for its first frames rather than for the first 120 of them. Absent on a fixture that
   * predates the assist, and then `ECHO_LIFE_F` is assumed.
   */
  readonly maxLife?: number
  /**
   * The life the timer ring measures against, when a lamp gave this Echo a life of its own (B-1 step
   * 5's first lamp, 330 f): the ring empties over this life. Absent on every other Echo — a 360 f
   * Echo from the lifetime assist or 1-S keeps the shipped ring (full for its first 120 frames).
   */
  ringLife?: number
  /**
   * Horizontal speed in px/frame, set at placement from Pip's own speed when the level opts into the
   * momentum Echo (`SimRules.momentumEcho`). Absent on a static Echo — world 1's — and zeroed when it
   * hits a wall.
   */
  vx?: number
  /**
   * The top of the belt that pulls this Echo from below this frame, and the widest free stretch it pulls through, in
   * px. Set and cleared by the force pass (`applyForcesToEcho`) for the picture. The simulation reads only
   * `pullY`, within the same step. Absent on every level without a belt.
   */
  pullY?: number
  pullFrom?: number
  pullTo?: number
  /**
   * World 5's pendulum (`src/game/pendulum.ts`): the side of the bob the ghost hangs on while the bob
   * carries it (+1 right, -1 left). Cleared the frame the bob sets it down at the turning point.
   */
  pendulumSide?: 1 | -1
  /** The pivot, in level px, of the pendulum that carries (or hung) this ghost. */
  pendulumPivotX?: number
  pendulumPivotY?: number
  /** Frame of the swing (mod 160) at which the bob sets this ghost down. */
  pendulumReleaseAt?: number
  /** True once a pendulum has taken this ghost: a ghost is taken once. */
  pendulumTaken?: boolean
}

export interface EchoField {
  echoes: Echo[]
  /** Mid-air placements left. */
  airCharges: number
}

export function createEchoField(): EchoField {
  return { echoes: [], airCharges: ECHO_AIR_CHARGES }
}

/**
 * Why a placement is refused: no charge left, a live Echo under the one-Echo cap, Pip holding on to a
 * rope net, a press on the ground, or an Echo that would stick in a wall although he does not.
 */
export type EchoRefusal = 'charge' | 'one-echo' | 'net' | 'ground' | 'wall'

/**
 * A refusal with what was in the way: the Echo's box where it would have stood and the parts of it in
 * the wall (wall refusals only), so the wall sign stands where the rule said no.
 */
export interface EchoRefusalDetail {
  readonly reason: EchoRefusal
  readonly box?: Box
  readonly parts?: readonly Box[]
}

/** What a press did: placed, or refused with the reason from the very check that said no. */
export type EchoPlacement =
  | { readonly placed: true }
  | { readonly placed: false; readonly refusal: EchoRefusalDetail }

/**
 * A duct mouth that pulls a static Echo left near it into its slit (the Clockmaker's room 4): a ghost
 * whose box is as it would be left within `reachY` of the slit and up to `frontPx` in front of its face
 * is drawn to the slit's height and `inset` px inside the mouth, where the wind takes it. Level px.
 */
export interface EchoMouthSpec {
  /** The slit's box in level px; its right edge is the mouth face. */
  readonly slit: Box
  /** The left limit of a captured ghost's box (the lever's right edge: never one already on the lever). */
  readonly minX: number
  /** How far in front of the mouth face the capture reaches, px. */
  readonly frontPx: number
  /** How far above the slit's top and below its bottom the capture reaches, px. */
  readonly reachY: number
  /** How far inside the mouth the pulled ghost is set, px. */
  readonly inset: number
}

/**
 * Everything the placement decision reads. `climbing`, `grounded` and `wallSignOnGround` only name a
 * refusal; they never change whether it is refused. `echoMouths` is the level's own list of ducts that
 * pull a ghost left near them into the slit (the Clockmaker's room 4); absent on every other level.
 */
export interface EchoPlacementOptions {
  readonly lifeFrames?: number
  /** The life the timer ring measures against when a lamp gave this Echo a life of its own (see `Echo.ringLife`). */
  readonly ringLife?: number
  readonly oneAtATime?: boolean
  readonly momentumVx?: number | null
  readonly maxEchoes?: number
  readonly solids?: readonly Box[]
  /** The boss's barred box (a region no Echo may be left in), the overlap with the Echo's box, or null. */
  readonly barred?: Box | null
  /** Pip holds on to a rope net: nothing is placed and the charge is kept. */
  readonly climbing?: boolean
  /** Pip stands on the ground: names a grounded press `ground` rather than `wall`. */
  readonly grounded?: boolean
  /** The room's wall sign rule: names a grounded press at a full wall `wall`. */
  readonly wallSignOnGround?: boolean
  /** Duct mouths that pull a ghost left close to them into the slit. Absent on every shipped level but 5-B. */
  readonly echoMouths?: readonly EchoMouthSpec[]

  /** The room's narrow-mouth rule: a grounded press in a one-tile mouth says `wall` (B-4). Display only. */
  readonly gearHoleNoRoom?: boolean
  /** B-4's shut-gate advice: beside a shut gate no jump can clear, a grounded press says `wall` with the gate as its part. Display only. */
  readonly shutGateNoRoom?: boolean
}

/** True when the slit's straight line in front of its mouth is free of the map and the boss's solids up to `box`. */
function mouthLineFree(box: Box, mouth: EchoMouthSpec, map: TileMap, solids: readonly Box[]): boolean {
  const face = mouth.slit.x + mouth.slit.w
  const nearX = Math.max(face, box.x)
  if (nearX <= face) return true
  const line = { x: face, y: mouth.slit.y, w: nearX - face, h: mouth.slit.h }
  if (overlapsSolid(line, map)) return false
  for (let i = 0; i < solids.length; i++) {
    const s = solids[i]!
    if (line.x + line.w > s.x && line.x < s.x + s.w && line.y + line.h > s.y && line.y < s.y + s.h) return false
  }
  return true
}

/**
 * True when an Echo's top-left (x, y) lies in a mouth's capture bounds: from the lever's right edge to
 * `frontPx` in front of the wall face, and `reachY` above or below the slit's reach. One shared rule
 * for the pull itself, the miss advice and the gold mouth box in the finished picture.
 */
export function echoMouthReach(x: number, y: number, mouth: EchoMouthSpec): boolean {
  const face = mouth.slit.x + mouth.slit.w
  return (
    x >= mouth.minX &&
    x <= face + mouth.frontPx &&
    y >= mouth.slit.y - mouth.reachY &&
    y <= mouth.slit.y + mouth.slit.h - ECHO_H + mouth.reachY
  )
}

/**
 * The Echo box as it would be left, after any declared mouth pulls it into its slit. Uses the box of
 * the ghost as it would be left (`echoBoxAt(player)`): a ghost left within the mouth's reach and with a
 * free straight line to the slit is set at the slit's height and `inset` px inside the mouth.
 */
export function echoMouthBox(box: Box, mouths: readonly EchoMouthSpec[] | undefined, map: TileMap, solids: readonly Box[] = []): Box {
  if (mouths === undefined) return box
  for (let i = 0; i < mouths.length; i++) {
    const m = mouths[i]!
    const face = m.slit.x + m.slit.w
    if (!echoMouthReach(box.x, box.y, m)) continue
    if (!mouthLineFree(box, m, map, solids)) continue
    return {
      x: Math.min(box.x, face - m.inset),
      y: Math.max(m.slit.y, Math.min(m.slit.y + m.slit.h - ECHO_H, box.y)),
      w: box.w,
      h: box.h,
    }
  }
  return box
}

/** The overlap of two boxes, or null when they do not overlap. */
function overlapOf(a: Box, b: Box): Box | null {
  const x = Math.max(a.x, b.x)
  const y = Math.max(a.y, b.y)
  const w = Math.min(a.x + a.w, b.x + b.w) - x
  const h = Math.min(a.y + a.h, b.y + b.h) - y
  return w > 0 && h > 0 ? { x, y, w, h } : null
}

/**
 * The placement decision alone, placing nothing: the checks in the order the rule makes them, and the
 * reason and the parts in the way come from the check that said no.
 */
function decideEcho(field: EchoField, player: Box, map: TileMap, o: EchoPlacementOptions, pulled?: Box): EchoPlacement {
  if (o.climbing === true) return { placed: false, refusal: { reason: 'net' } }
  if (field.airCharges <= 0) return { placed: false, refusal: { reason: 'charge' } }
  if (o.oneAtATime === true && field.echoes.length > 0) return { placed: false, refusal: { reason: 'one-echo' } }
  const box = pulled ?? echoMouthBox(echoBoxAt(player), o.echoMouths, map, o.solids)
  // The boss's own barred box, the region no Echo may be left in.
  if (o.barred != null) return { placed: false, refusal: { reason: 'wall', box, parts: [o.barred] } }
  // The boss's own solids (solidsFor: barriers, posts, roofs) refuse a placement that overlaps them,
  // the same rule as for the map's tiles, and always as a wall (a roof is not the floor).
  if (o.solids !== undefined) {
    for (const s of o.solids) {
      const part = overlapOf(box, s)
      if (part !== null) return { placed: false, refusal: { reason: 'wall', box, parts: [part] } }
    }
  }
  if (!overlapsSolid(box, map)) return { placed: true }
  if (o.grounded !== true) return { placed: false, refusal: { reason: 'wall', box, parts: wallPartsOfBox(box, map) } }
  // On the ground the box is in the floor under his feet, so "jump then C" is the fix — except in a
  // room with the wall sign rule, where a wall a jump cannot clear is the reason, not the floor.
  if (o.wallSignOnGround !== true) return { placed: false, refusal: { reason: 'ground' } }
  if (!wallAbove(box, map)) {
    // B-4: a one-tile mouth between stone shoulders has no room for the Echo either, and a jump does
    // not help — say so with the two ends that stick into the shoulders. Display only.
    if (o.gearHoleNoRoom === true) {
      const mouth = narrowMouthAt(player, map)
      if (mouth !== null) return { placed: false, refusal: { reason: 'wall', box: mouth.box, parts: mouth.parts } }
    }
    // B-4: beside a shut gate that no jump clears, the gate is the reason — name the wall, not the floor.
    if (o.shutGateNoRoom === true && o.solids !== undefined && o.solids.length > 0) {
      let free = false
      for (let up = 1; up <= JUMP_ROWS && !free; up++) {
        const lifted = echoBoxAt({ x: player.x, y: player.y - up * TILE, w: player.w, h: player.h })
        if (overlapsSolid(lifted, map)) continue
        let blocked = false
        for (const s of o.solids) {
          if (overlapOf(lifted, s) !== null) {
            blocked = true
            break
          }
        }
        if (!blocked) free = true
      }
      if (!free) {
        const jumped = { x: player.x, y: player.y - TILE, w: player.w, h: player.h }
        const jb = echoBoxAt(jumped)
        const parts: Box[] = [...echoWallParts(jumped, map)]
        for (const s of o.solids) {
          const part = overlapOf(jb, s)
          if (part !== null) parts.push(part)
        }
        if (parts.length > 0) return { placed: false, refusal: { reason: 'wall', box: jb, parts } }
      }
    }
    return { placed: false, refusal: { reason: 'ground' } }
  }
  // The wall sign stands where the Echo would be left after a jump: one tile up, in the wall above.
  const jumped = { x: player.x, y: player.y - TILE, w: player.w, h: player.h }
  return { placed: false, refusal: { reason: 'wall', box: echoBoxAt(jumped), parts: echoWallParts(jumped, map) } }
}

/**
 * True when a placement from this player box would be accepted. A query: places nothing.
 *
 * `oneAtATime` is the one-Echo cap, and it is **off by default**. Enforcing it globally rewrites every
 * shipped route that places a second Echo while the first is still alive — 1-3's three-Echo climb, the
 * two-lift autopilot profile and 1-1's learned policy all stop clearing (21 tests, measured) — so it
 * ships as a rule a level opts into. The Echo gym's station 4 is the one that turns it on; adopting it
 * in world 1 needs those routes re-authored.
 */
export function canPlaceEcho(
  field: EchoField,
  player: Box,
  map: TileMap,
  oneAtATime = false,
  solids?: readonly Box[],
  echoMouths?: readonly EchoMouthSpec[],
): boolean {
  return decideEcho(field, player, map, { oneAtATime, solids, echoMouths }).placed
}

/**
 * The reason a placement from this player box would be refused, or null when it would be accepted.
 * The same decision as the placement itself, named for a caller that only wants the word.
 *
 * `grounded` only names the reason, it never decides: on the ground the Echo's box is as a rule
 * in the floor, and "jump first" is the answer there rather than "there is a wall".
 */
export function echoRefusal(
  field: EchoField,
  player: Box,
  map: TileMap,
  oneAtATime = false,
  grounded = false,
  wallSignOnGround = false,
  solids?: readonly Box[],
  echoMouths?: readonly EchoMouthSpec[],
  gearHoleNoRoom = false,
): EchoRefusal | null {
  const decision = decideEcho(field, player, map, { oneAtATime, grounded, wallSignOnGround, solids, echoMouths, gearHoleNoRoom })
  return decision.placed ? null : decision.refusal.reason
}

/**
 * The mouth of a one-tile hole the player stands at the bottom of: the Echo box lifted to the highest
 * row where its two ends still stick into the stone shoulders with open air between them, and those
 * two end parts. Null when the player is not in such a mouth (on flat floor the overlap is one part
 * across the whole box, so nothing is returned).
 */
function narrowMouthAt(player: Box, map: TileMap): { box: Box; parts: Box[] } | null {
  const base = echoBoxAt(player)
  let best: { box: Box; parts: Box[] } | null = null
  for (let up = 1; up <= JUMP_ROWS + 2; up++) {
    const box = { x: base.x, y: base.y - up * TILE, w: base.w, h: base.h }
    if (!overlapsSolid(box, map)) break
    const parts = wallPartsOfBox(box, map)
    if (parts.length < 2) break
    const first = parts[0]!
    const last = parts[parts.length - 1]!
    if (first.x > box.x || last.x + last.w < box.x + box.w) break
    best = { box, parts }
  }
  return best
}

/** Rows above the Echo's box that a jump can lift it: the sprint jump's apex, rounded up. */
const JUMP_ROWS = Math.ceil((JUMP_V_SPRINT * JUMP_V_SPRINT) / (2 * GRAVITY_HELD) / TILE)

/**
 * True when every row a jump can lift the Echo's box to is still solid across the box: the wall stands
 * above him and no jump clears it. A step one tile high leaves the rows above free, so a jump helps.
 */
function wallAbove(box: Box, map: TileMap): boolean {
  const row = Math.floor(box.y / TILE)
  const first = Math.floor(box.x / TILE)
  const last = Math.floor((box.x + box.w - EPS) / TILE)
  for (let up = 1; up <= JUMP_ROWS; up++) {
    let free = true
    for (let col = first; col <= last; col++) {
      if (isSolid(tileAt(map, col, row - up))) {
        free = false
        break
      }
    }
    if (free) return false
  }
  return true
}

/**
 * The parts of the Echo's box that would stick in solid tiles, left to right; neighbouring tiles make
 * one part. Empty exactly when the box is free. It allocates, so ask it once per refused press.
 */
export function echoWallParts(player: Box, map: TileMap): Box[] {
  return wallPartsOfBox(echoBoxAt(player), map)
}

/** The parts of a given Echo box that would stick in solid tiles, left to right. */
function wallPartsOfBox(box: Box, map: TileMap): Box[] {
  const parts: Box[] = []
  const right = box.x + box.w
  const bottom = box.y + box.h
  for (let col = Math.floor(box.x / TILE); col <= Math.floor((right - EPS) / TILE); col++) {
    let top = Infinity
    let low = -Infinity
    for (let row = Math.floor(box.y / TILE); row <= Math.floor((bottom - EPS) / TILE); row++) {
      if (!isSolid(tileAt(map, col, row))) continue
      top = Math.min(top, Math.max(box.y, row * TILE))
      low = Math.max(low, Math.min(bottom, (row + 1) * TILE))
    }
    if (low < top) continue
    const x = Math.max(box.x, col * TILE)
    const end = Math.min(right, (col + 1) * TILE)
    const last = parts.at(-1)
    if (last !== undefined && last.x + last.w === x && last.y === top && last.h === low - top) {
      parts[parts.length - 1] = { x: last.x, y: top, w: end - last.x, h: low - top }
    } else {
      parts.push({ x, y: top, w: end - x, h: low - top })
    }
  }
  return parts
}

/**
 * Place an Echo at the player's feet, or say why not. The placement and its refusal are one decision:
 * what was placed and what the player is told come from the same checks, in the same order.
 *
 * `lifeFrames` is the lifetime assist's value — the caller passes `echoLifeFor(...)`; the default is
 * the shipped 240 f. `momentumVx` is the world 2 momentum rule: the level passes Pip's horizontal speed
 * on this frame and the Echo keeps it for its lifetime until a wall zeroes it. `null` (the default)
 * places the static Echo every world 1 level and golden replay expects.
 */
export function echoPlacement(
  field: EchoField,
  player: Box,
  map: TileMap,
  options: EchoPlacementOptions = {},
): EchoPlacement {
  // The mouth is asked once per press: the same pulled box decides the placement and is the box placed.
  const raw = echoBoxAt(player)
  const box = echoMouthBox(raw, options.echoMouths, map, options.solids)
  const decision = decideEcho(field, player, map, options, box)
  if (!decision.placed) return decision
  const { lifeFrames = ECHO_LIFE_F, momentumVx = null, maxEchoes = Infinity } = options
  // The Echo Goggles' budget: a placement past the cap is accepted and evicts the oldest live Echo
  // (FIFO), which is the game description's "2 Echoes, a third replaces the oldest". `oneAtATime` is
  // the *refusing* cap the Echo gym uses; the two are separate rules and no level sets both. `shift`
  // compacts in place, so this stays allocation-free like `tickEchoes`.
  if (field.echoes.length >= maxEchoes) field.echoes.shift()
  const echo: Echo = { x: box.x, y: box.y, prevX: box.x, prevY: box.y, w: ECHO_W, h: ECHO_H, ghostH: player.h, life: lifeFrames, maxLife: lifeFrames }
  if (options.ringLife !== undefined) echo.ringLife = options.ringLife
  if (box.x !== raw.x || box.y !== raw.y) {
    echo.pullFromX = raw.x
    echo.pullFromY = raw.y
  }
  if (momentumVx !== null && momentumVx !== 0) echo.vx = momentumVx
  field.echoes.push(echo)
  field.airCharges -= 1
  return decision
}

/**
 * Place an Echo at the player's feet. True when placed, false when refused: no charge, a live Echo
 * when `oneAtATime` is on, or the spot is inside a wall. A thin wrapper over `echoPlacement` for the
 * callers that only ask yes or no.
 */
export function placeEcho(
  field: EchoField,
  player: Box,
  map: TileMap,
  lifeFrames: number = ECHO_LIFE_F,
  oneAtATime = false,
  momentumVx: number | null = null,
  maxEchoes: number = Infinity,
  solids?: readonly Box[],
): boolean {
  return echoPlacement(field, player, map, { lifeFrames, oneAtATime, momentumVx, maxEchoes, solids }).placed
}

/**
 * Age every Echo by one frame and drop the expired ones. Compacting in place rather than filtering
 * keeps the per-frame path allocation-free; `filter` would build a new array on every frame.
 */
export function tickEchoes(field: EchoField): void {
  const echoes = field.echoes
  let live = 0
  for (let i = 0; i < echoes.length; i++) {
    const e = echoes[i]
    e.life -= 1
    if (e.life > 0) echoes[live++] = e
  }
  echoes.length = live
}

/**
 * The Echoes as collision platforms, for the physics step. The live list is returned as-is: an Echo
 * carries its own box, so this is a view and not a copy.
 */
export function echoPlatforms(field: EchoField): readonly Box[] {
  return field.echoes
}

/** An Echo blinks for its last ECHO_BLINK_F frames. */
export function isBlinking(e: Echo): boolean {
  return e.life <= ECHO_BLINK_F
}

/** Frames the Echo key must be held before it warps instead of placing. Tuned at play gate 1. */
export const WARP_HOLD_F = 12

/**
 * Counts the steps the Echo key has been down, from 1 on the step of the press and 0 while it is up.
 * Only a press starts a count: a key still down when the level restarts counts for nothing until it is
 * pressed again. `now` is the simulation's own frame count, so asking twice in a step changes nothing.
 */
export class EchoHold {
  private downAt: number | null = null

  frames(held: boolean, pressed: boolean, now: number): number {
    if (!held) this.downAt = null
    else if (pressed) this.downAt = now
    return this.downAt === null ? 0 : now - this.downAt + 1
  }

  /** The simulation starts over, and its frame count with it. */
  reset(): void {
    this.downAt = null
  }
}

/**
 * The Echo a warp would return to: the most recently placed live Echo, or null when none is alive.
 *
 * "Newest" is placement order, not proximity — `placeEcho` pushes and `tickEchoes` compacts in place,
 * so the live list stays in placement order and the last entry is the newest. This is world 3's
 * `W1 — Newest Echo only`.
 */
export function warpTarget(field: EchoField): Echo | null {
  const echoes = field.echoes
  return echoes.length === 0 ? null : echoes[echoes.length - 1]
}

function overlapsBox(a: Box, b: Box): boolean {
  return a.x + a.w > b.x && a.x < b.x + b.w && a.y + a.h > b.y && a.y < b.y + b.h
}

/**
 * True when any of `solids` overlaps `box`. A piston's rod and a closed door are the moving solids a
 * level supplies; they are not in the tile map, so the tile check alone cannot see them.
 */
function overlapsAny(box: Box, solids: readonly Box[]): boolean {
  for (let i = 0; i < solids.length; i++) if (overlapsBox(box, solids[i])) return true
  return false
}

/** The box Pip would arrive in, filled per call so the per-frame predicate allocates nothing. */
const ARRIVAL = { x: 0, y: 0, w: PLAYER_W, h: PLAYER_H }
const NO_WALLS: readonly Box[] = []
const NO_HEADS: readonly PistonHead[] = []
/** Scratch for the room a rider needs over a head, filled per call. */
const RIDE = { x: 0, y: 0, w: PLAYER_W, h: 0 }

/** A piston head as a warp sees it. */
export interface PistonHead {
  /** Where the head really is as the warp fires, held low by an Echo or not. */
  readonly now: Box
  /** What it covers on its own clock over the warp's lookahead. */
  readonly sweep: Box
  /** Its top at rest, and how far its stroke carries it above that. */
  restTop: number
  stroke: number
}

/** True when the head would refuse Pip's arrival in `box`. */
function headRefuses(head: PistonHead, box: Box, map: TileMap): boolean {
  if (overlapsBox(box, head.now)) return true
  if (!overlapsBox(box, head.sweep)) return false
  if (box.y + box.h > head.now.y + EPS) return true
  // He stands on it: it may carry him up, if nothing is over him as far as its stroke goes.
  RIDE.x = box.x
  RIDE.y = head.restTop - head.stroke - box.h
  RIDE.h = head.stroke + box.h
  return overlapsSolid(RIDE, map)
}

/**
 * The box a warp would put Pip in, or null when it would be refused. The one answer to "is there a warp":
 * the rule, the rope and the hint all ask it, so what the player sees and what happens cannot disagree.
 * The result is shared; read it before the next call.
 *
 * Two things can refuse. The Echo's own platform must be free of the map and of `solids`, the frame's
 * moving solids: a rod or a door that has come into it since blocks the spot (`W4`). And Pip must fit. He
 * stands on the Echo's top edge, inverting `echoBoxAt`, but he may have grown since he left it under a low
 * roof. The platform goes as he arrives, so he is then set down just as far lower as he needs.
 *
 * `walls` are those of `solids` that stand still, a glow well's shut gates and closed doors: one that only
 * touches the end of the platform, wider than Pip, does not block the free spot beside it.
 *
 * `heads` are the piston heads. A warp into one as it stands now is refused, and so is one into where it
 * is about to be, unless Pip would ride it: feet on or above its top, with room over him for its whole
 * stroke. He is never set down lower to dodge a head, which would put him under it.
 */
export function warpArrival(
  field: EchoField,
  map: TileMap,
  playerH: number,
  solids: readonly Box[] = NO_WALLS,
  walls: readonly Box[] = NO_WALLS,
  heads: readonly PistonHead[] = NO_HEADS,
): Box | null {
  const target = warpTarget(field)
  if (target === null || overlapsSolid(target, map)) return null
  for (let i = 0; i < solids.length; i++) if (overlapsBox(target, solids[i]) && !walls.includes(solids[i])) return null
  ARRIVAL.x = target.x + (ECHO_W - PLAYER_W) / 2
  ARRIVAL.h = playerH
  for (let lower = 0; lower <= playerH; lower++) {
    ARRIVAL.y = target.y - playerH + lower
    for (let i = 0; i < heads.length; i++) if (headRefuses(heads[i], ARRIVAL, map)) return null
    // The arrival box must be free of the map and of every solid at every height it is tried at:
    // the Echo's own box is only the 4 px platform, so a rod, door or gate above it is not asked
    // there. `walls` are the solids exempt from the platform check; they still refuse the body.
    if (!overlapsSolid(ARRIVAL, map) && !overlapsAny(ARRIVAL, solids) && !overlapsAny(ARRIVAL, walls)) return ARRIVAL
  }
  return null
}

/** True when a warp would be accepted. See `warpArrival`. */
export function canWarp(
  field: EchoField,
  map: TileMap,
  solids: readonly Box[] = NO_WALLS,
  playerH: number = PLAYER_H,
  walls: readonly Box[] = NO_WALLS,
  heads: readonly PistonHead[] = NO_HEADS,
): boolean {
  return warpArrival(field, map, playerH, solids, walls, heads) !== null
}

/**
 * Consume the warp's target and return the player box Pip arrives in; null when the warp is refused.
 *
 * A refused warp consumes nothing — an attempt at a blocked Echo must not eat it.
 *
 * Zeroing the arrival velocity is the caller's job (`W3 — Zero velocity on arrival`): the sim owns
 * Pip's state, and a helper that wrote it would be a second owner of the same rule.
 */
export function consumeWarp(
  field: EchoField,
  map: TileMap,
  playerH: number,
  solids: readonly Box[] = NO_WALLS,
  walls: readonly Box[] = NO_WALLS,
  heads: readonly PistonHead[] = NO_HEADS,
): Box | null {
  const arrival = warpArrival(field, map, playerH, solids, walls, heads)
  if (arrival === null) return null
  field.echoes.pop()
  return arrival
}

/**
 * Refill the mid-air charge — on solid ground only. Standing on an Echo is `platform` ground and does
 * not refresh it, which is what stops an Echo staircase from being self-sustaining.
 *
 * The recharge assist lifts that: with it on, Echo-platform ground refills the charge too. The rule
 * stays here, not in storage — the caller passes the assist in.
 */
export function refreshAirCharges(
  field: EchoField,
  player: Box,
  map: TileMap,
  platforms: readonly Box[],
  rechargeOnPlatform = false,
): void {
  const ground = groundUnder(player, map, platforms)
  if (ground === 'tile' || (rechargeOnPlatform && ground === 'platform')) {
    field.airCharges = ECHO_AIR_CHARGES
  }
}
