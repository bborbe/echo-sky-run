/**
 * The Stormwright's music, "The Long Shift": World 4's "Thunder Shift" as a boss piece, in the same C Dorian and
 * the same swung four, but faster, over a bass that never lets go of its note. The low brass sings that tune, note
 * for note; between its parts the ox answers with a riff of his own, stubborn round one note, stumbling over the
 * flat fifth. A hammer falls on every beat and a shift bell tolls at each part. 32 bars, round and round: his
 * night shift does not end.
 */
import { hz } from './recipes.ts'
import {
  foldTail, hammer, horn, kick, lowBrass, MUSIC_SAMPLE_RATE, playTune, rattle, renderLoopPasses, roundOff, shipBell, THUNDER_CHORDS, THUNDER_HARMONY,
  THUNDER_MELODY, THUNDER_STEPS_PER_BAR, tom, tubaBass, type Chord, type Tune,
} from './score.ts'
import type { Voice } from './synth.ts'

export const SHIFT_BPM = 128
export const SHIFT_BARS = 32
export const SHIFT_LOOP_SECONDS = (SHIFT_BARS * 4 * 60) / SHIFT_BPM
/** A fixed scale from the raw mix, set to sound as loud as the other bosses' tracks. */
export const SHIFT_LEVEL = 1

/** His riff, two bars on one root: he pulls, pulls again, stumbles, and leaves the horns room to answer. */
const heave = (root: number): Tune => [
  [[root, 2], [null, 1], [root, 2], [root, 1], [root + 3, 2], [root, 1], [root + 6, 2], [root + 5, 1]],
  [[root + 3, 3], [root, 3], [null, 6]],
]

/** The tune: World 4's call, the ox, World 4's lift in the horns, the ox a fourth higher, the call again. */
export const SHIFT_MELODY: Tune = [
  ...THUNDER_MELODY.slice(0, 8),
  ...heave(48),
  heave(48)[0],
  [[53, 3], [57, 3], [55, 3], [59, 3]],
  ...THUNDER_MELODY.slice(8, 16),
  ...heave(53),
  heave(48)[0],
  [[55, 3], [53, 2], [50, 1], [47, 3], [50, 3]],
  ...THUNDER_MELODY.slice(16, 24),
]

/** One chord per half bar. */
export const SHIFT_HARMONY: readonly string[] = [
  ...THUNDER_HARMONY.slice(0, 16),
  'Cm', 'Cm', 'Cm', 'Cm', 'Cm', 'Cm', 'F', 'G',
  ...THUNDER_HARMONY.slice(16, 32),
  'F', 'F', 'F', 'F', 'Cm', 'Cm', 'G', 'G',
  ...THUNDER_HARMONY.slice(32, 48),
]

const isLift = (bar: number): boolean => bar >= 12 && bar < 20
const isHeave = (bar: number): boolean => (bar >= 8 && bar < 12) || (bar >= 20 && bar < 24)
/** The bars whose downbeat tolls the shift bell: the first of each part. */
const BELL_BARS: readonly number[] = [0, 8, 12, 20, 24]
/** Where the horns answer: in the rests of the riff's second bar. */
const HEAVE_ANSWERS: readonly number[] = [6, 8, 9]

/** Every voice of one pass, positioned in seconds from the loop's start. */
export function stormwrightVoices(): Voice[] {
  const voices: Voice[] = []
  const step = 60 / SHIFT_BPM / 3
  const perBar = THUNDER_STEPS_PER_BAR
  const low = (at: number, dur: number, midi: number): void => {
    lowBrass(voices, at, dur, midi, 0.27)
    voices.push({ wave: 'triangle', at, dur, freq: hz(midi - 12), gain: 0.07, attack: 0.012, decay: 0.12, sustain: 0.6, release: 0.05 })
  }
  playTune(SHIFT_MELODY, 0, 12, perBar, step, 0.86, low)
  playTune(SHIFT_MELODY, 12, 20, perBar, step, 0.92, (at, dur, midi) => horn(voices, at, dur, midi, 0.22))
  playTune(SHIFT_MELODY, 20, SHIFT_BARS, perBar, step, 0.86, low)

  for (let bar = 0; bar < SHIFT_BARS; bar++) {
    const at = (s: number): number => (bar * perBar + s) * step
    const chordAt = (s: number): Chord => THUNDER_CHORDS[SHIFT_HARMONY[bar * 2 + (s >= 6 ? 1 : 0)]]

    // The bass hauls in swung eighths, and jumps the octave on the last push of each half bar.
    for (const s of [0, 2, 3, 5, 6, 8, 9, 11]) {
      const beat = s % 3 === 0
      tubaBass(voices, at(s), step * (beat ? 1.6 : 0.8), chordAt(s).bass + (s === 5 || s === 11 ? 12 : 0), beat ? 0.19 : 0.12)
    }

    // Kick on every beat, the hammer on two and four; under his riff the hammer has every beat.
    for (const s of [0, 3, 6, 9]) kick(voices, at(s), s % 6 === 0 ? 0.34 : 0.22)
    for (const s of isHeave(bar) ? [0, 3, 6, 9] : [3, 9]) hammer(voices, at(s), 0.2, s === 9 ? 560 : 620)
    for (const s of [2, 5, 8, 11]) rattle(voices, at(s), 0.05, 0.05, 800 + bar * 12 + s)

    // The chord pushes on the off-beats: low under the horns, high over the low brass.
    for (const s of [2, 5, 8, 11]) {
      const { tones } = chordAt(s)
      if (isLift(bar)) for (const tone of [tones[0] - 12, tones[2] - 12]) lowBrass(voices, at(s), step * 0.75, tone, 0.07)
      else if (!isHeave(bar)) for (const tone of tones) horn(voices, at(s), step * 0.7, tone, 0.03)
    }
    if (isHeave(bar) && bar % 4 === 1) for (const s of HEAVE_ANSWERS) for (const tone of chordAt(s).tones) horn(voices, at(s), step * 0.85, tone, 0.075)

    if (BELL_BARS.includes(bar)) shipBell(voices, at(0), hz(67), 0.13)
    // A roll of toms leads into each part.
    if (BELL_BARS.includes((bar + 1) % SHIFT_BARS)) for (const s of [9, 10, 11]) tom(voices, at(s), 190 - (s - 9) * 35, 0.2 + (s - 9) * 0.03)
  }
  return voices
}

/** One pass with its tail folded in, at a fixed level with its peaks rounded off. */
export function renderStormwrightMusic(sampleRate = MUSIC_SAMPLE_RATE): Float32Array {
  const folded = foldTail(renderLoopPasses(stormwrightVoices(), SHIFT_LOOP_SECONDS, sampleRate, 1), Math.round(SHIFT_LOOP_SECONDS * sampleRate))
  return Float32Array.from(folded, (x) => roundOff(x * SHIFT_LEVEL))
}
