import { describe, expect, it } from 'vitest'
import { PLAYER_W, TILE } from '../physics/constants.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { pistonBox, pistonSolid, PISTON_CYCLE_F, windmillHubBox } from './props.ts'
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

/** The same room with a windmill at row 6, col 8 → centre (152, 88), hub 16×16 at 144..160 × 80..96. */
const WINDMILL_LEVEL = parseLevel([
  '............',
  '............',
  '............',
  '............',
  '............',
  '............',
  '........m...',
  '............',
  'S..........F',
  '############',
])

/** The control: the same room with no prop tile at all. */
const BARE_LEVEL = parseLevel([
  '............',
  '............',
  '............',
  '............',
  '............',
  '............',
  '............',
  '............',
  'S..........F',
  '############',
])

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

  it('does not land him on a frame the box is not solid', () => {
    const sim = createSim(PISTON_LEVEL)
    sim.frames = -1 // the step advances to frame 0: fully retracted, so neither solid nor crushing
    const piston = sim.props.props[0]
    const box = pistonBox(piston, 0)

    sim.player.x = box.x
    sim.player.y = box.y - sim.player.h - 1
    sim.player.vy = 6

    stepSim(sim, STILL)
    expect(sim.player.y).toBeGreaterThan(box.y - sim.player.h)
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

  it('kills a player caught inside a crushing piston, through the real step', () => {
    const sim = createSim(PISTON_LEVEL)
    sim.frames = 29 // the step advances to frame 30: extending, so crushing
    const piston = sim.props.props[0]
    const box = pistonBox(piston, 30)

    sim.player.x = box.x + 4
    sim.player.y = box.y + 4
    const deaths = sim.deaths

    stepSim(sim, STILL)
    expect(sim.deaths).toBe(deaths + 1)
    expect(sim.player.x).toBe(sim.respawn.x)
    expect(sim.player.y).toBe(sim.respawn.y)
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

describe('a windmill placed in a level is consumed by the simulation step', () => {
  it('blocks a player against the hub', () => {
    const sim = createSim(WINDMILL_LEVEL)
    const hub = windmillHubBox(sim.props.props[0])

    // Step on a frame whose blades are clear of the hub's left face, so this pins the hub's solidity
    // alone — the blade hazard itself is asserted in sim.windmill.test.ts.
    sim.frames = 9 // the step advances to frame 10, blades at 20°/110°/200°/290°

    sim.player.x = hub.x - PLAYER_W - 1
    sim.player.y = hub.y + hub.h - sim.player.h
    sim.player.vx = 2

    stepSim(sim, RIGHT)
    expect(sim.player.x).toBe(hub.x - PLAYER_W)
  })

  it('lets the same player through when no windmill is placed', () => {
    const bare = createSim(BARE_LEVEL)
    const hub = windmillHubBox(createSim(WINDMILL_LEVEL).props.props[0])

    bare.player.x = hub.x - PLAYER_W - 1
    bare.player.y = hub.y + hub.h - bare.player.h
    bare.player.vx = 2

    stepSim(bare, RIGHT)
    expect(bare.player.x).toBeGreaterThan(hub.x - PLAYER_W)
  })
})
