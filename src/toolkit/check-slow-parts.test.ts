/**
 * The slow-part check the release job and the nightly failure report run (`scripts/check-slow-parts.mjs`).
 *
 * The aggregate result of a matrix job can read `success` when a part was cancelled before it got a
 * machine, so the check requires every part's own `done` output as well as the aggregate result. These
 * are made-up job lists: every case the workflows can hand it, pass and fail.
 */
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const SCRIPT = fileURLToPath(new URL('../../scripts/check-slow-parts.mjs', import.meta.url))

function check(args: readonly string[]): { ok: boolean; output: string } {
  const r = spawnSync(process.execPath, [SCRIPT, ...args], { encoding: 'utf8' })
  return { ok: r.status === 0, output: `${r.stdout}${r.stderr}` }
}

/** A made-up job list: `parts` outputs, each `done` unless the override names that part. */
function doneList(parts: number, override: Readonly<Record<number, string>> = {}): string {
  return Array.from({ length: parts }, (_, i) => override[i + 1] ?? 'done').join(',')
}

describe('the slow-part check', () => {
  it('passes when all 12 parts said done and the aggregate result is success', () => {
    const r = check(['--parts', '12', '--result', 'success', '--done', doneList(12)])
    expect(r.ok, r.output).toBe(true)
  })

  it('passes for a release when the fast test job is success too', () => {
    const r = check(['--parts', '12', '--result', 'success', '--done', doneList(12), '--test-result', 'success'])
    expect(r.ok, r.output).toBe(true)
  })

  it('fails when a part never got a machine and the aggregate still reads success', () => {
    const r = check(['--parts', '12', '--result', 'success', '--done', doneList(12, { 7: '' })])
    expect(r.ok).toBe(false)
    expect(r.output).toContain('part(s) not done: 7')
  })

  it('fails when a part was cancelled', () => {
    const r = check(['--parts', '12', '--result', 'success', '--done', doneList(12, { 1: '' })])
    expect(r.ok).toBe(false)
    expect(r.output).toContain('part(s) not done: 1')
  })

  it('fails when a part was skipped', () => {
    const r = check(['--parts', '12', '--result', 'success', '--done', doneList(12, { 12: 'skipped' })])
    expect(r.ok).toBe(false)
    expect(r.output).toContain('part(s) not done: 12')
  })

  it('fails when a part is missing from the list', () => {
    const r = check(['--parts', '12', '--result', 'success', '--done', doneList(11)])
    expect(r.ok).toBe(false)
    expect(r.output).toContain('11 part outputs for 12 parts')
  })

  it('fails when the aggregate result is not success', () => {
    for (const result of ['failure', 'cancelled', 'skipped', '']) {
      const r = check(['--parts', '12', '--result', result, '--done', doneList(12)])
      expect(r.ok, result).toBe(false)
    }
  })

  it('fails for a release when the fast test job failed', () => {
    const r = check(['--parts', '12', '--result', 'success', '--done', doneList(12), '--test-result', 'failure'])
    expect(r.ok).toBe(false)
    expect(r.output).toContain('the test job\'s result is "failure"')
  })
})
