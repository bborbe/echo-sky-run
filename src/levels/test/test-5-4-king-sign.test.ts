// The king's room of 5-4 (step 2), made fair (2026-12-29): the sign moves into the chamber (col 56,
// row 35) and shows the move in two pictures — Pip in the jump, running, taps the Echo key and the ghost
// leaves him to the right; then the ghost far right, the king rolling after it past the net, and Pip
// already on the net, climbing up.
//
//   * the operator's own recorded play (`2026-12-29-operator-64a2e74-80336`, the 87 s of which 56 s were
//     spent standing at col 56): the board is whole in the picture from every place the operator stood
//     and from every cast, at 16:9 (960x540) and 4:3 (640x480); the old 44 x 28 board at col 42 is out
//     of the picture from the standing spot at both sizes, the control;
//   * the operator's two wasted ghosts (cast at a standstill: vx 0.09 and 0.00 at frames 2689 and 3311)
//     are replayed with a walking-speed ghost (WALK_MAX 1.25 px/f) instead: the king goes after it past
//     col 66 in 2 of 2 — the control with the operator's own cast speeds keeps him at col 61.
//
// The recorded inputs are the operator's own, replayed from the start through the real `stepSim` with
// the game's own camera step, as the shell runs it.

import { describe, expect, it } from 'vitest'
import { createSim, stepSim, type SimInput } from '../../game/sim.ts'
import { WALK_MAX, TILE } from '../../physics/constants.ts'
import { parseLevel } from '../../physics/tilemap.ts'
import { CAMERA_LOOK_MARGIN_X, Camera, logicalViewWidth, lookHoldMargin, lookRight, lookTop, VIEW_H } from '../../render/camera.ts'
import { LEAD_SIGN_LIFT, leadSignBox } from '../../render/lead-sign.ts'
import { viewSettles } from '../../render/view-rest.ts'
import { flagRules } from '../level-rules.ts'
import { decodeInputs } from '../replay-format.ts'
import { LEVEL_META, LEVEL_ROWS, ROOM_5_4_COLS as C } from './test-5-4.level.ts'

const rules = flagRules(LEVEL_META as never)
/** The two picture sizes the sign is judged on: 16:9 (960x540) and 4:3 (640x480). */
const VIEW_16_9 = logicalViewWidth(960, 540)
const VIEW_4_3 = logicalViewWidth(640, 480)
/** The frames of the operator's two wasted ghosts (cast at a standstill) and of the successful cast. */
const WASTED_CASTS = [2689, 3311] as const
const GOOD_CAST = 7131
/** The operator's recorded 5-4 play of 2026-12-29, frames 1..7160: through step 2's successful cast. */
const OPERATOR_INPUTS =
  '37x0,51x1,1x71,10x31,1x21,7x0,17xw,80x0,1x61,10x21,32x31,2x21,8x0,7xw,15x0,4x1,1x71,22x31,1x21,4x0,4x1,1x71,6x31,28x0,3xw,59x0,1hg,8h0,27x0,23x1,1x71,38x31,1x1,62x0,12x1,10x9,1xf1,48xb1,1xa1,130x0,4x8,3x9,1xf1,18xb1,2xa1,10x0,2x1,1x71,21x31,31x0,10x1,1x9,1xf1,24xb1,7x8,13x0,1x8,2x9,1xf1,13xb1,2xa1,1x8,9x0,15xw,96x0,2x9,1xf1,37xb1,1xa1,2x21,102x0,5x8,16x9,1xf1,38xb1,1hr1,4hb1,4h9,1x8,10x9,1xf1,15xb1,1hj1,3h31,2h1,3h0,79x0,1x61,1x21,15x31,1x21,7x0,10x1,20x0,8x1,1x71,21x31,1x21,103x0,4x1,1x71,52x31,1x21,18x0,22xw,1xC1,21xy1,2x21,68x0,35x1,11x9,1xf1,24xb1,1x8,5x0,21xw,59x0,45x1,5x9,1xf1,10xb1,3x8,9x0,15xw,57x0,4x8,12x9,1xf1,91xb1,1hr1,8hb1,92xb1,5x9,1xf1,11xb1,35x9,1xf1,3xb1,45x9,1xf1,10xb1,1x31,2x21,12x0,12x1,27x0,1x61,2x21,9xy1,66x0,11xw,48x0,22xw,29x0,12xw,15x0,9x1,1x71,3x31,4x21,7x0,1hg,8h0,47x0,21x1,29x0,17x1,9x0,1x61,9x21,18x0,15x1,17x0,14x1,107x0,30xw,7x0,17xw,1xC1,8xy1,1x21,33x0,20x1,19x0,27x1,37x0,11x1,25x0,15x1,47x0,1x61,8x21,2x0,1hg,8h0,76x0,1hg,6h0,18x0,1hg,8h0,1hw,64xw,87x0,44x1,3353x0,50xw,8x0,18x1,1x71,15x31,23x1,11x0,1x1,11x9,1xf1,10xb1,1x8,2x0,1hg,5h0,14x0,10xw'

interface SpotFrame {
  readonly frame: number
  readonly pipX: number
  readonly vx: number
  readonly grounded: boolean
  readonly camX: number
  readonly camY: number
  readonly echoRoom: number
  /** True on the frame a ghost was placed. */
  readonly cast: boolean
  /** The placed ghost's speed, on the cast frame. */
  readonly echoVx: number | undefined
  /** The placed ghost's top y, on the cast frame. */
  readonly echoY: number | undefined
}

/**
 * Replay the operator's recorded inputs through the real `stepSim` with the camera stepped as the game
 * steps it: after the step, dt 1, the look's own 16 px margin, and a respawn lets go of the shift.
 */
function replayOperator(width: number): SpotFrame[] {
  const levelMap = parseLevel(LEVEL_ROWS)
  const sim = createSim(levelMap, undefined, rules)
  const inputs = decodeInputs(OPERATOR_INPUTS)
  const cam = new Camera()
  cam.setViewWidth(width)
  cam.startRun()
  const frames: SpotFrame[] = []
  let deaths = sim.deaths
  for (let i = 0; i < inputs.length; i++) {
    const before = sim.field.echoes.length
    stepSim(sim, inputs[i]!)
    if (sim.deaths !== deaths) {
      deaths = sim.deaths
      cam.resetShift()
    }
    const p = sim.player
    const look = lookRight(LEVEL_META.looks, p.x, p.y)
    cam.update(
      p.x,
      p.y,
      p.h,
      levelMap.cols * TILE,
      levelMap.rows * TILE,
      p.vx,
      viewSettles(p, sim.field.echoes, sim.cargo.cargo),
      1,
      undefined,
      look,
      lookTop(LEVEL_META.looks, p.x, p.y),
      look === undefined ? undefined : CAMERA_LOOK_MARGIN_X,
      false,
      false,
      undefined,
      sim.cameraStop,
      look === undefined ? false : lookHoldMargin(LEVEL_META.looks, p.x, p.y),
    )
    const placed = sim.field.echoes.length > before ? sim.field.echoes[sim.field.echoes.length - 1] : undefined
    frames.push({
      frame: i + 1,
      pipX: p.x,
      vx: p.vx,
      grounded: p.grounded,
      camX: cam.x,
      camY: cam.y,
      echoRoom: sim.echoRoom,
      cast: placed !== undefined,
      echoVx: placed?.vx,
      echoY: placed?.y,
    })
  }
  return frames
}

/**
 * The places where the operator stood in step 2 (room 1): the still frames (grounded, |vx| < 0.05) of
 * every standing spell of at least 20 frames, plus every frame a ghost was cast there.
 */
function operatorSpots(frames: readonly SpotFrame[]): SpotFrame[] {
  const spots: SpotFrame[] = []
  let still: SpotFrame[] = []
  const flush = (): void => {
    if (still.length >= 20) spots.push(...still)
    still = []
  }
  for (const f of frames) {
    if (f.echoRoom !== 1) {
      flush()
      continue
    }
    if (f.cast) spots.push(f)
    if (f.grounded && Math.abs(f.vx) < 0.05) still.push(f)
    else flush()
  }
  flush()
  return spots
}

const whollyInView = (box: { x: number; y: number; w: number; h: number }, f: SpotFrame, width: number): boolean =>
  box.x >= f.camX && box.x + box.w <= f.camX + width && box.y >= f.camY && box.y + box.h <= f.camY + VIEW_H

describe('5-4 step 2’s sign stands in the chamber, whole in the picture from every place the operator stood', () => {
  const ROOM = LEVEL_META.echoRooms[1]!
  const BOX = leadSignBox(ROOM.sign.col, ROOM.sign.row)
  /** The old 44 x 28 board at col 42, row 35, the control: the place the operator could not see from col 56. */
  const OLD_BOX = { x: Math.round(42 * TILE + TILE / 2 - 22), y: (35 + 1) * TILE - 6 - 28, w: 44, h: 28 }

  it('is the room’s own picture at col 56, row 35: a 140 x 78 board hung 38 px above the chamber floor on its post', () => {
    expect(ROOM.picture).toBe('leads')
    expect(ROOM.sign).toEqual({ col: 56, row: 35 })
    expect(ROOM.sign).toEqual(C.sign1)
    expect(BOX).toEqual({ x: 834, y: 460, w: 140, h: 78 })
    expect(BOX.y + BOX.h).toBe(36 * TILE - LEAD_SIGN_LIFT)
    expect(LEAD_SIGN_LIFT).toBe(38)
  })

  it('hangs above Pip’s head and a normal cast’s ghost, and clear of the king at his resting place', () => {
    // Pip on the chamber floor (row 36, top y 576): his top is y 562 (small Pip, 14 px tall).
    const pipTop = 36 * TILE - 14
    expect(pipTop).toBe(562)
    expect(pipTop - (BOX.y + BOX.h), 'the foot is 24 px above Pip’s head').toBe(24)
    // The ghost of the operator's good cast (f7131) was left in the air 24.5 px above the floor: its top
    // at y 552.5, below the board's foot at 538.
    const frames = replayOperator(VIEW_4_3)
    const cast = frames.find((f) => f.echoRoom === 1 && f.frame === GOOD_CAST)!
    expect(cast.echoY, 'the good cast’s ghost top').toBe(552.5)
    expect(BOX.y + BOX.h, 'the foot above a normal cast’s ghost').toBeLessThan(cast.echoY!)
    expect(cast.echoY! - (BOX.y + BOX.h)).toBe(14.5)
    // The king at his resting place (the royal-chaser cell at col 61, row 36; his floor is row 37, top y
    // 592): his 28 x 40 picture is centred on the cell (x 970..998) and reaches up to y 552. The board's
    // right edge (974) lies in that span, so the clearance is the foot: 538, 14 px above the picture.
    const kingX = 61 * TILE + TILE / 2
    const kingFloor = 37 * TILE
    const king = { x: kingX - 14, y: kingFloor - 40, w: 28, h: 40 }
    expect(king).toEqual({ x: 970, y: 552, w: 28, h: 40 })
    const overlaps = BOX.x < king.x + king.w && BOX.x + BOX.w > king.x && BOX.y < king.y + king.h && BOX.y + BOX.h > king.y
    expect(overlaps, 'the board clear of the king at his resting place').toBe(false)
    expect(king.y - (BOX.y + BOX.h), 'the foot 14 px above the king’s crown').toBe(14)
  })

  it('the operator’s own play: the board is whole in the picture from every place they stood and every cast, at 16:9 and 4:3', () => {
    for (const width of [VIEW_16_9, VIEW_4_3]) {
      const frames = replayOperator(width)
      const room1 = frames.filter((f) => f.echoRoom === 1)
      expect(room1.length, `width ${width}: frames in step 2`).toBeGreaterThan(4800)
      // The operator's three casts in step 2: the two wasted ones (at a standstill) and the one that worked.
      const casts = room1.filter((f) => f.cast)
      expect(casts.map((f) => f.frame), `width ${width}: the operator’s casts`).toEqual([...WASTED_CASTS, GOOD_CAST])
      expect(casts[0]!.echoVx, `width ${width}: the first wasted ghost’s speed`).toBeCloseTo(0.09375, 5)
      expect(casts[1]!.echoVx, `width ${width}: the second wasted ghost’s speed`).toBeUndefined()
      expect(casts[2]!.echoVx, `width ${width}: the working ghost’s speed`).toBeCloseTo(WALK_MAX, 5)
      // The standing spots: the 56 s spell at col 56 (3318 frames), the two cast spots and the rest.
      const spots = operatorSpots(frames)
      const long = spots.filter((f) => Math.abs(f.pipX / TILE - 56) < 0.2)
      expect(long.length, `width ${width}: the long spell at col 56`).toBeGreaterThan(3000)
      expect(spots.some((f) => f.frame === WASTED_CASTS[0]), `width ${width}: the cast at f${WASTED_CASTS[0]}`).toBe(true)
      expect(spots.some((f) => f.frame === WASTED_CASTS[1]), `width ${width}: the cast at f${WASTED_CASTS[1]}`).toBe(true)
      expect(spots.some((f) => f.frame === GOOD_CAST), `width ${width}: the cast at f${GOOD_CAST}`).toBe(true)
      // Every spot: the board's whole box (frame and face) is inside the view, horizontally and vertically.
      const cut = spots.filter((f) => !whollyInView(BOX, f, width))
      expect(cut.map((f) => `${f.frame}:${f.pipX / TILE}`), `width ${width}: spots with the sign cut`).toEqual([])
    }
  })

  it('control: the old 44 x 28 board at col 42 is out of the picture from the standing spot at col 56 at both sizes', () => {
    for (const width of [VIEW_16_9, VIEW_4_3]) {
      const frames = replayOperator(width)
      const spot = frames.find((f) => f.echoRoom === 1 && f.frame === 5000)
      expect(spot, `width ${width}: the standing spot at f5000`).toBeDefined()
      expect(whollyInView(OLD_BOX, spot!, width), `width ${width}: the old board at col 42 is cut from col 56`).toBe(false)
    }
  })
})

describe('the operator’s two wasted ghosts, replayed with a walking-speed lead, draw the king past the net', () => {
  const NO_INPUT: SimInput = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false }

  /** Replay the operator's own inputs to `castFrame`, optionally set the placed ghost's speed, then step on. */
  function afterCast(castFrame: number, speed: number | null): { readonly far: number; readonly past66: number; readonly castVx: number | undefined } {
    const levelMap = parseLevel(LEVEL_ROWS)
    const sim = createSim(levelMap, undefined, rules)
    const inputs = decodeInputs(OPERATOR_INPUTS)
    for (let i = 0; i < castFrame; i++) stepSim(sim, inputs[i]!)
    const echo = sim.field.echoes[sim.field.echoes.length - 1]
    expect(echo, `f${castFrame}: the cast ghost exists`).toBeDefined()
    const castVx = echo!.vx
    if (speed !== null) echo!.vx = speed
    // The study's play-on: the operator steps back left while the ghost runs ahead.
    let far = 0
    let past66 = 0
    for (let t = 0; t < 260; t++) {
      stepSim(sim, { ...NO_INPUT, left: sim.player.x > 54 * TILE })
      const king = sim.enemies.enemies.find((e) => e.kind === 'royal-chaser' && e.x < 80 * TILE)
      expect(king, `f${castFrame}: the king of step 2`).toBeDefined()
      far = Math.max(far, king!.x / TILE)
      if (king!.x / TILE > 66) past66 += 1
    }
    return { far, past66, castVx }
  }

  it('both wasted casts carried a ghost at a standstill (0.09 and 0.00 px/f): with a walking ghost (1.25 px/f) the king goes past col 66 in 2 of 2', () => {
    for (const frame of WASTED_CASTS) {
      const control = afterCast(frame, null)
      // The control: the operator's own cast speed leaves the king at his start, col 61.
      expect(control.far, `f${frame}: the king stays at col 61 with the operator’s own ghost`).toBeCloseTo(61, 1)
      expect(control.past66, `f${frame}: the king never passes col 66 with the operator’s own ghost`).toBe(0)
      expect(control.castVx ?? 0, `f${frame}: the operator’s ghost was left almost at a stand`).toBeLessThan(0.1)
      // The repair: a walking ghost (WALK_MAX, the cap without the run key) draws the king past col 66.
      const walk = afterCast(frame, WALK_MAX)
      expect(walk.far, `f${frame}: the king passes col 66 after a walking ghost`).toBeGreaterThan(66)
      expect(walk.past66, `f${frame}: the king stays past col 66 a while`).toBeGreaterThan(0)
    }
  })
})
