// A scripted player for the Stormwright's wind fight: the model's own player
// (`80 Attachments/echo-sky-run-stormwright/model.ts`, section 2), driven through the real room and
// the real boss with key presses only. In rounds 1 and 2 it waits beside the grate for the lever to
// swing, casts an Echo, rides it into the fans' air, leaps at the open generator it is carried to,
// and comes back. In round 3 it rides up into the wrong wind — the wind that blows away from the
// side it aims at, early enough for the Echo to rise into it — and the ox turns it the way it wants.
//
// Also the searches and the forced cases the tests name: the bad side and the wrong wind, the late
// cast at the end of the window, round 1's old move (`round1Sign`) in round 3, random keys with and
// without Echoes, and a forced death with one hit already earned.

import { createSim, stepSim, type SimInput, type SimState } from '../game/sim.ts'
import { simRulesFor } from '../levels/sim-rules.ts'
import { findTestRoom } from '../levels/test-rooms.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { PLAYER_W } from '../physics/constants.ts'
import {
  OX_BLOW_F,
  OX_CYCLE_F,
  OX_FLOOR_Y,
  OX_GEN_X,
  OX_HALF_F,
  OX_HITS_TO_WIN,
  OX_LEVER_F,
  OX_MIDDLE_X,
  oxLidOpen,
  oxLastWind,
  oxWind,
  type OxState,
} from './ox.ts'
import type { OxField } from './ox-field.ts'

const ROOM = findTestRoom('test-stormwright')
if (ROOM === undefined) throw new Error('test-stormwright is missing')
export const OX_ROOM_ROWS = ROOM.rows
export const OX_MAP = parseLevel(OX_ROOM_ROWS)
export const IDLE: SimInput = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false }

/** The spawn's middle x: on the grate (tile col 11, x 176, plus half his width), where a death puts him back. */
export const OX_SPAWN_X = 176 + PLAYER_W / 2

/** A fresh sim in the room, at a start place and a moment of the ox's clock. */
export function oxSim(options: { x?: number; h?: number; clock?: number; keepSpawn?: boolean; round?: 1 | 2 | 3 } = {}): SimState {
  const rules = simRulesFor('test-stormwright')
  const sim = createSim(OX_MAP, { recharge: false, invincible: false, longEcho: false, skip: false }, rules)
  // A later round, as `?phase=` starts it (the field's `setPhase`).
  if (options.round !== undefined && options.round > 1) oxField(sim).setPhase?.(options.round - 1)
  // The room exactly as the game builds it: the spawn on the grate, the clock at 0.
  if (options.keepSpawn === true) return sim
  const clock = options.clock ?? 0
  // Wait out the clock at the spawn, where nothing moves him, then stand him at the start place.
  for (let i = 0; i < clock; i++) stepSim(sim, IDLE)
  const h = options.h ?? 14
  const p = sim.player
  p.h = h
  sim.power = h > 14 ? 'super' : 'small'
  p.x = (options.x ?? OX_SPAWN_X) - PLAYER_W / 2
  p.y = OX_FLOOR_Y - h
  p.vx = 0
  p.vy = 0
  p.grounded = true
  // The respawn point stays the room's spawn, on the grate: a death puts him back there.
  return sim
}

export function oxField(sim: SimState): OxField {
  if (sim.boss === null) throw new Error('the room has no boss')
  return sim.boss as OxField
}

export type OxMode = 'normal' | 'bad-side' | 'late'

export interface OxPlayOptions {
  /** The start place, his middle x. */
  readonly x: number
  readonly h?: number
  /** The moment of the ox's clock the run starts at, 0 to `OX_CYCLE_F`. */
  readonly clock?: number
  /** Frames he holds jump before leaving the Echo. */
  readonly air?: number
  /** Frames of reaction, 36 (0.6 s) or 60 (1 s). */
  readonly react?: number
  readonly mode?: OxMode
  /** The side the bad-side player aims at: 0 left, 1 right. */
  readonly target?: 0 | 1
  readonly limit?: number
  /** The jitter's own random source, so a run is reproducible. */
  readonly rnd?: () => number
  /** When given, every input the run stepped is pushed here, one per fixed step. */
  readonly record?: SimInput[]
  /** Start from the room exactly as the game builds it (the spawn, the clock at 0), with no setup. */
  readonly keepSpawn?: boolean
  /** The round to start in (1 when absent). */
  readonly round?: 1 | 2 | 3
  /** Play the whole fight (rounds 1, 2 and 3) instead of stopping when this round is won. */
  readonly fight?: boolean
  /** Round 3 with round 1's sign (his old move), for the test that the old move does not win it. */
  readonly round1Sign?: boolean
}

/**
 * Round 3: the scripted player casts in the last 60 f of the wind that blows away from the side he
 * aims at (`-want`), or in the still time just before it — a 90 f window, so the longest wait for the
 * right wind is 210 f, as round 1's. The Echo then rises into the fan wind on that blow and the ox
 * turns it to the way he wants.
 */
export const OX_R3_CAST_F = 60

export interface OxPlayResult {
  readonly sim: SimState
  readonly won: boolean
  readonly hits: number
  readonly frames: number
  readonly tries: number
  readonly stuck: boolean
  /** The frame the winning hit landed, -1 when the round was not won. */
  readonly winFrame: number
  /** Deaths during the run and the frame of each. */
  readonly deaths: number
  readonly deathFrames: readonly number[]
  /** Rounds won during the run. */
  readonly roundsWon: number
  readonly waits: readonly number[]
}

/** A small deterministic generator for the reaction jitter, as the model uses. */
export function seeded(seed: number): () => number {
  let s = seed
  return () => {
    s = (s + 0x6d2b79f5) | 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** The scripted player's own counters, kept while it yields one input per fixed step. */
interface OxScript {
  t: number
  tries: number
  stuck: boolean
  winFrame: number
  deathFrames: number[]
  deathsSeen: number
  waits: number[]
  targetWon: number
}

/**
 * The scripted player's inputs, one yielded per fixed step: waits, casts, rides, leaps, walks back,
 * until two hits or `limit`. The caller steps the sim with each input before asking for the next, so
 * every decision reads the state the real step left.
 */
function* oxInputs(sim: SimState, state: OxState, st: OxScript, options: OxScriptOptions): Generator<SimInput, void, void> {
  const react = options.react ?? 36
  const air = options.air ?? 14
  const mode = options.mode ?? 'normal'
  const limit = options.limit ?? 3600
  const rnd = options.rnd ?? seeded(4242)
  const target = options.target ?? 1
  const mid = (): number => sim.player.x + PLAYER_W / 2
  const feet = (): number => sim.player.y + sim.player.h
  function* step(inp: Partial<SimInput>): Generator<SimInput, void, void> {
    yield { ...IDLE, ...inp }
    st.t += 1
    if (st.winFrame < 0 && state.roundsWon >= st.targetWon) st.winFrame = st.t
    if (sim.deaths > st.deathsSeen) {
      st.deathsSeen = sim.deaths
      st.deathFrames.push(st.t)
    }
  }
  const toward = (x: number): Partial<SimInput> => {
    const d = x - mid()
    const v = sim.player.vx
    const want = d - (v * Math.abs(v)) / (2 * 0.09)
    return Math.abs(want) > 3 ? { left: want < 0, right: want > 0 } : {}
  }
  /** Plain steering, no braking: for round 2, where a belt underfoot undoes a braking plan. */
  const steer = (x: number): Partial<SimInput> => {
    const d = x - mid()
    return d > 3 ? { right: true } : d < -3 ? { left: true } : {}
  }
  function* cast(): Generator<SimInput, boolean, void> {
    for (let i = 0; i < air; i++) yield* step({ jump: true, jumpPressed: i === 0, ...(Math.abs(mid() - OX_MIDDLE_X) < 60 ? toward(OX_MIDDLE_X) : {}) })
    yield* step({ echoPressed: true })
    for (let i = 0; i < 20; i++) {
      if (sim.player.onPlatform) return true
      yield* step({})
    }
    return sim.player.onPlatform
  }
  function* leap(side: number): Generator<SimInput, boolean, void> {
    const n = state.roundsWon * OX_HITS_TO_WIN + state.hits
    for (let i = 0; i < 70; i++) {
      yield* step({ jump: i < 28, jumpPressed: i === 0, ...toward(OX_GEN_X[side]) })
      if (state.roundsWon * OX_HITS_TO_WIN + state.hits > n) return true
      if (i > 5 && sim.player.grounded) return false
    }
    return false
  }
  /** True when the first cast of a bad-side run is the wrong-wind one. */
  let wrongCast = mode === 'bad-side'
  while (state.roundsWon < st.targetWon && st.t < limit) {
    // The side to aim at: the one still lit; with neither hit yet, round 3 picks the side of the room
    // he is on (the new move waits for the wrong wind for it), rounds 1 and 2 take either at the leap.
    const side: -1 | 0 | 1 = state.hits === 0 ? (state.round === 3 ? (mid() < OX_MIDDLE_X ? 0 : 1) : -1) : state.lit[0] ? 0 : 1
    const aim: -1 | 0 | 1 = side >= 0 ? side : wrongCast ? target : -1
    let seen = -1
    const t0 = st.t
    // Reaction jitter, as the model's: 36 or 60 frames, ±12.
    let wait = react + Math.floor(rnd() * 25) - 12
    if (mode === 'late') wait = 90 - react
    while (st.t - t0 < 900) {
      // The round can change during a wait (the pause between two rounds runs out), so read it fresh.
      const r = state.round
      // Round 2: the grate and the strip beside it are the safe place, so he waits closer to the grate.
      const near = r === 2 ? 22 : 42
      const home = mid() < OX_MIDDLE_X ? OX_MIDDLE_X - near : OX_MIDDLE_X + near
      // Between two rounds nothing can hurt: he walks to the safe place and waits the pause out.
      if (state.pauseF >= 0) {
        yield* step(Math.abs(mid() - home) < 6 && sim.player.grounded ? {} : steer(home))
        continue
      }
      const there = Math.abs(mid() - home) < 6 && sim.player.grounded
      const want = side < 0 ? 0 : side === 0 ? -1 : 1
      const tt = state.frames % OX_HALF_F
      // Rounds 1 and 2: wait for the lever to start swinging to the side he wants. Round 3: ride up
      // into the wrong wind — the wind that blows away from the side he aims at, early enough that
      // the Echo rises into it, or the still just before it — and the ox turns it to the way he wants.
      // Round 1's sign in round 3 (`round1Sign`) is the old move: cast late in the wrong wind.
      const sign =
        want === 0
          ? r === 3 || tt >= OX_BLOW_F - OX_LEVER_F
          : r === 3 && options.round1Sign !== true
            ? (oxWind(state.frames) === 0 && oxLastWind(state.frames) === want) || (oxWind(state.frames) === -want && tt < OX_R3_CAST_F)
            : oxLastWind(state.frames) === -want && tt >= OX_BLOW_F - OX_LEVER_F
      // The bad-side player's first cast goes into the wrong wind: it blows away from the side he aims at.
      const wrong = wrongCast && (target === 0 ? oxWind(state.frames) === 1 : oxWind(state.frames) === -1)
      const now = wrong ? true : sign
      if (now && seen < 0) seen = st.t
      if (!now) seen = -1
      if (there && seen >= 0 && st.t - seen >= wait) break
      yield* step(there ? {} : r === 2 ? steer(home) : toward(home))
    }
    if (st.t - t0 >= 900) st.stuck = true
    st.waits.push(st.t - t0)
    st.tries += 1
    const first = wrongCast
    wrongCast = false
    if (!(yield* cast())) {
      for (let i = 0; i < 60; i++) yield* step({})
      continue
    }
    let ready = -1
    for (let onEcho = 0; onEcho < 600 && sim.player.onPlatform; onEcho++) {
      const s: 0 | 1 = aim === -1 ? (mid() < OX_MIDDLE_X ? 0 : 1) : aim
      const near = Math.abs(OX_GEN_X[s] - mid()) < 76 && feet() < 97
      if (near && state.lit[s] && oxLidOpen(state.frames, s)) {
        if (ready < 0) ready = st.t
      } else ready = -1
      if (ready >= 0 && st.t - ready >= (first ? 0 : react)) {
        yield* leap(s)
        break
      }
      yield* step({})
    }
    for (let i = 0; i < 90 && !sim.player.grounded; i++) yield* step(toward(mid() < OX_MIDDLE_X ? 140 : 244))
  }
}

/** The scripted player's own options, on a sim the caller already built. */
export type OxScriptOptions = Omit<OxPlayOptions, 'x' | 'h' | 'clock' | 'keepSpawn' | 'round' | 'record'>

/**
 * A stepwise scripted player on a live sim: each call returns the next input, and the caller steps the
 * sim with it before calling again. The browser check's `winBoss` plays the whole fight through it.
 */
export function oxPlayer(sim: SimState, options: OxScriptOptions = {}): () => SimInput {
  const state = oxField(sim).state
  const st: OxScript = {
    t: 0,
    tries: 0,
    stuck: false,
    winFrame: -1,
    deathFrames: [],
    deathsSeen: 0,
    waits: [],
    targetWon: options.fight === true ? 3 : state.roundsWon + 1,
  }
  const gen = oxInputs(sim, state, st, options)
  return () => {
    const next = gen.next()
    return next.done === true ? IDLE : next.value
  }
}

/** The scripted player: waits, casts, rides, leaps, walks back, until two hits or `limit`. */
export function playOx(options: OxPlayOptions): OxPlayResult {
  const round = options.round ?? 1
  const sim = oxSim({ x: options.x, h: options.h, clock: options.clock, keepSpawn: options.keepSpawn, round })
  const state = oxField(sim).state
  const st: OxScript = {
    t: 0,
    tries: 0,
    stuck: false,
    winFrame: -1,
    deathFrames: [],
    deathsSeen: 0,
    waits: [],
    targetWon: options.fight === true ? 3 : state.roundsWon + 1,
  }
  for (const input of oxInputs(sim, state, st, options)) {
    stepSim(sim, input)
    options.record?.push(input)
  }
  return {
    sim,
    won: state.roundsWon >= st.targetWon,
    hits: state.roundsWon * OX_HITS_TO_WIN + state.hits,
    frames: st.t,
    tries: st.tries,
    stuck: st.stuck,
    winFrame: st.winFrame,
    deaths: sim.deaths,
    deathFrames: st.deathFrames,
    roundsWon: state.roundsWon,
    waits: st.waits,
  }
}

/**
 * How long the scripted player waits from `frame` of the round's clock until his wait condition for
 * `side` holds, plus `react` frames of reaction: the longest wait for the right wind after a miss.
 */
export function oxWindWait(round: 1 | 2 | 3, side: -1 | 0 | 1, frame: number, react: number): number {
  const want = side < 0 ? 0 : side === 0 ? -1 : 1
  for (let d = 0; d < 600; d++) {
    const f = (frame + d) % OX_CYCLE_F
    const tt = f % OX_HALF_F
    const now =
      want === 0
        ? round === 3 || tt >= OX_BLOW_F - OX_LEVER_F
        : round === 3
          ? (oxWind(f) === 0 && oxLastWind(f) === want) || (oxWind(f) === -want && tt < OX_R3_CAST_F)
          : oxLastWind(f) === -want && tt >= OX_BLOW_F - OX_LEVER_F
    if (now) return d + react
  }
  return -1
}

// --- Random keys: a search, not a proof ------------------------------------------------------------

export interface OxRandomResult {
  readonly runs: number
  readonly oneHit: number
  readonly won: number
  readonly highestFeetPx: number
}

/** Random keys for 15 s a run, with or without the Echo key, from random places and clock moments. */
export function randomOx(options: { runs: number; echo: boolean; seed?: number; frames?: number; round?: 1 | 2 | 3 }): OxRandomResult {
  const rnd = seeded(options.seed ?? 4242)
  const frames = options.frames ?? 900
  let oneHit = 0
  let won = 0
  let highest = 0
  for (let k = 0; k < options.runs; k++) {
    const x = 24 + Math.floor(rnd() * 336)
    const h = rnd() < 0.5 ? 14 : 26
    const clock = Math.floor(rnd() * OX_CYCLE_F)
    const round = options.round ?? 1
    const sim = oxSim({ x, h, clock, round })
    const state = oxField(sim).state
    const startTotal = (round - 1) * OX_HITS_TO_WIN
    let inp: SimInput = IDLE
    let jp = false
    for (let i = 0; i < frames; i++) {
      if (i % 8 === 0) {
        const d = rnd()
        const j = rnd() < 0.6
        jp = j
        inp = { left: d < 0.42, right: d > 0.58, jump: j, sprint: rnd() < 0.7, jumpPressed: false, echoPressed: false }
      }
      stepSim(sim, { ...inp, jumpPressed: jp, echoPressed: options.echo && rnd() < 0.05 })
      jp = false
      highest = Math.max(highest, OX_FLOOR_Y - (sim.player.y + sim.player.h))
    }
    const total = state.roundsWon * OX_HITS_TO_WIN + state.hits - startTotal
    if (total > 0) oneHit += 1
    if (state.roundsWon >= 3) won += 1
  }
  return { runs: options.runs, oneHit, won, highestFeetPx: Math.round(highest) }
}
