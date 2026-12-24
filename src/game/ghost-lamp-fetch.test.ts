// The ghost lamp's faster fetch, driven through the real `stepSim`: touching the dark lamp while the
// ghost is out ends the Echo at once and Pip carries the ghost again — but only after he has been
// clear of the lamp once since he left it. Left alone, the ghost still goes home when the Echo fades.
// The beetle folds and the gate shuts in the same frame.

import { describe, expect, it } from 'vitest'
import { TILE } from '../physics/constants.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { NO_ASSISTS } from './assists.ts'
import { createSim, respawnPlayer, stepSim, type SimInput, type SimState } from './sim.ts'
import { ROYAL_BEETLE_FOLD_F } from './enemies.ts'
import type { EchoRoomRule } from './echo-rooms.ts'

const STILL: SimInput = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false }
const key = (dir: -1 | 0 | 1, jump = false, pressed = false, echo = false): SimInput => ({
  left: dir < 0,
  right: dir > 0,
  jump,
  jumpPressed: pressed,
  sprint: false,
  echoPressed: echo,
})

const W = 24
const FLOOR = 8
const LAMP_COL = 8

/** A flat room: floor row 8, spawn col 2, goal col 22, the lamp at col 8, optional switch/door/beetle. */
function flatMap(o: { readonly switchCol?: number; readonly doorCol?: number; readonly beetleCol?: number } = {}): string[] {
  const g = Array.from({ length: 12 }, () => Array.from({ length: W }, () => '.'))
  for (let r = 0; r < 12; r++) {
    g[r][0] = '#'
    g[r][W - 1] = '#'
  }
  for (let c = 1; c < W - 1; c++) for (let r = FLOOR; r < 12; r++) g[r][c] = '#'
  g[FLOOR - 1][2] = 'S'
  g[FLOOR - 1][W - 2] = 'F'
  if (o.switchCol !== undefined) g[FLOOR - 4][o.switchCol] = 's'
  if (o.doorCol !== undefined) {
    g[FLOOR - 1][o.doorCol] = 'D'
    for (let r = 0; r <= FLOOR - 4; r++) g[r][o.doorCol] = '#'
  }
  if (o.beetleCol !== undefined) g[FLOOR - 1][o.beetleCol] = 'y'
  return g.map((r) => r.join(''))
}

function rulesWithLamp(): { echoRooms: EchoRoomRule[] } {
  return {
    echoRooms: [
      {
        echoes: 1,
        picture: 'stands',
        sign: { col: 1, row: 1 },
        won: [{ col: 0, row: 0, cols: W, rows: 12 }],
        lamp: { col: LAMP_COL, row: FLOOR },
      },
    ],
  }
}

function simOf(rows: readonly string[], rules = rulesWithLamp()): SimState {
  return createSim(parseLevel(rows), NO_ASSISTS, rules)
}

/** Walk on the floor toward `x` until Pip's box touches the lamp, then expect the ghost in hand. */
function touchLampAt(sim: SimState, col: number): void {
  let guard = 0
  while (sim.lampGhost !== 'carried' && guard++ < 400) {
    stepSim(sim, key(sim.player.x + 6 < col * TILE ? 1 : -1))
  }
  expect(sim.lampGhost, 'touched the lamp').toBe('carried')
}

/** Jump and leave the carried ghost as an Echo; returns after landing or 80 frames. */
function leaveEcho(sim: SimState, at = 6, drift: -1 | 0 | 1 = 0): void {
  stepSim(sim, key(drift, true, true))
  for (let i = 1; i < at; i++) stepSim(sim, key(drift, true))
  stepSim(sim, key(drift, true, false, true))
  for (let i = 0; i < 80 && !sim.player.grounded; i++) stepSim(sim, STILL)
}

function walkTo(sim: SimState, col: number): void {
  let guard = 0
  while (Math.abs(sim.player.x - col * TILE) > 8 && guard++ < 400) {
    stepSim(sim, key(sim.player.x < col * TILE ? 1 : -1))
  }
}

describe('the ghost lamp faster fetch', () => {
  it('home -> carried -> out; touching the dark lamp after being clear ends the Echo and carries the ghost again', () => {
    const sim = simOf(flatMap())
    expect(sim.lampGhost).toBe('home')
    expect(sim.echoesLeft).toBe(0)
    touchLampAt(sim, LAMP_COL)
    expect(sim.lampGhost).toBe('carried')
    expect(sim.echoesLeft).toBe(1)
    // Step clear of the lamp and leave the Echo on the floor: the ghost is out.
    walkTo(sim, LAMP_COL + 2)
    leaveEcho(sim)
    expect(sim.lampGhost).toBe('out')
    expect(sim.echoesLeft).toBe(0)
    expect(sim.field.echoes).toHaveLength(1)
    // He was clear of the lamp: walking back into it ends the Echo at once and he carries the ghost.
    walkTo(sim, LAMP_COL)
    expect(sim.lampGhost).toBe('carried')
    expect(sim.echoesLeft).toBe(1)
    expect(sim.field.echoes).toHaveLength(0)
    // Leaving it again and letting it fade on its own still sends the ghost home after its time.
    walkTo(sim, LAMP_COL + 2)
    leaveEcho(sim)
    expect(sim.lampGhost).toBe('out')
    walkTo(sim, LAMP_COL + 6)
    let guard = 0
    while (sim.field.echoes.length > 0 && guard++ < 400) stepSim(sim, STILL)
    expect(sim.lampGhost).toBe('home')
    expect(sim.echoesLeft).toBe(0)
  })

  it('does not take back an Echo left beside the lamp: he must be clear of the lamp once first', () => {
    const sim = simOf(flatMap())
    touchLampAt(sim, LAMP_COL)
    // Jump straight up on the lamp's column and leave the Echo there: Pip is still touching the lamp.
    leaveEcho(sim, 6, 0)
    expect(sim.lampGhost).toBe('out')
    expect(sim.field.echoes).toHaveLength(1)
    // Standing in the lamp for many frames takes nothing back.
    for (let i = 0; i < 30; i++) stepSim(sim, STILL)
    expect(sim.lampGhost).toBe('out')
    expect(sim.field.echoes).toHaveLength(1)
    // Step clear once, then back: now the dark lamp fetches it.
    walkTo(sim, LAMP_COL + 3)
    expect(sim.lampGhost).toBe('out')
    walkTo(sim, LAMP_COL)
    expect(sim.lampGhost).toBe('carried')
    expect(sim.echoesLeft).toBe(1)
    expect(sim.field.echoes).toHaveLength(0)
  })

  it('a second press while out still gives nothing, and death resets the lamp', () => {
    const sim = simOf(flatMap())
    touchLampAt(sim, LAMP_COL)
    walkTo(sim, LAMP_COL + 2)
    leaveEcho(sim)
    stepSim(sim, key(0, false, false, true))
    expect(sim.field.echoes).toHaveLength(1)
    expect(sim.lampGhost).toBe('out')
    respawnPlayer(sim)
    expect(sim.lampGhost).toBe('home')
    expect(sim.echoesLeft).toBe(0)
  })

  it('a raised Royal Beetle folds when the dark lamp takes the ghost back: the spikes retract visibly over ROYAL_BEETLE_FOLD_F frames, then it walks', () => {
    const rows = flatMap({ beetleCol: 20 })
    const sim = simOf(rows)
    touchLampAt(sim, LAMP_COL)
    walkTo(sim, LAMP_COL + 2)
    leaveEcho(sim)
    const beetle = sim.enemies.enemies.find((e) => e.kind === 'royal-beetle')!
    for (let i = 0; i < 40; i++) stepSim(sim, STILL)
    expect(beetle.royalState).toBe('spiked')
    walkTo(sim, LAMP_COL)
    expect(sim.lampGhost).toBe('carried')
    expect(beetle.royalState, 'the fold starts in the same frame').toBe('fold')
    expect(beetle.h, 'the spikes are gone at once (soft and 16 px tall)').toBe(16)
    for (let i = 0; i < 3; i++) stepSim(sim, STILL)
    expect(beetle.royalState, 'still folding').toBe('fold')
    for (let i = 0; i < ROYAL_BEETLE_FOLD_F + 1; i++) stepSim(sim, STILL)
    expect(beetle.royalState, 'folded: an ordinary walker again').toBe('walk')
  })

  it('in a room with two lamps the take-back is per lamp: each dark lamp ends only the Echo it gave', () => {
    const rows = flatMap()
    const rules: { echoRooms: EchoRoomRule[] } = {
      echoRooms: [
        {
          echoes: 2,
          picture: 'stands',
          sign: { col: 1, row: 1 },
          won: [{ col: 0, row: 0, cols: W, rows: 12 }],
          lamps: [
            { col: LAMP_COL, row: FLOOR },
            { col: LAMP_COL + 10, row: FLOOR },
          ],
        },
      ],
    }
    const LAMP_B = LAMP_COL + 10
    const sim = simOf(rows, rules)
    // Lamp 0: take its ghost and leave it as an Echo clear of the lamp.
    touchLampAt(sim, LAMP_COL)
    expect(sim.lampGhosts).toEqual(['carried', 'home'])
    walkTo(sim, LAMP_COL + 2)
    leaveEcho(sim)
    expect(sim.lampGhosts).toEqual(['out', 'home'])
    expect(sim.field.echoes).toHaveLength(1)
    const firstEcho = sim.field.echoes[0]
    // Lamp 1: its own ghost, left as a second Echo two tiles short of it.
    let guard = 0
    while (sim.lampGhosts[1] !== 'carried' && guard++ < 400) {
      stepSim(sim, key(sim.player.x + 6 < LAMP_B * TILE ? 1 : -1))
    }
    expect(sim.lampGhosts[1], 'touched the second lamp').toBe('carried')
    expect(sim.lampGhosts).toEqual(['out', 'carried'])
    expect(sim.echoesLeft).toBe(1)
    walkTo(sim, LAMP_B - 2)
    leaveEcho(sim)
    expect(sim.lampGhosts).toEqual(['out', 'out'])
    expect(sim.field.echoes).toHaveLength(2)
    const secondEcho = sim.field.echoes[1]
    // Back at lamp 0's dark glass (the way does not cross lamp 1): only its own Echo ends, lamp 1
    // stays out with its Echo alive.
    walkTo(sim, LAMP_COL)
    expect(sim.lampGhosts).toEqual(['carried', 'out'])
    expect(sim.echoesLeft).toBe(1)
    expect(sim.field.echoes).toHaveLength(1)
    expect(sim.field.echoes[0]).toBe(secondEcho)
    expect(sim.field.echoes.includes(firstEcho)).toBe(false)
    // Lamp 1's dark glass takes its ghost back the same way, and then both are carried.
    walkTo(sim, LAMP_B)
    expect(sim.lampGhosts).toEqual(['carried', 'carried'])
    expect(sim.echoesLeft).toBe(2)
    expect(sim.field.echoes).toHaveLength(0)
    // The first lamp's flag follows the list, as `lampGhost` does.
    expect(sim.lampGhost).toBe('carried')
    expect(sim.lampClear).toBe(true)
  })

  it('a gate held by the Echo shuts in the same frame the dark lamp takes the ghost back', () => {
    const rows = flatMap({ switchCol: 12, doorCol: 15 })
    const sim = simOf(rows)
    touchLampAt(sim, LAMP_COL)
    // Walk under the switch, jump with the run key and leave the Echo on the switch.
    walkTo(sim, 12)
    stepSim(sim, { ...key(0, true, true), sprint: true })
    let placed = false
    for (let i = 1; i < 60 && !placed; i++) {
      const echo = i >= 10 && i <= 20
      stepSim(sim, { ...key(0, true, false, echo), sprint: true })
      if (sim.field.echoes.length > 0) placed = true
    }
    expect(placed, 'the Echo was placed on the switch').toBe(true)
    expect(sim.lampGhost).toBe('out')
    for (let i = 0; i < 40 && !sim.player.grounded; i++) stepSim(sim, STILL)
    expect(sim.switches.doors[0]!.open).toBe(true)
    // Walk back to the dark lamp: the Echo ends and the gate shuts at once.
    walkTo(sim, LAMP_COL)
    expect(sim.lampGhost).toBe('carried')
    expect(sim.switches.doors[0]!.open).toBe(false)
  })
})
