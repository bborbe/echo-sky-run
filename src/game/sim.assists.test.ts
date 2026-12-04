import { describe, expect, it } from 'vitest'
import { PLAYER_W } from '../physics/constants.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { NO_ASSISTS, type Assists } from './assists.ts'
import { pistonBox } from './props.ts'
import { createSim, stepSim, type SimInput } from './sim.ts'

const STILL: SimInput = {
  left: false,
  right: false,
  jump: false,
  jumpPressed: false,
  sprint: false,
  echoPressed: false,
}

const INVINCIBLE: Assists = { ...NO_ASSISTS, invincible: true }

/** A windmill at row 6, col 8 — its centre is (160, 80), so its +x blade lies at (176, 80) on frame 0. */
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

/** A piston at row 6, col 4 — crushing from frame 1 to 59 of its cycle. */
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

/** A Gear-Goomba on the floor, three tiles right of the spawn. */
const ENEMY_LEVEL = parseLevel([
  '..........',
  '..........',
  '..........',
  '..g.......',
  'S........F',
  '##########',
])

/** A sim with Pip's box centred on the windmill blade spot, stepping next on `frame`. */
function onBlade(frame: number, assists: Assists) {
  const sim = createSim(WINDMILL_LEVEL, assists)
  sim.frames = frame - 1
  sim.player.x = 176 - PLAYER_W / 2
  sim.player.y = 80 - sim.player.h / 2
  sim.player.vx = 0
  sim.player.vy = 0
  return sim
}

/** A sim with Pip's box inside the piston's crushing box, stepping next on `frame`. */
function inPiston(frame: number, assists: Assists) {
  const sim = createSim(PISTON_LEVEL, assists)
  sim.frames = frame - 1
  const box = pistonBox(sim.props.props[0], frame)
  sim.player.x = box.x
  sim.player.y = box.y
  sim.player.vx = 0
  sim.player.vy = 0
  return sim
}

/** A sim with Pip standing on the floor just right of the Gear-Goomba, which walks into him. */
function enemyContact(assists: Assists): ReturnType<typeof createSim> {
  const sim = createSim(ENEMY_LEVEL, assists)
  const enemy = sim.enemies.enemies[0]
  sim.player.x = enemy.x
  sim.player.y = enemy.y + enemy.h - sim.player.h
  sim.player.vx = 0
  sim.player.vy = 0
  return sim
}

describe('the invincibility assist spares every hazard on the damage path', () => {
  it('a windmill blade: no death with the assist on, a death with it off', () => {
    const spared = onBlade(0, INVINCIBLE)
    stepSim(spared, STILL)
    expect(spared.deaths).toBe(0)
    expect(spared.player.x).toBe(176 - PLAYER_W / 2)

    const control = onBlade(0, NO_ASSISTS)
    stepSim(control, STILL)
    expect(control.deaths).toBe(1)
    expect(control.player.x).toBe(control.respawn.x)
  })

  it('a crushing piston: no death with the assist on, a death with it off', () => {
    const spared = inPiston(1, INVINCIBLE)
    stepSim(spared, STILL)
    expect(spared.deaths).toBe(0)

    const control = inPiston(1, NO_ASSISTS)
    stepSim(control, STILL)
    expect(control.deaths).toBe(1)
  })

  it('an enemy hit: no death with the assist on, a death with it off', () => {
    // Contact waits out the enemy's wind-up, so the step must run until it lands.
    const spared = enemyContact(INVINCIBLE)
    for (let i = 0; i < 120 && spared.deaths === 0; i++) stepSim(spared, STILL)
    expect(spared.deaths).toBe(0)

    const control = enemyContact(NO_ASSISTS)
    for (let i = 0; i < 120 && control.deaths === 0; i++) stepSim(control, STILL)
    expect(control.deaths).toBe(1)
  })

  it('never drops a Super Pip to Small when on', () => {
    const spared = onBlade(0, INVINCIBLE)
    spared.power = 'super'
    stepSim(spared, STILL)
    expect(spared.power).toBe('super')
    expect(spared.deaths).toBe(0)
  })
})
