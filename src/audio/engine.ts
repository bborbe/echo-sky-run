/**
 * The Web Audio side: unlock, the two buses, playback, the music loop's pause and resume, the hidden
 * tab, and the `?audiolog=1` trace. The only audio module that touches the browser; what it plays is
 * decided by the pure modules beside it.
 *
 * Graph: effect source → effects analyser → effects volume ─┐
 *        music source → music fader → music analyser → music volume ─┴→ master → compressor → out
 *
 * The analysers sit before the volume gains, so the browser check reads what is played whatever the
 * sliders or `?vol=0` say. The compressor keeps rapid repeats from clipping.
 */
import {
  EXTRA_TRACKS,
  isExtraTrack,
  renderEffects,
  renderMusicBank,
  type EffectBank,
  type ExtraMusicTrack,
  type MusicBank,
} from './bank.ts'
import { EVENT_RECIPE, type RecipeId, type SoundEvent } from './recipes.ts'
import { MUSIC_SAMPLE_RATE, type MusicTrack } from './score.ts'
import type { VolumeRow, Volumes } from './settings.ts'

/** What the engine asks of the render worker: the startup sounds once, then single tracks as levels need them. */
export type RenderRequest = { kind: 'startup' } | { kind: 'render-track'; track: ExtraMusicTrack }

export type BankMessage =
  | { kind: 'effects'; bank: EffectBank }
  | { kind: 'music'; bank: MusicBank }
  | { kind: 'music-track'; track: ExtraMusicTrack; samples: Float32Array }

/** One line of the `?audiolog=1` trace: a sound started on its bus, or dropped before it could be. */
export interface AudioLogEntry {
  /** Milliseconds since page load. */
  readonly t: number
  readonly event: SoundEvent
  readonly recipe: RecipeId
  /** How far above its own pitch it played, when it did. */
  readonly semitones?: number
  readonly played: boolean
}

/** An event raised before the context or the buffers exist plays late rather than not at all. */
const PENDING_MAX_AGE_MS = 500
const PENDING_MAX = 16
const MUSIC_FADE_S = 0.06
/** Long enough for the music fade to reach the analyser before the context freezes. */
const SUSPEND_DELAY_MS = 150

export interface AudioEngineOptions {
  readonly volumes: Volumes
  /** `?vol=0`: the master is silent, everything else runs. */
  readonly muted: boolean
  /** `?audiolog=1`: keep the trace. */
  readonly log: boolean
  /** Builds the render worker; null renders on the main thread instead. */
  readonly worker: (() => Worker) | null
  readonly now: () => number
}

export class AudioEngine {
  private ctx: AudioContext | null = null
  /** Set by `unlock()`, inside a user gesture. The context alone does not mean sound may play. */
  private isUnlocked = false
  private master: GainNode | null = null
  private effectsIn: AnalyserNode | null = null
  private effectsGain: GainNode | null = null
  private musicFader: GainNode | null = null
  private musicAnalyser: AnalyserNode | null = null
  private musicGain: GainNode | null = null

  /** Rendered samples waiting for the context. Each is dropped as soon as its AudioBuffer exists. */
  private effectBank: EffectBank | null = null
  private musicBank: MusicBank | null = null
  private effectsRendered = false
  private musicRendered = false
  private readonly effectBuffers = new Map<RecipeId, AudioBuffer>()
  private musicBuffer: AudioBuffer | null = null
  private bossBuffer: AudioBuffer | null = null
  private endingBuffer: AudioBuffer | null = null
  private readonly trackSamples = new Map<ExtraMusicTrack, Float32Array>()
  private readonly trackBuffers = new Map<ExtraMusicTrack, AudioBuffer>()
  private readonly requestedTracks = new Set<ExtraMusicTrack>()
  private worker: Worker | null = null
  /** The track and buffer currently playing, so a level change can switch the loop. */
  private activeTrack: MusicTrack = 'world-1'
  private activeBuffer: AudioBuffer | null = null
  private readonly sounding = new Map<string, AudioBufferSourceNode>()
  private readonly pending: { event: SoundEvent; semitones: number; at: number }[] = []

  private musicSource: AudioBufferSourceNode | null = null
  /** The loop fading out after a pause, until its scheduled stop; a resume stops it first. */
  private fadingSource: AudioBufferSourceNode | null = null
  private musicStartedAt = 0
  private musicOffset = 0
  private hidden = false
  private suspendTimer: ReturnType<typeof setTimeout> | null = null
  private scratch: Float32Array<ArrayBuffer> | null = null

  private vols: Volumes
  private readonly muted: boolean
  private readonly now: () => number
  readonly log: AudioLogEntry[] | null
  /** The music tracks this page has started, in order, beside the sound log. */
  readonly tracksStarted: MusicTrack[] = []

  constructor(options: AudioEngineOptions) {
    this.vols = options.volumes
    this.muted = options.muted
    this.now = options.now
    this.log = options.log ? [] : null
    this.render(options.worker)
  }

  /** True once a user gesture unlocked the context. */
  get unlocked(): boolean {
    return this.isUnlocked
  }

  /** `locked` before the first gesture, then the context's own state. */
  get state(): 'locked' | AudioContextState {
    return !this.isUnlocked || this.ctx === null ? 'locked' : this.ctx.state
  }

  /** Both banks rendered. */
  get ready(): boolean {
    return this.effectsRendered && this.musicRendered
  }

  volumes(): Volumes {
    return this.vols
  }

  /**
   * Create the context and its nodes, once. The first context of a page is slow to create, so call it
   * while the page loads: it starts suspended and stays silent until `unlock()`. A browser that
   * refuses or lacks a context leaves the engine silent as before, and a later `unlock()` tries again.
   */
  prepare(): boolean {
    if (this.ctx !== null) return true
    let ctx: AudioContext
    try {
      ctx = new AudioContext()
    } catch {
      return false
    }
    this.ctx = ctx

    const compressor = ctx.createDynamicsCompressor()
    compressor.threshold.value = -10
    compressor.ratio.value = 6
    compressor.connect(ctx.destination)

    this.master = ctx.createGain()
    this.master.gain.value = this.muted ? 0 : 1
    this.master.connect(compressor)

    this.effectsGain = ctx.createGain()
    this.effectsGain.gain.value = this.vols.effects
    this.effectsGain.connect(this.master)
    this.effectsIn = ctx.createAnalyser()
    this.effectsIn.fftSize = 2048
    this.effectsIn.connect(this.effectsGain)

    this.musicGain = ctx.createGain()
    this.musicGain.gain.value = this.vols.music
    this.musicGain.connect(this.master)
    this.musicAnalyser = ctx.createAnalyser()
    this.musicAnalyser.fftSize = 2048
    this.musicAnalyser.connect(this.musicGain)
    this.musicFader = ctx.createGain()
    this.musicFader.gain.value = 0
    this.musicFader.connect(this.musicAnalyser)

    this.buildBuffers()
    return true
  }

  /**
   * Mark the engine unlocked and resume the context. Call it from a trusted key or click handler,
   * before raising that input's own sound: browsers start audio only inside a user gesture, so the
   * resume stays synchronous in the handler. Prepares the context first when `prepare()` has not run.
   */
  unlock(): void {
    if (!this.prepare()) return
    this.isUnlocked = true
    const ctx = this.ctx!
    if (ctx.state === 'suspended' && !this.hidden) void ctx.resume()
    this.flush()
  }

  /** Play an event's sound now, or as soon as the engine is unlocked and its buffer exists, `semitones` over its own pitch. */
  play(event: SoundEvent, semitones = 0): void {
    if (!this.isUnlocked || this.ctx === null || !this.effectBuffers.has(EVENT_RECIPE[event])) {
      if (this.pending.length >= PENDING_MAX) this.drop(this.pending.shift()!.event)
      this.pending.push({ event, semitones, at: this.now() })
      return
    }
    this.start(event, semitones)
  }

  /**
   * Silence the named events at once: every voice of theirs still sounding is cut the way a
   * retriggered recipe cuts its previous instance, and any of them waiting for the unlock or a buffer
   * is dropped. Other events sound on.
   */
  stopEvents(events: readonly SoundEvent[]): void {
    const recipes = new Set<RecipeId>(events.map((event) => EVENT_RECIPE[event]))
    for (const [voice, src] of [...this.sounding]) {
      if (!recipes.has(voice.split('+')[0] as RecipeId)) continue
      try {
        src.stop()
      } catch {
        // already ended
      }
      this.sounding.delete(voice)
    }
    for (let i = this.pending.length - 1; i >= 0; i--) {
      if (!recipes.has(EVENT_RECIPE[this.pending[i].event])) continue
      this.drop(this.pending[i].event)
      this.pending.splice(i, 1)
    }
  }

  /**
   * A level that plays `track` is selected or starting: render it, once. The bank's tracks are already on
   * their way. Works before the unlock; until the track arrives its level is silent.
   */
  requestTrack(track: MusicTrack): void {
    if (!isExtraTrack(track) || this.requestedTracks.has(track)) return
    this.requestedTracks.add(track)
    if (this.worker !== null) this.post({ kind: 'render-track', track })
    // Without a worker the startup renders come first: a request made before they are done waits for them.
    else if (this.musicRendered) this.renderTrackLater(track)
  }

  /**
   * Whether the music should be sounding: called every frame with the game's state, it acts only on a
   * change. Stopping keeps the position, so a resume picks up where the pause left it.
   */
  setMusic(on: boolean, track: MusicTrack = 'world-1'): void {
    const ctx = this.ctx
    if (ctx === null || !this.isUnlocked || this.musicFader === null) return
    const wanted =
      track === 'boss'
        ? this.bossBuffer
        : track === 'ending'
          ? this.endingBuffer
          : track === 'world-1'
            ? this.musicBuffer
            : (this.trackBuffers.get(track) ?? null)
    // The track changed: stop the old loop and start the new one from the top, or stay silent until it
    // has arrived. The offset resets even when the old loop has already stopped — a level's music stops
    // at the flag, then the ending starts — so the new track never begins at the previous track's saved
    // position.
    if (on && track !== this.activeTrack) {
      this.stopFadingMusic(ctx.currentTime)
      if (this.musicSource !== null) {
        this.musicSource.stop(ctx.currentTime)
        this.musicSource = null
      }
      this.musicOffset = 0
      this.activeTrack = track
    }
    if (on && this.musicSource === null && wanted !== null && !this.hidden) {
      const t = ctx.currentTime
      // A resume before the pause fade ended: stop the fading loop before starting its replacement,
      // so the old and the new loop never sound over each other.
      this.stopFadingMusic(t)
      const src = ctx.createBufferSource()
      src.buffer = wanted
      src.loop = true
      src.connect(this.musicFader)
      src.start(t, this.musicOffset)
      this.musicFader.gain.cancelScheduledValues(t)
      this.musicFader.gain.setValueAtTime(0, t)
      this.musicFader.gain.linearRampToValueAtTime(1, t + MUSIC_FADE_S)
      this.musicSource = src
      this.musicStartedAt = t - this.musicOffset
      this.activeBuffer = wanted
      if (this.log !== null) this.tracksStarted.push(track)
    } else if (!on && this.musicSource !== null) {
      const t = ctx.currentTime
      this.musicOffset = this.musicTime()
      this.musicFader.gain.cancelScheduledValues(t)
      this.musicFader.gain.setValueAtTime(this.musicFader.gain.value, t)
      this.musicFader.gain.linearRampToValueAtTime(0, t + MUSIC_FADE_S)
      this.musicSource.stop(t + MUSIC_FADE_S)
      // Retain the fading loop: a quick resume stops it before starting the next one.
      this.fadingSource = this.musicSource
      this.musicSource = null
    }
  }

  /** Stop the loop still fading out from a pause, if any, so it cannot rise with its replacement. */
  private stopFadingMusic(when: number): void {
    if (this.fadingSource === null) return
    this.fadingSource.stop(when)
    this.fadingSource = null
  }

  /** A new run: the music starts from the top the next time it plays. */
  restartMusic(): void {
    this.setMusic(false)
    this.musicOffset = 0
  }

  /** Seconds into the loop the music is at — frozen while it is stopped or the context suspended. */
  musicTime(): number {
    const ctx = this.ctx
    if (ctx === null || this.musicSource === null || this.activeBuffer === null) return this.musicOffset
    const d = this.activeBuffer.duration
    return (((ctx.currentTime - this.musicStartedAt) % d) + d) % d
  }

  /** The tab was hidden or shown: stop the music, then freeze the whole context until it returns. */
  setHidden(hidden: boolean): void {
    this.hidden = hidden
    if (this.suspendTimer !== null) clearTimeout(this.suspendTimer)
    this.suspendTimer = null
    const ctx = this.ctx
    if (ctx === null || !this.isUnlocked) return
    if (hidden) {
      this.setMusic(false)
      this.suspendTimer = setTimeout(() => void ctx.suspend(), SUSPEND_DELAY_MS)
    } else {
      void ctx.resume()
    }
  }

  setVolume(row: VolumeRow, value: number): void {
    this.vols = { ...this.vols, [row]: value }
    const gain = row === 'music' ? this.musicGain : this.effectsGain
    const ctx = this.ctx
    if (gain === null || ctx === null) return
    gain.gain.cancelScheduledValues(ctx.currentTime)
    gain.gain.setValueAtTime(value, ctx.currentTime)
  }

  /** The two bus gains as the audio graph holds them, or null before the unlock. */
  gains(): Volumes | null {
    if (!this.isUnlocked || this.musicGain === null || this.effectsGain === null) return null
    return { music: this.musicGain.gain.value, effects: this.effectsGain.gain.value }
  }

  /** Peak level on each bus right now, read before the volume gain. For the browser check. */
  levels(): { music: number; effects: number } {
    return { music: this.peakOf(this.musicAnalyser), effects: this.peakOf(this.effectsIn) }
  }

  private peakOf(analyser: AnalyserNode | null): number {
    if (analyser === null) return 0
    if (this.scratch === null || this.scratch.length !== analyser.fftSize) {
      this.scratch = new Float32Array(analyser.fftSize)
    }
    analyser.getFloatTimeDomainData(this.scratch)
    let max = 0
    for (const s of this.scratch) max = Math.max(max, Math.abs(s))
    return max
  }

  private start(event: SoundEvent, semitones: number): void {
    const ctx = this.ctx!
    const recipe = EVENT_RECIPE[event]
    const buffer = this.effectBuffers.get(recipe)!
    // A recipe retriggered while still sounding cuts its previous instance: repeats stay crisp
    // instead of stacking into a clip. Another note of it is another voice, and rings on.
    const voice = semitones === 0 ? recipe : `${recipe}+${semitones}`
    const previous = this.sounding.get(voice)
    if (previous !== undefined) {
      try {
        previous.stop()
      } catch {
        // already ended
      }
    }
    const src = ctx.createBufferSource()
    src.buffer = buffer
    if (semitones !== 0) src.playbackRate.value = 2 ** (semitones / 12)
    src.connect(this.effectsIn!)
    src.onended = () => {
      if (this.sounding.get(voice) === src) this.sounding.delete(voice)
    }
    src.start()
    this.sounding.set(voice, src)
    this.log?.push({ t: Math.round(this.now()), event, recipe, ...(semitones === 0 ? {} : { semitones }), played: true })
  }

  private drop(event: SoundEvent): void {
    this.log?.push({ t: Math.round(this.now()), event, recipe: EVENT_RECIPE[event], played: false })
  }

  /** Play what waited for the unlock or the render, if it is still recent enough to belong. */
  private flush(): void {
    if (!this.isUnlocked || this.ctx === null || this.effectBuffers.size === 0) return
    const now = this.now()
    const waiting = this.pending.splice(0)
    for (const p of waiting) {
      if (now - p.at <= PENDING_MAX_AGE_MS) this.start(p.event, p.semitones)
      else this.drop(p.event)
    }
  }

  /** Turn every waiting set of samples into AudioBuffers and drop the samples: one copy of each sound. */
  private buildBuffers(): void {
    const ctx = this.ctx
    if (ctx === null) return
    if (this.effectBank !== null) {
      const { sampleRate, effects } = this.effectBank
      for (const id of Object.keys(effects) as RecipeId[]) {
        this.effectBuffers.set(id, toBuffer(ctx, effects[id], sampleRate))
      }
      this.effectBank = null
    }
    if (this.musicBank !== null) {
      this.musicBuffer = toBuffer(ctx, this.musicBank.music, this.musicBank.sampleRate)
      this.bossBuffer = toBuffer(ctx, this.musicBank.boss, this.musicBank.sampleRate)
      this.endingBuffer = toBuffer(ctx, this.musicBank.ending, this.musicBank.sampleRate)
      this.musicBank = null
    }
    for (const [track, samples] of this.trackSamples) {
      this.trackBuffers.set(track, toBuffer(ctx, samples, MUSIC_SAMPLE_RATE))
      this.trackSamples.delete(track)
    }
  }

  private receive(message: BankMessage): void {
    if (message.kind === 'effects') {
      this.effectBank = message.bank
      this.effectsRendered = true
    } else if (message.kind === 'music') {
      this.musicBank = message.bank
      this.musicRendered = true
    } else {
      this.trackSamples.set(message.track, message.samples)
      this.buildBuffers()
      return
    }
    this.buildBuffers()
    this.flush()
  }

  /** Start the render: in the worker when there is one, else on the main thread after load. */
  private render(makeWorker: (() => Worker) | null): void {
    try {
      this.worker = makeWorker === null ? null : makeWorker()
    } catch {
      this.worker = null
    }
    if (this.worker !== null) {
      this.worker.onmessage = (e: MessageEvent<BankMessage>) => this.receive(e.data)
      this.post({ kind: 'startup' })
      return
    }
    setTimeout(() => {
      this.receive({ kind: 'effects', bank: renderEffects() })
      setTimeout(() => {
        this.receive({ kind: 'music', bank: renderMusicBank() })
        for (const track of this.requestedTracks) this.renderTrackLater(track)
      }, 0)
    }, 0)
  }

  private post(request: RenderRequest): void {
    this.worker!.postMessage(request)
  }

  private renderTrackLater(track: ExtraMusicTrack): void {
    setTimeout(() => this.receive({ kind: 'music-track', track, samples: EXTRA_TRACKS[track]() }), 0)
  }
}

function toBuffer(ctx: BaseAudioContext, samples: Float32Array, sampleRate: number): AudioBuffer {
  const buffer = ctx.createBuffer(1, samples.length, sampleRate)
  buffer.getChannelData(0).set(samples)
  return buffer
}
