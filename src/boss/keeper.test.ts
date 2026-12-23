import { describe, expect, it } from 'vitest'
import {
  createKeeperState,
  keeperBodyLanding,
  keeperBump,
  keeperDomeCenterX,
  keeperDomeLanding,
  keeperDomeLit,
  keeperHitsPlayer,
  keeperPipInCage,
  keeperStuckDomeCenterX,
  keeperCageLeftX,
  keeperCageRightX,
  startKeeperRound2,
  keeperCageHeight,
  keeperShardBox,
  keeperShardsUp,
  keeperStrike,
  keeperStrikeThrow,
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
  KEEPER_INTERLUDE_END,
  KEEPER_RING_WAIT_F,
  KEEPER_RING_FOLLOW_F,
  KEEPER_RING_STAY_F,
  KEEPER_CAGE_RISE_F,
  KEEPER_HAMMER_UP_F,
  KEEPER_HAMMER_DOWN_F,
  KEEPER_STUCK_F,
  KEEPER_SCRATCH_F,
  KEEPER_BURST_F,
  KEEPER_RING_GHOST_FAR,
  KEEPER_RING_GRACE_F,
  KEEPER_BECKON_AFTER_F,
  KEEPER_BECKON_PERIOD_F,
  KEEPER_BECKON_SHOW_F,
  KEEPER_BECKON_HINT_F,
  KEEPER_SCRATCH_HOLD_F,
  KEEPER_SCRATCH_SINK_F,
  keeperBeckoning,
  keeperGhostHint,
  keeperBeckonFrame,
  KEEPER_HAMMER_DOWN_Y,
  KEEPER_MUSHROOM_X,
  KEEPER_HITS_PER_ROUND as HITS,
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
function steps(state: KeeperState, n: number, pip = FAR, echoes: readonly { x: number; y: number; w: number }[] = []): void {
  for (let i = 0; i < n; i += 1) stepKeeper(state, pip.px, pip.py, pip.pw, pip.ph, echoes)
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

  it('takes a hit on the lit dome: dark now, he turns round, the wall melts, and two hits end round 1 into the interlude', () => {
    const s = createKeeperState()
    steps(s, KEEPER_PUSH_ANNOUNCE_F + 60)
    expect(s.phase).toBe('push')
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
    // The hit throws Pip over his head towards the side he turns to.
    expect(keeperStrikeThrow(s)).toEqual({ vx: 2.25, vy: -2.5 })
    // Pip behind him: he waits, looks over his shoulder, and the wall does not grow.
    steps(s, KEEPER_TURN_F + 10, { px: s.bodyX - 20, py: 178, pw: 12, ph: 14 })
    expect(s.wallOn).toBe(false)
    expect(s.lookingBack).toBe(true)
    expect(s.phase).toBe('turn')
    expect(keeperDomeLit(s)).toBe(false)
    // Pip in front of where the wall will stand: the wall grows there and the push begins.
    const wx = keeperWallBeside(s.bodyX, 1)
    steps(s, 1, { px: wx + KEEPER_WALL_W, py: 178, pw: 12, ph: 14 })
    expect(s.wallOn).toBe(true)
    expect(s.wallX).toBe(wx)
    expect(s.wallGrew).toBe(1)
    expect(s.lookingBack).toBe(false)
    expect(s.startBodyX).toBe(s.bodyX)
    expect(s.startWallX).toBe(s.wallX)
    expect(s.phase).toBe('push')
    expect(s.pushes).toBe(2)
    expect(keeperDomeLit(s)).toBe(true)
    expect(domeLanding(s)).toBe(true)
    expect(s.hp).toBe(0)
    expect(s.phase).toBe('interlude')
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

describe('a death restarts the round he died in, never the fight, and an earned hit stays', () => {
  it('round 1 with no hit yet: from the start again, first push shardless again', () => {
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

  it('round 1 after the first hit: a new push from his start at the right end, facing left, the earned hit kept', () => {
    const s = createKeeperState()
    steps(s, KEEPER_PUSH_ANNOUNCE_F + 60)
    expect(domeLanding(s)).toBe(true)
    const inFront = { px: keeperWallBeside(s.bodyX, 1) + KEEPER_WALL_W, py: 178, pw: 12, ph: 14 }
    steps(s, 21, inFront)
    steps(s, KEEPER_TURN_F - 21)
    expect(s.phase).toBe('push')
    expect(s.dir).toBe(1)
    respawnKeeper(s)
    expect(s.phase).toBe('push-announce')
    expect(s.dir).toBe(-1)
    expect(s.bodyX).toBe(KEEPER_ROOM_RIGHT - KEEPER_BODY_W)
    expect(s.wallX).toBe(s.bodyX - KEEPER_WALL_W)
    expect(s.startBodyX).toBe(s.bodyX)
    expect(s.startWallX).toBe(s.wallX)
    expect(s.wallOn).toBe(true)
    expect(s.hp).toBe(1)
    expect(s.hitsLanded).toBe(1)
    expect(s.pushes).toBeGreaterThanOrEqual(2)
  })

  it('round 2: from its start again with both hits to land, round 1 not replayed', () => {
    const s = createKeeperState()
    startKeeperRound2(s)
    expect(s.round).toBe(2)
    expect(s.hp).toBe(2)
    steps(s, 50, { px: 186, py: 178, pw: 12, ph: 14 }, [{ x: 176, y: 129, w: 32 }])
    expect(s.phase).not.toBe('cage-wait')
    respawnKeeper(s)
    expect(s.round).toBe(2)
    expect(s.phase).toBe('cage-wait')
    expect(s.hp).toBe(2)
    expect(s.hitsLanded).toBe(2)
    expect(s.ringOn).toBe(false)
    expect(s.cageOn).toBe(false)
  })
})

const GHOST_192 = [{ x: 176, y: 129, w: 32 }]
const PIP_MID = { px: 260, py: 178, pw: 12, ph: 14 }

describe('between the rounds: he cages a glowing mushroom and flattens it', () => {
  it('plays ring, cage and hammer on the mushroom, hurts nothing, and then round 2 begins', () => {
    const s = createKeeperState()
    steps(s, KEEPER_PUSH_ANNOUNCE_F + 60)
    expect(domeLanding(s)).toBe(true)
    const inFront = { px: keeperWallBeside(s.bodyX, 1) + KEEPER_WALL_W, py: 178, pw: 12, ph: 14 }
    steps(s, 21, inFront)
    steps(s, KEEPER_TURN_F - 21)
    expect(s.phase).toBe('push')
    expect(domeLanding(s)).toBe(true)
    expect(s.phase).toBe('interlude')
    expect(s.hitsLanded).toBe(2)
    // Nothing hurts in the interlude, even standing in the cage, and the dome is dark.
    const inside = { px: KEEPER_MUSHROOM_X - 6, py: 178, pw: 12, ph: 14 }
    expect(keeperDomeLit(s)).toBe(false)
    expect(keeperHitsPlayer(s, inside.px, inside.py, inside.pw, inside.ph)).toBe(false)
    let sawRing = false
    let sawRise = false
    let sawUp = false
    let sawFlat = false
    for (let i = 0; i < KEEPER_INTERLUDE_END; i += 1) {
      stepKeeper(s, inside.px, inside.py, inside.pw, inside.ph)
      if (s.phase !== 'interlude') break
      expect(keeperHitsPlayer(s, inside.px, inside.py, inside.pw, inside.ph)).toBe(false)
      if (s.ringOn) sawRing = true
      if (s.cageOn && s.cageH > 0 && s.cageH < 128) sawRise = true
      if (s.hammerY < KEEPER_HAMMER_DOWN_Y) sawUp = true
      if (s.mushroomFlat) sawFlat = true
      expect(s.ringX).toBe(KEEPER_MUSHROOM_X)
    }
    expect(sawRing).toBe(true)
    expect(sawRise).toBe(true)
    expect(sawUp).toBe(true)
    expect(sawFlat).toBe(true)
    expect(s.phase).toBe('cage-wait')
    expect(s.round).toBe(2)
    expect(s.hp).toBe(HITS)
    expect(s.hitsLanded).toBe(2)
    expect(s.mushroomFlat).toBe(true)
  })
})

describe('round 2: the cage', () => {
  it('the ring appears 40 f after the ghost, follows 40, stays 46, the walls rise in 12, the hammer up 92 and down 8', () => {
    const s = createKeeperState()
    startKeeperRound2(s)
    expect(s.phase).toBe('cage-wait')
    // The ghost is left at middle 192; Pip stands away at middle 266, so the ring locks on him.
    const pip = PIP_MID
    let ringAt = -1
    let lockedAt = -1
    let riseAt = -1
    let upAt = -1
    let downAt = -1
    let impactAt = -1
    for (let age = 0; age < 300; age += 1) {
      stepKeeper(s, pip.px, pip.py, pip.pw, pip.ph, GHOST_192)
      if (ringAt < 0 && s.ringOn) ringAt = age
      if (lockedAt < 0 && s.phase === 'ring-stay') lockedAt = age
      if (riseAt < 0 && s.phase === 'cage-rise') riseAt = age
      if (upAt < 0 && s.phase === 'hammer-up') upAt = age
      if (downAt < 0 && s.phase === 'hammer-down') downAt = age
      if (impactAt < 0 && s.phase === 'burst') impactAt = age
      if (s.phase === 'burst') break
    }
    // The step that adopts the ghost is age 0: the ring shows at age 40 (WAIT 40), locks at 80
    // (40 + FOLLOW 40), rises at 126 (80 + STAY 46), is up at 138 (126 + 12), the hammer is up at
    // 230 (138 + 92), falls 8 f, and the blow is at 238.
    expect(ringAt).toBe(KEEPER_RING_WAIT_F)
    expect(lockedAt).toBe(KEEPER_RING_WAIT_F + KEEPER_RING_FOLLOW_F)
    expect(riseAt).toBe(KEEPER_RING_WAIT_F + KEEPER_RING_FOLLOW_F + KEEPER_RING_STAY_F)
    expect(upAt).toBe(riseAt + KEEPER_CAGE_RISE_F)
    expect(downAt).toBe(upAt + KEEPER_HAMMER_UP_F)
    expect(impactAt).toBe(downAt + KEEPER_HAMMER_DOWN_F)
    expect(impactAt).toBe(238)
    // The walls are 48 px apart, 16 wide, floor to ceiling when up.
    expect(keeperCageRightX(s.ringX) - (keeperCageLeftX(s.ringX) + KEEPER_WALL_W)).toBe(48)
    expect(keeperCageRightX(s.ringX) + KEEPER_WALL_W - keeperCageLeftX(s.ringX)).toBe(80)
    expect(s.cageCaught).toBe(true)
    expect(keeperPipInCage(s, pip.px, pip.py, pip.pw, pip.ph)).toBe(true)
    // Pip in the cage when the hammer lands: the hammer hits him, the cage bursts, the dome stays dark.
    expect(s.phase).toBe('burst')
    expect(keeperHitsPlayer(s, pip.px, pip.py, pip.pw, pip.ph)).toBe(true)
    expect(keeperDomeLit(s)).toBe(false)
    expect(s.cageOn).toBe(false)
    // One frame later it no longer hurts.
    stepKeeper(s, pip.px, pip.py, pip.pw, pip.ph, GHOST_192)
    expect(keeperHitsPlayer(s, pip.px, pip.py, pip.pw, pip.ph)).toBe(false)
    // The burst lasts 24 f, then the round starts again from waiting for a ghost.
    steps(s, KEEPER_BURST_F - 1, pip, [])
    expect(s.phase).toBe('cage-wait')
    expect(s.round).toBe(2)
    expect(s.hp).toBe(HITS)
  })

  it('the walls rise from the floor to the ceiling in 12 frames, their height exactly the box', () => {
    expect(keeperCageHeight(0)).toBe(0)
    expect(keeperCageHeight(KEEPER_CAGE_RISE_F)).toBe(128)
    let prev = 0
    for (let i = 1; i <= KEEPER_CAGE_RISE_F; i += 1) {
      const h = keeperCageHeight(i)
      expect(h).toBeGreaterThan(prev)
      prev = h
    }
  })

  it('a cage closed on nothing: he scratches his head 60 f and tries again, no hit and no opening', () => {
    const s = createKeeperState()
    startKeeperRound2(s)
    // Pip stands at the left rock, well away from the ring locked on him? He walks out of the ring
    // before the walls rise: the ring locks where he stood, then he stands at 100.
    const away = { px: 20, py: 178, pw: 12, ph: 14 }
    for (let i = 0; i < 400 && s.phase !== 'scratch'; i += 1) stepKeeper(s, away.px, away.py, away.pw, away.ph, GHOST_192)
    expect(s.phase).toBe('scratch')
    expect(s.cageCaught).toBe(false)
    expect(s.stucks).toBe(0)
    expect(keeperDomeLit(s)).toBe(false)
    expect(s.phase).not.toBe('stuck')
    steps(s, KEEPER_SCRATCH_F, away, GHOST_192)
    expect(s.phase).toBe('cage-wait')
    expect(s.round).toBe(2)
    expect(s.hp).toBe(HITS)
  })

  it('waiting for a ghost: after 1.5 s without one he looks at Pip and beckons, calmly, repeating, and stops when a ghost is out', () => {
    const s = createKeeperState()
    startKeeperRound2(s)
    const away = { px: 20, py: 178, pw: 12, ph: 14 }
    steps(s, KEEPER_BECKON_AFTER_F - 1, away, [])
    expect(keeperBeckoning(s)).toBe(false)
    expect(keeperGhostHint(s)).toBe(false)
    steps(s, 1, away, [])
    expect(s.waitFrame).toBe(KEEPER_BECKON_AFTER_F)
    expect(keeperBeckoning(s)).toBe(true)
    expect(keeperGhostHint(s)).toBe(true)
    // The bubble is up for the first 72 frames of the cycle, the gesture for 90, then he watches.
    expect(keeperBeckonFrame(s, false)).toBe(11)
    steps(s, KEEPER_BECKON_HINT_F - 1, away, [])
    expect(keeperGhostHint(s)).toBe(true)
    steps(s, 1, away, [])
    expect(keeperGhostHint(s)).toBe(false)
    expect(keeperBeckoning(s)).toBe(true)
    steps(s, KEEPER_BECKON_SHOW_F - KEEPER_BECKON_HINT_F - 1, away, [])
    expect(keeperBeckoning(s)).toBe(true)
    steps(s, 1, away, [])
    expect(keeperBeckoning(s)).toBe(false)
    expect(keeperGhostHint(s)).toBe(false)
    // Calmly repeating: one period later the gesture is back, and the same frames alternate.
    steps(s, KEEPER_BECKON_PERIOD_F - KEEPER_BECKON_SHOW_F, away, [])
    expect(keeperBeckoning(s)).toBe(true)
    expect(keeperGhostHint(s)).toBe(true)
    const f0 = keeperBeckonFrame(s, false)
    steps(s, 24, away, [])
    expect(keeperBeckonFrame(s, false)).not.toBe(f0)
    // Reduced motion keeps one still frame.
    expect(keeperBeckonFrame(s, true)).toBe(11)
    steps(s, 24, away, [])
    expect(keeperBeckonFrame(s, true)).toBe(11)
    // A ghost out: he stops at once and the ring starts.
    stepKeeper(s, away.px, away.py, away.pw, away.ph, GHOST_192)
    expect(s.phase).toBe('ring-follow')
    expect(s.waitFrame).toBe(0)
    expect(keeperBeckoning(s)).toBe(false)
    expect(keeperGhostHint(s)).toBe(false)
    // No sound comes of it: nothing counts up while he waits.
    const t = createKeeperState()
    startKeeperRound2(t)
    const before = JSON.stringify([t.knocks, t.ringsStarted, t.cagesStarted, t.hammersStarted, t.stucks, t.bursts, t.scratches, t.roundsStarted])
    steps(t, 600, away, [])
    expect(JSON.stringify([t.knocks, t.ringsStarted, t.cagesStarted, t.hammersStarted, t.stucks, t.bursts, t.scratches, t.roundsStarted])).toBe(before)
  })

  it('a cage closed on nothing: the scratch is seen with the cage standing, then the walls sink before the cage clears', () => {
    const s = createKeeperState()
    startKeeperRound2(s)
    const away = { px: 20, py: 178, pw: 12, ph: 14 }
    for (let i = 0; i < 400 && s.phase !== 'scratch'; i += 1) stepKeeper(s, away.px, away.py, away.pw, away.ph, GHOST_192)
    expect(s.phase).toBe('scratch')
    expect(s.cageOn).toBe(true)
    expect(s.cageH).toBe(128)
    // The scratch pose for the hold: the walls are all there.
    for (let i = 0; i < KEEPER_SCRATCH_HOLD_F; i += 1) {
      stepKeeper(s, away.px, away.py, away.pw, away.ph, GHOST_192)
      expect(s.phase).toBe('scratch')
      expect(s.cageOn).toBe(true)
      expect(s.cageH).toBe(128)
    }
    // Then the walls sink: lower every frame, solid until they are gone.
    let prev = 128
    for (let i = 0; i < KEEPER_SCRATCH_SINK_F; i += 1) {
      stepKeeper(s, away.px, away.py, away.pw, away.ph, GHOST_192)
      expect(s.cageH).toBeLessThanOrEqual(prev)
      prev = s.cageH
    }
    expect(s.cageH).toBe(0)
    expect(s.cageOn).toBe(false)
    // Still scratching the rest of the 60 f, then the round waits for a ghost again.
    for (let i = 0; i < KEEPER_SCRATCH_F - KEEPER_SCRATCH_HOLD_F - KEEPER_SCRATCH_SINK_F - 1; i += 1) stepKeeper(s, away.px, away.py, away.pw, away.ph, GHOST_192)
    expect(s.phase).toBe('scratch')
    stepKeeper(s, away.px, away.py, away.pw, away.ph, GHOST_192)
    expect(s.phase).toBe('cage-wait')
    expect(s.round).toBe(2)
    expect(s.hp).toBe(HITS)
  })

  it('an empty cage after a warp out: the hammer is stuck, he hangs over it with his back up, the dome lit 240 f', () => {
    const s = createKeeperState()
    startKeeperRound2(s)
    const pip = PIP_MID
    let warpOutAt = -1
    for (let i = 0; i < 400 && s.phase !== 'stuck'; i += 1) {
      const inside = s.phase !== 'hammer-up' || s.hammerFrame < 20
      if (!inside && warpOutAt < 0) warpOutAt = i
      // After a moment of hammer-up, Pip warps out: the ghost is used up and he is away.
      if (warpOutAt >= 0) stepKeeper(s, 120, 178, 12, 14, [])
      else stepKeeper(s, pip.px, pip.py, pip.pw, pip.ph, GHOST_192)
    }
    expect(warpOutAt).toBeGreaterThan(0)
    expect(s.phase).toBe('stuck')
    expect(s.cageCaught).toBe(true)
    expect(s.hammerStuck).toBe(true)
    expect(keeperDomeLit(s)).toBe(true)
    // The stuck dome is 82 px from the ring's middle, towards the room's middle, on his back.
    const domeX = keeperStuckDomeCenterX(s)
    expect(domeX).toBe(s.ringX + (s.ringX < 192 ? 82 : -82))
    expect(keeperDomeCenterX(s)).toBe(domeX)
    expect(s.bodyX).toBeGreaterThanOrEqual(16)
    expect(s.bodyX + KEEPER_BODY_W).toBeLessThanOrEqual(KEEPER_ROOM_RIGHT)
    // A landing on it is the round's hit; the dome goes dark and he recovers.
    const px = domeX - 6
    const feet = KEEPER_DOME_Y + 1
    expect(keeperStrike(s, px, feet - 14, 12, 14, true, feet - 3)).toBe(true)
    expect(s.hp).toBe(1)
    expect(s.phase).toBe('recover')
    expect(keeperDomeLit(s)).toBe(false)
    // The opening lasts 240 f without a hit.
    const t = createKeeperState()
    startKeeperRound2(t)
    let stuck = -1
    let ended = -1
    for (let i = 0; i < 600 && ended < 0; i += 1) {
      const pipOut = (t.phase === 'hammer-up' && t.hammerFrame >= 20) || t.phase === 'hammer-down'
      stepKeeper(t, pipOut ? 120 : pip.px, pipOut ? 178 : pip.py, 12, 14, pipOut ? [] : GHOST_192)
      if (stuck < 0 && t.phase === 'stuck') stuck = i
      if (stuck >= 0 && t.phase !== 'stuck') ended = i
    }
    expect(stuck).toBeGreaterThan(0)
    expect(ended - stuck).toBe(KEEPER_STUCK_F)
    expect(t.phase).toBe('cage-wait')
  })

  it('ghost and Pip too close: the ring fades and he waits; apart again, a ghost too old for the full clock waits for a new one', () => {
    const s = createKeeperState()
    startKeeperRound2(s)
    // Pip stands at the ghost's own middle: the ring follows him but cannot lock (ghost too close).
    const near = { px: 186, py: 178, pw: 12, ph: 14 }
    for (let i = 0; i < KEEPER_RING_WAIT_F + KEEPER_RING_FOLLOW_F + 5; i += 1) stepKeeper(s, near.px, near.py, near.pw, near.ph, GHOST_192)
    expect(s.phase).toBe('ring-follow')
    expect(s.ringOn).toBe(true)
    for (let i = 0; i < KEEPER_RING_GRACE_F + 2 && s.phase === 'ring-follow'; i += 1) stepKeeper(s, near.px, near.py, near.pw, near.ph, GHOST_192)
    expect(s.phase).toBe('ring-fade')
    expect(s.ringFade).toBe(true)
    // Still near: he waits, no walls.
    for (let i = 0; i < 30; i += 1) stepKeeper(s, near.px, near.py, near.pw, near.ph, GHOST_192)
    expect(s.phase).toBe('ring-fade')
    expect(s.cageOn).toBe(false)
    // Apart: the ghost is past 40 f old, so it would not outlive the normal clock (hammer at 238,
    // ghost gone at 240). The ring does not start; he waits for a new ghost, as he does without one.
    expect(s.ghostAge).toBeGreaterThan(KEEPER_RING_WAIT_F)
    stepKeeper(s, 260, 178, 12, 14, GHOST_192)
    expect(s.phase).toBe('cage-wait')
    expect(s.ringFade).toBe(false)
    expect(s.ringOn).toBe(false)
    // The old ghost lingers: still waiting, no ring, no cage, no hammer.
    for (let i = 0; i < 30; i += 1) {
      stepKeeper(s, 260, 178, 12, 14, GHOST_192)
      expect(s.phase).toBe('cage-wait')
      expect(s.ringOn).toBe(false)
      expect(s.cageOn).toBe(false)
    }
    // The old ghost gone: still waiting.
    stepKeeper(s, 260, 178, 12, 14, [])
    expect(s.phase).toBe('cage-wait')
    // A new ghost: the ring starts at once and follows.
    stepKeeper(s, 260, 178, 12, 14, GHOST_192)
    expect(s.phase).toBe('ring-follow')
    expect(s.ghostAge).toBe(0)
  })

  it('a long-life ghost past 40 f still runs the ring when it has 200 f or more left, at its real age', () => {
    const s = createKeeperState()
    startKeeperRound2(s)
    const near = { px: 186, py: 178, pw: 12, ph: 14 }
    // A 360 f Echo: the fade comes at ghostAge 110 with 250 f still left (>= the normal 200).
    const long = [{ x: 176, y: 129, w: 32, life: 250 }]
    for (let i = 0; i < KEEPER_RING_WAIT_F + KEEPER_RING_FOLLOW_F + KEEPER_RING_GRACE_F + 40; i += 1) {
      stepKeeper(s, near.px, near.py, near.pw, near.ph, long)
    }
    expect(s.phase).toBe('ring-fade')
    expect(s.ghostAge).toBeGreaterThan(KEEPER_RING_WAIT_F)
    // Apart again: the ring starts with the ghost's real age kept, not reset to 40, and the blow
    // lands while the ghost is still alive.
    stepKeeper(s, 260, 178, 12, 14, long)
    expect(s.phase).toBe('ring-follow')
    expect(s.ringFade).toBe(false)
    expect(s.ghostAge).toBeGreaterThan(KEEPER_RING_WAIT_F + KEEPER_RING_FOLLOW_F)
    let life = 250
    let blowAt = -1
    for (let i = 0; i < 400 && phaseOf(s) !== 'burst'; i += 1) {
      life -= 1
      stepKeeper(s, 260, 178, 12, 14, [{ x: 176, y: 129, w: 32, life }])
      if (phaseOf(s) === 'burst' && blowAt < 0) blowAt = life
    }
    expect(s.phase).toBe('burst')
    expect(blowAt).toBeGreaterThan(0)
  })

  it('a ghost already too old when the ring would appear waits for a new ghost', () => {
    const s = createKeeperState()
    startKeeperRound2(s)
    const away = { px: 260, py: 178, pw: 12, ph: 14 }
    // Adopted at ghostAge 0 with only 150 f left: at ghostAge 40 it cannot outlive the normal clock.
    for (let i = 0; i < KEEPER_RING_WAIT_F + 3; i += 1) stepKeeper(s, away.px, away.py, away.pw, away.ph, [{ x: 176, y: 129, w: 32, life: 150 - i }])
    expect(s.phase).toBe('cage-wait')
    expect(s.ringOn).toBe(false)
    expect(s.cageOn).toBe(false)
  })

  it('a warp before the walls are up: the ring starts again and needs a new ghost', () => {
    for (const phaseAt of ['ring-follow', 'ring-stay', 'cage-rise'] as const) {
      const s = createKeeperState()
      startKeeperRound2(s)
      let reached = false
      for (let i = 0; i < 300 && !reached; i += 1) {
        stepKeeper(s, 260, 178, 12, 14, GHOST_192)
        if (s.phase === phaseAt && (phaseAt !== 'ring-follow' || s.ringOn) && (phaseAt !== 'cage-rise' || s.cageRise >= 6)) reached = true
      }
      expect(reached, phaseAt).toBe(true)
      // The warp uses the ghost up.
      stepKeeper(s, 260, 178, 12, 14, [])
      expect(s.phase, phaseAt).toBe('cage-wait')
      expect(s.ringOn, phaseAt).toBe(false)
      expect(s.cageOn, phaseAt).toBe(false)
    }
  })

  it('the ring only locks with the ghost clear of the cage walls', () => {
    expect(KEEPER_RING_GHOST_FAR).toBe(24 + 16 + 16)
    const s = createKeeperState()
    startKeeperRound2(s)
    // Pip stands so that the ring locks 56 px from the ghost: its platform ends where the wall begins.
    const pip = { px: 192 + 56 - 6, py: 178, pw: 12, ph: 14 }
    for (let i = 0; i < 200 && s.phase !== 'ring-stay'; i += 1) stepKeeper(s, pip.px, pip.py, pip.pw, pip.ph, GHOST_192)
    expect(s.phase).toBe('ring-stay')
    expect(Math.abs(s.ringX - s.ghostX)).toBeGreaterThanOrEqual(KEEPER_RING_GHOST_FAR)
  })
})
