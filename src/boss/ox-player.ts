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
  OX_BLADE_PERIOD_F,
  OX_BLOW_F,
  OX_CYCLE_F,
  OX_FLOOR_Y,
  OX_GEN_X,
  OX_HALF_F,
  OX_HITS_TO_WIN,
  OX_LEVER_F,
  OX_LOOK_F,
  OX_MIDDLE_X,
  OX_PULL_F,
  OX_RIDE_TOP_Y,
  OX_SLAM_BLOW_F,
  OX_SLAM_HALF_W,
  OX_SLAM_HEADS_UP_F,
  OX_SLAM_R1_WINDUP,
  OX_SLAM_R2_WINDUP,
  OX_SLAM_R3_WINDUP,
  OX_SLAM_WINDUP_F,
  OX_STRIP_FROM_F,
  OX_STRIP_X0,
  OX_STRIP_X1,
  oxLidOpen,
  oxLastWind,
  oxView,
  oxWind,
  type OxState,
  type OxView,
} from './ox.ts'
import type { OxField } from './ox-field.ts'

const ROOM = findTestRoom('test-stormwright')
if (ROOM === undefined) throw new Error('test-stormwright is missing')
export const OX_ROOM_ROWS = ROOM.rows
export const OX_MAP = parseLevel(OX_ROOM_ROWS)
export const IDLE: SimInput = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false }

/** The spawn's middle x: on the grate (tile col 11, x 176, plus half his width), where a death puts him back. */
export const OX_SPAWN_X = 176 + PLAYER_W / 2

// --- Seeing the attack: the player's own clock and its dodge ---------------------------------------

/**
 * What the dodge decision reads: only the fields of the view the picture reads (`oxView`), plus the
 * player's own body. It never touches the boss's state, so a test can hand it a plain object with
 * exactly these keys.
 */
export type OxDodgeView = Pick<
  OxView,
  'round' | 'pausing' | 'defeated' | 'frames' | 'headsUp' | 'slam' | 'slamPlace' | 'strip' | 'looking' | 'pull' | 'wind' | 'answered' | 'echoX'
>

/** The player's own count of the round's frames, read off the view's clock: it never jumps with a haul. */
export interface OxSight {
  round: 1 | 2 | 3
  elapsed: number
  lastFrames: number
  started: boolean
}

/** Start counting the round's frames from the view's clock (the round's own frame at the start). */
export function oxSightStart(view: OxDodgeView): OxSight {
  return { round: view.round, elapsed: view.frames, lastFrames: view.frames, started: true }
}

/** One frame of the count: +1 each frame the round runs, reset on a new round or a respawn. */
export function oxSightStep(s: OxSight, view: OxDodgeView): void {
  if (view.pausing || view.defeated) {
    s.round = view.round
    s.lastFrames = view.frames
    return
  }
  if (view.round !== s.round) {
    s.round = view.round
    s.elapsed = view.frames
    s.lastFrames = view.frames
    return
  }
  if (view.frames === 0 && s.lastFrames !== OX_CYCLE_F - 1) {
    // A death (or the start of a round) put the clock back to the round's first frame.
    s.elapsed = 0
    s.lastFrames = 0
    return
  }
  s.elapsed += 1
  s.lastFrames = view.frames
}

/** The floor beat's first wind-up and its period, in the round's own elapsed frames. */
export const OX_BEAT = {
  1: { first: OX_SLAM_R1_WINDUP, period: OX_CYCLE_F },
  2: { first: OX_SLAM_R2_WINDUP, period: OX_BLADE_PERIOD_F },
  3: { first: OX_SLAM_R3_WINDUP, period: OX_HALF_F },
} as const

/** The first frame of the floor beat's blow at or after `elapsed`, in the round's own frames. */
export function oxNextBlow(round: 1 | 2 | 3, elapsed: number): number {
  const { first, period } = OX_BEAT[round]
  const b0 = first + OX_SLAM_WINDUP_F
  if (elapsed <= b0) return b0
  return b0 + Math.ceil((elapsed - b0) / period) * period
}

/** The player's body, as the dodge reads it. */
export interface OxBody {
  /** His middle x. */
  mid: number
  /** His feet y. */
  feet: number
  /** True when he stands on the floor. */
  grounded: boolean
  /** True when he rides an Echo. */
  onEcho: boolean
  /** The Echo's top y while riding (the floor when not). */
  echoTop: number
  /** His vertical speed, px/f: falling when above 0. */
  vy: number
}

/** What the dodge remembers between frames. */
export interface OxDodge {
  /** Frames left to hold the jump of a dodge (floor jump or hop over the strip). */
  hold: number
  /** True on the frame the dodge presses jump. */
  press: boolean
  /** Frames the look at the Echo we ride has been running, -1 before it starts. */
  lookF: number
  /** The floor beat the last dodge was for (its blow start), so one beat is dodged once. */
  beat: number
  /** A direction to walk while falling out of the band's way: -1 left, 0 none, 1 right. */
  steer: -1 | 0 | 1
  /** Frames left of a hop over the strip while in the air, -1 when not hopping. */
  hop: number
  /** True from a floor dodge's jump press until he lands again. */
  air: boolean
}

export function newOxDodge(): OxDodge {
  return { hold: 0, press: false, lookF: -1, beat: -1, steer: 0, hop: -1, air: false }
}

/** Frames the hop holds jump: enough to clear the strip, released before the landing so it does not jump again. */
export const OX_HOP_HOLD_F = 30
/** Frames a hop stays counted as in the air at most. */
export const OX_HOP_AIR_F = 70
/** The dodge presses jump this many frames before the blow's first frame. */
export const OX_DODGE_LEAD_F = 10

/**
 * One frame of the dodge: decides whether to jump (hold) this frame, from the view and the player's
 * own count of the round's frames.
 *
 * The beats are regular and on the round's own clock (round 1 every 300 f, round 2 every 180 f on the
 * blade clock, round 3 every 150 f on the half wind), so the player counts the round's frames and
 * anticipates the blow: it jumps OX_DODGE_LEAD_F frames before a floor blow when it stands on the
 * floor (the held jump is above y 194 for the blow's 6 frames), and hops over the strip when it
 * rides an Echo in round 3 and the ox starts looking at it (the steam blows 43 f after the look's
 * first frame). The view's own attack fields (headsUp, slam, slamPlace, strip) confirm what it
 * sees; the place of a floor band is the player's own middle at the wind-up, which the view shows
 * as `slamPlace` from the wind-up's first frame. `react` is the player's reaction to a cue: a cue it
 * has not anticipated (the look's stare) is acted on only `react` frames after it is seen.
 */
export function oxDodgeStep(view: OxDodgeView, sight: OxSight, body: OxBody, d: OxDodge, react: number): void {
  d.press = false
  d.steer = 0
  if (body.grounded && d.hold === 0) d.air = false
  if (d.hold > 0) d.hold -= 1
  if (d.hop >= 0) {
    d.hop -= 1
    if (body.onEcho && d.hop < OX_HOP_AIR_F - 4) d.hop = -1
  }
  if (view.pausing || view.defeated) {
    d.lookF = -1
    return
  }
  const e = sight.elapsed
  // --- the floor slam: jump on the floor, ahead of the blow (the round's beat is regular).
  if (body.grounded && !body.onEcho) {
    const b = oxNextBlow(view.round, e)
    // A player who lands inside the last 10 frames before the blow still jumps: a press 3 f before
    // the blow lifts his feet above y 194 by its first frame.
    if (b !== d.beat && e >= b - OX_DODGE_LEAD_F && e <= b - 3) {
      d.beat = b
      d.press = true
      d.air = true
      d.hold = Math.max(1, b + OX_SLAM_BLOW_F + 1 - e)
      return
    }
  }
  // --- falling into a band that is already up: steer out of its x range while in the air.
  if (view.slam !== 'none' && !body.grounded && !body.onEcho && body.vy > 0 && body.feet > 110) {
    const x0 = view.slamPlace - OX_SLAM_HALF_W
    const x1 = view.slamPlace + OX_SLAM_HALF_W
    if (body.mid > x0 - 12 && body.mid < x1 + 12) d.steer = body.mid < view.slamPlace ? -1 : 1
  }
  // --- round 3's steam strip: the ox looks at the Echo we ride, then hauls and the steam blows 43 f
  // after the look's first frame. Anticipate the look from the Echo at ride height and the wind; the
  // stare in the view confirms it, acted on after `react` when that still fits before the blow.
  if (view.round === 3 && body.onEcho) {
    const up = body.echoTop <= OX_RIDE_TOP_Y && view.wind !== 0 && !view.answered
    const seenLook = view.looking && !view.answered
    if (d.lookF < 0 && (up || seenLook)) {
      // The look's first frame: the blow follows at look + 20 (the look) + 23 (the pull's 24th frame).
      // Anticipated (up) it is counted from that frame; a look only seen in the view is acted on
      // after the reaction time.
      d.lookF = up ? 0 : Math.min(43 - OX_DODGE_LEAD_F, react)
    }
    if (d.lookF >= 0) {
      // The blow's first frame is 43 f after the look's first: hop so the feet are above y 76 then.
      if (d.lookF === 43 - OX_DODGE_LEAD_F && body.feet > OX_RIDE_TOP_Y - 2) {
        // Only when the Echo will still be inside the strip's x range at the blow.
        const mid = view.echoX + view.wind * 43
        if (mid + 16 > OX_STRIP_X0 && mid - 16 < OX_STRIP_X1) {
          d.press = true
          d.hold = OX_HOP_HOLD_F
          d.hop = OX_HOP_AIR_F
        }
      }
      d.lookF += 1
    }
  } else {
    d.lookF = -1
  }
}

/** A fresh sim in the room, at a start place and a moment of the ox's clock. */
export function oxSim(options: { x?: number; h?: number; clock?: number; keepSpawn?: boolean; round?: 1 | 2 | 3 } = {}): SimState {
  const rules = simRulesFor('test-stormwright')
  const sim = createSim(OX_MAP, { recharge: false, invincible: false, longEcho: false, skip: false }, rules)
  // A later round, as `?phase=` starts it (the field's `setPhase`).
  if (options.round !== undefined && options.round > 1) oxField(sim).setPhase?.(options.round - 1)
  // The room exactly as the game builds it: the spawn on the grate, the clock at 0.
  if (options.keepSpawn === true) return sim
  const clock = options.clock ?? 0
  // Wait out the clock at the spawn, then stand him at the start place. The spawn is on the floor
  // the fist slams, so the wait dodges the beat like any floor player (keys only, no reaction time).
  if (clock > 0) {
    const sight = oxSightStart(oxView(oxField(sim).state))
    const dodge = newOxDodge()
    for (let i = 0; i < clock; i++) {
      const view = oxView(oxField(sim).state)
      oxSightStep(sight, view)
      const p = sim.player
      oxDodgeStep(view, sight, { mid: p.x + PLAYER_W / 2, feet: p.y + p.h, grounded: p.grounded, onEcho: p.onPlatform, echoTop: p.y + p.h, vy: p.vy }, dodge, 0)
      stepSim(sim, dodge.hold > 0 || dodge.press ? { ...IDLE, jump: true, jumpPressed: dodge.press } : IDLE)
    }
  }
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
  // The attack: the player's own count of the round's frames and its dodge, fed only by the view.
  let view = oxView(state)
  const sight = oxSightStart(view)
  const dodge = newOxDodge()
  function* step(inp: Partial<SimInput>): Generator<SimInput, void, void> {
    const p = sim.player
    oxDodgeStep(view, sight, { mid: p.x + PLAYER_W / 2, feet: p.y + p.h, grounded: p.grounded, onEcho: p.onPlatform, echoTop: p.y + p.h, vy: p.vy }, dodge, react)
    const dodgeKeys: Partial<SimInput> = dodge.hold > 0 || dodge.press ? { jump: true, jumpPressed: dodge.press } : {}
    const steered: Partial<SimInput> = dodge.steer === 0 ? {} : { left: dodge.steer < 0, right: dodge.steer > 0 }
    const input: SimInput = { ...IDLE, ...dodgeKeys, ...inp, ...steered, jump: inp.jump === true || dodgeKeys.jump === true, jumpPressed: inp.jumpPressed === true || dodgeKeys.jumpPressed === true }
    yield input
    st.t += 1
    view = oxView(state)
    oxSightStep(sight, view)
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
    // The wait can span the pause into the next round: when the round changes, the side is picked
    // again for the round that is now running (round 3's side comes from where he stands then).
    const pickSide = (): -1 | 0 | 1 => (state.hits === 0 ? (state.round === 3 ? (mid() < OX_MIDDLE_X ? 0 : 1) : -1) : state.lit[0] ? 0 : 1)
    let side: -1 | 0 | 1 = pickSide()
    let aim: -1 | 0 | 1 = side >= 0 ? side : wrongCast ? target : -1
    const round0 = state.round
    let seen = -1
    const t0 = st.t
    // Reaction jitter, as the model's: 36 or 60 frames, ±12.
    let wait = react + Math.floor(rnd() * 25) - 12
    if (mode === 'late') wait = 90 - react
    while (st.t - t0 < 900) {
      // The round can change during a wait (the pause between two rounds runs out), so read it fresh.
      const r = state.round
      if (r !== round0 && r === 3 && side < 0) {
        side = pickSide()
        aim = side >= 0 ? side : wrongCast ? target : -1
      }
      // Round 2: the grate and the strip beside it are the safe place, so he waits closer to the grate.
      const near = r === 2 ? 22 : 42
      const home = mid() < OX_MIDDLE_X ? OX_MIDDLE_X - near : OX_MIDDLE_X + near
      // Between two rounds nothing can hurt: he walks to the safe place and waits the pause out.
      if (state.pauseF >= 0) {
        yield* step(Math.abs(mid() - home) < 6 && sim.player.grounded ? {} : steer(home))
        continue
      }
      // A dodge jump over the floor beat counts as standing: the cast's own jump can be the dodge.
      const there = Math.abs(mid() - home) < 6 && (sim.player.grounded || dodge.air)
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
            ? (oxWind(state.frames) === 0 && oxLastWind(state.frames) === want) ||
              // The wrong wind's first frames only while the Echo left now still reaches its ride height
              // with OX_LOOK_F blowing frames to spare — the ox does not look at an Echo that arrives late.
              (oxWind(state.frames) === -want && tt < Math.min(OX_R3_CAST_F, OX_BLOW_F - OX_LOOK_F - 32 - air - 1))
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
    // The ride holds while he stands on the Echo and while he hops over the steam and lands back on it.
    for (let onEcho = 0; onEcho < 600 && (sim.player.onPlatform || dodge.hop >= 0); onEcho++) {
      const s: 0 | 1 = aim === -1 ? (mid() < OX_MIDDLE_X ? 0 : 1) : aim
      const near = Math.abs(OX_GEN_X[s] - mid()) < 76 && feet() < 97
      if (near && state.lit[s] && oxLidOpen(state.frames, s)) {
        if (ready < 0) ready = st.t
      } else ready = -1
      if (ready >= 0 && st.t - ready >= (first ? 0 : react)) {
        yield* leap(s)
        break
      }
      // A hop over the strip: stay over the Echo while in the air (plain steering: the Echo's drift
      // is already in his speed, so no braking).
      yield* step(sim.player.onPlatform ? {} : steer(view.echoX))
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

// --- A cue-driven player: no schedule, only what the picture shows ---------------------------------

/**
 * The telegraph lengths the picture shows, in frames from the cue's first frame to the blow's first
 * frame: round 1's heads-up (40 f before the wind-up), the shadow band (the 44 f wind-up), and round
 * 3's strip outline (the look and the pull's 24th frame). A player knows these visible timings; it
 * knows nothing of the beat schedule.
 */
export const OX_CUE_LEAD = {
  headsUp: OX_SLAM_HEADS_UP_F + OX_SLAM_WINDUP_F,
  band: OX_SLAM_WINDUP_F,
  strip: OX_LOOK_F - 1 + OX_STRIP_FROM_F,
} as const

/**
 * The frames after a held floor-jump press in which the feet are clear of the band's top (14 px up),
 * measured in the room: a press at step n clears a blow at step b when b - n is in [2, 41].
 */
export const OX_CUE_JUMP_FROM_F = 41
export const OX_CUE_JUMP_TO_F = 2
/**
 * The frames after a held hop press in which the feet are clear of the strip's top (16 px over the
 * ride height), measured in the room: a press at step n clears a blow at step b when b - n is in
 * [3, 39].
 */
export const OX_CUE_HOP_FROM_F = 39
export const OX_CUE_HOP_TO_F = 3

/** The player's own body, as the cue dodge reads it. */
export interface OxCueBody {
  readonly mid: number
  readonly feet: number
  readonly grounded: boolean
  readonly onEcho: boolean
  readonly vy: number
}

/** What the cue-driven player remembers between ticks. */
export interface OxCueDodge {
  /** The player's own tick count: the step about to run. */
  t: number
  /** The tick of the committed floor jump press, -1 when none. */
  jumpAt: number
  /** The step of the floor blow that press is for, -1 when none. */
  jumpBlow: number
  /** The tick of the committed hop press, -1 when none. */
  hopAt: number
  /** The step of the strip blow that hop is for, -1 when none. */
  hopBlow: number
  /** Frames left holding the floor jump. */
  hold: number
  /** Frames left holding the hop. */
  hopHold: number
  /** Frames a hop stays counted as in the air at most, -1 when not hopping. */
  hopAir: number
  /** The cues the seen view showed on the previous tick, for the rising edges. */
  wasHeadsUp: boolean
  wasBand: boolean
  wasStrip: boolean
}

export function newOxCueDodge(): OxCueDodge {
  return { t: 0, jumpAt: -1, jumpBlow: -1, hopAt: -1, hopBlow: -1, hold: 0, hopHold: 0, hopAir: -1, wasHeadsUp: false, wasBand: false, wasStrip: false }
}

/** The keys one tick of the cue dodge asks for. */
export interface OxCueKeys {
  readonly jump: boolean
  readonly press: boolean
  readonly steer: -1 | 0 | 1
}

/**
 * One tick of the cue-driven dodge: the keys for the step `d.t + 1` (the step about to run), from
 * the view the player sees (`s`, `eye` frames late) and its own body. It knows no beat schedule: it
 * reacts to the visible cues only — the heads-up marker (`headsUp`), the shadow band (`slam ===
 * 'windup'` with its place) and the strip outline (`strip === 'warn'`) — and presses jump only when
 * the blow is still ahead. Its reaction is `react` frames in all from a cue's first frame: the seen
 * view lags `eye` frames, so after the cue first shows in it the player waits `react - eye` frames.
 */
export function oxCueDodgeStep(s: OxView, body: OxCueBody, d: OxCueDodge, react: number, eye: number, headsUp = true): OxCueKeys {
  d.t += 1
  const n = d.t
  if (d.hold > 0) d.hold -= 1
  if (d.hopHold > 0) d.hopHold -= 1
  if (d.hopAir >= 0) {
    d.hopAir -= 1
    if (d.hopAir < 0) d.hopAir = -1
  }
  if (body.onEcho && d.hopAir >= 0 && d.hopAir < OX_HOP_AIR_F - 4) d.hopAir = -1
  let steer: -1 | 0 | 1 = 0
  let press = false
  const up = headsUp && s.headsUp
  const band = s.slam === 'windup'
  const strip = s.strip === 'warn'
  // The cue's first frame in the seen view: the seen view is the room `eye` frames before this tick.
  const c = n - 1 - eye
  const wait = Math.max(0, react - eye)
  if (up && !d.wasHeadsUp) {
    const blow = c + OX_CUE_LEAD.headsUp
    const at = n + wait
    if (d.jumpBlow !== blow && blow - at >= OX_CUE_JUMP_TO_F && blow - at <= OX_CUE_JUMP_FROM_F) {
      d.jumpAt = at
      d.jumpBlow = blow
    }
  }
  if (band && !d.wasBand) {
    const blow = c + OX_CUE_LEAD.band
    const at = n + wait
    if (d.jumpBlow !== blow && blow - at >= OX_CUE_JUMP_TO_F && blow - at <= OX_CUE_JUMP_FROM_F) {
      d.jumpAt = at
      d.jumpBlow = blow
    }
  }
  if (strip && !d.wasStrip) {
    const blow = c + OX_CUE_LEAD.strip
    const at = n + wait
    // The Echo drifts with the wind during the look: where it is at the blow.
    const xAtBlow = s.echoX + (OX_LOOK_F - 1) * s.wind
    const inStrip = xAtBlow + 6 > OX_STRIP_X0 && xAtBlow - 6 < OX_STRIP_X1
    if (inStrip && d.hopBlow !== blow && blow - at >= OX_CUE_HOP_TO_F && blow - at <= OX_CUE_HOP_FROM_F) {
      d.hopAt = at
      d.hopBlow = blow
    }
  }
  d.wasHeadsUp = up
  d.wasBand = band
  d.wasStrip = strip
  // The press comes only while the blow is still ahead (its first step has not run). A player in
  // the air (or off the floor) at the reaction tick presses as soon as he can still make it.
  if (d.jumpAt >= 0 && n >= d.jumpAt) {
    if (n > d.jumpBlow - OX_CUE_JUMP_TO_F) d.jumpAt = -1 // the blow is too close: no jump can clear it
    else if (body.grounded && !body.onEcho) {
      d.jumpAt = -1
      press = true
      d.hold = Math.max(1, d.jumpBlow + OX_SLAM_BLOW_F + 1 - n)
    }
  }
  if (d.hopAt >= 0 && n >= d.hopAt) {
    if (n > d.hopBlow - OX_CUE_HOP_TO_F) d.hopAt = -1 // too close to the blow to clear the strip
    else if (body.onEcho) {
      d.hopAt = -1
      press = true
      d.hopHold = OX_HOP_HOLD_F
      d.hopAir = OX_HOP_AIR_F
    }
  }
  // Falling into a band that is already up: steer out of its x range while in the air.
  if (s.slam !== 'none' && !body.grounded && !body.onEcho && body.vy > 0 && body.feet > 110) {
    const x0 = s.slamPlace - OX_SLAM_HALF_W
    const x1 = s.slamPlace + OX_SLAM_HALF_W
    if (body.mid > x0 - 12 && body.mid < x1 + 12) steer = body.mid < s.slamPlace ? -1 : 1
  }
  const jump = d.hold > 0 || d.hopHold > 0 || press
  return { jump, press, steer }
}

export interface OxCueOptions {
  /** The round to start in (1 when absent). */
  readonly round?: 1 | 2 | 3
  /** Round 3: the new move (ride up into the wrong wind) or round 1's old sign. */
  readonly move?: 'old' | 'new'
  /** The player's reaction time in all, frames from a cue's first frame (the lag model's react). */
  readonly react?: number
  /** How many frames late the player sees the room. */
  readonly eye?: number
  /** The jitter's own random source, so a run is reproducible. */
  readonly seed?: number
  readonly limit?: number
  /** Play the whole fight (rounds 1, 2 and 3) instead of stopping when this round is won. */
  readonly fight?: boolean
  /** The start place, his middle x (the room's spawn when absent). */
  readonly x?: number
  readonly h?: number
  /** Frames to wait at the spawn before standing at the start place. */
  readonly clock?: number
  /** Frames he holds jump for the cast (the cast's height). */
  readonly air?: number
  /** True: the reaction is drawn around `react` with human jitter each try (the lag model). */
  readonly jitter?: boolean
  /** False: the player does not see the heads-up marker (the control that proves the cue saves him). */
  readonly headsUp?: boolean
  /** True: he only stands and dodges (no route) — the dodge proof; `won` means he never died. */
  readonly still?: boolean
  /** When given, every input the run stepped is pushed here, one per fixed step. */
  readonly record?: SimInput[]
  /** When given, called each tick with the tick, the view the player sees, its keys, its dodge state and its body. */
  readonly trace?: (tick: number, seen: OxView, keys: OxCueKeys, dodge: OxCueDodge, body: OxCueBody, route: { d: number; run: boolean; jump: boolean; lock: boolean; phase: string }) => void
}

export interface OxCueResult {
  readonly won: boolean
  readonly deaths: number
  readonly frames: number
  readonly casts: number
  readonly roundsWon: number
}

/**
 * The cue-driven player: the scripted route's play (wait near the middle, cast, ride, leap, walk
 * back) with a dodge that knows no beat schedule — it reacts only to the visible cues of the picture
 * (see `oxCueDodgeStep`), `react` frames in all after a cue's first frame, and sees the room `eye`
 * frames late. The route reads the delayed view too — the wind, the lever, the Echo's place and
 * motion, what the ox is doing, and the player's own count of ticks since it saw the wind change —
 * and never `view.frames`, the round's clock. Used by the fairness proofs in `ox-lag.slow.test.ts`.
 */
export function playOxCue(options: OxCueOptions = {}): OxCueResult {
  const round0 = options.round ?? 1
  const move = options.move ?? 'new'
  const react0 = options.react ?? 36
  const eye = options.eye ?? 0
  const jitter = options.jitter === true
  const headsUp = options.headsUp !== false
  const limit = options.limit ?? 3600
  const rnd = seeded(options.seed ?? 1)
  const around = (m: number, s: number): number => m + (rnd() + rnd() + rnd() - 1.5) * s
  const sim = oxSim({ keepSpawn: true, round: round0 })
  const st = oxField(sim).state
  const M = OX_MIDDLE_X
  const GX = [OX_GEN_X[0], OX_GEN_X[1]]
  const target = options.fight === true ? 3 : round0
  let blowing = 1
  let t = 0
  let casts = 0
  let lastBlowWind = 0
  interface Frame {
    readonly view: OxView
    readonly mid: number
    readonly feet: number
    readonly vx: number
    readonly vy: number
    readonly g: boolean
    readonly p: boolean
  }
  const hist: Frame[] = []
  const snap = (): void => {
    const v = oxView(st)
    const p = sim.player
    hist.push({ view: v, mid: p.x + PLAYER_W / 2, feet: p.y + p.h, vx: p.vx, vy: p.vy, g: p.grounded, p: p.onPlatform })
  }
  snap()
  const seen = (): Frame => hist[Math.max(0, hist.length - 1 - eye)]
  const cur = (): Frame => hist[hist.length - 1]
  const won = (): boolean => st.roundsWon >= target
  const end = (): boolean => t >= limit || won()
  const dodge = newOxCueDodge()
  const k = { d: 0, run: false, jump: false, was: false, echo: false, lock: false, phase: 'start' }
  let react = react0
  // The player's own clock on the wind it has seen: the tick the seen view last changed the wind.
  // Nothing here reads the wind's phase on the round's clock (`view.frames`).
  let seenWind = hist[0].view.wind
  let seenWindAt = 0
  const tick = (): void => {
    const s = seen()
    const c = cur()
    const keys = oxCueDodgeStep(s.view, { mid: c.mid, feet: c.feet, grounded: c.g, onEcho: c.p, vy: c.vy }, dodge, react, eye, headsUp)
    // In the air over an Echo in round 3 (a hop, or stepping off it): stay over it. Where it is now
    // is its seen place `eye` frames on: it drifts with the seen wind, and while the pull pose
    // shows, the wind after the haul blows the other way once the pull's 30 f are over. A route
    // steering of its own (the cast, the leap) keeps the keys.
    let d = k.lock ? k.d : keys.steer !== 0 ? keys.steer : k.d
    if (s.view.wind !== 0) lastBlowWind = s.view.wind
    if (!k.lock && keys.steer === 0 && s.view.round === 3 && s.view.following && !c.p && !c.g) {
      let drift: number = s.view.wind
      if (s.view.pull >= 0) drift = s.view.pull >= OX_PULL_F - eye ? -lastBlowWind : 0
      const exNow = s.view.echoX + drift * eye
      if (Math.abs(exNow - c.mid) < 48) d = Math.abs(exNow - c.mid) > 2 ? Math.sign(exNow - c.mid) : 0
    }
    options.trace?.(dodge.t, s.view, keys, dodge, { mid: c.mid, feet: c.feet, grounded: c.g, onEcho: c.p, vy: c.vy }, k)
    const jump = keys.jump || k.jump
    const press = keys.press || (k.jump && !k.was)
    const input: SimInput = { ...IDLE, left: d < 0, right: d > 0, sprint: k.run && d !== 0, jump, jumpPressed: press, echoPressed: k.echo }
    stepSim(sim, input)
    options.record?.push(input)
    k.was = jump
    k.echo = false
    t += 1
    snap()
    const seenNow = seen().view.wind
    if (seenNow !== seenWind) {
      seenWind = seenNow
      seenWindAt = t
    }
  }
  // The start place, then wait out the clock there with the cue dodge (the route's own start).
  if (options.x !== undefined || options.h !== undefined) {
    const h = options.h ?? 14
    const p = sim.player
    p.h = h
    sim.power = h > 14 ? 'super' : 'small'
    p.x = (options.x ?? OX_SPAWN_X) - PLAYER_W / 2
    p.y = OX_FLOOR_Y - h
    p.vx = 0
    p.vy = 0
    p.grounded = true
    hist.length = 0
    snap()
    seenWind = hist[0].view.wind
    seenWindAt = 0
  }
  const steerNow = (x: number, slack: number): number => {
    const c = cur()
    const d = x - c.mid
    const w = d - (c.vx * Math.abs(c.vx)) / 0.18
    return Math.abs(w) > slack ? Math.sign(w) : 0
  }
  const pickSide = (s: Frame): -1 | 0 | 1 => {
    const lit = s.view.lit
    if (lit[0] && lit[1]) return s.view.round === 3 ? (cur().mid < M ? 0 : 1) : -1
    return lit[0] ? 0 : 1
  }
  // The clock wait: he walks to the safe place beside the grate and waits there, dodging by the cues.
  const waitAt = options.clock ?? 0
  for (let i = 0; i < waitAt; i++) {
    const s = seen()
    const home = cur().mid < M ? M - (s.view.round === 2 ? 22 : 42) : M + (s.view.round === 2 ? 22 : 42)
    k.d = steerNow(home, 5)
    k.run = Math.abs(cur().mid - home) > 60
    k.jump = s.view.round === 2 && s.view.blade === 'out' && Math.abs(cur().mid - M) > 110 && cur().g
    tick()
  }
  if (options.still === true) {
    // The stationary control draws the same reaction jitter as the route, one draw per run.
    react = jitter ? around(react0, 7) : react0
    while (t < limit && sim.deaths === 0) {
      k.jump = false
      k.d = 0
      k.run = false
      tick()
    }
    return { won: sim.deaths === 0, deaths: sim.deaths, frames: t, casts: 0, roundsWon: st.roundsWon }
  }
  while (!end()) {
    k.phase = 'wait'
    react = jitter ? around(react0, 7) : react0
    let side = pickSide(seen())
    const roundAt = seen().view.round
    let sign = -1
    const t0 = t
    const wait = react + Math.floor(rnd() * 25) - 12
    // The cast: jump towards the grate, leave the Echo at the apex, land on it.
    const hold = jitter ? around(options.air ?? 26, 4) : (options.air ?? 26)
    while (!end() && t - t0 < 900) {
      const s = seen()
      const r = s.view.round
      if (r !== roundAt && r === 3 && side < 0) side = pickSide(s)
      const near = r === 2 ? 22 : 42
      const home = cur().mid < M ? M - near : M + near
      const airborne = dodge.hold > 0 || dodge.hopAir >= 0
      const there = Math.abs(cur().mid - home) < 6 && (cur().g || airborne)
      const want = side < 0 ? 0 : side === 0 ? -1 : 1
      const wind = s.view.wind
      if (wind !== 0) blowing = wind
      // The player's own count of the wind it has seen: ticks since the seen view first showed the
      // wind blowing this way. The lever stands at the wind's side for the blow's first half and
      // swings across in the second; `windAge` is the player's own observation, not the clock's phase.
      const windAge = t - seenWindAt
      const going = wind > 0 && s.view.lever < 0.98 ? -1 : wind < 0 && s.view.lever > -0.98 ? 1 : 0
      const now =
        want === 0
          ? r === 3 || s.view.lever < 0.98
          : r === 3 && move !== 'old'
            ? (wind === 0 && blowing === want) || (wind === -want && windAge < OX_R3_CAST_F)
            : going !== 0 && going === want
      if (now && sign < 0) sign = t
      if (!now) sign = -1
      // Round 3's wrong-wind window: the Echo must be left early enough to reach its ride height
      // with OX_LOOK_F blowing frames to spare, so the ox looks at it in this wind (not the next).
      const fits = want === 0 || r !== 3 || move === 'old' || wind === 0 || windAge + hold + 1 <= OX_R3_CAST_F
      if (there && sign >= 0 && t - sign >= wait - eye && fits) break
      // His own place and speed are felt at once: only the room is seen `eye` frames late. On an
      // Echo while a floor beat is up, he stays on it: the band is on the floor and the Echo is above it.
      const beatOn = dodge.jumpBlow >= 0 && t <= dodge.jumpBlow + OX_SLAM_BLOW_F
      k.d = cur().p && beatOn ? 0 : there ? 0 : steerNow(home, 5)
      k.run = Math.abs(cur().mid - home) > 60
      k.jump = r === 2 && s.view.blade === 'out' && Math.abs(s.mid - M) > 110 && cur().g
      tick()
    }
    if (t - t0 >= 900) break
    casts += 1
    k.phase = 'cast'
    k.lock = true
    for (let i = 0; i < hold; i++) {
      k.jump = true
      k.d = Math.abs(cur().mid - M) < 60 ? steerNow(M, 5) : 0
      k.run = false
      tick()
    }
    k.echo = true
    tick()
    k.lock = false
    for (let i = 0; i < 20 && !cur().p; i++) {
      k.jump = false
      k.d = 0
      tick()
    }
    // The ride: stay over the Echo until it is near the aimed generator at its ride height with its
    // lid open, then leap; a hop over the steam keeps him over the Echo while he is in the air.
    k.phase = 'ride'
    let ready = -1
    const need = jitter ? around(react0 * 0.7, 5) : react0 * 0.7
    for (let onEcho = 0; onEcho < 600 && (cur().p || !cur().g); onEcho++) {
      const s = seen()
      const c = cur()
      const sd: 0 | 1 = side === -1 ? (c.mid < M ? 0 : 1) : side
      const near = Math.abs(GX[sd] - c.mid) < 76 && c.feet < 97 && (s.view.round !== 3 || s.view.echoY <= OX_RIDE_TOP_Y)
      if (near && s.view.lit[sd] && s.view.open[sd]) {
        if (ready < 0) ready = t
      } else ready = -1
      if (ready >= 0 && t - ready >= need - eye) {
        k.phase = 'leap'
        const lamps = st.hits
        const jh = jitter ? around(28, 4) : 28
        k.lock = true
        for (let j = 0; j < 70; j++) {
          k.jump = j < jh
          k.d = steerNow(GX[sd], 5)
          tick()
          if (st.hits !== lamps || (j > 5 && cur().g)) break
        }
        k.lock = false
        k.jump = false
        break
      }
      k.jump = false
      k.d = 0
      tick()
    }
    // Back to the floor: a bounce off a generator may land him on the Echo again, so walk off it too
    // — unless a floor beat is up, when the Echo above the band is the safe place to wait it out.
    for (let i = 0; i < 90 && (!cur().g || cur().p); i++) {
      k.jump = false
      k.d = cur().p ? 0 : steerNow(cur().mid < M ? 140 : 244, 5)
      tick()
    }
  }
  return { won: won(), deaths: sim.deaths, frames: t, casts, roundsWon: st.roundsWon }
}
