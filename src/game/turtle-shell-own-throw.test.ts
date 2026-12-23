import { describe, expect, it } from 'vitest'
import { parseLevel, type TileMap } from '../physics/tilemap.ts'
import { heightOf } from './power.ts'
import { createSim, stepSim, type SimInput, type SimState } from './sim.ts'

const STILL: SimInput = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false }

const W = 100

/** A flat lane with the spawn one cell above a Steam-Turtle (he picks it up after a first-frame stomp). */
function lane(cells: Record<number, string> = {}, walls: number[] = [], width = W): TileMap {
  const row = (extra: Record<number, string>): string =>
    Array.from({ length: width }, (_, i) => extra[i] ?? '.').join('')
  const wall = Object.fromEntries(walls.map((c) => [c, '#']))
  return parseLevel([
    ...Array(7).fill('.'.repeat(width)),
    row({ ...wall, 30: 'S' }),
    row({ ...wall, 0: '#', 30: 't', ...cells, [width - 1]: 'F' }),
    '#'.repeat(width),
  ])
}

const TIERS = [
  ['small', false],
  ['super', true],
] as const

/** Pick the shell up with the run key held, land, and optionally grow to Super. */
function carry(sim: SimState, grow: boolean): void {
  let f = 0
  while (sim.enemies.carried === null && f++ < 200) stepSim(sim, { ...STILL, sprint: true })
  expect(sim.enemies.carried).not.toBeNull()
  for (let i = 0; i < 40; i++) stepSim(sim, { ...STILL, sprint: true })
  if (grow) {
    sim.power = 'super'
    sim.player.h = heightOf('super')
    sim.player.y -= heightOf('super') - heightOf('small')
  }
}

function expectUnhurt(sim: SimState, grow: boolean, label = ''): void {
  expect(sim.deaths, label).toBe(0)
  expect(sim.power, label).toBe(grow ? 'super' : 'small')
}

describe('a shell Pip has just thrown or kicked', () => {
  it.each(TIERS)('thrown while running left does not hurt a %s Pip', (_tier, grow) => {
    for (const runF of [20, 24, 30, 60]) {
      const sim = createSim(lane(), undefined, {})
      carry(sim, grow)
      for (let f = 0; f < runF; f++) stepSim(sim, { ...STILL, sprint: true, left: true })
      for (let f = 0; f < 40; f++) stepSim(sim, { ...STILL, left: true })
      expectUnhurt(sim, grow, `run ${runF}`)
    }
  })

  it.each(TIERS)('thrown in the air while running left does not hurt a %s Pip', (_tier, grow) => {
    const sim = createSim(lane(), undefined, {})
    carry(sim, grow)
    for (let f = 0; f < 20; f++) stepSim(sim, { ...STILL, sprint: true, left: true })
    for (let f = 0; f < 20; f++)
      stepSim(sim, { ...STILL, sprint: true, left: true, jump: true, jumpPressed: f === 0 })
    for (let f = 0; f < 40; f++) stepSim(sim, { ...STILL, left: true })
    expectUnhurt(sim, grow)
  })

  it.each(TIERS)('thrown while falling on the left does not hurt a %s Pip', (_tier, grow) => {
    // Run left, tap jump for four frames, then let go of the run key at the top or on the way down.
    for (let rel = 15; rel <= 29; rel++) {
      const sim = createSim(lane(), undefined, {})
      carry(sim, grow)
      for (let f = 0; f < 20; f++) stepSim(sim, { ...STILL, sprint: true, left: true })
      for (let f = 0; f < rel; f++)
        stepSim(sim, { ...STILL, sprint: true, left: true, jump: f < 4, jumpPressed: f === 0 })
      for (let f = 0; f < 45; f++) stepSim(sim, { ...STILL, left: true })
      expectUnhurt(sim, grow, `release at ${rel}`)
    }
  })

  it.each(TIERS)('thrown while falling on the right does not hurt a %s Pip', (_tier, grow) => {
    // Full sprint right, tap jump for four frames, then let go at the top or on the way down: a
    // one-frame tap of the run key and sprinting on, or letting go of all keys.
    for (const rel of [20, 25, 29]) {
      for (const [name, after] of [
        ['tap the run key', (f: number): SimInput => ({ ...STILL, sprint: f > 0, right: true })],
        ['let go of all keys', (): SimInput => STILL],
      ] as const) {
        const sim = createSim(lane(), undefined, {})
        carry(sim, grow)
        for (let f = 0; f < 120; f++) stepSim(sim, { ...STILL, sprint: true, right: true })
        for (let f = 0; f < rel; f++)
          stepSim(sim, { ...STILL, sprint: true, right: true, jump: f < 4, jumpPressed: f === 0 })
        for (let f = 0; f < 45; f++) stepSim(sim, after(f))
        expectUnhurt(sim, grow, `release at ${rel}, ${name}`)
      }
    }
  })

  it.each(TIERS)('let go by a one-frame tap of the run key at full sprint does not hurt a %s Pip', (_tier, grow) => {
    const sim = createSim(lane(), undefined, {})
    carry(sim, grow)
    for (let f = 0; f < 120; f++) stepSim(sim, { ...STILL, sprint: true, right: true })
    expect(sim.player.vx).toBeCloseTo(3, 6)
    // The run key is up for this one frame only.
    for (let f = 0; f < 40; f++) stepSim(sim, { ...STILL, sprint: f > 0, right: true })
    expectUnhurt(sim, grow)
  })

  it.each(TIERS)('let go by a one-frame tap of the run key in the air does not hurt a %s Pip', (_tier, grow) => {
    const sim = createSim(lane(), undefined, {})
    carry(sim, grow)
    for (let f = 0; f < 120; f++) stepSim(sim, { ...STILL, sprint: true, right: true })
    for (let f = 0; f < 20; f++)
      stepSim(sim, { ...STILL, sprint: true, right: true, jump: true, jumpPressed: f === 0 })
    for (let f = 0; f < 40; f++) stepSim(sim, { ...STILL, sprint: f > 0, right: true })
    expectUnhurt(sim, grow)
  })

  it('thrown against a wall right beside him does not hurt him, as today', () => {
    // The wall is one column right of his own (4 px clear of his box); the shell bounces off it.
    for (const push of [false, true]) {
      const sim = createSim(lane({}, [31]), undefined, {})
      carry(sim, false)
      for (let f = 0; f < 30; f++) stepSim(sim, push ? { ...STILL, right: true } : STILL)
      expectUnhurt(sim, false, push ? 'pushing the wall' : 'standing')
    }
  })

  it('that is clear of him sideways and comes back off a wall hurts him again as before', () => {
    const sim = createSim(lane({}, [40]), undefined, {})
    carry(sim, false)
    const shell = sim.enemies.carried!
    for (let f = 0; f < 20; f++) stepSim(sim, { ...STILL, sprint: true, right: true })
    let cleared = -1
    let died = -1
    for (let f = 1; f <= 60 && died < 0; f++) {
      stepSim(sim, { ...STILL, right: true })
      if (cleared < 0 && shell.ownThrow === false) cleared = f
      if (sim.deaths > 0) died = f
    }
    expect(cleared).toBeGreaterThan(0)
    expect(died).toBe(46)
  })

  it('that was really stomped, kicked into a wall and comes back still kills him', () => {
    const KICK_WALL = parseLevel([
      ...Array(8).fill('.'.repeat(20)),
      Array.from({ length: 20 }, (_, i) => ({ 0: '#', 1: 'S', 5: 't', 15: '#', 18: 'F' })[i] ?? '.').join(''),
      '#'.repeat(20),
    ])
    const sim = createSim(KICK_WALL, undefined, {})
    for (let f = 0; f < 16; f++) stepSim(sim, { ...STILL, right: true })
    for (let f = 0; f < 18; f++) stepSim(sim, { ...STILL, right: f < 2, jumpPressed: f === 0 })
    stepSim(sim, STILL)
    const shell = sim.enemies.enemies[0]!
    expect(shell.mode).toBe('shell')
    expect(shell.windup).toBe(0)
    for (let f = 0; f < 22; f++) stepSim(sim, { ...STILL, left: true })
    let kicked = -1
    let died = -1
    for (let f = 1; f <= 300 && died < 0; f++) {
      stepSim(sim, { ...STILL, right: shell.mode === 'shell' })
      if (kicked < 0 && shell.mode === 'sliding') kicked = f
      if (sim.deaths > 0) died = f - kicked
    }
    expect(kicked).toBeGreaterThan(0)
    expect(died).toBe(98)
    expect(shell.ownThrow).toBe(false)
  })

  it('that stays on him at a one-frame tap of the run key at full sprint stays harmless to him and runs enemies down', () => {
    // Decided: there is no limit on the mark. The shell keeps his speed, so it never leaves him
    // sideways; it cannot hurt him and it still kills every walker it runs into.
    const sim = createSim(
      lane({ 80: 'g', 100: 'b', 120: 'g', 140: 'b', 160: 'g', 180: 't', 200: 'b' }, [], 300),
      undefined,
      {},
    )
    carry(sim, false)
    const shell = sim.enemies.carried!
    for (let f = 0; f < 120; f++) stepSim(sim, { ...STILL, sprint: true, right: true })
    let f = 0
    for (; f < 900 && sim.deaths === 0 && sim.player.x <= 280 * 16; f++)
      stepSim(sim, { ...STILL, sprint: f > 0, right: true })
    expect(sim.deaths).toBe(0)
    expect(shell.ownThrow).toBe(true)
    expect(sim.enemies.enemies).toHaveLength(1)
  })

  it('does not shield him from a Chaser-Bot, nor stop the shell hitting a Gear-Goomba', () => {
    // The shell stays in his hands' spot as he runs at full sprint, so it is never clear of him; a
    // Chaser-Bot ahead shrugs the shell off and still hurts him, with the mark still on the shell.
    const sim = createSim(lane({ 60: 'r' }), undefined, {})
    carry(sim, false)
    const shell = sim.enemies.carried!
    for (let f = 0; f < 120; f++) stepSim(sim, { ...STILL, sprint: true, right: true })
    let died = -1
    for (let f = 0; f < 100 && died < 0; f++) {
      stepSim(sim, { ...STILL, sprint: f > 0, right: true })
      if (sim.deaths > 0) died = f + 1
    }
    expect(died).toBeGreaterThan(0)
    // The shell was still marked harmless to him when the bot killed him: the death is the bot's.
    expect(shell.ownThrow).toBe(true)
    expect(sim.enemies.enemies.some((e) => e.kind === 'chaser-bot')).toBe(true)
    // A Gear-Goomba ahead is still run down by the same thrown shell.
    const g = createSim(lane({ 60: 'g' }), undefined, {})
    carry(g, false)
    for (let f = 0; f < 120; f++) stepSim(g, { ...STILL, sprint: true, right: true })
    for (let f = 0; f < 100; f++) stepSim(g, { ...STILL, sprint: f > 0, right: true })
    expect(g.enemies.enemies.some((e) => e.kind === 'gear-goomba')).toBe(false)
    expect(g.deaths).toBe(0)
  })
})
