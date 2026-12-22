import { describe, expect, it } from 'vitest'
import { FUN_CALIBRATION, type CalibratedScope, type FunCalibrationEntry } from '../levels/fun-calibration.ts'
import { flaggedSection, funFailures, measureFun, type FunResult, type FunScope } from './fun.ts'

const SIGNALS = ['noDecision', 'firstChoice', 'cadence', 'repeats', 'trapped'] as const

const round = (n: number): number => Math.round(n * 100) / 100

function calibration(id: string): { entry: FunCalibrationEntry; input: (typeof FUN_CALIBRATION)[number]['input'] } {
  const found = FUN_CALIBRATION.find((c) => c.entry.id === id)
  if (found === undefined) throw new Error(`no calibration entry for ${id}`)
  return found
}

function expectScope(actual: FunScope, expected: CalibratedScope, label: string): void {
  expect(actual.pass, `${label} pass`).toBe(expected.pass)
  for (const signal of SIGNALS) {
    expect(round(actual.sig[signal].value), `${label}.${signal}.value`).toBe(expected.sig[signal].value)
    expect(round(actual.sig[signal].threshold), `${label}.${signal}.threshold`).toBe(expected.sig[signal].threshold)
    expect(round(actual.sig[signal].margin), `${label}.${signal}.margin`).toBe(expected.sig[signal].margin)
  }
}

function expectFullMatch(result: FunResult, entry: FunCalibrationEntry): void {
  expect(result.verdict, `${entry.id} verdict`).toBe(entry.expected.verdict)
  expect(result.edgesCols.map(round), `${entry.id} section edges`).toEqual(entry.expected.edgesCols)
  expect(result.trapped, `${entry.id} trapped`).toEqual(entry.expected.trapped)
  expectScope(result.level, entry.expected.level, `${entry.id} level`)
  expect(result.sections, `${entry.id} section count`).toHaveLength(entry.expected.sections.length)
  entry.expected.sections.forEach((expected, i) => expectScope(result.sections[i]!, expected, `${entry.id} S${i}`))
}

/**
 * A flat level with a closed border, a spawn at its left edge, a goal at its right and a ? block at
 * each requested column. Nothing here is one of the shipped levels, so a hardcoded per-level table
 * cannot answer it.
 */
function syntheticRows(width: number, questionCols: readonly number[]): string[] {
  const inside = (cell: (col: number) => string): string => {
    let row = '#'
    for (let col = 1; col < width - 1; col++) row += cell(col)
    return `${row}#`
  }
  const rows: string[] = []
  for (let r = 0; r < 6; r++) rows.push(inside(() => '.'))
  rows.push(inside((col) => (col === 1 ? 'S' : col === width - 2 ? 'F' : '.')))
  rows.push(inside(() => '#'))
  for (const col of questionCols) {
    const questionRow = rows[5]!.split('')
    questionRow[col] = '?'
    rows[5] = questionRow.join('')
  }
  return rows
}

function synthetic(width: number, questionCols: readonly number[]): FunResult {
  return measureFun({ id: `synthetic-${width}`, profile: { id: `synthetic-${width}`, rows: syntheticRows(width, questionCols), echoAtX: null, rules: {} } })
}

describe('the fun rubric at the calibration build', () => {
  // The reference implementation produced these values at echo-sky-run@1378794. The rows and inputs
  // are frozen in the fixture, so this asserts the port still reproduces that build — not that
  // today's level still measures the same.
  it('reproduces the reference implementation on 1-1, the accepted control', () => {
    const { entry, input } = calibration('1-1')
    const result = measureFun(input)
    expectFullMatch(result, entry)
    expect(result.verdict).toBe('PASS')
  })

  it('reproduces the reference implementation on 1-4, the rejected level', () => {
    const { entry, input } = calibration('1-4')
    const result = measureFun(input)
    expectFullMatch(result, entry)
    expect(result.verdict).toBe('FAIL')
    // The flagged section is the start, and the start is flagged robustly by its caged bot.
    expect(flaggedSection(result)).toBe(0)
    expect(result.trapped).toEqual([{ id: 'chaser-bot@2,7', col: 2 }])
    expect(funFailures(result).some((f) => f.startsWith('S5 '))).toBe(true)
    expect(funFailures(result).some((f) => f.startsWith('S6 '))).toBe(true)
  })

  // 1-2 and 1-3 were not calibration targets: their readings come from the reference
  // implementation's own run, so the expected values are an independent artifact, not a fixture the
  // port's author wrote to match the port.
  it('reproduces the held-out oracle on 1-2 and 1-3', () => {
    for (const id of ['1-2', '1-3']) {
      const { entry, input } = calibration(id)
      const result = measureFun(input)
      expect(result.verdict, `${id} verdict`).toBe('FAIL')
      expectScope(result.level, entry.expected.level, `${id} level`)
    }
  })
})

describe('the fun rubric output', () => {
  it('returns the JSON shape the rubric Handoff names', () => {
    const result = measureFun(calibration('1-1').input)

    expect(Object.keys(result).sort()).toEqual(['edgesCols', 'events', 'id', 'level', 'sections', 'trapped', 'verdict'])
    for (const scope of [result.level, ...result.sections]) {
      expect(Object.keys(scope).sort()).toEqual(['beats', 'f0', 'f1', 'pass', 's', 'sig'])
      expect(Object.keys(scope.sig).sort()).toEqual(['cadence', 'firstChoice', 'noDecision', 'repeats', 'trapped'])
      for (const signal of SIGNALS) {
        expect(Object.keys(scope.sig[signal]).sort()).toEqual(expect.arrayContaining(['margin', 'threshold', 'value']))
      }
    }
  })
})

describe('the fun rubric on fresh input', () => {
  it('measures a level it has never seen, and moves when a flat run is inserted', () => {
    const base = synthetic(60, [20, 40])
    // A second level, absent from every pinned table, that carries the rubric's full shape.
    expect(Object.keys(base).sort()).toEqual(['edgesCols', 'events', 'id', 'level', 'sections', 'trapped', 'verdict'])
    expect(base.sections.length).toBeGreaterThan(0)
    for (const signal of SIGNALS) {
      expect(Number.isFinite(base.level.sig[signal].value)).toBe(true)
    }

    // The same level with 30 flat columns inserted between its two ? blocks: travel with no new
    // element. Staleness grows, so the no-decision stretch grows and the new-element cadence — which
    // the rubric measures as staleness in screens — grows with it (the new-element rate falls).
    const edited = synthetic(90, [20, 70])
    expect(edited.level.sig.noDecision.value).toBeGreaterThan(base.level.sig.noDecision.value)
    expect(edited.level.sig.cadence.value).toBeGreaterThan(base.level.sig.cadence.value)
  })
})
