/**
 * The open points of World 3's rules, staged on the shipped 3-3 and 3-4 maps: what the player does
 * when each one happens, and whether the level can still be finished (or the hit restarted at a flag).
 *
 * Every scenario is driven through the real fixed step with real key presses: the Echo is placed by a
 * mid-air press in a jump, the warp by holding the Echo key, and the only staged state is a slime or
 * Pip standing where the game's own landing function or a reachable floor puts it. The scripted
 * room player then takes over from the state the open point left and must reach the flag.
 *
 * The sixth open point — a ghost flush against a closed gate must not skip the slime — cannot happen
 * on 3-3: `test/reflections-proofs.test.ts` proves no free ghost spot comes within 4 px of the gate
 * and that the gate stays shut for a Pip who warps off the plate with the slime flat; "nobody is
 * stuck" there finishes from before the shut gate with the slime flat.
 */
import { describe, expect, it } from 'vitest'
import { ECHO_H, ECHO_W } from '../echo/echo.ts'
import { NO_ASSISTS } from '../game/assists.ts'
import { GLOW_BAT_RANGE, MIRROR_SLIME_RANGE, MIRROR_SLIME_REFORM_F, mirrorSlimeLanding } from '../game/enemies.ts'
import { createSim, stepSim, type SimInput, type SimState } from '../game/sim.ts'
import { ACCEL, PLAYER_W, SMALL_H, TILE } from '../physics/constants.ts'
import { isSolid, parseLevel, tileAt } from '../physics/tilemap.ts'
import { LEVEL_3_3_ROWS, LEVEL_META as META_3_3 } from './level3-3.level.ts'
import { level33RouteInputs } from './level3-3.route.ts'
import { LEVEL_3_4_ROWS, LEVEL_META as META_3_4 } from './level3-4.level.ts'
import { level34RouteInputs } from './level3-4.route.ts'
import { profileRules } from './level-rules.ts'
import { CATHEDRAL } from './test/test-cathedral.level.ts'
import { CathedralPlayer } from './test/cathedral-player.ts'
import { REFLECTIONS } from './test/test-reflections.level.ts'
import { ReflectionsPlayer } from './test/reflections-player.ts'

const IDLE: SimInput = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false }
const RULES_33 = profileRules(META_3_3)
const RULES_34 = profileRules(META_3_4)
const MAP_33 = parseLevel(LEVEL_3_3_ROWS)
const MAP_34 = parseLevel(LEVEL_3_4_ROWS)
const C4 = CATHEDRAL
const C3 = REFLECTIONS

/** Real key presses, one fixed step at a time. */
class Keys {
  wasJump = false
  readonly sim: SimState
  constructor(sim: SimState) {
    this.sim = sim
  }
  /** `echoF` is the held Echo-key count for the frame: 1 is the press, 12 reaches the warp. */
  frame(act: Partial<SimInput> & { echoF?: number } = {}): void {
    const jump = act.jump === true
    const echoF = act.echoF ?? 0
    stepSim(this.sim, { ...IDLE, ...act, jump, jumpPressed: jump && !this.wasJump, echoPressed: echoF === 1, echoHeldF: echoF })
    this.wasJump = jump
  }
  /** Walk until Pip rests with his left edge at `x`. */
  stopAt(x: number, limit = 300): void {
    for (let f = 0; f < limit; f++) {
      const p = this.sim.player
      const dx = x - p.x
      if (Math.abs(dx) <= 2 && Math.abs(p.vx) <= 0.2 && p.grounded) return
      const brake = (p.vx * p.vx) / (2 * ACCEL) + Math.abs(p.vx)
      let dir = Math.sign(dx)
      if (p.vx * dx > 0 && Math.abs(dx) <= brake) dir = -dir
      else if (Math.abs(dx) <= 2) dir = -Math.sign(p.vx)
      this.frame(dir > 0 ? { right: true } : { left: true })
    }
  }
  /** Hop on the spot, tapping the Echo key at frame `tap` (null: no Echo), until landed again. */
  hop(tap: number | null, hold = 10, right = false, limit = 80): void {
    let left = false
    for (let f = 0; f < limit; f++) {
      this.frame({ jump: f < hold, right: right && tap !== null && f >= tap, echoF: tap !== null && f === tap ? 1 : 0 })
      if (!this.sim.player.grounded) left = true
      if (left && this.sim.player.grounded) return
    }
  }
  /** Hold the Echo key for `frames`; true when the warp fired. */
  warp(frames = 12): boolean {
    for (let f = 1; f <= frames; f++) this.frame({ echoF: f })
    return this.sim.warpFired && !this.sim.warpRefused
  }
  idle(frames: number): void {
    for (let i = 0; i < frames; i++) this.frame({})
  }
}

/** A box overlapping another, by the collision code's edge rule. */
const overlaps = (a: { x: number; y: number; w: number; h: number }, b: { x: number; y: number; w: number; h: number }): boolean =>
  a.x + a.w > b.x && a.x < b.x + b.w && a.y + a.h > b.y && a.y < b.y + b.h

describe('open point: a piston removes a Mirror-Slime for good (3-4)', () => {
  it('crushes a slime lured into the tower, it never re-forms, and the level still finishes', () => {
    const sim = createSim(MAP_34, NO_ASSISTS, RULES_34)
    const slime = sim.enemies.enemies.find((e) => e.kind === 'mirror-slime')!
    // The lure: the slime sits in the pocket after the step-2 warp, and hears a warp from col 14 on
    // piston 2 (its head top at 341-368 px). The game's own landing puts it on the tower floor there.
    const pocket = mirrorSlimeLanding(MAP_34, { x: C4.pocket * TILE, y: C4.floor2 * TILE - SMALL_H, w: PLAYER_W, h: SMALL_H })!
    const towerDeparture = { x: 14 * TILE, y: 360 - SMALL_H, w: PLAYER_W, h: SMALL_H }
    const tower = mirrorSlimeLanding(MAP_34, towerDeparture)!
    expect(tower).toEqual({ x: 222, y: 464 })
    expect(Math.hypot(towerDeparture.x + PLAYER_W / 2 - (pocket.x + 8), towerDeparture.y + SMALL_H / 2 - (pocket.y + 8))).toBeLessThanOrEqual(MIRROR_SLIME_RANGE)
    Object.assign(slime, { x: tower.x, y: tower.y, slimeFromX: tower.x, slimeFromY: tower.y, slimeTargetX: tower.x, slimeTargetY: tower.y })
    // Pip on the tower floor at col 12: a hop leaves a ghost away from the pistons, a jump onto the
    // base block (cols 9-10, top 464) puts him where a warp lures the slime onto the base block top.
    Object.assign(sim.player, { x: 12 * TILE, y: C4.floor1 * TILE - sim.player.h, vx: 0, vy: 0, grounded: true })
    const keys = new Keys(sim)
    keys.hop(3)
    expect(sim.field.echoes).toHaveLength(1)
    let air = false
    for (let f = 0; f < 80; f++) {
      const p = sim.player
      const dx = 156 - p.x
      const brake = (p.vx * p.vx) / (2 * ACCEL) + Math.abs(p.vx)
      let dir = Math.sign(dx)
      if (p.vx * dx > 0 && Math.abs(dx) <= brake) dir = -dir
      keys.frame({ jump: f < 12, left: dir < 0, right: dir > 0 })
      if (!p.grounded) air = true
      if (air && p.grounded) break
    }
    expect([sim.player.grounded, sim.player.y + sim.player.h]).toEqual([true, 29 * TILE])
    expect(keys.warp()).toBe(true)
    expect(slime.slimeState).toBe('announce')
    let crushedAt = -1
    for (let f = 0; f < 200 && crushedAt < 0; f++) {
      keys.frame({})
      if (!sim.enemies.enemies.some((e) => e.kind === 'mirror-slime')) crushedAt = sim.frames
    }
    expect(crushedAt, 'piston 1 crushed the slime').toBeGreaterThan(0)
    keys.idle(2 * MIRROR_SLIME_REFORM_F)
    expect(sim.enemies.enemies.some((e) => e.kind === 'mirror-slime'), 'never comes back at its home').toBe(false)
    const player = new CathedralPlayer({ reactF: 18 })
    for (let f = 0; f < 60 * 90 && !sim.goalReached && sim.deaths === 0; f++) stepSim(sim, player.input(sim))
    expect([sim.goalReached, sim.deaths]).toEqual([true, 0])
  })
})

describe('open point: a gate closes on a Mirror-Slime (3-3)', () => {
  it('shuts on it in gate 3 as it lands in the doorway, and the level still finishes', () => {
    const sim = createSim(MAP_33, NO_ASSISTS, RULES_33)
    const slime = sim.enemies.enemies.find((e) => e.baseX === C3.slime3 * TILE)!
    const gate = sim.switches.doors.find((d) => d.x === C3.gate3.col * TILE)!
    // Pip in the right-hand corridor under the bridge; a hop leaves the ghost at col 52, and he walks
    // into gate 3's doorway (open: the slime rests on the plate above it) and warps back to it.
    Object.assign(sim.player, { x: 52 * TILE, y: (C3.floor3) * TILE - sim.player.h, vx: 0, vy: 0, grounded: true })
    const keys = new Keys(sim)
    keys.hop(3)
    expect(sim.field.echoes).toHaveLength(1)
    keys.stopAt(C3.gate3.col * TILE + 4)
    expect(overlaps({ x: sim.player.x, y: sim.player.y, w: PLAYER_W, h: sim.player.h }, gate), 'Pip stands in the doorway').toBe(true)
    expect(gate.open, 'the slime on the plate holds the gate open').toBe(true)
    expect(keys.warp()).toBe(true)
    expect(slime.slimeState).toBe('announce')
    let leapThroughShutGate = 0
    for (let f = 0; f < 75; f++) {
      keys.frame({})
      if (slime.slimeState === 'leap' && !gate.open && overlaps(slime, gate)) leapThroughShutGate += 1
    }
    expect([slime.slimeState, gate.open]).toEqual(['rest', false])
    expect(overlaps(slime, gate), 'the slime rests inside the shut gate').toBe(true)
    expect(leapThroughShutGate, 'it leapt through the shut gate box').toBeGreaterThan(0)
    expect(sim.deaths).toBe(0)
    const player = new ReflectionsPlayer({ reactF: 18 })
    for (let f = 0; f < 60 * 120 && !sim.goalReached && sim.deaths === 0; f++) stepSim(sim, player.input(sim))
    expect([sim.goalReached, sim.deaths]).toEqual([true, 0])
  })
})

describe('open point: a Mirror-Slime leaps through closed gates and walls', () => {
  it('3-3: the step-5 slime leaps out of its rock cell to the plate, and the careful clear finishes', () => {
    const sim = createSim(MAP_33, NO_ASSISTS, RULES_33)
    const slime = sim.enemies.enemies.find((e) => e.baseX === C3.slime5.col * TILE)!
    let rock = 0
    for (let r = C3.slime5.row - 1; r <= C3.slime5.row + 1; r++) {
      for (let c = C3.slime5.col - 1; c <= C3.slime5.col + 1; c++) if (isSolid(tileAt(MAP_33, c, r))) rock += 1
    }
    expect(rock, 'its home cell is ringed by rock').toBe(8)
    let inRock = 0
    for (const input of level33RouteInputs()) {
      stepSim(sim, input)
      if (slime.slimeState !== 'leap') continue
      if (isSolid(tileAt(MAP_33, Math.floor((slime.x + slime.w / 2) / TILE), Math.floor((slime.y + slime.h / 2) / TILE)))) inRock += 1
    }
    expect(inRock, 'its leap crosses solid rock').toBeGreaterThan(0)
    expect([sim.goalReached, sim.deaths]).toEqual([true, 0])
  })

  it('3-4: the step-2 slime leaps across the moving wall to the pocket, and the careful clear finishes', () => {
    const sim = createSim(MAP_34, NO_ASSISTS, RULES_34)
    const slime = sim.enemies.enemies.find((e) => e.kind === 'mirror-slime')!
    const wall = sim.walls[0]!
    let acrossWall = 0
    for (const input of level34RouteInputs()) {
      stepSim(sim, input)
      if (slime.slimeState === 'leap' && overlaps(slime, wall.box)) acrossWall += 1
    }
    expect(acrossWall, 'its leap passes through the moving wall box').toBeGreaterThan(0)
    expect([sim.goalReached, sim.deaths]).toEqual([true, 0])
  })
})

describe('open point: the Glow-Bat does not see doors and pistons (3-4)', () => {
  it('dives through the shut door when a ghost is left in the open doorway, and the level still finishes', () => {
    const sim = createSim(MAP_34, NO_ASSISTS, RULES_34)
    const door = sim.timedDoors[0]!
    const bat = sim.enemies.enemies.find((e) => e.kind === 'glow-bat' && e.baseX === C4.bat * TILE)!
    // A ghost on the hall floor at col 70, out of the bat's range; then down the hole at col 69, where
    // the fall touches the switch and starts the 180-frame door, and the warp back to that ghost.
    Object.assign(sim.player, { x: 70 * TILE, y: C4.hallFloor * TILE - sim.player.h, vx: 0, vy: 0, grounded: true })
    const keys = new Keys(sim)
    keys.hop(3, 10, true)
    const hallGhost = sim.field.echoes[0]!
    expect(Math.hypot(hallGhost.x + ECHO_W / 2 - (bat.x + bat.w / 2), hallGhost.y - (bat.y + bat.h / 2))).toBeGreaterThan(GLOW_BAT_RANGE)
    expect(bat.batState).toBe('hover')
    for (let f = 0; f < 300; f++) {
      keys.frame({ left: true })
      if (sim.player.grounded && sim.player.y > 560) break
    }
    expect(door.openUntil, 'the fall touched the switch').toBeGreaterThan(sim.frames)
    expect(keys.warp()).toBe(true)
    keys.stopAt(C4.door * TILE + 2)
    expect(sim.player.x).toBeGreaterThanOrEqual(C4.door * TILE)
    // Wait until the door has 52 frames left, then hop in the doorway: the ghost is placed with 45
    // announce frames and a dive ahead of it, so the dive reaches the door box after it has shut.
    while (sim.frames < door.openUntil - 52) keys.frame({})
    keys.hop(7, 12)
    const doorwayGhost = sim.field.echoes[0]
    expect(doorwayGhost, 'a ghost in the doorway').toBeDefined()
    expect(['announce', 'dive']).toContain(bat.batState)
    expect(sim.frames, 'the door is still open while Pip stands in the doorway').toBeLessThan(door.openUntil)
    keys.stopAt(C4.door * TILE - 34)
    let diveInShutDoor = 0
    let recoveredInDoor = false
    for (let f = 0; f < 200; f++) {
      keys.frame({})
      const shut = sim.frames >= door.openUntil
      const inDoor = overlaps(bat, door)
      if (shut && inDoor && bat.batState === 'dive') diveInShutDoor += 1
      if (inDoor && bat.batState === 'recover') recoveredInDoor = true
    }
    expect(diveInShutDoor, 'dive frames inside the shut door box').toBeGreaterThan(0)
    expect(recoveredInDoor, 'the bat pauses inside the shut door').toBe(true)
    const player = new CathedralPlayer({ reactF: 18 })
    for (let f = 0; f < 60 * 90 && !sim.goalReached && sim.deaths === 0; f++) stepSim(sim, player.input(sim))
    expect([sim.goalReached, sim.deaths]).toEqual([true, 0])
  })

  it('cannot see a piston: no bat in 3-4 is within its 96 px lock range of a piston column', () => {
    const sim = createSim(MAP_34, NO_ASSISTS, RULES_34)
    const bats = sim.enemies.enemies.filter((e) => e.kind === 'glow-bat')
    const pistons = sim.props.props.filter((p) => p.kind === 'piston')
    expect(bats).toHaveLength(3)
    expect(pistons).toHaveLength(2)
    for (const bat of bats) {
      for (const piston of pistons) {
        const gap = Math.max(piston.x - (bat.x + bat.w), bat.x - (piston.x + piston.w), 0)
        expect(gap, 'horizontal gap from the bat to the piston column').toBeGreaterThan(GLOW_BAT_RANGE)
      }
    }
  })
})

describe('open point: a very low ghost warped back to during the bat pause hurts (3-4)', () => {
  it('kills a Small Pip, restarts him at the flag before step 3, and he finishes', () => {
    const sim = createSim(MAP_34, NO_ASSISTS, RULES_34)
    const bats = sim.enemies.enemies.filter((e) => e.kind === 'glow-bat' && e.baseX === C4.roomLast * TILE)
    const keys = new Keys(sim)
    // Claim the flags in order up to the one before the two bats (col 32), as a player passing them does.
    for (const cp of sim.checkpoints) {
      if (cp.x > C4.checkpoint3 * TILE) break
      Object.assign(sim.player, { x: cp.x, y: cp.y + TILE - sim.player.h, vx: 0, vy: 0, grounded: true })
      keys.frame({})
    }
    expect([sim.respawn.x, sim.respawn.y]).toEqual([C4.checkpoint3 * TILE, (C4.floor2 - 1) * TILE])
    Object.assign(sim.player, { x: C4.checkpoint3 * TILE, y: C4.floor2 * TILE - sim.player.h, vx: 0, vy: 0, grounded: true })
    keys.frame({})
    keys.stopAt(39 * TILE)
    // Tap the Echo key on the first airborne frame: the ghost sits 4.8 px above the floor, so a warp
    // back to it lands Pip inside the bat that has dived to the floor under it, not on its back.
    keys.hop(1)
    const ghost = sim.field.echoes[0]!
    expect(C4.floor2 * TILE - ghost.y).toBeLessThanOrEqual(ECHO_H + 1)
    expect(bats.map((b) => b.batState)).toEqual(['announce', 'announce'])
    keys.stopAt(36 * TILE)
    for (let f = 0; f < 200 && !bats.every((b) => b.batState === 'recover'); f++) keys.frame({})
    expect(bats.map((b) => b.batState)).toEqual(['recover', 'recover'])
    expect(keys.warp()).toBe(true)
    for (let f = 0; f < 30 && sim.deaths === 0; f++) keys.frame({})
    expect([sim.deaths, sim.lastDeath]).toEqual([1, 'hazard'])
    expect([sim.respawn.x, sim.player.x]).toEqual([C4.checkpoint3 * TILE, C4.checkpoint3 * TILE])
    const player = new CathedralPlayer({ reactF: 18 })
    for (let f = 0; f < 60 * 90 && !sim.goalReached && sim.deaths < 3; f++) stepSim(sim, player.input(sim))
    expect([sim.goalReached, sim.deaths]).toEqual([true, 1])
  })
})
