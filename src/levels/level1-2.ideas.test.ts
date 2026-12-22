/**
 * Level 1-2's idea density ([[Platformer Level Rating Guide]] criterion 13), read off a clear of the level.
 *
 * The old level declared a table of segments, one after the other along its floor. The Millrace winds
 * through four storeys, so its columns say nothing about the order of its beats, and its rooms carry no
 * labels. Its beats are what the scripted route does in the air instead: every flight is sorted by what the
 * simulation shows happened in it.
 *
 * One old rule does not carry over: "no idea more than twice". The gear that holds a gate comes three times,
 * on purpose, and `level1-2.flatness.test.ts` checks that no two of the three ask the same thing.
 */

import { describe, expect, it } from 'vitest'
import { createSim, stepSim } from '../game/sim.ts'
import { switchPressed } from '../game/switches.ts'
import { PLAYER_W, TILE } from '../physics/constants.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { heightDeltas, longestRepeat } from '../toolkit/variety.ts'
import { LEVEL_1_2_ROWS } from './level1-2.level.ts'
import { level12RouteInputs } from './level1-2.route.ts'

/**
 * `gear`: he leaves an Echo in a gear. `echo-step`: he leaves one to stand on. `walkers`: he crosses a live
 * enemy. `climb` / `drop`: he lands two rows higher / three rows lower.
 */
type Idea = 'gear' | 'echo-step' | 'walkers' | 'climb' | 'drop'

interface Beat {
  readonly idea: Idea
  readonly frame: number
}

/** Play the route on `rows`: its beats in order, the rows of the floors he stood on, and how it ended. */
function playBeats(rows: readonly string[]): { beats: Beat[]; floors: number[]; frames: number; won: boolean } {
  const sim = createSim(parseLevel(rows))
  const beats: Beat[] = []
  const floors: number[] = []
  let from = 0
  let start = 0
  let echo: Idea | null = null
  let walkers = false
  let echoes = 0
  for (const input of level12RouteInputs(rows)) {
    const p = sim.player
    const stood = p.grounded
    const feet = (p.y + p.h) / TILE
    if (stood && !p.onPlatform && floors.at(-1) !== feet) floors.push(feet)
    stepSim(sim, input)
    if (stood && !p.grounded) {
      from = feet
      start = sim.frames
      echo = null
      walkers = false
    }
    if (sim.field.echoes.length > echoes) {
      const nobody = { x: -100, y: -100, w: PLAYER_W, h: p.h }
      echo = sim.switches.switches.some((sw) => switchPressed(sw, nobody, sim.field.echoes)) ? 'gear' : 'echo-step'
    }
    echoes = sim.field.echoes.length
    if (!p.grounded) walkers ||= sim.enemies.enemies.some((e) => !e.dead && e.x < p.x + PLAYER_W && e.x + e.w > p.x && e.y > p.y && e.y < p.y + 5 * TILE)
    if (stood || !p.grounded) continue
    const rise = from - (p.y + p.h) / TILE
    const idea = echo ?? (walkers ? 'walkers' : rise >= 2 ? 'climb' : rise <= -3 ? 'drop' : null)
    // The first landing is the spawn's own.
    if (idea !== null && start > 0) beats.push({ idea, frame: start })
  }
  return { beats, floors, frames: sim.frames, won: sim.goalReached }
}

const LEVEL = playBeats(LEVEL_1_2_ROWS)

describe('level 1-2 carries several distinct ideas', () => {
  it('uses at least four, all five it was built from', () => {
    expect(LEVEL.won).toBe(true)
    expect([...new Set(LEVEL.beats.map((beat) => beat.idea))].sort()).toEqual(['climb', 'drop', 'echo-step', 'gear', 'walkers'])
    expect(LEVEL.beats.filter((beat) => beat.idea === 'gear')).toHaveLength(3)
  })

  it('plays its beats in this order: the street, two gates, the pen, the wheel pit, the race', () => {
    // The set above is happy with one walker anywhere. This is not: it loses a beat with the street's goomba
    // gone and with the pen's three enemies gone. It does not see a single enemy of the pen, or the pen's
    // planks, which this route does not use; the enemies are pinned below.
    expect(LEVEL.beats.map((beat) => beat.idea)).toEqual([
      'walkers', 'drop', 'gear',
      'drop', 'drop', 'drop', 'drop', 'climb', 'climb', 'gear',
      'drop', 'walkers', 'drop', 'echo-step', 'climb', 'climb', 'climb', 'climb', 'gear',
      'drop',
    ])
    const enemies = LEVEL_1_2_ROWS.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === 'g' || ch === 't' ? [`${ch} ${c},${r}`] : [])))
    expect(enemies).toEqual(['g 28,12', 'g 31,27', 'g 32,27', 't 41,27'])
  })

  it('has at least two ideas besides the gear in its first third', () => {
    const early = new Set(LEVEL.beats.filter((beat) => beat.frame <= LEVEL.frames / 3 && beat.idea !== 'gear').map((beat) => beat.idea))
    expect([...early].length, JSON.stringify(LEVEL.beats)).toBeGreaterThanOrEqual(2)
  })

  it('puts two other ideas between any two gears', () => {
    const ideas = LEVEL.beats.map((beat) => beat.idea)
    const gears = ideas.flatMap((idea, i) => (idea === 'gear' ? [i] : []))
    for (let i = 1; i < gears.length; i++) {
      expect(new Set(ideas.slice(gears[i - 1]! + 1, gears[i])).size, `between gear ${i} and ${i + 1}`).toBeGreaterThanOrEqual(2)
    }
  })

  it('is no staircase: never the same step up or down three times in a row', () => {
    const deltas = heightDeltas(LEVEL.floors.map((row) => ({ firstCol: 0, lastCol: 0, row })))
    expect(deltas.length).toBeGreaterThanOrEqual(6)
    expect(longestRepeat(deltas), JSON.stringify(deltas)).toBeLessThanOrEqual(2)
  })

  it('loses one walkers beat with the street or the pen emptied (control)', () => {
    for (const [name, gone] of [['street', (r: number) => r <= 20], ['pen', (r: number) => r > 20]] as const) {
      const { beats, won } = playBeats(LEVEL_1_2_ROWS.map((row, r) => (gone(r) ? row.replace(/[gt]/g, '.') : row)))
      expect(won, name).toBe(true)
      expect(beats.filter((beat) => beat.idea === 'walkers'), name).toHaveLength(1)
    }
  })

  it('loses the walkers beat with the walkers gone (control)', () => {
    const { beats, won } = playBeats(LEVEL_1_2_ROWS.map((row) => row.replace(/[gt]/g, '.')))
    expect(won).toBe(true)
    expect(beats.some((beat) => beat.idea === 'walkers')).toBe(false)
  })
})
