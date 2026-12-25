/**
 * The recorded win of 5-B that the browser check plays (`scripts/clockmaker-win.json`): every frame's keys as
 * `[frames, keys]` runs. It is the scripted player's run; when the fight changes on purpose, record it again:
 *   RECORD_CLOCKMAKER_WIN=1 npx vitest run --project fast --fsModuleCache=false clockmaker-win.fixture
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { expect, it } from 'vitest'
import { createSim, stepSim, type SimInput } from '../game/sim.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { findLevel } from './catalogue.ts'
import { simRulesFor } from './sim-rules.ts'
import { playJoinedRun } from './test/test-5-B-player.ts'

const PATH = fileURLToPath(new URL('../../scripts/clockmaker-win.json', import.meta.url))
const start = () => createSim(parseLevel(findLevel('5-B')!.rows), undefined, simRulesFor('5-B'))

it('the browser check’s recorded run beats the Clockmaker in his own level without losing a life', () => {
  if (process.env.RECORD_CLOCKMAKER_WIN === '1') {
    const runs: [number, SimInput][] = []
    playJoinedRun(start(), {
      onInput: (input) => {
        const last = runs[runs.length - 1]
        if (last !== undefined && JSON.stringify(last[1]) === JSON.stringify(input)) last[0] += 1
        else runs.push([1, { ...input }])
      },
    })
    writeFileSync(PATH, JSON.stringify(runs) + '\n')
  }
  const sim = start()
  for (const [frames, input] of JSON.parse(readFileSync(PATH, 'utf8')) as [number, SimInput][]) for (let i = 0; i < frames; i++) stepSim(sim, input)
  expect([sim.goalReached, sim.deaths, sim.boss!.status().hp]).toEqual([true, 0, 0])
})
