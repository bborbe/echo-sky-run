// The whole ghost presses a gear in 1-2, 1-3, 1-4, 2-2 and 2-4 (`wholeGhostPresses`), from real jumps: C at every frame of a
// jump on the spot under a gear. The frames that count here are those in which the plank misses the gear and the body holds it.

import { describe, expect, it } from 'vitest'
import { ECHO_BLINK_F, ECHO_LIFE_F, type Echo } from '../echo/echo.ts'
import { createSim, stepSim, type SimInput, type SimRules, type SimState } from '../game/sim.ts'
import { ghostPresses, switchOf, type Door, type EchoSwitch } from '../game/switches.ts'
import { PLAYER_W, SMALL_H, SUPER_H, TILE } from '../physics/constants.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { GATE_CREEP_PX, gateHangs, sluiceGates } from '../render/world.ts'
import { LEVEL_ROWS as ROWS_1_2, SWITCH as SWITCH_1_2 } from './level1-2.level.ts'
import { GUARD, LEVEL_ROWS as ROWS_1_3 } from './level1-3.level.ts'
import { LEVEL_ROWS as ROWS_1_4, SWITCH as SWITCH_1_4 } from './level1-4.level.ts'
import { gateRide } from './level1-4.moves.ts'
import { DOCK_ROW as DOCK_ROW_2_2, LEVEL_ROWS as ROWS_2_2 } from './level2-2.level.ts'
import { DOCK_ROW as DOCK_ROW_2_4, GATE as GATE_2_4, LEDGE_ROW as LEDGE_ROW_2_4, LEVEL_ROWS as ROWS_2_4 } from './level2-4.level.ts'
import { LEVEL_ROWS as ROWS_5_1 } from './level5-1.level.ts'
import { LEVEL_ROWS as ROWS_5_2 } from './level5-2.level.ts'
import { LEVEL_ROWS as ROWS_5_3 } from './level5-3.level.ts'
import { LEVEL_ROWS as ROWS_5_4 } from './level5-4.level.ts'
import { createRouteDriver, type RouteWaypoint } from './scripted-route.ts'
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

describe('the whole ghost presses the gear of 2-2 and lets Pip through', () => {
  const place = { level: '2-2', map: parseLevel(ROWS_2_2), gear: { col: 91, row: DOCK_ROW_2_2 - 3 } } as const
  const plankOnly: SimRules = { ...simRulesFor('2-2'), wholeGhostPresses: false }
  const gearOf = (sim: SimState) => sim.switches.switches.find((sw) => sw.x === place.gear.col * TILE && sw.y === place.gear.row * TILE)!
  const doorOf = (sim: SimState) => sim.switches.doors.find((door) => switchOf(sim.switches, door) === gearOf(sim))!
  const byBody = (sim: SimState): boolean => {
    const [echo] = sim.field.echoes
    const gear = gearOf(sim)
    return echo !== undefined && ghostPresses(gear, echo) && !ghostPresses({ ...gear, wholeGhost: false }, echo)
  }
  /** A full jump on the spot under the gear, C on frame `press`. */
  const jumpWithC = (h: number, press: number, rules: SimRules = simRulesFor('2-2')): SimState => {
    const sim = createSim(place.map, undefined, rules)
    sim.power = h === SUPER_H ? 'super' : 'small'
    sim.enemies.enemies.length = 0
    Object.assign(sim.player, { h, x: place.gear.col * TILE + (TILE - PLAYER_W) / 2, y: DOCK_ROW_2_2 * TILE - h, grounded: true })
    for (let f = 0; f <= press; f++) stepSim(sim, { ...IDLE, jump: f < 26, jumpPressed: f === 0, echoPressed: f === press })
    return sim
  }
  /** Off the Echo to the left, past the gear: he must not hold the gear himself (the crates stand to the right). */
  const stepAside = (sim: SimState): void => {
    for (let f = 0; f < 120; f++) stepSim(sim, { ...IDLE, left: sim.player.x > (place.gear.col - 2) * TILE })
  }
  /** Over the crates and past the gate, the way the level's own route goes. */
  const CROSS: readonly RouteWaypoint[] = [
    { dir: 'right', x: 91.9 * TILE, jump: true, holdF: 6, sprint: true, end: 'grounded' },
    { dir: 'right', x: 94.2 * TILE, jump: true, sprint: true, end: 'grounded' },
    { dir: 'right', x: 107 * TILE, stop: true, end: 'stop' },
  ]
  const cross = (sim: SimState): boolean => {
    for (let f = 0; f < 60 && !sim.player.grounded; f++) stepSim(sim, IDLE)
    const driver = createRouteDriver(CROSS)
    for (let f = 0; f < 400 && sim.deaths === 0; f++) {
      stepSim(sim, driver.input(sim))
      if (sim.player.x > 105 * TILE) return true
    }
    return false
  }

  it.each(SIZES)('with its body alone the gate opens and he gets through; with the plank alone it stays shut (%s)', (_, h) => {
    const presses = Array.from({ length: 42 }, (_, i) => i + 3).filter((press) => byBody(jumpWithC(h, press)))
    expect(presses.length).toBeGreaterThan(2)
    for (const press of presses) for (const whole of [true, false]) {
      const what = `C on frame ${press}, ${whole ? 'whole ghost' : 'plank only'}`
      const beside = jumpWithC(h, press, whole ? undefined : plankOnly)
      stepAside(beside)
      expect(beside.field.echoes, 'the Echo is still there').toHaveLength(1)
      expect(doorOf(beside).open, `beside the gear, ${what}`).toBe(whole)
      expect(cross(jumpWithC(h, press, whole ? undefined : plankOnly)), `through the gate, ${what}`).toBe(whole)
    }
  })

  /** A running jump from 86, C on frame `press`: the Echo keeps his pace and glides on to the crates under the gear. */
  const gliding = (h: number, press: number, rules: SimRules): { bodyFrames: number; firstBody: number; openFrames: number; openAtBody: boolean } => {
    const sim = createSim(place.map, undefined, rules)
    sim.power = h === SUPER_H ? 'super' : 'small'
    sim.enemies.enemies.length = 0
    Object.assign(sim.player, { h, x: 86 * TILE, y: DOCK_ROW_2_2 * TILE - h, grounded: true })
    let bodyFrames = 0
    let firstBody = -1
    let openFrames = 0
    let openAtBody = false
    for (let f = 0; f < 300; f++) {
      stepSim(sim, { ...IDLE, right: true, jump: f < 26, jumpPressed: f === 0, echoPressed: f === press })
      if (byBody(sim)) {
        bodyFrames++
        if (firstBody < 0) firstBody = f
      }
      if (doorOf(sim).open) openFrames++
      if (firstBody >= 0 && f === firstBody + 5) openAtBody = doorOf(sim).open
    }
    return { bodyFrames, firstBody, openFrames, openAtBody }
  }
  it.each(SIZES)('a moving Echo that glides on to the crates holds the gear by its body alone, and the gate stays open far longer than today (%s)', (_, h) => {
    for (const press of [4, 5, 6, 7]) {
      const whole = gliding(h, press, simRulesFor('2-2'))
      const plank = gliding(h, press, plankOnly)
      expect(whole.bodyFrames, `C on frame ${press}`).toBeGreaterThan(40)
      expect(whole.openAtBody, `the gate is open while the body holds it, C on frame ${press}`).toBe(true)
      expect(plank.firstBody, `the plank alone never reaches it, C on frame ${press}`).toBe(-1)
      expect(plank.openAtBody, `the gate is shut with the plank alone, C on frame ${press}`).toBe(false)
      expect(whole.openFrames - plank.openFrames, `open longer than today, C on frame ${press}`).toBeGreaterThanOrEqual(50)
    }
  })
})

describe('the whole ghost presses the gear of 2-4 and lets Pip through', () => {
  const place = { level: '2-4', map: parseLevel(ROWS_2_4), gear: { col: GATE_2_4.switchCol, row: GATE_2_4.switchRow } } as const
  const plankOnly: SimRules = { ...simRulesFor('2-4'), wholeGhostPresses: false }
  const gearOf = (sim: SimState) => sim.switches.switches.find((sw) => sw.x === place.gear.col * TILE && sw.y === place.gear.row * TILE)!
  const doorOf = (sim: SimState) => sim.switches.doors.find((door) => switchOf(sim.switches, door) === gearOf(sim))!
  const byBody = (sim: SimState): boolean => {
    const [echo] = sim.field.echoes
    const gear = gearOf(sim)
    return echo !== undefined && ghostPresses(gear, echo) && !ghostPresses({ ...gear, wholeGhost: false }, echo)
  }
  /**
   * The jump the level asks for: a full jump off the ledge holding right, C on frame `press`. The Echo glides over
   * the roof to the switch; he lands on the roof, walks left off it, drops to the dock and walks right through the gate.
   */
  const messenger = (h: number, press: number, rules: SimRules): { bodyFrames: number; openFrames: number; passedAt: number; openAtPass: boolean } => {
    const sim = createSim(place.map, undefined, rules)
    sim.power = h === SUPER_H ? 'super' : 'small'
    sim.enemies.enemies.length = 0
    Object.assign(sim.player, { h, x: GATE_2_4.ledgeEnd * TILE, y: LEDGE_ROW_2_4 * TILE - h, grounded: true })
    let phase: 'jump' | 'roof' | 'left' | 'fall' | 'right' = 'jump'
    let bodyFrames = 0
    let openFrames = 0
    let passedAt = -1
    let openAtPass = false
    for (let f = 0; f < 600 && sim.deaths === 0; f++) {
      const p = sim.player
      const feet = p.y + p.h
      if (phase === 'jump' && f > press) phase = 'roof'
      if (phase === 'roof' && p.grounded && feet === LEDGE_ROW_2_4 * TILE && p.x >= GATE_2_4.col * TILE) phase = 'left'
      if (phase === 'left' && p.x <= 99.25 * TILE) phase = 'fall'
      if (phase === 'fall' && p.grounded && feet === DOCK_ROW_2_4 * TILE) phase = 'right'
      const input: SimInput = f <= press
        ? { ...IDLE, right: true, jump: true, jumpPressed: f === 0, echoPressed: f === press }
        : { ...IDLE, right: phase === 'roof' || phase === 'right', left: phase === 'left' }
      stepSim(sim, input)
      if (byBody(sim)) bodyFrames++
      if (doorOf(sim).open) openFrames++
      if (passedAt < 0 && phase === 'right' && sim.player.x > (GATE_2_4.col + 1) * TILE && sim.player.y + sim.player.h === DOCK_ROW_2_4 * TILE) {
        passedAt = f
        openAtPass = doorOf(sim).open
      }
    }
    return { bodyFrames, openFrames, passedAt, openAtPass }
  }
  /** A quarter of the Echo's life — it must still be there when he walks through. Later frames throw it too late. */
  const ENOUGH = ECHO_LIFE_F / 4

  it.each(SIZES)('with its body alone the gate opens and he gets through; with the plank alone it stays shut (%s)', (_, h) => {
    const presses = Array.from({ length: 42 }, (_, i) => i + 3).filter((press) => messenger(h, press, simRulesFor('2-4')).bodyFrames >= ENOUGH)
    expect(presses.length).toBeGreaterThan(4)
    for (const press of presses) {
      const whole = messenger(h, press, simRulesFor('2-4'))
      const plank = messenger(h, press, plankOnly)
      expect(whole.passedAt, `he gets through, C on frame ${press}`).toBeGreaterThan(0)
      expect(whole.openAtPass, `the gate is open as he passes, C on frame ${press}`).toBe(true)
      expect(whole.openFrames, `open exactly while the body holds it, C on frame ${press}`).toBe(whole.bodyFrames)
      expect(plank.openFrames, `the plank alone never opens it, C on frame ${press}`).toBe(0)
      expect(plank.passedAt, `the plank alone never lets him through, C on frame ${press}`).toBe(-1)
    }
  })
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

// World 5 levels already let the whole Echo press (`echoRooms`), but the closing warning asked only the plank,
// so a gate held by the body opened without a warning creeping. The mark on the gear (`sw.wholeGhost`) is what
// the door and the warning both read; without it these tests are red (gateHangs returns the toe, 0).
describe('the World 5 gates warn before every closing, as the door does', () => {
  const WORLD5 = [
    { id: '5-1', map: parseLevel(ROWS_5_1) },
    { id: '5-2', map: parseLevel(ROWS_5_2) },
    { id: '5-3', map: parseLevel(ROWS_5_3) },
    { id: '5-4', map: parseLevel(ROWS_5_4) },
  ] as const
  /** An Echo whose body stands over the gear and whose plank hangs clear of it: the same boxes the door reads. */
  const bodyEcho = (sw: EchoSwitch): Echo => ({ x: sw.x - (32 - PLAYER_W) / 2, y: sw.y + sw.h + 4, w: 32, h: 4, ghostH: SMALL_H, life: 10 })
  const doorsOf = (map: ReturnType<typeof parseLevel>, id: string) => {
    const sim = createSim(map, undefined, simRulesFor(id))
    return sim.switches.switches.filter((sw) => sim.switches.doors.some((door) => switchOf(sim.switches, door) === sw))
  }

  it.each(WORLD5)('$id: every gate an Echo holds creeps in the Echo’s last second; a slime-only plate refuses the body', ({ id, map }) => {
    const held = doorsOf(map, id).filter((sw) => sw.slimeOnly !== true)
    if (held.length === 0) {
      expect(id, 'only 5-3 has no gate an Echo holds').toBe('5-3')
    }
    for (const which of held) {
      const sim = createSim(map, undefined, simRulesFor(id))
      const sw = sim.switches.switches.find((s) => s.x === which.x && s.y === which.y)!
      const door = sim.switches.doors.find((d) => switchOf(sim.switches, d) === sw)!
      const echo = bodyEcho(sw)
      expect(ghostPresses(sw, echo, true) && !ghostPresses({ ...sw, wholeGhost: false }, echo), `the body alone holds the gear at ${sw.x / TILE},${sw.y / TILE}`).toBe(true)
      sim.field.echoes = [{ ...echo }]
      stepSim(sim, IDLE)
      expect(door.open, `the door opens by the body alone at ${sw.x / TILE},${sw.y / TILE}`).toBe(true)
      const gate = sluiceGates(sim.switches.doors).find((g) => g.doors.includes(door))!
      const hung = gateHangs({ switches: sim.switches, player: sim.player, echoes: sim.field.echoes }, gate, 0)
      expect(hung, `the gate warns while the body holds it at ${sw.x / TILE},${sw.y / TILE}`).toBeGreaterThan(0)
    }
    // 5-4 step 3's plate answers only the Mirror-Slime: the same body boxes are refused, and its gate stays shut.
    const plates = doorsOf(map, id).filter((sw) => sw.slimeOnly === true)
    for (const which of plates) {
      const sim = createSim(map, undefined, simRulesFor(id))
      const sw = sim.switches.switches.find((s) => s.x === which.x && s.y === which.y)!
      const door = sim.switches.doors.find((d) => switchOf(sim.switches, d) === sw)!
      sim.field.echoes = [{ ...bodyEcho(sw) }]
      stepSim(sim, IDLE)
      expect(door.open, `an Echo on the slime-only plate at ${sw.x / TILE},${sw.y / TILE} leaves its gate shut`).toBe(false)
      expect(sim.plateRefused, `the body on the slime-only plate at ${sw.x / TILE},${sw.y / TILE} is refused`).toBe(true)
    }
  })
})
