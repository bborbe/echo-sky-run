import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { parseLevel } from '../physics/tilemap.ts'
import { LEVEL_1_1_ROWS, LEVEL_META } from './level1-1.level.ts'
import { profileRules } from './level-rules.ts'
import { LEVEL_1_1_REPLAY } from './level1-1.replay.ts'
import { LEVEL_1_1_PROFILE, runLevel11Route } from './level1-1.route.ts'
import { enemyFreeRows, recordLevelRun, recordRun } from './record.ts'
import { decodeInputs } from './replay-format.ts'

/** The same enemy-free map the recorder and the level's own tests use. */
const MAP = parseLevel(LEVEL_1_1_ROWS.map((row) => row.replace(/[gt?]/g, '.')))

/**
 * The recorder. It exists because `level1-1.replay.ts` and `level1-1.replay.test.ts` both name this
 * file as their producer and it was never written, so the fixture could not be regenerated and
 * nothing could record a player's own run — the thing "your best run plays back as a ghost" needs.
 *
 * The test feeds the recorded input stream in and compares the artefact the recorder *emits* with
 * the checked-in fixture. It reads `inputs` from the fixture and nothing else: `frames` and `finish`
 * must come out of the physics, or the comparison would be the fixture agreeing with itself.
 */
describe('recording a level 1-1 run', () => {
  it('emits an artefact that matches the checked-in fixture', () => {
    const recorded = recordRun(MAP, decodeInputs(LEVEL_1_1_REPLAY.inputs), [], profileRules(LEVEL_META))

    const directory = mkdtempSync(join(tmpdir(), 'echo-replay-'))
    const path = join(directory, 'level1-1.replay.json')
    writeFileSync(path, JSON.stringify(recorded, null, 2))
    const emitted = JSON.parse(readFileSync(path, 'utf8')) as unknown

    expect(emitted).toEqual(LEVEL_1_1_REPLAY)
  })

  it('is what `make record LEVEL=1-1` writes: the scripted route, played on the enemy-free map', () => {
    const recorded = recordLevelRun({ ...LEVEL_1_1_PROFILE, sectionBounds: undefined }, (rows, record) =>
      runLevel11Route({ rows, record }),
    )
    expect(recorded).toEqual(LEVEL_1_1_REPLAY)
  })

  it('strips every enemy tile, the Glow-Bat and the Mirror-Slime included, from the replay map', () => {
    const rows = ['..S.gtbrwGM?..F', '##############']
    expect(enemyFreeRows(rows)).toEqual(['..S...........F', '##############'])
  })

  it('derives the run from the inputs, not from the fixture', () => {
    const inputs = decodeInputs(LEVEL_1_1_REPLAY.inputs)
    const full = recordRun(MAP, inputs, [], profileRules(LEVEL_META))
    const truncated = recordRun(MAP, inputs.slice(0, 100), [], profileRules(LEVEL_META))

    expect(truncated).not.toEqual(full)
  })
})
