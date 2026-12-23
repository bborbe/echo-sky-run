import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  CONVEYOR_ECHO_ACCEL_PX_F2,
  CONVEYOR_ECHO_SPEED_PX_F,
  CONVEYOR_PIP_SPEED_PX_F,
  CONVEYOR_PULL_PX,
  EEL_ANNOUNCE_F,
  EEL_CALM_F,
  EEL_DAMAGE,
  EEL_PERIOD_F,
  EEL_SHOCK_F,
  FLOW_ECHO_ACCEL_PX_F2,
  FLOW_ECHO_DRIFT_PX_F,
  FLOW_ECHO_FLOAT_PX_F,
  FLOW_PIP_FLOAT_PX_F,
  FLOW_PIP_PUSH_PX_F,
  FAN_BLOW_F,
  FAN_ECHO_ACCEL_PX_F2,
  FAN_ECHO_DRIFT_PX_F,
  FAN_PERIOD_F,
  FAN_PIP_PX_F,
  FAN_STILL_F,
  SAW_CUT_F,
  SAW_DAMAGE,
  SAW_PERIOD_F,
  SAW_WARN_F,
  UPDRAFT_ECHO_RISE_PX_F,
  UPDRAFT_PIP_PX_F,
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

  it('updraft: Pip lift, Echo rise', () => {
    expect(specValues(specRow('Updraft'))).toEqual([
      String(UPDRAFT_PIP_PX_F),
      String(UPDRAFT_ECHO_RISE_PX_F),
    ])
  })

  it('fan: Pip push, static drift, momentum acceleration', () => {
    expect(specValues(specRow('Fan'))).toEqual([
      String(FAN_PIP_PX_F),
      String(FAN_ECHO_DRIFT_PX_F),
      String(FAN_ECHO_ACCEL_PX_F2),
    ])
  })

  it('fan cycle: period, blow time, still time', () => {
    const line = SPEC.split('\n').find((l) => l.startsWith('- **Fan:**'))
    if (line === undefined) throw new Error('spec has no Fan paragraph')
    expect(specValues(line)).toEqual([
      String(FAN_PERIOD_F),
      String(FAN_BLOW_F),
      String(FAN_STILL_F),
      String(FAN_BLOW_F),
      String(FAN_STILL_F),
    ])
  })

  it('water: Pip float, Echo float', () => {
    expect(specValues(specRow('Water'))).toEqual([
      String(WATER_PIP_FLOAT_PX_F),
      String(WATER_ECHO_FLOAT_PX_F),
    ])
  })

  it('flowing water: Pip float and push, Echo float, static drift, momentum acceleration', () => {
    expect(specValues(specRow('Flowing water'))).toEqual([
      String(FLOW_PIP_FLOAT_PX_F),
      String(FLOW_PIP_PUSH_PX_F),
      String(FLOW_ECHO_FLOAT_PX_F),
      String(FLOW_ECHO_DRIFT_PX_F),
      String(FLOW_ECHO_ACCEL_PX_F2),
    ])
  })

  it('spark-eel: cycle, calm, announcement, shock, damage', () => {
    const line = SPEC.split('\n').find((l) => l.startsWith('- **Spark-Eel:**'))
    if (line === undefined) throw new Error('spec has no Spark-Eel paragraph')
    expect(specValues(line)).toEqual([
      String(EEL_PERIOD_F),
      String(EEL_CALM_F),
      String(EEL_ANNOUNCE_F),
      String(EEL_SHOCK_F),
      String(EEL_DAMAGE),
    ])
  })

  it('conveyor: Pip carry, static carry, momentum acceleration', () => {
    expect(specValues(specRow('Conveyor'))).toEqual([
      String(CONVEYOR_PIP_SPEED_PX_F),
      String(CONVEYOR_ECHO_SPEED_PX_F),
      String(CONVEYOR_ECHO_ACCEL_PX_F2),
    ])
  })

  it('saw blade: damage, cycle, out, in, warning', () => {
    expect(specValues(specRow('Saw blade'))).toEqual([
      String(SAW_DAMAGE),
      String(SAW_PERIOD_F),
      String(SAW_CUT_F),
      String(SAW_PERIOD_F - SAW_CUT_F - SAW_WARN_F),
      String(SAW_WARN_F),
    ])
  })

  it("the belt's pull: how far above it an Echo may hang", () => {
    const line = SPEC.split('\n').find((l) => l.startsWith("**The belt's pull**"))
    expect(line).toContain(`up to four tiles (\`${CONVEYOR_PULL_PX}\` px) above it`)
  })
})
