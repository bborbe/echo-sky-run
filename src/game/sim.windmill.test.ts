import { describe, expect, it } from 'vitest'
import { PLAYER_W } from '../physics/constants.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { heightOf } from './power.ts'
import { windmillBladeHits } from './props.ts'
import { createSim, stepSim, type SimInput } from './sim.ts'

const STILL: SimInput = {
  left: false,
  right: false,
  jump: false,
  jumpPressed: false,
  sprint: false,
  echoPressed: false,
}

/**
 * A windmill at row 6, col 8 → centre (160, 80), hub 16×16 at 152..168 × 72..88. A blade reaches
 * 32 px from the centre and the wheel turns 2° per frame, so frame 0 lays a blade straight along
 * +x and frame 15 (30°) leaves that spot between blades.
 */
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

/** Pip's box centre, 16 px right of the wheel's centre: on the +x blade at frame 0, clear at frame 15. */
const ON_BLADE_X = 176
const ON_BLADE_Y = 80

/** A sim with Pip's box centred on the blade spot, stepping next on `frame`. */
function playerOnBlade(frame: number, tier: 'small' | 'super' = 'small') {
  const sim = createSim(WINDMILL_LEVEL)
  sim.frames = frame - 1 // the step advances to `frame`
  sim.power = tier
  sim.player.h = heightOf(tier)
  sim.player.x = ON_BLADE_X - PLAYER_W / 2
  sim.player.y = ON_BLADE_Y - sim.player.h / 2
  sim.player.vx = 0
  sim.player.vy = 0
  return sim
}

describe('a windmill blade is a hazard through the real step', () => {
  it('kills a small Pip on a blade frame and spares him on a clear frame', () => {
    const windmill = createSim(WINDMILL_LEVEL).props.props[0]
    const onBlade = playerOnBlade(0)
    const between = playerOnBlade(15)

    // Precondition: the predicate the step must consult really differs across these two frames, so
    // the pair below proves the step reads it rather than a constant.
    expect(
      windmillBladeHits(windmill, 0, {
        x: onBlade.player.x,
        y: onBlade.player.y,
        w: PLAYER_W,
        h: onBlade.player.h,
      }),
    ).toBe(true)
    expect(
      windmillBladeHits(windmill, 15, {
        x: between.player.x,
        y: between.player.y,
        w: PLAYER_W,
        h: between.player.h,
      }),
    ).toBe(false)

    const deathsBefore = onBlade.deaths
    stepSim(onBlade, STILL)
    expect(onBlade.deaths).toBe(deathsBefore + 1)
    expect(onBlade.player.x).toBe(onBlade.respawn.x)
    expect(onBlade.player.y).toBe(onBlade.respawn.y)

    const clearDeaths = between.deaths
    stepSim(between, STILL)
    expect(between.deaths).toBe(clearDeaths)
  })

  it('drops a Super Pip to Small instead of killing him, as the enemy-hit path does', () => {
    const sim = playerOnBlade(0, 'super')
    const deathsBefore = sim.deaths

    stepSim(sim, STILL)

    expect(sim.deaths).toBe(deathsBefore)
    expect(sim.power).toBe('small')
    expect(sim.invuln).toBeGreaterThan(0)
  })
})
