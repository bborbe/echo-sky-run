/**
 * World 1's music, "Brass Clockwork Skies": an original 16-bar loop in F major at 120 bpm, written
 * as data and rendered by `synth.ts`. Brass lead, music-box arpeggio, oom-pah bass with brass stabs,
 * and clockwork percussion — the spec's § 9 Sound.
 *
 * The loop is rendered once with its release tail, then the tail is folded back onto the start, so
 * the buffer plays as one seamless loop: what rings past the end of bar 16 sounds under bar 1, just
 * as it would on a second pass.
 */
import { hz } from './recipes.ts'
import { addVoice, type Voice } from './synth.ts'

export const BPM = 120
export const BEATS_PER_BAR = 4
export const BARS = 16
/** Seconds per eighth note — the score's grid. */
export const EIGHTH = 60 / BPM / 2
export const EIGHTHS_PER_BAR = BEATS_PER_BAR * 2
export const LOOP_SECONDS = BARS * EIGHTHS_PER_BAR * EIGHTH
/** Longer than any release in the score, so nothing is cut when the tail is folded. */
export const TAIL_SECONDS = 2
export const MUSIC_SAMPLE_RATE = 32000
/** The folded loop is scaled so its loudest sample sits here, leaving headroom for the effects. */
export const MUSIC_PEAK = 0.8

interface Chord {
  /** Bass note, MIDI. */
  readonly bass: number
  /** Chord tones in the stab and music-box register, MIDI, lowest first. */
  readonly tones: readonly number[]
}

const CHORDS: Readonly<Record<string, Chord>> = {
  F: { bass: 41, tones: [65, 69, 72] },
  Dm: { bass: 38, tones: [62, 65, 69] },
  Bb: { bass: 46, tones: [62, 65, 70] },
  C: { bass: 48, tones: [64, 67, 72] },
  Am: { bass: 45, tones: [64, 69, 72] },
  Gm: { bass: 43, tones: [62, 67, 70] },
  C7: { bass: 48, tones: [64, 67, 70] },
}

/** One chord per half bar: A section then B section. */
export const HARMONY: readonly string[] = [
  // A: F Dm Bb C | F Am Bb-C F
  'F', 'F', 'Dm', 'Dm', 'Bb', 'Bb', 'C', 'C', 'F', 'F', 'Am', 'Am', 'Bb', 'C', 'F', 'F',
  // B: Bb C Am Dm | Gm C Bb C7
  'Bb', 'Bb', 'C', 'C', 'Am', 'Am', 'Dm', 'Dm', 'Gm', 'Gm', 'C', 'C', 'Bb', 'Bb', 'C7', 'C7',
]

/** The brass melody, one row per bar: [MIDI note or null for a rest, length in eighths]. */
export const MELODY: readonly (readonly (readonly [number | null, number])[])[] = [
  [[65, 1], [69, 1], [72, 2], [69, 1], [72, 1], [77, 2]],
  [[76, 2], [74, 1], [72, 1], [69, 3], [null, 1]],
  [[70, 1], [74, 1], [77, 2], [74, 1], [77, 1], [82, 2]],
  [[81, 2], [79, 1], [77, 1], [76, 3], [null, 1]],
  [[65, 1], [69, 1], [72, 2], [69, 1], [72, 1], [77, 2]],
  [[76, 2], [77, 1], [76, 1], [72, 4]],
  [[74, 2], [70, 2], [76, 2], [79, 2]],
  [[77, 3], [72, 1], [77, 3], [null, 1]],
  [[74, 1], [77, 1], [82, 1], [77, 1], [74, 2], [77, 2]],
  [[76, 1], [79, 1], [84, 1], [79, 1], [76, 4]],
  [[72, 1], [76, 1], [81, 1], [76, 1], [72, 2], [76, 2]],
  [[74, 3], [72, 1], [69, 3], [null, 1]],
  [[70, 1], [74, 1], [79, 2], [77, 1], [74, 1], [70, 2]],
  [[72, 1], [76, 1], [79, 2], [81, 1], [79, 1], [76, 2]],
  [[77, 2], [74, 2], [70, 2], [74, 2]],
  [[76, 1], [77, 1], [79, 1], [82, 1], [79, 2], [76, 1], [72, 1]],
]

/** Music-box pattern over a chord's tones (index 3 = the root an octave up), one per eighth. */
const MUSIC_BOX_PATTERN = [0, 1, 2, 3, 2, 1, 2, 1]

function chordAt(eighth: number): Chord {
  return CHORDS[HARMONY[Math.floor(eighth / (EIGHTHS_PER_BAR / 2))]]
}

/** Every voice of one pass of the loop, positioned in seconds from the loop's start. */
export function scoreVoices(): Voice[] {
  const voices: Voice[] = []

  // --- brass lead
  let eighth = 0
  for (const bar of MELODY) {
    for (const [note, len] of bar) {
      if (note !== null) {
        const long = len >= 3
        voices.push({
          wave: 'saw',
          at: eighth * EIGHTH,
          dur: len * EIGHTH * 0.88,
          freq: hz(note),
          gain: 0.15,
          detune: 7,
          attack: 0.02,
          decay: 0.12,
          sustain: 0.65,
          release: 0.08,
          lowpass: 900,
          lowpassEnv: 2200,
          ...(long ? { vibratoRate: 5.5, vibratoDepth: 0.12, vibratoDelay: 0.18 } : {}),
        })
      }
      eighth += len
    }
  }

  for (let e = 0; e < BARS * EIGHTHS_PER_BAR; e++) {
    const at = e * EIGHTH
    const inBar = e % EIGHTHS_PER_BAR
    const bar = Math.floor(e / EIGHTHS_PER_BAR)
    const chord = chordAt(e)

    // --- music box: quarters in the first four bars, eighths after, an octave above the chord
    if (bar >= 4 || inBar % 2 === 0) {
      const idx = MUSIC_BOX_PATTERN[inBar]
      const midi = (idx === 3 ? chord.tones[0] + 12 : chord.tones[idx]) + 12
      voices.push({ wave: 'sine', at, dur: 0.35, freq: hz(midi), gain: 0.055, decay: 0.35, sustain: 0 })
      voices.push({ wave: 'sine', at, dur: 0.1, freq: hz(midi) * 4, gain: 0.012, decay: 0.1, sustain: 0 })
    }

    // --- oom-pah bass on beats 1 and 3: the root, then the fifth while the chord holds
    if (inBar === 0 || inBar === 4) {
      const prev = inBar === 4 ? chordAt(e - 4) : null
      const bass = prev === chord ? chord.bass + 7 : chord.bass
      voices.push({
        wave: 'triangle',
        at,
        dur: 0.4,
        freq: hz(bass),
        gain: 0.3,
        attack: 0.005,
        decay: 0.25,
        sustain: 0.4,
        release: 0.06,
      })
      voices.push({
        wave: 'square',
        at,
        dur: 0.4,
        freq: hz(bass),
        gain: 0.07,
        attack: 0.005,
        decay: 0.25,
        sustain: 0.4,
        release: 0.06,
        lowpass: 600,
      })
      // a soft kick under the bass
      voices.push({ wave: 'sine', at, dur: 0.12, freq: 110, freqEnd: 45, gain: 0.3, attack: 0.001, decay: 0.12, sustain: 0 })
    }

    // --- brass stabs and the woodblock tock on beats 2 and 4
    if (inBar === 2 || inBar === 6) {
      for (const tone of chord.tones) {
        voices.push({
          wave: 'saw',
          at,
          dur: 0.1,
          freq: hz(tone),
          gain: 0.045,
          detune: 9,
          attack: 0.008,
          decay: 0.06,
          sustain: 0.5,
          release: 0.06,
          lowpass: 1200,
          lowpassEnv: 600,
        })
      }
      voices.push({ wave: 'sine', at, dur: 0.04, freq: 1100, freqEnd: 1000, gain: 0.1, attack: 0.001, decay: 0.04, sustain: 0 })
    }

    // --- the clock's tick on every off-beat
    if (inBar % 2 === 1) {
      voices.push({
        wave: 'noise',
        at,
        dur: 0.015,
        freq: 0,
        gain: 0.07,
        attack: 0.001,
        decay: 0.015,
        sustain: 0,
        highpass: 6000,
        seed: 97,
      })
    }
  }

  return voices
}

/** Samples in one pass of the loop at `sampleRate`. */
export function loopSamples(sampleRate: number): number {
  return Math.round(LOOP_SECONDS * sampleRate)
}

/**
 * Render `passes` back-to-back passes of the loop plus the release tail of the last one, unscaled.
 * Each voice starts at an exact sample index, so pass two is pass one shifted by `loopSamples`.
 */
export function renderPasses(voices: readonly Voice[], sampleRate: number, passes: number): Float64Array {
  const loop = loopSamples(sampleRate)
  const out = new Float64Array(loop * passes + Math.round(TAIL_SECONDS * sampleRate))
  for (let pass = 0; pass < passes; pass++) {
    for (const v of voices) addVoice(v, sampleRate, out, Math.round(v.at * sampleRate) + pass * loop)
  }
  return out
}

/** Fold everything past `loop` samples back onto the start, so the buffer loops seamlessly. */
export function foldTail(raw: Float64Array, loop: number): Float64Array {
  const out = raw.slice(0, loop)
  for (let i = loop; i < raw.length; i++) out[i % loop] += raw[i]
  return out
}

/** The playable loop: one pass, its tail folded in, scaled to `MUSIC_PEAK`. */
export function renderMusic(sampleRate = MUSIC_SAMPLE_RATE): Float32Array {
  const folded = foldTail(renderPasses(scoreVoices(), sampleRate, 1), loopSamples(sampleRate))
  let max = 0
  for (const s of folded) max = Math.max(max, Math.abs(s))
  const scale = max > 0 ? MUSIC_PEAK / max : 0
  const out = new Float32Array(folded.length)
  for (let i = 0; i < folded.length; i++) out[i] = folded[i] * scale
  return out
}

/** The tracks the game can play: world 1's loop, World 3's two versions, the Baron's, the ending. */
export const MUSIC_TRACKS = ['world-1', 'world-3-a', 'world-3-b', 'boss', 'ending'] as const
export type MusicTrack = (typeof MUSIC_TRACKS)[number]

/**
 * Which track a level plays. The Clockwork Baron's arena is the one boss level, so it gets the boss
 * theme; a level or test room that asks for a track in its own meta gets that one; the two Prism
 * Hollow rooms default to World 3's two versions; every other level keeps the world-1 loop.
 */
export function musicTrackFor(levelId: string, requested?: MusicTrack): MusicTrack {
  if (levelId === '1-B') return 'boss'
  if (requested !== undefined) return requested
  if (levelId === 'test-prism-a') return 'world-3-a'
  if (levelId === 'test-prism-b') return 'world-3-b'
  return 'world-1'
}

// --- the boss theme: "The Clocktower's Gears", 8 bars in D minor at 140 bpm, driving and metallic.
export const BOSS_BPM = 140
export const BOSS_BARS = 8
export const BOSS_EIGHTH = 60 / BOSS_BPM / 2
export const BOSS_EIGHTHS_PER_BAR = 8
export const BOSS_LOOP_SECONDS = BOSS_BARS * BOSS_EIGHTHS_PER_BAR * BOSS_EIGHTH

/** One chord per bar: Dm Dm Bb Bb Gm Gm A A. */
const BOSS_CHORDS: readonly Chord[] = [
  { bass: 38, tones: [62, 65, 69] },
  { bass: 38, tones: [62, 65, 69] },
  { bass: 46, tones: [62, 65, 70] },
  { bass: 46, tones: [62, 65, 70] },
  { bass: 43, tones: [62, 67, 70] },
  { bass: 43, tones: [62, 67, 70] },
  { bass: 45, tones: [61, 64, 69] },
  { bass: 45, tones: [61, 64, 69] },
]

/** The brass motif: four notes per bar, at eighth offsets 0, 2, 3 and 5. */
const BOSS_MOTIF = [0, 2, 3, 5] as const

/** Every voice of the boss loop, positioned in seconds from its start. */
export function bossScoreVoices(): Voice[] {
  const voices: Voice[] = []
  for (let bar = 0; bar < BOSS_BARS; bar++) {
    const chord = BOSS_CHORDS[bar]
    const barAt = bar * BOSS_EIGHTHS_PER_BAR * BOSS_EIGHTH
    for (let e = 0; e < BOSS_EIGHTHS_PER_BAR; e++) {
      const at = barAt + e * BOSS_EIGHTH
      // A driving eighth-note bass on the root, with a fifth on the off-beats.
      const note = e % 2 === 0 ? chord.bass : chord.bass + 7
      voices.push({
        wave: 'triangle',
        at,
        dur: BOSS_EIGHTH * 0.9,
        freq: hz(note),
        gain: 0.26,
        attack: 0.004,
        decay: 0.12,
        sustain: 0.5,
        release: 0.04,
      })
    }
    // The kick on beats 1 and 3, the snare on 2 and 4.
    for (const e of [0, 4]) {
      voices.push({ wave: 'sine', at: barAt + e * BOSS_EIGHTH, dur: 0.12, freq: 120, freqEnd: 42, gain: 0.34, attack: 0.001, decay: 0.12, sustain: 0 })
    }
    for (const e of [2, 6]) {
      voices.push({ wave: 'noise', at: barAt + e * BOSS_EIGHTH, dur: 0.09, freq: 0, gain: 0.16, attack: 0.001, decay: 0.09, sustain: 0, highpass: 1800, seed: 31 + bar })
    }
    // The brass motif, an octave above the chord's top tone.
    for (const e of BOSS_MOTIF) {
      voices.push({
        wave: 'saw',
        at: barAt + e * BOSS_EIGHTH,
        dur: BOSS_EIGHTH * 0.8,
        freq: hz(chord.tones[2] + 12),
        gain: 0.12,
        detune: 8,
        attack: 0.008,
        decay: 0.08,
        sustain: 0.6,
        release: 0.06,
        lowpass: 1400,
        lowpassEnv: 2600,
      })
    }
  }
  return voices
}

/** The boss loop: one pass, its tail folded in, scaled to `MUSIC_PEAK`. */
export function renderBossMusic(sampleRate = MUSIC_SAMPLE_RATE): Float32Array {
  const loop = Math.round(BOSS_LOOP_SECONDS * sampleRate)
  const raw = new Float64Array(loop + Math.round(TAIL_SECONDS * sampleRate))
  for (const v of bossScoreVoices()) addVoice(v, sampleRate, raw, Math.round(v.at * sampleRate))
  const folded = new Float64Array(loop)
  for (let i = 0; i < raw.length; i++) folded[i % loop] += raw[i]
  let max = 0
  for (const s of folded) max = Math.max(max, Math.abs(s))
  const scale = max > 0 ? MUSIC_PEAK / max : 0
  const out = new Float32Array(loop)
  for (let i = 0; i < loop; i++) out[i] = folded[i] * scale
  return out
}

// --- the ending theme: "The Clockwork Crown", 8 bars in C major at 96 bpm, warm and resolving.
export const ENDING_BPM = 96
export const ENDING_BARS = 8
export const ENDING_EIGHTH = 60 / ENDING_BPM / 2
export const ENDING_EIGHTHS_PER_BAR = 8
export const ENDING_LOOP_SECONDS = ENDING_BARS * ENDING_EIGHTHS_PER_BAR * ENDING_EIGHTH

/** One chord per bar: C C F F G G Am C — a warm plagal close back to the tonic. */
const ENDING_CHORDS: readonly Chord[] = [
  { bass: 36, tones: [60, 64, 67] },
  { bass: 36, tones: [60, 64, 67] },
  { bass: 41, tones: [65, 69, 72] },
  { bass: 41, tones: [65, 69, 72] },
  { bass: 43, tones: [67, 71, 74] },
  { bass: 43, tones: [67, 71, 74] },
  { bass: 45, tones: [69, 72, 76] },
  { bass: 36, tones: [60, 64, 67] },
]

/** The music-box motif: four notes per bar, at eighth offsets 0, 2, 4 and 6. */
const ENDING_MOTIF = [0, 2, 4, 6] as const

/** Every voice of the ending loop, positioned in seconds from its start. */
export function endingScoreVoices(): Voice[] {
  const voices: Voice[] = []
  for (let bar = 0; bar < ENDING_BARS; bar++) {
    const chord = ENDING_CHORDS[bar]
    const barAt = bar * ENDING_EIGHTHS_PER_BAR * ENDING_EIGHTH
    // A gentle half-note bass.
    for (let e = 0; e < ENDING_EIGHTHS_PER_BAR; e += 4) {
      voices.push({
        wave: 'triangle',
        at: barAt + e * ENDING_EIGHTH,
        dur: ENDING_EIGHTH * 3.5,
        freq: hz(chord.bass),
        gain: 0.22,
        attack: 0.02,
        decay: 0.2,
        sustain: 0.6,
        release: 0.1,
      })
    }
    // A music-box arpeggio on the chord's top tone, an octave up.
    for (const e of ENDING_MOTIF) {
      voices.push({
        wave: 'sine',
        at: barAt + e * ENDING_EIGHTH,
        dur: ENDING_EIGHTH * 0.9,
        freq: hz(chord.tones[0] + 12),
        gain: 0.14,
        attack: 0.004,
        decay: 0.12,
        sustain: 0.4,
        release: 0.08,
      })
    }
    // A warm brass pad holding the chord.
    voices.push({
      wave: 'saw',
      at: barAt,
      dur: ENDING_EIGHTHS_PER_BAR * ENDING_EIGHTH * 0.95,
      freq: hz(chord.tones[1]),
      gain: 0.08,
      detune: 6,
      attack: 0.03,
      decay: 0.1,
      sustain: 0.7,
      release: 0.12,
      lowpass: 1200,
    })
  }
  return voices
}

/** The ending loop: one pass, its tail folded in, scaled to `MUSIC_PEAK`. */
export function renderEndingMusic(sampleRate = MUSIC_SAMPLE_RATE): Float32Array {
  const loop = Math.round(ENDING_LOOP_SECONDS * sampleRate)
  const raw = new Float64Array(loop + Math.round(TAIL_SECONDS * sampleRate))
  for (const v of endingScoreVoices()) addVoice(v, sampleRate, raw, Math.round(v.at * sampleRate))
  const folded = new Float64Array(loop)
  for (let i = 0; i < raw.length; i++) folded[i % loop] += raw[i]
  let max = 0
  for (const s of folded) max = Math.max(max, Math.abs(s))
  const scale = max > 0 ? MUSIC_PEAK / max : 0
  const out = new Float32Array(loop)
  for (let i = 0; i < loop; i++) out[i] = folded[i] * scale
  return out
}

// --- World 3's music: two versions of "Prism Hollow", slow glass bells with long echoes and a quiet
// pulse, for a calm, slightly mysterious crystal cave. Both loop seamlessly by folding the release
// and echo tail back onto the start. Version A is sparse and wide; version B has a clearer tune
// over a warmer pulse.

/** The longest release plus echo delay in either World 3 version, so nothing is cut when folded. */
export const PRISM_TAIL_SECONDS = 6

interface GlassBellOptions {
  readonly ring: number
  readonly echoes: readonly (readonly [number, number])[]
  readonly attack?: number
}

/** A glass bell's inharmonic partials: [ratio to the fundamental, relative gain, ring factor]. */
const GLASS_PARTIALS: readonly (readonly [number, number, number])[] = [
  [1, 1, 1],
  [2, 0.34, 0.72],
  [2.76, 0.22, 0.5],
  [4.07, 0.13, 0.36],
  [5.4, 0.07, 0.26],
]

/** One glass bell note with its echoes: each echo darker and quieter than the last. */
function glassBell(voices: Voice[], at: number, midi: number, gain: number, options: GlassBellOptions): void {
  const taps: readonly (readonly [number, number])[] = [[0, 1], ...options.echoes]
  for (let tap = 0; tap < taps.length; tap++) {
    const [delay, level] = taps[tap]
    const darkness = Math.pow(0.62, tap)
    for (const [ratio, amp, rel] of GLASS_PARTIALS) {
      const ring = options.ring * rel
      voices.push({
        wave: 'sine',
        at: at + delay,
        dur: ring,
        freq: hz(midi) * ratio,
        gain: gain * level * amp * darkness,
        attack: options.attack ?? 0.005,
        decay: ring * 0.48,
        sustain: 0,
        release: 0.3,
      })
    }
  }
}

/** Render `passes` back-to-back passes of a World 3 loop plus its echo tail, unscaled. */
export function renderPrismPasses(voices: readonly Voice[], loopSeconds: number, sampleRate: number, passes: number): Float64Array {
  const loop = Math.round(loopSeconds * sampleRate)
  const out = new Float64Array(loop * passes + Math.round(PRISM_TAIL_SECONDS * sampleRate))
  for (let pass = 0; pass < passes; pass++) {
    for (const v of voices) addVoice(v, sampleRate, out, Math.round(v.at * sampleRate) + pass * loop)
  }
  return out
}

/** Fold a rendered loop's tail back onto its start and scale it to `MUSIC_PEAK`. */
function foldedPrismLoop(voices: readonly Voice[], loopSeconds: number, sampleRate: number): Float32Array {
  const loop = Math.round(loopSeconds * sampleRate)
  const raw = renderPrismPasses(voices, loopSeconds, sampleRate, 1)
  const folded = new Float64Array(loop)
  for (let i = 0; i < raw.length; i++) folded[i % loop] += raw[i]
  let max = 0
  for (const s of folded) max = Math.max(max, Math.abs(s))
  const scale = max > 0 ? MUSIC_PEAK / max : 0
  const out = new Float32Array(loop)
  for (let i = 0; i < loop; i++) out[i] = folded[i] * scale
  return out
}

const PRISM_CHORDS: Readonly<Record<string, Chord>> = {
  Dm: { bass: 38, tones: [62, 65, 69] },
  Bb: { bass: 34, tones: [58, 62, 65] },
  F: { bass: 41, tones: [60, 65, 69] },
  C: { bass: 36, tones: [60, 64, 67] },
  Gm: { bass: 43, tones: [62, 67, 70] },
}

// --- Version A: "Prism Hollow (Still Water)" — sparse and wide, 16 bars in 4/4 at 60 bpm (64 s).
export const PRISM_A_BPM = 60
export const PRISM_A_BARS = 16
export const PRISM_A_BEATS_PER_BAR = 4
export const PRISM_A_BEAT = 60 / PRISM_A_BPM
export const PRISM_A_LOOP_SECONDS = PRISM_A_BARS * PRISM_A_BEATS_PER_BAR * PRISM_A_BEAT

/** A melody note: [MIDI note or null for a rest, length in beats]. */
export type PrismNote = readonly [number | null, number]

/** Version A's harmony, one chord per bar: A section then B section, in D minor with a dorian E. */
export const PRISM_A_CHORDS: readonly string[] = [
  'Dm', 'Dm', 'Bb', 'Bb', 'F', 'F', 'C', 'C', 'Dm', 'Dm', 'Gm', 'Gm', 'Bb', 'C', 'Dm', 'Dm',
]

/** Version A's melody, one row per bar: long tones with rests between them. */
export const PRISM_A_MELODY: readonly (readonly PrismNote[])[] = [
  [[74, 3], [69, 1]],
  [[null, 2], [77, 2]],
  [[76, 2], [72, 2]],
  [[74, 4]],
  [[null, 1], [81, 3]],
  [[79, 2], [77, 2]],
  [[76, 3], [null, 1]],
  [[74, 4]],
  [[77, 2], [null, 2]],
  [[72, 3], [74, 1]],
  [[76, 2], [69, 2]],
  [[null, 2], [79, 2]],
  [[77, 3], [76, 1]],
  [[74, 2], [null, 2]],
  [[72, 2], [76, 2]],
  [[74, 4]],
]

const PRISM_A_ECHOES: readonly (readonly [number, number])[] = [
  [0.55, 0.34],
  [1.1, 0.16],
  [1.65, 0.07],
]

/** Every voice of version A, positioned in seconds from the loop's start. */
export function prismAVoices(): Voice[] {
  const voices: Voice[] = []
  let beat = 0
  for (const bar of PRISM_A_MELODY) {
    for (const [note, len] of bar) {
      if (note !== null) glassBell(voices, beat * PRISM_A_BEAT, note, 0.17, { ring: 2.0, echoes: PRISM_A_ECHOES })
      beat += len
    }
  }

  for (let bar = 0; bar < PRISM_A_BARS; bar++) {
    const chord = PRISM_CHORDS[PRISM_A_CHORDS[bar]]
    const barAt = bar * PRISM_A_BEATS_PER_BAR * PRISM_A_BEAT
    const barDur = PRISM_A_BEATS_PER_BAR * PRISM_A_BEAT
    // A very quiet, slow pad holding the chord: the width behind the bells.
    for (const tone of [chord.tones[0], chord.tones[2]]) {
      voices.push({
        wave: 'sine',
        at: barAt,
        dur: barDur * 0.94,
        freq: hz(tone - 12),
        gain: 0.014,
        attack: 1.2,
        decay: 0.8,
        sustain: 0.55,
        release: 1.8,
      })
    }
    // One distant high chime every two bars, far above the tune.
    if (bar % 2 === 0) {
      glassBell(voices, barAt + PRISM_A_BEAT * 2, chord.tones[2] + 24, 0.03, {
        ring: 4.2,
        echoes: [[0.7, 0.32], [1.4, 0.14]],
      })
    }
    // The pulse: barely there, a soft low thump once a bar.
    voices.push({
      wave: 'sine',
      at: barAt,
      dur: 0.28,
      freq: 62,
      freqEnd: 44,
      gain: 0.035,
      attack: 0.012,
      decay: 0.28,
      sustain: 0,
    })
  }
  return voices
}

/** Version A's loop: one pass, its tail folded in, scaled to `MUSIC_PEAK`. */
export function renderPrismMusicA(sampleRate = MUSIC_SAMPLE_RATE): Float32Array {
  return foldedPrismLoop(prismAVoices(), PRISM_A_LOOP_SECONDS, sampleRate)
}

// --- Version B: "Prism Hollow (Lantern Song)" — a hummable tune, 16 bars in 4/4 at 75 bpm (51.2 s).
export const PRISM_B_BPM = 75
export const PRISM_B_BARS = 16
export const PRISM_B_BEATS_PER_BAR = 4
export const PRISM_B_BEAT = 60 / PRISM_B_BPM
export const PRISM_B_LOOP_SECONDS = PRISM_B_BARS * PRISM_B_BEATS_PER_BAR * PRISM_B_BEAT

/** Version B's harmony, one chord per bar: a clear four-bar phrase, varied and resolved. */
export const PRISM_B_HARMONY: readonly string[] = [
  'Dm', 'C', 'Dm', 'C', 'Dm', 'C', 'F', 'Dm', 'F', 'C', 'Dm', 'C', 'Dm', 'C', 'C', 'Dm',
]

/** Version B's melody, one row per bar: a stepwise tune with a repeated opening phrase. */
export const PRISM_B_MELODY: readonly (readonly PrismNote[])[] = [
  [[74, 1.5], [76, 0.5], [77, 1], [76, 1]],
  [[74, 1], [72, 1], [69, 2]],
  [[74, 1.5], [76, 0.5], [77, 1], [81, 1]],
  [[79, 2], [77, 1], [76, 1]],
  [[74, 1.5], [76, 0.5], [77, 1], [76, 1]],
  [[74, 1], [72, 1], [74, 2]],
  [[77, 1], [76, 1], [72, 1], [69, 1]],
  [[74, 3], [null, 1]],
  [[81, 1], [79, 1], [77, 1], [76, 1]],
  [[77, 1.5], [76, 0.5], [74, 2]],
  [[72, 1], [74, 1], [76, 1], [79, 1]],
  [[77, 2], [76, 2]],
  [[74, 1.5], [76, 0.5], [77, 1], [76, 1]],
  [[74, 1], [72, 1], [69, 2]],
  [[72, 1], [76, 1], [74, 2]],
  [[74, 4]],
]

const PRISM_B_ECHOES: readonly (readonly [number, number])[] = [
  [0.42, 0.26],
  [0.84, 0.09],
]

/** Every voice of version B, positioned in seconds from the loop's start. */
export function prismBVoices(): Voice[] {
  const voices: Voice[] = []
  let beat = 0
  for (const bar of PRISM_B_MELODY) {
    for (const [note, len] of bar) {
      if (note !== null) {
        glassBell(voices, beat * PRISM_B_BEAT, note, 0.18, { ring: 0.95, echoes: PRISM_B_ECHOES })
        // A soft sine shadow under the bell gives the tune a breathy, hummable body.
        voices.push({
          wave: 'sine',
          at: beat * PRISM_B_BEAT,
          dur: Math.min(len * PRISM_B_BEAT * 0.9, 1.6),
          freq: hz(note),
          gain: 0.018,
          attack: 0.03,
          decay: 0.4,
          sustain: 0.35,
          release: 0.4,
        })
      }
      beat += len
    }
  }

  for (let bar = 0; bar < PRISM_B_BARS; bar++) {
    const chord = PRISM_CHORDS[PRISM_B_HARMONY[bar]]
    const barAt = bar * PRISM_B_BEATS_PER_BAR * PRISM_B_BEAT
    const beatSec = PRISM_B_BEAT
    // Warm pad: two triangle chord tones, low and soft, under the bells.
    for (const tone of [chord.tones[0], chord.tones[1]]) {
      voices.push({
        wave: 'triangle',
        at: barAt,
        dur: PRISM_B_BEATS_PER_BAR * beatSec * 0.9,
        freq: hz(tone),
        gain: 0.015,
        attack: 0.35,
        decay: 0.3,
        sustain: 0.55,
        release: 0.6,
        lowpass: 900,
      })
    }
    // Warm pulse: a triangle bass on beats 1 and 3, a soft low kick, a brush on 2 and 4.
    for (const b of [0, 2]) {
      const bass = b === 0 ? chord.bass : chord.bass + 7
      voices.push({
        wave: 'triangle',
        at: barAt + b * beatSec,
        dur: beatSec * 1.5,
        freq: hz(bass),
        gain: b === 0 ? 0.11 : 0.07,
        attack: 0.025,
        decay: 0.45,
        sustain: 0.45,
        release: 0.25,
      })
      voices.push({
        wave: 'sine',
        at: barAt + b * beatSec,
        dur: 0.16,
        freq: 92,
        freqEnd: 46,
        gain: 0.07,
        attack: 0.004,
        decay: 0.16,
        sustain: 0,
      })
    }
    for (const b of [1, 3]) {
      voices.push({
        wave: 'noise',
        at: barAt + b * beatSec,
        dur: 0.045,
        freq: 0,
        gain: 0.013,
        attack: 0.004,
        decay: 0.045,
        sustain: 0,
        highpass: 3200,
        seed: 211 + bar * 4 + b,
      })
    }
  }
  return voices
}

/** Version B's loop: one pass, its tail folded in, scaled to `MUSIC_PEAK`. */
export function renderPrismMusicB(sampleRate = MUSIC_SAMPLE_RATE): Float32Array {
  return foldedPrismLoop(prismBVoices(), PRISM_B_LOOP_SECONDS, sampleRate)
}
