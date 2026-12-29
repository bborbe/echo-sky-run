// B-1 step 3 needs an Echo: from the step's flag (room 3), the Echo key never pressed, on the populated
// map, small and big, the no-Echo search over rounded states finds no way to the next flag and empties
// its frontier; the two-tile-gap control is found. The step's room carries the Royal Chaser on its
// conveyor and the Dream-Eater in its lower corridor (the room's enemies are tracked in the state key,
// see roomEnemyFilter). See no-echo-step-suite.ts for the suite and src/toolkit/no-echo-ways.ts for
// the search. Steps 2 and 5 are closed by the Royal Chaser: see test-b-1-chaser.slow.test.ts.

import { flagRules } from '../level-rules.ts'
import { noEchoWorld } from '../../toolkit/no-echo-ways.ts'
import { describeNoEchoStep } from './no-echo-step-suite.ts'
import { LEVEL_META, LEVEL_ROWS } from './test-b-1.level.ts'

const rules = flagRules(LEVEL_META as never)
const world = noEchoWorld(LEVEL_ROWS, rules, LEVEL_META.glassCases ?? [])

describeNoEchoStep({ level: 'B-1', step: 'step 3', world, room: 3 })
