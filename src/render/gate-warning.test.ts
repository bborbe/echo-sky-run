// The closing warning as it is drawn, through the real painters: the Crown of Hours' own look (5-1, 5-2, 5-4, the
// gallery hatch included), the plain rooms' look (test-5-4) and Tempest Works' own look (4-2, 4-4). Each case steps
// the sim through the Echo's whole life at the gear: the gate open with its leaf up before the blink, the leaf
// creeping from the top of the doorway in the last second (never more than GATE_CREEP_PX rows, the hatch over its
// full width, Tempest Works' lit sign plate riding down whole with its bars — every Echo gate by door, in 4-2 held by
// the ghost's body alone), and the shut picture the frame the Echo is gone.

import { beforeAll, describe, expect, it } from 'vitest'
import { ECHO_BLINK_F, ECHO_LIFE_F, type Echo } from '../echo/echo.ts'
import { createEnemy } from '../game/enemies.ts'
import { createSim, stepSim, type SimInput, type SimRules, type SimState } from '../game/sim.ts'
import { ghostPresses, switchOf, type EchoSwitch } from '../game/switches.ts'
import { SMALL_H } from '../physics/constants.ts'
import { parseLevel, type TileMap } from '../physics/tilemap.ts'
import { LEVEL_ROWS as ROWS_4_2 } from '../levels/level4-2.level.ts'
import { LEVEL_ROWS as ROWS_4_4 } from '../levels/level4-4.level.ts'
import { LEVEL_ROWS as ROWS_5_1 } from '../levels/level5-1.level.ts'
import { LEVEL_ROWS as ROWS_5_2 } from '../levels/level5-2.level.ts'
import { LEVEL_ROWS as ROWS_5_4 } from '../levels/level5-4.level.ts'
import { LEVEL_META as META_T54, LEVEL_ROWS as ROWS_T54 } from '../levels/test/test-5-4.level.ts'
import { flagRules } from '../levels/level-rules.ts'
import { simRulesFor } from '../levels/sim-rules.ts'
import { INK } from './art/palette.ts'
import { Juice } from './juice.ts'
import { installPixelCanvas, Pixels } from './pixel-canvas.ts'
import { painterForLevel } from './painters.ts'
import { GATE_CREEP_PX, WorldPainter, type WorldState } from './world.ts'

const VIEW_W = 398
const VIEW_H = 224
const IDLE: SimInput = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false }

/** The fields the painter reads for a Crown or plain room, from a real sim. */
function stateOf(sim: SimState): WorldState {
  return {
    map: sim.map,
    player: sim.player,
    prevX: sim.player.x,
    prevY: sim.player.y,
    echoes: sim.field.echoes,
    enemies: sim.enemies.enemies,
    mushrooms: sim.powers.mushrooms,
    switches: sim.switches,
    nimbus: sim.nimbus,
    props: sim.props,
    frames: sim.frames,
    usedBlocks: sim.usedBlocks,
    tick: 0,
    alpha: 1,
    power: sim.power,
    invuln: 0,
    checkpointClaimed: false,
    respawnX: 0,
    pose: 'idle',
    poseFrame: 0,
    facing: 1,
    juice: new Juice(),
    echoesLeft: sim.echoesLeft,
    echoLimit: 1,
    echoRooms: sim.rules.echoRooms,
    echoFlashF: 0,
    echoRelightF: -1,
    lampGhost: 'home',
    lampGhosts: [],
    echoRoom: 0,
    timedDoors: sim.timedDoors,
    walls: sim.walls,
    pendulums: sim.pendulums,
    cargo: sim.cargo.cargo,
    relicCoins: sim.relicCoins,
  } as unknown as WorldState
}

interface Gate {
  readonly id: string
  readonly map: TileMap
  readonly rules: SimRules
  readonly painter: () => WorldPainter
  /** How wide the frame's jambs are on each side of the doorway: the creep covers the opening between them. */
  readonly jamb: number
  /** Where the plank's left edge sits relative to the gear: clear of the updraft column in 4-2's pockets. */
  readonly holdDx: number
}

const CROWN = (id: string, rows: readonly string[]): Gate => ({ id, map: parseLevel(rows), rules: simRulesFor(id), painter: () => painterForLevel(id), jamb: 3, holdDx: -8 })
const TEMPEST = (id: string, rows: readonly string[]): Gate => ({ id, map: parseLevel(rows), rules: simRulesFor(id), painter: () => painterForLevel(id), jamb: 4, holdDx: -16 })
const GATES: readonly Gate[] = [
  CROWN('5-1', ROWS_5_1),
  CROWN('5-2', ROWS_5_2),
  CROWN('5-4', ROWS_5_4),
  { id: 'test-5-4', map: parseLevel(ROWS_T54), rules: flagRules(META_T54 as never), painter: () => new WorldPainter(INK), jamb: 3, holdDx: -8 },
]
interface TempestGate extends Gate {
  /** Which of the level's Echo doors this is: the doors the sim makes from the level's 'D' tiles, in order. */
  readonly doorIndex: number
  /** The contact is the ghost's body alone, the plank lying clear below the gear (4-2's whole-ghost rule). */
  readonly bodyOnly: boolean
}

/** One case for every Echo gate door of a Tempest Works level: both gates of 4-2 and the gate of 4-4. */
function tempestGates(id: string, rows: readonly string[], bodyOnly: boolean): TempestGate[] {
  const doors = rows.reduce((n, row) => n + [...row].filter((ch) => ch === 'D').length, 0)
  return Array.from({ length: doors }, (_, doorIndex) => ({ ...TEMPEST(id, rows), id: `${id} gate ${doorIndex + 1}`, doorIndex, bodyOnly }))
}
const TEMPEST_GATES: readonly TempestGate[] = [...tempestGates('4-2', ROWS_4_2, true), ...tempestGates('4-4', ROWS_4_4, false)]

/** An Echo whose plank lies across the gear: it holds the gate in every level, and stays where it is put. */
const holdEcho = (sw: EchoSwitch, life: number, dx = -8): Echo => ({ x: sw.x + dx, y: sw.y + 8, w: 32, h: 4, life })

/** One painter per gate, as the game keeps it: a new one bakes the room again on its first picture. */
const painters = new WeakMap<Gate, WorldPainter>()

function paint(gate: Gate, sim: SimState, camX: number, camY: number): Pixels {
  let painter = painters.get(gate)
  if (painter === undefined) {
    painter = gate.painter()
    painters.set(gate, painter)
  }
  const px = new Pixels(VIEW_W, VIEW_H)
  painter.draw(px.ctx, VIEW_W, camX, camY, stateOf(sim))
  return px
}

/** Pixels that differ inside a box on screen, with the rows and columns they span. */
function changed(a: Pixels, b: Pixels, box: { x: number; y: number; w: number; h: number }): { count: number; rows: number[]; cols: number[] } {
  const rows = new Set<number>()
  const cols = new Set<number>()
  let count = 0
  for (let y = box.y; y < box.y + box.h; y++) {
    for (let x = box.x; x < box.x + box.w; x++) {
      if (a.at(x, y) === b.at(x, y)) continue
      count++
      rows.add(y)
      cols.add(x)
    }
  }
  return { count, rows: [...rows].sort((p, q) => p - q), cols: [...cols].sort((p, q) => p - q) }
}

/** Step the sim until the Echo has `life` frames left; it must still be there. */
function stepToLife(sim: SimState, life: number): void {
  while (sim.field.echoes.length > 0 && sim.field.echoes[0]!.life > life) stepSim(sim, IDLE)
  expect(sim.field.echoes[0]?.life, `the Echo still holds the gear at life ${life}`).toBe(life)
}

/** True when the `w` by `h` patch at (ax, ay) of `a` is pixel for pixel the patch at (bx, by) of `b`. */
function samePatch(a: Pixels, ax: number, ay: number, b: Pixels, bx: number, by: number, w: number, h: number): boolean {
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (a.at(ax + x, ay + y) !== b.at(bx + x, by + y)) return false
  return true
}

/** The sign plate a Tempest Works gate carries: 11 px square, at 3 px from the door's left edge. */
const SIGN_PLATE = 11
const PLATE_DX = 3

describe('the closing warning is drawn at the Echo gates', () => {
  beforeAll(() => {
    installPixelCanvas()
  })

  it.each(GATES.map((gate) => [gate.id, gate] as const))('%s: stepped through the Echo’s life, the leaf creeps from the top of the doorway and the shut picture follows', (_, gate) => {
    const sim = createSim(gate.map, undefined, gate.rules)
    sim.enemies.enemies.length = 0
    const sw = sim.switches.switches.find((s) => s.slimeOnly !== true && sim.switches.doors.some((d) => switchOf(sim.switches, d) === s))!
    const door = sim.switches.doors.find((d) => switchOf(sim.switches, d) === sw)!
    const camX = Math.max(0, door.x - 150)
    const camY = Math.max(0, door.y - 100)
    const box = { x: door.x - camX, y: door.y - camY, w: door.w, h: door.h }
    // The Echo already on its gear just before the blink (no walk of its whole life from the room's start): the
    // first frame opens the door and the leaf is still fully up.
    sim.field.echoes = [holdEcho(sw, ECHO_BLINK_F + 21, gate.holdDx)]
    stepToLife(sim, ECHO_BLINK_F + 20)
    expect(door.open, 'the Echo holds the door open').toBe(true)
    const open = paint(gate, sim, camX, camY)
    // In the last second the leaf comes down from the top of the doorway, row by row, across the doorway's opening
    // (the frame's jambs on both sides are the same in both pictures).
    for (const life of [40, 10, 1]) {
      stepToLife(sim, life)
      expect(door.open, `the door is still open at life ${life}`).toBe(true)
      const c = changed(paint(gate, sim, camX, camY), open, box)
      const want = Math.round(GATE_CREEP_PX * (1 - life / ECHO_BLINK_F))
      expect(c.rows.length, `rows of leaf at life ${life}`).toBe(want)
      expect(c.rows.length, `never more than ${GATE_CREEP_PX} px at life ${life}`).toBeLessThanOrEqual(GATE_CREEP_PX)
      expect(c.rows[0], `the leaf starts at the top of the doorway at life ${life}`).toBe(box.y)
      expect(c.rows[c.rows.length - 1], `the rows are the top ${want} of the doorway at life ${life}`).toBe(box.y + want - 1)
      expect([c.cols[0], c.cols[c.cols.length - 1]], `the leaf spans the opening at life ${life}`).toEqual([box.x + gate.jamb, box.x + box.w - 1 - gate.jamb])
    }
    // The Echo expires: the door shuts and the gate is drawn as its shut picture, not a creeping open one.
    while (sim.field.echoes.length > 0) stepSim(sim, IDLE)
    expect(door.open, 'the door shuts when the Echo is gone').toBe(false)
    const shut = paint(gate, sim, camX, camY)
    const shutRef = createSim(gate.map, undefined, gate.rules)
    shutRef.enemies.enemies.length = 0
    const ref = paint(gate, shutRef, camX, camY)
    expect(changed(shut, ref, box).count, 'the shut picture the frame the Echo is gone').toBe(0)
    expect(changed(shut, open, box).count, 'the shut gate differs from the open one').toBeGreaterThan(0)
  }, 30_000)

  it('5-1: the gallery hatch creeps over its full width, the shut hatch following the expiry', () => {
    const gate = GATES[0]!
    const sim = createSim(gate.map, undefined, gate.rules)
    sim.enemies.enemies.length = 0
    const hatch = sim.switches.doors.filter((d) => d.y === 12 * 16 && d.x >= 201 * 16 && d.x < 204 * 16)
    expect(hatch, 'the gallery hatch is three doors side by side').toHaveLength(3)
    const sw = switchOf(sim.switches, hatch[0]!)!
    const camX = 201 * 16 - 150
    const camY = 12 * 16 - 100
    const box = { x: 201 * 16 - camX, y: 12 * 16 - camY, w: 48, h: 48 }
    sim.field.echoes = [holdEcho(sw, ECHO_LIFE_F)]
    stepToLife(sim, ECHO_BLINK_F + 20)
    expect(hatch.every((d) => d.open), 'the Echo holds the hatch open').toBe(true)
    const open = paint(gate, sim, camX, camY)
    stepToLife(sim, 10)
    const c = changed(paint(gate, sim, camX, camY), open, box)
    const want = Math.round(GATE_CREEP_PX * (1 - 10 / ECHO_BLINK_F))
    expect(c.rows.length, 'the leaves come down from the top').toBe(want)
    expect(c.rows[0]).toBe(box.y)
    expect(c.rows.length).toBeLessThanOrEqual(GATE_CREEP_PX)
    // Every one of the three tiles of the hatch shows its leaf (the outer frame pixels stay the same).
    for (let i = 0; i < 3; i++) {
      expect(c.cols.some((x) => x >= box.x + i * 16 && x < box.x + (i + 1) * 16), `the leaf in tile ${i} of the hatch`).toBe(true)
    }
    expect([c.cols[0], c.cols[c.cols.length - 1]], 'the leaves span the hatch from side to side').toEqual([box.x + 1, box.x + box.w - 2])
    while (sim.field.echoes.length > 0) stepSim(sim, IDLE)
    expect(hatch.every((d) => !d.open), 'the hatch shuts when the Echo is gone').toBe(true)
    const shutRef = createSim(gate.map, undefined, gate.rules)
    shutRef.enemies.enemies.length = 0
    expect(changed(paint(gate, sim, camX, camY), paint(gate, shutRef, camX, camY), box).count, 'the shut hatch the frame the Echo is gone').toBe(0)
  }, 30_000)

  it('5-4: the slime-only plate is not an Echo-held gate and never creeps', () => {
    const gate = GATES[2]!
    const sim = createSim(gate.map, undefined, gate.rules)
    const sw = sim.switches.switches.find((s) => s.slimeOnly === true)!
    const door = sim.switches.doors.find((d) => switchOf(sim.switches, d) === sw)!
    const camX = Math.max(0, door.x - 150)
    const camY = Math.max(0, door.y - 100)
    const box = { x: door.x - camX, y: door.y - camY, w: door.w, h: door.h }
    // An Echo in its last second over the slime-only plate: the plate refuses it and its gate stays shut.
    sim.field.echoes = [holdEcho(sw, 11)]
    stepSim(sim, IDLE)
    expect(sim.field.echoes[0]?.life).toBe(10)
    expect(sim.plateRefused, 'the plate refuses the Echo').toBe(true)
    expect(door.open, 'an Echo on the slime-only plate leaves its gate shut').toBe(false)
    // Held open by the slime itself, with an Echo over the plate in its last second: the gate does not creep.
    const slime = sim.enemies.enemies.find((e) => e.kind === 'mirror-slime')
    expect(slime, '5-4 has its Mirror-Slime').toBeDefined()
    Object.assign(slime!, { x: sw.x, y: sw.y })
    stepSim(sim, IDLE)
    expect(door.open, 'the slime holds the slime-only plate').toBe(true)
    const held = paint(gate, sim, camX, camY)
    sim.field.echoes = [holdEcho(sw, 1)]
    expect(changed(paint(gate, sim, camX, camY), held, box).count, 'a slime-only plate gives no warning').toBe(0)
  }, 30_000)

  it.each(TEMPEST_GATES.map((gate) => [gate.id, gate] as const))('%s: Tempest Works’ Echo gate lowers its bars with the lit sign plate riding down whole, and shows no warning when Pip or an enemy holds it', (_, gate) => {
    const sim = createSim(gate.map, undefined, gate.rules)
    sim.enemies.enemies.length = 0
    const door = sim.switches.doors[gate.doorIndex]!
    const sw = switchOf(sim.switches, door)
    expect(sw, 'the door is an Echo gate').not.toBeNull()
    expect(sw!.slimeOnly, 'not a slime-only plate').not.toBe(true)
    const camX = Math.max(0, door.x - 150)
    const camY = Math.max(0, door.y - 100)
    const box = { x: door.x - camX, y: door.y - camY, w: door.w, h: door.h }
    // The closed gate, painted once with the same painter before the Echo is put on its gear: the painter has drawn
    // the room and its shut gate, the picture the expiry must return to and the bars are measured against.
    const shut = paint(gate, sim, camX, camY)
    expect(door.open, 'the gate stands shut before the Echo is put on its gear').toBe(false)
    // The Echo on its gear just before the blink (no walk of its whole life from the room's start): the first frame
    // opens the door and the leaf is still fully up. In 4-2 the contact is the ghost's body alone, as the level's own
    // whole-ghost rule allows (its plank lies clear below the gear); in 4-4 it is the plank.
    const echo = (life: number): Echo => gate.bodyOnly
      ? { x: sw!.x - 16, y: sw!.y + 18, w: 32, h: 4, ghostH: SMALL_H, life }
      : holdEcho(sw!, life, gate.holdDx)
    const holdsByBody = (e: Echo): boolean => ghostPresses(sw!, e, true)
    const holdsByPlank = (e: Echo): boolean => ghostPresses({ ...sw!, wholeGhost: false }, e)
    sim.field.echoes = [echo(ECHO_BLINK_F + 21)]
    stepToLife(sim, ECHO_BLINK_F + 20)
    expect(door.open, 'the Echo holds the door open').toBe(true)
    expect(holdsByBody(sim.field.echoes[0]!), 'the Echo holds the gear').toBe(true)
    expect(holdsByPlank(sim.field.echoes[0]!), gate.bodyOnly ? 'only the body holds the gear: the plank lies clear below it' : 'the plank lies across the gear').toBe(!gate.bodyOnly)
    const open = paint(gate, sim, camX, camY)
    // Hang 0 is the plain open gate, as with no warning at all: the same picture as a gate that stands open on its own.
    const ref = createSim(gate.map, undefined, gate.rules)
    ref.enemies.enemies.length = 0
    ref.switches.doors[gate.doorIndex]!.open = true
    expect(changed(open, paint(gate, ref, camX, camY), box).count, 'with no creep the gate is the plain open gate').toBe(0)
    // In the last second the shut gate's bars come down from the top of the doorway, and the lit sign plate rides down
    // with them (at y + hang), drawn last: whole and readable, never cut by the bars.
    for (const life of [40, 32, 10, 1]) {
      stepToLife(sim, life)
      expect(door.open, `the door is still open at life ${life}`).toBe(true)
      expect(holdsByBody(sim.field.echoes[0]!), `the Echo still holds the gear at life ${life}`).toBe(true)
      expect(holdsByPlank(sim.field.echoes[0]!), `the contact kind at life ${life}`).toBe(!gate.bodyOnly)
      const pic = paint(gate, sim, camX, camY)
      const want = Math.round(GATE_CREEP_PX * (1 - life / ECHO_BLINK_F))
      expect(want, `the hang at life ${life}`).toBeLessThanOrEqual(GATE_CREEP_PX)
      // The whole bar region above the sign — every row and column of it — is the shut gate's own top crop: a gap
      // under a thin stripe cannot hide there.
      expect(samePatch(pic, box.x, box.y, shut, box.x, box.y, box.w, want), `the bars above the sign are the shut gate's own top ${want} px at life ${life}`).toBe(true)
      // The plate has moved down by the hang and is the same whole lit plate as at the lintel: drawn after the bars.
      expect(samePatch(pic, box.x + PLATE_DX, box.y + want, open, box.x + PLATE_DX, box.y, SIGN_PLATE, SIGN_PLATE), `the plate rides whole at y + ${want} (life ${life})`).toBe(true)
      const c = changed(pic, open, box)
      expect(c.rows[0], `the warning starts at the top of the doorway at life ${life}`).toBe(box.y)
      expect(c.rows[c.rows.length - 1], `the plate's foot is the bottom of the warning at life ${life}`).toBe(box.y + want + SIGN_PLATE - 1)
      expect(samePatch(pic, box.x + PLATE_DX, box.y, open, box.x + PLATE_DX, box.y, SIGN_PLATE, SIGN_PLATE), `the plate no longer sits at the lintel at life ${life}`).toBe(false)
    }
    // Pip on the gear holds the gate himself: no warning. So does an enemy on the gear (a raised Royal Beetle: neither
    // level has one of its own).
    const was = { x: sim.player.x, y: sim.player.y }
    Object.assign(sim.player, { x: sw!.x, y: sw!.y })
    expect(changed(paint(gate, sim, camX, camY), open, box).count, 'Pip on the gear: no warning').toBe(0)
    Object.assign(sim.player, was)
    const enemy = createEnemy('royal-beetle', sw!.x, sw!.y)
    enemy.royalState = 'spiked'
    sim.enemies.enemies.push(enemy)
    expect(changed(paint(gate, sim, camX, camY), open, box).count, 'an enemy on the gear: no warning').toBe(0)
    sim.enemies.enemies.pop()
    // The Echo expires: the door shuts and the gate is the same shut picture as before the Echo was put on its gear.
    while (sim.field.echoes.length > 0) stepSim(sim, IDLE)
    expect(door.open, 'the door shuts when the Echo is gone').toBe(false)
    const after = paint(gate, sim, camX, camY)
    expect(changed(after, shut, box).count, 'the shut picture the frame the Echo is gone, the gate as it was before the Echo').toBe(0)
    expect(changed(shut, open, box).count, 'the shut gate differs from the open one').toBeGreaterThan(0)
  }, 30_000)
})
