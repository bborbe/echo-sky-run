/**
 * Level 1-2's idea density, measured off its own segment and ground tables — the two tests
 * [[Platformer Level Rating Guide]] criterion 13 adds, and the pair the previous rebuild was missing.
 *
 * The previous criterion ("longest flat run ≤ 45 columns") was satisfiable by a uniform staircase:
 * every stretch was 24 columns, so nothing was flat and the level was still one repeated step. These
 * two read the *purpose* of each stretch instead — how many distinct ideas the level contains, and
 * whether its floor repeats one height change.
 */

import { describe, expect, it } from 'vitest'
import { LEVEL_1_2_COLS, LEVEL_1_2_GROUND, LEVEL_1_2_ROWS, LEVEL_1_2_SECTION_BOUNDS, LEVEL_1_2_SEGMENTS } from './level1-2.level.ts'
import { heightDeltas, ideaReport, longestRepeat } from '../toolkit/variety.ts'
import { createSim } from '../game/sim.ts'
import { stepEnemies, touchShell } from '../game/enemies.ts'
import { PLAYER_H, PLAYER_W, TILE } from '../physics/constants.ts'
import { findTiles, GEAR_GOOMBA, parseLevel, STEAM_TURTLE } from '../physics/tilemap.ts'

const IDEAS = ideaReport(LEVEL_1_2_SEGMENTS, 100, 'echo-door')
const DELTAS = heightDeltas(LEVEL_1_2_GROUND)

describe('level 1-2 carries several distinct ideas', () => {
  it('declares at least four distinct segment labels', () => {
    expect(IDEAS.distinct.length, JSON.stringify(IDEAS.counts)).toBeGreaterThanOrEqual(4)
  })

  it('uses no idea more than twice', () => {
    const overused = Object.entries(IDEAS.counts).filter(([, count]) => count > 2)
    expect(overused, JSON.stringify(IDEAS.counts)).toEqual([])
  })

  it('puts at least two ideas besides the door challenge in the first third', () => {
    // "Only the opening is real" is the failure this measures: the first 100 columns must teach more
    // than the level's own opener.
    expect(IDEAS.earlyLabels.length, JSON.stringify(IDEAS.earlyLabels)).toBeGreaterThanOrEqual(2)
  })

  it('covers the level from end to end, in order, with no overlap', () => {
    const sorted = [...LEVEL_1_2_SEGMENTS].sort((a, b) => a.firstCol - b.firstCol)
    expect(sorted[0].firstCol).toBe(0)
    expect(sorted[sorted.length - 1].lastCol).toBe(LEVEL_1_2_COLS - 1)
    // A gap is legal only where a pit sits between two beats; two segments sharing a column is not.
    for (let i = 1; i < sorted.length; i++) expect(sorted[i].firstCol).toBeGreaterThan(sorted[i - 1].lastCol)
  })

  it('has no run of three identical consecutive row-deltas', () => {
    // "Only stairs" is a run of identical height changes. Three in a row is the bar; the previous
    // level had eight `-1`s.
    expect(longestRepeat(DELTAS), JSON.stringify(DELTAS)).toBeLessThanOrEqual(2)
  })

  it('has a height-delta sequence that is not empty, so the check can actually fire', () => {
    expect(DELTAS.length).toBeGreaterThanOrEqual(6)
  })

  it('splits the run at every beat after the opening, so the section sheet has sections', () => {
    // Without these the results screen reports no per-beat durations for 1-2, and the section sheet
    // the level ships on has nothing to attach to its rows. One boundary per beat, at the beat's own
    // first column, strictly ascending and inside the level.
    expect(LEVEL_1_2_SECTION_BOUNDS.length).toBe(LEVEL_1_2_SEGMENTS.length - 1)
    const beatStarts = LEVEL_1_2_SEGMENTS.slice(1).map((segment) => segment.firstCol)
    expect(LEVEL_1_2_SECTION_BOUNDS).toEqual(beatStarts.map((col) => col * 16))
    for (let i = 1; i < LEVEL_1_2_SECTION_BOUNDS.length; i++) {
      expect(LEVEL_1_2_SECTION_BOUNDS[i]).toBeGreaterThan(LEVEL_1_2_SECTION_BOUNDS[i - 1])
    }
    expect(LEVEL_1_2_SECTION_BOUNDS[LEVEL_1_2_SECTION_BOUNDS.length - 1]).toBeLessThan(LEVEL_1_2_COLS * 16)
  })
})

/**
 * The Steam-Turtle's teaching beat lives in 1-2's shell lane — the turtle at col 46 inside the
 * `shell-lane` segment (cols 37–68), ahead of three walkers. 1-1 no longer debuts the turtle
 * ([[Move the Echo Sky Run Steam-Turtle Debut From 1-1 to 1-2]]), so this file is the level-side
 * confirmation that the debut sits where the Mechanic Progression Plan puts it, with no 1-2 edit.
 *
 * The beat itself is the engine's own: a stomp turns the turtle into a resting shell and a kicked
 * shell is a projectile that kills the walkers it runs into. `src/game/enemies.test.ts` proves each
 * mechanic on a synthetic floor ("turns a Steam-Turtle into a resting shell without moving it",
 * "a kicked shell slides at 3 px/f", "a sliding shell kills a walker it runs into"); the test below
 * proves the same beat on 1-2's real enemy layout, at col 46, so the geometry and the mechanic cannot
 * drift apart.
 */
describe("level 1-2's shell lane debuts the Steam-Turtle", () => {
  const MAP = parseLevel(LEVEL_1_2_ROWS)
  const lane = LEVEL_1_2_SEGMENTS.find((segment) => segment.label === 'shell-lane')

  it('places one Steam-Turtle at col 46 inside the shell-lane segment, ahead of walkers', () => {
    if (!lane) throw new Error('level 1-2 has no shell-lane segment')
    expect(lane).toEqual({ firstCol: 37, lastCol: 68, label: 'shell-lane' })

    const turtles = findTiles(MAP, STEAM_TURTLE).filter((cell) => Math.floor(cell.x / TILE) === 46)
    expect(turtles).toHaveLength(1)
    expect(46).toBeGreaterThanOrEqual(lane.firstCol)
    expect(46).toBeLessThanOrEqual(lane.lastCol)

    // A kicked shell needs walkers to reach: the lane's three, all to the turtle's right.
    const walkers = findTiles(MAP, GEAR_GOOMBA).filter((cell) => {
      const col = Math.floor(cell.x / TILE)
      return col > 46 && col >= lane.firstCol && col <= lane.lastCol
    })
    expect(walkers).toHaveLength(3)
  })

  it('stomps the col-46 turtle into a shell, and a kicked shell reaches the lane walkers', () => {
    const sim = createSim(MAP)
    const enemies = sim.enemies
    const turtle = enemies.enemies.find((e) => e.kind === 'steam-turtle' && Math.floor(e.x / TILE) === 46)
    if (!turtle) throw new Error('no Steam-Turtle spawned at col 46')
    const walkers = enemies.enemies.filter((e) => {
      const col = Math.floor(e.x / TILE)
      return e.kind === 'gear-goomba' && col > 46 && col <= 68
    })
    expect(walkers.length).toBe(3)

    // A stomp: a player box descending onto the turtle's top turns it into a resting shell.
    const above = { x: turtle.x, y: turtle.y - PLAYER_H, w: PLAYER_W, h: PLAYER_H }
    stepEnemies(enemies, above, 1, MAP)
    expect(turtle.mode).toBe('shell')

    // Kick it right (run key not held): the shell becomes a projectile.
    const atShell = { x: turtle.x, y: turtle.y, w: PLAYER_W, h: PLAYER_H }
    expect(touchShell(enemies, atShell, 1, false)).toBe(true)
    expect(turtle.mode).toBe('sliding')
    expect(turtle.vx).toBeGreaterThan(0)

    // Step the real enemy field until the shell reaches a walker; at least one must die.
    const far = { x: -1000, y: -1000, w: PLAYER_W, h: PLAYER_H }
    let killed = 0
    for (let frame = 0; frame < 400 && killed === 0; frame++) {
      stepEnemies(enemies, far, 0, MAP)
      killed = walkers.filter((walker) => walker.dead).length
    }
    expect(killed).toBeGreaterThan(0)
  })
})
