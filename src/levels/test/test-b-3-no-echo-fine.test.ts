// B-3's stored no-Echo results: the checksum of the room, the rules, the constants, the search options,
// the seeds, the targets and the blade-free rows (the fast test fails when any of them changes), the
// coarse and nightly numbers, and the fine results once they are run by hand.

import { describe, expect, it } from 'vitest'
import { LEVEL_META, LEVEL_ROWS } from './test-b-3.level.ts'
import {
  COARSE_RESULTS,
  FINE_CHECKSUM,
  FINE_RESULTS,
  FINE_VERDICT,
  NIGHTLY_RESULTS,
  checksumParts,
  fineChecksum,
} from './test-b-3-no-echo-fine.ts'

describe('B-3 no-Echo results: stored numbers and the level checksum', () => {
  it('the room, rules, constants, options, seeds, targets and blade-free rows are the ones the searches ran on', () => {
    const now = fineChecksum(LEVEL_ROWS, LEVEL_META)
    expect(now, `the room changed since the searches: stored checksum ${FINE_CHECKSUM}, present ${now} — run npm run no-echo-fine-b3 for every step and size and store the results in test-b-3-no-echo-fine.ts`).toBe(FINE_CHECKSUM)
  })

  it('one change per group gives another checksum: rows, rules, physics, water, power, enemies, holds, fullMeter, limits, seeds, targets, blades', () => {
    const base = fineChecksum(LEVEL_ROWS, LEVEL_META)
    const parts = checksumParts(LEVEL_ROWS, LEVEL_META)
    const changed = (over: Parameters<typeof fineChecksum>[2], what: string): void => {
      expect(fineChecksum(LEVEL_ROWS, LEVEL_META, over), `${what}: another checksum`).not.toBe(base)
    }
    const row = LEVEL_ROWS[0]!
    expect(row[1], 'an empty sky tile is the one changed').toBe('.')
    expect(fineChecksum(LEVEL_ROWS.map((r, i) => (i === 0 ? row.slice(0, 1) + '#' + row.slice(2) : r)), LEVEL_META), 'a row changed: another checksum').not.toBe(base)
    changed({ rules: { ...parts.rules, wholeGhostPresses: false } }, 'the rules')
    changed({ physics: { ...parts.physics, RUN_MAX: 2.5 } }, 'the physics constants')
    changed({ forces: { ...parts.forces, FLOW_PIP_PUSH_PX_F: 0.75 } }, 'the water constants')
    changed({ power: { ...parts.power, INVULN_F: 61 } }, 'the invulnerability constant')
    changed({ enemies: { ...parts.enemies, DREAM_EATER_SPEED: 0.75 } }, 'the enemy constants')
    changed({ settings: { ...parts.settings, holds: [6] } }, 'the search holds')
    changed({ settings: { ...parts.settings, fullMeter: false } }, 'the full meter')
    changed({ settings: { ...parts.settings, maxFrames: 401 } }, 'the search limits')
    changed({ seeds: parts.seeds + ';x' }, 'the seeds')
    changed({ targets: parts.targets + ';x' }, 'the targets')
    changed({ blades: 'kept' }, 'the blade-free rows')
  })

  it('every stored search exhausted its frontier, nothing found (coarse, nightly, fine)', () => {
    const all = { ...COARSE_RESULTS, ...NIGHTLY_RESULTS, ...FINE_RESULTS }
    for (const [key, r] of Object.entries(all)) {
      expect(r.found, `${key}: the search found nothing`).toBe(false)
      expect(r.verdict, `${key}: verdict`).toBe(FINE_VERDICT)
      expect(r.states, `${key}: states`).toBeGreaterThan(0)
    }
    for (let room = 1; room <= 6; room++) {
      for (const size of ['small', 'Super']) {
        expect(all[`step ${room} ${size}`], `step ${room} ${size}: a stored result`).toBeDefined()
      }
    }
  })
})
