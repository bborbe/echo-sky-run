// The Stormwright's wind fight: the clock, the lids, the lever, the hits and clangs, the death, the
// arena's solids, the generator's look, and that picture and rule agree at every frame — and round
// 3's answer, the look at the Echo up in the fan wind, the haul, the pull pose and the copy.

import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { respawnPlayer, stepSim, type SimInput } from '../game/sim.ts'
import { simRulesFor } from '../levels/sim-rules.ts'
import { findTestRoom } from '../levels/test-rooms.ts'
import { fanDirection, fanTravel } from '../game/forces.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { PLAYER_W } from '../physics/constants.ts'
import { WARP_HOLD_F } from '../echo/echo.ts'
import { drawOx, drawOxHint, drawOxLamps } from '../render/ox-draw.ts'
import { OX_INK, oxKnob } from '../render/art/ox.ts'
import { oxHaul, oxPose, oxSlamHand } from '../render/ox-draw.ts'
import { fanLook, fanSays } from '../render/tempest-draw.ts'
import { SoundWatcher } from '../audio/events.ts'
import { oxSounds } from '../audio/ox-sounds.ts'
import type { SoundEvent } from '../audio/recipes.ts'
import { DEATH_HOLD_F, Juice, SHAKE_F, type StepFacts } from '../render/juice.ts'
import { fistsJuice } from '../render/fists-juice.ts'
import {
  OX_BELT_PIP_PX_F,
  OX_BELT_STOP_F,
  OX_BLADE_BOXES,
  OX_BLADE_H,
  OX_BLADE_INSET,
  OX_BLADE_PERIOD_F,
  OX_BLOW_F,
  OX_BUMP_VX,
  OX_BUMP_VY,
  OX_COAST_F,
  OX_CYCLE_F,
  OX_FIRST_BLADE_F,
  OX_HINT_AFTER_F,
  OX_HINT_CAST_FEET_Y,
  OX_HINT_CAST_P,
  OX_HINT_F,
  OX_HINT_JUMP_F,
  OX_HINT_JUMP_HOLD_F,
  OX_HINT_LEAP_DRIFT,
  OX_HINT_WIND_P,
  OX_HIT_POSE_F,
  OX_ECHO_RISE_PX_F,
  oxEchoRise,
  OX_SLAM_BLOW_F,
  OX_SLAM_H,
  OX_SLAM_HALF_W,
  OX_SLAM_HEADS_UP_F,
  OX_SLAM_MAX_X,
  OX_SLAM_MIN_X,
  OX_SLAM_R1_WINDUP,
  OX_SLAM_R2_WINDUP,
  OX_SLAM_R3_WINDUP,
  OX_SLAM_TOP_Y,
  OX_SLAM_WINDUP_F,
  OX_STRIP_FROM_F,
  OX_STRIP_TO_F,
  OX_STRIP_X0,
  OX_STRIP_X1,
  OX_STRIP_Y0,
  OX_STRIP_Y1,
  oxSlamBlowing,
  oxSlamHeadsUpAt,
  oxSlamHits,
  oxSlamWindupAt,
  oxStripHits,
  OX_FAN_CLOCK,
  OX_FLOOR_Y,
  OX_GEN_REACH,
  OX_GEN_TOP_Y,
  OX_GEN_X,
  OX_HALF_F,
  OX_HITS_TO_WIN,
  OX_LAND_SLOP,
  OX_LEVER_F,
  OX_LAMPS,
  OX_LOOK_F,
  OX_MIDDLE_X,
  OX_PULL_F,
  OX_PAUSE_F,
  OX_RIDE_TOP_Y,
  OX_ROOM_W,
  OX_ROOF,
  OX_STILL_F,
  OX_THROW_VX,
  OX_THROW_VY,
  advanceOx,
  createOxState,
  oxBeltsFlipped,
  oxBeltsOutAt,
  oxBeltsStoppedAt,
  oxBeltDirAt,
  oxLever,
  oxLidCoasting,
  oxBump,
  oxDefeated,
  oxLamps,
  oxLidGlow,
  oxLidOpen,
  oxStartRound,
  oxStrike,
  oxView,
  oxWatch,
  oxWind,
  respawnOx,
  type OxState,
} from './ox.ts'
import type { OxField } from './ox-field.ts'
import { OX_ENDING, OX_ENDING_F, OX_ENDING_SKIP_F, OX_ENTRANCE, OX_ENTRANCE_F } from './ox-show.ts'
import { OX_SPAWN_X, IDLE, newOxDodge, oxDodgeStep, oxField, oxSim, oxSightStart, oxSightStep, oxWindWait, playOx, seeded } from './ox-player.ts'
import { newOxDeathFlash, oxDrawView, oxHoldTick, oxJuice, oxStepJuice } from '../render/ox-juice.ts'
import { OX_SLAM_SHAKE_F } from '../render/juice.ts'

const ROOM = findTestRoom('test-stormwright')
const MAP = parseLevel(ROOM?.rows ?? [])

/**
 * A test player that only dodges the Stormwright's aimed fist slam and steam strip (keys only, no
 * reaction time): the dodge reads the view (`oxView`) and counts the round's frames. One call is
 * one fixed step; `extra` adds the test's own keys.
 */
function dodger(sim: ReturnType<typeof oxSim>): (extra?: Partial<SimInput>) => void {
  const state = oxField(sim).state
  let view = oxView(state)
  const sight = oxSightStart(view)
  const dodge = newOxDodge()
  return (extra: Partial<SimInput> = {}) => {
    const p = sim.player
    oxDodgeStep(view, sight, { mid: p.x + PLAYER_W / 2, feet: p.y + p.h, grounded: p.grounded, onEcho: p.onPlatform, echoTop: p.y + p.h, vy: p.vy }, dodge, 0)
    const dk: Partial<SimInput> = dodge.hold > 0 || dodge.press ? { jump: true, jumpPressed: dodge.press } : {}
    const st: Partial<SimInput> = dodge.steer === 0 ? {} : { left: dodge.steer < 0, right: dodge.steer > 0 }
    stepSim(sim, { ...IDLE, ...dk, ...extra, ...st, jump: extra.jump === true || dk.jump === true, jumpPressed: extra.jumpPressed === true || dk.jumpPressed === true })
    view = oxView(state)
    oxSightStep(sight, view)
  }
}

/** The old, level-wide fan clock, exactly as it was before the boss could own one. */
function oldFanDirection(frame: number, dir: 1 | -1): -1 | 0 | 1 {
  const t = (((frame % 240) + 240) % 240)
  if (t < 90) return dir
  if (t < 120) return 0
  if (t < 210) return -dir as 1 | -1
  return 0
}

describe('the fan clock in every other level', () => {
  it('is exactly what it was: 90 right, 30 still, 90 left, 30 still, on every frame', () => {
    for (let f = -480; f <= 720; f++) {
      expect(fanDirection(f, 1), `frame ${f}`).toBe(oldFanDirection(f, 1))
      expect(fanDirection(f, -1), `frame ${f}`).toBe(oldFanDirection(f, -1))
    }
    // The air's travel is unchanged too: one px a blowing frame, still in the still time, back in the second half.
    for (let f = 0; f < 480; f++) {
      const t = f % 240
      const old = t < 90 ? t : t < 120 ? 90 : t < 210 ? 90 - (t - 120) : 0
      expect(fanTravel(f, 1) === old, `travel ${f}`).toBe(true)
      expect(fanTravel(f, -1) === (old === 0 ? 0 : -old), `travel left ${f}`).toBe(true)
    }
  })
})

describe('the ox owns the wind clock', () => {
  it('blows right 120 f, still 30, left 120, still 30, and nothing else', () => {
    for (let f = 0; f < OX_CYCLE_F; f++) {
      const want = f < OX_BLOW_F ? 1 : f < OX_HALF_F ? 0 : f < OX_HALF_F + OX_BLOW_F ? -1 : 0
      expect(oxWind(f), `frame ${f}`).toBe(want)
      expect(fanDirection(f, 1, OX_FAN_CLOCK), `frame ${f}`).toBe(want)
    }
    expect(OX_BLOW_F).toBe(120)
    expect(OX_STILL_F).toBe(30)
  })

  it('opens the lid on the side it blows at, keeps it up 45 f after the turn and flickers then', () => {
    for (let f = 0; f < OX_CYCLE_F; f++) {
      // Right: the wind blows at it 0-119, still 120-149, coast 150-194, shut from 195.
      expect(oxLidOpen(f, 1), `right frame ${f}`).toBe(f < 195)
      // Left: coast from the last cycle 0-44, shut 45-149, wind 150-269 and coast 270-299.
      expect(oxLidOpen(f, 0), `left frame ${f}`).toBe(f < 45 || f >= 150)
      // Coasting exactly in the 45 f after the turn away: right 150-194, left 0-44.
      expect(oxLidCoasting(f, 1), `right coast ${f}`).toBe(f >= 150 && f < 195)
      expect(oxLidCoasting(f, 0), `left coast ${f}`).toBe(f < 45)
      // Flickering only while coasting: the glow shows and hides in turns.
      expect(oxLidGlow(f, 1), `right glow ${f}`).toBe(oxLidOpen(f, 1) && !(oxLidCoasting(f, 1) && Math.floor(f / 4) % 2 === 1))
      expect(oxLidGlow(f, 0), `left glow ${f}`).toBe(oxLidOpen(f, 0) && !(oxLidCoasting(f, 0) && Math.floor(f / 4) % 2 === 1))
    }
    // In the coast the glow is not constant: it flickers.
    const coast = Array.from({ length: 45 }, (_, i) => oxLidGlow(150 + i, 1))
    expect(coast.some(Boolean)).toBe(true)
    expect(coast.some((g) => !g)).toBe(true)
  })

  it('starts the lever swinging 60 f before the wind stops, and reaches the other side at the stop', () => {
    // Right wind stops at 120: the lever leaves the right at 60, arrives left at 120.
    expect(oxLever(0)).toBe(1)
    expect(oxLever(OX_BLOW_F - OX_LEVER_F - 1)).toBe(1)
    expect(oxLever(OX_BLOW_F - OX_LEVER_F + 1)).toBeLessThan(1)
    expect(oxLever(OX_BLOW_F)).toBe(-1)
    // Left wind stops at 270: the lever leaves the left at 210, arrives right at 270.
    expect(oxLever(OX_HALF_F + OX_BLOW_F - OX_LEVER_F - 1)).toBe(-1)
    expect(oxLever(OX_HALF_F + OX_BLOW_F - OX_LEVER_F + 1)).toBeGreaterThan(-1)
    expect(oxLever(OX_HALF_F + OX_BLOW_F)).toBe(1)
    // The sign — the lever leaving the old side — stands 90 f before the new wind.
    expect(OX_HALF_F - OX_LEVER_F).toBe(90)
  })

  it('draws the lever as one machine with the fans: the knob goes over with it, and the shafts and the chain to the fans turn with it', () => {
    const drawn = (frames: number): { x: number; y: number; w: number; h: number; ink: string }[] => {
      const state = createOxState()
      state.frames = frames
      const out: { x: number; y: number; w: number; h: number; ink: string }[] = []
      const ctx = {
        fillStyle: '',
        globalAlpha: 1,
        fillRect(x: number, y: number, w: number, h: number) {
          out.push({ x, y, w, h, ink: String((this as unknown as { fillStyle: string }).fillStyle) })
        },
        beginPath() {},
        moveTo() {},
        lineTo() {},
        closePath() {},
        fill() {},
      } as unknown as CanvasRenderingContext2D
      drawOx(ctx, oxView(state), 192, 194)
      return out
    }
    const right = drawn(10) // the lever at the right
    const left = drawn(160) // the lever at the left
    // The orange hubs sit at the two wall fans' centres (10, 80) and (358, 80), the knob's own orange.
    for (const [name, rs] of [['right', right], ['left', left]] as const) {
      expect(rs.some((r) => r.ink === '#F07A2A' && r.x === 7 && r.y === 77 && r.w === 6 && r.h === 6), `${name} left hub`).toBe(true)
      expect(rs.some((r) => r.ink === '#F07A2A' && r.x === 355 && r.y === 77 && r.w === 6 && r.h === 6), `${name} right hub`).toBe(true)
    }
    // The knob goes from one side of him to the other with the lever, and nothing of it is left where it was.
    const knob = (rs: typeof right, side: 1 | -1): number => {
      const at = oxKnob(side)
      return rs.filter((r) => r.ink === OX_INK.knob && Math.abs(r.x + r.w / 2 - at.x) <= 9 && Math.abs(r.y - at.y) <= 9).reduce((n, r) => n + r.w, 0)
    }
    expect(knob(right, 1), 'knob right').toBeGreaterThan(80)
    expect(knob(left, -1), 'knob left').toBeGreaterThan(80)
    expect(knob(right, -1), 'no knob left while the lever is right').toBe(0)
    expect(knob(left, 1), 'no knob right while the lever is left').toBe(0)
    // The shafts beside the fans and the chain between them move while the lever does, and hold still with it.
    const drive = (rs: typeof right): string => rs.filter((r) => (r.ink === '#456E7E' || r.ink === '#2B4959') && r.h === 2).map((r) => `${r.x},${r.y}`).sort().join(' ')
    expect(drive(right).length, 'drive drawn').toBeGreaterThan(40)
    expect(drive(drawn(90)), 'the drive follows the lever').not.toBe(drive(right))
    expect(drive(drawn(20)), 'the drive stands while the lever does').toBe(drive(right))
  })
})

describe('picture and rule agree at every frame of his clock', () => {
  it('the view, the fan look and the rule say the same wind and the same lid on all 300 frames', () => {
    for (let f = 0; f < OX_CYCLE_F; f++) {
      const state = createOxState()
      state.frames = f
      const view = oxView(state)
      const wind = fanDirection(f, 1, OX_FAN_CLOCK)
      expect(view.wind, `frame ${f}`).toBe(wind)
      expect(fanSays(f, 1, OX_FAN_CLOCK).now, `frame ${f}`).toBe(wind)
      const look = fanLook(f, 1, OX_FAN_CLOCK)
      expect(look.now, `frame ${f}`).toBe(wind)
      // The drawn streaks point the wind's way while it blows; while it stands still they hang the old
      // way, and in the last 15 f of the still they already point the way it blows next.
      if (wind !== 0) expect(look.way, `frame ${f}`).toBe(wind)
      else if (look.turning) expect(look.way, `frame ${f}`).toBe(fanSays(f, 1, OX_FAN_CLOCK).next)
      else expect(look.way, `frame ${f}`).toBe(-fanSays(f, 1, OX_FAN_CLOCK).next as 1 | -1)
      for (const side of [0, 1]) {
        expect(view.open[side], `open ${side} frame ${f}`).toBe(oxLidOpen(f, side))
        expect(view.glow[side], `glow ${side} frame ${f}`).toBe(oxLidGlow(f, side))
        expect(view.arrow[side], `arrow ${side} frame ${f}`).toBe(oxLidOpen(f, side) && view.lit[side])
        // Under the wind the glow is steady; only in the 45 f coast does it flicker.
        if (!oxLidCoasting(f, side)) expect(view.glow[side], `glow ${side} frame ${f}`).toBe(view.open[side])
      }
    }
  })

  it('the real room reads the same clock the rule does on every frame of a cycle, all three rounds', () => {
    // The scripted player wins the whole fight; replay his keys and read both clocks on every step.
    const inputs: SimInput[] = []
    const played = playOx({ x: OX_SPAWN_X, h: 14, clock: 0, air: 14, react: 36, keepSpawn: true, fight: true, rnd: seeded(1), limit: 8000, record: inputs })
    expect(played.won).toBe(true)
    const sim = oxSim({ keepSpawn: true })
    const boss = oxField(sim)
    const rounds = new Set<number>()
    for (let f = 0; f < inputs.length; f++) {
      stepSim(sim, inputs[f])
      const ox = boss.status().ox
      const clock = boss.fanClock
      expect(clock, `frame ${f}`).toBeDefined()
      rounds.add(boss.state.round)
      const ruleFrame = boss.state.frames
      expect(fanDirection(sim.frames, 1, clock!), `sim frame ${f} round ${boss.state.round}`).toBe(fanDirection(ruleFrame, 1, OX_FAN_CLOCK))
      // Once the sixth hit lands the fans run down: the drawn wind is 0, the rule's clock stands.
      expect(ox?.wind, `ox frame ${f} round ${boss.state.round}`).toBe(ox?.defeated ? 0 : fanDirection(ruleFrame, 1, OX_FAN_CLOCK))
      const awake = !oxDefeated(boss.state) && boss.state.pauseF < 0
      for (const side of [0, 1] as const) {
        expect(ox?.open[side], `${side === 0 ? 'left' : 'right'} lid ${f} round ${boss.state.round}`).toBe(awake && boss.state.lit[side] && boss.state.shut !== side && oxLidOpen(ruleFrame, side))
      }
    }
    expect([...rounds].sort()).toEqual([1, 2, 3])
  })

  it('draws the red arrow over the open generator only, at every frame', () => {
    const redAt = (f: number): [boolean, boolean] => {
      const state = createOxState()
      state.frames = f
      const view = oxView(state)
      const rects: { x: number; y: number; w: number; h: number; ink: string }[] = []
      const ctx = {
        fillStyle: '',
        globalAlpha: 1,
        fillRect(x: number, y: number, w: number, h: number) {
          rects.push({ x, y, w, h, ink: String((this as unknown as { fillStyle: string }).fillStyle) })
        },
        beginPath() {},
        moveTo() {},
        lineTo() {},
        closePath() {},
        fill() {},
      } as unknown as CanvasRenderingContext2D
      drawOx(ctx, view, 192, 194)
      const near = (side: number): boolean => rects.some((r) => r.ink === '#E03A2A' && Math.abs(r.x + r.w / 2 - OX_GEN_X[side]) < 10)
      return [near(0), near(1)]
    }
    for (let f = 0; f < OX_CYCLE_F; f++) {
      const view = oxView({ ...createOxState(), frames: f })
      expect(redAt(f), `frame ${f}`).toEqual([view.arrow[0], view.arrow[1]])
    }
  })

  it('draws six lamps in the floor under the grate, one per hit', () => {
    const lenses = (hits: number): { lit: number; unlit: number } => {
      const state = createOxState()
      state.hits = hits
      const rects: { x: number; y: number; w: number; h: number; ink: string }[] = []
      const ctx = {
        fillStyle: '',
        globalAlpha: 1,
        fillRect(x: number, y: number, w: number, h: number) {
          rects.push({ x, y, w, h, ink: String((this as unknown as { fillStyle: string }).fillStyle) })
        },
      } as unknown as CanvasRenderingContext2D
      drawOxLamps(ctx, oxView(state))
      const lens = rects.filter((r) => r.w === 7 && r.h === 3 && r.y === OX_FLOOR_Y + 3)
      return { lit: lens.filter((r) => r.ink === '#FFD27A').length, unlit: lens.filter((r) => r.ink === '#5F7F8E').length }
    }
    expect(OX_LAMPS).toBe(6)
    // Six lamps, every one a glass in a brass socket: lit lamps warm, the rest cold grey glass.
    expect(lenses(0)).toEqual({ lit: 0, unlit: 6 })
    expect(lenses(1)).toEqual({ lit: 1, unlit: 5 })
    expect(lenses(2)).toEqual({ lit: 2, unlit: 4 })
  })
})

describe('the room', () => {
  it('is one screen of 24 x 14 tiles: belts inwards, fan air wall to wall, the updraft over the grate', () => {
    const rows = ROOM?.rows ?? []
    expect(rows).toHaveLength(14)
    expect(rows[0]).toHaveLength(24)
    expect(rows[4]).toBe('#' + 'E'.repeat(22) + '#')
    expect(rows[5]).toBe('#' + 'E'.repeat(22) + '#')
    // Updraft over the grate: cols 10-13 (x 160-224) from row 6 down to the floor; the spawn stands in its last row.
    for (let r = 6; r <= 11; r++) expect(rows[r].slice(10, 14), `row ${r}`).toBe('^^^^')
    expect(rows[12].slice(10, 14)).toBe('^S^^')
    // Floor row 13: belts inwards on both sides, solid under the grate.
    expect(rows[13]).toBe('#' + '>'.repeat(8) + '#'.repeat(6) + '<'.repeat(8) + '#')
    expect(rows[0][22]).toBe('F')
    expect(rows[12][11]).toBe('S')
    expect(MAP.cols).toBe(24)
    expect(MAP.rows).toBe(14)
  })

  it('adds only the roof as a solid: nothing else stands between Pip and a generator', () => {
    const sim = oxSim({ x: OX_SPAWN_X })
    const boss = oxField(sim)
    const out: { x: number; y: number; w: number; h: number }[] = []
    boss.solidsFor?.(sim.player, out)
    expect(out).toHaveLength(1)
    expect(out[0]).toEqual(OX_ROOF)
    expect(out[0].y + out[0].h).toBe(0)
  })

  it('the roof in warpSolids changes nothing in 4-B: the recorded run and a warp under the roof', () => {
    const inputs: SimInput[] = []
    const played = playOx({ x: OX_SPAWN_X, h: 14, clock: 0, air: 14, react: 36, keepSpawn: true, fight: true, rnd: seeded(1), limit: 8000, record: inputs })
    expect(played.won).toBe(true)
    const normal = oxSim({ keepSpawn: true })
    const noRoof = oxSim({ keepSpawn: true })
    ;(noRoof.boss as { solidsFor?: unknown }).solidsFor = undefined
    for (const inp of inputs) {
      stepSim(normal, inp)
      stepSim(noRoof, inp)
    }
    expect([normal.goalReached, normal.deaths, normal.frames], 'the recorded run is identical without the roof solid').toEqual([
      noRoof.goalReached,
      noRoof.deaths,
      noRoof.frames,
    ])
    expect(oxField(normal).status().hp).toBe(oxField(noRoof).status().hp)
    expect(oxField(normal).state.hits).toBe(oxField(noRoof).state.hits)
    // A warp under the roof: the top edge is where the roof sits; the arrival is free in both.
    const warpWith = oxSim({ keepSpawn: true })
    const warpWithout = oxSim({ keepSpawn: true })
    ;(warpWithout.boss as { solidsFor?: unknown }).solidsFor = undefined
    for (const sim of [warpWith, warpWithout]) {
      ;(sim.rules as { warp?: boolean }).warp = true
      const p = sim.player
      p.x = 100
      p.y = OX_FLOOR_Y - p.h
      p.vx = 0
      p.vy = 0
      p.grounded = true
      sim.field.echoes.push({ x: 120, y: 14, prevX: 120, prevY: 14, w: 32, h: 4, life: 240 })
    }
    stepSim(warpWith, IDLE)
    stepSim(warpWithout, IDLE)
    expect(warpWith.warpSolids.some((b) => b.x === OX_ROOF.x && b.y === OX_ROOF.y && b.w === OX_ROOF.w && b.h === OX_ROOF.h), 'the roof is in warpSolids').toBe(true)
    expect(warpWithout.warpSolids.some((b) => b.x === OX_ROOF.x && b.y === OX_ROOF.y && b.w === OX_ROOF.w && b.h === OX_ROOF.h), 'without the roof solid').toBe(false)
    for (let f = 1; f <= WARP_HOLD_F + 1; f++) {
      stepSim(warpWith, { ...IDLE, echoHeldF: f })
      stepSim(warpWithout, { ...IDLE, echoHeldF: f })
    }
    expect([warpWith.warpFired, warpWith.warpRefused, warpWith.player.x, warpWith.player.y], 'the warp under the roof is the same with the roof in the list').toEqual([
      warpWithout.warpFired,
      warpWithout.warpRefused,
      warpWithout.player.x,
      warpWithout.player.y,
    ])
    expect(warpWith.warpFired, 'the warp under the roof happened').toBe(true)
  })

  it('seals the goal until two hits win the fight', () => {
    const sim = oxSim({ x: OX_SPAWN_X })
    const boss = oxField(sim)
    expect(boss.sealsGoal).toBe(true)
    expect(boss.defeated()).toBe(false)
    expect(sim.goalReached).toBe(false)
    expect(boss.status().hp).toBe(OX_HITS_TO_WIN * 3)
  })
})

/** Cast at the start and ride until the Echo is near `side`'s generator while it is open, then leap. */
function leapFrom(side: 0 | 1, h: number, startX: number, clock: number): { hit: boolean; clangs: number; frames: number } {
  const sim = oxSim({ x: startX, h, clock })
  const boss = oxField(sim)
  const state = boss.state
  let t = 0
  const step = (inp: Partial<SimInput>): void => {
    stepSim(sim, { ...IDLE, ...inp })
    t += 1
  }
  const mid = (): number => sim.player.x + PLAYER_W / 2
  const feet = (): number => sim.player.y + sim.player.h
  const toward = (x: number): Partial<SimInput> => {
    const d = x - mid()
    const want = d - (sim.player.vx * Math.abs(sim.player.vx)) / (2 * 0.09)
    return Math.abs(want) > 3 ? { left: want < 0, right: want > 0 } : {}
  }
  // Jump, leave the Echo, land on it.
  for (let i = 0; i < 14; i++) step({ jump: true, jumpPressed: i === 0, ...(Math.abs(mid() - OX_MIDDLE_X) < 60 ? toward(OX_MIDDLE_X) : {}) })
  step({ echoPressed: true })
  for (let i = 0; i < 20 && !sim.player.onPlatform; i++) step({})
  if (!sim.player.onPlatform) throw new Error('did not land on the Echo')
  // Ride until beside the generator and its lid open, then leap.
  for (let i = 0; i < 240; i++) {
    if (Math.abs(OX_GEN_X[side] - mid()) < 40 && feet() < 97 && oxLidOpen(state.frames, side)) {
      for (let k = 0; k < 70; k++) {
        step({ jump: k < 28, jumpPressed: k === 0, ...toward(OX_GEN_X[side]) })
        if (state.hits > 0) return { hit: true, clangs: state.clangs, frames: t }
        if (k > 5 && sim.player.grounded) break
      }
      break
    }
    step({})
    if (!sim.player.onPlatform) break
  }
  return { hit: state.hits > 0, clangs: state.clangs, frames: t }
}

describe('landing on a generator', () => {
  it('a leap from the riding Echo reaches each side, small and big, stopped by nothing', () => {
    for (const h of [14, 26]) {
      // Left: cast beside the grate on the left, during the right wind before the turn (clock 60).
      const left = leapFrom(0, h, 150, 60)
      expect(left.hit, `left h${h}`).toBe(true)
      expect(left.clangs, `left h${h}`).toBe(0)
      // Right: cast beside the grate on the right, at the sign of the right wind (clock 210).
      const right = leapFrom(1, h, 234, 210)
      expect(right.hit, `right h${h}`).toBe(true)
      expect(right.clangs, `right h${h}`).toBe(0)
    }
  })

  it('a landing on a shut generator clangs and pushes him towards the middle, unhurt', () => {
    // Right generator at clock 200: the wind is left, so the right lid is shut.
    const state = createOxState()
    state.frames = 200
    expect(oxLidOpen(state.frames, 1)).toBe(false)
    // Landing on the right generator from above.
    const px = OX_GEN_X[1] - 6
    const feet = 62
    const push = { vx: 0, vy: 0 }
    expect(oxStrike(state, px, feet - 14, 12, 14, true, 56)).toBe(false)
    expect(oxBump(state, px, feet - 14, 12, 14, true, 56, push)).toBe(true)
    expect(state.hits).toBe(0)
    expect(state.clangs).toBe(1)
    expect(state.lastBump).toBe('shut')
    // Pushed towards the middle: the right generator pushes left, the left one pushes right.
    expect(push.vx).toBeLessThan(0)
    expect(push.vy).toBeLessThan(0)
  })

  it('a landing on an open, lit generator is a hit; on a dark one it clangs', () => {
    const state = createOxState()
    state.frames = 10 // wind right: right lid open, left shut
    const px = OX_GEN_X[1] - 6
    expect(oxStrike(state, px, 62 - 14, 12, 14, true, 56)).toBe(true)
    expect(state.hits).toBe(1)
    expect(state.lit[1]).toBe(false)
    // The same side again, while its lid is still open: dark, so a clang, no second hit.
    const push = { vx: 0, vy: 0 }
    expect(oxStrike(state, px, 62 - 14, 12, 14, true, 56)).toBe(false)
    expect(oxBump(state, px, 62 - 14, 12, 14, true, 56, push)).toBe(true)
    expect(state.hits).toBe(1)
    expect(state.clangs).toBe(1)
    expect(state.lastBump).toBe('dark')
  })

  it('a clang throws its sparks at the generator it landed on: its middle and its top, both sides', () => {
    for (const side of [0, 1] as const) {
      // The side's generator shut: right at clock 200 (wind left), left at clock 60 (wind right).
      const clock = side === 1 ? 200 : 60
      const sim = oxSim({ x: OX_GEN_X[side], h: 14, clock })
      const boss = oxField(sim)
      sim.player.x = OX_GEN_X[side] - PLAYER_W / 2
      sim.player.y = OX_GEN_TOP_Y - 14 - 6
      sim.player.vx = 0
      sim.player.vy = 1
      sim.player.grounded = false
      const juice = new Juice()
      let before = boss.status()
      let clanged = false
      for (let f = 0; f < 30 && !clanged; f++) {
        stepSim(sim, IDLE)
        const after = boss.status()
        fistsJuice(juice, before, after)
        if (after.clangs! > (before.clangs ?? 0)) {
          clanged = true
          expect(after.cueX, `side ${side} cueX`).toBe(OX_GEN_X[side])
          expect(after.cueY, `side ${side} cueY`).toBe(OX_GEN_TOP_Y)
          const sparks = juice.particles.filter((p) => p.active && p.kind === 'spark')
          expect(sparks.length, `side ${side} sparks`).toBeGreaterThan(0)
          for (const p of sparks) {
            expect(Math.abs(p.x - OX_GEN_X[side]), `side ${side} spark x`).toBeLessThan(2)
            expect(Math.abs(p.y - OX_GEN_TOP_Y), `side ${side} spark y`).toBeLessThan(2)
          }
        }
        before = after
      }
      expect(clanged, `side ${side} clang`).toBe(true)
    }
  })

  it('a clang sounds once and a hit sounds once in the frame it lands', () => {
    const heard = (side: 0 | 1, clock: number): SoundEvent[][] => {
      const sim = oxSim({ x: OX_GEN_X[side], h: 14, clock })
      const boss = oxField(sim)
      sim.player.x = OX_GEN_X[side] - PLAYER_W / 2
      sim.player.y = OX_GEN_TOP_Y - 14 - 6
      sim.player.vx = 0
      sim.player.vy = 1
      sim.player.grounded = false
      const watcher = new SoundWatcher()
      const out: SoundEvent[][] = []
      for (let f = 0; f < 30; f++) {
        watcher.before(sim, IDLE)
        stepSim(sim, IDLE)
        out.push([...watcher.after(sim, IDLE)])
        if (boss.state.clangs > 0 || boss.state.hits > 0) break
      }
      expect(boss.state.clangs + boss.state.hits, `side ${side} landing`).toBe(1)
      return out
    }
    const clang = heard(1, 200).flat()
    expect(clang.filter((e) => e === 'ox-clang'), 'clang sound').toHaveLength(1)
    expect(clang.filter((e) => e === 'ox-hit'), 'no hit sound on a clang').toHaveLength(0)
    const hit = heard(1, 10).flat()
    expect(hit.filter((e) => e === 'ox-hit'), 'hit sound').toHaveLength(1)
    expect(hit.filter((e) => e === 'ox-clang'), 'no clang sound on a hit').toHaveLength(0)
  })

  it('only a falling crossing of the top counts: a ground-bound box or one below the top is no landing', () => {
    const state = createOxState()
    state.frames = 10
    expect(oxStrike(state, OX_GEN_X[1] - 6, 62 - 14, 12, 14, false, 56)).toBe(false)
    expect(oxStrike(state, OX_GEN_X[1] - 6, 100 - 14, 12, 14, true, 80)).toBe(false)
    // Beside the generator: not a landing either.
    expect(oxStrike(state, OX_GEN_X[1] + 20, 62 - 14, 12, 14, true, 56)).toBe(false)
    expect(state.hits).toBe(0)
  })

  it('lands anywhere the body overlaps the drawn generator: at each drawn edge, small and big, both sides; one px outside falls past', () => {
    // The drawn body is 36 wide (half 18); Pip is 12 wide (half 6). Edge = his middle 24 px from the generator's.
    for (const side of [0, 1] as const) {
      for (const h of [14, 26]) {
        for (const edge of [-1, 1] as const) {
          const middle = OX_GEN_X[side] + edge * 24
          const px = middle - 6
          const open = createOxState()
          open.frames = 10
          expect(oxStrike(open, px, 62 - h, 12, h, true, 56), `hit side ${side} h${h} edge ${edge}`).toBe(true)
          expect(open.hits).toBe(1)
          // One pixel outside the drawn edge: no landing at all — he falls past.
          const out = createOxState()
          out.frames = 10
          const outPx = px + edge
          expect(oxStrike(out, outPx, 62 - h, 12, h, true, 56), `outside side ${side} h${h} edge ${edge}`).toBe(false)
          const push = { vx: 0, vy: 0 }
          expect(oxBump(out, outPx, 62 - h, 12, h, true, 56, push), `outside bump side ${side} h${h} edge ${edge}`).toBe(false)
          expect(out.hits).toBe(0)
          expect(out.clangs).toBe(0)
        }
      }
    }
  })

  it('a dark side looks done at every frame: lid down, no glow, no arrow, smoke — clearly unlike a shut one', () => {
    for (let f = 0; f < OX_CYCLE_F; f++) {
      const state = createOxState()
      state.frames = f
      state.lit = [true, false]
      state.hits = 1
      const view = oxView(state)
      expect(view.open[1], `frame ${f}`).toBe(false)
      expect(view.glow[1], `frame ${f}`).toBe(false)
      expect(view.arrow[1], `frame ${f}`).toBe(false)
    }
    // Drawn: the dark side has no glow colour and no arrow, has smoke, and no upright lid; a merely shut
    // lit side has none of the smoke.
    const drawn = (lit: [boolean, boolean], frame: number): { inks: string[]; lidUp: boolean; smoke: boolean } => {
      const state = createOxState()
      state.frames = frame
      state.lit = lit
      const rects: { x: number; y: number; w: number; h: number; ink: string }[] = []
      const ctx = {
        fillStyle: '',
        globalAlpha: 1,
        fillRect(x: number, y: number, w: number, h: number) {
          rects.push({ x, y, w, h, ink: String((this as unknown as { fillStyle: string }).fillStyle) })
        },
        beginPath() {},
        moveTo() {},
        lineTo() {},
        closePath() {},
        fill() {},
      } as unknown as CanvasRenderingContext2D
      drawOx(ctx, oxView(state), 192, 194)
      const nearRight = rects.filter((r) => r.x >= OX_GEN_X[1] - 20 && r.x <= OX_GEN_X[1] + 20)
      return {
        inks: nearRight.map((r) => r.ink),
        // The open lid is a 36-wide brass panel standing above the body, unmistakable from the shut strip.
        lidUp: nearRight.some((r) => r.w === OX_GEN_REACH * 2 && r.h === 14 && r.y === OX_GEN_TOP_Y - 16),
        smoke: nearRight.some((r) => r.ink === '#B9B6AE'),
      }
    }
    // Frame 10: wind right, right side would be open; make it dark.
    const dark = drawn([true, false], 10)
    expect(dark.inks).not.toContain('#FFD27A')
    expect(dark.inks).not.toContain('#E03A2A')
    expect(dark.lidUp).toBe(false)
    expect(dark.smoke).toBe(true)
    // A shut but lit right side at frame 200 (wind left): lid down too, but no smoke.
    const shut = drawn([true, true], 200)
    expect(shut.lidUp).toBe(false)
    expect(shut.smoke).toBe(false)
    // An open lit side: upright lid, glow and arrow, no smoke.
    const open = drawn([true, true], 10)
    expect(open.lidUp).toBe(true)
    expect(open.inks).toContain('#FFD27A')
    expect(open.inks).toContain('#E03A2A')
    expect(open.smoke).toBe(false)
  })
})

describe('the scripted player (the full grids are in ox-search.slow.test.ts)', () => {
  it('wins round 1 from the far side of the grate, small and big', () => {
    for (const h of [14, 26]) {
      const r = playOx({ x: 40, h, clock: 0, air: 14, react: 36 })
      expect(r.won, `h${h}`).toBe(true)
      expect(r.hits).toBe(2)
      expect(r.stuck).toBe(false)
      // Two hits win round 1; the fight goes on to round 2, so the goal stays sealed.
      expect(r.roundsWon).toBe(1)
      expect(oxField(r.sim).defeated()).toBe(false)
      expect(r.sim.goalReached).toBe(false)
    }
  })

  it('wins the bad side and the late cast', () => {
    const bad = playOx({ x: 344, h: 14, clock: 80, air: 22, react: 36, mode: 'bad-side', target: 0 })
    expect(bad.won).toBe(true)
    expect(bad.stuck).toBe(false)
    const late = playOx({ x: 100, h: 14, clock: 160, air: 22, react: 60, mode: 'late' })
    expect(late.won).toBe(true)
    expect(late.stuck).toBe(false)
  })
})

describe('the round 2 scripted player and picture (full grid in ox-search.slow.test.ts)', () => {
  it('wins round 2 from the belt beside the grate, without a death', () => {
    const r = playOx({ x: 64, h: 14, clock: 0, air: 14, react: 36, round: 2 })
    expect(r.won).toBe(true)
    expect(r.deaths).toBe(0)
    expect(r.stuck).toBe(false)
  })

  it('draws the blades at the belt ends only while out or warning, and nothing in the other rounds', () => {
    const inks = (round: 1 | 2 | 3, beltF: number): string[] => {
      const state = createOxState()
      state.round = round
      state.beltF = beltF
      const rects: string[] = []
      const ctx = {
        fillStyle: '',
        globalAlpha: 1,
        fillRect() {
          rects.push(String((this as unknown as { fillStyle: string }).fillStyle))
        },
        beginPath() {},
        moveTo() {},
        lineTo() {},
        closePath() {},
        fill() {},
      } as unknown as CanvasRenderingContext2D
      drawOx(ctx, oxView(state), 192, 194)
      return rects
    }
    // Round 2: frame 239 out, 160 in, 220 warning.
    expect(inks(2, OX_FIRST_BLADE_F)).toContain('#AEB6BF')
    expect(inks(2, 160)).not.toContain('#AEB6BF')
    expect(inks(2, 220)).toContain('#FFB052')
    expect(inks(2, 160)).not.toContain('#FFB052')
    // Rounds 1 and 3: never a blade.
    expect(inks(1, OX_FIRST_BLADE_F)).not.toContain('#AEB6BF')
    expect(inks(3, OX_FIRST_BLADE_F)).not.toContain('#AEB6BF')
  })

  it('draws the run-key sign above each belt in round 2 only: a keycap with the run key’s name and an arrow towards the grate', () => {
    const rects = (round: 1 | 2 | 3, runKey?: string): { x: number; y: number; w: number; h: number; ink: string }[] => {
      const state = createOxState()
      state.round = round
      state.beltF = 100
      const out: { x: number; y: number; w: number; h: number; ink: string }[] = []
      const ctx = {
        fillStyle: '',
        globalAlpha: 1,
        fillRect(x: number, y: number, w: number, h: number) {
          out.push({ x, y, w, h, ink: String((this as unknown as { fillStyle: string }).fillStyle) })
        },
        beginPath() {},
        moveTo() {},
        lineTo() {},
        closePath() {},
        fill() {},
      } as unknown as CanvasRenderingContext2D
      drawOx(ctx, oxView(state), 192, 194, false, runKey)
      return out
    }
    const HINT = '#9FD4E8'
    for (const round of [1, 3] as const) {
      expect(rects(round).some((r) => r.ink === HINT && r.h === 17), `round ${round} no sign`).toBe(false)
    }
    const r2 = rects(2)
    // Two boards, one above the outer half of each belt: a 37 px cyan keycap (SHIFT) at x 23 and 312, y 160.
    const caps = r2.filter((r) => r.ink === HINT && r.h === 17 && r.w === 37)
    expect(caps.map((r) => r.x).sort((a, b) => a - b)).toEqual([23, 312])
    expect(caps.every((r) => r.y === 160)).toBe(true)
    // The name SHIFT in the dark ink on the cyan cap: the game's 5 x 7 glyph pixels.
    const glyphs = r2.filter((r) => r.ink === '#0B2530' && r.w === 1 && r.h === 1 && r.x >= 23 && r.x < 60 && r.y >= 164 && r.y < 171)
    expect(glyphs.length).toBeGreaterThan(20)
    // A custom run key shows its own name: a 17 px cap for 'X' at the left.
    const custom = rects(2, 'X')
    expect(custom.some((r) => r.ink === HINT && r.w === 17 && r.h === 17 && r.x === 23 && r.y === 160)).toBe(true)
    // The orange arrows point towards the grate: the left sign's right of its cap, the right sign's left of its cap.
    const arrows = r2.filter((r) => r.ink === '#F07A2A' && r.w === 5 && r.h === 2 && r.y === 168)
    expect(arrows.map((r) => r.x).sort((a, b) => a - b)).toEqual([63, 356])
  })
})

describe('a death with one hit already earned', () => {
  it('takes the round’s hit back: both generators lit again, its lamp off, back on the grate, clock at wind right', () => {
    const sim = oxSim({ x: 150, h: 14, clock: 60 })
    const boss = oxField(sim)
    const state = boss.state
    // Earn the first hit through the real step: ride left and leap onto the open left generator.
    let t = 0
    const step = (inp: Partial<SimInput>): void => {
      stepSim(sim, { ...IDLE, ...inp })
      t += 1
    }
    const mid = (): number => sim.player.x + PLAYER_W / 2
    const feet = (): number => sim.player.y + sim.player.h
    const toward = (x: number): Partial<SimInput> => {
      const d = x - mid()
      const want = d - (sim.player.vx * Math.abs(sim.player.vx)) / (2 * 0.09)
      return Math.abs(want) > 3 ? { left: want < 0, right: want > 0 } : {}
    }
    for (let i = 0; i < 14; i++) step({ jump: true, jumpPressed: i === 0, ...(Math.abs(mid() - OX_MIDDLE_X) < 60 ? toward(OX_MIDDLE_X) : {}) })
    step({ echoPressed: true })
    for (let i = 0; i < 20 && !sim.player.onPlatform; i++) step({})
    for (let i = 0; i < 240; i++) {
      if (Math.abs(OX_GEN_X[0] - mid()) < 40 && feet() < 97 && oxLidOpen(state.frames, 0)) {
        for (let k = 0; k < 70; k++) {
          step({ jump: k < 28, jumpPressed: k === 0, ...toward(OX_GEN_X[0]) })
          if (state.hits > 0) break
          if (k > 5 && sim.player.grounded) break
        }
        break
      }
      step({})
      if (!sim.player.onPlatform) break
    }
    expect(state.hits).toBe(1)
    expect(state.lit).toEqual([false, true])
    expect(t).toBeGreaterThan(0)

    // A death in round 1 (nothing hurts there, so the death is forced) restarts only the round, as at
    // the Baron: the round's hit is taken back, both generators are lit again, its lamp goes out.
    const clangsBefore = state.clangs
    respawnPlayer(sim)
    expect(state.hits).toBe(0)
    expect(state.lit).toEqual([true, true])
    expect(boss.status().ox?.lamps).toBe(0)
    expect(state.clangs).toBe(clangsBefore)
    expect(state.frames).toBe(0)
    expect(boss.status().ox?.frames).toBe(0)
    // Back on the grate: the spawn, whose middle is the grate's.
    expect(sim.player.x + PLAYER_W / 2).toBe(OX_SPAWN_X)
    expect(OX_SPAWN_X).toBeGreaterThanOrEqual(160)
    expect(OX_SPAWN_X).toBeLessThanOrEqual(224)
    expect(sim.player.y + sim.player.h).toBeGreaterThanOrEqual(OX_FLOOR_Y - 2)
    // The clock stands at the start of the round: the next step blows right, at frame 1 of his clock.
    stepSim(sim, IDLE)
    expect(state.frames).toBe(1)
    expect(fanDirection(sim.frames, 1, boss.fanClock!)).toBe(1)
    expect(boss.status().ox?.wind).toBe(1)
    expect(boss.status().ox?.open).toEqual([true, true])
    // He settles onto the grate and stands there.
    for (let i = 0; i < 12; i++) stepSim(sim, IDLE)
    expect(sim.player.grounded).toBe(true)
    expect(sim.player.y + sim.player.h).toBe(OX_FLOOR_Y)
    expect(sim.player.x + PLAYER_W / 2).toBe(OX_SPAWN_X)
  })

})

describe('round 3: the duel, he answers the ride, not the cast', () => {
  /** One frame of the duel: his clock advances, then he watches the newest Echo. True on a haul. */
  const watch = (s: OxState, alive: boolean, y = OX_RIDE_TOP_Y, x = OX_MIDDLE_X): boolean => {
    advanceOx(s)
    return oxWatch(s, alive, x, y)
  }

  it('point 1: a cast alone changes nothing — an Echo below the ride height is not looked at and the clock runs on', () => {
    for (const y of [OX_RIDE_TOP_Y + 1, 150, 200]) {
      const s = createOxState()
      s.round = 3
      for (let f = 0; f < OX_CYCLE_F; f++) {
        const before = s.frames
        expect(watch(s, true, y), `y ${y} frame ${f}`).toBe(false)
        expect(s.frames, `y ${y} frame ${f}`).toBe((before + 1) % OX_CYCLE_F)
        expect(oxView(s).looking, `y ${y} frame ${f}`).toBe(false)
        expect(oxView(s).pull, `y ${y} frame ${f}`).toBe(-1)
      }
      expect(s.answered, `y ${y}`).toBe(false)
    }
  })

  it('point 2: he looks at an Echo up in the fan wind for OX_LOOK_F frames and hauls: the blow ends at once, 30 f still, then the other wind', () => {
    for (const w of [1, -1] as const) {
      const s = createOxState()
      s.round = 3
      s.frames = w === 1 ? 0 : OX_HALF_F
      let haulAt = -1
      for (let f = 0; f < 80 && haulAt < 0; f++) if (watch(s, true)) haulAt = f
      expect(haulAt, `wind ${w}`).toBe(OX_LOOK_F - 1)
      expect(s.frames, `wind ${w}`).toBe(w === 1 ? OX_BLOW_F - 1 : OX_HALF_F + OX_BLOW_F - 1)
      expect(s.pullF, `wind ${w}`).toBe(0)
      const winds: number[] = []
      for (let i = 0; i < OX_STILL_F + 1; i++) {
        advanceOx(s)
        winds.push(oxWind(s.frames))
      }
      expect(winds.slice(0, OX_STILL_F).every((x) => x === 0), `wind ${w} still`).toBe(true)
      expect(winds[OX_STILL_F], `wind ${w} other way`).toBe(-w)
    }
  })

  it('point 3: the wind he turns is the first one that blows on the Echo up there; an Echo that arrives in the still time waits for the wind', () => {
    const s = createOxState()
    s.round = 3
    s.frames = 120 // the still time after the right wind
    for (let f = 0; f < OX_STILL_F; f++) expect(watch(s, true), `still ${f}`).toBe(false)
    expect(s.frames).toBe(OX_HALF_F) // the left wind starts
    expect(oxView(s).looking).toBe(true)
    expect(oxView(s).look).toBe(1)
    let haul = -1
    for (let f = 0; f < 60 && haul < 0; f++) if (watch(s, true)) haul = f
    expect(haul).toBe(OX_LOOK_F - 2)
    expect(s.frames).toBe(OX_HALF_F + OX_BLOW_F - 1)
    // The left wind was the first that blew on it; it is turned to the right.
    advanceOx(s)
    for (let i = 0; i < OX_CYCLE_F && oxWind(s.frames) === 0; i++) advanceOx(s)
    expect(oxWind(s.frames)).toBe(1)
  })

  it('point 4: an Echo arriving with fewer than OX_LOOK_F blowing frames left gets no look; that wind\'s end is his answer, the same Echo gets no look on the next wind, and the floor beat stays', () => {
    const s = createOxState()
    s.round = 3
    s.frames = 105 // the right wind, 15 f left: fewer than OX_LOOK_F, so no look and no haul
    let hauled = false
    let looked = false
    let outlined = false
    for (let f = 0; f < 44; f++) {
      if (watch(s, true)) hauled = true
      if (oxView(s).looking) looked = true
      if (oxView(s).strip !== 'none') outlined = true
    }
    expect(hauled).toBe(false)
    expect(looked).toBe(false)
    expect(outlined).toBe(false)
    expect(s.answered).toBe(true) // the wind's end is his answer
    expect(s.pullF).toBe(-1)
    expect(s.frames).toBe(149) // the still's last frame: the clock ran on untouched
    expect(oxWind(s.frames)).toBe(0)
    // The next wind blows on the same Echo (frames 150..269) and gets no look, no strip outline and no
    // haul: the same Echo was answered by the first wind's end.
    let windupAt = -1
    for (let f = 0; f < 120; f++) {
      if (watch(s, true)) hauled = true
      if (oxView(s).looking) looked = true
      if (oxView(s).strip !== 'none') outlined = true
      if (oxView(s).slam === 'windup' && windupAt < 0) windupAt = s.elapsedF
      expect(s.answered).toBe(true)
    }
    expect(hauled).toBe(false)
    expect(looked).toBe(false)
    expect(outlined).toBe(false)
    expect(s.pullF).toBe(-1)
    expect(s.frames).toBe(269) // the left wind ran its course, no haul turned it
    expect(oxWind(s.frames)).toBe(-1)
    // The floor beat stays: its wind-up latched at elapsed 160 (frame 265), its blow at elapsed 204..209.
    expect(s.elapsedF).toBe(164)
    expect(windupAt).toBe(OX_SLAM_R3_WINDUP)
    let blowFrames = 0
    for (let f = 0; f < 60; f++) {
      if (watch(s, true)) hauled = true
      if (oxView(s).looking) looked = true
      if (oxView(s).slam === 'blow') blowFrames += 1
      expect(s.answered).toBe(true)
    }
    expect(hauled).toBe(false)
    expect(looked).toBe(false)
    expect(blowFrames).toBe(OX_SLAM_BLOW_F)
    expect(s.slamF).toBe(-1) // the beat ran its course and cleared
  })

  it('an Echo arriving with fewer than OX_LOOK_F blowing frames left gets no look, no strip outline, no stare sound and no haul; an Echo first seen in the still time waits for the wind and is answered', () => {
    // Arrive before the last blowing frame: the first watched frame is 101..119, with 19..1 blowing
    // frames left. (An Echo first watched at 120 is in the still time and waits for the wind, below.)
    for (const arrive of [100, 101, 110, 118]) {
      const s = createOxState()
      s.round = 3
      s.frames = arrive
      const heard: SoundEvent[] = []
      let was = oxView(s)
      const frames = OX_BLOW_F - arrive + OX_STILL_F - 1
      for (let f = 0; f < frames; f++) {
        advanceOx(s)
        expect(oxWatch(s, true, 192, OX_RIDE_TOP_Y), `arrive ${arrive} f ${f}`).toBe(false)
        const now = oxView(s)
        oxSounds(was, now, heard)
        was = now
        expect(now.looking, `arrive ${arrive} f ${f}`).toBe(false)
        expect(now.strip, `arrive ${arrive} f ${f}`).toBe('none')
        expect(now.pull, `arrive ${arrive} f ${f}`).toBe(-1)
        expect(s.lookWind, `arrive ${arrive} f ${f}`).toBe(0)
        expect(s.lookSpan, `arrive ${arrive} f ${f}`).toBe(0)
        expect(s.answered, `arrive ${arrive} f ${f}`).toBe(true) // the wind's end is his answer
      }
      expect(s.frames, `arrive ${arrive}`).toBe(OX_HALF_F - 1) // the still's last frame: the next wind has not begun
      expect(heard, `arrive ${arrive}`).not.toContain('ox-stare')
      expect(heard, `arrive ${arrive}`).not.toContain('fists-slam')
      expect(heard, `arrive ${arrive}`).not.toContain('ox-haul')
    }
    // Frame 100 is the last blowing frame a look can start on: 20 f left, lookSpan OX_LOOK_F, haul at 119.
    const edge = createOxState()
    edge.round = 3
    edge.frames = 99
    advanceOx(edge)
    expect(oxWatch(edge, true, 192, OX_RIDE_TOP_Y)).toBe(false)
    expect(edge.lookWind).toBe(1)
    expect(edge.lookSpan).toBe(OX_LOOK_F)
    for (let f = 0; f < OX_LOOK_F - 2; f++) {
      advanceOx(edge)
      expect(oxWatch(edge, true, 192, OX_RIDE_TOP_Y), `edge ${f}`).toBe(false)
      expect(edge.lookSpan, `edge ${f}`).toBe(OX_LOOK_F)
    }
    advanceOx(edge)
    expect(oxWatch(edge, true, 192, OX_RIDE_TOP_Y)).toBe(true)
    expect(edge.frames).toBe(OX_BLOW_F - 1)
    expect(edge.pullF).toBe(0)
    // An Echo first seen in the still time waits for the wind: the look spans OX_LOOK_F and hauls at its end.
    const s = createOxState()
    s.round = 3
    s.frames = 119 // the last blowing frame; the first watch is in the still (frame 120), so it waits
    advanceOx(s)
    expect(oxWatch(s, true, 192, OX_RIDE_TOP_Y)).toBe(false)
    for (let f = 0; f < OX_STILL_F - 1; f++) {
      advanceOx(s)
      expect(oxWatch(s, true, 192, OX_RIDE_TOP_Y), `still ${f}`).toBe(false)
    }
    expect(s.frames).toBe(OX_HALF_F - 1) // the still's last frame: no look yet
    expect(s.lookWind).toBe(0)
    advanceOx(s) // the left wind begins
    expect(s.frames).toBe(OX_HALF_F)
    expect(oxWatch(s, true, 192, OX_RIDE_TOP_Y)).toBe(false) // the look starts, lookF = 1
    expect(s.lookWind).toBe(-1)
    expect(s.lookSpan).toBe(OX_LOOK_F)
    let haulAt = -1
    for (let f = 0; f < OX_LOOK_F + 4 && haulAt < 0; f++) {
      advanceOx(s)
      const haul = oxWatch(s, true, 192, OX_RIDE_TOP_Y)
      if (s.lookWind !== 0) expect(s.lookSpan, `look ${f}`).toBe(OX_LOOK_F)
      if (haul) haulAt = f
    }
    expect(haulAt).toBe(OX_LOOK_F - 2) // frames 151..169: the haul on the look's 20th frame
    expect(s.frames).toBe(OX_HALF_F + OX_BLOW_F - 1) // the haul turned the left wind: its last frame
    expect(s.answered).toBe(true)
    expect(s.pullF).toBe(0)
    expect(s.shut).toBe(0) // the left wind turned: the left box shuts
  })

  it('point 5: once per Echo — a new Echo gets a new answer, and without an Echo up there the fans run on his clock', () => {
    const s = createOxState()
    s.round = 3
    // No Echo up there: a whole cycle on his own clock, untouched.
    for (let f = 0; f < OX_CYCLE_F; f++) {
      const before = s.frames
      expect(watch(s, false), `no echo ${f}`).toBe(false)
      expect(s.frames, `no echo ${f}`).toBe((before + 1) % OX_CYCLE_F)
    }
    // One Echo up there: one haul, and no second turn while it stays up for a whole cycle.
    let hauls = 0
    for (let f = 0; f < OX_CYCLE_F; f++) if (watch(s, true)) hauls += 1
    expect(hauls).toBe(1)
    // It leaves; a new one rises below the ride height and then reaches it: a new answer.
    watch(s, false)
    expect(s.answered).toBe(false)
    watch(s, true, OX_RIDE_TOP_Y + 1)
    expect(s.answered).toBe(false)
    s.frames = 0 // a fresh blow of the right wind, with the new Echo up there
    let again = 0
    for (let f = 0; f < OX_CYCLE_F; f++) if (watch(s, true)) again += 1
    expect(again).toBe(1)
  })

  it('in the real room a cast alone changes nothing; the Echo rises into the fan wind, he looks, hauls, and the streaks slow down, stop and start the other way', () => {
    const sim = oxSim({ x: 176, h: 14, clock: 0, round: 3 })
    const boss = oxField(sim)
    const state = boss.state
    // The rider hops over the steam strip at the haul's blow; the test's steps are the dodge's keys.
    const step = dodger(sim)
    for (let i = 0; i < 300 && state.frames < 30; i++) step()
    expect(state.frames).toBeGreaterThanOrEqual(30)
    for (let i = 0; i < 14; i++) step({ jump: true, jumpPressed: i === 0 })
    step({ echoPressed: true })
    expect(sim.field.echoes.length).toBeGreaterThan(0)
    // A cast alone changes nothing: the clock and the fan clock run on while the Echo rises.
    expect(boss.fanClock?.offset).toBe(0)
    expect(boss.status().ox?.following).toBe(true)
    expect(boss.status().ox?.looking).toBe(false)
    let lookAt = -1
    let haulAt = -1
    for (let i = 0; i < 200 && haulAt < 0; i++) {
      step()
      const ox = boss.status().ox!
      if (ox.looking && lookAt < 0) lookAt = i
      if (ox.pull >= 0 && haulAt < 0) haulAt = i
    }
    expect(lookAt).toBeGreaterThan(0)
    expect(haulAt - lookAt + 1).toBe(OX_LOOK_F)
    expect(boss.fanClock?.offset).not.toBe(0)
    expect(state.frames).toBe(OX_BLOW_F - 1)
    expect(boss.status().ox?.pull).toBe(0)
    // The rule: 30 f still, then the left wind; the drawn streaks never jump: they slow to a stop,
    // then the other way.
    const speeds: number[] = []
    const ways: number[] = []
    const winds: number[] = []
    let prev = boss.status().ox!.paint.travel
    for (let i = 0; i < 130; i++) {
      step()
      const ox = boss.status().ox!
      speeds.push(ox.paint.travel - prev)
      prev = ox.paint.travel
      ways.push(ox.paint.way)
      winds.push(ox.wind ?? 0)
    }
    expect(winds.slice(0, OX_STILL_F).every((w) => w === 0)).toBe(true)
    expect(winds.slice(OX_STILL_F, OX_STILL_F + 30).every((w) => w === -1)).toBe(true)
    for (const d of speeds) expect(Math.abs(d)).toBeLessThanOrEqual(1 + 1e-9)
    const firstStop = speeds.findIndex((d) => Math.abs(d) < 0.02)
    expect(firstStop).toBeGreaterThan(0)
    expect(speeds.slice(0, firstStop).every((d) => d > 0)).toBe(true)
    expect(speeds[firstStop - 1]).toBeLessThan(speeds[0])
    const firstBack = speeds.findIndex((d) => d < -0.02)
    expect(firstBack).toBeGreaterThan(firstStop)
    expect(speeds[firstBack]).toBeGreaterThan(-1 - 1e-9)
    expect(ways[0]).toBe(1)
    expect(ways[firstBack]).toBe(-1)
  })

  it('while he looks he leans in and the lever travels across without a jump, standing on the other side at the end of the look', () => {
    const s = createOxState()
    s.round = 3
    const levers: number[] = []
    const leans: number[] = []
    // Echo up at frame 0 (right wind): look frames 1..OX_LOOK_F, haul at OX_LOOK_F.
    for (let f = 0; f < OX_LOOK_F + 4; f++) {
      advanceOx(s)
      oxWatch(s, true, 192, OX_RIDE_TOP_Y)
      const v = oxView(s)
      levers.push(v.lever)
      leans.push(v.lean)
    }
    expect(levers[0]).toBeLessThan(1)
    for (let i = 1; i < OX_LOOK_F; i++) expect(levers[i], `lever ${i}`).toBeLessThan(levers[i - 1])
    // No jump of the lever in one frame, the haul included.
    for (let i = 1; i < levers.length; i++) expect(Math.abs(levers[i] - levers[i - 1]), `step ${i}`).toBeLessThan(0.11)
    // At the end of the look it stands on the other side, and the next frame is the still's own lever.
    expect(levers[OX_LOOK_F - 1]).toBeCloseTo(oxLever(OX_BLOW_F - 1), 6)
    expect(levers[OX_LOOK_F]).toBe(-1)
    // He leans in while he looks and straightens when the look is over.
    expect(leans[0]).toBeGreaterThan(0)
    expect(leans[OX_LOOK_F - 2]).toBeGreaterThan(leans[0])
    expect(leans[OX_LOOK_F - 1]).toBe(0)
  })

  it('the pull pose — both hands on the lever and a short puff of steam — shows only when he hauls, from the rule state', () => {
    const s = createOxState()
    s.round = 3
    const pulls: number[] = []
    for (let f = 0; f < OX_LOOK_F + OX_PULL_F + 4; f++) {
      advanceOx(s)
      oxWatch(s, true, 192, OX_RIDE_TOP_Y)
      pulls.push(oxView(s).pull)
    }
    expect(pulls.slice(0, OX_LOOK_F - 1).every((p) => p === -1)).toBe(true)
    expect(pulls[OX_LOOK_F - 1]).toBe(0)
    expect(pulls[OX_LOOK_F]).toBe(1)
    expect(pulls[OX_LOOK_F + OX_PULL_F - 2]).toBe(OX_PULL_F - 1)
    expect(pulls[OX_LOOK_F + OX_PULL_F - 1]).toBe(-1)
    const drawn = (state: OxState): { ink: string; x: number; y: number; w: number; h: number }[] => {
      const rects: { ink: string; x: number; y: number; w: number; h: number }[] = []
      const ctx = {
        fillStyle: '',
        globalAlpha: 1,
        fillRect(x: number, y: number, w: number, h: number) {
          rects.push({ x, y, w, h, ink: String((this as unknown as { fillStyle: string }).fillStyle) })
        },
        beginPath() {},
        moveTo() {},
        lineTo() {},
        closePath() {},
        fill() {},
      } as unknown as CanvasRenderingContext2D
      drawOx(ctx, oxView(state), 192, 194)
      return rects
    }
    // At the haul: he throws himself into it, and steam shoots from his nose.
    const haul = createOxState()
    haul.round = 3
    for (let f = 0; f < OX_LOOK_F; f++) {
      advanceOx(haul)
      oxWatch(haul, true, 192, OX_RIDE_TOP_Y)
    }
    expect(oxView(haul).pull).toBe(0)
    expect(OX_PULL_F).toBe(30)
    // The whole ox hauls: at the height of it his head and his shoulders have gone the lever's way.
    const steamRects = (state: OxState): { x: number; w: number }[] => drawn(state).filter((r) => r.ink === '#E8E4DC')
    const calm = { ...oxPose(oxView({ ...createOxState(), round: 3, frames: 10 })) }
    for (let f = 0; f < 9; f++) advanceOx(haul)
    const hauling = oxView(haul)
    expect(oxHaul(hauling.pull)).toBe(1)
    const pose = { ...oxPose(hauling) }
    expect(pose.mood).toBe('strain')
    expect(Math.sign(pose.bx)).toBe(Math.sign(hauling.lever))
    expect(Math.abs(pose.bx - calm.bx)).toBeGreaterThanOrEqual(8)
    expect(Math.abs(pose.hx - calm.hx)).toBeGreaterThanOrEqual(12)
    expect(pose.hy - calm.hy).toBeGreaterThanOrEqual(6)
    // The steam shoots out on both sides of his snout.
    const steam = steamRects(haul)
    const nose = 192 + pose.hx
    expect(steam.some((r) => r.x + r.w < nose - 23), 'steam left of the snout').toBe(true)
    expect(steam.some((r) => r.x > nose + 23), 'steam right of the snout').toBe(true)
    // On the usual clock — and while he only looks — there is no pull pose.
    const clock = createOxState()
    clock.round = 3
    clock.frames = 10
    expect(calm.mood).toBe('tired')
    expect([calm.bx, calm.by, calm.grip]).toEqual([0, 0, 0])
    expect(steamRects(clock)).toEqual([])
    const look = createOxState()
    look.round = 3
    look.lookWind = 1
    look.lookF = 10
    look.lookFrom = 1
    look.lookSpan = OX_LOOK_F
    look.echoAlive = true
    look.echoX = 192
    look.echoY = OX_RIDE_TOP_Y
    look.frames = 10
    expect(oxPose(oxView(look)).mood).toBe('stare')
    expect(oxPose(oxView(look)).bx).toBe(0)
    expect(steamRects(look)).toEqual([])
  })

  it('from the cast on his eyes and head follow the Echo in round 3; in rounds 1 and 2 they do not', () => {
    const castView = (round: 1 | 3) => {
      const sim = oxSim({ x: 176, h: 14, clock: 0, round })
      const boss = oxField(sim)
      for (let i = 0; i < 14; i++) stepSim(sim, { ...IDLE, jump: true, jumpPressed: i === 0 })
      stepSim(sim, { ...IDLE, echoPressed: true })
      for (let i = 0; i < 3; i++) stepSim(sim, IDLE)
      return { view: boss.status().ox!, echo: sim.field.echoes[0]! }
    }
    const r3 = castView(3)
    expect(r3.view.following).toBe(true)
    expect(r3.view.echoX).toBeCloseTo(r3.echo.x + r3.echo.w / 2, 6)
    expect(r3.view.echoY).toBeCloseTo(r3.echo.y, 6)
    const r1 = castView(1)
    expect(r1.view.following).toBe(false)
    // Drawn: the pupils and the head go towards the Echo in round 3 and towards Pip in round 1.
    const drawn = (state: OxState, pipX: number, pipY: number): { ink: string; x: number; y: number; w: number; h: number }[] => {
      const rects: { ink: string; x: number; y: number; w: number; h: number }[] = []
      const ctx = {
        fillStyle: '',
        globalAlpha: 1,
        fillRect(x: number, y: number, w: number, h: number) {
          rects.push({ x, y, w, h, ink: String((this as unknown as { fillStyle: string }).fillStyle) })
        },
        beginPath() {},
        moveTo() {},
        lineTo() {},
        closePath() {},
        fill() {},
      } as unknown as CanvasRenderingContext2D
      drawOx(ctx, oxView(state), pipX, pipY)
      return rects
    }
    const r3State = createOxState()
    r3State.round = 3
    r3State.echoAlive = true
    r3State.echoX = 40
    r3State.echoY = 90
    const r1State = createOxState()
    r1State.round = 1
    const pupils = (rs: { ink: string; x: number; y: number; w: number; h: number }[]): number => {
      const ps = rs.filter((r) => r.ink === '#1B1720' && r.w === 4 && r.h === 4)
      return ps.reduce((a, p) => a + p.x, 0) / Math.max(1, ps.length)
    }
    const r3Pupils = pupils(drawn(r3State, 340, 100))
    const r1Pupils = pupils(drawn(r1State, 340, 100))
    expect(r3Pupils, 'round 3 eyes follow the Echo on the left').toBeLessThan(r1Pupils)
    // His forehead is the widest run of his face: it stands 4 px further left with the Echo there.
    const face = (rs: { ink: string; x: number; y: number; w: number; h: number }[]): number => {
      const runs = rs.filter((r) => r.ink === OX_INK.face && r.y > 88 && r.y < 96)
      return runs.reduce((a, r) => a + (r.x + r.w / 2) * r.w, 0) / runs.reduce((a, r) => a + r.w, 0)
    }
    expect(face(drawn(r3State, 340, 100))).toBeLessThan(face(drawn(r1State, 340, 100)) - 3)
  })

  it('a death in the middle of his look clears it: the clock restarts at 0, the look is gone, and a new Echo gets a new answer', () => {
    const sim = oxSim({ x: 176, h: 14, clock: 0, round: 3 })
    const boss = oxField(sim)
    const state = boss.state
    const step = (inp: Partial<SimInput> = {}): void => {
      stepSim(sim, { ...IDLE, ...inp })
    }
    for (let i = 0; i < 300 && state.frames < 30; i++) step()
    expect(state.frames).toBeGreaterThanOrEqual(30)
    for (let i = 0; i < 14; i++) step({ jump: true, jumpPressed: i === 0 })
    step({ echoPressed: true })
    let looking = false
    for (let i = 0; i < 120 && !looking; i++) {
      step()
      looking = boss.status().ox?.looking === true
    }
    expect(looking).toBe(true)
    expect(state.lookF).toBeGreaterThan(0)
    expect(state.answered).toBe(false)
    respawnPlayer(sim)
    expect(state.frames).toBe(0)
    expect(state.lookWind).toBe(0)
    expect(state.lookF).toBe(0)
    expect(state.answered).toBe(false)
    expect(state.pullF).toBe(-1)
    expect(state.echoAlive).toBe(false)
    expect(boss.status().ox?.looking).toBe(false)
    step()
    expect(state.frames).toBe(1)
    expect(boss.status().ox?.wind).toBe(1)
    expect(fanDirection(sim.frames, 1, boss.fanClock!)).toBe(1)
    // The fans run on his clock now: the offset does not move while no Echo is up.
    const off = boss.fanClock?.offset ?? 0
    for (let i = 0; i < 60; i++) {
      step()
      expect(boss.fanClock?.offset).toBe(off)
      expect(boss.status().ox?.looking).toBe(false)
    }
  })

  it('copy() during his look keeps the look: the copy hauls on the same frame and the keys match frame by frame', () => {
    const sim = oxSim({ x: 176, h: 14, clock: 0, round: 3 })
    const boss = oxField(sim)
    const state = boss.state
    const step = (inp: Partial<SimInput> = {}): void => {
      stepSim(sim, { ...IDLE, ...inp })
    }
    for (let i = 0; i < 300 && state.frames < 30; i++) step()
    expect(state.frames).toBeGreaterThanOrEqual(30)
    for (let i = 0; i < 14; i++) step({ jump: true, jumpPressed: i === 0 })
    step({ echoPressed: true })
    let looking = false
    for (let i = 0; i < 120 && !looking; i++) {
      step()
      looking = boss.status().ox?.looking === true
    }
    expect(looking).toBe(true)
    const copy = boss.copy!() as OxField
    expect(copy.key()).toBe(boss.key())
    let hauled = -1
    let copyHauled = -1
    for (let i = 0; i < 60 && (hauled < 0 || copyHauled < 0); i++) {
      boss.step(sim.field.echoes, sim.props.props)
      copy.step(sim.field.echoes, sim.props.props)
      expect(copy.key(), `frame ${i}`).toBe(boss.key())
      if (hauled < 0 && boss.status().ox?.pull === 0) hauled = i
      if (copyHauled < 0 && copy.status().ox?.pull === 0) copyHauled = i
    }
    expect(hauled).toBeGreaterThanOrEqual(0)
    expect(copyHauled).toBe(hauled)
    expect(copy.state.frames).toBe(OX_BLOW_F - 1)
    expect(copy.state.answered).toBe(true)
  })

  it('the answer state is in key(): the look, the pull and the Echo followed each change it', () => {
    const sim = oxSim({ x: 176, h: 14, clock: 0, round: 3 })
    const boss = oxField(sim)
    const k = boss.key()
    const tweak = (fn: (s: OxState) => void): string => {
      const c = boss.copy!() as OxField
      fn(c.state)
      return c.key()
    }
    expect(tweak((s) => { s.lookF += 1 })).not.toBe(k)
    expect(tweak((s) => { s.lookWind = 1 })).not.toBe(k)
    expect(tweak((s) => { s.answered = true })).not.toBe(k)
    expect(tweak((s) => { s.pullF = 0 })).not.toBe(k)
    expect(tweak((s) => { s.echoAlive = true; s.echoX = 5; s.echoY = 90 })).not.toBe(k)
    expect(tweak((s) => { s.shut = 1 })).not.toBe(k)
  })

  it('the box on the side of the wind he turned shuts at once on the haul, for rule and picture, and opens again with the next wind to that side', () => {
    const s = createOxState()
    s.round = 3
    // Echo up from frame 0 (right wind): the haul at OX_LOOK_F turns the right wind, so the right box shuts.
    for (let f = 0; f < OX_LOOK_F; f++) {
      advanceOx(s)
      oxWatch(s, true, 192, OX_RIDE_TOP_Y)
    }
    expect(s.shut).toBe(1)
    expect(oxWind(s.frames)).toBe(1) // the last frame of the right wind he turned
    // The picture: the shut box is closed — no open lid, no glow, no arrow — though its lid would coast open.
    expect(oxLidOpen(s.frames, 1)).toBe(true)
    const v = oxView(s)
    expect(v.open[1]).toBe(false)
    expect(v.glow[1]).toBe(false)
    expect(v.arrow[1]).toBe(false)
    // The rule: a landing on it during the coast is a clang, not a hit, and its lamp stays lit.
    const push = { vx: 0, vy: 0 }
    expect(oxStrike(s, OX_GEN_X[1] - 6, 62 - 14, 12, 14, true, 56)).toBe(false)
    expect(oxBump(s, OX_GEN_X[1] - 6, 62 - 14, 12, 14, true, 56, push)).toBe(true)
    expect(s.lastBump).toBe('shut')
    expect(s.lit[1]).toBe(true)
    // Through the still, the left wind and its still it stays shut; the left box opens with the left wind.
    for (let i = 0; i < OX_CYCLE_F && s.frames !== OX_HALF_F; i++) {
      advanceOx(s)
      oxWatch(s, true, 192, OX_RIDE_TOP_Y)
    }
    expect(s.frames).toBe(OX_HALF_F)
    expect(oxView(s).open[0]).toBe(true)
    expect(oxView(s).open[1]).toBe(false)
    expect(oxView(s).glow[1]).toBe(false)
    for (let i = 0; i < OX_CYCLE_F && s.frames !== OX_CYCLE_F - 1; i++) {
      advanceOx(s)
      oxWatch(s, true, 192, OX_RIDE_TOP_Y)
    }
    expect(s.frames).toBe(OX_CYCLE_F - 1)
    expect(s.shut).toBe(1) // still shut through the left still
    advanceOx(s) // frame 0/300: the wind blows right again, towards the shut side
    expect(oxWind(s.frames)).toBe(1)
    expect(s.shut).toBe(-1)
    expect(oxView(s).open[1]).toBe(true)
    expect(oxView(s).arrow[1]).toBe(true)
    expect(oxStrike(s, OX_GEN_X[1] - 6, 62 - 14, 12, 14, true, 56)).toBe(true)
  })

  it('an Echo too late for a look leaves the box alone: the blow ends by itself and its 45 f coast keeps it open and hittable', () => {
    const s = createOxState()
    s.round = 3
    s.frames = 105 // the right wind, 15 f left: fewer than OX_LOOK_F, so no look and no haul
    for (let f = 0; f < 60; f++) {
      advanceOx(s)
      oxWatch(s, true, 192, OX_RIDE_TOP_Y)
    }
    expect(s.shut).toBe(-1)
    expect(s.answered).toBe(true) // the wind's end is his answer
    s.frames = 160 // the right wind ended at 120; its lid coasts open until 195
    expect(oxLidOpen(s.frames, 1)).toBe(true)
    expect(oxView(s).open[1]).toBe(true)
    expect(oxView(s).arrow[1]).toBe(true)
    expect(oxStrike(s, OX_GEN_X[1] - 6, 62 - 14, 12, 14, true, 56)).toBe(true)
    // Rounds 1 and 2 are untouched: the same coast, the same hit.
    for (const round of [1, 2] as const) {
      const r = createOxState()
      r.round = round
      r.frames = 160
      expect(oxView(r).open[1], `round ${round} coast`).toBe(true)
      expect(oxStrike(r, OX_GEN_X[1] - 6, 62 - 14, 12, 14, true, 56), `round ${round} hit`).toBe(true)
    }
  })

  it('a death and a new round clear the shut box, as they clear the answer', () => {
    const s = createOxState()
    s.round = 3
    for (let f = 0; f < OX_LOOK_F; f++) {
      advanceOx(s)
      oxWatch(s, true, 192, OX_RIDE_TOP_Y)
    }
    expect(s.shut).toBe(1)
    respawnOx(s)
    expect(s.shut).toBe(-1)
    expect(s.answered).toBe(false)
    // A new round too.
    for (let f = 0; f < OX_LOOK_F; f++) {
      advanceOx(s)
      oxWatch(s, true, 192, OX_RIDE_TOP_Y)
    }
    expect(s.shut).toBe(1)
    oxStartRound(s, 3)
    expect(s.shut).toBe(-1)
  })

  it('an Echo that never gets into the fan wind is never answered: the fans run on his clock for its whole life', () => {
    const s = createOxState()
    s.round = 3
    // The Echo lives its 240 f below the ride height: it never rises into the fan wind.
    for (let f = 0; f < 240; f++) {
      const before = s.frames
      expect(watch(s, true, OX_RIDE_TOP_Y + 1), `frame ${f}`).toBe(false)
      expect(s.frames, `frame ${f}`).toBe((before + 1) % OX_CYCLE_F)
      expect(oxView(s).looking, `frame ${f}`).toBe(false)
      expect(oxView(s).pull, `frame ${f}`).toBe(-1)
    }
    expect(s.answered).toBe(false)
  })

  it('after a hit the fans run on his clock while no Echo is up there: no further cast, the offset unmoved', () => {
    const sim = oxSim({ x: 234, h: 14, clock: 200, round: 3 })
    const boss = oxField(sim)
    const state = boss.state
    let t = 0
    const dodging = dodger(sim)
    const step = (inp: Partial<SimInput> = {}): void => {
      dodging(inp)
      t += 1
    }
    const mid = (): number => sim.player.x + PLAYER_W / 2
    const feet = (): number => sim.player.y + sim.player.h
    const toward = (x: number): Partial<SimInput> => {
      const d = x - mid()
      const want = d - (sim.player.vx * Math.abs(sim.player.vx)) / (2 * 0.09)
      return Math.abs(want) > 3 ? { left: want < 0, right: want > 0 } : {}
    }
    for (let i = 0; i < 14; i++) step({ jump: true, jumpPressed: i === 0, ...(Math.abs(mid() - OX_MIDDLE_X) < 60 ? toward(OX_MIDDLE_X) : {}) })
    step({ echoPressed: true })
    for (let i = 0; i < 20 && !sim.player.onPlatform; i++) step()
    expect(sim.player.onPlatform).toBe(true)
    for (let i = 0; i < 240; i++) {
      if (Math.abs(OX_GEN_X[1] - mid()) < 40 && feet() < 97 && oxLidOpen(state.frames, 1)) {
        for (let k = 0; k < 70; k++) {
          step({ jump: k < 28, jumpPressed: k === 0, ...toward(OX_GEN_X[1]) })
          if (state.hits > 0) break
          if (k > 5 && sim.player.grounded) break
        }
        break
      }
      // A hop over the steam strip leaves the Echo for a moment: stay over it and land back on it.
      const d = boss.status().ox!.echoX - mid()
      step(sim.player.onPlatform ? {} : d > 3 ? { right: true } : d < -3 ? { left: true } : {})
      if (!sim.player.onPlatform && sim.player.grounded) break
    }
    expect(state.hits).toBe(1)
    expect(state.lit).toEqual([true, false])
    expect(t).toBeGreaterThan(0)
    // No further cast: the wind runs on his own clock (120/30/120/30), the offset unmoved — the Echo
    // still up there is the one he already answered, and no new one arrives.
    const offset = boss.fanClock?.offset ?? 0
    let frames = state.frames
    for (let i = 0; i < 200; i++) {
      step()
      frames = (frames + 1) % OX_CYCLE_F
      expect(state.frames).toBe(frames)
      expect(boss.status().ox?.wind, `frame ${i}`).toBe(oxWind(frames))
      expect(boss.fanClock?.offset).toBe(offset)
    }
  })

  it('an Echo left over from round 2 is not looked at, not followed and never answered: only a cast in the running round counts', () => {
    // A quick leap in round 2: the scripted player's last cast is still up in the wind when the
    // pause runs out and round 3 begins.
    const r = playOx({ x: 64, h: 14, clock: 0, air: 20, react: 18, round: 2 })
    expect(r.won).toBe(true)
    const sim = r.sim
    const boss = oxField(sim)
    const state = boss.state
    expect(state.roundsWon).toBe(2)
    for (let i = 0; i < OX_PAUSE_F + 2 && state.round !== 3; i++) stepSim(sim, IDLE)
    expect(state.round).toBe(3)
    const leftover = sim.field.echoes.at(-1)
    expect(leftover).toBeDefined()
    expect(leftover!.life).toBeGreaterThan(OX_LOOK_F)
    expect(leftover!.y).toBeLessThanOrEqual(OX_RIDE_TOP_Y)
    // The ox does not follow or look at it, and the wind runs on his own clock: no haul, offset unmoved.
    const offset = boss.fanClock?.offset ?? 0
    let frames = state.frames
    for (let i = 0; i < 120 && leftover!.life > 0; i++) {
      stepSim(sim, IDLE)
      frames = (frames + 1) % OX_CYCLE_F
      expect(state.frames, `frame ${i}`).toBe(frames)
      expect(boss.status().ox?.wind, `frame ${i}`).toBe(oxWind(frames))
      expect(boss.status().ox?.following, `frame ${i}`).toBe(false)
      expect(boss.status().ox?.looking, `frame ${i}`).toBe(false)
      expect(boss.status().ox?.pull, `frame ${i}`).toBe(-1)
      expect(boss.fanClock?.offset).toBe(offset)
    }
    expect(state.answered).toBe(false)
  })
})

describe('the ox acts by himself in every round', () => {
  it('20 s without any Echo: the wind turns at least four times and the lids open on both sides in turn, in every round', () => {
    for (const round of [1, 2, 3] as const) {
      const sim = oxSim({ keepSpawn: true, round })
      const boss = oxField(sim)
      const transitions: number[] = []
      let prevOpen: [boolean, boolean] = [false, false]
      let prevWind = 0
      let turns = 0
      let bladesOut = 0
      let beltStoppedFrames = 0
      let beltOutFrames = 0
      const step = dodger(sim)
      for (let f = 0; f < 1200; f++) {
        step()
        const ox = boss.status().ox!
        if (ox.wind !== 0 && ox.wind !== prevWind) {
          if (prevWind !== 0) turns += 1
          prevWind = ox.wind
        }
        for (const side of [0, 1]) if (ox.open[side] && !prevOpen[side]) transitions.push(side)
        prevOpen = [ox.open[0], ox.open[1]]
        if (round === 2) {
          if (ox.blade === 'out') bladesOut += 1
          if (ox.beltsStopped) beltStoppedFrames += 1
          if (ox.beltsOut) beltOutFrames += 1
        }
      }
      expect(turns, `round ${round} wind turns`).toBeGreaterThanOrEqual(4)
      // Both lids open, in turn: each side at least four times, and no side twice running.
      expect(transitions.filter((s) => s === 0).length, `round ${round} left lid`).toBeGreaterThanOrEqual(4)
      expect(transitions.filter((s) => s === 1).length, `round ${round} right lid`).toBeGreaterThanOrEqual(4)
      for (let i = 1; i < transitions.length; i++) expect(transitions[i], `round ${round} lid ${i}`).not.toBe(transitions[i - 1])
      if (round === 2) {
        // The belts and blades run by themselves too: 60 f stopped, then outwards; the blades cycle.
        expect(beltStoppedFrames).toBe(60)
        expect(beltOutFrames).toBe(1140)
        expect(bladesOut).toBeGreaterThanOrEqual(4 * 45)
      }
    }
  })
})

describe('round 2: the floor, he turns the belts round', () => {
  it('the belt turn and the blades exist only in this room: no other level carries the boss control', () => {
    expect(simRulesFor('test-stormwright').boss?.forceControl).toBeDefined()
    for (const id of ['4-1', '4-2', '4-3', 'test-4-1', 'test-4-3', 'test-tempest']) expect(simRulesFor(id).boss, id).toBeUndefined()
  })

  it('belts: stopped for the first 60 f, then outwards; in the other rounds always inwards and never stopped', () => {
    for (let n = 0; n < 400; n++) {
      const s = createOxState()
      s.round = 2
      expect(oxBeltsStoppedAt(s, n), `stopped ${n}`).toBe(n <= OX_BELT_STOP_F)
      expect(oxBeltsOutAt(s, n), `out ${n}`).toBe(n > OX_BELT_STOP_F)
      expect(oxBeltDirAt(s, 1, n), `dir ${n}`).toBe(n > OX_BELT_STOP_F ? -1 : 1)
      expect(oxBeltDirAt(s, -1, n), `dir ${n}`).toBe(n > OX_BELT_STOP_F ? 1 : -1)
    }
    for (const round of [1, 3] as const) {
      const s = createOxState()
      s.round = round
      s.beltF = 200
      expect(oxBeltsStoppedAt(s, 200)).toBe(false)
      expect(oxBeltsOutAt(s, 200)).toBe(false)
      expect(oxBeltDirAt(s, 1, 200)).toBe(1)
      expect(oxBeltDirAt(s, -1, 200)).toBe(-1)
      expect(oxBeltsFlipped(s)).toBe(false)
    }
    // The arrows flip while the belts stand still: the pause before round 2, then round 2 (its stop
    // and after); the pause before round 3 shows them back inward.
    const p12 = createOxState()
    p12.round = 1
    p12.pauseF = 10
    expect(oxBeltsFlipped(p12)).toBe(true)
    expect(oxBeltsStoppedAt(p12, 10)).toBe(true)
    const r2 = createOxState()
    r2.round = 2
    r2.beltF = 30
    expect(oxBeltsFlipped(r2)).toBe(true)
    expect(oxBeltsStoppedAt(r2, 30)).toBe(true)
    r2.beltF = 200
    expect(oxBeltsFlipped(r2)).toBe(true)
    expect(oxBeltsOutAt(r2, 200)).toBe(true)
    const p23 = createOxState()
    p23.round = 2
    p23.pauseF = 10
    expect(oxBeltsFlipped(p23)).toBe(false)
    expect(oxBeltsStoppedAt(p23, 10)).toBe(true)
  })

  it('in the real room the belts carry nothing for 60 f, then carry outward — and inward in round 1', () => {
    // Round 2: Pip standing on the left belt at x 100.
    const r2 = oxSim({ x: 106, h: 14, clock: 0, round: 2 })
    const p2 = r2.player
    p2.x = 100
    for (let i = 0; i < 60; i++) stepSim(r2, IDLE)
    expect(p2.x, 'stopped for 60 f').toBe(100)
    for (let i = 0; i < 40; i++) stepSim(r2, IDLE)
    expect(p2.x, 'carried outward after the stop').toBeLessThan(100)
    // Round 1: the same place carries him inward (right).
    const r1 = oxSim({ x: 106, h: 14, clock: 0, round: 1 })
    const p1 = r1.player
    p1.x = 100
    for (let i = 0; i < 40; i++) stepSim(r1, IDLE)
    expect(p1.x, 'carried inward in round 1').toBeGreaterThan(100)
  })

  it('the first blade comes out at frame 239: after 60 f stop, 60 f reaction and the walk back from the wall end (88 f at 0.5 px/f, 119 f at 1 px/f)', () => {
    expect(OX_FIRST_BLADE_F).toBe(OX_BELT_STOP_F + 60 + 119)
    // The blade states by frame, in the real room with no input.
    const sim = oxSim({ keepSpawn: true, round: 2 })
    const boss = oxField(sim)
    let firstOut = -1
    let firstWarning = -1
    for (let f = 1; f <= 400; f++) {
      stepSim(sim, IDLE)
      const b = boss.status().ox?.blade
      if (b === 'warning' && firstWarning < 0) firstWarning = f
      if (b === 'out' && firstOut < 0) firstOut = f
    }
    expect(firstOut).toBe(OX_FIRST_BLADE_F)
    expect(firstWarning).toBe(OX_FIRST_BLADE_F - 45)
  })

  it('the first blade leaves time to walk back: from the wall end, 1 s of reaction, the belt outward — he is safe on the strip by frame 208', () => {
    for (const [x0, dir] of [[16, 'right'], [368 - 12, 'left']] as const) {
      const sim = oxSim({ keepSpawn: true, round: 2 })
      const boss = oxField(sim)
      // Stand him at the wall end of the belt.
      sim.player.x = x0
      sim.player.y = OX_FLOOR_Y - 14
      sim.player.grounded = true
      // 60 f of stop, then 1 s of reaction with no key.
      for (let f = 1; f <= OX_BELT_STOP_F + 60; f++) stepSim(sim, IDLE)
      expect(sim.deaths, `${dir} before walking`).toBe(0)
      let safeAt = -1
      for (let f = OX_BELT_STOP_F + 61; f <= OX_FIRST_BLADE_F; f++) {
        stepSim(sim, dir === 'right' ? { ...IDLE, right: true } : { ...IDLE, left: true })
        const px = sim.player.x
        const onStrip = dir === 'right' ? px >= 144 : px + 12 <= 240
        if (onStrip && sim.player.grounded && safeAt < 0) safeAt = f
      }
      expect(sim.deaths, `${dir} walked back`).toBe(0)
      // With round 2's 0.5 px/f outward belt, walking without the run key reaches the strip at 208:
      // 88 f after the reaction, 31 f before the first blade (119 f and exactly 239 at 1 px/f).
      expect(safeAt, `${dir} safe frame`).toBe(208)
      expect(safeAt, `${dir} safe frame`).toBeLessThanOrEqual(OX_FIRST_BLADE_F)
      // The blade is out now, and he is far from it.
      expect(boss.status().ox?.blade).toBe('out')
    }
  })

  it('round 2: the outward belt pulls Pip at 0.5 px/f — he walks against it at 1.75 px/f without the run key; Echoes keep the belt’s own 1 px/f', () => {
    expect(OX_BELT_PIP_PX_F).toBe(0.5)
    // Pip standing on the left belt, no input, after the 60 f stop: 0.5 px/f outward (left).
    const pip = oxSim({ x: 106, h: 14, clock: 0, round: 2 })
    pip.player.x = 100
    for (let i = 0; i < OX_BELT_STOP_F; i++) stepSim(pip, IDLE)
    const px0 = pip.player.x
    for (let i = 0; i < 20; i++) stepSim(pip, IDLE)
    expect(px0 - pip.player.x, 'Pip on the outward belt').toBeCloseTo(20 * OX_BELT_PIP_PX_F, 5)
    // An Echo on the same belt keeps the belt's own 1 px/f (its pull, never the weaker Pip pull).
    const echoSim = oxSim({ x: 100, h: 14, clock: OX_BELT_STOP_F, round: 2 })
    for (let i = 0; i < 14; i++) stepSim(echoSim, { ...IDLE, jump: true, jumpPressed: i === 0 })
    stepSim(echoSim, { ...IDLE, echoPressed: true })
    expect(echoSim.field.echoes[0], 'the Echo is out').toBeDefined()
    // It falls to the belt; once on it, the belt carries it left at 1 px/f.
    for (let i = 0; i < 30; i++) stepSim(echoSim, IDLE)
    const e = echoSim.field.echoes[0]
    expect(e, 'the Echo is still alive').toBeDefined()
    const ex0 = e!.x
    for (let i = 0; i < 10; i++) stepSim(echoSim, IDLE)
    expect(ex0 - (echoSim.field.echoes[0]?.x ?? ex0), 'Echo on the outward belt').toBeCloseTo(10, 1)
    // Round 1 and every other room keep the world's 1 px/f for Pip: the left belt carries him inward at 1 px/f.
    const r1 = oxSim({ x: 106, h: 14, clock: 0, round: 1 })
    r1.player.x = 100
    const rx0 = r1.player.x
    for (let i = 0; i < 20; i++) stepSim(r1, IDLE)
    expect(r1.player.x - rx0, 'round 1 belt on Pip').toBeCloseTo(20, 5)
  })

  it('round 2: at the wall corner the outward belt can be outrun: 6 f to break free, then 1.75 px/f without the run key, and a jump leaves it', () => {
    // From standstill at the left wall, holding right: the belt runs 0.5 px/f left, so he is held
    // until his own speed passes 0.5 px/f (6 f), then walks back at 2.25 - 0.5 = 1.75 px/f (before
    // the weaker belt it was 11 f and 1.25 px/f); the 88 f from the wall end to the safe strip is
    // well inside the blade's own allowance of 119 f. A jump from the same corner with right held
    // leaves the belt behind: no belt in the air.
    const sim = oxSim({ round: 2, clock: OX_BELT_STOP_F + 1 })
    const p = sim.player
    p.x = 16
    p.y = OX_FLOOR_Y - 14
    p.vx = 0
    p.vy = 0
    p.grounded = true
    let freed = -1
    for (let f = 1; f <= 40; f++) {
      stepSim(sim, { ...IDLE, right: true })
      if (freed < 0 && p.x > 16) freed = f
    }
    expect(freed, 'frames held at the wall').toBe(6)
    expect(p.x).toBeGreaterThan(40)
    expect(sim.deaths).toBe(0)
    // A jump with right held: out of the belt's grip at once and ~85 px along in 50 f.
    const jump = oxSim({ round: 2, clock: OX_BELT_STOP_F + 1 })
    const j = jump.player
    j.x = 16
    j.y = OX_FLOOR_Y - 14
    j.vx = 0
    j.vy = 0
    j.grounded = true
    for (let f = 0; f < 50; f++) stepSim(jump, { ...IDLE, right: true, jump: f < 30, jumpPressed: f === 0 })
    expect(j.x).toBeGreaterThan(90)
    expect(jump.deaths).toBe(0)
  })

  it('an out blade hurts in round 2 and not in the other rounds; a jump clears it', () => {
    const sim = oxSim({ keepSpawn: true, round: 2 })
    // Walk into the left blade's box and wait for the blade.
    for (let f = 1; f <= 260 && sim.deaths === 0; f++) stepSim(sim, { ...IDLE, left: true })
    expect(sim.deaths).toBeGreaterThan(0)
    // Round 1: the same place, no blade ever (the walk dodges the fist's floor beat; nothing else hurts).
    const r1 = oxSim({ keepSpawn: true, round: 1 })
    const walk = dodger(r1)
    for (let f = 1; f <= 400; f++) walk({ left: true })
    expect(r1.deaths).toBe(0)
  })

  it('every hit and every clang in round 2 throws him towards the middle: from every landing place, both sides, small and big, at least 1 s before the blade', () => {
    for (const side of [0, 1] as const) {
      for (const h of [14, 26]) {
        // Every landing place on the generator's drawn width: middle from genX - 24 to genX + 24.
        for (let middle = OX_GEN_X[side] - 24; middle <= OX_GEN_X[side] + 24; middle += 1) {
          for (const kind of ['hit', 'clang'] as const) {
            // Right side: hit with the wind right (clock 10); clang with the wind left (clock 200).
            // Left side: hit with the wind left (clock 200); clang with the wind right (clock 10).
            // The left lid is also open in the first 45 f (its coast from the cycle before), so the
            // left shut side is at clock 100, not 10.
            const clock = kind === 'hit' ? (side === 1 ? 10 : 200) : side === 1 ? 200 : 100
            const sim = oxSim({ x: middle, h, clock, round: 2 })
            const boss = oxField(sim)
            const st = boss.state
            // Put him just above the generator, falling.
            sim.player.x = middle - 6
            sim.player.y = OX_GEN_TOP_Y - h - 6
            sim.player.vx = 0
            sim.player.vy = 1
            sim.player.grounded = false
            let landedGen = -1
            for (let f = 0; f < 30; f++) {
              stepSim(sim, IDLE)
              if (kind === 'hit' ? st.hits > 0 : st.clangs > 0) {
                landedGen = f
                break
              }
            }
            expect(landedGen, `side ${side} h${h} middle ${middle} ${kind}`).toBeGreaterThanOrEqual(0)
            // The throw's own speed right after the landing, towards the middle: the left generator
            // throws him right and the right one left. A plain stomp bounce leaves him at rest.
            expect(sim.player.vx, `side ${side} h${h} middle ${middle} ${kind} throw vx`).toBe(side === 0 ? OX_THROW_VX : -OX_THROW_VX)
            // No key: the throw carries him to the floor; count from the landing to his body first
            // reaching the blade's box (the belt carries him outward at 1 px/f).
            let landed = -1
            let contact = -1
            for (let f = 1; f <= 400; f++) {
              stepSim(sim, IDLE)
              const px = sim.player.x
              const inBlade = side === 0 ? px < 48 - 2 : px + PLAYER_W > 336 + 2
              if (landed < 0 && sim.player.grounded && sim.player.y + sim.player.h === OX_FLOOR_Y) landed = f
              if (landed >= 0 && contact < 0 && inBlade) contact = f
              if (sim.deaths > 0) {
                contact = f
                break
              }
            }
            expect(landed, `side ${side} h${h} middle ${middle} ${kind} landed`).toBeGreaterThan(0)
            // Thrown towards the middle: the hit's or clang's own push, before any key.
            if (contact >= 0) expect(contact - landed, `side ${side} h${h} middle ${middle} ${kind}: ${contact - landed} f before the blade`).toBeGreaterThanOrEqual(60)
          }
        }
      }
    }
  })
})

describe('the whole fight: three rounds, six lamps', () => {
  it('between the rounds a short pause runs in which nothing can hurt and the change is shown', () => {
    const s = createOxState()
    s.round = 1
    s.frames = 10
    expect(oxStrike(s, OX_GEN_X[1] - 6, 62 - 14, 12, 14, true, 56)).toBe(true)
    s.frames = 200
    expect(oxStrike(s, OX_GEN_X[0] - 6, 62 - 14, 12, 14, true, 56)).toBe(true)
    expect(s.roundsWon).toBe(1)
    expect(s.pauseF).toBe(0)
    expect(oxLamps(s)).toBe(2)
    const view = oxView(s)
    expect(view.pausing).toBe(true)
    expect(view.open).toEqual([false, false])
    expect(view.blade).toBeNull()
    // Nothing can hurt during the pause — even on a generator that would otherwise take the hit:
    // the right lid is open at frame 10 and lit, so only the pause refuses it.
    s.frames = 10
    s.lit[1] = true
    expect(oxStrike(s, OX_GEN_X[1] - 6, 62 - 14, 12, 14, true, 56)).toBe(false)
    expect(s.hits).toBe(0)
    expect(s.lit[1]).toBe(true)
    // And a landing that would clang — the left lid is shut at frame 60 and lit — is refused too.
    s.frames = 60
    s.lit[0] = true
    const push = { vx: 0, vy: 0 }
    expect(oxBump(s, OX_GEN_X[0] - 6, 62 - 14, 12, 14, true, 56, push)).toBe(false)
    expect(s.clangs).toBe(0)
    // The pause runs out: round 2 begins from its own start, with the two lamps of round 1 still lit.
    for (let i = 0; i < OX_PAUSE_F; i++) advanceOx(s)
    expect(s.round).toBe(2)
    expect(s.hits).toBe(0)
    expect(s.lit).toEqual([true, true])
    expect(oxLamps(s)).toBe(2)
    expect(s.frames).toBe(0)
    expect(s.beltF).toBe(0)
    expect(s.pauseF).toBe(-1)
    expect(oxView(s).blade).toBe('in')
    expect(oxView(s).beltsStopped).toBe(true)
  })

  it('a death with one hit already earned in round 2 takes the round’s hit back and keeps round 1’s lamps', () => {
    const sim = oxSim({ x: 296, h: 14, clock: 10, round: 2 })
    const boss = oxField(sim)
    const state = boss.state
    expect(state.roundsWon).toBe(1)
    expect(oxLamps(state)).toBe(2)
    // A hit on the right generator through the real step: fall onto it while it is open.
    sim.player.x = OX_GEN_X[1] - 6
    sim.player.y = OX_GEN_TOP_Y - 14 - 6
    sim.player.vx = 0
    sim.player.vy = 1
    sim.player.grounded = false
    for (let f = 0; f < 30 && state.hits === 0; f++) stepSim(sim, IDLE)
    expect(state.hits).toBe(1)
    expect(state.lit).toEqual([true, false])
    expect(oxLamps(state)).toBe(3)
    respawnPlayer(sim)
    expect(state.round).toBe(2)
    expect(state.hits).toBe(0)
    expect(state.lit).toEqual([true, true])
    expect(oxLamps(state)).toBe(2)
    expect(state.frames).toBe(0)
    expect(state.beltF).toBe(0)
    expect(boss.status().ox?.beltsStopped).toBe(true)
    expect(boss.status().ox?.blade).toBe('in')
    expect(sim.player.x + PLAYER_W / 2).toBe(OX_SPAWN_X)
    stepSim(sim, IDLE)
    expect(boss.status().ox?.wind).toBe(1)
  })

  it('a death with one hit already earned in round 3 takes the round’s hit back and keeps the four lamps before it', () => {
    const sim = oxSim({ x: 296, h: 14, clock: 10, round: 3 })
    const boss = oxField(sim)
    const state = boss.state
    expect(state.roundsWon).toBe(2)
    expect(oxLamps(state)).toBe(4)
    sim.player.x = OX_GEN_X[1] - 6
    sim.player.y = OX_GEN_TOP_Y - 14 - 6
    sim.player.vx = 0
    sim.player.vy = 1
    sim.player.grounded = false
    for (let f = 0; f < 30 && state.hits === 0; f++) stepSim(sim, IDLE)
    expect(state.hits).toBe(1)
    expect(oxLamps(state)).toBe(5)
    respawnPlayer(sim)
    expect(state.round).toBe(3)
    expect(state.hits).toBe(0)
    expect(state.lit).toEqual([true, true])
    expect(oxLamps(state)).toBe(4)
    expect(state.frames).toBe(0)
    expect(boss.status().ox?.blade).toBeNull()
    expect(boss.status().ox?.beltsStopped).toBe(false)
    expect(boss.status().ox?.beltsOut).toBe(false)
    expect(sim.player.x + PLAYER_W / 2).toBe(OX_SPAWN_X)
    stepSim(sim, IDLE)
    expect(boss.status().ox?.wind).toBe(1)
    expect(fanDirection(sim.frames, 1, boss.fanClock!)).toBe(1)
  })

  it('the sixth hit wins the fight: the fans run down and the goal opens, six lamps lit', () => {
    const r = playOx({ x: OX_SPAWN_X, h: 14, clock: 0, air: 14, react: 36, keepSpawn: true, fight: true, rnd: seeded(1), limit: 8000 })
    expect(r.won).toBe(true)
    expect(r.hits).toBe(6)
    expect(r.roundsWon).toBe(3)
    const boss = oxField(r.sim)
    expect(boss.defeated()).toBe(true)
    expect(r.sim.goalReached).toBe(true)
    const ox = boss.status().ox!
    expect(ox.lamps).toBe(6)
    expect(ox.wind).toBe(0)
    expect(ox.paint.strength).toBeLessThan(0.5)
    expect(ox.open).toEqual([false, false])
    expect(ox.blade).toBeNull()
  })

  it('round 1: from the round’s start a dashed Pip shows the ride, and again every 5 s without a hit, starting at the lever swing', () => {
    const sim = oxSim({ keepSpawn: true, round: 1 })
    const boss = oxField(sim)
    // Standing on the floor the fist slams: the wait dodges the beat, so the round runs on.
    const step = dodger(sim)
    // It starts at the round's first lever swing (cycle frame 60), so the ride it shows is the ride
    // that works against this wind: the Echo rises while the old wind still blows and drifts with
    // the new one.
    expect(OX_HINT_AFTER_F).toBe(0)
    let start = -1
    for (let f = 1; f <= OX_CYCLE_F; f++) {
      step()
      if (boss.status().ox?.hint === 0) {
        start = f
        break
      }
    }
    expect(start).toBe(OX_BLOW_F - OX_LEVER_F)
    expect([OX_BLOW_F - OX_LEVER_F, OX_HALF_F + OX_BLOW_F - OX_LEVER_F]).toContain(boss.state.frames)
    for (let f = 1; f < OX_HINT_F; f++) step()
    expect(boss.status().ox?.hint).toBe(OX_HINT_F - 1)
    step()
    expect(boss.status().ox?.hint).toBe(-1)
    // It shows again every 5 s without a hit: 300 f after it started, at the same lever swing, and
    // again 300 f after that.
    for (const repeat of [1, 2]) {
      let again = -1
      for (let f = 1; f <= OX_CYCLE_F; f++) {
        step()
        if (boss.status().ox?.hint === 0) {
          again = f
          break
        }
      }
      expect(again, `repeat ${repeat}`).toBe(OX_CYCLE_F - OX_HINT_F)
      expect([OX_BLOW_F - OX_LEVER_F, OX_HALF_F + OX_BLOW_F - OX_LEVER_F]).toContain(boss.state.frames)
      for (let f = 0; f < OX_HINT_F; f++) step()
      expect(boss.status().ox?.hint, `repeat ${repeat} end`).toBe(-1)
    }
    // A hit hides it and stops it for the round: it only shows while the round has no hit.
    const s = createOxState()
    s.round = 1
    s.hintF = OX_HINT_AFTER_F - 10
    s.hintAt = 5
    s.frames = 10
    expect(oxStrike(s, OX_GEN_X[1] - 6, 62 - 14, 12, 14, true, 56)).toBe(true)
    expect(s.hintF).toBe(0)
    expect(s.hintAt).toBe(-1)
    expect(oxView(s).hint).toBe(-1)
    for (let f = 0; f < 1200; f++) advanceOx(s)
    expect(oxView(s).hint).toBe(-1)
    // Not in rounds 2 and 3.
    for (const round of [2, 3] as const) {
      const r2 = oxSim({ keepSpawn: true, round })
      const b2 = oxField(r2)
      for (let f = 0; f < 500; f++) stepSim(r2, IDLE)
      expect(b2.status().ox?.hint, `round ${round}`).toBe(-1)
    }
  })

  it('the round 1 hint shows and finishes before the first slam blow; a death resets the same way; an idle Pip still dies at the first blow', () => {
    const FIRST_BLOW = OX_SLAM_R1_WINDUP + OX_SLAM_WINDUP_F
    expect(FIRST_BLOW).toBe(354)
    expect(FIRST_BLOW / 60).toBeLessThanOrEqual(6)
    // The hint's ride followed exactly as the dashed Pip draws it (the first lever swing is the left ride).
    const leapP = OX_HINT_WIND_P + Math.abs(OX_GEN_X[0] - -1 * OX_HINT_LEAP_DRIFT - 182)
    const follow = (sim: ReturnType<typeof oxSim>, until: number) => {
      const state = oxField(sim).state
      let elapsedAtStart = -1
      let castAt = -1
      let hintEnd = -1
      let hitAt = -1
      let deathsAtCast = -1
      for (let t = 1; t <= until; t++) {
        const v = oxView(state)
        let inp: Partial<SimInput> = {}
        if (v.hint === 0 && elapsedAtStart < 0) elapsedAtStart = state.elapsedF
        if (elapsedAtStart >= 0 && hitAt < 0) {
          const p = t - elapsedAtStart // p = 1 on the hint's first frame
          if (p <= OX_HINT_JUMP_F) inp = { jump: true, jumpPressed: p === 1 }
          else if (p === OX_HINT_JUMP_F + 1) inp = { echoPressed: true }
          else if (p >= leapP) inp = { jump: p - leapP < OX_HINT_JUMP_HOLD_F, jumpPressed: p === leapP }
          if (p === OX_HINT_CAST_P) {
            castAt = t
            deathsAtCast = sim.deaths
          }
        }
        stepSim(sim, { ...IDLE, ...inp })
        if (hitAt < 0 && state.hits > 0) hitAt = t
        const now = oxView(state)
        if (hintEnd < 0 && elapsedAtStart >= 0 && now.hint === -1) hintEnd = t
      }
      return { elapsedAtStart, castAt, hintEnd, hitAt, deathsAtCast }
    }
    // From the round's start: the hint starts at the round's first lever swing (elapsed 60), its cast
    // point at 117, the hint ends at 310 — all before the first blow at 354 — and the follower
    // reaches the cast point alive and lands the ride's hit inside the hint. (The hint's ride ends
    // on the generator; the slam is a separate attack and still hits him where he lands.)
    const a = follow(oxSim({ keepSpawn: true, round: 1 }), FIRST_BLOW + 6)
    expect(a.elapsedAtStart).toBe(OX_BLOW_F - OX_LEVER_F)
    expect(a.castAt - a.elapsedAtStart).toBe(OX_HINT_CAST_P)
    expect(a.castAt).toBeLessThan(FIRST_BLOW)
    expect(a.deathsAtCast).toBe(0)
    expect(a.hintEnd).toBeLessThan(FIRST_BLOW)
    expect(a.hitAt).toBeGreaterThan(0)
    expect(a.hitAt).toBeLessThanOrEqual(a.hintEnd) // the hit lands inside the hint (and hides it)
    // An idle small Pip at the spawn dies at the first blow (elapsed 354, within 6 s).
    const idle = oxSim({ keepSpawn: true, round: 1 })
    let diedAt = -1
    for (let t = 1; t <= FIRST_BLOW + 6 && diedAt < 0; t++) {
      stepSim(idle, IDLE)
      if (idle.deaths > 0) diedAt = t
    }
    expect(diedAt).toBe(FIRST_BLOW)
    // After a death the hint resets to the same start: the idle Pip dies at 354, then the follower
    // sees the hint at the first lever swing and reaches the cast point before the next blow.
    const after = oxSim({ keepSpawn: true, round: 1 })
    for (let t = 1; t <= FIRST_BLOW; t++) stepSim(after, IDLE)
    expect(after.deaths).toBe(1)
    const b = follow(after, FIRST_BLOW + 6)
    expect(b.elapsedAtStart).toBe(OX_BLOW_F - OX_LEVER_F)
    expect(b.castAt - b.elapsedAtStart).toBe(OX_HINT_CAST_P)
    expect(b.castAt).toBeLessThan(FIRST_BLOW)
    expect(b.deathsAtCast).toBe(1) // the death before the reset; no second death before the cast point
    expect(b.hintEnd).toBeLessThan(FIRST_BLOW)
    expect(b.hitAt).toBeGreaterThan(0)
    expect(b.hitAt).toBeLessThanOrEqual(b.hintEnd)
  })

  it('draws the dashed ride in the hint colour while it shows', () => {
    const inks = (hint: number): string[] => {
      const state = createOxState()
      state.hintAt = hint
      const rects: string[] = []
      const ctx = {
        fillStyle: '',
        globalAlpha: 1,
        fillRect() {
          rects.push(String((this as unknown as { fillStyle: string }).fillStyle))
        },
        beginPath() {},
        moveTo() {},
        lineTo() {},
        closePath() {},
        fill() {},
      } as unknown as CanvasRenderingContext2D
      drawOxHint(ctx, oxView(state))
      return rects
    }
    expect(inks(60)).toContain('#9FD4E8')
    expect(inks(200)).toContain('#9FD4E8')
    expect(inks(-1)).not.toContain('#9FD4E8')
  })

  it('the dashed ride shows a ride that works in the real room, to the left and to the right', () => {
    // Follow the hint's own ride through the real step: jump held to the apex, cast there (the C
    // mark), ride up at the room's lift, drift with the new wind, leap when the Echo's middle
    // reaches the open generator's middle less OX_HINT_LEAP_DRIFT, land.
    const ride = (clock: number): { hit: boolean; clangs: number; side: number; hitP: number } => {
      const sim = oxSim({ clock })
      const boss = oxField(sim)
      const state = boss.state
      const dir: 1 | -1 = clock === OX_BLOW_F - OX_LEVER_F ? -1 : 1
      const side = dir === -1 ? 0 : 1
      const leapP = OX_HINT_WIND_P + Math.abs(OX_GEN_X[side] - dir * OX_HINT_LEAP_DRIFT - 182)
      let hitP = -1
      let clangsAtHit = 0
      for (let p = 1; p <= OX_HINT_F; p++) {
        if (p <= OX_HINT_JUMP_F) stepSim(sim, { ...IDLE, jump: true, jumpPressed: p === 1 })
        else if (p === OX_HINT_JUMP_F + 1) stepSim(sim, { ...IDLE, echoPressed: true })
        else if (p >= leapP && hitP < 0) stepSim(sim, { ...IDLE, jump: p - leapP < OX_HINT_JUMP_HOLD_F, jumpPressed: p === leapP })
        else stepSim(sim, IDLE)
        if (hitP < 0 && state.hits > 0) {
          hitP = p
          clangsAtHit = state.clangs
        }
      }
      return { hit: state.hits > 0, clangs: clangsAtHit, side, hitP }
    }
    const left = ride(OX_BLOW_F - OX_LEVER_F)
    expect(left.hit, 'left ride').toBe(true)
    expect(left.clangs, 'left clangs before the hit').toBe(0)
    expect(left.side).toBe(0)
    expect(left.hitP).toBeLessThan(OX_HINT_F)
    const right = ride(OX_HALF_F + OX_BLOW_F - OX_LEVER_F)
    expect(right.hit, 'right ride').toBe(true)
    expect(right.clangs, 'right clangs before the hit').toBe(0)
    expect(right.side).toBe(1)
    expect(right.hitP).toBeLessThan(OX_HINT_F)
  })

  it('the hint holds the apex cast: the dashed Pip at the jump apex with the C mark for 30 f, then the Echo', () => {
    const rects = (hint: number): { x: number; y: number; w: number; h: number; ink: string }[] => {
      const state = createOxState()
      state.frames = OX_BLOW_F - OX_LEVER_F
      state.hintAt = hint
      const out: { x: number; y: number; w: number; h: number; ink: string }[] = []
      const ctx = {
        fillStyle: '',
        globalAlpha: 1,
        fillRect(x: number, y: number, w: number, h: number) {
          out.push({ x, y, w, h, ink: String((this as unknown as { fillStyle: string }).fillStyle) })
        },
        beginPath() {},
        moveTo() {},
        lineTo() {},
        closePath() {},
        fill() {},
      } as unknown as CanvasRenderingContext2D
      drawOxHint(ctx, oxView(state))
      return out
    }
    const HINT = '#9FD4E8'
    // At the jump apex: the dashed Pip is drawn in Pip's own 16 x 16 shape (ears at the top row,
    // body and feet below), its feet 70 px above the floor, and the C keycap is drawn beside it
    // (an 11 x 11 hint-coloured cap with a dark C inside).
    for (let p = OX_HINT_JUMP_F; p < OX_HINT_CAST_P; p++) {
      const rs = rects(p)
      const pip = rs.filter((r) => r.ink === HINT && r.y >= 120 && r.y < OX_HINT_CAST_FEET_Y)
      expect(pip.length, `apex Pip at ${p}`).toBeGreaterThan(0)
      // Pip's 16 x 16 frame has an empty top row: his ears are the topmost drawn row, one below it.
      expect(Math.min(...pip.map((r) => r.y)), `apex Pip top at ${p}`).toBe(OX_HINT_CAST_FEET_Y - 15)
      expect(Math.max(...pip.map((r) => r.y + r.h)), `apex Pip feet at ${p}`).toBe(OX_HINT_CAST_FEET_Y)
      // Pip's two ears on the top row, 8 px apart, not a hollow box: his own shape, dashed.
      const topRow = pip.filter((r) => r.y === OX_HINT_CAST_FEET_Y - 15).map((r) => r.x).sort((a, b) => a - b)
      expect(topRow, `ears at ${p}`).toEqual([178, 186])
      expect(rs.some((r) => r.ink === HINT && r.w === 11 && r.h === 11 && r.y === OX_HINT_CAST_FEET_Y - 30), `C cap at ${p}`).toBe(true)
      // No Echo before the cast: nothing drawn in the Echo's 32 px width at its place.
      expect(rs.some((r) => r.ink === HINT && r.y === OX_HINT_CAST_FEET_Y && r.x === 166), `no Echo at ${p}`).toBe(false)
    }
    expect(OX_HINT_CAST_P - OX_HINT_JUMP_F).toBe(30)
    // The frame of the cast: the Echo appears under Pip as the game's 32 x 4 Echo box (a solid cyan
    // platform with a bright top line), and the C cap is gone.
    const cast = rects(OX_HINT_CAST_P)
    expect(cast.some((r) => r.ink === HINT && r.x === 166 && r.y === OX_HINT_CAST_FEET_Y && r.w === 32 && r.h === 1)).toBe(true)
    expect(cast.some((r) => r.ink === '#E8F8FF' && r.x === 167 && r.y === OX_HINT_CAST_FEET_Y + 1 && r.w === 30 && r.h === 1)).toBe(true)
    expect(cast.some((r) => r.w === 11 && r.h === 11)).toBe(false)
    // Before the apex hold (the jump) no C cap yet, and the Pip is below the apex.
    const rising = rects(Math.floor(OX_HINT_JUMP_F / 2))
    expect(rising.some((r) => r.w === 11 && r.h === 11)).toBe(false)
    expect(Math.max(...rising.filter((r) => r.ink === HINT).map((r) => r.y + r.h))).toBeGreaterThan(OX_HINT_CAST_FEET_Y)
    // On the ride the dashed Pip stands on the Echo box: idle pose, feet at the Echo's top.
    const ride = rects(OX_HINT_WIND_P + 10)
    const echoAt = ride.filter((r) => r.ink === HINT && r.w === 32 && r.h === 1)
    expect(echoAt.length, 'Echo box on the ride').toBeGreaterThan(0)
    expect(ride.some((r) => r.ink === HINT && r.y + r.h === OX_RIDE_TOP_Y), 'Pip stands on the Echo').toBe(true)
  })

  it('the ride in the real room: all three rounds lift the Echo 2 px a frame; every other room keeps 1 px a frame', () => {
    for (const round of [1, 2, 3] as const) {
      const sim = oxSim({ clock: OX_BLOW_F - OX_LEVER_F, round })
      for (let i = 0; i < OX_HINT_JUMP_F; i++) stepSim(sim, { ...IDLE, jump: true, jumpPressed: i === 0 })
      stepSim(sim, { ...IDLE, echoPressed: true })
      const echo = sim.field.echoes[0]
      expect(echo, `round ${round}`).toBeDefined()
      // The Echo stops 116 px above the floor: its top at OX_RIDE_TOP_Y.
      expect(OX_FLOOR_Y - OX_RIDE_TOP_Y).toBe(116)
      // Cast at the jump apex, 70 px above the floor; the Echo rises once on the frame it appears.
      expect(OX_FLOOR_Y - echo.y, `round ${round} cast height`).toBeGreaterThanOrEqual(70)
      expect(OX_FLOOR_Y - echo.y, `round ${round} cast height`).toBeLessThanOrEqual(73)
      const rise = oxEchoRise(oxField(sim).state)
      expect(rise, `round ${round} lift`).toBe(OX_ECHO_RISE_PX_F)
      expect(OX_ECHO_RISE_PX_F, 'the room lift').toBe(2)
      // The view the picture reads carries the same lift: the updraft arrows and the hint rise with it.
      expect(oxField(sim).status().ox?.echoRise, `round ${round} view lift`).toBe(rise)
      // Its rise in 10 f: 2 px a frame in every round of his room.
      const y0 = echo.y
      for (let i = 0; i < 10; i++) stepSim(sim, IDLE)
      const moved = y0 - (sim.field.echoes[0]?.y ?? y0)
      expect(moved, `round ${round} rise in 10 f`).toBeCloseTo(10 * rise, 1)
      // To the top: 46 px from the apex, 23 f at 2 px/f in every round.
      let top = sim.field.echoes[0]?.y ?? y0
      for (let i = 0; i < 60; i++) {
        stepSim(sim, IDLE)
        top = sim.field.echoes[0]?.y ?? top
      }
      expect(Math.abs(top - OX_RIDE_TOP_Y), `round ${round} top`).toBeLessThanOrEqual(1)
      // Once the new wind blows, the fans' air drifts it 1 px a frame (not faster), in every round.
      for (let i = 0; i < 4 * OX_CYCLE_F && oxWind(sim.frames) !== -1; i++) stepSim(sim, IDLE)
      expect(oxWind(sim.frames), `round ${round} wind`).toBe(-1)
      const x0 = sim.field.echoes[0]!.x
      const f0 = sim.frames
      for (let i = 0; i < 10; i++) stepSim(sim, IDLE)
      expect(sim.field.echoes[0]!.x - x0, `round ${round} drift`).toBeCloseTo(-(sim.frames - f0), 5)
    }
    // Every other room keeps the world's 1 px/f: the ox's control is absent there.
    expect(simRulesFor('test-4-1').boss?.forceControl).toBeUndefined()
    expect(simRulesFor('test-tempest').boss?.forceControl).toBeUndefined()
  })

  it('draws the hit as a warm burst and a yelp on the generator hit, and the clang as a cool burst', () => {
    const drawn = (state: ReturnType<typeof createOxState>): { x: number; y: number; w: number; h: number; ink: string }[] => {
      const rects: { x: number; y: number; w: number; h: number; ink: string }[] = []
      const ctx = {
        fillStyle: '',
        globalAlpha: 1,
        fillRect(x: number, y: number, w: number, h: number) {
          rects.push({ x, y, w, h, ink: String((this as unknown as { fillStyle: string }).fillStyle) })
        },
        beginPath() {},
        moveTo() {},
        lineTo() {},
        closePath() {},
        fill() {},
      } as unknown as CanvasRenderingContext2D
      drawOx(ctx, oxView(state), 192, 194)
      return rects
    }
    type Rect = { x: number; y: number; w: number; h: number; ink: string }
    const near = (rects: Rect[], side: number): Rect[] =>
      rects.filter((r) => r.x + r.w / 2 >= OX_GEN_X[side] - 30 && r.x + r.w / 2 <= OX_GEN_X[side] + 30)
    // A hit on the right generator: warm burst core, squeezed eyes and the open yelp mouth.
    const hit = createOxState()
    hit.frames = 10
    hit.lit[1] = false
    hit.hits = 1
    hit.hitAge = 0
    hit.hitSide = 1
    const hitRects = drawn(hit)
    expect(near(hitRects, 1).some((r) => r.ink === '#FFD27A' && r.w === 12 && r.h === 12)).toBe(true)
    expect(near(hitRects, 0).some((r) => r.ink === '#FFD27A' && r.w === 12 && r.h === 12)).toBe(false)
    expect(oxPose(oxView(hit)).mood).toBe('wince')
    // A clang on the left generator (shut at frame 10): cool white burst on the left only.
    const clang = createOxState()
    clang.frames = 10
    clang.clangs = 1
    clang.clangAge = 0
    clang.clangSide = 0
    const clangRects = drawn(clang)
    expect(near(clangRects, 0).some((r) => r.ink === '#E8F4FF')).toBe(true)
    expect(near(clangRects, 1).some((r) => r.ink === '#E8F4FF')).toBe(false)
    expect(oxPose(oxView(clang)).mood).not.toBe('wince')
  })
})

describe('the longest wait for the right wind after a miss', () => {
  it('is 210 f (3.5 s) in every round — round 3 waits for the wrong wind and rides up into it — with 1 s of reaction 270 f', () => {
    const max = (round: 1 | 2 | 3, side: -1 | 0 | 1, react: number): number => {
      let m = 0
      for (let f = 0; f < OX_CYCLE_F; f++) m = Math.max(m, oxWindWait(round, side, f, react))
      return m
    }
    for (const round of [1, 2, 3] as const) {
      for (const side of [0, 1] as const) {
        expect(max(round, side, 0), `round ${round} side ${side}`).toBe(210)
        expect(max(round, side, 36), `round ${round} side ${side} react 36`).toBe(246)
        expect(max(round, side, 60), `round ${round} side ${side} react 60`).toBe(270)
      }
    }
  })
})

describe('the spec mirror of the ox’s fight', () => {
  const SPEC_PATH = resolve(import.meta.dirname, '../../spec/world-4-boss.md')
  /** Every number the page states, mapped to the value the fight itself uses. */
  const NUMBERS: Readonly<Record<string, number>> = {
    OX_FLOOR_Y,
    OX_ROOM_W,
    OX_MIDDLE_X,
    'OX_GEN_X[0]': OX_GEN_X[0],
    'OX_GEN_X[1]': OX_GEN_X[1],
    OX_GEN_TOP_Y,
    OX_GEN_REACH,
    'OX_ROOF.y': OX_ROOF.y,
    'OX_ROOF.h': OX_ROOF.h,
    OX_LAND_SLOP,
    OX_BLOW_F,
    OX_STILL_F,
    OX_HALF_F,
    OX_CYCLE_F,
    OX_LEVER_F,
    OX_COAST_F,
    OX_ECHO_RISE_PX_F,
    OX_BELT_STOP_F,
    OX_BELT_PIP_PX_F,
    'OX_BLADE_BOXES[0][0]': OX_BLADE_BOXES[0][0],
    'OX_BLADE_BOXES[0][1]': OX_BLADE_BOXES[0][1],
    'OX_BLADE_BOXES[1][0]': OX_BLADE_BOXES[1][0],
    'OX_BLADE_BOXES[1][1]': OX_BLADE_BOXES[1][1],
    OX_BLADE_H,
    OX_BLADE_INSET,
    OX_BLADE_PERIOD_F,
    OX_FIRST_BLADE_F,
    OX_PAUSE_F,
    OX_HINT_AFTER_F,
    OX_HINT_F,
    OX_RIDE_TOP_Y,
    OX_LOOK_F,
    OX_PULL_F,
    OX_THROW_VX,
    OX_THROW_VY,
    OX_HITS_TO_WIN,
    OX_LAMPS,
    OX_HIT_POSE_F,
    OX_BUMP_VX,
    OX_BUMP_VY,
    OX_SLAM_HALF_W,
    OX_SLAM_MIN_X,
    OX_SLAM_MAX_X,
    OX_SLAM_H,
    OX_SLAM_TOP_Y,
    OX_SLAM_WINDUP_F,
    OX_SLAM_BLOW_F,
    OX_SLAM_HEADS_UP_F,
    OX_SLAM_R1_WINDUP,
    OX_SLAM_R2_WINDUP,
    OX_SLAM_R3_WINDUP,
    OX_STRIP_X0,
    OX_STRIP_X1,
    OX_STRIP_Y0,
    OX_STRIP_Y1,
    OX_STRIP_FROM_F,
    OX_STRIP_TO_F,
    OX_ENTRANCE_F,
    'OX_ENTRANCE.peek': OX_ENTRANCE.peek,
    'OX_ENTRANCE.rise[0]': OX_ENTRANCE.rise[0],
    'OX_ENTRANCE.rise[1]': OX_ENTRANCE.rise[1],
    'OX_ENTRANCE.reach[0]': OX_ENTRANCE.reach[0],
    'OX_ENTRANCE.reach[1]': OX_ENTRANCE.reach[1],
    'OX_ENTRANCE.straight[0]': OX_ENTRANCE.straight[0],
    'OX_ENTRANCE.straight[1]': OX_ENTRANCE.straight[1],
    'OX_ENTRANCE.grab[0]': OX_ENTRANCE.grab[0],
    'OX_ENTRANCE.grab[1]': OX_ENTRANCE.grab[1],
    'OX_ENTRANCE.haul[0]': OX_ENTRANCE.haul[0],
    'OX_ENTRANCE.haul[1]': OX_ENTRANCE.haul[1],
    'OX_ENTRANCE.lights[0]': OX_ENTRANCE.lights[0],
    'OX_ENTRANCE.lights[1]': OX_ENTRANCE.lights[1],
    'OX_ENTRANCE.bright[0]': OX_ENTRANCE.bright[0],
    'OX_ENTRANCE.bright[1]': OX_ENTRANCE.bright[1],
    'OX_ENTRANCE.wind[0]': OX_ENTRANCE.wind[0],
    'OX_ENTRANCE.wind[1]': OX_ENTRANCE.wind[1],
    OX_ENDING_F,
    OX_ENDING_SKIP_F,
    'OX_ENDING.snap[0]': OX_ENDING.snap[0],
    'OX_ENDING.snap[1]': OX_ENDING.snap[1],
    'OX_ENDING.fansDown[0]': OX_ENDING.fansDown[0],
    'OX_ENDING.fansDown[1]': OX_ENDING.fansDown[1],
    'OX_ENDING.lampsOut[0]': OX_ENDING.lampsOut[0],
    'OX_ENDING.lampsOut[1]': OX_ENDING.lampsOut[1],
    'OX_ENDING.sunrise[0]': OX_ENDING.sunrise[0],
    'OX_ENDING.sunrise[1]': OX_ENDING.sunrise[1],
    'OX_ENDING.reach[0]': OX_ENDING.reach[0],
    'OX_ENDING.reach[1]': OX_ENDING.reach[1],
    'OX_ENDING.hang[0]': OX_ENDING.hang[0],
    'OX_ENDING.hang[1]': OX_ENDING.hang[1],
    'OX_ENDING.back[0]': OX_ENDING.back[0],
    'OX_ENDING.back[1]': OX_ENDING.back[1],
    'OX_ENDING.yawn[0]': OX_ENDING.yawn[0],
    'OX_ENDING.yawn[1]': OX_ENDING.yawn[1],
    'OX_ENDING.lie[0]': OX_ENDING.lie[0],
    'OX_ENDING.lie[1]': OX_ENDING.lie[1],
    'OX_ENDING.door[0]': OX_ENDING.door[0],
    'OX_ENDING.door[1]': OX_ENDING.door[1],
  }

  /** The rows of the page's numbers table: `| \`NAME\` | value |`. */
  function parseNumbers(): Record<string, number> {
    const rows: Record<string, number> = {}
    for (const line of readFileSync(SPEC_PATH, 'utf8').split('\n')) {
      const m = /^\|\s*`([A-Za-z0-9_.\[\]]+)`\s*\|\s*(-?\d+(?:\.\d+)?)\s*\|$/.exec(line.trim())
      if (m !== null) rows[m[1]] = Number(m[2])
    }
    return rows
  }

  it('states every number the fight uses, and each one equals the value in ox.ts and ox-show.ts', () => {
    const rows = parseNumbers()
    expect(Object.keys(rows).sort()).toEqual(Object.keys(NUMBERS).sort())
    for (const [name, value] of Object.entries(rows)) expect(value, name).toBe(NUMBERS[name])
  })

  it('describes the idea, the room, the three rounds, the hits, what restarts, the entrance and the ending', () => {
    const text = readFileSync(SPEC_PATH, 'utf8')
    for (const heading of ['## The idea', '## The room', '### Round 1', '### Round 2', '### Round 3', '## Hits', '## What restarts', '## The entrance', '## The ending', '## The numbers']) {
      expect(text.includes(heading), heading).toBe(true)
    }
    // The old machine's attack table is gone.
    expect(text).not.toContain('gale-sweep')
    expect(text).not.toContain('STORMWRIGHT_TELEGRAPH_MIN_F')
  })
})

describe('the aimed fist slam: the beat, the place, the hitboxes and the picture', () => {
  /** The elapsed frames a fresh state of `round` runs, recording each frame's slam and place. */
  const beats = (round: 1 | 2 | 3, frames: number, pipMid = OX_MIDDLE_X): { el: number; slam: string; place: number; headsUp: boolean; strip: string }[] => {
    const s = createOxState()
    s.round = round
    s.elapsedF = 0
    s.frames = 0
    s.pipMid = pipMid
    const out: { el: number; slam: string; place: number; headsUp: boolean; strip: string }[] = []
    for (let f = 0; f < frames; f++) {
      advanceOx(s)
      const v = oxView(s)
      out.push({ el: s.elapsedF, slam: v.slam, place: v.slamPlace, headsUp: v.headsUp, strip: v.strip })
    }
    return out
  }

  it('beats on the round’s own clock: round 1 wind-up 310 + 300k (heads-up 270), round 2 290 + 180k, round 3 160 + 150k; blows 44..49 after the wind-up', () => {
    expect([OX_SLAM_WINDUP_F, OX_SLAM_BLOW_F, OX_SLAM_HEADS_UP_F]).toEqual([44, 6, 40])
    expect([OX_SLAM_R1_WINDUP, OX_SLAM_R2_WINDUP, OX_SLAM_R3_WINDUP]).toEqual([310, 290, 160])
    const r1 = beats(1, 1000)
    const r2 = beats(2, 1000)
    const r3 = beats(3, 1000)
    const windups = (bs: ReturnType<typeof beats>): number[] => bs.filter((b) => b.slam === 'windup' && (b.el === 0 || bs[b.el - 2]?.slam !== 'windup')).map((b) => b.el)
    const blows = (bs: ReturnType<typeof beats>): number[] => bs.filter((b) => b.slam === 'blow' && (b.el === 0 || bs[b.el - 2]?.slam !== 'blow')).map((b) => b.el)
    expect(windups(r1)).toEqual([310, 610, 910])
    expect(blows(r1)).toEqual([354, 654, 954])
    expect(windups(r2)).toEqual([290, 470, 650, 830])
    expect(blows(r2)).toEqual([334, 514, 694, 874])
    expect(windups(r3)).toEqual([160, 310, 460, 610, 760, 910])
    expect(blows(r3)).toEqual([204, 354, 504, 654, 804, 954])
    // Every blow lasts the 6 frames 44..49 of the slam.
    for (const bs of [r1, r2, r3]) for (let i = 0; i < bs.length; i++) if (bs[i].slam === 'blow') expect(oxSlamBlowing({ ...createOxState(), slamF: i % 50 })).toBe(i % 50 >= 44 && i % 50 < 50)
    // Round 1's heads-up: the 40 frames before each wind-up, round 1 only; the cue to blow is 84 f (1.4 s).
    const up = r1.filter((b) => b.headsUp).map((b) => b.el)
    expect(up.slice(0, 40)).toEqual(Array.from({ length: 40 }, (_, i) => 270 + i))
    expect(up.slice(40, 80)).toEqual(Array.from({ length: 40 }, (_, i) => 570 + i))
    expect(up.slice(80)).toEqual(Array.from({ length: 40 }, (_, i) => 870 + i))
    expect(354 - 270).toBe(84)
    for (const bs of [r2, r3]) expect(bs.some((b) => b.headsUp)).toBe(false)
    // The helpers agree.
    expect(oxSlamWindupAt(1, 310)).toBe(true)
    expect(oxSlamWindupAt(1, 10)).toBe(false)
    expect(oxSlamWindupAt(2, 290)).toBe(true)
    expect(oxSlamWindupAt(3, 160)).toBe(true)
    expect(oxSlamHeadsUpAt(1, 270)).toBe(true)
    expect(oxSlamHeadsUpAt(1, 310)).toBe(false)
  })

  it('the place latches on Pip’s middle at the wind-up’s first frame and clamps to both walls: [64, 320]', () => {
    expect([OX_SLAM_MIN_X, OX_SLAM_MAX_X]).toEqual([64, 320])
    for (const [pipMid, want] of [[10, 64], [64, 64], [200, 200], [320, 320], [380, 320], [40, 64], [344, 320]] as const) {
      const s = createOxState()
      s.round = 1
      s.pipMid = pipMid
      for (let f = 0; f < 310; f++) advanceOx(s)
      expect(s.slamF, `mid ${pipMid}`).toBe(0)
      expect(s.slamPlace, `mid ${pipMid}`).toBe(want)
      // Moving after the latch does not move the band.
      s.pipMid = 192
      for (let f = 0; f < 44; f++) advanceOx(s)
      expect(s.slamPlace, `mid ${pipMid} held`).toBe(want)
      expect(oxView(s).slam).toBe('blow')
      expect(oxView(s).slamPlace).toBe(want)
    }
  })

  it('the hitbox is only the blow’s 6 frames: the band [place - 48, place + 48] x [194, 208]; above y 194, outside the band, or not on the floor is not hit', () => {
    const s = createOxState()
    s.round = 1
    s.slamPlace = 192
    const box = { x: 186, y: 194, w: 12, h: 14 }
    // The wind-up: no hitbox.
    for (let f = 0; f < OX_SLAM_WINDUP_F; f++) {
      s.slamF = f
      expect(oxSlamHits(s, box.x, box.y, box.w, box.h), `wind-up ${f}`).toBe(false)
    }
    for (let f = OX_SLAM_WINDUP_F; f < OX_SLAM_WINDUP_F + OX_SLAM_BLOW_F; f++) {
      s.slamF = f
      expect(oxSlamHits(s, box.x, box.y, box.w, box.h), `blow ${f}`).toBe(true)
      // Above y 194 (feet at 194), outside the band (middle 192 + 54), or off the floor: no hit.
      expect(oxSlamHits(s, box.x, box.y - box.h, box.w, box.h), `above ${f}`).toBe(false) // feet at 194
      expect(oxSlamHits(s, 192 + OX_SLAM_HALF_W, box.y, box.w, box.h), `outside right ${f}`).toBe(false)
      expect(oxSlamHits(s, 192 - OX_SLAM_HALF_W - box.w, box.y, box.w, box.h), `outside left ${f}`).toBe(false)
      expect(oxSlamHits(s, box.x, OX_FLOOR_Y, box.w, box.h), `below the floor ${f}`).toBe(false)
    }
    s.slamF = -1
    expect(oxSlamHits(s, box.x, box.y, box.w, box.h)).toBe(false)
    // The band's box is exactly [place - 48, place + 48] x [194, 208].
    s.slamF = OX_SLAM_WINDUP_F
    expect(OX_SLAM_TOP_Y).toBe(194)
    expect(OX_SLAM_H).toBe(14)
    expect(oxSlamHits(s, 192 + OX_SLAM_HALF_W - 1, 194, 12, 14)).toBe(true)
    expect(oxSlamHits(s, 192 - OX_SLAM_HALF_W - 11, 194, 12, 14)).toBe(true)
    expect(oxSlamHits(s, 192 - OX_SLAM_HALF_W - 12, 194, 12, 14)).toBe(false)
  })

  it('round 3’s steam strip hits only in pullF 24..29, in [128, 256] x [76, 96]; a rider above y 76 or outside x is not hit', () => {
    expect([OX_STRIP_FROM_F, OX_STRIP_TO_F]).toEqual([24, 29])
    expect([OX_STRIP_X0, OX_STRIP_X1, OX_STRIP_Y0, OX_STRIP_Y1]).toEqual([128, 256, 76, 96])
    const s = createOxState()
    s.round = 3
    const rider = { x: 186, y: 78, w: 12, h: 14 } // feet at 92, on the Echo at ride height
    for (let f = -1; f <= 35; f++) {
      s.pullF = f
      const want = f >= 24 && f <= 29
      expect(oxStripHits(s, rider.x, rider.y, rider.w, rider.h), `pullF ${f}`).toBe(want)
      if (want) {
        expect(oxStripHits(s, rider.x, 62, rider.w, rider.h), `above y 76 at ${f}`).toBe(false) // feet at 76
        expect(oxStripHits(s, OX_STRIP_X1, rider.y, rider.w, rider.h), `outside x at ${f}`).toBe(false)
        expect(oxStripHits(s, OX_STRIP_X0 - rider.w, rider.y, rider.w, rider.h), `outside left x at ${f}`).toBe(false)
        expect(oxStripHits(s, rider.x, OX_STRIP_Y1, rider.w, rider.h), `below y 96 at ${f}`).toBe(false)
      }
    }
    // Only round 3.
    for (const round of [1, 2] as const) {
      const o = createOxState()
      o.round = round
      o.pullF = 24
      expect(oxStripHits(o, rider.x, rider.y, rider.w, rider.h), `round ${round}`).toBe(false)
    }
    // The strip's picture: outline from the look to the blow, bright on the blow.
    const view = (round: 1 | 2 | 3, pull: number, looking: boolean): string => {
      const v = createOxState()
      v.round = round
      v.pullF = pull
      v.lookWind = looking ? 1 : 0
      v.lookSpan = looking ? OX_LOOK_F : 0
      v.lookF = looking ? 1 : 0
      v.echoAlive = true
      v.echoX = 192
      v.echoY = OX_RIDE_TOP_Y
      return oxView(v).strip
    }
    expect(view(3, -1, true)).toBe('warn')
    expect(view(3, 0, false)).toBe('warn')
    expect(view(3, 23, false)).toBe('warn')
    expect(view(3, 24, false)).toBe('blow')
    expect(view(3, 29, false)).toBe('blow')
    expect(view(3, -1, false)).toBe('none')
    expect(view(1, 24, false)).toBe('none')
    expect(view(2, 24, false)).toBe('none')
  })

  it('round 3: a floor beat that overlaps his look or haul at an Echo is skipped; one that does not still runs', () => {
    // An Echo up in the wind from the left wind's start: look 150..169, haul 170..199 — the beat's
    // wind-up at 160 overlaps the look and is skipped: no wind-up, no blow at 204..209.
    const s = createOxState()
    s.round = 3
    const seen: { el: number; slam: string }[] = []
    for (let f = 0; f < 400; f++) {
      advanceOx(s)
      // The Echo arrives at ride height as the left wind starts (elapsed 150) and lives its 240 f.
      const alive = s.elapsedF >= 150 && s.elapsedF <= 390
      oxWatch(s, alive, 192, OX_RIDE_TOP_Y)
      const v = oxView(s)
      seen.push({ el: s.elapsedF, slam: v.slam })
    }
    expect(seen.filter((x) => x.el >= 160 && x.el <= 209 && x.slam !== 'none')).toEqual([])
    // The Echo is gone after its life: the next beat at 310 is not skipped.
    expect(seen.find((x) => x.el === 310)?.slam).toBe('windup')
    expect(seen.find((x) => x.el === 354)?.slam).toBe('blow')
    // A look that starts in the middle of a wind-up cancels it: no blow.
    const c = createOxState()
    c.round = 3
    for (let f = 0; f < 320; f++) {
      advanceOx(c)
      oxWatch(c, false, 0, 0)
    }
    expect(oxView(c).slam).toBe('windup')
    // The Echo arrives at ride height at 320 in the blowing wind: the look starts and clears the beat.
    advanceOx(c)
    oxWatch(c, true, 192, OX_RIDE_TOP_Y)
    expect(c.slamF).toBe(-1)
    expect(oxView(c).slam).toBe('none')
    for (let f = 0; f < 50; f++) {
      advanceOx(c)
      oxWatch(c, true, 192, OX_RIDE_TOP_Y)
      expect(oxView(c).slam, `frame ${f}`).toBe('none')
    }
  })

  it('death, R and setPhase clear the telegraph and any running slam; the pause, the ending and a defeated fight never hit', () => {
    // Death (respawnPlayer) during the wind-up: the slam and its telegraph are gone, the clock at 0.
    const sim = oxSim({ x: 192, h: 14, clock: 0, round: 1 })
    const boss = oxField(sim)
    const state = boss.state
    for (let f = 0; f < 320; f++) stepSim(sim, { ...IDLE, jump: f >= 300 && f < 315, jumpPressed: f === 300 })
    expect(boss.status().ox?.slam).toBe('windup')
    respawnPlayer(sim)
    expect(state.slamF).toBe(-1)
    expect(state.elapsedF).toBe(0)
    expect(boss.status().ox?.slam).toBe('none')
    expect(boss.status().ox?.headsUp).toBe(false)
    // `?phase=2` and `?phase=3`: the beat starts from the round's own start — the first blow is the
    // round's first (334, 204), not a leftover of the round before.
    for (const [phase, firstBlow, firstHeadsUp] of [[2, 334, -1], [3, 204, -1]] as const) {
      const r = oxSim({ keepSpawn: true })
      const b = oxField(r)
      b.setPhase?.(phase - 1)
      expect(b.state.elapsedF).toBe(0)
      const step = dodger(r)
      let blowAt = -1
      let headsUpAt = -1
      for (let f = 1; f <= 400 && blowAt < 0; f++) {
        step()
        const ox = b.status().ox!
        if (ox.headsUp && headsUpAt < 0) headsUpAt = f
        if (ox.slam === 'blow' && blowAt < 0) blowAt = f
      }
      expect(blowAt, `phase ${phase}`).toBe(firstBlow)
      expect(headsUpAt, `phase ${phase}`).toBe(firstHeadsUp)
    }
    // The pause: nothing hits.
    const p = createOxState()
    p.round = 2
    p.pauseF = 10
    p.slamF = OX_SLAM_WINDUP_F
    p.slamPlace = 192
    expect(oxSlamHits(p, 186, 194, 12, 14)).toBe(false)
    p.pullF = 24
    expect(oxStripHits(p, 186, 78, 12, 14)).toBe(false)
    // Defeated (the ending): nothing hits, nothing is drawn.
    const d = createOxState()
    d.round = 3
    d.roundsWon = 3
    d.slamF = OX_SLAM_WINDUP_F
    d.slamPlace = 192
    d.pullF = 24
    d.elapsedF = 270
    expect(oxSlamHits(d, 186, 194, 12, 14)).toBe(false)
    expect(oxStripHits(d, 186, 78, 12, 14)).toBe(false)
    expect(oxView(d).slam).toBe('none')
    expect(oxView(d).strip).toBe('none')
    expect(oxView(d).headsUp).toBe(false)
    // The ending's own view (what the shell draws) shows none of it either.
    const ending = oxView(d)
    expect(ending.slam).toBe('none')
    // A cleared telegraph after a death: no blow ever comes from it.
    const e = createOxState()
    e.round = 1
    e.slamF = 40
    e.slamPlace = 192
    respawnOx(e)
    expect(e.slamF).toBe(-1)
    expect(e.elapsedF).toBe(0)
    for (let f = 0; f < 300; f++) {
      advanceOx(e)
      expect(oxSlamBlowing(e)).toBe(false)
    }
    oxStartRound(e, 3)
    expect(e.elapsedF).toBe(0)
    expect(e.slamF).toBe(-1)
  })

  it('the band and the strip never overlap a generator box (x 70-106 and 278-314, y 62)', () => {
    const gens = [{ x0: OX_GEN_X[0] - OX_GEN_REACH, x1: OX_GEN_X[0] + OX_GEN_REACH, y0: OX_GEN_TOP_Y, y1: OX_GEN_TOP_Y + 12 }, { x0: OX_GEN_X[1] - OX_GEN_REACH, x1: OX_GEN_X[1] + OX_GEN_REACH, y0: OX_GEN_TOP_Y, y1: OX_GEN_TOP_Y + 12 }]
    expect(gens.map((g) => [g.x0, g.x1])).toEqual([[70, 106], [278, 314]])
    const overlap = (a: { x0: number; x1: number; y0: number; y1: number }, b: { x0: number; x1: number; y0: number; y1: number }): boolean => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0
    for (let place = OX_SLAM_MIN_X; place <= OX_SLAM_MAX_X; place++) {
      const band = { x0: place - OX_SLAM_HALF_W, x1: place + OX_SLAM_HALF_W, y0: OX_SLAM_TOP_Y, y1: OX_FLOOR_Y }
      for (const g of gens) expect(overlap(band, g), `band ${place} gen`).toBe(false)
    }
    const strip = { x0: OX_STRIP_X0, x1: OX_STRIP_X1, y0: OX_STRIP_Y0, y1: OX_STRIP_Y1 }
    for (const g of gens) expect(overlap(strip, g)).toBe(false)
  })

  it('proof 1: standing still gets hit, every round — the first blow 354 (round 1), 334 (round 2), 204 (round 3), small and super', () => {
    const PLACES = [40, 88, 128, 160, 192, 224, 256, 296, 344, 188] as const
    const FIRST_BLOW = { 1: 354, 2: 334, 3: 204 } as const
    for (const round of [1, 2, 3] as const) {
      for (const h of [14, 26]) {
        for (const x of PLACES) {
          const sim = oxSim({ x, h, round })
          const p = sim.player
          p.x = x - PLAYER_W / 2
          p.y = OX_FLOOR_Y - h
          p.vx = 0
          p.vy = 0
          p.grounded = true
          const startPower = sim.power
          let firstHit = -1
          for (let f = 1; f <= 360 && firstHit < 0; f++) {
            stepSim(sim, IDLE)
            if (sim.deaths > 0 || sim.power !== startPower) firstHit = f
          }
          // Round 2's belts carry a standing Pip into the blades (x 16-48, 336-368) at 239: on a belt
          // the blade hits first, at the grate the slam's first blow at 334 hits. The slam's own first
          // blow is 334 in every place (checked by the rule just below).
          const belt = round === 2 && x !== 160 && x !== 192 && x !== 224 && x !== 188
          expect(firstHit, `round ${round} x${x} h${h}`).toBe(belt ? 239 : FIRST_BLOW[round])
          // The rule: the first blow's band overlaps the standing Pip's box at the latched place.
          const place = Math.max(OX_SLAM_MIN_X, Math.min(OX_SLAM_MAX_X, x))
          const blow = createOxState()
          blow.round = round
          blow.slamF = OX_SLAM_WINDUP_F
          blow.slamPlace = place
          expect(oxSlamHits(blow, x - PLAYER_W / 2, OX_FLOOR_Y - h, PLAYER_W, h), `rule round ${round} x${x} h${h}`).toBe(true)
          // Within 6 s in rounds 1 and 2, within 4 s in round 3.
          expect(FIRST_BLOW[round] / 60, `within round ${round}`).toBeLessThanOrEqual(round === 3 ? 4 : 6)
        }
      }
    }
    // No floor place escapes: every x from 16 to 368 step 4 is inside the band at the blow.
    for (const round of [1, 2, 3] as const) {
      for (let x = 16; x <= 368; x += 4) {
        const place = Math.max(OX_SLAM_MIN_X, Math.min(OX_SLAM_MAX_X, x))
        const s = createOxState()
        s.round = round
        s.slamF = OX_SLAM_WINDUP_F
        s.slamPlace = place
        expect(oxSlamHits(s, x - PLAYER_W / 2, OX_FLOOR_Y - 14, PLAYER_W, 14), `round ${round} x ${x}`).toBe(true)
      }
    }
  })

  it('proof 4: the same inputs twice give the same frames, and the attack is in key()', () => {
    const a = playOx({ x: 100, h: 14, clock: 0, air: 14, react: 36, fight: true, rnd: seeded(99), limit: 8000 })
    const b = playOx({ x: 100, h: 14, clock: 0, air: 14, react: 36, fight: true, rnd: seeded(99), limit: 8000 })
    expect(a.won).toBe(true)
    expect([a.winFrame, a.frames, a.tries, a.deaths]).toEqual([b.winFrame, b.frames, b.tries, b.deaths])
    // The new state is in key(): the elapsed clock, the slam and its place, Pip's middle.
    const sim = oxSim({ x: 100, h: 14, clock: 0, round: 1 })
    const boss = oxField(sim)
    const k = boss.key()
    const tweak = (fn: (s: OxState) => void): string => {
      const c = boss.copy!() as OxField
      fn(c.state)
      return c.key()
    }
    expect(tweak((s) => { s.elapsedF += 1 })).not.toBe(k)
    expect(tweak((s) => { s.slamF = 3 })).not.toBe(k)
    expect(tweak((s) => { s.slamPlace = 100 })).not.toBe(k)
    expect(tweak((s) => { s.pipMid = 120 })).not.toBe(k)
    // copy() carries the slam: a copied fight is in the same wind-up, and the keys match frame by frame.
    for (let f = 0; f < 316; f++) stepSim(sim, { ...IDLE, jump: f >= 300 && f < 315, jumpPressed: f === 300 })
    expect(boss.status().ox?.slam).toBe('windup')
    const copy = boss.copy!() as OxField
    expect(copy.key()).toBe(boss.key())
    expect(copy.state.slamF).toBe(boss.state.slamF)
    expect(copy.state.slamPlace).toBe(boss.state.slamPlace)
    expect(copy.state.elapsedF).toBe(boss.state.elapsedF)
    for (let f = 0; f < 60; f++) {
      boss.step(sim.field.echoes, sim.props.props)
      copy.step(sim.field.echoes, sim.props.props)
      expect(copy.key(), `frame ${f}`).toBe(boss.key())
    }
  })

  it('picture and rule agree: the heads-up fist, the shadow band, the bright shock band, the strip edge and its steam fill', () => {
    const draw = (state: OxState): { x: number; y: number; w: number; h: number; ink: string; alpha: number }[] => {
      const out: { x: number; y: number; w: number; h: number; ink: string; alpha: number }[] = []
      const ctx = {
        fillStyle: '',
        globalAlpha: 1,
        fillRect(x: number, y: number, w: number, h: number) {
          out.push({ x, y, w, h, ink: String((this as unknown as { fillStyle: string }).fillStyle), alpha: (this as unknown as { globalAlpha: number }).globalAlpha })
        },
        save() {},
        restore() {},
        beginPath() {},
        rect() {},
        clip() {},
        moveTo() {},
        lineTo() {},
        closePath() {},
        fill() {},
      } as unknown as CanvasRenderingContext2D
      drawOx(ctx, oxView(state), 192, 194)
      return out
    }
    const SLAM_SHADE = '#06161F'
    const SLAM_HATCH = '#0D2B3A'
    const SLAM_EDGE = '#FF5A2A'
    const SLAM_SHOCK = '#FFE45C'
    const SLAM_CORE = '#FFFFFF'
    const STRIP_EDGE = '#FFFFFF'
    const STEAM_SHADE = '#AFC3C8'
    // Heads-up: round 1 at elapsed 270 — his near arm's fist raised and closing; no band, no strip.
    const up = createOxState()
    up.round = 1
    up.frames = 9
    up.elapsedF = 309
    expect(oxView(up).headsUp).toBe(true)
    const upRects = draw(up)
    expect(upRects.some((r) => r.ink === SLAM_SHADE && r.w === OX_SLAM_HALF_W * 2)).toBe(false)
    expect(upRects.some((r) => r.ink === SLAM_EDGE)).toBe(false)
    const upHand = oxSlamHand(oxView(up), 192)
    expect(upHand.hy).toBeLessThan(OX_SLAM_TOP_Y - 20)
    // Wind-up: the shadow band over [place - 48, place + 48] x [194, 208] with its top edge and ends.
    const w = createOxState()
    w.round = 1
    w.frames = 320 % OX_CYCLE_F
    w.elapsedF = 320
    w.slamF = 10
    w.slamPlace = 160
    expect(oxView(w).slam).toBe('windup')
    const wRects = draw(w)
    expect(wRects.some((r) => r.ink === SLAM_SHADE && r.x === 160 - OX_SLAM_HALF_W && r.y === OX_SLAM_TOP_Y && r.w === OX_SLAM_HALF_W * 2 && r.h === OX_SLAM_H)).toBe(true)
    expect(wRects.some((r) => r.ink === SLAM_HATCH)).toBe(true)
    expect(wRects.some((r) => r.ink === SLAM_EDGE && r.x === 160 - OX_SLAM_HALF_W && r.y === OX_SLAM_TOP_Y && r.w === OX_SLAM_HALF_W * 2 && r.h === 2)).toBe(true)
    const wHand = oxSlamHand(oxView(w), 192)
    // At the middle place the raised fist is lifted beside his head (x 132, the nearer side), clear of his face.
    expect(Math.abs(wHand.hx - 132)).toBeLessThanOrEqual(2)
    expect(wHand.hy).toBeLessThan(OX_SLAM_TOP_Y - 20)
    // Blow: the bright shock across the same band with its white-hot core; no shadow band left.
    const b = createOxState()
    b.round = 1
    b.frames = 354 % OX_CYCLE_F
    b.elapsedF = 354
    b.slamF = 44
    b.slamPlace = 160
    expect(oxView(b).slam).toBe('blow')
    const bRects = draw(b)
    expect(bRects.some((r) => r.ink === SLAM_SHOCK && r.x === 160 - OX_SLAM_HALF_W && r.y === OX_SLAM_TOP_Y && r.w === OX_SLAM_HALF_W * 2 && r.h === OX_SLAM_H)).toBe(true)
    expect(bRects.some((r) => r.ink === SLAM_CORE && r.x === 160 - OX_SLAM_HALF_W + 6 && r.y === OX_SLAM_TOP_Y + 3 && r.w === OX_SLAM_HALF_W * 2 - 12 && r.h === OX_SLAM_H - 6)).toBe(true)
    expect(bRects.some((r) => r.ink === SLAM_SHADE)).toBe(false)
    const bHand = oxSlamHand(oxView(b), 192)
    expect(Math.abs(bHand.hx - 160)).toBeLessThanOrEqual(2)
    expect(bHand.hy).toBe(OX_FLOOR_Y - 9)
    // Round 3 strip: the clear edge on the rectangle's boundary while looking / pulling before the blow; steam on the blow.
    const outline = (pull: number, looking: boolean): typeof bRects => {
      const s = createOxState()
      s.round = 3
      s.pullF = pull
      s.lookWind = looking ? 1 : 0
      s.lookSpan = looking ? OX_LOOK_F : 0
      s.lookF = looking ? 1 : 0
      s.echoAlive = true
      s.echoX = 192
      s.echoY = OX_RIDE_TOP_Y
      return draw(s)
    }
    const warn = outline(-1, true)
    expect(oxView({ ...createOxState(), round: 3, lookWind: 1, lookSpan: OX_LOOK_F, lookF: 1, echoAlive: true, echoX: 192, echoY: OX_RIDE_TOP_Y }).strip).toBe('warn')
    const w0 = OX_STRIP_X0
    const w1 = OX_STRIP_X1
    const h = OX_STRIP_Y1 - OX_STRIP_Y0
    expect(warn.some((r) => r.ink === STRIP_EDGE && r.x === w0 && r.y === OX_STRIP_Y0 && r.w === w1 - w0 && r.h === 2)).toBe(true)
    expect(warn.some((r) => r.ink === STRIP_EDGE && r.x === w0 && r.y === OX_STRIP_Y0 && r.w === 2 && r.h === h)).toBe(true)
    expect(warn.some((r) => r.ink === STEAM_SHADE)).toBe(false)
    const blow = outline(24, false)
    expect(blow.some((r) => r.ink === STEAM_SHADE && r.x === w0 && r.y === OX_STRIP_Y0 && r.w === w1 - w0 && r.h === h)).toBe(true)
    expect(blow.some((r) => r.ink === STRIP_EDGE && r.y >= OX_STRIP_Y0 && r.y <= OX_STRIP_Y1)).toBe(false)
    // Nothing of the attack is drawn in a plain frame, and nothing once defeated.
    const plain = draw(createOxState())
    const attackInk = (r: { ink: string }): boolean => r.ink === SLAM_SHADE || r.ink === SLAM_HATCH || r.ink === SLAM_EDGE || r.ink === SLAM_SHOCK || r.ink === SLAM_CORE
    expect(plain.some((r) => attackInk(r) || r.ink === STEAM_SHADE || r.ink === STRIP_EDGE)).toBe(false)
    const dead = createOxState()
    dead.round = 1
    dead.roundsWon = 3
    dead.slamF = 44
    dead.slamPlace = 160
    dead.elapsedF = 270
    const deadRects = draw(dead)
    expect(deadRects.some((r) => attackInk(r) || r.ink === STEAM_SHADE || r.ink === STRIP_EDGE)).toBe(false)
    // Every frame of a round: the picture's fields are the rule's.
    for (let el = 0; el < 1000; el++) {
      const s = createOxState()
      s.round = 3
      s.elapsedF = el
      s.slamF = el % 50
      s.slamPlace = 192
      const v = oxView(s)
      expect(v.slam === 'none').toBe(s.slamF < 0)
      if (s.slamF >= 0) expect(v.slam === 'blow').toBe(s.slamF >= OX_SLAM_WINDUP_F)
    }
  })

  it('a lethal blow keeps its picture, sound and shake for the step he dies: the band at its place, the strip, then none', () => {
    // --- the floor band: a small Pip standing at the spawn is hit by the first blow (elapsed 354).
    const sim = oxSim({ keepSpawn: true, round: 1 })
    const boss = oxField(sim)
    const ears = new SoundWatcher()
    const juice = new Juice()
    let before = boss.status()
    let deathStep = -1
    let deathEvents: SoundEvent[] = []
    for (let t = 1; t <= 360 && deathStep < 0; t++) {
      ears.before(sim, IDLE)
      stepSim(sim, IDLE)
      const now = boss.status()
      const events = ears.after(sim, IDLE)
      oxJuice(juice, before, now)
      if (sim.deaths > 0) {
        deathStep = t
        deathEvents = [...events]
        // The killing blow is still in the view: the bright band at its latched place.
        expect(now.ox?.slam).toBe('blow')
        expect(now.ox?.slamPlace).toBe(OX_SPAWN_X)
        expect(now.ox?.strip).toBe('none')
        // The sound watcher raises the heavy blow once; nothing else of his.
        expect(events.filter((e) => e === 'fists-slam')).toHaveLength(1)
        expect(events.filter((e) => /^(fists-|ox-)/.test(e))).toEqual(['fists-slam'])
        // The floor blow shakes the picture once.
        expect(juice.shake).toBe(OX_SLAM_SHAKE_F)
        // No live hitbox after the respawn: the band cannot hit again.
        expect(oxSlamHits(boss.state, OX_SPAWN_X - 6, OX_FLOOR_Y - 14, 12, 14)).toBe(false)
        expect(oxSlamBlowing(boss.state)).toBe(false)
      } else {
        expect(now.ox?.slam).not.toBe('blow')
      }
      before = now
    }
    expect(deathStep).toBe(354)
    expect(deathEvents).toContain('fists-slam')
    // The next step: the record is gone, no second blow sounds and the shake is not raised again.
    const shakeBefore = juice.shake
    ears.before(sim, IDLE)
    stepSim(sim, IDLE)
    const next = boss.status()
    const nextEvents = ears.after(sim, IDLE)
    oxJuice(juice, before, next)
    expect(next.ox?.slam).toBe('none')
    expect(next.ox?.slamPlace).toBe(0)
    expect(nextEvents.filter((e) => e === 'fists-slam')).toEqual([])
    expect(juice.shake).toBe(shakeBefore)
    // Reduced motion: the shake counter may run, the offset stays zero.
    const still = new Juice()
    still.reducedMotion = true
    const mk = (slam: 'windup' | 'blow', strip: 'none' | 'blow'): ReturnType<typeof boss.status> => {
      const st = createOxState()
      st.round = 3
      return { ...boss.status(), ox: { ...oxView(st), slam, strip, slamPlace: 160 } }
    }
    oxJuice(still, mk('windup', 'none'), mk('blow', 'none'))
    expect(still.shake).toBe(OX_SLAM_SHAKE_F)
    expect(still.shakeOffset()).toEqual({ x: 0, y: 0 })

    // --- the steam strip: a small Pip riding an Echo at ride height in round 3 is hit by the haul's steam.
    const r3 = oxSim({ keepSpawn: true, round: 3 })
    const b3 = oxField(r3)
    const ears3 = new SoundWatcher()
    const juice3 = new Juice()
    let before3 = b3.status()
    let death3 = -1
    let stripEvents: SoundEvent[] = []
    for (let t = 1; t <= 1200 && death3 < 0; t++) {
      const v = oxView(b3.state)
      const p = r3.player
      let inp: Partial<SimInput> = {}
      if (t <= 14) inp = { jump: true, jumpPressed: t === 1 }
      else if (t === 15) inp = { echoPressed: true }
      else if (!p.onPlatform && v.following) {
        // Stay over the Echo (plain steering), never hopping: the steam hits the rider in the strip.
        const d = v.echoX - (p.x + PLAYER_W / 2)
        inp = d > 3 ? { right: true } : d < -3 ? { left: true } : {}
      }
      const input: SimInput = { ...IDLE, ...inp }
      ears3.before(r3, input)
      stepSim(r3, input)
      const now = b3.status()
      const events = ears3.after(r3, input)
      oxJuice(juice3, before3, now)
      if (r3.deaths > 0) {
        death3 = t
        stripEvents = [...events]
        expect(now.ox?.strip).toBe('blow')
        expect(now.ox?.slam).toBe('none')
        expect(events.filter((e) => e === 'fists-slam')).toHaveLength(1)
        expect(events.filter((e) => /^(fists-|ox-)/.test(e))).toEqual(['fists-slam'])
        // The steam strip is in the air: it never shakes, lethal or not.
        expect(juice3.shake).toBe(0)
        // No live hitbox after the respawn.
        expect(oxStripHits(b3.state, 186, 78, 12, 14)).toBe(false)
      } else {
        expect(now.ox?.strip).not.toBe('blow')
      }
      before3 = now
    }
    expect(death3).toBeGreaterThan(0)
    expect(stripEvents).toContain('fists-slam')
    // The next step: the strip's record is gone and nothing sounds again.
    ears3.before(r3, IDLE)
    stepSim(r3, IDLE)
    const next3 = b3.status()
    const nextEvents3 = ears3.after(r3, IDLE)
    expect(next3.ox?.strip).toBe('none')
    expect(nextEvents3.filter((e) => e === 'fists-slam')).toEqual([])

    // setPhase, a new round, a death with no blow active and a fresh room (R) clear the record.
    const st = createOxState()
    st.round = 1
    st.impact = 1
    st.impactPlace = 160
    expect(oxView(st).slam).toBe('blow')
    expect(oxView(st).slamPlace).toBe(160)
    oxStartRound(st, 2)
    expect(st.impact).toBe(0)
    expect(oxView(st).slam).toBe('none')
    oxStartRound(st, 3)
    st.impact = 2
    expect(oxView(st).strip).toBe('blow')
    oxStartRound(st, 3)
    expect(st.impact).toBe(0)
    expect(oxView(st).strip).toBe('none')
    // A death with no blow active clears an old record (the wind-up is not a blow).
    st.impact = 1
    st.impactPlace = 160
    st.slamF = 10
    respawnOx(st)
    expect(st.impact).toBe(0)
    expect(st.impactPlace).toBe(0)
    expect(oxView(st).slam).toBe('none')
    // A fresh room (R starts a new sim) has no record.
    const fresh = oxSim({ keepSpawn: true, round: 1 })
    expect(oxField(fresh).state.impact).toBe(0)
    expect(oxView(oxField(fresh).state).slam).toBe('none')
  })

  it('the browser path: a lethal blow shows for one step, its picture is gone on the first held tick, and the hold keeps the blow\'s shake, not the death shake', () => {
    // The facts the shell builds for one fixed step (the fields `juice.observe` reads).
    const shellFacts = (s: ReturnType<typeof oxSim>, died: boolean, box: { x: number; y: number; w: number; h: number }): StepFacts => ({
      inputDir: 0,
      grounded: s.player.grounded,
      wasGrounded: s.player.grounded,
      prevVy: 0,
      vx: s.player.vx,
      vy: s.player.vy,
      player: { x: s.player.x, y: s.player.y, w: PLAYER_W, h: s.player.h },
      stomps: [],
      died,
      deathBox: box,
      deathSuper: false,
      bigHit: false,
      baronHit: false,
      echoPlaced: null,
      echoRefused: false,
      blockHit: null,
      pose: 'idle',
      poseFrame: 0,
      facing: 1,
      superForm: false,
    })
    // --- the floor band: an idle small Pip at the spawn, killed by the first blow (elapsed 354).
    const floorDeath = (reducedMotion: boolean): { juice: Juice; boss: OxField; deathStep: number; held: number } => {
      const sim = oxSim({ keepSpawn: true, round: 1 })
      const boss = oxField(sim)
      const juice = new Juice()
      juice.reducedMotion = reducedMotion
      let before = boss.status()
      let deathStep = -1
      for (let t = 1; t <= 360 && deathStep < 0; t++) {
        const box = { x: sim.player.x, y: sim.player.y, w: PLAYER_W, h: sim.player.h }
        const deathsBefore = sim.deaths
        stepSim(sim, IDLE)
        const after = boss.status()
        const died = sim.deaths > deathsBefore
        oxStepJuice(juice, before, after, shellFacts(sim, died, box))
        if (died) {
          deathStep = t
          // The killing blow is still in the picture on the step he dies: the bright band at its place.
          expect(after.ox?.slam, 'death step picture').toBe('blow')
          expect(after.ox?.slamPlace).toBe(OX_SPAWN_X)
          // The floor impact shake, not the standard death shake: raised by oxJuice, ticked once this step.
          expect(juice.shake, 'death step shake').toBe(OX_SLAM_SHAKE_F - 1)
          expect(juice.shake).not.toBe(SHAKE_F)
          expect(juice.dying()).toBe(true)
          expect(juice.holding()).toBe(true)
          expect(juice.deathHold).toBe(DEATH_HOLD_F)
        }
        before = after
      }
      expect(deathStep).toBe(354)
      // The hold: the picture is gone from the first held tick on, the death pose and the hold stay.
      let held = 0
      while (juice.holding()) {
        oxHoldTick(juice, sim.boss)
        held += 1
        const view = boss.status().ox
        expect(view?.slam, `held ${held} picture`).toBe('none')
        expect(view?.slamPlace).toBe(0)
        expect(view?.strip).toBe('none')
        expect(juice.shake, `held ${held} shake`).toBeLessThanOrEqual(OX_SLAM_SHAKE_F - 1)
        if (reducedMotion) expect(juice.shakeOffset(), `held ${held} offset`).toEqual({ x: 0, y: 0 })
        if (held < DEATH_HOLD_F) expect(juice.dying(), `held ${held} death pose`).toBe(true)
      }
      expect(held).toBe(DEATH_HOLD_F)
      expect(juice.shake).toBe(0)
      return { juice, boss, deathStep, held }
    }
    floorDeath(false)
    floorDeath(true)
    // The control: a death that is not the ox's blow still shakes with the standard death shake.
    const plain = new Juice()
    plain.observe({ ...shellFacts(oxSim({ keepSpawn: true, round: 1 }), true, { x: 100, y: 190, w: PLAYER_W, h: 14 }) })
    expect(plain.shake).toBe(SHAKE_F)

    // --- the steam strip: a small Pip riding an Echo at ride height in round 3 is hit by the haul's steam.
    const r3 = oxSim({ keepSpawn: true, round: 3 })
    const b3 = oxField(r3)
    const j3 = new Juice()
    let before3 = b3.status()
    let death3 = -1
    for (let t = 1; t <= 1200 && death3 < 0; t++) {
      const v = oxView(b3.state)
      const p = r3.player
      let inp: Partial<SimInput> = {}
      if (t <= 14) inp = { jump: true, jumpPressed: t === 1 }
      else if (t === 15) inp = { echoPressed: true }
      else if (!p.onPlatform && v.following) {
        const d = v.echoX - (p.x + PLAYER_W / 2)
        inp = d > 3 ? { right: true } : d < -3 ? { left: true } : {}
      }
      const input: SimInput = { ...IDLE, ...inp }
      const box = { x: r3.player.x, y: r3.player.y, w: PLAYER_W, h: r3.player.h }
      const deathsBefore = r3.deaths
      stepSim(r3, input)
      const after = b3.status()
      const died = r3.deaths > deathsBefore
      oxStepJuice(j3, before3, after, shellFacts(r3, died, box))
      if (died) {
        death3 = t
        // The strip is still in the picture on the step he dies; the air blow never shakes, lethal or not.
        expect(after.ox?.strip).toBe('blow')
        expect(after.ox?.slam).toBe('none')
        expect(j3.shake, 'strip death shake').toBe(0)
        expect(j3.dying()).toBe(true)
      }
      before3 = after
    }
    expect(death3).toBeGreaterThan(0)
    let held3 = 0
    while (j3.holding()) {
      oxHoldTick(j3, r3.boss)
      held3 += 1
      expect(b3.status().ox?.strip, `strip held ${held3}`).toBe('none')
      expect(j3.shake).toBe(0)
    }
    expect(held3).toBe(DEATH_HOLD_F)
  })

  it('the display order: a killing step and a held tick in one callback still draw the blow for that frame, and the next frame draws none', () => {
    // The shell's display callback can run the killing step and a held step of the death hold before
    // it reads the status for the frame's draw. The held tick clears the blow's record; the latch
    // keeps the blow's picture for that one draw and the next frame draws none.
    const factsFor = (s: ReturnType<typeof oxSim>, died: boolean, box: { x: number; y: number; w: number; h: number }): StepFacts => ({
      inputDir: 0,
      grounded: s.player.grounded,
      wasGrounded: s.player.grounded,
      prevVy: 0,
      vx: s.player.vx,
      vy: s.player.vy,
      player: { x: s.player.x, y: s.player.y, w: PLAYER_W, h: s.player.h },
      stomps: [],
      died,
      deathBox: box,
      deathSuper: false,
      bigHit: false,
      baronHit: false,
      echoPlaced: null,
      echoRefused: false,
      blockHit: null,
      pose: 'idle',
      poseFrame: 0,
      facing: 1,
      superForm: false,
    })
    // --- the floor band: one display callback runs the killing step (354) and the first held tick.
    const sim = oxSim({ keepSpawn: true, round: 1 })
    const boss = oxField(sim)
    const juice = new Juice()
    const flash = newOxDeathFlash()
    let before = boss.status()
    for (let t = 1; t <= 360; t++) {
      const box = { x: sim.player.x, y: sim.player.y, w: PLAYER_W, h: sim.player.h }
      const deathsBefore = sim.deaths
      stepSim(sim, IDLE)
      const after = boss.status()
      const died = sim.deaths > deathsBefore
      oxStepJuice(juice, before, after, factsFor(sim, died, box), flash)
      before = after
      if (!died) continue
      expect(t).toBe(354)
      // The same callback holds one step before the frame reads its status: the record is cleared.
      oxHoldTick(juice, sim.boss)
      expect(boss.status().ox?.slam, 'status after the held tick').toBe('none')
      // The frame's draw still shows the bright band at its place for this one draw.
      const frame = oxDrawView(flash, boss.status())
      expect(frame?.slam, 'this frame').toBe('blow')
      expect(frame?.slamPlace).toBe(OX_SPAWN_X)
      expect(frame?.strip).toBe('none')
      // The next frame draws no blow.
      const nextFrame = oxDrawView(flash, boss.status())
      expect(nextFrame?.slam, 'next frame').toBe('none')
      expect(nextFrame?.slamPlace).toBe(0)
      break
    }
    expect(boss.state.impact).toBe(0)
    // Without a latch, the draw of the status after the held tick would already be 'none'.
    expect(oxDrawView(newOxDeathFlash(), boss.status())?.slam).toBe('none')

    // --- the steam strip: the same display order in round 3, the strip fill for this draw only.
    const r3 = oxSim({ keepSpawn: true, round: 3 })
    const b3 = oxField(r3)
    const j3 = new Juice()
    const flash3 = newOxDeathFlash()
    let before3 = b3.status()
    let shown = false
    for (let t = 1; t <= 1200 && !shown; t++) {
      const v = oxView(b3.state)
      const p = r3.player
      let inp: Partial<SimInput> = {}
      if (t <= 14) inp = { jump: true, jumpPressed: t === 1 }
      else if (t === 15) inp = { echoPressed: true }
      else if (!p.onPlatform && v.following) {
        const d = v.echoX - (p.x + PLAYER_W / 2)
        inp = d > 3 ? { right: true } : d < -3 ? { left: true } : {}
      }
      const input: SimInput = { ...IDLE, ...inp }
      const box = { x: r3.player.x, y: r3.player.y, w: PLAYER_W, h: r3.player.h }
      const deathsBefore = r3.deaths
      stepSim(r3, input)
      const after = b3.status()
      const died = r3.deaths > deathsBefore
      oxStepJuice(j3, before3, after, factsFor(r3, died, box), flash3)
      before3 = after
      if (!died) continue
      shown = true
      oxHoldTick(j3, r3.boss)
      expect(b3.status().ox?.strip, 'strip after the held tick').toBe('none')
      const frame = oxDrawView(flash3, b3.status())
      expect(frame?.strip, 'this frame').toBe('blow')
      expect(frame?.slam).toBe('none')
      expect(oxDrawView(flash3, b3.status())?.strip, 'next frame').toBe('none')
    }
    expect(shown).toBe(true)
  })

  it('the shake happens on the floor blows only, small, and never with reduced motion', () => {
    expect(OX_SLAM_SHAKE_F).toBeLessThan(10)
    const sim = oxSim({ keepSpawn: true, round: 3 })
    const boss = oxField(sim)
    const juice = new Juice()
    let before = boss.status()
    let floorShakes = 0
    const step = dodger(sim)
    for (let f = 0; f < 600; f++) {
      step()
      const after = boss.status()
      oxJuice(juice, before, after)
      if (before.ox?.slam !== 'blow' && after.ox?.slam === 'blow') {
        floorShakes += 1
        expect(juice.shake, `floor blow ${f}`).toBe(OX_SLAM_SHAKE_F)
      }
      if (before.ox?.strip !== 'blow' && after.ox?.strip === 'blow') {
        // The steam strip's blow is in the air: no shake from it (a floor blow never shares its frame).
        expect(before.ox?.slam).not.toBe('blow')
      }
      before = after
    }
    expect(floorShakes).toBeGreaterThan(0)
    // Reduced motion: the shake counter may run, the offset stays zero.
    const still = new Juice()
    still.reducedMotion = true
    still.oxSlam()
    expect(still.shake).toBe(OX_SLAM_SHAKE_F)
    expect(still.shakeOffset()).toEqual({ x: 0, y: 0 })
    const moving = new Juice()
    moving.oxSlam()
    expect(moving.shake).toBe(OX_SLAM_SHAKE_F)
    expect(moving.shakeOffset().x).not.toBe(0)
    // The steam blow alone raises no shake: feed oxJuice a steam blow with no floor blow.
    const j = new Juice()
    const mk = (strip: 'none' | 'warn' | 'blow', slam: 'none' | 'windup' | 'blow'): ReturnType<typeof boss.status> => {
      const st = createOxState()
      st.round = 3
      return { ...boss.status(), ox: { ...oxView(st), strip, slam } }
    }
    oxJuice(j, mk('warn', 'none'), mk('blow', 'none'))
    expect(j.shake).toBe(0)
    oxJuice(j, mk('none', 'windup'), mk('none', 'blow'))
    expect(j.shake).toBe(OX_SLAM_SHAKE_F)
  })
})
