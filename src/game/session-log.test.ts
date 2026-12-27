/**
 * The whole-session log: the default-off contract, the file shape, and one entry of every named
 * kind — built from a real recorded session over two levels with a death, a warp and an assist
 * change, driven through the real fixed step.
 *
 * The session drives `stepSim` the same way the shell's `advance` does and feeds the recorder at the
 * same points: one input per advance call, a key frame after each step, a mark for the warp, an
 * event with the frame and the spot the player saw. The assertions are discriminating: a log that
 * dropped a kind, stamped a frame as a string, or held no position would fail.
 */

import { describe, expect, it } from 'vitest'
import { createSim, stepSim, type SimInput } from './sim.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { rowsFor } from '../levels/resolve.ts'
import { simRulesFor } from '../levels/sim-rules.ts'
import { defaultSettings } from '../settings/settings.ts'
import { decodeInputs, MAX_REPLAY_FRAMES } from '../levels/replay-format.ts'
import {
  assistsOf,
  createSessionLog,
  isSlowFrame,
  KEYFRAME_EVERY,
  parseSessionLog,
  sessionSettings,
  SESSION_LOG_FORMAT,
  SESSION_LOG_VERSION,
  SESSION_MAX_RUN_FRAMES,
  SLOW_FRAME_MS,
  type SessionLogFile,
  type SessionRecorder,
  type SessionSettings,
} from './session-log.ts'

const IDLE: SimInput = {
  left: false,
  right: false,
  jump: false,
  jumpPressed: false,
  sprint: false,
  echoPressed: false,
}

function withAssist(settings: SessionSettings, change: Partial<SessionSettings>): SessionSettings {
  return { ...settings, ...change }
}

function options(clock: { t: number }) {
  return {
    commit: 'abc1234',
    version: '0.65.0',
    window: { w: 960, h: 540 },
    device: 'keyboard' as const,
    settings: sessionSettings(defaultSettings()),
    now: () => clock.t,
  }
}

/** One recorded run: a fresh sim stepped through `inputs`, fed to the recorder the way `advance` does. */
function recordRun(
  recorder: SessionRecorder,
  clock: { t: number },
  level: string,
  layoutRev: number,
  kind: 'start' | 'restart' | 'level',
  settings: SessionSettings,
  inputs: readonly SimInput[],
  onStep?: (sim: ReturnType<typeof createSim>, index: number) => void,
): ReturnType<typeof createSim> {
  recorder.beginRun({ level, layoutRev, kind, settings, device: 'keyboard' })
  const sim = createSim(parseLevel(rowsFor(level) ?? []), assistsOf(settings), simRulesFor(level))
  for (let i = 0; i < inputs.length; i++) {
    const input = inputs[i]!
    recorder.input(input)
    const warpFiredBefore = sim.warpFired
    const deathsBefore = sim.deaths
    stepSim(sim, input)
    recorder.frame(sim)
    clock.t += 16.67
    if (sim.warpFired && !warpFiredBefore && !sim.warpRefused) {
      recorder.mark('warp', { frame: sim.frames, x: sim.player.x, y: sim.player.y })
    }
    if (sim.deaths > deathsBefore) {
      recorder.event({
        kind: 'death',
        cause: sim.lastDeath ?? 'hazard',
        frame: sim.frames,
        x: sim.player.x,
        y: sim.player.y,
      })
    }
    onStep?.(sim, i)
  }
  recorder.endRun(sim)
  return sim
}

describe('createSessionLog', () => {
  it('allocates nothing when tracking is off', () => {
    const clock = { t: 0 }
    expect(createSessionLog(false, options(clock))).toBeNull()
  })

  it('records one entry of every named kind over two levels with a death, a warp and an assist change', () => {
    const clock = { t: 0 }
    const base = sessionSettings(defaultSettings())
    const recorder = createSessionLog(true, options(clock))
    expect(recorder).not.toBeNull()
    if (recorder === null) return

    // Run 0: test-fair-warp — the spawn drops off the ledge onto the lower floor; walking right off
    // its end falls out of the map: a real pit death through the real fixed step.
    const deathInputs: SimInput[] = []
    for (let i = 0; i < 20; i++) deathInputs.push({ ...IDLE, left: true })
    for (let i = 0; i < 260; i++) deathInputs.push({ ...IDLE, right: true })
    recordRun(recorder, clock, 'test-fair-warp', 1, 'start', base, deathInputs, (sim, index) => {
      if (index === 10) {
        // An assist change made while the run is live, at the current frame and position.
        recorder.setSettings(withAssist(base, { longEcho: true }), { frame: sim.frames, x: sim.player.x, y: sim.player.y })
      }
      if (index === 12) {
        recorder.mark('pause', { frame: sim.frames, x: sim.player.x, y: sim.player.y })
        recorder.event({ kind: 'menu', screen: 'pause', frame: sim.frames, x: sim.player.x, y: sim.player.y })
        recorder.event({ kind: 'help', frame: sim.frames, x: sim.player.x, y: sim.player.y })
      }
      if (index === 14) {
        recorder.mark('resume', { frame: sim.frames, x: sim.player.x, y: sim.player.y })
      }
      if (index === 16) {
        recorder.mark('hidden', { frame: sim.frames, x: sim.player.x, y: sim.player.y })
        recorder.mark('visible', { frame: sim.frames, x: sim.player.x, y: sim.player.y }, { gapMs: 1500 })
        recorder.slowFrame(41.7, { frame: sim.frames, x: sim.player.x, y: sim.player.y })
      }
      if (index === 30) {
        recorder.event({ kind: 'note', frame: sim.frames, x: sim.player.x, y: sim.player.y, text: 'stuck here c e h', section: 0 })
      }
    })

    // Run 1: test-fair-warp again as a restart, short — its run kind is `restart`.
    recordRun(recorder, clock, 'test-fair-warp', 1, 'restart', base, Array.from({ length: 30 }, () => ({ ...IDLE })))

    // Run 2: test-warp — a grounded C refused with its reason, a mid-air Echo placed, then the hold
    // past the warp threshold: a real warp through the real fixed step.
    const warpInputs: SimInput[] = []
    warpInputs.push({ ...IDLE, echoPressed: true }) // grounded press: refused (`ground`)
    for (let i = 0; i < 5; i++) warpInputs.push({ ...IDLE, right: true, jump: i > 0, jumpPressed: i === 0 })
    warpInputs.push({ ...IDLE, right: true, echoPressed: true }) // mid-air: the Echo is placed
    for (let i = 0; i < 6; i++) warpInputs.push({ ...IDLE, right: true })
    for (let i = 0; i < 2; i++) warpInputs.push({ ...IDLE }) // release: the hold starts fresh
    for (let held = 1; held <= 24; held++) warpInputs.push({ ...IDLE, echoHeldF: held })
    recordRun(recorder, clock, 'test-warp', 1, 'level', base, warpInputs, (sim, index) => {
      // Echo placed: the newest Echo at full life (the same read `main.ts` makes).
      if (sim.field.echoes.some((e) => e.life === 239) && index === 6) {
        const echo = sim.field.echoes[sim.field.echoes.length - 1]!
        recorder.event({ kind: 'echo', frame: sim.frames, x: echo.x, y: echo.y })
      }
      if (index === 0) {
        recorder.event({ kind: 'refused', reason: 'ground', frame: sim.frames, x: sim.player.x, y: sim.player.y })
      }
      // The remaining readable kinds, recorded at the live sim's own frame and position (the format
      // test holds one entry of each; the shell produces them from its own step reads).
      if (index === 8) {
        const at = { frame: sim.frames, x: sim.player.x, y: sim.player.y }
        recorder.event({ kind: 'hit', ...at })
        recorder.event({ kind: 'grow', ...at })
        recorder.event({ kind: 'coin', ...at })
        recorder.event({ kind: 'flag', ...at })
        recorder.event({ kind: 'switch', ...at })
        recorder.event({ kind: 'clear', ...at, sections: [{ label: 'S1', seconds: 1.5 }] })
      }
    })

    const text = recorder.serialise()
    const file: SessionLogFile = parseSessionLog(text)
    expect(file.format).toBe(SESSION_LOG_FORMAT)
    expect(file.version).toBe(SESSION_LOG_VERSION)
    expect(file.meta.commit).toBe('abc1234')
    expect(file.meta.version).toBe('0.65.0')
    expect(file.meta.window).toEqual({ w: 960, h: 540 })
    expect(file.meta.device).toBe('keyboard')
    expect(file.meta.settings).toEqual(base)

    // Two levels, three runs, with the level change and the restart marked.
    expect(new Set(file.runs.map((run) => run.level))).toEqual(new Set(['test-fair-warp', 'test-warp']))
    expect(file.runs.map((run) => run.kind)).toEqual(['start', 'restart', 'level'])
    expect(file.runs.map((run) => run.layoutRev)).toEqual([1, 1, 1])
    expect(file.runs.every((run) => run.frames > 0)).toBe(true)
    expect(file.runs[0]!.keyframes.length).toBeGreaterThan(0)
    expect(file.runs[0]!.keyframes[0]!.frame).toBe(KEYFRAME_EVERY)

    // The named real-time marks, each with a numeric real time, frame and position.
    const marks = new Map(file.marks.map((mark) => [mark.kind, mark]))
    for (const kind of ['start', 'restart', 'level', 'warp', 'pause', 'resume', 'settings', 'hidden', 'visible', 'slow'] as const) {
      const mark = marks.get(kind)
      expect(mark, `mark ${kind} is missing`).toBeDefined()
      expect(typeof mark!.at).toBe('number')
      expect(typeof mark!.frame).toBe('number')
      expect(typeof mark!.x).toBe('number')
      expect(typeof mark!.y).toBe('number')
    }
    expect(marks.get('settings')!.settings?.longEcho).toBe(true)
    expect(marks.get('visible')!.gapMs).toBe(1500)
    expect(marks.get('slow')!.frameMs).toBeCloseTo(41.7, 1)

    // One entry of every named readable event, each with frame and position.
    const eventKinds = [
      'echo',
      'refused',
      'hit',
      'death',
      'grow',
      'coin',
      'flag',
      'switch',
      'clear',
      'help',
      'menu',
      'note',
    ] as const
    for (const kind of eventKinds) {
      const event = file.events.find((e) => e.kind === kind)
      expect(event, `event ${kind} is missing`).toBeDefined()
      expect(typeof event!.frame).toBe('number')
      expect(typeof event!.x).toBe('number')
      expect(typeof event!.y).toBe('number')
      expect(event!.frame).toBeGreaterThan(0)
    }
    expect(file.events.find((e) => e.kind === 'death')!.cause).toBe('pit')
    expect(file.events.find((e) => e.kind === 'refused')!.reason).toBe('ground')
    expect(file.events.find((e) => e.kind === 'note')!.text).toBe('stuck here c e h')
    expect(file.events.find((e) => e.kind === 'clear')!.sections).toEqual([{ label: 'S1', seconds: 1.5 }])
  })

  it('keeps a 30-minute session of worst-case inputs under 2 MB', () => {
    const clock = { t: 0 }
    const recorder = createSessionLog(true, options(clock))
    if (recorder === null) throw new Error('recorder must exist when enabled')
    const settings = sessionSettings(defaultSettings())
    recorder.beginRun({ level: '1-1', layoutRev: 3, kind: 'start', settings, device: 'keyboard' })
    // 30 minutes at 60 Hz, inputs changing every frame (the RLE's worst case), a key frame per second
    // and an event every two seconds: the file still stays below 2 MB.
    const frames = 30 * 60 * 60
    const sim = createSim(parseLevel(rowsFor('test-fair-warp') ?? []), assistsOf(settings), simRulesFor('test-fair-warp'))
    for (let i = 0; i < frames; i++) {
      const input: SimInput = { ...IDLE, left: i % 2 === 0, right: i % 3 === 0, jump: i % 5 === 0, echoHeldF: i % 7 }
      recorder.input(input)
      if (i % KEYFRAME_EVERY === 0) {
        sim.frames = i
        recorder.frame(sim)
      }
      if (i % 120 === 0) recorder.event({ kind: 'coin', frame: i, x: sim.player.x, y: sim.player.y })
      clock.t += 16.67
    }
    const size = recorder.serialise(sim).length
    expect(size).toBeLessThan(2 * 1024 * 1024)
  })

  it('refuses a foreign file and an unknown version', () => {
    expect(() => parseSessionLog('{"format":"something-else","version":1}')).toThrow(/not a session log/)
    const clock = { t: 0 }
    const recorder = createSessionLog(true, options(clock))
    if (recorder === null) throw new Error('recorder must exist when enabled')
    const parsed = JSON.parse(recorder.serialise()) as { version: number }
    parsed.version = 99
    expect(() => parseSessionLog(JSON.stringify(parsed))).toThrow(/unsupported session log version 99/)
  })
})

describe('the input number on marks and the run cap', () => {
  it('stamps a mark with how many inputs were recorded when it was made', () => {
    const clock = { t: 0 }
    const recorder = createSessionLog(true, options(clock))
    if (recorder === null) throw new Error('recorder must exist when enabled')
    const base = sessionSettings(defaultSettings())
    recorder.beginRun({ level: 'test-fair-warp', layoutRev: 1, kind: 'start', settings: base, device: 'keyboard' })
    const sim = createSim(parseLevel(rowsFor('test-fair-warp') ?? []), assistsOf(base), simRulesFor('test-fair-warp'))
    const step = (input: SimInput): void => {
      recorder.input(input)
      stepSim(sim, input)
      recorder.frame(sim)
    }
    step({ ...IDLE })
    step({ ...IDLE })
    recorder.mark('entrance-skip', { frame: 0, x: 0, y: 0 })
    step({ ...IDLE })
    recorder.endRun(sim)
    const file = parseSessionLog(recorder.serialise())
    const mark = file.marks.find((m) => m.kind === 'entrance-skip')
    expect(mark?.input).toBe(2)
    expect(mark?.frame).toBe(0)
  })

  it('stops recording a run at the cap it shares with the rebuild and marks it capped', () => {
    const clock = { t: 0 }
    const recorder = createSessionLog(true, { ...options(clock), maxRunFrames: 65 })
    if (recorder === null) throw new Error('recorder must exist when enabled')
    const base = sessionSettings(defaultSettings())
    recorder.beginRun({ level: 'test-fair-warp', layoutRev: 1, kind: 'start', settings: base, device: 'keyboard' })
    const sim = createSim(parseLevel(rowsFor('test-fair-warp') ?? []), assistsOf(base), simRulesFor('test-fair-warp'))
    for (let i = 0; i < 70; i++) {
      const input: SimInput = { ...IDLE, right: i % 2 === 0 }
      recorder.input(input)
      stepSim(sim, input)
      recorder.frame(sim)
    }
    recorder.endRun(sim)
    const file = parseSessionLog(recorder.serialise())
    expect(file.runs[0]!.frames).toBe(65)
    expect(file.runs[0]!.keyframes.map((k) => k.frame)).toEqual([60])
    expect(file.marks.some((m) => m.kind === 'capped')).toBe(true)
  })
})

describe('the shared run limit', () => {
  it('is well above an hour and the decoder accepts it', () => {
    expect(SESSION_MAX_RUN_FRAMES).toBeGreaterThan(60 * 60 * 60)
    // The challenge-link decoder keeps its one-hour default; the rebuild passes the shared limit.
    expect(() => decodeInputs('216001x0')).toThrow(new RegExp(`longer than ${MAX_REPLAY_FRAMES} frames`))
    expect(decodeInputs('216001x0', SESSION_MAX_RUN_FRAMES).length).toBe(216001)
  })
})

describe('damaged files', () => {
  it('refuses a run with inputs but no key frames, a missing meta and a meta without a commit', () => {
    const clock = { t: 0 }
    const recorder = createSessionLog(true, options(clock))
    if (recorder === null) throw new Error('recorder must exist when enabled')
    const base = sessionSettings(defaultSettings())
    recorder.beginRun({ level: 'test-fair-warp', layoutRev: 1, kind: 'start', settings: base, device: 'keyboard' })
    const sim = createSim(parseLevel(rowsFor('test-fair-warp') ?? []), assistsOf(base), simRulesFor('test-fair-warp'))
    recorder.input({ ...IDLE, right: true })
    stepSim(sim, { ...IDLE, right: true })
    recorder.input({ ...IDLE })
    stepSim(sim, { ...IDLE })
    recorder.endRun(sim)
    const file = parseSessionLog(recorder.serialise())
    expect(() => parseSessionLog(JSON.stringify({ ...file, runs: file.runs.map((r) => ({ ...r, keyframes: [] })) }))).toThrow(
      /inputs but no key frames/,
    )
    expect(() => parseSessionLog(JSON.stringify({ ...file, meta: null }))).toThrow(/has no meta/)
    expect(() => parseSessionLog(JSON.stringify({ ...file, meta: { ...file.meta, commit: undefined } }))).toThrow(
      /no build commit or version/,
    )
    expect(() =>
      parseSessionLog(JSON.stringify({ ...file, runs: [{ ...file.runs[0]!, keyframes: [{ frame: 'x' }] }] })),
    ).toThrow(/malformed key frame/)
  })
})

describe('the slow-frame decision', () => {
  it('logs a long frame, but not the page’s first frame nor the one skipped after a hidden tab comes back', () => {
    expect(isSlowFrame(SLOW_FRAME_MS + 0.1, { firstFrame: false, skippedAfterHidden: false })).toBe(true)
    expect(isSlowFrame(SLOW_FRAME_MS, { firstFrame: false, skippedAfterHidden: false })).toBe(false)
    expect(isSlowFrame(41.7, { firstFrame: true, skippedAfterHidden: false })).toBe(false)
    // The frame after a hidden tab carries the whole hidden span: the `visible` mark has it as gapMs.
    expect(isSlowFrame(5 * 60_000, { firstFrame: false, skippedAfterHidden: true })).toBe(false)
  })
})
