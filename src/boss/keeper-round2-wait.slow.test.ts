import { describe, expect, it } from 'vitest'
import { WARP_HOLD_F } from '../echo/echo.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { createPlayer } from '../physics/player.ts'
import { heightOf } from '../game/power.ts'
import { createSim, stepSim, warpReady, type SimInput, type SimState } from '../game/sim.ts'
import { simRulesFor } from '../levels/sim-rules.ts'
import { LEVEL_ROWS } from '../levels/test/test-keeper.level.ts'
import { cloneSim } from '../toolkit/reachability.ts'
import {
  keeperCageHoldHint,
  keeperPipInCage,
  KEEPER_CAGE_RISE_F,
  KEEPER_FLOOR_Y,
  KEEPER_FOLLOW_MAX_F,
  KEEPER_HAMMER_DOWN_F,
  KEEPER_HAMMER_UP_F,
  KEEPER_RING_STAY_F,
  KEEPER_ROOM_LEFT,
  KEEPER_ROOM_RIGHT,
} from './keeper.ts'
import type { KeeperField } from './keeper-field.ts'
import { CAGE_PLAYERS, randomCagePlayer, watchRound2 } from './keeper-round2-players.ts'

// Round 2, the long proofs: nobody waits without end, HOLD C is never a lie, and every cage but the free
// lesson can be left.

const MAP = parseLevel(LEVEL_ROWS)
const STILL: SimInput = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false, echoHeldF: 0 }

function fresh(x0: number, tier: 'small' | 'super'): { sim: SimState; field: KeeperField } {
  const sim = createSim(MAP, undefined, simRulesFor('test-keeper'))
  const h = heightOf(tier)
  sim.player = createPlayer(x0, KEEPER_FLOOR_Y - h, h)
  sim.power = tier
  sim.boss?.setPhase?.(1)
  return { sim, field: sim.boss as KeeperField }
}

function copy(sim: SimState): { sim: SimState; field: KeeperField } {
  const field = (sim.boss as KeeperField).clone()
  const child = cloneSim(sim)
  ;(child as { boss: unknown }).boss = field
  return { sim: child, field }
}

function rng(seed: number): () => number {
  let r = seed
  return () => {
    r = (r + 0x6d2b79f5) | 0
    let t = Math.imul(r ^ (r >>> 15), 1 | r)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** The ring may start again once in a cycle, so two follows and two stays are the longest it can be out. */
const NO_CAGE_MAX = 2 * (KEEPER_FOLLOW_MAX_F + KEEPER_RING_STAY_F + KEEPER_CAGE_RISE_F)

describe('nobody waits without end', () => {
  it('each player for 60 s from every 20 px, Small and Super', () => {
    for (const [name, make] of Object.entries(CAGE_PLAYERS)) {
      let follow = 0
      let noCage = 0
      let cages = Infinity
      let hurts = 0
      for (const tier of ['small', 'super'] as const) {
        for (let x0 = 20; x0 <= 340; x0 += 20) {
          const seen = watchRound2(fresh(x0, tier).sim, make(), 3600)
          follow = Math.max(follow, seen.longestFollow)
          noCage = Math.max(noCage, seen.longestNoCage)
          cages = Math.min(cages, seen.cages)
          hurts = Math.max(hurts, seen.hurts)
          expect(seen.fastHurts, `${name} ${tier} x0 ${x0}`).toBe(0)
        }
      }
      console.log(`${name}: longest follow ${follow} f, longest without a cage ${noCage} f, at least ${cages} cages a minute, at most ${hurts} hurts`)
      expect(follow, name).toBeLessThanOrEqual(KEEPER_FOLLOW_MAX_F)
      expect(noCage, name).toBeLessThanOrEqual(NO_CAGE_MAX)
      expect(cages, name).toBeGreaterThanOrEqual(8)
    }
  }, 300_000)

  it('3,000 random players with real jumps, 30 s each', () => {
    let follow = 0
    let noCage = 0
    let fewest = Infinity
    for (let k = 0; k < 3000; k += 1) {
      const seen = watchRound2(fresh(20 + ((k * 37) % 320), k % 2 === 0 ? 'small' : 'super').sim, randomCagePlayer(rng(k + 1)), 1800)
      follow = Math.max(follow, seen.longestFollow)
      noCage = Math.max(noCage, seen.longestNoCage)
      fewest = Math.min(fewest, seen.cages)
      expect(seen.fastHurts, `run ${k}`).toBe(0)
    }
    console.log(`random players: longest follow ${follow} f, longest without a cage ${noCage} f`)
    expect(follow).toBeLessThanOrEqual(KEEPER_FOLLOW_MAX_F)
    expect(noCage).toBeLessThanOrEqual(NO_CAGE_MAX)
  }, 300_000)
})

describe('HOLD C is never a lie', () => {
  it('in random play a hold begun right after any frame that shows it, in time for the blow, warps Pip out of the cage', () => {
    let shown = 0
    for (let k = 0; k < 1500; k += 1) {
      const { sim, field } = fresh(20 + ((k * 37) % 320), k % 2 === 0 ? 'small' : 'super')
      const player = randomCagePlayer(rng(0x51a + k))
      for (let f = 0; f < 1800 && field.state.round === 2; f += 1) {
        stepSim(sim, player(sim))
        const s = field.state
        // As on the screen: the label hangs on the rope, which goes on the very frame a warp fires.
        if (!keeperCageHoldHint(s) || !warpReady(sim) || s.phase !== 'hammer-up' || s.hammerFrame % 9 !== 0) continue
        if (KEEPER_HAMMER_UP_F + KEEPER_HAMMER_DOWN_F - s.hammerFrame <= WARP_HOLD_F) continue
        shown += 1
        const next = copy(sim)
        // The key up for this frame's hold, then down: a new hold.
        next.sim.warpFired = false
        next.sim.placingHold = false
        for (let i = 1; i <= WARP_HOLD_F; i += 1) stepSim(next.sim, { ...STILL, echoPressed: i === 1, echoHeldF: i })
        expect(next.sim.warpFired && !next.sim.warpRefused, `run ${k} frame ${f}`).toBe(true)
        expect(keeperPipInCage(next.field.state, next.sim.player.x, next.sim.player.y, 12, next.sim.player.h), `run ${k} frame ${f}`).toBe(false)
      }
    }
    console.log(`HOLD C tried on ${shown} frames`)
    expect(shown).toBeGreaterThan(500)
  }, 300_000)
})

describe('every cage but the lesson can be left', () => {
  it('standing or running at the lock, from every 2 px, Small and Super: he can run out of a 46 f ring with no ghost, except from hard against the rock', () => {
    const waits: number[] = []
    let flush = 0
    for (const tier of ['small', 'super'] as const) {
      for (const before of [0, -1, 1]) {
        for (let x0 = 17; x0 <= 355; x0 += 2) {
          const { sim, field } = fresh(x0, tier)
          field.state.lessonCages = 1
          while (field.state.phase !== 'ring-stay') {
            // The runner turns round every 25 f, so the ring locks on him anywhere, in full run.
            const dir = before === 0 ? 0 : Math.floor(sim.frames / 25) % 2 === 0 ? before : -before
            stepSim(sim, { ...STILL, left: dir < 0, right: dir > 0 })
          }
          expect(field.state.stayFrames).toBe(KEEPER_RING_STAY_F)
          // The longest he may wait before he sprints for the better side.
          let latest = -1
          for (let wait = 0; wait <= 40; wait += 2) {
            const out = [-1, 1].some((dir) => {
              const run = copy(sim)
              for (let f = 0; run.field.state.phase !== 'hammer-up'; f += 1) {
                stepSim(run.sim, f < wait ? STILL : { ...STILL, left: dir < 0, right: dir > 0, sprint: true })
              }
              return !run.field.state.cageCaught
            })
            if (!out) break
            latest = wait
          }
          if (latest >= 0) {
            waits.push(latest)
            continue
          }
          // Standing with his back to the rock he has the whole ring to cross and is too slow by a frame or two.
          flush += 1
          expect(before, `${tier} x0 ${x0}`).toBe(0)
          expect(Math.min(sim.player.x - KEEPER_ROOM_LEFT, KEEPER_ROOM_RIGHT - 12 - sim.player.x), `${tier} x0 ${x0}`).toBeLessThanOrEqual(1)
        }
      }
    }
    waits.sort((a, b) => a - b)
    console.log(
      `out of the 46 f ring on foot from ${waits.length} places, not from ${flush} hard against the rock; ` +
        `he may wait ${waits[0]} f in the worst place, ${waits[waits.length >> 1]} f in the median one`,
    )
    expect(flush).toBeLessThanOrEqual(4)
  }, 300_000)
})
