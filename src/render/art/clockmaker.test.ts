import { describe, expect, it } from 'vitest'
import { HARE_DIAL, HARE_FOOT, HARE_GEAR, HARE_INKS, HARE_PARCEL, HARE_POSES, HARE_X, KEY_PAD, hareBird, hareDial, hareHammer, hareKey, hareMask, inked, type HarePoseName } from './clockmaker.ts'
import { harePoseOf } from '../clockmaker-draw.ts'

const NAMES = Object.keys(HARE_POSES) as HarePoseName[]
const topOf = (rows: readonly string[]): number => rows.findIndex((r) => /[^.]/.test(r))

describe('the Clockmaker, the court hare', () => {
  it('uses only colours it has, in every picture', () => {
    const all = [...NAMES.map((n) => hareMask(HARE_POSES[n])), hareDial(1, 0), hareDial(0, 4), hareHammer(true), hareHammer(false), HARE_GEAR, HARE_PARCEL, hareBird('up'), hareBird('down'), hareKey(24, false), hareKey(45, true)]
    for (const m of all) for (const ch of new Set(m.join(''))) if (ch !== '.') expect(HARE_INKS[ch], ch).toBeDefined()
  })

  it('stands on the floor in every pose, and nothing of him is cut off at the picture edge', () => {
    for (const n of NAMES) {
      const m = hareMask(HARE_POSES[n])
      expect(m.findLastIndex((r) => /[^.]/.test(r)), n).toBe(HARE_FOOT)
      expect(topOf(m), n).toBeGreaterThan(0)
      for (const r of m) expect(r[0] + r[r.length - 1]!, n).toBe('..')
    }
  })

  it('folds ears and crown under room 2 passage: on the trolley he stays inside his 44 px', () => {
    expect(topOf(hareMask(HARE_POSES.ride))).toBeGreaterThanOrEqual(HARE_FOOT - 44)
    expect(topOf(hareMask(HARE_POSES.stand))).toBeLessThan(HARE_FOOT - 44)
  })

  it('ducks under his key in rooms 3 and 4: his crown stays below the key’s lower edge (y 150, 42 px over the floor)', () => {
    for (const n of ['duck', 'duckPoint', 'duckLaugh'] as const) expect(topOf(hareMask(HARE_POSES[n])), n).toBeGreaterThanOrEqual(HARE_FOOT - 41)
  })

  it('keeps the chest free for the dial', () => {
    const m = hareMask(HARE_POSES.stand)
    expect(inked(m, HARE_X + HARE_DIAL.x, HARE_FOOT - HARE_DIAL.up)).toBe(true)
  })

  it('lights one beat, and puts one lamp out for each room won', () => {
    const count = (m: readonly string[], ch: string): number => m.join('').split(ch).length - 1
    for (let b = 1; b <= 8; b++) expect(hareDial(b, 0)).not.toEqual(hareDial(0, 0))
    for (let q = 1; q <= 4; q++) expect(count(hareDial(0, q), 'n')).toBeGreaterThan(count(hareDial(0, q - 1), 'n'))
  })

  it('draws the shut and the open key in one shape, with a thin shaft whose top is the line Pip stands on', () => {
    for (const w of [24, 32, 45]) {
      const [shut, open] = [hareKey(w, false), hareKey(w, true)]
      expect(shut.map((r) => r.replace(/[^.]/g, '#'))).toEqual(open.map((r) => r.replace(/[^.]/g, '#')))
      const x = KEY_PAD.x + w - 10
      expect([-1, 0, 1, 2, 3].map((dy) => shut[KEY_PAD.top + dy]![x])).toEqual(['o', '1', '2', '3', 'o'])
      expect(shut[KEY_PAD.top + 1]![KEY_PAD.x + 5], 'the ring is open').toBe('.')
    }
  })

  it('shows the blow before it lands, laughs on beat 8 and slumps after the last room', () => {
    const at = (o: object) => harePoseOf({ preview: false, room: 1, beat: 1, cycleF: 0, frames: 100, roomWon: false, roomsWon: 0, quarters: 4, ...o })
    expect(at({ cycleF: 41 })).toBe('hammerUp')
    expect(at({ cycleF: 42 })).toBe('hammerDown')
    expect(at({ beat: 8, cycleF: 430 })).toBe('laugh')
    expect(at({ preview: true })).toBe('wind')
    expect(at({ room: 2, beat: 4 })).toBe('ride')
    expect(harePoseOf({ preview: false, room: 2, beat: 2, cycleF: 60, frames: 0, roomWon: false, roomsWon: 1, quarters: 4 }, false)).toBe('rideBack')
    expect(harePoseOf({ preview: false, room: 2, beat: 2, cycleF: 75, frames: 0, roomWon: false, roomsWon: 1, quarters: 4 }, false)).toBe('rideOut')
    for (let beat = 1; beat <= 8; beat++) expect(at({ room: 3, beat }), `room 3, beat ${beat}`).toMatch(/^duck/)
    for (const beat of [1, 2, 3]) {
      expect(at({ room: 4, beat, cycleF: (beat - 1) * 60 + 20 }), `room 4 beat ${beat} wind-up`).toBe('hammerUp')
      expect(at({ room: 4, beat, cycleF: (beat - 1) * 60 + 42 }), `room 4 beat ${beat} blow`).toBe('hammerDown')
    }
    for (const beat of [4, 5, 6, 7, 8]) expect(at({ room: 4, beat }), `room 4, beat ${beat}`).toMatch(/^duck/)
    expect(at({ roomWon: true, roomsWon: 1 })).toBe('hit')
    expect(at({ roomWon: true, roomsWon: 4 })).toBe('beaten')
  })
})
