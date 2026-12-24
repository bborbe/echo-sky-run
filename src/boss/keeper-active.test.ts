import { describe, expect, it } from 'vitest'
import { WARP_HOLD_F } from '../echo/echo.ts'
import {
  createKeeperState,
  keeperCageHoldHint,
  keeperCagePicture,
  keeperCageThrow,
  keeperFreeBlow,
  keeperGhostHint,
  keeperHitsPlayer,
  keeperImpatient,
  keeperPipCaged,
  keeperStrike,
  respawnKeeper,
  startKeeperRound2,
  stepKeeper,
  KEEPER_BURST_F,
  KEEPER_CAGE_RISE_F,
  KEEPER_FLOOR_Y,
  KEEPER_FOLLOW_GHOST_F,
  KEEPER_FOLLOW_LOCK_F,
  KEEPER_GHOST_END_GAP_F,
  KEEPER_GHOST_MIN_AGE_F,
  KEEPER_GHOST_MIN_LIFE_F,
  KEEPER_HAMMER_DOWN_F,
  KEEPER_HAMMER_UP_F,
  KEEPER_HITS_PER_ROUND,
  KEEPER_LESSON_STAY_F,
  KEEPER_RECOVER_F,
  KEEPER_RING_FOLLOW_F,
  KEEPER_RING_GHOST_FAR,
  KEEPER_RING_STAY_F,
  KEEPER_SCRATCH_F,
  KEEPER_STUCK_F,
  KEEPER_STUCK_DOME_DX,
  type KeeperState,
} from './keeper.ts'

// Round 2, active: he never waits. The ring is out and follows Pip from the first frame of the round
// and after every stuck, scratch, burst and recover; it locks on a ghost that can serve, or with no
// ghost after 100 f of following; the first cage that locks without a ghost closes fast and its first
// blow costs nothing; the hints follow where he looks.

const PIP_MID = { px: 260, py: 178, pw: 12, ph: 14 }
const GHOST_192 = [{ x: 176, y: 129, w: 32 }]

function phaseOf(s: KeeperState): KeeperState['phase'] {
  return s.phase
}

describe('rule 1: no waiting phase', () => {
  it('round 2 starts with the ring out and following, no cage-wait, ghost or not', () => {
    const s = createKeeperState()
    startKeeperRound2(s)
    expect(s.phase).toBe('ring-follow')
    expect(s.ringOn).toBe(true)
    stepKeeper(s, PIP_MID.px, PIP_MID.py, PIP_MID.pw, PIP_MID.ph, [])
    expect(s.phase).toBe('ring-follow')
    expect(s.ringOn).toBe(true)
    expect(s.ringX).toBe(266)
    // It follows Pip: he moves and the ring moves with him.
    stepKeeper(s, 120, 178, 12, 14, [])
    expect(s.ringX).toBe(126)
  })

  it('after stuck, scratch, burst and recover the ring is out and follows again', () => {
    for (const how of ['stuck', 'scratch', 'burst', 'recover'] as const) {
      const s = createKeeperState()
      startKeeperRound2(s)
      let reached = false
      let out = false
      for (let i = 0; i < 700 && !reached; i += 1) {
        if (how === 'stuck') {
          // A ghost far from the ring; Pip inside until the walls are up, then out of it.
          if (s.phase === 'hammer-up' && s.hammerFrame >= 10) out = true
          stepKeeper(s, out ? 20 : 260, 178, 12, 14, out ? [] : GHOST_192)
        } else if (how === 'scratch') {
          // The ring locks around Pip, then he walks out before the walls rise.
          const out = s.phase === 'ring-stay' || s.phase === 'cage-rise' || s.phase === 'hammer-up' || s.phase === 'hammer-down'
          stepKeeper(s, out ? 100 : 260, 178, 12, 14, GHOST_192)
        } else if (how === 'burst') {
          stepKeeper(s, 260, 178, 12, 14, GHOST_192)
        } else {
          // Recover follows a hit on the stuck dome: Pip warps out before the blow.
          if (s.phase === 'hammer-up' && s.hammerFrame >= 10) out = true
          const stuck = s.phase === 'stuck'
          stepKeeper(s, out ? 20 : 260, 178, 12, 14, out ? [] : GHOST_192)
          if (stuck && s.phase === 'stuck') {
            const domeX = s.ringX + (s.ringX < 192 ? KEEPER_STUCK_DOME_DX : -KEEPER_STUCK_DOME_DX)
            const feet = KEEPER_FLOOR_Y - 53 + 1
            keeperStrike(s, domeX - 6, feet - 14, 12, 14, true, feet - 3)
          }
        }
        if (s.phase === how) reached = true
      }
      expect(reached, how).toBe(true)
      // Wait out the phase, ghost or not: the next phase is the ring following Pip.
      const frames =
        how === 'stuck' ? KEEPER_STUCK_F : how === 'scratch' ? KEEPER_SCRATCH_F : how === 'burst' ? KEEPER_BURST_F : KEEPER_RECOVER_F
      for (let i = 0; i < frames + 3 && s.phase === how; i += 1) stepKeeper(s, 100, 178, 12, 14, [])
      expect(s.phase, how).toBe('ring-follow')
      expect(s.ringOn, how).toBe(true)
      expect(s.ringX, how).toBe(106)
    }
  })
})

describe('rule 2: when the ring locks', () => {
  it('a fresh ghost left while the ring follows: lock at ghost age 80, walls up 138, hammer 238 — today’s clock', () => {
    const s = createKeeperState()
    startKeeperRound2(s)
    let placedAt = -1
    let lockedAt = -1
    let riseAt = -1
    let upAt = -1
    let impactAt = -1
    for (let f = 0; f < 300; f += 1) {
      if (f === 10) placedAt = f
      const echoes = f >= 10 ? GHOST_192 : []
      stepKeeper(s, PIP_MID.px, PIP_MID.py, PIP_MID.pw, PIP_MID.ph, echoes)
      if (lockedAt < 0 && s.phase === 'ring-stay') lockedAt = f
      if (riseAt < 0 && s.phase === 'cage-rise') riseAt = f
      if (upAt < 0 && s.phase === 'hammer-up') upAt = f
      if (impactAt < 0 && s.phase === 'burst') impactAt = f
      if (s.phase === 'burst') break
    }
    expect(placedAt).toBe(10)
    expect(lockedAt).toBe(placedAt + 80)
    expect(lockedAt - placedAt).toBe(KEEPER_GHOST_MIN_AGE_F)
    expect(riseAt).toBe(lockedAt + KEEPER_RING_STAY_F)
    expect(upAt).toBe(riseAt + KEEPER_CAGE_RISE_F)
    expect(impactAt).toBe(upAt + KEEPER_HAMMER_UP_F + KEEPER_HAMMER_DOWN_F)
    expect(impactAt - placedAt).toBe(238)
    expect(KEEPER_GHOST_MIN_LIFE_F).toBe(107)
    expect(s.stayFrames).toBe(KEEPER_RING_STAY_F)
    expect(s.lessonCages).toBe(0)
  })

  it('with no ghost out the ring locks after 100 f of following, and never sooner than 40 f after a ghost ended', () => {
    const s = createKeeperState()
    startKeeperRound2(s)
    let lockedAt = -1
    for (let f = 0; f < 130 && lockedAt < 0; f += 1) {
      stepKeeper(s, PIP_MID.px, PIP_MID.py, PIP_MID.pw, PIP_MID.ph, [])
      if (s.phase === 'ring-stay') lockedAt = f
    }
    expect(KEEPER_FOLLOW_LOCK_F).toBe(100)
    // The 100th frame of following is the one it locks on (steps 0..99 followed).
    expect(lockedAt).toBe(99)
    // A ghost too near that ends 90 f into the follow: the lock waits to 40 f after it ended, not 100.
    const t = createKeeperState()
    startKeeperRound2(t)
    const near = { px: 186, py: 178, pw: 12, ph: 14 }
    let endAt = -1
    let second = -1
    for (let f = 0; f < 200 && second < 0; f += 1) {
      stepKeeper(t, near.px, near.py, near.pw, near.ph, f < 90 ? GHOST_192 : [])
      if (f === 90) endAt = 90
      if (t.phase === 'ring-stay') second = f
    }
    expect(KEEPER_GHOST_END_GAP_F).toBe(40)
    expect(endAt).toBe(90)
    expect(second - endAt).toBe(40)
  })

  it('a ghost that cannot serve: he is impatient and never locks on it; after 140 f of following the ring locks without it; if it ends before, the lock waits 40 f', () => {
    // Too near: Pip stands on the ghost's middle.
    const s = createKeeperState()
    startKeeperRound2(s)
    const near = { px: 186, py: 178, pw: 12, ph: 14 }
    for (let f = 0; f < 120; f += 1) {
      stepKeeper(s, near.px, near.py, near.pw, near.ph, GHOST_192)
      expect(s.phase).toBe('ring-follow')
      expect(s.ringOn).toBe(true)
      if (f >= KEEPER_GHOST_MIN_AGE_F) expect(keeperImpatient(s), `f ${f}`).toBe(true)
    }
    expect(Math.abs(s.ringX - s.ghostX)).toBeLessThan(KEEPER_RING_GHOST_FAR)
    // It stays: on the 140th frame of following the ring locks without it.
    let lockedAt = -1
    for (let f = 120; f < 400 && lockedAt < 0; f += 1) {
      stepKeeper(s, near.px, near.py, near.pw, near.ph, GHOST_192)
      if (s.phase === 'ring-stay') lockedAt = f
    }
    expect(KEEPER_FOLLOW_GHOST_F).toBe(140)
    expect(lockedAt).toBe(KEEPER_FOLLOW_GHOST_F - 1)
    expect(s.ringLockedOnGhost).toBe(false)

    // Too old: a ghost with 90 f left is never locked on, however far it is. It ends: the lock waits 40 f.
    const t = createKeeperState()
    startKeeperRound2(t)
    let life = 90
    let endAt = -1
    let lockAt = -1
    for (let f = 0; f < 400 && lockAt < 0; f += 1) {
      life -= 1
      stepKeeper(t, PIP_MID.px, PIP_MID.py, PIP_MID.pw, PIP_MID.ph, life > 0 ? [{ x: 176, y: 129, w: 32, life }] : [])
      if (life <= 0 && endAt < 0) endAt = f
      if (t.phase === 'ring-stay') lockAt = f
      if (life > 0 && f > 5) expect(keeperImpatient(t)).toBe(true)
    }
    expect(endAt).toBeGreaterThan(0)
    expect(lockAt - endAt).toBe(40)
  })
})

describe('rule 3: the lesson', () => {
  it('the first cage that locks without a ghost closes fast (14 f), every later one 46 f; a ghost cage is always 46 f', () => {
    const s = createKeeperState()
    startKeeperRound2(s)
    // First no-ghost lock: 14 f from lock to the walls' rise.
    let lockAt = -1
    let riseAt = -1
    for (let f = 0; f < 130 && riseAt < 0; f += 1) {
      stepKeeper(s, PIP_MID.px, PIP_MID.py, PIP_MID.pw, PIP_MID.ph, [])
      if (lockAt < 0 && s.phase === 'ring-stay') lockAt = f
      if (s.phase === 'cage-rise') riseAt = f
    }
    expect(KEEPER_LESSON_STAY_F).toBe(14)
    expect(riseAt - lockAt).toBe(KEEPER_LESSON_STAY_F)
    expect(s.lessonCages).toBe(1)
    // Let the lesson cage finish (the free blow) and the ring follow again: the next no-ghost lock is normal.
    let back = false
    for (let f = 0; f < 400 && !back; f += 1) {
      stepKeeper(s, PIP_MID.px, PIP_MID.py, PIP_MID.pw, PIP_MID.ph, [])
      if (s.phase === 'ring-follow' && f > 5) back = true
    }
    expect(back).toBe(true)
    let lock2 = -1
    let rise2 = -1
    for (let f = 0; f < 200 && rise2 < 0; f += 1) {
      stepKeeper(s, PIP_MID.px, PIP_MID.py, PIP_MID.pw, PIP_MID.ph, [])
      if (lock2 < 0 && s.phase === 'ring-stay') lock2 = f
      if (s.phase === 'cage-rise') rise2 = f
    }
    expect(rise2 - lock2).toBe(KEEPER_RING_STAY_F)
    // A ghost lock first: the lesson is not used, and stays for the first no-ghost lock.
    const g = createKeeperState()
    startKeeperRound2(g)
    let lockG = -1
    let riseG = -1
    for (let f = 0; f < 200 && riseG < 0; f += 1) {
      stepKeeper(g, PIP_MID.px, PIP_MID.py, PIP_MID.pw, PIP_MID.ph, GHOST_192)
      if (lockG < 0 && g.phase === 'ring-stay') lockG = f
      if (g.phase === 'cage-rise') riseG = f
    }
    expect(riseG - lockG).toBe(KEEPER_RING_STAY_F)
    expect(g.lessonCages).toBe(0)
  })
})

describe('rule 4: the first blow costs nothing, the second hurts, a death gives both again', () => {
  it('the first blow on Pip in the cage is free, the second hurts; a hit in between does not reset; a death does', () => {
    const s = createKeeperState()
    startKeeperRound2(s)
    // First no-ghost cage: the lesson catches Pip, the blow lands free.
    let blowAt = -1
    for (let f = 0; f < 300 && blowAt < 0; f += 1) {
      stepKeeper(s, PIP_MID.px, PIP_MID.py, PIP_MID.pw, PIP_MID.ph, [])
      if (s.phase === 'burst' && s.burstFrame === 0) {
        blowAt = f
        expect(keeperFreeBlow(s)).toBe(true)
        expect(keeperHitsPlayer(s, PIP_MID.px, PIP_MID.py, PIP_MID.pw, PIP_MID.ph)).toBe(true)
        expect(keeperCageThrow(s).vy).toBeLessThan(0)
        expect(keeperCageThrow(s).vx).toBeLessThan(0)
        expect(s.cageBlows).toBe(1)
      }
    }
    expect(blowAt).toBeGreaterThan(0)
    // Next blow (the second of the round) hurts.
    let second = false
    for (let f = 0; f < 600 && !second; f += 1) {
      stepKeeper(s, PIP_MID.px, PIP_MID.py, PIP_MID.pw, PIP_MID.ph, [])
      if (s.phase === 'burst' && s.burstFrame === 0) {
        second = true
        expect(keeperFreeBlow(s)).toBe(false)
        expect(keeperHitsPlayer(s, PIP_MID.px, PIP_MID.py, PIP_MID.pw, PIP_MID.ph)).toBe(true)
        expect(s.cageBlows).toBe(2)
      }
    }
    expect(second).toBe(true)
    // A death starts the round again: the lesson and the free blow are given again.
    respawnKeeper(s)
    expect(s.phase).toBe('ring-follow')
    expect(s.ringOn).toBe(true)
    expect(s.lessonCages).toBe(0)
    expect(s.cageBlows).toBe(0)
    expect(s.hp).toBe(KEEPER_HITS_PER_ROUND)
    let lockAt = -1
    let riseAt = -1
    for (let f = 0; f < 130 && riseAt < 0; f += 1) {
      stepKeeper(s, PIP_MID.px, PIP_MID.py, PIP_MID.pw, PIP_MID.ph, [])
      if (lockAt < 0 && s.phase === 'ring-stay') lockAt = f
      if (s.phase === 'cage-rise') riseAt = f
    }
    expect(riseAt - lockAt).toBe(KEEPER_LESSON_STAY_F)
    let free = false
    for (let f = 0; f < 200 && !free; f += 1) {
      stepKeeper(s, PIP_MID.px, PIP_MID.py, PIP_MID.pw, PIP_MID.ph, [])
      if (s.phase === 'burst' && s.burstFrame === 0) {
        free = keeperFreeBlow(s)
      }
    }
    expect(free).toBe(true)
  })
})

describe('rule 5: hints where he looks', () => {
  it('JUMP THEN C while the ring follows with no ghost out, never while a ghost is out', () => {
    const s = createKeeperState()
    startKeeperRound2(s)
    stepKeeper(s, PIP_MID.px, PIP_MID.py, PIP_MID.pw, PIP_MID.ph, [])
    expect(keeperGhostHint(s)).toBe(true)
    // A ghost out that cannot serve: the label goes (C cannot leave a ghost while one is out).
    stepKeeper(s, 186, 178, 12, 14, GHOST_192)
    expect(s.ghostX).toBeGreaterThanOrEqual(0)
    expect(keeperGhostHint(s)).toBe(false)
    expect(keeperCagePicture(s)).toBe(false)
    expect(keeperCageHoldHint(s)).toBe(false)
    // The ghost ends: the label is back while the ring follows.
    stepKeeper(s, PIP_MID.px, PIP_MID.py, PIP_MID.pw, PIP_MID.ph, [])
    expect(keeperGhostHint(s)).toBe(true)
  })

  it('in the cage: the picture without a ghost, HOLD C with a ghost outside it, nothing when Pip is not inside', () => {
    // The lesson cage: no ghost at all.
    const s = createKeeperState()
    startKeeperRound2(s)
    let pictureFrames = 0
    for (let f = 0; f < 300; f += 1) {
      stepKeeper(s, PIP_MID.px, PIP_MID.py, PIP_MID.pw, PIP_MID.ph, [])
      if (s.phase === 'hammer-up' || s.phase === 'hammer-down') {
        expect(keeperPipCaged(s)).toBe(true)
        expect(keeperCagePicture(s)).toBe(true)
        expect(keeperCageHoldHint(s)).toBe(false)
        pictureFrames += 1
      } else {
        expect(keeperCagePicture(s)).toBe(false)
        expect(keeperCageHoldHint(s)).toBe(false)
      }
      if (s.phase === 'burst') break
    }
    expect(pictureFrames).toBe(KEEPER_HAMMER_UP_F + KEEPER_HAMMER_DOWN_F)

    // A cage with a ghost outside: HOLD C while the walls are up and Pip is inside.
    const g = createKeeperState()
    startKeeperRound2(g)
    let holdFrames = 0
    for (let f = 0; f < 300; f += 1) {
      stepKeeper(g, PIP_MID.px, PIP_MID.py, PIP_MID.pw, PIP_MID.ph, GHOST_192)
      if (g.phase === 'hammer-up' || g.phase === 'hammer-down') {
        // To the last frame a hold can still be begun on: the ghost has to outlive it, and the hammer has to land after it.
        const hold = keeperCageHoldHint(g)
        const toBlow = KEEPER_HAMMER_UP_F + KEEPER_HAMMER_DOWN_F - g.hammerFrame - (g.phase === 'hammer-down' ? KEEPER_HAMMER_UP_F : 0)
        expect(hold).toBe(g.ghostLife > WARP_HOLD_F && toBlow > WARP_HOLD_F)
        expect(keeperCagePicture(g)).toBe(false)
        if (hold) holdFrames += 1
      }
      if (g.phase === 'burst') break
    }
    // With the normal clock the hammer lands two frames before the ghost ends.
    expect(holdFrames).toBe(KEEPER_HAMMER_UP_F + KEEPER_HAMMER_DOWN_F - WARP_HOLD_F)

    // A ghost inside the cage helps nobody: the picture, not HOLD C, and the blow on Pip is not free-stuck.
    const i = createKeeperState()
    startKeeperRound2(i)
    let inCageGhost = false
    for (let f = 0; f < 300 && i.phase !== 'burst'; f += 1) {
      // Leave a ghost right where Pip stands (inside the ring) during the hammer's rise.
      const echoes = i.phase === 'hammer-up' && i.hammerFrame > 5 ? [{ x: PIP_MID.px - 10, y: 129, w: 32 }] : []
      stepKeeper(i, PIP_MID.px, PIP_MID.py, PIP_MID.pw, PIP_MID.ph, echoes)
      if (i.phase === 'hammer-up' && echoes.length > 0) {
        inCageGhost = true
        expect(Math.abs(i.ringX - i.ghostX)).toBeLessThan(KEEPER_RING_GHOST_FAR)
        expect(keeperCageHoldHint(i)).toBe(false)
        expect(keeperCagePicture(i)).toBe(true)
      }
    }
    expect(inCageGhost).toBe(true)
    expect(i.phase).toBe('burst')
    expect(i.stucks).toBe(0)

    // Pip outside the cage (he walked out during the stay): no hint at all.
    const o = createKeeperState()
    startKeeperRound2(o)
    let sawOutside = false
    for (let f = 0; f < 300 && o.phase !== 'burst' && o.phase !== 'scratch'; f += 1) {
      stepKeeper(o, 20, 178, 12, 14, GHOST_192)
      if (o.phase === 'hammer-up' || o.phase === 'hammer-down') {
        sawOutside = true
        expect(keeperPipCaged(o)).toBe(false)
        expect(keeperCagePicture(o)).toBe(false)
        expect(keeperCageHoldHint(o)).toBe(false)
      }
    }
    expect(sawOutside).toBe(true)
  })
})

void phaseOf
void KEEPER_RING_FOLLOW_F
