import { describe, expect, it } from 'vitest'
import {
  answerTune, CROWN_SOURCES, CROWN_STEPS_PER_BEAT, crownLoopSeconds, crownRowSteps, crownVoices, LOOSE_SPRINGS, renderCrownMusic,
} from './crown-score.ts'
import { MUSIC_PEAK, MUSIC_SAMPLE_RATE, renderLoopPasses, renderMusic, renderThunderShiftMusic, renderWorld2Music, roundOff, type Tune } from './score.ts'
import { peak, rms } from './synth.ts'

const RATE = 8000
/** World 4's track, midway between the other worlds' in perceived loudness (LUFS), is what this is set to. */
const reference = rms(renderThunderShiftMusic(RATE))
const pitches = (tune: Tune): number[] => tune.flat().flatMap(([note]) => (note === null ? [] : [note]))

describe('World 5’s music: Loose Springs', () => {
  const version = LOOSE_SPRINGS
  const seconds = crownLoopSeconds(version)
  const loop = Math.round(seconds * RATE)
  const music = renderCrownMusic(version, RATE)
  const beat = 60 / version.bpm

  it('is a loop of about 30 s on an exact sample grid, and the tune fills every bar exactly', () => {
    expect(seconds).toBeGreaterThanOrEqual(30)
    expect(seconds).toBeLessThanOrEqual(32)
    for (const rate of [RATE, MUSIC_SAMPLE_RATE]) expect(Math.abs(seconds * rate - Math.round(seconds * rate))).toBeLessThan(1e-6)
    expect(music).toHaveLength(loop)
    const row = crownRowSteps(version)
    expect(Number.isInteger((version.beatsPerBar * CROWN_STEPS_PER_BEAT) / row)).toBe(true)
    expect(version.melody).toHaveLength(version.harmony.length)
    for (const [i, notes] of version.melody.entries()) expect(notes.reduce((sum, [, len]) => sum + len, 0), `row ${i + 1}`).toBe(row)
  })

  it('starts its tune at once, and lets each earlier world answer once with the opening notes of its own', () => {
    expect(version.melody[0][0][0]).not.toBeNull()
    expect(version.answers.map((a) => a.world).sort()).toEqual([1, 2, 3, 4])
    for (const answer of version.answers) {
      const played = pitches(answerTune(answer))
      expect(played.length, `world ${answer.world}`).toBeGreaterThanOrEqual(5)
      expect(played, `world ${answer.world}`).toEqual(pitches(CROWN_SOURCES[answer.world - 1]).slice(0, played.length).map((note) => note + answer.shift))
    }
  })

  it('ticks on every beat and never between, while bass and drums keep every bar moving', () => {
    const parts = version.parts()
    const beats = version.bars * version.beatsPerBar
    const ticks = [...new Set(parts.clock.map((v) => +(v.at / beat).toFixed(6)))].sort((a, b) => a - b)
    expect(ticks).toEqual(Array.from({ length: beats }, (_, b) => b))
    for (const [name, voices] of [['bass', parts.bass], ['drums', parts.drums]] as const) {
      const starts = new Set(voices.map((v) => +(v.at / beat).toFixed(6)))
      for (let bar = 0; bar < version.bars; bar++) {
        expect(starts.has(bar * version.beatsPerBar), `${name}, bar ${bar + 1}`).toBe(true)
        expect([...starts].filter((at) => at >= bar * version.beatsPerBar && at < (bar + 1) * version.beatsPerBar).length, `${name}, bar ${bar + 1}`).toBeGreaterThanOrEqual(name === 'bass' && bar !== 15 ? 2 : 1)
      }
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

  it('leaves the Echo’s own band alone: nothing held for longer than a beat reaches 1.5 kHz', () => {
    const long = Object.values(version.parts()).flat().filter((v) => v.wave !== 'noise' && v.dur > beat && (v.sustain ?? 1) > 0)
    expect(long.length).toBeGreaterThan(0)
    expect(Math.max(...long.map((v) => v.freq))).toBeLessThan(1500)
  })

  it('reaches the top of its tune in its second part', () => {
    const second = Math.max(...pitches(version.melody.slice(16, 24)))
    expect(second).toBeGreaterThan(Math.max(...pitches([...version.melody.slice(0, 16), ...version.melody.slice(24)])))
  })

  it('has its own tune, not World 1’s', () => {
    const steps = (tune: Tune): string => pitches(tune).slice(0, 8).map((note, _, all) => note - all[0]).join(',')
    expect(steps(LOOSE_SPRINGS.melody)).not.toBe(steps(CROWN_SOURCES[0]))
    // Known positive for the loudness reference: the worlds themselves lie within 2 dB of it.
    for (const world of [renderMusic(RATE), renderWorld2Music(RATE)]) expect(Math.abs(20 * Math.log10(rms(world) / reference))).toBeLessThan(2)
  })
})
