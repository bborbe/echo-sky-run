// The whole ghost presses a gear in 1-2, 1-3, 1-4, 2-2, 2-4 and 4-2 (`wholeGhostPresses`), from real jumps and real
// rides: the frames that count here are those in which the plank misses the gear and the body holds it.

import { describe, expect, it } from 'vitest'
import { ECHO_BLINK_F, ECHO_LIFE_F, type Echo } from '../echo/echo.ts'
import { overlaps } from '../game/enemies.ts'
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
import { LEVEL_ROWS as ROWS_4_2 } from './level4-2.level.ts'
import { level42RouteInputs } from './level4-2.route.ts'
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
/** The Echo holds the gear by its body alone: measured with the whole-ghost boxes themselves, not the mark on the gear. */
function byBody(sim: SimState, place: Place): boolean {
  const [echo] = sim.field.echoes
  const gear = gearOf(sim, place)
  return echo !== undefined && ghostPresses(gear, echo, true) && !ghostPresses({ ...gear, wholeGhost: false }, echo)
}

/** What a run's own contacts say about one gear's door this frame: the plank, the body alone, Pip on the gear, Pip in the doorway. */
interface Contacts {
  readonly open: boolean
  readonly plank: boolean
  readonly body: boolean
  readonly pip: boolean
  readonly inDoor: boolean
}
function contacts(sim: SimState, gear: EchoSwitch): Contacts {
  const door = sim.switches.doors.find((d) => switchOf(sim.switches, d) === gear)!
  const plank = sim.field.echoes.some((e) => ghostPresses({ ...gear, wholeGhost: false }, e))
  const whole = sim.field.echoes.some((e) => ghostPresses(gear, e, true))
  const p = { x: sim.player.x, y: sim.player.y, w: PLAYER_W, h: sim.player.h }
  return { open: door.open, plank, body: whole && !plank, pip: overlaps(p, gear), inDoor: overlaps(p, door) }
}
/** True when the run's own contacts hold its gate open this frame: the plank, the body where the rule lets it, Pip on the gear or in the doorway. */
function heldBy(c: Contacts, wholeGhost: boolean): boolean {
  return c.plank || c.pip || c.inDoor || (wholeGhost && c.body)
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
          hung = gateHangs({ switches: sim.switches, player: sim.player, echoes: sim.field.echoes, enemies: sim.enemies.enemies, echoRooms: sim.rules.echoRooms }, gate, 0)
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
    return echo !== undefined && ghostPresses(gear, echo, true) && !ghostPresses({ ...gear, wholeGhost: false }, echo)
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
  const gliding = (h: number, press: number, rules: SimRules): Contacts[] => {
    const sim = createSim(place.map, undefined, rules)
    sim.power = h === SUPER_H ? 'super' : 'small'
    sim.enemies.enemies.length = 0
    Object.assign(sim.player, { h, x: 86 * TILE, y: DOCK_ROW_2_2 * TILE - h, grounded: true })
    const frames: Contacts[] = []
    for (let f = 0; f < 300; f++) {
      stepSim(sim, { ...IDLE, right: true, jump: f < 26, jumpPressed: f === 0, echoPressed: f === press })
      frames.push(contacts(sim, gearOf(sim)))
    }
    return frames
  }
  it.each(SIZES)('a moving Echo that glides on to the crates holds the gear by its body alone, and the gate stays open far longer than today (%s)', (_, h) => {
    for (const press of [4, 5, 6, 7]) {
      const whole = gliding(h, press, simRulesFor('2-2'))
      const plank = gliding(h, press, plankOnly)
      expect(whole.filter((c) => c.body).length, `the body holds the gear, C on frame ${press}`).toBeGreaterThan(40)
      // Each run against its own contacts, frame by frame: the whole run's gate opens for the body too, the plank run's never.
      for (let f = 0; f < whole.length; f++) {
        const w = whole[f]!
        expect(w.open, `whole ghost, frame ${f}, C on frame ${press}`).toBe(heldBy(w, true))
        const p = plank[f]!
        expect(p.open, `plank only, frame ${f}, C on frame ${press}`).toBe(heldBy(p, false))
      }
      expect(whole.filter((c) => c.open).length - plank.filter((c) => c.open).length, `open longer than today, C on frame ${press}`).toBeGreaterThanOrEqual(50)
    }
  })
})

describe('the whole ghost presses the gear of 2-4 and lets Pip through', () => {
  const place = { level: '2-4', map: parseLevel(ROWS_2_4), gear: { col: GATE_2_4.switchCol, row: GATE_2_4.switchRow } } as const
  const plankOnly: SimRules = { ...simRulesFor('2-4'), wholeGhostPresses: false }
  const gearOf = (sim: SimState) => sim.switches.switches.find((sw) => sw.x === place.gear.col * TILE && sw.y === place.gear.row * TILE)!
  /**
   * The jump the level asks for: a full jump off the ledge holding right, C on frame `press`. The Echo glides over
   * the roof to the switch; he lands on the roof, walks left off it, drops to the dock and walks right through the gate.
   */
  const messenger = (h: number, press: number, rules: SimRules): { frames: Contacts[]; passedAt: number } => {
    const sim = createSim(place.map, undefined, rules)
    sim.power = h === SUPER_H ? 'super' : 'small'
    sim.enemies.enemies.length = 0
    Object.assign(sim.player, { h, x: GATE_2_4.ledgeEnd * TILE, y: LEDGE_ROW_2_4 * TILE - h, grounded: true })
    let phase: 'jump' | 'roof' | 'left' | 'fall' | 'right' = 'jump'
    const frames: Contacts[] = []
    let passedAt = -1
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
      frames.push(contacts(sim, gearOf(sim)))
      if (passedAt < 0 && phase === 'right' && sim.player.x > (GATE_2_4.col + 1) * TILE && sim.player.y + sim.player.h === DOCK_ROW_2_4 * TILE) passedAt = f
    }
    return { frames, passedAt }
  }
  /** A quarter of the Echo's life — it must still be there when he walks through. Later frames throw it too late. */
  const ENOUGH = ECHO_LIFE_F / 4

  it.each(SIZES)('with its body alone the gate opens and he gets through; with the plank alone it stays shut (%s)', (_, h) => {
    const runs = Array.from({ length: 42 }, (_, i) => i + 3).map((press) => [press, messenger(h, press, simRulesFor('2-4'))] as const)
    const presses = runs.filter(([, run]) => run.frames.filter((c) => c.body).length >= ENOUGH)
    expect(presses.length).toBeGreaterThan(4)
    for (const [press, whole] of presses) {
      const plank = messenger(h, press, plankOnly)
      expect(whole.passedAt, `he gets through, C on frame ${press}`).toBeGreaterThan(0)
      expect(whole.frames[whole.passedAt]!.open, `the gate is open as he passes, C on frame ${press}`).toBe(true)
      // Each run against its own contacts, frame by frame: the whole run's gate opens for the body too, the plank run's never.
      for (let f = 0; f < whole.frames.length; f++) {
        const w = whole.frames[f]!
        expect(w.open, `whole ghost, frame ${f}, C on frame ${press}`).toBe(heldBy(w, true))
        const p = plank.frames[f]!
        expect(p.open, `plank only, frame ${f}, C on frame ${press}`).toBe(heldBy(p, false))
      }
      expect(plank.frames.some((c) => c.open), `the plank alone never opens it, C on frame ${press}`).toBe(false)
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
    return echo !== undefined && ghostPresses(gear, echo, true) && !ghostPresses({ ...gear, wholeGhost: false }, echo)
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

// World 5 levels already let the whole Echo press (`echoRooms`), but the closing warning asked the gear with the
// plank alone, so a gate held by the body opened without a warning creeping. `gateHangs` now asks the gear with the
// room's own rule (`echoRooms`), and the warning is drawn in the Crown look and the plain rooms (gate-warning.test.ts).
describe('the World 5 gates warn before every closing, as the door does', () => {
  const WORLD5 = [
    { id: '5-1', map: parseLevel(ROWS_5_1) },
    { id: '5-2', map: parseLevel(ROWS_5_2) },
    { id: '5-3', map: parseLevel(ROWS_5_3) },
    { id: '5-4', map: parseLevel(ROWS_5_4) },
  ] as const
  /** An Echo whose body stands over the gear and whose plank hangs clear of it: the same boxes the door reads. */
  const bodyEcho = (sw: EchoSwitch, life = 10): Echo => ({ x: sw.x - (32 - PLAYER_W) / 2, y: sw.y + sw.h + 4, w: 32, h: 4, ghostH: SMALL_H, life })
  const gateOf = (sim: SimState, door: Door) => sluiceGates(sim.switches.doors).find((g) => g.doors.includes(door))!
  const warn = (sim: SimState, door: Door): number =>
    gateHangs({ switches: sim.switches, player: sim.player, echoes: sim.field.echoes, enemies: sim.enemies.enemies, echoRooms: sim.rules.echoRooms }, gateOf(sim, door), 0)

  it.each(WORLD5)('$id: every gate an Echo holds creeps in the Echo’s last second, and nothing else brings a warning', ({ id, map }) => {
    const first = createSim(map, undefined, simRulesFor(id))
    const held = first.switches.switches.filter((sw) => sw.slimeOnly !== true && first.switches.doors.some((door) => switchOf(first.switches, door) === sw))
    if (held.length === 0) {
      expect(id, 'only 5-3 has no gate an Echo holds').toBe('5-3')
    }
    for (const which of held) {
      const sim = createSim(map, undefined, simRulesFor(id))
      const sw = sim.switches.switches.find((s) => s.x === which.x && s.y === which.y)!
      const door = sim.switches.doors.find((d) => switchOf(sim.switches, d) === sw)!
      const where = `at ${sw.x / TILE},${sw.y / TILE}`
      // Physical contact, measured with the whole-ghost boxes themselves: the plank hangs clear of the gear.
      const echo = bodyEcho(sw)
      expect(ghostPresses(sw, echo, true) && !ghostPresses({ ...sw, wholeGhost: false }, echo), `the body alone holds the gear ${where}`).toBe(true)
      sim.field.echoes = [{ ...echo }]
      stepSim(sim, IDLE)
      expect(door.open, `the door opens by the body alone ${where}`).toBe(true)
      expect(warn(sim, door), `the gate warns while the body holds it ${where}`).toBeGreaterThan(0)
      // Before the blink the leaf is fully up: no warning.
      sim.field.echoes = [{ ...echo, life: ECHO_BLINK_F }]
      expect(warn(sim, door), `no warning before the blink ${where}`).toBe(0)
      // A later Echo that keeps the gate open: no warning while it lives.
      sim.field.echoes = [{ ...echo, life: 10 }, { ...echo, life: ECHO_BLINK_F + 20 }]
      expect(warn(sim, door), `a later Echo keeps the gate open ${where}`).toBe(0)
      // With both in their last second the longer-lived one sets the creep.
      sim.field.echoes = [{ ...echo, life: 20 }]
      const alone = warn(sim, door)
      sim.field.echoes = [{ ...echo, life: 10 }, { ...echo, life: 20 }]
      expect(warn(sim, door), `the longer-lived Echo sets the creep ${where}`).toBe(alone)
      expect(alone, `the creep is up in the last second ${where}`).toBeGreaterThan(0)
      // Nothing else brings a warning: Pip on the gear or in the doorway, a slime, a beetle or a chaser on the gear.
      sim.field.echoes = [{ ...echo }]
      const was = { x: sim.player.x, y: sim.player.y }
      Object.assign(sim.player, { x: sw.x, y: sw.y })
      expect(warn(sim, door), `Pip on the gear ${where}`).toBe(0)
      Object.assign(sim.player, { x: door.x, y: door.y + door.h - sim.player.h })
      expect(warn(sim, door), `Pip in the doorway ${where}`).toBe(0)
      Object.assign(sim.player, was)
      for (const kind of ['mirror-slime', 'royal-beetle', 'royal-chaser'] as const) {
        const enemy = sim.enemies.enemies.find((e) => e.kind === kind)
        if (enemy === undefined) continue
        const before = { x: enemy.x, y: enemy.y, slimeState: enemy.slimeState, royalState: enemy.royalState, chaserWay: enemy.chaserWay }
        Object.assign(enemy, { x: sw.x, y: sw.y, ...(kind === 'royal-beetle' ? { royalState: 'spiked' } : {}), ...(kind === 'royal-chaser' ? { chaserWay: 0 } : {}) })
        expect(warn(sim, door), `a ${kind} on the gear ${where}`).toBe(0)
        Object.assign(enemy, before)
      }
    }
    // 5-4 step 3's plate answers only the Mirror-Slime: the plate exists, the same body boxes are refused, its gate stays shut.
    const plates = first.switches.switches.filter((sw) => sw.slimeOnly === true)
    expect(plates.length, `${id} slime-only plates`).toBe(id === '5-4' ? 1 : 0)
    for (const which of plates) {
      const sim = createSim(map, undefined, simRulesFor(id))
      const sw = sim.switches.switches.find((s) => s.x === which.x && s.y === which.y)!
      const door = sim.switches.doors.find((d) => switchOf(sim.switches, d) === sw)!
      const where = `at ${sw.x / TILE},${sw.y / TILE}`
      sim.field.echoes = [{ ...bodyEcho(sw) }]
      stepSim(sim, IDLE)
      expect(door.open, `an Echo on the slime-only plate ${where} leaves its gate shut`).toBe(false)
      expect(sim.plateRefused, `the body on the slime-only plate ${where} is refused`).toBe(true)
      expect(warn(sim, door), `a shut gate shows no warning ${where}`).toBe(gateOf(sim, door).h)
    }
  })

  it('5-1: the latching gate warns only until Pip is past it, and stays open once the latch sets as the Echo fades', () => {
    const map = parseLevel(ROWS_5_1)
    const latch = createSim(map, undefined, simRulesFor('5-1')).switches.doors.find((d) => d.latches === true)!
    expect(latch, '5-1 has a latching gate').toBeDefined()
    /** Put Pip on the floor at `pipX`, hold the gear with a blinking Echo, and step through its expiry. */
    const run = (pipX: number): { blink: number; after: number; latched: boolean; open: boolean } => {
      const sim = createSim(map, undefined, simRulesFor('5-1'))
      sim.enemies.enemies.length = 0
      const door = sim.switches.doors.find((d) => d.latches === true)!
      const sw = switchOf(sim.switches, door)!
      const floor = map.tiles.findIndex((row, r) => r > Math.floor(door.y / TILE) && row[Math.floor(pipX / TILE)] === '#')
      Object.assign(sim.player, { x: pipX, y: floor * TILE - sim.player.h, grounded: true, vx: 0, vy: 0 })
      sim.field.echoes = [{ ...bodyEcho(sw, 12) }]
      for (let f = 0; f < 8; f++) stepSim(sim, IDLE)
      expect([door.open, sim.field.echoes[0]?.life], 'the Echo holds the gate open, blinking').toEqual([true, 4])
      const blink = warn(sim, door)
      while (sim.field.echoes.length > 0) stepSim(sim, IDLE)
      stepSim(sim, IDLE)
      return { blink, after: warn(sim, door), latched: door.latched, open: door.open }
    }
    // Past the gate's right edge: the latch sets the step the Echo fades, so no warning and the gate stays open.
    const past = run(latch.x + latch.w + 20)
    expect(past.blink, 'no warning once Pip is past the latching gate').toBe(0)
    expect([past.latched, past.open], 'the latch sets as the Echo fades and the gate stays open').toEqual([true, true])
    expect(past.after, 'no warning on the latched gate').toBe(0)
    // Before the gate: the latch cannot set, so the warning shows and the gate shuts with the Echo.
    const before = run(latch.x - 40)
    expect(before.blink, 'the warning shows while the gate depends on the Echo').toBeGreaterThan(0)
    expect([before.latched, before.open], 'no latch before the gate: it shuts').toEqual([false, false])
  })
})

// 4-2 The Spillway: its two gears (69,19) and (156,19) sit in a pocket that an updraft lifts a floating Echo into. As
// the Echo rises its body stands over the gear while its plank is still below it (14 frames for a small ghost, 26 for
// a Super one), so with `wholeGhostPresses` the gate opens on those frames too.
describe('the whole ghost presses the gears of 4-2 and lets Pip through', () => {
  const map = parseLevel(ROWS_4_2)
  const plankOnly: SimRules = { ...simRulesFor('4-2'), wholeGhostPresses: false }
  /** Both gears, and where an Echo floats in the stream below each pocket before the updraft lifts it. */
  const GEARS = [
    { col: 69, row: 19, pool: { col: 62.8, row: 23 } },
    { col: 156, row: 19, pool: { col: 148, row: 22 } },
  ] as const
  const gearOf = (sim: SimState, col: number, row: number) => sim.switches.switches.find((sw) => sw.x === col * TILE && sw.y === row * TILE)!
  const doorOf = (sim: SimState, col: number, row: number) => sim.switches.doors.find((d) => switchOf(sim.switches, d) === gearOf(sim, col, row))!

  /** A standing Echo whose body covers the gear while its plank hangs clear of it (the updraft column stays clear). */
  const standing = (col: number, row: number, h: number, rules: SimRules = simRulesFor('4-2')): SimState => {
    const sim = createSim(map, undefined, rules)
    sim.power = h === SUPER_H ? 'super' : 'small'
    sim.enemies.enemies.length = 0
    const gear = gearOf(sim, col, row)
    sim.field.echoes = [{ x: gear.x - 16, y: gear.y + 18, w: 32, h: 4, ghostH: h, life: ECHO_LIFE_F }]
    return sim
  }

  it.each(SIZES)('a standing Echo whose body covers each gear opens its gate; with the plank alone it stays shut (%s)', (_, h) => {
    for (const { col, row } of GEARS) {
      for (const whole of [true, false]) {
        const sim = standing(col, row, h, whole ? undefined : plankOnly)
        const gear = gearOf(sim, col, row)
        const door = doorOf(sim, col, row)
        const [echo] = sim.field.echoes
        expect(ghostPresses(gear, echo!, true) && !ghostPresses({ ...gear, wholeGhost: false }, echo!), `the body alone holds the gear at ${col},${row}`).toBe(true)
        stepSim(sim, IDLE)
        expect(sim.field.echoes, 'the Echo is still there').toHaveLength(1)
        expect(door.open, `the gate at ${col},${row}, ${whole ? 'whole ghost' : 'plank only'}`).toBe(whole)
      }
    }
  })

  it.each(SIZES)('near misses beside and below each gear leave the gate shut, and a pixel of the body opens it (%s)', (_, h) => {
    // Fixed expected door states, independent of ghostPresses: the body's box is e.x + 10 .. e.x + 22 wide and
    // e.y - h .. e.y tall; the gear is col*16 .. col*16 + 16 wide and row*16 .. row*16 + 16 tall.
    for (const { col, row } of GEARS) {
      const gx = col * TILE
      const gy = row * TILE
      const cases = [
        { name: 'beside the gear, the body ending where the gear begins', x: gx - 22, y: gy + 18, open: false },
        { name: 'below the gear, the body starting where the gear ends', x: gx - 16, y: gy + 16 + h, open: false },
        { name: 'one pixel of the body on the gear', x: gx - 21, y: gy + 18, open: true },
      ]
      for (const c of cases) {
        for (const whole of [true, false]) {
          const sim = createSim(map, undefined, whole ? simRulesFor('4-2') : plankOnly)
          sim.power = h === SUPER_H ? 'super' : 'small'
          sim.enemies.enemies.length = 0
          sim.field.echoes = [{ x: c.x, y: c.y, w: 32, h: 4, ghostH: h, life: ECHO_LIFE_F }]
          stepSim(sim, IDLE)
          expect(doorOf(sim, col, row).open, `${c.name} at ${col},${row}, ${whole ? 'whole ghost' : 'plank only'}`).toBe(whole && c.open)
        }
      }
    }
  })

  /** An Echo left floating in the stream below a pocket: the stream carries it to the wall, the updraft lifts it. */
  const lifted = (col: number, row: number, poolCol: number, poolRow: number, h: number, rules: SimRules): Contacts[] => {
    const sim = createSim(map, undefined, rules)
    sim.power = h === SUPER_H ? 'super' : 'small'
    sim.enemies.enemies.length = 0
    sim.field.echoes = [{ x: poolCol * TILE, y: poolRow * TILE, w: 32, h: 4, ghostH: h, life: ECHO_LIFE_F }]
    const frames: Contacts[] = []
    for (let f = 0; f < 240; f++) {
      stepSim(sim, IDLE)
      frames.push(contacts(sim, gearOf(sim, col, row)))
    }
    return frames
  }

  it.each(SIZES)('the Echo the stream carries and the updraft lifts holds each gear by its body, frame by frame against its own contacts (%s)', (_, h) => {
    for (const { col, row, pool } of GEARS) {
      const whole = lifted(col, row, pool.col, pool.row, h, simRulesFor('4-2'))
      const plank = lifted(col, row, pool.col, pool.row, h, plankOnly)
      expect(whole.filter((c) => c.body).length, `the body alone holds the gear at ${col},${row}`).toBe(h)
      expect(whole.filter((c) => c.plank).length, `the plank reaches the gear too, later, at ${col},${row}`).toBeGreaterThan(50)
      for (let f = 0; f < whole.length; f++) {
        const w = whole[f]!
        expect(w.open, `whole ghost, frame ${f}, gear ${col},${row}`).toBe(heldBy(w, true))
        const p = plank[f]!
        expect(p.open, `plank only, frame ${f}, gear ${col},${row}`).toBe(heldBy(p, false))
      }
      // The gate opens on the first frame the body covers the gear; the plank alone opens it only once the plank arrives.
      const firstOpenWhole = whole.findIndex((c) => c.open)
      const firstOpenPlank = plank.findIndex((c) => c.open)
      expect(firstOpenWhole, `the gate opens with the body at ${col},${row}`).toBe(whole.findIndex((c) => c.body))
      expect(firstOpenPlank, `the plank alone opens it when the plank arrives at ${col},${row}`).toBe(plank.findIndex((c) => c.plank))
      expect(firstOpenPlank - firstOpenWhole, `the gate opens ${h} frames sooner at ${col},${row}`).toBe(h)
    }
  })

  it('the level’s own careful route: each run against its own contacts; the plank-only replay of the same inputs never passes the second gate', () => {
    const inputs = level42RouteInputs()
    const runs = [true, false].map((whole) => {
      const sim = createSim(map, undefined, whole ? simRulesFor('4-2') : plankOnly)
      const gears = GEARS.map(({ col, row }) => ({ gear: gearOf(sim, col, row), door: doorOf(sim, col, row) }))
      const frames: Contacts[][] = gears.map(() => [])
      const passed = gears.map(() => -1)
      inputs.forEach((input, f) => {
        stepSim(sim, input)
        gears.forEach(({ gear, door }, i) => {
          frames[i]!.push(contacts(sim, gear))
          if (passed[i]! < 0 && sim.player.x > door.x + door.w) passed[i] = f
        })
      })
      return { whole, frames, passed, won: sim.goalReached }
    })
    const whole = runs[0]!
    const plank = runs[1]!
    for (let i = 0; i < GEARS.length; i++) {
      expect(whole.frames[i]!.filter((c) => c.body).length, `the route's Echo holds the gear (${GEARS[i]!.col},${GEARS[i]!.row}) by its body`).toBeGreaterThan(0)
      for (let f = 0; f < whole.frames[i]!.length; f++) {
        const w = whole.frames[i]![f]!
        expect(w.open, `whole ghost, frame ${f}, gear ${i}`).toBe(heldBy(w, true))
        const p = plank.frames[i]![f]!
        expect(p.open, `plank only, frame ${f}, gear ${i}`).toBe(heldBy(p, false))
      }
    }
    expect(whole.passed.every((at) => at > 0), 'the route passes both gates with the whole ghost').toBe(true)
    expect(whole.won, 'the route reaches the goal').toBe(true)
    expect(plank.passed[0], 'the plank-only replay passes the first gate, later').toBeGreaterThan(whole.passed[0]!)
    expect(plank.passed[1], 'the plank-only replay of the same inputs never passes the second gate').toBe(-1)
    expect(plank.won).toBe(false)
  })

  it('an Echo moved by the fan over the pit presses no gear and opens nothing, with or without the rule', () => {
    for (const whole of [true, false]) {
      const sim = createSim(map, undefined, whole ? simRulesFor('4-2') : plankOnly)
      sim.enemies.enemies.length = 0
      // In the fan's air over the pit (cols 127..138, rows 16..21): the fan blows it back and forth, far from any gear.
      sim.field.echoes = [{ x: 127 * TILE, y: 17 * TILE, w: 32, h: 4, ghostH: SMALL_H, life: ECHO_LIFE_F }]
      let opened = 0
      let moved = 0
      let last = sim.field.echoes[0]!.x
      for (let f = 0; f < 200; f++) {
        stepSim(sim, IDLE)
        const echo = sim.field.echoes[0]
        if (echo !== undefined && echo.x !== last) {
          moved++
          last = echo.x
        }
        if (sim.switches.doors.some((d) => d.open)) opened++
      }
      expect(moved, 'the fan moves the Echo').toBeGreaterThan(20)
      expect(opened, 'no gate opens for an Echo in the fan’s air').toBe(0)
    }
  })
})
