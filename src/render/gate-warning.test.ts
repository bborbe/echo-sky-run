// The World 5 closing warning as it is drawn, through the real painters: the Crown of Hours' own look (5-1, 5-2, 5-4,
// the gallery hatch included) and the plain rooms' look (the test rooms). In the last second of the Echo that holds
// the gate the leaf sinks into the open doorway, up to GATE_CREEP_PX; before the blink, and while something else holds
// the gate (a later Echo, Pip), the gate is drawn exactly as with no warning at all.

import { beforeAll, describe, expect, it } from 'vitest'
import { ECHO_BLINK_F, type Echo } from '../echo/echo.ts'
import { createSim, type SimRules, type SimState } from '../game/sim.ts'
import { ghostPresses, switchOf, type Door, type EchoSwitch } from '../game/switches.ts'
import { PLAYER_W, SMALL_H, TILE } from '../physics/constants.ts'
import { parseLevel, type TileMap } from '../physics/tilemap.ts'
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
}

const CROWN = (id: string, rows: readonly string[]): Gate => ({ id, map: parseLevel(rows), rules: simRulesFor(id), painter: () => painterForLevel(id) })
const GATES: readonly Gate[] = [
  CROWN('5-1', ROWS_5_1),
  CROWN('5-2', ROWS_5_2),
  CROWN('5-4', ROWS_5_4),
  { id: 'test-5-4', map: parseLevel(ROWS_T54), rules: flagRules(META_T54 as never), painter: () => new WorldPainter(INK) },
]

/** An Echo whose body stands over the gear and whose plank hangs clear of it. */
const bodyEcho = (sw: EchoSwitch, life: number): Echo => ({ x: sw.x - (32 - PLAYER_W) / 2, y: sw.y + sw.h + 4, w: 32, h: 4, ghostH: SMALL_H, life })

function paint(gate: Gate, sim: SimState, camX: number, camY: number): Pixels {
  const px = new Pixels(VIEW_W, VIEW_H)
  gate.painter().draw(px.ctx, VIEW_W, camX, camY, stateOf(sim))
  return px
}

/** Pixels that differ inside a box on screen: the gate's own box. */
function diff(a: Pixels, b: Pixels, box: { x: number; y: number; w: number; h: number }): number {
  let inside = 0
  for (let y = box.y; y < box.y + box.h; y++) {
    for (let x = box.x; x < box.x + box.w; x++) {
      if (a.at(x, y) !== b.at(x, y)) inside++
    }
  }
  return inside
}

/** One gate an Echo holds in this sim: its gear and its door, and the camera that shows the door. */
function firstEchoGate(sim: SimState): { sw: EchoSwitch; door: Door; camX: number; camY: number } {
  const sw = sim.switches.switches.find((s) => s.slimeOnly !== true && sim.switches.doors.some((d) => switchOf(sim.switches, d) === s))!
  const door = sim.switches.doors.find((d) => switchOf(sim.switches, d) === sw)!
  return { sw, door, camX: Math.max(0, door.x - 150), camY: Math.max(0, door.y - 100) }
}

describe('the closing warning is drawn at the World 5 gates', () => {
  beforeAll(() => {
    installPixelCanvas()
  })

  it.each(GATES.map((gate) => [gate.id, gate] as const))('%s: the leaf sinks into the open doorway in the Echo’s last second only', (_, gate) => {
    const sim = createSim(gate.map, undefined, gate.rules)
    const { sw, door, camX, camY } = firstEchoGate(sim)
    const box = { x: door.x - camX, y: door.y - camY, w: door.w, h: door.h }
    const withEcho = (life: number): Pixels => {
      sim.field.echoes = [bodyEcho(sw, life)]
      return paint(gate, sim, camX, camY)
    }
    // The door open and nothing holding it any more than the plank: the gate as it always looked.
    door.open = true
    const plain = paint(gate, sim, camX, camY)
    const early = withEcho(ECHO_BLINK_F + 20)
    expect(diff(early, plain, box), 'before the blink the gate is drawn as with no warning').toBe(0)
    const blink = withEcho(10)
    const changed = diff(blink, plain, box)
    expect(changed, 'the leaf shows in the open doorway').toBeGreaterThan(0)
    // The longer the Echo has left in its blink, the higher the leaf: fewer pixels of it hang in the doorway.
    const mid = diff(withEcho(40), plain, box)
    expect(mid, 'the leaf hangs higher at 40 frames left').toBeGreaterThan(0)
    expect(mid).toBeLessThan(changed)
    expect(GATE_CREEP_PX, 'the creep is at most 15 px').toBe(15)
    // A later Echo that keeps the gate open: drawn as with no warning.
    sim.field.echoes = [bodyEcho(sw, 10), bodyEcho(sw, ECHO_BLINK_F + 20)]
    expect(diff(paint(gate, sim, camX, camY), plain, box), 'a later Echo keeps the gate open').toBe(0)
    // Pip on the gear holds the gate himself: drawn as with no warning.
    sim.field.echoes = [bodyEcho(sw, 10)]
    const was = { x: sim.player.x, y: sim.player.y }
    Object.assign(sim.player, { x: sw.x, y: sw.y })
    expect(diff(paint(gate, sim, camX, camY), plain, box), 'Pip on the gear').toBe(0)
    Object.assign(sim.player, was)
  }, 30_000)

  it('5-1: the gallery hatch creeps too, as a hatch, its three leaves sinking together', () => {
    const gate = GATES[0]!
    const sim = createSim(gate.map, undefined, gate.rules)
    const hatch = sim.switches.doors.filter((d) => d.y === 12 * TILE && d.x >= 201 * TILE && d.x < 204 * TILE)
    expect(hatch, 'the gallery hatch is three doors side by side').toHaveLength(3)
    const sw = switchOf(sim.switches, hatch[0]!)!
    const camX = 201 * TILE - 150
    const camY = 12 * TILE - 100
    const box = { x: 201 * TILE - camX, y: 12 * TILE - camY, w: 48, h: 48 }
    for (const d of hatch) d.open = true
    const plain = paint(gate, sim, camX, camY)
    sim.field.echoes = [bodyEcho(sw, 10)]
    const blink = paint(gate, sim, camX, camY)
    expect(diff(blink, plain, box), 'the leaves show in the open hatch').toBeGreaterThan(0)
    sim.field.echoes = [bodyEcho(sw, ECHO_BLINK_F + 20)]
    expect(diff(paint(gate, sim, camX, camY), plain, box), 'before the blink the hatch is drawn as with no warning').toBe(0)
  }, 30_000)

  it('5-4: the slime-only plate is not an Echo-held gate and never creeps', () => {
    const gate = GATES[2]!
    const sim = createSim(gate.map, undefined, gate.rules)
    const sw = sim.switches.switches.find((s) => s.slimeOnly === true)!
    const door = sim.switches.doors.find((d) => switchOf(sim.switches, d) === sw)!
    expect(ghostPresses(sw, bodyEcho(sw, 10), true), 'the body would overlap the plate').toBe(true)
    // Held open by the slime and with an Echo over the plate: the warning does not show.
    door.open = true
    const camX = Math.max(0, door.x - 150)
    const camY = Math.max(0, door.y - 100)
    const box = { x: door.x - camX, y: door.y - camY, w: door.w, h: door.h }
    const plain = paint(gate, sim, camX, camY)
    sim.field.echoes = [bodyEcho(sw, 10)]
    expect(diff(paint(gate, sim, camX, camY), plain, box), 'a slime-only plate gives no warning').toBe(0)
  }, 30_000)
})
