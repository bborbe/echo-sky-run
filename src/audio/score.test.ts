import { describe, expect, it } from 'vitest'
import { LEVEL_CATALOGUE, findLevel } from '../levels/catalogue.ts'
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
  HEAVY_LIFTING_BPM,
  HEAVY_LIFTING_LOOP_SECONDS,
  LOOP_SECONDS,
  loopSamples,
  MELODY,
  MUSIC_PEAK,
  MUSIC_SAMPLE_RATE,
  PRISM_BARS,
  PRISM_BEATS_PER_BAR,
  PRISM_HARMONY,
  PRISM_LOOP_SECONDS,
  PRISM_MELODY,
  prismVoices,
  renderPrismMusic,
  renderPrismPasses,
  MUSIC_TRACKS,
  musicTrackFor,
  renderBossMusic,
  renderThunderShiftMusic,
  renderEndingMusic,
  renderHeavyLiftingMusic,
  roundOff,
  renderMusic,
  renderPasses,
  renderLoopPasses,
  renderWorld2Music,
  scoreVoices,
  THUNDER_BARS,
  THUNDER_HARMONY,
  THUNDER_LEVEL,
  THUNDER_LOOP_SECONDS,
  THUNDER_MELODY,
  THUNDER_STEPS_PER_BAR,
  thunderShiftVoices,
  WORLD2_BARS,
  WORLD2_BPM,
  WORLD2_EIGHTHS_PER_BAR,
  WORLD2_HARMONY,
  WORLD2_LOOP_SECONDS,
  WORLD2_MELODY,
  world2ScoreVoices,
} from './score.ts'
import {
  DEPARTURE_BARS,
  DEPARTURE_BPM,
  DEPARTURE_EIGHTHS_PER_BAR,
  DEPARTURE_FAREWELL,
  DEPARTURE_HARMONY,
  DEPARTURE_LEVEL,
  DEPARTURE_LOOP_SECONDS,
  DEPARTURE_MELODY,
  departureScoreVoices,
  renderDepartureMusic,
} from './departure-score.ts'
import { EXTRA_TRACKS } from './bank.ts'
import { renderLooseSpringsMusic } from './crown-score.ts'
import { peak, rms, type Voice } from './synth.ts'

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
  const music = renderPrismMusic(RATE)
  const loop = Math.round(PRISM_LOOP_SECONDS * RATE)

  it('is a bar-complete loop of 51.2 s on an exact sample grid', () => {
    expect(PRISM_LOOP_SECONDS).toBeCloseTo(51.2, 9)
    expect(PRISM_BARS).toBeGreaterThanOrEqual(8)
    expect(PRISM_MELODY).toHaveLength(PRISM_BARS)
    for (const [i, bar] of PRISM_MELODY.entries()) {
      expect(bar.reduce((sum, [, len]) => sum + len, 0), `bar ${i + 1}`).toBe(PRISM_BEATS_PER_BAR)
    }
    expect(PRISM_HARMONY).toHaveLength(PRISM_BARS)
    for (const rate of [RATE, MUSIC_SAMPLE_RATE]) expect(Number.isInteger(PRISM_LOOP_SECONDS * rate), `at ${rate}`).toBe(true)
  })

  it('renders without clipping, and about as loud as the World 1 track', () => {
    expect(music).toHaveLength(loop)
    expect(peak(music)).toBeCloseTo(MUSIC_PEAK, 5)
    expect(peak(music)).toBeLessThanOrEqual(1)
    const own = rms(music, 0, music.length)
    expect(own).toBeGreaterThanOrEqual(0.05)
    const ratio = own / rms(renderMusic(RATE), 0, Math.round(LOOP_SECONDS * RATE))
    expect(ratio).toBeGreaterThan(0.75)
    expect(ratio).toBeLessThan(1.25)
  })

  it('wraps seamlessly, and the check catches a hard cut', () => {
    const second = renderPrismPasses(prismVoices(), PRISM_LOOP_SECONDS, RATE, 2).subarray(loop, loop * 2)
    const cut = renderPrismPasses(prismVoices(), PRISM_LOOP_SECONDS, RATE, 1).subarray(0, loop)
    const scale = MUSIC_PEAK / peak(second)
    const worst = (played: ArrayLike<number>, gain: number): number => {
      let max = 0
      for (let i = 0; i < loop; i++) max = Math.max(max, Math.abs(played[i] * gain - second[i] * scale))
      return max
    }
    // `music` is what the game plays. It is the steady-state second pass, sample for sample, at the
    // loop's own gain; a pass cut off at the loop point, its tail lost, is not.
    expect(worst(music, 1)).toBeLessThanOrEqual(1e-6)
    expect(worst(cut, scale)).toBeGreaterThan(0.002)
  })

  it('has no click at the loop point: the wrap step is no larger than an ordinary sample step', () => {
    const seam = Math.abs(music[0] - music[music.length - 1])
    let largestStep = 0
    for (let i = 1; i < music.length; i++) largestStep = Math.max(largestStep, Math.abs(music[i] - music[i - 1]))
    expect(seam).toBeLessThanOrEqual(0.01)
    expect(seam).toBeLessThanOrEqual(largestStep)
  })

  it('is World 3’s one track: `world-3`, asked for by the Prism Hollow rooms and 3-1 to 3-4 and 3-B, and by nothing else', () => {
    expect(MUSIC_TRACKS.filter((track) => track.startsWith('world-3'))).toEqual(['world-3'])
    expect(findTestRoom('test-prism-hollow')?.music).toBe('world-3')
    for (const room of TEST_ROOMS) {
      expect(musicTrackFor(room.id, room.music) === 'world-3', room.id).toBe(['test-cathedral', 'test-closing-time', 'test-keeper', 'test-leave-a-light', 'test-prism-hollow', 'test-reflections', 'test-warp-well'].includes(room.id))
    }
    expect(musicTrackFor('1-B')).toBe('boss')
    expect(musicTrackFor('')).toBe('world-1')
    for (const level of LEVEL_CATALOGUE) {
      expect(musicTrackFor(level.id, level.music) === 'world-3', level.id).toBe(['3-1', '3-2', '3-3', '3-4', '3-B'].includes(level.id))
    }
    // Shipped 3-1 to 3-4 and 3-B play the same track as their rooms.
    expect(musicTrackFor('3-B', findLevel('3-B')?.music)).toBe(musicTrackFor('test-keeper', findTestRoom('test-keeper')?.music))
    expect(musicTrackFor('3-1', findLevel('3-1')?.music)).toBe(musicTrackFor('test-leave-a-light', findTestRoom('test-leave-a-light')?.music))
    expect(musicTrackFor('3-2', findLevel('3-2')?.music)).toBe(musicTrackFor('test-closing-time', findTestRoom('test-closing-time')?.music))
    expect(musicTrackFor('3-3', findLevel('3-3')?.music)).toBe(musicTrackFor('test-reflections', findTestRoom('test-reflections')?.music))
    expect(musicTrackFor('3-4', findLevel('3-4')?.music)).toBe(musicTrackFor('test-cathedral', findTestRoom('test-cathedral')?.music))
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

  it('wraps seamlessly, and the check catches a hard cut', () => {
    const loop = Math.round(WORLD2_LOOP_SECONDS * RATE)
    const passes = (n: number) => renderLoopPasses(world2ScoreVoices(), WORLD2_LOOP_SECONDS, RATE, n)
    const second = passes(2).subarray(loop, loop * 2)
    const scale = MUSIC_PEAK / peak(second)
    const worst = (played: ArrayLike<number>, gain: number): number => {
      let max = 0
      for (let i = 0; i < loop; i++) max = Math.max(max, Math.abs(played[i] * gain - second[i] * scale))
      return max
    }
    // The loop the game plays is the steady-state second pass, sample for sample; a pass that lost its tail is not.
    expect(worst(renderWorld2Music(RATE), 1)).toBeLessThanOrEqual(1e-6)
    expect(worst(passes(1).subarray(0, loop), scale)).toBeGreaterThan(0.002)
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

  it('is asked for by every level and room drawn as the harbour but the Ferrier’s, and by nothing else', () => {
    expect(MUSIC_TRACKS).toContain('world-2')
    const all = [...LEVEL_CATALOGUE, ...TEST_ROOMS]
    // The set piece and World 2's boss are drawn without the kit and keep the loop they play today.
    // 2-2 and its room play the same tune slower, under its own name.
    const slower = (id: string): boolean => id === '2-2' || id === 'test-2-2'
    // The Ferrier's room and its test room have a boss piece made from it; 2-4 and its room have a piece of their own.
    const boss = (id: string): boolean => id === '2-B' || id === 'test-ferrier'
    const departure = (id: string): boolean => id === '2-4' || id === 'test-2-4'
    for (const it of all) expect(it.music === 'world-2', it.id).toBe(it.artKit?.name === 'brasswater-harbour' && !slower(it.id) && !boss(it.id) && !departure(it.id))
    // Named one by one, so that no level or room can end up on a boss's or the ending's track either.
    const byKit: Readonly<Record<string, string>> = { 'brasswater-harbour': 'world-2', 'prism-hollow': 'world-3' }
    for (const it of all) {
      // World 4 and World 5 have their music before their art; which ids may ask for them is held by their own tests below.
      const noKit = it.music === 'world-4' ? 'world-4' : it.music === 'world-5' ? 'world-5' : it.music === 'thirteenth-hour' ? 'thirteenth-hour' : it.id === '4-B' || it.id === 'test-stormwright' ? 'stormwright' : 'world-1'
      const own = slower(it.id) ? 'heavy-lifting' : boss(it.id) ? 'ferrier' : departure(it.id) ? 'last-departure' : (byKit[it.artKit?.name ?? ''] ?? noKit)
      expect(musicTrackFor(it.id, it.music), it.id).toBe(it.id === '1-B' || it.id === '5-B' ? 'boss' : own)
    }
    expect(all.filter((it) => it.music === 'world-2').map((it) => it.id)).toContain('test-harbour')
    expect(musicTrackFor('test-harbour', findTestRoom('test-harbour')?.music)).toBe('world-2')
  })
})

describe('level 2-2’s music', () => {
  const music = renderHeavyLiftingMusic(RATE)
  const loop = Math.round(HEAVY_LIFTING_LOOP_SECONDS * RATE)

  /** The accordion's tune: each note's half step, start and length, the last two in eighths. */
  const tune = (voices: readonly Voice[], loopSeconds: number): string[] => {
    const eighth = loopSeconds / (WORLD2_BARS * WORLD2_EIGHTHS_PER_BAR)
    return voices
      .filter((v) => v.lowpass === 1800 && v.vibratoDelay === 0.25)
      .map((v) => `${Math.round(69 + 12 * Math.log2(v.freq / 440))}@${(v.at / eighth).toFixed(2)}/${(v.dur / eighth).toFixed(2)}`)
  }

  it('has world 2’s tune, note for note, at 82 beats a minute', () => {
    expect(HEAVY_LIFTING_BPM).toBe(82)
    expect(HEAVY_LIFTING_BPM).toBeLessThan(WORLD2_BPM)
    expect(music).toHaveLength(Math.round(((WORLD2_BARS * 2 * 60) / 82) * RATE))
    const today = tune(world2ScoreVoices(), WORLD2_LOOP_SECONDS)
    expect(today.length).toBeGreaterThan(90)
    const slow = world2ScoreVoices(HEAVY_LIFTING_BPM)
    expect(tune(slow, HEAVY_LIFTING_LOOP_SECONDS)).toEqual(today)
    // Known positive: one note two half steps off is noticed.
    const first = slow.findIndex((v) => v.vibratoDelay === 0.25)
    const wrong = slow.map((v, i) => (i === first ? { ...v, freq: v.freq * 2 ** (2 / 12) } : v))
    expect(tune(wrong, HEAVY_LIFTING_LOOP_SECONDS)).not.toEqual(today)
  })

  it('wraps seamlessly, and the check catches a hard cut', () => {
    const passes = (n: number) => renderLoopPasses(world2ScoreVoices(HEAVY_LIFTING_BPM), HEAVY_LIFTING_LOOP_SECONDS, RATE, n)
    const second = passes(2).subarray(loop, loop * 2)
    // 1.615 is the track's fixed level; `raw` is a pass that lost its tail.
    const raw = passes(1).subarray(0, loop)
    const worst = (played: (i: number) => number): number => {
      let max = 0
      for (let i = 0; i < loop; i++) max = Math.max(max, Math.abs(played(i) - roundOff(second[i] * 1.615)))
      return max
    }
    expect(worst((i) => music[i])).toBeLessThanOrEqual(1e-6)
    expect(worst((i) => roundOff(raw[i] * 1.615))).toBeGreaterThan(0.002)
  })

  it('does not clip and is about as loud as world 2’s track', () => {
    // The round-off keeps the track under the ceiling; it must also reach it, or the limiter never
    // engaged and the track would be quiet (the tautology this replaces passed either way).
    const world2 = peak(renderWorld2Music(RATE))
    expect(peak(music)).toBeLessThanOrEqual(MUSIC_PEAK)
    expect(peak(music)).toBeGreaterThan(MUSIC_PEAK * 0.9)
    expect(peak(music) / world2).toBeGreaterThan(0.9)
    const ratio = rms(music) / rms(renderWorld2Music(RATE))
    expect(ratio).toBeGreaterThan(0.85)
    expect(ratio).toBeLessThan(1.15)
  })

  it('is played by level 2-2 and its room, and by no other level or room', () => {
    expect(MUSIC_TRACKS).toContain('heavy-lifting')
    const asking = [...LEVEL_CATALOGUE, ...TEST_ROOMS].filter((it) => musicTrackFor(it.id, it.music) === 'heavy-lifting')
    expect(asking.map((it) => it.id)).toEqual(['2-2', 'test-2-2'])
    expect(musicTrackFor('test-2-1', findTestRoom('test-2-1')?.music)).toBe('world-2')
  })
})

describe('level 2-4’s music', () => {
  const music = renderDepartureMusic(RATE)
  const loop = Math.round(DEPARTURE_LOOP_SECONDS * RATE)

  it('is a 40-bar 6/8 loop of 46 s, and the melody and harmony fill every bar exactly', () => {
    expect(DEPARTURE_LOOP_SECONDS).toBeCloseTo((40 * 2 * 60) / 104, 9)
    expect(DEPARTURE_MELODY).toHaveLength(DEPARTURE_BARS)
    for (const [i, bar] of DEPARTURE_MELODY.entries()) {
      expect(bar.reduce((sum, [, len]) => sum + len, 0), `bar ${i + 1}`).toBe(DEPARTURE_EIGHTHS_PER_BAR)
    }
    expect(DEPARTURE_HARMONY).toHaveLength(DEPARTURE_BARS)
    expect(music).toHaveLength(loop)
  })

  it('is the harbour’s tune, a little faster, around a farewell of its own', () => {
    expect(DEPARTURE_BPM).toBeGreaterThan(WORLD2_BPM)
    // Slower than every boss: the Baron's 140, and the 128 of the Ferrier that follows this level.
    expect(DEPARTURE_BPM).toBeLessThan(128)
    const { from, to } = DEPARTURE_FAREWELL
    expect(DEPARTURE_MELODY.slice(0, from)).toEqual(WORLD2_MELODY.slice(0, from))
    expect(DEPARTURE_MELODY.slice(to, DEPARTURE_BARS - 1)).toEqual(WORLD2_MELODY.slice(from, WORLD2_BARS - 1))
    const harbour = new Set(WORLD2_MELODY.map((bar) => JSON.stringify(bar)))
    for (const bar of [...DEPARTURE_MELODY.slice(from, to), DEPARTURE_MELODY[DEPARTURE_BARS - 1]]) {
      expect(harbour.has(JSON.stringify(bar)), JSON.stringify(bar)).toBe(false)
    }
  })

  it('wraps seamlessly, and the check catches a hard cut', () => {
    const passes = (n: number) => renderLoopPasses(departureScoreVoices(), DEPARTURE_LOOP_SECONDS, RATE, n)
    const second = passes(2).subarray(loop, loop * 2)
    const raw = passes(1).subarray(0, loop)
    const worst = (played: (i: number) => number): number => {
      let max = 0
      for (let i = 0; i < loop; i++) max = Math.max(max, Math.abs(played(i) - roundOff(second[i] * DEPARTURE_LEVEL)))
      return max
    }
    expect(worst((i) => music[i])).toBeLessThanOrEqual(1e-6)
    expect(worst((i) => roundOff(raw[i] * DEPARTURE_LEVEL))).toBeGreaterThan(0.002)
  })

  it('does not clip, plays in every bar, and is about as loud as world 2’s track', () => {
    expect(peak(music)).toBeLessThanOrEqual(MUSIC_PEAK)
    for (let bar = 0; bar < DEPARTURE_BARS; bar++) {
      const [start, end] = [bar, bar + 1].map((b) => Math.round((b * loop) / DEPARTURE_BARS))
      expect(rms(music, start, end), `bar ${bar + 1}`).toBeGreaterThanOrEqual(0.05)
    }
    const ratio = rms(music) / rms(renderWorld2Music(RATE))
    expect(ratio).toBeGreaterThan(0.9)
    expect(ratio).toBeLessThan(1.1)
  })

  it('is played by level 2-4 and its room, and by no other level or room', () => {
    expect(MUSIC_TRACKS).toContain('last-departure')
    const asking = [...LEVEL_CATALOGUE, ...TEST_ROOMS].filter((it) => musicTrackFor(it.id, it.music) === 'last-departure')
    expect(asking.map((it) => it.id)).toEqual(['2-4', 'test-2-4'])
  })
})

describe('world 4 music', () => {
  const music = renderThunderShiftMusic(RATE)
  const loop = Math.round(THUNDER_LOOP_SECONDS * RATE)

  it('fills every bar exactly, 60 s on an exact sample grid', () => {
    expect(THUNDER_LOOP_SECONDS).toBeCloseTo(60, 9)
    expect(THUNDER_MELODY).toHaveLength(THUNDER_BARS)
    for (const [i, bar] of THUNDER_MELODY.entries()) {
      expect(bar.reduce((sum, [, len]) => sum + len, 0), `bar ${i + 1}`).toBe(THUNDER_STEPS_PER_BAR)
    }
    expect(THUNDER_HARMONY).toHaveLength(THUNDER_BARS * 2)
    expect(music).toHaveLength(60 * RATE)
  })

  it('wraps seamlessly, and the check catches a hard cut', () => {
    const second = renderLoopPasses(thunderShiftVoices(), THUNDER_LOOP_SECONDS, RATE, 2).subarray(loop, loop * 2)
    const cut = renderLoopPasses(thunderShiftVoices(), THUNDER_LOOP_SECONDS, RATE, 1).subarray(0, loop)
    const worst = (played: (i: number) => number): number => {
      let max = 0
      for (let i = 0; i < loop; i++) max = Math.max(max, Math.abs(played(i) - roundOff(second[i] * THUNDER_LEVEL)))
      return max
    }
    expect(worst((i) => music[i])).toBeLessThanOrEqual(1e-6)
    expect(worst((i) => roundOff(cut[i] * THUNDER_LEVEL))).toBeGreaterThan(0.002)
    expect(Math.abs(music[0] - music[music.length - 1])).toBeLessThanOrEqual(0.01)
  })

  it('does not clip, plays in every bar, and is about as loud as the World 1 track', () => {
    expect(peak(music)).toBeLessThanOrEqual(MUSIC_PEAK)
    expect(peak(music)).toBeGreaterThan(MUSIC_PEAK * 0.9)
    for (let bar = 0; bar < THUNDER_BARS; bar++) {
      const [from, to] = [bar, bar + 1].map((b) => Math.round((b * loop) / THUNDER_BARS))
      expect(rms(music, from, to), `bar ${bar + 1}`).toBeGreaterThanOrEqual(0.05)
    }
    const ratio = rms(music) / rms(renderMusic(RATE))
    expect(ratio).toBeGreaterThan(0.75)
    expect(ratio).toBeLessThan(1.25)
  })

  it('is asked for by World 4’s room, and by nothing outside levels 4-1 to 4-4 and their rooms', () => {
    expect(MUSIC_TRACKS.filter((track) => track.startsWith('world-4'))).toEqual(['world-4'])
    expect(findTestRoom('test-4-1')?.music).toBe('world-4')
    // A level gets it with `music: 'world-4'` in its `LEVEL_META`, as in the other worlds.
    for (const it of [...LEVEL_CATALOGUE, ...TEST_ROOMS]) {
      if (musicTrackFor(it.id, it.music) === 'world-4') expect(it.id).toMatch(/^((test-)?4-[1-4]|test-tempest)$/)
    }
    for (const id of ['4-1', '4-2', '4-3', '4-4']) expect(musicTrackFor(id, findLevel(id)?.music), id).toBe('world-4')
    // Shipped 4-1 plays the same track as its room.
    expect(musicTrackFor('4-1', findLevel('4-1')?.music)).toBe(musicTrackFor('test-4-1', findTestRoom('test-4-1')?.music))
  })
})

describe('world 5 music', () => {
  it('is asked for as `world-5`, rendered on demand, by 5-1 to 5-4 and the room test-5-1, and by no other level or room', () => {
    expect(MUSIC_TRACKS.filter((track) => track.startsWith('world-5'))).toEqual(['world-5'])
    expect(Object.keys(EXTRA_TRACKS)).toContain('world-5')
    const track = EXTRA_TRACKS['world-5']()
    const piece = renderLooseSpringsMusic(MUSIC_SAMPLE_RATE)
    expect(track.length).toBe(piece.length)
    for (const i of [0, 1, 12345, piece.length - 1]) expect(track[i]).toBe(piece[i])
    // A level gets it with `music: 'world-5'` in its `LEVEL_META`, as in the other worlds.
    expect(findTestRoom('test-5-1')?.music).toBe('world-5')
    expect(musicTrackFor('test-5-1', findTestRoom('test-5-1')?.music)).toBe('world-5')
    expect(musicTrackFor('5-1', findLevel('5-1')?.music)).toBe('world-5')
    expect(musicTrackFor('5-2', findLevel('5-2')?.music)).toBe('world-5')
    expect(musicTrackFor('5-3', findLevel('5-3')?.music)).toBe('world-5')
    expect(musicTrackFor('5-4', findLevel('5-4')?.music)).toBe('world-5')
    const asking = [...LEVEL_CATALOGUE, ...TEST_ROOMS].filter((it) => musicTrackFor(it.id, it.music) === 'world-5')
    expect(asking.map((it) => it.id)).toEqual(['5-1', '5-2', '5-3', '5-4', 'test-5-1'])
  })
})
