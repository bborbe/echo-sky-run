import { describe, expect, it } from 'vitest'
import { LEVEL_CATALOGUE } from '../levels/catalogue.ts'
import { TEST_ROOMS } from '../levels/test-rooms.ts'
import { EXTRA_TRACKS } from './bank.ts'
import { renderFerrierMusic } from './ferrier-score.ts'
import { MUSIC_PEAK, musicTrackFor, renderBossMusic, renderLoopPasses, roundOff, roundTrack, THUNDER_BPM, THUNDER_MELODY, THUNDER_STEPS_PER_BAR } from './score.ts'
import { renderStormwrightMusic, SHIFT_BARS, SHIFT_BPM, SHIFT_HARMONY, SHIFT_LEVEL, SHIFT_LOOP_SECONDS, SHIFT_MELODY, stormwrightVoices } from './stormwright-score.ts'
import { peak, rms } from './synth.ts'

const RATE = 8000
const music = renderStormwrightMusic(RATE)
const loop = Math.round(SHIFT_LOOP_SECONDS * RATE)

describe('the Stormwright’s music', () => {
  it('fills its bars exactly, and loops after 40 s or more', () => {
    expect(SHIFT_MELODY).toHaveLength(SHIFT_BARS)
    expect(SHIFT_HARMONY).toHaveLength(SHIFT_BARS * 2)
    for (const [i, bar] of SHIFT_MELODY.entries()) expect(bar.reduce((sum, [, len]) => sum + len, 0), `bar ${i + 1}`).toBe(THUNDER_STEPS_PER_BAR)
    expect(SHIFT_LOOP_SECONDS).toBeGreaterThanOrEqual(40)
    expect(music).toHaveLength(loop)
  })

  it('is World 4’s tune, note for note, only faster', () => {
    expect(SHIFT_MELODY.slice(0, 8)).toEqual(THUNDER_MELODY.slice(0, 8))
    expect(SHIFT_MELODY.slice(12, 20)).toEqual(THUNDER_MELODY.slice(8, 16))
    expect(SHIFT_MELODY.slice(24)).toEqual(THUNDER_MELODY.slice(16, 24))
    expect(SHIFT_BPM).toBeGreaterThan(THUNDER_BPM)
  })

  it('wraps seamlessly, and the check catches a hard cut', () => {
    const passes = (n: number) => renderLoopPasses(stormwrightVoices(), SHIFT_LOOP_SECONDS, RATE, n)
    const second = passes(2).subarray(loop, loop * 2)
    const cut = passes(1).subarray(0, loop)
    const worst = (played: (i: number) => number): number => {
      let max = 0
      for (let i = 0; i < loop; i++) max = Math.max(max, Math.abs(played(i) - roundOff(second[i] * SHIFT_LEVEL)))
      return max
    }
    expect(worst((i) => music[i])).toBeLessThanOrEqual(1e-6)
    expect(worst((i) => roundOff(cut[i] * SHIFT_LEVEL))).toBeGreaterThan(0.002)
  })

  it('plays in every bar, does not clip, and is about as loud as the other bosses', () => {
    for (let bar = 0; bar < SHIFT_BARS; bar++) {
      const [from, to] = [bar, bar + 1].map((b) => Math.round((b * loop) / SHIFT_BARS))
      expect(rms(music, from, to), `bar ${bar + 1}`).toBeGreaterThanOrEqual(0.05)
    }
    expect(peak(music)).toBeLessThanOrEqual(MUSIC_PEAK)
    for (const other of [renderBossMusic(RATE), renderFerrierMusic(RATE)]) {
      const ratio = rms(music) / rms(other)
      expect(ratio).toBeGreaterThan(0.8)
      expect(ratio).toBeLessThan(1.25)
    }
  })

  it('is 4-B’s and its room’s alone, in all three rounds', () => {
    const asking = [...LEVEL_CATALOGUE, ...TEST_ROOMS].filter((it) => musicTrackFor(it.id, it.music) === 'stormwright')
    expect(asking.map((it) => it.id)).toEqual(['4-B', 'test-stormwright'])
    expect([0, 1, 2, undefined].map((round) => roundTrack('stormwright', round))).toEqual(Array(4).fill('stormwright'))
    expect(Object.keys(EXTRA_TRACKS)).toContain('stormwright')
  })
})
