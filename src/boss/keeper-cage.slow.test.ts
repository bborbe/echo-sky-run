import { describe, expect, it } from 'vitest'
import { parseLevel } from '../physics/tilemap.ts'
import { createPlayer } from '../physics/player.ts'
import { PLAYER_W } from '../physics/constants.ts'
import { heightOf } from '../game/power.ts'
import { createSim, stepSim, type SimState } from '../game/sim.ts'
import { simRulesFor } from '../levels/sim-rules.ts'
import { LEVEL_ROWS } from '../levels/test/test-keeper.level.ts'
import {
  keeperCageLeftX,
  keeperCageRightX,
  keeperStuckDomeCenterX,
  KEEPER_FLOOR_Y,
  KEEPER_HAMMER_DOWN_F,
  KEEPER_HAMMER_UP_F,
  KEEPER_STUCK_F,
  KEEPER_WALL_W,
} from './keeper.ts'
import type { KeeperField } from './keeper-field.ts'
import type { KeeperKeys } from './keeper-player.ts'

const STILL: KeeperKeys = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false, echoHeld: false }

function steer(px: number, pw: number, vx: number, target: number): { left: boolean; right: boolean } {
  const want = target - (px + pw / 2) - (vx * Math.abs(vx)) / (2 * 0.09375)
  const go = Math.abs(want) > 1.5
  return { left: go && want < 0, right: go && want > 0 }
}

function makeSim(tier: 'small' | 'super', x0: number, round2 = false): { sim: SimState; field: KeeperField } {
  const sim = createSim(parseLevel(LEVEL_ROWS), undefined, simRulesFor('test-keeper'))
  const field = sim.boss as KeeperField
  const h = heightOf(tier)
  sim.player = createPlayer(x0, KEEPER_FLOOR_Y - h, h)
  sim.power = tier
  if (round2) field.setPhase?.(1)
  return { sim, field }
}

class Driver {
  heldF = 0
  readonly sim: SimState
  readonly field: KeeperField
  constructor(sim: SimState, field: KeeperField) {
    this.sim = sim
    this.field = field
  }
  step(keys: KeeperKeys): void {
    this.heldF = keys.echoHeld ? this.heldF + 1 : 0
    stepSim(this.sim, {
      left: keys.left,
      right: keys.right,
      jump: keys.jump,
      jumpPressed: keys.jumpPressed,
      sprint: keys.sprint,
      echoPressed: keys.echoPressed,
      echoHeldF: this.heldF,
    })
  }
}

/** True when one of the cage walls stands between Pip's arrival at `g` and the stuck dome. */
function wallBetween(ringX: number, g: number, domeX: number): boolean {
  const lo = Math.min(g, domeX)
  const hi = Math.max(g, domeX)
  for (const x of [keeperCageLeftX(ringX), keeperCageRightX(ringX)]) {
    if (x + KEEPER_WALL_W > lo && x < hi) return true
  }
  return false
}

interface CatchOutcome {
  /** Pip was in the cage when it closed and the warp out fired before the blow. */
  correct: boolean
  hit: boolean
  spare: number
  warpSpare: number
  stuckAt: number
  hitAt: number
  ringX: number
  domeX: number
  between: boolean
  deaths: number
}

/**
 * One correct catch-and-warp play: leave the ghost at middle `g`, walk to bait `b`, let the cage
 * close around Pip there, hold the Echo key `react` frames after the walls are up (the warp out),
 * then run to the stuck dome and jump on it.
 */
function catchAndWarp(g: number, b: number, tier: 'small' | 'super', react: number): CatchOutcome {
  const { sim, field } = makeSim(tier, g - 6, true)
  const driver = new Driver(sim, field)
  let jump = -1
  let closedFrame = -1
  let hold = 0
  let warpFrame = -1
  let warpOk = false
  let stuckAt = -1
  let hitAt = -1
  let caught = false
  let holdingJump = false
  let jumpStartedAt = -1
  for (let i = 0; i < 1400; i += 1) {
    const s = field.state
    const mid = sim.player.x + PLAYER_W / 2
    let k = STILL
    if (hitAt >= 0) break
    if (s.phase === 'ring-follow' && jump >= 0 && jump <= 22) {
      jump += 1
      const press = jump === 22
      k = { ...STILL, jump: jump <= 22, echoPressed: press, echoHeld: press }
    } else if (s.phase === 'ring-follow' && jump < 0 && sim.field.echoes.length === 0 && s.ghostX < 0 && sim.player.grounded && Math.abs(sim.player.vx) < 0.5) {
      jump = 0
      k = { ...STILL, jump: true, jumpPressed: true }
    } else if (s.phase === 'ring-follow') {
      if (Math.abs(mid - b) > 2 || Math.abs(sim.player.vx) > 0.5) k = { ...STILL, ...steer(sim.player.x, PLAYER_W, sim.player.vx, b), sprint: true }
    } else if (s.phase === 'ring-stay' || s.phase === 'cage-rise') {
      if (Math.abs(mid - s.ringX) > 4) k = { ...STILL, ...steer(sim.player.x, PLAYER_W, sim.player.vx, s.ringX) }
    } else if (s.phase === 'hammer-up') {
      if (closedFrame < 0) closedFrame = sim.frames
      if (warpFrame >= 0) k = STILL
      else if (hold > 0) {
        if (sim.field.echoes.length === 0) {
          warpFrame = sim.frames
          warpOk = true
          hold = 0
        } else if (hold < 12) {
          hold += 1
          k = { ...STILL, echoHeld: true }
        } else {
          hold = 0
        }
      } else if (sim.frames >= closedFrame + react) {
        hold = 1
        k = { ...STILL, echoHeld: true }
      }
    } else if (s.phase === 'stuck') {
      if (stuckAt < 0) {
        stuckAt = sim.frames
        caught = s.cageCaught
      }
      const domeX = keeperStuckDomeCenterX(s)
      const d = domeX - mid
      if (holdingJump && sim.player.grounded && sim.frames > jumpStartedAt + 2) holdingJump = false
      const jumpNow = sim.player.grounded && !holdingJump && Math.abs(d) <= Math.max(30, Math.abs(sim.player.vx) * 30)
      if (jumpNow) {
        holdingJump = true
        jumpStartedAt = sim.frames
      }
      const want = d - (sim.player.vx * Math.abs(sim.player.vx)) / (2 * 0.09375)
      const go = Math.abs(want) > 3
      k = { ...STILL, left: go && want < 0, right: go && want > 0, jump: jumpNow || holdingJump, jumpPressed: jumpNow, sprint: true }
    }
    const hitsBefore = field.state.hitsLanded
    driver.step(k)
    if (field.state.hitsLanded > hitsBefore && hitAt < 0) hitAt = sim.frames
  }
  const s = field.state
  const domeX = keeperStuckDomeCenterX(s)
  const hit = hitAt >= 0 && stuckAt >= 0 && hitAt - stuckAt < KEEPER_STUCK_F
  const blowAt = closedFrame + KEEPER_HAMMER_UP_F + KEEPER_HAMMER_DOWN_F
  return {
    correct: caught && warpOk && stuckAt >= 0,
    hit,
    spare: hit ? KEEPER_STUCK_F - (hitAt - stuckAt) : 0,
    warpSpare: warpFrame >= 0 ? blowAt - warpFrame : 0,
    stuckAt,
    hitAt,
    ringX: s.ringX,
    domeX,
    between: wallBetween(s.ringX, g, domeX),
    deaths: sim.deaths,
  }
}


describe('round 2: the hammer stuck in an empty cage breaks the cage (the reviewer’s grid)', () => {
  it('the reviewer’s grid (ghost on both sides, Small and Super, 0.6 s reaction): every correct catch and warp reaches the dome in time', () => {
    const ghosts: number[] = []
    for (let g = 38; g <= 342; g += 14) ghosts.push(g)
    const baits: number[] = []
    for (let b = 56; b <= 328; b += 16) baits.push(b)
    const report: string[] = []
    for (const tier of ['small', 'super'] as const) {
      let correct = 0
      let hits = 0
      let blocked = 0
      const spares: number[] = []
      const warpSpares: number[] = []
      const missed: string[] = []
      for (const g of ghosts) {
        for (const b of baits) {
          if (Math.abs(b - g) < 56) continue
          const o = catchAndWarp(g, b, tier, 36)
          if (!o.correct) continue
          correct += 1
          if (o.between) blocked += 1
          if (o.hit) {
            hits += 1
            spares.push(o.spare)
            warpSpares.push(o.warpSpare)
          } else {
            missed.push(`g ${g} b ${b} ring ${o.ringX.toFixed(1)} dome ${o.domeX.toFixed(1)} between ${o.between}`)
          }
        }
      }
      spares.sort((a, b) => a - b)
      warpSpares.sort((a, b) => a - b)
      report.push(
        `${tier}: ${correct} correct catch-and-warps, ${hits} hits, ${blocked} with the cage between Pip and the dome at the stuck frame; ` +
          `warp spare ${warpSpares[0]}..${warpSpares[warpSpares.length - 1]} f (smallest ${warpSpares[0]}); ` +
          `dome spare ${spares[0]}..${spares[spares.length - 1]} f (median ${spares[spares.length >> 1]}), smallest ${spares[0]} f`,
      )
      expect(missed, `${tier} missed: ${missed.slice(0, 5).join('; ')}`).toEqual([])
      expect(hits).toBe(correct)
      expect(correct).toBeGreaterThan(200)
      expect(blocked).toBeGreaterThan(0)
      expect(spares[0]).toBeGreaterThan(0)
    }
    console.log(`keeper cage grid: ${report.join(' || ')}`)
  }, 120000)

  it('the reviewer’s case: ghost at 38, ring at 138, dome at 220 — the broken cage lets Pip reach the dome', () => {
    const o = catchAndWarp(38, 138, 'small', 36)
    expect(o.correct).toBe(true)
    expect(o.hit).toBe(true)
    expect(o.spare).toBeGreaterThan(0)
  })

})
