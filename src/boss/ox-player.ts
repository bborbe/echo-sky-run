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
  OX_MIDDLE_X,
  OX_RIDE_TOP_Y,
  OX_SLAM_BLOW_F,
  OX_SLAM_HALF_W,
  OX_SLAM_R1_WINDUP,
  OX_SLAM_R2_WINDUP,
  OX_SLAM_R3_WINDUP,
  OX_SLAM_WINDUP_F,
  OX_STRIP_X0,
  OX_STRIP_X1,
  oxLidOpen,
  oxLastWind,
  oxView,
  oxWind,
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

/** The scripted player: waits, casts, rides, leaps, walks back, until two hits or `limit`. */
export function playOx(options: OxPlayOptions): OxPlayResult {
  const react = options.react ?? 36
  const air = options.air ?? 14
  const mode = options.mode ?? 'normal'
  const limit = options.limit ?? 3600
  const rnd = options.rnd ?? seeded(4242)
  const round = options.round ?? 1
  const sim = oxSim({ x: options.x, h: options.h, clock: options.clock, keepSpawn: options.keepSpawn, round })
  const state = oxField(sim).state
  let t = 0
  let tries = 0
  let stuck = false
  let winFrame = -1
  const deathFrames: number[] = []
  let deathsSeen = 0
  const waits: number[] = []
  const startWon = state.roundsWon
  const targetWon = options.fight === true ? 3 : startWon + 1
  const totalHits = (): number => state.roundsWon * OX_HITS_TO_WIN + state.hits
  const mid = (): number => sim.player.x + PLAYER_W / 2
  const feet = (): number => sim.player.y + sim.player.h
  // The attack: the player's own count of the round's frames and its dodge, fed only by the view.
  let view = oxView(state)
  const sight = oxSightStart(view)
  const dodge = newOxDodge()
  const step = (inp: Partial<SimInput>): void => {
    const p = sim.player
    oxDodgeStep(view, sight, { mid: p.x + PLAYER_W / 2, feet: p.y + p.h, grounded: p.grounded, onEcho: p.onPlatform, echoTop: p.y + p.h, vy: p.vy }, dodge, react)
    const dodgeKeys: Partial<SimInput> = dodge.hold > 0 || dodge.press ? { jump: true, jumpPressed: dodge.press } : {}
    const steered: Partial<SimInput> = dodge.steer === 0 ? {} : { left: dodge.steer < 0, right: dodge.steer > 0 }
    const input: SimInput = { ...IDLE, ...dodgeKeys, ...inp, ...steered, jump: inp.jump === true || dodgeKeys.jump === true, jumpPressed: inp.jumpPressed === true || dodgeKeys.jumpPressed === true }
    stepSim(sim, input)
    options.record?.push(input)
    t += 1
    view = oxView(state)
    oxSightStep(sight, view)
    if (winFrame < 0 && state.roundsWon >= targetWon) winFrame = t
    if (sim.deaths > deathsSeen) {
      deathsSeen = sim.deaths
      deathFrames.push(t)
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
  const cast = (): boolean => {
    for (let i = 0; i < air; i++) step({ jump: true, jumpPressed: i === 0, ...(Math.abs(mid() - OX_MIDDLE_X) < 60 ? toward(OX_MIDDLE_X) : {}) })
    step({ echoPressed: true })
    for (let i = 0; i < 20; i++) {
      if (sim.player.onPlatform) return true
      step({})
    }
    return sim.player.onPlatform
  }
  const leap = (side: number): boolean => {
    const n = state.roundsWon * OX_HITS_TO_WIN + state.hits
    for (let i = 0; i < 70; i++) {
      step({ jump: i < 28, jumpPressed: i === 0, ...toward(OX_GEN_X[side]) })
      if (state.roundsWon * OX_HITS_TO_WIN + state.hits > n) return true
      if (i > 5 && sim.player.grounded) return false
    }
    return false
  }
  /** True when the first cast of a bad-side run is the wrong-wind one. */
  let wrongCast = mode === 'bad-side'
  const target = options.target ?? 1
  while (state.roundsWon < targetWon && t < limit) {
    // The side to aim at: the one still lit; with neither hit yet, round 3 picks the side of the room
    // he is on (the new move waits for the wrong wind for it), rounds 1 and 2 take either at the leap.
    // The wait can span the pause into the next round: when the round changes, the side is picked
    // again for the round that is now running (round 3's side comes from where he stands then).
    const pickSide = (): -1 | 0 | 1 => (state.hits === 0 ? (state.round === 3 ? (mid() < OX_MIDDLE_X ? 0 : 1) : -1) : state.lit[0] ? 0 : 1)
    let side: -1 | 0 | 1 = pickSide()
    let aim: -1 | 0 | 1 = side >= 0 ? side : wrongCast ? target : -1
    const round0 = state.round
    let seen = -1
    const t0 = t
    // Reaction jitter, as the model's: 36 or 60 frames, ±12.
    let wait = react + Math.floor(rnd() * 25) - 12
    if (mode === 'late') wait = 90 - react
    while (t - t0 < 900) {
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
        step(Math.abs(mid() - home) < 6 && sim.player.grounded ? {} : steer(home))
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
            ? (oxWind(state.frames) === 0 && oxLastWind(state.frames) === want) || (oxWind(state.frames) === -want && tt < OX_R3_CAST_F)
            : oxLastWind(state.frames) === -want && tt >= OX_BLOW_F - OX_LEVER_F
      // The bad-side player's first cast goes into the wrong wind: it blows away from the side he aims at.
      const wrong = wrongCast && (target === 0 ? oxWind(state.frames) === 1 : oxWind(state.frames) === -1)
      const now = wrong ? true : sign
      if (now && seen < 0) seen = t
      if (!now) seen = -1
      if (there && seen >= 0 && t - seen >= wait) break
      step(there ? {} : r === 2 ? steer(home) : toward(home))
    }
    if (t - t0 >= 900) stuck = true
    waits.push(t - t0)
    tries += 1
    const first = wrongCast
    wrongCast = false
    if (!cast()) {
      for (let i = 0; i < 60; i++) step({})
      continue
    }
    let ready = -1
    // The ride holds while he stands on the Echo and while he hops over the steam and lands back on it.
    for (let onEcho = 0; onEcho < 600 && (sim.player.onPlatform || dodge.hop >= 0); onEcho++) {
      const s: 0 | 1 = aim === -1 ? (mid() < OX_MIDDLE_X ? 0 : 1) : aim
      const near = Math.abs(OX_GEN_X[s] - mid()) < 76 && feet() < 97
      if (near && state.lit[s] && oxLidOpen(state.frames, s)) {
        if (ready < 0) ready = t
      } else ready = -1
      if (ready >= 0 && t - ready >= (first ? 0 : react)) {
        leap(s)
        break
      }
      // A hop over the strip: stay over the Echo while in the air (plain steering: the Echo's drift
      // is already in his speed, so no braking).
      step(sim.player.onPlatform ? {} : steer(view.echoX))
    }
    for (let i = 0; i < 90 && !sim.player.grounded; i++) step(toward(mid() < OX_MIDDLE_X ? 140 : 244))
  }
  return {
    sim,
    won: state.roundsWon >= targetWon,
    hits: totalHits(),
    frames: t,
    tries,
    stuck,
    winFrame,
    deaths: sim.deaths,
    deathFrames,
    roundsWon: state.roundsWon,
    waits,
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
