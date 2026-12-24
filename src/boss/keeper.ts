// The Prism Keeper: round 1 "The wall. Get behind him", round 2 "The cage. You are the bait", round 3
// "The clock. First the dial, then back", and the end.
// Pure rules only — no DOM, no clock, no randomness, nothing allocated per step — so the same frame
// number always yields the same fight.
//
// Round 1: he leans on a crystal wall that reaches from the floor to the ceiling and pushes it across
// the cave at 1.2 px a frame, stopping three tiles (48 px) short of the far rock. He starts at one end
// with his back to the rock; the wall is on his front, and his glowing dome sits on his low back. The
// push is announced for 45 frames (he plants both feet and leans in). When the wall stops he searches
// the corner it left for 180 frames, nose to the wall. If Pip is in that corner he raises his claw
// (75 f) and crystal shards stand on the corner's floor for 8 frames, 16 px high; the very first push
// of the round knocks on the wall instead, so the first mistake costs nothing. After a miss he backs
// off to the start of the sweep and comes again. After a hit he turns, the wall melts and grows on his
// other side, and he pushes the other way at once. A hit throws Pip over his head towards the side he
// turns to, far enough that the wall grows between the two; the wall grows only while Pip is in front
// of where it will stand, so a Pip who stays behind him is looked at over his shoulder and the dome
// stays dark until he has walked round. Every hit therefore costs a warp.
//
// The dome is the only place that hurts him: its top is 53 px above the floor, 18 px each side of a
// point 14 px in from his back edge. A landing there while it is lit is a hit; while it is dark it is
// a CLANG. A landing on his head, arms or armour is a CLONK: it never hurts, and throws Pip off to the
// side he came from. He is not solid from the side and hurts nobody by touch; only the shards hurt.
//
// Between the rounds he cages one of the glowing mushrooms in the arena and flattens it with the
// hammer, so the player sees ring, cage and hammer before it is his turn. Nothing hurts there and no
// hit is possible.
//
// Round 2: the ring is out and follows Pip from the first frame after the interlude and after every
// stuck, scratch, burst and recover — ghost or not; he drives it with his claws and his eyes on Pip.
// He never waits and waves. The ring locks (it has followed at least 40 frames in its cycle):
//   - on a ghost that can serve: at least 80 frames old, 107 frames to live (the walls up, 0.6 s to
//     react, the hold on C), and its platform clear of the cage walls (KEEPER_RING_GHOST_FAR). The
//     normal clock: lock 80 after the ghost, walls 138, hammer 238, ghost gone 240.
//   - with no ghost out: after 100 frames of following, and not within 40 frames after a ghost ended,
//     unless the ring has followed 140 frames by then.
//   - after 140 frames of following although a ghost is out that cannot serve (too old, or too near; he
//     gets impatient with it): as if there were none. Only a ghost younger than 80 frames is waited for
//     longer, and after 180 frames the ring locks in any case.
// The first cage that locks without a ghost is the lesson: it closes fast, 14 frames from lock to the
// walls' rise, and only a sprinting jump gets out. It comes once since the round started or since a
// death, and only while no blow has fallen, so its blow is always the free one.
// Once locked the ring stays 46 frames (14 for the lesson), two crystal walls rise in 12 frames around
// it to the ceiling (48 px between them), the hammer goes up over 92 frames with his glasses flashing,
// and falls in 8 frames. An empty cage that was closed around Pip (he warped out): the hammer is stuck,
// he hangs over it with his back up, and the dome is lit for 240 frames. Pip still in the cage: the
// hammer hits him and the cage bursts. The first blow on Pip in the cage of the round (since the round
// started or since a death) costs nothing: it throws him and he blinks. From the second on it hurts as
// before. A cage that closed on nothing: he scratches his head 60 frames, and the ring follows again.
// A warp before the walls are up takes the ghost the ring locked on: the ring starts again from Pip, once
// in a cycle; the second time the cage closes where it stands.
// A ghost inside the cage or under a rising wall helps nobody: the rising walls push it into the cage,
// so neither Pip nor the ghost is ever inside a wall, and a cage with a ghost only inside it is never
// left with a stuck hammer. The dome is dark all through round 2 until the hammer is stuck. The blow
// on an empty cage breaks the cage: from that frame both walls are low broken stumps, solid to nobody,
// until the opening closes. Two hits end round 2 and round 3 begins.
// Hints, where he looks: while the ring follows with no ghost out, JUMP THEN C (never while a ghost is
// out or the air charge is gone: C cannot leave one then); in the cage with a ghost outside it that a
// warp would reach, HOLD C; in the cage without one, a picture beside the cage of Pip in it and his
// ghost outside.

import { ECHO_LIFE_F, WARP_HOLD_F } from '../echo/echo.ts'

/** The floor's top edge. */
export const KEEPER_FLOOR_Y = 192
/** The inner faces of the two rocks (cols 0 and 23 of the 24-column arena). */
export const KEEPER_ROOM_LEFT = 16
export const KEEPER_ROOM_RIGHT = 368
/** The room's middle, where the stuck opening picks its side. */
export const KEEPER_ROOM_MIDDLE = (KEEPER_ROOM_LEFT + KEEPER_ROOM_RIGHT) / 2
/** His body: 56 wide, 88 high, standing on the floor. */
export const KEEPER_BODY_W = 56
export const KEEPER_BODY_H = 88
export const KEEPER_BODY_TOP_Y = KEEPER_FLOOR_Y - KEEPER_BODY_H
/** Where he stands between the cage cycles and during the interlude. */
export const KEEPER_HOME_BODY_X = KEEPER_ROOM_RIGHT - KEEPER_BODY_W
/** The crystal wall: 16 x 128, floor to ceiling, moving 1.2 px a frame. */
export const KEEPER_WALL_W = 16
export const KEEPER_WALL_H = 128
export const KEEPER_WALL_TOP_Y = KEEPER_FLOOR_Y - KEEPER_WALL_H
export const KEEPER_WALL_SPEED = 1.2
/** The corner the wall leaves: three tiles between the far rock and the wall's face. */
export const KEEPER_POCKET_PX = 48
/** The push is announced: he plants both feet and leans in. */
export const KEEPER_PUSH_ANNOUNCE_F = 45
/** How long he searches the corner the wall left. */
export const KEEPER_SEARCH_F = 180
/** The claw raised, the corner floor glowing rose, before the shards come. */
export const KEEPER_SHARD_ANNOUNCE_F = 75
/** The shards stand this long, and are this high above the floor. */
export const KEEPER_SHARD_UP_F = 8
export const KEEPER_SHARD_H = 16
/** The dome's top: 53 px above the floor. Its middle is this far in from his back edge, ±18 px. */
export const KEEPER_DOME_TOP_PX = 53
export const KEEPER_DOME_Y = KEEPER_FLOOR_Y - KEEPER_DOME_TOP_PX
export const KEEPER_DOME_BACK_PX = 14
export const KEEPER_DOME_HALF_W = 18
/** Two hits end a round. */
export const KEEPER_HITS_PER_ROUND = 2
/** After a hit he turns: the wall melts, then grows on his other side, then he pushes. */
export const KEEPER_TURN_F = 40
export const KEEPER_TURN_GROW_F = 20
/** The hit's throw: the wrong-landing bump's own, towards the side he turns to, over his head. */
export const KEEPER_THROW_VX = 2.25
export const KEEPER_THROW_VY = -2.5
/** How fast he backs off to the start of the sweep after a miss. */
export const KEEPER_BACK_SPEED = 3
/** The push a wrong landing gives Pip — the Baron's own, so it reads the same. */
export const KEEPER_BUMP_VX = 2.25
export const KEEPER_BUMP_VY = -2.5
export const KEEPER_BUMP_COOLDOWN_F = 20

// --- between the rounds: he cages a glowing mushroom and flattens it. Same clocks as the real cage.
/** Where the glowing mushroom stands on the floor, its middle. */
export const KEEPER_MUSHROOM_X = 192
export const KEEPER_MUSHROOM_W = 16
export const KEEPER_MUSHROOM_H = 16
export const KEEPER_MUSHROOM_FLAT_H = 8
/** The interlude's clock: ring 46, walls rise 12, hammer up 92, hammer down 8, a pause of 30. */
export const KEEPER_INTERLUDE_RING_F = 46
export const KEEPER_INTERLUDE_UP_AT = KEEPER_INTERLUDE_RING_F + 12
export const KEEPER_INTERLUDE_DOWN_AT = KEEPER_INTERLUDE_UP_AT + 92
export const KEEPER_INTERLUDE_FLAT_AT = KEEPER_INTERLUDE_DOWN_AT + 8
export const KEEPER_INTERLUDE_END = KEEPER_INTERLUDE_FLAT_AT + 30

// --- round 2: the cage.
/** The ring follows Pip at least this long in each cycle before it may lock. */
export const KEEPER_RING_FOLLOW_F = 40
/** A ghost must be this old before the ring can lock on it. */
export const KEEPER_GHOST_MIN_AGE_F = 80
/** With no ghost out the ring locks after this many frames of following. */
export const KEEPER_FOLLOW_LOCK_F = 100
/** And not within this many frames after a ghost ended, unless KEEPER_FOLLOW_GHOST_F is reached first. */
export const KEEPER_GHOST_END_GAP_F = 40
/** The first cage of the round that locks without a ghost closes fast: lock to walls' rise. */
export const KEEPER_LESSON_STAY_F = 14
/**
 * A ghost that cannot serve holds the lock off only this long: 40 frames more than no ghost at all. Then the
 * ring locks without it.
 */
export const KEEPER_FOLLOW_GHOST_F = 140
/**
 * Nothing holds the lock off longer than this. A ghost younger than 80 frames is waited for past the 140,
 * so one left on the last frame before the lock without a ghost still gets the normal clock.
 */
export const KEEPER_FOLLOW_MAX_F = KEEPER_FOLLOW_LOCK_F + KEEPER_GHOST_MIN_AGE_F
/** Once locked the ring stays this long. */
export const KEEPER_RING_STAY_F = 46
/** The two cage walls rise from the floor to the ceiling this fast. */
export const KEEPER_CAGE_RISE_F = 12
/** A player's reaction to the closed cage: 0.6 s. */
export const KEEPER_WARP_REACT_F = 36
/**
 * A ghost must still have this long to live when the ring locks on it: until the walls are up, then a
 * reaction, then the hold on C, and it is still there on the frame the warp fires. A ghost of the normal
 * 240 f can serve from its 80th to its 133rd frame.
 */
export const KEEPER_GHOST_MIN_LIFE_F = KEEPER_RING_STAY_F + KEEPER_CAGE_RISE_F + KEEPER_WARP_REACT_F + WARP_HOLD_F + 1
/** Half the gap between the two walls: they stand 48 px apart. */
export const KEEPER_CAGE_HALF = 24
/** The hammer goes up this long, then falls this fast. */
export const KEEPER_HAMMER_UP_F = 92
export const KEEPER_HAMMER_DOWN_F = 8
/** From the walls up to the blow. */
export const KEEPER_HAMMER_SWING_F = KEEPER_HAMMER_UP_F + KEEPER_HAMMER_DOWN_F
/** The hammer's head: as wide as the gap between the walls, 24 px tall. */
export const KEEPER_HAMMER_W = KEEPER_CAGE_HALF * 2
export const KEEPER_HAMMER_H = 24
export const KEEPER_HAMMER_UP_Y = KEEPER_WALL_TOP_Y
export const KEEPER_HAMMER_DOWN_Y = KEEPER_FLOOR_Y - KEEPER_HAMMER_H
/** The dome is lit this long after the hammer is stuck in the empty cage. */
export const KEEPER_STUCK_F = 240
/** A cage that closed on nothing: he scratches his head this long, then tries again. */
export const KEEPER_SCRATCH_F = 60
/** Of the scratch, this long with the cage walls still standing, then they sink over the rest. */
export const KEEPER_SCRATCH_HOLD_F = 36
export const KEEPER_SCRATCH_SINK_F = 12
/** The cage bursts after the hammer hit, then the ring follows again. */
export const KEEPER_BURST_F = 24
/** After a hit in round 2 he pulls back this long before the next cage. */
export const KEEPER_RECOVER_F = 40
/** The ring's middle stays this far from the rocks, so its cage walls fit inside the room. */
export const KEEPER_RING_MIN = KEEPER_ROOM_LEFT + KEEPER_CAGE_HALF + KEEPER_WALL_W
export const KEEPER_RING_MAX = KEEPER_ROOM_RIGHT - KEEPER_CAGE_HALF - KEEPER_WALL_W
/**
 * The ghost's middle must be at least this far from the ring's middle to lock the ring: its 32 px
 * platform then ends exactly where the cage wall begins (24 + 16 + 16), so the walls never cover the
 * ghost — a warp out is never refused by a wall grown over its platform. Closer than this, ghost and
 * Pip are too close: the ring fades and he waits.
 */
export const KEEPER_ECHO_HALF_W = 16
export const KEEPER_RING_GHOST_FAR = KEEPER_CAGE_HALF + KEEPER_WALL_W + KEEPER_ECHO_HALF_W
/** Where the stuck dome sits, from the ring's middle, on the side towards the room's middle. */
export const KEEPER_STUCK_DOME_DX = 82

// --- round 3: the clock. He pulls a brass shutter over the dome, stands at the right end and throws
// the wall to the left; it stops 6 tiles (96 px) before the left rock. Pip touches the clock dial to
// open the shutter for 240 frames (4 s, one lamp for each second) and warps back behind the wall.
/** The corner the thrown wall leaves: six tiles between the left rock and the wall's face. */
export const KEEPER_R3_POCKET_PX = 96
/** Where the thrown wall stops: its left edge, 96 px from the left rock. */
export const KEEPER_R3_STOP_WALL_X = KEEPER_ROOM_LEFT + KEEPER_R3_POCKET_PX
/** He pulls the wall back this long before he throws it. */
export const KEEPER_THROW_ANNOUNCE_F = 45
/** The shutter over the dome stays open this long after Pip's touch: 4 s. */
export const KEEPER_SHUTTER_OPEN_F = 240
/** One lamp on the shutter for each second it stays open. */
export const KEEPER_SHUTTER_LAMPS = 4
/** The clock dial: x 72-88, 48 to 64 px above the floor. */
export const KEEPER_DIAL_X = 72
export const KEEPER_DIAL_Y = KEEPER_FLOOR_Y - 64
export const KEEPER_DIAL_W = 16
export const KEEPER_DIAL_H = 16
/** The wire from the shutter (the dome's middle) left to the dial's middle. */
export const KEEPER_WIRE_Y = KEEPER_DOME_Y + 8
/** When the shutter first closes, a light runs along the wire from the dome to the dial this long. */
export const KEEPER_WIRE_PULSE_F = 40
/** The hit's throw in round 3: over the Keeper's head to the left, past where the wall grows. */
export const KEEPER_R3_THROW_VX = 4.5
export const KEEPER_R3_THROW_VY = 3.0
/** The wall falls and grows again in front of the Keeper: melted this long, grown at his side, then the next pull. */
export const KEEPER_CLOCK_MELT_F = KEEPER_TURN_GROW_F
export const KEEPER_CLOCK_RESET_F = KEEPER_TURN_F
/** Frames the bubble that shows the dial stays up after a clang on the shut dome. It is also up until the first ring, and while he waits. */
export const KEEPER_DIAL_BUBBLE_F = 90
/** Where the exit stands in the room (column 22 of the 24-column arena), and its drawn size. */
export const KEEPER_EXIT_X = 22 * 16
export const KEEPER_EXIT_Y = KEEPER_FLOOR_Y - 45
export const KEEPER_EXIT_W = 16
export const KEEPER_EXIT_H = 45

// --- the end, in plain shapes and short: the last hit, the dome cracks, light runs from left to right,
// the armour falls off piece by piece, a small mole, he bows, the exit opens.
/** Frames into the end scene before the light runs: the dome cracks. */
export const KEEPER_ENDING_CRACK_F = 18
/** Frames Pip walks left from the crack, so he stands clear of the small mole's spot beside the exit. */
export const KEEPER_ENDING_STEP_F = 20
/** The light sweeps the cave from left to right this long. */
export const KEEPER_ENDING_LIGHT_F = 70
/** The armour's pieces start falling here, one every `KEEPER_ENDING_FALL_EVERY_F`. */
export const KEEPER_ENDING_FALL_F = 40
export const KEEPER_ENDING_FALL_EVERY_F = 6
export const KEEPER_ENDING_PIECES = 8
/** The armour is all off and the small mole stands here. */
export const KEEPER_ENDING_MOLE_F = 120
/** He bows, then pushes the exit open. */
export const KEEPER_ENDING_BOW_F = 150
export const KEEPER_ENDING_EXIT_F = 190
/** Frames the open exit stays on screen before the results: about 150 frames (2.5 s), so the end is seen. */
export const KEEPER_ENDING_OPEN_F = 150
/** The end scene's whole length; the results wait for it. The exit opens no later than before. */
export const KEEPER_ENDING_F = KEEPER_ENDING_EXIT_F + KEEPER_ENDING_OPEN_F

/** Float tolerance for edge comparisons, the physics' own. */
const EPS = 1e-9

/** What a wrong landing was: the dark dome, or his head, arms or armour. */
export type KeeperBumpReason = 'lamp-dark' | 'body'

export type KeeperPhase =
  | 'push-announce'
  | 'push'
  | 'search'
  | 'back'
  | 'turn'
  | 'interlude'
  | 'ring-follow'
  | 'ring-stay'
  | 'cage-rise'
  | 'hammer-up'
  | 'hammer-down'
  | 'stuck'
  | 'scratch'
  | 'burst'
  | 'recover'
  | 'clock-announce'
  | 'clock-throw'
  | 'clock-watch'
  | 'clock-reset'
  | 'done'

/** An Echo as the fight reads it: where its platform is. */
export interface KeeperEcho {
  readonly x: number
  readonly y: number
  readonly w: number
  /** Frames of life left, when the sim supplies it. */
  readonly life?: number
}

export interface KeeperState {
  /** The round he is in: 1 the wall, 2 the cage, 3 the clock. The interlude still counts as round 1's end. */
  round: 1 | 2 | 3
  phase: KeeperPhase
  phaseFrame: number
  /** The way he faces and pushes: -1 left, +1 right. */
  dir: -1 | 1
  /** His left edge. */
  bodyX: number
  /** The wall's left edge. */
  wallX: number
  /** False while the wall is melted away (during the turn). */
  wallOn: boolean
  /** Nonzero on the frame the wall grows into place: the side Pip is pushed out to. */
  wallGrew: -1 | 0 | 1
  /** He waits in the turn for Pip to come round in front of where the wall will stand, looking back. */
  lookingBack: boolean
  /** Where this sweep began: where he backs off to after a miss, and where the wall stands then. */
  startBodyX: number
  startWallX: number
  /** Frames into the search of the corner. */
  searchFrame: number
  /** Frames since the claw went up, or -1 when it has not this search. */
  strikeFrame: number
  /** The first push's one knock on the wall has happened this search. */
  knocked: boolean
  /** Pushes begun: the first push of the round is number 1 and has no shards. */
  pushes: number
  /** Hits still to land in this round. */
  hp: number
  /** Hits landed over the whole fight: round 1's two, then round 2's. */
  hitsLanded: number
  clangs: number
  clonks: number
  knocks: number
  bumpCooldown: number
  frames: number
  lastBump: KeeperBumpReason | null
  // --- the interlude and round 2: the ring, the cage and the hammer.
  /** Frames into the interlude. */
  interludeFrame: number
  /** The mushroom has been flattened. */
  mushroomFlat: boolean
  /** The ring's middle: where the cage closes. */
  ringX: number
  ringOn: boolean
  ringFrame: number
  /** Frames the ring has followed since it last began to (at least 40 and at most 180 before it locks). */
  followFrame: number
  /** The ring has begun to follow again once in this cycle, because the ghost it was locked on was used. */
  ringRestarted: boolean
  /** The newest live ghost the ring reads: its middle and y, frames since it was left, and life left. */
  ghostX: number
  ghostY: number
  ghostAge: number
  ghostLife: number
  /** The game would refuse a warp to the live ghost now. The sim says so at the end of each step. */
  warpRefused: boolean
  /** C can leave a ghost: the air charge is there. The sim says so at the end of each step. */
  chargeReady: boolean
  /** The frame a ghost the ring read ended (used by a warp, or run out), or -1 when none has. */
  ghostEndAt: number
  /** Frames the locked ring stays before the walls' rise: 46, or 14 for the lesson. */
  stayFrames: number
  /** True when the locked ring is built around a ghost: if it ends before the walls are up, the ring starts again. */
  ringLockedOnGhost: boolean
  /** Fast cages since the round started or a death: one at the most, and only before the first blow. */
  lessonCages: number
  /** Blows on Pip in the cage since the round started or a death; the first costs nothing. */
  cageBlows: number
  /** Pip's middle this step, and whether his box is inside the cage. */
  pipX: number
  pipInCage: boolean
  /** The two cage walls are up (or rising). */
  cageOn: boolean
  /** The walls' height this frame: 0..128. */
  cageH: number
  /** The rise step 0..12 the walls are on. */
  cageRise: number
  /** The side each rising wall pushes Pip out to: +1 the left wall, -1 the right wall, 0 not rising. */
  cageGrewL: -1 | 0 | 1
  cageGrewR: -1 | 0 | 1
  /** Pip was inside the cage when the walls came up. */
  cageCaught: boolean
  /** The cage walls have been checked for who they closed on. */
  caughtChecked: boolean
  /** The hammer head's top edge this frame. */
  hammerY: number
  hammerFrame: number
  hammerStuck: boolean
  stuckFrame: number
  scratchFrame: number
  burstFrame: number
  recoverFrame: number
  // --- round 3: the shutter, the dial and the wire.
  /** The frame the shutter snaps shut on: open while `frames < shutterUntil`, 0 while shut. */
  shutterUntil: number
  /** True while the dial can ring: Pip was not touching it last frame. */
  dialArmed: boolean
  /** Frames into the light that runs from the dome to the dial when the shutter first closes, or -1. */
  wirePulse: number
  /** Frames left on the bubble that shows the dial. */
  dialBubble: number
  /** The end scene: frames since the last hit began it, or -1. */
  endingFrame: number
  // --- cues for the drawing and the sounds: each counts up once per event.
  roundsStarted: number
  ringsStarted: number
  cagesStarted: number
  hammersStarted: number
  stucks: number
  bursts: number
  scratches: number
  hitsTaken: number
  /** Round 3: the dial rung (shutter openings), pulls, wall stops and shutter closes, each counted once. */
  dialRings: number
  clockAnnounces: number
  wallStops: number
  shutterCloses: number
}

/** The box of the wall at the end of a sweep: the far rock minus the three-tile corner. */
export function keeperStopWallX(dir: -1 | 1): number {
  return dir < 0 ? KEEPER_ROOM_LEFT + KEEPER_POCKET_PX : KEEPER_ROOM_RIGHT - KEEPER_POCKET_PX - KEEPER_WALL_W
}

/** The wall's left edge when it stands on his front side, beside him. */
export function keeperWallBeside(bodyX: number, dir: -1 | 1): number {
  return dir < 0 ? bodyX - KEEPER_WALL_W : bodyX + KEEPER_BODY_W
}

/** Where the dome's middle is: 14 px in from his back edge, on the side away from the wall. */
export function keeperDomeCenterX(state: KeeperState): number {
  return state.dir < 0 ? state.bodyX + KEEPER_BODY_W - KEEPER_DOME_BACK_PX : state.bodyX + KEEPER_DOME_BACK_PX
}

/** True while the brass shutter over the dome is open (round 3): the dome is lit and a landing is a hit. */
export function keeperShutterOpen(state: KeeperState): boolean {
  return state.round === 3 && state.phase !== 'done' && state.frames < state.shutterUntil
}

/** Frames the shutter stays open, 0 while it is shut. */
export function keeperShutterLeft(state: KeeperState): number {
  if (state.round !== 3 || state.phase === 'done') return 0
  return Math.max(0, state.shutterUntil - state.frames)
}

/** Lamps lit on the shutter: one for each second it stays open. */
export function keeperShutterLamps(state: KeeperState): number {
  const left = keeperShutterLeft(state)
  if (left <= 0) return 0
  return Math.min(KEEPER_SHUTTER_LAMPS, Math.ceil((left * KEEPER_SHUTTER_LAMPS) / KEEPER_SHUTTER_OPEN_F))
}

/** The dial's box: 16 x 16 at x 72, y 128 (48 to 64 px above the floor). */
export function keeperDialBox(): { x: number; y: number; w: number; h: number } {
  return { x: KEEPER_DIAL_X, y: KEEPER_DIAL_Y, w: KEEPER_DIAL_W, h: KEEPER_DIAL_H }
}

/** True when Pip's box overlaps the dial: his touch. A ghost on it does nothing. */
export function keeperPipOnDial(px: number, py: number, pw: number, ph: number): boolean {
  const d = keeperDialBox()
  return px + pw > d.x + EPS && px < d.x + d.w - EPS && py + ph > d.y + EPS && py < d.y + d.h - EPS
}

/** The dome is lit in round 1 until a hit turns him, in round 2 only while the hammer is stuck, and in
 * round 3 only while the shutter is open. */
export function keeperDomeLit(state: KeeperState): boolean {
  if (state.phase === 'turn' || state.phase === 'recover' || state.phase === 'done') return false
  if (state.phase === 'interlude') return false
  if (state.round === 2) return state.phase === 'stuck'
  if (state.round === 3) return keeperShutterOpen(state)
  return true
}

/** The corner the wall left: between the far rock and the wall's face. */
export function keeperCorner(state: KeeperState): { x0: number; x1: number } {
  if (state.round === 3) return { x0: KEEPER_ROOM_LEFT, x1: KEEPER_R3_STOP_WALL_X }
  if (state.dir < 0) return { x0: KEEPER_ROOM_LEFT, x1: keeperStopWallX(-1) }
  return { x0: keeperStopWallX(1) + KEEPER_WALL_W, x1: KEEPER_ROOM_RIGHT }
}

/** The floor the shards rise from: the corner's whole width, 16 px high. */
export function keeperShardBox(state: KeeperState): { x: number; y: number; w: number; h: number } {
  const corner = keeperCorner(state)
  return { x: corner.x0, y: KEEPER_FLOOR_Y - KEEPER_SHARD_H, w: corner.x1 - corner.x0, h: KEEPER_SHARD_H }
}

/** True while the shards stand on the corner's floor: round 1's search, and round 3's watch of the corner. */
export function keeperShardsUp(state: KeeperState): boolean {
  const looking = (state.round === 1 && state.phase === 'search') || (state.round === 3 && state.phase === 'clock-watch')
  return looking && state.strikeFrame >= KEEPER_SHARD_ANNOUNCE_F && state.strikeFrame < KEEPER_SHARD_ANNOUNCE_F + KEEPER_SHARD_UP_F
}

/** True while the claw is up and the corner floor glows rose, before the shards come. */
export function keeperStrikeAnnounce(state: KeeperState): boolean {
  const looking = (state.round === 1 && state.phase === 'search') || (state.round === 3 && state.phase === 'clock-watch')
  return looking && state.strikeFrame >= 0 && state.strikeFrame < KEEPER_SHARD_ANNOUNCE_F
}

/** True while the hit pose is up: the first frames after a hit, while he turns. */
export function keeperHitPose(state: KeeperState): boolean {
  return state.phase === 'turn' && state.phaseFrame < 18
}

/**
 * Round 3: no ghost can be left over the dome, or the warp itself would be the hit. The bar is the dome's landing
 * width and the half of Pip's own on each side, from the ceiling to the floor. Null in every other round: in round 1
 * falling on him from the ghost is the way.
 */
export function keeperEchoBar(state: KeeperState): { x: number; y: number; w: number; h: number } | null {
  if (state.round !== 3 || state.phase === 'done') return null
  const half = KEEPER_DOME_HALF_W + 6
  return { x: keeperDomeCenterX(state) - half, y: KEEPER_WALL_TOP_Y, w: half * 2, h: KEEPER_WALL_H }
}

/** True when Pip stands in front of where the wall will grow, on the far side of its place. */
export function keeperPipInFront(state: KeeperState, px: number, pw: number): boolean {
  const wx = keeperWallBeside(state.bodyX, state.dir)
  return state.dir > 0 ? px >= wx + KEEPER_WALL_W : px + pw <= wx
}

/** The left edge of the left cage wall. */
export function keeperCageLeftX(ringX: number): number {
  return ringX - KEEPER_CAGE_HALF - KEEPER_WALL_W
}

/** The left edge of the right cage wall. */
export function keeperCageRightX(ringX: number): number {
  return ringX + KEEPER_CAGE_HALF
}

/** The box between the two cage walls: the hammer's strike and the cage's inside. */
export function keeperCageInner(state: KeeperState): { x: number; y: number; w: number; h: number } {
  return {
    x: state.ringX - KEEPER_CAGE_HALF,
    y: KEEPER_WALL_TOP_Y,
    w: KEEPER_CAGE_HALF * 2,
    h: KEEPER_WALL_H,
  }
}

/** True when Pip's box overlaps the inside of the cage (between the two walls, floor to ceiling). */
export function keeperPipInCage(state: KeeperState, px: number, py: number, pw: number, ph: number): boolean {
  const box = keeperCageInner(state)
  return px + pw > box.x + EPS && px < box.x + box.w - EPS && py + ph > box.y + EPS && py < box.y + box.h - EPS
}

/** The height of the cage walls after `rise` of the 12 rising frames. */
export function keeperCageHeight(rise: number): number {
  const step = Math.max(0, Math.min(KEEPER_CAGE_RISE_F, rise))
  return Math.round((KEEPER_WALL_H * step) / KEEPER_CAGE_RISE_F)
}

/** Which side of the cage the stuck opening is on: +1 towards the right, -1 towards the left. */
export function keeperStuckSide(ringX: number): -1 | 1 {
  return ringX < KEEPER_ROOM_MIDDLE ? 1 : -1
}

/** Where the stuck dome's middle is: 82 px from the ring's middle, towards the room's middle. */
export function keeperStuckDomeCenterX(state: KeeperState): number {
  return state.ringX + keeperStuckSide(state.ringX) * KEEPER_STUCK_DOME_DX
}

/** The middle of the ghost the ring is built around, or -1 when there is none. */
export function keeperGhostMiddle(state: KeeperState): number {
  return state.ghostX
}

function freshState(): KeeperState {
  const bodyX = KEEPER_HOME_BODY_X
  const wallX = bodyX - KEEPER_WALL_W
  return {
    round: 1,
    phase: 'push-announce',
    phaseFrame: 0,
    dir: -1,
    bodyX,
    wallX,
    wallOn: true,
    wallGrew: 0,
    lookingBack: false,
    startBodyX: bodyX,
    startWallX: wallX,
    searchFrame: 0,
    strikeFrame: -1,
    knocked: false,
    pushes: 0,
    hp: KEEPER_HITS_PER_ROUND,
    hitsLanded: 0,
    clangs: 0,
    clonks: 0,
    knocks: 0,
    bumpCooldown: 0,
    frames: 0,
    lastBump: null,
    interludeFrame: 0,
    mushroomFlat: false,
    ringX: KEEPER_MUSHROOM_X,
    ringOn: false,
    ringFrame: 0,
    followFrame: 0,
    ringRestarted: false,
    ghostX: -1,
    ghostY: 0,
    ghostAge: 0,
    ghostLife: 0,
    warpRefused: false,
    chargeReady: true,
    ghostEndAt: -1,
    stayFrames: KEEPER_RING_STAY_F,
    ringLockedOnGhost: false,
    lessonCages: 0,
    cageBlows: 0,
    pipX: 0,
    pipInCage: false,
    cageOn: false,
    cageH: 0,
    cageRise: 0,
    cageGrewL: 0,
    cageGrewR: 0,
    cageCaught: false,
    caughtChecked: false,
    hammerY: KEEPER_HAMMER_DOWN_Y,
    hammerFrame: 0,
    hammerStuck: false,
    stuckFrame: 0,
    scratchFrame: 0,
    burstFrame: 0,
    recoverFrame: 0,
    shutterUntil: 0,
    dialArmed: true,
    wirePulse: -1,
    dialBubble: 0,
    endingFrame: -1,
    roundsStarted: 0,
    ringsStarted: 0,
    cagesStarted: 0,
    hammersStarted: 0,
    stucks: 0,
    bursts: 0,
    scratches: 0,
    hitsTaken: 0,
    dialRings: 0,
    clockAnnounces: 0,
    wallStops: 0,
    shutterCloses: 0,
  }
}

export function createKeeperState(): KeeperState {
  return freshState()
}

/** Start the fight over in round 1, as a fresh state. */
export function resetKeeperState(state: KeeperState): void {
  Object.assign(state, freshState())
}

/** Clear the cage, the hammer and the ring: what a hit in round 2 or the start of round 3 leaves behind. */
function clearRound2(state: KeeperState): void {
  state.ringOn = false
  state.ringFrame = 0
  state.followFrame = 0
  state.ringRestarted = false
  state.ringLockedOnGhost = false
  state.ghostX = -1
  state.ghostY = 0
  state.ghostAge = 0
  state.ghostLife = 0
  state.ghostEndAt = -1
  state.cageOn = false
  state.cageH = 0
  state.cageRise = 0
  state.cageGrewL = 0
  state.cageGrewR = 0
  state.cageCaught = false
  state.caughtChecked = false
  state.pipInCage = false
  state.hammerY = KEEPER_HAMMER_DOWN_Y
  state.hammerFrame = 0
  state.hammerStuck = false
  state.stuckFrame = 0
  state.scratchFrame = 0
  state.burstFrame = 0
  state.recoverFrame = 0
}

/** Clear the cage and the hammer only: the ring stays out and keeps the ghost it reads. */
function clearCage(state: KeeperState): void {
  state.cageOn = false
  state.cageH = 0
  state.cageRise = 0
  state.cageGrewL = 0
  state.cageGrewR = 0
  state.cageCaught = false
  state.caughtChecked = false
  state.pipInCage = false
  state.ringLockedOnGhost = false
  state.hammerY = KEEPER_HAMMER_DOWN_Y
  state.hammerFrame = 0
  state.hammerStuck = false
  state.stuckFrame = 0
  state.scratchFrame = 0
  state.burstFrame = 0
  state.recoverFrame = 0
}

function homeBody(state: KeeperState): void {
  state.bodyX = KEEPER_HOME_BODY_X
  state.dir = -1
  state.wallOn = false
  state.wallGrew = 0
  state.lookingBack = false
}

/**
 * The ring is out and follows Pip from here: a new follow cycle, the cage cleared, him home again
 * driving it. Used after the interlude and after every stuck, scratch, burst and recover, and
 * (`restarted`) when a ghost the locked ring was built on is used before the walls are up.
 */
function enterFollow(state: KeeperState, restarted = false): void {
  clearCage(state)
  state.ringRestarted = restarted
  state.phase = 'ring-follow'
  state.phaseFrame = 0
  state.followFrame = 0
  state.ringOn = true
  state.ringX = clampRing(state.pipX)
  state.ringsStarted += 1
  homeBody(state)
}

/** Put the fight in round 2 from its start (the `?phase=2` link of the test room). */
export function startKeeperRound2(state: KeeperState): void {
  clearRound2(state)
  state.round = 2
  state.hp = KEEPER_HITS_PER_ROUND
  state.hitsLanded = KEEPER_HITS_PER_ROUND
  state.lessonCages = 0
  state.cageBlows = 0
  state.mushroomFlat = true
  state.roundsStarted = 1
  enterFollow(state)
}

/** True while the ring follows with no ghost out: the JUMP THEN C label (C can leave a ghost then). */
export function keeperGhostHint(state: KeeperState): boolean {
  return state.round === 2 && state.phase === 'ring-follow' && state.ghostX < 0
}

/** True when a cage closing now would leave the ghost the ring reads fit for a warp out of it. */
function keeperGhostFits(state: KeeperState): boolean {
  return (
    state.ghostX >= 0 &&
    !state.warpRefused &&
    state.ghostLife >= KEEPER_GHOST_MIN_LIFE_F &&
    Math.abs(state.ringX - state.ghostX) >= KEEPER_RING_GHOST_FAR
  )
}

/** True when the ghost the ring reads can serve now: old enough, long enough to live, and clear of the walls. */
export function keeperGhostServes(state: KeeperState): boolean {
  return state.ghostAge >= KEEPER_GHOST_MIN_AGE_F && keeperGhostFits(state)
}

/**
 * True while the ring follows and a ghost is out that cannot serve: too old (it never will) or old
 * enough to serve yet too near Pip. He gets impatient until it serves, it ends, or the ring locks without it.
 */
export function keeperImpatient(state: KeeperState): boolean {
  if (state.round !== 2 || state.phase !== 'ring-follow' || state.ghostX < 0) return false
  if (state.ghostLife < KEEPER_GHOST_MIN_LIFE_F) return true
  return state.ghostAge >= KEEPER_GHOST_MIN_AGE_F && !keeperGhostServes(state)
}

/** The impatient gesture's two frames: the claw raised, the claw dropped. Reduced motion keeps the first. */
export function keeperImpatientFrame(state: KeeperState, reducedMotion: boolean): number {
  if (reducedMotion) return 11
  return 11 + (Math.floor(state.followFrame / 24) % 2)
}

/** True while the cage walls stand around Pip with the hammer coming: the cage is closed and he is in it. */
export function keeperPipCaged(state: KeeperState): boolean {
  return state.round === 2 && (state.phase === 'hammer-up' || state.phase === 'hammer-down') && state.pipInCage
}

/** In the cage with a ghost outside it, and the game's own check would accept a warp to it. */
function keeperGhostOutside(state: KeeperState): boolean {
  return (
    keeperPipCaged(state) && state.ghostX >= 0 && !state.warpRefused && Math.abs(state.ringX - state.ghostX) >= KEEPER_RING_GHOST_FAR
  )
}

/** Frames until the hammer lands on the cage, counted from the frame the walls are up. */
function keeperFramesToBlow(state: KeeperState): number {
  return KEEPER_HAMMER_SWING_F - state.hammerFrame - (state.phase === 'hammer-down' ? KEEPER_HAMMER_UP_F : 0)
}

/** In the cage with a ghost outside it, and a hold on C begun now warps him out before the ghost ends and the hammer lands: the HOLD C label. */
export function keeperCageHoldHint(state: KeeperState): boolean {
  return keeperGhostOutside(state) && state.ghostLife > WARP_HOLD_F && keeperFramesToBlow(state) > WARP_HOLD_F
}

/** In the cage without a ghost outside it: the picture of Pip in the cage, his ghost outside. */
export function keeperCagePicture(state: KeeperState): boolean {
  return keeperPipCaged(state) && !keeperGhostOutside(state)
}

/** Put the fight in round 3 from its start (the `?phase=3` link, and round 2's second hit). */
export function startKeeperRound3(state: KeeperState): void {
  clearRound2(state)
  state.round = 3
  state.hp = KEEPER_HITS_PER_ROUND
  state.hitsLanded = KEEPER_HITS_PER_ROUND * 2
  state.phase = 'clock-announce'
  state.phaseFrame = 0
  state.bodyX = KEEPER_HOME_BODY_X
  state.dir = -1
  state.wallX = KEEPER_HOME_BODY_X - KEEPER_WALL_W
  state.startBodyX = state.bodyX
  state.startWallX = state.wallX
  state.wallOn = true
  state.wallGrew = 0
  state.searchFrame = 0
  state.strikeFrame = -1
  state.knocked = false
  state.lookingBack = false
  state.shutterUntil = 0
  state.dialArmed = true
  state.wirePulse = 0
  state.dialBubble = 0
  state.endingFrame = -1
  state.mushroomFlat = true
  state.clockAnnounces += 1
  state.roundsStarted += 1
}

/** The wall falls and grows again in front of the Keeper: the retry after a miss, a clang or a shut shutter. */
function beginClockReset(state: KeeperState): void {
  state.phase = 'clock-reset'
  state.phaseFrame = 0
  state.wallOn = false
  state.wallGrew = 0
  state.strikeFrame = -1
  state.lookingBack = false
  state.searchFrame = 0
}

/** Round 3's look into the corner: the claw goes up only if the dial has not rung. */
function lookInCornerClock(state: KeeperState, px: number, pw: number): void {
  if (state.strikeFrame >= 0) return
  if (keeperShutterOpen(state)) return
  if (!keeperPipInCorner(state, px, pw)) return
  state.strikeFrame = 0
}

/** One step of round 3's clock: the wire's first light, the dial, and the shutter snapping shut. */
function stepClock(state: KeeperState, px: number, py: number, pw: number, ph: number): void {
  if (state.wirePulse >= 0) {
    state.wirePulse += 1
    if (state.wirePulse >= KEEPER_WIRE_PULSE_F) state.wirePulse = -1
  }
  if (state.dialBubble > 0) state.dialBubble -= 1
  // He thinks of the dial until it has rung once in this fight, and again for as long as Pip stands at or
  // behind him and he waits with no wall: then it is Pip's move, and the bubble says which.
  const waits = state.phase === 'clock-reset' && !state.wallOn && state.phaseFrame > KEEPER_CLOCK_MELT_F
  if ((state.dialRings === 0 || waits) && state.dialBubble === 0) state.dialBubble = 1
  const on = keeperPipOnDial(px, py, pw, ph)
  // Pip's touch opens the shutter for 240 frames, but only while the wall stands between the dial and
  // the Keeper: so the wall is always between the two as long as the shutter is open. A ghost on the
  // dial does nothing — only Pip's box is read.
  if (on && state.dialArmed && state.wallOn && state.phase !== 'done') {
    state.dialArmed = false
    state.shutterUntil = state.frames + KEEPER_SHUTTER_OPEN_F
    state.dialRings += 1
    // The dial rung: the claw comes down, the shards do not come.
    state.strikeFrame = -1
  } else if (!on) {
    state.dialArmed = true
  }
  if (state.shutterUntil > 0 && state.frames >= state.shutterUntil) {
    state.shutterUntil = 0
    state.shutterCloses += 1
    if (state.phase === 'clock-watch') beginClockReset(state)
  }
}

/** True when Pip's middle is in the corner the wall left. */
export function keeperPipInCorner(state: KeeperState, px: number, pw: number): boolean {
  const corner = keeperCorner(state)
  const middle = px + pw / 2
  return middle >= corner.x0 && middle <= corner.x1
}

function beginPush(state: KeeperState): void {
  state.phase = 'push'
  state.phaseFrame = 0
  state.pushes += 1
  state.searchFrame = 0
  state.strikeFrame = -1
  state.knocked = false
  state.lookingBack = false
}

/** If Pip is in the corner: the first push knocks on the wall, any other raises the claw. */
function lookInCorner(state: KeeperState, px: number, pw: number): void {
  if (state.strikeFrame >= 0) return
  if (!keeperPipInCorner(state, px, pw)) return
  if (state.pushes === 1) {
    if (!state.knocked) {
      state.knocked = true
      state.knocks += 1
    }
    return
  }
  state.strikeFrame = 0
}

function clampRing(mid: number): number {
  return Math.min(KEEPER_RING_MAX, Math.max(KEEPER_RING_MIN, mid))
}

/**
 * Read the newest live Echo each step: the ghost the ring reads. A ghost it was reading that is gone
 * (used by a warp, or run out) has ended, and the frame is remembered; a new one is adopted fresh.
 */
function readGhost(state: KeeperState, echoes: readonly KeeperEcho[]): void {
  const newest = echoes.length === 0 ? null : echoes[echoes.length - 1]
  const tracked =
    state.ghostX >= 0 &&
    newest !== null &&
    Math.abs(newest.x + 16 - state.ghostX) < 0.01 &&
    Math.abs(newest.y - state.ghostY) < 0.01
  if (state.ghostX >= 0 && !tracked) {
    state.ghostX = -1
    state.ghostY = 0
    state.ghostAge = 0
    state.ghostLife = 0
    state.ghostEndAt = state.frames
  }
  if (newest === null) return
  if (state.ghostX < 0) {
    state.ghostX = newest.x + 16
    state.ghostY = newest.y
    state.ghostAge = 0
  } else {
    state.ghostAge += 1
  }
  state.ghostLife = newest.life !== undefined ? newest.life : ECHO_LIFE_F - state.ghostAge
}

/**
 * The ring locks where it is. It stays `KEEPER_RING_STAY_F` frames before the walls' rise, or
 * `KEEPER_LESSON_STAY_F` for the first cage of the round that locks without a ghost, while no blow has
 * fallen yet: nobody walks out of that one, so its blow must be the free one. He steps to the far end of
 * the cave, clear of the cage that will close, facing it.
 */
function lockRing(state: KeeperState, onGhost: boolean): void {
  state.phase = 'ring-stay'
  state.phaseFrame = 0
  state.ringFrame = 0
  state.ringLockedOnGhost = onGhost
  let stay = KEEPER_RING_STAY_F
  if (!onGhost && state.lessonCages === 0 && state.cageBlows === 0) {
    stay = KEEPER_LESSON_STAY_F
    state.lessonCages += 1
  }
  state.stayFrames = stay
  if (state.ringX >= KEEPER_ROOM_MIDDLE) {
    state.bodyX = KEEPER_ROOM_LEFT
    state.dir = 1
  } else {
    state.bodyX = KEEPER_HOME_BODY_X
    state.dir = -1
  }
}

/** One step of the interlude: the mushroom, the ring, the cage and the hammer, and nothing hurts. */
function stepInterlude(state: KeeperState): void {
  const f = state.interludeFrame
  state.ringX = KEEPER_MUSHROOM_X
  state.ringOn = f < KEEPER_INTERLUDE_RING_F
  state.cageOn = f >= KEEPER_INTERLUDE_RING_F
  if (f < KEEPER_INTERLUDE_UP_AT) {
    state.cageRise = Math.max(0, Math.min(KEEPER_CAGE_RISE_F, f - KEEPER_INTERLUDE_RING_F + 1))
    state.cageH = keeperCageHeight(state.cageRise)
    state.hammerY = KEEPER_HAMMER_DOWN_Y
  } else if (f < KEEPER_INTERLUDE_DOWN_AT) {
    state.cageRise = KEEPER_CAGE_RISE_F
    state.cageH = KEEPER_WALL_H
    state.hammerY = KEEPER_HAMMER_DOWN_Y - ((KEEPER_HAMMER_DOWN_Y - KEEPER_HAMMER_UP_Y) * (f - KEEPER_INTERLUDE_UP_AT + 1)) / KEEPER_HAMMER_UP_F
  } else if (f < KEEPER_INTERLUDE_FLAT_AT) {
    state.cageRise = KEEPER_CAGE_RISE_F
    state.cageH = KEEPER_WALL_H
    state.hammerY = KEEPER_HAMMER_UP_Y + ((KEEPER_HAMMER_DOWN_Y - KEEPER_HAMMER_UP_Y) * (f - KEEPER_INTERLUDE_DOWN_AT + 1)) / KEEPER_HAMMER_DOWN_F
  } else {
    state.cageRise = KEEPER_CAGE_RISE_F
    state.cageH = KEEPER_WALL_H
    state.hammerY = KEEPER_HAMMER_DOWN_Y
    state.mushroomFlat = true
    state.hammerStuck = true
  }
  state.interludeFrame += 1
  if (state.interludeFrame >= KEEPER_INTERLUDE_END) {
    // Round 2 begins: the ring is out and follows Pip from this frame, ghost or not.
    clearRound2(state)
    state.round = 2
    state.hp = KEEPER_HITS_PER_ROUND
    state.lessonCages = 0
    state.cageBlows = 0
    state.roundsStarted += 1
    enterFollow(state)
  }
}

/**
 * The ghost the ring locked on was used before the walls were up: the ring starts again from Pip, once in
 * a cycle. The second time the cage closes where it stands, so ghost after ghost cannot hold it off.
 */
function keeperRingLostGhost(state: KeeperState): boolean {
  return state.ringLockedOnGhost && state.ghostX < 0 && !state.ringRestarted
}

/** One step of round 2's cage cycle. */
function stepCage(state: KeeperState, px: number, py: number, pw: number, ph: number, echoes: readonly KeeperEcho[]): void {
  const mid = px + pw / 2
  state.pipX = mid
  readGhost(state, echoes)
  state.pipInCage = keeperPipInCage(state, px, py, pw, ph)
  switch (state.phase) {
    case 'ring-follow': {
      // The ring follows Pip; the ghost it reads is read above, ghost or not.
      state.ringX = clampRing(mid)
      state.followFrame += 1
      if (state.followFrame < KEEPER_RING_FOLLOW_F) break
      const young = state.ghostX >= 0 && state.ghostAge < KEEPER_GHOST_MIN_AGE_F
      if (state.followFrame >= (young ? KEEPER_FOLLOW_MAX_F : KEEPER_FOLLOW_GHOST_F)) {
        // Long enough: it locks now, on a ghost of any age that fits, or as if there were none.
        lockRing(state, keeperGhostFits(state))
        break
      }
      if (state.ghostX >= 0) {
        // A ghost is out: lock on one that can serve. One that cannot keeps the ring following for now.
        if (keeperGhostServes(state)) lockRing(state, true)
        break
      }
      // No ghost out: lock after 100 f of following, not within 40 f after a ghost ended (the 140 f above go first).
      if (
        state.followFrame >= KEEPER_FOLLOW_LOCK_F &&
        (state.ghostEndAt < 0 || state.frames - state.ghostEndAt >= KEEPER_GHOST_END_GAP_F)
      ) {
        lockRing(state, false)
      }
      break
    }
    case 'ring-stay': {
      if (keeperRingLostGhost(state)) {
        enterFollow(state, true)
        break
      }
      state.ringFrame += 1
      if (state.ringFrame >= state.stayFrames) {
        state.phase = 'cage-rise'
        state.phaseFrame = 0
        state.cageOn = true
        state.cageRise = 0
        state.cageH = 0
        state.cageCaught = false
        state.caughtChecked = false
        state.cagesStarted += 1
      }
      break
    }
    case 'cage-rise': {
      if (keeperRingLostGhost(state)) {
        enterFollow(state, true)
        break
      }
      state.cageRise += 1
      state.cageH = keeperCageHeight(state.cageRise)
      state.cageGrewL = 1
      state.cageGrewR = -1
      if (state.cageRise >= KEEPER_CAGE_RISE_F) {
        state.cageH = KEEPER_WALL_H
        // The walls are up: whoever is between them is caught. Checked here, in the wall phase of the
        // frame the walls reach the ceiling, before that frame's warp and Pip's own step.
        state.cageCaught = keeperPipInCage(state, px, py, pw, ph)
        state.caughtChecked = true
        state.phase = 'hammer-up'
        state.phaseFrame = 0
        state.hammerFrame = 0
        state.hammerY = KEEPER_HAMMER_DOWN_Y
        state.hammersStarted += 1
      }
      break
    }
    case 'hammer-up': {
      state.hammerFrame += 1
      if (state.hammerFrame >= KEEPER_HAMMER_UP_F) {
        state.hammerY = KEEPER_HAMMER_UP_Y
        if (!state.cageCaught && !keeperPipInCage(state, px, py, pw, ph)) {
          // The cage closed on nothing: he does not strike, he scratches his head and tries again.
          state.phase = 'scratch'
          state.phaseFrame = 0
          state.scratchFrame = 0
          state.scratches += 1
          break
        }
        state.phase = 'hammer-down'
        state.phaseFrame = 0
        state.hammerFrame = 0
      } else {
        state.hammerY = KEEPER_HAMMER_DOWN_Y - ((KEEPER_HAMMER_DOWN_Y - KEEPER_HAMMER_UP_Y) * state.hammerFrame) / KEEPER_HAMMER_UP_F
      }
      break
    }
    case 'hammer-down': {
      state.hammerFrame += 1
      if (state.hammerFrame < KEEPER_HAMMER_DOWN_F) {
        state.hammerY = KEEPER_HAMMER_UP_Y + ((KEEPER_HAMMER_DOWN_Y - KEEPER_HAMMER_UP_Y) * state.hammerFrame) / KEEPER_HAMMER_DOWN_F
        break
      }
      state.hammerY = KEEPER_HAMMER_DOWN_Y
      if (keeperPipInCage(state, px, py, pw, ph)) {
        // Pip still in the cage: the hammer hits him and the cage bursts. The dome stays covered. The
        // first blow of the round since it started or since a death costs nothing (keeperFreeBlow).
        state.phase = 'burst'
        state.phaseFrame = 0
        state.burstFrame = 0
        state.bursts += 1
        state.cageBlows += 1
        state.cageOn = false
        state.cageH = 0
        state.cageRise = 0
        state.hammerStuck = false
      } else if (state.cageCaught) {
        // The cage was closed around Pip and he warped out: the hammer is stuck in the crystal, he hangs
        // over it with his back up, and the dome is lit for 240 frames.
        state.phase = 'stuck'
        state.phaseFrame = 0
        state.stuckFrame = 0
        state.hammerStuck = true
        state.stucks += 1
        const side = keeperStuckSide(state.ringX)
        state.dir = side > 0 ? -1 : 1
        state.bodyX = side > 0 ? state.ringX + KEEPER_CAGE_HALF + KEEPER_WALL_W : state.ringX - KEEPER_STUCK_DOME_DX - KEEPER_DOME_BACK_PX
        state.wallOn = false
        state.wallGrew = 0
      } else {
        state.phase = 'scratch'
        state.phaseFrame = 0
        state.scratchFrame = 0
        state.scratches += 1
      }
      break
    }
    case 'stuck': {
      state.stuckFrame += 1
      if (state.stuckFrame >= KEEPER_STUCK_F) {
        // The opening closes: the ring is out and follows Pip again.
        enterFollow(state)
      }
      break
    }
    case 'scratch': {
      state.scratchFrame += 1
      // The scratch is seen with the cage still standing, then the walls sink into the floor before
      // the cage clears: a cage that closed on nobody is read as that, not as everything vanishing.
      if (state.scratchFrame > KEEPER_SCRATCH_HOLD_F) {
        const sink = Math.min(KEEPER_SCRATCH_SINK_F, state.scratchFrame - KEEPER_SCRATCH_HOLD_F)
        const steps = KEEPER_CAGE_RISE_F - Math.ceil((sink * KEEPER_CAGE_RISE_F) / KEEPER_SCRATCH_SINK_F)
        state.cageH = keeperCageHeight(Math.max(0, steps))
        if (state.cageH <= 0) {
          state.cageH = 0
          state.cageOn = false
        }
      }
      if (state.scratchFrame >= KEEPER_SCRATCH_F) enterFollow(state)
      break
    }
    case 'burst': {
      state.burstFrame += 1
      if (state.burstFrame >= KEEPER_BURST_F) enterFollow(state)
      break
    }
    case 'recover': {
      state.recoverFrame += 1
      if (state.recoverFrame >= KEEPER_RECOVER_F) enterFollow(state)
      break
    }
    default:
      break
  }
}

/**
 * One fixed step of the fight, in the wall phase: before the warp and before Pip's own step, so the
 * wall this step puts down is the wall both of them see. `px, py, pw, ph` is Pip's box as it stands
 * at the top of the step; `echoes` are the live Echoes this frame.
 */
export function stepKeeper(
  state: KeeperState,
  px: number,
  py: number,
  pw: number,
  ph: number,
  echoes: readonly KeeperEcho[] = [],
): void {
  state.frames += 1
  state.wallGrew = 0
  state.cageGrewL = 0
  state.cageGrewR = 0
  state.pipX = px + pw / 2
  if (state.bumpCooldown > 0) state.bumpCooldown -= 1
  if (state.phase === 'interlude') {
    stepInterlude(state)
    return
  }
  if (state.round === 2) {
    stepCage(state, px, py, pw, ph, echoes)
    return
  }
  if (state.round === 3) {
    if (state.phase !== 'done') stepClock(state, px, py, pw, ph)
    switch (state.phase) {
      case 'clock-announce': {
        state.phaseFrame += 1
        if (state.phaseFrame >= KEEPER_THROW_ANNOUNCE_F) {
          state.phase = 'clock-throw'
          state.phaseFrame = 0
        }
        break
      }
      case 'clock-throw': {
        state.phaseFrame += 1
        state.wallX = Math.max(KEEPER_R3_STOP_WALL_X, state.wallX - KEEPER_WALL_SPEED)
        if (state.wallX === KEEPER_R3_STOP_WALL_X) {
          state.phase = 'clock-watch'
          state.phaseFrame = 0
          state.searchFrame = 0
          state.strikeFrame = -1
          state.knocked = false
          state.wallStops += 1
          lookInCornerClock(state, px, pw)
        }
        break
      }
      case 'clock-watch': {
        state.phaseFrame += 1
        state.searchFrame += 1
        if (state.strikeFrame >= 0) state.strikeFrame += 1
        if (!keeperShutterOpen(state)) lookInCornerClock(state, px, pw)
        const strikeDone = state.strikeFrame < 0 || state.strikeFrame >= KEEPER_SHARD_ANNOUNCE_F + KEEPER_SHARD_UP_F
        // As long as the shutter is open the wall stands where it stopped; when it shuts with no hit,
        // or the search is over, the wall falls and grows again in front of the Keeper.
        if (!keeperShutterOpen(state) && state.searchFrame >= KEEPER_SEARCH_F && strikeDone) beginClockReset(state)
        break
      }
      case 'clock-reset': {
        state.phaseFrame += 1
        if (!state.wallOn) {
          state.lookingBack = !keeperPipInFront(state, px, pw)
          if (state.phaseFrame >= KEEPER_CLOCK_MELT_F && keeperPipInFront(state, px, pw)) {
            state.wallX = keeperWallBeside(state.bodyX, state.dir)
            state.startWallX = state.wallX
            state.wallOn = true
            state.wallGrew = -1
            state.lookingBack = false
          }
        }
        if (state.wallOn && state.phaseFrame >= KEEPER_CLOCK_RESET_F) {
          state.phase = 'clock-announce'
          state.phaseFrame = 0
          state.clockAnnounces += 1
        }
        break
      }
      case 'done':
        break
      default:
        break
    }
    return
  }
  switch (state.phase) {
    case 'push-announce': {
      state.phaseFrame += 1
      if (state.phaseFrame >= KEEPER_PUSH_ANNOUNCE_F) beginPush(state)
      break
    }
    case 'push': {
      state.phaseFrame += 1
      const stop = keeperStopWallX(state.dir)
      const moved = state.wallX + state.dir * KEEPER_WALL_SPEED
      state.wallX = state.dir < 0 ? Math.max(stop, moved) : Math.min(stop, moved)
      state.bodyX = state.dir < 0 ? state.wallX + KEEPER_WALL_W : state.wallX - KEEPER_BODY_W
      if (state.wallX === stop) {
        state.phase = 'search'
        state.phaseFrame = 0
        state.searchFrame = 0
        state.strikeFrame = -1
        state.knocked = false
        lookInCorner(state, px, pw)
      }
      break
    }
    case 'search': {
      state.phaseFrame += 1
      state.searchFrame += 1
      if (state.strikeFrame >= 0) state.strikeFrame += 1
      lookInCorner(state, px, pw)
      const strikeDone = state.strikeFrame < 0 || state.strikeFrame >= KEEPER_SHARD_ANNOUNCE_F + KEEPER_SHARD_UP_F
      if (state.searchFrame >= KEEPER_SEARCH_F && strikeDone) {
        state.phase = 'back'
        state.phaseFrame = 0
        state.strikeFrame = -1
      }
      break
    }
    case 'back': {
      state.phaseFrame += 1
      if (state.bodyX < state.startBodyX) state.bodyX = Math.min(state.startBodyX, state.bodyX + KEEPER_BACK_SPEED)
      else if (state.bodyX > state.startBodyX) state.bodyX = Math.max(state.startBodyX, state.bodyX - KEEPER_BACK_SPEED)
      if (state.bodyX === state.startBodyX) {
        // The wall melts from the corner and grows at his side, then he announces the push again.
        state.wallX = state.startWallX
        state.wallOn = true
        state.wallGrew = state.dir
        state.phase = 'push-announce'
        state.phaseFrame = 0
      }
      break
    }
    case 'turn': {
      state.phaseFrame += 1
      if (!state.wallOn) {
        // He waits for Pip to come round in front of where the wall will stand, looking back at him.
        state.lookingBack = true
        if (state.phaseFrame >= KEEPER_TURN_GROW_F && keeperPipInFront(state, px, pw)) {
          state.wallX = keeperWallBeside(state.bodyX, state.dir)
          state.startBodyX = state.bodyX
          state.startWallX = state.wallX
          state.wallOn = true
          state.wallGrew = state.dir
          state.lookingBack = false
        }
      }
      if (state.wallOn && state.phaseFrame >= KEEPER_TURN_F) beginPush(state)
      break
    }
    case 'done':
      break
    default:
      break
  }
}

/** True when a falling Pip's feet cross the dome's top within its ±18 px band. */
export function keeperDomeLanding(
  state: KeeperState,
  px: number,
  py: number,
  pw: number,
  ph: number,
  falling: boolean,
  prevFeetY: number,
): boolean {
  if (!falling) return false
  const middle = px + pw / 2
  if (Math.abs(middle - keeperDomeCenterX(state)) > KEEPER_DOME_HALF_W) return false
  if (Number.isNaN(prevFeetY)) return false
  const feet = py + ph
  return prevFeetY <= KEEPER_DOME_Y && feet >= KEEPER_DOME_Y
}

/** True when a falling Pip's feet cross the top of his head, arms or armour, away from the dome. */
export function keeperBodyLanding(
  state: KeeperState,
  px: number,
  py: number,
  pw: number,
  ph: number,
  falling: boolean,
  prevFeetY: number,
): boolean {
  if (!falling) return false
  if (Number.isNaN(prevFeetY)) return false
  const middle = px + pw / 2
  if (Math.abs(middle - keeperDomeCenterX(state)) <= KEEPER_DOME_HALF_W) return false
  if (middle < state.bodyX || middle > state.bodyX + KEEPER_BODY_W) return false
  const feet = py + ph
  return prevFeetY <= KEEPER_BODY_TOP_Y && feet >= KEEPER_BODY_TOP_Y
}

/** A landing on the dome while it is lit: one hit. Two end a round. */
export function keeperStrike(
  state: KeeperState,
  px: number,
  py: number,
  pw: number,
  ph: number,
  falling: boolean,
  prevFeetY: number,
): boolean {
  if (state.hp <= 0) return false
  if (!keeperDomeLit(state)) return false
  if (!keeperDomeLanding(state, px, py, pw, ph, falling, prevFeetY)) return false
  state.hp -= 1
  state.hitsLanded += 1
  state.hitsTaken += 1
  if (state.round === 1) {
    if (state.hp <= 0) {
      // Round 1 is done: between the rounds he cages a glowing mushroom and flattens it.
      state.phase = 'interlude'
      state.phaseFrame = 0
      state.interludeFrame = 0
      state.wallOn = false
      state.wallGrew = 0
      state.strikeFrame = -1
      state.lookingBack = false
      state.dir = -1
      state.bodyX = KEEPER_HOME_BODY_X
      state.mushroomFlat = false
      state.ringX = KEEPER_MUSHROOM_X
      state.ringOn = false
      state.cageOn = false
      state.cageH = 0
      state.cageRise = 0
      state.hammerY = KEEPER_HAMMER_DOWN_Y
      state.hammerStuck = false
    } else {
      // He turns round where he stands; the wall melts now and grows on his other side once Pip is in
      // front of its place. The hit itself throws Pip off towards the side he turns to.
      state.phase = 'turn'
      state.phaseFrame = 0
      state.dir = state.dir < 0 ? 1 : -1
      state.wallOn = false
      state.strikeFrame = -1
      state.lookingBack = false
    }
    return true
  }
  if (state.round === 2) {
    // Round 2: only the stuck opening is lit. Two hits end it and round 3 begins.
    clearRound2(state)
    state.ringOn = false
    if (state.hp <= 0) {
      startKeeperRound3(state)
    } else {
      state.phase = 'recover'
      state.phaseFrame = 0
      state.recoverFrame = 0
    }
    return true
  }
  // Round 3: only the open shutter is lit. The hit snaps the shutter shut; the wall falls and grows
  // again in front of the Keeper, and the hit throws Pip over his head to the left, in front of it.
  state.shutterUntil = 0
  state.shutterCloses += 1
  state.dialBubble = 0
  if (state.hp <= 0) {
    state.phase = 'done'
    state.phaseFrame = 0
    state.wallOn = false
    state.wallGrew = 0
    state.lookingBack = false
    state.strikeFrame = -1
    state.endingFrame = -1
  } else {
    beginClockReset(state)
  }
  return true
}

/** The throw a hit gives Pip: in round 1 towards the side he turns to, over his head; none in round 2;
 * in round 3 over his head to the left, in front of where the wall grows. */
export function keeperStrikeThrow(state: KeeperState): { readonly vx: number; readonly vy: number } | null {
  if (state.round === 1 && state.phase === 'turn' && state.phaseFrame === 0) {
    return { vx: state.dir * KEEPER_THROW_VX, vy: KEEPER_THROW_VY }
  }
  if (state.round === 3 && state.phase === 'clock-reset' && state.phaseFrame === 0) {
    return { vx: -KEEPER_R3_THROW_VX, vy: -KEEPER_R3_THROW_VY }
  }
  return null
}

const KEEPER_BUMP_LEFT = { vx: -KEEPER_BUMP_VX, vy: KEEPER_BUMP_VY }
const KEEPER_BUMP_RIGHT = { vx: KEEPER_BUMP_VX, vy: KEEPER_BUMP_VY }

/** A wrong landing on him: never hurts, pushes Pip off to the side he came from. */
export function keeperBump(
  state: KeeperState,
  px: number,
  py: number,
  pw: number,
  ph: number,
  falling: boolean,
  prevFeetY: number,
): { readonly vx: number; readonly vy: number } | null {
  if (keeperFreeBlow(state)) return keeperCageThrow(state)
  if (state.hp <= 0 || state.phase === 'done') return null
  if (!falling || state.bumpCooldown > 0) return null
  const dome = keeperDomeLanding(state, px, py, pw, ph, falling, prevFeetY)
  const body = !dome && keeperBodyLanding(state, px, py, pw, ph, falling, prevFeetY)
  if (!dome && !body) return null
  if (dome) {
    // A lit dome is a hit, which `keeperStrike` already took.
    if (keeperDomeLit(state)) return null
    state.clangs += 1
    state.lastBump = 'lamp-dark'
    if (state.round === 3) {
      // A clang on the shut dome: the bubble shows the dial, and the wall falls and grows again in
      // front of the Keeper. Pushed off towards the room's middle, away from the rock at his back.
      state.dialBubble = KEEPER_DIAL_BUBBLE_F
      if (state.phase === 'clock-watch' || state.phase === 'clock-announce' || state.phase === 'clock-throw') {
        beginClockReset(state)
      }
      state.bumpCooldown = KEEPER_BUMP_COOLDOWN_F
      return KEEPER_BUMP_LEFT
    }
  } else {
    state.clonks += 1
    state.lastBump = 'body'
  }
  state.bumpCooldown = KEEPER_BUMP_COOLDOWN_F
  const middle = px + pw / 2
  const center = state.bodyX + KEEPER_BODY_W / 2
  return middle < center ? KEEPER_BUMP_LEFT : KEEPER_BUMP_RIGHT
}

/**
 * True on the frame the first blow on Pip in the cage of the round lands: it costs nothing, it throws
 * him and he blinks. From the second on it hurts as before. A death gives it again.
 */
export function keeperFreeBlow(state: KeeperState): boolean {
  return state.round === 2 && state.phase === 'burst' && state.burstFrame === 0 && state.cageBlows === 1
}

/** The throw a free blow on Pip in the cage gives him: out of the broken cage, towards the room's middle. */
export function keeperCageThrow(state: KeeperState): { readonly vx: number; readonly vy: number } {
  return state.ringX < KEEPER_ROOM_MIDDLE ? KEEPER_BUMP_RIGHT : KEEPER_BUMP_LEFT
}

/** The shards and the hammer are the only things that hurt. */
export function keeperHitsPlayer(state: KeeperState, px: number, py: number, pw: number, ph: number): boolean {
  if (state.round === 2 && state.phase === 'burst' && state.burstFrame === 0) return true
  if (!keeperShardsUp(state)) return false
  const box = keeperShardBox(state)
  return (
    px + pw > box.x + EPS && px < box.x + box.w - EPS && py + ph > box.y + EPS && py < box.y + box.h - EPS
  )
}

/**
 * A death restarts the round he died in from the start of its pattern, never the fight, and every
 * earned hit stays: `hp` and `hitsLanded` are kept in every round, so the rounds already won stay won
 * and only what is left of the current round remains to land.
 */
export function respawnKeeper(state: KeeperState): void {
  state.bumpCooldown = 0
  state.lastBump = null
  state.wallGrew = 0
  state.phaseFrame = 0
  state.searchFrame = 0
  state.strikeFrame = -1
  state.knocked = false
  state.lookingBack = false
  if (state.round === 2) {
    // The round starts again: the ring is out and follows Pip, and the lesson (the fast first cage
    // without a ghost) and the free first blow are given again.
    clearRound2(state)
    state.lessonCages = 0
    state.cageBlows = 0
    enterFollow(state)
    return
  }
  if (state.round === 3) {
    clearRound2(state)
    state.phase = 'clock-announce'
    state.phaseFrame = 0
    state.bodyX = KEEPER_HOME_BODY_X
    state.dir = -1
    state.wallX = KEEPER_HOME_BODY_X - KEEPER_WALL_W
    state.startBodyX = state.bodyX
    state.startWallX = state.wallX
    state.wallOn = true
    state.wallGrew = 0
    state.searchFrame = 0
    state.strikeFrame = -1
    state.knocked = false
    state.lookingBack = false
    state.shutterUntil = 0
    state.dialArmed = true
    state.wirePulse = -1
    state.dialBubble = 0
    state.endingFrame = -1
    state.clockAnnounces += 1
    return
  }
  // Round 1 always starts again at his start at the right end, facing left, as at the beginning:
  // never where the sweep stood (the middle of the room), which could leave Pip inside the wall or
  // in front of the dome with no new warp needed. The earned hit stays; after one the push is past
  // the first push's free knock.
  state.phase = 'push-announce'
  state.wallOn = true
  state.dir = -1
  state.bodyX = KEEPER_ROOM_RIGHT - KEEPER_BODY_W
  state.wallX = state.bodyX - KEEPER_WALL_W
  state.startBodyX = state.bodyX
  state.startWallX = state.wallX
  state.pushes = state.hp >= KEEPER_HITS_PER_ROUND ? 0 : Math.max(2, state.pushes)
}

/** The last hit of round 3 wins the fight; an earlier round alone does not. */
export function keeperDefeated(state: KeeperState): boolean {
  return state.phase === 'done'
}
