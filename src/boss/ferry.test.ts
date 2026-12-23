import { describe, expect, it } from 'vitest'
import { PLAYER_W, SMALL_H, SUPER_H, TILE } from '../physics/constants.ts'
import {
  advanceFerry, createFerryState, FERRY_ATTACKS, FERRY_BARREL_WARN_F, FERRY_BOILER_H, FERRY_BOILER_PX, FERRY_BUMP_COOLDOWN_F, FERRY_BUMP_VX,
  FERRY_BUMP_VY, FERRY_CAST_OFF_PX, FERRY_CRATE_CRASH_F, FERRY_CRATE_FALL_F, FERRY_CRATE_WARN_F, FERRY_DECK_Y, FERRY_FIRST_F, FERRY_FLAG_COLS, FERRY_FLIGHT_F,
  FERRY_HOUSE_H, FERRY_HOUSE_PX, FERRY_LAMP_H,
  FERRY_LAMP_PX, FERRY_SAFE_PX, FERRY_TELEGRAPH_MIN_F, ferryAttack, ferryBump, ferryDefeated, ferryFlightAt, ferryHitsPlayer, ferryLampLit,
  ferryPhase, ferryStrike, respawnFerry, type FerryState,
} from './ferry.ts'

// The rules alone, without a sim: a state is set up as the field would and stepped by hand.

const box = { x: 0, y: 0, w: 0, h: 0 }
const push = { vx: 0, vy: 0 }
const LAMP_TOP = FERRY_DECK_Y - FERRY_BOILER_H - FERRY_LAMP_H

function moored(round = 0, x = 1000): FerryState {
  return Object.assign(createFerryState(), { round, hitsLanded: round, x, mooredF: 100, aboard: true })
}
/** Is a Pip with his left edge at deck px `at`, his feet `up` px over the deck, hurt this frame? */
const hurts = (s: FerryState, at: number, up = 0, h = SMALL_H): boolean => ferryHitsPlayer(s, s.x + at, FERRY_DECK_Y - up - h, PLAYER_W, h, box)
const strike = (s: FerryState, middle: number, feet = LAMP_TOP, falling = true, before = feet - 4): boolean =>
  ferryStrike(s, s.x + middle - PLAYER_W / 2, feet - SMALL_H, PLAYER_W, SMALL_H, falling, before)
const bump = (s: FerryState, left: number, feet: number, falling: boolean, before = feet - 4): boolean =>
  ferryBump(s, s.x + left, feet - SMALL_H, PLAYER_W, SMALL_H, falling, before, push)

describe('the lamp', () => {
  it('counts every landing on the boiler: over the lamp from its top, beside it from the boiler’s own', () => {
    const [left, right] = [FERRY_BOILER_PX - PLAYER_W / 2, FERRY_BOILER_PX + 48 + PLAYER_W / 2]
    const top = FERRY_DECK_Y - FERRY_BOILER_H
    for (const middle of [FERRY_LAMP_PX - 20, FERRY_LAMP_PX + 20]) expect(strike(moored(), middle)).toBe(true)
    for (const middle of [FERRY_LAMP_PX - 21, FERRY_LAMP_PX + 21]) expect(strike(moored(), middle)).toBe(false)
    // One pixel of him over the edge is enough, and feet that look on top although they are a little under it.
    for (const middle of [left + 1, right - 1]) {
      expect(strike(moored(), middle, top)).toBe(true)
      expect(strike(moored(), middle, top + 5, true, top + 3)).toBe(true)
      expect(strike(moored(), middle, top + 6, true, top + 6)).toBe(false)
      expect(strike(moored(), middle, top, false)).toBe(false)
    }
    for (const middle of [left, right]) expect(strike(moored(), middle, top)).toBe(false)
    expect(strike(moored(), FERRY_LAMP_PX, LAMP_TOP, false)).toBe(false)
    expect(strike(moored(), FERRY_LAMP_PX, LAMP_TOP - 1)).toBe(false)
    expect(strike(moored(), FERRY_LAMP_PX, LAMP_TOP + 20, true, LAMP_TOP - 1)).toBe(true)
  })

  it('ends the round at once, and the third one the fight', () => {
    const s = moored()
    for (const round of [1, 2, 3]) {
      s.mooredF = 100
      // In the chase the lamp counts only after a whole attack since he came aboard.
      if (round === 3) s.armed = true
      expect(strike(s, FERRY_LAMP_PX)).toBe(true)
      expect([s.round, s.hitsLanded, ferryDefeated(s), s.flightF]).toEqual([round, round, round === 3, round === 3 ? -1 : 0])
      // Neither a second hit nor a push while the steam has him.
      s.mooredF = 100
      if (round < 3) expect([strike(s, FERRY_LAMP_PX), bump(s, FERRY_BOILER_PX, FERRY_DECK_Y - 10, true)]).toEqual([false, false])
      s.flightF = -1
    }
    expect(strike(s, FERRY_LAMP_PX)).toBe(false)
  })
})

describe('CLANG and CLONK', () => {
  it('pushes him towards the stern off the boiler and the wheelhouse, falling and on foot, and never when he rises', () => {
    for (const left of [FERRY_BOILER_PX - 4, FERRY_HOUSE_PX + 10]) {
      const s = moored()
      expect(bump(s, left, FERRY_DECK_Y - 20, true)).toBe(true)
      expect([s.clonks, s.clangs, s.lastBump, push.vx, push.vy, s.damageTaken]).toEqual([1, 0, 'body', FERRY_BUMP_VX, FERRY_BUMP_VY, 0])
      expect(bump(moored(), left, FERRY_DECK_Y, false)).toBe(true)
      expect(bump(moored(), left, FERRY_DECK_Y - 20, false)).toBe(false)
    }
    expect(bump(moored(), FERRY_BOILER_PX - PLAYER_W, FERRY_DECK_Y, false)).toBe(false)
    expect(bump(moored(), FERRY_HOUSE_PX, FERRY_DECK_Y - FERRY_HOUSE_H, true)).toBe(false)
  })

  it('counts his speed from the deck on foot and from the water in the air', () => {
    const s = Object.assign(moored(2), { dx: 2 })
    bump(s, FERRY_BOILER_PX, FERRY_DECK_Y, false)
    expect(push.vx).toBe(FERRY_BUMP_VX)
    s.bumpCooldown = 0
    bump(s, FERRY_BOILER_PX, FERRY_DECK_Y - 9, true)
    expect(push.vx).toBe(FERRY_BUMP_VX + 2)
  })

  it('clangs on a dark lamp, is silent on a lit one, and waits between two pushes', () => {
    const s = Object.assign(moored(), { mooredF: 0 })
    expect(ferryLampLit(s)).toBe(false)
    // On her way to the next berth she touches nobody at all.
    expect(bump(s, FERRY_LAMP_PX - 6, LAMP_TOP, true)).toBe(false)
    expect(strike(s, FERRY_LAMP_PX)).toBe(false)
    s.mooredF = 1
    expect(bump(s, FERRY_LAMP_PX - 6, LAMP_TOP, true)).toBe(true)
    expect([s.clangs, s.clonks, s.lastBump, push.vx]).toEqual([1, 0, 'lamp-dark', FERRY_BUMP_VX])
    s.bumpCooldown = 0
    s.mooredF = 100
    expect(bump(s, FERRY_LAMP_PX - 6, LAMP_TOP, true)).toBe(false)
    expect(bump(s, FERRY_BOILER_PX, FERRY_DECK_Y, false)).toBe(true)
    for (let f = 1; f < FERRY_BUMP_COOLDOWN_F; f++) {
      advanceFerry(s)
      expect(bump(s, FERRY_BOILER_PX, FERRY_DECK_Y, false)).toBe(false)
    }
    advanceFerry(s)
    expect(bump(s, FERRY_BOILER_PX, FERRY_DECK_Y, false)).toBe(true)
  })
})

describe('the attacks', () => {
  /** Every frame of a round's attacks from the moment he is aboard: what is under way, and where it hurts. */
  function record(round: number, frames: number): { kind: string | null; phase: string; where: number[]; at: number }[] {
    const s = moored(round)
    return Array.from({ length: frames }, () => {
      advanceFerry(s)
      const where: number[] = []
      for (let at = -PLAYER_W + 1; at < 240; at++) if (hurts(s, at)) where.push(at)
      return { kind: ferryAttack(s), phase: ferryPhase(s), where, at: s.attackF }
    })
  }

  it('starts 30 frames after he is aboard, warns 48 and 42 frames, and repeats the round’s own list', () => {
    for (const round of [0, 1, 2]) {
      const seen = record(round, 1200)
      expect(seen.findIndex((f) => f.phase === 'warn') + 1).toBe(FERRY_FIRST_F)
      const order = seen.filter((f) => f.at === 0).map((f) => f.kind)
      expect(order.length).toBeGreaterThanOrEqual(6)
      order.forEach((kind, i) => expect(kind).toBe(FERRY_ATTACKS[round][i % FERRY_ATTACKS[round].length]))
      let warned = 0
      seen.forEach((f, i) => {
        if (f.phase === 'warn') warned = seen[i - 1]?.phase === 'warn' ? warned + 1 : 1
        if (f.phase === 'live' && seen[i - 1].phase === 'warn') {
          expect(warned).toBe(f.kind === 'crate' ? FERRY_CRATE_WARN_F : FERRY_BARREL_WARN_F)
          expect(warned).toBeGreaterThanOrEqual(FERRY_TELEGRAPH_MIN_F)
        }
        if (f.phase !== 'live') expect(f.where).toEqual([])
      })
    }
  })

  it('never reaches the first 64 px of her deck, on any frame of any round', () => {
    for (const round of [0, 1, 2]) {
      const seen = record(round, 1200).filter((f) => f.where.length > 0)
      expect(seen.length).toBeGreaterThan(50)
      for (const f of seen) expect(Math.min(...f.where) + PLAYER_W).toBeGreaterThan(FERRY_SAFE_PX)
    }
  })

  it('leaves at least 154 safe frames after a crash, and a barrel that a jump clears', () => {
    const crate = record(0, 600)
    const crash = crate.findIndex((f, i) => f.where.length === 0 && crate[i - 1]?.where.length > 0)
    expect(crate.findIndex((f, i) => i > crash && f.where.length > 0) - crash).toBeGreaterThanOrEqual(154)
    const s = moored(1)
    while (ferryPhase(s) !== 'live') advanceFerry(s)
    for (let f = 0; f < 43; f++) {
      expect(hurts(s, 100, 16)).toBe(false)
      // At the foot of the boiler, against its wall, it comes up beside him and rolls away.
      expect(hurts(s, FERRY_BOILER_PX - PLAYER_W)).toBe(false)
      advanceFerry(s)
    }
  })

  it('starts nothing new while he is not aboard, and ends what has begun', () => {
    const s = moored(0)
    while (ferryPhase(s) !== 'warn') advanceFerry(s)
    s.aboard = false
    let live = 0
    for (let f = 0; f < 1000; f++) {
      advanceFerry(s)
      if (ferryPhase(s) === 'live') live += 1
    }
    expect([live, ferryAttack(s)]).toEqual([14, null])
    const waiting = Object.assign(moored(0), { aboard: false })
    for (let f = 0; f < 600; f++) advanceFerry(waiting)
    expect(ferryAttack(waiting)).toBe(null)
  })
})

describe('the chase’s lamp', () => {
  const BERTH = 139 * 16
  /** Pip on her deck in round 3, out of every attack's reach, `sailed` px out of her berth. */
  const aboard = (sailed: number, extra: Partial<FerryState> = {}): FerryState =>
    Object.assign(createFerryState(), { round: 2, hitsLanded: 2, x: BERTH + sailed, mooredF: 100, aboard: true, ...extra })

  it('stays dark until one whole attack has passed since he came aboard, and lights when its danger is over', () => {
    const s = aboard(300)
    expect(ferryLampLit(s)).toBe(false)
    while (ferryPhase(s) !== 'warn') advanceFerry(s)
    expect(ferryLampLit(s)).toBe(false)
    let n = 0
    while (ferryPhase(s) === 'warn' || ferryPhase(s) === 'live') {
      advanceFerry(s)
      n += 1
    }
    expect(n).toBe(FERRY_CRATE_WARN_F + FERRY_CRATE_FALL_F + FERRY_CRATE_CRASH_F)
    expect(ferryLampLit(s)).toBe(true)
    expect(strike(s, FERRY_LAMP_PX)).toBe(true)
  })

  it('clangs on the dark lamp and counts nothing, hurting nobody', () => {
    const s = aboard(300)
    expect(strike(s, FERRY_LAMP_PX)).toBe(false)
    expect(bump(s, FERRY_LAMP_PX - 6, LAMP_TOP, true)).toBe(true)
    expect([s.clangs, s.clonks, s.lastBump, s.round, s.hitsLanded, s.damageTaken]).toEqual([1, 0, 'lamp-dark', 2, 2, 0])
  })

  it('starts the first attack at once for an early boarding, and keeps the usual wait for a late one', () => {
    const early = aboard(FERRY_CAST_OFF_PX - 1, { dx: 0.5 })
    advanceFerry(early)
    expect([early.cameAboard, early.attack, early.attackF, ferryPhase(early)]).toEqual([true, 0, 0, 'warn'])
    let warn = 0
    while (ferryPhase(early) === 'warn') {
      advanceFerry(early)
      warn += 1
    }
    expect(warn).toBe(FERRY_CRATE_WARN_F)
    for (const sailed of [FERRY_CAST_OFF_PX, 300]) {
      const late = aboard(sailed, { dx: 1.5 })
      for (let f = 1; f < FERRY_FIRST_F; f++) {
        advanceFerry(late)
        expect(late.attackF, `sailed ${sailed}, frame ${f}`).toBe(-1)
      }
      advanceFerry(late)
      expect([late.cameAboard, late.attackF, ferryPhase(late)]).toEqual([true, 0, 'warn'])
    }
  })

  it('is only in the chase: rounds 1 and 2 stay lit and never start at once', () => {
    for (const round of [0, 1]) {
      const s = Object.assign(createFerryState(), { round, hitsLanded: round, x: 1000, mooredF: 100, dx: 2, aboard: true })
      advanceFerry(s)
      expect([s.cameAboard, s.armed, s.attackF, ferryLampLit(s)]).toEqual([false, false, -1, true])
    }
  })

  it('starts again after a death', () => {
    const s = aboard(FERRY_CAST_OFF_PX - 1, { dx: 0.5 })
    while (!ferryLampLit(s)) advanceFerry(s)
    expect([s.armed, s.cameAboard]).toEqual([true, true])
    respawnFerry(s)
    expect([s.armed, s.cameAboard, s.round, s.hitsLanded]).toEqual([false, false, 2, 2])
    Object.assign(s, { x: BERTH + 300, mooredF: 100, aboard: true, dx: 0 })
    expect(ferryLampLit(s)).toBe(false)
    for (let f = 0; f < FERRY_FIRST_F; f++) advanceFerry(s)
    expect([s.attackF, ferryLampLit(s)]).toEqual([0, false])
  })
})

describe('the steam flight and a death', () => {
  it('sets a small and a Super Pip down at the next flag, on the lattice, in one high arc', () => {
    for (const round of [0, 1]) {
      for (const h of [SMALL_H, SUPER_H]) {
        const s = moored(round, 600)
        ferryStrike(s, 762, LAMP_TOP - h, PLAYER_W, h, true, LAMP_TOP - 3)
        const at = { x: 0, feet: 0 }
        let top = FERRY_DECK_Y
        let x = 762
        for (let f = 1; f <= FERRY_FLIGHT_F; f++) {
          ferryFlightAt(s, f, at)
          expect([at.x * 32 % 1, at.feet * 32 % 1]).toEqual([0, 0])
          expect(at.x).toBeGreaterThan(x)
          x = at.x
          top = Math.min(top, at.feet)
        }
        expect(at).toEqual({ x: FERRY_FLAG_COLS[round + 1] * TILE + 2, feet: FERRY_DECK_Y })
        expect(FERRY_DECK_Y - top).toBeGreaterThan(100)
        expect(FERRY_DECK_Y - top).toBeLessThan(140)
      }
    }
  })

  it('starts the round over after a death and keeps the finished ones', () => {
    const s = moored(2)
    for (let f = 0; f < 60; f++) advanceFerry(s)
    s.clonks = 3
    respawnFerry(s)
    expect([s.round, s.hitsLanded, s.clonks, s.aboard, ferryAttack(s), s.waitF, s.attack]).toEqual([2, 2, 3, false, null, FERRY_FIRST_F, 0])
  })
})
