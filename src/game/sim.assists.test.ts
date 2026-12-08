import { describe, expect, it } from 'vitest'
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

/**
 * A piston at row 6, col 4 — crushing from frame 1 to 59 of its cycle — under a solid ceiling at row
 * 1, col 4. The ceiling is what makes the overlap a real crush: a piston in open air only brushes
 * Pip, so a pin against solid geometry is required for the hazard.
 */
const PISTON_LEVEL = parseLevel([
  '............',
  '....#.......',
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
  it('a crushing piston: no death with the assist on, a death with it off', () => {
    const spared = inPiston(30,INVINCIBLE)
    stepSim(spared, STILL)
    expect(spared.deaths).toBe(0)

    const control = inPiston(30,NO_ASSISTS)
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
    const spared = inPiston(30,INVINCIBLE)
    spared.power = 'super'
    stepSim(spared, STILL)
    expect(spared.power).toBe('super')
    expect(spared.deaths).toBe(0)
  })
})
