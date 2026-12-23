/**
 * World 5's music, The Crown of Hours: "Loose Springs" (D major, 120 bpm in four), a clockwork toy with a
 * bouncing bass and a sneaking tune of its own.
 *
 * Bass and drums drive, as in World 4's "Thunder Shift", with about as many bass notes and chord changes a second.
 * The clock ticks quietly on the beat and never between. The four earlier worlds each answer the tune once, partly
 * over it: their opening notes, in the rhythm of the piece. Long notes stay below 1.5 kHz, where the Echo's sounds begin.
 */
import { hz } from './recipes.ts'
import {
  accordionNote, foldTail, glassBell, horn, kick, lowBrass, MELODY, MUSIC_SAMPLE_RATE, playTune, PRISM_MELODY, rattle, renderLoopPasses, roundOff,
  shipBell, THUNDER_MELODY, tom, WORLD2_MELODY, type Chord, type Tune,
} from './score.ts'
import type { Voice } from './synth.ts'

/** The grid: twelve steps to a beat, so that swung (8 and 4), dotted (9 and 3) and straight (6 and 6) pairs all fit it. */
export const CROWN_STEPS_PER_BEAT = 12

/** The four earlier worlds' tunes, in order. */
export const CROWN_SOURCES: readonly Tune[] = [MELODY, WORLD2_MELODY, PRISM_MELODY, THUNDER_MELODY]

/** An earlier world's answer: whose opening notes, where, how far moved in half steps, and in which rhythm. */
export interface CrownAnswer {
  readonly world: 1 | 2 | 3 | 4
  /** The bar it starts in, counted from 0, and the step of that bar. */
  readonly bar: number
  readonly step: number
  readonly shift: number
  /** Its notes' lengths in steps; a negative length is a rest. */
  readonly rhythm: readonly number[]
}

/** The voices of a version by their job, so that a test can weigh them against each other. */
export interface CrownParts {
  readonly tune: Voice[]
  readonly answers: Voice[]
  readonly chords: Voice[]
  readonly bass: Voice[]
  readonly drums: Voice[]
  readonly clock: Voice[]
}

export interface CrownVersion {
  readonly title: string
  readonly bpm: number
  readonly beatsPerBar: number
  readonly bars: number
  /** Chords in equal parts of a bar: two a bar in the pieces in four. */
  readonly harmony: readonly string[]
  /** The tune, one row per chord slot of the harmony. */
  readonly melody: Tune
  readonly answers: readonly CrownAnswer[]
  /** A fixed scale from the raw mix, set to sound as loud as World 4's track. */
  readonly level: number
  readonly parts: () => CrownParts
}

export function crownLoopSeconds(version: CrownVersion): number {
  return (version.bars * version.beatsPerBar * 60) / version.bpm
}

/** Steps in one row of a version's harmony and melody. */
export function crownRowSteps(version: CrownVersion): number {
  return (version.bars * version.beatsPerBar * CROWN_STEPS_PER_BEAT) / version.harmony.length
}

/** The notes of an answer, as a one-row tune. */
export function answerTune(answer: CrownAnswer): Tune {
  const notes = CROWN_SOURCES[answer.world - 1].flat().flatMap(([note]) => (note === null ? [] : [note + answer.shift]))
  let next = 0
  return [answer.rhythm.map((len) => (len < 0 ? [null, -len] : [notes[next++], len]))]
}

type Play = (at: number, dur: number, midi: number) => void

const emptyParts = (): CrownParts => ({ tune: [], answers: [], chords: [], bass: [], drums: [], clock: [] })

function playAnswers(version: CrownVersion, step: number, hold: number, players: Readonly<Record<number, Play>>): void {
  for (const answer of version.answers) {
    const from = (answer.bar * version.beatsPerBar * CROWN_STEPS_PER_BEAT + answer.step) * step
    playTune(answerTune(answer), 0, 1, 0, step, hold, (at, dur, midi) => players[answer.world](from + at, dur, midi))
  }
}

/** One beat of the clock: a small wooden knock, higher on the tick than on the tock, and the click of its wheel. */
function clockBeat(voices: Voice[], at: number, tick: boolean): void {
  const freq = tick ? 1180 : 880
  voices.push({ wave: 'sine', at, dur: 0.04, freq, freqEnd: freq * 0.92, gain: 0.09, attack: 0.001, decay: 0.04, sustain: 0 })
  voices.push({ wave: 'noise', at, dur: 0.012, freq: 0, gain: 0.04, attack: 0.001, decay: 0.012, sustain: 0, highpass: 4200, lowpass: 9000, seed: tick ? 97 : 98 })
}

/** A section of bowed strings. */
function strings(voices: Voice[], at: number, dur: number, midi: number, gain: number): void {
  voices.push({ wave: 'saw', at, dur, freq: hz(midi), gain, detune: 11, attack: 0.035, decay: 0.2, sustain: 0.82, release: 0.12, lowpass: 1200, lowpassEnv: 1100 })
}

/** A plucked string: a dull saw for the finger, a triangle for the body. */
function pluck(voices: Voice[], at: number, midi: number, gain: number, ring = 0.3): void {
  voices.push({ wave: 'triangle', at, dur: ring, freq: hz(midi), gain, attack: 0.003, decay: ring, sustain: 0 })
  voices.push({ wave: 'saw', at, dur: ring * 0.5, freq: hz(midi), gain: gain * 0.4, detune: 6, attack: 0.003, decay: ring * 0.5, sustain: 0, lowpass: 700, lowpassEnv: 1500 })
}

/** World 1's music box: a sine and the tink two octaves above it. */
function musicBox(voices: Voice[], at: number, midi: number, gain: number): void {
  voices.push({ wave: 'sine', at, dur: 0.35, freq: hz(midi), gain, attack: 0.003, decay: 0.35, sustain: 0 })
  voices.push({ wave: 'sine', at, dur: 0.08, freq: hz(midi) * 4, gain: gain * 0.16, decay: 0.08, sustain: 0 })
}

/** A clarinet: hollow, and short in the tongue. */
function clarinet(voices: Voice[], at: number, dur: number, midi: number, gain: number): void {
  voices.push({ wave: 'square', at, dur, freq: hz(midi), gain, attack: 0.012, decay: 0.08, sustain: 0.75, release: 0.05, lowpass: 900, lowpassEnv: 1300 })
}

/** A short chord of the band. */
function stab(voices: Voice[], at: number, dur: number, tones: readonly number[], gain: number): void {
  for (const tone of tones) {
    voices.push({ wave: 'saw', at, dur, freq: hz(tone), gain, detune: 9, attack: 0.008, decay: 0.08, sustain: 0.55, release: 0.06, lowpass: 1000, lowpassEnv: 900 })
  }
}

// --- "Loose Springs"

const SPRING_CHORDS: Readonly<Record<string, Chord>> = {
  D: { bass: 38, tones: [62, 66, 69] },
  'D/F#': { bass: 42, tones: [62, 66, 69] },
  D7: { bass: 38, tones: [60, 66, 69] },
  'F#m': { bass: 42, tones: [61, 66, 69] },
  B7: { bass: 47, tones: [63, 66, 69] },
  Em: { bass: 40, tones: [64, 67, 71] },
  A7: { bass: 45, tones: [61, 64, 67] },
  G: { bass: 43, tones: [62, 67, 71] },
  Gm: { bass: 43, tones: [62, 67, 70] },
  E7: { bass: 40, tones: [62, 64, 68] },
}

/** The toy sneaks in from a half step below, twice, and stumbles on. */
const SNEAK: Tune = [
  [[69, 12], [null, 8], [68, 4]],
  [[69, 12], [74, 12]],
  [[73, 8], [74, 4], [71, 12]],
  [[69, 12], [null, 12]],
  [[67, 12], [null, 8], [66, 4]],
  [[67, 12], [71, 12]],
  [[69, 8], [71, 4], [67, 12]],
  [[64, 12], [null, 12]],
]

/** The same start, but this time it jumps to the top and lands on its feet. */
const LANDING: Tune = [
  [[69, 12], [null, 8], [68, 4]],
  [[69, 12], [74, 12]],
  [[73, 8], [74, 4], [76, 12]],
  [[78, 12], [null, 12]],
  [[79, 12], [null, 8], [78, 4]],
  [[76, 12], [73, 12]],
  [[74, 12], [69, 12]],
  [[74, 12], [null, 12]],
]

const REST = (steps: number): Tune[number] => [[null, steps]]

export const LOOSE_SPRINGS: CrownVersion = {
  title: 'Loose Springs',
  bpm: 120,
  beatsPerBar: 4,
  bars: 16,
  harmony: [
    'D', 'D', 'F#m', 'B7', 'Em', 'Em', 'A7', 'A7', 'D', 'D', 'A7', 'D7', 'G', 'A7', 'D', 'D',
    'G', 'G', 'Gm', 'Gm', 'D/F#', 'D/F#', 'E7', 'A7', 'D', 'D', 'A7', 'D7', 'G', 'A7', 'D', 'D',
  ],
  melody: [
    ...SNEAK,
    ...LANDING,
    // the second part swings out above it, its peaks sinking by half steps
    [[83, 20], [81, 4]],
    [[79, 12], [76, 12]],
    [[82, 20], [79, 4]],
    [[74, 24]],
    [[81, 20], [79, 4]],
    [[78, 12], [74, 12]],
    [[80, 12], [76, 12]],
    [[79, 12], [73, 12]],
    ...LANDING.slice(0, 6),
    [[74, 12], [null, 12]],
    REST(24),
  ],
  answers: [
    { world: 4, bar: 3, step: 0, shift: -3, rhythm: [12, -8, 4, 12, 8, 4] },
    { world: 1, bar: 7, step: 0, shift: 9, rhythm: [8, 4, 8, 4, 12, 12] },
    { world: 3, bar: 9, step: 0, shift: -7, rhythm: [8, 4, 8, 4, 8, 4, 12] },
    { world: 2, bar: 15, step: 0, shift: -5, rhythm: [8, 4, 12, 8, 4, 12] },
  ],
  level: 0.94,
  parts: springParts,
}

function springParts(): CrownParts {
  const { bpm, harmony, melody } = LOOSE_SPRINGS
  const parts = emptyParts()
  const { tune, answers, chords, bass, drums, clock } = parts
  const beat = 60 / bpm
  const step = beat / CROWN_STEPS_PER_BEAT
  const perRow = 2 * CROWN_STEPS_PER_BEAT

  const toy: Play = (at, dur, midi) => {
    clarinet(tune, at, dur, midi, 0.2)
    pluck(tune, at, midi, 0.17, 0.22)
  }
  playTune(melody, 0, 16, perRow, step, 0.72, toy)
  playTune(melody, 16, 24, perRow, step, 0.94, (at, dur, midi) => {
    strings(tune, at, dur, midi, 0.27)
    horn(tune, at, dur, midi - 12, 0.19)
  })
  playTune(melody, 24, 32, perRow, step, 0.72, (at, dur, midi) => {
    toy(at, dur, midi)
    // the return has a second clarinet an octave below, and the box above
    clarinet(tune, at, dur, midi - 12, 0.08)
    musicBox(tune, at, midi + 12, 0.035)
  })
  playAnswers(LOOSE_SPRINGS, step, 0.88, {
    1: (at, _dur, midi) => musicBox(answers, at, midi, 0.15),
    2: (at, dur, midi) => accordionNote(answers, at, dur, midi, 0.26),
    3: (at, _dur, midi) => glassBell(answers, at, midi, 0.17, { ring: 0.5, echoes: [] }),
    4: (at, dur, midi) => lowBrass(answers, at, dur, midi, 0.2),
  })

  for (let row = 0; row < harmony.length; row++) {
    const chord = SPRING_CHORDS[harmony[row]]
    const at = (s: number): number => (row * perRow + s) * step
    const lift = row >= 16 && row < 24
    const stop = row === 23

    // The bounce: down on the beat, up on the next, and every other time a small hop before it.
    pluck(bass, at(0), chord.bass, 0.3, 0.34)
    bass.push({ wave: 'sine', at: at(0), dur: beat * 0.7, freq: hz(chord.bass), gain: 0.1, attack: 0.005, decay: 0.2, sustain: 0.5, release: 0.05 })
    if (!stop) {
      pluck(bass, at(12), chord.bass + (row % 2 === 0 ? 12 : 7), 0.24, 0.2)
      if (row % 2 === 1) pluck(bass, at(20), chord.bass + 12, 0.17, 0.14)
      stab(chords, at(12), 0.07, chord.tones, 0.12)
      if (lift) for (const tone of chord.tones) strings(chords, at(0), beat * 1.85, tone, 0.035)
    }

    kick(drums, at(0), row % 2 === 0 ? 0.34 : 0.27)
    if (row % 4 === 1) kick(drums, at(20), 0.14)
    if (!stop) rattle(drums, at(12), 0.05, 0.13, 950 + row)
    if (row >= 24) rattle(drums, at(20), 0.03, 0.05, 990 + row)
    // Two wood blocks fall down the stairs into each section.
    if (row === 7 || row === 15 || stop || row === 31) {
      for (const [i, s] of [12, 16, 20].entries()) tom(drums, at(s), 420 - i * 90, 0.13 + i * 0.02)
    }
    for (let b = 0; b < 2; b++) clockBeat(clock, at(b * CROWN_STEPS_PER_BEAT), b === 0)
  }
  // The spring lets go: a quick slide up into the second part.
  tune.push({ wave: 'sine', at: (16 * perRow - 9) * step, dur: 9 * step, freq: 330, freqEnd: 990, gain: 0.07, attack: 0.02, release: 0.03 })
  shipBell(chords, (32 * perRow - 12) * step, hz(74), 0.05)
  return parts
}

/** Every voice of one pass, positioned in seconds from its start. */
export function crownVoices(version: CrownVersion): Voice[] {
  return Object.values(version.parts()).flat()
}

/** One pass with its tail folded in, at a fixed level with its peaks rounded off. */
export function renderCrownMusic(version: CrownVersion, sampleRate = MUSIC_SAMPLE_RATE): Float32Array {
  const seconds = crownLoopSeconds(version)
  const folded = foldTail(renderLoopPasses(crownVoices(version), seconds, sampleRate, 1), Math.round(seconds * sampleRate))
  return Float32Array.from(folded, (x) => roundOff(x * version.level))
}

/** World 5's loop, "Loose Springs": one pass, its tail folded in, at a fixed level with its peaks rounded off. */
export function renderLooseSpringsMusic(sampleRate = MUSIC_SAMPLE_RATE): Float32Array {
  return renderCrownMusic(LOOSE_SPRINGS, sampleRate)
}
