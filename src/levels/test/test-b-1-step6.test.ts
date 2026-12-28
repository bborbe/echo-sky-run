// B-1 step 6 "The race" (cols 161-202), after the play-gate repair: the gate wall at 178 was lowered to
// six tiles (rows 8-13) with two one-way boards on its right side, so a Pip locked inside can climb back
// to lamp 165 while the gate is shut, and from the left the wall stays too high without the gate. The
// Dream-Eater left the trough, and the tunnel roof rose one tile (rows 10-13 open, 64 px) so the C over
// the belt has 17 frames for Super and 24 for small instead of 7 and 15.

import { describe, expect, it } from 'vitest'
import { TILE } from '../../physics/constants.ts'
import { parseLevel } from '../../physics/tilemap.ts'
import { applyRunStart } from '../../game/run-start.ts'
import { createSim, setTier, stepSim, type SimInput, type SimState } from '../../game/sim.ts'
import { NO_ASSISTS } from '../../game/assists.ts'
import { flagRules } from '../level-rules.ts'
import { LEVEL_META, LEVEL_ROWS } from './test-b-1.level.ts'

const map = parseLevel(LEVEL_ROWS)
const rules = flagRules(LEVEL_META as never)
const GATE = 178 * TILE

type Key = { readonly dir: -1 | 0 | 1; readonly jump?: boolean; readonly press?: boolean }
const key = (k: Key): SimInput => ({
  left: k.dir < 0,
  right: k.dir > 0,
  jump: k.jump === true,
  jumpPressed: k.press === true,
  sprint: false,
  echoPressed: false,
})

function at(col: number, big: boolean): SimState {
  const sim = createSim(map, NO_ASSISTS, rules)
  sim.echoRoom = 6
  applyRunStart(sim, map, { x: col * TILE, y: 14 * TILE - 14 })
  if (big) setTier(sim, 'super')
  return sim
}

describe('B-1 step 6: the gate wall at 178 and the way back to lamp 165', () => {
  it('from inside with gate 178 shut, small and Super climb the two boards and reach lamp 165', () => {
    for (const big of [false, true]) {
      const sim = at(180, big)
      stepSim(sim, key({ dir: 0 }))
      expect(sim.switches.doors.find((d) => d.x === GATE)?.open, 'the gate is shut').toBe(false)
      // walk left under the boards, jump straight up through the lower board onto the upper one, then
      // jump left over the wall (its top is row 8) and walk on to lamp 165
      for (let f = 0; f < 40 && sim.player.x > 179 * TILE + 4; f++) stepSim(sim, key({ dir: -1 }))
      for (let f = 0; f < 60 && !(sim.player.grounded && f > 5); f++) stepSim(sim, key({ dir: 0, jump: f < 40, press: f === 0 }))
      expect(Math.round((sim.player.y + sim.player.h) / TILE), `Super ${big}: on the upper board (row 10)`).toBe(10)
      for (let f = 0; f < 60 && !(sim.player.grounded && f > 5); f++) stepSim(sim, key({ dir: -1, jump: f < 40, press: f === 0 }))
      expect(sim.player.x, `Super ${big}: over the wall to the left`).toBeLessThan(178 * TILE)
      // down into the trough, a hop out of it to the left, and on to lamp 165
      for (let f = 0; f < 200 && sim.player.x > 171 * TILE; f++) stepSim(sim, key({ dir: -1 }))
      for (let f = 0; f < 60 && !(sim.player.grounded && f > 5); f++) stepSim(sim, key({ dir: -1, jump: f < 40, press: f === 0 }))
      for (let f = 0; f < 200 && sim.player.x > 166 * TILE; f++) stepSim(sim, key({ dir: -1 }))
      expect(sim.player.x, `Super ${big}: at lamp 165`).toBeLessThanOrEqual(166 * TILE)
      expect(sim.deaths, `Super ${big}: no death`).toBe(0)
    }
  })

  it('from the left with gate 178 shut, no-Echo Pip cannot get over the wall to the right', () => {
    for (const big of [false, true]) {
      // A full held jump from the floor just left of the wall, run and sprint: his feet never rise above
      // the wall's top (row 8, 96 px above the floor).
      for (const col of [175, 176, 177]) {
        for (const sprint of [false, true]) {
          const sim = at(col, big)
          sim.player.meter = 112
          sim.player.vx = sprint ? 3 : 2.25
          let top = Infinity
          for (let f = 0; f < 70; f++) {
            stepSim(sim, { ...key({ dir: 1, jump: f < 40, press: f === 0 }), sprint })
            top = Math.min(top, sim.player.y + sim.player.h)
          }
          expect(top, `Super ${big} from ${col} sprint ${sprint}: feet top`).toBeGreaterThan(8 * TILE)
        }
      }
      // And a run-and-jump at the wall from 175, 176 and 177 never gets his box past the wall's column.
      for (const col of [175, 176, 177]) {
        const sim = at(col, big)
        for (let f = 0; f < 80; f++) stepSim(sim, key({ dir: 1, jump: f < 40, press: f === 0 }))
        expect(sim.player.x, `Super ${big} from ${col}: blocked by the wall`).toBeLessThan(178 * TILE)
      }
    }
    // The control: with a ghost on the gear the gate opens and walking right through it is enough.
    const open = at(165, false)
    for (let f = 0; f < 200 && open.player.x < 171 * TILE; f++) stepSim(open, key({ dir: 1 }))
    open.field.airCharges = 1
    for (let f = 0; f < 40; f++) {
      const h = 15 * TILE - (open.player.y + open.player.h)
      const press = f > 0 && open.player.vy < 0 && h >= 20 && h <= 30
      stepSim(open, { ...key({ dir: 0, jump: f < 20, press: f === 0 }), echoPressed: press })
    }
    expect(open.switches.doors.find((d) => d.x === GATE)?.open, 'control gate open').toBe(true)
    // hop out of the trough and walk right through the open gate
    for (let f = 0; f < 300 && open.player.x < 180 * TILE; f++) stepSim(open, key({ dir: 1, jump: f % 30 < 20, press: f % 30 === 0 }))
    expect(open.player.x, 'control walks through the open gate').toBeGreaterThanOrEqual(180 * TILE)
  })

  it('gate 178 is not latched: when its ghost fades it shuts again, and a ghost left on the gear opens it', () => {
    const sim = at(171, false)
    // stand in the trough under the gear and hop with C: a ghost on the gear opens gate 178
    sim.field.airCharges = 1
    for (let f = 0; f < 40; f++) {
      const h = 15 * TILE - (sim.player.y + sim.player.h)
      const press = f > 0 && sim.player.vy < 0 && h >= 20 && h <= 30
      stepSim(sim, { ...key({ dir: 0, jump: f < 20, press: f === 0 }), echoPressed: press })
      if (sim.switches.doors.find((d) => d.x === GATE)?.open) break
    }
    expect(sim.switches.doors.find((d) => d.x === GATE)?.open, 'open with a ghost on the gear').toBe(true)
    expect(sim.switches.doors.find((d) => d.x === GATE)?.latches, 'not a latching door').toBe(false)
    for (let f = 0; f < 300 && sim.switches.doors.find((d) => d.x === GATE)?.open; f++) stepSim(sim, key({ dir: 0 }))
    expect(sim.switches.doors.find((d) => d.x === GATE)?.open, 'shut again once the ghost faded').toBe(false)
  })

  it('has no Dream-Eater in its trough, and the tunnel over the belt is four tiles high', () => {
    const sim = at(161, false)
    expect(sim.enemies.enemies.filter((e) => e.kind === 'dream-eater' && e.baseX > 160 * TILE && e.baseX < 178 * TILE)).toHaveLength(0)
    // rows 10-13 open over cols 180-197: 64 px of headroom above the floor row 14; col 179 is the
    // shaft with the two boards (rows 10 and 12)
    for (let col = 180; col <= 197; col++) {
      for (let row = 10; row <= 12; row++) expect(LEVEL_ROWS[row]![col], `row ${row} col ${col}`).toBe('.')
    }
    // the floor row 13 holds the Royal Beetle at 186 and nothing else solid
    for (let col = 179; col <= 196; col++) if (col !== 186) expect(LEVEL_ROWS[13]![col], `row 13 col ${col}`).toBe('.')
    expect(LEVEL_ROWS[10]![179]).toBe('=')
    expect(LEVEL_ROWS[12]![179]).toBe('=')
  })

  it('a ghost left over the belt at the C window rides Pip over the beetle and across the pit, both sizes', () => {
    // The designer's step 6 route, played with the game's own step: the window is 17 frames for Super and 24
    // for small; C at frame 6 of the hop is inside both.
    for (const big of [false, true]) {
      const sim = at(161, big)
      const go = (dir: -1 | 0 | 1, x: number): boolean => {
        for (let f = 0; f < 400; f++) {
          if (dir > 0 ? sim.player.x >= x * TILE : sim.player.x <= x * TILE) return true
          stepSim(sim, key({ dir }))
        }
        return false
      }
      const hop = (dir: -1 | 0 | 1, hold: number, c?: number): boolean => {
        let air = false
        for (let f = 0; f < 80; f++) {
          if (f > 0 && sim.player.grounded && air) return true
          if (!sim.player.grounded) air = true
          stepSim(sim, { ...key({ dir, jump: f < hold, press: f === 0 }), echoPressed: c === f })
        }
        return false
      }
      expect(go(1, 171)).toBe(true)
      // hop C on the gear in the trough
      let c = false
      for (let f = 0; f < 60 && !c; f++) {
        const h = 15 * TILE - (sim.player.y + sim.player.h)
        const press = f > 0 && sim.player.vy < 0 && h >= 20 && h <= 30
        if (press) c = true
        stepSim(sim, { ...key({ dir: 0, jump: f < 20, press: f === 0 }), echoPressed: press })
      }
      expect(sim.switches.doors.find((d) => d.x === GATE)?.open, `Super ${big}: gate 178 open`).toBe(true)
      expect(hop(1, 20)).toBe(true)
      expect(go(1, 184)).toBe(true)
      expect(hop(0, 14, 6)).toBe(true)
      const belt = sim.switches.doors.find((d) => d.x === 197 * TILE)
      expect(belt?.open, `Super ${big}: the bell gate opened`).toBe(true)
      let rode = false
      for (let f = 0; f < 400; f++) {
        stepSim(sim, key({ dir: 0 }))
        if (sim.player.x >= 193.7 * TILE) { rode = true; break }
      }
      expect(rode, `Super ${big}: rode across the pit`).toBe(true)
      expect(hop(1, 8)).toBe(true)
      for (let f = 0; f < 400 && !sim.goalReached; f++) stepSim(sim, { ...key({ dir: 1 }), jump: f % 30 < 20, jumpPressed: f % 30 === 0 })
      expect(sim.goalReached, `Super ${big}: the bell reached`).toBe(true)
      expect(sim.deaths, `Super ${big}: no death`).toBe(0)
    }
  })
})
