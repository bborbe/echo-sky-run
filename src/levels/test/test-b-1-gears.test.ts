// B-1's seven gears and plates: Pip's own body presses any switch he overlaps (`switchPressed`), so a
// gear opens its gate for the moment he stands or jumps in it. Does any step become passable without an
// Echo that way? No: every switch box is more than a player's width from its gate's box (16 px for the
// gear at 90, which is also a storey above its gate; 32 to 144 px for the rest), and no gate latches, so
// it shuts the frame he leaves the switch — before his body can reach the door. The two plates inside
// the glass cases cannot be pressed by Pip at all (solid floor above them); the raised Royal Beetle
// under them is their press.

import { describe, expect, it } from 'vitest'
import { PLAYER_W, TILE } from '../../physics/constants.ts'
import { parseLevel } from '../../physics/tilemap.ts'
import { applyRunStart } from '../../game/run-start.ts'
import { createSim, setTier, stepSim, type SimInput, type SimState } from '../../game/sim.ts'
import { switchOf } from '../../game/switches.ts'
import { NO_ASSISTS } from '../../game/assists.ts'
import { flagRules } from '../level-rules.ts'
import { LEVEL_META, LEVEL_ROWS } from './test-b-1.level.ts'
import { simRulesFor } from '../sim-rules.ts'
import { levelDrawMeta } from '../../render/draw-meta.ts'
import { levelMapSource } from '../../render/level-map.ts'
import { findLevel } from '../catalogue.ts'
import { findTestRoom } from '../test-rooms.ts'

const map = parseLevel(LEVEL_ROWS)
const rules = flagRules(LEVEL_META as never)
const key = (dir: -1 | 0 | 1, jump = false, press = false): SimInput => ({ left: dir < 0, right: dir > 0, jump, jumpPressed: press, sprint: false, echoPressed: false })
const at = (col: number, feetRow: number, big = false): SimState => {
  const sim = createSim(map, NO_ASSISTS, rules)
  applyRunStart(sim, map, { x: col * TILE, y: feetRow * TILE - 14 })
  if (big) setTier(sim, 'super')
  return sim
}
const doorAt = (sim: SimState, col: number) => sim.switches.doors.find((d) => d.x === col * TILE)!
const swAt = (sim: SimState, col: number) => sim.switches.switches.find((sw) => sw.x === col * TILE && sw.plate !== true)!
const overlapsSwitch = (sim: SimState, col: number): boolean => {
  const sw = swAt(sim, col)
  const p = sim.player
  return p.x < sw.x + sw.w && p.x + PLAYER_W > sw.x && p.y < sw.y + sw.h && p.y + p.h > sw.y
}

describe('B-1: Pip\'s own body on a gear opens its gate for a moment, never a way through', () => {
  it('every gear or plate is more than a player width from its gate: a body on the switch can never be in the door', () => {
    const sim = createSim(map, NO_ASSISTS, rules)
    expect(sim.switches.doors).toHaveLength(7)
    const rows: string[] = []
    for (const door of sim.switches.doors) {
      const sw = switchOf(sim.switches, door)
      expect(sw, `gate ${door.x / TILE}`).not.toBeNull()
      const gap = door.x >= sw!.x + sw!.w ? door.x - (sw!.x + sw!.w) : sw!.x - (door.x + door.w)
      rows.push(`${sw!.x / TILE}->${door.x / TILE}: ${gap}`)
      expect(gap, `gear ${sw!.x / TILE} -> gate ${door.x / TILE}`).toBeGreaterThan(PLAYER_W)
    }
    expect(rows.sort()).toEqual(['118->123: 48', '15->23: 112', '153->157: 32', '171->178: 96', '186->197: 144', '37->45: 112', '90->88: 16'])
  })

  it('gear 15 (step 1a) -> gate 23: Super standing presses it, the gate shuts when he steps off, walking into gate 23 is blocked', () => {
    const sim = at(15, 15, true)
    stepSim(sim, key(0))
    expect(doorAt(sim, 23).open, 'pressed by his own body').toBe(true)
    expect(overlapsSwitch(sim, 15)).toBe(true)
    for (let f = 0; f < 60 && overlapsSwitch(sim, 15); f++) stepSim(sim, key(-1))
    expect(doorAt(sim, 23).open, 'shut once he leaves the gear').toBe(false)
    const walk = at(21, 14, false)
    for (let f = 0; f < 90; f++) stepSim(walk, key(1))
    expect(doorAt(walk, 23).open).toBe(false)
    expect(walk.player.x + PLAYER_W, 'blocked at the gate').toBeLessThanOrEqual(doorAt(walk, 23).x)
  })

  it('gear 37 (step 1b) -> gate 45: small standing in the trough presses it, the gate shuts when he steps off, walking into gate 45 is blocked', () => {
    const sim = at(37, 15, false)
    stepSim(sim, key(0))
    expect(doorAt(sim, 45).open, 'pressed by his own body').toBe(true)
    for (let f = 0; f < 60 && overlapsSwitch(sim, 37); f++) stepSim(sim, key(-1))
    expect(doorAt(sim, 45).open, 'shut once he leaves the gear').toBe(false)
    const walk = at(43, 14, false)
    for (let f = 0; f < 90; f++) stepSim(walk, key(1))
    expect(doorAt(walk, 45).open).toBe(false)
    expect(walk.player.x + PLAYER_W, 'blocked at the gate').toBeLessThanOrEqual(doorAt(walk, 45).x)
  })

  it('gear 90 (step 3) -> gate 88: a jump from the belt under it opens the lower corridor\'s gate only while he is up there', () => {
    const sim = at(89, 16, false)
    for (let f = 0; f < 12; f++) stepSim(sim, key(0))
    let opened = false
    let openedWhileOver = true
    for (let f = 0; f < 80; f++) {
      stepSim(sim, key(0, f < 24, f === 0))
      if (doorAt(sim, 88).open) {
        opened = true
        if (!overlapsSwitch(sim, 90)) openedWhileOver = false
      }
    }
    expect(opened, 'the jump reaches the gear').toBe(true)
    expect(openedWhileOver, 'open only while his body overlaps the gear').toBe(true)
    expect(sim.player.grounded, 'landed again').toBe(true)
    expect(doorAt(sim, 88).open, 'shut once he is back on the belt').toBe(false)
    // In the lower corridor the gate stands 7 rows under the gear: walking into it is blocked.
    const walk = at(87, 22, false)
    for (let f = 0; f < 90; f++) stepSim(walk, key(1))
    expect(doorAt(walk, 88).open).toBe(false)
    expect(walk.player.x + PLAYER_W, 'blocked at the gate').toBeLessThanOrEqual(doorAt(walk, 88).x)
  })

  it('gear 171 (step 6) -> gate 178: Super standing in the trough presses it, the gate shuts when he steps off, the wall blocks him', () => {
    const sim = at(171, 15, true)
    stepSim(sim, key(0))
    expect(doorAt(sim, 178).open, 'pressed by his own body').toBe(true)
    for (let f = 0; f < 60 && overlapsSwitch(sim, 171); f++) stepSim(sim, key(-1))
    expect(doorAt(sim, 178).open, 'shut once he leaves the gear').toBe(false)
    // The wall above the gate is six tiles: a run-and-jump from the floor left of it never gets past 178.
    const walk = at(176, 14, true)
    for (let f = 0; f < 90; f++) stepSim(walk, key(1, f < 40, f === 0))
    expect(doorAt(walk, 178).open).toBe(false)
    expect(walk.player.x, 'blocked at the wall').toBeLessThan(178 * TILE)
  })

  it('plate 186-187 (step 6) -> gate 197: a hop over the belt presses it only in the air, the gate shuts when he comes down', () => {
    const sim = at(186, 14, false)
    let opened = false
    for (let f = 0; f < 80; f++) {
      stepSim(sim, key(0, f < 14, f === 0))
      if (doorAt(sim, 197).open) {
        opened = true
        expect(sim.player.y + sim.player.h, 'only with his body up in the plate').toBeLessThanOrEqual(224)
      }
    }
    expect(opened, 'the hop reaches the plate').toBe(true)
    expect(doorAt(sim, 197).open, 'shut again once he is down').toBe(false)
  })

  it('B-1\'s own settings reach the sim and the shell: gateCues and beetleWaitWide in the rules, returnPuff in the draw meta', () => {
    const sim = createSim(map, NO_ASSISTS, rules)
    expect(sim.rules.gateCues).toEqual([{ switchCol: 171, gateCol: 178 }])
    expect(sim.rules.beetleWaitWide).toBe(true)
    expect(levelDrawMeta('test-b-1').returnPuff).toBe(true)
    // Live 5-4 declares enemiesReturn but neither the puff nor any gate cue.
    expect(levelDrawMeta('5-4').returnPuff).toBeUndefined()
    expect(simRulesFor('5-4').gateCues).toBeUndefined()
    // B-1's retry hint on the far landing: declared on B-1 alone, never on a live level.
    expect(findTestRoom('test-b-1')?.retryHint).toEqual({ fromCol: 195, text: 'the ghost is back in its lamp: jump into the pit to try again' })
    expect(findLevel('5-4')?.retryHint).toBeUndefined()
    // The map preview's opening state carries the cue metadata: the gear cable, the checkpoints, the puff.
    const preview = levelMapSource('test-b-1')
    expect(preview?.state.gateCues).toEqual([{ switchCol: 171, gateCol: 178 }])
    expect(preview?.state.checkpoints?.length).toBe(6)
    expect(preview?.state.returnPuff).toBe(true)
    expect(levelMapSource('5-4')?.state.returnPuff).toBeUndefined()
  })

  it('the two plates inside the glass cases (steps 4 and 5) are out of Pip\'s reach: solid floor above them, and no hop or walk opens their gate', () => {
    for (const [plateCol, gateCol] of [[118, 123], [153, 157]] as const) {
      expect(LEVEL_ROWS[14]![plateCol], `floor above plate ${plateCol}`).toBe('#')
      const sim = at(plateCol - 2, 14, false)
      let opened = false
      for (let f = 0; f < 140; f++) {
        stepSim(sim, key(1, f % 30 < 14, f % 30 === 0))
        if (doorAt(sim, gateCol).open) opened = true
      }
      expect(opened, `plate ${plateCol}: no body press`).toBe(false)
      const walk = at(gateCol - 3, 14, false)
      for (let f = 0; f < 90; f++) stepSim(walk, key(1))
      expect(doorAt(walk, gateCol).open).toBe(false)
      expect(walk.player.x + PLAYER_W, `blocked at gate ${gateCol}`).toBeLessThanOrEqual(doorAt(walk, gateCol).x)
    }
  })
})
