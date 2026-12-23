import { describe, expect, it } from 'vitest'
import { LEVEL_CATALOGUE } from '../levels/catalogue.ts'
import { simRulesFor } from '../levels/sim-rules.ts'
import { NO_INPUT } from '../physics/player.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { CHASER_RANGE, createEnemy, type Enemy } from './enemies.ts'
import { createSim, respawnPlayer, stepSim, type SimInput, type SimState } from './sim.ts'

// A respawn must not put Pip into an enemy that stands on the flag: he would die there again with no key
// pressed, over and over. Enemies close to the respawn point go back to where they started.

const IDLE: SimInput = { ...NO_INPUT, echoPressed: false }
const idle = (sim: SimState, frames: number): void => {
  for (let f = 0; f < frames; f++) stepSim(sim, IDLE)
}
const apart = (e: Enemy, sim: SimState): number =>
  Math.hypot(e.x + e.w / 2 - (sim.respawn.x + 6), e.y + e.h / 2 - (sim.respawn.y + 7))

/** A long floor with a flag, and a Chaser-Bot far to the right of it. */
const ROOM = parseLevel([
  `${'.'.repeat(40)}`,
  `${'.'.repeat(40)}`,
  `.S..C${'.'.repeat(25)}r........F`,
  '#'.repeat(40),
])

/** Put the enemy on the respawn point, as a bot that followed an Echo there stands, and Pip with it. */
function bring(sim: SimState, e: Enemy): void {
  e.x = sim.respawn.x
  e.y = sim.respawn.y + 16 - e.h
  sim.player.x = sim.respawn.x
  sim.player.y = sim.respawn.y
}

describe('a respawn and the enemies', () => {
  it('lets Pip live at the flag a Chaser-Bot has walked to', () => {
    const sim = createSim(ROOM)
    const bot = sim.enemies.enemies[0]
    sim.respawn = { ...sim.checkpoints[0] }
    bring(sim, bot)
    idle(sim, 1200)
    expect(sim.deaths).toBe(1)
    expect(bot.x).toBe(30 * 16)
    expect(bot.windup).toBe(0)
  })

  /** Every level with enemies, every place Pip can come back to, every enemy brought there. */
  const cases = LEVEL_CATALOGUE.flatMap((level) => {
    const map = parseLevel(level.rows)
    const sim = createSim(map, undefined, simRulesFor(level.id))
    return sim.enemies.enemies.length === 0 ? [] : [{ id: level.id, map, spots: [sim.respawn, ...sim.checkpoints], enemies: sim.enemies.enemies.length }]
  })

  it('finds the live levels with enemies', () => {
    expect(cases.map((c) => c.id)).toEqual(expect.arrayContaining(['1-1', '1-2', '1-3', '1-4', '2-1']))
  })

  it.each(cases)('$id: leaves no enemy at a respawn point but in its own starting place', ({ id, map, spots, enemies }) => {
    for (const spot of spots) {
      for (let i = 0; i < enemies; i++) {
        const sim = createSim(map, undefined, simRulesFor(id))
        const e = sim.enemies.enemies[i]
        const home = createEnemy(e.kind, e.x, e.y)
        sim.respawn = { x: spot.x, y: spot.y }
        bring(sim, e)
        respawnPlayer(sim)
        const at = `enemy ${i} (${e.kind}) at ${spot.x / 16},${spot.y / 16}`
        expect([e.x, e.y], at).toEqual([home.x, home.y])
        expect([e.windup, e.vx], at).toEqual([0, home.vx])
        // Nothing else that was close is left close.
        for (const other of sim.enemies.enemies) {
          if (apart(other, sim) <= CHASER_RANGE) expect([other.x, other.y], at).toEqual([other.baseX, other.baseY])
        }
      }
    }
  })

  // The natural case that started this: a Chaser-Bot of 1-3 at its flag, and no key pressed.
  it('1-3: a bot at the flag takes one life, not one a frame', () => {
    const level = cases.find((c) => c.id === '1-3')!
    const sim = createSim(level.map, undefined, simRulesFor('1-3'))
    sim.respawn = { ...sim.checkpoints[0] }
    bring(sim, sim.enemies.enemies.find((e) => e.kind === 'chaser-bot')!)
    idle(sim, 1200)
    expect(sim.deaths).toBe(1)
  })

  it('leaves an enemy far from the respawn point exactly as it is', () => {
    const sim = createSim(ROOM)
    idle(sim, 30)
    const bot = sim.enemies.enemies[0]
    bot.x = 20 * 16
    bot.windup = 5
    const before = { ...bot }
    respawnPlayer(sim)
    expect(sim.enemies.enemies[0]).toEqual(before)
  })

  it('puts a crab that lives on a deck back on the deck where it now is', () => {
    const path = { axis: 'x', tiles: 8, speed: 1, holdF: 30 } as const
    const rows = [`${'.'.repeat(30)}`, `.S..C${'.'.repeat(5)}x${'.'.repeat(18)}F`, `${'#'.repeat(8)}${'.'.repeat(22)}`]
    const sim = createSim(parseLevel(rows), undefined, { cargo: [{ look: 'pallet', col: 9, row: 2, cols: 5, rows: 1, path }] })
    idle(sim, 90)
    const crab = sim.enemies.enemies[0]
    const deck = sim.cargo.cargo[0]
    expect(crab.home).toBe(0)
    expect(deck.x).toBeGreaterThan(9 * 16)
    sim.respawn = { x: deck.x, y: deck.y - 16 }
    respawnPlayer(sim)
    expect([crab.x, crab.y + crab.h]).toEqual([crab.baseX + deck.x - 9 * 16, deck.y])
  })
})
