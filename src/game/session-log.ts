/**
 * The opt-in whole-session log: one file that holds everything a play session did, so the play can be
 * rebuilt and reviewed afterwards without having been in the room.
 *
 * Pure and DOM-free. It buffers the session in memory and serialises to a string; the shell alone
 * turns that string into a downloadable file. Nothing here reads the network, and nothing here runs
 * unless the shell asked for it — `createSessionLog(false)` returns `null` without allocating, so a
 * default build carries no buffer at all.
 *
 * The log is the inputs plus the start state, not a position per frame: the simulation is a fixed
 * 60 Hz deterministic step, so replaying the per-frame inputs from a fresh sim rebuilds the run
 * exactly. The inputs ride run-length encoded through `encodeInputs`, so a 30-minute session stays
 * well under 2 MB. A checksummed key frame every `KEYFRAME_EVERY` frames (and at the goal and the end
 * of each run) lets the rebuild command prove the replay is right and name the frame that diverged.
 */

import type { SimInput, SimState } from './sim.ts'
import { encodeInputs } from '../levels/replay-format.ts'
import type { RunStart } from './run-start.ts'

/** The file's `format` tag, so a reader can refuse a file it does not understand. */
export const SESSION_LOG_FORMAT = 'echo-sky-run-session'

/**
 * The file's schema version, bumped when the shape or the checksum changes.
 * 1 — the first format (`52b20ff0` and `95baef76`); marks carry no input number, runs carry no start
 *     values, and the checksum covers the player, Echoes, enemies and counters only.
 * 2 — marks carry the input number (`input`), a run carries its link start (`start`) and whether its
 *     boss entrance was already skipped (`entranceSkipped`), and the checksum adds the Echo charge,
 *     the lamps and the boss's fight state.
 * Every version stays readable: the rebuild applies each file's own version.
 */
export const SESSION_LOG_VERSION = 2

/** The oldest file version this reader still understands. */
export const SESSION_LOG_MIN_VERSION = 1

/**
 * The longest run the recorder and the rebuild accept, in inputs: 24 hours at 60 Hz. Both sides read
 * this one limit, so a file the recorder saves can always be rebuilt; the recorder stops recording a
 * run at the cap and marks it `capped`, and the replay reads exactly the inputs the file holds.
 */
export const SESSION_MAX_RUN_FRAMES = 24 * 60 * 60 * 60

/** Frames between key frames: one per second at the fixed 60 Hz step. */
export const KEYFRAME_EVERY = 60

/** A frame slower than this is written as a `slow` mark: over two 60 Hz frames of real time. */
export const SLOW_FRAME_MS = 34

/** At most this many `slow` marks are kept, so a stuttering machine cannot grow the file unbounded. */
export const MAX_SLOW_MARKS = 200

/**
 * Whether a frame's elapsed time is a slow frame to log: a real-time mark for a frame that ran long,
 * never the page's first frame and never the frame skipped after a hidden tab comes back — that
 * frame's elapsed time is the whole hidden span, which the `visible` mark already carries as `gapMs`.
 */
export function isSlowFrame(
  frameMs: number,
  options: { readonly firstFrame: boolean; readonly skippedAfterHidden: boolean },
): boolean {
  return !options.firstFrame && !options.skippedAfterHidden && frameMs > SLOW_FRAME_MS
}

export type InputDevice = 'keyboard' | 'pad'

/** The settings that change how the simulation runs (and what the player sees in the settings screen). */
export interface SessionSettings {
  readonly speed: number
  readonly invincible: boolean
  readonly longEcho: boolean
  readonly recharge: boolean
  readonly skip: boolean
  readonly reducedMotion: boolean
}

export interface SessionMeta {
  readonly commit: string
  readonly version: string
  readonly window: { readonly w: number; readonly h: number }
  readonly device: InputDevice
  readonly settings: SessionSettings
}

export interface SessionKeyFrame {
  /** Fixed steps since the run began (`sim.frames`). */
  readonly frame: number
  readonly x: number
  readonly y: number
  readonly vx: number
  readonly vy: number
  /** FNV-1a checksum of the simulation state, as `stateChecksum` computes it. */
  readonly sum: string
}

export type RunKind = 'start' | 'restart' | 'level'

export interface SessionRun {
  /** 0-based run index: one run is one fresh sim, from a start, a restart or a level change. */
  readonly run: number
  readonly level: string
  readonly layoutRev: number
  readonly kind: RunKind
  /** Real time (ms since the session began) the run started. */
  readonly at: number
  /** The settings the run began with; `settings` marks carry any change made during it. */
  readonly settings: SessionSettings
  /** The resolved values of a debug link the run started from, absent on a plain play. */
  readonly start?: RunStart
  /** True when the run's boss entrance was already skipped at the start (a Stormwright retry). */
  readonly entranceSkipped?: boolean
  /** Per-frame inputs, run-length encoded (`encodeInputs` with the Echo hold kept). */
  readonly inputs: string
  /** Fixed steps the run took. */
  readonly frames: number
  readonly keyframes: readonly SessionKeyFrame[]
}

export type MarkKind =
  | 'start'
  | 'restart'
  | 'level'
  | 'warp'
  | 'pause'
  | 'resume'
  | 'settings'
  | 'hidden'
  | 'visible'
  | 'slow'
  | 'entrance-skip'
  | 'device'
  | 'skip-level'
  | 'power'
  | 'capped'

/** A real-time session mark: starts, restarts, warps, level changes, pauses, gaps, slow frames, settings. */
export interface SessionMark {
  readonly kind: MarkKind
  /** Real time, ms since the session began. */
  readonly at: number
  readonly run: number
  readonly level: string
  readonly frame: number
  readonly x: number
  readonly y: number
  /**
   * How many of the run's inputs were already recorded when the mark was made — the index of the
   * next input in the run's stream. The frame alone cannot place a mark made while a boss entrance
   * plays (the entrance steps do not advance `sim.frames`), so the rebuild applies an entrance skip
   * and a settings change at this input. Absent in logs recorded before it existed; the rebuild then
   * derives an entrance skip's index from the run and applies settings by frame.
   */
  readonly input?: number
  /** `visible`: how long the page was hidden, ms. */
  readonly gapMs?: number
  /** `slow`: the frame's real gap, ms. */
  readonly frameMs?: number
  /** `settings`: the settings after the change. */
  readonly settings?: SessionSettings
  /** `device`: the input device now in use. */
  readonly device?: InputDevice
  /** `power`: the tier a browser-seam `setPower` call put Pip in. */
  readonly power?: 'small' | 'super'
  /** `menu`: the screen that opened. */
  readonly screen?: string
}

export type EventKind =
  | 'echo'
  | 'refused'
  | 'hit'
  | 'death'
  | 'grow'
  | 'coin'
  | 'flag'
  | 'switch'
  | 'clear'
  | 'help'
  | 'menu'
  | 'note'
  | 'room-restart'

/** A readable event with frame and position. */
export interface SessionEvent {
  readonly kind: EventKind
  /** Real time, ms since the session began. */
  readonly at: number
  readonly run: number
  readonly level: string
  readonly frame: number
  readonly x: number
  readonly y: number
  /** `refused`: why the Echo key did nothing. */
  readonly reason?: string
  /** `death`: `pit` or `hazard`. */
  readonly cause?: string
  /** `menu`: the screen that opened. */
  readonly screen?: string
  /** `note`: the player's own words. */
  readonly text?: string
  /** `note`: the level section the note was written in. */
  readonly section?: number
  /** `clear`: the section times of the finished run. */
  readonly sections?: readonly { readonly label: string; readonly seconds: number }[]
}

export interface SessionLogFile {
  readonly format: typeof SESSION_LOG_FORMAT
  readonly version: number
  readonly meta: SessionMeta
  readonly runs: readonly SessionRun[]
  readonly marks: readonly SessionMark[]
  readonly events: readonly SessionEvent[]
}

/** Where a mark or an event happened, as the shell reads it from the live sim. */
export interface LogPlace {
  readonly frame: number
  readonly x: number
  readonly y: number
}

/** What an event carries besides the place; `at`, `run` and `level` are filled by the recorder. */
export interface SessionEventInput extends LogPlace {
  readonly kind: EventKind
  /** The run the event belongs to when it differs from the live run (a FEEDBACK note opened in an earlier run). */
  readonly run?: number
  readonly reason?: string
  readonly cause?: string
  readonly screen?: string
  readonly text?: string
  readonly section?: number
  readonly sections?: readonly { readonly label: string; readonly seconds: number }[]
}

export interface BeginRunInput {
  readonly level: string
  readonly layoutRev: number
  readonly kind: RunKind
  readonly settings: SessionSettings
  readonly device: InputDevice
  readonly start?: RunStart
  readonly entranceSkipped?: boolean
}

export interface SessionLogOptions {
  readonly commit: string
  readonly version: string
  readonly window: { readonly w: number; readonly h: number }
  readonly device: InputDevice
  readonly settings: SessionSettings
  /** Real-time clock in milliseconds; defaults to `performance.now`. */
  readonly now?: () => number
  /** The longest run recorded, in inputs; defaults to `SESSION_MAX_RUN_FRAMES`. */
  readonly maxRunFrames?: number
}

export interface SessionRecorder {
  readonly events: readonly SessionEvent[]
  readonly marks: readonly SessionMark[]
  readonly frames: number
  /** The run being recorded (the last run index when none is open). */
  readonly run: number
  /** Bumped on every recorded change (inputs, events, marks, runs), so the shell knows what is unsaved. */
  readonly revision: number
  setWindow(w: number, h: number): void
  setDevice(device: InputDevice, place?: LogPlace): void
  setSettings(settings: SessionSettings, place?: LogPlace): void
  beginRun(run: BeginRunInput): void
  endRun(sim: SimState): void
  /** One fixed step's input, recorded before the step runs (every `advance` call while the run is live). */
  input(input: SimInput): void
  /** After the step: records a key frame every `KEYFRAME_EVERY` frames, at the goal and at the end. */
  frame(sim: SimState): void
  event(event: SessionEventInput): void
  mark(kind: MarkKind, place: LogPlace, extra?: Partial<Pick<SessionMark, 'gapMs' | 'frameMs' | 'settings' | 'device' | 'screen' | 'input' | 'power'>>): void
  slowFrame(frameMs: number, place: LogPlace): void
  /** The file's text, with the current run included up to `sim` (its final key frame is added first). */
  serialise(sim?: SimState): string
}

/** The settings a session log records, from the shell's live settings. */
export function sessionSettings(settings: {
  readonly speed: number
  readonly assists: { readonly invincible: boolean; readonly longEcho: boolean; readonly recharge: boolean; readonly skip: boolean }
  readonly reducedMotion: boolean
}): SessionSettings {
  return {
    speed: settings.speed,
    invincible: settings.assists.invincible,
    longEcho: settings.assists.longEcho,
    recharge: settings.assists.recharge,
    skip: settings.assists.skip,
    reducedMotion: settings.reducedMotion,
  }
}

/** The sim assists a recorded settings snapshot names. */
export function assistsOf(settings: SessionSettings): {
  invincible: boolean
  longEcho: boolean
  recharge: boolean
  skip: boolean
} {
  return {
    invincible: settings.invincible,
    longEcho: settings.longEcho,
    recharge: settings.recharge,
    skip: settings.skip,
  }
}

/** 32-bit FNV-1a over a canonical string, as eight hex digits. */
function fnv1a(text: string): string {
  let hash = 0x811c9dc5
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193) >>> 0
  }
  return hash.toString(16).padStart(8, '0')
}

/** A number rounded for the checksum: two decimals, so float noise from a different platform cannot flip it. */
function n(value: number): number {
  return Math.round(value * 100)
}

/**
 * The checksum a key frame carries: the player's physics state and the simulation counters that a
 * replay must reproduce. Both the browser shell and the rebuild command call this same function, so a
 * divergence in position, velocity, Echoes, enemies or progress changes the checksum.
 *
 * Version 2 adds the Echo charge, the lamps and the boss's fight state (phase, hits, entrance), so a
 * wrong boss phase or charge cannot pass while the sampled player state agrees. A version-1 file keeps
 * the version-1 checksum, so the files recorded on the first builds stay readable.
 */
export function stateChecksum(sim: SimState, version: number = SESSION_LOG_VERSION): string {
  const p = sim.player
  let text =
    `${n(p.x)},${n(p.y)},${n(p.vx)},${n(p.vy)},${p.grounded ? 1 : 0},${p.climb ? 1 : 0};` +
    `${sim.power};${sim.frames};${sim.deaths};${sim.score};${sim.combo};${sim.relicCoins.collected};` +
    `${sim.secretSwitchTouched ? 1 : 0};${sim.goalReached ? 1 : 0};${sim.invuln};${sim.echoRoom};` +
    `${sim.echoesLeft ?? ''};${sim.roomRestarts};`
  for (const echo of sim.field.echoes) text += `e${n(echo.x)},${n(echo.y)},${echo.life};`
  for (const enemy of sim.enemies.enemies) text += `n${n(enemy.x)},${n(enemy.y)};`
  if (version >= 2) {
    text += `c${sim.field.airCharges};l${sim.lampGhost};${sim.lampGhosts.join('')};`
    const boss = sim.boss === null ? null : sim.boss.status()
    if (boss !== null) {
      text +=
        `b${boss.phase},${boss.hp},${boss.hitsLanded},${boss.damageTaken},${boss.intro ? 1 : 0},${boss.invulnFrames},` +
        `${boss.window ?? ''},${boss.entrance ? 1 : 0},${boss.entranceFrame ?? ''},${boss.endingFrame ?? ''},` +
        `${boss.clangs ?? ''},${boss.clonks ?? ''},${boss.steps ?? ''},${boss.claps ?? ''},${boss.knocks ?? ''},` +
        `${boss.rounds ?? ''},${boss.dialRings ?? ''},${boss.rings ?? ''},${boss.cages ?? ''},${boss.hammers ?? ''},` +
        `${boss.stucks ?? ''},${boss.bursts ?? ''},${boss.scratches ?? ''},${boss.carrying ? 1 : 0},` +
        `${boss.bossX === undefined ? '' : n(boss.bossX)};`
    }
  }
  return fnv1a(text)
}

/** A key frame from a live sim at its current frame, checked with the file's own checksum version. */
export function keyFrameOf(sim: SimState, version: number = SESSION_LOG_VERSION): SessionKeyFrame {
  const p = sim.player
  return {
    frame: sim.frames,
    x: n(p.x) / 100,
    y: n(p.y) / 100,
    vx: n(p.vx) / 100,
    vy: n(p.vy) / 100,
    sum: stateChecksum(sim, version),
  }
}

interface OpenRun {
  readonly run: number
  readonly level: string
  readonly layoutRev: number
  readonly kind: RunKind
  readonly at: number
  readonly settings: SessionSettings
  readonly start: RunStart | undefined
  readonly entranceSkipped: boolean
  readonly inputs: SimInput[]
  readonly keyframes: SessionKeyFrame[]
  capped: boolean
}

function encodeRunInputs(inputs: readonly SimInput[]): string {
  // `hold` keeps the Echo key's hold count, so a world 3 warp rebuilds from the same stream.
  return encodeInputs(inputs, true)
}

/**
 * A session recorder, or `null` when tracking is off. The `null` is the point: the caller holds no
 * buffer to feed, so the per-step path is one null-check and allocates nothing.
 */
export function createSessionLog(enabled: boolean, options: SessionLogOptions): SessionRecorder | null {
  if (!enabled) return null

  const now = options.now ?? ((): number => performance.now())
  const t0 = now()
  const at = (): number => Math.round(now() - t0)

  const meta: {
    commit: string
    version: string
    window: { w: number; h: number }
    device: InputDevice
    settings: SessionSettings
  } = {
    commit: options.commit,
    version: options.version,
    window: { w: options.window.w, h: options.window.h },
    device: options.device,
    settings: options.settings,
  }
  const runs: SessionRun[] = []
  const marks: SessionMark[] = []
  const events: SessionEvent[] = []
  let open: OpenRun | null = null
  let runCount = 0
  let slowCount = 0
  let revision = 0
  const maxRunFrames = options.maxRunFrames ?? SESSION_MAX_RUN_FRAMES

  const runIndexOf = (): number => (open === null ? runCount - 1 : open.run)
  const levelOf = (): string => open?.level ?? runs[runs.length - 1]?.level ?? ''
  const currentPlace = (): LogPlace => ({ frame: 0, x: 0, y: 0 })

  const pushMark = (
    kind: MarkKind,
    place: LogPlace,
    extra?: Partial<Pick<SessionMark, 'gapMs' | 'frameMs' | 'settings' | 'device' | 'screen' | 'power' | 'input'>>,
  ): void => {
    revision += 1
    marks.push({
      kind,
      at: at(),
      run: runIndexOf(),
      level: levelOf(),
      frame: place.frame,
      x: place.x,
      y: place.y,
      ...(open === null ? {} : { input: open.inputs.length }),
      ...extra,
    })
  }

  const pushKeyFrame = (sim: SimState): void => {
    if (open === null) return
    // Only a frame the run's own inputs can reach: a capped run keeps no key frames at all past the
    // cap (its frame count trails the input count after a boss entrance, so a frame number alone
    // cannot tell a discarded input's step from a recorded one).
    if (open.capped || sim.frames > open.inputs.length) return
    const last = open.keyframes[open.keyframes.length - 1]
    if (last !== undefined && last.frame === sim.frames) return
    open.keyframes.push(keyFrameOf(sim))
  }

  const finishRun = (run: OpenRun, sim?: SimState): SessionRun => {
    if (sim !== undefined && run.inputs.length > 0) pushKeyFrame(sim)
    return {
      run: run.run,
      level: run.level,
      layoutRev: run.layoutRev,
      kind: run.kind,
      at: run.at,
      settings: run.settings,
      ...(run.start === undefined ? {} : { start: run.start }),
      ...(run.entranceSkipped ? { entranceSkipped: true } : {}),
      inputs: encodeRunInputs(run.inputs),
      frames: run.inputs.length,
      keyframes: run.keyframes.map((k) => ({ ...k })),
    }
  }

  const closeOpenRun = (sim?: SimState): void => {
    if (open === null) return
    runs.push(finishRun(open, sim))
    open = null
    revision += 1
  }

  return {
    get events(): readonly SessionEvent[] {
      return events
    },
    get frames(): number {
      let total = 0
      for (const run of runs) total += run.frames
      if (open !== null) total += open.inputs.length
      return total
    },
    get marks(): readonly SessionMark[] {
      return marks
    },
    get run(): number {
      return runIndexOf()
    },
    get revision(): number {
      return revision
    },
    setWindow(w: number, h: number): void {
      meta.window.w = w
      meta.window.h = h
    },
    setDevice(device: InputDevice, place?: LogPlace): void {
      if (meta.device === device) return
      meta.device = device
      pushMark('device', place ?? currentPlace(), { device })
    },
    setSettings(settings: SessionSettings, place?: LogPlace): void {
      if (sameSettings(meta.settings, settings)) return
      meta.settings = settings
      pushMark('settings', place ?? currentPlace(), { settings })
    },
    beginRun(run: BeginRunInput): void {
      // A new run starts a fresh sim: any open run is closed first (its final key frame comes from
      // `endRun`, called by the shell before the old sim is replaced).
      closeOpenRun()
      meta.device = run.device
      meta.settings = run.settings
      const index = runCount++
      open = {
        run: index,
        level: run.level,
        layoutRev: run.layoutRev,
        kind: run.kind,
        at: at(),
        settings: run.settings,
        start: run.start,
        entranceSkipped: run.entranceSkipped === true,
        inputs: [],
        keyframes: [],
        capped: false,
      }
      pushMark(run.kind, { frame: 0, x: 0, y: 0 })
    },
    endRun(sim: SimState): void {
      closeOpenRun(sim)
    },
    input(input: SimInput): void {
      if (open === null) return
      if (open.inputs.length >= maxRunFrames) {
        if (!open.capped) {
          open.capped = true
          pushMark('capped', { frame: open.inputs.length, x: 0, y: 0 })
        }
        return
      }
      // A copy: a caller may reuse its input object between steps, and the replay needs each frame's own.
      open.inputs.push({ ...input })
      revision += 1
    },
    frame(sim: SimState): void {
      if (open === null || open.capped) return
      if (sim.frames % KEYFRAME_EVERY === 0 || sim.goalReached) pushKeyFrame(sim)
    },
    event(event: SessionEventInput): void {
      revision += 1
      const run = event.run ?? runIndexOf()
      const level =
        run === runIndexOf()
          ? levelOf()
          : (runs.find((r) => r.run === run)?.level ?? open?.level ?? levelOf())
      events.push({
        kind: event.kind,
        at: at(),
        run,
        level,
        frame: event.frame,
        x: event.x,
        y: event.y,
        ...(event.reason === undefined ? {} : { reason: event.reason }),
        ...(event.cause === undefined ? {} : { cause: event.cause }),
        ...(event.screen === undefined ? {} : { screen: event.screen }),
        ...(event.text === undefined ? {} : { text: event.text }),
        ...(event.section === undefined ? {} : { section: event.section }),
        ...(event.sections === undefined ? {} : { sections: event.sections }),
      })
    },
    mark(kind, place, extra): void {
      pushMark(kind, place, extra)
    },
    slowFrame(frameMs: number, place: LogPlace): void {
      if (slowCount >= MAX_SLOW_MARKS) return
      slowCount += 1
      pushMark('slow', place, { frameMs: Math.round(frameMs * 10) / 10 })
    },
    serialise(sim?: SimState): string {
      // A snapshot: saving never changes the live recorder. A key frame for the current frame goes
      // into this file only, so a save during a boss entrance (frame 0) leaves nothing behind that
      // a later save — after the fight went on — would carry at the wrong frame.
      const allRuns: SessionRun[] = [...runs]
      if (open !== null) {
        const keyframes = open.keyframes.map((k) => ({ ...k }))
        if (sim !== undefined && !open.capped && open.inputs.length > 0 && sim.frames <= open.inputs.length) {
          const last = keyframes[keyframes.length - 1]
          if (last === undefined || last.frame !== sim.frames) keyframes.push(keyFrameOf(sim))
        }
        allRuns.push({
          run: open.run,
          level: open.level,
          layoutRev: open.layoutRev,
          kind: open.kind,
          at: open.at,
          settings: open.settings,
          ...(open.start === undefined ? {} : { start: open.start }),
          ...(open.entranceSkipped ? { entranceSkipped: true } : {}),
          inputs: encodeRunInputs(open.inputs),
          frames: open.inputs.length,
          keyframes,
        })
      }
      const file: SessionLogFile = {
        format: SESSION_LOG_FORMAT,
        version: SESSION_LOG_VERSION,
        meta: {
          commit: meta.commit,
          version: meta.version,
          window: { w: meta.window.w, h: meta.window.h },
          device: meta.device,
          settings: meta.settings,
        },
        runs: allRuns,
        marks,
        events,
      }
      return JSON.stringify(file)
    },
  }
}

function sameSettings(a: SessionSettings, b: SessionSettings): boolean {
  return (
    a.speed === b.speed &&
    a.invincible === b.invincible &&
    a.longEcho === b.longEcho &&
    a.recharge === b.recharge &&
    a.skip === b.skip &&
    a.reducedMotion === b.reducedMotion
  )
}

/** Read and validate a session log's text (or parsed object). Throws a readable error on a foreign file. */
export function parseSessionLog(input: string | unknown): SessionLogFile {
  const raw: unknown = typeof input === 'string' ? JSON.parse(input) : input
  if (raw === null || typeof raw !== 'object') throw new Error('not a session log: not an object')
  const file = raw as Partial<SessionLogFile>
  if (file.format !== SESSION_LOG_FORMAT) {
    throw new Error(`not a session log: format is ${JSON.stringify(file.format)}, expected ${JSON.stringify(SESSION_LOG_FORMAT)}`)
  }
  if (typeof file.version !== 'number' || file.version < SESSION_LOG_MIN_VERSION || file.version > SESSION_LOG_VERSION) {
    throw new Error(
      `unsupported session log version ${String(file.version)} (this reader understands ${SESSION_LOG_MIN_VERSION} to ${SESSION_LOG_VERSION})`,
    )
  }
  if (file.meta === undefined || file.meta === null || typeof file.meta !== 'object') {
    throw new Error('session log has no meta')
  }
  if (typeof file.meta.commit !== 'string' || typeof file.meta.version !== 'string') {
    throw new Error('session log meta names no build commit or version')
  }
  if (!Array.isArray(file.runs)) throw new Error('session log has no runs array')
  if (!Array.isArray(file.marks)) throw new Error('session log has no marks array')
  if (!Array.isArray(file.events)) throw new Error('session log has no events array')
  for (const run of file.runs) {
    if (run === null || typeof run !== 'object' || typeof run.level !== 'string' || typeof run.inputs !== 'string' || typeof run.frames !== 'number') {
      throw new Error(`session log has a malformed run (run ${String(run?.run)})`)
    }
    if (!Array.isArray(run.keyframes)) throw new Error(`session log run ${run.run} has no keyframes array`)
    // A run with inputs and no key frame could pass a rebuild without checking any state: refuse it.
    if (run.frames > 0 && run.keyframes.length === 0) {
      throw new Error(`session log run ${run.run} has ${run.frames} inputs but no key frames — the file is damaged`)
    }
    for (const keyFrame of run.keyframes) {
      if (
        keyFrame === null ||
        typeof keyFrame !== 'object' ||
        typeof keyFrame.frame !== 'number' ||
        typeof keyFrame.sum !== 'string'
      ) {
        throw new Error(`session log run ${run.run} has a malformed key frame`)
      }
    }
  }
  return file as SessionLogFile
}
