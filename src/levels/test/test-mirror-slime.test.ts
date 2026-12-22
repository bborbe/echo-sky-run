import { describe, expect, it } from 'vitest'
import { createSim, stepSim, type SimInput, type SimState } from '../../game/sim.ts'
import { NO_INPUT } from '../../physics/player.ts'
import { PLAYER_W, TILE } from '../../physics/constants.ts'
import { isSolid, parseLevel, tileAt } from '../../physics/tilemap.ts'
import { MIRROR_SLIME_ANNOUNCE_F, MIRROR_SLIME_LEAP_F, MIRROR_SLIME_REFORM_F } from '../../game/enemies.ts'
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
const STEP_TOP = 9 * TILE
const WATCH_SLIME_X = C.watchSlime * TILE
const PLATE_SLIME_X = C.plateSlime * TILE
const GATE_X = C.gate * TILE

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
        if (p.x > 66) input.left = true
        else if (p.x < 60) input.right = true
        if (p.grounded && wallAhead(p.x > 66 ? -1 : 1) && jumpFrames === 0) pressJump()
        if (onFloor && p.x >= 60 && p.x <= 66 && Math.abs(p.vx) < 0.05) {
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
        if (onStep && p.x >= 136 && jumpFrames === 0) pressJump()
        if (onPlatform && p.x >= 190) phase = 'watch-hold'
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
        if (p.x < 548) input.right = true
        else if (Math.abs(p.vx) < 0.05) {
          if (p.x < 586) {
            if (p.vx < 0.6) input.right = true
          } else if (p.x > 600) {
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
        if (p.x > 590) input.left = true
        else if (Math.abs(p.vx) < 0.05) {
          if (p.x > 548) {
            if (p.vx > -0.6) input.left = true
          } else if (p.x < 544) {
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
    for (let row = 0; row <= C.plateRoofTopRow - 2; row++) {
      expect(rows[row][C.gate]).toBe('#')
    }
    expect(rows[C.floorRow][C.gate]).toBe('#')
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
    expect(plateSlime?.x).toBeGreaterThan(C.plate * TILE - 16)
    expect(plateSlime?.x).toBeLessThan(C.plate * TILE + 16)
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
      if (p.grounded && p.x >= 384 && !jumped) {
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
    // Walk to the plate with no Echo alive and hold the Echo key: refused, nobody moves.
    for (let i = 0; i < 400 && sim.player.x < C.plate * TILE + 2; i++) stepSim(sim, { ...IDLE, right: true })
    for (let i = 1; i <= 12; i++) stepSim(sim, { ...IDLE, echoPressed: i === 1, echoHeldF: i })
    expect(sim.warpRefused).toBe(true)
    expect(slime.slimeState).toBe('rest')
    expect([slime.x, slime.y]).toEqual([slime.baseX, slime.baseY])
    expect(sim.switches.doors[0].open).toBe(false)
    // The leap takes the announce and leap times it says it does.
    expect(MIRROR_SLIME_ANNOUNCE_F + MIRROR_SLIME_LEAP_F).toBeLessThan(120)
  })
})
