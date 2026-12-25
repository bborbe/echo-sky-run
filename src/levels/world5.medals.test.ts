/**
 * World 5's reasons to come back. In every level scripted runs through the real step earn each of the four medals: gold,
 * silver and bronze with all three Relic Coins in the same run, the author medal on the straight way to the goal. Each
 * result is recorded as the shell records it at the goal (main.ts: `medalFor` on the sim's frames, then
 * `completeLevel(recordRelics(...))`), and one save keeps the coins and the best time of all of them.
 */

import { describe, expect, it } from 'vitest'
import type { AutopilotDriver } from '../autopilot-driver.ts'
import { medalFor, type Medal } from '../game/medals.ts'
import { createSim, stepSim, type SimInput } from '../game/sim.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { bestTimeFor, freshSave, isUnlocked, loadSave, recordRelics, relicCountsFor, storeSave } from '../save/save.ts'
import type { LevelToolkitProfile } from '../toolkit/level.ts'
import { LEVEL_5_1_PROFILE, createLevel51CoinDriver, createLevel51RouteDriver } from './level5-1.route.ts'
import { LEVEL_5_2_PROFILE, createLevel52CoinDriver, createLevel52FastRouteDriver } from './level5-2.route.ts'
import { LEVEL_5_3_PROFILE, createLevel53CoinDriver, createLevel53FastRouteDriver } from './level5-3.route.ts'
import { LEVEL_5_4_PROFILE, createLevel54CoinDriver, createLevel54RouteDriver } from './level5-4.route.ts'
import { completeLevel, RELIC_SLOTS } from './map.ts'
import { medalTimesFor } from './medal-times.ts'

const IDLE: SimInput = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false }

interface Row {
  readonly id: string
  readonly opens: string
  readonly profile: LevelToolkitProfile
  readonly straight: () => AutopilotDriver
  readonly coins: () => AutopilotDriver
  /** Frames of one turn of the first room's machines: the script knows them from the first frame, so he waits whole turns. */
  readonly turn: number
}

const LEVELS: readonly Row[] = [
  { id: '5-1', opens: '5-2', profile: LEVEL_5_1_PROFILE, straight: createLevel51RouteDriver, coins: createLevel51CoinDriver, turn: 1 },
  { id: '5-2', opens: '5-3', profile: LEVEL_5_2_PROFILE, straight: createLevel52FastRouteDriver, coins: createLevel52CoinDriver, turn: 1 },
  { id: '5-3', opens: '5-4', profile: LEVEL_5_3_PROFILE, straight: createLevel53FastRouteDriver, coins: createLevel53CoinDriver, turn: 1 },
  { id: '5-4', opens: '5-B', profile: LEVEL_5_4_PROFILE, straight: createLevel54RouteDriver, coins: createLevel54CoinDriver, turn: 300 },
]

/** One run from the spawn to the goal; `rest` frames he stands at the spawn first, as a slower player does. */
function play(profile: LevelToolkitProfile, driver: AutopilotDriver, rest: number): { readonly won: boolean; readonly deaths: number; readonly frames: number; readonly coins: number } {
  const sim = createSim(parseLevel(profile.rows), undefined, profile.rules)
  for (let f = 0; f < 9000 && !sim.goalReached && sim.deaths === 0; f++) stepSim(sim, f < rest ? IDLE : driver.input(sim))
  return { won: sim.goalReached, deaths: sim.deaths, frames: sim.frames, coins: sim.relicCoins.collected }
}

describe('the medals and the Relic Coins of world 5', () => {
  for (const level of LEVELS) {
    it(`${level.id}: every medal is earned, three of them with all coins in the same run, and the save keeps coins and best time`, () => {
      const times = medalTimesFor(level.id)!
      const quickest = play(level.profile, level.coins(), 0).frames
      let save = freshSave()
      expect([relicCountsFor(save, [level.id])[level.id], bestTimeFor(save, level.id), isUnlocked(save, level.opens)]).toEqual([0, null, false])
      for (const tier of ['bronze', 'silver', 'gold', 'author'] as const satisfies readonly Medal[]) {
        const withCoins = tier !== 'author'
        // Slow runs end some seconds inside their medal's band: waiting shifts the clocks and machines he then meets.
        const rest = withCoins ? Math.floor(Math.max(0, times[tier] - 300 - quickest) / level.turn) * level.turn : 0
        const run = play(level.profile, (withCoins ? level.coins : level.straight)(), rest)
        expect([run.won, run.deaths], `${tier}: reaches the goal, no life lost`).toEqual([true, 0])
        if (withCoins) expect(run.coins, `${tier}: all Relic Coins`).toBe(RELIC_SLOTS)
        expect(medalFor(run.frames, times), `${tier}: ${run.frames} f`).toBe(tier)
        save = completeLevel(recordRelics(save, level.id, run.coins), level.id, run.frames / 60)
        expect(bestTimeFor(save, level.id), `${tier}: the new best time`).toBeCloseTo(run.frames / 60, 6)
        expect(relicCountsFor(save, [level.id])[level.id], `${tier}: the coins stay`).toBe(RELIC_SLOTS)
        expect(isUnlocked(save, level.opens), `${tier}: opens ${level.opens}`).toBe(true)
      }
    })
  }

  it('one save, stored and read back after every run, keeps the coins and best times of all four levels', () => {
    const data = new Map<string, string>()
    const storage = { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => void data.set(key, value) }
    storeSave(storage, freshSave())
    const best: Record<string, number> = {}
    // The quick way first and the slower one with the coins after it, level by level: the slower time must not count.
    for (const level of LEVELS) {
      for (const driver of [level.straight, level.coins]) {
        const run = play(level.profile, driver(), 0)
        expect(run.won, level.id).toBe(true)
        best[level.id] = Math.min(best[level.id] ?? Infinity, run.frames)
        storeSave(storage, completeLevel(recordRelics(loadSave(storage), level.id, run.coins), level.id, run.frames / 60))
      }
      expect(play(level.profile, level.coins(), 0).frames, `${level.id}: the way with the coins is the slower one`).toBeGreaterThan(best[level.id]!)
    }
    const save = loadSave(storage)
    for (const level of LEVELS) {
      expect(relicCountsFor(save, [level.id])[level.id], `${level.id}: coins`).toBe(RELIC_SLOTS)
      expect(bestTimeFor(save, level.id), `${level.id}: best time`).toBeCloseTo(best[level.id]! / 60, 6)
      expect(isUnlocked(save, level.opens), `${level.id}: opens ${level.opens}`).toBe(true)
    }
  })
})
