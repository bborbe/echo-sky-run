// B-1 1a needs an Echo: from the step's flag (room 0), the Echo key never pressed, on the populated
// map, small and big, the no-Echo search over rounded states finds no way to the next flag (or the goal
// in the last room) and empties its frontier; the two-tile-gap control is found. See
// no-echo-step-suite.ts for the suite and src/toolkit/no-echo-ways.ts for the search.
// Steps 2 and 5 are closed by the Royal Chaser: see test-b-1-chaser.slow.test.ts.

import { flagRules } from '../level-rules.ts'
import { noEchoWorld } from '../../toolkit/no-echo-ways.ts'
import { describeNoEchoStep } from './no-echo-step-suite.ts'
import { LEVEL_META, LEVEL_ROWS } from './test-b-1.level.ts'

const rules = flagRules(LEVEL_META as never)
const world = noEchoWorld(LEVEL_ROWS, rules, LEVEL_META.glassCases ?? [])

describeNoEchoStep({ level: 'B-1', step: 'step 1a', world, room: 0 })
