// The whole ghost presses a gear in 1-2, 1-3 and 1-4 (`wholeGhostPresses`), from real jumps: C at every frame of a jump on the
// spot under a gear. The frames that count here are those in which the plank misses the gear and the body holds it.

import { describe, expect, it } from 'vitest'
import { ECHO_BLINK_F, ECHO_LIFE_F } from '../echo/echo.ts'
import { createSim, stepSim, type SimInput, type SimRules, type SimState } from '../game/sim.ts'
import { ghostPresses, switchOf, type Door } from '../game/switches.ts'
import { PLAYER_W, SMALL_H, SUPER_H, TILE } from '../physics/constants.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { GATE_CREEP_PX, gateHangs, sluiceGates } from '../render/world.ts'
import { LEVEL_ROWS as ROWS_1_2, SWITCH as SWITCH_1_2 } from './level1-2.level.ts'
import { GUARD, LEVEL_ROWS as ROWS_1_3 } from './level1-3.level.ts'
import { LEVEL_ROWS as ROWS_1_4, SWITCH as SWITCH_1_4 } from './level1-4.level.ts'
import { gateRide } from './level1-4.moves.ts'
import { simRulesFor } from './sim-rules.ts'

const IDLE: SimInput = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false }
const SIZES = [['small', SMALL_H], ['Super', SUPER_H]] as const
const GEARS = [
  { level: '1-2', map: parseLevel(ROWS_1_2), gear: SWITCH_1_2.cellar },
  { level: '1-4', map: parseLevel(ROWS_1_4), gear: SWITCH_1_4 },
] as const
type Place = (typeof GEARS)[number]

/** Pip on the floor under the gear, `aside` px beside its middle. */
function under({ level, map, gear }: Place, h: number, aside: number, rules: SimRules = simRulesFor(level)): SimState {
  const sim = createSim(map, undefined, rules)
  sim.power = h === SUPER_H ? 'super' : 'small'
  sim.enemies.enemies.length = 0
  const floor = map.tiles.findIndex((row, r) => r > gear.row && row[gear.col] === '#')
  Object.assign(sim.player, { h, x: gear.col * TILE + (TILE - PLAYER_W) / 2 + aside, y: floor * TILE - h, grounded: true })
  return sim
}

/** A full jump on the spot with C on frame `press`. */
function jumpWithC(sim: SimState, press: number): void {
  for (let f = 0; f <= press; f++) stepSim(sim, { ...IDLE, jump: f < 26, jumpPressed: f === 0, echoPressed: f === press })
}
/** Off the Echo to the right and down to the floor: he must not hold the gear himself, and on the Echo his body does. */
function stepAside(sim: SimState, { gear }: Place): void {
  for (let f = 0; f < 90; f++) stepSim(sim, { ...IDLE, right: sim.player.x < (gear.col + 2.5) * TILE })
}
const gearOf = (sim: SimState, { gear }: Place) => sim.switches.switches.find((sw) => sw.x === gear.col * TILE && sw.y === gear.row * TILE)!
const doorOf = (sim: SimState, place: Place): Door => sim.switches.doors.find((door) => switchOf(sim.switches, door) === gearOf(sim, place))!
/** The Echo holds the gear by its body alone. */
function byBody(sim: SimState, place: Place): boolean {
  const [echo] = sim.field.echoes
  const gear = gearOf(sim, place)
  return echo !== undefined && ghostPresses(gear, echo) && !ghostPresses({ ...gear, wholeGhost: false }, echo)
}

/** From the Echo through the gate, the way each level asks for it: 1-2 by running on, 1-4 by its lift. True when he is behind it. */
function cross(sim: SimState, place: Place): boolean {
  const gate = sluiceGates(sim.switches.doors).find((g) => g.doors.includes(doorOf(sim, place)))!
  const through = (): boolean => sim.player.x > gate.x + gate.w && sim.deaths === 0
  if (place.level === '1-2') {
    for (let f = 0; f < 200 && !through(); f++) stepSim(sim, { ...IDLE, right: true })
    return through()
  }
  const ride = gateRide(sim)
  for (let f = 0; f < 400 && !through(); f++) stepSim(sim, ride.next().value ?? { ...IDLE, right: true })
  return through()
}
/** Back to the spot under the gear, with a jump wherever something stops him. */
function back(sim: SimState, place: Place, h: number): boolean {
  const home = under(place, h, 0).player
  let hold = 0
  for (let f = 0; f < 900; f++) {
    const p = sim.player
    const off = home.x - p.x
    if (Math.abs(off) < 1 && p.grounded && Math.abs(p.vx) < 0.1 && Math.abs(p.y - home.y) < 1) return true
    const start = hold <= 0 && p.grounded && Math.abs(p.vx) < 0.1 && Math.abs(off) > 6
    hold = start ? 30 : hold - 1
    const pace = Math.min(2.25, Math.abs(off) / 8)
    stepSim(sim, { ...IDLE, left: off < 0 && p.vx > -pace, right: off > 0 && p.vx < pace, jump: hold > 0, jumpPressed: start })
  }
  return false
}

describe.each(GEARS)('a ghost that covers the gear of $level opens its gate', (place) => {
  for (const [who, h] of SIZES) {
    /** Every jump in which only the body holds the gear: how far aside he stands, and the frame of C. */
    const presses: [number, number][] = []
    for (const aside of [-8, 0, 8]) for (let press = 3; press <= 44; press++) {
      const sim = under(place, h, aside)
      jumpWithC(sim, press)
      if (byBody(sim, place)) presses.push([aside, press])
    }

    it(`with its body alone, where the plank alone leaves the gate shut (${who})`, () => {
      expect(presses.length).toBeGreaterThan(h === SUPER_H ? 20 : 8)
      for (const [aside, press] of presses) for (const whole of [true, false]) {
        const sim = under(place, h, aside, whole ? undefined : {})
        jumpWithC(sim, press)
        stepAside(sim, place)
        expect(sim.field.echoes, 'the Echo is still there').toHaveLength(1)
        expect(doorOf(sim, place).open, `${aside} aside, C on frame ${press}, ${whole ? 'whole ghost' : 'plank only'}`).toBe(whole)
      }
    })

    it(`and lets him through; when he waits too long it is shut, and the second try works (${who})`, () => {
      for (const [aside, press] of presses) {
        const what = `${aside} aside, C on frame ${press}`
        const sim = under(place, h, aside)
        jumpWithC(sim, press)
        const late = structuredClone(sim)
        expect(cross(sim, place), what).toBe(true)

        // He stands on his Echo until it is almost gone.
        for (let f = 0; f < ECHO_LIFE_F - 20; f++) stepSim(late, IDLE)
        expect(cross(late, place), `too late, ${what}`).toBe(false)
        expect(back(late, place, h), `back under the gear, ${what}`).toBe(true)
        expect(doorOf(late, place).open, `shut again, ${what}`).toBe(false)
        late.player.x += aside
        jumpWithC(late, press)
        expect(byBody(late, place), `the second press is by the body as well, ${what}`).toBe(true)
        expect(cross(late, place), `second try, ${what}`).toBe(true)
      }
    })

    it(`and warns before it shuts, every time (${who})`, () => {
      for (const [aside, press] of presses) {
        const sim = under(place, h, aside)
        jumpWithC(sim, press)
        stepAside(sim, place)
        const door = doorOf(sim, place)
        const gate = sluiceGates(sim.switches.doors).find((g) => g.doors.includes(door))!
        let warned = 0
        let hung = 0
        let before = 0
        for (let f = 0; f < ECHO_LIFE_F && door.open; f++) {
          hung = gateHangs({ switches: sim.switches, player: sim.player, echoes: sim.field.echoes }, gate, 0)
          expect(hung, 'it only ever comes down').toBeGreaterThanOrEqual(before)
          before = hung
          if (hung > 0) warned++
          stepSim(sim, IDLE)
        }
        expect(door.open, 'it did shut').toBe(false)
        // It creeps from the first frame of the ghost's blink on, and is as low as it gets when it falls.
        expect(warned, `${aside} aside, C on frame ${press}`).toBeGreaterThan(ECHO_BLINK_F - 10)
        expect(hung).toBeGreaterThan(GATE_CREEP_PX - 2)
      }
    })
  }
})

describe('a ghost that covers the gear of 1-3 opens its shutter', () => {
  const place = { level: '1-3', map: parseLevel(ROWS_1_3), gear: GUARD.gear } as const
  /** The jump of a fresh player: a run along the awning, a full jump off it at the gear, and C on frame `press` of the jump. */
  const jumpOff = (h: number, press: number, rules: SimRules = simRulesFor('1-3')): SimState => {
    const sim = createSim(place.map, undefined, rules)
    sim.power = h === SUPER_H ? 'super' : 'small'
    sim.enemies.enemies.length = 0
    Object.assign(sim.player, { h, x: 749, y: GUARD.cloth.row * TILE - h, grounded: true })
    for (let f = 0; f <= 31 + press; f++) stepSim(sim, { ...IDLE, right: true, jump: f >= 31, jumpPressed: f === 31, echoPressed: f === 31 + press })
    return sim
  }
  const holds = (sim: SimState): boolean => {
    const [echo] = sim.field.echoes
    const gear = sim.switches.switches.find((sw) => sw.x === GUARD.gear.col * TILE && sw.y === GUARD.gear.row * TILE)!
    return echo !== undefined && ghostPresses(gear, echo) && !ghostPresses({ ...gear, wholeGhost: false }, echo)
  }

  it.each(SIZES)('with its body alone, and he runs on through it; with the plank alone it stays shut (%s)', (_, h) => {
    const presses = Array.from({ length: 40 }, (_, i) => i + 3).filter((press) => holds(jumpOff(h, press)))
    expect(presses.length).toBeGreaterThan(2)
    for (const press of presses) for (const whole of [true, false]) {
      const sim = jumpOff(h, press, whole ? undefined : { ...simRulesFor('1-3'), wholeGhostPresses: false })
      for (let f = 0; f < 120; f++) stepSim(sim, { ...IDLE, right: true, jump: f < 26 - press })
      // Open, he stands in the shutter's doorway, before the step up behind it. Shut, it stops him before that.
      expect(sim.player.x > GUARD.shutter.col * TILE,`C on frame ${press} of the jump, ${whole ? 'whole ghost' : 'plank only'}`).toBe(whole)
    }
  })
})
