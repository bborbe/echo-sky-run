// Juice: the feedback layered over the simulation — squash and stretch, dust, sparks, hit-stop,
// screen shake, the stomp squash, the Echo's spawn ring and fizzle, the death pop. Pure and
// deterministic: it reads what a fixed step did (`StepFacts`) and advances one fixed step at a
// time, so every effect is a unit test and a replay shows the same frames. It never moves the
// camera — shake is a render offset — and it never changes what the simulation does; the only
// thing the shell takes from it is `holding()`, which pauses the fixed step for a few frames.

import type { EnemyKind } from '../game/enemies.ts'
import type { AirTouchLine } from '../game/echo-rooms.ts'
import type { EchoRefusal } from '../echo/echo.ts'
import type { PipPose } from './art/pip.ts'

/** The simulation holds this many fixed steps on a stomp (spec § 9). */
export const HIT_STOP_STOMP_F = 3
/** Shake length and peak, on death and on a Super → Small hit only. */
export const SHAKE_F = 8
export const SHAKE_PX = 2
/** A boss hit: a shorter hold than a stomp, and a longer shake than a death (spec § 9 / SC4). */
export const BARON_HIT_STOP_F = 2
export const BARON_SHAKE_F = 10
/** The FISTS slam: a shorter, harder shake than a hit. */
export const FISTS_SLAM_SHAKE_F = 6
/** The Stormwright's fist landing on the floor: a small shake, gone with reduced motion. */
export const OX_SLAM_SHAKE_F = 5
/** The death pop plays while the shell holds the fixed step; control returns after it. */
export const DEATH_HOLD_F = 16
/** Squash and stretch length. */
export const SQUASH_F = 7
/** How long a stomped Gear-Goomba lies flat. */
export const GOOMBA_FLAT_F = 20
export const SPAWN_RING_F = 12
export const FIZZLE_F = 12
/**
 * How long the refusal cue stays up: 1.2 s at 60 Hz. The fizzle alone was 0.2 s of a 12 px mark at
 * Pip's feet — present, but a player who pressed C on the floor read it as nothing happening. The
 * cue has to outlive the press by enough to be read.
 */
export const ECHO_REFUSED_F = 72
/**
 * The refusal cue's text. A grounded press is refused by design, so the cue names the fix rather
 * than only saying no: jump first, then press C in the air. Uppercase because the overlay font has
 * no lowercase glyphs (bar the time suffix `s`).
 */
export const ECHO_REFUSED_TEXT = echoRefusedText('C')

/** The refusal on the ground or a net: jump first, then the Echo key the player has set. */
export function echoRefusedText(key: string): string {
  return `JUMP THEN ${key}`
}
/**
 * The refusal with the air charge spent: touch the ground to refill it. `JUMP THEN C` is wrong advice
 * to a player already in the air, and "land" is wrong to one standing on his own ghost or a windmill
 * tread — he has landed, and neither refills the charge. What refills it: solid tiles and one-way
 * ledges always; a cargo deck Pip rides only while fewer than two ghosts are alive; his own ghost and
 * windmill treads never, unless the recharge assist is on.
 */
export const NO_CHARGE_TEXT = 'TOUCH THE GROUND'
/** A refused press with no room: the Echo would stick in a wall (or a boss's solid), or a warp's spot moved in. */
export const NO_ROOM_TEXT = 'NO ROOM'
/** World 3's one-Echo rule: a second Echo is refused while one is alive; holding the key warps to it. */
export const ONE_ECHO_TEXT = 'ONE ECHO'
/** World 3's warp refused because something moved into the Echo's spot — not a missing Echo. */
export const WARP_REFUSED_TEXT = NO_ROOM_TEXT
/**
 * How long the flag-growth reason stays up: 1.5 s at 60 Hz, long enough to read after the growth.
 * The late checkpoint flag makes a Small Pip Super, and nothing said why (the world 3 and 4 lists).
 */
export const FLAG_GREW_F = 90
/** The reason shown at the moment the late flag grows Pip. */
export const FLAG_GREW_TEXT = 'FLAG MAKES YOU BIG'
/**
 * How long the secret switch's golden flash plays: 0.4 s at 60 Hz. It still plays under reduced
 * motion: the flash is the switch's answer, not motion decoration, and it is the one golden cue the
 * setting leaves alone.
 */
export const SECRET_FLASH_F = 24
/**
 * How long the SECRET LEVEL FOUND message stays up: 2 s at 60 Hz, in the brass bubble FLAG MAKES YOU
 * BIG uses, long enough to read the longer line after the switch goes down.
 */
export const SECRET_FOUND_F = 120
/** The message the first touch of a secret switch shows when the save did not know the exit yet. */
export const SECRET_FOUND_TEXT = 'SECRET LEVEL FOUND'
/**
 * How long the Nimbus glide hint stays up: 2 s at 60 Hz, in the same brass bubble, with the jump
 * control's name in it (`HOLD SPACE TO GLIDE`). It shows once per level run, when Pip gets on.
 */
export const NIMBUS_CUE_F = 120
/**
 * Visible frames the glide hint must have been on screen for before it counts as shown: about half a
 * second. A hint swallowed by another bubble or a death before then can show again on the next mount.
 */
export const NIMBUS_SHOWN_F = 30
/** The glide hint's words, with the bound jump key's name. */
export function nimbusGlideText(key: string): string {
  return `HOLD ${key} TO GLIDE`
}
/**
 * How long the Relic Coin cue stays up: 1 s at 60 Hz. It names what the coin was and how many of the
 * level's coins are found, above Pip, the moment one is touched.
 */
export const COIN_CUE_F = 60
/**
 * How long the spent-Echo lift sign stays up: 1 s at 60 Hz. The picture (the empty ghost, a down
 * arrow and the ground) says the Echo is used up and comes back on the ground; it shows when Pip
 * lands on a lift with a spent Echo and again when he presses C there, not for as long as he stands.
 */
export const LIFT_SPENT_F = 60
/** World 5's Echo limit: the room's supply is spent, so no Echo can be placed. */
export const OUT_OF_ECHOES_TEXT = 'NO ECHOES'
/**
 * A room that declares no warp (5-4 step 5, after the rooms that warp): holding the Echo key — the warp
 * hold — says the warp is off here too, instead of leaving the spent-supply line to answer it.
 */
export const NO_WARP_TEXT = 'NO WARP HERE'
/** The same press while a lamp of the room still burns: the ghost is to be fetched there, so the cue names it. */
export const FETCH_LAMP_TEXT = 'TOUCH THE LAMP'
/**
 * A pendulum bob touching an airborne Pip (5-3 3b): he is only pushed sideways, never lifted. One short
 * line, 1.5 s, in the refusal bubble, naming what is thrown: STAND ON YOUR GHOST where the Echo is at
 * hand (the left chamber), STAND ON THE GROUND where no Echo can be had (the right chamber).
 */
export const STAND_ON_GHOST_TEXT = 'STAND ON YOUR GHOST'
export const STAND_ON_GROUND_TEXT = 'STAND ON THE GROUND'
export const STAND_ON_GHOST_F = 90

/** True for either of the air-touch lines: the refusal bubble is drawn above the ball for both. */
export function isAirTouchLine(text: string): boolean {
  return text === STAND_ON_GHOST_TEXT || text === STAND_ON_GROUND_TEXT
}
/** The slime-only plate's refusal: the plate wears the slime's mark and answers the Mirror-Slime alone. */
export const SLIME_PLATE_TEXT = 'ONLY THE SLIME'
/**
 * Frames the boss's ghost hint takes to fade in: at three frames a bubble of age 3 is fully opaque, as a
 * refusal's is, and the cue then holds at ECHO_REFUSED_F - 4 while the hint is asked for.
 */
export const GHOST_HINT_FADE_F = 4
/**
 * How long the wall sign stays up: 1.25 s at 60 Hz, long enough for a player who pressed C beside a
 * wall to read why no ghost came. It stays where the ghost would have stood, also after Pip has
 * landed or walked on; only a new press or a ghost that works ends it sooner.
 */
export const WALL_SIGN_F = 75
/** Frames at its end over which the wall sign fades. */
export const WALL_SIGN_FADE_F = 15
/** Frames at its start in which the wall sign knocks against the wall. */
const WALL_SIGN_KNOCK_F = 6
export const BLOCK_BUMP_F = 8
export const DUST_F = 16
export const SPARK_F = 12
/** A drop of water off a landing or a step in the shallows, and the frames between two steps' drops. */
export const DROP_F = 26
const WADE_F = 9
/** A landing faster than this kicks up dust. */
const DUST_LANDING_VY = 1.5
/** A turn against this much speed skids and kicks dust. */
const SKID_SPEED = 0.75
/** Frames between skid puffs. */
const SKID_PUFF_F = 4

export interface Box {
  readonly x: number
  readonly y: number
  readonly w: number
  readonly h: number
}

export interface StompFact extends Box {
  readonly kind: EnemyKind
}

/** Where an Echo refused by a wall would have stood, and which parts of it the wall is in the way of. */
export interface EchoWallFact {
  readonly box: Box
  readonly parts: readonly Box[]
}

/** How the wall sign looks at one age: its opacity and its sideways knock in px. */
export interface WallSignLook {
  alpha: number
  knock: number
}

/**
 * What one fixed step did, read off the simulation by the shell. A plain record the shell refills
 * every step; juice copies what it keeps.
 */
export interface StepFacts {
  readonly inputDir: -1 | 0 | 1
  readonly grounded: boolean
  readonly wasGrounded: boolean
  /** Vertical speed before the step — a landing's impact. */
  readonly prevVy: number
  readonly vx: number
  readonly vy: number
  /** Pip's box after the step. */
  readonly player: Box
  readonly stomps: readonly StompFact[]
  /** Pip died this step; `deathBox` is where he was before it. */
  readonly died: boolean
  /**
   * The Stormwright's own blow killed Pip this step: the blow's shake was already raised by `oxJuice`
   * (the floor impact, or none for the steam strip), so the death keeps it instead of the standard
   * death shake. The death hold and the death pose still run.
   */
  readonly oxBlow?: boolean
  readonly deathBox: Box
  readonly deathSuper: boolean
  /**
   * Pip stood on a support when he died this step (a tile, a one-way plank, a moving deck, a box, a piston head, an
   * Echo platform). The death pop then settles back on that support instead of dropping into it. Absent means no
   * support: the pop drops its full length.
   */
  readonly deathSupported?: boolean
  /** Super → Small without dying. */
  readonly bigHit: boolean
  /** A hit landed on a boss this step. */
  readonly baronHit: boolean
  /** The Echo platform placed this step, the live one, or null. */
  readonly echoPlaced: Box | null
  /** The Echo key was pressed and no Echo appeared. */
  readonly echoRefused: boolean
  /** The Echo control's name on the device in use, for the JUMP THEN <key> bubble. */
  readonly echoKey?: string
  /**
   * Why the press was refused, from the placement's own decision (`echoPlacement` in
   * `src/echo/echo.ts`): no charge left, a wall in the way, one Echo at a time, a rope net, or a
   * press on the ground. The bubble only shows this; it never works the reason out again.
   */
  readonly echoRefusal?: EchoRefusal | null
  /** The midpoint flag grew a Small Pip to Super this step: the bubble says why. */
  readonly flagGrew?: boolean
  /** The secret switch was touched for the first time in this run: its golden flash plays. */
  readonly secretTouched?: boolean
  /** The touch found an exit the save did not know yet: the SECRET LEVEL FOUND bubble shows. */
  readonly secretFound?: boolean
  /** Pip got on Nimbus this step: the glide hint shows, once per level run. */
  readonly nimbusMounted?: boolean
  /** Pip rides Nimbus this step (after the step): the glide hint shows only while he rides. */
  readonly nimbusRiding?: boolean
  /** A Relic Coin was taken this step: the coin cue shows above Pip for a moment. */
  readonly relicTaken?: boolean
  /**
   * The spent-Echo lift sign is raised this step: Pip landed on a lift (a piston head) with a spent
   * Echo, or the game refused his press there for the spent charge.
   */
  readonly liftSpent?: boolean
  /** Pip rests on a lift with a spent Echo right now: the sign ends the moment this is false. */
  readonly onSpentLift?: boolean
  /** A limited room restarted this step (its Echo supply was spent): the bubbles clear. */
  readonly roomRestarted?: boolean
  /**
   * The Echo key was pressed this step. Any new press ends the wall sign at once, unless the press
   * is itself refused by the wall, which starts a fresh sign at the new spot. Absent means no press.
   */
  readonly echoPressed?: boolean
  /**
   * The press this step processes was queued while the shell held the world for a death pop (the key
   * went down during the hold and its edge lands on the first step after it). Only that press stays
   * quiet: a fresh press on the first step after the hold shows its mark and its reason at once.
   */
  readonly echoQueuedDuringHold?: boolean
  /** He held on to a rope net when the key was pressed: no Echo there either, and jumping off is the fix. */
  readonly onNet?: boolean
  /** The Echo key was pressed with the room's Echo supply spent (world 5's limit). */
  readonly echoLimitRefused?: boolean
  /** A lamp of the room still burns, so an empty press has a fix: touch it. */
  readonly lampBurns?: boolean
  /**
   * A pendulum bob touched an airborne Pip this step, in a room that declares `airTouchLine`: he was
   * pushed sideways, never lifted, so the short line says what is thrown — `'ghost'` (STAND ON YOUR
   * GHOST) or `'ground'` (STAND ON THE GROUND).
   */
  readonly airTouch?: AirTouchLine
  /** An Echo sits on a slime-only plate: the plate refuses the ghost (the bubble says why). */
  readonly plateRefused?: boolean
  /**
   * The Echo a wall refused this step, from the placement's own decision: its box, and the parts of
   * it that stick in the wall (or in the boss's own solid). Absent or null for every other refusal,
   * and for none.
   */
  readonly echoWall?: EchoWallFact | null
  /**
   * The text of a refused warp, or null when none was refused this frame. Absent means none, so a
   * caller that predates the warp is unchanged.
   */
  readonly warpRefusedText?: string | null
  /** The Prism Keeper's ring follows with no ghost out: the refusal bubble shows JUMP THEN C, no fizzle. */
  readonly ghostHint?: boolean
  /** The ? block emptied this step, as a tile cell, or null. */
  readonly blockHit: { readonly col: number; readonly row: number } | null
  /** Pip's pose when the step ended — an Echo placed this step keeps it as its ghost. */
  readonly pose: PipPose
  readonly poseFrame: number
  readonly facing: -1 | 1
  readonly superForm: boolean
  /** Pip stands in the shallows: a landing splashes and a step kicks up drops. Absent means dry ground. */
  readonly wading?: boolean
  /** The top of the water Pip is at, in level px, where water is drawn as such: coming through it splashes. Absent or null means there is none. */
  readonly afloat?: number | null
}

/**
 * True when the step landed a hit on a boss. The shell reads the fight's hit count before and after
 * the step; a refused hit leaves it unchanged. The Ferrier and the Stormwright read it for the hit's
 * stop and shake; FISTS owns its own hit sound and juice.
 */
export function baronHitThisStep(hitsBefore: number, hitsAfter: number): boolean {
  return hitsAfter > hitsBefore
}

export type EffectKind = 'goomba-flat' | 'spawn-ring' | 'fizzle' | 'death' | 'block-bump'

export interface Effect {
  active: boolean
  kind: EffectKind
  x: number
  y: number
  age: number
  life: number
  facing: -1 | 1
  superForm: boolean
  /** A death on a support: the pose's bottom stays on the support instead of dropping below it. */
  supported: boolean
  col: number
  row: number
}

export type ParticleKind = 'dust' | 'spark' | 'drop'

export interface Particle {
  active: boolean
  kind: ParticleKind
  x: number
  y: number
  vx: number
  vy: number
  age: number
  life: number
}

/** The ghost an Echo shows: Pip's pose at the moment it was placed. */
export interface Ghost {
  /** The Echo itself. A force moves it, and its place no longer says whose picture this is. */
  readonly echo?: Box
  readonly x: number
  readonly y: number
  readonly pose: PipPose
  readonly frame: number
  readonly facing: -1 | 1
  readonly superForm: boolean
}

const MAX_EFFECTS = 24
const MAX_PARTICLES = 64
const MAX_GHOSTS = 4

/** A small deterministic generator, so particle spread is the same on every run. */
function lcg(seed: number): () => number {
  let s = seed >>> 0
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0
    return s / 4294967296
  }
}

export class Juice {
  /** Fixed steps the simulation still holds for a stomp. */
  hitStop = 0
  /** Fixed steps the simulation still holds for the death pop. */
  deathHold = 0
  /** Shake frames left. */
  shake = 0
  /**
   * The reduced-motion gate. The shake counter still counts down — the death hold's timing is a
   * simulation-visible effect, not a render one — but `shakeOffset()` returns zero while this is on,
   * and the renderer skips the Echo's spawn flash. Set by the shell from the settings.
   */
  reducedMotion = false
  /**
   * Frames left on the refusal cue — the "JUMP THEN C" bubble drawn at Pip. It is separate from the
   * fizzle effect: the fizzle is the brief mark at his feet, this is the instruction that stays up
   * long enough to be read. Zero when no refusal is on screen.
   */
  refusedCue = 0
  /** The text the refusal bubble carries: the placement's instruction, or the warp's `NO ROOM`. */
  refusedText = ECHO_REFUSED_TEXT
  /**
   * True while the refusal on screen is the charge refusal (`NO_CHARGE_TEXT`): only that one joins
   * the spent-Echo lift sign in one bubble; `NO ROOM` and every other refusal keep their own bubble.
   */
  refusedCharge = false
  /**
   * True while the charge refusal on screen was raised on the lift itself (the press on a piston head
   * with a spent Echo): only that refusal shares the lift sign's picture bubble. A charge refusal
   * raised in the air keeps its own red bubble even if Pip lands on a lift before it has faded.
   */
  refusedJoinedLift = false
  /**
   * Frames left on the flag-growth bubble: the reason Pip grew, shown above him when the late flag
   * makes him Super. Zero when none is up.
   */
  grewCue = 0
  /** The text the flag-growth bubble carries. */
  grewText = FLAG_GREW_TEXT
  /** Frames left on the secret switch's golden flash; counted under reduced motion too. */
  secretFlash = 0
  /** Frames left on the SECRET LEVEL FOUND bubble: the switch's first touch, when the exit is new. */
  secretCue = 0
  /** The text the secret-found bubble carries. */
  secretText = SECRET_FOUND_TEXT
  /** Frames left on the Nimbus glide hint above Pip. */
  nimbusCue = 0
  /** Visible frames the current hint has had on screen, counted towards `NIMBUS_SHOWN_F`. */
  private nimbusVisibleF = 0
  /** True once the glide hint has been shown in this run: it comes once per level run. */
  private nimbusShown = false
  /** Frames left on the Relic Coin cue above Pip: the coin taken and how many are found. */
  coinCue = 0
  /** Frames left on the spent-Echo sign above Pip on a lift. */
  liftSpentCue = 0
  /** The boss's ghost hint was up last frame: it leaves the moment the hint stops, not 72 f later. */
  private ghostHintOn = false
  /**
   * Frames the boss's ghost hint has been up. The bubble fades in over its first frames like a refusal does;
   * holding the cue at ECHO_REFUSED_F left the age at 0 and the bubble invisible for as long as it was up.
   */
  private ghostHintAge = 0
  /** Held while a ghost sits on a slime-only plate, aged over its first frames so the bubble fades in. */
  private plateRefusedOn = false
  private plateRefusedAge = 0
  /** The Echo a wall refused last. On screen while `wallSignF` is above 0. */
  wallSign: EchoWallFact | null = null
  /** Frames left on the wall sign. */
  wallSignF = 0
  /**
   * The next observed step is the first one after a death — the respawn step. A press made while the
   * death pop holds the world stays latched in the shell (`main.ts` `edge.echo`) and lands on that
   * step; with `echoQueuedDuringHold` on the step's facts it is the mark of a press made before the
   * death, and only its picture (bubble, fizzle, wall sign) is dropped here — the simulation keeps its
   * own result. A fresh press on that step or after it shows at once. A room restart holds no step, so
   * a press after it is fresh too.
   */
  private respawnStep = false
  readonly effects: Effect[] = Array.from({ length: MAX_EFFECTS }, () => ({
    active: false,
    kind: 'spawn-ring' as EffectKind,
    x: 0,
    y: 0,
    age: 0,
    life: 0,
    facing: 1 as -1 | 1,
    superForm: false,
    supported: false,
    col: 0,
    row: 0,
  }))
  readonly particles: Particle[] = Array.from({ length: MAX_PARTICLES }, () => ({
    active: false,
    kind: 'dust' as ParticleKind,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    age: 0,
    life: 0,
  }))
  /** The last few Echoes' ghosts, newest last. */
  readonly ghosts: Ghost[] = []

  /** The peak of the shake in progress: a boss hit shakes longer than a death. */
  private shakePeak = SHAKE_F
  private squashTimer = 0
  private squashKind: 'stretch' | 'squash' = 'squash'
  private skidTimer = 0
  private wadeTimer = 0
  /** Pip has come through the surface he is at, from above or from below. */
  private wasAfloat = false
  private random = lcg(0x5eed)
  private readonly scale = { sx: 1, sy: 1 }
  private readonly offset = { x: 0, y: 0 }
  private readonly signLook: WallSignLook = { alpha: 0, knock: 0 }

  reset(): void {
    this.hitStop = 0
    this.deathHold = 0
    this.shake = 0
    this.shakePeak = SHAKE_F
    this.refusedCue = 0
    this.refusedText = ECHO_REFUSED_TEXT
    this.refusedCharge = false
    this.refusedJoinedLift = false
    this.grewCue = 0
    this.grewText = FLAG_GREW_TEXT
    this.secretFlash = 0
    this.secretCue = 0
    this.secretText = SECRET_FOUND_TEXT
    this.nimbusCue = 0
    this.nimbusVisibleF = 0
    this.nimbusShown = false
    this.coinCue = 0
    this.liftSpentCue = 0
    this.respawnStep = false
    this.clearWallSign()
    this.squashTimer = 0
    this.skidTimer = 0
    this.wadeTimer = 0
    this.wasAfloat = false
    this.random = lcg(0x5eed)
    for (const e of this.effects) e.active = false
    for (const p of this.particles) p.active = false
    this.ghosts.length = 0
  }

  /** True while the simulation should not advance: a stomp's hit-stop or the death pop. */
  holding(): boolean {
    return this.hitStop > 0 || this.deathHold > 0
  }

  /** True while the death pop is on screen: Pip is drawn as the effect, the camera holds still. */
  dying(): boolean {
    return this.deathHold > 0
  }

  /**
   * A hit landed on a boss: 2 fixed steps of hit-stop and a 10-frame shake. A separate constant from
   * `SHAKE_F`, which is the death shake — the boss's hit reads as a heavier blow.
   */
  baronHit(): void {
    this.hitStop = Math.max(this.hitStop, BARON_HIT_STOP_F)
    this.shake = Math.max(this.shake, BARON_SHAKE_F)
    this.shakePeak = BARON_SHAKE_F
  }

  /** FISTS: the fist slams onto its ring — a short shake and a ring of dust at the impact. */
  fistsSlam(x: number, floorY: number): void {
    this.shake = Math.max(this.shake, FISTS_SLAM_SHAKE_F)
    this.shakePeak = Math.max(this.shakePeak, FISTS_SLAM_SHAKE_F)
    this.dust(x - 11, floorY - 4, -0.8)
    this.dust(x - 5, floorY - 3, -0.4)
    this.dust(x + 5, floorY - 3, 0.4)
    this.dust(x + 11, floorY - 4, 0.8)
  }

  /** FISTS: one of his feet comes down in the charge — a puff on each side, no shake. */
  fistsStep(x: number, floorY: number): void {
    this.dust(x - 9, floorY - 3, -0.5)
    this.dust(x + 9, floorY - 3, 0.5)
  }

  /** FISTS: fist on fist in the air — a short shake and nothing on the floor. */
  fistsThud(): void {
    this.shake = Math.max(this.shake, FISTS_SLAM_SHAKE_F)
    this.shakePeak = Math.max(this.shakePeak, FISTS_SLAM_SHAKE_F)
  }

  /** FISTS: beaten, his works go off — the longest shake, sparks from the hat and dust at his feet. */
  fistsBurst(x: number, floorY: number): void {
    this.shake = Math.max(this.shake, BARON_SHAKE_F)
    this.shakePeak = Math.max(this.shakePeak, BARON_SHAKE_F)
    this.fistsClang(x, floorY - 100)
    this.dust(x - 14, floorY - 3, -0.8)
    this.dust(x + 14, floorY - 3, 0.8)
  }

  /** FISTS: a CLANG on the dark lamp — metal sparks flying off the lamp. */
  fistsClang(x: number, y: number): void {
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + this.random() * 0.3
      this.particle('spark', x, y, Math.cos(a) * 1.7, Math.sin(a) * 1.4 - 0.6, SPARK_F + 4)
    }
  }

  /** FISTS: a CLONK on the coat, head or hat — a small dull puff where Pip struck. */
  fistsClonk(x: number, y: number): void {
    this.dust(x - 4, y, -0.5)
    this.dust(x + 4, y, 0.5)
  }

  /** The Stormwright's fist lands on the floor: a small shake of the picture (off with reduced motion). */
  oxSlam(): void {
    this.shake = Math.max(this.shake, OX_SLAM_SHAKE_F)
    this.shakePeak = Math.max(this.shakePeak, OX_SLAM_SHAKE_F)
  }

  /** FISTS: the entrance lands — dust at both fists and a short shake. */
  fistsLand(leftX: number, rightX: number, floorY: number): void {
    this.shake = Math.max(this.shake, BARON_SHAKE_F)
    this.shakePeak = Math.max(this.shakePeak, BARON_SHAKE_F)
    for (const x of [leftX, rightX]) {
      this.dust(x - 8, floorY - 4, -0.8)
      this.dust(x - 2, floorY - 3, -0.3)
      this.dust(x + 6, floorY - 4, 0.8)
    }
  }

  /**
   * One held fixed step: the hold counts down and the shake and death pop keep playing, but
   * particles and squash are frozen with the world — that stillness is what a hit-stop is.
   */
  tickHold(): void {
    if (this.hitStop > 0) this.hitStop -= 1
    if (this.deathHold > 0) {
      this.deathHold -= 1
      for (const e of this.effects) if (e.active && e.kind === 'death') this.age(e)
    }
    if (this.shake > 0) this.shake -= 1
  }

  /** One normal fixed step: everything ages. Call before `observe`, so new effects start at age 0. */
  tick(): void {
    if (this.shake > 0) this.shake -= 1
    const refusedWasUp = this.refusedCue > 0
    if (this.refusedCue > 0) this.refusedCue -= 1
    const liftWasUp = this.liftSpentCue > 0
    const grewWasUp = this.grewCue > 0
    const secretWasUp = this.secretCue > 0
    const nimbusWasUp = this.nimbusCue > 0
    // The golden flash is the switch's own answer and is never held back: it plays under reduced
    // motion and while any other bubble is up.
    if (this.secretFlash > 0) this.secretFlash -= 1
    // The flag-growth reason's count is paused while a refusal or the spent-Echo lift sign holds the
    // spot above Pip, so the time it had left is still readable once the bubble is gone.
    if (this.grewCue > 0 && !refusedWasUp && !liftWasUp) this.grewCue -= 1
    // The secret-found message and the Nimbus glide hint wait their turn like the coin cue: each one's
    // time stands still while a bubble of its own or higher holds the spot above Pip.
    if (this.secretCue > 0 && !refusedWasUp && !liftWasUp && !grewWasUp) this.secretCue -= 1
    if (this.nimbusCue > 0 && !refusedWasUp && !liftWasUp && !grewWasUp && !secretWasUp) this.nimbusCue -= 1
    // The coin cue waits its turn: its time stands still while any other bubble holds the spot
    // above Pip (refusal, lift sign, flag growth, secret found, Nimbus hint), so it comes afterwards
    // with its full time left.
    // The spent-Echo sign always runs: on a press it shares its bubble with the refusal's words and
    // fades in with them.
    if (this.coinCue > 0 && !refusedWasUp && !liftWasUp && !grewWasUp && !secretWasUp && !nimbusWasUp) this.coinCue -= 1
    if (this.liftSpentCue > 0) this.liftSpentCue -= 1
    // A charge refusal that shared the lift sign's bubble ends with it: once the picture is gone the
    // refusal must not come back as a red bubble for its remaining frames.
    if (liftWasUp && this.liftSpentCue === 0 && this.refusedCharge && this.refusedJoinedLift && this.refusedCue > 0) {
      this.refusedCue = 0
    }
    if (this.wallSignF > 0 && --this.wallSignF === 0) this.wallSign = null
    if (this.squashTimer > 0) this.squashTimer -= 1
    for (const e of this.effects) if (e.active) this.age(e)
    for (const p of this.particles) {
      if (!p.active) continue
      p.age += 1
      if (p.age >= p.life) {
        p.active = false
        continue
      }
      p.x += p.vx
      p.y += p.vy
      if (p.kind === 'dust') {
        p.vx *= 0.85
        p.vy -= 0.02
      } else {
        p.vy += p.kind === 'drop' ? 0.14 : 0.08
      }
    }
  }

  /** Turn what the step did into effects. */
  observe(f: StepFacts): void {
    const feetX = f.player.x + f.player.w / 2
    const feetY = f.player.y + f.player.h
    // The first step after a death is the respawn step: a press queued during the death pop lands on
    // it, and only that press's mark is dropped below (the sim's own result is untouched). A fresh
    // press on the same step — or on any later one — shows its mark and its reason at once.
    const quiet = this.respawnStep && f.echoQueuedDuringHold === true
    this.respawnStep = false
    // A new refusal takes the bubble over from the flag-growth reason: the answer to the press the
    // player just made wins over a sign already up. Both share the one spot above Pip. The reason is
    // not cleared — its count is paused while a refusal is up (see `tick`) and it shows again for the
    // time it had left, so a press right after the flag does not erase why Pip grew.
    let refusedNow = false
    const refuse = (text: string, cue = ECHO_REFUSED_F): void => {
      this.refusedCue = cue
      this.refusedText = text
      this.refusedCharge = text === NO_CHARGE_TEXT
      this.refusedJoinedLift = false
      refusedNow = true
    }

    // Squash and stretch: a take-off stretches, a landing squashes.
    if (f.wasGrounded && !f.grounded && f.vy < 0) this.startSquash('stretch')
    if (f.grounded && !f.wasGrounded) {
      this.startSquash('squash')
      if (f.wading === true) this.splash(feetX, feetY, f.prevVy > DUST_LANDING_VY ? 12 : 4)
      else if (f.prevVy > DUST_LANDING_VY) {
        this.dust(feetX - 6, feetY - 6, -0.6)
        this.dust(feetX + 2, feetY - 6, 0.6)
      }
    }

    // At the surface, not at his feet: who comes up from below splashes as his head breaks it.
    const surface = f.afloat ?? null
    if (surface === null) this.wasAfloat = false
    else if (!this.wasAfloat && f.player.y < surface) {
      if (!f.died) this.splash(feetX, surface, f.prevVy > DUST_LANDING_VY ? 12 : 4)
      this.wasAfloat = true
    }

    if (f.wading === true && f.wasGrounded && Math.abs(f.vx) > SKID_SPEED) {
      if (this.wadeTimer % WADE_F === 0) this.splash(feetX - Math.sign(f.vx) * 5, feetY, 3)
      this.wadeTimer += 1
    } else {
      this.wadeTimer = 0
    }

    // Turning at speed skids, and a skid kicks dust behind the feet every few frames.
    const skidding = f.wading !== true && f.grounded && f.inputDir !== 0 && Math.sign(f.vx) === -f.inputDir && Math.abs(f.vx) > SKID_SPEED
    if (skidding) {
      if (this.skidTimer % SKID_PUFF_F === 0) this.dust(feetX - 4 + Math.sign(f.vx) * 4, feetY - 7, f.vx * 0.3)
      this.skidTimer += 1
    } else {
      this.skidTimer = 0
    }

    // A stomp: the world holds still for a moment, the Gear-Goomba lies flat, dust flies.
    if (f.stomps.length > 0) {
      this.hitStop = HIT_STOP_STOMP_F
      for (const s of f.stomps) {
        if (s.kind === 'gear-goomba') {
          const e = this.spawn('goomba-flat', s.x + s.w / 2, s.y + s.h, GOOMBA_FLAT_F)
          if (e) e.facing = f.facing
        }
        this.dust(s.x - 2, s.y + s.h - 6, -0.8)
        this.dust(s.x + s.w - 6, s.y + s.h - 6, 0.8)
      }
    }

    // A death: shake, and Pip's death pose pops up where he was while the fixed step holds. A blow
    // of the Stormwright's keeps its own shake (the floor impact, or none for the strip): the death
    // shake must not overwrite it.
    if (f.died) {
      this.deathHold = DEATH_HOLD_F
      if (f.oxBlow !== true) {
        this.shake = SHAKE_F
        this.shakePeak = SHAKE_F
      }
      this.squashTimer = 0
      const e = this.spawn('death', f.deathBox.x + f.deathBox.w / 2, f.deathBox.y + f.deathBox.h, DEATH_HOLD_F)
      if (e) {
        e.superForm = f.deathSuper
        e.supported = f.deathSupported === true
      }
      this.ghosts.length = 0
      this.clearWallSign()
      this.respawnStep = true
    } else if (f.bigHit) {
      this.shake = SHAKE_F
      this.shakePeak = SHAKE_F
    }

    // A hit on a boss: the world holds for 2 steps and the screen shakes for 10.
    if (f.baronHit) this.baronHit()

    if (f.echoPlaced !== null) {
      const cx = f.echoPlaced.x + f.echoPlaced.w / 2
      const cy = f.echoPlaced.y
      // The next press was good: nothing red may stay on the Echo he can stand on.
      this.clearWallSign()
      this.spawn('spawn-ring', cx, cy, SPAWN_RING_F)
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + this.random() * 0.4
        this.particle('spark', cx, cy - 4, Math.cos(a) * 1.3, Math.sin(a) * 1.3 - 0.6, SPARK_F)
      }
      if (this.ghosts.length >= MAX_GHOSTS) this.ghosts.shift()
      this.ghosts.push({
        echo: f.echoPlaced,
        x: f.echoPlaced.x,
        y: f.echoPlaced.y,
        pose: f.pose,
        frame: f.poseFrame,
        facing: f.facing,
        superForm: f.superForm,
      })
    }

    // A new press ends the last sign at once: it either works (above), is refused by the wall again
    // (below, a fresh sign at the new spot), or is refused for another reason and explains itself.
    if (f.echoPressed === true) this.clearWallSign()

    // A wall in the way is shown where it is in the way, in place of the fizzle at his feet. The
    // placement's own decision says when a refusal is the wall's (a press in the air whose Echo would
    // stick, a boss's solid or barred box, or a grounded press at a full wall in a room with the wall
    // sign rule): `echoWall` comes only with that decision, so the sign cannot disagree with the rule.
    const walled = f.echoWall != null && !f.died && !quiet
    if (walled) {
      this.wallSign = f.echoWall ?? null
      this.wallSignF = WALL_SIGN_F
    }

    if (f.airTouch !== undefined) {
      // An airborne touch by the bob: pushed sideways, never lifted. One short line for 1.5 s, naming
      // what is thrown in this chamber; it takes the bubble and hides the warp hint for that time.
      refuse(f.airTouch === 'ghost' ? STAND_ON_GHOST_TEXT : STAND_ON_GROUND_TEXT, STAND_ON_GHOST_F)
    }
    if (f.plateRefused === true) {
      // A ghost left on a slime-only plate: the plate answers the Mirror-Slime alone and refuses it,
      // with the same bubble and fizzle as every other refusal, held while the ghost sits there. Aged
      // like the boss ghost hint so the draw's fade-in (ECHO_REFUSED_F - cue) advances: a cue reset to
      // ECHO_REFUSED_F every frame would stay at alpha 0.
      if (!this.plateRefusedOn) {
        this.plateRefusedOn = true
        this.plateRefusedAge = 0
      }
      this.plateRefusedAge += 1
      this.spawn('fizzle', feetX, feetY - 6, FIZZLE_F)
      refuse(SLIME_PLATE_TEXT, ECHO_REFUSED_F - Math.min(GHOST_HINT_FADE_F, this.plateRefusedAge))
    } else if (this.plateRefusedOn) {
      // The ghost left the plate: the bubble counts down from where it was held, like any refusal.
      this.plateRefusedOn = false
      this.plateRefusedAge = 0
    }
    if (!quiet && f.plateRefused !== true && f.echoLimitRefused === true) {
      // A limited room's spent supply: the bubble says why, wherever Pip is, rather than "jump then C".
      this.spawn('fizzle', feetX, feetY - 6, FIZZLE_F)
      refuse(f.lampBurns === true ? FETCH_LAMP_TEXT : OUT_OF_ECHOES_TEXT)
    } else if (!quiet && f.echoRefused) {
      if (!walled) this.spawn('fizzle', feetX, feetY - 6, FIZZLE_F)
      // Every refused press says why, in its own words: a red mark with no reason left the player
      // guessing (world 4 fine-tuning list). The reason is the placement's own decision, shown as
      // it came; nothing here works it out again.
      const reason = f.echoRefusal ?? null
      const refusedEcho = echoRefusedText(f.echoKey ?? 'C')
      if (reason === 'charge') {
        refuse(NO_CHARGE_TEXT)
      } else if (reason === 'wall') {
        // The wall sign still marks where the ghost would have stood; the bubble says why, in words.
        refuse(NO_ROOM_TEXT)
      } else if (reason === 'one-echo') {
        refuse(ONE_ECHO_TEXT)
      } else if (reason === 'ground' || reason === 'net') {
        // Only a refusal on the ground or on a net has "jump" as its fix.
        refuse(refusedEcho)
      } else if (f.grounded || f.onNet === true) {
        // A caller that predates the reason fact keeps the old wording.
        refuse(refusedEcho)
      }
    }
    if (f.flagGrew === true) {
      // The late checkpoint flag made a Small Pip Super: say why, at the moment it happens.
      this.grewCue = FLAG_GREW_F
      this.grewText = FLAG_GREW_TEXT
    }
    if (f.secretTouched === true) {
      // The secret switch's golden flash plays on its first touch of the run, still under reduced
      // motion. The message only when this touch really opened the secret level.
      this.secretFlash = SECRET_FLASH_F
      if (f.secretFound === true) {
        this.secretCue = SECRET_FOUND_F
        this.secretText = SECRET_FOUND_TEXT
      }
    }
    // The Nimbus hint shows only while Pip rides: leaving Nimbus or dying ends it. It counts as
    // shown only after NIMBUS_SHOWN_F frames it was really on screen (the top bubble, past its
    // invisible first frame), so a hint queued behind another bubble or cut short by a death can
    // show again on the next mount.
    if (f.nimbusRiding !== true && this.nimbusCue > 0) {
      this.nimbusCue = 0
      this.nimbusVisibleF = 0
    }
    if (f.nimbusMounted === true && !this.nimbusShown && this.nimbusCue === 0) {
      // Getting on Nimbus: how to glide, once per level run.
      this.nimbusCue = NIMBUS_CUE_F
      this.nimbusVisibleF = 0
    }
    if (
      this.nimbusCue > 0 &&
      this.nimbusCue < NIMBUS_CUE_F &&
      this.refusedCue === 0 &&
      this.liftSpentCue === 0 &&
      this.grewCue === 0 &&
      this.secretCue === 0 &&
      f.nimbusRiding === true
    ) {
      this.nimbusVisibleF += 1
      if (this.nimbusVisibleF >= NIMBUS_SHOWN_F) this.nimbusShown = true
    }
    if (f.relicTaken === true) {
      // A Relic Coin taken: the coin cue shows what it was and how many are found.
      this.coinCue = COIN_CUE_F
    }
    if (f.liftSpent === true) {
      // A spent Echo on a lift: the picture of the empty ghost over the ground says where it comes
      // back. On a landing it shows alone; on the charge refusal it shows with the refusal's own
      // words (the draw puts the words under the picture), so the press never says less than off a lift.
      this.liftSpentCue = LIFT_SPENT_F
      // Only a refusal raised on the lift itself shares the picture bubble; a charge refusal from the
      // air keeps its own red bubble even when Pip lands on a lift while it is still up.
      if (refusedNow && this.refusedCharge) this.refusedJoinedLift = true
    } else if (f.onSpentLift !== true) {
      // He left the lift, got his charge back, died or cleared the level: the sign ends at once.
      this.liftSpentCue = 0
      // A charge refusal that shared the sign's bubble ends with it: leaving the lift must not bring
      // it back as a red bubble. A refusal raised on this very step (a press in the air after leaving)
      // is a new one and keeps its own red bubble.
      if (this.refusedJoinedLift && !refusedNow) {
        this.refusedCue = 0
        this.refusedJoinedLift = false
      }
    }

    // A refused warp raises the same bubble with its own words: the Echo is there, the spot is not.
    // It is not gated on `grounded` — a warp is pressed in mid-air by definition.
    const warpText = f.warpRefusedText ?? null
    if (warpText !== null && !quiet) {
      this.spawn('fizzle', feetX, feetY - 6, FIZZLE_F)
      refuse(warpText)
    }

    // The Prism Keeper's ring follows with no ghost out: the same bubble, JUMP THEN C, raised while
    // the hint is asked for and with no fizzle or sound — nothing was refused. It must not cover the
    // answer to a press: it stands down while a refusal is up (this step's or one still counting).
    // It goes the frame the ring stops following (the cage locks, a ghost comes out).
    const otherCue = refusedNow || (warpText !== null && !quiet)
    if (f.ghostHint === true) {
      if (refusedNow) {
        // A refusal answers the press: the hint stands down until the refusal is gone.
        this.ghostHintOn = false
        this.ghostHintAge = 0
      } else if (this.refusedCue === 0 || this.ghostHintOn) {
        // Held while it is asked for, and aged over its first frames so the bubble fades in and stays readable:
        // the draw reads the age as ECHO_REFUSED_F - cue.
        if (!this.ghostHintOn) {
          this.ghostHintOn = true
          this.ghostHintAge = 0
        }
        this.ghostHintAge += 1
        refuse(echoRefusedText(f.echoKey ?? 'C'), ECHO_REFUSED_F - Math.min(GHOST_HINT_FADE_F, this.ghostHintAge))
      }
    } else if (this.ghostHintOn) {
      this.ghostHintOn = false
      this.ghostHintAge = 0
      if (!otherCue) this.refusedCue = 0
    }

    if (f.blockHit !== null) {
      const e = this.spawn('block-bump', 0, 0, BLOCK_BUMP_F)
      if (e) {
        e.col = f.blockHit.col
        e.row = f.blockHit.row
      }
    }

    // A death and a room restart clear the bubbles and the wall sign: nothing said before them is
    // still true, and no mark stays at the old place. A pause holds the step and they stay as they are.
    if (f.died || f.roomRestarted === true) {
      this.refusedCue = 0
      this.refusedCharge = false
      this.refusedJoinedLift = false
      this.grewCue = 0
      this.secretCue = 0
      this.nimbusCue = 0
      this.nimbusVisibleF = 0
      this.coinCue = 0
      this.liftSpentCue = 0
      this.clearWallSign()
    }
  }

  /** The level is cleared (the results or ending screen shows): the bubbles and the lift sign end. */
  clearOnLevelClear(): void {
    this.secretCue = 0
    this.nimbusCue = 0
    this.nimbusVisibleF = 0
    this.coinCue = 0
    this.liftSpentCue = 0
    this.refusedJoinedLift = false
  }

  /**
   * How the wall sign looks now. It knocks against the wall as it appears and fades at its end; with
   * reduced motion it stands still, shows once and is gone. The result is shared; read it before the next call.
   */
  wallSignLook(): WallSignLook {
    const age = WALL_SIGN_F - this.wallSignF
    // Fade over the last WALL_SIGN_FADE_F frames of the sign's life; the extra 1 is the current frame.
    this.signLook.alpha = this.reducedMotion ? 1 : Math.min(1, this.wallSignF / (WALL_SIGN_FADE_F + 1))
    this.signLook.knock = this.reducedMotion || age >= WALL_SIGN_KNOCK_F ? 0 : age % 4 < 2 ? 1 : -1
    return this.signLook
  }

  private clearWallSign(): void {
    this.wallSign = null
    this.wallSignF = 0
  }

  /** The ground shakes: a glow well has woken. */
  rumble(): void {
    this.shake = SHAKE_F
    this.shakePeak = SHAKE_F
  }

  /** Pip is seen to arrive at his ghost: a ring, a burst of sparks, and he lands in a squash. */
  warpArrival(x: number, y: number): void {
    this.spawn('spawn-ring', x, y, SPAWN_RING_F)
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2
      this.particle('spark', x, y - 6, Math.cos(a) * 2.2, Math.sin(a) * 1.8 - 0.5, SPARK_F + 6)
    }
    this.startSquash('squash')
  }

  /** Pip's draw scale for squash and stretch: 1 × 1 when nothing is playing. */
  pipScale(): { readonly sx: number; readonly sy: number } {
    const t = this.squashTimer / SQUASH_F
    if (t <= 0) {
      this.scale.sx = 1
      this.scale.sy = 1
    } else if (this.squashKind === 'stretch') {
      this.scale.sx = 1 - 0.2 * t
      this.scale.sy = 1 + 0.25 * t
    } else {
      this.scale.sx = 1 + 0.3 * t
      this.scale.sy = 1 - 0.25 * t
    }
    return this.scale
  }

  /** The render offset for the shake, in whole logical pixels; 0, 0 when still or reduced. */
  shakeOffset(): { readonly x: number; readonly y: number } {
    if (this.reducedMotion || this.shake <= 0) {
      this.offset.x = 0
      this.offset.y = 0
    } else {
      const amp = Math.max(1, Math.round((SHAKE_PX * this.shake) / this.shakePeak))
      this.offset.x = this.shake % 2 === 0 ? amp : -amp
      this.offset.y = this.shake % 3 === 0 ? -amp : this.shake % 3 === 1 ? amp : 0
    }
    return this.offset
  }

  /** The block's lift in pixels, 0 when it is not bumping. */
  blockLift(col: number, row: number): number {
    for (const e of this.effects) {
      if (!e.active || e.kind !== 'block-bump' || e.col !== col || e.row !== row) continue
      const t = e.age / e.life
      return Math.round(Math.sin(t * Math.PI) * 4)
    }
    return 0
  }

  /**
   * The death pop's offset from where Pip died, and which of the two death frames to show. It
   * holds still for 4 frames (the hit reads), then hops up and drops.
   */
  static deathPose(age: number): { readonly dy: number; readonly frame: number } {
    if (age < 4) return { dy: 0, frame: 0 }
    const t = age - 4
    return { dy: Math.round(-3.2 * t + 0.4 * t * t), frame: Math.floor(age / 3) % 2 }
  }

  private startSquash(kind: 'stretch' | 'squash'): void {
    this.squashKind = kind
    this.squashTimer = SQUASH_F
  }

  private age(e: Effect): void {
    e.age += 1
    if (e.age >= e.life) e.active = false
  }

  private spawn(kind: EffectKind, x: number, y: number, life: number): Effect | null {
    for (const e of this.effects) {
      if (e.active) continue
      e.active = true
      e.kind = kind
      e.x = x
      e.y = y
      e.age = 0
      e.life = life
      e.facing = 1
      e.superForm = false
      e.supported = false
      return e
    }
    return null
  }

  private dust(x: number, y: number, vx: number): void {
    this.particle('dust', x, y, vx + (this.random() - 0.5) * 0.3, -0.15 - this.random() * 0.2, DUST_F)
  }

  /** `n` drops thrown up out of the water, out to both sides. */
  private splash(x: number, y: number, n: number): void {
    for (let i = 0; i < n; i++) {
      const out = n === 1 ? 0 : (i / (n - 1)) * 2 - 1
      this.particle('drop', x + out * 6, y - 3, out * 1.1 + (this.random() - 0.5) * 0.5, -(n > 4 ? 1.7 : 1) - this.random() * 0.9 * (1.4 - Math.abs(out)), DROP_F)
    }
  }

  private particle(kind: ParticleKind, x: number, y: number, vx: number, vy: number, life: number): void {
    for (const p of this.particles) {
      if (p.active) continue
      p.active = true
      p.kind = kind
      p.x = x
      p.y = y
      p.vx = vx
      p.vy = vy
      p.age = 0
      p.life = life
      return
    }
  }
}
