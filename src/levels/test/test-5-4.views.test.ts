// The views of `test-5-4` "THE ELEVENTH HOUR" (5-4 § 10 point 5): the `looks` keep every landing, or
// its mark, in the picture at view widths 398 px (16:9), 299 px (4:3, 640x480) and 358 px (16:10), from
// the place where Pip has to decide.

import { describe, expect, it } from 'vitest'
import { stepSim } from '../../game/sim.ts'
import { TILE } from '../../physics/constants.ts'
import { CAMERA_LOOK_MARGIN_X, Camera, logicalViewWidth, lookRight, lookTop, VIEW_H } from '../../render/camera.ts'
import { isOneWay, isSolid, parseLevel, tileAt } from '../../physics/tilemap.ts'
import { LEVEL_META, LEVEL_ROWS, ROOM_5_4_COLS as C } from './test-5-4.level.ts'
import { room5Way, stair3bPlan, toRoom3, toRoom5 } from './test-5-4-player.ts'

const map = parseLevel(LEVEL_ROWS)
/** The logical view widths of the three windows the sign and the look are judged on: 16:9, 4:3, 16:10. */
const VIEW_16_9 = logicalViewWidth(960, 540)
const VIEW_4_3 = logicalViewWidth(640, 480)
const VIEW_16_10 = 358

describe('test-5-4 keeps every landing or its mark in the picture at view widths 398, 299 and 358 px', () => {
  it('shows the far bank, the net and the way out, the plate and gate, and 3b’s deck’s end from where Pip decides', () => {
    // [view width, Pip's column at the decision, floor row, column that must be in view, its landing row]
    const cases = [
      [VIEW_16_9, 24, 36, 41, 36], // step 1: the far bank from the pillar (the look 10 → 44 holds the view over)
      [VIEW_16_9, 50, 36, 67, 28], // step 2: the net and the way out from the chamber
      [VIEW_16_9, 76, 28, 94, 28], // step 3: the plate and the gate from the first warp spot
      [VIEW_16_9, 107, 18, 126, 18], // 3b: the deck's end from the front lamp
      [VIEW_4_3, 24, 36, 41, 36], // step 1 at 4:3: the far bank from the pillar too
      [VIEW_16_10, 24, 36, 41, 36],
      [VIEW_16_10, 50, 36, 67, 28],
      [VIEW_16_10, 76, 28, 94, 28],
      [VIEW_16_10, 107, 18, 126, 18],
    ] as const
    for (const [width, col, floorRow, far, landRow] of cases) {
      const x = col * TILE
      const cam = new Camera()
      cam.setViewWidth(width)
      for (let f = 0; f < 120; f++) {
        const look = lookRight(LEVEL_META.looks, x)
        cam.update(x, floorRow * TILE - 14, 14, map.cols * TILE, map.rows * TILE, 0, true, 1, undefined, look, undefined, look === undefined ? undefined : CAMERA_LOOK_MARGIN_X)
      }
      expect(cam.x + width, `width ${width}, col ${col}: col ${far} in view`).toBeGreaterThanOrEqual(far * TILE + 8)
      // A look holds the view over as far as it must, never nearer Pip than its own 16 px margin.
      expect(x - cam.x, `width ${width}, Pip at col ${col}`).toBeGreaterThanOrEqual(CAMERA_LOOK_MARGIN_X)
      // A solid part of the landing's column, or its one-way mark (3b's boards), is in the vertical picture.
      let seen = false
      for (let r = landRow; r < map.rows && r * TILE < cam.y + VIEW_H; r++) {
        const ch = tileAt(map, far, r)
        if ((isSolid(ch) || isOneWay(ch)) && (r + 1) * TILE > cam.y) seen = true
      }
      expect(seen, `width ${width}, landing row ${landRow} or its mark at col ${far} in view`).toBe(true)
    }
  })

  it('step 1: the far bank is in view before the stomp at 16:9 and 4:3, and Pip, the wheel and the beetle stay in view', () => {
    // The look (10 → 44) starts at the pit's first column: from the boarding place (col 10) on, the view
    // holds the wheel (cols 11..19: x 184..312) and the beetle (col 24: x 384..400) in the picture, and at
    // the stomp on the pillar (col 24) the far bank (col 41: x 656) is in the picture too.
    const viewAt = (width: number, col: number, floorRow: number): { x: number; right: number } => {
      const x = col * TILE
      const cam = new Camera()
      cam.setViewWidth(width)
      for (let f = 0; f < 120; f++) {
        const look = lookRight(LEVEL_META.looks, x)
        cam.update(x, floorRow * TILE - 14, 14, map.cols * TILE, map.rows * TILE, 0, true, 1, undefined, look, undefined, look === undefined ? undefined : CAMERA_LOOK_MARGIN_X)
      }
      return { x: cam.x, right: cam.x + width }
    }
    for (const width of [VIEW_16_9, VIEW_4_3]) {
      // The boarding place (the ledge's edge at col 10): the wheel, the beetle and Pip in view.
      const board = viewAt(width, C.pit1First, 38)
      expect(board.x, `width ${width}: the wheel's left edge in view from the boarding place`).toBeLessThanOrEqual(184)
      expect(board.right, `width ${width}: the wheel's right edge in view from the boarding place`).toBeGreaterThanOrEqual(312)
      expect(board.right, `width ${width}: the beetle in view from the boarding place`).toBeGreaterThanOrEqual(400)
      expect(board.x, `width ${width}: Pip in view at the boarding place`).toBeLessThanOrEqual(C.pit1First * TILE)
      // On the wheel (col 15): the beetle stays in view.
      const onWheel = viewAt(width, C.windmill.col, 36)
      expect(onWheel.x, `width ${width}: Pip in view on the wheel`).toBeLessThanOrEqual(C.windmill.col * TILE)
      expect(onWheel.right, `width ${width}: the beetle in view on the wheel`).toBeGreaterThanOrEqual(400)
      // At the stomp on the pillar (col 24): the far bank, Pip and the beetle in view.
      const stomp = viewAt(width, C.pillar, 36)
      expect(stomp.right, `width ${width}: the far bank (col 41) in view at the stomp`).toBeGreaterThanOrEqual(C.bank1First * TILE + 8)
      expect(stomp.x, `width ${width}: Pip in view at the stomp`).toBeLessThanOrEqual(C.pillar * TILE)
      expect(stomp.right, `width ${width}: the beetle in view at the stomp`).toBeGreaterThanOrEqual((C.pillar + 1) * TILE)
    }
  })

  it('on the scripted approach the deck’s end is in view at the front lamp and the stream’s gate while Pip waits on the bank, at 398 and 358 px', () => {
    // The Codex probe: cam.x + width < targetCol * TILE sampled during the real plays, with the game's
    // own camera step (the look's 16 px margin, the grounded settle, the real vx).
    const cameraStep = (cam: Camera, s: { player: { x: number; y: number; h: number; vx: number; grounded: boolean } }): void => {
      const look = lookRight(LEVEL_META.looks, s.player.x)
      cam.update(
        s.player.x,
        s.player.y + s.player.h,
        s.player.h,
        map.cols * TILE,
        map.rows * TILE,
        s.player.vx,
        s.player.grounded,
        1,
        undefined,
        look,
        lookTop(LEVEL_META.looks, s.player.x),
        look === undefined ? undefined : CAMERA_LOOK_MARGIN_X,
      )
    }
    for (const width of [398, 358]) {
      // 3b: at the front lamp (col 107) the deck's end (col 126) must be in the picture.
      {
        const sim = toRoom3(false)
        const move = stair3bPlan()[0]!
        const cam = new Camera()
        cam.setViewWidth(width)
        let atLamp = 0
        let shortAtLamp = 0
        for (let f = 0; f < 2500 && sim.echoRoom < 5 && sim.deaths === 0; f++) {
          stepSim(sim, move(sim, f) ?? { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false, echoHeldF: 0 })
          cameraStep(cam, sim)
          const x = sim.player.x
          if (sim.player.grounded && x >= C.lamp3bFront.col * TILE && x < (C.lamp3bFront.col + 1) * TILE) {
            atLamp += 1
            if (cam.x + width < 126 * TILE) shortAtLamp += 1
          }
        }
        expect(atLamp, `width ${width}: the play reaches the front lamp`).toBeGreaterThan(0)
        expect(shortAtLamp, `width ${width}: the deck’s end is in view at the front lamp`).toBe(0)
      }
      // Step 4: while Pip waits on the bank (cols 146..150) the stream's gate (col 163) must be in the picture.
      {
        const sim = toRoom5(false)
        const move = room5Way()
        const cam = new Camera()
        cam.setViewWidth(width)
        let onBank = 0
        let shortAtBank = 0
        for (let f = 0; f < 2500 && sim.echoRoom < 6 && sim.deaths === 0; f++) {
          stepSim(sim, move(sim, f) ?? { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false, echoHeldF: 0 })
          cameraStep(cam, sim)
          const x = sim.player.x
          if (sim.player.grounded && x >= 146 * TILE && x < 150.5 * TILE) {
            onBank += 1
            if (cam.x + width < C.gate4.col * TILE) shortAtBank += 1
          }
        }
        expect(onBank, `width ${width}: the play stands on the bank`).toBeGreaterThan(0)
        expect(shortAtBank, `width ${width}: the stream’s gate is in view from the bank`).toBe(0)
      }
    }
  })
})
