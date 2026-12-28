/**
 * Is there a way past 2-1's rolling switch without an Echo? A seeded random search over key presses through the real step,
 * always with a full meter. A search that finds nothing is no proof, so it has its control: with the gate taken out the
 * same search gets there.
 */
import { describe, expect, it } from 'vitest'
import { createSim, stepSim, type SimInput, type SimState } from '../game/sim.ts'
import { METER_MAX, SUPER_H, TILE } from '../physics/constants.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { cloneSim } from '../toolkit/reachability.ts'
import { DOCK_ROW, LEVEL_ROWS, POST_COLS, ROLL } from './level2-1.level.ts'
import { LEVEL_2_1_PROFILE } from './level2-1.route.ts'

const IDLE: SimInput = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false }

function search(without: string, from: readonly [number, number], tall: boolean, first: number, steps: number): number | null {
  const map = parseLevel(LEVEL_ROWS.map((row) => [...row].map((ch) => (`wbg${without}`.includes(ch) ? '.' : ch)).join('')))
  let seed = first
  const random = (): number => {
    seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff
    return seed / 0x7fffffff
  }
  const key = (sim: SimState): string => {
    const p = sim.player
    return [Math.floor(p.x / 6), Math.floor(p.y / 6), Math.round(p.vx * 1.5), Math.sign(Math.round(p.vy / 2)), p.grounded, sim.switches.doors[0]?.open].join()
  }
  const start = createSim(map, undefined, LEVEL_2_1_PROFILE.rules)
  if (tall) {
    start.power = 'super'
    start.player.h = SUPER_H
  }
  start.player.x = from[0] * TILE
  start.player.y = from[1] * TILE - start.player.h
  start.player.meter = METER_MAX
  const pool = [start]
  const seen = new Set([key(start)])
  for (let done = 0; done < steps; ) {
    const at = random() < 0.5 ? random() : 1 - random() * random()
    const sim = cloneSim(pool[Math.min(pool.length - 1, Math.floor(at * pool.length))])
    tries: for (let move = 0; move < 4; move++) {
      const way = random()
      const keys = { right: way < 0.45, left: way >= 0.45 && way < 0.85, sprint: random() < 0.8 }
      const jump = random() < 0.5
      const frames = 1 + Math.floor(random() * 18)
      const hold = 3 + Math.floor(random() * 30)
      for (let t = 0; t < frames; t++) {
        stepSim(sim, { ...IDLE, ...keys, jump: jump && t < hold, jumpPressed: jump && t === 0 })
        done += 1
        if (sim.deaths > 0 || sim.player.x < POST_COLS[0] * TILE) break tries
        if (sim.player.x > (ROLL.wallCol + 1) * TILE) return sim.frames
      }
      const place = key(sim)
      if (seen.has(place)) continue
      seen.add(place)
      pool.push(cloneSim(sim))
    }
  }
  return null
}

describe('the rolling switch of 2-1 cannot be passed without an Echo', () => {
  // The stack beside the post and at its edge, the lower crate, and the dock before the gate.
  const STARTS = [[ROLL.crate.fromCol, ROLL.crate.row], [ROLL.crate.toCol + 0.4, ROLL.crate.row], [ROLL.step.toCol, ROLL.step.row], [ROLL.wallCol - 2, DOCK_ROW]] as const
  const SIZES = [['small', false], ['Super', true]] as const

  it.each(SIZES)('%s', (_, tall) => {
    for (const [i, from] of STARTS.entries()) expect(search('', from, tall, i + 1, 400_000), `from ${from.join()}`).toBeNull()
  }, 120_000)

  it.each(SIZES)('and the same search, from the same starts with the same seeds, gets there when the gate is gone: %s', (_, tall) => {
    for (const [i, from] of STARTS.entries()) expect(search('D', from, tall, i + 1, 400_000), `from ${from.join()}`).not.toBeNull()
  }, 120_000)
})
