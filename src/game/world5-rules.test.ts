// What else World 5's plain room needs from the engine (5-3 § 6 points 4 and 7): updraft areas declared
// beside the tiles (so the wind holds the one-way plank `a` and a Glow-Bat `G` with no hole), and glow
// wells beside the warp in a lamp room, with a living ghost removed when a flag is claimed.

import { describe, expect, it } from 'vitest'
import { NO_ASSISTS } from './assists.ts'
import { createSim, stepSim, type SimInput, type SimState } from './sim.ts'
import { zoneOfKind, type UpdraftSpec } from './forces.ts'
import { parseLevel, isOneWay, PLANK, tileAt } from '../physics/tilemap.ts'
import { PLAYER_W, TILE } from '../physics/constants.ts'
import type { EchoRoomRule } from './echo-rooms.ts'
import type { GlowWellSpec } from './glow-well.ts'

const IDLE: SimInput = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false }
const RIGHT: SimInput = { ...IDLE, right: true }

/** A shaft under an updraft: spawn at col 5, plank `a` at row 3, `^` at rows 4..5, floor row 7. */
const SHAFT_ROWS = [
  '............',
  '............',
  '............',
  '.....aa.....',
  '.....^^.....',
  '.....^^.....',
  '.....S....F.',
  '############',
]
const SHAFT_MAP = parseLevel(SHAFT_ROWS)
const SHAFT_UPDRAFT: readonly UpdraftSpec[] = [{ col: 5, row: 0, cols: 2, rows: 6 }]

/** Jump from the spawn and leave an Echo low in the shaft, then let the wind carry it. */
function riseEcho(sim: SimState): number {
  // Land first, then jump and press Echo near the top of the jump: the Echo appears in the shaft's wind.
  for (let f = 0; f < 4; f++) stepSim(sim, IDLE)
  for (let k = 0; k <= 6; k++) stepSim(sim, { ...IDLE, jump: true, jumpPressed: k === 0, echoPressed: k === 6 })
  expect(sim.field.echoes).toHaveLength(1)
  const start = sim.field.echoes[0]!.y
  for (let f = 0; f < 200 && sim.field.echoes.length > 0; f++) stepSim(sim, IDLE)
  return start
}

describe('updraft areas as a level rule beside the tiles', () => {
  it('lifts an Echo through the one-way plank in the shaft, to the top of the declared area', () => {
    const sim = createSim(SHAFT_MAP, NO_ASSISTS, { updrafts: SHAFT_UPDRAFT })
    // The rule's zone covers the whole shaft, the plank cell (row 3) and the `^` rows alike.
    expect(zoneOfKind({ x: 5 * TILE, y: 3 * TILE, w: 2 * TILE, h: TILE }, sim.forceZones, 'updraft')).not.toBeNull()
    riseEcho(sim)
    // The Echo rose to the top of the area (row 0) and is gone or stopped there: above the plank.
    const top = sim.field.echoes[0]
    if (top !== undefined) expect(top.y).toBeLessThan(3 * TILE)
  })

  it('without the rule the tile wind stops at the plank row: the same Echo stops just above row 4', () => {
    const sim = createSim(SHAFT_MAP, NO_ASSISTS, {})
    expect(zoneOfKind({ x: 5 * TILE, y: 3 * TILE, w: 2 * TILE, h: TILE }, sim.forceZones, 'updraft')).toBeNull()
    riseEcho(sim)
    const top = sim.field.echoes[0]
    expect(top).toBeDefined()
    // The wind of the `^` rows ends at the plank's row: the Echo stops around y 60..63, below row 3.
    expect(top!.y).toBeGreaterThan(3 * TILE)
    expect(top!.y).toBeLessThan(4 * TILE)
  })

  it('gives the wind to a Glow-Bat cell inside the declared area, and the plank a is one-way', () => {
    const rows = [
      '............',
      '............',
      '.....G......',
      '.....a......',
      '............',
      '............',
      '.....S....F.',
      '############',
    ]
    const map = parseLevel(rows)
    const without = createSim(map, NO_ASSISTS, {})
    expect(zoneOfKind({ x: 5 * TILE, y: 2 * TILE, w: TILE, h: TILE }, without.forceZones, 'updraft')).toBeNull()
    const withRule = createSim(map, NO_ASSISTS, { updrafts: [{ col: 5, row: 0, cols: 1, rows: 6 }] })
    expect(zoneOfKind({ x: 5 * TILE, y: 2 * TILE, w: TILE, h: TILE }, withRule.forceZones, 'updraft')).not.toBeNull()
    expect(isOneWay(PLANK)).toBe(true)
    expect(tileAt(map, 5, 3)).toBe('a')
  })

  it('a plank `a` blocks a fall from above and lets a rising Pip pass', () => {
    const sim = createSim(parseLevel(['......', '......', '..aa..', '......', '.S..F.', '######']), NO_ASSISTS, {})
    // Stand him just above the plank: he lands on its top (row 2 = y 32).
    sim.player.x = 2 * TILE
    sim.player.y = 10
    sim.player.grounded = false
    for (let f = 0; f < 20; f++) stepSim(sim, IDLE)
    expect(sim.player.grounded).toBe(true)
    expect(sim.player.y + sim.player.h).toBe(2 * TILE)
    // Rising through it from below is not blocked: a jump from under it passes the row.
    sim.player.x = 2 * TILE
    sim.player.y = 3 * TILE
    sim.player.grounded = false
    sim.player.vy = 0
    let minY = sim.player.y
    for (let f = 0; f < 10; f++) {
      stepSim(sim, { ...IDLE, jump: true, jumpPressed: f === 0 })
      minY = Math.min(minY, sim.player.y)
    }
    expect(minY).toBeLessThan(2 * TILE)
  })
})

/** A flat lamp-room level with a glow seed, its gate and two rooms (one flag at col 20). */
const WELL_ROWS = [
  '...............................',
  '...............................',
  '...............................',
  '...............................',
  '...............................',
  '...............................',
  '..S.................C........F.',
  '###############################',
]
const WELL_MAP = parseLevel(WELL_ROWS)
const WELL_WELLS: readonly GlowWellSpec[] = [{ seed: { col: 8, row: 6 }, gate: { col: 12, row: 6 } }]
const WELL_ROOMS: readonly EchoRoomRule[] = [
  {
    echoes: 1,
    picture: 'warps',
    sign: { col: 1, row: 5 },
    won: [{ col: 13, row: 0, cols: 7, rows: 7 }],
    lamp: { col: 4, row: 7 },
  },
  {
    echoes: 1,
    picture: 'warps',
    sign: { col: 18, row: 5 },
    won: [{ col: 21, row: 0, cols: 8, rows: 7 }],
    lamp: { col: 22, row: 7 },
  },
]

describe('glow wells beside the warp in a lamp room, and the flag claim', () => {
  it('holds the gate until the seed is taken, with the warp and the lamp rooms declared together', () => {
    const sim = createSim(WELL_MAP, NO_ASSISTS, { warp: true, echoRooms: WELL_ROOMS, wells: WELL_WELLS })
    expect(sim.rules.warp).toBe(true)
    expect(sim.wells).toHaveLength(1)
    // The seed is at col 8; walk up to the shut gate at col 12 and stop before it.
    for (let f = 0; f < 200; f++) stepSim(sim, RIGHT)
    expect(sim.wells[0]!.coin.collected, 'the seed was taken on the way').toBe(true)
    // With the seed taken the gate is open, so he passes col 12 and claims the flag at col 20.
    expect(sim.player.x).toBeGreaterThan(20 * TILE)
    expect(sim.echoRoom, 'the flag at col 20 begins room 1').toBe(1)
  })

  it('the shut gate blocks a Pip who never touched the seed', () => {
    const sim = createSim(WELL_MAP, NO_ASSISTS, { warp: true, echoRooms: WELL_ROOMS, wells: WELL_WELLS })
    // Start him right of the seed, before the gate: the gate is shut and stops him.
    sim.player.x = 10 * TILE
    sim.player.y = 6 * TILE - sim.player.h
    sim.player.grounded = true
    let maxX = sim.player.x
    for (let f = 0; f < 120; f++) {
      stepSim(sim, RIGHT)
      maxX = Math.max(maxX, sim.player.x)
    }
    expect(maxX + PLAYER_W).toBeLessThanOrEqual(12 * TILE)
  })

  it('a lamp room gives its ghost, the warp returns to the Echo, and claiming the flag removes a living ghost', () => {
    const sim = createSim(WELL_MAP, NO_ASSISTS, { warp: true, echoRooms: WELL_ROOMS, wells: WELL_WELLS })
    // Walk through the lamp at col 4: the ghost is carried.
    for (let f = 0; f < 80 && sim.lampGhost !== 'carried'; f++) stepSim(sim, RIGHT)
    expect(sim.lampGhost).toBe('carried')
    expect(sim.echoesLeft).toBe(1)
    // Jump and leave the Echo in the air; it stays alive.
    stepSim(sim, { ...IDLE, jump: true, jumpPressed: true })
    stepSim(sim, { ...IDLE, jump: true, echoPressed: true })
    expect(sim.field.echoes).toHaveLength(1)
    expect(sim.lampGhost).toBe('out')
    // The warp works while the ghost is out: hold the Echo key, he returns to it and it is consumed.
    for (let held = 1; held <= 14 && sim.field.echoes.length > 0; held++) stepSim(sim, { ...IDLE, echoHeldF: held })
    expect(sim.field.echoes).toHaveLength(0)
    expect(sim.warpRefused).toBe(false)
    // Leave a second Echo, then walk to the flag at col 20: claiming it removes the living ghost at once.
    for (let f = 0; f < 200 && sim.player.grounded !== true; f++) stepSim(sim, IDLE)
    stepSim(sim, { ...IDLE, jump: true, jumpPressed: true })
    stepSim(sim, { ...IDLE, jump: true, echoPressed: true })
    expect(sim.field.echoes).toHaveLength(1)
    for (let f = 0; f < 400 && sim.echoRoom === 0; f++) stepSim(sim, RIGHT)
    expect(sim.echoRoom).toBe(1)
    expect(sim.field.echoes, 'a living ghost is removed when the flag is claimed').toHaveLength(0)
    expect(sim.lampGhosts, 'the next room starts with its own lamp home').toEqual(['home'])
    expect(sim.echoesLeft).toBe(0)
  })
})
