// B-1's two lanes the Royal Chaser closes: step 2 (the lane over the sunken chain) and the first
// half of step 5 (the lane before the far lamp). The no-Echo sweep strips enemies, so it cannot prove
// these two: without the Chaser Pip can drop into the lane, walk the sunken chain and climb out, with
// no Echo at all. This is the proof on the populated map, as 5-1 and 5-4 have it: a bounded no-Echo
// search (no Echo key ever pressed) over start states before each lane reaches the far side only when
// the Chaser is gone. With the Chaser alive it finds no way across; with the Chaser removed the same
// search finds one — the control that the search can find the crossing at all.

import { describe, expect, it } from 'vitest'
import { PLAYER_W, TILE } from '../../physics/constants.ts'
import { overlapsSolid } from '../../physics/collision.ts'
import { parseLevel } from '../../physics/tilemap.ts'
import { applyRunStart } from '../../game/run-start.ts'
import { createSim, setTier, stepSim, type SimInput, type SimState } from '../../game/sim.ts'
import { METER_MAX } from '../../physics/constants.ts'
import { cloneSim } from '../../toolkit/reachability.ts'
import { NO_ASSISTS } from '../../game/assists.ts'
import { flagRules } from '../level-rules.ts'
import { LEVEL_META, LEVEL_ROWS } from './test-b-1.level.ts'

const map = parseLevel(LEVEL_ROWS)
const rules = flagRules(LEVEL_META as never)

interface Lane {
  readonly name: string
  /** Start columns on the floor before the lane (Pip stands on row 13, feet on row 14). */
  readonly startCols: readonly number[]
  /** The column he must reach on the far side. */
  readonly targetCol: number
  /** The Chaser of this lane (his start column): the state key tracks him, never the other lane's Chaser. */
  readonly chaserCol: number
}

const LANES: readonly Lane[] = [
  // Step 2: the lane at cols 61-69 over the sunken chain (row 16), the Chaser at col 65.
  { name: 'step 2', startCols: [56, 58, 59, 60], targetCol: 70, chaserCol: 65 },
  // Step 5 first half: the lane at cols 143-149, the Chaser at col 146; the far side starts at col 150.
  { name: 'step 5', startCols: [137, 139, 141, 142], targetCol: 150, chaserCol: 146 },
]

/** The meter's class in the search key: 16-point bands, so the band just below full (96-111) is its own, apart from empty. */
const METER_CLASS = 16

function key(dir: -1 | 0 | 1, jumpHeld: boolean, pressed: boolean, sprint: boolean): SimInput {
  return {
    left: dir < 0,
    right: dir > 0,
    jump: jumpHeld,
    jumpPressed: pressed,
    sprint,
    echoPressed: false,
  }
}

/** A no-Echo breadth-first search from every start column: true when a state reaches `targetCol`. */
function crosses(lane: Lane, keepChaser: boolean, maxStates = 120_000): { found: boolean; states: number; capped: boolean } {
  const starts: SimState[] = []
  for (const col of lane.startCols) {
    for (const big of [false, true]) {
      for (const vx of [-2.25, 0, 2.25]) {
        // Both meters: 0 and full (the sprint speed unlocks at METER_MAX; below it the meter changes nothing).
        for (const meter of [0, METER_MAX]) {
          const sim = createSim(map, NO_ASSISTS, rules)
          const x = col * TILE
          const y = 14 * TILE - 14
          applyRunStart(sim, map, { x, y })
          if (big) setTier(sim, 'super')
          if (!keepChaser) sim.enemies.enemies = sim.enemies.enemies.filter((e) => e.kind !== 'royal-chaser')
          const p = sim.player
          if (overlapsSolid({ x: p.x, y: p.y, w: PLAYER_W, h: p.h }, map)) continue
          p.vx = vx
          p.meter = meter
          p.grounded = true
          starts.push(sim)
        }
      }
    }
  }
  const seen = new Set<string>()
  const stateKey = (sim: SimState): string => {
    const p = sim.player
    // The Chaser of this lane, by his start column: the step 2 lane's Chaser sits at col 65, step 5's at 146.
    const chaser = sim.enemies.enemies.find((e) => e.kind === 'royal-chaser' && Math.abs(e.baseX - lane.chaserCol * TILE) < TILE)
    return (
      `${Math.round(p.x / 2)},${Math.round(p.y / 2)},${Math.round(p.vx)},${Math.round(p.vy)},` +
      `${p.grounded ? 1 : 0}${p.coyote > 0 ? 1 : 0}${p.jumpBuffer > 0 ? 1 : 0},${p.h},${Math.floor(p.meter / METER_CLASS)},${sim.invuln > 0 ? 1 : 0},` +
      (chaser === undefined ? 'x' : `${Math.round(chaser.x / 4)},${chaser.vx > 0 ? 1 : 0}`)
    )
  }
  let layer: SimState[] = []
  for (const s of starts) {
    const k = stateKey(s)
    if (seen.has(k)) continue
    seen.add(k)
    layer.push(s)
  }
  const targetX = lane.targetCol * TILE
  let frames = 0
  while (layer.length > 0 && frames < 240) {
    const next: SimState[] = []
    frames++
    for (const sim of layer) {
      const p = sim.player
      const can = p.grounded || p.coyote > 0
      const presses: readonly (readonly [boolean, boolean])[] = can
        ? [[false, false], [true, true]]
        : [[false, false], [true, false], [true, true]]
      for (const dir of [1, 0, -1] as const) {
        for (const [jumpHeld, pressed] of presses) {
          for (const sprint of [false, true]) {
            const c = cloneSim(sim)
            stepSim(c, key(dir, jumpHeld, pressed, sprint))
            if (c.deaths > 0 || c.roomRestarts > 0) continue
            if (c.player.x >= targetX) return { found: true, states: seen.size, capped: false }
            const id = stateKey(c)
            if (seen.has(id)) continue
            seen.add(id)
            next.push(c)
          }
        }
        if (seen.size > maxStates) return { found: false, states: seen.size, capped: true }
      }
    }
    layer = next
  }
  return { found: false, states: seen.size, capped: false }
}

describe('the Royal Chaser closes B-1’s two lanes', () => {
  it.each(LANES)('$name: no no-Echo way across with the Chaser alive; the same search finds one with the Chaser gone', (lane) => {
    const withChaser = crosses(lane, true)
    expect(withChaser.found, `${lane.name} with the Chaser: ${JSON.stringify(withChaser)}`).toBe(false)
    expect(withChaser.capped, `${lane.name} with the Chaser capped: ${JSON.stringify(withChaser)}`).toBe(false)
    const withoutChaser = crosses(lane, false)
    expect(withoutChaser.found, `${lane.name} control without the Chaser: ${JSON.stringify(withoutChaser)}`).toBe(true)
  })
})
