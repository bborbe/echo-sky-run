/**
 * Level 2-4's music, "Last Departure": World 2's harbour shanty on the evening the steamer leaves. The accordion
 * plays that tune in the same G major and the same 6/8, a little faster (104 to the dotted quarter, not 96), and a
 * step in the bass before every bar pulls it on. A fiddle joins from the second section, and has the farewell to
 * itself: eight new bars that borrow C minor. The last bar stays open on D, so every pass sets off again.
 *
 * It stays below the boss that follows it: no engine, no low horn, no galloping bass and no minor key.
 */
import { hz } from './recipes.ts'
import { accordionNote, foldTail, MUSIC_SAMPLE_RATE, playTune, renderLoopPasses, roundOff, shipBell, WORLD2_BPM, WORLD2_MELODY, type Chord, type Tune } from './score.ts'
import type { Voice } from './synth.ts'

export const DEPARTURE_BPM = 104
export const DEPARTURE_BARS = 40
export const DEPARTURE_EIGHTHS_PER_BAR = 6
const EIGHTH = 60 / DEPARTURE_BPM / 3
export const DEPARTURE_LOOP_SECONDS = DEPARTURE_BARS * DEPARTURE_EIGHTHS_PER_BAR * EIGHTH
/** The farewell: the fiddle's eight bars. */
export const DEPARTURE_FAREWELL = { from: 24, to: 32 } as const

const CHORDS: Readonly<Record<string, Chord>> = {
  G: { bass: 43, tones: [62, 67, 71] },
  C: { bass: 48, tones: [64, 67, 72] },
  Cm: { bass: 48, tones: [63, 67, 72] },
  D: { bass: 50, tones: [62, 66, 69] },
  Em: { bass: 40, tones: [64, 67, 71] },
  Am: { bass: 45, tones: [64, 69, 72] },
}

/** The bass note that steps into a chord's root from beside it, inside the key. */
const STEP_INTO: Readonly<Record<string, number>> = { G: 45, C: 47, Cm: 47, D: 48, Em: 42, Am: 43 }

/** One chord per bar. */
export const DEPARTURE_HARMONY: readonly string[] = [
  // the harbour's A tune, both halves
  'G', 'G', 'C', 'G', 'Em', 'C', 'D', 'D', 'G', 'G', 'C', 'G', 'D', 'D', 'G', 'G',
  // the first half of its B tune
  'Em', 'Em', 'C', 'C', 'G', 'G', 'D', 'D',
  // the farewell
  'C', 'Cm', 'G', 'Em', 'Am', 'Cm', 'G', 'D',
  // the second half of the B tune, left open
  'G', 'G', 'C', 'D', 'Em', 'C', 'D', 'D',
]

/** The tune, one row per bar: the accordion's, and the fiddle's in the farewell. */
export const DEPARTURE_MELODY: Tune = [
  ...WORLD2_MELODY.slice(0, 24),
  [[79, 3], [76, 3]],
  [[75, 4], [74, 1], [72, 1]],
  [[74, 3], [71, 2], [67, 1]],
  [[71, 5], [null, 1]],
  [[69, 1], [71, 1], [72, 1], [76, 3]],
  [[75, 3], [72, 3]],
  [[74, 4], [71, 2]],
  [[69, 2], [74, 1], [78, 3]],
  ...WORLD2_MELODY.slice(24, 31),
  [[69, 1], [71, 1], [74, 1], [78, 3]],
]

/** The fiddle's long notes under the accordion, by the bar they start in. */
const UNDER_A: Tune = [[[59, 6]], [[62, 3], [59, 3]], [[60, 6]], [[59, 3], [62, 3]], [[57, 3], [62, 3]], [[66, 6]], [[67, 3], [62, 3]], [[59, 6]]]
const UNDER_LAST: Tune = [[[62, 6]], [[59, 3], [62, 3]], [[64, 6]], [[66, 6]], [[67, 6]], [[64, 3], [67, 3]], [[66, 6]], [[69, 3], [66, 3]]]

/** The bars whose downbeat strikes the ship's bell. */
const BELL_BARS: readonly number[] = [0, 16, 32]

/** A fiddle: a bowed, darkish saw whose vibrato comes in once the note has settled. */
function fiddle(voices: Voice[], at: number, dur: number, midi: number, gain: number): void {
  voices.push({ wave: 'saw', at, dur, freq: hz(midi), gain, attack: 0.07, decay: 0.15, sustain: 0.85, release: 0.14, lowpass: 1500, lowpassEnv: 900, vibratoRate: 5.6, vibratoDepth: 0.16, vibratoDelay: 0.2 })
}

/** Every voice of one pass, positioned in seconds from its start. */
export function departureScoreVoices(): Voice[] {
  const voices: Voice[] = []
  const stretch = WORLD2_BPM / DEPARTURE_BPM
  const perBar = DEPARTURE_EIGHTHS_PER_BAR
  const { from, to } = DEPARTURE_FAREWELL
  const accordion = (at: number, dur: number, midi: number): void => accordionNote(voices, at, dur, midi, 0.1)
  playTune(DEPARTURE_MELODY, 0, from, perBar, EIGHTH, 0.92, accordion)
  playTune(DEPARTURE_MELODY, from, to, perBar, EIGHTH, 0.96, (at, dur, midi) => fiddle(voices, at, dur, midi, 0.105))
  playTune(DEPARTURE_MELODY, to, DEPARTURE_BARS, perBar, EIGHTH, 0.92, accordion)
  for (const [first, tune] of [[8, UNDER_A], [to, UNDER_LAST]] as const) {
    playTune(tune, 0, tune.length, perBar, EIGHTH, 0.96, (at, dur, midi) => fiddle(voices, first * perBar * EIGHTH + at, dur, midi, 0.055))
  }

  const bass = (at: number, dur: number, midi: number, gain: number): void => {
    voices.push({ wave: 'triangle', at, dur, freq: hz(midi), gain, attack: 0.006, decay: 0.25 * stretch, sustain: 0.55, release: 0.08 })
    voices.push({ wave: 'saw', at, dur, freq: hz(midi), gain: gain * 0.225, detune: 5, attack: 0.006, decay: 0.25 * stretch, sustain: 0.5, release: 0.08, lowpass: 420 })
  }

  for (let bar = 0; bar < DEPARTURE_BARS; bar++) {
    const chord = CHORDS[DEPARTURE_HARMONY[bar]]
    const next = DEPARTURE_HARMONY[(bar + 1) % DEPARTURE_BARS]
    const barAt = bar * perBar * EIGHTH
    const farewell = bar >= from && bar < to
    // From the B tune on the chords answer twice after each beat, as in a jig; the farewell holds them instead.
    const lively = bar >= 16 && !farewell
    bass(barAt, 0.4 * stretch, chord.bass, 0.2)
    bass(barAt + 3 * EIGHTH, 0.3 * stretch, chord.bass + 7, 0.19)
    // The step before the bar: beside the next root, or the fifth again where the root stays.
    bass(barAt + 5 * EIGHTH, 0.13, CHORDS[next].bass === chord.bass ? chord.bass + 7 : STEP_INTO[next], 0.13)
    if (farewell) {
      for (const tone of chord.tones) accordionNote(voices, barAt, perBar * EIGHTH * 0.94, tone, 0.016)
    }
    for (let e = 0; e < perBar; e++) {
      const at = barAt + e * EIGHTH
      const onBeat = e % 3 === 0
      if (onBeat) {
        voices.push({ wave: 'sine', at, dur: 0.1, freq: 96, freqEnd: 46, gain: farewell ? 0.1 : 0.15, attack: 0.001, decay: 0.1, sustain: 0 })
      }
      if (!farewell && !onBeat && (lively || e % 3 === 2)) {
        for (const tone of chord.tones) {
          voices.push({ wave: 'saw', at, dur: 0.12 * stretch, freq: hz(tone), gain: e % 3 === 2 ? 0.026 : 0.018, detune: 11, attack: 0.012, decay: 0.08 * stretch, sustain: 0.5, release: 0.06, lowpass: 1500, lowpassEnv: 500 })
        }
      }
      // The brush runs through every eighth and leans on the second beat.
      const brush = e === 3 ? 0.045 : onBeat ? 0.012 : 0.022
      voices.push({ wave: 'noise', at, dur: e === 3 ? 0.06 : 0.03, freq: 0, gain: farewell ? brush * 0.7 : brush, attack: 0.002, decay: e === 3 ? 0.06 : 0.03, sustain: 0, highpass: e === 3 ? 2600 : 5200, seed: 401 + bar * perBar + e })
    }
    if (BELL_BARS.includes(bar)) shipBell(voices, barAt, hz(chord.tones[2] + 12), 0.17)
  }
  return voices
}

/** A fixed scale from the raw mix, set to sound as loud as world 2's track. */
export const DEPARTURE_LEVEL = 1.6

/** Level 2-4's loop: one pass, its tail folded in, at a fixed level with its peaks rounded off. */
export function renderDepartureMusic(sampleRate = MUSIC_SAMPLE_RATE): Float32Array {
  const raw = renderLoopPasses(departureScoreVoices(), DEPARTURE_LOOP_SECONDS, sampleRate, 1)
  return Float32Array.from(foldTail(raw, Math.round(DEPARTURE_LOOP_SECONDS * sampleRate)), (x) => roundOff(x * DEPARTURE_LEVEL))
}
