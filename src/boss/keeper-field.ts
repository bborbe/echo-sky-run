// The bridge between the Prism Keeper's rules and the level sim.
//
// `sim.ts` knows only `BossHook`; this file owns the fight state, the wall the sim pushes with and
// refuses to the warp, the sprite pool and the presentation the status reads. The rules advance in the
// wall phase (`stepWall`), before the warp and Pip, so the wall this step puts down is the one both of
// them meet; `step` itself has nothing left to advance.

import type { BossEcho, BossHook, BossSprite, BossStatus, BossWall } from '../game/sim.ts'
import type { Prop } from '../game/props.ts'
import {
  createKeeperState,
  keeperDefeated,
  keeperDomeCenterX,
  keeperDomeLit,
  keeperHitPose,
  keeperHitsPlayer,
  keeperBump,
  keeperCorner,
  keeperShardsUp,
  keeperStrike,
  keeperStrikeAnnounce,
  respawnKeeper,
  stepKeeper,
  KEEPER_BODY_H,
  KEEPER_BODY_TOP_Y,
  KEEPER_BODY_W,
  KEEPER_DOME_HALF_W,
  KEEPER_DOME_Y,
  KEEPER_FLOOR_Y,
  KEEPER_HITS_PER_ROUND,
  KEEPER_SHARD_H,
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

export interface KeeperField extends BossHook {
  readonly state: KeeperState
  /** A deep copy of the fight, for a search that branches over the real step. */
  clone(): KeeperField
}

/** The body pose drawn this frame, by the rules' phase: announce, push, search, claw, hit, turning. */
export function keeperBodyFrame(state: KeeperState): number {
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
      return keeperHitPose(state) ? 4 : 5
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
}

function buildKeeper(state: KeeperState, copy: KeeperCopy | null): KeeperField {
  const wall: BossWall = {
    x: state.wallX,
    prevX: copy === null ? state.wallX : copy.wallPrevX,
    box: { x: state.wallX, y: KEEPER_WALL_TOP_Y, w: state.wallOn ? KEEPER_WALL_W : 0, h: state.wallOn ? KEEPER_WALL_H : 0 },
    grew: 0,
  }
  // Last frame's feet, for the dome and body landings: a fast fall cannot skip them.
  let prevFeetY = copy === null ? Number.NaN : copy.prevFeetY
  let lastFeetY = copy === null ? Number.NaN : copy.lastFeetY
  // The sprite pool is fixed: the wall, the body, the dome, the arrow, two lamps, the glow and the shards.
  const pool: MutableSprite[] = Array.from({ length: 10 }, () => ({ name: '', x: 0, y: 0, w: 0, h: 0 }))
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

  function writeSprites(): readonly BossSprite[] {
    let n = 0
    if (state.wallOn) {
      n = put(pool, n, 'keeper-wall', state.wallX, KEEPER_WALL_TOP_Y, KEEPER_WALL_W, KEEPER_WALL_H)
    }
    n = put(pool, n, 'keeper-body', state.bodyX, KEEPER_BODY_TOP_Y, KEEPER_BODY_W, KEEPER_BODY_H, keeperBodyFrame(state), state.dir < 0)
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

  return {
    state,
    sealsGoal: true,
    wall,
    clone(): KeeperField {
      return buildKeeper({ ...state }, { prevFeetY, lastFeetY, wallPrevX: wall.prevX })
    },
    stepWall(px: number, py: number, pw: number, ph: number): void {
      const prevX = state.wallX
      stepKeeper(state, px, py, pw, ph)
      syncWall(state.wallGrew, prevX)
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
    },
    strike(px: number, py: number, pw: number, ph: number, falling: boolean): boolean {
      return keeperStrike(state, px, py, pw, ph, falling, prevFeetY)
    },
    bump(px: number, py: number, pw: number, ph: number, falling: boolean) {
      return keeperBump(state, px, py, pw, ph, falling, prevFeetY)
    },
    status(): BossStatus {
      const phase = state.phase
      const windup = phase === 'push-announce' || keeperStrikeAnnounce(state)
      const active = phase === 'push' || keeperShardsUp(state)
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
        ownHitSound: true,
        bossX: state.bodyX,
      }
    },
    defeated(): boolean {
      return keeperDefeated(state)
    },
  }
}
