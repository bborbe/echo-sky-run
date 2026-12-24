// The control of 3-1's trap sweep: plant one wall in a copy of the shipped rows and the sweep must find
// the places it traps. The wall is the slab over the first well's chimney (row 10, columns 42-44) made
// rock. The chamber below still opens only through its hole under the overhang, 64 px above its floor,
// and a jump rises 64.2 px: nothing on foot gets out. The chamber has no hazard and no light, so a Pip
// left in it can neither finish nor die. The same sweep on the shipped rows finds no trap there.
import { describe, expect, it } from 'vitest'
import { SMALL_H } from '../../physics/constants.ts'
import { plantedTrapRows, sweep31 } from './leave-a-light-trap.ts'

const WELL_0 = (col: number): boolean => col >= 40 && col <= 56

describe('3-1 trap sweep: a planted trap is found', () => {
  it('finds the sealed first chamber and nothing else in it', () => {
    const planted = sweep31({ rows: plantedTrapRows(), heights: [SMALL_H], clocks: [0], region: (s) => WELL_0(s.col) })
    expect(planted.trapped.length).toBeGreaterThan(0)
    // Every trapped place is in the chamber: its floor (row 15, columns 42-53) or its top slab (row 13,
    // columns 42-44). The path above, the overhang top and the gate's pillar are not trapped: the ghost
    // left before the drop still warps him back, and the coin opens the gate.
    for (const t of planted.trapped) {
      const inChamber = (t.feetRow === 15 && t.col >= 42 && t.col <= 53) || (t.feetRow === 13 && t.col >= 42 && t.col <= 44)
      expect(inChamber, `${t.height} px at ${t.col},${t.feetRow} ${t.state}`).toBe(true)
    }
    // The chamber's floor is all there: twelve places on it, and the top slab's three.
    const floors = new Set(planted.trapped.filter((t) => t.feetRow === 15).map((t) => t.col))
    expect([...floors].sort((a, b) => a - b)).toEqual(Array.from({ length: 12 }, (_, i) => 42 + i))
  }, 120_000)

  it('finds no trap in the same columns of the shipped rows', () => {
    const clean = sweep31({ heights: [SMALL_H], clocks: [0], region: (s) => WELL_0(s.col) })
    expect(clean.trapped).toEqual([])
    expect(clean.starts).toBeGreaterThan(50)
  }, 120_000)
})
