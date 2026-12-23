// The bridge between the Prism Keeper's rules and the level sim.
//
// `sim.ts` knows only `BossHook`; this file owns the fight state, the walls the sim pushes with and
// refuses to the warp (round 1's one wall, round 2's two cage walls), the sprite pool and the
// presentation the status reads. The rules advance in the wall phase (`stepWall`), before the warp
// and Pip, so the walls this step puts down are the ones both of them meet; `step` itself has nothing
// left to advance.

import type { BossEcho, BossHook, BossSprite, BossStatus, BossWall } from '../game/sim.ts'
import type { Prop } from '../game/props.ts'
import {
  createKeeperState,
  keeperCageHeight,
  keeperCageLeftX,
  keeperCageRightX,
  keeperDefeated,
  keeperDomeCenterX,
  keeperDomeLit,
  keeperBeckoning,
  keeperBeckonFrame,
  keeperGhostHint,
  keeperHitPose,
  keeperHitsPlayer,
  keeperBump,
  keeperCorner,
  keeperShardsUp,
  keeperStrike,
  keeperStrikeAnnounce,
  keeperStrikeThrow,
  resetKeeperState,
  respawnKeeper,
  startKeeperRound2,
  stepKeeper,
  KEEPER_BODY_H,
  KEEPER_BODY_TOP_Y,
  KEEPER_BODY_W,
  KEEPER_CAGE_RISE_F,
  KEEPER_DOME_HALF_W,
  KEEPER_DOME_Y,
  KEEPER_FLOOR_Y,
  KEEPER_HAMMER_H,
  KEEPER_HAMMER_W,
  KEEPER_HITS_PER_ROUND,
  KEEPER_MUSHROOM_FLAT_H,
  KEEPER_MUSHROOM_H,
  KEEPER_MUSHROOM_W,
  KEEPER_MUSHROOM_X,
  KEEPER_SHARD_H,
  KEEPER_STUCK_F,
  KEEPER_WALL_H,
  KEEPER_WALL_TOP_Y,
  KEEPER_WALL_W,
  type KeeperState,
} from './keeper.ts'
import { put, type MutableSprite } from './fists-sprites.ts'

/** The dome's drawn size: as wide as its landing band, 16 px tall from its top. */
export const KEEPER_DOME_W = KEEPER_DOME_HALF_W * 2
export const KEEPER_DOME_H = 16
/** The two lamps for the hits, side by side at the top of the cave. */
export const KEEPER_LAMP_W = 10
export const KEEPER_LAMP_H = 10
export const KEEPER_LAMP_X = 180
export const KEEPER_LAMP_Y = 70
export const KEEPER_LAMP_GAP = 16
/** The rose glow on the corner floor while the claw is raised. */
export const KEEPER_GLOW_H = 4
/** The ring's drawn size: the cage's outer width, 8 px tall on the floor. */
export const KEEPER_RING_W = 80
export const KEEPER_RING_H = 8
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
 * watch, flash, stuck, scratch, and the two beckon frames of a long wait for a ghost.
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
    case 'cage-wait':
      if (keeperBeckoning(state)) return keeperBeckonFrame(state, reducedMotion)
      return 7
    case 'ring-follow':
    case 'ring-fade':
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
    case 'done':
      return 4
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
  // The player's reduced-motion setting: the beckon keeps one still frame while it is on.
  let reducedMotion = false
  // The sprite pool is fixed: wall, ring, two cage walls, hammer, mushroom, body, dome, arrow, two lamps, glow, shards.
  const pool: MutableSprite[] = Array.from({ length: 14 }, () => ({ name: '', x: 0, y: 0, w: 0, h: 0 }))
  const visible: MutableSprite[] = []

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
    const solid = state.cageOn && state.cageH > 0 && state.phase !== 'interlude'
    cageL.x = lx
    cageL.prevX = state.cageGrewL !== 0 ? lx : cageL.prevX
    cageL.box.x = lx
    cageL.box.y = KEEPER_FLOOR_Y - state.cageH
    cageL.box.w = solid ? KEEPER_WALL_W : 0
    cageL.box.h = solid ? state.cageH : 0
    cageL.grew = solid ? state.cageGrewL : 0
    cageR.x = rx
    cageR.prevX = state.cageGrewR !== 0 ? rx : cageR.prevX
    cageR.box.x = rx
    cageR.box.y = KEEPER_FLOOR_Y - state.cageH
    cageR.box.w = solid ? KEEPER_WALL_W : 0
    cageR.box.h = solid ? state.cageH : 0
    cageR.grew = solid ? state.cageGrewR : 0
  }

  function writeSprites(): readonly BossSprite[] {
    let n = 0
    if (state.wallOn && state.round === 1) {
      n = put(pool, n, 'keeper-wall', state.wallX, KEEPER_WALL_TOP_Y, KEEPER_WALL_W, KEEPER_WALL_H)
    }
    if (state.ringOn) {
      n = put(pool, n, 'keeper-ring', state.ringX - KEEPER_RING_W / 2, KEEPER_FLOOR_Y - KEEPER_RING_H, KEEPER_RING_W, KEEPER_RING_H)
      if (state.ringFade) pool[n - 1].alpha = 0.35
    }
    if (state.cageOn && state.cageH > 0) {
      const frame = keeperCageWallFrame(state)
      const h = KEEPER_CAGE_WALL_H[frame]
      const lx = keeperCageLeftX(state.ringX)
      const rx = keeperCageRightX(state.ringX)
      const name = `keeper-cage-wall-${frame + 1}`
      n = put(pool, n, name, lx, KEEPER_FLOOR_Y - h, KEEPER_WALL_W, h)
      n = put(pool, n, name, rx, KEEPER_FLOOR_Y - h, KEEPER_WALL_W, h)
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
    n = put(pool, n, 'keeper-body', state.bodyX, KEEPER_BODY_TOP_Y, KEEPER_BODY_W, KEEPER_BODY_H, keeperBodyFrame(state, reducedMotion), state.dir < 0)
    const domeX = keeperDomeCenterX(state) - KEEPER_DOME_HALF_W
    n = put(pool, n, keeperDomeLit(state) ? 'keeper-dome-lit' : 'keeper-dome-dark', domeX, KEEPER_DOME_Y, KEEPER_DOME_W, KEEPER_DOME_H)
    if (keeperDomeLit(state)) {
      // The Baron's own red arrow, pointing down at the one place to hit him.
      n = put(pool, n, 'fists-arrow', keeperDomeCenterX(state) - 3.5, KEEPER_DOME_Y - 13, 7, 5)
    }
    for (let i = 0; i < KEEPER_HITS_PER_ROUND; i += 1) {
      n = put(
        pool,
        n,
        i < state.hp ? 'keeper-lamp-lit' : 'keeper-lamp-dark',
        KEEPER_LAMP_X + i * KEEPER_LAMP_GAP,
        KEEPER_LAMP_Y,
        KEEPER_LAMP_W,
        KEEPER_LAMP_H,
      )
    }
    const corner = keeperCorner(state)
    const cornerW = corner.x1 - corner.x0
    if (keeperStrikeAnnounce(state)) {
      n = put(pool, n, 'keeper-corner-glow', corner.x0, KEEPER_FLOOR_Y - KEEPER_GLOW_H, cornerW, KEEPER_GLOW_H)
    }
    if (keeperShardsUp(state)) {
      n = put(pool, n, 'keeper-shards', corner.x0, KEEPER_FLOOR_Y - KEEPER_SHARD_H, cornerW, KEEPER_SHARD_H)
    }
    for (let i = 0; i < n; i += 1) visible[i] = pool[i]
    visible.length = n
    return visible as readonly BossSprite[]
  }

  function status(): BossStatus {
    const phase = state.phase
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
      sprites: writeSprites(),
      clangs: state.clangs,
      clonks: state.clonks,
      knocks: state.knocks,
      lastBump: state.lastBump,
      ghostHint: keeperGhostHint(state),
      ownHitSound: true,
      bossX: state.bodyX,
      rings: state.ringsStarted,
      cages: state.cagesStarted,
      hammers: state.hammersStarted,
      stucks: state.stucks,
      bursts: state.bursts,
      scratches: state.scratches,
      rounds: state.roundsStarted,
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
      const prevX = state.wallX
      stepKeeper(state, px, py, pw, ph, echoes ?? [])
      syncWall(state.wallGrew, prevX)
      syncCage()
    },
    step(_echoes: readonly BossEcho[], _props: readonly Prop[]): void {
      // The fight advances in the wall phase; nothing is left for the end of the step.
    },
    hits(px: number, py: number, pw: number, ph: number): boolean {
      prevFeetY = lastFeetY
      lastFeetY = py + ph
      return keeperHitsPlayer(state, px, py, pw, ph)
    },
    respawn(): void {
      respawnKeeper(state)
      prevFeetY = Number.NaN
      lastFeetY = Number.NaN
      syncWall(0, state.wallX)
      syncCage()
    },
    strike(px: number, py: number, pw: number, ph: number, falling: boolean): boolean {
      return keeperStrike(state, px, py, pw, ph, falling, prevFeetY)
    },
    strikeBump() {
      return keeperStrikeThrow(state)
    },
    bump(px: number, py: number, pw: number, ph: number, falling: boolean) {
      return keeperBump(state, px, py, pw, ph, falling, prevFeetY)
    },
    setPhase(index: number): void {
      if (index <= 0) resetKeeperState(state)
      else if (index === 1) startKeeperRound2(state)
      else return
      prevFeetY = Number.NaN
      lastFeetY = Number.NaN
      syncWall(0, state.wallX)
      syncCage()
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
