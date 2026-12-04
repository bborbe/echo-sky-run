/**
 * `chaserBehind` decides when the autopilot spends the Echo on a decoy. The x gap alone is not
 * enough: `chaserTarget` steers by Euclidean distance, so any Chaser-Bot behind on x reads as a
 * tail. A bot caged on a shelf above the lane, or walled off in a pocket, can never catch Pip and
 * must not spend the Echo. These fixtures pin the lane-reachability test, and the 1-4 floor case is
 * the positive control: a bot on Pip's own floor, behind him, still counts.
 */

import { describe, expect, it } from 'vitest'
import { createSim } from '../game/sim.ts'
import { TILE } from '../physics/constants.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { chaserBehind } from './autopilot.ts'

/**
 * A shelf room: Pip stands on the shelf at `col`, and a Chaser-Bot sits in the cage written on the
 * shelf row. `cageRows` is the shelf row's text, so a fixture can open the cage by editing it.
 */
function shelfSim(cageRow: string, col: number) {
  const rows = [
    '............',
    '............',
    cageRow,
    '==========..',
    '............',
    'S..........F',
    '############',
  ]
  const sim = createSim(parseLevel(rows))
  // Stand Pip on the shelf (row 3) at `col`; the shelf's top edge is `3 * TILE`.
  sim.player.x = col * TILE
  sim.player.y = 3 * TILE - sim.player.h
  return sim
}

/** A flat floor with a Chaser-Bot written in it, Pip moved to `col` at `y`. */
function floorSim(enemyRow: string, col: number, y: number) {
  const sim = createSim(parseLevel(['............', '............', enemyRow, '############']))
  sim.player.x = col * TILE
  sim.player.y = y
  return sim
}

describe('chaserBehind accounts for lane reachability', () => {
  it('a caged bot on a shelf above the lane is not behind Pip', () => {
    // Walls at cols 2 and 4 cage the bot at col 3; Pip is on the same shelf at col 8, past the
    // right wall, so the cage blocks the only horizontal path between them.
    const sim = shelfSim('..#r#.......', 8)
    expect(chaserBehind(sim)).toBe(false)
  })

  it('the same room with the cage opened reads the bot as behind — positive control', () => {
    // The right wall is gone, so the bot can walk to Pip along the shelf.
    const sim = shelfSim('..#r........', 8)
    expect(chaserBehind(sim)).toBe(true)
  })

  it('a reachable bot at a different height still counts as behind', () => {
    // Pip is airborne above a floor bot, the state the decoy Echo is placed in.
    const sim = floorSim('S..r.......F', 8, 2 * TILE - 20)
    expect(chaserBehind(sim)).toBe(true)
  })

  it('a bot on Pip’s own floor, behind him, is behind — the 1-4 decoy case', () => {
    const sim = floorSim('S..r.......F', 8, 3 * TILE - 14)
    expect(chaserBehind(sim)).toBe(true)
  })
})
