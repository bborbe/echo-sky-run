/**
 * Rebuild a recorded play session exactly: replay every run's per-frame inputs from a fresh sim with
 * the level's own rows and rules, compare the replay against the log's key frames, and print a
 * readable timeline plus a per-level map drawing the path with deaths, Echoes, warps and notes.
 *
 * Pure and DOM-free. The rebuild command (`src/toolkit/session-rebuild-cli.ts`) supplies the level
 * rows and rules; this module never touches the filesystem or the network.
 *
 * Every file version stays readable: the checksum version is the file's own, and a version-1 file
 * (recorded before marks carried an input number) gets its entrance skip's input index derived from
 * the run — the inputs that were not fight steps are the entrance ticks — and the output says so.
 */

import { createSim, setTier, stepSim, type SimInput, type SimRules } from './sim.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { decodeInputs } from '../levels/replay-format.ts'
import { TILE } from '../physics/constants.ts'
import { applyRunStart } from './run-start.ts'
import {
  assistsOf,
  keyFrameOf,
  parseSessionLog,
  SESSION_MAX_RUN_FRAMES,
  type SessionEvent,
  type SessionLogFile,
  type SessionKeyFrame,
  type SessionMark,
  type SessionRun,
  type SessionSettings,
} from './session-log.ts'

/** What the rebuild needs of one level: its tile rows and a factory for its sim rules. */
export interface RebuildLevel {
  readonly rows: readonly string[]
  /**
   * The level's sim rules, built fresh for every run: a boss is state, so each replayed run gets its
   * own fight, exactly as the browser's `simRulesFor` gives every sim a fresh one.
   */
  readonly rules: () => SimRules
}

export interface KeyFrameMismatch {
  readonly run: number
  readonly level: string
  readonly frame: number
  readonly detail: string
}

export interface RebuiltPoint {
  readonly frame: number
  readonly x: number
  readonly y: number
}

export interface RebuiltRun {
  readonly run: number
  readonly level: string
  readonly layoutRev: number
  readonly kind: string
  readonly at: number
  /** Frames the log says the run holds (its input stream). */
  readonly frames: number
  /** Frames the replay actually stepped through the sim. */
  readonly replayedFrames: number
  readonly path: readonly RebuiltPoint[]
  readonly deaths: readonly { readonly frame: number; readonly x: number; readonly y: number; readonly cause: string }[]
  readonly echoes: readonly { readonly frame: number; readonly x: number; readonly y: number }[]
  readonly notes: readonly { readonly frame: number; readonly x: number; readonly y: number; readonly text: string; readonly section?: number }[]
  readonly keyframesChecked: number
  readonly mismatches: readonly KeyFrameMismatch[]
  /** What the rebuild had to derive or assume (an old file's entrance skip, for example). */
  readonly derivations: readonly string[]
  readonly reachedGoal: boolean
}

export interface RebuildResult {
  readonly runs: readonly RebuiltRun[]
  readonly mismatches: readonly KeyFrameMismatch[]
  readonly timeline: readonly string[]
}

/** A mark's input index in a version-2 log, or the frame test a version-1 log falls back to. */
function markInput(mark: SessionMark): number | undefined {
  return mark.input
}

/** Replay one run. Returns the rebuilt run; throws only when the level is unknown. */
export function rebuildRun(file: SessionLogFile, run: SessionRun, level: RebuildLevel): RebuiltRun {
  const checksumVersion = file.version
  const map = parseLevel(level.rows)
  const sim = createSim(map, assistsOf(run.settings), level.rules())
  sim.boss?.setReducedMotion?.(run.settings.reducedMotion)
  const derivations: string[] = []
  // The link's resolved start (spawn, Echo, phase, freeze, fixture), when the run came from one.
  applyRunStart(sim, map, run.start)
  const inputs: SimInput[] = decodeInputs(run.inputs, SESSION_MAX_RUN_FRAMES)
  const mismatches: KeyFrameMismatch[] = []

  if (inputs.length !== run.frames) {
    mismatches.push({
      run: run.run,
      level: run.level,
      frame: Math.min(inputs.length, run.frames),
      detail: `input stream decodes to ${inputs.length} frames, the log says ${run.frames}`,
    })
  }

  // ---- entrance skips: the input index the skip came at --------------------------------
  // A version-2 mark carries the number of inputs already recorded when the skip came (the next
  // input is the one it affects). A version-1 mark carries only the frame, which is 0 for every
  // entrance tick (the entrance does not advance `sim.frames`); derive it from the run: inputs =
  // entrance ticks + fight steps, and the last key frame is the last fight step.
  const lastKeyFrameFrame = run.keyframes.length > 0 ? run.keyframes[run.keyframes.length - 1]!.frame : null
  const derivedEntranceTicks =
    lastKeyFrameFrame === null ? null : Math.max(0, Math.min(run.frames, run.frames - lastKeyFrameFrame))
  const skipAt: number[] = []
  for (const mark of file.marks) {
    if (mark.kind !== 'entrance-skip' || mark.run !== run.run) continue
    const recorded = markInput(mark)
    if (recorded !== undefined) {
      skipAt.push(recorded)
      continue
    }
    if (derivedEntranceTicks !== null) {
      skipAt.push(derivedEntranceTicks)
      derivations.push(
        `entrance-skip at frame ${mark.frame} had no input number (old log): derived input ${derivedEntranceTicks} ` +
          `from ${run.frames} inputs minus the last key frame's frame ${lastKeyFrameFrame}`,
      )
    } else {
      skipAt.push(0)
      derivations.push(`entrance-skip at frame ${mark.frame} had no input number and no key frame to derive it from: applied at input 0`)
    }
  }
  // A run that starts with its boss entrance already done: a version-2 run says so; a version-1 run
  // shows it by having no entrance tick at all (all its inputs are fight steps) on a boss whose
  // entrance is still playing.
  const startsWithoutEntrance =
    run.entranceSkipped === true ||
    (run.entranceSkipped === undefined &&
      sim.boss !== null &&
      sim.boss.status().entrance === true &&
      derivedEntranceTicks === 0 &&
      skipAt.length === 0)
  if (run.entranceSkipped === undefined && startsWithoutEntrance) {
    derivations.push('the run starts with the boss entrance already skipped (old log: no entrance ticks before the first fight step)')
  }
  if (startsWithoutEntrance) sim.boss?.entranceStep?.(true)

  const settingsMarks = file.marks.filter((m) => m.kind === 'settings' && m.run === run.run && m.settings !== undefined)
  const powerMarks = file.marks.filter((m) => m.kind === 'power' && m.run === run.run && m.power !== undefined)
  let nextSetting = 0
  let nextPower = 0
  let nextSkip = 0
  let nextKeyFrame = 0
  let keyframesChecked = 0
  const path: RebuiltPoint[] = []

  const keyFrameMatches = (keyFrame: SessionKeyFrame): boolean => {
    const got = keyFrameOf(sim, checksumVersion)
    return (
      got.sum === keyFrame.sum &&
      got.x === keyFrame.x &&
      got.y === keyFrame.y &&
      got.vx === keyFrame.vx &&
      got.vy === keyFrame.vy
    )
  }

  const pushKeyFrameMismatch = (keyFrame: SessionKeyFrame): void => {
    const got = keyFrameOf(sim, checksumVersion)
    mismatches.push({
      run: run.run,
      level: run.level,
      frame: keyFrame.frame,
      detail:
        `expected x=${keyFrame.x} y=${keyFrame.y} vx=${keyFrame.vx} vy=${keyFrame.vy} sum=${keyFrame.sum}; ` +
        `replay has x=${got.x} y=${got.y} vx=${got.vx} vy=${got.vy} sum=${got.sum}`,
    })
  }

  // Frame-0 key frames: a run that ended during the boss entrance, or a file saved during the
  // entrance (a first build's SAVE LOG left its snapshot key frame at frame 0 in the live recorder,
  // so a later save of the same run still carries it). The entrance does not advance `sim.frames`,
  // so such a key frame is compared at the first entrance tick whose state matches, and against the
  // end state when nothing matched.
  const zeroKeyFrames = run.keyframes.filter((k) => k.frame === 0)
  const laterKeyFrames = run.keyframes.filter((k) => k.frame > 0)
  const zeroConsumed: boolean[] = zeroKeyFrames.map(() => false)
  const tryZeroKeyFrames = (): void => {
    for (let i = 0; i < zeroKeyFrames.length; i++) {
      if (zeroConsumed[i]) continue
      if (keyFrameMatches(zeroKeyFrames[i]!)) {
        zeroConsumed[i] = true
        keyframesChecked += 1
      }
    }
  }
  const finishZeroKeyFrames = (): void => {
    for (let i = 0; i < zeroKeyFrames.length; i++) {
      if (zeroConsumed[i]) continue
      zeroConsumed[i] = true
      keyframesChecked += 1
      if (!keyFrameMatches(zeroKeyFrames[i]!)) pushKeyFrameMismatch(zeroKeyFrames[i]!)
    }
  }

  const compareKeyFrame = (): void => {
    while (nextKeyFrame < laterKeyFrames.length && laterKeyFrames[nextKeyFrame]!.frame <= sim.frames) {
      const keyFrame = laterKeyFrames[nextKeyFrame]!
      nextKeyFrame += 1
      if (keyFrame.frame !== sim.frames) {
        mismatches.push({
          run: run.run,
          level: run.level,
          frame: keyFrame.frame,
          detail: `key frame at frame ${keyFrame.frame} was skipped (replay is at frame ${sim.frames})`,
        })
        continue
      }
      keyframesChecked += 1
      if (!keyFrameMatches(keyFrame)) pushKeyFrameMismatch(keyFrame)
    }
  }

  // A mark recorded behind the last input (input == the input count) is applied at the end too, so a
  // skip or a power change made after the last recorded step still shapes the final key frame.
  const applyMarksAt = (i: number): void => {
    // An entrance skip recorded at input i: the key was pressed after i inputs were recorded, so it
    // takes effect before the input at index i.
    while (nextSkip < skipAt.length && skipAt[nextSkip]! <= i) {
      nextSkip += 1
      sim.boss?.entranceStep?.(true)
    }
    // A settings change or a seam `setPower` made while a run is live: at its recorded input index,
    // or by frame for a version-1 mark that carries no input number.
    while (nextSetting < settingsMarks.length) {
      const mark = settingsMarks[nextSetting]!
      const due = mark.input !== undefined ? mark.input <= i : mark.frame <= sim.frames
      if (!due) break
      nextSetting += 1
      const settings = mark.settings as SessionSettings
      sim.assists = assistsOf(settings)
      sim.boss?.setReducedMotion?.(settings.reducedMotion)
    }
    while (nextPower < powerMarks.length) {
      const mark = powerMarks[nextPower]!
      const due = mark.input !== undefined ? mark.input <= i : mark.frame <= sim.frames
      if (!due) break
      nextPower += 1
      setTier(sim, mark.power as 'small' | 'super')
    }
  }

  for (let i = 0; i < inputs.length; i++) {
    const input = inputs[i]!
    if (sim.goalReached) break
    applyMarksAt(i)
    if (sim.boss !== null && sim.boss.status().entrance === true) {
      const skip =
        input.left || input.right || input.jump || input.jumpPressed || input.sprint || input.echoPressed
      sim.boss.entranceStep?.(skip)
      tryZeroKeyFrames()
      continue
    }
    stepSim(sim, input)
    path.push({ frame: sim.frames, x: Math.round(sim.player.x * 100) / 100, y: Math.round(sim.player.y * 100) / 100 })
    compareKeyFrame()
  }
  // Marks behind the last input, then the final key frame: a run that ended while the boss entrance
  // still played has a key frame at frame 0 (no step was taken), compared here against the end state.
  applyMarksAt(inputs.length)
  compareKeyFrame()
  tryZeroKeyFrames()
  finishZeroKeyFrames()
  // Any key frame the replay never reached: the replay stopped before the log said the run did.
  while (nextKeyFrame < laterKeyFrames.length) {
    const keyFrame = laterKeyFrames[nextKeyFrame]!
    nextKeyFrame += 1
    mismatches.push({
      run: run.run,
      level: run.level,
      frame: keyFrame.frame,
      detail: `key frame at frame ${keyFrame.frame} was not reached (replay ended at frame ${sim.frames})`,
    })
  }

  const events = file.events.filter((e) => e.run === run.run)
  return {
    run: run.run,
    level: run.level,
    layoutRev: run.layoutRev,
    kind: run.kind,
    at: run.at,
    frames: run.frames,
    replayedFrames: path.length,
    path,
    deaths: events
      .filter((e) => e.kind === 'death')
      .map((e) => ({ frame: e.frame, x: e.x, y: e.y, cause: e.cause ?? 'hazard' })),
    echoes: events.filter((e) => e.kind === 'echo').map((e) => ({ frame: e.frame, x: e.x, y: e.y })),
    notes: events
      .filter((e) => e.kind === 'note')
      .map((e) => ({ frame: e.frame, x: e.x, y: e.y, text: e.text ?? '', ...(e.section === undefined ? {} : { section: e.section }) })),
    keyframesChecked,
    mismatches,
    derivations,
    reachedGoal: sim.goalReached,
  }
}

/** Rebuild every run in the log and build the readable timeline. */
export function rebuildSession(file: SessionLogFile, loadLevel: (level: string) => RebuildLevel | null): RebuildResult {
  const runs: RebuiltRun[] = []
  for (const run of file.runs) {
    const level = loadLevel(run.level)
    if (level === null) throw new Error(`session log names an unknown level: ${run.level}`)
    runs.push(rebuildRun(file, run, level))
  }
  const mismatches = runs.flatMap((run) => run.mismatches)
  return { runs, mismatches, timeline: buildTimeline(file, runs) }
}

function secs(seconds: number): string {
  return `${seconds.toFixed(2)}s`
}

function pad(value: number | string, width: number): string {
  return String(value).padStart(width, ' ')
}

function settingsLine(settings: SessionSettings): string {
  const on = (value: boolean): string => (value ? 'on' : 'off')
  return (
    `speed ${settings.speed}% · invincible ${on(settings.invincible)} · longEcho ${on(settings.longEcho)} · ` +
    `recharge ${on(settings.recharge)} · skip ${on(settings.skip)} · reducedMotion ${on(settings.reducedMotion)}`
  )
}

function eventText(event: SessionEvent): string {
  switch (event.kind) {
    case 'echo':
      return 'echo placed'
    case 'refused':
      return `C refused (${event.reason ?? 'refused'})`
    case 'hit':
      return 'hit'
    case 'death':
      return `death (${event.cause ?? 'hazard'})`
    case 'grow':
      return 'grew to super'
    case 'coin':
      return 'coin'
    case 'flag':
      return 'flag'
    case 'switch':
      return 'switch'
    case 'clear':
      return `level clear${event.sections === undefined ? '' : ` — ${event.sections.map((s) => `${s.label} ${secs(s.seconds)}`).join(', ')}`}`
    case 'help':
      return 'help opened'
    case 'menu':
      return `menu opened${event.screen === undefined ? '' : ` (${event.screen})`}`
    case 'note':
      return `NOTE${event.section === undefined ? '' : ` [section ${event.section}]`}: ${event.text ?? ''}`
    case 'room-restart':
      return 'room restarted'
  }
}

function markText(mark: SessionMark): string {
  switch (mark.kind) {
    case 'settings':
      return `settings ${mark.settings === undefined ? '' : settingsLine(mark.settings)}`
    case 'slow':
      return `slow frame ${mark.frameMs?.toFixed(1) ?? '?'} ms`
    case 'visible':
      return `page visible again (hidden ${mark.gapMs ?? 0} ms)`
    case 'hidden':
      return 'page hidden'
    case 'device':
      return `device ${mark.device ?? '?'}`
    case 'entrance-skip':
      return 'boss entrance skipped'
    case 'skip-level':
      return 'level skipped'
    case 'power':
      return `power set ${mark.power ?? '?'}`
    case 'capped':
      return 'run recording capped (the longest run the log accepts)'
    default:
      return mark.kind
  }
}

/** The readable timeline: one header, then per run its marks and events in frame order, then real-time marks. */
export function buildTimeline(file: SessionLogFile, runs: readonly RebuiltRun[]): string[] {
  const lines: string[] = []
  lines.push(
    `session log · commit ${file.meta.commit} · v${file.meta.version} · window ${file.meta.window.w}x${file.meta.window.h} · ${file.meta.device} · format v${file.version}`,
  )
  lines.push(`settings: ${settingsLine(file.meta.settings)}`)
  lines.push(`${file.runs.length} run${file.runs.length === 1 ? '' : 's'} · ${file.events.length} events · ${file.marks.length} marks`)

  for (const rebuilt of runs) {
    const run = file.runs.find((r) => r.run === rebuilt.run)
    const status = rebuilt.mismatches.length === 0 ? 'OK' : `${rebuilt.mismatches.length} MISMATCH(ES)`
    lines.push('')
    lines.push(
      `run ${rebuilt.run} · ${rebuilt.level} (layout rev ${rebuilt.layoutRev}) · ${rebuilt.kind} · ${(rebuilt.at / 1000).toFixed(2)}s · ` +
        `${rebuilt.replayedFrames} frames · ${rebuilt.keyframesChecked} key frames · ${status}` +
        `${rebuilt.reachedGoal ? ' · goal reached' : ''}`,
    )
    if (run !== undefined && run.settings !== undefined) lines.push(`  settings: ${settingsLine(run.settings)}`)
    if (run !== undefined && run.start !== undefined) lines.push(`  started from link: ${JSON.stringify(run.start)}`)
    if (run !== undefined && run.entranceSkipped === true) lines.push('  starts with the boss entrance already skipped')

    type Entry = { frame: number; at: number; kind: 'mark' | 'event'; text: string; x: number; y: number }
    const entries: Entry[] = []
    for (const mark of file.marks) {
      if (mark.run !== rebuilt.run || mark.kind === 'start' || mark.kind === 'restart' || mark.kind === 'level') continue
      entries.push({ frame: mark.frame, at: mark.at, kind: 'mark', text: markText(mark), x: mark.x, y: mark.y })
    }
    for (const event of file.events) {
      if (event.run !== rebuilt.run) continue
      entries.push({ frame: event.frame, at: event.at, kind: 'event', text: eventText(event), x: event.x, y: event.y })
    }
    entries.sort((a, b) => a.frame - b.frame || a.at - b.at || (a.kind === b.kind ? 0 : a.kind === 'mark' ? -1 : 1))
    for (const entry of entries) {
      lines.push(
        `  [f${pad(entry.frame, 5)}] ${pad((entry.at / 1000).toFixed(2), 7)}s  ${entry.kind === 'mark' ? 'mark ' : 'event'}  ${entry.text}  x=${entry.x} y=${entry.y}`,
      )
    }
    for (const derivation of rebuilt.derivations) lines.push(`  derived: ${derivation}`)
    for (const mismatch of rebuilt.mismatches) {
      lines.push(`  KEY FRAME MISMATCH at frame ${mismatch.frame}: ${mismatch.detail}`)
    }
  }

  // Real-time marks outside any run (page hidden or a slow frame while a menu was up, for example).
  const outside = file.marks.filter((m) => m.kind === 'hidden' || m.kind === 'visible' || m.kind === 'slow')
  if (outside.length > 0) {
    lines.push('')
    lines.push('real-time marks:')
    for (const mark of outside) {
      lines.push(
        `  ${pad((mark.at / 1000).toFixed(2), 7)}s  ${mark.kind}  ${markText(mark)}` +
          `  run ${mark.run} ${mark.level} frame ${mark.frame} x=${mark.x} y=${mark.y}`,
      )
    }
  }
  return lines
}

function escapeXml(text: string): string {
  return text.replace(/[<>&"']/g, (ch) => {
    switch (ch) {
      case '<':
        return '&lt;'
      case '>':
        return '&gt;'
      case '&':
        return '&amp;'
      case '"':
        return '&quot;'
      default:
        return '&apos;'
    }
  })
}

const PATH_COLOURS = ['#9fe8ff', '#ffb347', '#c792ea', '#5dbb63', '#ff6f91']

/**
 * One level's map as an SVG document: the level's solid cells as blocks, then every run of that level
 * overlaid — its path as a polyline, deaths as red crosses, Echo placements as cyan dots, warps as
 * magenta diamonds and feedback notes as yellow markers with their text.
 */
export function renderSessionMap(
  level: string,
  rows: readonly string[],
  runs: readonly RebuiltRun[],
  marks: readonly SessionMark[],
): string {
  const cols = rows.reduce((max, row) => Math.max(max, row.length), 0)
  const rowCount = rows.length
  const width = cols * TILE
  const height = rowCount * TILE
  const parts: string[] = []

  parts.push(`<rect width="${width}" height="${height}" fill="#101820"/>`)
  for (let r = 0; r < rowCount; r++) {
    const row = rows[r] ?? ''
    for (let c = 0; c < row.length; c++) {
      const ch = row[c]!
      if (ch === '.' || ch === ' ') continue
      const fill = ch === '#' ? '#33453a' : '#4a4a55'
      parts.push(`<rect x="${c * TILE}" y="${r * TILE}" width="${TILE}" height="${TILE}" fill="${fill}"/>`)
    }
  }

  runs.forEach((run, index) => {
    const colour = PATH_COLOURS[index % PATH_COLOURS.length]!
    if (run.path.length > 0) {
      // One point per two frames keeps the SVG readable and the file small; the path is still the walk.
      const points: string[] = []
      for (let i = 0; i < run.path.length; i += 2) {
        const point = run.path[i]!
        points.push(`${(point.x + TILE / 2).toFixed(1)},${(point.y + TILE / 2).toFixed(1)}`)
      }
      const last = run.path[run.path.length - 1]!
      points.push(`${(last.x + TILE / 2).toFixed(1)},${(last.y + TILE / 2).toFixed(1)}`)
      parts.push(
        `<polyline points="${points.join(' ')}" fill="none" stroke="${colour}" stroke-width="1.5" stroke-opacity="0.85" data-run="${run.run}"/>`,
      )
    }
    for (const echo of run.echoes) {
      parts.push(
        `<circle cx="${(echo.x + TILE / 2).toFixed(1)}" cy="${(echo.y + TILE / 2).toFixed(1)}" r="3.5" fill="none" stroke="#9fe8ff" stroke-width="1.5" data-echo-frame="${echo.frame}"/>`,
      )
    }
    for (const death of run.deaths) {
      const cx = death.x + TILE / 2
      const cy = death.y + TILE / 2
      parts.push(
        `<g data-death-frame="${death.frame}"><title>death (${escapeXml(death.cause)}) frame ${death.frame}</title>` +
          `<line x1="${cx - 5}" y1="${cy - 5}" x2="${cx + 5}" y2="${cy + 5}" stroke="#e03b3b" stroke-width="2"/>` +
          `<line x1="${cx + 5}" y1="${cy - 5}" x2="${cx - 5}" y2="${cy + 5}" stroke="#e03b3b" stroke-width="2"/></g>`,
      )
    }
    for (const note of run.notes) {
      const cx = note.x + TILE / 2
      const cy = note.y + TILE / 2
      parts.push(
        `<g data-note-frame="${note.frame}"><title>note${note.section === undefined ? '' : ` (section ${note.section})`}: ${escapeXml(note.text)}</title>` +
          `<rect x="${cx - 4}" y="${cy - 4}" width="8" height="8" fill="#ffd84d" stroke="#101820"/>` +
          `<text x="${cx + 7}" y="${cy + 3}" font-family="ui-monospace,monospace" font-size="10" fill="#ffd84d">${escapeXml(note.text)}</text></g>`,
      )
    }
  })

  for (const mark of marks) {
    if (mark.kind !== 'warp') continue
    const cx = mark.x + TILE / 2
    const cy = mark.y + TILE / 2
    parts.push(
      `<polygon points="${cx},${cy - 6} ${cx + 6},${cy} ${cx},${cy + 6} ${cx - 6},${cy}" fill="none" stroke="#ff5fd2" stroke-width="1.5" data-warp-frame="${mark.frame}"><title>warp at frame ${mark.frame}</title></polygon>`,
    )
  }

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">` +
    `<title>${escapeXml(`session — level ${level}`)}</title>` +
    parts.join('') +
    `</svg>\n`
  )
}

/** Parse a session log's text and rebuild it, with the map for each level the runs touched. */
export function rebuildSessionText(
  text: string,
  loadLevel: (level: string) => RebuildLevel | null,
): { file: SessionLogFile; result: RebuildResult; maps: Map<string, string> } {
  const file = parseSessionLog(text)
  const result = rebuildSession(file, loadLevel)
  const maps = new Map<string, string>()
  const levels = [...new Set(result.runs.map((run) => run.level))]
  for (const level of levels) {
    const loaded = loadLevel(level)
    if (loaded === null) continue
    const runs = result.runs.filter((run) => run.level === level)
    const marks = file.marks.filter((mark) => mark.level === level)
    maps.set(level, renderSessionMap(level, loaded.rows, runs, marks))
  }
  return { file, result, maps }
}
