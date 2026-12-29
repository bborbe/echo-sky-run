// B-1 step 6 "The race" (cols 161-202), after the play-gate repair: the gate wall at 178 was lowered to
// six tiles (rows 8-13) with two one-way boards on its right side, so a Pip locked inside can climb back
// to lamp 165 while the gate is shut, and from the left the wall stays too high without the gate. The
// Dream-Eater left the trough, and the tunnel roof rose one tile (rows 10-13 open, 64 px) so the C over
// the belt has 17 frames for Super and 24 for small instead of 7 and 15.

import { describe, expect, it } from 'vitest'
import { PLAYER_W, TILE } from '../../physics/constants.ts'
import { parseLevel } from '../../physics/tilemap.ts'
import { applyRunStart } from '../../game/run-start.ts'
import { createSim, setTier, stepSim, type SimInput, type SimState } from '../../game/sim.ts'
import { NO_ASSISTS } from '../../game/assists.ts'
import { flagRules } from '../level-rules.ts'
import { SoundWatcher } from '../../audio/events.ts'
import type { SoundEvent } from '../../audio/recipes.ts'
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
    // rows 10-13 open over cols 180-196: 64 px of headroom above the floor row 14; col 179 is the
    // shaft with the two boards (rows 10 and 12). Col 197 (the gate's column) keeps row 10 solid: with
    // the roof open there, a small jump cleared the 3-tile bell gate; the barrier at col 197 is rows
    // 9-13 (80 px), which neither size jumps.
    for (let col = 180; col <= 196; col++) {
      for (let row = 10; row <= 12; row++) expect(LEVEL_ROWS[row]![col], `row ${row} col ${col}`).toBe('.')
    }
    for (let row = 9; row <= 10; row++) expect(LEVEL_ROWS[row]![197], `row ${row} col 197`).toBe('#')
    // the floor row 13 holds the Royal Beetle at 186 and nothing else solid
    for (let col = 179; col <= 196; col++) if (col !== 186) expect(LEVEL_ROWS[13]![col], `row 13 col ${col}`).toBe('.')
    expect(LEVEL_ROWS[10]![179]).toBe('=')
    expect(LEVEL_ROWS[12]![179]).toBe('=')
  })

  /** The step 6 route's walk and hop, driven with the game's own step (or through a sound watcher). */
  function route(sim: SimState, step: (input: SimInput) => void = (input) => stepSim(sim, input)) {
    const go = (dir: -1 | 0 | 1, x: number): boolean => {
      for (let f = 0; f < 400; f++) {
        if (dir > 0 ? sim.player.x >= x * TILE : sim.player.x <= x * TILE) return true
        step(key({ dir }))
      }
      return false
    }
    const hop = (dir: -1 | 0 | 1, hold: number, c?: number): boolean => {
      let air = false
      for (let f = 0; f < 80; f++) {
        if (f > 0 && sim.player.grounded && air) return true
        if (!sim.player.grounded) air = true
        step({ ...key({ dir, jump: f < hold, press: f === 0 }), echoPressed: c === f })
      }
      return false
    }
    const gearHop = (): boolean => {
      let c = false
      for (let f = 0; f < 60 && !c; f++) {
        const h = 15 * TILE - (sim.player.y + sim.player.h)
        const press = f > 0 && sim.player.vy < 0 && h >= 20 && h <= 30
        if (press) c = true
        step({ ...key({ dir: 0, jump: f < 20, press: f === 0 }), echoPressed: press })
      }
      return c
    }
    const ride = (): boolean => {
      for (let f = 0; f < 400; f++) {
        step(key({ dir: 0 }))
        if (sim.player.x >= 193.7 * TILE) return true
      }
      return false
    }
    const bell = (): void => {
      for (let f = 0; f < 400 && !sim.goalReached; f++) step({ ...key({ dir: 1 }), jump: f % 30 < 20, jumpPressed: f % 30 === 0 })
    }
    return { go, hop, gearHop, ride, bell }
  }

  it('a ghost left over the belt at the C window rides Pip over the beetle and across the pit, both sizes', () => {
    // The designer's step 6 route, played with the game's own step: the window is 17 frames for Super and 24
    // for small; C at frame 6 of the hop is inside both.
    for (const big of [false, true]) {
      const sim = at(161, big)
      const { go, hop, gearHop, ride, bell } = route(sim)
      expect(go(1, 171)).toBe(true)
      expect(gearHop(), `Super ${big}: hop C on the gear`).toBe(true)
      expect(sim.switches.doors.find((d) => d.x === GATE)?.open, `Super ${big}: gate 178 open`).toBe(true)
      expect(hop(1, 20)).toBe(true)
      expect(go(1, 184)).toBe(true)
      expect(hop(0, 14, 6)).toBe(true)
      const belt = sim.switches.doors.find((d) => d.x === 197 * TILE)
      expect(belt?.open, `Super ${big}: the bell gate opened`).toBe(true)
      expect(ride(), `Super ${big}: rode across the pit`).toBe(true)
      expect(hop(1, 8)).toBe(true)
      bell()
      expect(sim.goalReached, `Super ${big}: the bell reached`).toBe(true)
      expect(sim.deaths, `Super ${big}: no death`).toBe(0)
    }
  })

  it('the shut bell gate holds both sizes: jumping right from the far landing never gets past col 197', () => {
    for (const big of [false, true]) {
      for (const col of [195, 196]) {
        const sim = at(col, big)
        expect(sim.switches.doors.find((d) => d.x === 197 * TILE)?.open, 'gate 197 shut').toBe(false)
        let maxX = 0
        for (let f = 0; f < 240 && sim.deaths === 0; f++) {
          stepSim(sim, key({ dir: 1, jump: f % 30 < 20, press: f % 30 === 0 }))
          maxX = Math.max(maxX, sim.player.x)
        }
        expect(maxX + PLAYER_W, `Super ${big} from ${col}: held at the gate`).toBeLessThanOrEqual(197 * TILE + 1)
        expect(sim.goalReached, `Super ${big} from ${col}: no bell`).toBe(false)
      }
    }
  })

  it('the far landing with the gate shut: both sizes retry fast — walk left into the pit, respawn at 161, and the route clears again', () => {
    for (const big of [false, true]) {
      const sim = at(161, big)
      const { go, hop, gearHop, ride, bell } = route(sim)
      const bell197 = () => sim.switches.doors.find((d) => d.x === 197 * TILE)!
      // The whole step played to the far landing: the bell gate is open on landing (the spiked beetle holds it).
      expect(go(1, 171)).toBe(true)
      expect(gearHop(), `Super ${big}: gear`).toBe(true)
      expect(hop(1, 20)).toBe(true)
      expect(go(1, 184)).toBe(true)
      expect(hop(0, 14, 6)).toBe(true)
      expect(ride(), `Super ${big}: rode across the pit`).toBe(true)
      expect(hop(1, 8)).toBe(true)
      expect(sim.player.grounded && sim.player.x > 194 * TILE, `Super ${big}: on the far landing`).toBe(true)
      expect(bell197().open, `Super ${big}: gate open on landing`).toBe(true)
      // Wait: both Echoes fade, the lamps relight and the bell gate shuts behind him.
      let shutAt = -1
      for (let f = 0; f < 600 && shutAt < 0; f++) {
        stepSim(sim, key({ dir: 0 }))
        if (!bell197().open) shutAt = f
      }
      expect(shutAt, `Super ${big}: the gate shuts once both Echoes faded`).toBeGreaterThanOrEqual(0)
      expect(sim.field.echoes.length).toBe(0)
      expect(sim.deaths, `Super ${big}: no death on the landing`).toBe(0)
      // The shut gate holds him (no jump over it).
      let maxX = 0
      for (let f = 0; f < 120 && sim.deaths === 0; f++) {
        stepSim(sim, key({ dir: 1, jump: f % 30 < 20, press: f % 30 === 0 }))
        maxX = Math.max(maxX, sim.player.x)
      }
      expect(maxX + PLAYER_W, `Super ${big}: held at the shut gate`).toBeLessThanOrEqual(197 * TILE + 1)
      // The fast retry: walk left off the landing into the pit; the death returns him to flag 161 and the
      // gate shuts with the reset without recording a flash (shutF stays clear). The fall is caught as a
      // hazard death (the Chaser of the lower belt, col 189), which is why the reset runs before the
      // switch step here; the genuine pit death (after the switch step) has its own test below.
      for (let f = 0; f < 200 && sim.deaths === 0; f++) stepSim(sim, key({ dir: -1 }))
      expect(sim.deaths, `Super ${big}: the pit is the retry`).toBe(1)
      expect(sim.lastDeath, `Super ${big}: the retry death is the Chaser's hazard`).toBe('hazard')
      expect(sim.respawn.x, `Super ${big}: back at flag 161`).toBe(161 * TILE)
      expect(sim.player.x, `Super ${big}: standing at 161`).toBeLessThanOrEqual(161 * TILE + TILE)
      expect(bell197().open, 'gate shut after the respawn').toBe(false)
      expect(bell197().shutF, 'no flash state from the reset').toBeUndefined()
      // And the route clears again from the respawn.
      expect(go(1, 171)).toBe(true)
      expect(gearHop(), `Super ${big}: retry gear`).toBe(true)
      expect(hop(1, 20)).toBe(true)
      expect(go(1, 184)).toBe(true)
      expect(hop(0, 14, 6)).toBe(true)
      expect(ride(), `Super ${big}: retry ride`).toBe(true)
      expect(hop(1, 8)).toBe(true)
      bell()
      expect(sim.goalReached, `Super ${big}: the bell reached on the retry`).toBe(true)
    }
  })

  it('a death with the bell gate open is silent for the gate: death only, no gate-shut or echo-door, and no flash state', () => {
    for (const big of [false, true]) {
      const sim = at(161, big)
      const watcher = new SoundWatcher()
      const heard: SoundEvent[][] = []
      const step = (input: SimInput): void => {
        watcher.before(sim, input)
        stepSim(sim, input)
        heard.push([...watcher.after(sim, input)])
      }
      const { go, hop, gearHop, ride } = route(sim, step)
      const bell197 = () => sim.switches.doors.find((d) => d.x === 197 * TILE)!
      expect(go(1, 171)).toBe(true)
      expect(gearHop()).toBe(true)
      expect(hop(1, 20)).toBe(true)
      expect(go(1, 184)).toBe(true)
      expect(hop(0, 14, 6)).toBe(true)
      expect(ride()).toBe(true)
      expect(hop(1, 8)).toBe(true)
      expect(bell197().open, `Super ${big}: the bell gate is open on the landing`).toBe(true)
      // Walk straight back into the pit while the gate still stands open: the death comes with the gate open.
      for (let f = 0; f < 200 && sim.deaths === 0; f++) step(key({ dir: -1 }))
      expect(sim.deaths, `Super ${big}: the pit kills him`).toBe(1)
      const deathAt = heard.findIndex((e) => e.includes('death'))
      expect(deathAt, `Super ${big}: the death is heard`).toBeGreaterThan(0)
      expect(heard[deathAt], `Super ${big}: death only on the killing step`).not.toContain('gate-shut')
      expect(heard[deathAt], `Super ${big}: no click on the killing step either`).not.toContain('echo-door')
      // The reset shut the gate: no shut frame for the flash, and no gate-shut after the death.
      expect(bell197().open, `Super ${big}: shut with the reset`).toBe(false)
      expect(bell197().shutF, `Super ${big}: no flash state from the death`).toBeUndefined()
      expect(heard.slice(deathAt).flat(), `Super ${big}: nothing after the death`).not.toContain('gate-shut')
    }
  })

  it('a genuine pit death (below the map, after the switch step) with the bell gate open: open on the death step, shut silently on the next', () => {
    // The bell gate 197 is held by an Echo on the plate; the fall below the map is a `pit` death, handled
    // after stepSwitches: the gate stands open on the death step and the switch step after it shuts the
    // gate with the reset — no click, no gate-shut, no shutF.
    for (const big of [false, true]) {
      const sim = at(161, big)
      const watcher = new SoundWatcher()
      const heard: SoundEvent[][] = []
      const doors: string[] = []
      const step = (input: SimInput): void => {
        watcher.before(sim, input)
        stepSim(sim, input)
        heard.push([...watcher.after(sim, input)])
        doors.push(sim.switches.doors.filter((d) => d.open).map((d) => d.x / TILE).join('|'))
      }
      const { go, hop, gearHop } = route(sim, step)
      const bell197 = () => sim.switches.doors.find((d) => d.x === 197 * TILE)!
      expect(go(1, 171)).toBe(true)
      expect(gearHop()).toBe(true)
      expect(hop(1, 20)).toBe(true)
      expect(go(1, 184)).toBe(true)
      expect(hop(0, 14, 6)).toBe(true)
      expect(bell197().open, `Super ${big}: the bell gate is open`).toBe(true)
      const before = doors.length
      sim.player.y = sim.map.rows * TILE + 10
      step(key({ dir: 0 }))
      expect(sim.deaths, `Super ${big}: the pit kills him`).toBe(1)
      expect(sim.lastDeath, `Super ${big}: a pit death`).toBe('pit')
      // Both lamps were taken on the way (165, 180), so the raised beetles hold their gates: gate 178 and
      // the bell gate 197 stand open on the death step (and the glass-case gates too, when their beetles
      // were raised), all of them cued.
      expect(doors[before].split('|'), `Super ${big}: the gates are still open on the death step`).toEqual(expect.arrayContaining(['178', '197']))
      expect(heard[before], `Super ${big}: death only on the pit step`).toEqual(['death'])
      step(key({ dir: 0 }))
      expect(doors[before + 1], `Super ${big}: shut on the switch step after`).toBe('')
      expect(heard[before + 1], `Super ${big}: the cued gates are silent on the reset`).toEqual([])
      for (const col of [123, 157, 178, 197]) {
        expect(sim.switches.doors.find((d) => d.x === col * TILE)!.shutF, `Super ${big}: no flash state on gate ${col}`).toBeUndefined()
      }
    }
  })

  it('beetleWaitWide is what saves the Super ride: with the setting off the same ride is pricked and Super drops to Small', () => {
    // Super walks to 184, waits 3 frames, hops with C at frame 6 and rides: with the level's setting the
    // raised beetle waits its 2 px wider box and he stays Super; without it the spikes come up on his box
    // at the beetle's tail and the hit drops him to Small.
    const { beetleWaitWide: _off, ...without } = flagRules(LEVEL_META as never)
    for (const [rules, staysSuper] of [[flagRules(LEVEL_META as never), true], [without, false]] as const) {
      const sim = createSim(map, NO_ASSISTS, rules)
      sim.echoRoom = 6
      applyRunStart(sim, map, { x: 161 * TILE, y: 14 * TILE - 14 })
      setTier(sim, 'super')
      const { go, hop, gearHop, ride } = route(sim)
      expect(go(1, 171)).toBe(true)
      expect(gearHop()).toBe(true)
      expect(hop(1, 20)).toBe(true)
      expect(go(1, 184)).toBe(true)
      for (let f = 0; f < 3; f++) stepSim(sim, key({ dir: 0 }))
      expect(hop(0, 14, 6)).toBe(true)
      expect(ride()).toBe(true)
      expect(sim.power, `beetleWaitWide ${staysSuper ? 'on' : 'off'}: power after the ride`).toBe(staysSuper ? 'super' : 'small')
    }
  })
})
