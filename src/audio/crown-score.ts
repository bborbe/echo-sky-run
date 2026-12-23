/**
 * World 5's music, The Crown of Hours: three versions to choose from, none of them played by a level yet.
 *
 * - "Chasing Sunset" (B flat major, 168 bpm in three): a swinging waltz that runs after the sun. The hook leaps up a
 *   fifth, then a sixth; the second part climbs to the top of the tune over a borrowed chord.
 * - "Palace Guard" (112 bpm in four): the same tune as a march. A bar of the waltz lasts as long as half a bar of
 *   the march, so both walk at one pace; the tune's return is lifted a whole step.
 * - "Loose Springs" (D major, 120 bpm in four): a clockwork toy with a bouncing bass and a sneaking tune of its own.
 *
 * Bass and drums drive, as in World 4's "Thunder Shift", with about as many bass notes and chord changes a second.
 * The clock ticks quietly on the beat and never between. The four earlier worlds answer in the tune's rests: the
 * opening notes of each, in the rhythm of the piece. Long notes stay below 1.5 kHz, where the Echo's sounds begin.
 */
import { hz } from './recipes.ts'
import {
  accordionNote, foldTail, glassBell, horn, kick, lowBrass, MELODY, MUSIC_SAMPLE_RATE, playTune, PRISM_MELODY, rattle, renderLoopPasses, roundOff,
  shipBell, THUNDER_MELODY, tom, tubaBass, WORLD2_MELODY, type Chord, type Tune,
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
  /** Chords in equal parts of a bar: one a bar in the waltz, two in the pieces in four. */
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
const transposed = (tune: Tune, shift: number): Tune => tune.map((row) => row.map(([note, len]) => [note === null ? null : note + shift, len]))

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

/** A trumpet section: brighter than the horns, tongued at the front of the note. */
function trumpet(voices: Voice[], at: number, dur: number, midi: number, gain: number): void {
  voices.push({
    wave: 'saw', at, dur, freq: hz(midi), gain, detune: 7, attack: 0.012, decay: 0.12, sustain: 0.8, release: 0.07, lowpass: 900, lowpassEnv: 2300,
    ...(dur >= 0.45 ? { vibratoRate: 5.6, vibratoDepth: 0.13, vibratoDelay: 0.2 } : {}),
  })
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

// --- the tune that "Chasing Sunset" and "Palace Guard" share, in B flat, written as the waltz plays it

/** The hook, bars 1 to 8: two quick steps down into a leap, three times, each time to another height. */
const HOOK: Tune = [
  [[74, 8], [74, 4], [72, 12], [70, 12]],
  [[77, 24], [null, 12]],
  [[72, 8], [72, 4], [70, 12], [68, 12]],
  [[75, 24], [null, 12]],
  [[74, 8], [74, 4], [72, 12], [70, 12]],
  [[79, 24], [null, 12]],
  [[75, 8], [74, 4], [72, 12], [77, 12]],
  [[70, 24], [null, 12]],
]

/** The lift, bars 9 to 16: a long line that climbs to the tune's highest note in its last-but-one bar. */
const LIFT: Tune = [
  [[70, 20], [69, 4], [70, 12]],
  [[77, 24], [74, 12]],
  [[79, 20], [77, 4], [75, 12]],
  [[74, 24], [null, 12]],
  [[75, 20], [74, 4], [75, 12]],
  [[81, 24], [77, 12]],
  [[82, 20], [80, 4], [78, 12]],
  [[77, 24], [null, 12]],
]

/** The horns' own line under the hook's return: it moves while the tune holds. */
const COUNTER: Tune = [
  [[65, 36]],
  [[65, 12], [67, 12], [70, 12]],
  [[68, 36]],
  [[67, 12], [68, 12], [72, 12]],
  [[70, 36]],
  [[70, 12], [72, 12], [76, 12]],
  [[69, 36]],
  [[65, 24], [null, 12]],
]

const CROWN_CHORDS: Readonly<Record<string, Chord>> = {
  Bb: { bass: 46, tones: [62, 65, 70] },
  'Bb/D': { bass: 38, tones: [62, 65, 70] },
  Ab: { bass: 44, tones: [60, 63, 68] },
  Eb: { bass: 39, tones: [63, 67, 70] },
  F: { bass: 41, tones: [60, 65, 69] },
  F7: { bass: 41, tones: [60, 63, 69] },
  Gm: { bass: 43, tones: [62, 67, 70] },
  Gb: { bass: 42, tones: [61, 66, 70] },
  C7: { bass: 36, tones: [60, 64, 70] },
  Bb5: { bass: 46, tones: [58, 65, 70] },
  // the march's lifted return
  C: { bass: 36, tones: [60, 64, 67] },
  'C/E': { bass: 40, tones: [60, 64, 67] },
  D7: { bass: 38, tones: [60, 66, 69] },
  G7: { bass: 43, tones: [59, 65, 67] },
  C5: { bass: 36, tones: [60, 67, 72] },
}

const FIRST_PARTS = ['Bb', 'Bb', 'Ab', 'Ab', 'Bb', 'Eb', 'F7', 'Bb', 'Gm', 'Gm', 'Eb', 'Bb', 'Eb', 'F', 'Gb'] as const

const REST = (steps: number): Tune[number] => [[null, steps]]

// --- "Chasing Sunset"

export const CHASING_SUNSET: CrownVersion = {
  title: 'Chasing Sunset',
  bpm: 168,
  beatsPerBar: 3,
  bars: 28,
  harmony: [...FIRST_PARTS, 'F7', 'Bb', 'Bb/D', 'Ab', 'Ab', 'Bb/D', 'C7', 'F7', 'Bb', 'Bb5', 'Bb5', 'Ab', 'F7'],
  // the last four bars belong to the worlds
  melody: [...HOOK, ...LIFT, ...HOOK, REST(36), REST(36), REST(36), REST(36)],
  answers: [
    { world: 1, bar: 7, step: 12, shift: 5, rhythm: [8, 4, 8, 4, 12, 12] },
    { world: 3, bar: 11, step: 12, shift: -4, rhythm: [8, 4, 8, 4, 8, 4, 12] },
    { world: 4, bar: 24, step: 0, shift: -2, rhythm: [12, -8, 4, 12, 8, 4, 20] },
    { world: 2, bar: 26, step: 0, shift: 1, rhythm: [20, 4, 12, 8, 4, 12, 12] },
  ],
  level: 0.88,
  parts: chaseParts,
}

function chaseParts(): CrownParts {
  const { bpm, bars, harmony, melody } = CHASING_SUNSET
  const parts = emptyParts()
  const { tune, answers, chords, bass, drums, clock } = parts
  const beat = 60 / bpm
  const step = beat / CROWN_STEPS_PER_BEAT
  const perBar = 3 * CROWN_STEPS_PER_BEAT

  const lead: Play = (at, dur, midi) => {
    trumpet(tune, at, dur, midi, 0.29)
    horn(tune, at, dur, midi - 12, 0.17)
  }
  playTune(melody, 0, 8, perBar, step, 0.88, lead)
  playTune(melody, 8, 16, perBar, step, 0.95, (at, dur, midi) => {
    strings(tune, at, dur, midi, 0.28)
    horn(tune, at, dur, midi - 12, 0.2)
  })
  playTune(melody, 16, 24, perBar, step, 0.88, lead)
  playTune(COUNTER, 0, 8, perBar, step, 0.95, (at, dur, midi) => horn(chords, at + 16 * perBar * step, dur, midi, 0.1))
  playAnswers(CHASING_SUNSET, step, 0.9, {
    1: (at, _dur, midi) => musicBox(answers, at, midi, 0.17),
    2: (at, dur, midi) => accordionNote(answers, at, dur, midi, 0.34),
    3: (at, _dur, midi) => glassBell(answers, at, midi, 0.17, { ring: 0.6, echoes: [] }),
    4: (at, dur, midi) => {
      lowBrass(answers, at, dur, midi, 0.27)
      trumpet(answers, at, dur, midi + 12, 0.09)
    },
  })

  for (let bar = 0; bar < bars; bar++) {
    const chord = CROWN_CHORDS[harmony[bar]]
    const next = CROWN_CHORDS[harmony[(bar + 1) % bars]]
    const at = (s: number): number => (bar * perBar + s) * step
    const stop = bar === 15
    const shout = bar === 24 || bar === 25

    // The bass leans on one and pushes into three; every other bar a short step leads to the next root.
    tubaBass(bass, at(0), beat * (stop ? 0.8 : 1.35), chord.bass, 0.2)
    if (!stop) tubaBass(bass, at(20), beat * 1.05, chord.bass + (bar % 2 === 0 ? 7 : 0), 0.15)
    if (bar % 2 === 1 && !stop) tubaBass(bass, at(32), step * 3.4, next.bass + (next.bass > chord.bass ? -1 : 2), 0.15)

    // The band answers the push; in the lift it plays on two and three instead, wider.
    if (shout) stab(chords, at(0), 0.16, chord.tones, 0.11)
    else if (!stop) for (const s of bar >= 8 && bar < 16 ? [12, 24] : [12, 20]) stab(chords, at(s), s === 20 ? 0.2 : 0.1, chord.tones, s === 20 ? 0.1 : 0.08)
    if (bar >= 8 && bar < 15) for (const tone of chord.tones) strings(chords, at(0), beat * 2.8, tone, 0.035)

    // Drums: kick on one and before three, a brush on two, the snare on three.
    kick(drums, at(0), 0.36)
    if (!stop) {
      kick(drums, at(20), 0.17)
      rattle(drums, at(12), 0.035, 0.05, 700 + bar)
      rattle(drums, at(24), 0.08, 0.13, 740 + bar)
    } else {
      // everything stops for the toms
      for (const [i, s] of [12, 20, 24, 32].entries()) tom(drums, at(s), 210 - i * 28, 0.2 + i * 0.03)
    }
    if (bar === 7 || bar === 23 || bar === 27) for (const [i, s] of [24, 28, 32].entries()) tom(drums, at(s), 190 - i * 30, 0.17 + i * 0.03)
    for (let b = 0; b < 3; b++) clockBeat(clock, at(b * CROWN_STEPS_PER_BEAT), (bar * 3 + b) % 2 === 0)
  }
  shipBell(chords, 16 * perBar * step, hz(70), 0.09)
  return parts
}

// --- "Palace Guard"

/** How the march says each rhythm of the waltz: dotted and straight, two beats for three. */
const MARCHED: Readonly<Record<string, readonly number[]>> = {
  '8 4 12 12': [9, 3, 6, 6],
  '20 4 12': [15, 3, 6],
  '24 12': [18, 6],
  '12 12 12': [6, 6, 12],
  '36': [24],
}

/** The waltz's bars as half bars of a march, note for note. */
const marched = (tune: Tune): Tune => tune.map((row) => {
  const rhythm = MARCHED[row.map(([, len]) => len).join(' ')]
  return row.map(([note], i) => [note, rhythm[i]])
})

export const PALACE_GUARD: CrownVersion = {
  title: 'Palace Guard',
  bpm: 112,
  beatsPerBar: 4,
  bars: 14,
  harmony: [...FIRST_PARTS, 'G7', 'C', 'C/E', 'Bb', 'Bb', 'C/E', 'D7', 'G7', 'C', 'C5', 'C5', 'Ab', 'F7'],
  // the lift ends a step higher than in the waltz, on the way to C major
  melody: [...marched(HOOK), ...marched(LIFT.slice(0, 7)), [[79, 18], [null, 6]], ...marched(transposed(HOOK, 2)), REST(24), REST(24), REST(24), REST(24)],
  answers: [
    { world: 1, bar: 3, step: 30, shift: 5, rhythm: [6, 6, 6, 6, 6, 12] },
    { world: 3, bar: 5, step: 30, shift: -4, rhythm: [6, 6, 6, 6, 6, 6, 12] },
    { world: 4, bar: 12, step: 0, shift: 0, rhythm: [12, -9, 3, 12, 9, 3] },
    { world: 2, bar: 13, step: 0, shift: 1, rhythm: [9, 3, 12, 6, 6, 6, 6] },
  ],
  level: 0.92,
  parts: guardParts,
}

function guardParts(): CrownParts {
  const { bpm, harmony, melody } = PALACE_GUARD
  const parts = emptyParts()
  const { tune, answers, chords, bass, drums, clock } = parts
  const beat = 60 / bpm
  const step = beat / CROWN_STEPS_PER_BEAT
  const perRow = 2 * CROWN_STEPS_PER_BEAT

  const fife = (at: number, dur: number, midi: number, gain: number): void => {
    tune.push({ wave: 'triangle', at, dur, freq: hz(midi), gain, attack: 0.012, decay: 0.08, sustain: 0.75, release: 0.05, vibratoRate: 6, vibratoDepth: 0.12, vibratoDelay: 0.15 })
  }
  // Fifes and one trumpet march in, the horns take the lift, and the whole band has the return.
  playTune(melody, 0, 8, perRow, step, 0.85, (at, dur, midi) => {
    fife(at, dur, midi, 0.16)
    trumpet(tune, at, dur, midi, 0.2)
  })
  playTune(melody, 8, 16, perRow, step, 0.93, (at, dur, midi) => {
    horn(tune, at, dur, midi, 0.28)
    horn(tune, at, dur, midi - 12, 0.17)
  })
  playTune(melody, 16, 24, perRow, step, 0.86, (at, dur, midi) => {
    trumpet(tune, at, dur, midi, 0.29)
    fife(at, dur, midi, 0.07)
    lowBrass(tune, at, dur, midi - 12, 0.1)
  })
  playTune(marched(transposed(COUNTER, 2)), 0, 8, perRow, step, 0.93, (at, dur, midi) => horn(chords, at + 16 * perRow * step, dur, midi, 0.09))
  playAnswers(PALACE_GUARD, step, 0.88, {
    1: (at, _dur, midi) => musicBox(answers, at, midi, 0.2),
    2: (at, dur, midi) => accordionNote(answers, at, dur, midi, 0.32),
    3: (at, _dur, midi) => glassBell(answers, at, midi, 0.2, { ring: 0.55, echoes: [] }),
    4: (at, dur, midi) => {
      lowBrass(answers, at, dur, midi, 0.28)
      trumpet(answers, at, dur, midi + 12, 0.09)
    },
  })

  const snare = (at: number, gain: number, seed: number): void => rattle(drums, at, gain > 0.1 ? 0.09 : 0.045, gain, seed)
  for (let row = 0; row < harmony.length; row++) {
    const chord = CROWN_CHORDS[harmony[row]]
    const next = CROWN_CHORDS[harmony[(row + 1) % harmony.length]]
    const at = (s: number): number => (row * perRow + s) * step
    const stop = row === 15
    const shout = row === 24 || row === 25

    // Left, right: the tuba on the beat, root and fifth, and a step into every second bar.
    tubaBass(bass, at(0), beat * 0.8, chord.bass, 0.23)
    if (!stop) tubaBass(bass, at(12), beat * 0.6, row % 4 === 3 ? next.bass + (next.bass > chord.bass ? -1 : 2) : chord.bass + (chord.bass > 40 ? -5 : 7), 0.16)
    if (shout) stab(chords, at(0), 0.16, chord.tones, 0.11)
    else if (!stop) {
      stab(chords, at(12), 0.12, chord.tones, 0.1)
      if (row >= 8) stab(chords, at(18), 0.07, chord.tones, 0.06)
    }
    if (row >= 8 && row < 15) for (const tone of chord.tones) strings(chords, at(0), beat * 1.9, tone, 0.035)

    // The drum: the beat on two and four, with the drag that marching drums put before it.
    kick(drums, at(0), 0.36)
    if (stop) for (let s = 6; s < perRow; s += 3) snare(at(s), 0.05 + s * 0.0045, 800 + s)
    else {
      snare(at(12), 0.15, 820 + row)
      snare(at(9), 0.045, 860 + row)
      if (row % 2 === 1) for (const s of [18, 21]) snare(at(s), 0.06, 900 + row + s)
    }
    if (row === 7 || row === 23 || row === 27) for (const [i, s] of [15, 18, 21].entries()) tom(drums, at(s), 190 - i * 30, 0.16 + i * 0.03)
    for (let b = 0; b < 2; b++) clockBeat(clock, at(b * CROWN_STEPS_PER_BEAT), b === 0)
  }
  shipBell(chords, 16 * perRow * step, hz(72), 0.09)
  return parts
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

/** The three versions of World 5's music. */
export const CROWN_VERSIONS: readonly CrownVersion[] = [CHASING_SUNSET, PALACE_GUARD, LOOSE_SPRINGS]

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
