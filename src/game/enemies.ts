// Ground and flying enemies for World 1, from the game description § 4 and § 5. Pure: nothing here
// reads the DOM, a clock or a random source, so the level's own test and the browser drive the same
// rules.

import { moveBox, overlapsSolid, type Box } from '../physics/collision.ts'
import { EPS, GRAVITY_FALL, MAX_FALL, TILE } from '../physics/constants.ts'
import { isOneWay, isSolid, tileAt, type TileMap } from '../physics/tilemap.ts'

/** Gear-Goomba, Spike-Beetle, Gust-Wing and Chaser-Bot are one tile square. */
export const GEAR_GOOMBA_W = 16
export const GEAR_GOOMBA_H = 16
export const SPIKE_BEETLE_W = 16
export const SPIKE_BEETLE_H = 16
export const GUST_WING_W = 16
export const GUST_WING_H = 16
export const CHASER_BOT_W = 16
export const CHASER_BOT_H = 16
export const GLOW_BAT_W = 16
export const GLOW_BAT_H = 16
export const MIRROR_SLIME_W = 16
export const MIRROR_SLIME_H = 16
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
/** A kicked shell slides at 3 px/f — six times its owner's walk, so it is a projectile, not a walker. */
export const SHELL_SPEED = 3

// ---- Glow-Bat (world 3) -------------------------------------------------------------------------
// Every tuning value for the bat lives here, beside the other enemies' constants.
/** Centre-to-centre reach from the bat to an Echo it will lock. */
export const GLOW_BAT_RANGE = 96
/** Frames the bat announces its dive — the glow and pose change, 45 f = 0.75 s to react. */
export const GLOW_BAT_ANNOUNCE_F = 45
/** Dive speed toward the locked spot, px/f. */
export const GLOW_BAT_DIVE_SPEED = 3
/** Frames the bat rests at the dive spot after the dive — the clear safe pause, 45 f = 0.75 s. */
export const GLOW_BAT_RECOVER_F = 45
/** Speed the bat flies back to its place after the pause, px/f. */
export const GLOW_BAT_RETURN_SPEED = 2

// ---- Mirror-Slime (world 3) ---------------------------------------------------------------------
// Every tuning value for the slime lives here, beside the other enemies' constants.
/** Centre-to-centre reach from the slime to the spot Pip warped away from that makes it leap. */
export const MIRROR_SLIME_RANGE = 128
/** Frames the slime announces its leap — the visible telegraph, 30 f = 0.5 s. */
export const MIRROR_SLIME_ANNOUNCE_F = 30
/** Frames the slime spends in the air on its leap, 36 f = 0.6 s. */
export const MIRROR_SLIME_LEAP_F = 36
/** Height of the leap's arc apex above the straight line between take-off and landing, px. */
export const MIRROR_SLIME_ARC_PX = 28
/** Frames a stomped slime stays squashed before it re-forms at its home spot, 180 f = 3 s. */
export const MIRROR_SLIME_REFORM_F = 180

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
  | 'glow-bat'
  | 'mirror-slime'
/** The Glow-Bat's loop: hover at its place, announce, dive at the locked spot, pause, return. */
export type GlowBatState = 'hover' | 'announce' | 'dive' | 'recover' | 'return'
/**
 * The Mirror-Slime's loop: rest at its spot (wobbling), announce the leap, leap to the spot Pip
 * warped away from, then rest there — or, stomped, squash for a while and re-form at its home.
 */
export type MirrorSlimeState = 'rest' | 'announce' | 'leap' | 'squashed'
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
  /**
   * Frames the player has been inside the wind-up range; resets to 0 once he is clear of it. A
   * Glow-Bat also clears it on every announce and dive frame and while it flies home inside a wall,
   * so a wind-up built while it hovered never carries into the pause or the way home.
   */
  windup: number
  /** The Gust-Wing's path centre, and the Glow-Bat's home top edge; every other enemy ignores it. */
  baseY: number
  /** The Glow-Bat's home left edge; every other enemy ignores it. */
  baseX: number
  /** The Glow-Bat's loop phase; every other enemy ignores it. */
  batState: GlowBatState
  /** Frames spent in the current Glow-Bat phase. */
  batTimer: number
  /**
   * The locked dive spot as the bat's own centre: the Echo's top-centre column down to the first
   * solid or one-way surface beneath it — where a Pip warping back to that Echo lands — so the bat
   * flies a straight line from its place to that spot. Fixed when the announce starts, so a player
   * can bait the dive and move away.
   */
  batTargetX: number
  batTargetY: number
  /** Every Echo box the bat has already locked, so each Echo draws exactly one dive. */
  batEchoes: Box[]
  /** The Mirror-Slime's loop phase; every other enemy ignores it. */
  slimeState: MirrorSlimeState
  /** Frames spent in the current Mirror-Slime phase. */
  slimeTimer: number
  /** The Mirror-Slime's take-off top-left, fixed when the leap begins. */
  slimeFromX: number
  slimeFromY: number
  /** The Mirror-Slime's landing top-left, fixed when it starts to announce. */
  slimeTargetX: number
  slimeTargetY: number
  /** A warp that arrived while the slime was mid-leap: taken as soon as it has landed. */
  slimeNext: boolean
  slimeNextX: number
  slimeNextY: number
  /** Set the frame the enemy leaves play; the field drops it before returning. */
  dead: boolean
}

export interface EnemyField {
  enemies: Enemy[]
  /** The shell Pip carries, or null. A reference, not an index: the list is filtered every frame. */
  carried: Enemy | null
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
const NO_ECHOES: readonly Box[] = []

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
    case 'glow-bat':
      return { w: GLOW_BAT_W, h: GLOW_BAT_H }
    case 'mirror-slime':
      return { w: MIRROR_SLIME_W, h: MIRROR_SLIME_H }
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
    case 'glow-bat':
    case 'mirror-slime':
      // The bat hangs in place until an Echo is in range; the slime rests until a warp moves it.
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
  return {
    kind,
    x,
    y,
    // A Glow-Bat hangs in place and a Mirror-Slime rests; every other kind starts walking or flying toward `dir`.
    vx: kind === 'glow-bat' || kind === 'mirror-slime' ? 0 : dir * speedOf(kind),
    vy: 0,
    w,
    h,
    mode: 'walk',
    hp: kind === 'chaser-bot' ? CHASER_HP : 1,
    age: 0,
    windup: 0,
    baseY: y,
    baseX: x,
    batState: 'hover',
    batTimer: 0,
    batTargetX: 0,
    batTargetY: 0,
    batEchoes: [],
    slimeState: 'rest',
    slimeTimer: 0,
    slimeFromX: x,
    slimeFromY: y,
    slimeTargetX: x,
    slimeTargetY: y,
    slimeNext: false,
    slimeNextX: x,
    slimeNextY: y,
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
 * A Glow-Bat that is announcing or diving is unstompable: it is the attack, so any touch while it
 * announces or dives hurts from any direction. In its pause and while it hovers or flies back in the
 * open it follows the normal flyer convention (a fresh approach wind-up; see `stepEnemies`).
 */
export function stomps(player: Box, playerVy: number, e: Enemy): boolean {
  if (e.kind === 'spike-beetle') return false
  if (e.kind === 'glow-bat' && (e.batState === 'announce' || e.batState === 'dive')) return false
  // A squashed Mirror-Slime is a flat puddle: landing on it is not a stomp — no bounce, no score, and
  // its re-form timer keeps running rather than restarting.
  if (e.kind === 'mirror-slime' && e.slimeState === 'squashed') return false
  return landsOnTop(player, playerVy, e)
}

/**
 * The nearest of Pip and the Echoes within CHASER_RANGE, or null when both are out of reach. A
 * Chaser-Bot aims at the centre of the nearer box, which is what lets an Echo decoy it.
 */
export function chaserTarget(e: Enemy, player: Box, echoes: readonly Box[]): Box | null {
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

/**
 * The nearest Echo within `GLOW_BAT_RANGE` that the bat has not already dived at, or null. Distance
 * is centre to centre; ties go to the later Echo in the list (the newer placement), deterministically.
 * Only the Echo matters — Pip is never a target, so without an Echo in range the bat never dives.
 * Every Echo the bat has locked is remembered, so two Echoes alive draw one dive each, never a loop.
 */
export function glowBatTarget(e: Enemy, echoes: readonly Box[]): Box | null {
  const cx = e.x + e.w / 2
  const cy = e.y + e.h / 2
  let best: Box | null = null
  let bestDist = GLOW_BAT_RANGE
  for (let i = 0; i < echoes.length; i++) {
    const b = echoes[i]
    if (e.batEchoes.includes(b)) continue
    const d = Math.hypot(b.x + b.w / 2 - cx, b.y + b.h / 2 - cy)
    if (d <= bestDist) {
      best = b
      bestDist = d
    }
  }
  return best
}

/**
 * The top edge of the first surface a falling player would land on at or below `fromY` under a box
 * `w` wide centred on `cx` — a solid tile, or a one-way tile whose top is at or below `fromY` — or
 * null when the column is open all the way down. One-way tiles count because a warping Pip lands on
 * them, so the bat's dive spot and the slime's leap have to be where he would land; a one-way tile
 * whose top is above `fromY` (an Echo just below a one-way floor) is under the spot, not beneath it,
 * and does not catch a fall from there. Read once at lock, never per frame.
 */
export function surfaceBelow(map: TileMap, cx: number, w: number, fromY: number): number | null {
  const c0 = Math.floor((cx - w / 2) / TILE)
  const c1 = Math.floor((cx + w / 2 - EPS) / TILE)
  for (let row = Math.floor(fromY / TILE); row < map.rows; row++) {
    for (let col = c0; col <= c1; col++) {
      const ch = tileAt(map, col, row)
      if (isSolid(ch)) return row * TILE
      if (isOneWay(ch) && row * TILE >= fromY) return row * TILE
    }
  }
  return null
}

/**
 * One frame of the Glow-Bat's loop. Pure state on the enemy, no clock and no random source:
 *
 *   hover    hangs at its home (baseX, baseY) until an Echo is in range. It then locks the Echo's
 *            spot as the dive spot — the Echo's top-centre column down to the first solid or
 *            one-way surface beneath it, where a Pip warping back to that Echo would land — fixed
 *            from here on so a player can bait the dive and step away. The Echo is remembered, so
 *            each Echo draws exactly one dive however many are alive.
 *   announce GLOW_BAT_ANNOUNCE_F frames of telegraph at the home, the visible glow and pose change.
 *            Touching the bat while it announces or dives always hurts; it cannot be stomped.
 *   dive     flies a straight line at GLOW_BAT_DIVE_SPEED from its place to the locked spot;
 *            terrain stops it early. Still unstompable: contact hurts from any direction.
 *   recover  GLOW_BAT_RECOVER_F frames of clear pause at the spot; a stomp is allowed again and the
 *            contact wind-up starts fresh (it was cleared on the dive's last frame).
 *   return   flies home through terrain at GLOW_BAT_RETURN_SPEED, so a wall between the spot and
 *            its place never traps it in `return`; while its box is inside a wall it can neither hurt
 *            Pip nor be stomped, and any wind-up is cleared. Then it hovers again, ready for the
 *            next Echo.
 */
export function stepGlowBat(e: Enemy, echoes: readonly Box[], map: TileMap): void {
  switch (e.batState) {
    case 'hover': {
      e.vx = 0
      e.vy = 0
      // Forget locks whose Echo is gone, so the bat does not hold dead references forever.
      let kept = 0
      for (let i = 0; i < e.batEchoes.length; i++) {
        const b = e.batEchoes[i]
        if (echoes.includes(b)) e.batEchoes[kept++] = b
      }
      e.batEchoes.length = kept
      const target = glowBatTarget(e, echoes)
      if (target !== null) {
        e.batEchoes.push(target)
        const cx = target.x + target.w / 2
        e.batTargetX = cx
        // With no surface below the Echo, the bat dives to the Echo's own height.
        e.batTargetY = (surfaceBelow(map, cx, e.w, target.y) ?? target.y) - e.h / 2
        e.batState = 'announce'
        e.batTimer = 0
      }
      return
    }
    case 'announce': {
      e.batTimer += 1
      if (e.batTimer >= GLOW_BAT_ANNOUNCE_F) {
        e.batState = 'dive'
        e.batTimer = 0
      }
      return
    }
    case 'dive': {
      e.batTimer += 1
      const dx = e.batTargetX - (e.x + e.w / 2)
      const dy = e.batTargetY - (e.y + e.h / 2)
      const dist = Math.hypot(dx, dy)
      if (dist <= GLOW_BAT_DIVE_SPEED) {
        e.x = e.batTargetX - e.w / 2
        e.y = e.batTargetY - e.h / 2
        e.vx = 0
        e.vy = 0
        e.batState = 'recover'
        e.batTimer = 0
        return
      }
      const stepX = (dx / dist) * GLOW_BAT_DIVE_SPEED
      const stepY = (dy / dist) * GLOW_BAT_DIVE_SPEED
      const moved = moveBox(enemyBox(e), stepX, stepY, map)
      e.x = moved.x
      e.y = moved.y
      e.vx = stepX
      e.vy = stepY
      if (moved.hitLeft || moved.hitRight || moved.hitTop || moved.hitBottom) {
        e.vx = 0
        e.vy = 0
        e.batState = 'recover'
        e.batTimer = 0
      }
      return
    }
    case 'recover': {
      e.batTimer += 1
      e.vx = 0
      e.vy = 0
      if (e.batTimer >= GLOW_BAT_RECOVER_F) {
        e.batState = 'return'
        e.batTimer = 0
      }
      return
    }
    case 'return': {
      e.batTimer += 1
      const dx = e.baseX - e.x
      const dy = e.baseY - e.y
      const dist = Math.hypot(dx, dy)
      if (dist <= GLOW_BAT_RETURN_SPEED) {
        e.x = e.baseX
        e.y = e.baseY
        e.vx = 0
        e.vy = 0
        e.batState = 'hover'
        e.batTimer = 0
        return
      }
      // It flies home through terrain, so a wall between the spot and its place never traps it in
      // `return`: it always gets back to its place and is ready again.
      const stepX = (dx / dist) * GLOW_BAT_RETURN_SPEED
      const stepY = (dy / dist) * GLOW_BAT_RETURN_SPEED
      e.x += stepX
      e.y += stepY
      e.vx = stepX
      e.vy = stepY
      return
    }
  }
}

/**
 * Where a Mirror-Slime leaping to the spot Pip warped away from lands, as its top-left. `from` is
 * Pip's box at the warp (the spot he warped away from).
 *
 * The landing box is `w` wide (the slime's 16 px, which overhangs Pip's 12 px by 2 px a side) centred
 * on the departure column, then shifted horizontally out of any wall that only the overhang touches:
 * beside a wall it lands flush against the wall, and beside a block it lands on the floor below Pip
 * rather than perched on the block's top. The surface is the first solid or one-way top at or below
 * the departure's feet under the shifted box (the shared `surfaceBelow`), so a one-way floor counts
 * as ground. Null when there is no ground below the departure, the box is pinched between walls on
 * both sides, or the landing body would sit inside a wall. Read once at the warp.
 */
export function mirrorSlimeLanding(
  map: TileMap,
  from: Box,
  w: number = MIRROR_SLIME_W,
): { x: number; y: number } | null {
  const h = MIRROR_SLIME_H
  const cx = from.x + from.w / 2
  const feetY = from.y + from.h
  // The ground under Pip's own column: if there is none, there is nothing below him to land on.
  const groundY = surfaceBelow(map, cx, from.w, feetY)
  if (groundY === null) return null
  const groundRow = Math.floor(groundY / TILE)
  let x = cx - w / 2
  // The rows beside Pip: from the top of the slime's body at the departure down to just above the
  // ground under Pip. A solid or one-way tile there that overlaps the box but NOT Pip's own box is a
  // wall or a ledge beside him, and the box is shifted out of it — beside a one-way ledge the slime
  // lands on the floor below Pip, not on the ledge.
  const topRow = Math.floor((feetY - h) / TILE)
  const c0 = Math.floor(x / TILE)
  const c1 = Math.floor((x + w - EPS) / TILE)
  let shiftLeft = 0
  let shiftRight = 0
  for (let row = topRow; row < groundRow; row++) {
    for (let col = c0; col <= c1; col++) {
      const ch = tileAt(map, col, row)
      if (!isSolid(ch) && !isOneWay(ch)) continue
      const tileLeft = col * TILE
      const tileRight = tileLeft + TILE
      // Under Pip's own box: that is the ground below him, not a wall beside him.
      if (tileRight > from.x + EPS && tileLeft < from.x + from.w - EPS) continue
      if (tileLeft >= from.x + from.w - EPS) shiftLeft = Math.max(shiftLeft, x + w - tileLeft)
      else shiftRight = Math.max(shiftRight, tileRight - x)
    }
  }
  if (shiftLeft > 0 && shiftRight > 0) return null
  x = shiftLeft > 0 ? x - shiftLeft : x + shiftRight
  const surface = surfaceBelow(map, x + w / 2, w, feetY)
  if (surface === null) return null
  // The body occupies the tile row just above the surface (16 px tall): a solid tile there would
  // bury the slime, so there is no landing.
  const bodyRow = Math.floor((surface - EPS) / TILE)
  const b0 = Math.floor(x / TILE)
  const b1 = Math.floor((x + w - EPS) / TILE)
  for (let col = b0; col <= b1; col++) {
    if (isSolid(tileAt(map, col, bodyRow))) return null
  }
  return { x, y: surface - h }
}

/**
 * A Mirror-Slime squashed by a stomp or a shell: flat and harmless until it re-forms at home. A
 * slime already flat is left alone, so its re-form timer never restarts, and the wind-up it had
 * built is cleared so the full warning applies again once it is whole.
 */
function squashMirrorSlime(e: Enemy): void {
  if (e.slimeState === 'squashed') return
  e.slimeState = 'squashed'
  e.slimeTimer = 0
  e.vx = 0
  e.vy = 0
  e.windup = 0
}

/**
 * Lock the landing for the spot Pip just warped away from, if the slime can reach it: the departure
 * spot must be within `MIRROR_SLIME_RANGE` of the slime's centre and have a landing. While the slime
 * is leaping (`toNext`: a warp that arrived mid-leap) the range is measured from where it will land —
 * its locked target — not from its mid-air position, so the check does not depend on which leap frame
 * the warp fell on. Writes the pending spot when `toNext` is set, otherwise the live target.
 */
function lockMirrorSlime(e: Enemy, map: TileMap, warpFrom: Box, toNext: boolean): boolean {
  const cx = warpFrom.x + warpFrom.w / 2
  const cy = warpFrom.y + warpFrom.h / 2
  const refX = toNext ? e.slimeTargetX + e.w / 2 : e.x + e.w / 2
  const refY = toNext ? e.slimeTargetY + e.h / 2 : e.y + e.h / 2
  const d = Math.hypot(cx - refX, cy - refY)
  if (d > MIRROR_SLIME_RANGE) return false
  const landing = mirrorSlimeLanding(map, warpFrom, e.w)
  if (landing === null) return false
  if (toNext) {
    e.slimeNextX = landing.x
    e.slimeNextY = landing.y
    e.slimeNext = true
  } else {
    e.slimeTargetX = landing.x
    e.slimeTargetY = landing.y
  }
  return true
}

/**
 * One frame of the Mirror-Slime's loop. Pure state on the enemy, no clock and no random source:
 *
 *   rest      sits at its spot (wobbling, drawn by the renderer) until a warp moves Pip away from a
 *             spot within MIRROR_SLIME_RANGE of the slime. It locks the landing — the departure's
 *             column down to the ground below it — and starts to announce. A refused warp never
 *             reaches here: `warpFrom` is null on that frame.
 *   announce  MIRROR_SLIME_ANNOUNCE_F frames of visible telegraph, still sitting where it was. A
 *             second warp during the announce replaces the spot and restarts the announce.
 *   leap      follows a parabolic arc over MIRROR_SLIME_LEAP_F frames to the landing spot. A warp
 *             during the leap is remembered (the newest wins); the slime finishes this leap, then
 *             announces and leaps to the newest spot.
 *   rest      lands and sits there until the next warp (a plate under it is pressed while it sits).
 *   squashed  falls to the ground and lies flat there, harmless, for MIRROR_SLIME_REFORM_F frames,
 *             then re-forms at its home spot with a fresh wind-up.
 */
export function stepMirrorSlime(e: Enemy, map: TileMap, warpFrom: Box | null): void {
  switch (e.slimeState) {
    case 'rest': {
      e.vx = 0
      e.vy = 0
      if (warpFrom === null) return
      if (!lockMirrorSlime(e, map, warpFrom, false)) return
      e.slimeNext = false
      e.slimeState = 'announce'
      e.slimeTimer = 0
      return
    }
    case 'announce': {
      e.vx = 0
      e.vy = 0
      if (warpFrom !== null && lockMirrorSlime(e, map, warpFrom, false)) {
        e.slimeNext = false
        e.slimeTimer = 0
        return
      }
      e.slimeTimer += 1
      if (e.slimeTimer >= MIRROR_SLIME_ANNOUNCE_F) {
        e.slimeFromX = e.x
        e.slimeFromY = e.y
        e.slimeState = 'leap'
        e.slimeTimer = 0
      }
      return
    }
    case 'leap': {
      // A warp during the leap is not lost: remember its spot (the newest wins) and take it after
      // landing.
      if (warpFrom !== null) lockMirrorSlime(e, map, warpFrom, true)
      e.slimeTimer += 1
      const t = Math.min(e.slimeTimer / MIRROR_SLIME_LEAP_F, 1)
      const dx = e.slimeTargetX - e.slimeFromX
      const dy = e.slimeTargetY - e.slimeFromY
      e.x = e.slimeFromX + dx * t
      // A parabola through take-off and landing, apex MIRROR_SLIME_ARC_PX above the straight line.
      e.y = e.slimeFromY + dy * t - 4 * MIRROR_SLIME_ARC_PX * t * (1 - t)
      e.vx = dx / MIRROR_SLIME_LEAP_F
      e.vy = (dy - 4 * MIRROR_SLIME_ARC_PX * (1 - 2 * t)) / MIRROR_SLIME_LEAP_F
      if (e.slimeTimer >= MIRROR_SLIME_LEAP_F) {
        e.x = e.slimeTargetX
        e.y = e.slimeTargetY
        e.vx = 0
        e.vy = 0
        if (e.slimeNext) {
          e.slimeNext = false
          e.slimeTargetX = e.slimeNextX
          e.slimeTargetY = e.slimeNextY
          e.slimeState = 'announce'
        } else {
          e.slimeState = 'rest'
        }
        e.slimeTimer = 0
      }
      return
    }
    case 'squashed': {
      e.vx = 0
      // A slime stomped in mid-leap drops to the ground and lies flat there; one already on the
      // ground stays put (the floor stops the step every frame).
      e.vy = Math.min(e.vy + GRAVITY_FALL, MAX_FALL)
      const moved = moveBox(enemyBox(e), 0, e.vy, map)
      e.y = moved.y
      if (moved.hitBottom || moved.hitTop) e.vy = 0
      e.slimeTimer += 1
      if (e.slimeTimer >= MIRROR_SLIME_REFORM_F) {
        e.x = e.baseX
        e.y = e.baseY
        e.vx = 0
        e.vy = 0
        e.windup = 0
        e.slimeNext = false
        e.slimeState = 'rest'
        e.slimeTimer = 0
      }
      return
    }
  }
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

/**
 * Advance every enemy one fixed step and resolve what each did to Pip. Mutates the field.
 *
 * A carried shell is pinned above Pip's head and touches nothing. A sliding shell kills the walkers
 * it runs into and reverses off a wall. A stomp flattens a Gear-Goomba, turns a Steam-Turtle into a
 * resting shell, defeats a Gust-Wing, and costs a Chaser-Bot one of its two hit points; a Spike-Beetle
 * is spiked on top, so landing on it is a side hit. A Mirror-Slime is squashed and re-forms at home.
 *
 * `warpFrom` is Pip's box on the frame a warp succeeded (the spot he warped away from), or null on
 * every other frame — a refused warp passes null too, so only a real warp moves a slime.
 */
export function stepEnemies(
  field: EnemyField,
  player: Box,
  playerVy: number,
  map: TileMap,
  echoes: readonly Box[] = NO_ECHOES,
  warpFrom: Box | null = null,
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

    // A Glow-Bat runs its own loop: no gravity, hovering, announcing, diving at a locked Echo spot,
    // pausing and returning. It never targets Pip.
    if (e.kind === 'glow-bat') {
      e.age += 1
      stepGlowBat(e, echoes, map)
      continue
    }

    // A Mirror-Slime rests, leaps to the spot a warp left, rests there, or re-forms after a stomp.
    if (e.kind === 'mirror-slime') {
      e.age += 1
      stepMirrorSlime(e, map, warpFrom)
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

    e.age += 1
    // A Chaser-Bot steers at the nearest target this frame; with none in range it holds still.
    if (e.kind === 'chaser-bot') {
      const target = chaserTarget(e, player, echoes)
      e.vx = target === null ? 0 : Math.sign(target.x + target.w / 2 - (e.x + e.w / 2)) * CHASER_SPEED
    }

    e.vy = Math.min(e.vy + GRAVITY_FALL, MAX_FALL)
    const moved = moveBox(enemyBox(e), e.vx, e.vy, map)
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
      if (!overlaps(enemyBox(shell), enemyBox(other))) continue
      // A squashed slime re-forms at home instead of leaving the room uncompletable.
      if (other.kind === 'mirror-slime') squashMirrorSlime(other)
      else other.dead = true
    }
  }

  // --- 3. what each surviving enemy does to Pip, tested against its position this frame
  STOMPED.length = 0
  let hit = false

  for (const e of field.enemies) {
    if (e.dead || e.mode === 'carried') continue

    // A Glow-Bat flying home through terrain can neither hurt Pip nor be stomped while its box is
    // inside a wall: it is untouchable there, and once clear of the wall it is a normal flyer again.
    // Any wind-up it carried into the wall is dropped, so it cannot come out swinging.
    if (e.kind === 'glow-bat' && e.batState === 'return' && overlapsSolid(enemyBox(e), map)) {
      e.windup = 0
      continue
    }

    if (stomps(player, playerVy, e)) {
      STOMPED.push(e)
      if (e.kind === 'gear-goomba' || e.kind === 'gust-wing' || e.kind === 'glow-bat') e.dead = true
      else if (e.kind === 'mirror-slime') squashMirrorSlime(e)
      else if (e.kind === 'steam-turtle') toShell(e)
      else if (e.kind === 'chaser-bot') {
        e.hp -= 1
        if (e.hp <= 0) e.dead = true
      }
      continue
    }

    // A Glow-Bat announcing or diving is the attack itself: it cannot be stomped (see `stomps`) and
    // touching it anywhere hurts at once, from any direction — the announce is the telegraph, so the
    // contact needs no wind-up. Its wind-up is cleared on every announce and dive frame, so a wind-up
    // built while it hovered never carries into the pause or the way home: those start a fresh one.
    // In its pause, and while hovering or flying back in the open, it is a normal flyer: stompable
    // on top, and a contact hurts only once the approach wind-up has filled.
    if (e.kind === 'glow-bat' && (e.batState === 'announce' || e.batState === 'dive')) {
      e.windup = 0
      if (overlaps(player, enemyBox(e))) hit = true
      continue
    }

    // A resting shell is an object to pick up or kick, not a hazard — the caller handles it through
    // touchShell. Only a sliding shell hurts on contact.
    if (e.mode === 'shell') continue

    // A squashed Mirror-Slime is a flat puddle: harmless, and pressing nothing, until it re-forms.
    if (e.kind === 'mirror-slime' && e.slimeState === 'squashed') continue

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
