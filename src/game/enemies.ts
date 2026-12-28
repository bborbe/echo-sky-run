// Ground and flying enemies for World 1, from the game description § 4 and § 5. Pure: nothing here
// reads the DOM, a clock or a random source, so the level's own test and the browser drive the same
// rules.

import { groundUnder, moveBox, overlapsSolid, type Box } from '../physics/collision.ts'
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
/** Crate-Crab is wider than tall — a barrel lid on short legs; Hook-Gull is one tile square. */
export const CRATE_CRAB_W = 20
export const CRATE_CRAB_H = 16
export const HOOK_GULL_W = 16
export const HOOK_GULL_H = 16
export const GLOW_BAT_W = 16
export const GLOW_BAT_H = 16
export const MIRROR_SLIME_W = 16
export const MIRROR_SLIME_H = 16
/** A Royal Beetle is one tile square while its spikes are folded; raised, the spikes add the height below. */
export const ROYAL_BEETLE_W = 16
export const ROYAL_BEETLE_H = 16
export const ROYAL_BEETLE_SPIKES_PX = 20
export const ROYAL_BEETLE_RAISED_H = ROYAL_BEETLE_H + ROYAL_BEETLE_SPIKES_PX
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
/** A Royal Beetle patrols at the walkers' half-pixel step, turns at walls and at the end of its floor. */
export const ROYAL_BEETLE_SPEED = 0.5

/** The Dream-Eater's box, and its reach: the nearest Echo within this many px is sensed. */
export const DREAM_EATER_W = 16
export const DREAM_EATER_H = 16
/** The Dream-Eater's patrol speed, px/f — a Gear-Goomba's pace. */
export const DREAM_EATER_SPEED = 0.5
/** The speed it walks toward the Echo it senses, px/f. */
export const DREAM_EATER_CHASE_SPEED = 1
/** How far it senses an Echo, centre to centre, px. */
export const DREAM_EATER_SENSE_PX = 96
/** The highest an Echo's box may hang over its floor for it to be eaten, px: one tile. */
export const DREAM_EATER_REACH_PX = 16
/** Frames the closing ring takes to close round the Echo before it can be eaten. */
export const DREAM_EATER_RING_F = 30
/** Frames a Royal Beetle shakes with its spikes still folded before they push out, 18 f = 0.3 s. */
export const ROYAL_BEETLE_SHAKE_F = 18

// ---- Royal Chaser (world 5, level 5-2 § 5) -----------------------------------------------------
// A tower of a guard, 16 wide and 36 high (a crowned helmet): a passage three tiles high leaves 12 px
// over him and Pip is 14, so nobody gets over him there. He never leaves his floor.
/** His box: a crowned helmet, 36 high. */
export const ROYAL_CHASER_W = 16
export const ROYAL_CHASER_H = 36
/** The most he moves in one frame — Pip's best speed, so he is always right below his prey. */
export const ROYAL_CHASER_SPEED = 3
/** Frames he stands and turns when his target changes, 18 f = 0.3 s. */
export const ROYAL_CHASER_TURN_F = 18
/** Frames he stands at his start after a restart or a death, 30 f = 0.5 s. */
export const ROYAL_CHASER_STAND_F = 30
/** How close his centre must be to his aim to count as arrived and stand still (no float jitter). */
const ROYAL_CHASER_ARRIVE_PX = 0.01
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
/**
 * How far the Echo it is locked on to can move in one frame, in px, and still count as the same one.
 * A little over the fastest Echo; a second Echo further away starts a new lock-on.
 */
export const HOOK_GULL_SAME_ECHO_PX = 4
/** How far behind the middle of its Echo the dive aims, in px. The gull still meets the Echo's box. */
export const HOOK_GULL_AIM_BACK_PX = 8
/** Longest dive, in frames, before the gull pulls up and returns to its hover. */
export const HOOK_GULL_DIVE_F = 100
/** How fast the gull flies back to its hover spot. */
export const HOOK_GULL_RETURN_SPEED = 1.5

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
  | 'crate-crab'
  | 'hook-gull'
  | 'glow-bat'
  | 'mirror-slime'
  | 'royal-beetle'
  | 'royal-chaser'
  | 'dream-eater'
/** The Royal Beetle's phase: walking while a lamp burns, shaking when the last goes out, spikes up. */
export type RoyalBeetleState = 'walk' | 'shake' | 'spiked'
/**
 * The Royal Chaser's state (level 5-2 § 6): `home` asleep at his start (Pip is in another room),
 * `stand` the 30 f he stands after a restart or a death, `hunt` rolling after Pip, `ghost` rolling
 * after the room's ghost, and `turn` the 18 f he stands and turns when his target changes.
 */
export type RoyalChaserState = 'home' | 'stand' | 'hunt' | 'ghost' | 'turn'
/** What the Royal Chaser is doing, for the picture: the names the Crown look uses. */
export type RoyalChaserLook = 'stand' | 'roll' | 'turn' | 'reach' | 'lookUp'
/** Who he is after: Pip, or the newest ghost while the room's lamp is dark and the ghost is out. */
export type RoyalChaserPrey = 'pip' | 'ghost'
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
  /**
   * A shell Pip has just kicked or thrown has not yet been clear of him sideways: it starts over him,
   * so it cannot hurt him until its x range has once left his, whatever the height. A gap above his
   * head is not clearance — falling Pip outruns the shell and it drops back into him. Cleared on the
   * first frame the two x ranges do not overlap; from then on it hurts exactly as any other sliding
   * shell. Optional so a hand-built fixture of another kind need not carry it; `createEnemy` always
   * sets it.
   */
  ownThrow?: boolean
  /** The Gust-Wing's path centre, the Glow-Bat's home top edge and the Hook-Gull's hover height; every other enemy ignores it. */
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
  /** Hook-Gull: where the Echo it is locked on to was on the last frame of the lock-on. */
  lockX?: number
  lockY?: number
  /**
   * Royal Beetle: its phase against the room's Echo lamps. `walk` while a lamp burns (or in a room
   * without a limit), `shake` for ROYAL_BEETLE_SHAKE_F frames once the last lamp goes out, then
   * `spiked` until the lamps are lit again. Every other enemy ignores it.
   */
  royalState?: RoyalBeetleState
  /** Royal Beetle: frames spent shaking in the current `shake` phase. */
  royalTimer?: number
  /** Royal Chaser: his state (see `RoyalChaserState`). Every other enemy ignores it. */
  chaserState?: RoyalChaserState
  /** Royal Chaser: frames spent in `turn` (0..17) or `stand` (0..29). */
  chaserTimer?: number
  /** Royal Chaser: who he is after this frame. */
  chaserPrey?: RoyalChaserPrey
  /** Royal Chaser: the picture he is in this frame — the Crown look's own names. */
  chaserLook?: RoyalChaserLook
  /** Royal Chaser: how far he moved this frame in px; 0 when he stood still (rule 9: only then a plate presses). */
  chaserWay?: number
  /** Royal Chaser: the side his prey is on, +1 right or -1 left (which way he faces). */
  chaserDir?: number
  /** Royal Chaser: his floor's left and right edges in px, found at load (rule 2). */
  chaserFloorLeft?: number
  chaserFloorRight?: number
  /** Royal Chaser: his floor at load, kept so a restart restores it after a lift carried him down. */
  chaserFloorHomeLeft?: number
  chaserFloorHomeRight?: number
  /** Royal Chaser: the room index that holds his start cell; awake only while Pip is in it (rule 3). */
  chaserRoom?: number
  /** Royal Chaser: the last room he is awake in; `chaserRoom` itself unless later rooms keep him (`keepsChaser`). */
  chaserLastRoom?: number
  /** Dream-Eater: the Echo whose closing ring is running, or null. Every other enemy ignores it. */
  eaterEcho?: EchoBox | null
  /** Dream-Eater: frames the closing ring has run (0 when it is not closing on an Echo). */
  eaterRing?: number
  /** Dream-Eater: the side it faces and walks, +1 right or -1 left. */
  eaterDir?: -1 | 1
  /** Set the frame the enemy leaves play; the field drops it before returning. */
  dead: boolean
}

export interface EnemyField {
  enemies: Enemy[]
  /** The shell Pip carries, or null. A reference, not an index: the list is filtered every frame. */
  carried: Enemy | null
}

/** A deck as `sendEnemiesHome` reads it: where it is now, and the column it started in. */
export interface DeckPlace {
  readonly x: number
  readonly y: number
  readonly spec: { readonly col: number }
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
  /** True when Pip touched a guarding Hook-Gull. The caller throws him down. */
  readonly knocked: boolean
  /** True when a Royal Chaser touched Pip: the room restarts at its flag, counted like a death. */
  readonly caught: boolean
  /** The Echoes a Dream-Eater ate this frame; the caller drops them from the Echo field. */
  readonly eaten: EchoBox[]
}

/**
 * The frame's enemy events, reused. The performance budget allows no per-frame allocation, and the
 * caller reads the events before the next step overwrites them.
 */
const STOMPED: Enemy[] = []
const EATEN: EchoBox[] = []
const EVENTS: { stomped: Enemy[]; hit: boolean; knocked: boolean; caught: boolean; eaten: EchoBox[] } = {
  stomped: STOMPED,
  hit: false,
  knocked: false,
  caught: false,
  eaten: EATEN,
}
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
    case 'glow-bat':
      return { w: GLOW_BAT_W, h: GLOW_BAT_H }
    case 'mirror-slime':
      return { w: MIRROR_SLIME_W, h: MIRROR_SLIME_H }
    case 'royal-beetle':
      return { w: ROYAL_BEETLE_W, h: ROYAL_BEETLE_H }
    case 'royal-chaser':
      return { w: ROYAL_CHASER_W, h: ROYAL_CHASER_H }
    case 'dream-eater':
      return { w: DREAM_EATER_W, h: DREAM_EATER_H }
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
    case 'royal-beetle':
      return ROYAL_BEETLE_SPEED
    case 'royal-chaser':
      // It steers itself at the target every frame (rule 5); it never walks at a fixed speed.
      return 0
    case 'dream-eater':
      return DREAM_EATER_SPEED
    case 'hook-gull':
    case 'glow-bat':
    case 'mirror-slime':
      // The gull and the bat hang in place until an Echo is in range; the slime rests until a warp moves it.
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
    // A Hook-Gull hovers, a Glow-Bat hangs and a Mirror-Slime rests; every other kind starts moving toward `dir`.
    vx: speed === 0 ? 0 : dir * speed,
    vy: 0,
    w,
    h,
    mode: 'walk',
    hp: kind === 'chaser-bot' ? CHASER_HP : 1,
    age: 0,
    windup: 0,
    ownThrow: false,
    baseY: y,
    eaterEcho: null,
    eaterRing: 0,
    eaterDir: dir,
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
    royalState: 'walk',
    royalTimer: 0,
    chaserState: 'home',
    chaserTimer: 0,
    chaserPrey: 'pip',
    chaserLook: 'stand',
    chaserWay: 0,
    chaserDir: -1,
    chaserFloorLeft: x,
    chaserFloorRight: x + w,
    chaserRoom: 0,
    dead: false,
  }
}

/** The enemy's collision box. */
export function enemyBox(e: Enemy): Box {
  return { x: e.x, y: e.y, w: e.w, h: e.h }
}

/** How far over its head a gull that guards its place reaches, in px: nobody slips by between it and a ceiling. */
const GULL_GUARD_TOP_PX = 4

/** What a guarding gull hits while it hovers: its own box and a little over it. */
function guardBox(e: Enemy): Box {
  return { x: e.x, y: e.y - GULL_GUARD_TOP_PX, w: e.w, h: e.h + GULL_GUARD_TOP_PX }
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
 * A diving Hook-Gull is unstompable for the same reason; hovering, locked on or flying home it can
 * be stomped — except under `gullGuards`, where the one hovering at its place cannot.
 */
export function stomps(player: Box, playerVy: number, e: Enemy, gullGuards = false): boolean {
  if (e.kind === 'spike-beetle') return false
  // A raised Royal Beetle hurts from every side at once: nothing lands on it. While it shakes a
  // landing only bounces Pip off (it is not killed), and walking it is an ordinary walker.
  if (e.kind === 'royal-beetle') return (e.royalState ?? 'walk') !== 'spiked' && landsOnTop(player, playerVy, e)
  // The Royal Chaser has no health and cannot be stomped: touching him anywhere catches (rule 6).
  if (e.kind === 'royal-chaser') return false
  if (e.kind === 'glow-bat' && (e.batState === 'announce' || e.batState === 'dive')) return false
  if (e.kind === 'hook-gull' && ((e.dive ?? 0) > 0 || (gullGuards && gullAtHome(e)))) return false
  // A squashed Mirror-Slime is a flat puddle: landing on it is not a stomp — no bounce, no score, and
  // its re-form timer keeps running rather than restarting.
  if (e.kind === 'mirror-slime' && e.slimeState === 'squashed') return false
  return landsOnTop(player, playerVy, e)
}

/** True while a Hook-Gull hovers at its place: not diving and not on the way back. */
export function gullAtHome(e: Enemy): boolean {
  return (e.dive ?? 0) === 0 && Math.abs(e.x - (e.homeX ?? e.x)) <= 0.01 && Math.abs(e.y - e.baseY) <= 0.01
}

/** How close to the respawn point an enemy counts as standing on it: as far as a Chaser-Bot notices Pip. */
export const RESPAWN_CLEAR_PX = CHASER_RANGE

/**
 * Send every enemy close to a respawn point back to where it started, as it started. An enemy that followed
 * Pip to a flag, or walked there, would otherwise take a life again as he appears, over and over, with no key
 * pressed. One further away is left as it is. `(x, y)` is the middle of the Pip who appears; `decks` is the
 * moving cargo, for a crab that lives on a deck. A resting or carried shell hurts nobody and stays.
 *
 * Its hit points are kept, so a stomp is not undone. An enemy whose own start is close to the flag goes there
 * too, and comes to him from there as it does when the level begins.
 */
export function sendEnemiesHome(field: EnemyField, x: number, y: number, decks: readonly DeckPlace[] = []): void {
  for (const e of field.enemies) {
    if (e.mode !== 'walk') continue
    // A Royal Chaser is put back by `resetRoyalChasers`, which keeps the floor and room found at
    // load; `createEnemy` here would wipe them.
    if (e.kind === 'royal-chaser') continue
    if (Math.hypot(e.x + e.w / 2 - x, e.y + e.h / 2 - y) > RESPAWN_CLEAR_PX) continue
    Object.assign(e, createEnemy(e.kind, e.baseX, e.baseY), { hp: e.hp })
    const deck = e.home === undefined || e.home === ON_LAND ? undefined : decks[e.home]
    // Its start is a place on its deck, wherever that deck has moved to since.
    if (deck === undefined) continue
    e.x += deck.x - deck.spec.col * TILE
    e.y = deck.y - e.h
  }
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

/** How far short of its aim a dive must end to have been stopped by the rock, in px. */
const GLOW_BAT_SHORT_PX = 8

/**
 * True through the pause of a Glow-Bat that flew into rock. A dive that got where it was going ends on its aim.
 * Only the picture and the sound of it ask; no rule does.
 */
export function glowBatCrashed(e: Enemy): boolean {
  if (e.kind !== 'glow-bat' || e.batState !== 'recover' || e.dead) return false
  return Math.hypot(e.batTargetX - (e.x + e.w / 2), e.batTargetY - (e.y + e.h / 2)) > GLOW_BAT_SHORT_PX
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
  // Any wind-up built while it walked is dropped with the walk, so the shell starts with an empty timer.
  e.windup = 0
  e.ownThrow = false
}

/** A shell is a projectile; a Chaser-Bot's plating shrugs it off (it is weak only to stomps and fire). */
function shellProof(kind: EnemyKind): boolean {
  return kind === 'chaser-bot' || kind === 'royal-chaser'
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
 * Frames until a dive at HOOK_GULL_DIVE_SPEED meets a point that starts `dx`, `dy` away and moves at `vx`
 * along x: the first positive root of `|(dx + vx·t, dy)| = speed·t`. A faster point that runs away is never
 * met; the gull then aims where it will be after the time it would take to fly to where it is now.
 */
export function hookGullMeetF(dx: number, dy: number, vx: number): number {
  const s = HOOK_GULL_DIVE_SPEED
  const a = vx * vx - s * s
  const b = 2 * dx * vx
  const c = dx * dx + dy * dy
  if (a === 0) {
    if (b < 0) return -c / b
  } else {
    const disc = b * b - 4 * a * c
    if (disc >= 0) {
      // For a slower point this is the one positive root, for a faster one that closes in the earlier one.
      const t = (-b - Math.sqrt(disc)) / (2 * a)
      if (t >= 0) return t
    }
  }
  return Math.sqrt(c) / s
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
  // The meeting point of a dive and a steady horizontal Echo, taken a little behind the Echo's middle:
  // a rider drifts to the back of his Echo, and a dive at the very middle passes in front of him. The
  // Echoes move before the gull in a step, so on the dive's frame k the Echo has made k - 1 moves.
  const aim = ex - evx - Math.sign(evx) * HOOK_GULL_AIM_BACK_PX
  e.targetX = aim + evx * hookGullMeetF(aim - gx, ey - gy, evx)
  e.targetY = ey
  // Another Echo came nearer: the warning starts again, so nobody is dived at after another one's.
  const same = Math.hypot(target.x - (e.lockX ?? target.x), target.y - (e.lockY ?? target.y)) <= HOOK_GULL_SAME_ECHO_PX
  const lock = same ? (e.lock ?? 0) : 0
  e.lockX = target.x
  e.lockY = target.y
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

/** A Royal Beetle's box with its spikes raised, filled in place per probe. */
const RAISED_BOX = { x: 0, y: 0, w: ROYAL_BEETLE_W, h: ROYAL_BEETLE_RAISED_H }
/** A raised Royal Beetle's touch box, 1 px over its body so standing flush against it counts as touching. */
const SPIKED_TOUCH = { x: 0, y: 0, w: 0, h: 0 }

/**
 * One frame of a Royal Beetle: walks at ROYAL_BEETLE_SPEED and turns at walls and where its floor ends,
 * so it never walks off. While a lamp burns it is an ordinary walker. When the room's last lamp goes
 * out it stops for ROYAL_BEETLE_SHAKE_F frames (a landing then only bounces Pip off), and the spikes
 * push out: 20 px taller, hurting from every side at once and solid to Pip, walking on. They fold
 * again only when a lamp burns. The spikes wait while Pip is still inside the raised box.
 */
function stepRoyalBeetle(e: Enemy, player: Box, map: TileMap, lampsOut: boolean, waitWide = false): void {
  const state = e.royalState ?? 'walk'
  if (!lampsOut) {
    if (state !== 'walk') {
      // Folds at once in the sim (the golden replays' frames stay as they were); the renderer shows
      // the fold (the shake picture for a few frames) when it sees spiked -> walk.
      e.royalState = 'walk'
      e.royalTimer = 0
      e.h = ROYAL_BEETLE_H
      e.y += ROYAL_BEETLE_SPIKES_PX
    }
  } else if (state === 'walk') {
    e.royalState = 'shake'
    e.royalTimer = 0
  } else if (state === 'shake') {
    if ((e.royalTimer ?? 0) < ROYAL_BEETLE_SHAKE_F) e.royalTimer = (e.royalTimer ?? 0) + 1
    if ((e.royalTimer ?? 0) >= ROYAL_BEETLE_SHAKE_F) {
      // The waiting box: the raised box, 2 px wider on each side where the level asks for it
      // (`beetleWaitWide`), so a ride at 1 px/f is not pricked from behind as Pip's box leaves it.
      RAISED_BOX.x = e.x - (waitWide ? 2 : 0)
      RAISED_BOX.w = e.w + (waitWide ? 4 : 0)
      RAISED_BOX.y = e.y - ROYAL_BEETLE_SPIKES_PX
      if (!overlaps(player, RAISED_BOX)) {
        e.royalState = 'spiked'
        e.h = ROYAL_BEETLE_RAISED_H
        e.y -= ROYAL_BEETLE_SPIKES_PX
      }
    }
  }
  if (e.royalState === 'shake') return
  if (e.vy === 0) {
    // Turn at the end of its floor, as the Crate-Crab does: it never walks off.
    const ahead = e.vx > 0 ? e.x + e.w + 0.01 : e.x - 0.01
    if (!isSolid(tileAt(map, Math.floor(ahead / TILE), Math.floor((e.y + e.h) / TILE)))) e.vx = -e.vx
  }
  if (e.royalState === 'spiked') {
    // Raised, it turns away from Pip as from a wall: the solid body never walks over him.
    const nextX = e.x + e.vx
    if (
      nextX + e.w > player.x + EPS &&
      nextX < player.x + player.w - EPS &&
      e.y + e.h > player.y + EPS &&
      e.y < player.y + player.h - EPS
    ) {
      e.vx = -e.vx
    }
  }
  e.vy = Math.min(e.vy + GRAVITY_FALL, MAX_FALL)
  const moved = moveBox(enemyBox(e), e.vx, e.vy, map)
  e.x = moved.x
  e.y = moved.y
  if (moved.hitLeft || moved.hitRight) e.vx = -Math.sign(e.vx) * ROYAL_BEETLE_SPEED
  if (moved.hitTop || moved.hitBottom) e.vy = 0
  if (e.y > map.rows * TILE) e.dead = true
}

/**
 * The Royal Chaser's floor (rule 2): the run of solid tiles under him, found once at load, from the
 * first wall, edge or one-tile step on the left to the first on the right. A column belongs to the
 * floor when it has a solid tile under his feet and nothing solid in the three cells his 36 px body
 * fills above it. Returns the floor's edges in px.
 */
export function royalChaserFloor(
  map: TileMap,
  x: number,
  y: number,
  w: number,
  h: number,
  cargo: readonly { readonly x: number; readonly y: number; readonly w: number; readonly passing?: boolean }[] = [],
): { left: number; right: number } {
  const floorRow = Math.round((y + h) / TILE)
  const start = Math.floor((x + w / 2) / TILE)
  // A piece of cargo resting flush with the floor (a lift at its home) is floor too: his run crosses it.
  const cargoFloor = (col: number): boolean => {
    const centre = (col + 0.5) * TILE
    for (let i = 0; i < cargo.length; i++) {
      const c = cargo[i]
      if (c.passing === true || Math.abs(c.y - floorRow * TILE) > 0.01) continue
      if (centre > c.x && centre < c.x + c.w) return true
    }
    return false
  }
  const stands = (col: number): boolean => {
    if (!isSolid(tileAt(map, col, floorRow)) && !cargoFloor(col)) return false
    for (let row = floorRow - 1; row >= floorRow - 3; row--) if (isSolid(tileAt(map, col, row))) return false
    return true
  }
  if (!stands(start)) return { left: x, right: x + w }
  let left = start
  let right = start
  while (stands(left - 1)) left -= 1
  while (stands(right + 1)) right += 1
  return { left: left * TILE, right: (right + 1) * TILE }
}

/**
 * Put every Royal Chaser back at his start, after Pip as his target, standing for
 * ROYAL_CHASER_STAND_F frames (rule 8: restart or death). His floor and room stay as found at load.
 */
export function resetRoyalChasers(field: EnemyField): void {
  for (const e of field.enemies) {
    if (e.kind !== 'royal-chaser') continue
    e.x = e.baseX
    e.y = e.baseY
    e.vx = 0
    e.vy = 0
    if (e.chaserFloorHomeLeft !== undefined) e.chaserFloorLeft = e.chaserFloorHomeLeft
    if (e.chaserFloorHomeRight !== undefined) e.chaserFloorRight = e.chaserFloorHomeRight
    e.chaserState = 'stand'
    e.chaserTimer = 0
    e.chaserPrey = 'pip'
    e.chaserLook = 'stand'
    e.chaserWay = 0
    e.chaserDir = -1
  }
}

/**
 * One frame of the Royal Chaser (level 5-2 § 5):
 *
 *   home   asleep at his start while Pip is in another room (rule 3); awake, he wakes to `hunt`.
 *   stand  the ROYAL_CHASER_STAND_F frames he stands after a restart or a death (rule 8).
 *   turn   ROYAL_CHASER_TURN_F frames he stands and turns when his target changes (rule 5).
 *   hunt   every frame `x += clamp(targetCentre - ownCentre, -3, +3)`, clamped to his floor, after
 *          Pip (rule 4, 5).
 *   ghost  the same, after the newest ghost while the room's lamp is dark and the ghost is out: he
 *          never looks at a ghost while a lamp still burns (rule 4).
 *
 * He has no gravity and never leaves his floor: `y` stays at his start. `chaserWay` is how far he
 * moved this frame, and 0 when he stood still — the plate rule (rule 9) reads it.
 */
function stepRoyalChaser(
  e: Enemy,
  player: Box,
  echoes: readonly EchoBox[],
  lampsOut: boolean,
  room: number,
): void {
  // Rule 3: awake only while Pip is in the room that holds his start cell, or in a later one that keeps
  // him; otherwise at his start.
  // A Chaser whose floor is no longer the one found at load (a lift carried him down, 5-2 step 2b)
  // never leaves that floor (rule 2), so he stays down there: whoever falls in meets him.
  const firstRoom = e.chaserRoom ?? 0
  const lastRoom = e.chaserLastRoom ?? firstRoom
  if (room < firstRoom || room > lastRoom) {
    const offHomeFloor = e.chaserFloorLeft !== e.chaserFloorHomeLeft || e.chaserFloorRight !== e.chaserFloorHomeRight
    if (!offHomeFloor) {
      e.x = e.baseX
      e.y = e.baseY
    }
    e.vx = 0
    e.vy = 0
    e.chaserState = 'home'
    e.chaserTimer = 0
    e.chaserPrey = 'pip'
    e.chaserLook = 'stand'
    e.chaserWay = 0
    return
  }
  const state = e.chaserState ?? 'home'
  // Rule 4: Pip, unless the room's ghost is out and alive — then the newest ghost. That holds in every room
  // he is awake in, the ride of 5-2 step 4 included: while Pip rides the ghost, he runs along below it.
  const ghost = lampsOut && echoes.length > 0 ? echoes[echoes.length - 1] : null
  const prey: RoyalChaserPrey = ghost !== null ? 'ghost' : 'pip'
  const target: Box = ghost ?? player
  const targetCentre = target.x + target.w / 2
  const ownCentre = e.x + e.w / 2

  if (state === 'home') {
    e.chaserState = 'hunt'
    e.chaserTimer = 0
    e.chaserPrey = prey
  }
  if (e.chaserState === 'stand') {
    e.vx = 0
    e.chaserWay = 0
    e.chaserLook = 'stand'
    const timer = e.chaserTimer ?? 0
    if (timer < ROYAL_CHASER_STAND_F) {
      e.chaserTimer = timer + 1
      return
    }
    e.chaserState = 'hunt'
    e.chaserTimer = 0
    e.chaserPrey = prey
    // The 30 frames are over: he starts after his prey this frame.
  }
  if (e.chaserState !== 'turn' && e.chaserPrey !== prey) {
    // Rule 5: the target changed — stand and turn for ROYAL_CHASER_TURN_F frames.
    e.chaserPrey = prey
    e.chaserState = 'turn'
    e.chaserTimer = 1
    e.chaserWay = 0
    e.vx = 0
    e.chaserDir = targetCentre >= ownCentre ? 1 : -1
    e.chaserLook = 'turn'
    return
  }
  if (e.chaserState === 'turn') {
    e.vx = 0
    e.chaserWay = 0
    e.chaserLook = 'turn'
    e.chaserDir = targetCentre >= ownCentre ? 1 : -1
    // The target changed again while he turns: the 18 frames start over, so he never sets off after
    // the old one and turns twice.
    const timer = e.chaserPrey === prey ? (e.chaserTimer ?? 0) : 0
    e.chaserPrey = prey
    if (timer < ROYAL_CHASER_TURN_F) {
      e.chaserTimer = timer + 1
      return
    }
    e.chaserState = prey === 'ghost' ? 'ghost' : 'hunt'
    e.chaserTimer = 0
    // The 18 frames are over: he starts after his prey this frame.
  }
  // Rule 5: every frame x += clamp(targetCentre - ownCentre, -3, +3), clamped to his floor.
  let delta = targetCentre - ownCentre
  if (Math.abs(delta) < ROYAL_CHASER_ARRIVE_PX) delta = 0
  let nx = e.x + Math.max(-ROYAL_CHASER_SPEED, Math.min(ROYAL_CHASER_SPEED, delta))
  const left = e.chaserFloorLeft ?? e.x
  const right = (e.chaserFloorRight ?? e.x + e.w) - e.w
  if (nx < left) nx = left
  if (nx > right) nx = right
  e.chaserWay = nx - e.x
  e.x = nx
  e.vx = e.chaserWay
  if (e.chaserWay !== 0) e.chaserDir = e.chaserWay > 0 ? 1 : -1
  e.chaserState = prey === 'ghost' ? 'ghost' : 'hunt'
  e.chaserTimer = 0
  // The picture: rolling while he moves; standing still he reaches for his prey at his own height,
  // and looks up when the prey is over his head (Pip on the grating above him).
  if (e.chaserWay !== 0) e.chaserLook = 'roll'
  else if (target.y + target.h <= e.y + 2) e.chaserLook = 'lookUp'
  else e.chaserLook = 'reach'
}

/** True when the tile is floor for a walker: a solid tile or a one-way board (a belt is solid and carries it not). */
function floorAt(map: TileMap, col: number, row: number): boolean {
  const ch = tileAt(map, col, row)
  return isSolid(ch) || isOneWay(ch)
}

/**
 * One frame of a Dream-Eater: patrols at 0.5 px/f and turns at walls and floor ends like a walker;
 * senses the nearest Echo within DREAM_EATER_SENSE_PX and walks toward its column at 1 px/f. An Echo
 * whose board's underside hangs at most DREAM_EATER_REACH_PX over its floor is in reach: the closing
 * ring runs DREAM_EATER_RING_F frames — only while the eater stands on a floor — and the bite is
 * resolved after combat in `stepEnemies`, on its post-move box, so a stomp or a shell on the closing
 * frame saves the Echo. An Echo too high is walked under but never rung. At the edge of its floor it
 * stands still while it wants an Echo, and turns round there only on patrol. One-way boards count as
 * floor; a belt is solid ground and does not carry it.
 */
function stepDreamEater(e: Enemy, map: TileMap, echoes: readonly EchoBox[]): void {
  e.age += 1
  // Standing on a floor at the start of the frame: not falling and a floor under its feet.
  const grounded = e.vy === 0 && floorAt(map, Math.floor((e.x + e.w / 2) / TILE), Math.floor((e.y + e.h) / TILE))
  const cx = e.x + e.w / 2
  const cy = e.y + e.h / 2
  let target: EchoBox | null = null
  let best = DREAM_EATER_SENSE_PX
  for (let i = 0; i < echoes.length; i++) {
    const b = echoes[i]
    const d = Math.hypot(b.x + b.w / 2 - cx, b.y + b.h / 2 - cy)
    if (d <= best) {
      best = d
      target = b
    }
  }
  // The Echo it was closing on is gone (faded, warped or eaten): the ring starts over.
  if (e.eaterEcho !== null && e.eaterEcho !== undefined && !echoes.includes(e.eaterEcho)) {
    e.eaterEcho = null
    e.eaterRing = 0
  }
  const floor = e.y + e.h
  // The reach is measured to the underside of the Echo's board: at most one tile over the floor.
  const gap = target === null ? Infinity : floor - (target.y + target.h)
  const inReach = target !== null && gap <= DREAM_EATER_REACH_PX && gap >= -target.h
  let dir: -1 | 0 | 1 = 0
  if (target !== null) {
    const off = target.x + target.w / 2 - cx
    dir = off > 0.5 ? 1 : off < -0.5 ? -1 : 0
    if (dir !== 0) e.eaterDir = dir
    if (inReach && grounded) {
      if (e.eaterEcho !== target) {
        e.eaterEcho = target
        e.eaterRing = 1
      } else {
        e.eaterRing = (e.eaterRing ?? 0) + 1
      }
    } else if (!inReach) {
      e.eaterEcho = null
      e.eaterRing = 0
    }
    e.vx = dir * DREAM_EATER_CHASE_SPEED
  } else {
    e.eaterEcho = null
    e.eaterRing = 0
    e.vx = (e.eaterDir ?? -1) * DREAM_EATER_SPEED
  }
  const footRow = Math.floor((e.y + e.h) / TILE)
  if (e.vy === 0 && e.vx !== 0) {
    const ahead = e.vx > 0 ? e.x + e.w + 0.01 : e.x - 0.01
    if (!floorAt(map, Math.floor(ahead / TILE), footRow)) {
      if (target === null) {
        // On patrol it turns at the edge; wanting an Echo it stands still at the edge, never jittering.
        e.eaterDir = ((e.eaterDir ?? -1) * -1) as -1 | 1
        e.vx = -e.vx
      } else {
        e.vx = 0
      }
    }
  }
  e.vy = Math.min(e.vy + GRAVITY_FALL, MAX_FALL)
  const moved = moveBox(e, e.vx, e.vy, map)
  e.x = moved.x
  e.y = moved.y
  if (moved.hitLeft || moved.hitRight) {
    if (target === null) {
      e.eaterDir = ((e.eaterDir ?? -1) * -1) as -1 | 1
      e.vx = e.eaterDir * DREAM_EATER_SPEED
    } else {
      e.vx = 0
    }
  }
  if (moved.hitTop || moved.hitBottom) e.vy = 0
  if (e.y > map.rows * TILE) e.dead = true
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
 *
 * `solids` are the frame's closed Echo doors: a sliding shell is stopped by them and turns round,
 * exactly as off a wall. No other enemy reads them.
 */
export function stepEnemies(
  field: EnemyField,
  player: Box,
  playerVy: number,
  map: TileMap,
  echoes: readonly EchoBox[] = NO_ECHOES,
  warpFrom: Box | null = null,
  supports: readonly Box[] = NO_SUPPORTS,
  decks: readonly Box[] = NO_SUPPORTS,
  gullGuards = false,
  lampsOut = false,
  room = 0,
  solids: readonly Box[] = NO_SUPPORTS,
  beetleWaitWide = false,
): EnemyEvents {
  // --- 1. move everything that moves on its own
  EATEN.length = 0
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

    // A Hook-Gull hovers above, locks on to a moving Echo and dives at its projected path.
    if (e.kind === 'hook-gull') {
      stepHookGull(e, map, echoes)
      if (e.x < -2 * TILE || e.x > map.cols * TILE + 2 * TILE) e.dead = true
      continue
    }

    // A Royal Beetle is an ordinary walker while a lamp burns; when the room's last lamp goes out it
    // shakes, then raises its spikes.
    if (e.kind === 'royal-beetle') {
      stepRoyalBeetle(e, player, map, lampsOut, beetleWaitWide)
      continue
    }

    // A Dream-Eater patrols like a walker, senses the nearest Echo within 96 px and walks to it;
    // a low Echo (within one tile of its floor) it eats once the 30 f closing ring has closed.
    if (e.kind === 'dream-eater') {
      stepDreamEater(e, map, echoes)
      continue
    }

    // A Royal Chaser hunts Pip, or the newest ghost while the lamp is dark and the ghost is out,
    // along the floor found at load; he has no gravity and never leaves it.
    if (e.kind === 'royal-chaser') {
      e.age += 1
      stepRoyalChaser(e, player, echoes, lampsOut, room)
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
    // where the platform ends — the footing probe reads tiles and `supports`. A support is only
    // footing: nothing carries the crab along with it, so a platform that moves sideways needs that
    // carry as well.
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
    // A sliding shell is a projectile and a shut gate stops it: it bounces back like off a wall.
    const moved = moveBox(
      enemyBox(e),
      stepping,
      e.vy,
      map,
      e.kind === 'crate-crab' ? supports : NO_SUPPORTS,
      e.mode === 'sliding' ? solids : NO_SUPPORTS,
    )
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
  let knocked = false
  let caught = false

  for (const e of field.enemies) {
    if (e.dead || e.mode === 'carried') continue

    // A Royal Chaser has no health and cannot be stomped: touching him at any side, from above too,
    // catches at once — no wind-up, and nothing about Pip's tier or invincibility matters (rule 6).
    if (e.kind === 'royal-chaser') {
      e.windup = 0
      if (overlaps(player, enemyBox(e))) caught = true
      continue
    }

    // A Glow-Bat flying home through terrain can neither hurt Pip nor be stomped while its box is
    // inside a wall: it is untouchable there, and once clear of the wall it is a normal flyer again.
    // Any wind-up it carried into the wall is dropped, so it cannot come out swinging.
    if (e.kind === 'glow-bat' && e.batState === 'return' && overlapsSolid(enemyBox(e), map)) {
      e.windup = 0
      continue
    }

    if (stomps(player, playerVy, e, gullGuards)) {
      STOMPED.push(e)
      if (
        e.kind === 'gear-goomba' ||
        e.kind === 'gust-wing' ||
        e.kind === 'crate-crab' ||
        e.kind === 'hook-gull' ||
        e.kind === 'glow-bat' ||
        e.kind === 'dream-eater'
      )
        e.dead = true
      else if (e.kind === 'mirror-slime') squashMirrorSlime(e)
      else if (e.kind === 'royal-beetle') {
        // A landing while it shakes only bounces Pip off: it neither dies nor hurts from above.
        if ((e.royalState ?? 'walk') === 'walk') e.dead = true
      }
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

    // A shell Pip has just kicked or thrown cannot hurt him until it has once been clear of him
    // sideways: it starts over him and would otherwise fill its wind-up while still on him. A gap
    // above his head is not clearance — a falling Pip outruns the shell and it drops back into him —
    // so only its x range leaving his drops the flag, and from then on it hurts exactly as any other
    // shell.
    if (
      e.mode === 'sliding' &&
      e.ownThrow === true &&
      (player.x + player.w <= e.x + EPS || player.x >= e.x + e.w - EPS)
    )
      e.ownThrow = false

    // A Hook-Gull is harmless while it hovers and hurts only in its dive. The lock-on it showed for
    // half a second is the telegraph, so a diving touch needs no further wind-up and hurts from any
    // direction, a landing on its back included (see `stomps`).
    // Under `gullGuards` the hover hurts as well, and throws him down; on the way home it stays harmless.
    if (e.kind === 'hook-gull') {
      if ((e.dive ?? 0) > 0 && overlaps(player, enemyBox(e))) hit = true
      else if (gullGuards && gullAtHome(e) && overlaps(player, guardBox(e))) {
        hit = true
        knocked = true
      }
      continue
    }
    // A squashed Mirror-Slime is a flat puddle: harmless, and pressing nothing, until it re-forms.
    if (e.kind === 'mirror-slime' && e.slimeState === 'squashed') continue

    // A raised Royal Beetle hurts from every side at once, the spikes themselves the telegraph, and
    // is solid to Pip (the sim adds its box to the frame's solids). Walking or shaking, its sides hurt
    // after the ordinary wind-up below.
    if (e.kind === 'royal-beetle' && (e.royalState ?? 'walk') === 'spiked') {
      SPIKED_TOUCH.x = e.x - 1
      SPIKED_TOUCH.y = e.y - 1
      SPIKED_TOUCH.w = e.w + 2
      SPIKED_TOUCH.h = e.h + 2
      if (overlaps(player, SPIKED_TOUCH)) hit = true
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
    if (e.windup >= WINDUP_F && overlaps(player, enemyBox(e)) && !(e.mode === 'sliding' && e.ownThrow === true)) hit = true
    // The Crate-Crab's snap: the live claw box for the snap frames only. A rider who left the Echo
    // for another platform is outside it, which is how the wind-up is dodged.
    if (e.kind === 'crate-crab' && (e.snap ?? 0) > CRATE_CRAB_WINDUP_F && overlaps(player, crabSnapBox(e))) hit = true
  }

  // --- 4. the Dream-Eater's bite: resolved after combat, only for an eater still alive, on its
  // post-move box and an Echo still in the field. A stomp or a shell on the closing frame saves the Echo.
  for (const e of field.enemies) {
    if (e.kind !== 'dream-eater' || e.dead) continue
    const target = e.eaterEcho
    if (target === null || target === undefined) continue
    if ((e.eaterRing ?? 0) < DREAM_EATER_RING_F) continue
    if (!echoes.includes(target)) continue
    // Contact: the box overlaps the board, or touches it flush at the 16 px reach (the board's
    // underside lies on the eater's head), judged on the post-move box.
    const touching =
      e.x < target.x + target.w && e.x + e.w > target.x && e.y < target.y + target.h + EPS && e.y + e.h > target.y
    if (!touching) continue
    EATEN.push(target)
    e.eaterEcho = null
    e.eaterRing = 0
  }

  // Compact in place rather than filtering: `filter` builds a new array every frame, and the
  // performance budget allows no per-frame allocation.
  let live = 0
  for (const e of field.enemies) if (!e.dead) field.enemies[live++] = e
  field.enemies.length = live

  EVENTS.hit = hit
  EVENTS.knocked = knocked
  EVENTS.caught = caught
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
      e.ownThrow = true
    }
    return true
  }
  return false
}

/** Move a box that starts inside solid ground or a shut gate out of it by the shortest nudge: down, left, right, up. */
function nudgeOutOfSolid(e: Enemy, map: TileMap, gates: readonly Box[]): void {
  const { x, y, w, h } = e
  const blocked = (atX: number, atY: number): boolean => {
    const box = { x: atX, y: atY, w, h }
    return overlapsSolid(box, map) || gates.some((gate) => overlaps(box, gate))
  }
  if (!blocked(x, y)) return
  for (let d = 1; d <= h + TILE; d++) if (!blocked(x, y + d)) { e.y = y + d; return }
  for (let d = 1; d <= w + TILE; d++) if (!blocked(x - d, y)) { e.x = x - d; return }
  for (let d = 1; d <= w + TILE; d++) if (!blocked(x + d, y)) { e.x = x + d; return }
  for (let d = 1; d <= h + TILE; d++) if (!blocked(x, y - d)) { e.y = y - d; return }
}

/**
 * Let go of the carried shell: it keeps sliding the way Pip faces. A shell held above Pip's head can
 * be inside a low ceiling when he jumps, and a shell is wider than Pip, so it is a few pixels inside a
 * shut gate he stands against. With the map to check against, a dropped shell is moved out of solid
 * ground and out of the shut `gates` before it starts sliding; in open space it starts where it was carried.
 */
export function dropShell(field: EnemyField, facing: -1 | 1, map?: TileMap, gates: readonly Box[] = []): void {
  const e = field.carried
  if (e === null) return
  e.mode = 'sliding'
  e.vx = facing * SHELL_SPEED
  e.ownThrow = true
  field.carried = null
  if (map !== undefined) nudgeOutOfSolid(e, map, gates)
}
