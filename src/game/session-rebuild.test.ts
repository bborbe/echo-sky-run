/**
 * The rebuild command: a recorded session over two levels with a death, a warp and an assist change
 * rebuilds with zero mismatches and draws its maps; a deliberately altered input byte or key-frame
 * checksum fails loudly naming the frame; the CLI exits non-zero on a mismatch and names the commit
 * to check out when the file's build commit differs from the checkout.
 */

import { execFileSync, execSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { createSim, stepSim, type SimInput } from './sim.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { decodeInputs, encodeInputs } from '../levels/replay-format.ts'
import { rowsFor } from '../levels/resolve.ts'
import { simRulesFor } from '../levels/sim-rules.ts'
import { defaultSettings } from '../settings/settings.ts'
import {
  assistsOf,
  createSessionLog,
  parseSessionLog,
  keyFrameOf,
  sessionSettings,
  stateChecksum,
  type SessionLogFile,
  type SessionRecorder,
  type SessionSettings,
} from './session-log.ts'
import { rebuildSessionText, type RebuildLevel } from './session-rebuild.ts'

const REPO_ROOT = fileURLToPath(new URL('../../', import.meta.url))
const CLI = join(REPO_ROOT, 'src/toolkit/session-rebuild-cli.ts')

const IDLE: SimInput = {
  left: false,
  right: false,
  jump: false,
  jumpPressed: false,
  sprint: false,
  echoPressed: false,
}

const loadLevel = (level: string): RebuildLevel | null => {
  const rows = rowsFor(level)
  // `simRulesFor` builds a fresh boss on every call, as every replayed run needs its own fight.
  return rows === undefined ? null : { rows, rules: () => simRulesFor(level) }
}

function recordRun(
  recorder: SessionRecorder,
  clock: { t: number },
  level: string,
  kind: 'start' | 'restart' | 'level',
  settings: SessionSettings,
  inputs: readonly SimInput[],
  onStep?: (sim: ReturnType<typeof createSim>, index: number) => void,
): void {
  recorder.beginRun({ level, layoutRev: 1, kind, settings, device: 'keyboard' })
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
      recorder.event({ kind: 'death', cause: sim.lastDeath ?? 'hazard', frame: sim.frames, x: sim.player.x, y: sim.player.y })
    }
    onStep?.(sim, i)
  }
  recorder.endRun(sim)
}

/** A real recorded session: test-fair-warp with a pit death and an assist change, test-warp with a warp. */
function recordSession(commit: string): string {
  const clock = { t: 0 }
  const base = sessionSettings(defaultSettings())
  const recorder = createSessionLog(true, {
    commit,
    version: '0.65.0',
    window: { w: 960, h: 540 },
    device: 'keyboard',
    settings: base,
    now: () => clock.t,
  })
  if (recorder === null) throw new Error('recorder must exist when enabled')

  const deathInputs: SimInput[] = []
  for (let i = 0; i < 20; i++) deathInputs.push({ ...IDLE, left: true })
  for (let i = 0; i < 260; i++) deathInputs.push({ ...IDLE, right: true })
  recordRun(recorder, clock, 'test-fair-warp', 'start', base, deathInputs, (sim, index) => {
    if (index === 10) {
      recorder.setSettings({ ...base, longEcho: true }, { frame: sim.frames, x: sim.player.x, y: sim.player.y })
    }
    if (index === 20) {
      recorder.event({ kind: 'note', frame: sim.frames, x: sim.player.x, y: sim.player.y, text: 'fell from here', section: 0 })
    }
  })

  const warpInputs: SimInput[] = []
  warpInputs.push({ ...IDLE, echoPressed: true })
  for (let i = 0; i < 5; i++) warpInputs.push({ ...IDLE, right: true, jump: i > 0, jumpPressed: i === 0 })
  warpInputs.push({ ...IDLE, right: true, echoPressed: true })
  for (let i = 0; i < 6; i++) warpInputs.push({ ...IDLE, right: true })
  for (let i = 0; i < 2; i++) warpInputs.push({ ...IDLE })
  for (let held = 1; held <= 24; held++) warpInputs.push({ ...IDLE, echoHeldF: held })
  recordRun(recorder, clock, 'test-warp', 'level', base, warpInputs, (sim, index) => {
    if (index === 6) {
      const echo = sim.field.echoes[sim.field.echoes.length - 1]!
      recorder.event({ kind: 'echo', frame: sim.frames, x: echo.x, y: echo.y })
    }
  })

  return recorder.serialise()
}

function currentHead(): string {
  return execSync('git rev-parse HEAD', { cwd: REPO_ROOT, encoding: 'utf8' }).trim()
}

function runCli(file: string, outDir: string): { status: number; stdout: string; stderr: string } {
  try {
    const stdout = execFileSync(process.execPath, ['--experimental-strip-types', CLI, file, '--out', outDir], {
      cwd: REPO_ROOT,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    return { status: 0, stdout, stderr: '' }
  } catch (error) {
    const err = error as { status?: number; stdout?: string; stderr?: string }
    return { status: err.status ?? -1, stdout: err.stdout ?? '', stderr: err.stderr ?? '' }
  }
}

describe('rebuildSession', () => {
  it('rebuilds a recorded session with a death, a warp and an assist change with zero mismatches', () => {
    const text = recordSession('abc1234')
    const { file, result, maps } = rebuildSessionText(text, loadLevel)

    expect(result.mismatches).toEqual([])
    expect(result.runs).toHaveLength(2)
    expect(result.runs.every((run) => run.mismatches.length === 0)).toBe(true)
    expect(result.runs.every((run) => run.replayedFrames > 0)).toBe(true)
    expect(result.runs.reduce((sum, run) => sum + run.keyframesChecked, 0)).toBeGreaterThan(2)

    // The rebuild really walked the level: the path moves, and the death, Echo and note are carried.
    const deathRun = result.runs[0]!
    expect(deathRun.level).toBe('test-fair-warp')
    expect(deathRun.deaths).toHaveLength(1)
    expect(deathRun.deaths[0]!.cause).toBe('pit')
    expect(deathRun.notes[0]!.text).toBe('fell from here')
    const firstX = deathRun.path[0]!.x
    expect(deathRun.path.some((point) => Math.abs(point.x - firstX) > 10)).toBe(true)
    const warpRun = result.runs[1]!
    expect(warpRun.level).toBe('test-warp')
    expect(file.marks.some((mark) => mark.kind === 'warp')).toBe(true)
    expect(file.marks.some((mark) => mark.kind === 'settings' && mark.settings?.longEcho === true)).toBe(true)

    // The timeline names the death, the note and the warp.
    const timeline = result.timeline.join('\n')
    expect(timeline).toContain('death (pit)')
    expect(timeline).toContain('NOTE [section 0]: fell from here')
    expect(timeline).toContain('warp')

    // One map per level, drawing the path, the death, the Echo and the note.
    expect([...maps.keys()].sort()).toEqual(['test-fair-warp', 'test-warp'])
    const deathMap = maps.get('test-fair-warp')!
    expect(deathMap).toContain('<polyline')
    expect(deathMap).toContain('data-death-frame=')
    expect(deathMap).toContain('fell from here')
    expect(maps.get('test-warp')!).toContain('data-echo-frame=')
    expect(maps.get('test-warp')!).toContain('data-warp-frame=')
  })

  it('fails loudly, naming the frame, when an input byte is altered', () => {
    const file = parseSessionLog(recordSession('abc1234'))
    const run = file.runs[0]!
    const inputs = decodeInputs(run.inputs)
    inputs[5] = { ...inputs[5]!, right: true, left: false }
    const altered: SessionLogFile = {
      ...file,
      runs: [{ ...run, inputs: encodeInputs(inputs, true) }, ...file.runs.slice(1)],
    }
    const { result } = rebuildSessionText(JSON.stringify(altered), loadLevel)
    expect(result.mismatches.length).toBeGreaterThan(0)
    expect(result.mismatches[0]!.frame).toBe(60)
    expect(result.mismatches[0]!.detail).toContain('expected')
    expect(result.timeline.join('\n')).toContain('KEY FRAME MISMATCH at frame 60')
  })

  it('fails loudly, naming the frame, when a key-frame checksum is altered', () => {
    const file = parseSessionLog(recordSession('abc1234'))
    const run = file.runs[1]!
    const keyframe = run.keyframes[0]!
    const flipped = `${keyframe.sum.slice(0, -1)}${keyframe.sum.endsWith('0') ? '1' : '0'}`
    const altered: SessionLogFile = {
      ...file,
      runs: [file.runs[0]!, { ...run, keyframes: [{ ...keyframe, sum: flipped }, ...run.keyframes.slice(1)] }],
    }
    const { result } = rebuildSessionText(JSON.stringify(altered), loadLevel)
    expect(result.mismatches).toHaveLength(1)
    expect(result.mismatches[0]!.frame).toBe(keyframe.frame)
  })
})

describe('files recorded on the first builds (format v1)', () => {
  const fixture = (name: string): string => readFileSync(join(REPO_ROOT, 'src/game/fixtures', name), 'utf8')

  it('rebuilds the four boss sessions with a skipped entrance exactly, deriving the skip from the run', () => {
    for (const name of ['1-B', '2-B', '3-B', '4-B']) {
      const { file, result } = rebuildSessionText(fixture(`session-boss-skip-${name}.json`), loadLevel)
      expect(file.version, name).toBe(1)
      expect(result.mismatches, `${name}: ${JSON.stringify(result.mismatches.slice(0, 2))}`).toEqual([])
      expect(result.runs.every((run) => run.mismatches.length === 0), name).toBe(true)
      expect(result.runs.reduce((sum, run) => sum + run.keyframesChecked, 0), name).toBeGreaterThan(0)
      // The skip's input number was derived from the run, and the output says so.
      const timeline = result.timeline.join('\n')
      expect(timeline, name).toContain('derived: entrance-skip at frame 0 had no input number')
    }
  })

  it('keeps the two-level session recorded on 52b20ff0 readable too', () => {
    const { file, result } = rebuildSessionText(fixture('session-two-levels-v1.json'), loadLevel)
    expect(file.version).toBe(1)
    expect(result.mismatches).toEqual([])
    expect(result.runs.map((run) => run.level)).toEqual(['1-1', '1-2'])
    expect(result.timeline.join('\n')).toContain('NOTE [section 0]: 1-1: the Echo spot beside the well felt right')
  })

  it('the CLI rebuilds an old file with --allow-commit-mismatch and says what it derived', () => {
    const dir = mkdtempSync(join(tmpdir(), 'esr-session-old-'))
    try {
      const path = join(dir, '1-B.json')
      writeFileSync(path, fixture('session-boss-skip-1-B.json'))
      const run = execFileSync(
        process.execPath,
        ['--experimental-strip-types', CLI, path, '--out', dir, '--allow-commit-mismatch'],
        { cwd: REPO_ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 16 * 1024 * 1024 },
      )
      expect(run).toContain('rebuild OK')
      expect(run).toContain('derived: entrance-skip at frame 0 had no input number')
      expect(readFileSync(join(dir, '1-B-1-B.svg'), 'utf8')).toContain('<svg')
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})

describe('session-rebuild-cli', () => {
  it('rebuilds a file, prints the timeline, writes the maps and exits non-zero on a mismatch', () => {
    const dir = mkdtempSync(join(tmpdir(), 'esr-session-'))
    try {
      const head = currentHead()
      const cleanPath = join(dir, 'session.json')
      writeFileSync(cleanPath, recordSession(head))
      const clean = runCli(cleanPath, dir)
      expect(clean.status, clean.stderr).toBe(0)
      expect(clean.stdout).toContain('rebuild OK')
      expect(clean.stdout).toContain('death (pit)')
      expect(clean.stdout).toContain('NOTE [section 0]: fell from here')
      expect(readFileSync(join(dir, 'session-test-fair-warp.svg'), 'utf8')).toContain('<polyline')

      // A deliberately altered key-frame checksum: exit non-zero, naming the frame.
      const file = parseSessionLog(readFileSync(cleanPath, 'utf8'))
      const run = file.runs[0]!
      const keyframe = run.keyframes[0]!
      const flipped = `${keyframe.sum.slice(0, -1)}${keyframe.sum.endsWith('0') ? '1' : '0'}`
      const altered = {
        ...file,
        runs: [{ ...run, keyframes: [{ ...keyframe, sum: flipped }, ...run.keyframes.slice(1)] }, ...file.runs.slice(1)],
      }
      const alteredPath = join(dir, 'altered.json')
      writeFileSync(alteredPath, JSON.stringify(altered))
      const bad = runCli(alteredPath, dir)
      expect(bad.status).toBe(4)
      expect(bad.stderr).toContain(`KEY FRAME MISMATCH at frame ${keyframe.frame}`)

      // A file recorded on another build: exit non-zero and name the commit to check out; with
      // --allow-commit-mismatch it rebuilds anyway with a loud warning.
      const foreignPath = join(dir, 'foreign.json')
      writeFileSync(foreignPath, JSON.stringify({ ...file, meta: { ...file.meta, commit: 'deadbeef' } }))
      const foreign = runCli(foreignPath, dir)
      expect(foreign.status).toBe(3)
      expect(foreign.stderr).toContain('git checkout deadbeef')
      expect(foreign.stderr).toContain(head)
      const forced = execFileSync(
        process.execPath,
        ['--experimental-strip-types', CLI, foreignPath, '--out', dir, '--allow-commit-mismatch'],
        { cwd: REPO_ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 16 * 1024 * 1024 },
      )
      expect(forced).toContain('rebuild OK')
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})

describe('boss entrances', () => {
  const IDLE_INPUT: SimInput = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false }

  function bossRecorder(): SessionRecorder {
    const clock = { t: 0 }
    const recorder = createSessionLog(true, {
      commit: 'abc1234',
      version: '0.65.0',
      window: { w: 960, h: 540 },
      device: 'keyboard',
      settings: sessionSettings(defaultSettings()),
      now: () => clock.t,
    })
    if (recorder === null) throw new Error('recorder must exist when enabled')
    return recorder
  }

  it('rebuilds a run that ends while the boss entrance still plays (inputs, no fight step)', () => {
    const recorder = bossRecorder()
    const base = sessionSettings(defaultSettings())
    recorder.beginRun({ level: '1-B', layoutRev: 2, kind: 'start', settings: base, device: 'keyboard' })
    const sim = createSim(parseLevel(rowsFor('1-B') ?? []), assistsOf(base), simRulesFor('1-B'))
    for (let i = 0; i < 5; i++) {
      recorder.input({ ...IDLE_INPUT })
      sim.boss?.entranceStep?.(false)
    }
    recorder.endRun(sim)
    const { result } = rebuildSessionText(recorder.serialise(), loadLevel)
    expect(result.mismatches).toEqual([])
    expect(result.runs[0]!.replayedFrames).toBe(0)
    expect(result.runs[0]!.keyframesChecked).toBe(1)
  })

  it('a save during the entrance leaves nothing behind: save, play on, save again — both rebuild', () => {
    const recorder = bossRecorder()
    const base = sessionSettings(defaultSettings())
    recorder.beginRun({ level: '1-B', layoutRev: 2, kind: 'start', settings: base, device: 'keyboard' })
    const sim = createSim(parseLevel(rowsFor('1-B') ?? []), assistsOf(base), simRulesFor('1-B'))
    for (let i = 0; i < 4; i++) {
      recorder.input({ ...IDLE_INPUT })
      sim.boss?.entranceStep?.(false)
    }
    const first = recorder.serialise(sim)
    recorder.mark('entrance-skip', { frame: sim.frames, x: sim.player.x, y: sim.player.y })
    sim.boss?.entranceStep?.(true)
    for (let i = 0; i < 90; i++) {
      const input: SimInput = { ...IDLE_INPUT, right: i % 3 === 0, jump: i % 20 === 0, jumpPressed: i % 20 === 0 }
      recorder.input(input)
      stepSim(sim, input)
      recorder.frame(sim)
    }
    const second = recorder.serialise(sim)

    const firstRebuilt = rebuildSessionText(first, loadLevel)
    expect(firstRebuilt.result.mismatches).toEqual([])
    expect(firstRebuilt.result.runs[0]!.keyframesChecked).toBe(1)
    const secondRebuilt = rebuildSessionText(second, loadLevel)
    expect(secondRebuilt.result.mismatches).toEqual([])
    expect(secondRebuilt.result.runs[0]!.keyframesChecked).toBeGreaterThan(0)
    // The first save's frame-0 key frame stayed in the first file only.
    expect(secondRebuilt.file.runs[0]!.keyframes.some((k) => k.frame === 0)).toBe(false)
  })

  it('reads a first-build file whose mid-entrance save left a frame-0 key frame in the live recorder', () => {
    const recorder = bossRecorder()
    const base = sessionSettings(defaultSettings())
    recorder.beginRun({ level: '1-B', layoutRev: 2, kind: 'start', settings: base, device: 'keyboard' })
    const sim = createSim(parseLevel(rowsFor('1-B') ?? []), assistsOf(base), simRulesFor('1-B'))
    for (let i = 0; i < 3; i++) {
      recorder.input({ ...IDLE_INPUT })
      sim.boss?.entranceStep?.(false)
    }
    // What the first builds' SAVE LOG wrote into the live recorder during the entrance (frame 0,
    // entrance tick 3): a later save of the same run carried it beside the fight's key frames.
    const staleZero = keyFrameOf(sim, 2)
    recorder.mark('entrance-skip', { frame: sim.frames, x: sim.player.x, y: sim.player.y })
    sim.boss?.entranceStep?.(true)
    for (let i = 0; i < 90; i++) {
      const input: SimInput = { ...IDLE_INPUT, right: i % 3 === 0, jump: i % 20 === 0, jumpPressed: i % 20 === 0 }
      recorder.input(input)
      stepSim(sim, input)
      recorder.frame(sim)
    }
    recorder.endRun(sim)
    const file = parseSessionLog(recorder.serialise())
    const legacy = {
      ...file,
      runs: file.runs.map((r) => ({ ...r, keyframes: [staleZero, ...r.keyframes] })),
    }
    const { result } = rebuildSessionText(JSON.stringify(legacy), loadLevel)
    expect(result.mismatches).toEqual([])
    expect(result.runs[0]!.keyframesChecked).toBe(file.runs[0]!.keyframes.length + 1)
  })

  it('applies a skip recorded behind the last input before the final key frame', () => {
    const recorder = bossRecorder()
    const base = sessionSettings(defaultSettings())
    recorder.beginRun({ level: '1-B', layoutRev: 2, kind: 'start', settings: base, device: 'keyboard' })
    const sim = createSim(parseLevel(rowsFor('1-B') ?? []), assistsOf(base), simRulesFor('1-B'))
    for (let i = 0; i < 4; i++) {
      recorder.input({ ...IDLE_INPUT })
      sim.boss?.entranceStep?.(false)
    }
    // The skip came after the last recorded input (no advance call followed it), then the run ended.
    recorder.mark('entrance-skip', { frame: sim.frames, x: sim.player.x, y: sim.player.y })
    sim.boss?.entranceStep?.(true)
    recorder.endRun(sim)
    const { result } = rebuildSessionText(recorder.serialise(), loadLevel)
    expect(result.mismatches).toEqual([])
    expect(result.runs[0]!.keyframesChecked).toBe(1)
  })

  it('rebuilds a skipped entrance at the recorded input number, and derives it for an old-format mark', () => {
    const build = (oldFormat: boolean): string => {
      const recorder = bossRecorder()
      const base = sessionSettings(defaultSettings())
      recorder.beginRun({ level: '1-B', layoutRev: 2, kind: 'start', settings: base, device: 'keyboard' })
      const sim = createSim(parseLevel(rowsFor('1-B') ?? []), assistsOf(base), simRulesFor('1-B'))
      // Three entrance ticks, then the key skips the entrance, then the fight steps.
      for (let i = 0; i < 3; i++) {
        recorder.input({ ...IDLE_INPUT })
        sim.boss?.entranceStep?.(false)
      }
      recorder.mark('entrance-skip', { frame: sim.frames, x: sim.player.x, y: sim.player.y })
      sim.boss?.entranceStep?.(true)
      const oldSums = new Map<number, string>()
      for (let i = 0; i < 90; i++) {
        const input: SimInput = { ...IDLE_INPUT, right: i % 3 === 0, jump: i % 20 === 0, jumpPressed: i % 20 === 0 }
        recorder.input(input)
        stepSim(sim, input)
        oldSums.set(sim.frames, stateChecksum(sim, 1))
        recorder.frame(sim)
      }
      recorder.endRun(sim)
      if (!oldFormat) return recorder.serialise()
      // An old-format file: version 1, no input numbers on the marks, the version-1 checksums.
      const file = parseSessionLog(recorder.serialise())
      return JSON.stringify({
        ...file,
        version: 1,
        runs: file.runs.map((r) => ({
          ...r,
          keyframes: r.keyframes.map((k) => ({ ...k, sum: oldSums.get(k.frame) ?? k.sum })),
        })),
        marks: file.marks.map((m) => {
          const { input: _input, ...rest } = m
          return rest
        }),
      })
    }

    const fresh = rebuildSessionText(build(false), loadLevel)
    expect(fresh.file.marks.find((m) => m.kind === 'entrance-skip')?.input).toBe(3)
    expect(fresh.result.mismatches).toEqual([])
    expect(fresh.result.timeline.join('\n')).not.toContain('derived:')

    // An old-format mark carries no input number: the rebuild derives it (93 inputs − 90 fight steps = 3).
    const old = rebuildSessionText(build(true), loadLevel)
    expect(old.file.version).toBe(1)
    expect(old.result.mismatches).toEqual([])
    expect(old.result.runs[0]!.keyframesChecked).toBeGreaterThan(0)
    expect(old.result.timeline.join('\n')).toContain('derived: entrance-skip at frame 0 had no input number (old log): derived input 3 from 93 inputs minus the last key frame\'s frame 90')
  })
})

describe('a capped run', () => {
  it('rebuilds exactly what the file holds (the recorder stopped at the shared cap)', () => {
    const clock = { t: 0 }
    const base = sessionSettings(defaultSettings())
    const recorder = createSessionLog(true, {
      commit: 'abc1234',
      version: '0.65.0',
      window: { w: 960, h: 540 },
      device: 'keyboard',
      settings: base,
      now: () => clock.t,
      maxRunFrames: 65,
    })
    if (recorder === null) throw new Error('recorder must exist when enabled')
    recorder.beginRun({ level: 'test-fair-warp', layoutRev: 1, kind: 'start', settings: base, device: 'keyboard' })
    const sim = createSim(parseLevel(rowsFor('test-fair-warp') ?? []), assistsOf(base), simRulesFor('test-fair-warp'))
    for (let i = 0; i < 70; i++) {
      const input: SimInput = { ...IDLE, right: i % 2 === 0 }
      recorder.input(input)
      stepSim(sim, input)
      recorder.frame(sim)
      clock.t += 16.67
    }
    recorder.endRun(sim)
    const text = recorder.serialise()
    const { file, result } = rebuildSessionText(text, loadLevel)
    expect(file.runs[0]!.frames).toBe(65)
    expect(result.mismatches).toEqual([])
    expect(result.runs[0]!.replayedFrames).toBe(65)
    expect(result.runs[0]!.keyframesChecked).toBe(1)
  })
})
