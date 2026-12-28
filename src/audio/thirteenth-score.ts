/**
 * The bonus world's music, "The Thirteenth Hour": a slow music-box waltz in three, 80 beats a minute,
 * over a soft warm pad, with no drums. Every note is synthesised here like the other tracks.
 *
 * The piece is "Snow Lullaby", E flat major, gentle and rocking, the tune in the middle register. The
 * operator chose it (attention card 3f30b6ede5079d4748a10c34b9d71738, 2026-12-28) from three candidates
 * heard on the look room; its notes and sound are the ones he heard. It quotes no earlier melody: the
 * tests check every six-note window against the earlier worlds' tunes. Long held notes (the pad and the
 * bass) stay below 1.5 kHz, where the Echo's sounds begin. The loop is 16 bars of three beats: 36 s,
 * exact on both sample rates.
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

/** The voices of the piece by their job, so a test can weigh them against each other. */
export interface ThirteenthParts {
  /** The music-box tune. */
  readonly melody: Voice[]
  /** The quiet music-box chord on beats two and three (the waltz's "pah-pah"). */
  readonly pah: Voice[]
  /** The warm pad held under each bar. */
  readonly pad: Voice[]
  /** The soft root on the first beat. */
  readonly bass: Voice[]
  /** A low chime where the hour turns. */
  readonly chime: Voice[]
}

export interface ThirteenthVariant {
  readonly title: string
  /** One line on how it should feel. */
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

// --- "Snow Lullaby", E flat major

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
    const chord = SNOW_CHORDS[THIRTEENTH_HOUR.harmony[bar]]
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

/** "Snow Lullaby", the bonus world's music: the version the operator chose. */
export const THIRTEENTH_HOUR: ThirteenthVariant = {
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

/** Every voice of one pass, positioned in seconds from its start. */
export function thirteenthVoices(variant: ThirteenthVariant = THIRTEENTH_HOUR): Voice[] {
  return Object.values(variant.parts()).flat()
}

/** One pass with its tail folded in, at a fixed level with its peaks rounded off. */
export function renderThirteenthMusic(sampleRate = MUSIC_SAMPLE_RATE): Float32Array {
  const loop = Math.round(THIRTEENTH_LOOP_SECONDS * sampleRate)
  const folded = foldTail(renderLoopPasses(thirteenthVoices(), THIRTEENTH_LOOP_SECONDS, sampleRate, 1), loop)
  return Float32Array.from(folded, (x) => roundOff(x * THIRTEENTH_HOUR.level))
}
