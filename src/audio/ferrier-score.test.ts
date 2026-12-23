import { describe, expect, it } from 'vitest'
import { LEVEL_CATALOGUE } from '../levels/catalogue.ts'
import { TEST_ROOMS } from '../levels/test-rooms.ts'
import { EXTRA_TRACKS } from './bank.ts'
import {
  FERRIER_BARS, FERRIER_BPM, FERRIER_CHASE_BPM, FERRIER_CHASE_LEVEL, FERRIER_EIGHTHS_PER_BAR, FERRIER_LEVEL, ferrierBars, ferrierLoopSeconds,
  ferrierScoreVoices, renderFerrierChaseMusic, renderFerrierMusic,
} from './ferrier-score.ts'
import { MUSIC_PEAK, MUSIC_TRACKS, musicTrackFor, renderLoopPasses, renderWorld2Music, roundOff, roundTrack, WORLD2_BPM, WORLD2_MELODY } from './score.ts'
import { peak, rms } from './synth.ts'

const RATE = 8000
const TRACKS = [
  { name: 'ferrier', chase: false, bpm: FERRIER_BPM, level: FERRIER_LEVEL, music: renderFerrierMusic(RATE) },
  { name: 'ferrier-chase', chase: true, bpm: FERRIER_CHASE_BPM, level: FERRIER_CHASE_LEVEL, music: renderFerrierChaseMusic(RATE) },
] as const

describe.each(TRACKS)('the Ferrier’s music: $name', ({ chase, bpm, level, music }) => {
  const seconds = ferrierLoopSeconds(bpm)
  const loop = Math.round(seconds * RATE)

  it('fills all 32 bars exactly, and one of accordion and horn plays in each', () => {
    const bars = ferrierBars(chase)
    expect(bars).toHaveLength(FERRIER_BARS)
    for (const [i, bar] of bars.entries()) {
      for (const line of [bar.tune, bar.horn]) expect(line.reduce((sum, [, len]) => sum + len, 0), `bar ${i + 1}`).toBe(FERRIER_EIGHTHS_PER_BAR)
      expect([...bar.tune, ...bar.horn].some(([note]) => note !== null), `bar ${i + 1}`).toBe(true)
    }
  })

  it('is World 2’s tune: its first eight bars, and the first eight of its B part, note for note, only faster', () => {
    const tunes = ferrierBars(chase).map((bar) => bar.tune)
    expect(tunes.slice(0, 8)).toEqual(WORLD2_MELODY.slice(0, 8))
    expect(tunes.slice(16, 24)).toEqual(WORLD2_MELODY.slice(16, 24))
    expect(bpm).toBeGreaterThan(WORLD2_BPM)
  })

  it('wraps seamlessly, and the check catches a hard cut', () => {
    const passes = (n: number) => renderLoopPasses(ferrierScoreVoices(chase), seconds, RATE, n)
    const second = passes(2).subarray(loop, loop * 2)
    const cut = passes(1).subarray(0, loop)
    const worst = (played: (i: number) => number): number => {
      let max = 0
      for (let i = 0; i < loop; i++) max = Math.max(max, Math.abs(played(i) - roundOff(second[i] * level)))
      return max
    }
    expect(music).toHaveLength(loop)
    expect(worst((i) => music[i])).toBeLessThanOrEqual(1e-6)
    expect(worst((i) => roundOff(cut[i] * level))).toBeGreaterThan(0.002)
  })

  it('plays in every bar, does not clip, and is about as loud as World 2’s track', () => {
    const perBar = loop / FERRIER_BARS
    for (let bar = 0; bar < FERRIER_BARS; bar++) {
      expect(rms(music, Math.round(bar * perBar), Math.round((bar + 1) * perBar)), `bar ${bar + 1}`).toBeGreaterThanOrEqual(0.05)
    }
    expect(peak(music)).toBeLessThanOrEqual(MUSIC_PEAK)
    const ratio = rms(music) / rms(renderWorld2Music(RATE))
    expect(ratio).toBeGreaterThan(0.85)
    expect(ratio).toBeLessThan(1.15)
  })
})

describe('who plays it', () => {
  it('is the Ferrier’s room alone, and its last round turns to the chase', () => {
    const asking = [...LEVEL_CATALOGUE, ...TEST_ROOMS].filter((it) => musicTrackFor(it.id, it.music).startsWith('ferrier'))
    expect(asking.map((it) => [it.id, it.music])).toEqual([['2-B', 'ferrier'], ['test-ferrier', 'ferrier']])
    expect([0, 1, 2, undefined].map((round) => roundTrack('ferrier', round))).toEqual(['ferrier', 'ferrier', 'ferrier-chase', 'ferrier'])
    // Nobody else's track changes with a round, the Baron's third one included.
    for (const track of MUSIC_TRACKS) if (track !== 'ferrier') expect(roundTrack(track, 2)).toBe(track)
  })

  it('is rendered on demand, both tracks', () => {
    expect(Object.keys(EXTRA_TRACKS)).toEqual(expect.arrayContaining(['ferrier', 'ferrier-chase']))
  })
})
