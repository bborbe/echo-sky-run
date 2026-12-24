import { describe, expect, it } from 'vitest'
import { TILE } from '../physics/constants.ts'
import { runWithDriver } from './scripted-route.ts'

const COLS = 60
const ROWS = 40
const FLOOR_ROW = 25
const floor = '#'.repeat(COLS)
const rows = Array.from({ length: ROWS }, (_, row) => {
  if (row === FLOOR_ROW) return floor
  const line = '.'.repeat(COLS)
  if (row === FLOOR_ROW - 1) return `S${line.slice(1)}`
  return row === 0 ? `F${line.slice(1)}` : line
})

const RIGHT = { left: false, right: true, jump: false, jumpPressed: false, sprint: false, echoPressed: false }

describe('the scripted route camera', () => {
  it('passes the look margin as keepRightMargin, never as keepTop', () => {
    // The look holds the view right from col 20; without a showRow its top stays on the rest line
    // (floor row 25 → rest 256), not lifted by the 16 px look margin. Passing the margin in the
    // keepTop slot lifts the view by the margin and the bottom edge clamps it to 224.
    let jumped = false
    const driver = {
      input(sim: { player: { x: number; grounded: boolean } }) {
        if (!jumped && sim.player.grounded && sim.player.x >= 25 * TILE) {
          jumped = true
          return { ...RIGHT, jump: true, jumpPressed: true }
        }
        return RIGHT
      },
    }
    const run = runWithDriver(driver, {
      rows,
      rules: {},
      looks: [{ fromCol: 20, showCol: 45 }],
      maxFrames: 400,
    })
    expect(run.takeoffs).toHaveLength(1)
    expect(run.takeoffs[0]!.viewTop).toBe(FLOOR_ROW * TILE - 144)
  })
})
