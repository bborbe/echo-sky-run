// Ground and flying enemies for World 1, from the game description § 4 and § 5. Pure: nothing here
// reads the DOM, a clock or a random source, so the level's own test and the browser drive the same
// rules.

import { groundUnder, moveBox, type Box } from '../physics/collision.ts'
import { EPS, GRAVITY_FALL, MAX_FALL, TILE } from '../physics/constants.ts'
import type { TileMap } from '../physics/tilemap.ts'

/** Gear-Goomba, Spike-Beetle, Gust-Wing and Chaser-Bot are one tile square. */
export const GEAR_GOOMBA_W = 16
export const GEAR_GOOMBA_H = 16
export const SPIKE_BEETLE_W = 16
export const SPIKE_BEETLE_H = 16
export const GUST_WING_W = 16
export const GUST_WING_H = 16
export const CHASER_BOT_W = 16
export const CHASER_BOT_H = 16
/** Crate-Crab is wider than tall — a barrel lid on short legs; Hook-Gull is one tile square. */
export const CRATE_CRAB_W = 20
export const CRATE_CRAB_H = 16
export const HOOK_GULL_W = 16
export const HOOK_GULL_H = 16
/** Steam-Turtle is a tile wide and a tile and a half tall. */
export const STEAM_TURTLE_W = 16
export const STEAM_TURTLE_H = 24
/** A stomped turtle shrinks to a shell, which sits on the same ground. */
export const SHELL_W = 16
export const SHELL_H = 16

/** Ground walkers step at half a pixel per frame. */
export const ENEMY_WALK_SPEED = 0.5
/** A Spike-Beetle walks at the same half-pixel step as a Gear-Goomba. */
export const SPIKE_BEETLE_SPEED = 0.5
/** A Gust-Wing flies at one pixel per frame. */
export const GUST_WING_SPEED = 1
/** A Chaser-Bot closes at 1.25 px/f and locks on within 96 px. */
export const CHASER_SPEED = 1.25
export const CHASER_RANGE = 96
/** A Chaser-Bot takes two stomps to defeat. */
export const CHASER_HP = 2
/** A Gust-Wing's vertical path is a sine wave of this amplitude, one cycle per 2 s. */
export const GUST_WING_AMPLITUDE = 24
export const GUST_WING_PERIOD_F = 120
/** A Crate-Crab patrols its platform at the walkers' half-pixel step. */
export const CRATE_CRAB_SPEED = 0.5
/** Wind-up frames a Crate-Crab holds its raised claws before the snap: 24 f = 0.4 s, a clear read. */
export const CRATE_CRAB_WINDUP_F = 24
/** Frames the snapped claw stays out after the wind-up. */
export const CRATE_CRAB_SNAP_F = 10
/** How far in front of its box the claw reaches on the snap. */
export const CRATE_CRAB_REACH_PX = 20
/** How close an Echo rider must pass for the crab to start its wind-up. */
export const CRATE_CRAB_RANGE_PX = 30
/** Frames between one snap ending and the next wind-up. */
export const CRATE_CRAB_COOLDOWN_F = 30
/** How close to the crab's own feet an Echo rider must be vertically for it to notice. */
export const CRATE_CRAB_BAND_PX = 12

/** A Hook-Gull dives at this speed once its lock-on completes. */
export const HOOK_GULL_DIVE_SPEED = 2.5
/** Frames the lock-on shows before the dive: 30 f = 0.5 s, the telegraph. */
export const HOOK_GULL_LOCK_F = 30
/** How far a moving Echo can be for the gull to lock on, in px. */
export const HOOK_GULL_RANGE_PX = 140
/** Longest dive, in frames, before the gull pulls up and returns to its hover. */
export const HOOK_GULL_DIVE_F = 100
/** How fast the gull flies back to its hover spot. */
export const HOOK_GULL_RETURN_SPEED = 1.5

/** A kicked shell slides at 3 px/f — six times its owner's walk, so it is a projectile, not a walker. */
export const SHELL_SPEED = 3

/**
 * Feet inside this band below an enemy's top edge count as a stomp rather than a side hit. Without
 * the band a player who lands a frame late reads as a side collision and takes the damage instead.
 */
export const STOMP_TOLERANCE = 8
/** The upward velocity a stomp gives Pip. */
export const STOMP_BOUNCE = 4.5
/**
 * Frames between an enemy first noticing Pip and its touch hurting: 18 f ≈ 300 ms, the platformer
 * guide's telegraph minimum. Every contact-damaging kind waits it out; a landing on a spiked top is
 * the one exempt path, because the visible spikes are themselves the telegraph.
 */
export const WINDUP_F = 18
/**
 * How far beyond its own box an enemy starts winding up. The telegraph runs on *approach*, not on
 * contact: a sprinting Pip closes at ~3.5 px/f, so 64 px covers the full 18 frames before he can
 * reach the body — which is what keeps a running player from slipping through an enemy untouched.
 */
export const WINDUP_RANGE_PX = 64

export type EnemyKind =
  | 'gear-goomba'
  | 'steam-turtle'
  | 'spike-beetle'
  | 'gust-wing'
  | 'chaser-bot'
  | 'crate-crab'
  | 'hook-gull'
/**
 * `walk` is a live enemy, `shell` a stomped turtle at rest, `sliding` a shell kicked into motion, and
 * `carried` a shell in Pip's hands — which follows him and collides with nothing.
 */
export type EnemyMode = 'walk' | 'shell' | 'sliding' | 'carried'

export interface Enemy {
  readonly kind: EnemyKind
  x: number
  y: number
  vx: number
  vy: number
  w: number
  h: number
  mode: EnemyMode
  /** Stomps left before it dies: 2 for a Chaser-Bot, 1 for everything else. */
  hp: number
  /** Frames alive — the Gust-Wing's sine path is a function of it. */
  age: number
  /** Frames the player has been inside the wind-up range; resets to 0 once he is clear of it. */
  windup: number
  /** The Gust-Wing's path centre and the Hook-Gull's hover height; every other enemy ignores it. */
  baseY: number
  /**
   * Crate-Crab: frames into its snap cycle. 0 is patrolling, 1..CRATE_CRAB_WINDUP_F is the visible
   * wind-up, and the next CRATE_CRAB_SNAP_F frames are the live claw. Optional so a hand-built
   * fixture of another kind need not carry it; `createEnemy` always sets it.
   */
  snap?: number
  /** Crate-Crab: the side its current (or last) snap faces. */
  snapDir?: -1 | 1
  /** Crate-Crab: frames before it may wind up again. */
  cooldown?: number
  /**
   * Crate-Crab, in a level with moving cargo: the index of the deck it first stood on, or `ON_LAND`. It
   * never leaves that ground for another. Absent until it has stood somewhere, and in every other level.
   */
  home?: number
  /**
   * Hook-Gull: frames its lock-on has been held. 0 is scanning, 1..HOOK_GULL_LOCK_F is the lock-on
   * telegraph, and it stays at HOOK_GULL_LOCK_F through the dive.
   */
  lock?: number
  /** Hook-Gull: frames of dive left; 0 when it is hovering or returning. */
  dive?: number
  /** Hook-Gull: the dive's velocity, px/frame. */
  dx?: number
  dy?: number
  /** Hook-Gull: where it hovers. */
  homeX?: number
  /** Hook-Gull: the projected point on the Echo's path it is locked on to. */
  targetX?: number
  targetY?: number
  /** Set the frame the enemy leaves play; the field drops it before returning. */
  dead: boolean
}

export interface EnemyField {
  enemies: Enemy[]
  /** The shell Pip carries, or null. A reference, not an index: the list is filtered every frame. */
  carried: Enemy | null
}

/** An Echo as the enemies read it: its box, plus the horizontal speed a momentum Echo carries. */
export interface EchoBox extends Box {
  readonly vx?: number
}

/** What a frame of enemy movement did to Pip, so the caller can apply the player's own rules. */
export interface EnemyEvents {
  /** Enemies stomped this frame — the caller bounces Pip and scores them. */
  readonly stomped: Enemy[]
  /** True when a live enemy touched Pip anywhere but its top. The caller applies the damage rule. */
  readonly hit: boolean
}

/**
 * The frame's enemy events, reused. The performance budget allows no per-frame allocation, and the
 * caller reads the events before the next step overwrites them.
 */
const STOMPED: Enemy[] = []
const EVENTS: { stomped: Enemy[]; hit: boolean } = { stomped: STOMPED, hit: false }
/** The default Echo list for callers that pass none, so the hot path allocates nothing. */
const NO_ECHOES: readonly EchoBox[] = []
/** No moving supports: callers that pass none give the crab tiles alone to stand on. */
const NO_SUPPORTS: readonly Box[] = []
/** A scratch footing probe for the Crate-Crab's platform edge, filled per use. */
const FOOT_PROBE = { x: 0, y: 0, w: 2, h: 0 }
/** `Enemy.home` of a crab that lives on the level's own tiles rather than on a deck. */
export const ON_LAND = -1

/** True while the ground a crab patrols runs on under the foot it is about to set down (`FOOT_PROBE`). */
function crabFooting(e: Enemy, map: TileMap, supports: readonly Box[], decks: readonly Box[]): boolean {
  if (e.home === undefined) return groundUnder(FOOT_PROBE, map, supports) !== 'none'
  if (e.home === ON_LAND) return groundUnder(FOOT_PROBE, map) !== 'none'
  const deck = decks[e.home]
  return FOOT_PROBE.x > deck.x && FOOT_PROBE.x + FOOT_PROBE.w < deck.x + deck.w
}

/** A scratch claw box for the Crate-Crab's snap, filled per use. */
const SNAP_BOX = { x: 0, y: 0, w: CRATE_CRAB_REACH_PX, h: 14 }

/** The hitbox of a live enemy of this kind. Exported so the tilemap can anchor each spawn by its feet. */
export function sizeOf(kind: EnemyKind): { w: number; h: number } {
  switch (kind) {
    case 'steam-turtle':
      return { w: STEAM_TURTLE_W, h: STEAM_TURTLE_H }
    case 'spike-beetle':
      return { w: SPIKE_BEETLE_W, h: SPIKE_BEETLE_H }
    case 'gust-wing':
      return { w: GUST_WING_W, h: GUST_WING_H }
    case 'chaser-bot':
      return { w: CHASER_BOT_W, h: CHASER_BOT_H }
    case 'crate-crab':
      return { w: CRATE_CRAB_W, h: CRATE_CRAB_H }
    case 'hook-gull':
      return { w: HOOK_GULL_W, h: HOOK_GULL_H }
    default:
      return { w: GEAR_GOOMBA_W, h: GEAR_GOOMBA_H }
  }
}

function speedOf(kind: EnemyKind): number {
  switch (kind) {
    case 'gust-wing':
      return GUST_WING_SPEED
    case 'chaser-bot':
      return CHASER_SPEED
    case 'crate-crab':
      return CRATE_CRAB_SPEED
    case 'hook-gull':
      return 0
    default:
      return ENEMY_WALK_SPEED
  }
}

export function createEnemyField(): EnemyField {
  return { enemies: [], carried: null }
}

/** A live enemy of this kind, with its top-left at (x, y). It starts walking toward `dir`. */
export function createEnemy(kind: EnemyKind, x: number, y: number, dir: -1 | 1 = -1): Enemy {
  const { w, h } = sizeOf(kind)
  const speed = speedOf(kind)
  return {
    kind,
    x,
    y,
    vx: speed === 0 ? 0 : dir * speed,
    vy: 0,
    w,
    h,
    mode: 'walk',
    hp: kind === 'chaser-bot' ? CHASER_HP : 1,
    age: 0,
    windup: 0,
    baseY: y,
    snap: 0,
    snapDir: dir,
    cooldown: 0,
    lock: 0,
    dive: 0,
    dx: 0,
    dy: 0,
    homeX: x,
    targetX: x,
    targetY: y,
    dead: false,
  }
}

/** The enemy's collision box. */
export function enemyBox(e: Enemy): Box {
  return { x: e.x, y: e.y, w: e.w, h: e.h }
}

/** True when the two boxes overlap on both axes. Touching exactly does not count. */
export function overlaps(a: Box, b: Box): boolean {
  return a.x + a.w > b.x + EPS && a.x < b.x + b.w - EPS && a.y + a.h > b.y + EPS && a.y < b.y + b.h - EPS
}

/**
 * True when the player is inside the enemy's wind-up range — its own box grown by `WINDUP_RANGE_PX`.
 * Computed from the edges rather than a grown box object, so the fixed step allocates nothing.
 */
function withinWindup(player: Box, e: Enemy): boolean {
  const r = WINDUP_RANGE_PX
  return (
    player.x + player.w > e.x - r &&
    player.x < e.x + e.w + r &&
    player.y + player.h > e.y - r &&
    player.y < e.y + e.h + r
  )
}

/**
 * True when Pip's feet are landing in the top band of the enemy on a downward move — the geometric
 * shape of a stomp, before the per-kind rules. The downward check is load-bearing: without it a
 * player rising through an enemy from below would read as a landing.
 */
export function landsOnTop(player: Box, playerVy: number, e: Enemy): boolean {
  if (playerVy <= 0) return false
  if (e.mode === 'carried' || e.dead) return false
  const feet = player.y + player.h
  if (feet < e.y || feet > e.y + STOMP_TOLERANCE) return false
  return player.x + player.w > e.x + EPS && player.x < e.x + e.w - EPS
}

/**
 * A stomp is a landing that defeats or flattens. A Spike-Beetle's back is spiked, so landing on it is
 * a side hit, never a stomp — `landsOnTop` is what the damage rule uses for that enemy instead.
 */
export function stomps(player: Box, playerVy: number, e: Enemy): boolean {
  if (e.kind === 'spike-beetle') return false
  return landsOnTop(player, playerVy, e)
}

/**
 * The nearest of Pip and the Echoes within CHASER_RANGE, or null when both are out of reach. A
 * Chaser-Bot aims at the centre of the nearer box, which is what lets an Echo decoy it.
 */
export function chaserTarget(e: Enemy, player: Box, echoes: readonly EchoBox[]): Box | null {
  const cx = e.x + e.w / 2
  const cy = e.y + e.h / 2
  let best: Box | null = null
  let bestDist = CHASER_RANGE

  const playerDist = Math.hypot(player.x + player.w / 2 - cx, player.y + player.h / 2 - cy)
  if (playerDist <= bestDist) {
    best = player
    bestDist = playerDist
  }
  for (let i = 0; i < echoes.length; i++) {
    const b = echoes[i]
    const d = Math.hypot(b.x + b.w / 2 - cx, b.y + b.h / 2 - cy)
    if (d <= bestDist) {
      best = b
      bestDist = d
    }
  }
  return best
}

/** Turn a stomped turtle into a resting shell, keeping its feet on the ground it already stood on. */
function toShell(e: Enemy): void {
  e.y += e.h - SHELL_H
  e.w = SHELL_W
  e.h = SHELL_H
  e.mode = 'shell'
  e.vx = 0
}

/** A shell is a projectile; a Chaser-Bot's plating shrugs it off (it is weak only to stomps and fire). */
function shellProof(kind: EnemyKind): boolean {
  return kind === 'chaser-bot'
}

/** True when the player's feet rest on one of the Echo platforms — Pip is an Echo rider. */
function ridesEcho(player: Box, echoes: readonly EchoBox[]): boolean {
  const feet = player.y + player.h
  for (let i = 0; i < echoes.length; i++) {
    const b = echoes[i]
    if (Math.abs(feet - b.y) > 1) continue
    if (player.x + player.w > b.x + EPS && player.x < b.x + b.w - EPS) return true
  }
  return false
}

/**
 * True when an Echo rider is passing close to the crab at its own platform level. Only an Echo rider
 * triggers the snap: a Pip walking the platform is met by the ordinary contact wind-up instead.
 */
function crabSeesRider(e: Enemy, player: Box, echoes: readonly EchoBox[]): boolean {
  if (!ridesEcho(player, echoes)) return false
  const gap = Math.max(e.x - (player.x + player.w), player.x - (e.x + e.w), 0)
  if (gap > CRATE_CRAB_RANGE_PX) return false
  const feet = player.y + player.h
  const crabFeet = e.y + e.h
  return feet >= crabFeet - CRATE_CRAB_BAND_PX && feet <= crabFeet + 4
}

/** The Crate-Crab's live claw box: the reach in front of its facing side, at its own height. */
function crabSnapBox(e: Enemy): Box {
  SNAP_BOX.x = (e.snapDir ?? 1) > 0 ? e.x + e.w : e.x - CRATE_CRAB_REACH_PX
  SNAP_BOX.y = e.y + 1
  SNAP_BOX.h = e.h - 2
  return SNAP_BOX
}

/**
 * The nearest MOVING Echo the gull can lock on to, or null. A standing Echo — no `vx`, or a momentum
 * Echo stopped by a wall — is never a target, and neither is Pip: the gull only ever aims at a ghost
 * that is actually travelling.
 */
export function hookGullTarget(e: Enemy, echoes: readonly EchoBox[]): EchoBox | null {
  const cx = e.x + e.w / 2
  const cy = e.y + e.h / 2
  let best: EchoBox | null = null
  let bestDist = HOOK_GULL_RANGE_PX
  for (let i = 0; i < echoes.length; i++) {
    const b = echoes[i]
    if ((b.vx ?? 0) === 0) continue
    const d = Math.hypot(b.x + b.w / 2 - cx, b.y + b.h / 2 - cy)
    if (d <= bestDist) {
      best = b
      bestDist = d
    }
  }
  return best
}

/**
 * Advance a Hook-Gull one fixed step. It hovers at its home spot scanning for a moving Echo; on one
 * in range it holds a visible lock-on for `HOOK_GULL_LOCK_F` frames, then dives along the Echo's
 * projected path — the Echo's own `vx` carried forward by the time the dive takes — so the ghost is
 * the bait. When the dive ends (its time runs out or it meets terrain) it flies back to its hover and
 * scans again. It never aims at Pip; a hit on Pip happens only because he was riding the Echo it
 * dived at.
 */
function stepHookGull(e: Enemy, map: TileMap, echoes: readonly EchoBox[]): void {
  e.age += 1
  const dive = e.dive ?? 0
  if (dive > 0) {
    e.dive = dive - 1
    const moved = moveBox(enemyBox(e), e.dx ?? 0, e.dy ?? 0, map)
    e.x = moved.x
    e.y = moved.y
    if (moved.hitLeft || moved.hitRight || moved.hitTop || moved.hitBottom) e.dive = 0
    if ((e.dive ?? 0) === 0) e.lock = 0
    return
  }

  const homeX = e.homeX ?? e.x
  const backX = homeX - e.x
  const backY = e.baseY - e.y
  const backDist = Math.hypot(backX, backY)
  if (backDist > 0.01) {
    // Flying home after a dive: the lock is dropped, so a returning gull never dives again mid-flight.
    e.lock = 0
    const stepLen = Math.min(backDist, HOOK_GULL_RETURN_SPEED)
    e.x += (backX / backDist) * stepLen
    e.y += (backY / backDist) * stepLen
    return
  }

  const target = hookGullTarget(e, echoes)
  if (target === null) {
    e.lock = 0
    return
  }
  const evx = target.vx ?? 0
  const gx = e.x + e.w / 2
  const gy = e.y + e.h / 2
  const ex = target.x + target.w / 2
  const ey = target.y + target.h / 2
  // The Echo's projected point: where it will be when a dive at HOOK_GULL_DIVE_SPEED arrives. Two
  // passes settle the intercept for a steady horizontal Echo.
  let t = Math.hypot(ex - gx, ey - gy) / HOOK_GULL_DIVE_SPEED
  t = Math.hypot(ex + evx * t - gx, ey - gy) / HOOK_GULL_DIVE_SPEED
  e.targetX = ex + evx * t
  e.targetY = ey
  const lock = e.lock ?? 0
  if (lock < HOOK_GULL_LOCK_F) {
    e.lock = lock + 1
    return
  }

  // Lock-on complete: dive along the projected path.
  const toX = e.targetX - gx
  const toY = e.targetY - gy
  const len = Math.hypot(toX, toY)
  e.dive = HOOK_GULL_DIVE_F
  e.dx = len > 0 ? (toX / len) * HOOK_GULL_DIVE_SPEED : 0
  e.dy = len > 0 ? (toY / len) * HOOK_GULL_DIVE_SPEED : HOOK_GULL_DIVE_SPEED
  const moved = moveBox(enemyBox(e), e.dx, e.dy, map)
  e.x = moved.x
  e.y = moved.y
  if (moved.hitLeft || moved.hitRight || moved.hitTop || moved.hitBottom) {
    e.dive = 0
    e.lock = 0
  }
}

/**
 * Advance every enemy one fixed step and resolve what each did to Pip. Mutates the field.
 *
 * A carried shell is pinned above Pip's head and touches nothing. A sliding shell kills the walkers
 * it runs into and reverses off a wall. A stomp flattens a Gear-Goomba, turns a Steam-Turtle into a
 * resting shell, defeats a Gust-Wing, and costs a Chaser-Bot one of its two hit points; a Spike-Beetle
 * is spiked on top, so landing on it is a side hit.
 */
export function stepEnemies(
  field: EnemyField,
  player: Box,
  playerVy: number,
  map: TileMap,
  echoes: readonly EchoBox[] = NO_ECHOES,
  supports: readonly Box[] = NO_SUPPORTS,
  decks: readonly Box[] = NO_SUPPORTS,
): EnemyEvents {
  // --- 1. move everything that moves on its own
  for (const e of field.enemies) {
    if (e.mode === 'carried') {
      e.x = player.x
      e.y = player.y - e.h
      e.vx = 0
      e.vy = 0
      continue
    }

    // A Gust-Wing flies its own path: no gravity, horizontal at its speed, vertical as a sine wave.
    if (e.kind === 'gust-wing') {
      e.age += 1
      const flown = moveBox(enemyBox(e), e.vx, 0, map)
      e.x = flown.x
      if (flown.hitLeft || flown.hitRight) e.vx = -e.vx
      e.y = e.baseY + Math.sin((e.age * 2 * Math.PI) / GUST_WING_PERIOD_F) * GUST_WING_AMPLITUDE
      if (e.x < -2 * TILE || e.x > map.cols * TILE + 2 * TILE) e.dead = true
      continue
    }

    // A Hook-Gull hovers above, locks on to a moving Echo and dives at its projected path.
    if (e.kind === 'hook-gull') {
      stepHookGull(e, map, echoes)
      if (e.x < -2 * TILE || e.x > map.cols * TILE + 2 * TILE) e.dead = true
      continue
    }

    e.age += 1
    // A Chaser-Bot steers at the nearest target this frame; with none in range it holds still.
    if (e.kind === 'chaser-bot') {
      const target = chaserTarget(e, player, echoes)
      e.vx = target === null ? 0 : Math.sign(target.x + target.w / 2 - (e.x + e.w / 2)) * CHASER_SPEED
    }

    // A Crate-Crab winds up when an Echo rider passes close, then snaps: the wind-up is a held,
    // visible pose and the claw is live for the snap frames only. It patrols its platform and turns
    // where the platform ends — the footing probe reads tiles and `supports`, so a future moving
    // cargo platform needs only to be in that list, not a change here.
    if (e.kind === 'crate-crab') {
      const cooldown = e.cooldown ?? 0
      const snap = e.snap ?? 0
      if (cooldown > 0) e.cooldown = cooldown - 1
      if (snap > 0) {
        const next = snap + 1
        e.snap = next
        if (next > CRATE_CRAB_WINDUP_F + CRATE_CRAB_SNAP_F) {
          e.snap = 0
          e.cooldown = CRATE_CRAB_COOLDOWN_F
        }
      } else if (cooldown === 0 && crabSeesRider(e, player, echoes)) {
        e.snap = 1
        e.snapDir = player.x + player.w / 2 >= e.x + e.w / 2 ? 1 : -1
      }
    }

    // A crab's footing: patrolling it turns at the platform edge, and during a wind-up it scuttles
    // toward the rider only while the platform still runs ahead of it — it never walks off.
    let crabStep = 0
    if (e.kind === 'crate-crab') {
      const snap = e.snap ?? 0
      const windingUp = snap > 0 && snap <= CRATE_CRAB_WINDUP_F
      const dir = snap > 0 ? (e.snapDir ?? 1) : e.vx > 0 ? 1 : -1
      if (snap === 0 || windingUp) {
        FOOT_PROBE.x = dir > 0 ? e.x + e.w + 0.01 : e.x - 0.01
        FOOT_PROBE.y = e.y
        FOOT_PROBE.w = 0.01
        FOOT_PROBE.h = e.h
        const footing = crabFooting(e, map, supports, decks)
        if (snap === 0) {
          if (e.vy === 0 && !footing) e.vx = -e.vx
          crabStep = e.vx
        } else if (footing) {
          crabStep = dir * CRATE_CRAB_SPEED
        }
      }
    }

    e.vy = Math.min(e.vy + GRAVITY_FALL, MAX_FALL)
    const stepping = e.kind === 'crate-crab' ? crabStep : e.vx
    const moved = moveBox(enemyBox(e), stepping, e.vy, map, e.kind === 'crate-crab' ? supports : NO_SUPPORTS)
    e.x = moved.x
    e.y = moved.y

    if (moved.hitLeft || moved.hitRight) {
      // A walker turns at a wall; a sliding shell keeps its speed and reverses; a Chaser-Bot stops
      // and re-targets next frame.
      if (e.mode === 'sliding') e.vx = -e.vx
      else if (e.kind === 'chaser-bot') e.vx = 0
      else e.vx = -Math.sign(e.vx) * speedOf(e.kind)
    }
    if (moved.hitTop || moved.hitBottom) e.vy = 0

    // An enemy that walks off a ledge would otherwise fall forever and be iterated every frame as
    // an invisible body. The same bound that kills Pip kills it.
    if (e.y > map.rows * TILE) e.dead = true
  }

  // --- 2. a sliding shell is a projectile: it kills the walkers it runs into
  for (const shell of field.enemies) {
    if (shell.mode !== 'sliding' || shell.dead) continue
    for (const other of field.enemies) {
      if (other === shell || other.dead) continue
      if (other.mode === 'carried' || other.mode === 'sliding') continue
      if (shellProof(other.kind)) continue
      if (overlaps(enemyBox(shell), enemyBox(other))) other.dead = true
    }
  }

  // --- 3. what each surviving enemy does to Pip, tested against its position this frame
  STOMPED.length = 0
  let hit = false

  for (const e of field.enemies) {
    if (e.dead || e.mode === 'carried') continue

    if (stomps(player, playerVy, e)) {
      STOMPED.push(e)
      if (
        e.kind === 'gear-goomba' ||
        e.kind === 'gust-wing' ||
        e.kind === 'crate-crab' ||
        e.kind === 'hook-gull'
      )
        e.dead = true
      else if (e.kind === 'steam-turtle') toShell(e)
      else if (e.kind === 'chaser-bot') {
        e.hp -= 1
        if (e.hp <= 0) e.dead = true
      }
      continue
    }

    // A resting shell is an object to pick up or kick, not a hazard — the caller handles it through
    // touchShell. Only a sliding shell hurts on contact.
    if (e.mode === 'shell') continue

    // A Hook-Gull is harmless while it hovers and hurts only in its dive. The lock-on it showed for
    // half a second is the telegraph, so a diving touch needs no further wind-up.
    if (e.kind === 'hook-gull') {
      if ((e.dive ?? 0) > 0 && overlaps(player, enemyBox(e))) hit = true
      continue
    }

    // A spiked top is a hazard surface, not an attack: a landing on it hurts at once, because the
    // visible spikes are the telegraph. Every other contact waits out the wind-up.
    if (e.kind === 'spike-beetle' && landsOnTop(player, playerVy, e)) {
      hit = true
      continue
    }

    // The wind-up runs on approach: it fills while Pip is inside the enemy's range, and only a
    // contact after it has filled hurts. A running player is therefore warned before he arrives.
    if (withinWindup(player, e)) {
      if (e.windup < WINDUP_F) e.windup += 1
    } else {
      e.windup = 0
    }
    if (e.windup >= WINDUP_F && overlaps(player, enemyBox(e))) hit = true
    // The Crate-Crab's snap: the live claw box for the snap frames only. A rider who left the Echo
    // for another platform is outside it, which is how the wind-up is dodged.
    if (e.kind === 'crate-crab' && (e.snap ?? 0) > CRATE_CRAB_WINDUP_F && overlaps(player, crabSnapBox(e))) hit = true
  }

  // Compact in place rather than filtering: `filter` builds a new array every frame, and the
  // performance budget allows no per-frame allocation.
  let live = 0
  for (const e of field.enemies) if (!e.dead) field.enemies[live++] = e
  field.enemies.length = live

  EVENTS.hit = hit
  return EVENTS
}

/**
 * Handle Pip touching a resting shell. With the run key held he picks it up; without it he kicks it
 * away from the side he is standing on. Returns true when a shell was taken, so the caller can skip
 * the damage rule for that frame.
 */
export function touchShell(field: EnemyField, player: Box, facing: -1 | 1, carryHeld: boolean): boolean {
  if (field.carried !== null) return false
  for (const e of field.enemies) {
    if (e.mode !== 'shell' || !overlaps(player, enemyBox(e))) continue
    if (carryHeld) {
      e.mode = 'carried'
      field.carried = e
    } else {
      e.mode = 'sliding'
      e.vx = facing * SHELL_SPEED
    }
    return true
  }
  return false
}

/** Let go of the carried shell: it keeps sliding the way Pip faces. */
export function dropShell(field: EnemyField, facing: -1 | 1): void {
  const e = field.carried
  if (e === null) return
  e.mode = 'sliding'
  e.vx = facing * SHELL_SPEED
  field.carried = null
}
