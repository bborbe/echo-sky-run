// Step 4's guard without a ghost. Pip cannot get past it by any play that was tried, but it can be done: there is a
// way with fifteen key changes, each on its own frame. It is written down here and replayed in the real simulation,
// so that nobody takes the step for proven, together with tries at random that say how far off ordinary play is.
//
// There is no search of all states here any more. One said that there was no way, and it was wrong: it took places
// 3 px apart for the same one, and threw the way out with them.
import { NO_ASSISTS } from '../../game/assists.ts'
import { createSim, stepSim } from '../../game/sim.ts'
import { SMALL_H, TILE } from '../../physics/constants.ts'
import { NO_INPUT } from '../../physics/player.ts'
import { parseLevel } from '../../physics/tilemap.ts'
import { simRulesFor } from '../sim-rules.ts'
import { LEVEL_ROWS, REFLECTIONS as C } from './test-reflections.level.ts'

/** Where he stands on the ledge, as his left edge in tiles, and how long the guard has to come over him. */
export const WAY_FROM = 57.75
export const SETTLE_F = 200
/** Right held all the while; the jump key down and up by turns, in frames, down first. */
export const WAY_PAST: readonly number[] = [34, 1, 3, 1, 6, 2, 1, 2, 6, 1, 1, 2, 3, 1, 12]

/**
 * The control: the room without the pillar he has to go round, its shelf whole (row 22, cols 62 and 63),
 * where a way past the guard without a ghost exists. The room's own shelf has its left half open (row 22,
 * col 62) so a missed jump costs no life; with that gap the old control went blind, because the tries that
 * hold right fell through it before they reached the guard. So the control keeps the shelf whole.
 */
export const NO_PILLAR: readonly string[] = LEVEL_ROWS.map((row, r) => {
  const open = r > C.laneRow4 && r < C.ledge4 ? `${row.slice(0, C.pillar4)}.${row.slice(C.pillar4 + 1)}` : row
  return r === C.slabs4[0] ? `${open.slice(0, C.shaft4)}==${open.slice(C.shaft4 + 2)}` : open
})

/** Tries from one place with the guard settled over it: true when he is out past it, unhurt and without a ghost. */
export function guardTries(rows: readonly string[], fromTile: number, sprint = false): (jumps: readonly number[], tailF?: number) => boolean {
  const sim = createSim(parseLevel(rows), NO_ASSISTS, simRulesFor('test-reflections'))
  const still = { ...NO_INPUT, echoPressed: false }
  Object.assign(sim.player, { x: fromTile * TILE, y: (fromTile >= C.ledgeFirst ? C.ledge4 : C.floor4) * TILE - SMALL_H, vx: 0, vy: 0, grounded: true })
  for (let f = 0; f < SETTLE_F; f++) stepSim(sim, still)
  if (sim.deaths > 0) throw new Error(`no place to stand: ${fromTile}`)
  const player = { ...sim.player }
  const enemies = sim.enemies.enemies.map((e) => ({ ...e }))
  const { frames } = sim
  return (jumps, tailF = 60) => {
    // Back to the moment before the first key. Neither jumps nor deaths change anything else in this room.
    sim.frames = frames
    sim.deaths = 0
    Object.assign(sim.player, player)
    sim.enemies.enemies.forEach((e, i) => Object.assign(e, enemies[i]))
    let was = false
    let turn = 0
    let left = jumps[0]
    const total = jumps.reduce((a, b) => a + b, tailF)
    for (let f = 0; f < total; f++) {
      while (left <= 0 && turn < jumps.length) left = jumps[++turn] ?? Infinity
      const jump = turn < jumps.length && turn % 2 === 0
      left -= 1
      stepSim(sim, { ...still, right: true, sprint, jump, jumpPressed: jump && !was })
      was = jump
      if (sim.deaths > 0 || sim.field.echoes.length > 0) return false
      if (sim.player.x > C.out4 * TILE - 8 && sim.player.y + SMALL_H <= C.laneRow4 * TILE) return true
    }
    return false
  }
}

/** Numbers from 0 to 1 that are the same on every run (mulberry32). */
export function seeded(seed: number): () => number {
  let s = seed
  return () => {
    s = (s + 0x6d2b79f5) | 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** How many of `count` tries get past: he holds right, waits up to 29 frames, and jumps three times at random. */
export function randomTries(rows: readonly string[], seed: number, count: number): number {
  const random = seeded(seed)
  const upTo = (n: number): number => Math.floor(random() * n)
  const places = [55, 57, WAY_FROM, 58.5].map((from) => guardTries(rows, from))
  let past = 0
  for (let i = 0; i < count; i++) {
    const jumps = [0, upTo(30)]
    for (let k = 0; k < 3; k++) jumps.push(1 + upTo(34), 1 + upTo(24))
    if (places[i % places.length](jumps, 40)) past += 1
  }
  return past
}
