// The control of 3-2's trap sweep: plant one wall in a copy of the shipped rows and the sweep must find
// the places it traps. The low wall before the tunnel (columns 78-79, rows 11-13) is raised through the
// two rows of open air over it (rows 9-10, columns 78-81) to the rock above, closing the only way from
// step 3's room to the tunnel. The Glow-Bat still hangs in front of it and can still be baited, but the
// room's only flag is at column 66, on the room's side of the wall: a death comes back there, and the
// scripted player cannot pass either. The same sweep on the shipped rows finds no trap there.
import { describe, expect, it } from 'vitest'
import { SMALL_H } from '../../physics/constants.ts'
import { plantedTrapRows, sweep32 } from './closing-time-trap.ts'

const ROOM = (col: number): boolean => col >= 65 && col <= 77

describe('3-2 trap sweep: a planted trap is found', () => {
  it('finds the sealed step 3 room and nothing else in it', () => {
    const planted = sweep32({ rows: plantedTrapRows(), heights: [SMALL_H], clocks: [0], region: (s) => ROOM(s.col), tries: 10 })
    expect(planted.trapped.length).toBeGreaterThan(0)
    for (const t of planted.trapped) {
      expect(t.feetRow, `${t.height} px at ${t.col},${t.feetRow} ${t.state}`).toBe(14)
      expect(ROOM(t.col), `${t.height} px at ${t.col},${t.feetRow} ${t.state}`).toBe(true)
    }
    // Every place on the room's floor is trapped, and each of its bat states.
    const floors = new Set(planted.trapped.map((t) => t.col))
    expect([...floors].sort((a, b) => a - b)).toEqual(Array.from({ length: 13 }, (_, i) => 65 + i))
  }, 120_000)

  it('finds no trap in the same room of the shipped rows', () => {
    const clean = sweep32({ heights: [SMALL_H], clocks: [0], region: (s) => ROOM(s.col) })
    expect(clean.trapped).toEqual([])
    expect(clean.starts).toBeGreaterThan(20)
  }, 120_000)
})
