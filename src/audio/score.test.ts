import { describe, expect, it } from 'vitest'
import { artKitFor } from '../levels/art-kit.ts'
import { findLevel, LEVEL_CATALOGUE } from '../levels/catalogue.ts'
import { TEST_ROOMS } from '../levels/test-rooms.ts'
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
  MUSIC_TRACKS,
  musicTrackFor,
  renderBossMusic,
  renderEndingMusic,
  renderLoopPasses,
  renderMusic,
  renderPasses,
  renderWorld2Music,
  scoreVoices,
  WORLD2_BARS,
  WORLD2_EIGHTHS_PER_BAR,
  WORLD2_HARMONY,
  WORLD2_LOOP_SECONDS,
  WORLD2_MELODY,
  world2ScoreVoices,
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
    // World 2's boss and set piece keep the world-1 loop they play today.
    expect(musicTrackFor('2-B', artKitFor('2-B')?.name)).toBe('world-1')
    expect(musicTrackFor('2-S', artKitFor('2-S')?.name)).toBe('world-1')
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

describe('world 2 music', () => {
  it('is a 32-bar 6/8 loop, and the melody and harmony fill every bar exactly', () => {
    expect(WORLD2_BARS).toBeGreaterThanOrEqual(16)
    expect(WORLD2_EIGHTHS_PER_BAR).toBe(6)
    expect(WORLD2_MELODY).toHaveLength(WORLD2_BARS)
    for (const [i, bar] of WORLD2_MELODY.entries()) {
      expect(bar.reduce((sum, [, len]) => sum + len, 0), `bar ${i + 1}`).toBe(WORLD2_EIGHTHS_PER_BAR)
    }
    expect(WORLD2_HARMONY).toHaveLength(WORLD2_BARS)
    expect(WORLD2_LOOP_SECONDS).toBe(40)
    expect(Number.isInteger(WORLD2_LOOP_SECONDS * RATE)).toBe(true)
  })

  it('wraps seamlessly: the folded loop equals the steady-state second pass, sample for sample', () => {
    const voices = world2ScoreVoices()
    const loop = Math.round(WORLD2_LOOP_SECONDS * RATE)
    const folded = foldTail(renderLoopPasses(voices, WORLD2_LOOP_SECONDS, RATE, 1), loop)
    const twoPasses = renderLoopPasses(voices, WORLD2_LOOP_SECONDS, RATE, 2)
    let worst = 0
    for (let i = 0; i < loop; i++) worst = Math.max(worst, Math.abs(folded[i] - twoPasses[loop + i]))
    expect(worst).toBeLessThanOrEqual(1e-6)
  })

  it('the seam check catches a hard cut: without the fold the wrap differs from a second pass', () => {
    const voices = world2ScoreVoices()
    const loop = Math.round(WORLD2_LOOP_SECONDS * RATE)
    const cut = renderLoopPasses(voices, WORLD2_LOOP_SECONDS, RATE, 1).slice(0, loop)
    const twoPasses = renderLoopPasses(voices, WORLD2_LOOP_SECONDS, RATE, 2)
    let worst = 0
    for (let i = 0; i < loop; i++) worst = Math.max(worst, Math.abs(cut[i] - twoPasses[loop + i]))
    expect(worst).toBeGreaterThan(0.01)
  })

  it('plays in every bar: no bar of the loop falls below RMS 0.05', () => {
    const music = renderWorld2Music(RATE)
    const perBar = music.length / WORLD2_BARS
    for (let bar = 0; bar < WORLD2_BARS; bar++) {
      expect(rms(music, Math.round(bar * perBar), Math.round((bar + 1) * perBar)), `bar ${bar + 1}`).toBeGreaterThanOrEqual(0.05)
    }
  })

  it('is scaled to its headroom peak, one loop long, and is not world 1', () => {
    const music = renderWorld2Music(RATE)
    expect(music).toHaveLength(Math.round(WORLD2_LOOP_SECONDS * RATE))
    expect(peak(music)).toBeCloseTo(MUSIC_PEAK, 5)
    const world = renderMusic(RATE)
    expect(music.length).not.toBe(world.length)
    const notes = (v: readonly { freq: number }[]): string => v.map((x) => Math.round(x.freq)).join(',')
    expect(notes(world2ScoreVoices())).not.toBe(notes(scoreVoices()))
  })

  it('is selected by the Brasswater Harbour art kit, not by a level id or list entry', () => {
    expect(MUSIC_TRACKS).toContain('world-2')
    // The harbour room declares the kit and plays the harbour track — never World 1's.
    expect(artKitFor('test-harbour')?.name).toBe('brasswater-harbour')
    expect(musicTrackFor('test-harbour', artKitFor('test-harbour')?.name)).toBe('world-2')
    expect(musicTrackFor('test-harbour', artKitFor('test-harbour')?.name)).not.toBe('world-1')
    // A meadow room and a World 1 level never play the harbour track.
    expect(artKitFor('test-meadow')?.name).toBe('windmill-meadows')
    expect(musicTrackFor('test-meadow', artKitFor('test-meadow')?.name)).toBe('world-1')
    expect(musicTrackFor('1-1', artKitFor('1-1')?.name)).not.toBe('world-2')
    expect(musicTrackFor('1-1', artKitFor('1-1')?.name)).toBe('world-1')
    // A future level with the harbour kit gets the harbour track with no list entry and no kit's name
    // in the audio layer: only the kit name the caller passes decides.
    expect(findLevel('future-harbour-level')).toBeUndefined()
    expect(musicTrackFor('future-harbour-level', 'brasswater-harbour')).toBe('world-2')
    // World 2's ordinary levels keep what they play today, and the Baron keeps the boss theme.
    for (const id of ['2-1', '2-2', '2-3', '2-4']) {
      expect(musicTrackFor(id, artKitFor(id)?.name), id).toBe('world-1')
    }
    expect(musicTrackFor('1-B', artKitFor('1-B')?.name)).toBe('boss')
    for (const level of LEVEL_CATALOGUE) {
      if (level.id === '1-B') continue
      expect(musicTrackFor(level.id, level.artKit?.name), level.id).toBe('world-1')
    }
    for (const room of TEST_ROOMS) {
      const want = room.artKit?.name === 'brasswater-harbour' ? 'world-2' : 'world-1'
      expect(musicTrackFor(room.id, room.artKit?.name), room.id).toBe(want)
    }
  })
})
