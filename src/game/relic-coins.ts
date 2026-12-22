// Relic Coins: the three collectible coins a level places (game description § 5). Pure: no DOM, no
// clock. A coin is one tile square, collected the first frame Pip's box overlaps it, and it stays
// collected through a death — the level's save records how many a clear gathered.

import type { Box } from '../physics/collision.ts'
import { EPS } from '../physics/constants.ts'
import { findRelicCoinSpawns, type TileMap } from '../physics/tilemap.ts'

export const RELIC_COIN_W = 16
export const RELIC_COIN_H = 16

export interface RelicCoin {
  readonly x: number
  readonly y: number
  collected: boolean
}

export interface RelicCoinField {
  readonly coins: RelicCoin[]
  /** How many coins have been collected this run — the value the level's coin test asserts. */
  collected: number
}

export function createRelicCoinField(map: TileMap): RelicCoinField {
  return {
    coins: findRelicCoinSpawns(map).map((cell) => ({ x: cell.x, y: cell.y, collected: false })),
    collected: 0,
  }
}

/** One shared coin box, so the collect pass does not allocate per coin per frame. */
const COIN_BOX = { x: 0, y: 0, w: RELIC_COIN_W, h: RELIC_COIN_H }

/** True when the two boxes overlap on both axes. Touching exactly does not count. */
function overlaps(a: Box, b: Box): boolean {
  return a.x + a.w > b.x + EPS && a.x < b.x + b.w - EPS && a.y + a.h > b.y + EPS && a.y < b.y + b.h - EPS
}

/** Collect every uncollected coin Pip overlaps. Returns how many this call collected. */
export function collectRelicCoins(field: RelicCoinField, player: Box): number {
  let got = 0
  for (const coin of field.coins) {
    if (coin.collected) continue
    COIN_BOX.x = coin.x
    COIN_BOX.y = coin.y
    if (overlaps(player, COIN_BOX)) {
      coin.collected = true
      field.collected += 1
      got += 1
    }
  }
  return got
}
