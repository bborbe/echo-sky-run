import { expect, it } from 'vitest'
import { createSim, stepSim } from '../../game/sim.ts'
import { parseLevel } from '../../physics/tilemap.ts'
import { decodeInputs } from '../replay-format.ts'
import { LEVEL_ROWS } from './test-1-1-c.level.ts'

/**
 * One full run, there and back, as per-frame input: the scaffold, the pit and the leap through the
 * sails each on an Echo, then home over the roofs. Enemies and props are the shipped room's own.
 */
const RUN =
  '1x0,35x1,1x7,39x3,1x1,1x0,1x7,31x3,1x1,2x0,29x1,35x0,1x7,24x2,1xi,29x2,13x0,1x1,1x0,30x1,1x7,' +
  '47x3,1x1,1x0,1x7,46x3,1x1,1x0,7x1,1x0,16x1,1x7,24x3,1xj,29x3,42x1,1x0,45x1,1x0,10x1,1x7,47x3,1x1,' +
  '2x0,33x1,1x7,20x3,23xy,1x1,1x0,2xw,12x0,1x1,1x0,1x1,1x0,1x7,35x3,1x1,1x0,38xw,2x0,3x1,1x0,4x1,' +
  '1x0,4x1,1x0,2x1,1x0,2x1,2x0,1xC,35x2,1xw,1x0,17xw,6x0,4x1,1x0,3x1,1x0,2x1,1x0,1x1,1x0,1xC,24x2,' +
  '1xi,29x2,17x0,1xw,2x0,60xw,1xC,24xy,1xO,29xy,30xw,1x0,43xw,1xC,26xy,14xw,1x0,23xw,1xC,26xy,14xw,' +
  '1x0,24xw,1xC,26xy,18xw,1x0,1xC,26xy,18xw,1x0,17xw,1xC,26xy,22xw,1x0,45xw'

it('reaches the goal from the start without a death', () => {
  const sim = createSim(parseLevel(LEVEL_ROWS))
  for (const input of decodeInputs(RUN)) stepSim(sim, input)
  expect(sim.goalReached).toBe(true)
  expect(sim.deaths).toBe(0)
})
