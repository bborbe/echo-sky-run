/**
 * The Echo door and the shell on a real layout: tests that came with the old level 1-2 and are about the
 * engine, not about that level. They run on its frozen copy with the assertions and numbers they always
 * had. The latching door (`d`) in particular stands in no shipped level any more.
 */
import { describe, expect, it } from 'vitest'
import { ECHO_LIFE_F, echoBoxAt } from '../../echo/echo.ts'
import { stepEnemies, touchShell } from '../../game/enemies.ts'
import { createSim, stepSim } from '../../game/sim.ts'
import { stepSwitches } from '../../game/switches.ts'
import { PLAYER_H, PLAYER_W, TILE } from '../../physics/constants.ts'
import { findTiles, GEAR_GOOMBA, parseLevel, STEAM_TURTLE } from '../../physics/tilemap.ts'
import {
  OLD_LEVEL_1_2_CEILING,
  OLD_LEVEL_1_2_COLS,
  OLD_LEVEL_1_2_DOOR_COL,
  OLD_LEVEL_1_2_LEDGE,
  OLD_LEVEL_1_2_ROWS,
  OLD_LEVEL_1_2_SHELL_LANE,
  OLD_LEVEL_1_2_SWITCH_COL,
} from './old-level1-2.ts'

const MAP = parseLevel(OLD_LEVEL_1_2_ROWS)

/** No input: the door tests hold Pip still and let the Echo age out. */
const IDLE = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false }

describe('the old 1-2 corridor: an Echo door that latches', () => {
  it('is the width its own constant claims', () => {
    expect(MAP.cols).toBe(OLD_LEVEL_1_2_COLS)
  })

  it('places the corridor Echo switch and door, and the door starts closed', () => {
    const sim = createSim(MAP)
    // The level carries three door beats (the corridor lesson and the two forks) and the switch that
    // holds each. The corridor pair is the lesson, so it is looked up by column rather than by list
    // order — a fork door sits on an earlier row and would otherwise be found first.
    expect(sim.switches.switches).toHaveLength(3)
    expect(sim.switches.doors).toHaveLength(3)

    const sw = sim.switches.switches.find((candidate) => candidate.x === OLD_LEVEL_1_2_SWITCH_COL * TILE)
    const door = sim.switches.doors.find((candidate) => candidate.x === OLD_LEVEL_1_2_DOOR_COL * TILE)
    expect(sw, 'the corridor switch').toBeDefined()
    expect(door, 'the corridor door').toBeDefined()
    if (sw === undefined || door === undefined) return
    expect(door.open).toBe(false)
    // Three tiles tall and feet-anchored: its bottom edge is the ledge's floor.
    expect(door.h).toBe(48)
    expect(door.y + door.h).toBe(OLD_LEVEL_1_2_LEDGE.row * TILE)
  })

  it('opens the door only while the switch is pressed, so an Echo is what holds it', () => {
    const sim = createSim(MAP)
    const sw = sim.switches.switches.find((candidate) => candidate.x === OLD_LEVEL_1_2_SWITCH_COL * TILE)
    const door = sim.switches.doors.find((candidate) => candidate.x === OLD_LEVEL_1_2_DOOR_COL * TILE)
    expect(sw).toBeDefined()
    expect(door).toBeDefined()
    if (sw === undefined || door === undefined) return
    const onSwitch = { x: sw.x, y: sw.y, w: 12, h: 14 }
    // Away is the near side of the door (left of col 17), a spot reachable without an Echo. The old
    // `sw.x + 200` sat on the reward side (col 22.5), which only the Echo gets a player to — and the
    // corridor door now latches open there, so that spot is the wrong place to assert "shut".
    const away = { x: OLD_LEVEL_1_2_DOOR_COL * TILE - 30, y: sw.y, w: 12, h: 14 }

    stepSwitches(sim.switches, away, [])
    expect(door.open).toBe(false)

    stepSwitches(sim.switches, onSwitch, [])
    expect(door.open).toBe(true)

    // Pip walks off; the Echo left on the switch keeps pressing, which is the level's whole lesson.
    stepSwitches(sim.switches, away, [onSwitch])
    expect(door.open).toBe(true)

    stepSwitches(sim.switches, away, [])
    expect(door.open).toBe(false)
  })

  it('lets a player walk out of the reward pocket after the Echo expires (SC1/SC4)', () => {
    const sim = createSim(MAP)
    const sw = sim.switches.switches.find((c) => c.x === OLD_LEVEL_1_2_SWITCH_COL * TILE)
    const door = sim.switches.doors.find((c) => c.x === OLD_LEVEL_1_2_DOOR_COL * TILE)
    expect(sw, 'the corridor switch').toBeDefined()
    expect(door, 'the corridor door').toBeDefined()
    if (sw === undefined || door === undefined) return

    // Setup: the player is inside the pocket on the reward side — col 20, clear of the ? at col 23
    // and the Nimbus at col 24 — standing on the ledge floor at row 13. An Echo sits on the switch,
    // which is how a player who collected the reward got in.
    sim.player.x = 20 * TILE
    sim.player.y = OLD_LEVEL_1_2_LEDGE.row * TILE - sim.player.h
    sim.field.echoes.push({ x: sw.x, y: sw.y, w: 16, h: 16, life: 240 })

    const idle = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false }
    // Hold still past the Echo's 240-frame life. The door must stay open via the occupancy latch.
    for (let f = 0; f < 260; f++) stepSim(sim, idle)
    expect(sim.field.echoes.length, 'the Echo has expired').toBe(0)
    expect(door.open, 'the door stays open while the player is on the reward side').toBe(true)

    // Walk left: the player must pass through the open door and off the ledge, out of the pocket.
    const walkLeft = { left: true, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false }
    for (let f = 0; f < 180; f++) stepSim(sim, walkLeft)
    expect(sim.player.x + PLAYER_W, 'the player is past the door').toBeLessThanOrEqual(door.x)
  })

  it('shuts the corridor door on the frame the Echo on the switch expires (SC2/SC5)', () => {
    const sim = createSim(MAP)
    const sw = sim.switches.switches.find((candidate) => candidate.x === OLD_LEVEL_1_2_SWITCH_COL * TILE)
    const door = sim.switches.doors.find((candidate) => candidate.x === OLD_LEVEL_1_2_DOOR_COL * TILE)
    expect(sw, 'the corridor switch').toBeDefined()
    expect(door, 'the corridor door').toBeDefined()
    if (sw === undefined || door === undefined) return

    // The expiry twin of the pressed-switch case above: that one stops the Echo by dropping it from the list a
    // frame at a time, so it never reaches the transition a player meets. Here Pip stands beneath the
    // lesson plate and jumps, leaving an Echo on it on the frame the Echo's 4 px foot box is in the
    // plate's cell — the placement a player makes, driven through `stepSim`, not a hand-built overlap.
    sim.player.x = OLD_LEVEL_1_2_SWITCH_COL * TILE + (TILE - PLAYER_W) / 2
    sim.player.y = OLD_LEVEL_1_2_LEDGE.row * TILE - sim.player.h
    stepSim(sim, IDLE)

    const cell = { x: sw.x, y: sw.y, w: TILE, h: TILE }
    let placed = false
    for (let i = 0; i < 200 && !placed; i++) {
      const box = echoBoxAt({ x: sim.player.x, y: sim.player.y, w: PLAYER_W, h: sim.player.h })
      const inWindow =
        box.x + box.w > cell.x && box.x < cell.x + cell.w && box.y + box.h > cell.y && box.y < cell.y + cell.h
      stepSim(sim, { ...IDLE, jump: true, jumpPressed: i === 0, echoPressed: inWindow && i > 0 })
      placed = sim.field.echoes.length > 0
      if (i > 5 && sim.player.grounded && !placed) break
    }
    expect(placed, 'the Echo is placed on the lesson plate').toBe(true)

    // Walk Pip clear of the plate to the near side of the door — the spot a player stands in while the
    // Echo holds the plate. Walking, not teleporting, keeps the approach on the real path; it also
    // takes him out of the plate's cell, so only the Echo presses it from here on.
    const nearSide = OLD_LEVEL_1_2_DOOR_COL * TILE - 4 * TILE
    for (let f = 0; f < 120 && sim.player.x < nearSide; f++) stepSim(sim, { ...IDLE, right: true })
    // Let the walk's momentum bleed off before the expiry window: friction carries a runner ~40 px
    // after the input stops, and a Pip left sliding into the doorway is the one case a closing door
    // must not shut on (it holds open while he overlaps). Settling first keeps this test on the
    // question it asks — the door shuts on the frame the Echo expires — rather than on the slide.
    for (let f = 0; f < 120 && (Math.abs(sim.player.vx) > 0.01 || !sim.player.grounded); f++) stepSim(sim, IDLE)
    expect(sim.player.x + PLAYER_W, 'Pip is clear of the doorway').toBeLessThanOrEqual(door.x)
    expect(sim.player.grounded, 'Pip has landed on the ledge').toBe(true)
    expect(sim.field.echoes.length, 'the Echo is still alive').toBe(1)
    expect(door.open, 'the door is open while the Echo holds the plate').toBe(true)

    // Hold still and let the Echo age out. `stepSim` runs `tickEchoes` then `stepSwitches` in the same
    // step, so the frame the Echo is dropped is the frame the door reads shut.
    let expiredOn = -1
    for (let f = 0; f < ECHO_LIFE_F + 10; f++) {
      stepSim(sim, IDLE)
      if (sim.field.echoes.length === 0) {
        expiredOn = f
        break
      }
    }
    expect(expiredOn, 'the Echo expires within its life').toBeGreaterThanOrEqual(0)
    expect(door.open, 'the door shuts on the frame the Echo expires').toBe(false)
  })

  it('keeps the switch lesson off the running line', () => {
    // The ledge is above the floor the autopilot runs on, so a player who never climbs still
    // finishes, and a player who climbs meets the mechanic with nothing to fall from.
    const spawnRow = OLD_LEVEL_1_2_ROWS.findIndex((row) => row.includes('S'))
    expect(spawnRow).toBeGreaterThan(0)
    expect(OLD_LEVEL_1_2_LEDGE.row).toBeLessThan(spawnRow)
    expect(OLD_LEVEL_1_2_LEDGE.firstCol).toBeLessThan(OLD_LEVEL_1_2_SWITCH_COL)
    expect(OLD_LEVEL_1_2_SWITCH_COL).toBeLessThan(OLD_LEVEL_1_2_DOOR_COL)
  })

  it('seals the door across the corridor, so it cannot be jumped over or walked around', () => {
    const sim = createSim(MAP)
    const door = sim.switches.doors.find((candidate) => candidate.x === OLD_LEVEL_1_2_DOOR_COL * TILE)
    expect(door).toBeDefined()
    if (door === undefined) return

    // The roof sits directly on the door's top edge. A jump peaks at about 67 px, which would clear
    // a free-standing 48 px door — the roof caps the rise at the door's own top, so it cannot.
    expect(door.y).toBe((OLD_LEVEL_1_2_CEILING.row + 1) * TILE)

    // The corridor is the ledge's full span, so there is no side route around the door either.
    expect(OLD_LEVEL_1_2_CEILING.firstCol).toBe(OLD_LEVEL_1_2_LEDGE.firstCol)
    expect(OLD_LEVEL_1_2_CEILING.lastCol).toBe(OLD_LEVEL_1_2_LEDGE.lastCol)
  })

  it('walls the corridor far end, leaving only the near mouth as an entrance', () => {
    const far = OLD_LEVEL_1_2_LEDGE.lastCol
    const near = OLD_LEVEL_1_2_LEDGE.firstCol
    for (const row of OLD_LEVEL_1_2_ROWS.slice(OLD_LEVEL_1_2_CEILING.row + 1, OLD_LEVEL_1_2_LEDGE.row)) {
      // Solid at the far end, open at the near end: the door is the only way through.
      expect(row[far]).toBe('#')
      expect(row[near]).toBe('.')
    }
  })
})

describe('the old 1-2 shell lane: a stomp, a kick and the walkers in the way', () => {
  const lane = OLD_LEVEL_1_2_SHELL_LANE

  it('places one Steam-Turtle at col 46 inside the lane, ahead of walkers', () => {
    const turtles = findTiles(MAP, STEAM_TURTLE).filter((cell) => Math.floor(cell.x / TILE) === 46)
    expect(turtles).toHaveLength(1)
    expect(46).toBeGreaterThanOrEqual(lane.firstCol)
    expect(46).toBeLessThanOrEqual(lane.lastCol)

    // A kicked shell needs walkers to reach: the lane's three, all to the turtle's right.
    const walkers = findTiles(MAP, GEAR_GOOMBA).filter((cell) => {
      const col = Math.floor(cell.x / TILE)
      return col > 46 && col >= lane.firstCol && col <= lane.lastCol
    })
    expect(walkers).toHaveLength(3)
  })

  it('stomps the col-46 turtle into a shell, and a kicked shell reaches the lane walkers', () => {
    const sim = createSim(MAP)
    const enemies = sim.enemies
    const turtle = enemies.enemies.find((e) => e.kind === 'steam-turtle' && Math.floor(e.x / TILE) === 46)
    if (!turtle) throw new Error('no Steam-Turtle spawned at col 46')
    const walkers = enemies.enemies.filter((e) => {
      const col = Math.floor(e.x / TILE)
      return e.kind === 'gear-goomba' && col > 46 && col <= 68
    })
    expect(walkers.length).toBe(3)

    // A stomp: a player box descending onto the turtle's top turns it into a resting shell.
    const above = { x: turtle.x, y: turtle.y - PLAYER_H, w: PLAYER_W, h: PLAYER_H }
    stepEnemies(enemies, above, 1, MAP)
    expect(turtle.mode).toBe('shell')

    // Kick it right (run key not held): the shell becomes a projectile.
    const atShell = { x: turtle.x, y: turtle.y, w: PLAYER_W, h: PLAYER_H }
    expect(touchShell(enemies, atShell, 1, false)).toBe(true)
    expect(turtle.mode).toBe('sliding')
    expect(turtle.vx).toBeGreaterThan(0)

    // Step the real enemy field until the shell reaches a walker; at least one must die.
    const far = { x: -1000, y: -1000, w: PLAYER_W, h: PLAYER_H }
    let killed = 0
    for (let frame = 0; frame < 400 && killed === 0; frame++) {
      stepEnemies(enemies, far, 0, MAP)
      killed = walkers.filter((walker) => walker.dead).length
    }
    expect(killed).toBeGreaterThan(0)
  })
})
