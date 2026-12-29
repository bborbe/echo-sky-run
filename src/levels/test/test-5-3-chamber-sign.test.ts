// 5-3's right chamber (3b's first room): its board stands inside the chamber, whole in the picture
// from every standing place at 16:9 and 4:3, clear of the bob and the ghost pad above it, and it shows
// the way on — the ball's left arrow throws Pip left through the window, no ghost, no Echo key.
//
// The 14 refused Echo presses of the operator's own 2026-12-29 run (`test-5-3-chamber-presses.ts`),
// played on from the same state with the move the board shows — wait right of the ball, run left when
// the arrow on the ball turns left (frame 80 of its 160-frame swing), keep left held — all get
// through. A control that starts 20 to 30 frames before the turn gets through in 1 of 28.

import { describe, expect, it } from 'vitest'
import { NO_ASSISTS } from '../../game/assists.ts'
import { PENDULUM, PENDULUM_TURN_F, pendulumBob, pendulumDropPoints, pendulumPivotAt } from '../../game/pendulum.ts'
import { createSim, stepSim, type SimInput, type SimState } from '../../game/sim.ts'
import { PLAYER_W, SMALL_H, SUPER_H, TILE } from '../../physics/constants.ts'
import { parseLevel, tileAt } from '../../physics/tilemap.ts'
import {
  CAMERA_LOOK_MARGIN_X,
  Camera,
  logicalViewWidth,
  lookBottomMargin,
  lookInAir,
  lookRight,
  lookTop,
  lookTopDown,
  VIEW_H,
} from '../../render/camera.ts'
import { THROWN_SIGN_H, THROWN_SIGN_LIFT, THROWN_SIGN_W, thrownSignBox } from '../../render/thrown-sign.ts'
import { cloneSim } from '../../toolkit/reachability.ts'
import { flagRules } from '../level-rules.ts'
import { decodeInputs } from '../replay-format.ts'
import { CHAMBER_PRESS_FRAMES, CHAMBER_PRESSES_INPUTS } from './test-5-3-chamber-presses.ts'
import { LEVEL_META, LEVEL_ROWS, ROOM_5_3_COLS as C } from './test-5-3.level.ts'

const map = parseLevel(LEVEL_ROWS)
const rules = flagRules(LEVEL_META as never)
/** The right chamber's floor top row and its y in px. */
const FLOOR_ROW = 50
const FLOOR_Y = FLOOR_ROW * TILE
/** Where the shown move waits: right of the ball (col 90.25). */
const WAIT_X = 1444
const NO_INPUT: SimInput = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false }

const overlaps = (a: { x: number; y: number; w: number; h: number }, b: { x: number; y: number; w: number; h: number }): boolean =>
  a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y

/** The camera as the game steps it from a standing place, settled after 180 frames. */
function cameraAt(width: number, x: number, top: number, h: number): Camera {
  const cam = new Camera()
  cam.setViewWidth(width)
  for (let f = 0; f < 180; f++) {
    cam.update(
      x,
      top,
      h,
      map.cols * TILE,
      map.rows * TILE,
      0,
      true,
      1,
      undefined,
      lookRight(LEVEL_META.looks, x),
      lookTop(LEVEL_META.looks, x),
      CAMERA_LOOK_MARGIN_X,
      lookTopDown(LEVEL_META.looks, x),
      lookInAir(LEVEL_META.looks, x),
      lookBottomMargin(LEVEL_META.looks, x),
    )
  }
  return cam
}

describe('the board of 5-3’s right chamber stands inside the chamber and is whole in view', () => {
  it('is the room’s picture at col 95 row 49, clear of the bob’s whole swing and the ghost pad above it', () => {
    const room = LEVEL_META.echoRooms[3]!
    expect(room.picture).toBe('thrownLeft')
    expect(room.sign).toEqual({ col: 95, row: 49 })
    expect(room.echoes).toBe(1)
    expect(room.lamp).toEqual(C.lamp3b)
    expect(tileAt(map, 95, FLOOR_ROW)).toBe('#')
    expect([THROWN_SIGN_W, THROWN_SIGN_H, THROWN_SIGN_LIFT]).toEqual([72, 54, 6])
    const box = thrownSignBox(95, 49)
    expect(box).toEqual({ x: 1492, y: 740, w: 72, h: 54 })
    // Inside the chamber: right of the fence (col 82) and left of the wall (col 98), its foot on the floor row 50.
    expect(box.x).toBeGreaterThan(C.fence3b * TILE)
    expect(box.x + box.w).toBeLessThanOrEqual(98 * TILE)
    expect(box.y + box.h).toBe(FLOOR_Y - THROWN_SIGN_LIFT)
    // Clear of the bob across its whole 160-frame swing.
    const pivot = pendulumPivotAt(C.pivot3b.col, C.pivot3b.row)
    expect(pivot).toMatchObject({ col: 85, row: 40, x: 85 * TILE + TILE / 2, y: 40 * TILE + TILE / 2 })
    for (let f = 0; f < PENDULUM.period; f++) {
      const bob = pendulumBob(pivot, f)
      expect(overlaps(box, bob), `frame ${f}: the bob ${JSON.stringify(bob)}`).toBe(false)
    }
    // Clear of the ghost pad above it: the drop marker's brackets and its down arrow at the right drop point.
    const drops = pendulumDropPoints(pivot)
    expect(Math.round(drops.right.x / TILE)).toBe(93)
    for (const [name, drop] of [['left', drops.left], ['right', drops.right]] as const) {
      const pad = { x: Math.round(drop.x) - 1, y: Math.round(drop.y) - 8, w: 32, h: 15 }
      expect(overlaps(box, pad), `the ${name} drop pad ${JSON.stringify(pad)}`).toBe(false)
    }
  })

  it('is whole in the picture from every standing place in the chamber at 16:9 and 4:3, with the pad and the turning bob', () => {
    const widths = [logicalViewWidth(960, 540), logicalViewWidth(640, 480)]
    expect(widths).toEqual([398, 299])
    const box = thrownSignBox(95, 49)
    const pivot = pendulumPivotAt(C.pivot3b.col, C.pivot3b.row)
    const turnBob = pendulumBob(pivot, PENDULUM_TURN_F)
    const rightDrop = pendulumDropPoints(pivot).right
    const pad = { x: Math.round(rightDrop.x) - 1, y: Math.round(rightDrop.y) - 8, w: 32, h: 15 }
    for (const width of widths) {
      for (const h of [SMALL_H, SUPER_H]) {
        for (let col = C.right3bFirst; col <= C.right3bLast; col++) {
          for (const x of [col * TILE, (col + 1) * TILE - PLAYER_W]) {
            const cam = cameraAt(width, x, FLOOR_Y - h, h)
            const where = `width ${width} h ${h} col ${col} x ${x}`
            expect(cam.x, `${where}: the sign’s left edge`).toBeLessThanOrEqual(box.x)
            expect(cam.x + width, `${where}: the sign’s right edge`).toBeGreaterThanOrEqual(box.x + box.w)
            expect(cam.y, `${where}: the sign’s top`).toBeLessThanOrEqual(box.y)
            expect(cam.y + VIEW_H, `${where}: the sign’s foot`).toBeGreaterThanOrEqual(box.y + box.h)
            // The pad above the sign and the bob at the turn (its arrow left) stay in the picture too.
            expect(cam.x + width, `${where}: the pad’s right edge`).toBeGreaterThanOrEqual(pad.x + pad.w)
            expect(cam.x, `${where}: the pad’s left edge`).toBeLessThanOrEqual(pad.x)
            expect(cam.y, `${where}: the pad’s top`).toBeLessThanOrEqual(pad.y)
            expect(cam.y + VIEW_H, `${where}: the pad’s bottom`).toBeGreaterThanOrEqual(pad.y + pad.h)
            expect(cam.x, `${where}: the turning bob’s left edge`).toBeLessThanOrEqual(turnBob.x)
            expect(cam.x + width, `${where}: the turning bob’s right edge`).toBeGreaterThanOrEqual(turnBob.x + turnBob.w)
            expect(cam.y, `${where}: the turning bob’s top`).toBeLessThanOrEqual(turnBob.y)
            expect(cam.y + VIEW_H, `${where}: the turning bob’s bottom`).toBeGreaterThanOrEqual(turnBob.y + turnBob.h)
          }
        }
      }
    }
    // The place the measured move waits at is one of them.
    const wait = cameraAt(299, WAIT_X, FLOOR_Y - SMALL_H, SMALL_H)
    expect(wait.x).toBeLessThanOrEqual(box.x)
    expect(wait.x + 299).toBeGreaterThanOrEqual(box.x + box.w)
  })
})

/**
 * The shown move, from a state in the chamber: walk to WAIT_X (right of the ball), wait there, then at
 * the turn `go` of the 160-frame swing hold left (in the 6-frame window from `go` on). Returns the
 * frames until the next room is reached (the 3b left-chamber flag claims), or -1.
 */
function shownMove(from: SimState, go: number): { frames: number; deaths: number } {
  const sim = cloneSim(from)
  const room = sim.echoRoom
  const deaths = sim.deaths
  let running = false
  for (let t = 0; t < 1200; t++) {
    const p = sim.player
    let input = NO_INPUT
    if (!running && p.grounded && Math.abs(p.x - WAIT_X) <= 3 && sim.frames % PENDULUM.period >= go && sim.frames % PENDULUM.period < go + 6) running = true
    if (running) input = { ...NO_INPUT, left: true }
    else if (p.grounded && Math.abs(p.x - WAIT_X) > 3) input = { ...NO_INPUT, left: p.x > WAIT_X, right: p.x < WAIT_X }
    stepSim(sim, input)
    if (running && sim.player.grounded && sim.player.x < 84 * TILE) running = false
    if (sim.echoRoom > room) return { frames: t + 1, deaths: sim.deaths - deaths }
  }
  return { frames: -1, deaths: sim.deaths - deaths }
}

describe('the 14 refused presses of the operator’s 5-3 run get through with the move the board shows', () => {
  /** Replay the operator's recorded prefix and copy out the 14 press states in the right chamber. */
  function pressStates(): { frame: number; state: SimState; x: number; room: number }[] {
    const sim = createSim(map, NO_ASSISTS, rules)
    const inputs = decodeInputs(CHAMBER_PRESSES_INPUTS, 7372)
    const out: { frame: number; state: SimState; x: number; room: number }[] = []
    for (const input of inputs) {
      stepSim(sim, input)
      const inChamber = sim.player.x >= C.right3bFirst * TILE && sim.player.x <= (C.right3bLast + 1) * TILE
      if (input.echoPressed && sim.echoRoom === 3 && inChamber) {
        out.push({ frame: sim.frames, state: cloneSim(sim), x: sim.player.x, room: sim.echoRoom })
      }
    }
    return out
  }

  it('finds the 14 presses in the chamber, each with no ghost in hand and no Echo placed', () => {
    const presses = pressStates()
    expect(presses.map((p) => p.frame)).toEqual([...CHAMBER_PRESS_FRAMES])
    expect(presses).toHaveLength(14)
    for (const p of presses) {
      expect(p.room, `frame ${p.frame}: the right chamber`).toBe(3)
      expect(p.x, `frame ${p.frame}: inside the chamber`).toBeGreaterThanOrEqual(C.right3bFirst * TILE)
      expect(p.x, `frame ${p.frame}: inside the chamber`).toBeLessThanOrEqual((C.right3bLast + 1) * TILE)
      expect(p.state.echoesLeft, `frame ${p.frame}: no ghost in hand`).toBe(0)
      expect(p.state.field.echoes, `frame ${p.frame}: the press placed no Echo`).toHaveLength(0)
    }
  })

  it('all 14 get through with the shown move: wait right of the ball, run left at the turn, keep left held', () => {
    const presses = pressStates()
    const results = presses.map((p) => shownMove(p.state, PENDULUM_TURN_F))
    for (const [i, r] of results.entries()) {
      expect(r.frames, `press ${presses[i]!.frame}: through`).toBeGreaterThan(0)
      expect(r.deaths, `press ${presses[i]!.frame}: no death`).toBe(0)
      expect(r.frames, `press ${presses[i]!.frame}: 4.5 to 8.7 s`).toBeGreaterThanOrEqual(270)
      expect(r.frames, `press ${presses[i]!.frame}: 4.5 to 8.7 s`).toBeLessThanOrEqual(520)
    }
  })

  it('control: starting 20 to 30 frames before the turn gets through in 1 of 28', () => {
    const presses = pressStates()
    let ok = 0
    for (const go of [50, 60]) {
      for (const p of presses) if (shownMove(p.state, go).frames > 0) ok += 1
    }
    expect(ok).toBe(1)
  })
})
