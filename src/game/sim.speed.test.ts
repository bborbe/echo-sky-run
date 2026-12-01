import { describe, expect, it } from 'vitest'
import { DT } from '../physics/constants.ts'
import { FixedStepper } from '../physics/loop.ts'
import { NO_INPUT } from '../physics/player.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { createSim, stepSim, type SimInput } from './sim.ts'

/** A wide open sky over a floor, with the spawn and the goal far apart. */
const MAP = parseLevel([
  '........................................',
  '........................................',
  '........................................',
  '........................................',
  'S.....................................F.',
  '########################################',
])

const IDLE: SimInput = { ...NO_INPUT, echoPressed: false }

/** A deterministic run right, jumping every 90 steps and sprinting after the first stretch. */
function inputAt(step: number): SimInput {
  const jump = step % 90 === 0
  return { ...IDLE, right: true, jump, jumpPressed: jump, sprint: step > 100 }
}

/**
 * Run exactly `steps` fixed steps through the real stepper at `percent` speed, and return the sim.
 * The wall clock differs between speeds; the step count and the inputs do not.
 */
function runAt(percent: number, steps: number): ReturnType<typeof createSim> {
  const sim = createSim(MAP)
  const stepper = new FixedStepper(1000)
  stepper.setSpeed(percent)
  let stepIndex = 0
  let guard = 0
  while (stepIndex < steps && guard < steps * 4) {
    stepper.advance(DT, () => {
      stepSim(sim, inputAt(stepIndex))
      stepIndex += 1
    })
    guard += 1
  }
  return sim
}

describe('game speed changes pacing, never physics', () => {
  it('lands on the same state after the same number of steps at 70 % as at 100 %', () => {
    const slow = runAt(70, 400)
    const fast = runAt(100, 400)
    // The run may reach the flag before 400 steps; both speeds must stop at the same step either way.
    expect(slow.frames).toBe(fast.frames)
    expect(slow.player.x).toBe(fast.player.x)
    expect(slow.player.y).toBe(fast.player.y)
    expect(slow.player.vx).toBe(fast.player.vx)
    expect(slow.player.vy).toBe(fast.player.vy)
    expect(slow.field.airCharges).toBe(fast.field.airCharges)
  })

  it('takes more wall-clock frames to reach the same step count at 70 %', () => {
    const framesTo = (percent: number, steps: number): number => {
      const sim = createSim(MAP)
      const stepper = new FixedStepper(1000)
      stepper.setSpeed(percent)
      let stepIndex = 0
      let frames = 0
      while (stepIndex < steps && frames < steps * 4) {
        stepper.advance(DT, () => {
          stepSim(sim, inputAt(stepIndex))
          stepIndex += 1
        })
        frames += 1
      }
      return frames
    }
    expect(framesTo(70, 300)).toBeGreaterThan(framesTo(100, 300))
  })
})
