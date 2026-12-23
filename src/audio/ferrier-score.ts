/**
 * The Ferrier's music, "Full Steam": World 2's harbour shanty as a boss piece. The accordion still plays that
 * tune, note for note, in the same 6/8 and out of the same key; but the first section now leans on E minor, a
 * gruff low horn answers it with a riff of the captain's own, and a steam engine drives it, puffing on every
 * beat over a galloping bass.
 *
 * Two tracks share the notes. `ferrier` is rounds 1 and 2. `ferrier-chase` is round 3, out on the water in the
 * evening light: a little faster, back in G major, with a fife running over the tune and a drum on the off-beat.
 */
import { hz } from './recipes.ts'
import { accordionNote, foldTail, MUSIC_SAMPLE_RATE, renderLoopPasses, roundOff, shipBell, WORLD2_MELODY, type Chord } from './score.ts'
import type { Voice } from './synth.ts'

export const FERRIER_BPM = 128
export const FERRIER_CHASE_BPM = 140
export const FERRIER_BARS = 32
export const FERRIER_EIGHTHS_PER_BAR = 6

/** Seconds in one pass of the loop: two dotted beats to a bar. */
export function ferrierLoopSeconds(bpm: number): number {
  return (FERRIER_BARS * 2 * 60) / bpm
}

const CHORDS: Readonly<Record<string, Chord>> = {
  G: { bass: 43, tones: [62, 67, 71] },
  C: { bass: 48, tones: [64, 67, 72] },
  D: { bass: 50, tones: [62, 66, 69] },
  Em: { bass: 40, tones: [64, 67, 71] },
  Am: { bass: 45, tones: [64, 69, 72] },
  B7: { bass: 47, tones: [63, 66, 69] },
}

type Bar = readonly (readonly [number | null, number])[]

/** What one bar is played from: its chord, the accordion's notes, and the horn's. */
export interface FerrierBar {
  readonly chord: string
  readonly tune: Bar
  readonly horn: Bar
}

const REST: Bar = [[null, 6]]

/** The horn's riff over a minor chord on `root`: up through the flat fifth and back, a grumble in two bars. */
const grumble = (root: number): readonly [Bar, Bar] => [
  [[root, 2], [root + 3, 1], [root + 5, 2], [root + 6, 1]],
  [[root + 7, 3], [root + 3, 2], [null, 1]],
]
/** The same riff laughing: over a major chord, without the flat fifth. */
const laugh = (root: number): readonly [Bar, Bar] => [
  [[root, 2], [root + 4, 1], [root + 5, 2], [root + 6, 1]],
  [[root + 7, 3], [root + 4, 2], [null, 1]],
]

/** Bars `from` to `to` of the harbour's tune, over `chords`. */
const harbour = (from: number, to: number, chords: readonly string[]): readonly FerrierBar[] =>
  WORLD2_MELODY.slice(from, to).map((tune, i) => ({ chord: chords[i], tune, horn: REST }))
const horns = (chord: string, riff: readonly [Bar, Bar]): readonly FerrierBar[] => riff.map((horn) => ({ chord, tune: REST, horn }))

/** The 32 bars: the A tune, the horn and the accordion by turns, the B tune, and the wind-up to the top. */
export function ferrierBars(chase: boolean): readonly FerrierBar[] {
  const riff = chase ? horns('G', laugh(55)) : horns('Em', grumble(52))
  return [
    ...harbour(0, 8, chase ? ['G', 'G', 'C', 'G', 'Em', 'C', 'D', 'D'] : ['Em', 'G', 'C', 'Em', 'Em', 'C', 'D', 'D']),
    ...riff,
    ...harbour(16, 18, ['Em', 'Em']),
    ...horns('Am', grumble(57)),
    ...harbour(6, 7, ['D']),
    ...harbour(14, 15, ['G']),
    ...harbour(16, 24, ['Em', 'Em', 'C', 'C', 'G', 'G', 'D', 'D']),
    ...riff,
    ...harbour(2, 4, ['C', chase ? 'G' : 'Em']),
    ...horns('Am', grumble(57)),
    ...(chase
      ? [
          { chord: 'D', tune: [[74, 1], [76, 1], [78, 1], [81, 3]] as Bar, horn: REST },
          { chord: 'D', tune: [[78, 2], [76, 1], [74, 3]] as Bar, horn: REST },
        ]
      : [
          { chord: 'B7', tune: [[71, 1], [75, 1], [78, 1], [81, 3]] as Bar, horn: REST },
          { chord: 'B7', tune: [[78, 2], [75, 1], [71, 3]] as Bar, horn: REST },
        ]),
  ]
}

/** The bars whose downbeat strikes the ship's bell. */
const BELL_BARS: readonly number[] = [0, 16]
/** The bass gallops: long, short, long, short. [eighth, half steps over the root, length in eighths]. */
const GALLOP: readonly (readonly [number, number, number])[] = [[0, 0, 1.7], [2, 0, 0.8], [3, 7, 1.7], [5, 0, 0.8]]

/** Every voice of one pass, positioned in seconds from its start. */
export function ferrierScoreVoices(chase = false): Voice[] {
  const voices: Voice[] = []
  const eighth = 60 / (chase ? FERRIER_CHASE_BPM : FERRIER_BPM) / 3
  const line = (bar: Bar, at: number, play: (at: number, dur: number, midi: number) => void): void => {
    let e = 0
    for (const [note, len] of bar) {
      if (note !== null) play(at + e * eighth, len * eighth * 0.9, note)
      e += len
    }
  }

  for (const [index, bar] of ferrierBars(chase).entries()) {
    const at = index * FERRIER_EIGHTHS_PER_BAR * eighth
    const chord = CHORDS[bar.chord]
    line(bar.tune, at, (t, dur, midi) => {
      accordionNote(voices, t, dur, midi, 0.1)
      if (chase) voices.push({ wave: 'triangle', at: t, dur, freq: hz(midi + 12), gain: 0.035, attack: 0.02, decay: 0.08, sustain: 0.7, release: 0.06, vibratoRate: 6, vibratoDepth: 0.15, vibratoDelay: 0.15 })
    })
    line(bar.horn, at, (t, dur, midi) => {
      voices.push({ wave: 'saw', at: t, dur, freq: hz(midi), gain: 0.15, detune: 8, attack: 0.02, decay: 0.1, sustain: 0.7, release: 0.06, lowpass: 420, lowpassEnv: 1100 })
      voices.push({ wave: 'triangle', at: t, dur, freq: hz(midi - 12), gain: 0.1, attack: 0.015, decay: 0.1, sustain: 0.7, release: 0.06 })
    })
    for (const [e, up, len] of GALLOP) {
      const t = at + e * eighth
      voices.push({ wave: 'triangle', at: t, dur: len * eighth * 0.85, freq: hz(chord.bass + up), gain: 0.17, attack: 0.005, decay: 0.12, sustain: 0.6, release: 0.04 })
      voices.push({ wave: 'saw', at: t, dur: len * eighth * 0.85, freq: hz(chord.bass + up), gain: 0.05, detune: 5, attack: 0.005, decay: 0.12, sustain: 0.5, release: 0.04, lowpass: 520 })
    }
    for (const e of [2, 5]) {
      for (const tone of chord.tones) {
        voices.push({ wave: 'saw', at: at + e * eighth, dur: 0.09, freq: hz(tone), gain: 0.028, detune: 11, attack: 0.008, decay: 0.06, sustain: 0.5, release: 0.05, lowpass: 1500, lowpassEnv: 600 })
      }
    }
    // The engine: a stroke on the beat, and the steam let out of the cylinder, strong on the beat and weak before it.
    for (const e of [0, 3]) {
      voices.push({ wave: 'sine', at: at + e * eighth, dur: 0.11, freq: 108, freqEnd: 46, gain: 0.2, attack: 0.001, decay: 0.11, sustain: 0 })
    }
    for (const [e, gain] of [[0, 0.075], [2, 0.035], [3, 0.06], [5, 0.035]]) {
      voices.push({ wave: 'noise', at: at + e * eighth, dur: 0.1, freq: 0, gain, attack: 0.012, decay: 0.09, sustain: 0, highpass: 500, lowpass: 2300, seed: 301 + index * 6 + e })
    }
    if (chase) {
      voices.push({ wave: 'noise', at: at + 3 * eighth, dur: 0.07, freq: 0, gain: 0.07, attack: 0.001, decay: 0.07, sustain: 0, highpass: 1800, lowpass: 8000, seed: 701 + index })
      // The fife runs the chord up and down, one note an eighth.
      for (let e = 0; e < FERRIER_EIGHTHS_PER_BAR; e++) {
        const tone = chord.tones[[0, 1, 2, 2, 1, 0][e]] + (e === 3 ? 24 : 12)
        voices.push({ wave: 'sine', at: at + e * eighth, dur: 0.12, freq: hz(tone), gain: 0.035, attack: 0.004, decay: 0.12, sustain: 0 })
      }
    }
    if (BELL_BARS.includes(index)) shipBell(voices, at, hz(chord.tones[2] + 12), 0.14)
  }
  return voices
}

/** Fixed scales from the raw mix, set to sound as loud as World 2's own track. */
export const FERRIER_LEVEL = 1.5
export const FERRIER_CHASE_LEVEL = 1.46

/** One pass with its tail folded in, at a fixed level with its peaks rounded off. */
function render(chase: boolean, sampleRate: number): Float32Array {
  const seconds = ferrierLoopSeconds(chase ? FERRIER_CHASE_BPM : FERRIER_BPM)
  const folded = foldTail(renderLoopPasses(ferrierScoreVoices(chase), seconds, sampleRate, 1), Math.round(seconds * sampleRate))
  return Float32Array.from(folded, (x) => roundOff(x * (chase ? FERRIER_CHASE_LEVEL : FERRIER_LEVEL)))
}

export function renderFerrierMusic(sampleRate = MUSIC_SAMPLE_RATE): Float32Array {
  return render(false, sampleRate)
}

export function renderFerrierChaseMusic(sampleRate = MUSIC_SAMPLE_RATE): Float32Array {
  return render(true, sampleRate)
}
