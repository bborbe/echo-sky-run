// The belt's pull (`spec/world-4-forces.md`): a belt also carries an Echo that hangs up to four tiles above it.
// One test for each point of the paragraph, all through the real fixed step.

import { describe, expect, it } from 'vitest'
import { ECHO_H, ECHO_W, type Echo } from '../echo/echo.ts'
import { LEVEL_CATALOGUE } from '../levels/catalogue.ts'
import { rowsFor } from '../levels/resolve.ts'
import { simRulesFor } from '../levels/sim-rules.ts'
import { TEST_ROOMS } from '../levels/test-rooms.ts'
import { TILE } from '../physics/constants.ts'
import { NO_INPUT } from '../physics/player.ts'
import { parseLevel } from '../physics/tilemap.ts'
import type { CargoSpec } from './cargo.ts'
import { CONVEYOR_ECHO_ACCEL_PX_F2, CONVEYOR_ECHO_SPEED_PX_F, CONVEYOR_PULL_PX, WIND_ECHO_DRIFT_PX_F, findForceZones } from './forces.ts'
import { createSim, stepSim, type SimInput, type SimRules, type SimState } from './sim.ts'

const IDLE: SimInput = { ...NO_INPUT, echoPressed: false }
const COLS = 40
/** The belt's row, and its top in px. */
const BELT_ROW = 9
const BELT_Y = BELT_ROW * TILE

/** A room with `belt` in its floor from column 10; `put` sets further cells above it. Pip waits on the left. */
function room(belt: string, put: Readonly<Record<string, string>> = {}, rules: SimRules = {}): SimState {
  const rows = Array.from({ length: BELT_ROW }, () => Array.from({ length: COLS }, () => '.'))
  rows[BELT_ROW - 1][1] = 'S'
  rows[BELT_ROW - 1][COLS - 2] = 'F'
  for (const [at, ch] of Object.entries(put)) {
    const [col, row] = at.split(',').map(Number)
    rows[row][col] = ch
  }
  const floor = ('#'.repeat(10) + belt).padEnd(COLS, '#')
  return createSim(parseLevel([...rows.map((row) => row.join('')), floor]), undefined, rules)
}

/** An Echo with its underside `gap` px above the belt. */
function hang(sim: SimState, x: number, gap: number, vx?: number): Echo {
  const y = BELT_Y - gap - ECHO_H
  const echo: Echo = { x, y, prevX: x, prevY: y, w: ECHO_W, h: ECHO_H, life: 240, maxLife: 240, ...(vx === undefined ? {} : { vx }) }
  sim.field.echoes.push(echo)
  return echo
}

/** How far it has moved after so many frames in which nobody touches a key. */
function drift(sim: SimState, echo: Echo, frames = 20): number {
  const { x } = echo
  for (let f = 0; f < frames; f++) stepSim(sim, IDLE)
  return echo.x - x
}

const LONG = '>'.repeat(20)
const PULLED = 20 * CONVEYOR_ECHO_SPEED_PX_F

describe("the belt's pull", () => {
  it('carries an Echo that hangs up to four tiles above it, at the speed of one that lies on it', () => {
    for (const gap of [0, 1, 16, 40, 63.5, CONVEYOR_PULL_PX]) {
      const sim = room(LONG)
      const echo = hang(sim, 12 * TILE, gap)
      expect(drift(sim, echo), `${gap} px up`).toBe(PULLED)
      expect(echo.y, 'never up or down').toBe(BELT_Y - gap - ECHO_H)
    }
    for (const gap of [CONVEYOR_PULL_PX + 0.5, 80, 120]) {
      const sim = room(LONG)
      expect(drift(sim, hang(sim, 12 * TILE, gap)), `${gap} px up`).toBe(0)
    }
    const left = room('<'.repeat(20))
    expect(drift(left, hang(left, 20 * TILE, 40))).toBe(-PULLED)
  })

  it('gives a momentum Echo above it the same gain as one on it', () => {
    for (const gap of [0, 40]) {
      const sim = room(LONG, {}, { momentumEcho: true })
      const echo = hang(sim, 12 * TILE, gap, 0.5)
      stepSim(sim, IDLE)
      expect(echo.vx).toBe(0.5 + CONVEYOR_ECHO_ACCEL_PX_F2)
    }
  })

  describe('free line only', () => {
    /** The two columns an Echo at column 12 hangs over. */
    const both = (ch: string, row: number): Record<string, string> => ({ [`12,${row}`]: ch, [`13,${row}`]: ch })

    it.each([['a solid tile', '#'], ['a platform', '=']] as const)('%s in between stops it, and one free part is enough', (_, ch) => {
      const shut = room(LONG, both(ch, 7))
      expect(drift(shut, hang(shut, 12 * TILE, 40))).toBe(0)
      const half = room(LONG, { '12,7': ch })
      expect(drift(half, hang(half, 12 * TILE, 40), 10)).toBe(10)
      const above = room(LONG, both(ch, 4))
      expect(drift(above, hang(above, 12 * TILE, 40)), 'above the Echo it is not in between').toBe(PULLED)
    })

    it('a platform whose top the Echo has not reached is not in between', () => {
      // Its underside is 40 px up, inside the platform's own cell (32 to 48 px).
      const sim = room(LONG, both('=', 6))
      expect(drift(sim, hang(sim, 12 * TILE, 40))).toBe(PULLED)
    })

    it('cargo in between stops it, solid or not', () => {
      for (const solid of [false, true]) {
        const cargo: readonly CargoSpec[] = [
          { look: 'container', solid, col: 11, row: 7.25, cols: 4, rows: 1, path: { axis: 'y', tiles: 0, speed: 1, holdF: 60 } },
        ]
        const sim = room(LONG, {}, { cargo })
        expect(drift(sim, hang(sim, 12 * TILE, 48))).toBe(0)
        const beside = room(LONG, {}, { cargo: [{ ...cargo[0], col: 20 } as CargoSpec] })
        expect(drift(beside, hang(beside, 12 * TILE, 48))).toBe(PULLED)
      }
    })

    it('a shut door in between stops it, an open one does not', () => {
      // Timed doors, three tiles tall, side by side under the whole Echo: open for 60 frames, shut for 180.
      const sim = room(LONG, both('T', 8))
      const echo = hang(sim, 12 * TILE, 56)
      const moved: number[] = []
      for (let f = 0; f < 200; f++) moved.push(drift(sim, echo, 1))
      expect(moved.slice(0, 15), 'open').toEqual(Array.from({ length: 15 }, () => 1))
      const shut = room(LONG, both('T', 8))
      for (let f = 0; f < 80; f++) stepSim(shut, IDLE)
      expect(drift(shut, hang(shut, 12 * TILE, 56))).toBe(0)
    })

    it('a shut door stops it while Pip stands in it, too', () => {
      const sim = room(LONG, both('T', 8))
      const p = sim.player
      p.x = 12 * TILE + 10
      p.y = BELT_Y - p.h
      const echo = hang(sim, 12 * TILE, 56)
      for (let f = 0; f < 80; f++) {
        // Walking against the belt, he is in the doorway as the doors shut.
        p.x = 12 * TILE + 10
        echo.x = 12 * TILE
        stepSim(sim, IDLE)
      }
      p.x = 12 * TILE + 10
      echo.x = 12 * TILE
      stepSim(sim, IDLE)
      expect(sim.solidBoxes, 'both doors have stepped aside for him').toHaveLength(0)
      expect([echo.x, echo.pullY]).toEqual([12 * TILE, undefined])
    })

    it('a piston on the belt stops it as well', () => {
      const sim = room(LONG, { '12,8': 'p' })
      expect(drift(sim, hang(sim, 12 * TILE, 56), 5)).toBe(0)
    })

    it('a windmill’s tread and a moving wall stop it, another Echo does not', () => {
      // Two tiles cut off all of the Echo but its last eleven pixels, and what moves below cuts those now and then.
      const most = { '11,7': '#', '12,7': '#' }
      for (const [name, put] of [['mill', { '13,4': 'm' }], ['wall', { '12,8': 'j', '13,8': 'j', '14,8': 'j', '15,8': 'j' }]] as const) {
        const sim = room(LONG, { ...most, ...put })
        const x = 13 * TILE + 11 - ECHO_W
        const echo = hang(sim, x, 40)
        echo.life = 400
        let stopped = 0
        for (let f = 0; f < 300; f++) {
          echo.x = x
          stepSim(sim, IDLE)
          if (echo.pullY === undefined) stopped += 1
        }
        expect(stopped, name).toBeGreaterThan(0)
        expect(stopped, name).toBeLessThan(300)
      }
      const sim = room(LONG)
      const upper = hang(sim, 12 * TILE, 56)
      hang(sim, 12 * TILE, 20)
      expect(drift(sim, upper)).toBe(PULLED)
    })

    it('an upper belt pulls, and the one below it is behind it', () => {
      const sim = room('<'.repeat(20), Object.fromEntries([11, 12, 13, 14, 15].map((col) => [`${col},7`, '>'])))
      expect(drift(sim, hang(sim, 12 * TILE, 40), 10)).toBe(10)
    })
  })

  it("stops at the belt's end once no part of it is over the belt, and stays there", () => {
    const sim = room('>>>>')
    const echo = hang(sim, 11 * TILE, 40)
    expect(drift(sim, echo, 60)).toBe(3 * TILE)
    expect(echo.x).toBe(14 * TILE)
    expect(drift(sim, echo, 60)).toBe(0)
  })

  it('two belts in opposite directions below one Echo cancel out', () => {
    for (const gap of [0, 40]) {
      const sim = room('>>>><<<<')
      const echo = hang(sim, 11 * TILE, gap)
      // It is pulled until its right end is over the other belt, and lies still there.
      expect(drift(sim, echo, 60)).toBeLessThanOrEqual(TILE + 1)
      expect(echo.x + ECHO_W).toBeGreaterThan(14 * TILE)
      expect(drift(sim, echo, 60)).toBe(0)
    }
  })

  it('adds up with the wind', () => {
    for (const [wind, sign] of [['A', 1], ['B', -1]] as const) {
      const row: Record<string, string> = {}
      for (let col = 10; col < 24; col++) row[`${col},6`] = wind
      const sim = room(LONG, row)
      expect(drift(sim, hang(sim, 14 * TILE, 36))).toBe(20 * (CONVEYOR_ECHO_SPEED_PX_F + sign * WIND_ECHO_DRIFT_PX_F))
    }
  })

  it('is an Echo rule: Pip in the air above a belt is not carried, and on a pulled Echo he moves with it', () => {
    const jumper = room(LONG)
    const { player } = jumper
    player.x = 15 * TILE
    player.y = BELT_Y - player.h - 60
    const { x } = player
    for (let f = 0; f < 10; f++) stepSim(jumper, IDLE)
    expect(player.grounded).toBe(false)
    expect(player.x).toBe(x)

    const rider = room(LONG)
    const echo = hang(rider, 12 * TILE, 40)
    const p = rider.player
    p.x = echo.x + 10
    p.y = echo.y - p.h
    p.grounded = true
    p.onPlatform = true
    for (let f = 0; f < 30; f++) {
      const before = [p.x, echo.x]
      stepSim(rider, IDLE)
      expect([p.x - before[0], echo.x - before[1], p.y + p.h - echo.y, p.onPlatform]).toEqual([1, 1, 0, true])
    }
  })

  it.each([['a static Echo', undefined], ['a momentum Echo', 0.5]] as const)('carries Pip once a frame where a belt lies level with %s', (_, vx) => {
    // An upper belt on columns 10 to 12 and a board beside it; the Echo's top is level with both, and the long
    // belt two rows below pulls it. Pip stands with one foot on the upper belt and one on the Echo.
    const upper = { '10,7': '>', '11,7': '>', '12,7': '>', '13,7': '=', '14,7': '=', '15,7': '=' }
    const sim = room(LONG, upper, vx === undefined ? {} : { momentumEcho: true })
    const echo = hang(sim, 13 * TILE, 28, vx)
    const p = sim.player
    p.x = echo.x - 8
    p.y = echo.y - p.h
    p.grounded = true
    let both = 0
    for (let f = 0; f < 6 && p.x < 13 * TILE; f++) {
      const before = [p.x, echo.x]
      stepSim(sim, IDLE)
      expect(p.x - before[0], `frame ${f}`).toBe(echo.x - before[1])
      both += 1
    }
    expect(both).toBeGreaterThan(vx === undefined ? 4 : 2)
  })

  it('tells the picture where the band runs, in one free piece and only while it pulls', () => {
    const sim = room('>>>>')
    const echo = hang(sim, 11 * TILE, 40)
    stepSim(sim, IDLE)
    expect([echo.pullY, echo.pullFrom, echo.pullTo]).toEqual([BELT_Y, 11 * TILE, 13 * TILE])
    for (let f = 0; f < 60; f++) stepSim(sim, IDLE)
    expect(echo.pullY).toBeUndefined()
    // A post under the middle of the Echo: the band keeps to one side of it.
    const post = room(LONG, { '13,7': '#' })
    const over = hang(post, 12.5 * TILE, 40)
    for (let f = 0; f < 40; f++) {
      stepSim(post, IDLE)
      if (over.pullY === undefined || over.pullFrom === undefined || over.pullTo === undefined) throw new Error('it is pulled all the way')
      expect(over.pullTo).toBeGreaterThan(over.pullFrom)
      expect(over.pullTo <= 13 * TILE || over.pullFrom >= 14 * TILE, `frame ${f}: ${over.pullFrom} to ${over.pullTo}`).toBe(true)
    }
    const lying = room(LONG)
    const low = hang(lying, 12 * TILE, 0)
    stepSim(lying, IDLE)
    expect(low.pullY, 'one that lies on the belt needs no band').toBeUndefined()
  })
})

describe('levels without a belt', () => {
  const levels = [...LEVEL_CATALOGUE.map(({ id }) => ({ id, rows: rowsFor(id) ?? [] })), ...TEST_ROOMS].filter(({ rows }) => !/[<>]/.test(rows.join('')))

  it('are nearly all of them, and none has a belt in its forces', () => {
    expect(levels.length).toBeGreaterThan(40)
    for (const { rows } of levels) expect(findForceZones(parseLevel(rows)).some((zone) => zone.kind === 'conveyor')).toBe(false)
  })

  // The golden replays hold the shipped levels to the frame. Here every Echo of a played stretch moves by its own
  // speed, wind, water and cargo alone: no pull ever reaches one.
  it('never see a pull', () => {
    for (const { id } of levels) {
      const rows = rowsFor(id) ?? levels.find((level) => level.id === id)!.rows
      const sim = createSim(parseLevel(rows), undefined, simRulesFor(id))
      for (let f = 0; f < 240; f++) {
        stepSim(sim, { ...IDLE, right: f % 90 < 60, jump: f % 45 < 20, jumpPressed: f % 45 === 0, echoPressed: f % 45 === 15 })
        for (const echo of sim.field.echoes) expect(echo.pullY, id).toBeUndefined()
      }
    }
  })
})
