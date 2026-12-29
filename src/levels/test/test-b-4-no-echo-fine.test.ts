// B-4's stored fine no-Echo results: the checksum of the level's rows and machine fields (the fast
// test fails when the room changes, so whoever changes it runs `npm run no-echo-fine-b4` again and
// stores the new results), and the stored verdicts themselves: steps 2, 4 and 5 small and Super and
// step 3 Super (flag 85 makes Pip Super on frame 1) empty their frontier, nothing found; step 2 Super
// passes the fine cap (2,000,001 states, unfinished) so that search shows nothing — the 6-frame
// blade-free search (218,386 states) and its holding test are what we rely on; steps 2, 4 and 5 Super
// store their 6-frame nightly results; and the blade-free searches (all blades removed) are stored for
// every step and size.
// See test-b-4-no-echo-fine.ts.

import { describe, expect, it } from 'vitest'
import { LEVEL_META, LEVEL_ROWS } from './test-b-4.level.ts'
import {
  BLADE_FREE_FINE,
  BLADE_FREE_RESULTS,
  FINE_CAP_RESULTS,
  FINE_CHECKSUM,
  FINE_RESULTS,
  FINE_VERDICT,
  NIGHTLY_STORED,
  checksumParts,
  fineChecksum,
} from './test-b-4-no-echo-fine.ts'

describe('B-4 fine no-Echo search: stored results and the level checksum', () => {
  it('the level rows and machine fields are the ones the fine search was run on', () => {
    const now = fineChecksum(LEVEL_ROWS, LEVEL_META)
    expect(
      now,
      `the room changed since the fine search: stored checksum ${FINE_CHECKSUM}, present ${now} — run \`npm run no-echo-fine-b4 -- <2..5> <small|super>\` for every step and size and store the results in test-b-4-no-echo-fine.ts`,
    ).toBe(FINE_CHECKSUM)
  })

  it('steps 2..5 are stored: frontier empty, nothing found (step 3 one search: Super; step 2 Super passes the fine cap and shows nothing)', () => {
    expect(Object.keys(FINE_RESULTS).sort()).toEqual(['step 2 small', 'step 3 Super', 'step 4 Super', 'step 4 small', 'step 5 Super', 'step 5 small'])
    for (const [key, r] of Object.entries(FINE_RESULTS)) {
      expect(r.found, `${key}: the search found nothing`).toBe(false)
      expect(r.verdict, `${key}: verdict`).toBe(FINE_VERDICT)
      expect(r.states, `${key}: states`).toBeGreaterThan(0)
      expect(r.holds, `${key}: the fine move lengths`).toBe('1, 2, 6')
    }
    const cap = FINE_CAP_RESULTS['step 2 Super']!
    expect(cap, 'step 2 Super: the fine cap result').toBeDefined()
    expect(cap.found).toBe(false)
    expect(cap.states).toBeGreaterThan(2_000_000)
    expect(cap.verdict).toMatch(/cap/)
    expect(cap.verdict).toMatch(/shows nothing/)
    expect(cap.verdict).toMatch(/blade-free/)
    expect(cap.holds).toBe('1, 2, 6')
    for (const key of ['step 2 Super', 'step 4 Super', 'step 5 Super']) {
      const r = NIGHTLY_STORED[key]!
      expect(r, `${key}: stored 6-frame result`).toBeDefined()
      expect(r.found).toBe(false)
      expect(r.verdict).toBe(FINE_VERDICT)
      expect(r.states).toBeGreaterThan(0)
      expect(r.holds).toBe('6')
    }
  })

  it('one change per group gives another checksum: rows, rules, physics, forces, power, enemies, gates, settings, seeds and targets', () => {
    const base = fineChecksum(LEVEL_ROWS, LEVEL_META)
    expect(base).toBe(FINE_CHECKSUM)
    const parts = checksumParts(LEVEL_ROWS, LEVEL_META)
    const changed = (over: Parameters<typeof fineChecksum>[2], what: string): void => {
      expect(fineChecksum(LEVEL_ROWS, LEVEL_META, over), `${what}: another checksum`).not.toBe(base)
    }
    const row = LEVEL_ROWS[0]!
    expect(row[100], 'an empty sky tile is the one changed').toBe('.')
    const rows2 = LEVEL_ROWS.map((r, i) => (i === 0 ? row.slice(0, 100) + '#' + row.slice(101) : r))
    expect(fineChecksum(rows2, LEVEL_META), 'a row changed: another checksum').not.toBe(base)
    changed({ rules: { ...parts.rules, pairedLatch: false } }, 'the rules')
    changed({ physics: { ...parts.physics, RUN_MAX: 2.5 } }, 'the physics constants')
    changed({ forces: { ...parts.forces, SAW_PERIOD_F: 181 } }, 'the forces and blade constants')
    changed({ power: { ...parts.power, INVULN_F: 61 } }, 'the invulnerability constant')
    changed({ enemies: { ...parts.enemies, DREAM_EATER_SPEED: 0.75 } }, 'the enemy constants')
    changed({ gates: { ...parts.gates, DOOR_H: 49 } }, 'the gate constants')
    changed({ settings: { ...parts.settings, holds: [6] } }, 'the search holds')
    changed({ settings: { ...parts.settings, fullMeter: false } }, 'the full meter')
    changed({ settings: { ...parts.settings, maxFrames: 401 } }, 'the search limits')
    changed({ seeds: parts.seeds + ';x' }, 'the seeds')
    changed({ targets: parts.targets + ';x' }, 'the targets')
  })

  it('the blade-free searches (all blades removed) are stored for every step and size: 6-frame for all, and step 2 Super fine', () => {
    expect(Object.keys(BLADE_FREE_RESULTS).sort()).toEqual(['step 2 Super', 'step 2 small', 'step 3 Super', 'step 4 Super', 'step 4 small', 'step 5 Super', 'step 5 small'])
    for (const [key, r] of Object.entries(BLADE_FREE_RESULTS)) {
      expect(r.found, `${key}: the search found nothing without blades`).toBe(false)
      expect(r.verdict, `${key}: verdict`).toBe(FINE_VERDICT)
      expect(r.states, `${key}: states`).toBeGreaterThan(0)
      expect(r.holds, `${key}: the coarser nightly move length`).toBe('6')
    }
    const fine = BLADE_FREE_FINE['step 2 Super']!
    expect(fine, 'step 2 Super blade-free fine result').toBeDefined()
    expect(fine.found).toBe(false)
    expect(fine.states).toBeGreaterThan(0)
    expect(fine.holds).toBe('1, 2, 6')
  })
})
