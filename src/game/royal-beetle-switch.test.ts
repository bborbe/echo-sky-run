// A raised Royal Beetle presses a switch it touches; folded, it walks under one. Driven through the
// real `stepSim` in a small room shaped like step 3b: a glass cage with its floor one row lower, a
// switch set for the raised height, and the gate that switch holds.

import { describe, expect, it } from 'vitest'
import { parseLevel } from '../physics/tilemap.ts'
import { NO_ASSISTS } from './assists.ts'
import { createSim, stepSim, type SimInput, type SimState } from './sim.ts'
import type { EchoRoomRule } from './echo-rooms.ts'

const STILL: SimInput = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false }

const W = 24
const FLOOR = 8
const CAGE_FIRST = 6
const CAGE_LAST = 10
const SWITCH_COL = CAGE_LAST - 1
const SWITCH_ROW = FLOOR - 1
const GATE_COL = 15

/**
 * A flat 24 x 12 room: floor row 8, spawn col 2, goal col 22, gate col 15 with wall to the top.
 * The cage is cols 6..10, roof row 5, its floor one row lower (row 9); the Royal Beetle walks inside
 * on row 8; the switch sits at (9,7), 16 px over the cage floor: the folded beetle walks under it.
 */
function cageMap(): string[] {
  const g = Array.from({ length: 12 }, () => Array.from({ length: W }, () => '.'))
  for (let r = 0; r < 12; r++) {
    g[r][0] = '#'
    g[r][W - 1] = '#'
  }
  for (let c = 1; c < W - 1; c++) for (let r = FLOOR; r < 12; r++) g[r][c] = '#'
  // The cage: walls at 6 and 10, roof row 5, floor one row lower at row 9, interior row 8 open.
  for (let c = CAGE_FIRST; c <= CAGE_LAST; c++) g[5][c] = '#'
  for (let r = 5; r <= FLOOR; r++) {
    g[r][CAGE_FIRST] = '#'
    g[r][CAGE_LAST] = '#'
  }
  for (let c = CAGE_FIRST + 1; c < CAGE_LAST; c++) g[FLOOR][c] = '.'
  g[SWITCH_ROW][SWITCH_COL] = 's'
  g[FLOOR - 1][CAGE_FIRST + 1] = 'y'
  g[FLOOR - 1][2] = 'S'
  g[FLOOR - 1][W - 2] = 'F'
  g[FLOOR - 1][GATE_COL] = 'D'
  for (let r = 0; r <= FLOOR - 4; r++) g[r][GATE_COL] = '#'
  return g.map((r) => r.join(''))
}

const LAMP_COL = 3
const RULE: EchoRoomRule = {
  echoes: 1,
  picture: 'stands',
  sign: { col: 1, row: 1 },
  won: [{ col: 0, row: 0, cols: W, rows: 12 }],
  lamp: { col: LAMP_COL, row: FLOOR },
}

function simOf(): SimState {
  return createSim(parseLevel(cageMap()), NO_ASSISTS, { echoRooms: [RULE] })
}

/** Walk to the lamp, take the ghost, step one tile clear, then jump and leave the Echo on frame 6. */
function takeGhostAndLeaveEcho(sim: SimState): void {
  let guard = 0
  while (sim.lampGhost !== 'carried' && guard++ < 200) stepSim(sim, { ...STILL, right: sim.player.x + 6 < LAMP_COL * 16 })
  expect(sim.lampGhost).toBe('carried')
  guard = 0
  while (Math.abs(sim.player.x - (LAMP_COL + 1) * 16) > 8 && guard++ < 200) stepSim(sim, { ...STILL, right: sim.player.x < (LAMP_COL + 1) * 16 })
  stepSim(sim, { ...STILL, jump: true, jumpPressed: true })
  for (let i = 1; i < 6; i++) stepSim(sim, { ...STILL, jump: true })
  stepSim(sim, { ...STILL, jump: true, echoPressed: true })
  expect(sim.lampGhost, 'the Echo was left').toBe('out')
  for (let i = 0; i < 80 && !sim.player.grounded; i++) stepSim(sim, STILL)
}

const beetleOf = (sim: SimState) => sim.enemies.enemies.find((e) => e.kind === 'royal-beetle')!

describe('a raised Royal Beetle presses a switch it touches', () => {
  it('folded it walks under the switch and the gate stays shut', () => {
    const sim = simOf()
    const beetle = beetleOf(sim)
    let sawOverlap = false
    for (let i = 0; i < 600; i++) {
      stepSim(sim, STILL)
      expect(beetle.royalState).toBe('walk')
      expect(sim.switches.doors[0]!.open, `gate open at frame ${i}`).toBe(false)
      const sw = sim.switches.switches[0]!
      if (beetle.x + beetle.w > sw.x && beetle.x < sw.x + sw.w) sawOverlap = true
    }
    expect(sawOverlap, 'the folded beetle did pass under the switch').toBe(true)
  })

  it('raised it presses the switch it touches and the gate opens; the gate shuts when the ghost goes', () => {
    const sim = simOf()
    const beetle = beetleOf(sim)
    takeGhostAndLeaveEcho(sim)
    expect(sim.echoesLeft).toBe(0)
    // The beetle shakes, raises its spikes, walks on, and touches the switch at the cage's right wall.
    let opened = -1
    for (let i = 0; i < 200 && opened < 0; i++) {
      stepSim(sim, STILL)
      if (sim.switches.doors[0]!.open) opened = i
    }
    expect(opened, 'the raised beetle pressed the switch').toBeGreaterThanOrEqual(0)
    expect(beetle.royalState).toBe('spiked')
    // Walk back to the dark lamp: the Echo ends, the ghost is carried again, the beetle folds and the gate shuts.
    let guard = 0
    while (sim.lampGhost !== 'carried' && guard++ < 200) stepSim(sim, { ...STILL, left: sim.player.x > LAMP_COL * 16 })
    expect(sim.lampGhost).toBe('carried')
    expect(sim.field.echoes).toHaveLength(0)
    expect(beetle.royalState).toBe('walk')
    expect(sim.switches.doors[0]!.open).toBe(false)
  })

  it('while raised it presses only while it is at the switch: the gate closes again as it walks off', () => {
    const sim = simOf()
    const beetle = beetleOf(sim)
    takeGhostAndLeaveEcho(sim)
    let opened = -1
    let closedAgain = -1
    for (let i = 0; i < 240 && closedAgain < 0; i++) {
      stepSim(sim, STILL)
      if (opened < 0 && sim.switches.doors[0]!.open) opened = i
      else if (opened >= 0 && !sim.switches.doors[0]!.open) closedAgain = i
    }
    expect(opened).toBeGreaterThanOrEqual(0)
    expect(closedAgain, 'the gate shut again as the beetle walked off the switch').toBeGreaterThan(opened)
    expect(beetle.royalState).toBe('spiked')
  })
})
