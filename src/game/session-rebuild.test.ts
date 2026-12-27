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
  sessionSettings,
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
  return rows === undefined ? null : { rows, rules: simRulesFor(level) }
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

      // A file recorded on another build: exit non-zero and name the commit to check out.
      const foreignPath = join(dir, 'foreign.json')
      writeFileSync(foreignPath, JSON.stringify({ ...file, meta: { ...file.meta, commit: 'deadbeef' } }))
      const foreign = runCli(foreignPath, dir)
      expect(foreign.status).toBe(3)
      expect(foreign.stderr).toContain('git checkout deadbeef')
      expect(foreign.stderr).toContain(head)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})
