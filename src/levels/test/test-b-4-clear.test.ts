// B-4 "The Thirteenth Hour", the paper's scripted clear: the designer's route plays the whole room
// through the real simulation, small and Super, with no pauses and with the paper's 30-frame pauses,
// and reaches the bell with 0 deaths. The frames and every step's frames are the paper's numbers
// (result-2.md § 4): 2016 f both sizes without pauses, 2376 f small and 2556 f Super with pauses.
// On the game's own clock (frames / 60) that is 33.6 s without pauses, 39.6 s and 42.6 s with them
// (the review's point 10: the paper's "normal clear" was an estimate at 1.889; the first real play,
// by a fresh player, took 1:48.7 = 108.7 s including thinking — the player report of 2026-12-29).
// Each stretch between two flags is well under 45 s.

import { describe, expect, it } from 'vitest'
import { clearLevel, STEP_ORDER } from './test-b-4-route.ts'

const cache = new Map<string, ReturnType<typeof clearLevel>>()
function run(big: boolean, pause: number): ReturnType<typeof clearLevel> {
  const key = `${big}:${pause}`
  let r = cache.get(key)
  if (r === undefined) {
    r = clearLevel(big, pause)
    cache.set(key, r)
  }
  return r
}

describe('B-4 scripted clear: the paper\'s route reaches the bell small and Super', () => {
  it.each([
    { big: false, size: 'small', pause: 0, frames: 2016, seconds: 33.6, parts: { '1a': 375, '1b': 221, '2': 249, '3': 294, '4': 386, '5': 441, bell: 50 } },
    { big: true, size: 'Super', pause: 0, frames: 2016, seconds: 33.6, parts: { '1a': 375, '1b': 225, '2': 267, '3': 272, '4': 386, '5': 441, bell: 50 } },
    { big: false, size: 'small', pause: 30, frames: 2376, seconds: 39.6, parts: { '1a': 407, '1b': 286, '2': 320, '3': 349, '4': 503, '5': 461, bell: 50 } },
    { big: true, size: 'Super', pause: 30, frames: 2556, seconds: 42.6, parts: { '1a': 407, '1b': 352, '2': 338, '3': 432, '4': 516, '5': 461, bell: 50 } },
  ])('$size, $pause f pauses: $frames f, $seconds s on the game clock, 0 deaths, 0 hits, at the bell', ({ big, pause, frames, seconds, parts }) => {
    const r = run(big, pause)
    expect(r.q.s.goalReached, 'the bell').toBe(true)
    expect(r.q.s.deaths, 'no death').toBe(0)
    expect(r.q.notes.filter((n) => n.startsWith('HIT')), 'no hit').toEqual([])
    if (big) expect(r.q.notes, 'Super from the start: no growth note').toEqual([])
    else {
      expect(r.q.notes.length, 'small becomes Super once, at flag 85').toBe(1)
      expect(r.q.notes[0]!.startsWith('grown')).toBe(true)
    }
    expect(r.frames, 'frames start to bell').toBe(frames)
    expect(r.parts, 'frames of every stretch').toEqual(parts)
    expect(r.frames / 60, 'the scripted clear on the game clock').toBeCloseTo(seconds, 1)
    expect(r.q.s.power, 'ends Super').toBe('super')
    // Sum of the parts is the whole run.
    expect(STEP_ORDER.reduce((sum, name) => sum + r.parts[name], 0)).toBe(r.frames)
  })

  it('every stretch between two flags is well under 45 s: the longest is 8.6 s on the game clock (step 4 at the pauses, 516 f); the first real play took 108.7 s in all', () => {
    let longest = 0
    for (const big of [false, true]) {
      for (const pause of [0, 30]) {
        const r = run(big, pause)
        const seg: Record<string, number> = {
          'start -> flag 43': r.parts['1a'],
          '43 -> flag 68': r.parts['1b'],
          '68 -> flag 85': r.parts['2'],
          '85 -> flag 105': r.parts['3'],
          '105 -> flag 134': r.parts['4'],
          '134 -> bell': r.parts['5'] + r.parts.bell,
        }
        for (const [name, f] of Object.entries(seg)) {
          const s = f / 60
          expect(s, `${big ? 'Super' : 'small'} pause ${pause}: ${name} is ${s.toFixed(1)} s`).toBeLessThan(45)
          longest = Math.max(longest, s)
        }
      }
    }
    expect(longest).toBeCloseTo(8.6, 1)
  })
})
