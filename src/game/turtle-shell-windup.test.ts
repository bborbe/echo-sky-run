import { describe, expect, it } from 'vitest'
import { parseLevel } from '../physics/tilemap.ts'
import { WINDUP_F } from './enemies.ts'
import { createSim, stepSim, type SimInput, type SimState } from './sim.ts'

const STILL: SimInput = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false }

/** A flat floor with the spawn at the left and a Steam-Turtle walking toward it. */
const FIELD = parseLevel([
  '..............',
  '..............',
  '..............',
  '..............',
  '..............',
  '..............',
  '..............',
  '..............',
  '#S...t.......F',
  '##############',
])

/** The spawn one cell above a Steam-Turtle: he stomps it on the first frame, before any wind-up. */
const FRESH = parseLevel([
  '..............',
  '..............',
  '..............',
  '..............',
  '..............',
  '..............',
  '..............',
  '......S.......',
  '......t......F',
  '##############',
])

/** A flat lane with a wall at the right: a shell kicked right bounces off it and comes back. */
const LANE = parseLevel([
  '..............',
  '..............',
  '..............',
  '..............',
  '..............',
  '..............',
  '..............',
  '..............',
  '#S...t....#..F',
  '##############',
])

/**
 * Run at the turtle for 16 frames, hop (tap jump) and land on it at frame 35. He has been inside its
 * wind-up range for 18 frames by then, so the shell is left with a full wind-up.
 */
function stompedWithFullWindup(): SimState {
  const sim = createSim(FIELD, undefined, {})
  for (let f = 0; f < 16; f++) stepSim(sim, { ...STILL, right: true })
  for (let f = 0; f < 18; f++) stepSim(sim, { ...STILL, right: f < 2, jumpPressed: f === 0 })
  expect(sim.enemies.enemies[0]?.mode).toBe('walk')
  expect(sim.enemies.enemies[0]?.windup).toBe(WINDUP_F)
  // The landing frame turns the turtle into a shell.
  stepSim(sim, { ...STILL, jumpPressed: false })
  expect(sim.enemies.enemies[0]?.mode).toBe('shell')
  return sim
}

describe('a stomped Steam-Turtle shell keeps no contact wind-up', () => {
  it('kicking the shell does not hurt Pip', () => {
    const sim = stompedWithFullWindup()
    // Step off the shell, then walk right into it to kick it.
    for (let f = 0; f < 22; f++) stepSim(sim, { ...STILL, left: true })
    let kicked = false
    for (let f = 0; f < 50; f++) {
      stepSim(sim, { ...STILL, right: true })
      if (sim.enemies.enemies[0]?.mode === 'sliding') kicked = true
    }
    expect(kicked).toBe(true)
    expect(sim.deaths).toBe(0)
  })

  it('carrying the shell and throwing it does not hurt Pip', () => {
    const sim = stompedWithFullWindup()
    // Hold the run key: he picks the shell up when he lands on it.
    for (let f = 0; f < 31; f++) stepSim(sim, { ...STILL, sprint: true })
    expect(sim.enemies.carried).not.toBeNull()
    expect(sim.deaths).toBe(0)
    // Let go: the shell is thrown and slides away.
    for (let f = 0; f < 10; f++) stepSim(sim, STILL)
    expect(sim.deaths).toBe(0)
  })

  it('control: a fresh turtle, stomped before any wind-up, hurts nobody when kicked, carried or thrown', () => {
    const sim = createSim(FRESH, undefined, {})
    stepSim(sim, { ...STILL, sprint: true })
    expect(sim.enemies.enemies[0]?.mode).toBe('shell')
    expect(sim.enemies.enemies[0]?.windup).toBe(0)
    for (let f = 0; f < 70; f++) stepSim(sim, { ...STILL, sprint: true })
    expect(sim.enemies.carried).not.toBeNull()
    expect(sim.deaths).toBe(0)
    for (let f = 0; f < 15; f++) stepSim(sim, STILL)
    expect(sim.deaths).toBe(0)
  })

  it('a sliding shell that comes back off a wall still hurts Pip', () => {
    const sim = createSim(LANE, undefined, {})
    const shell = sim.enemies.enemies[0]!
    shell.mode = 'sliding'
    shell.vx = 3
    let died = -1
    for (let f = 0; f < 200 && died < 0; f++) {
      stepSim(sim, STILL)
      if (sim.deaths > 0) died = sim.frames
    }
    expect(died).toBeGreaterThan(0)
    expect(sim.deaths).toBe(1)
  })
})
