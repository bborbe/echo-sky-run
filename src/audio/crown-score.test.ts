import { describe, expect, it } from 'vitest'
import { LEVEL_CATALOGUE } from '../levels/catalogue.ts'
import { TEST_ROOMS } from '../levels/test-rooms.ts'
import {
  CROWN_BEATS_PER_BAR, CROWN_SOURCES, CROWN_STEPS_PER_BAR, CROWN_VERSIONS, crownLoopSeconds, crownVoices, FIVE_TO_SUNSET, renderCrownMusic,
} from './crown-score.ts'
import { MUSIC_PEAK, MUSIC_SAMPLE_RATE, musicTrackFor, renderLoopPasses, renderMusic, renderThunderShiftMusic, renderWorld2Music, roundOff, type Tune } from './score.ts'
import { peak, rms } from './synth.ts'

const RATE = 8000
/** World 4's track, midway between the other worlds' in perceived loudness (LUFS), is what these are set to. */
const reference = rms(renderThunderShiftMusic(RATE))

/** A tune's sung notes as [half steps from its first note, start, length], the last two in crown steps. */
function sung(tune: Tune, stretch: number): number[][] {
  const notes: number[][] = []
  let at = 0
  for (const [note, len] of tune.flat()) {
    if (note !== null) notes.push([note, at * stretch, len * stretch])
    at += len
  }
  return notes
}

describe.each(CROWN_VERSIONS.map((version) => ({ title: version.title, version })))('World 5’s music: $title', ({ version }) => {
  const seconds = crownLoopSeconds(version)
  const loop = Math.round(seconds * RATE)
  const music = renderCrownMusic(version, RATE)
  const beat = 60 / version.bpm

  it('is a waltz of 30 s on an exact sample grid, and every line fills every bar exactly', () => {
    expect(CROWN_BEATS_PER_BAR).toBe(3)
    expect(seconds).toBeCloseTo(30, 9)
    for (const rate of [RATE, MUSIC_SAMPLE_RATE]) expect(renderCrownMusic(version, rate)).toHaveLength(30 * rate)
    expect(version.harmony).toHaveLength(version.bars)
    for (const line of [version.melody, ...(version.memories ? [version.memories] : [])]) {
      expect(line).toHaveLength(version.bars)
      for (const [i, bar] of line.entries()) expect(bar.reduce((sum, [, len]) => sum + len, 0), `bar ${i + 1}`).toBe(CROWN_STEPS_PER_BAR)
    }
  })

  it('brings back two bars of each earlier world’s tune, note for note in its own rhythm', () => {
    expect(version.quotes).toHaveLength(4)
    for (const [i, { bar, shift }] of version.quotes.entries()) {
      const { tune, stretch } = CROWN_SOURCES[i]
      const played = sung((version.memories ?? version.melody).slice(bar, bar + 2), 1)
      const source = sung(tune, stretch).slice(0, played.length).map(([note, at, len]) => [note + shift, at, len])
      expect(played.length, `world ${i + 1}`).toBeGreaterThanOrEqual(6)
      expect(played, `world ${i + 1}`).toEqual(source)
    }
  })

  it('ticks on every beat, but for the bars in which the clock stands still', () => {
    const ticks = new Set(version.parts().clock.map((v) => Math.round((v.at / beat) * 2) / 2))
    for (let b = 0; b < version.bars * CROWN_BEATS_PER_BAR; b++) {
      expect(ticks.has(b), `beat ${b + 1}`).toBe(!version.still.includes(Math.floor(b / CROWN_BEATS_PER_BAR)))
    }
  })

  it('wraps seamlessly, and the check catches a hard cut', () => {
    const second = renderLoopPasses(crownVoices(version), seconds, RATE, 2).subarray(loop, loop * 2)
    const cut = renderLoopPasses(crownVoices(version), seconds, RATE, 1).subarray(0, loop)
    const worst = (played: (i: number) => number): number => {
      let max = 0
      for (let i = 0; i < loop; i++) max = Math.max(max, Math.abs(played(i) - roundOff(second[i] * version.level)))
      return max
    }
    expect(worst((i) => music[i])).toBeLessThanOrEqual(1e-6)
    expect(worst((i) => roundOff(cut[i] * version.level))).toBeGreaterThan(0.002)
    // No click: the step over the wrap is an ordinary one, well under the loop's largest.
    let largest = 0
    for (let i = 1; i < loop; i++) largest = Math.max(largest, Math.abs(music[i] - music[i - 1]))
    expect(Math.abs(music[0] - music[loop - 1])).toBeLessThan(largest / 4)
  })

  it('does not clip, plays in every bar, and is within 1.5 dB of World 4’s track', () => {
    expect(peak(music)).toBeLessThanOrEqual(MUSIC_PEAK)
    for (let bar = 0; bar < version.bars; bar++) {
      const [from, to] = [bar, bar + 1].map((b) => Math.round((b * loop) / version.bars))
      expect(rms(music, from, to), `bar ${bar + 1}`).toBeGreaterThanOrEqual(0.05)
    }
    expect(Math.abs(20 * Math.log10(rms(music) / reference))).toBeLessThan(1.5)
  })

  it('leaves the Echo’s own band alone: nothing sung for longer than a beat reaches 1.5 kHz', () => {
    const long = Object.values(version.parts()).flat().filter((v) => v.wave !== 'noise' && v.dur > beat && (v.sustain ?? 1) > 0)
    expect(long.length).toBeGreaterThan(0)
    expect(Math.max(...long.map((v) => v.freq))).toBeLessThan(1500)
  })
})

describe('the three versions', () => {
  it('differ in tempo, in length by bars, and in their tunes', () => {
    expect(new Set(CROWN_VERSIONS.map((v) => v.title)).size).toBe(3)
    expect(new Set(CROWN_VERSIONS.map((v) => v.bpm)).size).toBe(3)
    // The first four bars as steps from the first note: no version is another one moved or sped up.
    const opening = (tune: Tune): string => { const notes = sung(tune.slice(0, 4), 1); return notes.map(([note]) => note - notes[0][0]).join(',') }
    expect(new Set(CROWN_VERSIONS.map((v) => opening(v.melody))).size).toBe(3)
    expect(FIVE_TO_SUNSET.still).toEqual([FIVE_TO_SUNSET.bars - 1])
  })

  it('are played by no level yet', () => {
    for (const it of [...LEVEL_CATALOGUE, ...TEST_ROOMS]) expect(musicTrackFor(it.id, it.music), it.id).not.toMatch(/crown|world-5/)
    // Known positive for the loudness reference: the worlds themselves lie within 2 dB of it.
    for (const world of [renderMusic(RATE), renderWorld2Music(RATE)]) expect(Math.abs(20 * Math.log10(rms(world) / reference))).toBeLessThan(2)
  })
})
