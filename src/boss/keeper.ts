// The Prism Keeper, round 1: "The wall. Get behind him." Pure rules only — no DOM, no clock, no
// randomness, nothing allocated per step — so the same frame number always yields the same fight.
//
// He leans on a crystal wall that reaches from the floor to the ceiling and pushes it across the cave
// at 1.2 px a frame, stopping three tiles (48 px) short of the far rock. He starts at one end with his
// back to the rock; the wall is on his front, and his glowing dome sits on his low back. The push is
// announced for 45 frames (he plants both feet and leans in). When the wall stops he searches the
// corner it left for 180 frames, nose to the wall. If Pip is in that corner he raises his claw (75 f)
// and crystal shards stand on the corner's floor for 8 frames, 16 px high; the very first push of the
// round knocks on the wall instead, so the first mistake costs nothing. After a miss he backs off to
// the start of the sweep and comes again. After a hit he turns, the wall melts and grows on his other
// side, and he pushes the other way at once. Two hits end round 1.
//
// The dome is the only place that hurts him: its top is 53 px above the floor, 18 px each side of a
// point 14 px in from his back edge. A landing there while it is lit is a hit; while it is dark (after
// a hit, until the next push begins) it is a CLANG. A landing on his head, arms or armour — the front
// of his top, 88 px above the floor — is a CLONK: it never hurts, and throws Pip off to the side he
// came from. He is not solid from the side and hurts nobody by touch; only the shards hurt.

/** The floor's top edge. */
export const KEEPER_FLOOR_Y = 192
/** The inner faces of the two rocks (cols 0 and 23 of the 24-column arena). */
export const KEEPER_ROOM_LEFT = 16
export const KEEPER_ROOM_RIGHT = 368
/** His body: 56 wide, 88 high, standing on the floor. */
export const KEEPER_BODY_W = 56
export const KEEPER_BODY_H = 88
export const KEEPER_BODY_TOP_Y = KEEPER_FLOOR_Y - KEEPER_BODY_H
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
/** Two hits end round 1. */
export const KEEPER_HITS_PER_ROUND = 2
/** After a hit he turns: the wall melts, then grows on his other side, then he pushes. */
export const KEEPER_TURN_F = 40
export const KEEPER_TURN_GROW_F = 20
/** How fast he backs off to the start of the sweep after a miss. */
export const KEEPER_BACK_SPEED = 3
/** The push a wrong landing gives Pip — the Baron's own, so it reads the same. */
export const KEEPER_BUMP_VX = 2.25
export const KEEPER_BUMP_VY = -2.5
export const KEEPER_BUMP_COOLDOWN_F = 20

/** Float tolerance for edge comparisons, the physics' own. */
const EPS = 1e-9

/** What a wrong landing was: the dark dome, or his head, arms or armour. */
export type KeeperBumpReason = 'lamp-dark' | 'body'

export type KeeperPhase = 'push-announce' | 'push' | 'search' | 'back' | 'turn' | 'done'

export interface KeeperState {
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
  /** Hits still to land in round 1. */
  hp: number
  hitsLanded: number
  clangs: number
  clonks: number
  knocks: number
  bumpCooldown: number
  frames: number
  lastBump: KeeperBumpReason | null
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

/** The dome is lit from the start and again once the next push begins; dark from a hit until then. */
export function keeperDomeLit(state: KeeperState): boolean {
  return state.phase !== 'turn' && state.phase !== 'done'
}

/** The corner the wall left: between the far rock and the wall's face. */
export function keeperCorner(state: KeeperState): { x0: number; x1: number } {
  if (state.dir < 0) return { x0: KEEPER_ROOM_LEFT, x1: keeperStopWallX(-1) }
  return { x0: keeperStopWallX(1) + KEEPER_WALL_W, x1: KEEPER_ROOM_RIGHT }
}

/** The floor the shards rise from: the corner's whole width, 16 px high. */
export function keeperShardBox(state: KeeperState): { x: number; y: number; w: number; h: number } {
  const corner = keeperCorner(state)
  return { x: corner.x0, y: KEEPER_FLOOR_Y - KEEPER_SHARD_H, w: corner.x1 - corner.x0, h: KEEPER_SHARD_H }
}

/** True while the shards stand on the corner's floor. */
export function keeperShardsUp(state: KeeperState): boolean {
  return (
    state.phase === 'search' &&
    state.strikeFrame >= KEEPER_SHARD_ANNOUNCE_F &&
    state.strikeFrame < KEEPER_SHARD_ANNOUNCE_F + KEEPER_SHARD_UP_F
  )
}

/** True while the claw is up and the corner floor glows rose, before the shards come. */
export function keeperStrikeAnnounce(state: KeeperState): boolean {
  return state.phase === 'search' && state.strikeFrame >= 0 && state.strikeFrame < KEEPER_SHARD_ANNOUNCE_F
}

/** True while the hit pose is up: the first frames after a hit, while he turns. */
export function keeperHitPose(state: KeeperState): boolean {
  return state.phase === 'turn' && state.phaseFrame < 18
}

export function createKeeperState(): KeeperState {
  const bodyX = KEEPER_ROOM_RIGHT - KEEPER_BODY_W
  const wallX = bodyX - KEEPER_WALL_W
  return {
    phase: 'push-announce',
    phaseFrame: 0,
    dir: -1,
    bodyX,
    wallX,
    wallOn: true,
    wallGrew: 0,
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

/**
 * One fixed step of the fight, in the wall phase: before the warp and before Pip's own step, so the
 * wall this step puts down is the wall both of them see. `px, py, pw, ph` is Pip's box as it stands
 * at the top of the step.
 */
export function stepKeeper(state: KeeperState, px: number, py: number, pw: number, ph: number): void {
  void py
  void ph
  state.frames += 1
  state.wallGrew = 0
  if (state.bumpCooldown > 0) state.bumpCooldown -= 1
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
      if (state.phaseFrame === KEEPER_TURN_GROW_F) {
        state.wallX = keeperWallBeside(state.bodyX, state.dir)
        state.startBodyX = state.bodyX
        state.startWallX = state.wallX
        state.wallOn = true
        state.wallGrew = state.dir
      }
      if (state.phaseFrame >= KEEPER_TURN_F) beginPush(state)
      break
    }
    case 'done':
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

/** A landing on the dome while it is lit: one hit. Two end round 1. */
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
  if (state.hp <= 0) {
    state.phase = 'done'
    state.phaseFrame = 0
    state.wallOn = false
    state.strikeFrame = -1
  } else {
    // He turns round where he stands; the wall melts now and grows on his other side in the turn.
    state.phase = 'turn'
    state.phaseFrame = 0
    state.dir = state.dir < 0 ? 1 : -1
    state.wallOn = false
    state.strikeFrame = -1
  }
  return true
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
  if (state.hp <= 0) return null
  if (!falling || state.bumpCooldown > 0) return null
  const dome = keeperDomeLanding(state, px, py, pw, ph, falling, prevFeetY)
  const body = !dome && keeperBodyLanding(state, px, py, pw, ph, falling, prevFeetY)
  if (!dome && !body) return null
  if (dome) {
    // A lit dome is a hit, which `keeperStrike` already took.
    if (keeperDomeLit(state)) return null
    state.clangs += 1
    state.lastBump = 'lamp-dark'
  } else {
    state.clonks += 1
    state.lastBump = 'body'
  }
  state.bumpCooldown = KEEPER_BUMP_COOLDOWN_F
  const middle = px + pw / 2
  const center = state.bodyX + KEEPER_BODY_W / 2
  return middle < center ? KEEPER_BUMP_LEFT : KEEPER_BUMP_RIGHT
}

/** The shards, the only thing that hurts: true while they stand on Pip's box. */
export function keeperHitsPlayer(state: KeeperState, px: number, py: number, pw: number, ph: number): boolean {
  if (!keeperShardsUp(state)) return false
  const box = keeperShardBox(state)
  return (
    px + pw > box.x + EPS && px < box.x + box.w - EPS && py + ph > box.y + EPS && py < box.y + box.h - EPS
  )
}

/** A death restarts the round's current sweep: the hits already landed stay, the entrance does not replay. */
export function respawnKeeper(state: KeeperState): void {
  state.bumpCooldown = 0
  state.lastBump = null
  state.wallGrew = 0
  state.phaseFrame = 0
  state.searchFrame = 0
  state.strikeFrame = -1
  state.knocked = false
  state.phase = 'push-announce'
  state.wallOn = true
  if (state.hp >= KEEPER_HITS_PER_ROUND) {
    state.dir = -1
    state.bodyX = KEEPER_ROOM_RIGHT - KEEPER_BODY_W
    state.wallX = state.bodyX - KEEPER_WALL_W
    state.startBodyX = state.bodyX
    state.startWallX = state.wallX
    state.pushes = 0
  } else {
    state.bodyX = state.startBodyX
    state.wallX = state.startWallX
    state.pushes = Math.max(2, state.pushes)
  }
}

export function keeperDefeated(state: KeeperState): boolean {
  return state.hp <= 0
}
