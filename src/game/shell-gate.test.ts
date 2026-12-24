// A shut gate stops a sliding shell and turns it round, exactly as a wall does; an open gate lets it
// through. Driven through the real `stepSim` with a Steam-Turtle's shell and an Echo holding the
// switch that opens the gate. The turtle is fresh (its wind-up has not filled when it is stomped), so
// this test does not depend on the wind-up being cleared in `toShell`.

import { describe, expect, it } from 'vitest'
import { PLAYER_W, TILE } from '../physics/constants.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { NO_ASSISTS } from './assists.ts'
import { WINDUP_F } from './enemies.ts'
import { createSim, stepSim, type SimInput, type SimState } from './sim.ts'
import { cloneSim } from '../toolkit/reachability.ts'
import type { EchoRoomRule } from './echo-rooms.ts'

const STILL: SimInput = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false }
const key = (dir: -1 | 0 | 1, jump = false, pressed = false, sprint = false, echo = false): SimInput => ({
  left: dir < 0,
  right: dir > 0,
  jump,
  jumpPressed: pressed,
  sprint,
  echoPressed: echo,
})

const W = 30
const ROWS = 14
const FLOOR = 12
const TURTLE_COL = 8
const SWITCH_COL = 14
const DOOR_COL = 17

/**
 * A room with a pillar on the left (cols 3..4, top row 2, spawn on it), the floor row 12, the turtle
 * at col 8, the switch at (14,8) and the gate at col 17 with a wall above. Pip drops off the pillar
 * onto the turtle from high enough that its wind-up has not filled when he lands.
 */
function map(): string[] {
  const g = Array.from({ length: ROWS }, () => Array.from({ length: W }, () => '.'))
  for (let r = 0; r < ROWS; r++) {
    g[r][0] = '#'
    g[r][W - 1] = '#'
  }
  for (let c = 1; c < W - 1; c++) for (let r = FLOOR; r < ROWS; r++) g[r][c] = '#'
  for (let r = 2; r < FLOOR; r++) {
    g[r][3] = '#'
    g[r][4] = '#'
  }
  g[1][3] = 'S'
  g[FLOOR - 1][W - 2] = 'F'
  g[FLOOR - 1][TURTLE_COL] = 't'
  g[FLOOR - 4][SWITCH_COL] = 's'
  g[FLOOR - 1][DOOR_COL] = 'D'
  for (let r = 0; r <= FLOOR - 4; r++) g[r][DOOR_COL] = '#'
  return g.map((r) => r.join(''))
}

const RULE: EchoRoomRule = {
  echoes: 1,
  picture: 'stands',
  sign: { col: 1, row: 1 },
  won: [{ col: 0, row: 0, cols: W, rows: ROWS }],
}

function simOf(): SimState {
  return createSim(parseLevel(map()), NO_ASSISTS, { echoRooms: [RULE] })
}

const shellOf = (sim: SimState) => sim.enemies.enemies.find((e) => e.kind === 'steam-turtle')!

/** Wait for the turtle to come under the pillar, walk off its edge and drop onto the turtle. */
function stompTurtle(sim: SimState): number {
  const turtle = shellOf(sim)
  for (let i = 0; i < 119; i++) stepSim(sim, STILL)
  let windupAtStomp = -1
  for (let i = 0; i < 120 && turtle.mode === 'walk'; i++) {
    windupAtStomp = turtle.windup
    stepSim(sim, key(sim.player.x < 79 ? 1 : 0))
    if (sim.player.grounded && sim.player.y > 100 && turtle.mode === 'walk') break
  }
  expect(turtle.mode, 'the turtle became a shell').toBe('shell')
  expect(windupAtStomp, 'fresh turtle: wind-up not filled at the stomp').toBeLessThan(WINDUP_F)
  // Bounce off and come down left of the shell, so it stays at rest.
  for (let i = 0; i < 60 && !sim.player.grounded; i++) stepSim(sim, key(-1))
  expect(turtle.mode, 'the shell is still at rest').toBe('shell')
  return windupAtStomp
}

/** Jump left over the resting shell and land on its left side, then walk right into it. */
function kickShellRight(sim: SimState): void {
  const shell = shellOf(sim)
  if (sim.player.x > shell.x) {
    // Walk back to a take-off spot one jump's reach right of the shell, then jump left over it.
    let guard = 0
    while (sim.player.x > shell.x + 80 && guard++ < 200) stepSim(sim, key(-1))
    stepSim(sim, key(-1, true, true))
    guard = 0
    while (sim.player.x > shell.x - 24 && guard++ < 90) stepSim(sim, key(-1, true))
    for (let i = 0; i < 60 && !sim.player.grounded; i++) stepSim(sim, STILL)
    expect(shell.mode, 'the shell is still at rest after the jump over it').toBe('shell')
  }
  let guard = 0
  while (shell.mode === 'shell' && guard++ < 200) stepSim(sim, key(1))
  expect(shell.mode, 'the shell was kicked').toBe('sliding')
  expect(shell.vx).toBeGreaterThan(0)
}

/** Jump under the switch with the run key and leave the Echo on it at the first frame that opens the gate. */
function echoOnSwitch(sim: SimState): void {
  // Jump over the resting shell if it lies between Pip and the switch.
  const shell = shellOf(sim)
  if (shell.mode === 'shell' && shell.x > sim.player.x && shell.x < SWITCH_COL * TILE) {
    stepSim(sim, key(1, true, true))
    let g = 0
    while (sim.player.x < shell.x + 40 && g++ < 90) stepSim(sim, key(1, true))
    for (let i = 0; i < 60 && !sim.player.grounded; i++) stepSim(sim, STILL)
  }
  // Walk to the switch column.
  let guard = 0
  while (Math.abs(sim.player.x - SWITCH_COL * TILE) > 6 && guard++ < 400) {
    stepSim(sim, key(sim.player.x < SWITCH_COL * TILE ? 1 : -1))
  }
  for (let at = 4; at <= 30; at++) {
    const probe = cloneSim(sim)
    stepSim(probe, key(0, true, true, true))
    for (let i = 1; i < 60; i++) {
      stepSim(probe, key(0, true, false, true, i === at))
      if (probe.field.echoes.length > 0) break
    }
    if (probe.field.echoes.length === 0) continue
    for (let i = 0; i < 60 && !probe.player.grounded; i++) stepSim(probe, STILL)
    if (!probe.switches.doors[0]!.open) continue
    // Replay the same jump on the real sim.
    stepSim(sim, key(0, true, true, true))
    for (let i = 1; i < 60; i++) {
      stepSim(sim, key(0, true, false, true, i === at))
      if (sim.field.echoes.length > 0) break
    }
    for (let i = 0; i < 60 && !sim.player.grounded; i++) stepSim(sim, STILL)
    expect(sim.switches.doors[0]!.open, 'the Echo on the switch opened the gate').toBe(true)
    return
  }
  expect.fail('no jump frame put the Echo on the switch')
}

describe('a shut gate stops a sliding shell and turns it round', () => {
  it('the shell bounces back from the shut gate and never crosses it', () => {
    const sim = simOf()
    stompTurtle(sim)
    kickShellRight(sim)
    const shell = shellOf(sim)
    const doorX = DOOR_COL * TILE
    let maxRight = shell.x + shell.w
    let turned = false
    for (let i = 0; i < 120; i++) {
      stepSim(sim, STILL)
      maxRight = Math.max(maxRight, shell.x + shell.w)
      if (shell.vx < 0) {
        turned = true
        break
      }
    }
    expect(turned, 'the shell turned round at the shut gate').toBe(true)
    expect(maxRight, 'the shell never got past the gate').toBeLessThanOrEqual(doorX + 0.01)
    expect(sim.switches.doors[0]!.open).toBe(false)
  })

  it('with the gate open the same shell slides through', () => {
    const sim = simOf()
    stompTurtle(sim)
    echoOnSwitch(sim)
    kickShellRight(sim)
    const shell = shellOf(sim)
    const doorX = DOOR_COL * TILE
    let crossed = false
    for (let i = 0; i < 120; i++) {
      stepSim(sim, STILL)
      if (shell.x >= doorX + TILE) {
        crossed = true
        break
      }
    }
    expect(crossed, 'the shell went through the open gate').toBe(true)
    expect(shell.vx).toBeGreaterThan(0)
  })

  it('a shell let go against the shut gate stays on its side, whichever way he faces and however late he lets go', () => {
    const doorX = DOOR_COL * TILE
    for (const facing of [-1, 1] as const) {
      for (let turnedF = 0; turnedF <= 8; turnedF++) {
        const sim = simOf()
        stompTurtle(sim)
        const shell = shellOf(sim)
        // Pick the shell up with the run key held and carry it against the shut gate.
        let guard = 0
        while (shell.mode !== 'carried' && guard++ < 300) stepSim(sim, key(sim.player.x < shell.x ? 1 : -1, false, false, true))
        expect(shell.mode, 'he carries the shell').toBe('carried')
        for (let i = 0; i < 200; i++) stepSim(sim, key(1, false, false, true))
        expect(sim.player.x + PLAYER_W, 'he stands against the gate').toBeCloseTo(doorX, 3)
        for (let i = 0; i < turnedF; i++) stepSim(sim, key(facing, false, false, true))
        stepSim(sim, key(facing))
        expect(shell.mode, 'he let it go').toBe('sliding')
        for (let i = 0; i < 60; i++) {
          expect(shell.x + shell.w, `facing ${facing}, ${turnedF} f after turning, frame ${i}`).toBeLessThanOrEqual(doorX + 0.01)
          stepSim(sim, STILL)
        }
        expect(sim.switches.doors[0]!.open).toBe(false)
      }
    }
  })
})

describe('a level without `echoRooms` keeps the shells it was built with', () => {
  it('there a shell still flies through a shut gate, as it always did', () => {
    const sim = createSim(parseLevel(map()), NO_ASSISTS)
    stompTurtle(sim)
    kickShellRight(sim)
    const shell = shellOf(sim)
    for (let i = 0; i < 60; i++) stepSim(sim, STILL)
    expect(sim.switches.doors[0]!.open).toBe(false)
    expect(shell.x).toBeGreaterThan(DOOR_COL * TILE + TILE)
  })
})
