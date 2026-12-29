import { describe, expect, it } from 'vitest'
import {
  CHASER_BOT_H,
  GEAR_GOOMBA_H,
  GLOW_BAT_H,
  GUST_WING_H,
  SPIKE_BEETLE_H,
  STEAM_TURTLE_H,
} from '../game/enemies.ts'
import { TILE } from './constants.ts'
import {
  findChaserBotSpawns,
  findDoorSpawns,
  findEnemySpawns,
  findGlowBatSpawns,
  findGustWingSpawns,
  findNimbusSpawns,
  findPistonSpawns,
  findRelicCoinSpawns,
  findSpikeBeetleSpawns,
  findSwitchSpawns,
  findWindmillSpawns,
  parseLevel,
} from './tilemap.ts'
import * as tilemap from './tilemap.ts'
import { PISTON_H, WINDMILL_H } from '../game/props.ts'

describe('level entities', () => {
  // One of each on row 2, at known columns: n(1), s(5), D(8).
  const LEVEL = parseLevel(['..........', '..........', '.n...s..D.', '..........'])

  it('finds the Nimbus spawn at its cell', () => {
    expect(findNimbusSpawns(LEVEL)).toEqual([{ x: 1 * TILE, y: 2 * TILE }])
  })

  it('finds the Echo switch spawn at its cell', () => {
    expect(findSwitchSpawns(LEVEL)).toEqual([{ x: 5 * TILE, y: 2 * TILE }])
  })

  it('anchors a three-tile door by its feet', () => {
    // The D cell's bottom is the next row's top; the 48 px door reaches two tiles above it.
    expect(findDoorSpawns(LEVEL)).toEqual([{ x: 8 * TILE, y: 2 * TILE + TILE - 3 * TILE }])
  })

  it('returns an empty list for a row without them', () => {
    const bare = parseLevel(['..........'])

    expect(findNimbusSpawns(bare)).toEqual([])
    expect(findSwitchSpawns(bare)).toEqual([])
    expect(findDoorSpawns(bare)).toEqual([])
  })
})

describe('enemy tiles', () => {
  // Each of the three new kinds twice — a different column AND a different row — so a finder pinned
  // to one fixture's literals fails the second position.
  //   spike-beetle b: (col 1, row 1), (col 6, row 2)
  //   gust-wing    w: (col 5, row 1), (col 8, row 2)
  //   chaser-bot   r: (col 9, row 1), (col 2, row 2)
  const LEVEL = parseLevel(['..........', '.b...w...r', '..r...b.w.'])

  it('finds both Spike-Beetle spawns, feet-anchored', () => {
    expect(findSpikeBeetleSpawns(LEVEL)).toEqual([
      { x: 1 * TILE, y: 1 * TILE + TILE - SPIKE_BEETLE_H },
      { x: 6 * TILE, y: 2 * TILE + TILE - SPIKE_BEETLE_H },
    ])
  })

  it('finds both Gust-Wing spawns, feet-anchored', () => {
    expect(findGustWingSpawns(LEVEL)).toEqual([
      { x: 5 * TILE, y: 1 * TILE + TILE - GUST_WING_H },
      { x: 8 * TILE, y: 2 * TILE + TILE - GUST_WING_H },
    ])
  })

  it('finds both Chaser-Bot spawns, feet-anchored', () => {
    expect(findChaserBotSpawns(LEVEL)).toEqual([
      { x: 9 * TILE, y: 1 * TILE + TILE - CHASER_BOT_H },
      { x: 2 * TILE, y: 2 * TILE + TILE - CHASER_BOT_H },
    ])
  })

  it('finds both Glow-Bat spawns, feet-anchored to their cell like every enemy', () => {
    // Two bats at different columns and rows: a finder pinned to one fixture's literals fails the
    // second position. The cell's bottom is the line each bat hangs from; the 16 px body fills the
    // cell, so its top-left is the cell's top-left.
    const BATS = parseLevel(['..........', '.G........', '....G.....'])
    expect(findGlowBatSpawns(BATS)).toEqual([
      { x: 1 * TILE, y: 1 * TILE + TILE - GLOW_BAT_H },
      { x: 4 * TILE, y: 2 * TILE + TILE - GLOW_BAT_H },
    ])
    expect(findGlowBatSpawns(parseLevel(['..........']))).toEqual([])
  })

  it('returns an empty list for a level without them', () => {
    const bare = parseLevel(['..........'])

    expect(findSpikeBeetleSpawns(bare)).toEqual([])
    expect(findGustWingSpawns(bare)).toEqual([])
    expect(findChaserBotSpawns(bare)).toEqual([])
  })
})

describe('prop tiles', () => {
  // Each of the two kinds twice — a different column AND a different row — so a finder pinned to one
  // fixture's literals fails the second position.
  //   piston   p: (col 2, row 3), (col 8, row 5)
  //   windmill m: (col 8, row 3), (col 5, row 5)
  const LEVEL = parseLevel([
    '............',
    '............',
    '............',
    '..p.....m...',
    '............',
    '.....m..p...',
  ])

  it('finds both piston spawns, feet-anchored', () => {
    expect(findPistonSpawns(LEVEL)).toEqual([
      { x: 2 * TILE, y: 3 * TILE + TILE - PISTON_H, phase: 0 },
      { x: 8 * TILE, y: 5 * TILE + TILE - PISTON_H, phase: 0 },
    ])
  })

  it('gives each piston phase tile its own offset (D3)', () => {
    const phased = parseLevel(['pPqQ', '####'])
    expect(findPistonSpawns(phased).map((s) => s.phase)).toEqual([0, 30, 60, 90])
  })

  it('finds both windmill spawns, feet-anchored', () => {
    expect(findWindmillSpawns(LEVEL)).toEqual([
      { x: 8 * TILE, y: 3 * TILE + TILE - WINDMILL_H },
      { x: 5 * TILE, y: 5 * TILE + TILE - WINDMILL_H },
    ])
  })

  it('returns an empty list for a level without them', () => {
    const bare = parseLevel(['............'])

    expect(findPistonSpawns(bare)).toEqual([])
    expect(findWindmillSpawns(bare)).toEqual([])
  })
})

describe('relic coin tiles', () => {
  // A fixture row holding the coin character: one spawn at its cell.
  const ONE_COIN = parseLevel(['..........', '...c......'])

  it('finds the Relic Coin spawn at its cell', () => {
    expect(findRelicCoinSpawns(ONE_COIN)).toEqual([{ x: 3 * TILE, y: 1 * TILE }])
  })

  it('finds every coin, on different rows too', () => {
    const two = parseLevel(['..........', '...c......', '.......c..'])
    expect(findRelicCoinSpawns(two)).toEqual([
      { x: 3 * TILE, y: 1 * TILE },
      { x: 7 * TILE, y: 2 * TILE },
    ])
  })

  it('returns an empty list for a level without one', () => {
    expect(findRelicCoinSpawns(parseLevel(['..........']))).toEqual([])
  })
})

describe('findEnemySpawns', () => {  // One of each of the six kinds on one row: g(0) t(2) b(4) w(6) r(8) G(10).
  const LEVEL = parseLevel(['............', 'g.t.b.w.r.G.', '............'])

  it('returns the matching kind for every enemy character', () => {
    expect(findEnemySpawns(LEVEL)).toEqual([
      { kind: 'gear-goomba', x: 0, y: 1 * TILE + TILE - GEAR_GOOMBA_H },
      { kind: 'steam-turtle', x: 2 * TILE, y: 1 * TILE + TILE - STEAM_TURTLE_H },
      { kind: 'spike-beetle', x: 4 * TILE, y: 1 * TILE + TILE - SPIKE_BEETLE_H },
      { kind: 'gust-wing', x: 6 * TILE, y: 1 * TILE + TILE - GUST_WING_H },
      { kind: 'chaser-bot', x: 8 * TILE, y: 1 * TILE + TILE - CHASER_BOT_H },
      { kind: 'glow-bat', x: 10 * TILE, y: 1 * TILE + TILE - GLOW_BAT_H },
    ])
  })

  it('returns nothing for a row without an enemy', () => {
    expect(findEnemySpawns(parseLevel(['..........']))).toEqual([])
  })

  it('answers the same list for the same map (cached: the tiles never change after parse)', () => {
    const first = findEnemySpawns(LEVEL)
    expect(findEnemySpawns(LEVEL)).toBe(first)
    const other = findEnemySpawns(parseLevel(['............', 'g.t.b.w.r.G.', '............']))
    expect(other).toEqual(first)
    expect(other).not.toBe(first)
  })
})

describe('outside the map', () => {
  // Top row: a wall, open air, a ? block, two belts, a one-way tile. Below it everything is solid.
  const LEVEL = parseLevel(['#.?><=', '######'])

  it('goes on above a wall that reaches the top row, however high', () => {
    for (const row of [-1, -2, -50]) expect(tilemap.tileAt(LEVEL, 0, row), `row ${row}`).toBe('#')
  })

  it('is open above everything else: air, a ? block, a belt, cloth', () => {
    for (let col = 1; col < LEVEL.cols; col++) expect(tilemap.tileAt(LEVEL, col, -1), `col ${col}`).toBe('.')
  })

  it('is open below the map and past its sides, over a wall as well', () => {
    for (const [col, row] of [[0, 2], [-1, 0], [-1, 1], [6, 1], [-1, -1], [6, -1]] as const) {
      expect(tilemap.tileAt(LEVEL, col, row), `${col},${row}`).toBe('.')
    }
    expect(tilemap.tileAt(parseLevel([]), 0, -1)).toBe('.')
  })
})

describe('the tile alphabet', () => {
  // Two levels in two branches once gave the same letter to a flag and to a coin. Git merged that
  // without a conflict, and each tile then also acted as the other.
  it('gives every tile its own letter', () => {
    const exported: [string, unknown][] = Object.entries(tilemap)
    const tiles = exported.filter((entry): entry is [string, string] => typeof entry[1] === 'string' && entry[1].length === 1)
    expect(tiles.length).toBeGreaterThan(30)
    const names = new Map<string, string[]>()
    for (const [name, letter] of tiles) names.set(letter, [...(names.get(letter) ?? []), name])
    expect([...names].filter(([, sharing]) => sharing.length > 1)).toEqual([])  })
})
