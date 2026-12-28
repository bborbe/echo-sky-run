import { describe, expect, it } from 'vitest'
import { LEVEL_CATALOGUE } from '../levels/catalogue.ts'
import { findTestRoom, TEST_ROOMS } from '../levels/test-rooms.ts'
import { EXTRA_TRACKS } from './bank.ts'
import { LOOSE_SPRINGS, renderLooseSpringsMusic } from './crown-score.ts'
import { renderDepartureMusic } from './departure-score.ts'
import { renderFerrierChaseMusic, renderFerrierMusic } from './ferrier-score.ts'
import {
  MELODY, MUSIC_PEAK, MUSIC_SAMPLE_RATE, musicTrackFor, PRISM_MELODY, renderBossMusic, renderEndingMusic,
  renderHeavyLiftingMusic, renderLoopPasses, renderMusic, renderPrismMusic, renderThunderShiftMusic, renderWorld2Music, roundOff,
  THUNDER_MELODY, WORLD2_MELODY, type Tune,
} from './score.ts'
import { renderStormwrightMusic } from './stormwright-score.ts'
import { peak, rms } from './synth.ts'
import {
  renderThirteenthMusic, THIRTEENTH_BARS, THIRTEENTH_BEATS_PER_BAR, THIRTEENTH_BPM, THIRTEENTH_HOUR, THIRTEENTH_LOOP_SECONDS,
  THIRTEENTH_STEPS_PER_BAR, thirteenthVoices,
} from './thirteenth-score.ts'

const RATE = 8000
/** The all-tracks comparison renders twelve earlier loops, so it samples every one of them at a lower rate. */
const DIFF_RATE = 2000
const LOOP = Math.round(THIRTEENTH_LOOP_SECONDS * RATE)
const DIFF_LOOP = Math.round(THIRTEENTH_LOOP_SECONDS * DIFF_RATE)
const BEAT = 60 / THIRTEENTH_BPM
const world = rms(renderMusic(RATE))
const pitches = (tune: Tune): number[] => tune.flat().flatMap(([note]) => (note === null ? [] : [note]))
const windows = (tune: Tune, n: number): string[] => {
  const p = pitches(tune)
  return p.slice(0, p.length - n + 1).map((_, i) => p.slice(i, i + n).map((x) => x - p[i]).join(','))
}

// Everything that renders a whole loop is built once, here: a test body is limited to 5 s, and twelve
// earlier tracks plus the piece would not fit in one.
const MUSIC = renderThirteenthMusic(RATE)
const DIFF = renderThirteenthMusic(DIFF_RATE)
/** The track rendered the way the bank delivers it, at the game's own sample rate. */
const PROD = EXTRA_TRACKS['thirteenth-hour']()
const EARLIER: Record<string, Float32Array> = {
  'world-1': renderMusic(DIFF_RATE),
  'world-2': renderWorld2Music(DIFF_RATE),
  'heavy-lifting': renderHeavyLiftingMusic(DIFF_RATE),
  'last-departure': renderDepartureMusic(DIFF_RATE),
  'world-3': renderPrismMusic(DIFF_RATE),
  'world-4': renderThunderShiftMusic(DIFF_RATE),
  'world-5': renderLooseSpringsMusic(DIFF_RATE),
  boss: renderBossMusic(DIFF_RATE),
  ending: renderEndingMusic(DIFF_RATE),
  ferrier: renderFerrierMusic(DIFF_RATE),
  'ferrier-chase': renderFerrierChaseMusic(DIFF_RATE),
  stormwright: renderStormwrightMusic(DIFF_RATE),
}

/** The samples of two loops differ when most of the shorter one is not the other, sample for sample. */
function differs(one: Float32Array, other: Float32Array): boolean {
  const n = Math.min(one.length, other.length)
  let differing = 0
  for (let i = 0; i < n; i++) if (Math.abs(one[i] - other[i]) > 1e-3) differing++
  return differing > n / 2
}

/** The wrap seam, measured on the loop rendered at the comparison rate. */
const WRAP = (() => {
  const v = THIRTEENTH_HOUR
  const music = DIFF
  const second = renderLoopPasses(thirteenthVoices(v), THIRTEENTH_LOOP_SECONDS, DIFF_RATE, 2).subarray(DIFF_LOOP, DIFF_LOOP * 2)
  const cut = renderLoopPasses(thirteenthVoices(v), THIRTEENTH_LOOP_SECONDS, DIFF_RATE, 1).subarray(0, DIFF_LOOP)
  const worst = (played: (i: number) => number): number => {
    let max = 0
    for (let i = 0; i < DIFF_LOOP; i++) max = Math.max(max, Math.abs(played(i) - roundOff(second[i] * v.level)))
    return max
  }
  let largest = 0
  for (let i = 1; i < DIFF_LOOP; i++) largest = Math.max(largest, Math.abs(music[i] - music[i - 1]))
  return {
    steady: worst((i) => music[i]),
    cut: worst((i) => roundOff(cut[i] * v.level)),
    seam: Math.abs(music[0] - music[DIFF_LOOP - 1]),
    largest,
  }
})()

describe('the bonus world’s music: The Thirteenth Hour', () => {
  it('is a waltz in 3/4 at about 80 bpm, a 36 s loop on an exact sample grid', () => {
    expect(THIRTEENTH_BPM).toBe(80)
    expect(THIRTEENTH_BEATS_PER_BAR).toBe(3)
    expect(THIRTEENTH_BARS).toBe(16)
    expect(THIRTEENTH_LOOP_SECONDS).toBe(36)
    expect(THIRTEENTH_LOOP_SECONDS).toBeGreaterThanOrEqual(30)
    expect(THIRTEENTH_LOOP_SECONDS).toBeLessThanOrEqual(45)
    for (const rate of [RATE, MUSIC_SAMPLE_RATE]) expect(Math.abs(THIRTEENTH_LOOP_SECONDS * rate - Math.round(THIRTEENTH_LOOP_SECONDS * rate))).toBeLessThan(1e-6)
    const v = THIRTEENTH_HOUR
    expect(v.title).toBe('Snow Lullaby')
    expect(v.melody).toHaveLength(THIRTEENTH_BARS)
    expect(v.harmony).toHaveLength(THIRTEENTH_BARS)
    for (const [i, row] of v.melody.entries()) expect(row.reduce((sum, [, len]) => sum + len, 0), `bar ${i + 1}`).toBe(THIRTEENTH_STEPS_PER_BAR)
    expect(MUSIC).toHaveLength(LOOP)
    expect(DIFF).toHaveLength(DIFF_LOOP)
    // The bank delivers the loop at the game's own rate, one loop long.
    expect(PROD).toHaveLength(Math.round(THIRTEENTH_LOOP_SECONDS * MUSIC_SAMPLE_RATE))
  })

  it('has a music-box tune over a soft warm pad and no drums', () => {
    const parts = THIRTEENTH_HOUR.parts()
    expect(parts.melody.length, 'melody').toBeGreaterThan(0)
    expect(parts.pad.length, 'pad').toBeGreaterThan(0)
    expect(parts.bass.length, 'bass').toBeGreaterThan(0)
    // No drums: no noise voice, and every wave is a tone.
    const all = thirteenthVoices()
    expect(all.filter((x) => x.wave === 'noise'), 'noise').toHaveLength(0)
    for (const wave of new Set(all.map((x) => x.wave))) expect(['sine', 'triangle', 'saw'], wave).toContain(wave)
    // The pad is soft and warm: low-passed, breathing slowly, under every bar.
    expect(parts.pad.some((x) => x.lowpass !== undefined && x.lowpass <= 700), 'pad filter').toBe(true)
    for (const voice of parts.pad) {
      expect(voice.lowpass ?? 0, 'pad cutoff').toBeLessThanOrEqual(700)
      expect(voice.tremoloRate, 'pad breath').toBeGreaterThan(0)
      expect(voice.attack, 'pad attack').toBeGreaterThanOrEqual(0.2)
    }
    const padStarts = new Set(parts.pad.map((x) => Math.round(x.at / (BEAT * THIRTEENTH_BEATS_PER_BAR))))
    for (let b = 0; b < THIRTEENTH_BARS; b++) expect(padStarts.has(b), `pad bar ${b + 1}`).toBe(true)
    // Long held notes stay below 1.5 kHz, where the Echo's sounds begin.
    const long = all.filter((x) => x.dur > BEAT && (x.sustain ?? 1) > 0)
    expect(long.length, 'long notes').toBeGreaterThan(0)
    expect(Math.max(...long.map((x) => x.freq)), 'long note pitch').toBeLessThan(1500)
  })

  it('wraps seamlessly, and the check catches a hard cut', () => {
    expect(WRAP.steady, 'steady pass').toBeLessThanOrEqual(1e-6)
    expect(WRAP.cut, 'hard cut').toBeGreaterThan(0.002)
    // No click: the step over the wrap is an ordinary one, well under the loop's largest.
    expect(WRAP.seam, 'seam').toBeLessThan(WRAP.largest / 4)
  })

  it('does not clip, plays in every bar, and is about as loud as World 1’s track', () => {
    expect(peak(PROD)).toBeLessThanOrEqual(MUSIC_PEAK)
    expect(peak(MUSIC), 'peak').toBeLessThanOrEqual(MUSIC_PEAK)
    expect(peak(MUSIC), 'audible').toBeGreaterThan(0.3)
    for (let bar = 0; bar < THIRTEENTH_BARS; bar++) {
      const [from, to] = [bar, bar + 1].map((b) => Math.round((b * LOOP) / THIRTEENTH_BARS))
      expect(rms(MUSIC, from, to), `bar ${bar + 1}`).toBeGreaterThanOrEqual(0.05)
    }
    expect(Math.abs(20 * Math.log10(rms(MUSIC) / world)), 'loudness').toBeLessThan(1.5)
  })

  it('sounds different from every earlier track, sample for sample', () => {
    expect(Object.keys(EARLIER)).toHaveLength(12)
    for (const [id, samples] of Object.entries(EARLIER)) expect(differs(DIFF, samples), `vs ${id}`).toBe(true)
  })

  it('quotes no earlier melody', () => {
    const earlier: readonly Tune[] = [MELODY, WORLD2_MELODY, PRISM_MELODY, THUNDER_MELODY, LOOSE_SPRINGS.melody]
    const earlierWindows = new Set(earlier.flatMap((tune) => windows(tune, 6)))
    expect(THIRTEENTH_HOUR.melody[0][0][0], 'starts at once').not.toBeNull()
    for (const w of windows(THIRTEENTH_HOUR.melody, 6)) expect(earlierWindows.has(w), `quotes ${w}`).toBe(false)
  })

  it('is the look room’s track alone: rendered on demand, asked for by test-thirteenth-hour and by no other level or room', () => {
    expect(Object.keys(EXTRA_TRACKS)).toContain('thirteenth-hour')
    expect(EXTRA_TRACKS['thirteenth-hour']).toBeTypeOf('function')
    expect(findTestRoom('test-thirteenth-hour')?.music).toBe('thirteenth-hour')
    expect(musicTrackFor('test-thirteenth-hour', findTestRoom('test-thirteenth-hour')?.music)).toBe('thirteenth-hour')
    const asking = [...LEVEL_CATALOGUE, ...TEST_ROOMS].filter((it) => musicTrackFor(it.id, it.music) === 'thirteenth-hour')
    expect(asking.map((it) => it.id)).toEqual(['test-thirteenth-hour'])
  })
})
