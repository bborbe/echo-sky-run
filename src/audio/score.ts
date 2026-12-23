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

/**
 * The tracks the game can play: world 1's loop, World 2's, level 2-2's, World 3's, the two to choose World 4's
 * from, the Baron's, the ending.
 */
export const MUSIC_TRACKS = ['world-1', 'world-2', 'heavy-lifting', 'world-3', 'thunder-shift', 'sky-turbine', 'boss', 'ending'] as const
export type MusicTrack = (typeof MUSIC_TRACKS)[number]

/**
 * Which track a level plays. The Clockwork Baron's arena is the one boss level, so it gets the boss
 * theme; a level or test room that asks for a track in its own meta gets that one; every other level
 * keeps the world-1 loop.
 */
export function musicTrackFor(levelId: string, requested?: MusicTrack): MusicTrack {
  if (levelId === '1-B') return 'boss'
  if (requested !== undefined) return requested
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

// --- World 3's music: "Prism Hollow", a hummable tune on slow glass bells with long echoes over a warm
// pulse, for a calm, slightly mysterious crystal cave: 16 bars in 4/4 at 75 bpm (51.2 s). It loops
// seamlessly by folding the release and echo tail back onto the start.

/** The longest release plus echo delay in the loop, so nothing is cut when folded. */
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

/** Render `passes` back-to-back passes of the World 3 loop plus its echo tail, unscaled. */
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
  F: { bass: 41, tones: [60, 65, 69] },
  C: { bass: 36, tones: [60, 64, 67] },
}

export const PRISM_BPM = 75
export const PRISM_BARS = 16
export const PRISM_BEATS_PER_BAR = 4
export const PRISM_BEAT = 60 / PRISM_BPM
export const PRISM_LOOP_SECONDS = PRISM_BARS * PRISM_BEATS_PER_BAR * PRISM_BEAT

/** A melody note: [MIDI note or null for a rest, length in beats]. */
export type PrismNote = readonly [number | null, number]

/** The harmony, one chord per bar: a clear four-bar phrase, varied and resolved. */
export const PRISM_HARMONY: readonly string[] = [
  'Dm', 'C', 'Dm', 'C', 'Dm', 'C', 'F', 'Dm', 'F', 'C', 'Dm', 'C', 'Dm', 'C', 'C', 'Dm',
]

/** The melody, one row per bar: a stepwise tune with a repeated opening phrase. */
export const PRISM_MELODY: readonly (readonly PrismNote[])[] = [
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

const PRISM_ECHOES: readonly (readonly [number, number])[] = [
  [0.42, 0.26],
  [0.84, 0.09],
]

/** Every voice of the tune, positioned in seconds from the loop's start. */
export function prismVoices(): Voice[] {
  const voices: Voice[] = []
  let beat = 0
  for (const bar of PRISM_MELODY) {
    for (const [note, len] of bar) {
      if (note !== null) {
        glassBell(voices, beat * PRISM_BEAT, note, 0.18, { ring: 0.95, echoes: PRISM_ECHOES })
        // A soft sine shadow under the bell gives the tune a breathy, hummable body.
        voices.push({
          wave: 'sine',
          at: beat * PRISM_BEAT,
          dur: Math.min(len * PRISM_BEAT * 0.9, 1.6),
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

  for (let bar = 0; bar < PRISM_BARS; bar++) {
    const chord = PRISM_CHORDS[PRISM_HARMONY[bar]]
    const barAt = bar * PRISM_BEATS_PER_BAR * PRISM_BEAT
    const beatSec = PRISM_BEAT
    // Warm pad: two triangle chord tones, low and soft, under the bells.
    for (const tone of [chord.tones[0], chord.tones[1]]) {
      voices.push({
        wave: 'triangle',
        at: barAt,
        dur: PRISM_BEATS_PER_BAR * beatSec * 0.9,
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

/** World 3's loop: one pass, its tail folded in, scaled to `MUSIC_PEAK`. */
export function renderPrismMusic(sampleRate = MUSIC_SAMPLE_RATE): Float32Array {
  return foldedPrismLoop(prismVoices(), PRISM_LOOP_SECONDS, sampleRate)
}

// --- world 2's theme: "Brasswater Harbour", a rolling 6/8 sea shanty in G major at dotted-quarter
// 96 bpm. Accordion lead and chord stabs over a swaying bass, ship bells at the section heads, and a
// soft brush on the off-beats. 32 bars: a 16-bar A tune and a 16-bar B tune, looping every 40 s.
export const WORLD2_BPM = 96
export const WORLD2_BARS = 32
/** Seconds per eighth note — the score's grid. 6/8, so a bar holds six eighths and two dotted beats. */
export const WORLD2_EIGHTH = 60 / WORLD2_BPM / 3
export const WORLD2_EIGHTHS_PER_BAR = 6
export const WORLD2_LOOP_SECONDS = WORLD2_BARS * WORLD2_EIGHTHS_PER_BAR * WORLD2_EIGHTH

const WORLD2_CHORDS: Readonly<Record<string, Chord>> = {
  G: { bass: 43, tones: [62, 67, 71] },
  C: { bass: 48, tones: [64, 67, 72] },
  D: { bass: 50, tones: [62, 66, 69] },
  Em: { bass: 40, tones: [64, 67, 71] },
}

/** One chord per bar: the 16-bar A section, then the 16-bar B section. */
export const WORLD2_HARMONY: readonly string[] = [
  // A: G G C G | Em C D D | G G C G | D D G G
  'G', 'G', 'C', 'G', 'Em', 'C', 'D', 'D', 'G', 'G', 'C', 'G', 'D', 'D', 'G', 'G',
  // B: Em Em C C | G G D D | G G C D | Em C D G
  'Em', 'Em', 'C', 'C', 'G', 'G', 'D', 'D', 'G', 'G', 'C', 'D', 'Em', 'C', 'D', 'G',
]

/** The accordion melody, one row per bar: [MIDI note or null for a rest, length in eighths]. */
export const WORLD2_MELODY: readonly (readonly (readonly [number | null, number])[])[] = [
  // A
  [[74, 3], [71, 1], [67, 2]],
  [[69, 1], [71, 1], [74, 2], [71, 2]],
  [[76, 3], [74, 1], [72, 2]],
  [[71, 4], [67, 2]],
  [[76, 2], [76, 1], [79, 3]],
  [[76, 2], [74, 2], [72, 2]],
  [[74, 1], [76, 1], [78, 3], [74, 1]],
  [[76, 2], [74, 3], [null, 1]],
  [[74, 3], [71, 1], [67, 2]],
  [[69, 1], [71, 1], [74, 2], [71, 2]],
  [[76, 3], [74, 1], [72, 2]],
  [[71, 4], [74, 2]],
  [[78, 2], [76, 1], [74, 3]],
  [[76, 2], [78, 1], [74, 3]],
  [[71, 2], [74, 2], [79, 2]],
  [[79, 3], [74, 3]],
  // B
  [[76, 2], [79, 1], [83, 3]],
  [[81, 2], [79, 1], [76, 3]],
  [[79, 1], [76, 1], [72, 2], [76, 2]],
  [[74, 2], [76, 1], [79, 3]],
  [[83, 2], [81, 1], [79, 3]],
  [[78, 1], [79, 1], [83, 2], [79, 2]],
  [[78, 2], [76, 1], [74, 3]],
  [[76, 2], [78, 1], [74, 3]],
  [[79, 2], [83, 1], [79, 3]],
  [[78, 1], [79, 1], [83, 2], [81, 2]],
  [[79, 2], [76, 1], [72, 3]],
  [[74, 2], [78, 1], [81, 3]],
  [[83, 2], [79, 1], [76, 3]],
  [[72, 1], [74, 1], [76, 2], [79, 2]],
  [[78, 2], [76, 1], [74, 3]],
  [[71, 2], [74, 1], [79, 3]],
]

/** The bars whose downbeat strikes the ship bell — the section heads and the last bar's ring. */
const WORLD2_BELL_BARS = [0, 8, 16, 24, 31] as const

/** A bell's inharmonic partials: [ratio to the strike, relative gain, ring in seconds]. */
const BELL_PARTIALS: readonly (readonly [number, number, number])[] = [
  [0.5, 0.18, 1.8],
  [1, 0.5, 1.6],
  [1.19, 0.25, 1.2],
  [1.56, 0.22, 1.0],
  [2, 0.3, 0.9],
  [2.51, 0.16, 0.7],
  [2.66, 0.12, 0.6],
  [3.01, 0.1, 0.5],
  [4.17, 0.08, 0.35],
]

/** A ship bell: a bright strike with a long, inharmonic ring. */
function shipBell(voices: Voice[], at: number, freq: number, gain: number): void {
  for (const [ratio, amp, ring] of BELL_PARTIALS) {
    voices.push({
      wave: 'sine',
      at,
      dur: ring,
      freq: freq * ratio,
      gain: gain * amp,
      attack: 0.002,
      decay: ring * 0.9,
      sustain: 0,
      release: 0.15,
    })
  }
  voices.push({ wave: 'noise', at, dur: 0.02, freq: 0, gain: gain * 0.5, attack: 0.001, decay: 0.02, sustain: 0, highpass: 3000, seed: 7 })
}

/** One accordion note: a reedy, slightly detuned saw pair with a slow bellows swell. */
function accordionNote(voices: Voice[], at: number, dur: number, midi: number, gain: number): void {
  voices.push({
    wave: 'saw',
    at,
    dur,
    freq: hz(midi),
    gain,
    detune: 9,
    attack: 0.05,
    decay: 0.12,
    sustain: 0.82,
    release: 0.12,
    lowpass: 1800,
    lowpassEnv: 900,
    tremoloRate: 5.2,
    tremoloDepth: 0.16,
    vibratoRate: 4.8,
    vibratoDepth: 0.06,
    vibratoDelay: 0.25,
  })
}

/**
 * Every voice of the world 2 loop, positioned in seconds from its start. At a slower `bpm` the notes,
 * the bass and the chord stabs last as much longer as the beat does; drum, brush and bell do not.
 */
export function world2ScoreVoices(bpm = WORLD2_BPM): Voice[] {
  const voices: Voice[] = []
  const eighthSeconds = 60 / bpm / 3
  const stretch = WORLD2_BPM / bpm

  let eighth = 0
  for (const bar of WORLD2_MELODY) {
    for (const [note, len] of bar) {
      if (note !== null) accordionNote(voices, eighth * eighthSeconds, len * eighthSeconds * 0.92, note, 0.1)
      eighth += len
    }
  }

  for (let bar = 0; bar < WORLD2_BARS; bar++) {
    const chord = WORLD2_CHORDS[WORLD2_HARMONY[bar]]
    const barAt = bar * WORLD2_EIGHTHS_PER_BAR * eighthSeconds
    for (let e = 0; e < WORLD2_EIGHTHS_PER_BAR; e++) {
      const at = barAt + e * eighthSeconds
      // Oom-pah bass: the root on the first beat, the fifth on the second.
      if (e === 0 || e === 3) {
        const bass = e === 0 ? chord.bass : chord.bass + 7
        voices.push({ wave: 'triangle', at, dur: 0.45 * stretch, freq: hz(bass), gain: 0.2, attack: 0.006, decay: 0.25 * stretch, sustain: 0.55, release: 0.08 })
        voices.push({ wave: 'saw', at, dur: 0.45 * stretch, freq: hz(bass), gain: 0.045, detune: 5, attack: 0.006, decay: 0.25 * stretch, sustain: 0.5, release: 0.08, lowpass: 420 })
      }
      // Accordion chord stabs on the off-beats.
      if (e === 2 || e === 5) {
        for (const tone of chord.tones) {
          voices.push({
            wave: 'saw',
            at,
            dur: 0.14 * stretch,
            freq: hz(tone),
            gain: 0.026,
            detune: 11,
            attack: 0.012,
            decay: 0.08 * stretch,
            sustain: 0.5,
            release: 0.07,
            lowpass: 1500,
            lowpassEnv: 500,
            tremoloRate: 5.2,
            tremoloDepth: 0.12,
          })
        }
      }
      // A soft low drum on the two beats, and a brush on the off-eighths.
      if (e === 0 || e === 3) {
        voices.push({ wave: 'sine', at, dur: 0.1, freq: 96, freqEnd: 46, gain: 0.14, attack: 0.001, decay: 0.1, sustain: 0 })
      }
      if (e % 3 !== 0) {
        voices.push({ wave: 'noise', at, dur: 0.03, freq: 0, gain: 0.02, attack: 0.002, decay: 0.03, sustain: 0, highpass: 5200, seed: 131 + bar * 6 + e })
      }
    }
    if ((WORLD2_BELL_BARS as readonly number[]).includes(bar)) {
      shipBell(voices, barAt, hz(chord.tones[2] + 12), 0.22)
    }
  }

  return voices
}

/** Render `passes` back-to-back passes of a loop, each voice starting at its own sample index. */
export function renderLoopPasses(voices: readonly Voice[], loopSeconds: number, sampleRate: number, passes: number): Float64Array {
  const loop = Math.round(loopSeconds * sampleRate)
  const out = new Float64Array(loop * passes + Math.round(TAIL_SECONDS * sampleRate))
  for (let pass = 0; pass < passes; pass++) {
    for (const v of voices) addVoice(v, sampleRate, out, Math.round(v.at * sampleRate) + pass * loop)
  }
  return out
}

/** Fold a rendered loop's tail back onto its start and scale it to `MUSIC_PEAK`. */
function foldedLoop(voices: readonly Voice[], loopSeconds: number, sampleRate: number): Float32Array {
  const loop = Math.round(loopSeconds * sampleRate)
  const raw = renderLoopPasses(voices, loopSeconds, sampleRate, 1)
  const folded = new Float64Array(loop)
  for (let i = 0; i < raw.length; i++) folded[i % loop] += raw[i]
  let max = 0
  for (const s of folded) max = Math.max(max, Math.abs(s))
  const scale = max > 0 ? MUSIC_PEAK / max : 0
  const out = new Float32Array(loop)
  for (let i = 0; i < loop; i++) out[i] = folded[i] * scale
  return out
}

/** The world 2 loop: one pass, its tail folded in, scaled to `MUSIC_PEAK`. */
export function renderWorld2Music(sampleRate = MUSIC_SAMPLE_RATE): Float32Array {
  return foldedLoop(world2ScoreVoices(), WORLD2_LOOP_SECONDS, sampleRate)
}

// --- level 2-2's music, "Heavy Lifting": world 2's theme, only slower. Same notes on the same players.
export const HEAVY_LIFTING_BPM = 82
export const HEAVY_LIFTING_LOOP_SECONDS = WORLD2_BARS * WORLD2_EIGHTHS_PER_BAR * (60 / HEAVY_LIFTING_BPM / 3)
/** A fixed scale from the raw mix, set to sound as loud as world 2's track. */
const HEAVY_LIFTING_LEVEL = 1.615
const ROUND_OFF_KNEE = 0.6

/** Round a sample off above the knee, so that it never passes `MUSIC_PEAK`. */
export function roundOff(x: number): number {
  const a = Math.abs(x)
  if (a <= ROUND_OFF_KNEE) return x
  const span = MUSIC_PEAK - ROUND_OFF_KNEE
  return Math.sign(x) * (ROUND_OFF_KNEE + span * Math.tanh((a - ROUND_OFF_KNEE) / span))
}

/** Level 2-2's loop: one pass, its tail folded in, at a fixed level with its peaks rounded off. */
export function renderHeavyLiftingMusic(sampleRate = MUSIC_SAMPLE_RATE): Float32Array {
  const raw = renderLoopPasses(world2ScoreVoices(HEAVY_LIFTING_BPM), HEAVY_LIFTING_LOOP_SECONDS, sampleRate, 1)
  const folded = foldTail(raw, Math.round(HEAVY_LIFTING_LOOP_SECONDS * sampleRate))
  return Float32Array.from(folded, (x) => roundOff(x * HEAVY_LIFTING_LEVEL))
}

// --- World 4, Tempest Works: two tracks to choose from. Both have driving drums, low brass and a hammer on
// the beat, and both keep long notes out of 1.5 to 3.2 kHz, where the Echo's own sounds ring.

/** A tune: one row per bar, each note a [MIDI note or null for a rest, length in the track's grid steps]. */
export type Tune = readonly (readonly (readonly [number | null, number])[])[]

/** Tubas and trombones: a dark, detuned saw whose filter opens with the note. */
function lowBrass(voices: Voice[], at: number, dur: number, midi: number, gain: number): void {
  voices.push({
    wave: 'saw',
    at,
    dur,
    freq: hz(midi),
    gain,
    detune: 8,
    attack: 0.014,
    decay: 0.14,
    sustain: 0.68,
    release: 0.07,
    lowpass: 480,
    lowpassEnv: 1900,
  })
}

/** French horns: rounder and higher than the low brass, with a slow vibrato on long notes. */
function horn(voices: Voice[], at: number, dur: number, midi: number, gain: number): void {
  voices.push({
    wave: 'saw',
    at,
    dur,
    freq: hz(midi),
    gain,
    detune: 6,
    attack: 0.025,
    decay: 0.16,
    sustain: 0.72,
    release: 0.09,
    lowpass: 700,
    lowpassEnv: 1500,
    ...(dur >= 0.6 ? { vibratoRate: 5, vibratoDepth: 0.1, vibratoDelay: 0.25 } : {}),
  })
}

/** The hammer's ring: [ratio to the strike, relative gain, ring in seconds]. Short, so it never covers a coin. */
const HAMMER_PARTIALS: readonly (readonly [number, number, number])[] = [
  [1, 0.5, 0.2],
  [1.51, 0.34, 0.15],
  [2.13, 0.2, 0.1],
  [3.4, 0.07, 0.05],
]

/** A big hammer on steel: a low thud, a short dull ring and the click of the strike. */
function hammer(voices: Voice[], at: number, gain: number, freq = 620): void {
  voices.push({ wave: 'sine', at, dur: 0.13, freq: 190, freqEnd: 62, gain: gain * 0.9, attack: 0.001, decay: 0.13, sustain: 0 })
  for (const [ratio, amp, ring] of HAMMER_PARTIALS) {
    voices.push({ wave: 'sine', at, dur: ring, freq: freq * ratio, gain: gain * amp, attack: 0.001, decay: ring, sustain: 0 })
  }
  voices.push({ wave: 'noise', at, dur: 0.018, freq: 0, gain: gain * 0.4, attack: 0.001, decay: 0.018, sustain: 0, highpass: 1500, lowpass: 5000, seed: 401 })
}

function kick(voices: Voice[], at: number, gain: number): void {
  voices.push({ wave: 'sine', at, dur: 0.14, freq: 125, freqEnd: 44, gain, attack: 0.001, decay: 0.14, sustain: 0 })
}

function tom(voices: Voice[], at: number, freq: number, gain: number): void {
  voices.push({ wave: 'sine', at, dur: 0.16, freq, freqEnd: freq * 0.6, gain, attack: 0.001, decay: 0.16, sustain: 0 })
}

/** A snare or a brush, by its length and level. */
function rattle(voices: Voice[], at: number, dur: number, gain: number, seed: number): void {
  voices.push({ wave: 'noise', at, dur, freq: 0, gain, attack: 0.001, decay: dur, sustain: 0, highpass: 1700, lowpass: 7000, seed })
}

/** A gust: noise that swells for most of `dur` and falls away again. */
function gust(voices: Voice[], at: number, dur: number, gain: number, seed: number): void {
  voices.push({ wave: 'noise', at, dur: dur * 0.8, freq: 0, gain, attack: dur * 0.75, release: dur * 0.2, lowpass: 250, lowpassEnv: 900, highpass: 180, seed })
}

/** The held bass under both tracks: a triangle for the weight, a dull saw so that small speakers show it. */
function tubaBass(voices: Voice[], at: number, dur: number, midi: number, gain: number): void {
  voices.push({ wave: 'triangle', at, dur, freq: hz(midi), gain, attack: 0.006, decay: 0.2, sustain: 0.55, release: 0.06 })
  voices.push({ wave: 'saw', at, dur, freq: hz(midi), gain: gain * 0.4, detune: 6, attack: 0.006, decay: 0.16, sustain: 0.5, release: 0.06, lowpass: 480 })
}

/** Play a tune's notes, bar `from` up to bar `to`, each held for `hold` of its length. */
function playTune(tune: Tune, from: number, to: number, stepsPerBar: number, step: number, hold: number, play: (at: number, dur: number, midi: number) => void): void {
  for (let bar = from; bar < to; bar++) {
    let at = bar * stepsPerBar
    for (const [note, len] of tune[bar]) {
      if (note !== null) play(at * step, len * step * hold, note)
      at += len
    }
  }
}

/** One pass with its tail folded in, at a fixed level with its peaks rounded off. */
function leveledLoop(voices: readonly Voice[], loopSeconds: number, level: number, sampleRate: number): Float32Array {
  const folded = foldTail(renderLoopPasses(voices, loopSeconds, sampleRate, 1), Math.round(loopSeconds * sampleRate))
  return Float32Array.from(folded, (x) => roundOff(x * level))
}

// "Thunder Shift": a swung work stomp in C Dorian, 4/4 at 112 bpm. The low brass sings the tune, the hammer
// and the horns answer. 28 bars: call 8, horns' lift 8, call 8, hammer break 4. It loops every 60 s.
export const THUNDER_BPM = 112
export const THUNDER_BARS = 28
/** The grid is the triplet: three steps to a beat, so a pair of eighths swings two to one. */
export const THUNDER_STEPS_PER_BAR = 12
export const THUNDER_STEP = 60 / THUNDER_BPM / 3
export const THUNDER_LOOP_SECONDS = (THUNDER_BARS * 4 * 60) / THUNDER_BPM
/** A fixed scale from the raw mix, set to sound as loud as World 1's track. */
export const THUNDER_LEVEL = 1.08

const THUNDER_CHORDS: Readonly<Record<string, Chord>> = {
  Cm: { bass: 36, tones: [60, 63, 67] },
  F: { bass: 41, tones: [60, 65, 69] },
  Gm: { bass: 43, tones: [62, 67, 70] },
  G: { bass: 43, tones: [62, 67, 71] },
  Eb: { bass: 39, tones: [63, 67, 70] },
  Bb: { bass: 46, tones: [62, 65, 70] },
}

/** One chord per half bar. */
export const THUNDER_HARMONY: readonly string[] = [
  'Cm', 'Cm', 'Cm', 'Cm', 'F', 'F', 'Gm', 'Gm', 'Cm', 'Cm', 'Eb', 'Eb', 'F', 'Gm', 'Cm', 'Cm',
  'Eb', 'Eb', 'Bb', 'Bb', 'Cm', 'Cm', 'F', 'F', 'Eb', 'Eb', 'Bb', 'Bb', 'F', 'F', 'G', 'G',
  'Cm', 'Cm', 'Cm', 'Cm', 'F', 'F', 'Gm', 'Gm', 'Cm', 'Cm', 'Cm', 'Eb', 'F', 'G', 'Cm', 'Cm',
  'Cm', 'Cm', 'Bb', 'Bb', 'F', 'F', 'G', 'G',
]

/** The tune: low brass in bars 1 to 8 and 17 to 28, the horns in bars 9 to 16. */
export const THUNDER_MELODY: Tune = [
  [[48, 3], [null, 2], [48, 1], [51, 3], [53, 2], [51, 1]],
  [[55, 6], [53, 2], [51, 1], [48, 3]],
  [[53, 3], [null, 2], [53, 1], [57, 3], [60, 3]],
  [[58, 5], [57, 1], [55, 3], [null, 3]],
  [[48, 3], [null, 2], [48, 1], [51, 3], [53, 2], [51, 1]],
  [[55, 3], [58, 3], [63, 6]],
  [[60, 3], [57, 3], [58, 3], [55, 2], [53, 1]],
  [[48, 6], [null, 6]],
  // the horns' lift
  [[67, 6], [70, 3], [67, 3]],
  [[65, 6], [62, 3], [65, 3]],
  [[63, 3], [65, 2], [67, 1], [72, 6]],
  [[69, 9], [null, 3]],
  [[70, 6], [75, 3], [70, 3]],
  [[74, 3], [72, 2], [70, 1], [65, 6]],
  [[69, 3], [72, 3], [69, 3], [65, 3]],
  [[67, 3], [71, 3], [74, 3], [null, 3]],
  // the call again, higher at its end
  [[48, 3], [null, 2], [48, 1], [51, 3], [53, 2], [51, 1]],
  [[55, 6], [53, 2], [51, 1], [48, 3]],
  [[53, 3], [null, 2], [53, 1], [57, 3], [60, 3]],
  [[62, 5], [60, 1], [58, 3], [55, 3]],
  [[48, 3], [null, 2], [48, 1], [51, 3], [53, 2], [51, 1]],
  [[55, 3], [60, 3], [63, 3], [67, 3]],
  [[65, 3], [63, 2], [60, 1], [59, 3], [62, 3]],
  [[60, 9], [null, 3]],
  // the hammer break
  [[48, 2], [null, 1], [48, 2], [null, 1], [51, 2], [null, 1], [48, 3]],
  [[46, 2], [null, 1], [46, 2], [null, 1], [50, 2], [null, 1], [53, 3]],
  [[53, 2], [null, 1], [53, 2], [null, 1], [57, 2], [null, 1], [60, 3]],
  [[59, 3], [62, 3], [67, 3], [null, 3]],
]

/** The horns' long line over the second call, bars 17 to 24. */
const THUNDER_DESCANT: Tune = [
  [[67, 12]],
  [[72, 6], [67, 6]],
  [[69, 6], [72, 6]],
  [[74, 6], [70, 6]],
  [[67, 12]],
  [[72, 6], [75, 6]],
  [[72, 6], [71, 6]],
  [[72, 9], [null, 3]],
]

/** Where the horns answer the low brass, by bar: only in the rests of its tune, in steps of the bar. */
const THUNDER_ANSWERS: Readonly<Record<number, readonly number[]>> = { 0: [3], 2: [3], 3: [9, 11], 4: [3], 7: [6, 8, 9], 16: [3], 18: [3], 20: [3], 23: [9, 11] }

/** Every voice of "Thunder Shift", positioned in seconds from the loop's start. */
export function thunderShiftVoices(): Voice[] {
  const voices: Voice[] = []
  const step = THUNDER_STEP
  const perBar = THUNDER_STEPS_PER_BAR
  const low = (at: number, dur: number, midi: number): void => lowBrass(voices, at, dur, midi, 0.29)
  playTune(THUNDER_MELODY, 0, 8, perBar, step, 0.88, low)
  playTune(THUNDER_MELODY, 8, 16, perBar, step, 0.92, (at, dur, midi) => horn(voices, at, dur, midi, 0.21))
  playTune(THUNDER_MELODY, 16, 28, perBar, step, 0.88, low)
  playTune(THUNDER_DESCANT, 0, 8, perBar, step, 0.94, (at, dur, midi) => horn(voices, at + 16 * perBar * step, dur, midi, 0.07))

  for (let bar = 0; bar < THUNDER_BARS; bar++) {
    const barAt = bar * perBar * step
    const lift = bar >= 8 && bar < 16
    const stop = bar >= 24
    const at = (s: number): number => barAt + s * step
    const chordAtStep = (s: number): Chord => THUNDER_CHORDS[THUNDER_HARMONY[bar * 2 + (s >= 6 ? 1 : 0)]]

    // The tuba: root on one and three, with the swung push into the next beat.
    for (const s of stop ? [0, 6] : [0, 5, 6, 11]) {
      const push = s % 3 !== 0
      const chord = s === 5 ? chordAtStep(6) : chordAtStep(s)
      tubaBass(voices, at(s), step * (push ? 0.8 : 2.4), chord.bass, push ? 0.13 : 0.22)
    }

    // The drums: kick on one and three, hammer on two and four; in the break the hammer has every beat.
    for (const s of [0, 6]) kick(voices, at(s), 0.36)
    if (!stop) kick(voices, at(5), 0.18)
    for (const s of stop ? [0, 3, 6, 9] : [3, 9]) hammer(voices, at(s), stop ? 0.2 : 0.22, s === 9 ? 560 : 620)
    for (const s of [0, 2, 3, 5, 6, 8, 9, 11]) rattle(voices, at(s), s % 3 === 0 ? 0.03 : 0.045, s % 3 === 0 ? 0.03 : 0.05, 500 + bar * 12 + s)

    // Under the horns the low brass pumps the chord; under its own tune the horns answer in its rests.
    if (lift) {
      for (const s of [0, 3, 5, 6, 9, 11]) {
        for (const tone of [chordAtStep(s).tones[0] - 12, chordAtStep(s).tones[2] - 12]) lowBrass(voices, at(s), step * 0.75, tone, 0.06)
      }
    } else {
      for (const s of THUNDER_ANSWERS[bar] ?? []) for (const tone of chordAtStep(s).tones) horn(voices, at(s), step * 0.8, tone, 0.055)
    }

    // A roll of toms leads into each section.
    if (bar % 8 === 7 || bar === 27) for (const s of [9, 10, 11]) tom(voices, at(s), 190 - (s - 9) * 35, 0.2 + (s - 9) * 0.03)
  }

  // The wind before each section; the last gust blows on into bar 1, over the tune's rest at the loop's end.
  for (const bar of [6, 14, 22, 26]) gust(voices, bar * perBar * step, perBar * step * (bar === 26 ? 2.4 : 2), 0.09, 600 + bar)
  return voices
}

/** "Thunder Shift", ready to loop. */
export function renderThunderShiftMusic(sampleRate = MUSIC_SAMPLE_RATE): Float32Array {
  return leveledLoop(thunderShiftVoices(), THUNDER_LOOP_SECONDS, THUNDER_LEVEL, sampleRate)
}

// "Sky Turbine": a fast 3/4 in D major, one bar a second. The horns' tune climbs like the wind over a low
// brass wheel that never stops. 48 bars: tune 16, higher answer 16, the eye of the storm 8, tune 8.
export const TURBINE_BPM = 180
export const TURBINE_BARS = 48
/** The grid is the eighth: six to a bar of three beats. */
export const TURBINE_STEPS_PER_BAR = 6
export const TURBINE_STEP = 60 / TURBINE_BPM / 2
export const TURBINE_LOOP_SECONDS = (TURBINE_BARS * 3 * 60) / TURBINE_BPM
/** A fixed scale from the raw mix, set to sound as loud as World 1's track. */
export const TURBINE_LEVEL = 1

const TURBINE_CHORDS: Readonly<Record<string, Chord>> = {
  D: { bass: 38, tones: [62, 66, 69] },
  E: { bass: 40, tones: [59, 64, 68] },
  Em: { bass: 40, tones: [59, 64, 67] },
  'F#m': { bass: 42, tones: [61, 66, 69] },
  G: { bass: 43, tones: [59, 62, 67] },
  A: { bass: 45, tones: [61, 64, 69] },
  Bm: { bass: 47, tones: [59, 62, 66] },
}

/** One chord per bar. The E major in the tune is the bright, lifted colour. */
export const TURBINE_HARMONY: readonly string[] = [
  'D', 'D', 'G', 'G', 'Bm', 'Bm', 'A', 'A', 'D', 'D', 'E', 'E', 'G', 'A', 'D', 'D',
  'G', 'G', 'D', 'D', 'Em', 'Em', 'A', 'A', 'G', 'G', 'F#m', 'Bm', 'Em', 'Em', 'A', 'A',
  'Bm', 'Bm', 'G', 'G', 'D', 'D', 'A', 'A',
  'D', 'D', 'G', 'G', 'E', 'A', 'D', 'D',
]

/** The tune: the horns, and in the eye of the storm (bars 33 to 40) the low brass. */
export const TURBINE_MELODY: Tune = [
  [[62, 4], [66, 2]],
  [[69, 6]],
  [[71, 4], [69, 2]],
  [[67, 2], [71, 2], [74, 2]],
  [[74, 4], [73, 2]],
  [[71, 2], [69, 2], [66, 2]],
  [[69, 6]],
  [[64, 4], [null, 2]],
  [[62, 4], [66, 2]],
  [[69, 6]],
  [[71, 4], [68, 2]],
  [[71, 2], [73, 2], [76, 2]],
  [[74, 4], [71, 2]],
  [[73, 2], [71, 2], [69, 2]],
  [[74, 6]],
  [[74, 4], [null, 2]],
  // the higher answer
  [[79, 4], [78, 2]],
  [[76, 2], [74, 2], [71, 2]],
  [[74, 4], [69, 2]],
  [[66, 6]],
  [[67, 2], [71, 2], [76, 2]],
  [[79, 4], [76, 2]],
  [[73, 6]],
  [[73, 2], [71, 2], [69, 2]],
  [[71, 4], [74, 2]],
  [[79, 6]],
  [[78, 4], [73, 2]],
  [[74, 6]],
  [[76, 2], [74, 2], [71, 2]],
  [[67, 4], [71, 2]],
  [[73, 2], [76, 2], [73, 2]],
  [[69, 4], [null, 2]],
  // the eye of the storm
  [[59, 4], [62, 2]],
  [[66, 6]],
  [[67, 4], [62, 2]],
  [[59, 6]],
  [[57, 4], [62, 2]],
  [[66, 6]],
  [[64, 2], [61, 2], [57, 2]],
  [[57, 4], [null, 2]],
  // the tune, home
  [[62, 4], [66, 2]],
  [[69, 6]],
  [[71, 4], [69, 2]],
  [[67, 2], [71, 2], [74, 2]],
  [[76, 4], [71, 2]],
  [[73, 2], [76, 2], [73, 2]],
  [[74, 6]],
  [[74, 2], [69, 2], [66, 1], [null, 1]],
]

/** The wheel: half steps above the bass, one per eighth. Pairs, so the bar keeps three beats, not two. */
const TURBINE_WHEEL = [0, 12, 7, 12, 7, 12] as const

/** Every voice of "Sky Turbine", positioned in seconds from the loop's start. */
export function skyTurbineVoices(): Voice[] {
  const voices: Voice[] = []
  const step = TURBINE_STEP
  const perBar = TURBINE_STEPS_PER_BAR
  const lead = (at: number, dur: number, midi: number): void => horn(voices, at, dur, midi, 0.22)
  playTune(TURBINE_MELODY, 0, 32, perBar, step, 0.93, lead)
  playTune(TURBINE_MELODY, 32, 40, perBar, step, 0.94, (at, dur, midi) => lowBrass(voices, at, dur, midi, 0.24))
  playTune(TURBINE_MELODY, 40, 48, perBar, step, 0.93, (at, dur, midi) => {
    lead(at, dur, midi)
    lowBrass(voices, at, dur, midi - 12, 0.12)
  })

  for (let bar = 0; bar < TURBINE_BARS; bar++) {
    const chord = TURBINE_CHORDS[TURBINE_HARMONY[bar]]
    const barAt = bar * perBar * step
    const at = (s: number): number => barAt + s * step
    const calm = bar >= 32 && bar < 40
    const answer = bar >= 16 && bar < 32

    tubaBass(voices, at(0), step * (calm ? 5 : 2), chord.bass, 0.22)
    if (!calm) {
      for (let s = 0; s < perBar; s++) lowBrass(voices, at(s), step * 0.7, chord.bass + TURBINE_WHEEL[s], s % 2 === 0 ? 0.1 : 0.06)
    }

    // Soft held horns name the chord; the wheel has only its root and fifth.
    if (!answer) for (const tone of chord.tones.slice(0, 2)) horn(voices, at(0), step * 5.6, tone, 0.035)

    // The drums: the hammer and the kick on every bar's one, the snare on two and three.
    kick(voices, at(0), calm ? 0.24 : 0.36)
    if (!calm || bar % 2 === 0) hammer(voices, at(0), calm ? 0.12 : bar % 2 === 0 ? 0.21 : 0.15, bar % 2 === 0 ? 620 : 700)
    if (!calm) {
      kick(voices, at(5), 0.14)
      rattle(voices, at(2), 0.06, 0.07, 700 + bar)
      rattle(voices, at(4), 0.08, 0.11, 760 + bar)
    }
    for (const s of [1, 3, 5]) rattle(voices, at(s), 0.025, 0.03, 820 + bar * 6 + s)

    // In the answer the brass hits every second beat, across the bar line: three hits over two bars.
    if (answer) {
      for (const s of bar % 2 === 0 ? [0, 4] : [2]) {
        for (const tone of chord.tones) lowBrass(voices, at(s), step * 1.3, tone - 12, 0.06)
      }
    }

    // A roll into each section; out of the calm it grows over two bars.
    if (bar % 16 === 15 || bar === 39) for (const s of [2, 3, 4, 5]) tom(voices, at(s), 200 - (s - 2) * 25, 0.14 + (s - 2) * 0.03)
    if (bar === 38 || bar === 39) for (let s = 0; s < perBar; s++) rattle(voices, at(s), 0.07, 0.03 + ((bar - 38) * perBar + s) * 0.008, 1200 + bar * 6 + s)
  }

  for (const [bar, bars] of [[6, 2], [14, 2], [22, 2], [30, 2], [32, 4], [36, 4], [46, 2]]) gust(voices, bar * perBar * step, bars * perBar * step, 0.1, 900 + bar)
  return voices
}

/** "Sky Turbine", ready to loop. */
export function renderSkyTurbineMusic(sampleRate = MUSIC_SAMPLE_RATE): Float32Array {
  return leveledLoop(skyTurbineVoices(), TURBINE_LOOP_SECONDS, TURBINE_LEVEL, sampleRate)
}
