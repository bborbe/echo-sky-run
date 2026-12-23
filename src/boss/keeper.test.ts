import { describe, expect, it } from 'vitest'
import {
  createKeeperState,
  keeperBodyLanding,
  keeperBump,
  keeperDomeCenterX,
  keeperDomeLanding,
  keeperDomeLit,
  keeperHitsPlayer,
  keeperShardBox,
  keeperShardsUp,
  keeperStrike,
  keeperStrikeAnnounce,
  keeperStopWallX,
  keeperWallBeside,
  respawnKeeper,
  stepKeeper,
  KEEPER_BODY_H,
  KEEPER_BODY_TOP_Y,
  KEEPER_BODY_W,
  KEEPER_DOME_HALF_W,
  KEEPER_DOME_Y,
  KEEPER_FLOOR_Y,
  KEEPER_HITS_PER_ROUND,
  KEEPER_POCKET_PX,
  KEEPER_PUSH_ANNOUNCE_F,
  KEEPER_ROOM_LEFT,
  KEEPER_ROOM_RIGHT,
  KEEPER_SEARCH_F,
  KEEPER_SHARD_ANNOUNCE_F,
  KEEPER_SHARD_H,
  KEEPER_SHARD_UP_F,
  KEEPER_TURN_F,
  KEEPER_TURN_GROW_F,
  KEEPER_WALL_H,
  KEEPER_WALL_SPEED,
  KEEPER_WALL_TOP_Y,
  KEEPER_WALL_W,
  type KeeperState,
} from './keeper.ts'

const FAR = { px: 176, py: 178, pw: 12, ph: 14 }
const IN_LEFT_CORNER = { px: 24, py: 178, pw: 12, ph: 14 }

/** Read the phase without TypeScript narrowing it across a mutation the helper makes. */
function phaseOf(state: KeeperState): KeeperState['phase'] {
  return state.phase
}

/** Step the rules `n` times with Pip where he is. */
function steps(state: KeeperState, n: number, pip = FAR): void {
  for (let i = 0; i < n; i += 1) stepKeeper(state, pip.px, pip.py, pip.pw, pip.ph)
}

/** A landing on the dome: the feet cross its top inside the band. */
function domeLanding(state: KeeperState, offsetX = 0): boolean {
  const middle = keeperDomeCenterX(state) + offsetX
  const px = middle - 6
  const feet = KEEPER_DOME_Y + 1
  return keeperStrike(state, px, feet - 14, 12, 14, true, feet - 3)
}

describe('the Prism Keeper’s arena and his wall', () => {
  it('stands at the right end with his back to the rock, the wall 16 x 128 on his front', () => {
    const s = createKeeperState()
    expect(s.dir).toBe(-1)
    expect(s.bodyX).toBe(KEEPER_ROOM_RIGHT - KEEPER_BODY_W)
    expect(s.wallX).toBe(s.bodyX - KEEPER_WALL_W)
    expect(KEEPER_WALL_W).toBe(16)
    expect(KEEPER_WALL_H).toBe(128)
    expect(KEEPER_WALL_TOP_Y).toBe(KEEPER_FLOOR_Y - 128)
    expect(KEEPER_BODY_W).toBe(56)
    expect(KEEPER_BODY_H).toBe(88)
    expect(s.hp).toBe(KEEPER_HITS_PER_ROUND)
  })

  it('announces the push for 45 frames, then pushes 193.3 frames at 1.2 px a frame to 3 tiles from the rock', () => {
    const s = createKeeperState()
    steps(s, KEEPER_PUSH_ANNOUNCE_F)
    expect(s.phase).toBe('push')
    expect(s.pushes).toBe(1)
    expect(s.wallX).toBe(296)
    const start = s.wallX
    let moved = 0
    while (phaseOf(s) === 'push') {
      steps(s, 1)
      moved += 1
    }
    // 232 px at 1.2 px/f is 193.3 f; the discrete steps are 193 short and the 194th lands on the stop.
    expect(moved).toBe(194)
    expect(start - s.wallX).toBe(232)
    expect(s.wallX).toBe(KEEPER_ROOM_LEFT + KEEPER_POCKET_PX)
    expect(KEEPER_POCKET_PX).toBe(48)
    expect(s.bodyX).toBe(s.wallX + KEEPER_WALL_W)
    expect(Math.abs(KEEPER_WALL_SPEED - 1.2)).toBe(0)
  })

  it('leaves the corner 3 tiles wide and stops the wall short of the rock on either side', () => {
    expect(keeperStopWallX(-1)).toBe(16 + 48)
    expect(keeperStopWallX(1)).toBe(368 - 48 - 16)
    expect(keeperStopWallX(1) + KEEPER_WALL_W).toBe(KEEPER_ROOM_RIGHT - 48)
  })
})

describe('the search, the knock and the shards', () => {
  it('searches 180 frames after the wall stops, then backs off to his start and comes again', () => {
    const s = createKeeperState()
    steps(s, KEEPER_PUSH_ANNOUNCE_F)
    while (phaseOf(s) === 'push') steps(s, 1)
    expect(s.phase).toBe('search')
    steps(s, KEEPER_SEARCH_F - 1)
    expect(s.phase).toBe('search')
    steps(s, 1)
    expect(s.phase).toBe('back')
    const endBody = s.bodyX
    // The wall stays at the stop while he backs off, so Pip in the pocket stays in front of it.
    expect(s.wallOn).toBe(true)
    expect(s.wallX).toBe(keeperStopWallX(-1))
    steps(s, 78)
    expect(s.bodyX).toBe(s.startBodyX)
    expect(s.bodyX).toBe(KEEPER_ROOM_RIGHT - KEEPER_BODY_W)
    expect(s.wallX).toBe(s.startWallX)
    expect(s.wallGrew).toBe(-1)
    expect(s.phase).toBe('push-announce')
    expect(endBody).toBeLessThan(s.bodyX)
  })

  it('knocks on the wall instead of shards on the very first push, once', () => {
    const s = createKeeperState()
    steps(s, KEEPER_PUSH_ANNOUNCE_F)
    while (phaseOf(s) === 'push') steps(s, 1, IN_LEFT_CORNER)
    expect(s.knocks).toBe(1)
    let up = 0
    for (let i = 0; i < KEEPER_SEARCH_F; i += 1) {
      steps(s, 1, IN_LEFT_CORNER)
      if (keeperShardsUp(s)) up += 1
    }
    expect(up).toBe(0)
    expect(s.strikeFrame).toBe(-1)
    expect(s.knocks).toBe(1)
  })

  it('raises the claw for 75 frames and stands the shards for 8, 16 px high on the corner floor, after the first push', () => {
    const s = createKeeperState()
    // First push: miss (Pip away). Back off, come again: the second push has shards.
    steps(s, KEEPER_PUSH_ANNOUNCE_F)
    while (phaseOf(s) === 'push') steps(s, 1)
    steps(s, KEEPER_SEARCH_F + 80)
    expect(s.phase).toBe('push-announce')
    steps(s, KEEPER_PUSH_ANNOUNCE_F)
    expect(s.pushes).toBe(2)
    while (phaseOf(s) === 'push') steps(s, 1, IN_LEFT_CORNER)
    expect(s.phase).toBe('search')
    expect(s.strikeFrame).toBe(0)
    expect(keeperStrikeAnnounce(s)).toBe(true)
    expect(keeperShardsUp(s)).toBe(false)
    steps(s, KEEPER_SHARD_ANNOUNCE_F - 1, IN_LEFT_CORNER)
    expect(s.strikeFrame).toBe(KEEPER_SHARD_ANNOUNCE_F - 1)
    expect(keeperStrikeAnnounce(s)).toBe(true)
    expect(keeperShardsUp(s)).toBe(false)
    steps(s, 1, IN_LEFT_CORNER)
    expect(s.strikeFrame).toBe(KEEPER_SHARD_ANNOUNCE_F)
    expect(keeperShardsUp(s)).toBe(true)
    expect(keeperStrikeAnnounce(s)).toBe(false)
    let up = 0
    while (keeperShardsUp(s)) {
      up += 1
      steps(s, 1, IN_LEFT_CORNER)
    }
    expect(up).toBe(KEEPER_SHARD_UP_F)
    const box = keeperShardBox(s)
    expect(box).toEqual({ x: KEEPER_ROOM_LEFT, y: KEEPER_FLOOR_Y - KEEPER_SHARD_H, w: KEEPER_POCKET_PX, h: 16 })
    expect(KEEPER_SHARD_H).toBe(16)
  })

  it('hurts only with the shards: standing in the corner is safe until they stand', () => {
    const s = createKeeperState()
    steps(s, KEEPER_PUSH_ANNOUNCE_F)
    while (phaseOf(s) === 'push') steps(s, 1)
    steps(s, KEEPER_SEARCH_F + 80)
    steps(s, KEEPER_PUSH_ANNOUNCE_F)
    while (phaseOf(s) === 'push') steps(s, 1, IN_LEFT_CORNER)
    // The corner's floor is the only place the shards hurt.
    const floor = { px: 24, py: KEEPER_FLOOR_Y - 14, pw: 12, ph: 14 }
    expect(keeperHitsPlayer(s, 24, 178, 12, 14)).toBe(false)
    steps(s, KEEPER_SHARD_ANNOUNCE_F, IN_LEFT_CORNER)
    expect(keeperShardsUp(s)).toBe(true)
    expect(keeperHitsPlayer(s, 24, 178, 12, 14)).toBe(true)
    expect(keeperHitsPlayer(s, 60, 178, 12, 14)).toBe(true)
    expect(keeperHitsPlayer(s, 100, 178, 12, 14)).toBe(false)
    // Above the shards (a jump) is clear.
    expect(keeperHitsPlayer(s, 24, 178 - 17, 12, 14)).toBe(false)
    expect(floor.py).toBe(178)
  })
})

describe('the dome and the wrong landings', () => {
  it('has its dome on his low back, 53 px above the floor, ±18 px', () => {
    const s = createKeeperState()
    expect(keeperDomeCenterX(s)).toBe(s.bodyX + KEEPER_BODY_W - 14)
    expect(KEEPER_DOME_Y).toBe(KEEPER_FLOOR_Y - 53)
    expect(KEEPER_DOME_HALF_W).toBe(18)
    expect(keeperDomeLit(s)).toBe(true)
  })

  it('takes a hit on the lit dome: dark now, he turns round, the wall melts, and two hits end round 1', () => {
    const s = createKeeperState()
    steps(s, KEEPER_PUSH_ANNOUNCE_F)
    expect(domeLanding(s)).toBe(true)
    expect(s.hitsLanded).toBe(1)
    expect(s.hp).toBe(1)
    expect(s.phase).toBe('turn')
    expect(s.dir).toBe(1)
    expect(s.wallOn).toBe(false)
    expect(keeperDomeLit(s)).toBe(false)
    // A second landing while dark is no hit.
    expect(domeLanding(s)).toBe(false)
    expect(s.hp).toBe(1)
    // The wall grows on his other side half-way through the turn, and the push starts at its end.
    steps(s, KEEPER_TURN_GROW_F - 1)
    expect(s.wallOn).toBe(false)
    steps(s, 1)
    expect(s.wallOn).toBe(true)
    expect(s.wallX).toBe(keeperWallBeside(s.bodyX, 1))
    expect(s.wallX).toBe(s.bodyX + KEEPER_BODY_W)
    expect(s.wallGrew).toBe(1)
    expect(s.startBodyX).toBe(s.bodyX)
    expect(s.startWallX).toBe(s.wallX)
    steps(s, KEEPER_TURN_F - KEEPER_TURN_GROW_F)
    expect(s.phase).toBe('push')
    expect(s.pushes).toBe(2)
    expect(keeperDomeLit(s)).toBe(true)
    expect(domeLanding(s)).toBe(true)
    expect(s.hp).toBe(0)
    expect(s.phase).toBe('done')
    expect(s.wallOn).toBe(false)
    expect(s.hitsLanded).toBe(2)
  })

  it('pushes a wrong landing off without hurting: clonk on the head, arms or armour, clang on the dark dome', () => {
    const s = createKeeperState()
    // The head, arms or armour: the front of his top, 88 px above the floor.
    const front = s.bodyX + 10
    expect(keeperBodyLanding(s, front - 6, KEEPER_BODY_TOP_Y - 3, 12, 14, true, KEEPER_BODY_TOP_Y - 4)).toBe(true)
    const bump = keeperBump(s, front - 6, KEEPER_BODY_TOP_Y - 3, 12, 14, true, KEEPER_BODY_TOP_Y - 4)
    expect(bump).not.toBeNull()
    expect(bump?.vy).toBeLessThan(0)
    // Coming from the left is thrown left, from the right thrown right.
    expect(bump?.vx).toBeLessThan(0)
    expect(s.clonks).toBe(1)
    expect(s.hp).toBe(2)
    // A landing in the dome's band is not the body's top.
    const domeX = keeperDomeCenterX(s)
    expect(keeperBodyLanding(s, domeX - 6, KEEPER_BODY_TOP_Y - 3, 12, 14, true, KEEPER_BODY_TOP_Y - 4)).toBe(false)
    // Once the dome is dark, the same dome landing is a clang.
    s.bumpCooldown = 0
    expect(domeLanding(s)).toBe(true)
    const dark = keeperBump(s, keeperDomeCenterX(s) - 6, KEEPER_DOME_Y - 2, 12, 14, true, KEEPER_DOME_Y - 3)
    expect(dark).not.toBeNull()
    expect(s.clangs).toBe(1)
    expect(s.hp).toBe(1)
    expect(s.lastBump).toBe('lamp-dark')
  })

  it('never takes a hit while rising or from the side', () => {
    const s = createKeeperState()
    const domeX = keeperDomeCenterX(s)
    expect(keeperDomeLanding(s, domeX - 6, KEEPER_DOME_Y - 2, 12, 14, false, KEEPER_DOME_Y - 3)).toBe(false)
    expect(keeperStrike(s, domeX - 6, KEEPER_DOME_Y - 2, 12, 14, false, KEEPER_DOME_Y - 3)).toBe(false)
    // A landing just outside the band misses.
    expect(domeLanding(s, KEEPER_DOME_HALF_W + 1)).toBe(false)
    expect(s.hp).toBe(2)
  })
})

describe('a death restarts the current sweep', () => {
  it('with no hit yet: round 1 from the start again, first push shardless again', () => {
    const s = createKeeperState()
    steps(s, KEEPER_PUSH_ANNOUNCE_F + 100)
    respawnKeeper(s)
    expect(s.phase).toBe('push-announce')
    expect(s.dir).toBe(-1)
    expect(s.bodyX).toBe(KEEPER_ROOM_RIGHT - KEEPER_BODY_W)
    expect(s.wallX).toBe(s.bodyX - KEEPER_WALL_W)
    expect(s.wallOn).toBe(true)
    expect(s.hp).toBe(2)
    expect(s.pushes).toBe(0)
  })

  it('after the first hit: the sweep he turned to, his one hit still landed', () => {
    const s = createKeeperState()
    expect(domeLanding(s)).toBe(true)
    steps(s, KEEPER_TURN_F + 20)
    expect(s.dir).toBe(1)
    const startBody = s.startBodyX
    const startWall = s.startWallX
    respawnKeeper(s)
    expect(s.phase).toBe('push-announce')
    expect(s.dir).toBe(1)
    expect(s.bodyX).toBe(startBody)
    expect(s.wallX).toBe(startWall)
    expect(s.wallOn).toBe(true)
    expect(s.hp).toBe(1)
    expect(s.hitsLanded).toBe(1)
    expect(s.pushes).toBeGreaterThanOrEqual(2)
  })
})
