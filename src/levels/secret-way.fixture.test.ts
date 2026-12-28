/**
 * The recorded runs `scripts/whole-game.mjs` plays beside the levels' own routes: 1-3 by the alcove with the
 * secret switch, and the secret level 1-S it opens (`scripts/secret-way.json`, every frame's keys as `[frames, keys]`
 * runs). When one of the levels changes on purpose, record them again:
 *   RECORD_SECRET_WAY=1 npx vitest run --project fast --fsModuleCache=false secret-way.fixture
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { expect, it } from 'vitest'
import { createAutopilotDriver, type AutopilotDriver } from '../autopilot-driver.ts'
import { createSim, stepSim, type SimInput } from '../game/sim.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { autopilotPlanFor } from './autopilot-routes.ts'
import { findLevel } from './catalogue.ts'
import { LEVEL_1_3_ROUTE } from './level1-3.route.ts'
import { createRouteDriver } from './scripted-route.ts'
import { simRulesFor } from './sim-rules.ts'

type Runs = [number, SimInput][]
const PATH = fileURLToPath(new URL('../../scripts/secret-way.json', import.meta.url))
const start = (id: string) => createSim(parseLevel(findLevel(id)!.rows), undefined, simRulesFor(id))

/** 1-3's own route, but off the first awning to the switch, out, and up again by the step and the awnings. */
function alcoveDriver(): AutopilotDriver {
  const up = LEVEL_1_3_ROUTE.findIndex((move) => move.x === 1146)
  if (up < 0) throw new Error('the route no longer jumps off the first awning at x 1146')
  return createRouteDriver([
    ...LEVEL_1_3_ROUTE.slice(0, up),
    { dir: 'right', x: 1264, stop: true, end: 'stop' },
    { dir: 'left', x: 1209, jump: true, end: 'grounded' },
    ...LEVEL_1_3_ROUTE.slice(up),
  ])
}

function record(id: string, driver: AutopilotDriver): Runs {
  const sim = start(id)
  const runs: Runs = []
  for (let f = 0; f < 6000 && !sim.goalReached && sim.deaths === 0; f++) {
    const input = { ...driver.input(sim) }
    const last = runs[runs.length - 1]
    if (last !== undefined && JSON.stringify(last[1]) === JSON.stringify(input)) last[0] += 1
    else runs.push([1, input])
    stepSim(sim, input)
  }
  return runs
}

it('the recorded runs clear 1-3 by its secret switch, and 1-S, without losing a life', () => {
  if (process.env.RECORD_SECRET_WAY === '1') {
    const runs = { '1-3': record('1-3', alcoveDriver()), '1-S': record('1-S', createAutopilotDriver(autopilotPlanFor('1-S'))) }
    writeFileSync(PATH, JSON.stringify(runs) + '\n')
  }
  const stored = JSON.parse(readFileSync(PATH, 'utf8')) as Record<string, Runs>
  for (const id of ['1-3', '1-S']) {
    const sim = start(id)
    let switched = false
    for (const [frames, input] of stored[id]!) {
      for (let i = 0; i < frames; i++) {
        stepSim(sim, input)
        switched ||= sim.secretSwitchTouched
      }
    }
    expect([id, sim.goalReached, sim.deaths, switched]).toEqual([id, true, 0, id === '1-3'])
  }
})
