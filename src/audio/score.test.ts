import { describe, expect, it } from 'vitest'
import { LEVEL_CATALOGUE } from '../levels/catalogue.ts'
import { TEST_ROOMS, findTestRoom } from '../levels/test-rooms.ts'
import {
  BARS,
  BOSS_BARS,
  BOSS_LOOP_SECONDS,
  bossScoreVoices,
  EIGHTHS_PER_BAR,
  ENDING_BARS,
  ENDING_LOOP_SECONDS,
  endingScoreVoices,
  foldTail,
  HARMONY,
  LOOP_SECONDS,
  loopSamples,
  MELODY,
  MUSIC_PEAK,
  MUSIC_SAMPLE_RATE,
  PRISM_A_BARS,
  PRISM_A_BEATS_PER_BAR,
  PRISM_A_CHORDS,
  PRISM_A_LOOP_SECONDS,
  PRISM_A_MELODY,
  PRISM_B_BARS,
  PRISM_B_BEATS_PER_BAR,
  PRISM_B_HARMONY,
  PRISM_B_LOOP_SECONDS,
  PRISM_B_MELODY,
  prismAVoices,
  prismBVoices,
  renderPrismMusicA,
  renderPrismMusicB,
  renderPrismPasses,
  MUSIC_TRACKS,
  musicTrackFor,
  renderBossMusic,
  renderEndingMusic,
  renderMusic,
  renderPasses,
  scoreVoices,
} from './score.ts'
import { peak, rms } from './synth.ts'

// A low rate keeps the two-pass render quick; the fold is exact at any rate where a pass is a whole
// number of samples.
const RATE = 8000

describe('world 1 music', () => {
  it('is at least 16 bars, and the melody and harmony fill every bar exactly', () => {
    expect(BARS).toBeGreaterThanOrEqual(16)
    expect(MELODY).toHaveLength(BARS)
    for (const [i, bar] of MELODY.entries()) {
      expect(bar.reduce((sum, [, len]) => sum + len, 0), `bar ${i + 1}`).toBe(EIGHTHS_PER_BAR)
    }
    expect(HARMONY).toHaveLength(BARS * 2)
    expect(LOOP_SECONDS).toBe(32)
    expect(Number.isInteger(LOOP_SECONDS * RATE)).toBe(true)
  })

  it('wraps seamlessly: the folded loop equals the steady-state second pass, sample for sample', () => {
    const voices = scoreVoices()
    const loop = loopSamples(RATE)
    const folded = foldTail(renderPasses(voices, RATE, 1), loop)
    const twoPasses = renderPasses(voices, RATE, 2)
    let worst = 0
    for (let i = 0; i < loop; i++) worst = Math.max(worst, Math.abs(folded[i] - twoPasses[loop + i]))
    expect(worst).toBeLessThanOrEqual(1e-6)
  })

  it('the seam check catches a hard cut: without the fold the wrap differs from a second pass', () => {
    // Known positive for the probe above: a loop that just drops its tail must fail it.
    const voices = scoreVoices()
    const loop = loopSamples(RATE)
    const cut = renderPasses(voices, RATE, 1).slice(0, loop)
    const twoPasses = renderPasses(voices, RATE, 2)
    let worst = 0
    for (let i = 0; i < loop; i++) worst = Math.max(worst, Math.abs(cut[i] - twoPasses[loop + i]))
    expect(worst).toBeGreaterThan(0.01)
  })

  it('plays in every bar: no bar of the loop falls below RMS 0.05', () => {
    const music = renderMusic(RATE)
    const perBar = music.length / BARS
    for (let bar = 0; bar < BARS; bar++) {
      expect(rms(music, Math.round(bar * perBar), Math.round((bar + 1) * perBar)), `bar ${bar + 1}`).toBeGreaterThanOrEqual(0.05)
    }
  })

  it('is scaled to its headroom peak and one loop long', () => {
    const music = renderMusic(RATE)
    expect(music).toHaveLength(loopSamples(RATE))
    expect(peak(music)).toBeCloseTo(MUSIC_PEAK, 5)
  })
})

describe('the boss theme and the track selection', () => {
  it('selects the boss track on the Baron level and the loop everywhere else', () => {
    expect(musicTrackFor('1-B')).toBe('boss')
    for (const level of LEVEL_CATALOGUE) {
      if (level.id === '1-B') continue
      expect(musicTrackFor(level.id), level.id).toBe('world-1')
    }
    expect(musicTrackFor('')).toBe('world-1')
  })

  it('is its own loop, eight bars long, and audible', () => {
    const boss = renderBossMusic(RATE)
    expect(BOSS_BARS).toBe(8)
    expect(boss).toHaveLength(Math.round(BOSS_LOOP_SECONDS * RATE))
    expect(peak(boss)).toBeCloseTo(MUSIC_PEAK, 5)
    expect(rms(boss, 0, boss.length)).toBeGreaterThanOrEqual(0.05)
  })

  it('sounds different from world 1: the two loops are not the same buffer', () => {
    const world = renderMusic(RATE)
    const boss = renderBossMusic(RATE)
    expect(boss.length).not.toBe(world.length)
    const n = Math.min(world.length, boss.length)
    let differ = 0
    for (let i = 0; i < n; i++) if (Math.abs(world[i] - boss[i]) > 1e-6) differ++
    expect(differ).toBeGreaterThan(n / 2)
  })
})

describe('the ending theme', () => {
  it('is a third track, its own loop, eight bars long and audible', () => {
    expect(MUSIC_TRACKS).toContain('ending')
    const ending = renderEndingMusic(RATE)
    expect(ENDING_BARS).toBe(8)
    expect(ending).toHaveLength(Math.round(ENDING_LOOP_SECONDS * RATE))
    expect(peak(ending)).toBeCloseTo(MUSIC_PEAK, 5)
    expect(rms(ending, 0, ending.length)).toBeGreaterThanOrEqual(0.05)
  })

  it('has a non-empty note sequence that differs from the boss track', () => {
    const ending = endingScoreVoices()
    const boss = bossScoreVoices()
    expect(ending.length).toBeGreaterThan(0)
    // The note pitches, in order, are not the boss's — a reused boss track under a new id fails.
    const notes = (v: readonly { freq: number }[]): string => v.map((x) => Math.round(x.freq)).join(',')
    expect(notes(ending)).not.toBe(notes(boss))
  })
})

describe('world 3 music', () => {
  const versions = [
    {
      name: 'A',
      render: renderPrismMusicA,
      voices: prismAVoices,
      loop: PRISM_A_LOOP_SECONDS,
      bars: PRISM_A_BARS,
      beats: PRISM_A_BEATS_PER_BAR,
      melody: PRISM_A_MELODY,
      harmony: PRISM_A_CHORDS,
    },
    {
      name: 'B',
      render: renderPrismMusicB,
      voices: prismBVoices,
      loop: PRISM_B_LOOP_SECONDS,
      bars: PRISM_B_BARS,
      beats: PRISM_B_BEATS_PER_BAR,
      melody: PRISM_B_MELODY,
      harmony: PRISM_B_HARMONY,
    },
  ]

  it('both versions are bar-complete loops on an exact sample grid', () => {
    for (const v of versions) {
      expect(v.bars, v.name).toBeGreaterThanOrEqual(8)
      expect(v.melody, v.name).toHaveLength(v.bars)
      for (const [i, bar] of v.melody.entries()) {
        expect(bar.reduce((sum, [, len]) => sum + len, 0), `${v.name} bar ${i + 1}`).toBe(v.beats)
      }
      expect(v.harmony, v.name).toHaveLength(v.bars)
      expect(Number.isInteger(v.loop * RATE), `${v.name} at ${RATE}`).toBe(true)
      expect(Number.isInteger(v.loop * MUSIC_SAMPLE_RATE), `${v.name} at ${MUSIC_SAMPLE_RATE}`).toBe(true)
    }
  })

  it('each version renders without clipping and is not silent', () => {
    for (const v of versions) {
      const music = v.render(RATE)
      expect(music, v.name).toHaveLength(Math.round(v.loop * RATE))
      expect(peak(music), v.name).toBeCloseTo(MUSIC_PEAK, 5)
      expect(peak(music), v.name).toBeLessThanOrEqual(1)
      expect(rms(music, 0, music.length), v.name).toBeGreaterThanOrEqual(0.05)
    }
  })

  it('each version is about as loud as the World 1 track', () => {
    const world = rms(renderMusic(RATE), 0, Math.round(LOOP_SECONDS * RATE))
    for (const v of versions) {
      const music = v.render(RATE)
      const ratio = rms(music, 0, music.length) / world
      expect(ratio, `${v.name} loudness ratio`).toBeGreaterThan(0.75)
      expect(ratio, `${v.name} loudness ratio`).toBeLessThan(1.25)
    }
  })

  it('wraps seamlessly: the folded loop equals the steady-state second pass, sample for sample', () => {
    for (const v of versions) {
      const voices = v.voices()
      const loop = Math.round(v.loop * RATE)
      const folded = foldTail(renderPrismPasses(voices, v.loop, RATE, 1), loop)
      const twoPasses = renderPrismPasses(voices, v.loop, RATE, 2)
      let worst = 0
      for (let i = 0; i < loop; i++) worst = Math.max(worst, Math.abs(folded[i] - twoPasses[loop + i]))
      expect(worst, v.name).toBeLessThanOrEqual(1e-6)
    }
  })

  it('the seam check catches a hard cut: without the fold the wrap differs from a second pass', () => {
    for (const v of versions) {
      const voices = v.voices()
      const loop = Math.round(v.loop * RATE)
      const cut = renderPrismPasses(voices, v.loop, RATE, 1).slice(0, loop)
      const twoPasses = renderPrismPasses(voices, v.loop, RATE, 2)
      let worst = 0
      for (let i = 0; i < loop; i++) worst = Math.max(worst, Math.abs(cut[i] - twoPasses[loop + i]))
      // Both loops ring across the seam; the quietest tail (B's short glass bell) is still ~5e-3.
      expect(worst, v.name).toBeGreaterThan(0.002)
    }
  })

  it('the loop point has no click: the wrap step is no larger than an ordinary sample step', () => {
    for (const v of versions) {
      const music = v.render(RATE)
      const seam = Math.abs(music[0] - music[music.length - 1])
      let largestStep = 0
      for (let i = 1; i < music.length; i++) largestStep = Math.max(largestStep, Math.abs(music[i] - music[i - 1]))
      expect(seam, v.name).toBeLessThanOrEqual(0.01)
      expect(seam, v.name).toBeLessThanOrEqual(largestStep)
    }
  })

  it('the two versions are different loops, neither the World 1 track', () => {
    const a = renderPrismMusicA(RATE)
    const b = renderPrismMusicB(RATE)
    expect(a.length).not.toBe(b.length)
    expect(a.length).not.toBe(renderMusic(RATE).length)
    const notes = (v: readonly { freq: number }[]): string => v.map((x) => Math.round(x.freq)).join(',')
    expect(notes(prismAVoices())).not.toBe(notes(prismBVoices()))
  })

  it('is selected only by the Prism Hollow rooms: test-prism-a plays A, test-prism-b plays B, the rest keep their track', () => {
    expect(MUSIC_TRACKS).toContain('world-3-a')
    expect(MUSIC_TRACKS).toContain('world-3-b')
    expect(findTestRoom('test-prism-a')?.music).toBe('world-3-a')
    expect(findTestRoom('test-prism-b')?.music).toBe('world-3-b')
    expect(musicTrackFor('test-prism-a', findTestRoom('test-prism-a')?.music)).toBe('world-3-a')
    expect(musicTrackFor('test-prism-b', findTestRoom('test-prism-b')?.music)).toBe('world-3-b')
    expect(musicTrackFor('test-prism-a')).toBe('world-3-a')
    expect(musicTrackFor('test-prism-b')).toBe('world-3-b')
    for (const room of TEST_ROOMS) {
      const expected = room.id === 'test-prism-a' ? 'world-3-a' : room.id === 'test-prism-b' ? 'world-3-b' : 'world-1'
      expect(musicTrackFor(room.id, room.music), room.id).toBe(expected)
    }
    expect(musicTrackFor('1-B')).toBe('boss')
    expect(musicTrackFor('')).toBe('world-1')
    for (const level of LEVEL_CATALOGUE) {
      if (level.id === '1-B') continue
      expect(level.music, level.id).toBeUndefined()
      expect(musicTrackFor(level.id, level.music), level.id).toBe('world-1')
    }
  })
})
