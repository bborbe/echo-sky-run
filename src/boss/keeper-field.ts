// The bridge between the Prism Keeper's rules and the level sim.
//
// `sim.ts` knows only `BossHook`; this file owns the fight state, the walls the sim pushes with and
// refuses to the warp (round 1's one wall, round 2's two cage walls), the sprite pool and the
// presentation the status reads. The rules advance in the wall phase (`stepWall`), before the warp
// and Pip, so the walls this step puts down are the ones both of them meet; `step` itself has nothing
// left to advance.

import type { BossEcho, BossHook, BossSprite, BossStatus, BossWall, KeeperLook } from '../game/sim.ts'
import type { Prop } from '../game/props.ts'
import type { PlayerInput } from '../physics/player.ts'
import {
  createKeeperState,
  keeperCageHeight,
  keeperCageLeftX,
  keeperCageRightX,
  keeperDefeated,
  keeperDialBox,
  keeperDomeCenterX,
  keeperDomeLit,
  keeperGhostHint,
  keeperCageHoldHint,
  keeperPipCaged,
  keeperCagePicture,
  keeperEchoBar,
  keeperFreeBlow,
  keeperImpatient,
  keeperImpatientFrame,
  keeperHitPose,
  keeperHitsPlayer,
  keeperBump,
  keeperCorner,
  keeperShardsUp,
  keeperShutterLamps,
  keeperShutterLeft,
  keeperShutterOpen,
  keeperStrike,
  keeperStrikeAnnounce,
  keeperStrikeThrow,
  keeperStuckSide,
  keeperPipInCage,
  resetKeeperState,
  respawnKeeper,
  startKeeperRound2,
  startKeeperRound3,
  stepKeeper,
  KEEPER_BODY_H,
  KEEPER_BODY_TOP_Y,
  KEEPER_BODY_W,
  KEEPER_CAGE_RISE_F,
  KEEPER_CAGE_HALF,
  KEEPER_DIAL_H,
  KEEPER_DIAL_W,
  KEEPER_DIAL_X,
  KEEPER_DIAL_Y,
  KEEPER_DOME_BACK_PX,
  KEEPER_DOME_HALF_W,
  KEEPER_DOME_Y,
  KEEPER_ENDING_BOW_F,
  KEEPER_ENDING_CRACK_F,
  KEEPER_ENDING_EXIT_F,
  KEEPER_ENDING_F,
  KEEPER_ENDING_FALL_EVERY_F,
  KEEPER_ENDING_FALL_F,
  KEEPER_ENDING_LIGHT_F,
  KEEPER_ENDING_MOLE_F,
  KEEPER_ENDING_PIECES,
  KEEPER_ENDING_STEP_F,
  KEEPER_EXIT_H,
  KEEPER_EXIT_W,
  KEEPER_EXIT_X,
  KEEPER_EXIT_Y,
  KEEPER_FLOOR_Y,
  KEEPER_HAMMER_H,
  KEEPER_HAMMER_W,
  KEEPER_HITS_PER_ROUND,
  KEEPER_HOME_BODY_X,
  KEEPER_MUSHROOM_FLAT_H,
  KEEPER_MUSHROOM_H,
  KEEPER_MUSHROOM_W,
  KEEPER_MUSHROOM_X,
  KEEPER_ROOM_LEFT,
  KEEPER_ROOM_RIGHT,
  KEEPER_SHARD_H,
  KEEPER_SHUTTER_LAMPS,
  KEEPER_SHUTTER_OPEN_F,
  KEEPER_STUCK_DOME_DX,
  KEEPER_STUCK_F,
  KEEPER_WALL_H,
  KEEPER_WALL_TOP_Y,
  KEEPER_WALL_W,
  KEEPER_WIRE_PULSE_F,
  KEEPER_WIRE_Y,
  type KeeperState,
} from './keeper.ts'
import { put, type MutableSprite } from './fists-sprites.ts'
import { keeperEntranceDone, keeperEntranceWallStep } from './keeper-entrance.ts'

/** The dome's drawn size: as wide as its landing band, 16 px tall from its top. */
export const KEEPER_DOME_W = KEEPER_DOME_HALF_W * 2
export const KEEPER_DOME_H = 16
/** The sign over the open dome: 18 x 17, two red chevrons pointing down at it. */
export const KEEPER_ARROW_W = 18
export const KEEPER_ARROW_H = 17
/** The chevron on the dome itself: 18 x 11, and how far under the dome's top it starts. */
export const KEEPER_DOME_MARK_W = 18
export const KEEPER_DOME_MARK_H = 11
export const KEEPER_DOME_MARK_DY = 1
/** The target ring on the lit dome: 40 x 20, two px outside the dome's glass on every side it shows. */
export const KEEPER_DOME_TARGET_W = 40
export const KEEPER_DOME_TARGET_H = 20
/** The least gap between the sign's tip and the dome's top, and how far the sign dips towards it and back. */
export const KEEPER_ARROW_GAP = 2
export const KEEPER_ARROW_BOB = 3
/** The HIT tag under the lamp a hit has put out: 23 x 11, in the overlay font. */
export const KEEPER_HIT_TAG_W = 23
export const KEEPER_HIT_TAG_H = 11
/** How long the HIT tag stays. Shorter than round 2's recover, so it never jumps with him when he goes home. */
export const KEEPER_HIT_CUE_F = 38
/** The target ring's breath: one slow cycle a second, never a flicker. */
export const KEEPER_TARGET_PULSE_F = 60
/**
 * How bright the target ring on the lit dome is: a slow breath between dim and full, one cycle a second, and a
 * steady ring when motion is reduced. Never a jump: each frame moves it only a little.
 */
export function keeperTargetPulse(frames: number, still: boolean): number {
  if (still) return 0.7
  const a = (((frames % KEEPER_TARGET_PULSE_F) + KEEPER_TARGET_PULSE_F) % KEEPER_TARGET_PULSE_F) / KEEPER_TARGET_PULSE_F
  return 0.35 + 0.65 * (0.5 - 0.5 * Math.cos(a * Math.PI * 2))
}
/** How far the sign over the open dome is lifted off it: it dips once a second, with the ring, and hangs still when motion is reduced. */
export function keeperArrowLift(frames: number, still: boolean): number {
  return still ? 0 : Math.round(KEEPER_ARROW_BOB * (0.5 + 0.5 * Math.cos((frames / KEEPER_TARGET_PULSE_F) * Math.PI * 2)))
}
/**
 * The six lamps for the hits: two for each of the three rounds, drawn as three pairs across the top of
 * the cave with a clear gap between the pairs. A lit lamp is a hit still to land; a finished round's
 * pair stays dark.
 */
export const KEEPER_LAMP_W = 10
export const KEEPER_LAMP_H = 10
export const KEEPER_LAMP_PAIRS = 3
/** Left edge of the first pair, centred in the room and clear of the dial bubble and the dome. */
export const KEEPER_LAMP_X = 142
export const KEEPER_LAMP_Y = 70
/** Gap inside a pair: the two hits of one round. */
export const KEEPER_LAMP_GAP = 4
/** Gap between two rounds' pairs, wider than the one inside, so the three forms read at a glance. */
export const KEEPER_LAMP_PAIR_GAP = 14
/** One lamp's pitch inside its pair, and one pair's pitch to the next. */
export const KEEPER_LAMP_STEP = KEEPER_LAMP_W + KEEPER_LAMP_GAP
export const KEEPER_LAMP_PAIR_PITCH = 2 * KEEPER_LAMP_W + KEEPER_LAMP_GAP + KEEPER_LAMP_PAIR_GAP
/**
 * The plate the lamps hang in, as the Fists' plate hangs their pips: a basalt bar from the roof with his crown at
 * its left and a steel socket for each lamp. It starts 22 px left of the first lamp (the crown's room) and 6 px
 * above it, so the lamps sit in their sockets at the same places as before.
 */
export const KEEPER_LAMP_PLATE_X = KEEPER_LAMP_X - 22
export const KEEPER_LAMP_PLATE_Y = KEEPER_LAMP_Y - 6
export const KEEPER_LAMP_PLATE_W = 128
export const KEEPER_LAMP_PLATE_H = 24
/** The frame round the pair of the round he is in: 30 x 16, 3 px outside its two lamps. */
export const KEEPER_LAMP_FRAME_W = 30
export const KEEPER_LAMP_FRAME_H = 16
export const KEEPER_LAMP_FRAME_PAD = 3

/** The left edge of the lamp that hit number `hits` (1..6) puts out: pair by pair, the right one of a pair first. */
export function keeperLampOutX(hits: number): number {
  const i = Math.max(0, hits - 1)
  return KEEPER_LAMP_X + Math.floor(i / KEEPER_HITS_PER_ROUND) * KEEPER_LAMP_PAIR_PITCH + (KEEPER_HITS_PER_ROUND - 1 - (i % KEEPER_HITS_PER_ROUND)) * KEEPER_LAMP_STEP
}

/** How many lamps of `round` (1..3) are lit: the hits still to land in that round; 0 once it is won. */
export function keeperRoundLampsLeft(state: KeeperState, round: number): number {
  if (round < state.round) return 0
  if (round > state.round) return KEEPER_HITS_PER_ROUND
  return state.hp
}
/** The rose glow on the corner floor while the claw is raised. */
export const KEEPER_GLOW_H = 4
/** Round 3's light: a strip as tall as the cave, 12 px wide, sweeping from the left rock to the right. */
export const KEEPER_LIGHT_W = 12
export const KEEPER_LIGHT_H = 128
/** One piece of armour falling off at the end: 18 x 14. */
export const KEEPER_ARMOR_W = 18
export const KEEPER_ARMOR_H = 14
/** Where each armour piece starts on his body, relative to his left edge and his top. */
export const KEEPER_ARMOR_DX: readonly number[] = [8, 2, 30, -2, 22, 14, -8, 26]
export const KEEPER_ARMOR_DY: readonly number[] = [40, 0, 66, 12, 46, 60, 44, 70]
/** The small mole's drawn size, no bigger than Pip, and where he stands. */
export const KEEPER_MOLE_W = 16
export const KEEPER_MOLE_H = 16
/** He takes his glasses off, sees, and when the way out is open is glad, looking back at it all by turns. */
function keeperMoleFrame(f: number): number {
  if (f < KEEPER_ENDING_MOLE_F + 6) return 0
  if (f < KEEPER_ENDING_MOLE_F + 14) return 1
  if (f < KEEPER_ENDING_EXIT_F + 24) return 2
  return Math.floor((f - KEEPER_ENDING_EXIT_F) / 24) % 2 === 1 ? 3 : 2
}
export const KEEPER_MOLE_DX = 24
/** The bubble that shows the dial (until its first ring, after a clang, and while he waits), and where it sits above his head. */
export const KEEPER_BUBBLE_W = 28
export const KEEPER_BUBBLE_H = 24
/** One lamp on the shutter, 4 x 3. */
export const KEEPER_SHUTTER_LAMP_W = 4
export const KEEPER_SHUTTER_LAMP_H = 3
/** The ring's drawn size: the cage's outer width, 8 px tall on the floor. */
export const KEEPER_RING_W = 80
export const KEEPER_RING_H = 8
/** What the hammer leaves of the empty cage: as wide as the cage was, lower than Small Pip. */
export const KEEPER_CAGE_BROKEN_W = 80
export const KEEPER_CAGE_BROKEN_H = 14
/** The cage wall's drawn height per rise step (frame index 0..11 = step 1..12). */
export const KEEPER_CAGE_WALL_H: readonly number[] = Array.from({ length: KEEPER_CAGE_RISE_F }, (_, i) =>
  keeperCageHeight(i + 1),
)
/** The interlude's cage walls are drawn but not solid: no step index is ever out of range. */
export function keeperCageWallFrame(state: KeeperState): number {
  if (state.cageH >= KEEPER_WALL_H) return KEEPER_CAGE_RISE_F - 1
  for (let i = 0; i < KEEPER_CAGE_WALL_H.length; i += 1) {
    if (KEEPER_CAGE_WALL_H[i] >= state.cageH) return i
  }
  return 0
}

export interface KeeperField extends BossHook {
  readonly state: KeeperState
  /** A deep copy of the fight, for a search that branches over the real step. */
  clone(): KeeperField
}

/**
 * The body pose drawn this frame, by the rules' phase: announce, push, search, claw, hit, turn, look,
 * drive the ring, the two impatient frames with a ghost that cannot serve, flash, stuck and scratch.
 */
export function keeperBodyFrame(state: KeeperState, reducedMotion = false): number {
  switch (state.phase) {
    case 'push-announce':
      return 0
    case 'push':
      return 1
    case 'search':
      return keeperStrikeAnnounce(state) ? 3 : 2
    case 'back':
      return 5
    case 'turn':
      if (keeperHitPose(state)) return 4
      return state.lookingBack ? 6 : 5
    case 'interlude':
      return state.interludeFrame >= 58 && state.interludeFrame < 158 ? 8 : 7
    case 'ring-follow':
      if (keeperImpatient(state)) return keeperImpatientFrame(state, reducedMotion)
      return 7
    case 'ring-stay':
    case 'cage-rise':
      return 7
    case 'hammer-up':
    case 'hammer-down':
      return 8
    case 'stuck':
      return 9
    case 'scratch':
      return 10
    case 'burst':
      return 4
    case 'recover':
      return state.recoverFrame < 18 ? 4 : 5
    case 'clock-announce':
      return 0
    case 'clock-throw':
      return 1
    case 'clock-watch':
      return keeperStrikeAnnounce(state) ? 3 : 2
    case 'clock-reset':
      return state.lookingBack ? 6 : 5
    case 'done':
      return 4
  }
}

/** The left edge of his box once the hammer is stuck in the cage round `ringX`: the rules' own place, for the drawing. */
export function keeperStuckBodyX(ringX: number): number {
  return keeperStuckSide(ringX) > 0 ? ringX + KEEPER_CAGE_HALF + KEEPER_WALL_W : ringX - KEEPER_STUCK_DOME_DX - KEEPER_DOME_BACK_PX
}

/** The lesson's picture beside the cage: 64 x 46, the size of its mask in the drawing. */
export const KEEPER_CAGE_HINT_W = 64
export const KEEPER_CAGE_HINT_H = 46
/** How high the cage picture's bottom edge stands above the floor. */
const KEEPER_CAGE_HINT_Y = 54
/** The edge tolerance the sim's box overlaps use. */
const EPS = 1e-9

/**
 * A ghost inside the cage or under a rising wall helps nobody, and neither Pip nor the ghost is ever
 * inside a wall. A rising cage wall pushes a ghost it overlaps into the cage, as it pushes Pip; a
 * ghost left overlapping a standing wall is pushed out of it to the side its middle is on, or into the
 * cage when there is no room for it between the wall and the rock.
 */
function pushGhostsOutOfCage(state: KeeperState, echoes: readonly BossEcho[]): void {
  if (state.round !== 2 || !state.cageOn || state.cageH <= 0 || state.phase === 'interlude' || state.phase === 'stuck') return
  const top = KEEPER_FLOOR_Y - state.cageH
  const lx = keeperCageLeftX(state.ringX)
  const rx = keeperCageRightX(state.ringX)
  const rising = state.phase === 'cage-rise'
  for (let i = 0; i < echoes.length; i += 1) {
    const e = echoes[i]
    if (e.y + e.h <= top + EPS || e.y >= KEEPER_FLOOR_Y - EPS) continue
    const wasTracked = state.ghostX >= 0 && Math.abs(e.x + e.w / 2 - state.ghostX) < 0.01 && Math.abs(e.y - state.ghostY) < 0.01
    let moved = false
    if (e.x + e.w > lx + EPS && e.x < lx + KEEPER_WALL_W - EPS) {
      const inside = rising || e.x + e.w / 2 >= lx + KEEPER_WALL_W / 2 || lx - e.w < KEEPER_ROOM_LEFT
      ;(e as { x: number }).x = inside ? lx + KEEPER_WALL_W : lx - e.w
      moved = true
    } else if (e.x + e.w > rx + EPS && e.x < rx + KEEPER_WALL_W - EPS) {
      const inside = rising || e.x + e.w / 2 <= rx + KEEPER_WALL_W / 2 || rx + KEEPER_WALL_W + e.w > KEEPER_ROOM_RIGHT
      ;(e as { x: number }).x = inside ? rx - e.w : rx + KEEPER_WALL_W
      moved = true
    }
    if (moved && wasTracked) state.ghostX = e.x + e.w / 2
  }
}

/** Build the Keeper for a level. Allocates once, at level load; the step allocates nothing. */
export function createKeeperField(): KeeperField {
  return buildKeeper(createKeeperState(), null)
}

/** The feet and wall bookkeeping a copy starts from. */
interface KeeperCopy {
  readonly prevFeetY: number
  readonly lastFeetY: number
  readonly wallPrevX: number
  readonly cagePrevXL: number
  readonly cagePrevXR: number
}

function buildKeeper(state: KeeperState, copy: KeeperCopy | null): KeeperField {
  const wall: BossWall = {
    x: state.wallX,
    prevX: copy === null ? state.wallX : copy.wallPrevX,
    box: { x: state.wallX, y: KEEPER_WALL_TOP_Y, w: state.wallOn ? KEEPER_WALL_W : 0, h: state.wallOn ? KEEPER_WALL_H : 0 },
    grew: 0,
  }
  const cageL: BossWall = {
    x: keeperCageLeftX(state.ringX),
    prevX: copy === null ? keeperCageLeftX(state.ringX) : copy.cagePrevXL,
    box: { x: keeperCageLeftX(state.ringX), y: KEEPER_FLOOR_Y, w: 0, h: 0 },
    grew: 0,
  }
  const cageR: BossWall = {
    x: keeperCageRightX(state.ringX),
    prevX: copy === null ? keeperCageRightX(state.ringX) : copy.cagePrevXR,
    box: { x: keeperCageRightX(state.ringX), y: KEEPER_FLOOR_Y, w: 0, h: 0 },
    grew: 0,
  }
  const walls: readonly BossWall[] = [cageL, cageR]
  // Last frame's feet, for the dome and body landings: a fast fall cannot skip them.
  let prevFeetY = copy === null ? Number.NaN : copy.prevFeetY
  let lastFeetY = copy === null ? Number.NaN : copy.lastFeetY
  // The player's reduced-motion setting: the impatient gesture keeps one still frame while it is on.
  let reducedMotion = false
  // The sprite pool is fixed: wall, ring, two cage walls, hammer, mushroom, body, dome, its target ring,
  // sign and mark, the lamp plate with its frame and six lamps, glow, shards, the shutter, the dial bubble, the exit,
  // and the end scene's cracked dome, light and eight armour pieces with the small mole.
  const pool: MutableSprite[] = Array.from({ length: 39 }, () => ({ name: '', x: 0, y: 0, w: 0, h: 0 }))
  const visible: MutableSprite[] = []

  // What the drawing is told, one object written anew for each status. The frames of the last hit, knock and wrong
  // landing are noted here, because the rules only count them.
  const look: { -readonly [K in keyof KeeperLook]: KeeperLook[K] } = {
    phase: state.phase, t: 0, round: 1, hits: 0, dir: state.dir, bodyX: state.bodyX, strike: -1, knock: -1, hurt: -1, bump: -1,
    over: false, impatient: false, pipX: 0, dome: 'lit', lamps: -1, wall: false, wallX: 0, cage: 0, hammer: false, hammerX: 0, hammerY: 0, dive: -1, diveX: 0, ending: -1,
    entrance: -1,
  }
  // Whether Pip is out of a cage that closed on him: then the blow will leave the hammer stuck.
  let escaped = false
  // Frames into his entrance; -1 once it is over. A fresh field opens with it, a copied fight is under way.
  let entranceFrame = copy === null ? 0 : -1
  // Round 2's second hit has just started round 3: the live Echoes end (sim's `endsEchoes`).
  let endedEchoes = false
  const noted = { phase: state.phase as string, phaseAt: state.frames, hits: state.hitsLanded, hitAt: -1, knocks: state.knocks, knockAt: -1, bumps: 0, bumpAt: -1 }

  /** Note what has begun since the last step: only the drawing asks. */
  function note(): void {
    const f = state.frames
    if (f < noted.phaseAt) noted.hitAt = noted.knockAt = noted.bumpAt = -1
    if (state.phase !== noted.phase || f < noted.phaseAt) {
      noted.phase = state.phase
      noted.phaseAt = f
    }
    if (state.hitsLanded > noted.hits) noted.hitAt = f
    noted.hits = state.hitsLanded
    if (state.knocks > noted.knocks) noted.knockAt = f
    noted.knocks = state.knocks
    const bumps = state.clangs + state.clonks
    if (bumps > noted.bumps) noted.bumpAt = f
    noted.bumps = bumps
  }

  /** Frames since the last hit landed, -1 before the first. The fight's own count stands still in the end scene, which has one of its own. */
  function sinceHit(): number {
    return noted.hitAt < 0 ? -1 : state.frames - noted.hitAt + Math.max(0, state.endingFrame)
  }

  function lookNow(hammer: boolean): KeeperLook {
    note()
    const f = state.frames
    look.phase = state.phase
    // The interlude keeps a clock of its own.
    look.t = state.phase === 'interlude' ? state.interludeFrame : f - noted.phaseAt
    look.round = state.round
    look.hits = state.hitsLanded
    look.dir = state.dir
    look.bodyX = state.bodyX
    look.strike = state.strikeFrame
    look.knock = noted.knockAt < 0 ? -1 : f - noted.knockAt
    look.hurt = sinceHit()
    look.bump = noted.bumpAt < 0 ? -1 : f - noted.bumpAt
    look.over = state.lookingBack
    look.impatient = keeperImpatient(state)
    look.pipX = state.pipX
    look.ending = state.phase === 'done' ? Math.max(0, state.endingFrame) : -1
    look.entrance = entranceFrame >= 0 ? entranceFrame : -1
    look.dome = look.ending >= 0 ? 'cracked' : keeperDomeLit(state) ? 'lit' : state.round === 3 ? 'shut' : 'dark'
    look.lamps = state.round === 3 && look.ending < 0 ? keeperShutterLamps(state) : -1
    look.wall = state.wallOn && state.round !== 2
    look.wallX = state.wallX
    // Gone at a stroke once the hammer is stuck in it: the drawing lets the walls come down in splinters.
    look.cage = state.cageOn && state.phase !== 'stuck' ? state.cageH : 0
    look.hammer = hammer
    look.hammerX = state.ringX
    look.hammerY = state.hammerY
    look.dive = state.phase === 'hammer-down' && escaped ? state.hammerFrame : -1
    look.diveX = keeperStuckBodyX(state.ringX)
    return look
  }

  function syncWall(grew: -1 | 0 | 1, prevX: number): void {
    wall.x = state.wallX
    wall.prevX = grew !== 0 ? state.wallX : prevX
    wall.box.x = state.wallX
    wall.box.y = KEEPER_WALL_TOP_Y
    wall.box.w = state.wallOn ? KEEPER_WALL_W : 0
    wall.box.h = state.wallOn ? KEEPER_WALL_H : 0
    wall.grew = grew
  }

  function syncCage(): void {
    const lx = keeperCageLeftX(state.ringX)
    const rx = keeperCageRightX(state.ringX)
    // The blow on the empty cage breaks it: from the stuck frame both walls are solid to nobody
    // (Pip, a ghost or the warp). The demo cage of the interlude is never solid either. While the
    // hammer is still coming the walls are as solid as before.
    const broken = state.phase === 'stuck'
    const solid = state.cageOn && state.cageH > 0 && state.phase !== 'interlude' && !broken
    // A broken wall's box is a zero-size point parked off the room, so it overlaps nothing.
    const boxY = broken ? -1000 : KEEPER_FLOOR_Y - state.cageH
    cageL.x = lx
    cageL.prevX = state.cageGrewL !== 0 ? lx : cageL.prevX
    cageL.box.x = lx
    cageL.box.y = boxY
    cageL.box.w = solid ? KEEPER_WALL_W : 0
    cageL.box.h = solid ? state.cageH : 0
    cageL.grew = solid ? state.cageGrewL : 0
    cageR.x = rx
    cageR.prevX = state.cageGrewR !== 0 ? rx : cageR.prevX
    cageR.box.x = rx
    cageR.box.y = boxY
    cageR.box.w = solid ? KEEPER_WALL_W : 0
    cageR.box.h = solid ? state.cageH : 0
    cageR.grew = solid ? state.cageGrewR : 0
  }

  /**
   * What the entrance draws: him, rising out of the floor at his home place, and his crystal wall growing in
   * front of him with the wall's own rise (the cage walls' steps, 60 to 75), the wall itself once it stands.
   * Nothing of the fight's marks, lamps or target ring yet.
   */
  function writeEntrance(): readonly BossSprite[] {
    let n = 0
    n = put(pool, n, 'keeper-body', state.bodyX, KEEPER_BODY_TOP_Y, KEEPER_BODY_W, KEEPER_BODY_H, 0, state.dir < 0)
    const step = keeperEntranceWallStep(entranceFrame)
    if (step >= KEEPER_CAGE_RISE_F) {
      n = put(pool, n, 'keeper-wall', state.wallX, KEEPER_WALL_TOP_Y, KEEPER_WALL_W, KEEPER_WALL_H)
    } else if (step > 0) {
      const h = keeperCageHeight(step)
      n = put(pool, n, `keeper-cage-wall-${step}`, state.wallX, KEEPER_FLOOR_Y - h, KEEPER_WALL_W, h)
    }
    for (let i = 0; i < n; i += 1) visible[i] = pool[i]
    visible.length = n
    return visible as readonly BossSprite[]
  }

  function writeSprites(): readonly BossSprite[] {
    let n = 0
    if (state.wallOn && (state.round === 1 || state.round === 3)) {
      n = put(pool, n, 'keeper-wall', state.wallX, KEEPER_WALL_TOP_Y, KEEPER_WALL_W, KEEPER_WALL_H)
    }
    const ending = state.phase === 'done' && state.endingFrame >= 0 ? state.endingFrame : -1
    if (state.round === 3 && ending < 0) {
      // The exit is sealed until the end: a brass seal over the goal flag's cell.
      n = put(pool, n, 'keeper-exit-seal', KEEPER_EXIT_X, KEEPER_EXIT_Y, KEEPER_EXIT_W, KEEPER_EXIT_H)
    }
    if (state.ringOn) {
      n = put(pool, n, 'keeper-ring', state.ringX - KEEPER_RING_W / 2, KEEPER_FLOOR_Y - KEEPER_RING_H, KEEPER_RING_W, KEEPER_RING_H)
    }
    if (state.cageOn && state.cageH > 0) {
      const lx = keeperCageLeftX(state.ringX)
      const rx = keeperCageRightX(state.ringX)
      if (state.phase === 'stuck') {
        // The broken cage: splinters on the floor where the walls stood, one picture for both.
        n = put(pool, n, 'keeper-cage-broken', state.ringX - KEEPER_CAGE_BROKEN_W / 2, KEEPER_FLOOR_Y - KEEPER_CAGE_BROKEN_H, KEEPER_CAGE_BROKEN_W, KEEPER_CAGE_BROKEN_H)
      } else {
        const frame = keeperCageWallFrame(state)
        const h = KEEPER_CAGE_WALL_H[frame]
        const name = `keeper-cage-wall-${frame + 1}`
        n = put(pool, n, name, lx, KEEPER_FLOOR_Y - h, KEEPER_WALL_W, h)
        n = put(pool, n, name, rx, KEEPER_FLOOR_Y - h, KEEPER_WALL_W, h)
      }
    }
    const hammerVisible =
      state.round === 2 &&
      (state.phase === 'hammer-up' || state.phase === 'hammer-down' || state.phase === 'stuck') &&
      state.cageOn
    const interludeHammer = state.phase === 'interlude' && state.interludeFrame >= 58 && state.interludeFrame < 188
    if (hammerVisible || interludeHammer) {
      n = put(pool, n, 'keeper-hammer', state.ringX - KEEPER_HAMMER_W / 2, state.hammerY, KEEPER_HAMMER_W, KEEPER_HAMMER_H)
    }
    if (state.mushroomFlat) {
      n = put(pool, n, 'keeper-mushroom-flat', KEEPER_MUSHROOM_X - KEEPER_MUSHROOM_W / 2, KEEPER_FLOOR_Y - KEEPER_MUSHROOM_FLAT_H, KEEPER_MUSHROOM_W, KEEPER_MUSHROOM_FLAT_H)
    } else {
      n = put(pool, n, 'keeper-mushroom', KEEPER_MUSHROOM_X - KEEPER_MUSHROOM_W / 2, KEEPER_FLOOR_Y - KEEPER_MUSHROOM_H, KEEPER_MUSHROOM_W, KEEPER_MUSHROOM_H)
    }
    // The lesson in a picture beside the cage: Pip in it, his ghost outside. It is up from the first frame of
    // round 2 — beside the ring while the ring follows with no ghost out, and through the lock's stay and the
    // walls' rise so it never blinks out before the first cage closes — and beside the cage whenever Pip is in
    // one without a ghost that can warp him out.
    const lockedNoGhost = (state.phase === 'ring-stay' || state.phase === 'cage-rise') && !state.ringLockedOnGhost
    if (keeperCagePicture(state) || keeperGhostHint(state) || lockedNoGhost) {
      // Beside the ring on the side away from him: while the ring follows he stands at home at the room's right
      // end, and a locked ring sends him to the far rock, so the picture never sits under his body or his claw.
      const limit = keeperGhostHint(state) ? KEEPER_HOME_BODY_X - 8 : KEEPER_ROOM_RIGHT
      const right = state.ringX + KEEPER_CAGE_HALF + KEEPER_WALL_W + 4
      const x = right + KEEPER_CAGE_HINT_W <= limit ? right : state.ringX - KEEPER_CAGE_HALF - KEEPER_WALL_W - 4 - KEEPER_CAGE_HINT_W
      n = put(pool, n, 'keeper-cage-hint', x, KEEPER_FLOOR_Y - KEEPER_CAGE_HINT_Y, KEEPER_CAGE_HINT_W, KEEPER_CAGE_HINT_H)
    }
    const domeX = keeperDomeCenterX(state) - KEEPER_DOME_HALF_W
    if (ending >= 0) {
      // The end: the dome cracks, light runs from left to right, the armour falls off
      // piece by piece, a small mole stands, bows and pushes the exit open. The body first, as in the
      // fight, so the cracked dome and the falling armour are seen in front of it.
      n = put(
        pool,
        n,
        ending < KEEPER_ENDING_EXIT_F ? 'keeper-exit-seal' : 'keeper-exit-open',
        KEEPER_EXIT_X,
        KEEPER_EXIT_Y,
        KEEPER_EXIT_W,
        KEEPER_EXIT_H,
      )
      if (ending < KEEPER_ENDING_MOLE_F) {
        n = put(pool, n, 'keeper-body', state.bodyX, KEEPER_BODY_TOP_Y, KEEPER_BODY_W, KEEPER_BODY_H, 4, state.dir < 0)
      }
      if (ending < KEEPER_ENDING_CRACK_F + KEEPER_ENDING_LIGHT_F) {
        n = put(pool, n, 'keeper-dome-cracked', domeX, KEEPER_DOME_Y, KEEPER_DOME_W, KEEPER_DOME_H)
      }
      if (ending >= KEEPER_ENDING_CRACK_F && ending < KEEPER_ENDING_CRACK_F + KEEPER_ENDING_LIGHT_F) {
        const p = (ending - KEEPER_ENDING_CRACK_F) / KEEPER_ENDING_LIGHT_F
        const lx = Math.round(KEEPER_ROOM_LEFT + (KEEPER_ROOM_RIGHT - KEEPER_ROOM_LEFT - KEEPER_LIGHT_W) * p)
        n = put(pool, n, 'keeper-light', lx, KEEPER_WALL_TOP_Y, KEEPER_LIGHT_W, KEEPER_LIGHT_H)
      }
      for (let i = 0; i < KEEPER_ENDING_PIECES; i += 1) {
        const start = KEEPER_ENDING_FALL_F + i * KEEPER_ENDING_FALL_EVERY_F
        if (ending < start) continue
        const t = ending - start
        const y0 = KEEPER_BODY_TOP_Y + KEEPER_ARMOR_DY[i]
        const y = Math.min(KEEPER_FLOOR_Y - KEEPER_ARMOR_H, y0 + 0.25 * t * t)
        n = put(pool, n, 'keeper-armor', state.bodyX + KEEPER_ARMOR_DX[i], Math.round(y), KEEPER_ARMOR_W, KEEPER_ARMOR_H, i)
        // On the floor it turns to light, and leaves the stage to whoever was in it.
        const melt = (ending - KEEPER_ENDING_MOLE_F + 12) / 20
        if (melt > 0) pool[n - 1].alpha = Math.max(0, 1 - melt)
      }
      if (ending >= KEEPER_ENDING_MOLE_F) {
        const pushing = ending >= KEEPER_ENDING_EXIT_F
        const frame = ending >= KEEPER_ENDING_BOW_F && ending < KEEPER_ENDING_EXIT_F ? 'keeper-mole-bow' : 'keeper-mole'
        const mx = state.bodyX + KEEPER_MOLE_DX + (pushing ? 4 : 0)
        // Glad, he hops.
        const hop = frame === 'keeper-mole' && keeperMoleFrame(ending) === 3 ? Math.round(5 * Math.sin((((ending - KEEPER_ENDING_EXIT_F) % 24) / 24) * Math.PI)) : 0
        n = put(pool, n, frame, mx, KEEPER_FLOOR_Y - KEEPER_MOLE_H - hop, KEEPER_MOLE_W, KEEPER_MOLE_H, frame === 'keeper-mole' ? keeperMoleFrame(ending) : undefined, !pushing || ending >= KEEPER_ENDING_EXIT_F + 24)
      }
    } else {
      n = put(pool, n, 'keeper-body', state.bodyX, KEEPER_BODY_TOP_Y, KEEPER_BODY_W, KEEPER_BODY_H, keeperBodyFrame(state, reducedMotion), state.dir < 0)
      n = put(pool, n, keeperDomeLit(state) ? 'keeper-dome-lit' : 'keeper-dome-dark', domeX, KEEPER_DOME_Y, KEEPER_DOME_W, KEEPER_DOME_H)
      if (keeperDomeLit(state)) {
        // The open target: a bright ring breathing round the dome, a red chevron on it and two more over it that
        // dip towards it. The chevrons are drawn in the last pass, over the rope, Pip and the scenery.
        n = put(pool, n, 'keeper-dome-target', domeX - 2, KEEPER_DOME_Y - 2, KEEPER_DOME_TARGET_W, KEEPER_DOME_TARGET_H)
        pool[n - 1].alpha = keeperTargetPulse(state.frames, reducedMotion)
        n = put(
          pool,
          n,
          'keeper-dome-arrow',
          keeperDomeCenterX(state) - KEEPER_ARROW_W / 2,
          KEEPER_DOME_Y - KEEPER_ARROW_GAP - KEEPER_ARROW_H - keeperArrowLift(state.frames, reducedMotion),
          KEEPER_ARROW_W,
          KEEPER_ARROW_H,
        )
        pool[n - 1].front = true
        // Pip comes down right through it: it goes faint, so that he is seen on his way to the dome.
        if (Math.abs(state.pipX - keeperDomeCenterX(state)) < KEEPER_ARROW_W && lastFeetY > KEEPER_DOME_Y - 24 && lastFeetY < KEEPER_DOME_Y + 24) pool[n - 1].alpha = 0.3
        n = put(pool, n, 'keeper-dome-mark', keeperDomeCenterX(state) - KEEPER_DOME_MARK_W / 2, KEEPER_DOME_Y + KEEPER_DOME_MARK_DY, KEEPER_DOME_MARK_W, KEEPER_DOME_MARK_H)
        pool[n - 1].front = true
      }
      if (state.round === 3 && state.phase !== 'done' && !keeperShutterOpen(state)) {
        // The brass shutter pulled over the dome: closed, the dome is covered and cannot be hit.
        n = put(pool, n, 'keeper-shutter', domeX, KEEPER_DOME_Y, KEEPER_DOME_W, KEEPER_DOME_H)
      }
      if (state.round === 3 && state.phase !== 'done') {
        // One lamp on the collar under the shutter for each second it stays open, going out from the left.
        const lit = keeperShutterLamps(state)
        for (let i = 0; i < KEEPER_SHUTTER_LAMPS; i += 1) {
          n = put(
            pool,
            n,
            i < lit ? 'keeper-shutter-lamp-lit' : 'keeper-shutter-lamp-dark',
            domeX + 4 + i * 8,
            KEEPER_DOME_Y + 17,
            KEEPER_SHUTTER_LAMP_W,
            KEEPER_SHUTTER_LAMP_H,
          )
        }
      }
      if (state.round === 3 && state.dialBubble > 0) {
        n = put(
          pool,
          n,
          'keeper-bubble-dial',
          state.bodyX + KEEPER_BODY_W / 2 - KEEPER_BUBBLE_W / 2,
          KEEPER_BODY_TOP_Y - KEEPER_BUBBLE_H - 2,
          KEEPER_BUBBLE_W,
          KEEPER_BUBBLE_H,
        )
      }
    }
    // A hit has just landed: the word stands under the lamp it put out, clear of Pip and of his face, then fades.
    // The painter shows the dome giving way, and the lamp breaking over the word.
    const hurt = sinceHit()
    if (hurt >= 0 && hurt < KEEPER_HIT_CUE_F) {
      n = put(
        pool,
        n,
        'keeper-hit-tag',
        keeperLampOutX(state.hitsLanded) + (KEEPER_LAMP_W - KEEPER_HIT_TAG_W) / 2,
        KEEPER_LAMP_PLATE_Y + KEEPER_LAMP_PLATE_H + 1,
        KEEPER_HIT_TAG_W,
        KEEPER_HIT_TAG_H,
      )
      pool[n - 1].alpha = Math.min(1, (KEEPER_HIT_CUE_F - hurt) / 10)
      pool[n - 1].front = true
    }
    // The hits' plate first, behind the lamps: his crown at its left and a socket under every lamp, so the
    // six lamps read as his own count and not as decoration on the roof.
    n = put(pool, n, 'keeper-lamp-plate', KEEPER_LAMP_PLATE_X, KEEPER_LAMP_PLATE_Y, KEEPER_LAMP_PLATE_W, KEEPER_LAMP_PLATE_H)
    for (let pair = 0; pair < KEEPER_LAMP_PAIRS; pair += 1) {
      const left = keeperRoundLampsLeft(state, pair + 1)
      for (let i = 0; i < KEEPER_HITS_PER_ROUND; i += 1) {
        n = put(
          pool,
          n,
          i < left ? 'keeper-lamp-lit' : 'keeper-lamp-dark',
          KEEPER_LAMP_X + pair * KEEPER_LAMP_PAIR_PITCH + i * KEEPER_LAMP_STEP,
          KEEPER_LAMP_Y,
          KEEPER_LAMP_W,
          KEEPER_LAMP_H,
        )
      }
    }
    // The bright frame round the pair of the round he is in, as the Fists' plate frames theirs.
    const roundPair = Math.max(1, Math.min(KEEPER_LAMP_PAIRS, state.round))
    n = put(
      pool,
      n,
      'keeper-lamp-frame',
      KEEPER_LAMP_X + (roundPair - 1) * KEEPER_LAMP_PAIR_PITCH - KEEPER_LAMP_FRAME_PAD,
      KEEPER_LAMP_Y - KEEPER_LAMP_FRAME_PAD,
      KEEPER_LAMP_FRAME_W,
      KEEPER_LAMP_FRAME_H,
    )
    const corner = keeperCorner(state)
    const cornerW = corner.x1 - corner.x0
    const wide = state.round === 3
    if (keeperStrikeAnnounce(state)) {
      n = put(pool, n, wide ? 'keeper-corner-glow-wide' : 'keeper-corner-glow', corner.x0, KEEPER_FLOOR_Y - KEEPER_GLOW_H, cornerW, KEEPER_GLOW_H)
    }
    if (keeperShardsUp(state)) {
      n = put(pool, n, wide ? 'keeper-shards-wide' : 'keeper-shards', corner.x0, KEEPER_FLOOR_Y - KEEPER_SHARD_H, cornerW, KEEPER_SHARD_H)
    }
    for (let i = 0; i < n; i += 1) visible[i] = pool[i]
    visible.length = n
    return visible as readonly BossSprite[]
  }

  function status(): BossStatus {
    const phase = state.phase
    // Note what has begun since the last step first, so the draw list sees a hit on the frame it lands.
    note()
    const sprites = entranceFrame >= 0 ? writeEntrance() : writeSprites()
    const windup =
      phase === 'push-announce' ||
      keeperStrikeAnnounce(state) ||
      phase === 'ring-follow' ||
      phase === 'ring-stay' ||
      phase === 'cage-rise' ||
      phase === 'hammer-up'
    const active = phase === 'push' || keeperShardsUp(state) || phase === 'hammer-down' || phase === 'stuck'
    return {
      phase: keeperDefeated(state) ? 1 : 0,
      hp: state.hp,
      telegraph: phase,
      frames: state.frames,
      hitsLanded: state.hitsLanded,
      damageTaken: 0,
      intro: false,
      invulnFrames: 0,
      window: windup ? 'windup' : active ? 'active' : phase === 'done' ? null : 'recovery',
      sprites,
      clangs: state.clangs,
      clonks: state.clonks,
      knocks: state.knocks,
      lastBump: state.lastBump,
      ghostHint: keeperGhostHint(state) && state.chargeReady,
      ownHitSound: true,
      bossX: state.bodyX,
      rings: state.ringsStarted,
      cages: state.cagesStarted,
      hammers: state.hammersStarted,
      stucks: state.stucks,
      bursts: state.bursts,
      scratches: state.scratches,
      rounds: state.roundsStarted,
      dialRings: state.dialRings,
      clockAnnounces: state.clockAnnounces,
      wallStops: state.wallStops,
      shutterCloses: state.shutterCloses,
      entrance: entranceFrame >= 0,
      entranceFrame: entranceFrame >= 0 ? entranceFrame : 0,
      ribbon: entranceFrame >= 0 ? 'keeper-ribbon' : undefined,
      endingFrame: state.endingFrame,
      endingKind: 'keeper',
      keeperLook: lookNow(sprites.some((s) => s.name === 'keeper-hammer')),
      keeperClock:
        state.round === 3 && state.phase !== 'done'
          ? {
              dial: keeperDialBox(),
              left: keeperShutterLeft(state),
              total: KEEPER_SHUTTER_OPEN_F,
              wire: {
                x0: keeperDomeCenterX(state),
                y0: KEEPER_WIRE_Y,
                x1: KEEPER_DIAL_X + KEEPER_DIAL_W / 2,
                y1: KEEPER_DIAL_Y + KEEPER_DIAL_H / 2,
              },
              pulse: state.wirePulse >= 0 ? state.wirePulse / KEEPER_WIRE_PULSE_F : -1,
              shutter: { x: keeperDomeCenterX(state) - KEEPER_DOME_HALF_W, y: KEEPER_DOME_Y, w: KEEPER_DOME_W, h: KEEPER_DOME_H },
              lamps: keeperShutterLamps(state),
              shut: !keeperShutterOpen(state),
              armed: state.dialArmed,
            }
          : undefined,
    }
  }

  return {
    state,
    sealsGoal: true,
    wall,
    walls,
    clone(): KeeperField {
      return buildKeeper(
        { ...state },
        { prevFeetY, lastFeetY, wallPrevX: wall.prevX, cagePrevXL: cageL.prevX, cagePrevXR: cageR.prevX },
      )
    },
    stepWall(px: number, py: number, pw: number, ph: number, echoes?: readonly BossEcho[]): void {
      // Whoever steps the fight without a shell that holds it (a test, a tool) plays without the entrance.
      entranceFrame = -1
      const prevX = state.wallX
      const live = echoes ?? []
      stepKeeper(state, px, py, pw, ph, live)
      pushGhostsOutOfCage(state, live)
      syncWall(state.wallGrew, prevX)
      syncCage()
      note()
      escaped = state.cageCaught && !keeperPipInCage(state, px, py, pw, ph)
    },
    step(_echoes: readonly BossEcho[], _props: readonly Prop[]): void {
      // The fight advances in the wall phase; nothing is left for the end of the step.
    },
    entranceStep(skip: boolean): void {
      if (entranceFrame < 0) return
      if (skip) {
        entranceFrame = -1
        return
      }
      entranceFrame += 1
      if (keeperEntranceDone(entranceFrame)) entranceFrame = -1
    },
    echoKey(warpReady: boolean, chargeReady: boolean): void {
      state.warpRefused = !warpReady
      state.chargeReady = chargeReady
    },
    echoBar() {
      return keeperEchoBar(state)
    },
    cageHint(): boolean | null {
      return keeperPipCaged(state) ? keeperCageHoldHint(state) : null
    },
    hits(px: number, py: number, pw: number, ph: number): boolean {
      prevFeetY = lastFeetY
      lastFeetY = py + ph
      return keeperHitsPlayer(state, px, py, pw, ph)
    },
    respawn(): void {
      endedEchoes = false
      // After a death the fight starts at once: no entrance.
      entranceFrame = -1
      respawnKeeper(state)
      prevFeetY = Number.NaN
      lastFeetY = Number.NaN
      syncWall(0, state.wallX)
      syncCage()
    },
    strike(px: number, py: number, pw: number, ph: number, falling: boolean): boolean {
      const roundBefore = state.round
      const hit = keeperStrike(state, px, py, pw, ph, falling, prevFeetY)
      // Round 2's second hit starts round 3: every live Echo ends, so no ghost from round 2 lives into it.
      if (hit && roundBefore === 2 && state.round === 3) endedEchoes = true
      return hit
    },
    endsEchoes(): boolean {
      if (!endedEchoes) return false
      endedEchoes = false
      return true
    },
    strikeBump() {
      return keeperStrikeThrow(state)
    },
    freeHit() {
      return keeperFreeBlow(state)
    },
    bump(px: number, py: number, pw: number, ph: number, falling: boolean) {
      return keeperBump(state, px, py, pw, ph, falling, prevFeetY)
    },
    setPhase(index: number): void {
      endedEchoes = false
      // A `?phase=` link starts the fight at once: no entrance.
      entranceFrame = -1
      if (index <= 0) resetKeeperState(state)
      else if (index === 1) startKeeperRound2(state)
      else if (index === 2) startKeeperRound3(state)
      else return
      prevFeetY = Number.NaN
      lastFeetY = Number.NaN
      syncWall(0, state.wallX)
      syncCage()
    },
    beginEnding(): void {
      if (state.phase !== 'done' || state.endingFrame >= 0) return
      state.endingFrame = 0
    },
    stepEnding(skip = false): boolean {
      if (state.endingFrame < 0) return false
      state.endingFrame = Math.max(state.endingFrame + 1, skip ? KEEPER_ENDING_BOW_F : 0)
      return state.endingFrame < KEEPER_ENDING_F
    },
    status,
    defeated(): boolean {
      return keeperDefeated(state)
    },
    setReducedMotion(on: boolean): void {
      reducedMotion = on
    },
  }
}

/** The length of the stuck opening the drawing and tests read. */
export const KEEPER_STUCK_OPEN_F = KEEPER_STUCK_F

/**
 * What Pip does during the Keeper's ending. The player keeps control of him (`player` is passed
 * straight through); when the dome cracks and the player is not steering right, he also walks left
 * for `KEEPER_ENDING_STEP_F` frames, landing clear of the spot where the small mole appears, then
 * stands. The ending only — the fight never reads it.
 */
export function keeperEndingInput(frame: number, player?: PlayerInput): PlayerInput {
  const step = frame >= KEEPER_ENDING_CRACK_F && frame < KEEPER_ENDING_CRACK_F + KEEPER_ENDING_STEP_F
  const right = player?.right === true
  return {
    left: player?.left === true || (step && !right),
    right,
    jump: player?.jump === true,
    jumpPressed: player?.jumpPressed === true,
    sprint: player?.sprint === true,
  }
}

/** The end scene's sounds, at the frames they happen; all of them the game's existing ones. */
export function keeperEndingCue(frame: number): 'fists-slam' | 'fists-lamp-on' | 'fists-step' | 'goal' | null {
  if (frame === 1) return 'fists-slam'
  if (frame === KEEPER_ENDING_CRACK_F) return 'fists-lamp-on'
  if (frame === KEEPER_ENDING_FALL_F) return 'fists-step'
  if (frame === KEEPER_ENDING_MOLE_F) return 'fists-step'
  if (frame === KEEPER_ENDING_EXIT_F) return 'goal'
  return null
}
