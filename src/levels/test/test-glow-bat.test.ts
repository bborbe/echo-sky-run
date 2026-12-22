import { describe, expect, it } from 'vitest'
import { createSim, stepSim, type SimInput, type SimState } from '../../game/sim.ts'
import { NO_INPUT } from '../../physics/player.ts'
import { PLAYER_W, TILE } from '../../physics/constants.ts'
import { isSolid, parseLevel, tileAt } from '../../physics/tilemap.ts'
import { resolveLevel } from '../resolve.ts'
import { simRulesFor } from '../sim-rules.ts'
import { findTestRoom } from '../test-rooms.ts'
import { GLOW_BAT_ROOM_COLS, LEVEL_META, LEVEL_ROWS } from './test-glow-bat.level.ts'

// The Glow-Bat test room, driven through the real fixed step. The scripted player plays the room the
// way the room's comment describes: watch the first bat dive from a safe spot, climb to the platform,
// place an Echo mid-air under the second bat, step off the dive spot, wait for the bat to return,
// warp back to the Echo and walk to the goal. A second run warps back early and must be hurt, after
// which the room is retried from the respawn and cleared.

const IDLE: SimInput = { ...NO_INPUT, echoPressed: false }

const FLOOR_TOP = GLOW_BAT_ROOM_COLS.floorRow * TILE
const PLATFORM_TOP = GLOW_BAT_ROOM_COLS.platformTopRow * TILE
const WATCH_BAT_X = GLOW_BAT_ROOM_COLS.watchBat * TILE
const PLATFORM_BAT_X = GLOW_BAT_ROOM_COLS.platformBat * TILE

type Mode = 'wait' | 'early' | { readonly warpAt: number }

interface PlayResult {
  readonly cleared: boolean
  readonly died: boolean
  readonly frames: number
  /** True once the first bat was seen to leave hover and dive while Pip watched. */
  readonly watchedDive: boolean
  /** True once the second bat was seen to leave hover and dive at the Echo spot. */
  readonly baitedDive: boolean
  /** Frames from placing the bait Echo to the warp arriving, or -1 when no warp fired. */
  readonly arrivalAfterPlace: number
  /** The second bat's phase on the frame the warp arrived, or null when no warp fired. */
  readonly arrivalState: string | null
  /** The second bat's phase on the frame Pip was hurt, or null when he was not hurt. */
  readonly hitState: string | null
  /** True when the second bat was gone (stomped) by the end of the run. */
  readonly batStomped: boolean
}

/**
 * A scripted player for the room. `wait` waits for the second bat's dive cycle to finish before
 * warping back; `early` warps back as soon as Pip lands after placing the Echo; `{ warpAt: n }`
 * holds the Echo key so the warp arrives `n` frames after the bait Echo was placed, wherever the
 * player is then (standing still while the key is held).
 */
function play(sim: SimState, mode: Mode, maxFrames = 2400): PlayResult {
  const map = sim.map
  const deathsAtStart = sim.deaths
  type Phase =
    | 'watch-run'
    | 'watch-wait'
    | 'climb'
    | 'platform-walk'
    | 'platform-stop'
    | 'bait-jump'
    | 'retreat'
    | 'wait-bat'
    | 'hold-warp'
    | 'to-goal'
    | 'after'
  let phase: Phase = 'watch-run'
  let jumpFrames = 0
  let hold = 0
  let jumpedWatch = false
  let placedWatch = false
  let placedBait = false
  let sawWatchLeave = false
  let watchedDive = false
  let sawBaitLeave = false
  let baitedDive = false
  let frames = 0
  let placeFrame = -1
  let arrivalAfterPlace = -1
  let arrivalState: string | null = null
  let hitState: string | null = null
  const warpAt = typeof mode === 'object' ? mode.warpAt : null

  const batAt = (baseX: number) => {
    const bat = sim.enemies.enemies.find((e) => e.kind === 'glow-bat' && e.baseX === baseX)
    if (bat === undefined) throw new Error(`no glow-bat at ${baseX}`)
    return bat
  }
  const watchBat = batAt(WATCH_BAT_X)
  const platformBat = batAt(PLATFORM_BAT_X)

  const wallAhead = (): boolean => {
    const p = sim.player
    const row = Math.floor((p.y + p.h - 1) / TILE)
    const first = Math.floor((p.x + PLAYER_W) / TILE)
    const last = Math.floor((p.x + PLAYER_W + TILE) / TILE)
    for (let col = first; col <= last; col++) if (isSolid(tileAt(map, col, row))) return true
    return false
  }

  for (; frames < maxFrames; frames++) {
    if (sim.goalReached || sim.deaths > deathsAtStart) break
    const p = sim.player
    const feet = p.y + p.h
    const onFloor = p.grounded && Math.abs(feet - FLOOR_TOP) < 0.01
    const onPlatform = p.grounded && Math.abs(feet - PLATFORM_TOP) < 0.01
    const input = { ...IDLE }
    if (jumpFrames > 0) {
      input.jump = true
      jumpFrames -= 1
    }
    const pressJump = (): void => {
      input.jump = true
      input.jumpPressed = true
      jumpFrames = 18
    }
    // A tap: the press frame places the Echo (mid-air) and the next frame releases the key, well
    // short of the 12-frame warp hold.
    const tapEcho = (): void => {
      input.echoPressed = true
      input.echoHeldF = 1
    }

    switch (phase) {
      case 'watch-run': {
        input.right = p.x < 170
        if (onFloor && !jumpedWatch && p.x >= 110) {
          jumpedWatch = true
          pressJump()
        }
        if (!placedWatch && !p.grounded && p.vy < 0 && feet <= 132) {
          tapEcho()
          placedWatch = true
        }
        if (placedWatch && p.x >= 170) phase = 'watch-wait'
        break
      }
      case 'watch-wait': {
        if (watchBat.batState !== 'hover') sawWatchLeave = true
        if (sawWatchLeave && watchBat.batState === 'hover') {
          watchedDive = true
          phase = 'climb'
        }
        break
      }
      case 'climb': {
        input.right = true
        if (p.grounded && wallAhead() && jumpFrames === 0) pressJump()
        if (onPlatform) phase = 'platform-walk'
        break
      }
      case 'platform-walk': {
        input.right = true
        if (p.x >= 446) phase = 'platform-stop'
        break
      }
      case 'platform-stop': {
        if (p.grounded && Math.abs(p.vx) < 0.01) {
          pressJump()
          phase = 'bait-jump'
        }
        break
      }
      case 'bait-jump': {
        if (!placedBait && !p.grounded && p.vy < 0 && feet <= 66) {
          tapEcho()
          placedBait = true
        }
        if (placedBait && p.grounded) {
          if (mode === 'early') {
            // Warp straight back, while the bat is still announcing: the dive arrives on Pip.
            hold = 0
            phase = 'hold-warp'
          } else {
            phase = 'retreat'
          }
        }
        break
      }
      case 'retreat': {
        input.left = p.x > 452
        if (p.x <= 452) phase = mode === 'wait' ? 'wait-bat' : 'after'
        break
      }
      case 'wait-bat': {
        if (platformBat.batState !== 'hover') sawBaitLeave = true
        if (sawBaitLeave && platformBat.batState === 'hover') {
          baitedDive = true
          hold = 0
          phase = 'hold-warp'
        }
        break
      }
      case 'hold-warp': {
        // A real hold: the key goes down on the first frame and stays down for 12 frames.
        if (hold < 12) {
          input.echoPressed = hold === 0
          input.echoHeldF = hold + 1
          hold += 1
        } else {
          phase = 'to-goal'
        }
        break
      }
      case 'to-goal': {
        input.right = true
        break
      }
      case 'after': {
        break
      }
    }
    // The sweep's hold: scheduled so the warp fires on frame placeFrame + warpAt. A player holding
    // the key stands still; the Echo key goes down on the first held frame.
    if (warpAt !== null && placeFrame >= 0) {
      const holdStart = placeFrame + warpAt - 11
      if (frames >= holdStart && frames <= placeFrame + warpAt) {
        input.left = false
        input.right = false
        input.jump = false
        input.jumpPressed = false
        input.echoPressed = frames === holdStart
        input.echoHeldF = frames - holdStart + 1
      } else if (frames > placeFrame + warpAt) {
        phase = 'after'
      }
    }
    const deathsBefore = sim.deaths
    stepSim(sim, input)
    if (placedBait && placeFrame < 0) placeFrame = frames
    if (
      warpAt !== null &&
      placeFrame >= 0 &&
      arrivalAfterPlace < 0 &&
      frames >= placeFrame + 11 &&
      frames <= placeFrame + 239 &&
      sim.field.echoes.length === 0 &&
      !sim.warpRefused
    ) {
      arrivalAfterPlace = frames - placeFrame
      arrivalState = platformBat.batState
    }
    if (sim.deaths > deathsBefore) hitState = platformBat.batState
  }

  return {
    cleared: sim.goalReached,
    died: sim.deaths > deathsAtStart,
    frames,
    watchedDive,
    baitedDive,
    arrivalAfterPlace,
    arrivalState,
    hitState,
    batStomped: !sim.enemies.enemies.includes(platformBat),
  }
}

function newRoomSim(): SimState {
  return createSim(parseLevel(LEVEL_ROWS), undefined, simRulesFor('test-glow-bat'))
}

describe('the Glow-Bat test room', () => {
  it('loads from its debug id with the warp on', () => {
    const room = findTestRoom('test-glow-bat')
    expect(room).toBeDefined()
    expect(LEVEL_META.id).toBe('test-glow-bat')
    expect(LEVEL_META.warp).toBe(true)
    expect(room?.warp).toBe(true)
    expect(simRulesFor('test-glow-bat')).toEqual({ warp: true })
    expect(resolveLevel('test-glow-bat')).toEqual({ kind: 'test', id: 'test-glow-bat', rows: LEVEL_ROWS })
  })

  it('holds two bats, one spawn, one goal and closed edges', () => {
    const rows = LEVEL_ROWS
    const cells = rows.join('')
    expect(rows).toHaveLength(14)
    expect(cells.split('G').length - 1).toBe(2)
    expect(cells.split('S').length - 1).toBe(1)
    expect(cells.split('F').length - 1).toBe(1)
    for (const row of rows) {
      expect(row.startsWith('#')).toBe(true)
      expect(row.endsWith('#')).toBe(true)
    }
    const sim = newRoomSim()
    expect(sim.enemies.enemies.map((e) => e.kind)).toEqual(['glow-bat', 'glow-bat'])
    expect(sim.rules.warp).toBe(true)
  })

  it('is cleared by a scripted player: the first dive is watched safely, the second is waited out', () => {
    const sim = newRoomSim()
    const result = play(sim, 'wait')
    expect(result.died).toBe(false)
    expect(result.watchedDive).toBe(true)
    expect(result.baitedDive).toBe(true)
    expect(result.cleared).toBe(true)
    expect(sim.deaths).toBe(0)
    expect(sim.goalReached).toBe(true)
    // The room is long enough to show both beats but not a slog.
    expect(result.frames).toBeGreaterThan(400)
    expect(result.frames).toBeLessThan(1500)
  })

  it('warping back into the second dive hurts, and the room can be retried and cleared', () => {
    const sim = newRoomSim()
    const early = play(sim, 'early')
    expect(early.died).toBe(true)
    expect(early.cleared).toBe(false)
    expect(sim.deaths).toBe(1)
    // The death puts Pip back at the start, not in a dead end.
    expect(sim.player.x).toBe(sim.respawn.x)
    expect(sim.player.y).toBe(sim.respawn.y)

    // From the respawn the same script clears the room.
    const retry = play(sim, 'wait')
    expect(retry.died).toBe(false)
    expect(retry.cleared).toBe(true)
    expect(sim.goalReached).toBe(true)
  })

  it('warping back late in the dive hurts, and the diving bat is not stomped', () => {
    // The bat's dive ends 72 frames after the Echo is placed (45 announce + 27 dive); a warp that
    // arrives late in that dive drops Pip onto the diving bat, which must hurt rather than be stomped.
    const sim = newRoomSim()
    const result = play(sim, { warpAt: 66 })
    expect(result.arrivalAfterPlace).toBe(66)
    expect(result.arrivalState).toBe('dive')
    expect(result.hitState).toBe('dive')
    expect(result.died).toBe(true)
    expect(sim.deaths).toBe(1)
    expect(result.batStomped).toBe(false)
  })

  it('warping back during the pause stomps the bat and leaves Pip unhurt', () => {
    // The pause runs from frame 72 to frame 116 after the Echo is placed: Pip arrives on the Echo
    // spot above the resting bat and lands on its head — a stomp, allowed again during the pause.
    const sim = newRoomSim()
    const result = play(sim, { warpAt: 95 })
    expect(result.arrivalAfterPlace).toBe(95)
    expect(result.arrivalState).toBe('recover')
    expect(result.died).toBe(false)
    expect(sim.deaths).toBe(0)
    expect(result.batStomped).toBe(true)
  })

  // The sweep runs the whole room once per warp arrival frame. It is split in two so no single
  // test runs long: the first covers the announce, the dive and the pause; the second the way home.
  const sweep = (from: number, to: number) => {
    const rows: { arrival: number; state: string | null; hit: string | null; died: boolean; stomped: boolean }[] = []
    for (let warpAt = from; warpAt <= to; warpAt++) {
      const sim = newRoomSim()
      const r = play(sim, { warpAt })
      expect(r.arrivalAfterPlace, `warp at ${warpAt} did not arrive`).toBe(warpAt)
      rows.push({ arrival: r.arrivalAfterPlace, state: r.arrivalState, hit: r.hitState, died: r.died, stomped: r.batStomped })
    }
    return rows
  }

  it('sweep of the warp frame, announce through pause: hurt during announce and dive, never hurt from the pause on', () => {
    // The hold can start on the frame the Echo is placed (a held key places the Echo on its first
    // frame), so the earliest warp arrival is 11 frames after placement; the Echo's 240-frame life
    // allows arrivals up to frame 239, and this half sweeps 11..120.
    const rows = sweep(11, 120)
    // The pause starts on the first arrival the bat greets in `recover`.
    const pauseStart = rows.find((r) => r.state === 'recover')?.arrival
    expect(pauseStart).toBeDefined()
    if (pauseStart === undefined) return

    // Every arrival while the bat announces or dives — up to the frame before it lands — hurts, and
    // the bat survives: the announcing/diving bat cannot be stomped from above.
    const early = rows.filter((r) => r.arrival <= pauseStart - 2)
    expect(early.length).toBeGreaterThan(50)
    expect(early[0].state).toBe('announce')
    expect(early.some((r) => r.state === 'dive')).toBe(true)
    for (const r of early) {
      expect(r.died, `warp at ${r.arrival} (${r.state}) must hurt`).toBe(true)
      expect(r.stomped, `warp at ${r.arrival} (${r.state}) must not stomp the bat`).toBe(false)
    }
    // The late-dive arrivals hurt while the bat is still diving, not only once it has landed.
    expect(early.some((r) => r.hit === 'dive')).toBe(true)

    // The frame before the pause: the warp lands on the Echo spot while the bat is on its last dive
    // frame and first touches it after the bat has landed — the pause, where a stomp is allowed.
    const edge = rows.find((r) => r.arrival === pauseStart - 1)
    expect(edge?.state).toBe('dive')
    expect(edge?.died).toBe(false)
    expect(edge?.stomped).toBe(true)

    // From the pause on, no warp ever hurts.
    const late = rows.filter((r) => r.arrival >= pauseStart)
    expect(late.length).toBeGreaterThan(40)
    for (const r of late) expect(r.died, `warp at ${r.arrival} (${r.state}) must not hurt`).toBe(false)
    // A warp during the pause stomps the resting bat.
    const pause = rows.filter((r) => r.state === 'recover')
    expect(pause.length).toBeGreaterThan(20)
    for (const r of pause) expect(r.stomped, `warp at ${r.arrival} (recover) should stomp`).toBe(true)
  })

  it('sweep of the warp frame, the way home: no warp from the pause on ever hurts', () => {
    const rows = sweep(121, 239)
    expect(rows).toHaveLength(239 - 121 + 1)
    for (const r of rows) {
      expect(['return', 'hover'], `warp at ${r.arrival} state ${r.state}`).toContain(r.state)
      expect(r.died, `warp at ${r.arrival} (${r.state}) must not hurt`).toBe(false)
    }
  })

  it('the first bat dives to the Echo spot on the floor while the watching player stands clear', () => {
    const sim = newRoomSim()
    const watchBat = sim.enemies.enemies.find((e) => e.kind === 'glow-bat' && e.baseX === WATCH_BAT_X)
    if (watchBat === undefined) throw new Error('no watch bat')
    let placed = false
    let jumped = false
    let jumpFrames = 0
    let sawDive = false
    for (let f = 0; f < 400; f++) {
      const p = sim.player
      const feet = p.y + p.h
      const input = { ...IDLE }
      if (jumpFrames > 0) {
        input.jump = true
        jumpFrames -= 1
      }
      input.right = p.x < 170
      if (p.grounded && !jumped && p.x >= 110) {
        jumped = true
        input.jump = true
        input.jumpPressed = true
        jumpFrames = 18
      }
      if (!placed && !p.grounded && p.vy < 0 && feet <= 132) {
        input.echoPressed = true
        input.echoHeldF = 1
        placed = true
      }
      stepSim(sim, input)
      if (watchBat.batState === 'dive' || watchBat.batState === 'recover') sawDive = true
      expect(sim.deaths).toBe(0)
    }
    expect(placed).toBe(true)
    expect(sawDive).toBe(true)
    // The bat is back at its place and Pip is standing on the floor, unhurt.
    expect(watchBat.batState).toBe('hover')
    expect([watchBat.x, watchBat.y]).toEqual([watchBat.baseX, watchBat.baseY])
    expect(sim.player.grounded).toBe(true)
  })
})
