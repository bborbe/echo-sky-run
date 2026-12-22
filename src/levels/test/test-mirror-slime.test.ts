import { describe, expect, it } from 'vitest'
import { createSim, stepSim, type SimInput, type SimState } from '../../game/sim.ts'
import { NO_INPUT } from '../../physics/player.ts'
import { PLAYER_W, TILE } from '../../physics/constants.ts'
import { isSolid, parseLevel, tileAt } from '../../physics/tilemap.ts'
import { MIRROR_SLIME_ANNOUNCE_F, MIRROR_SLIME_LEAP_F, MIRROR_SLIME_RANGE, MIRROR_SLIME_REFORM_F } from '../../game/enemies.ts'
import { resolveLevel } from '../resolve.ts'
import { simRulesFor } from '../sim-rules.ts'
import { findTestRoom } from '../test-rooms.ts'
import { LEVEL_META, LEVEL_ROWS, MIRROR_SLIME_ROOM_COLS as C } from './test-mirror-slime.level.ts'

// The Mirror-Slime test room, driven through the real fixed step. The scripted player plays the room
// the way the room's comment describes: place an Echo and warp to it from the watch platform so the
// first slime leaps across the platform, then place an Echo right of the roofed plate niche, walk
// back onto the plate and hold the Echo key: Pip warps back to the Echo, the slime leaps off its
// ledge onto the plate, the gate opens and Pip walks through it to the goal. A second run never
// warps and cannot clear the room; a third stomps the plate slime first and still clears it once the
// slime has re-formed.

const IDLE: SimInput = { ...NO_INPUT, echoPressed: false }

const FLOOR_TOP = C.floorRow * TILE
const PLATFORM_TOP = C.watchPlatformTopRow * TILE
const STEP_TOP = C.stepTopRow * TILE
const WATCH_SLIME_X = C.watchSlime * TILE
const PLATE_SLIME_X = C.plateSlime * TILE
const GATE_X = C.gate * TILE
/** The plate's tile span on the floor, and where Pip stands to press it. */
const PLATE_LEFT = C.plate * TILE
const PLATE_RIGHT = (C.plate + 1) * TILE
const PLATE_STAND_X = PLATE_LEFT + 2
/** The window right of the plate's roof where an Echo can be placed clear of roof and ceiling. */
const ECHO_SPOT_MIN = (C.plateRoofLast + 1) * TILE + 10
const ECHO_SPOT_MAX = (C.plateRoofLast + 1) * TILE + 24
/** Where Pip jumps on the floor for the watch beat's mid-air Echo, and at the ledge for the stomp. */
const WATCH_JUMP_X = C.spawn * TILE + 12
const STOMP_JUMP_X = C.slimeLedgeFirst * TILE - 3 * TILE

/** True when a solid tile sits at Pip's body height one tile ahead in `dir`. */
function wallAhead(sim: SimState, dir: -1 | 1): boolean {
  const p = sim.player
  const row = Math.floor((p.y + p.h - 1) / TILE)
  const near = dir > 0 ? Math.floor((p.x + PLAYER_W) / TILE) : Math.floor((p.x - 1) / TILE)
  const far = dir > 0 ? Math.floor((p.x + PLAYER_W + TILE) / TILE) : Math.floor((p.x - TILE) / TILE)
  for (let col = Math.min(near, far); col <= Math.max(near, far); col++) {
    if (isSolid(tileAt(sim.map, col, row))) return true
  }
  return false
}

/**
 * Walk Pip along the floor to `targetX` and settle there: full speed far away, a slow nudge close,
 * hopping any step or wall in the way with a held jump.
 */
function walkTo(sim: SimState, targetX: number): void {
  let jumpFrames = 0
  for (let i = 0; i < 1500; i++) {
    const p = sim.player
    const dx = targetX - p.x
    const input = { ...IDLE }
    if (jumpFrames > 0) {
      input.jump = true
      jumpFrames -= 1
    }
    if (Math.abs(dx) > 48) {
      if (dx > 0) input.right = true
      else input.left = true
    } else if (dx > 0.6) {
      if (p.vx < 0.6) input.right = true
    } else if (dx < -0.6) {
      if (p.vx > -0.6) input.left = true
    } else if (Math.abs(p.vx) < 0.05) {
      return
    }
    if (p.grounded && jumpFrames === 0 && wallAhead(sim, dx > 0 ? 1 : -1)) {
      input.jump = true
      input.jumpPressed = true
      jumpFrames = 16
    }
    stepSim(sim, input)
  }
  throw new Error(`never settled at ${targetX}: at ${sim.player.x}`)
}

interface PlayResult {
  readonly cleared: boolean
  readonly died: boolean
  readonly frames: number
  /** True once the first slime was seen to announce, leap and rest at its new spot. */
  readonly watchedLeap: boolean
  /** True once the second slime was seen to announce, leap, land and hold the plate. */
  readonly heldPlate: boolean
  /** True once the gate was seen open while the slime sat on the plate. */
  readonly gateOpened: boolean
}

type Mode = 'trick' | 'no-trick'

/**
 * A scripted player for the room. `trick` plays both beats as the room describes; `no-trick` just
 * walks and jumps right, never warping.
 */
function play(sim: SimState, mode: Mode, maxFrames = 2400): PlayResult {
  const map = sim.map
  const deathsAtStart = sim.deaths
  type Phase =
    | 'to-watch-jump'
    | 'watch-jump'
    | 'climb'
    | 'watch-hold'
    | 'after-watch-warp'
    | 'walk-to-plate'
    | 'plate-jump'
    | 'plate-jump-air'
    | 'step-off-echo'
    | 'back-to-plate'
    | 'plate-hold'
    | 'wait-plate'
    | 'to-goal'
  let phase: Phase = mode === 'trick' ? 'to-watch-jump' : 'to-goal'
  let jumpFrames = 0
  let hold = 0
  let placedWatch = false
  let placedPlate = false
  let sawA = false
  let sawB = false
  let watchedLeap = false
  let heldPlate = false
  let gateOpened = false
  let frames = 0

  const slimeAt = (baseX: number) => {
    const slime = sim.enemies.enemies.find((e) => e.kind === 'mirror-slime' && e.baseX === baseX)
    if (slime === undefined) throw new Error(`no mirror-slime at ${baseX}`)
    return slime
  }
  const watchSlime = slimeAt(WATCH_SLIME_X)
  const plateSlime = slimeAt(PLATE_SLIME_X)

  const wallAhead = (dir: -1 | 1 = 1): boolean => {
    const p = sim.player
    const row = Math.floor((p.y + p.h - 1) / TILE)
    const near = dir > 0 ? Math.floor((p.x + PLAYER_W) / TILE) : Math.floor((p.x - 1) / TILE)
    const far = dir > 0 ? Math.floor((p.x + PLAYER_W + TILE) / TILE) : Math.floor((p.x - TILE) / TILE)
    const lo = Math.min(near, far)
    const hi = Math.max(near, far)
    for (let col = lo; col <= hi; col++) if (isSolid(tileAt(map, col, row))) return true
    return false
  }

  for (; frames < maxFrames; frames++) {
    if (sim.goalReached || sim.deaths > deathsAtStart) break
    const p = sim.player
    const feet = p.y + p.h
    const onFloor = p.grounded && Math.abs(feet - FLOOR_TOP) < 0.01
    const onPlatform = p.grounded && Math.abs(feet - PLATFORM_TOP) < 0.01
    const onStep = p.grounded && Math.abs(feet - STEP_TOP) < 0.01
    const input = { ...IDLE }
    if (jumpFrames > 0) {
      input.jump = true
      jumpFrames -= 1
    }
    const pressJump = (): void => {
      input.jump = true
      input.jumpPressed = true
      jumpFrames = 16
    }
    // A tap: the press frame places the Echo mid-air and the next frame releases the key, well
    // short of the 12-frame warp hold.
    const tapEcho = (): void => {
      input.echoPressed = true
      input.echoHeldF = 1
    }

    if (watchSlime.slimeState !== 'rest') sawA = true
    if (plateSlime.slimeState !== 'rest') sawB = true
    if (sawA && watchSlime.slimeState === 'rest' && phase === 'after-watch-warp') watchedLeap = true
    if (sawB && plateSlime.slimeState === 'rest' && sim.switches.doors[0].open) gateOpened = true

    switch (phase) {
      case 'to-watch-jump': {
        if (p.x > WATCH_JUMP_X + 6) input.left = true
        else if (p.x < WATCH_JUMP_X - 6) input.right = true
        if (p.grounded && wallAhead(p.x > WATCH_JUMP_X + 6 ? -1 : 1) && jumpFrames === 0) pressJump()
        if (onFloor && p.x >= WATCH_JUMP_X - 6 && p.x <= WATCH_JUMP_X + 6 && Math.abs(p.vx) < 0.05) {
          pressJump()
          phase = 'watch-jump'
        }
        break
      }
      case 'watch-jump': {
        if (!placedWatch && !p.grounded && p.vy >= 0) {
          tapEcho()
          placedWatch = true
        }
        if (placedWatch && p.grounded && jumpFrames === 0) phase = 'climb'
        break
      }
      case 'climb': {
        input.right = true
        if (p.grounded && wallAhead() && jumpFrames === 0) pressJump()
        if (onStep && p.x >= C.stepLast * TILE - 8 && jumpFrames === 0) pressJump()
        if (onPlatform && p.x >= C.watchPlatformFirst * TILE + 30) phase = 'watch-hold'
        break
      }
      case 'watch-hold': {
        if (p.grounded && Math.abs(p.vx) < 0.01) {
          if (hold < 12) {
            input.echoPressed = hold === 0
            input.echoHeldF = hold + 1
            hold += 1
          } else {
            hold = 0
            phase = 'after-watch-warp'
          }
        }
        break
      }
      case 'after-watch-warp': {
        if (watchedLeap) phase = 'walk-to-plate'
        break
      }
      case 'walk-to-plate': {
        // Run right to the mouth of the gate corridor, braking 40 px short of the spot right of the
        // roofed niche, then settle there slowly.
        if (p.x < PLATE_STAND_X + 2) input.right = true
        else if (Math.abs(p.vx) < 0.05) {
          if (p.x < ECHO_SPOT_MIN) {
            if (p.vx < 0.6) input.right = true
          } else if (p.x > ECHO_SPOT_MAX) {
            if (p.vx > -0.6) input.left = true
          } else if (onFloor) {
            phase = 'plate-jump'
          }
        }
        if (p.grounded && wallAhead() && jumpFrames === 0) pressJump()
        break
      }
      case 'plate-jump': {
        if (p.grounded && Math.abs(p.vx) < 0.01) {
          pressJump()
          phase = 'plate-jump-air'
        }
        break
      }
      case 'plate-jump-air': {
        if (!placedPlate && !p.grounded && p.vy >= 0) {
          tapEcho()
          placedPlate = true
        }
        if (placedPlate && p.grounded) phase = 'step-off-echo'
        break
      }
      case 'step-off-echo': {
        if (p.grounded && Math.abs(feet - FLOOR_TOP) < 0.01) {
          phase = 'back-to-plate'
          break
        }
        if (p.grounded) input.right = true
        break
      }
      case 'back-to-plate': {
        if (!p.grounded || Math.abs(feet - FLOOR_TOP) > 0.01) break
        if (p.x > ECHO_SPOT_MIN + 4) input.left = true
        else if (Math.abs(p.vx) < 0.05) {
          if (p.x > PLATE_STAND_X + 2) {
            if (p.vx > -0.6) input.left = true
          } else if (p.x < PLATE_STAND_X - 2) {
            if (p.vx < 0.6) input.right = true
          } else {
            hold = 0
            phase = 'plate-hold'
          }
        }
        break
      }
      case 'plate-hold': {
        if (hold < 12) {
          input.echoPressed = hold === 0
          input.echoHeldF = hold + 1
          hold += 1
        } else {
          hold = 0
          phase = 'wait-plate'
        }
        break
      }
      case 'wait-plate': {
        if (sawB && plateSlime.slimeState === 'rest' && sim.switches.doors[0].open) {
          heldPlate = true
          phase = 'to-goal'
        }
        break
      }
      case 'to-goal': {
        input.right = true
        if (p.grounded && wallAhead() && jumpFrames === 0) pressJump()
        break
      }
    }
    stepSim(sim, input)
  }

  return {
    cleared: sim.goalReached,
    died: sim.deaths > deathsAtStart,
    frames,
    watchedLeap,
    heldPlate,
    gateOpened,
  }
}

function newRoomSim(): SimState {
  return createSim(parseLevel(LEVEL_ROWS), undefined, simRulesFor('test-mirror-slime'))
}

describe('the Mirror-Slime test room', () => {
  it('loads from its debug id with the warp on', () => {
    const room = findTestRoom('test-mirror-slime')
    expect(room).toBeDefined()
    expect(LEVEL_META.id).toBe('test-mirror-slime')
    expect(LEVEL_META.warp).toBe(true)
    expect(room?.warp).toBe(true)
    expect(simRulesFor('test-mirror-slime')).toEqual({ warp: true })
    expect(resolveLevel('test-mirror-slime')).toEqual({ kind: 'test', id: 'test-mirror-slime', rows: LEVEL_ROWS })
  })

  it('holds two slimes, one spawn, one goal, one plate, one gate and closed edges', () => {
    const rows = LEVEL_ROWS
    const cells = rows.join('')
    expect(rows).toHaveLength(14)
    expect(cells.split('M').length - 1).toBe(2)
    expect(cells.split('S').length - 1).toBe(1)
    expect(cells.split('F').length - 1).toBe(1)
    expect(cells.split('s').length - 1).toBe(1)
    expect(cells.split('D').length - 1).toBe(1)
    for (const row of rows) {
      expect(row.startsWith('#')).toBe(true)
      expect(row.endsWith('#')).toBe(true)
    }
    const sim = newRoomSim()
    expect(sim.enemies.enemies.map((e) => e.kind)).toEqual(['mirror-slime', 'mirror-slime'])
    expect(sim.rules.warp).toBe(true)
    expect(sim.switches.switches).toHaveLength(1)
    expect(sim.switches.doors).toHaveLength(1)
  })

  it('roofs the plate and the gate: the plate cannot be jumped on, and the gate fills its corridor', () => {
    const rows = LEVEL_ROWS
    // The plate sits in a one-tile-high niche: solid directly above it, open only at its own row.
    expect(rows[C.plateRoofTopRow][C.plate]).toBe('#')
    expect(rows[C.floorRow - 1][C.plate]).toBe('s')
    expect(rows[C.floorRow - 1][C.plateRoofFirst - 1]).toBe('.')
    expect(rows[C.floorRow - 1][C.plateRoofLast + 1]).toBe('.')
    // The corridor roof runs from the top of the map down to the corridor's first row, and the gate
    // stands under it with solid floor below and solid roof above — nothing to jump over.
    expect(rows[C.floorRow - 1][C.gate]).toBe('D')
    for (let row = 0; row <= C.corridorCeilingBottomRow; row++) {
      expect(rows[row][C.gate]).toBe('#')
    }
    expect(rows[C.floorRow][C.gate]).toBe('#')
    // The ceiling dips to a one-tile passage either side of the gate (cols 41-42 and 44-45), while the
    // gate's own column keeps its three-tile height: Pip cannot jump anywhere an Echo could overlap
    // the gate's box (the Echo is 32 px wide, so it reaches the gate from two tiles away).
    for (let row = C.gateSlotLowTopRow; row <= C.gateSlotLowBottomRow; row++) {
      for (const col of [C.gateSlotLowLeftFirst, C.gateSlotLowLeftLast, C.gateSlotLowRightFirst, C.gateSlotLowRightLast]) {
        expect(rows[row][col], `row ${row} col ${col}`).toBe('#')
      }
      expect(rows[row][C.gate], `row ${row} gate`).toBe('.')
    }
    for (const col of [C.gateSlotLowLeftFirst, C.gateSlotLowLeftLast, C.gateSlotLowRightFirst, C.gateSlotLowRightLast]) {
      expect(rows[C.floorRow - 1][col], `passage col ${col}`).toBe('.')
    }
    // The goal is past the gate: nothing else in the corridor opens the way.
    expect(C.goal).toBeGreaterThan(C.gate)
    expect(rows[C.floorRow - 1][C.goal]).toBe('F')
  })

  it('is cleared by a scripted player using the trick: watch the leap, warp off the plate, walk through', () => {
    const sim = newRoomSim()
    const result = play(sim, 'trick')
    expect(result.died).toBe(false)
    expect(result.watchedLeap).toBe(true)
    expect(result.gateOpened).toBe(true)
    expect(result.heldPlate).toBe(true)
    expect(result.cleared).toBe(true)
    expect(sim.deaths).toBe(0)
    expect(sim.goalReached).toBe(true)
    // The slime is sitting on the plate and holds the gate open as Pip walks through it.
    const plateSlime = sim.enemies.enemies.find((e) => e.kind === 'mirror-slime' && e.baseX === PLATE_SLIME_X)
    expect(plateSlime?.slimeState).toBe('rest')
    expect(plateSlime!.x).toBeLessThan(PLATE_RIGHT)
    expect(plateSlime!.x + plateSlime!.w).toBeGreaterThan(PLATE_LEFT)
    expect(sim.switches.doors[0].open).toBe(true)
    // The room is long enough to show both beats but not a slog.
    expect(result.frames).toBeGreaterThan(400)
    expect(result.frames).toBeLessThan(1500)
  })

  it('cannot be cleared without the trick: the gate blocks the way and the slime never moves', () => {
    const sim = newRoomSim()
    const result = play(sim, 'no-trick', 1500)
    expect(result.cleared).toBe(false)
    expect(result.died).toBe(false)
    expect(sim.goalReached).toBe(false)
    // Pip reached the closed gate and could get no further.
    expect(sim.player.x).toBeGreaterThan(GATE_X - TILE * 2)
    expect(sim.player.x).toBeLessThan(GATE_X)
    // Neither slime ever left its home: without a warp the plate is never held by one.
    for (const slime of sim.enemies.enemies) {
      expect(slime.slimeState).toBe('rest')
      expect([slime.x, slime.y]).toEqual([slime.baseX, slime.baseY])
    }
    expect(sim.switches.doors[0].open).toBe(false)
  })

  it('cannot be cleared without the slime: a sweep of Echo spots near the gate and plate stops never warps past it', () => {
    // With both slimes removed, the only way through the gate would be Pip holding the plate himself
    // while an Echo waits in the gate's box: the door is open on the warp frame (Pip stands on the
    // plate) and stays open while he overlaps the doorway. Sweep every Echo spot near the gate (each
    // stop beside the closed gate, tapping C at every jump frame) against every stop on the plate.
    let placedAnywhere = 0
    let overlappedGate = 0
    let cleared = 0
    const stops: number[] = []
    for (let halfCol = 2 * (C.corridorFirst - 1); halfCol <= 2 * (C.gate - 1); halfCol++) stops.push(halfCol * (TILE / 2))
    stops.push(GATE_X - PLAYER_W) // flush against the closed gate
    for (const stopX of stops) {
      for (let tapFrame = 1; tapFrame <= 20; tapFrame++) {
        const sim = newRoomSim()
        sim.enemies.enemies.length = 0 // the slimes removed: only Pip can press the plate
        const door = sim.switches.doors[0]
        // Walk right (hopping the step) to the stop beside the closed gate.
        let jumpFrames = 0
        for (let i = 0; i < 900; i++) {
          const p = sim.player
          if (p.grounded && p.x >= stopX) break
          const input = { ...IDLE, right: true }
          if (jumpFrames > 0) {
            input.jump = true
            jumpFrames -= 1
          }
          if (p.grounded && wallAhead(sim, 1) && jumpFrames === 0) {
            input.jump = true
            input.jumpPressed = true
            jumpFrames = 16
          }
          stepSim(sim, input)
        }
        // Jump and tap C at `tapFrame`: an Echo placement if the spot is free.
        for (let i = 0; i < 70; i++) {
          const input = { ...IDLE, jump: i < 16 }
          if (i === 0) input.jumpPressed = true
          if (i === tapFrame) {
            input.echoPressed = true
            input.echoHeldF = 1
          }
          stepSim(sim, input)
          if (i > tapFrame && sim.player.grounded) break
        }
        const echo = sim.field.echoes[0]
        if (echo !== undefined) {
          placedAnywhere += 1
          if (echo.x + echo.w > door.x && echo.x < door.x + door.w) overlappedGate += 1
        }
        // Walk back to a stop on the plate, hold C (the door opens while Pip stands on the plate, so
        // a warp to an Echo in the doorway would be accepted), then hold Right to slip through.
        walkTo(sim, PLATE_STAND_X)
        expect(sim.player.x).toBeGreaterThanOrEqual(PLATE_LEFT)
        expect(sim.player.x + PLAYER_W).toBeLessThanOrEqual(PLATE_RIGHT)
        for (let i = 1; i <= 12; i++) stepSim(sim, { ...IDLE, echoPressed: i === 1, echoHeldF: i })
        for (let i = 0; i < 400; i++) stepSim(sim, { ...IDLE, right: true })
        if (sim.goalReached) cleared += 1
      }
    }
    // No Echo can ever be placed overlapping the gate's box, so no warp can land Pip in the doorway.
    expect(overlappedGate).toBe(0)
    expect(cleared).toBe(0)
    // The sweep really did place Echoes beside the gate: it is not passing vacuously.
    expect(placedAnywhere).toBeGreaterThan(0)
  })

  it('a player who stomps the plate slime is not stuck: it re-forms at home and the room clears', () => {
    const sim = newRoomSim()
    const slime = sim.enemies.enemies.find((e) => e.kind === 'mirror-slime' && e.baseX === PLATE_SLIME_X)
    if (slime === undefined) throw new Error('no plate slime')

    // Run right (hopping the step) and jump at the ledge's foot, landing on the slime from above.
    let stomped = false
    let jumpFrames = 0
    let jumped = false
    const wallAhead = (): boolean => {
      const p = sim.player
      const row = Math.floor((p.y + p.h - 1) / TILE)
      const first = Math.floor((p.x + PLAYER_W) / TILE)
      const last = Math.floor((p.x + PLAYER_W + TILE) / TILE)
      for (let col = first; col <= last; col++) if (isSolid(tileAt(sim.map, col, row))) return true
      return false
    }
    for (let i = 0; i < 600 && !stomped; i++) {
      const p = sim.player
      const input = { ...IDLE, right: true }
      if (jumpFrames > 0) {
        input.jump = true
        jumpFrames -= 1
      }
      if (p.grounded && wallAhead() && jumpFrames === 0) {
        input.jump = true
        input.jumpPressed = true
        jumpFrames = 16
      }
      if (p.grounded && p.x >= STOMP_JUMP_X && !jumped) {
        input.jump = true
        input.jumpPressed = true
        jumpFrames = 16
        jumped = true
      }
      stepSim(sim, input)
      if (slime.slimeState === 'squashed') stomped = true
    }
    expect(stomped).toBe(true)
    expect(slime.dead).toBe(false)
    expect(sim.deaths).toBe(0)

    // Step off the ledge before the slime re-forms at its home, wait for the re-form, then clear the
    // room with the same script.
    for (let i = 0; i < 120; i++) stepSim(sim, { ...IDLE, left: true })
    expect(sim.deaths).toBe(0)
    for (let i = 0; i < MIRROR_SLIME_REFORM_F + 5; i++) stepSim(sim, IDLE)
    expect(slime.slimeState).toBe('rest')
    expect([slime.x, slime.y]).toEqual([slime.baseX, slime.baseY])

    const result = play(sim, 'trick')
    expect(result.died).toBe(false)
    expect(result.cleared).toBe(true)
    expect(sim.goalReached).toBe(true)
  })

  it('a refused warp leaves the slime at its home and the room ready to retry', () => {
    const sim = newRoomSim()
    const slime = sim.enemies.enemies.find((e) => e.kind === 'mirror-slime' && e.baseX === PLATE_SLIME_X)
    if (slime === undefined) throw new Error('no plate slime')
    // Walk onto the plate (hopping the step) with no Echo alive and come to rest there.
    walkTo(sim, PLATE_STAND_X)
    expect(sim.player.x).toBeGreaterThanOrEqual(PLATE_LEFT)
    expect(sim.player.x + PLAYER_W).toBeLessThanOrEqual(PLATE_RIGHT)
    expect(sim.player.grounded).toBe(true)
    // Pip is inside the plate slime's range, so only the refused warp keeps it at home.
    const dist = Math.hypot(
      sim.player.x + PLAYER_W / 2 - (slime.x + slime.w / 2),
      sim.player.y + sim.player.h / 2 - (slime.y + slime.h / 2),
    )
    expect(dist).toBeLessThanOrEqual(MIRROR_SLIME_RANGE)
    expect(slime.slimeState).toBe('rest')
    // Hold the Echo key with nothing alive: the warp is refused and the slime stays home.
    for (let i = 1; i <= 12; i++) stepSim(sim, { ...IDLE, echoPressed: i === 1, echoHeldF: i })
    expect(sim.warpRefused).toBe(true)
    expect(slime.slimeState).toBe('rest')
    expect([slime.x, slime.y]).toEqual([slime.baseX, slime.baseY])
    // The gate was open only because Pip stood on the plate; stepping off shuts it again, and the
    // slime is still at home — the room is ready to retry.
    for (let i = 0; i < 60 && sim.player.x > PLATE_LEFT - 20; i++) stepSim(sim, { ...IDLE, left: true })
    expect(sim.player.x).toBeLessThan(PLATE_LEFT)
    expect(sim.switches.doors[0].open).toBe(false)
    expect(slime.slimeState).toBe('rest')
    // The leap takes the announce and leap times it says it does.
    expect(MIRROR_SLIME_ANNOUNCE_F + MIRROR_SLIME_LEAP_F).toBeLessThan(120)
  })
})
