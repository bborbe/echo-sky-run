/**
 * The engine's memory and render order, against a fake AudioContext and a fake render worker. The bank
 * is mocked with tiny sounds: what is counted here is who renders and who holds, not what it sounds like.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderEffects, renderMusicBank } from './bank.ts'
import { AudioEngine, type BankMessage, type RenderRequest } from './engine.ts'
import { OX_EVENTS } from './recipes.ts'
import { renderPrismMusic, renderThunderShiftMusic, renderWorld2Music } from './score.ts'

vi.mock('./bank.ts', async (importOriginal) => {
  const real = await importOriginal<typeof import('./bank.ts')>()
  return {
    ...real,
    renderEffects: vi.fn(() => ({ sampleRate: 32000, effects: { jump: new Float32Array([1]) } })),
    renderMusicBank: vi.fn(() => ({
      sampleRate: 32000,
      music: new Float32Array([2]),
      boss: new Float32Array([3]),
      ending: new Float32Array([4]),
    })),
  }
})
vi.mock('./score.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./score.ts')>()),
  renderWorld2Music: vi.fn(() => new Float32Array([5])),
  renderPrismMusic: vi.fn(() => new Float32Array([6])),
  renderThunderShiftMusic: vi.fn(() => new Float32Array([7])),
}))

class FakeBuffer {
  private readonly data: Float32Array
  readonly duration: number
  constructor(length: number, sampleRate: number) {
    this.data = new Float32Array(length)
    this.duration = length / sampleRate
  }
  getChannelData(): Float32Array {
    return this.data
  }
}

class FakeParam {
  value = 0
  cancelScheduledValues(): void {}
  setValueAtTime(): void {}
  linearRampToValueAtTime(): void {}
}

class FakeSource {
  buffer: FakeBuffer | null = null
  loop = false
  onended: (() => void) | null = null
  readonly playbackRate = new FakeParam()
  startedAt: { offset: number } | null = null
  stopped = false
  /** The audio time the source stops at (a scheduled fade); null while it plays on. */
  stopAt: number | null = null
  connect(): void {}
  start(_when?: number, offset = 0): void {
    this.startedAt = { offset }
  }
  stop(when?: number): void {
    this.stopped = true
    this.stopAt = when ?? FakeContext.last.currentTime
  }
}

class FakeContext {
  static last: FakeContext
  static initialState: AudioContextState = 'running'
  state: AudioContextState
  resumes = 0
  currentTime = 0
  readonly destination = {}
  readonly buffers: FakeBuffer[] = []
  readonly sources: FakeSource[] = []
  constructor() {
    this.state = FakeContext.initialState
    FakeContext.last = this
  }
  private node() {
    return {
      gain: new FakeParam(),
      threshold: new FakeParam(),
      ratio: new FakeParam(),
      fftSize: 0,
      connect() {},
      getFloatTimeDomainData(data: Float32Array) {
        data.fill(0)
      },
    }
  }
  createGain() {
    return this.node()
  }
  createAnalyser() {
    return this.node()
  }
  createDynamicsCompressor() {
    return this.node()
  }
  createBuffer(_channels: number, length: number, sampleRate: number): FakeBuffer {
    const buffer = new FakeBuffer(length, sampleRate)
    this.buffers.push(buffer)
    return buffer
  }
  createBufferSource(): FakeSource {
    const source = new FakeSource()
    this.sources.push(source)
    return source
  }
  resume(): Promise<void> {
    this.resumes += 1
    this.state = 'running'
    return Promise.resolve()
  }
  suspend(): Promise<void> {
    this.state = 'suspended'
    return Promise.resolve()
  }
  /** The first sample of every looping source still playing at the clock's now: which track is heard. */
  loops(): number[] {
    return this.sources
      .filter((s) => s.loop && (s.stopAt === null || s.stopAt > this.currentTime))
      .map((s) => s.buffer!.getChannelData()[0])
  }
}

class FakeWorker {
  readonly sent: RenderRequest[] = []
  onmessage: ((event: { data: BankMessage }) => void) | null = null
  postMessage(request: RenderRequest): void {
    this.sent.push(request)
  }
  reply(data: BankMessage): void {
    this.onmessage!({ data })
  }
}

const startup = (worker: FakeWorker): void => {
  worker.reply({ kind: 'effects', bank: renderEffects() })
  worker.reply({ kind: 'music', bank: renderMusicBank() })
}

const track = (name: 'world-2' | 'world-3', first: number): BankMessage => ({
  kind: 'music-track',
  track: name,
  samples: new Float32Array([first]),
})

function engine(worker: FakeWorker | null): AudioEngine {
  return new AudioEngine({
    volumes: { music: 1, effects: 1 },
    muted: false,
    log: true,
    worker: worker === null ? null : () => worker as unknown as Worker,
    now: () => 0,
  })
}

/** The first sample of every sample array the engine itself holds, outside any AudioBuffer. */
function heldSamples(root: object): number[] {
  const found: number[] = []
  const walk = (value: unknown): void => {
    if (value instanceof Float32Array) found.push(value[0])
    else if (value instanceof Map) value.forEach(walk)
    else if (value !== null && typeof value === 'object') {
      if (value instanceof FakeBuffer || value instanceof FakeContext || value instanceof FakeWorker) return
      Object.values(value).forEach(walk)
    }
  }
  walk(root)
  return found.sort()
}

beforeEach(() => {
  FakeContext.initialState = 'running'
  vi.stubGlobal('AudioContext', FakeContext)
  vi.clearAllMocks()
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('one copy of every sound', () => {
  it('keeps samples that arrive before the unlock, then converts each once and drops it', () => {
    const worker = new FakeWorker()
    const audio = engine(worker)
    audio.requestTrack('world-2')
    startup(worker)
    worker.reply(track('world-2', 5))
    expect(audio.ready).toBe(true)
    expect(heldSamples(audio)).toEqual([1, 2, 3, 4, 5])

    audio.unlock()
    audio.unlock()
    expect(heldSamples(audio)).toEqual([])
    expect(audio.ready).toBe(true)
    expect(FakeContext.last.buffers.map((b) => b.getChannelData()[0]).sort()).toEqual([1, 2, 3, 4, 5])
  })

  it('drops samples that arrive after the unlock at once, and keeps playing from the buffers', () => {
    const worker = new FakeWorker()
    const audio = engine(worker)
    audio.unlock()
    startup(worker)
    audio.requestTrack('world-3')
    worker.reply(track('world-3', 6))
    expect(heldSamples(audio)).toEqual([])
    expect(audio.ready).toBe(true)
    expect(FakeContext.last.buffers).toHaveLength(5)
    audio.setMusic(true, 'boss')
    expect(FakeContext.last.loops()).toEqual([3])
    audio.play('jump')
    expect(audio.log).toMatchObject([{ event: 'jump', played: true }])
  })
})

describe('tracks on demand', () => {
  it('asks the worker once per extra track, never for a bank track, also before the unlock', () => {
    const worker = new FakeWorker()
    const audio = engine(worker)
    expect(worker.sent).toEqual([{ kind: 'startup' }])
    for (const name of ['world-1', 'boss', 'ending', 'world-2', 'world-2'] as const) audio.requestTrack(name)
    startup(worker)
    worker.reply(track('world-2', 5))
    audio.unlock()
    audio.requestTrack('world-2')
    expect(worker.sent).toEqual([{ kind: 'startup' }, { kind: 'render-track', track: 'world-2' }])
  })

  it('is silent until the track arrives, not the previous world, and starts it from the top', () => {
    const worker = new FakeWorker()
    const audio = engine(worker)
    audio.unlock()
    startup(worker)
    audio.setMusic(true, 'world-1')
    FakeContext.last.currentTime = 0.00001
    audio.requestTrack('world-2')
    audio.setMusic(true, 'world-2')
    expect(FakeContext.last.loops()).toEqual([])
    expect(audio.musicTime()).toBe(0)

    FakeContext.last.currentTime = 3
    worker.reply(track('world-2', 5))
    audio.setMusic(true, 'world-2')
    expect(FakeContext.last.loops()).toEqual([5])
    expect(FakeContext.last.sources.at(-1)!.startedAt).toEqual({ offset: 0 })
    expect(audio.tracksStarted).toEqual(['world-1', 'world-2'])
  })

  it('starts from the top after a pause and a hidden tab while the track is pending', () => {
    vi.useFakeTimers()
    const worker = new FakeWorker()
    const audio = engine(worker)
    audio.unlock()
    startup(worker)
    audio.setMusic(true, 'world-1')
    FakeContext.last.currentTime = 0.00001
    audio.requestTrack('world-2')
    audio.setMusic(true, 'world-2')
    expect(FakeContext.last.loops()).toEqual([])
    audio.setMusic(false, 'world-2')
    audio.setHidden(true)
    audio.setMusic(true, 'world-2')
    worker.reply(track('world-2', 5))
    audio.setMusic(true, 'world-2')
    expect(FakeContext.last.loops()).toEqual([])
    audio.setHidden(false)
    audio.setMusic(true, 'world-2')
    expect(FakeContext.last.sources.at(-1)!.startedAt).toEqual({ offset: 0 })
    expect(FakeContext.last.loops()).toEqual([5])
  })

  it('a quick pause and resume stops the fading loop before starting its replacement', () => {
    const worker = new FakeWorker()
    const audio = engine(worker)
    audio.unlock()
    startup(worker)
    const ctx = FakeContext.last
    ctx.currentTime = 1
    audio.setMusic(true, 'world-1')
    const first = ctx.sources.filter((s) => s.loop)[0]
    expect(ctx.loops()).toEqual([2])

    ctx.currentTime = 1.1
    audio.setMusic(false, 'world-1')
    // The pause schedules the old loop's stop a fade later; it is still sounding inside the fade.
    ctx.currentTime = 1.15
    expect(ctx.loops()).toEqual([2])

    // Resume before the fade ends: the old loop stops at once, so only the new one sounds.
    audio.setMusic(true, 'world-1')
    expect(first.stopAt).toBe(1.15)
    expect(ctx.loops()).toEqual([2])
    expect(ctx.sources.filter((s) => s.loop)).toHaveLength(2)
  })

  it('a pause that fades out leaves no loop sounding when it resumes later', () => {
    const worker = new FakeWorker()
    const audio = engine(worker)
    audio.unlock()
    startup(worker)
    const ctx = FakeContext.last
    ctx.currentTime = 1
    audio.setMusic(true, 'world-1')
    ctx.currentTime = 1.1
    audio.setMusic(false, 'world-1')
    ctx.currentTime = 1.2
    expect(ctx.loops()).toEqual([])
    audio.setMusic(true, 'world-1')
    expect(ctx.loops()).toEqual([2])
  })

  it('a track change during the pause fade stops the fading loop and starts the new track', () => {
    const worker = new FakeWorker()
    const audio = engine(worker)
    audio.unlock()
    startup(worker)
    const ctx = FakeContext.last
    ctx.currentTime = 1
    audio.setMusic(true, 'world-1')
    const first = ctx.sources.filter((s) => s.loop)[0]
    ctx.currentTime = 1.1
    audio.setMusic(false, 'world-1')
    ctx.currentTime = 1.15
    // The next level's track starts inside the fade: the old loop is stopped at once.
    audio.setMusic(true, 'boss')
    expect(first.stopAt).toBe(1.15)
    expect(ctx.loops()).toEqual([3])
  })

  it('muted music still swaps one loop for another on a quick pause and resume, through a zero master gain', () => {
    const gains = vi.spyOn(FakeContext.prototype, 'createGain')
    const worker = new FakeWorker()
    const audio = new AudioEngine({ volumes: { music: 1, effects: 1 }, muted: true, log: true, worker: () => worker as unknown as Worker, now: () => 0 })
    startup(worker)
    audio.unlock()
    const ctx = FakeContext.last
    ctx.currentTime = 1
    audio.setMusic(true, 'world-1')
    const first = ctx.sources.filter((s) => s.loop)[0]
    ctx.currentTime = 1.1
    audio.setMusic(false, 'world-1')
    ctx.currentTime = 1.15
    audio.setMusic(true, 'world-1')
    expect(first.stopAt).toBe(1.15)
    expect(ctx.loops()).toEqual([2])
    // Everything still runs through the master gain, and it is 0.
    expect(gains.mock.results[0].value.gain.value).toBe(0)
    gains.mockRestore()
  })

  it('never starts a late track on a level that does not want it', () => {
    const worker = new FakeWorker()
    const audio = engine(worker)
    audio.unlock()
    startup(worker)
    audio.requestTrack('world-2')
    audio.setMusic(true, 'world-1')
    audio.setMusic(true, 'world-2')
    expect(FakeContext.last.loops()).toEqual([])
    audio.setMusic(true, 'world-1')
    worker.reply(track('world-2', 5))
    audio.setMusic(true, 'world-1')
    expect(FakeContext.last.loops()).toEqual([2])
    expect(audio.tracksStarted).toEqual(['world-1', 'world-1'])
  })
})

describe('prepared before the first gesture', () => {
  it('builds the context and its buffers at load, stays silent and locked until the unlock', () => {
    const worker = new FakeWorker()
    const audio = engine(worker)
    expect(audio.prepare()).toBe(true)
    const ctx = FakeContext.last
    startup(worker)
    expect(audio.ready).toBe(true)
    expect(ctx.buffers).toHaveLength(4)
    expect(audio.state).toBe('locked')
    expect(audio.unlocked).toBe(false)
    expect(audio.gains()).toBeNull()

    audio.play('jump')
    audio.setMusic(true, 'world-1')
    audio.setHidden(true)
    audio.setHidden(false)
    expect(audio.log).toEqual([])
    expect(ctx.sources).toEqual([])
    expect(audio.levels()).toEqual({ music: 0, effects: 0 })
    expect(audio.musicTime()).toBe(0)

    audio.unlock()
    expect(FakeContext.last).toBe(ctx)
    expect(audio.unlocked).toBe(true)
    expect(audio.state).toBe('running')
    expect(audio.log).toEqual([expect.objectContaining({ event: 'jump', played: true })])
  })

  it('resumes the prepared context in the same call as the unlock', () => {
    FakeContext.initialState = 'suspended'
    const worker = new FakeWorker()
    const audio = engine(worker)
    audio.prepare()
    startup(worker)
    expect(FakeContext.last.state).toBe('suspended')
    expect(audio.state).toBe('locked')
    audio.unlock()
    expect(FakeContext.last.resumes).toBe(1)
    expect(audio.state).toBe('running')
    audio.unlock()
    expect(FakeContext.last.resumes).toBe(1)
  })

  it('stays silent when the context cannot be built, and unlock tries again', () => {
    const worker = new FakeWorker()
    const audio = engine(worker)
    vi.stubGlobal(
      'AudioContext',
      class {
        constructor() {
          throw new Error('no audio')
        }
      },
    )
    expect(audio.prepare()).toBe(false)
    expect(audio.unlocked).toBe(false)
    expect(audio.state).toBe('locked')
    startup(worker)
    audio.play('jump')
    audio.setMusic(true, 'world-1')
    expect(audio.log).toEqual([])

    vi.stubGlobal('AudioContext', FakeContext)
    audio.unlock()
    expect(audio.unlocked).toBe(true)
    expect(FakeContext.last.buffers).toHaveLength(4)
    expect(FakeContext.last.loops()).toEqual([])
    expect(audio.log).toEqual([expect.objectContaining({ event: 'jump', played: true })])
  })

  it('plays a sound raised before the unlock once unlocked, and starts the music from the top', () => {
    const worker = new FakeWorker()
    const audio = engine(worker)
    audio.prepare()
    startup(worker)
    audio.play('jump')
    audio.setMusic(true, 'world-1')
    expect(audio.log).toEqual([])
    audio.unlock()
    expect(audio.log).toEqual([expect.objectContaining({ event: 'jump', played: true })])
    audio.setMusic(true, 'world-1')
    expect(FakeContext.last.loops()).toEqual([2])
    expect(FakeContext.last.sources.at(-1)!.startedAt).toEqual({ offset: 0 })
    expect(audio.tracksStarted).toEqual(['world-1'])
  })
})

describe('the main-thread fallback', () => {
  const extraRenders = () => [renderWorld2Music, renderPrismMusic, renderThunderShiftMusic]

  it('renders only the startup sounds at load', () => {
    vi.useFakeTimers()
    const audio = engine(null)
    vi.runAllTimers()
    expect(audio.ready).toBe(true)
    for (const render of extraRenders()) expect(render).not.toHaveBeenCalled()
  })

  it('renders a track asked for during startup after the music bank, once, in a timeout', () => {
    vi.useFakeTimers()
    const audio = engine(null)
    audio.requestTrack('world-2')
    audio.requestTrack('world-2')
    expect(renderWorld2Music).not.toHaveBeenCalled()
    vi.runAllTimers()
    expect(renderWorld2Music).toHaveBeenCalledTimes(1)
    expect(vi.mocked(renderMusicBank).mock.invocationCallOrder[0]).toBeLessThan(
      vi.mocked(renderWorld2Music).mock.invocationCallOrder[0],
    )
    expect(renderPrismMusic).not.toHaveBeenCalled()

    audio.requestTrack('world-3')
    expect(renderPrismMusic).not.toHaveBeenCalled()
    vi.runAllTimers()
    expect(renderPrismMusic).toHaveBeenCalledTimes(1)
    expect(renderThunderShiftMusic).not.toHaveBeenCalled()
  })

  it('takes over when the worker cannot be built', () => {
    vi.useFakeTimers()
    const audio = new AudioEngine({
      volumes: { music: 1, effects: 1 },
      muted: false,
      log: false,
      worker: () => {
        throw new Error('no worker')
      },
      now: () => 0,
    })
    vi.runAllTimers()
    expect(audio.ready).toBe(true)
    for (const render of extraRenders()) expect(render).not.toHaveBeenCalled()
  })
})

describe('the render worker', () => {
  it('renders nothing extra at startup, and a track only when asked', async () => {
    const posted: string[] = []
    const scope = {
      postMessage: (m: BankMessage) => posted.push(m.kind === 'music-track' ? m.track : m.kind),
      onmessage: null as ((event: { data: RenderRequest }) => void) | null,
    }
    vi.stubGlobal('self', scope)
    await import('./render.worker.ts')
    scope.onmessage!({ data: { kind: 'startup' } })
    expect(posted).toEqual(['effects', 'music'])
    for (const render of [renderWorld2Music, renderPrismMusic, renderThunderShiftMusic]) expect(render).not.toHaveBeenCalled()
    scope.onmessage!({ data: { kind: 'render-track', track: 'world-3' } })
    expect(posted).toEqual(['effects', 'music', 'world-3'])
  })
})

describe('stopping events', () => {
  const oxBank = (): BankMessage =>
    ({
      kind: 'effects',
      bank: {
        sampleRate: 32000,
        effects: { jump: new Float32Array([1]), 'ox-yawn': new Float32Array([8]), 'ox-snore': new Float32Array([9]), 'ox-haul': new Float32Array([10]) },
      },
    }) as unknown as BankMessage

  it('cuts the named events that still sound, and leaves the others playing', () => {
    const worker = new FakeWorker()
    const audio = engine(worker)
    audio.unlock()
    startup(worker)
    worker.reply(oxBank())
    audio.play('jump')
    audio.play('ox-yawn')
    const [jumpSrc, yawnSrc] = FakeContext.last.sources
    audio.stopEvents(OX_EVENTS)
    expect(yawnSrc.stopped).toBe(true)
    expect(jumpSrc.stopped).toBe(false)
    // The destination cue starts cleanly after the cut.
    audio.play('ox-snore')
    expect(FakeContext.last.sources).toHaveLength(3)
    expect(FakeContext.last.sources[2].stopped).toBe(false)
  })

  it('drops the named events still queued before the unlock, and plays the rest when it opens', () => {
    const worker = new FakeWorker()
    const audio = engine(worker)
    audio.prepare()
    startup(worker)
    worker.reply(oxBank())
    audio.play('ox-haul')
    audio.play('jump')
    audio.stopEvents(OX_EVENTS)
    audio.unlock()
    expect(audio.log?.filter((e) => e.played).map((e) => e.event)).toEqual(['jump'])
    expect(audio.log?.filter((e) => !e.played).map((e) => e.event)).toEqual(['ox-haul'])
  })

  it('drops a secret-switch chime queued before the unlock when the next run starts over', () => {
    const worker = new FakeWorker()
    const audio = engine(worker)
    audio.prepare()
    startup(worker)
    const secretBank = (): BankMessage =>
      ({
        kind: 'effects',
        bank: { sampleRate: 32000, effects: { jump: new Float32Array([1]), 'secret-found': new Float32Array([12]) } },
      }) as unknown as BankMessage
    worker.reply(secretBank())
    audio.play('secret-found')
    audio.play('jump')
    audio.stopEvents(['coin', 'secret-found'])
    audio.unlock()
    expect(audio.log?.filter((e) => e.played).map((e) => e.event)).toEqual(['jump'])
    expect(audio.log?.filter((e) => !e.played).map((e) => e.event)).toEqual(['secret-found'])
  })

  it('drops a coin chime queued before the unlock when the next run starts over', () => {
    const worker = new FakeWorker()
    const audio = engine(worker)
    audio.prepare()
    startup(worker)
    const coinBank = (): BankMessage =>
      ({
        kind: 'effects',
        bank: { sampleRate: 32000, effects: { jump: new Float32Array([1]), coin: new Float32Array([11]) } },
      }) as unknown as BankMessage
    worker.reply(coinBank())
    audio.play('coin')
    audio.play('jump')
    audio.stopEvents(['coin'])
    audio.unlock()
    expect(audio.log?.filter((e) => e.played).map((e) => e.event)).toEqual(['jump'])
    expect(audio.log?.filter((e) => !e.played).map((e) => e.event)).toEqual(['coin'])
  })
})

describe('muted', () => {
  it('stays silent: everything, the ox’s sounds too, goes through one master gain, and that is 0', () => {
    for (const muted of [true, false]) {
      const gains = vi.spyOn(FakeContext.prototype, 'createGain')
      const worker = new FakeWorker()
      const audio = new AudioEngine({ volumes: { music: 1, effects: 1 }, muted, log: true, worker: () => worker as unknown as Worker, now: () => 0 })
      startup(worker)
      audio.unlock()
      audio.play('ox-haul')
      // The first gain the engine makes is the master, in front of the way out.
      expect(gains.mock.results[0].value.gain.value).toBe(muted ? 0 : 1)
      gains.mockRestore()
    }
  })
})
