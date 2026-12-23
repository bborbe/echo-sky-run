/**
 * World 5's music, The Crown of Hours: three versions to choose from, none of them played by a level yet. Each is
 * a waltz of 30 s over a ticking clock, and each brings back the opening of all four earlier worlds' tunes, note
 * for note and in its own rhythm, moved only to another key:
 *
 * - "Grand Escapement" (D major, 144 bpm): the palace in full, strings and horns. The tune swings up a sixth and
 *   back like a pendulum; the four worlds pass by one after another in its middle part.
 * - "Quick Hands" (A major, 192 bpm): small and running, plucked strings and a music box. Each of its four phrases
 *   ends with another world, like four doors of one clock.
 * - "Five to Sunset" (C minor, 96 bpm): one lonely voice. Whenever its tune comes to rest a world answers from far
 *   away, and in the last bar the clock itself stands still.
 *
 * Long notes stay below 1.5 kHz, where the Echo's own sounds begin.
 */
import { hz } from './recipes.ts'
import {
  accordionNote, foldTail, glassBell, horn, lowBrass, MELODY, MUSIC_SAMPLE_RATE, playTune, PRISM_MELODY, renderLoopPasses, roundOff, shipBell,
  THUNDER_MELODY, tubaBass, WORLD2_MELODY, type Chord, type Tune,
} from './score.ts'
import type { Voice } from './synth.ts'

export const CROWN_BEATS_PER_BAR = 3
/** The grid is a sixth of a beat, so that straight eighths (3) and World 4's swung triplets (2) both fit it. */
export const CROWN_STEPS_PER_BEAT = 6
export const CROWN_STEPS_PER_BAR = CROWN_BEATS_PER_BAR * CROWN_STEPS_PER_BEAT

/** The opening of an earlier world's tune: where it comes from, and its own grid step in steps of this one. */
export interface CrownSource {
  readonly tune: Tune
  readonly stretch: number
}

/** The four earlier worlds, in order. */
export const CROWN_SOURCES: readonly CrownSource[] = [
  { tune: MELODY, stretch: 3 },
  { tune: WORLD2_MELODY, stretch: 3 },
  { tune: PRISM_MELODY, stretch: 6 },
  { tune: THUNDER_MELODY, stretch: 2 },
]

/** The first two waltz bars of world `world`'s tune in its own rhythm, moved by `shift` half steps. */
function quote(world: 1 | 2 | 3 | 4, shift: number): Tune {
  const { tune, stretch } = CROWN_SOURCES[world - 1]
  const notes = tune.flat()
  let next = 0
  return [0, 1].map(() => {
    const row: [number | null, number][] = []
    for (let left = CROWN_STEPS_PER_BAR; left > 0; ) {
      const [note, len] = notes[next++]
      row.push([note === null ? null : note + shift, len * stretch])
      left -= len * stretch
    }
    return row
  })
}

/** The voices of a version by their job, so that a test can weigh them against each other. */
export interface CrownParts {
  readonly tune: Voice[]
  readonly chords: Voice[]
  readonly bass: Voice[]
  readonly clock: Voice[]
}

export interface CrownVersion {
  readonly title: string
  readonly bpm: number
  readonly bars: number
  /** One chord per bar. */
  readonly harmony: readonly string[]
  /** Everything that is sung, one row per bar; in "Five to Sunset" the worlds have a line of their own. */
  readonly melody: Tune
  readonly memories?: Tune
  /** The bar each world's quote starts in, counted from 0, and how far it is moved, in half steps. */
  readonly quotes: readonly { readonly bar: number; readonly shift: number }[]
  /** Bars in which the clock does not tick. */
  readonly still: readonly number[]
  /** A fixed scale from the raw mix, set to sound as loud as World 4's track, midway between the others. */
  readonly level: number
  readonly parts: () => CrownParts
}

export function crownLoopSeconds(version: CrownVersion): number {
  return (version.bars * CROWN_BEATS_PER_BAR * 60) / version.bpm
}

const emptyParts = (): CrownParts => ({ tune: [], chords: [], bass: [], clock: [] })
const REST: Tune = [[[null, CROWN_STEPS_PER_BAR]]]

/** One beat of the clock: a small wooden knock, higher on the tick than on the tock, and the click of its wheel. */
function clockBeat(voices: Voice[], at: number, tick: boolean, gain: number): void {
  const freq = tick ? 1180 : 880
  voices.push({ wave: 'sine', at, dur: 0.045, freq, freqEnd: freq * 0.92, gain, attack: 0.001, decay: 0.045, sustain: 0 })
  voices.push({ wave: 'noise', at, dur: 0.012, freq: 0, gain: gain * 0.55, attack: 0.001, decay: 0.012, sustain: 0, highpass: 4200, lowpass: 9000, seed: tick ? 97 : 98 })
}

/** A section of bowed strings: a broad saw pair that swells into its note. */
function strings(voices: Voice[], at: number, dur: number, midi: number, gain: number): void {
  voices.push({
    wave: 'saw', at, dur, freq: hz(midi), gain, detune: 11, attack: 0.045, decay: 0.2, sustain: 0.8, release: 0.16, lowpass: 1100, lowpassEnv: 1100,
    ...(dur >= 0.5 ? { vibratoRate: 5.4, vibratoDepth: 0.13, vibratoDelay: 0.2 } : {}),
  })
}

/** A plucked string: a dull saw for the finger, a triangle for the body. */
function pluck(voices: Voice[], at: number, midi: number, gain: number, ring = 0.3): void {
  voices.push({ wave: 'triangle', at, dur: ring, freq: hz(midi), gain, attack: 0.003, decay: ring, sustain: 0 })
  voices.push({ wave: 'saw', at, dur: ring * 0.5, freq: hz(midi), gain: gain * 0.4, detune: 6, attack: 0.003, decay: ring * 0.5, sustain: 0, lowpass: 700, lowpassEnv: 1500 })
}

/** World 1's music box: a sine and the tink two octaves above it. */
function musicBox(voices: Voice[], at: number, midi: number, gain: number): void {
  voices.push({ wave: 'sine', at, dur: 0.4, freq: hz(midi), gain, attack: 0.003, decay: 0.4, sustain: 0 })
  voices.push({ wave: 'sine', at, dur: 0.08, freq: hz(midi) * 4, gain: gain * 0.16, decay: 0.08, sustain: 0 })
}

/** World 1's brass lead. */
function brass(voices: Voice[], at: number, dur: number, midi: number, gain: number): void {
  voices.push({ wave: 'saw', at, dur, freq: hz(midi), gain, detune: 7, attack: 0.02, decay: 0.12, sustain: 0.65, release: 0.08, lowpass: 900, lowpassEnv: 2200 })
}

/** A kettledrum, tuned to the bass. */
function kettledrum(voices: Voice[], at: number, midi: number, gain: number): void {
  voices.push({ wave: 'sine', at, dur: 0.3, freq: hz(midi) * 1.25, freqEnd: hz(midi), gain, attack: 0.002, decay: 0.3, sustain: 0 })
}

// --- "Grand Escapement"

const GRAND_CHORDS: Readonly<Record<string, Chord>> = {
  D: { bass: 38, tones: [57, 62, 66] },
  'D/F#': { bass: 42, tones: [57, 62, 66] },
  G: { bass: 43, tones: [59, 62, 67] },
  'G/B': { bass: 47, tones: [59, 62, 67] },
  Gm: { bass: 43, tones: [58, 62, 67] },
  A7: { bass: 45, tones: [57, 61, 67] },
  Am: { bass: 45, tones: [57, 60, 64] },
  Bm: { bass: 47, tones: [59, 62, 66] },
  Em: { bass: 40, tones: [59, 64, 67] },
}

/** The pendulum: a sixth up and back, each swing wider than the last. */
const GRAND_SWING: Tune = [
  [[69, 6], [78, 12]],
  [[71, 6], [79, 12]],
  [[73, 6], [81, 6], [79, 6]],
  [[78, 12], [76, 6]],
  [[74, 6], [83, 12]],
]

/** The horns' second voice under the tune's return, bars 17 to 24. */
const GRAND_UNDER: Tune = [[[66, 18]], [[67, 18]], [[69, 12], [64, 6]], [[69, 12], [67, 6]], [[66, 18]], [[67, 12], [70, 6]], [[67, 18]], [[66, 12], [null, 6]]]

export const GRAND_ESCAPEMENT: CrownVersion = {
  title: 'Grand Escapement',
  bpm: 144,
  bars: 24,
  harmony: ['D', 'G', 'A7', 'D/F#', 'Bm', 'Em', 'A7', 'D', 'D', 'Bm', 'G', 'G/B', 'Em', 'Bm', 'Am', 'A7', 'D', 'G', 'A7', 'D/F#', 'Bm', 'Gm', 'A7', 'D'],
  melody: [
    ...GRAND_SWING,
    [[81, 6], [79, 6], [76, 6]],
    [[78, 9], [76, 3], [73, 6]],
    [[74, 12], [null, 6]],
    ...quote(1, -3),
    ...quote(2, 0),
    ...quote(3, 2),
    ...quote(4, 9),
    ...GRAND_SWING,
    // the same way home through G minor, for the sun that does not set
    [[82, 6], [79, 6], [74, 6]],
    [[78, 9], [76, 3], [73, 6]],
    [[74, 12], [null, 6]],
  ],
  quotes: [{ bar: 8, shift: -3 }, { bar: 10, shift: 0 }, { bar: 12, shift: 2 }, { bar: 14, shift: 9 }],
  still: [],
  level: 1.14,
  parts: grandParts,
}

function grandParts(): CrownParts {
  const { bpm, bars, harmony, melody } = GRAND_ESCAPEMENT
  const parts = emptyParts()
  const { tune, chords, bass, clock } = parts
  const beat = 60 / bpm
  const step = beat / CROWN_STEPS_PER_BEAT
  const play = (from: number, to: number, hold: number, voice: (at: number, dur: number, midi: number) => void): void =>
    playTune(melody, from, to, CROWN_STEPS_PER_BAR, step, hold, voice)

  for (const from of [0, 16]) {
    play(from, from + 8, 0.95, (at, dur, midi) => {
      strings(tune, at, dur, midi, 0.25)
      horn(tune, at, dur, midi - 12, 0.16)
    })
  }
  play(8, 10, 0.88, (at, dur, midi) => brass(tune, at, dur, midi, 0.3))
  play(10, 12, 0.92, (at, dur, midi) => accordionNote(tune, at, dur, midi, 0.3))
  play(12, 14, 0.95, (at, dur, midi) => {
    glassBell(tune, at, midi, 0.18, { ring: 0.7, echoes: [[0.42, 0.2]] })
    strings(tune, at, dur, midi - 12, 0.14)
  })
  play(14, 16, 0.88, (at, dur, midi) => {
    horn(tune, at, dur, midi, 0.13)
    lowBrass(tune, at, dur, midi - 12, 0.16)
  })
  playTune(GRAND_UNDER, 0, 8, CROWN_STEPS_PER_BAR, step, 0.95, (at, dur, midi) => horn(chords, at + 16 * 3 * beat, dur, midi, 0.08))

  for (let bar = 0; bar < bars; bar++) {
    const chord = GRAND_CHORDS[harmony[bar]]
    const barAt = bar * CROWN_BEATS_PER_BAR * beat
    const visit = bar >= 8 && bar < 16
    tubaBass(bass, barAt, beat * 1.5, chord.bass, 0.2)
    kettledrum(bass, barAt, chord.bass, visit ? 0.09 : 0.15)
    for (const tone of chord.tones) {
      for (const b of [1, 2]) {
        chords.push({ wave: 'saw', at: barAt + b * beat, dur: beat * 0.42, freq: hz(tone), gain: b === 1 ? 0.075 : 0.06, detune: 9, attack: 0.012, decay: 0.1, sustain: 0.6, release: 0.08, lowpass: 900, lowpassEnv: 700 })
      }
      if (!visit) strings(chords, barAt, beat * 2.9, tone, 0.035)
    }
    for (let b = 0; b < CROWN_BEATS_PER_BAR; b++) clockBeat(clock, barAt + b * beat, (bar * CROWN_BEATS_PER_BAR + b) % 2 === 0, 0.13)
  }
  // A roll of the kettledrum brings the tune back, and the tower's bell strikes under it.
  for (let e = 0; e < 4; e++) kettledrum(bass, (15 * 3 + 1 + e / 2) * beat, 45, 0.06 + e * 0.025)
  shipBell(chords, 16 * 3 * beat, hz(62), 0.11)
  return parts
}

// --- "Quick Hands"

const QUICK_CHORDS: Readonly<Record<string, Chord>> = {
  A: { bass: 45, tones: [61, 64, 69] },
  'A/C#': { bass: 49, tones: [61, 64, 69] },
  D: { bass: 38, tones: [62, 66, 69] },
  'D/F#': { bass: 42, tones: [62, 66, 69] },
  E7: { bass: 40, tones: [62, 64, 68] },
  E5: { bass: 40, tones: [59, 64, 71] },
  'F#m': { bass: 42, tones: [61, 66, 69] },
  Bm: { bass: 47, tones: [62, 66, 71] },
  'C#7': { bass: 49, tones: [59, 65, 68] },
}

/** The key in the toy's back: one little turn, wound up step by step to the top. */
const QUICK_WINDING: Tune = [
  [[73, 3], [76, 3], [73, 6], [69, 6]],
  [[74, 3], [78, 3], [74, 6], [71, 6]],
  [[76, 3], [80, 3], [83, 6], [80, 6]],
  [[81, 12], [null, 6]],
]

export const QUICK_HANDS: CrownVersion = {
  title: 'Quick Hands',
  bpm: 192,
  bars: 32,
  harmony: [
    'A', 'Bm', 'E7', 'A', 'D', 'E7', 'A', 'F#m', 'A', 'Bm', 'E7', 'A', 'D', 'E7', 'A', 'A/C#',
    'D', 'D/F#', 'A/C#', 'E7', 'Bm', 'C#7', 'F#m', 'E7', 'A', 'Bm', 'E7', 'A', 'D', 'Bm', 'E5', 'E7',
  ],
  melody: [
    ...QUICK_WINDING,
    [[81, 6], [80, 3], [78, 3], [76, 6]],
    [[74, 6], [73, 3], [74, 3], [71, 6]],
    ...quote(1, 4),
    ...QUICK_WINDING,
    [[78, 6], [76, 3], [74, 3], [78, 6]],
    [[76, 6], [74, 3], [73, 3], [71, 6]],
    ...quote(2, 2),
    // the bridge, in longer steps
    [[78, 6], [74, 3], [78, 3], [81, 6]],
    [[81, 12], [78, 6]],
    [[76, 6], [73, 3], [76, 3], [81, 6]],
    [[80, 12], [76, 6]],
    [[74, 6], [71, 3], [74, 3], [78, 6]],
    [[77, 12], [80, 6]],
    ...quote(3, 4),
    ...QUICK_WINDING,
    [[81, 6], [80, 3], [78, 3], [76, 6]],
    [[74, 6], [73, 3], [74, 3], [71, 6]],
    ...quote(4, 4),
  ],
  quotes: [{ bar: 6, shift: 4 }, { bar: 14, shift: 2 }, { bar: 22, shift: 4 }, { bar: 30, shift: 4 }],
  still: [],
  level: 0.98,
  parts: quickParts,
}

/** The music box runs up and down the chord, one note an eighth. */
const QUICK_RUN = [0, 1, 2, 3, 2, 1] as const

function quickParts(): CrownParts {
  const { bpm, bars, harmony, melody } = QUICK_HANDS
  const parts = emptyParts()
  const { tune, chords, bass, clock } = parts
  const beat = 60 / bpm
  const step = beat / CROWN_STEPS_PER_BEAT
  const play = (from: number, to: number, hold: number, voice: (at: number, dur: number, midi: number) => void): void =>
    playTune(melody, from, to, CROWN_STEPS_PER_BAR, step, hold, voice)

  // The tune is plucked, and a small flute holds what the plucked string cannot.
  const lead = (at: number, dur: number, midi: number): void => {
    pluck(tune, at, midi, 0.18, 0.26)
    tune.push({ wave: 'triangle', at, dur, freq: hz(midi), gain: 0.08, attack: 0.02, decay: 0.1, sustain: 0.75, release: 0.06 })
  }
  for (const from of [0, 8, 16, 24]) play(from, from + 6, 0.85, lead)
  play(6, 8, 0.85, (at, dur, midi) => {
    musicBox(tune, at, midi, 0.19)
    brass(tune, at, dur, midi, 0.24)
  })
  play(14, 16, 0.92, (at, dur, midi) => accordionNote(tune, at, dur, midi, 0.36))
  play(22, 24, 0.95, (at, _dur, midi) => glassBell(tune, at, midi, 0.2, { ring: 0.55, echoes: [[0.3125, 0.18]] }))
  play(30, 32, 0.85, (at, dur, midi) => {
    lowBrass(tune, at, dur, midi, 0.26)
    pluck(tune, at, midi + 12, 0.13)
  })

  for (let bar = 0; bar < bars; bar++) {
    const chord = QUICK_CHORDS[harmony[bar]]
    const barAt = bar * CROWN_BEATS_PER_BAR * beat
    const visit = bar % 8 >= 6
    pluck(bass, barAt, chord.bass, 0.3, 0.42)
    bass.push({ wave: 'sine', at: barAt, dur: beat * 0.9, freq: hz(chord.bass), gain: 0.1, attack: 0.006, decay: 0.2, sustain: 0.5, release: 0.06 })
    for (const b of [1, 2]) for (const tone of chord.tones) pluck(chords, barAt + b * beat, tone, 0.07, 0.16)
    for (let e = 0; e < CROWN_BEATS_PER_BAR * 2; e++) {
      const at = barAt + (e * beat) / 2
      // While a world visits, the box keeps out of its way and only the clock runs on.
      const tone = QUICK_RUN[e] === 3 ? chord.tones[0] + 12 : chord.tones[QUICK_RUN[e]]
      if (!visit) musicBox(chords, at, tone + (bar >= 16 && bar < 24 ? 0 : 12), 0.04)
      clockBeat(clock, at, e % 2 === 0, e === 0 ? 0.13 : e % 2 === 0 ? 0.095 : 0.045)
    }
  }
  // A small bell on the last beat rings on into the next pass.
  shipBell(chords, (bars * CROWN_BEATS_PER_BAR - 1) * beat, hz(76), 0.07)
  return parts
}

// --- "Five to Sunset"

const SUNSET_CHORDS: Readonly<Record<string, Chord>> = {
  Cm: { bass: 36, tones: [60, 63, 67] },
  Ab: { bass: 44, tones: [60, 63, 68] },
  Eb: { bass: 39, tones: [58, 63, 67] },
  'Eb/G': { bass: 43, tones: [58, 63, 67] },
  Fm: { bass: 41, tones: [60, 63, 68] },
  Bb: { bass: 46, tones: [58, 62, 65] },
  Bb7: { bass: 46, tones: [58, 62, 68] },
  Gm: { bass: 43, tones: [58, 62, 67] },
  G7: { bass: 43, tones: [59, 62, 65] },
  G: { bass: 43, tones: [55, 62, 67] },
}

export const FIVE_TO_SUNSET: CrownVersion = {
  title: 'Five to Sunset',
  bpm: 96,
  bars: 16,
  harmony: ['Fm', 'Bb7', 'Eb', 'Cm', 'Eb/G', 'Fm', 'Bb', 'G7', 'Ab', 'Bb7', 'Cm', 'Gm', 'Fm', 'G7', 'Cm', 'G'],
  melody: [
    // one phrase, four times: a leap up a sixth, a sinking back, and a rest
    [[72, 12], [80, 6]],
    [[79, 9], [77, 3], [74, 6]],
    [[75, 18]],
    ...REST,
    [[70, 12], [79, 6]],
    [[77, 9], [75, 3], [72, 6]],
    [[74, 18]],
    ...REST,
    [[75, 12], [84, 6]],
    [[82, 9], [80, 3], [77, 6]],
    [[79, 18]],
    ...REST,
    [[72, 12], [80, 6]],
    [[79, 9], [77, 3], [71, 6]],
    [[72, 18]],
    ...REST,
  ],
  memories: [...REST, ...REST, ...quote(1, 10), ...REST, ...REST, ...quote(2, 3), ...REST, ...REST, ...quote(3, -2), ...REST, ...REST, ...quote(4, 0)],
  quotes: [{ bar: 2, shift: 10 }, { bar: 6, shift: 3 }, { bar: 10, shift: -2 }, { bar: 14, shift: 0 }],
  still: [15],
  level: 1.02,
  parts: sunsetParts,
}

function sunsetParts(): CrownParts {
  const { bpm, bars, harmony, melody, memories = [], still } = FIVE_TO_SUNSET
  const parts = emptyParts()
  const { tune, chords, bass, clock } = parts
  const beat = 60 / bpm
  const step = beat / CROWN_STEPS_PER_BEAT

  // One voice, between an ocarina and a clarinet; its long notes fade while a world answers.
  playTune(melody, 0, bars, CROWN_STEPS_PER_BAR, step, 0.97, (at, dur, midi) => {
    const resting = dur > 2 * beat
    tune.push({ wave: 'triangle', at, dur, freq: hz(midi), gain: 0.2, attack: 0.05, decay: resting ? dur - 0.05 : 0.25, sustain: resting ? 0.3 : 0.8, release: resting ? 0.6 : 0.14, vibratoRate: 4.8, vibratoDepth: 0.14, vibratoDelay: 0.25 })
    tune.push({ wave: 'saw', at, dur, freq: hz(midi), gain: 0.05, detune: 8, attack: 0.08, decay: resting ? dur - 0.08 : 0.25, sustain: resting ? 0.2 : 0.75, release: resting ? 0.5 : 0.14, lowpass: 1000, lowpassEnv: 500 })
  })
  const remember = (from: number, voice: (at: number, dur: number, midi: number) => void): void =>
    playTune(memories, from, from + 2, CROWN_STEPS_PER_BAR, step, 0.92, voice)
  remember(2, (at, _dur, midi) => musicBox(tune, at, midi, 0.15))
  remember(6, (at, dur, midi) => accordionNote(tune, at, dur, midi, 0.2))
  remember(10, (at, _dur, midi) => glassBell(tune, at, midi, 0.15, { ring: 0.9, echoes: [[0.42, 0.24]] }))
  remember(14, (at, dur, midi) => horn(tune, at, dur, midi, 0.25))

  for (let bar = 0; bar < bars; bar++) {
    const chord = SUNSET_CHORDS[harmony[bar]]
    const barAt = bar * CROWN_BEATS_PER_BAR * beat
    bass.push({ wave: 'triangle', at: barAt, dur: beat * 2.2, freq: hz(chord.bass), gain: 0.19, attack: 0.02, decay: 0.7, sustain: 0.5, release: 0.4 })
    bass.push({ wave: 'saw', at: barAt, dur: beat * 2.2, freq: hz(chord.bass), gain: 0.05, detune: 5, attack: 0.02, decay: 0.7, sustain: 0.4, release: 0.4, lowpass: 420 })
    for (const [i, tone] of chord.tones.entries()) {
      chords.push({ wave: 'saw', at: barAt, dur: beat * 2.8, freq: hz(tone), gain: 0.06, detune: 12, attack: 0.3, decay: 0.4, sustain: 0.8, release: 0.45, lowpass: 750 })
      if (!still.includes(bar)) for (const b of [1, 2]) pluck(chords, barAt + b * beat + i * 0.018, tone, b === 1 ? 0.075 : 0.06, 0.5)
    }
    if (!still.includes(bar)) for (let b = 0; b < CROWN_BEATS_PER_BAR; b++) clockBeat(clock, barAt + b * beat, (bar * CROWN_BEATS_PER_BAR + b) % 2 === 0, 0.13)
  }
  return parts
}

/** The three versions of World 5's music. */
export const CROWN_VERSIONS: readonly CrownVersion[] = [GRAND_ESCAPEMENT, QUICK_HANDS, FIVE_TO_SUNSET]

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
