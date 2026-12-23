import { describe, expect, it } from 'vitest'
import {
  clampRingX,
  createFistsState,
  FISTS_ANNOUNCE_F,
  FISTS_ATTACK_F,
  FISTS_BACK_F,
  FISTS_BODY_H,
  FISTS_BODY_Y,
  FISTS_BUMP_COOLDOWN_F,
  FISTS_BUMP_LEFT,
  FISTS_BUMP_RIGHT,
  FISTS_BUMP_VX,
  FISTS_BUMP_VY,
  FISTS_CYCLE_F,
  FISTS_FIRST_ANNOUNCE_F,
  FISTS_FIST_H,
  FISTS_FIST_LEFT_X,
  FISTS_FIST_REST_Y,
  FISTS_FIST_RIGHT_X,
  FISTS_FIST_W,
  FISTS_FLOOR_Y,
  FISTS_HARMFUL_FLOOR_F,
  FISTS_HEAD_H,
  FISTS_HEAD_X,
  FISTS_HEAD_Y,
  FISTS_HINT_AFTER_F,
  FISTS_HINT_Y,
  FISTS_HITS_TO_WIN,
  FISTS_LAMP_BOTTOM_Y,
  FISTS_LAMP_DARK_F,
  FISTS_LAMP_TOP_Y,
  FISTS_LIE_F,
  FISTS_RING_FOLLOW_F,
  FISTS_RING_STAY_F,
  FISTS_SLAM_F,
  FISTS_TORSO_H,
  FISTS_TORSO_X,
  FISTS_TORSO_Y,
  fistsBump,
  fistsDefeated,
  fistsFistBox,
  fistsHarmfulBox,
  fistsHintBox,
  fistsHintShown,
  fistsHitsPlayer,
  fistsLampBand,
  fistsLampLit,
  fistsPhase,
  fistsSlamIn,
  fistsStrike,
  observeFists,
  respawnFists,
  stepFists,
  type FistsState,
  setFistsRound,
  stepFistsRound,
  type BossEchoRef,
} from './fists.ts'

const P_W = 12
const P_H = 14
const BOX = { x: 0, y: 0, w: 0, h: 0 }

/** A player box with the given middle and feet, as the sim hands it to the hook. */
function boxAt(middle: number, feet: number): { px: number; py: number } {
  return { px: middle - P_W / 2, py: feet - P_H }
}

/** The frame count of each phase over `frames` steps, with Pip standing still at `middle`. */
function phaseRun(state: FistsState, frames: number, middle = 140): string[] {
  const out: string[] = []
  for (let i = 0; i < frames; i += 1) {
    stepFists(state, middle)
    out.push(fistsPhase(state))
  }
  return out
}

function runLengths(phases: readonly string[]): { phase: string; length: number }[] {
  const out: { phase: string; length: number }[] = []
  for (const p of phases) {
    const last = out[out.length - 1]
    if (last !== undefined && last.phase === p) last.length += 1
    else out.push({ phase: p, length: 1 })
  }
  return out
}

describe('the geometry and numbers of round 1', () => {
  it('places the lamp, the body and the fists where the rules say', () => {
    // Floor 192; lamp top 103 above the floor, band bottom 95 above it.
    expect(FISTS_FLOOR_Y).toBe(192)
    expect(FISTS_LAMP_TOP_Y).toBe(89)
    expect(FISTS_LAMP_BOTTOM_Y).toBe(97)
    // Torso 56 wide, 68 high; head and hat 40 wide, from 68 to 95 above the floor.
    expect(FISTS_TORSO_X).toBe(164)
    expect(FISTS_TORSO_Y).toBe(124)
    expect(FISTS_TORSO_H).toBe(68)
    expect(FISTS_HEAD_X).toBe(172)
    expect(FISTS_HEAD_Y).toBe(97)
    expect(FISTS_HEAD_H).toBe(27)
    // The body sprite box: 56 wide from the hat's top down to the floor.
    expect(FISTS_BODY_Y).toBe(97)
    expect(FISTS_BODY_H).toBe(95)
    // Fists: 32x28, resting at 192 ± 52 on the floor.
    expect(FISTS_FIST_W).toBe(32)
    expect(FISTS_FIST_H).toBe(28)
    expect(FISTS_FIST_LEFT_X).toBe(124)
    expect(FISTS_FIST_RIGHT_X).toBe(228)
    expect(FISTS_FIST_REST_Y).toBe(164)
    // Two hits, dark for 90 frames, a push at most every 20 frames.
    expect(FISTS_HITS_TO_WIN).toBe(2)
    expect(FISTS_LAMP_DARK_F).toBe(90)
    expect(FISTS_BUMP_COOLDOWN_F).toBe(20)
    expect(FISTS_BUMP_VY).toBe(-2.5)
    expect(FISTS_BUMP_VX).toBe(2.25)
  })

  it('adds the cycle up: rest 66 + announce 54 + slam 8 + floor 6 + lie 40 + back 26', () => {
    expect(FISTS_ANNOUNCE_F).toBe(54)
    expect(FISTS_RING_FOLLOW_F + FISTS_RING_STAY_F).toBe(FISTS_ANNOUNCE_F)
    expect(FISTS_SLAM_F).toBe(8)
    expect(FISTS_HARMFUL_FLOOR_F).toBe(6)
    expect(FISTS_LIE_F).toBe(40)
    expect(FISTS_BACK_F).toBe(26)
    expect(FISTS_ATTACK_F).toBe(134)
    expect(FISTS_CYCLE_F).toBe(200)
    expect(FISTS_FIRST_ANNOUNCE_F).toBe(260)
    expect(FISTS_HINT_AFTER_F).toBe(90)
  })
})

describe('the lamp band', () => {
  it('accepts feet inside or crossing the band with the middle within 20 px', () => {
    const inside = boxAt(192, 93)
    expect(fistsLampBand(inside.px, inside.py, P_W, P_H, true, Number.NaN)).toBe(true)
    // Exactly on either edge of the band.
    expect(fistsLampBand(boxAt(192, FISTS_LAMP_TOP_Y).px, boxAt(192, FISTS_LAMP_TOP_Y).py, P_W, P_H, true, Number.NaN)).toBe(true)
    expect(fistsLampBand(boxAt(192, FISTS_LAMP_BOTTOM_Y).px, boxAt(192, FISTS_LAMP_BOTTOM_Y).py, P_W, P_H, true, Number.NaN)).toBe(true)
    // A fast fall that jumps the band: last frame's feet were above it, this frame's below it.
    const jumped = boxAt(192, 101)
    expect(fistsLampBand(jumped.px, jumped.py, P_W, P_H, true, 85)).toBe(true)
    // Just outside the band, no crossing.
    expect(fistsLampBand(boxAt(192, 88).px, boxAt(192, 88).py, P_W, P_H, true, Number.NaN)).toBe(false)
    expect(fistsLampBand(boxAt(192, 99).px, boxAt(192, 99).py, P_W, P_H, true, 98)).toBe(false)
  })

  it('refuses a rising player and a middle more than 20 px away', () => {
    const inside = boxAt(192, 93)
    expect(fistsLampBand(inside.px, inside.py, P_W, P_H, false, 93)).toBe(false)
    const edge = boxAt(192 + 20, 93)
    expect(fistsLampBand(edge.px, edge.py, P_W, P_H, true, Number.NaN)).toBe(true)
    const past = boxAt(192 + 20.5, 93)
    expect(fistsLampBand(past.px, past.py, P_W, P_H, true, Number.NaN)).toBe(false)
  })
})

describe('a hit on the lamp', () => {
  it('needs no Echo at all, takes a hit, darkens the lamp for 90 frames, and the second hit ends round 1', () => {
    const state = createFistsState()
    const { px, py } = boxAt(192, 93)
    expect(fistsStrike(state, px, py, P_W, P_H, true, Number.NaN)).toBe(true)
    expect(state.hp).toBe(1)
    expect(state.hitsLanded).toBe(1)
    expect(state.lampDark).toBe(FISTS_LAMP_DARK_F)
    expect(fistsLampLit(state)).toBe(false)
    // Dark: the same landing is not a hit.
    expect(fistsStrike(state, px, py, P_W, P_H, true, Number.NaN)).toBe(false)
    expect(state.hitsLanded).toBe(1)
    // 90 frames later the lamp is lit again, and the second hit ends round 1: round 2 starts with its
    // two hits and the harmless change between rounds.
    for (let i = 0; i < FISTS_LAMP_DARK_F - 1; i += 1) stepFists(state, 140)
    expect(fistsLampLit(state)).toBe(false)
    stepFists(state, 140)
    expect(fistsLampLit(state)).toBe(true)
    expect(fistsStrike(state, px, py, P_W, P_H, true, Number.NaN)).toBe(true)
    expect(state.hitsLanded).toBe(2)
    expect(state.round).toBe(2)
    expect(state.hp).toBe(2)
    expect(state.stage).toBe('between')
    expect(fistsDefeated(state)).toBe(false)
    // No hit in the change between rounds: the lamp is dark and the same landing clangs.
    expect(fistsLampLit(state)).toBe(false)
    expect(fistsStrike(state, px, py, P_W, P_H, true, Number.NaN)).toBe(false)
    expect(state.hitsLanded).toBe(2)
  })

  it('refuses a rising player', () => {
    const state = createFistsState()
    const { px, py } = boxAt(192, 93)
    expect(fistsStrike(state, px, py, P_W, P_H, false, 93)).toBe(false)
    expect(state.hitsLanded).toBe(0)
  })
})

describe('CLANG and CLONK', () => {
  it('clangs on the dark lamp, pushes off away from the middle, never hurts', () => {
    const state = createFistsState()
    const { px, py } = boxAt(190, 93)
    expect(fistsStrike(state, px, py, P_W, P_H, true, Number.NaN)).toBe(true)
    const bump = fistsBump(state, px, py, P_W, P_H, true, Number.NaN)
    expect(bump).toBe(FISTS_BUMP_LEFT)
    expect(bump).toEqual({ vx: -FISTS_BUMP_VX, vy: FISTS_BUMP_VY })
    expect(state.clangs).toBe(1)
    expect(state.clonks).toBe(0)
    expect(state.lastBump).toBe('lamp-dark')
    expect(state.damageTaken).toBe(0)
    // On the other side of the middle the push goes right.
    const right = createFistsState()
    const r = boxAt(194, 93)
    expect(fistsStrike(right, r.px, r.py, P_W, P_H, true, Number.NaN)).toBe(true)
    expect(fistsBump(right, r.px, r.py, P_W, P_H, true, Number.NaN)).toBe(FISTS_BUMP_RIGHT)
  })

  it('clonks on the torso and on the head and hat, and not when rising or walking through', () => {
    const state = createFistsState()
    // Torso: middle 174 (18 px from his middle, outside the lamp band's feet), falling.
    const torso = boxAt(174, 150)
    expect(fistsBump(state, torso.px, torso.py, P_W, P_H, false, Number.NaN)).toBeNull()
    const bump = fistsBump(state, torso.px, torso.py, P_W, P_H, true, Number.NaN)
    expect(bump).toBe(FISTS_BUMP_LEFT)
    expect(state.clonks).toBe(1)
    expect(state.lastBump).toBe('body')
    // Walking past (not falling) is nothing.
    expect(fistsBump(state, torso.px, torso.py, P_W, P_H, false, Number.NaN)).toBeNull()
    // Head and hat: box only touches the head band (feet 110, above the torso's top at 124) and is
    // more than 20 px from his middle.
    const headState = createFistsState()
    const head = boxAt(170, 110)
    const hb = fistsBump(headState, head.px, head.py, P_W, P_H, true, Number.NaN)
    expect(hb).toBe(FISTS_BUMP_LEFT)
    expect(headState.clonks).toBe(1)
    expect(headState.lastBump).toBe('body')
  })

  it('is never a bump on a lit lamp: that is a hit', () => {
    const state = createFistsState()
    const { px, py } = boxAt(192, 93)
    expect(fistsBump(state, px, py, P_W, P_H, true, Number.NaN)).toBeNull()
    expect(state.clangs).toBe(0)
    expect(state.clonks).toBe(0)
  })

  it('allows at most one bump per 20 frames', () => {
    const state = createFistsState()
    state.lampDark = 90
    const { px, py } = boxAt(190, 93)
    expect(fistsBump(state, px, py, P_W, P_H, true, Number.NaN)).not.toBeNull()
    expect(state.clangs).toBe(1)
    // Within the window: refused, and the counter does not move.
    for (let i = 0; i < FISTS_BUMP_COOLDOWN_F - 1; i += 1) {
      stepFists(state, 190)
      expect(fistsBump(state, px, py, P_W, P_H, true, Number.NaN), `frame ${i + 1}`).toBeNull()
    }
    expect(state.clangs).toBe(1)
    // The 20th frame after the bump allows the next one.
    stepFists(state, 190)
    expect(fistsBump(state, px, py, P_W, P_H, true, Number.NaN)).not.toBeNull()
    expect(state.clangs).toBe(2)
  })

  it('pushes exactly on the middle to the side he came from', () => {
    const state = createFistsState()
    observeFists(state, 180) // came from the left
    observeFists(state, 192)
    const on = boxAt(192, 150)
    expect(fistsBump(state, on.px, on.py, P_W, P_H, true, Number.NaN)).toBe(FISTS_BUMP_LEFT)
    stepFists(state, 192)
    for (let i = 0; i < FISTS_BUMP_COOLDOWN_F; i += 1) stepFists(state, 192)
    observeFists(state, 204) // came from the right
    observeFists(state, 192)
    expect(fistsBump(state, on.px, on.py, P_W, P_H, true, Number.NaN)).toBe(FISTS_BUMP_RIGHT)
  })
})

describe('the cycle', () => {
  it('waits 260 frames before the first announcement, then runs 54, 8, 6, 40, 26', () => {
    const state = createFistsState()
    const run = runLengths(phaseRun(state, 520, 140))
    expect(run[0]).toEqual({ phase: 'rest', length: 260 })
    expect(run[1]).toEqual({ phase: 'announce', length: 54 })
    expect(run[2]).toEqual({ phase: 'slam', length: 8 })
    expect(run[3]).toEqual({ phase: 'floor', length: 6 })
    expect(run[4]).toEqual({ phase: 'lie', length: 40 })
    expect(run[5]).toEqual({ phase: 'back', length: 26 })
    // The next cycle rests 66 frames, then announces again for 54.
    expect(run[6]).toEqual({ phase: 'rest', length: 66 })
    expect(run[7]).toEqual({ phase: 'announce', length: 54 })
    // A full cycle after the first is 200 frames.
    const state2 = createFistsState()
    for (let i = 0; i < FISTS_FIRST_ANNOUNCE_F + FISTS_ATTACK_F; i += 1) stepFists(state2, 140)
    expect(state2.cycle).toBe(1)
    expect(state2.cycleFrame).toBe(0)
    for (let i = 0; i < FISTS_CYCLE_F; i += 1) stepFists(state2, 140)
    expect(state2.cycle).toBe(2)
  })

  it('follows Pip for 24 frames of the announcement and then stays still for 30', () => {
    const state = createFistsState()
    const rings: number[] = []
    let announceFrames = 0
    for (let i = 0; i < 440; i += 1) {
      // Pip walks right across the left half during the first announcement.
      const middle = 80 + (i % 24)
      stepFists(state, middle)
      if (fistsPhase(state) === 'announce') {
        rings.push(state.ringX)
        announceFrames += 1
      }
    }
    expect(announceFrames).toBe(54)
    // The first 24 ring positions follow the walking middle; the last 30 are one value.
    const follow = rings.slice(0, FISTS_RING_FOLLOW_F)
    const stay = rings.slice(FISTS_RING_FOLLOW_F)
    expect(stay).toHaveLength(FISTS_RING_STAY_F)
    expect(new Set(follow).size).toBeGreaterThan(1)
    expect(new Set(stay).size).toBe(1)
  })

  it('clamps the ring to the walls and never closer than 34 px to his middle', () => {
    const state = createFistsState()
    expect(clampRingX(state, 0)).toBe(32)
    expect(clampRingX(state, 400)).toBe(352)
    expect(clampRingX(state, 150)).toBe(150)
    expect(clampRingX(state, 160)).toBe(158)
    expect(clampRingX(state, 170)).toBe(158)
    expect(clampRingX(state, 210)).toBe(226)
    expect(clampRingX(state, 220)).toBe(226)
    expect(clampRingX(state, 234)).toBe(234)
    // Exactly on his middle: Pip's side.
    state.pipSide = -1
    expect(clampRingX(state, 192)).toBe(158)
    state.pipSide = 1
    expect(clampRingX(state, 192)).toBe(226)
  })
})

describe('the two fists', () => {
  it('rests both on the floor, and raises the one on Pip side during the announcement', () => {
    const state = createFistsState()
    const box = { x: 0, y: 0, w: 0, h: 0 }
    // At rest: both fists on the floor at 192 ± 52.
    stepFists(state, 140)
    fistsFistBox(state, -1, box)
    expect(box).toEqual({ x: 124, y: 164, w: 32, h: 28 })
    fistsFistBox(state, 1, box)
    expect(box).toEqual({ x: 228, y: 164, w: 32, h: 28 })
    // Pip on the left: the left fist goes up; the right one stays at rest.
    while (fistsPhase(state) !== 'announce') stepFists(state, 140)
    fistsFistBox(state, -1, box)
    expect(box.y).toBeLessThan(164)
    fistsFistBox(state, 1, box)
    expect(box).toEqual({ x: 228, y: 164, w: 32, h: 28 })
    // Pip on the right of the next announcement: the right fist goes up.
    while (fistsPhase(state) !== 'rest') stepFists(state, 260)
    while (fistsPhase(state) !== 'announce') stepFists(state, 260)
    fistsFistBox(state, -1, box)
    expect(box).toEqual({ x: 124, y: 164, w: 32, h: 28 })
    fistsFistBox(state, 1, box)
    expect(box.y).toBeLessThan(164)
  })
})

describe('the harmful fist', () => {
  it('hurts only during the 8 slam frames and the 6 on the floor, and only inside its box', () => {
    const state = createFistsState()
    const phases = phaseRun(state, 440, 140)
    // Walk the cycle again and inspect the box every frame.
    const state2 = createFistsState()
    for (let i = 0; i < 440; i += 1) {
      stepFists(state2, 140)
      const phase = fistsPhase(state2)
      const harmful = fistsHarmfulBox(state2, BOX)
      expect(harmful, `frame ${i + 1} ${phase}`).toBe(phase === 'slam' || phase === 'floor')
      if (harmful) {
        expect(BOX.w).toBe(FISTS_FIST_W)
        expect(BOX.h).toBe(FISTS_FIST_H)
        expect(BOX.x).toBe(state2.ringX - FISTS_FIST_W / 2)
      }
    }
    expect(phases.filter((p) => p === 'slam').length).toBe(8)
    expect(phases.filter((p) => p === 'floor').length).toBe(6)
    // The box reaches the floor on the last slam frame and stays there.
    const s = createFistsState()
    while (fistsPhase(s) !== 'slam') stepFists(s, 140)
    for (let i = 0; i < FISTS_SLAM_F; i += 1) {
      if (i > 0) stepFists(s, 140)
      fistsHarmfulBox(s, BOX)
      if (i === FISTS_SLAM_F - 1) expect(BOX.y).toBe(FISTS_FIST_REST_Y)
    }
  })

  it('counts a hit on Pip only inside the box, never outside the ring width', () => {
    const state = createFistsState()
    // Step to the floor frames, when the fist has arrived at the ring on Pip's side (middle 140).
    while (fistsPhase(state) !== 'floor') stepFists(state, 140)
    const ring = state.ringX
    // Standing at the ring: hurt.
    expect(fistsHitsPlayer(state, ring - P_W / 2, FISTS_FLOOR_Y - P_H, P_W, P_H, BOX)).toBe(true)
    expect(state.damageTaken).toBe(1)
    // Just outside the 32 px box: not hurt.
    expect(fistsHitsPlayer(state, ring + FISTS_FIST_W / 2 + 1, FISTS_FLOOR_Y - P_H, P_W, P_H, BOX)).toBe(false)
    // During the announcement nothing hurts, even at the ring.
    const s2 = createFistsState()
    while (fistsPhase(s2) !== 'announce') stepFists(s2, 140)
    expect(fistsHitsPlayer(s2, s2.ringX - P_W / 2, FISTS_FLOOR_Y - P_H, P_W, P_H, BOX)).toBe(false)
  })
})

describe('the dashed Echo', () => {
  it('shows after 90 lit frames without a hit, not before', () => {
    const state = createFistsState()
    for (let i = 0; i < FISTS_HINT_AFTER_F - 1; i += 1) stepFists(state, 140)
    expect(fistsHintShown(state)).toBe(false)
    stepFists(state, 140)
    expect(state.sinceHit).toBe(FISTS_HINT_AFTER_F)
    expect(fistsHintShown(state)).toBe(true)
    fistsHintBox(state, BOX)
    // 52 px beside his middle on Pip's side (left), 64 px above the floor: the top of a jump.
    expect(BOX).toEqual({ x: 192 - 52 - 16, y: FISTS_HINT_Y, w: 32, h: 4 })
    expect(FISTS_HINT_Y).toBe(128)
  })

  it('counts the frames to the next slam down by one, also where a cycle ends', () => {
    const state = createFistsState()
    const seen: string[] = []
    let before = Number.NaN
    let phaseBefore = ''
    // The first cycle (394 frames, the longer rest) and the two after it.
    for (let i = 0; i < 394 + 2 * FISTS_CYCLE_F; i += 1) {
      stepFists(state, 140)
      const now = fistsSlamIn(state)
      const phase = fistsPhase(state)
      if (phase === 'floor' || phase === 'slam') expect(now, `frame ${i + 1}`).toBe(0)
      else if (phase === 'lie' && phaseBefore === 'floor') expect(now, `frame ${i + 1}`).toBe(40 + 26 + 66 + 54)
      else if (i > 0) expect(now, `frame ${i + 1}, ${phase}`).toBe(before - 1)
      if (phase !== phaseBefore) seen.push(phase)
      before = now
      phaseBefore = phase
    }
    expect(seen).toHaveLength(3 * 6)
  })

  it('brings the fist home without a leap on the last frame of the first cycle', () => {
    const state = createFistsState()
    let before = Number.NaN
    for (let i = 1; i <= 400; i += 1) {
      stepFists(state, 60)
      fistsFistBox(state, -1, BOX)
      if (i > 370) expect(Math.abs(BOX.x - before), `frame ${i}`).toBeLessThan(5)
      before = BOX.x
    }
  })

  it('restarts on a hit and does not count while the lamp is dark', () => {
    const state = createFistsState()
    for (let i = 0; i < 200; i += 1) stepFists(state, 140)
    expect(fistsHintShown(state)).toBe(true)
    const { px, py } = boxAt(192, 93)
    expect(fistsStrike(state, px, py, P_W, P_H, true, Number.NaN)).toBe(true)
    expect(state.sinceHit).toBe(0)
    expect(fistsHintShown(state)).toBe(false)
    // 40 dark frames: the counter stays at zero.
    for (let i = 0; i < 40; i += 1) stepFists(state, 140)
    expect(state.sinceHit).toBe(0)
    expect(fistsHintShown(state)).toBe(false)
  })

  it('takes the side Pip is on', () => {
    const state = createFistsState()
    observeFists(state, 240)
    fistsHintBox(state, BOX)
    expect(BOX.x).toBe(192 + 52 - 16)
  })
})

describe('death and respawn', () => {
  it('restores the two hits, keeps the counters, lights the lamp and waits 260 frames again', () => {
    const state = createFistsState()
    const { px, py } = boxAt(192, 93)
    expect(fistsStrike(state, px, py, P_W, P_H, true, Number.NaN)).toBe(true)
    for (let i = 0; i < 30; i += 1) stepFists(state, 140)
    expect(state.hp).toBe(1)
    respawnFists(state)
    expect(state.hp).toBe(FISTS_HITS_TO_WIN)
    expect(state.hitsLanded).toBe(1)
    expect(fistsLampLit(state)).toBe(true)
    expect(fistsDefeated(state)).toBe(false)
    // The first announcement after the death starts 260 frames later, no sooner.
    let steps = 0
    while (fistsPhase(state) !== 'announce') {
      stepFists(state, 140)
      steps += 1
      expect(steps).toBeLessThanOrEqual(FISTS_FIRST_ANNOUNCE_F + 1)
    }
    expect(steps).toBe(FISTS_FIRST_ANNOUNCE_F + 1)
  })

  it('does nothing once the sixth hit has ended the fight', () => {
    const state = createFistsState()
    // Round 1's two hits.
    const { px, py } = boxAt(192, 93)
    fistsStrike(state, px, py, P_W, P_H, true, Number.NaN)
    for (let i = 0; i < 90; i += 1) stepFists(state, 140)
    fistsStrike(state, px, py, P_W, P_H, true, Number.NaN)
    expect(state.round).toBe(2)
    // Round 2's two hits: each opening is stuck with the lamp lit at the standard place.
    state.stage = 'stuck'
    state.stuckSide = -1
    expect(fistsStrike(state, px, py, P_W, P_H, true, Number.NaN)).toBe(true)
    state.stage = 'stuck'
    expect(fistsStrike(state, px, py, P_W, P_H, true, Number.NaN)).toBe(true)
    expect(state.round).toBe(3)
    expect(fistsDefeated(state)).toBe(false)
    // Round 3's two hits: each opening is lying flat, the lamp 53 down to 45 over the floor.
    const lying = boxAt(192, 142)
    state.stage = 'lying'
    expect(fistsStrike(state, lying.px, lying.py, P_W, P_H, true, Number.NaN)).toBe(true)
    expect(fistsDefeated(state)).toBe(false)
    state.stage = 'lying'
    expect(fistsStrike(state, lying.px, lying.py, P_W, P_H, true, Number.NaN)).toBe(true)
    expect(state.hitsLanded).toBe(6)
    expect(fistsDefeated(state)).toBe(true)
    respawnFists(state)
    expect(state.hp).toBe(0)
    expect(fistsDefeated(state)).toBe(true)
  })
})

describe('the step allocates nothing', () => {
  it('returns the shared push constants, never a fresh object', () => {
    const state = createFistsState()
    state.lampDark = 90
    const { px, py } = boxAt(190, 93)
    const a = fistsBump(state, px, py, P_W, P_H, true, Number.NaN)
    expect(a).toBe(FISTS_BUMP_LEFT)
    for (let i = 0; i < FISTS_BUMP_COOLDOWN_F; i += 1) stepFists(state, 190)
    const b = fistsBump(state, px, py, P_W, P_H, true, Number.NaN)
    expect(b).toBe(FISTS_BUMP_LEFT)
  })

  it('keeps its state in place: no new field and no new object in it, whatever happens in a round', () => {
    for (const index of [0, 1, 2]) {
      const state = createFistsState()
      setFistsRound(state, index)
      const fields = Object.keys(state).join()
      const echoes: BossEchoRef[] = []
      const own = new Set<unknown>([null])
      const stages = new Set<string>()
      for (let i = 0; i < 2000; i += 1) {
        if (echoes.length === 0 && i % 300 === 130) {
          echoes.push({ x: 124, y: 128, w: 32, h: 4 })
          own.add(echoes[0])
        }
        stepFistsRound(state, echoes, 60)
        stages.add(state.stage)
        expect(Object.keys(state).join()).toBe(fields)
        // The only objects it may hold are the Echoes the sim gave it.
        for (const value of Object.values(state)) if (typeof value === 'object') expect(own.has(value)).toBe(true)
      }
      if (index > 0) expect(stages.size).toBeGreaterThanOrEqual(5)
      expect(fistsDefeated(state)).toBe(false)
    }
  })
})
