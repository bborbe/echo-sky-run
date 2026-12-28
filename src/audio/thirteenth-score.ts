/**
 * The bonus world's music, "The Thirteenth Hour": a slow music-box waltz in three, 80 beats a minute,
 * over a soft warm pad, with no drums. Every note is synthesised here like the other tracks.
 *
 * Three candidate versions (a, b, c) differ in melody and mood, and the operator hears them on
 * `?level=test-thirteenth-hour&music=a|b|c` before one is chosen:
 *   a — "Snow Lullaby": E flat major, gentle and rocking, the tune in the middle register.
 *   b — "The Empty Ballroom": C minor, sparse and low, with a quiet chime when the hour turns.
 *   c — "The Thirteenth Chime": A major, a lilting dotted step, the tune climbing in its second half.
 *
 * No version quotes an earlier melody: the notes are their own, and the tests check every six-note
 * window against the earlier worlds' tunes. Long held notes (the pad and the bass) stay below 1.5 kHz,
 * where the Echo's sounds begin. Each loop is 16 bars of three beats: 36 s, exact on both sample rates.
 */
import { hz } from './recipes.ts'
import { foldTail, MUSIC_SAMPLE_RATE, playTune, renderLoopPasses, roundOff, type Chord, type Tune } from './score.ts'
import type { Voice } from './synth.ts'

export const THIRTEENTH_BPM = 80
export const THIRTEENTH_BEATS_PER_BAR = 3
export const THIRTEENTH_BARS = 16
/** Four steps to a beat: the quarter, the dotted quarter (6) and the eighth (2) all sit on it. */
export const THIRTEENTH_STEPS_PER_BEAT = 4
export const THIRTEENTH_STEPS_PER_BAR = THIRTEENTH_BEATS_PER_BAR * THIRTEENTH_STEPS_PER_BEAT
export const THIRTEENTH_STEP = 60 / THIRTEENTH_BPM / THIRTEENTH_STEPS_PER_BEAT
export const THIRTEENTH_LOOP_SECONDS = (THIRTEENTH_BARS * THIRTEENTH_BEATS_PER_BAR * 60) / THIRTEENTH_BPM

/** A candidate version's short key, the `?music=` value that plays it. */
export type ThirteenthKey = 'a' | 'b' | 'c'

/** The voices of a version by their job, so a test can weigh them against each other. */
export interface ThirteenthParts {
  /** The music-box tune. */
  readonly melody: Voice[]
  /** The quiet music-box chord on beats two and three (the waltz's "pah-pah"), where a version has one. */
  readonly pah: Voice[]
  /** The warm pad held under each bar. */
  readonly pad: Voice[]
  /** The soft root on the first beat. */
  readonly bass: Voice[]
  /** A low chime where the hour turns. */
  readonly chime: Voice[]
}

export interface ThirteenthVariant {
  readonly key: ThirteenthKey
  readonly title: string
  /** One line on how it should feel, for whoever chooses. */
  readonly mood: string
  /** One chord per bar. */
  readonly harmony: readonly string[]
  /** The tune, one row per bar, each row 12 steps long. */
  readonly melody: Tune
  /** A fixed scale from the raw mix, set so it sounds as loud as World 1's track. */
  readonly level: number
  readonly parts: () => ThirteenthParts
}

const emptyParts = (): ThirteenthParts => ({ melody: [], pah: [], pad: [], bass: [], chime: [] })
const beat = 60 / THIRTEENTH_BPM
const barSeconds = beat * THIRTEENTH_BEATS_PER_BAR

// --- the voices

/** A music-box tooth: a warm sine that rings, with the small bright tink above it. */
function musicBox(voices: Voice[], at: number, midi: number, gain: number, ring = 0.62): void {
  const f = hz(midi)
  voices.push({ wave: 'sine', at, dur: ring, freq: f, gain, attack: 0.004, decay: ring * 0.45, sustain: 0, release: 0.25 })
  voices.push({ wave: 'sine', at, dur: ring * 0.3, freq: f * 2, gain: gain * 0.16, attack: 0.003, decay: ring * 0.3, sustain: 0 })
  voices.push({ wave: 'sine', at, dur: ring * 0.12, freq: f * 4.2, gain: gain * 0.06, attack: 0.002, decay: ring * 0.12, sustain: 0 })
}

/** A soft warm pad: a triangle and a quiet detuned saw, low-passed, breathing slowly. */
function pad(voices: Voice[], at: number, dur: number, midi: number, gain: number, cutoff = 620): void {
  const f = hz(midi)
  voices.push({ wave: 'triangle', at, dur, freq: f, gain, attack: 0.3, decay: 0.4, sustain: 0.85, release: 0.9, tremoloRate: 0.55, tremoloDepth: 0.16 })
  voices.push({ wave: 'saw', at, dur, freq: f, gain: gain * 0.35, detune: 7, attack: 0.4, decay: 0.4, sustain: 0.8, release: 0.9, lowpass: cutoff, lowpassEnv: 250, tremoloRate: 0.55, tremoloDepth: 0.16 })
}

/** The soft root on the first beat: a triangle with a sine under it, no knock. */
function softBass(voices: Voice[], at: number, dur: number, midi: number, gain: number): void {
  voices.push({ wave: 'triangle', at, dur, freq: hz(midi), gain, attack: 0.02, decay: 0.35, sustain: 0.55, release: 0.25 })
  voices.push({ wave: 'sine', at, dur, freq: hz(midi), gain: gain * 0.45, attack: 0.02, decay: 0.35, sustain: 0.5, release: 0.25 })
}

/** A low chime where the hour turns: a sine and two quiet partials, ringing like a distant bell. */
function chime(voices: Voice[], at: number, midi: number, gain: number, ring = 1.5): void {
  const f = hz(midi)
  for (const [ratio, amp, rel] of [[1, 1, 1], [2, 0.22, 0.6], [3, 0.1, 0.4]] as const) {
    voices.push({ wave: 'sine', at, dur: ring * rel, freq: f * ratio, gain: gain * amp, attack: 0.01, decay: ring * rel * 0.5, sustain: 0, release: 0.4 })
  }
}

// --- version a: "Snow Lullaby", E flat major

const SNOW_CHORDS: Readonly<Record<string, Chord>> = {
  Eb: { bass: 39, tones: [63, 67, 70] },
  Bb: { bass: 46, tones: [62, 65, 70] },
  Cm: { bass: 36, tones: [63, 67, 72] },
  Ab: { bass: 44, tones: [63, 68, 72] },
  Bb7: { bass: 46, tones: [62, 65, 68] },
  Fm: { bass: 41, tones: [60, 65, 68] },
}

const SNOW_MELODY: Tune = [
  [[70, 4], [75, 4], [79, 4]],
  [[77, 8], [74, 4]],
  [[75, 4], [72, 4], [75, 4]],
  [[72, 8], [68, 4]],
  [[70, 4], [75, 4], [79, 4]],
  [[80, 8], [79, 4]],
  [[77, 4], [74, 4], [70, 4]],
  [[75, 10], [null, 2]],
  [[72, 4], [75, 4], [80, 4]],
  [[82, 8], [79, 4]],
  [[84, 4], [79, 4], [72, 4]],
  [[79, 6], [77, 2], [75, 4]],
  [[80, 4], [75, 4], [72, 4]],
  [[77, 4], [72, 4], [68, 4]],
  [[70, 4], [74, 4], [77, 4]],
  [[77, 8], [74, 4]],
]

function snowLullabyParts(): ThirteenthParts {
  const parts = emptyParts()
  playTune(SNOW_MELODY, 0, THIRTEENTH_BARS, THIRTEENTH_STEPS_PER_BAR, THIRTEENTH_STEP, 0.92, (at, _dur, midi) => musicBox(parts.melody, at, midi, 0.2))
  for (let bar = 0; bar < THIRTEENTH_BARS; bar++) {
    const chord = SNOW_CHORDS[SNOW_LULLABY.harmony[bar]]
    const at = (s: number): number => bar * barSeconds + s * THIRTEENTH_STEP
    for (const tone of chord.tones) pad(parts.pad, at(0), barSeconds * 0.96, tone, 0.05)
    softBass(parts.bass, at(0), beat * 1.6, chord.bass, 0.2)
    // the waltz's pah-pah: two quiet music-box notes of the chord on beats two and three
    for (const s of [4, 8]) {
      musicBox(parts.pah, at(s), chord.tones[1], 0.055, 0.42)
      musicBox(parts.pah, at(s), chord.tones[2], 0.055, 0.42)
    }
  }
  return parts
}

export const SNOW_LULLABY: ThirteenthVariant = {
  key: 'a',
  title: 'Snow Lullaby',
  mood: 'warm and rocking, a gentle tune in the middle register',
  harmony: [
    'Eb', 'Bb', 'Cm', 'Ab', 'Eb', 'Ab', 'Bb7', 'Eb',
    'Ab', 'Bb', 'Cm', 'Eb', 'Ab', 'Fm', 'Bb7', 'Bb7',
  ],
  melody: SNOW_MELODY,
  level: 1.235,
  parts: snowLullabyParts,
}

// --- version b: "The Empty Ballroom", C minor

const BALLROOM_CHORDS: Readonly<Record<string, Chord>> = {
  Cm: { bass: 36, tones: [60, 63, 67] },
  Ab: { bass: 44, tones: [60, 63, 68] },
  Fm: { bass: 41, tones: [60, 65, 68] },
  G: { bass: 43, tones: [62, 67, 71] },
  Eb: { bass: 39, tones: [63, 67, 70] },
  Db: { bass: 37, tones: [61, 65, 68] },
}

const BALLROOM_MELODY: Tune = [
  [[67, 4], [72, 4], [75, 4]],
  [[74, 8], [72, 4]],
  [[72, 4], [68, 4], [72, 4]],
  [[75, 8], [72, 4]],
  [[77, 4], [72, 4], [68, 4]],
  [[72, 6], [68, 2], [65, 4]],
  [[67, 4], [71, 4], [74, 4]],
  [[71, 8], [null, 4]],
  [[75, 4], [79, 4], [82, 4]],
  [[80, 8], [79, 4]],
  [[80, 4], [75, 4], [72, 4]],
  [[73, 8], [72, 4]],
  [[67, 4], [72, 4], [75, 4]],
  [[77, 4], [75, 4], [72, 4]],
  [[74, 4], [71, 4], [67, 4]],
  [[72, 10], [null, 2]],
]

function emptyBallroomParts(): ThirteenthParts {
  const parts = emptyParts()
  playTune(BALLROOM_MELODY, 0, THIRTEENTH_BARS, THIRTEENTH_STEPS_PER_BAR, THIRTEENTH_STEP, 0.94, (at, _dur, midi) => musicBox(parts.melody, at, midi, 0.21, 0.72))
  for (let bar = 0; bar < THIRTEENTH_BARS; bar++) {
    const chord = BALLROOM_CHORDS[EMPTY_BALLROOM.harmony[bar]]
    const at = (s: number): number => bar * barSeconds + s * THIRTEENTH_STEP
    for (const tone of chord.tones) pad(parts.pad, at(0), barSeconds * 0.98, tone, 0.06, 520)
    softBass(parts.bass, at(0), beat * 2, chord.bass, 0.22)
    // the hour turns at the first bar of each half: a low chime under the tune
    if (bar === 0 || bar === 8) chime(parts.chime, at(0), chord.tones[0] + 12, 0.09)
    // the second half answers the tune with one soft music-box note on beat three
    if (bar >= 8) musicBox(parts.pah, at(8), chord.tones[2], 0.05, 0.5)
  }
  return parts
}

export const EMPTY_BALLROOM: ThirteenthVariant = {
  key: 'b',
  title: 'The Empty Ballroom',
  mood: 'sparse and low, in the minor, with a quiet chime when the hour turns',
  harmony: [
    'Cm', 'Cm', 'Ab', 'Ab', 'Fm', 'Fm', 'G', 'G',
    'Cm', 'Eb', 'Ab', 'Db', 'Cm', 'Fm', 'G', 'Cm',
  ],
  melody: BALLROOM_MELODY,
  level: 1.07,
  parts: emptyBallroomParts,
}

// --- version c: "The Thirteenth Chime", A major

const CHIME_CHORDS: Readonly<Record<string, Chord>> = {
  A: { bass: 45, tones: [61, 64, 69] },
  E: { bass: 40, tones: [64, 68, 71] },
  'F#m': { bass: 42, tones: [61, 66, 69] },
  D: { bass: 38, tones: [62, 66, 69] },
  E7: { bass: 40, tones: [62, 68, 71] },
  Bm: { bass: 47, tones: [62, 66, 71] },
}

const CHIME_MELODY: Tune = [
  [[69, 4], [73, 4], [76, 4]],
  [[80, 6], [76, 2], [71, 4]],
  [[78, 4], [73, 4], [69, 4]],
  [[74, 8], [78, 4]],
  [[76, 4], [81, 4], [85, 4]],
  [[83, 6], [81, 2], [78, 4]],
  [[80, 4], [76, 4], [74, 4]],
  [[73, 10], [null, 2]],
  [[78, 4], [81, 4], [78, 4]],
  [[74, 4], [78, 4], [81, 4]],
  [[80, 4], [76, 4], [73, 4]],
  [[71, 4], [76, 4], [80, 4]],
  [[81, 8], [78, 4]],
  [[78, 4], [74, 4], [78, 4]],
  [[74, 4], [78, 4], [83, 4]],
  [[80, 6], [78, 2], [76, 4]],
]

function thirteenthChimeParts(): ThirteenthParts {
  const parts = emptyParts()
  playTune(CHIME_MELODY, 0, THIRTEENTH_BARS, THIRTEENTH_STEPS_PER_BAR, THIRTEENTH_STEP, 0.9, (at, _dur, midi) => musicBox(parts.melody, at, midi, 0.19))
  // the second half doubles the tune an octave below, quietly, so it opens up
  playTune(CHIME_MELODY, 8, THIRTEENTH_BARS, THIRTEENTH_STEPS_PER_BAR, THIRTEENTH_STEP, 0.88, (at, _dur, midi) => {
    parts.melody.push({ wave: 'triangle', at, dur: 0.5, freq: hz(midi - 12), gain: 0.06, attack: 0.01, decay: 0.4, sustain: 0, release: 0.1 })
  })
  for (let bar = 0; bar < THIRTEENTH_BARS; bar++) {
    const chord = CHIME_CHORDS[THIRTEENTH_CHIME.harmony[bar]]
    const at = (s: number): number => bar * barSeconds + s * THIRTEENTH_STEP
    for (const tone of chord.tones) pad(parts.pad, at(0), barSeconds * 0.96, tone, 0.05)
    softBass(parts.bass, at(0), beat * 1.5, chord.bass, 0.2)
    for (const s of [4, 8]) {
      musicBox(parts.pah, at(s), chord.tones[1], 0.05, 0.42)
      musicBox(parts.pah, at(s), chord.tones[2], 0.05, 0.42)
    }
    if (bar === 0 || bar === 8) chime(parts.chime, at(0), chord.tones[0] + 12, 0.08)
  }
  return parts
}

export const THIRTEENTH_CHIME: ThirteenthVariant = {
  key: 'c',
  title: 'The Thirteenth Chime',
  mood: 'lilting and a little brighter, a dotted step that climbs in its second half',
  harmony: [
    'A', 'E', 'F#m', 'D', 'A', 'D', 'E7', 'A',
    'F#m', 'D', 'A', 'E', 'F#m', 'D', 'Bm', 'E7',
  ],
  melody: CHIME_MELODY,
  level: 1.244,
  parts: thirteenthChimeParts,
}

/** The three candidate versions, by their short key. */
export const THIRTEENTH_VARIANTS: Readonly<Record<ThirteenthKey, ThirteenthVariant>> = {
  a: SNOW_LULLABY,
  b: EMPTY_BALLROOM,
  c: THIRTEENTH_CHIME,
}

/** Every voice of one pass of a version, positioned in seconds from its start. */
export function thirteenthVoices(variant: ThirteenthVariant): Voice[] {
  return Object.values(variant.parts()).flat()
}

/** One pass with its tail folded in, at a fixed level with its peaks rounded off. */
export function renderThirteenthMusic(variant: ThirteenthVariant, sampleRate = MUSIC_SAMPLE_RATE): Float32Array {
  const loop = Math.round(THIRTEENTH_LOOP_SECONDS * sampleRate)
  const folded = foldTail(renderLoopPasses(thirteenthVoices(variant), THIRTEENTH_LOOP_SECONDS, sampleRate, 1), loop)
  return Float32Array.from(folded, (x) => roundOff(x * variant.level))
}
