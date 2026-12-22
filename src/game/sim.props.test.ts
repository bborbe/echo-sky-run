import { describe, expect, it } from 'vitest'
import { PLAYER_H, PLAYER_W, TILE } from '../physics/constants.ts'
import { parseLevel, type TileMap } from '../physics/tilemap.ts'
import type { Box } from '../physics/collision.ts'
import { OLD_LEVEL_1_4_ROWS as LEVEL_ROWS } from '../levels/fixtures/old-level1-4.ts'
import { pistonBox, pistonSolid, PISTON_CYCLE_F, PISTON_HALF_F } from './props.ts'
import { createSim, stepSim, type SimInput } from './sim.ts'

const STILL: SimInput = {
  left: false,
  right: false,
  jump: false,
  jumpPressed: false,
  sprint: false,
  echoPressed: false,
}

const RIGHT: SimInput = { ...STILL, right: true }

/**
 * A piston in open air, away from spawn and goal: `p` at row 6, col 4 → its feet sit at row 7
 * (y = 7 × TILE = 112) and its rest box spans y 80..112. At full extension the same box is 48 px
 * higher, spanning y 32..64.
 */
const PISTON_LEVEL = parseLevel([
  '............',
  '............',
  '............',
  '............',
  '............',
  '............',
  '....p.......',
  '............',
  'S..........F',
  '############',
])

/**
 * The same room with a solid ceiling above the piston and the piston one row above the floor, so its
 * clipped stroke ends at that ceiling and a player standing in its cell is pinned between the head and
 * the ceiling. The rod's rest top is 112 and the ceiling's bottom is 96, so the stroke clips at 16 px.
 */
const PISTON_CEILING_LEVEL = parseLevel([
  '............',
  '............',
  '............',
  '............',
  '............',
  '....#.......',
  '............',
  '............',
  '....p.......',
  'S..........F',
  '############',
])

/** Place Pip where `at` says, run one step, and return the deaths it added. */
function deathsOnContact(
  level: TileMap,
  pistonIndex: number,
  frame: number,
  at: (box: Box) => { x: number; y: number },
): number {
  const sim = createSim(level)
  sim.frames = frame - 1
  const box = pistonBox(sim.props.props[pistonIndex], frame)
  const place = at(box)
  sim.player.x = place.x
  sim.player.y = place.y
  const deaths = sim.deaths
  stepSim(sim, STILL)
  return sim.deaths - deaths
}

/**
 * Run one step at `frame` with the player pressed against the piston box's left face and standing in
 * its vertical band, and return the x he reaches. A solid box stops him flush; a box the step does
 * not treat as solid lets him run into it.
 */
function runIntoPiston(frame: number): number {
  const sim = createSim(PISTON_LEVEL)
  sim.frames = frame - 1
  const piston = sim.props.props[0]
  const box = pistonBox(piston, frame)

  sim.player.x = box.x - PLAYER_W - 1
  sim.player.y = box.y + (box.h - sim.player.h) / 2
  sim.player.vx = 2

  stepSim(sim, RIGHT)
  return sim.player.x
}

describe('a piston placed in a level is consumed by the simulation step', () => {
  it('blocks on the frame it is solid and not on a frame it is not', () => {
    const piston = createSim(PISTON_LEVEL).props.props[0]
    // The predicate is the contract this test pins: solid from full extension through the retraction
    // half (t ∈ [60, 120)). Frame 61 is the retracting half — solid. Frame 0 is fully retracted and
    // past the crush window — the honest negative control (neither solid nor crushing).
    expect(pistonSolid(piston, 60)).toBe(true)
    expect(pistonSolid(piston, 61)).toBe(true)
    expect(pistonSolid(piston, 0)).toBe(false)

    const box = pistonBox(piston, 60)
    expect(runIntoPiston(60)).toBe(box.x - PLAYER_W)
    expect(runIntoPiston(0)).toBeGreaterThan(box.x - PLAYER_W)
  })

  it('lands a falling player on the box top on a solid frame', () => {
    const sim = createSim(PISTON_LEVEL)
    sim.frames = 59 // the step advances to frame 60
    const piston = sim.props.props[0]
    const box = pistonBox(piston, 60)

    // Start just above the extended box, falling fast enough to cross its top in one step.
    sim.player.x = box.x
    sim.player.y = box.y - sim.player.h - 1
    sim.player.vy = 6

    stepSim(sim, STILL)
    expect(sim.player.y).toBe(box.y - sim.player.h)
    expect(sim.player.grounded).toBe(true)
  })

  it('lands him on the head even on a frame the body is not solid — the head is a platform', () => {
    const sim = createSim(PISTON_LEVEL)
    sim.frames = -1 // the step advances to frame 0: fully retracted, so the body is neither solid nor crushing
    const piston = sim.props.props[0]
    const box = pistonBox(piston, 0)

    sim.player.x = box.x
    sim.player.y = box.y - sim.player.h - 1
    sim.player.vy = 6

    // The head is a one-way top on every frame, which is the whole of the ride: a player who lands on
    // it stands on it whether or not the body below is solid yet.
    stepSim(sim, STILL)
    expect(sim.player.y).toBe(box.y - sim.player.h)
    expect(sim.player.grounded).toBe(true)
  })

  it('lets a player ride the retracting piston down without being pushed through the floor', () => {
    const sim = createSim(PISTON_LEVEL)
    sim.frames = 59 // the step advances to frame 60: fully extended, solid
    const piston = sim.props.props[0]

    // Stand him on the box top at full extension.
    const top = pistonBox(piston, 60)
    sim.player.x = top.x
    sim.player.y = top.y - sim.player.h
    sim.player.vy = 0

    // Ride the whole retraction half; the solid surface descends under him. The resolver moves him
    // by his own velocity and snaps flush, so a descending box never pushes him below its top nor
    // through the floor — he falls onto the dropping surface each frame.
    const floorTop = 9 * TILE // the room's floor row
    for (let f = 60; f <= PISTON_CYCLE_F - 1; f++) {
      stepSim(sim, STILL)
      const box = pistonBox(piston, sim.frames)
      expect(sim.player.y + sim.player.h).toBeLessThanOrEqual(box.y + 1e-6)
      expect(sim.player.y + sim.player.h).toBeLessThanOrEqual(floorTop + 1e-6)
    }
  })

  it('kills a player crushed between an extending piston and a ceiling, through the real step', () => {
    const sim = createSim(PISTON_CEILING_LEVEL)
    const piston = sim.props.props[0]
    // The rod's stroke is clipped to the 16 px below the ceiling, so it pins whoever stands in its
    // cell against that ceiling instead of passing through it.
    expect(piston.clearance).toBe(16)

    // He stands on the floor in the rod's column, exactly where a player would be when the rod rises.
    sim.player.x = piston.x + 4
    sim.player.y = 9 * TILE - sim.player.h
    const deaths = sim.deaths

    let died = false
    for (let f = 0; f < PISTON_HALF_F && !died; f++) {
      stepSim(sim, STILL)
      died = sim.deaths > deaths
    }
    expect(died).toBe(true)
    expect(sim.player.x).toBe(sim.respawn.x)
    expect(sim.player.y).toBe(sim.respawn.y)
  })

  it('survives touching an extending piston in open air, at every frame of the extension', () => {
    for (let frame = 1; frame < PISTON_HALF_F; frame++) {
      const side = deathsOnContact(PISTON_LEVEL, 0, frame, (box) => ({
        x: box.x - PLAYER_W + 2, // 2 px of side overlap, centre outside the piston's column
        y: box.y + 8,
      }))
      expect(side, `side contact at frame ${frame}`).toBe(0)

      const top = deathsOnContact(PISTON_LEVEL, 0, frame, (box) => ({
        x: box.x + 4, // centre inside the piston's column
        y: box.y - PLAYER_H + 4, // 4 px of top overlap
      }))
      expect(top, `top contact at frame ${frame}`).toBe(0)
    }
  })

  it('survives side contact with every piston on the old 1-4 level', () => {
    const level = parseLevel(LEVEL_ROWS)
    const pistons = createSim(level).props.props
      .map((p, index) => (p.kind === 'piston' ? index : -1))
      .filter((index) => index >= 0)
    expect(pistons).toHaveLength(5)
    for (const index of pistons) {
      for (const frame of [15, 30, 45, 59]) {
        const deaths = deathsOnContact(level, index, frame, (box) => ({
          x: box.x - PLAYER_W + 2,
          y: box.y + 8,
        }))
        expect(deaths, `piston ${index} side contact at frame ${frame}`).toBe(0)
      }
    }
  })

  it('does not kill a player beside a piston that is not crushing', () => {
    const sim = createSim(PISTON_LEVEL)
    sim.frames = 59 // the step advances to frame 60: fully extended, no longer crushing
    const piston = sim.props.props[0]
    const box = pistonBox(piston, 60)

    // Stand him clear of the box, where a crush test that ignored the predicate would still fire.
    sim.player.x = box.x - PLAYER_W - 2
    sim.player.y = box.y + box.h - sim.player.h
    const deaths = sim.deaths

    stepSim(sim, STILL)
    expect(sim.deaths).toBe(deaths)
  })
})
