import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  CONVEYOR_ECHO_ACCEL_PX_F2,
  CONVEYOR_ECHO_SPEED_PX_F,
  CONVEYOR_PIP_SPEED_PX_F,
  SAW_CUT_F,
  SAW_DAMAGE,
  SAW_PERIOD_F,
  WATER_ECHO_FLOAT_PX_F,
  WATER_PIP_FLOAT_PX_F,
  WIND_ECHO_ACCEL_PX_F2,
  WIND_ECHO_DRIFT_PX_F,
  WIND_PIP_PX_F,
} from './forces.ts'

/**
 * SC3: every force's engine constant is the number the spec quotes. The table is read from the same
 * file a level author reads, so a tuning change without the spec fails here — and a spec edit without
 * the constant fails too.
 */
const SPEC = readFileSync(new URL('../../spec/world-4-forces.md', import.meta.url), 'utf8')

/** One force's row of the spec table. Throws when the row is missing, so a renamed row fails loudly. */
function specRow(force: string): string {
  const line = SPEC.split('\n').find((l) => l.startsWith(`| ${force} |`))
  if (line === undefined) throw new Error(`spec has no "${force}" row`)
  return line
}

/** Every backticked number in a row, in reading order. */
function specValues(row: string): string[] {
  return [...row.matchAll(/`([0-9.]+)`/g)].map((m) => m[1])
}

describe("the spec's force table matches the engine constants", () => {
  it('wind: Pip push, static drift, momentum acceleration', () => {
    expect(specValues(specRow('Wind'))).toEqual([
      String(WIND_PIP_PX_F),
      String(WIND_ECHO_DRIFT_PX_F),
      String(WIND_ECHO_ACCEL_PX_F2),
    ])
  })

  it('water: Pip float, Echo float', () => {
    expect(specValues(specRow('Water'))).toEqual([
      String(WATER_PIP_FLOAT_PX_F),
      String(WATER_ECHO_FLOAT_PX_F),
    ])
  })

  it('conveyor: Pip carry, static carry, momentum acceleration', () => {
    expect(specValues(specRow('Conveyor'))).toEqual([
      String(CONVEYOR_PIP_SPEED_PX_F),
      String(CONVEYOR_ECHO_SPEED_PX_F),
      String(CONVEYOR_ECHO_ACCEL_PX_F2),
    ])
  })

  it('saw blade: damage, cycle, cutting window', () => {
    expect(specValues(specRow('Saw blade'))).toEqual([
      String(SAW_DAMAGE),
      String(SAW_PERIOD_F),
      String(SAW_CUT_F),
    ])
  })
})
