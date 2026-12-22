/**
 * Level 4-1's Relic Coins (SC4): three coins placed on the casual route's low ride line in the chasm,
 * collected by the casual (no-sprint) route and missed by the fast route, which rides above them.
 */

import { describe, expect, it } from 'vitest'
import { parseLevel, findRelicCoinSpawns } from '../physics/tilemap.ts'
import { LEVEL_4_1_COINS, LEVEL_ROWS } from './level4-1.level.ts'
import { runLevel41Casual, runLevel41FastRoute } from './level4-1.route.ts'

describe('level 4-1 Relic Coins', () => {
  it('places exactly three coins', () => {
    expect(LEVEL_4_1_COINS).toHaveLength(3)
  })

  it('the level map holds exactly three coin spawns', () => {
    expect(findRelicCoinSpawns(parseLevel(LEVEL_ROWS))).toHaveLength(3)
  })

  it('the casual route collects all three', () => {
    const run = runLevel41Casual()
    expect(run.won).toBe(true)
    expect(run.coinsCollected).toBe(3)
  })

  it('the fast route collects none', () => {
    const run = runLevel41FastRoute()
    expect(run.won).toBe(true)
    expect(run.coinsCollected).toBe(0)
  })
})
