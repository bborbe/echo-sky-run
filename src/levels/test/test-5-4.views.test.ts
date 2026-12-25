// The views of `test-5-4` "THE ELEVENTH HOUR" (5-4 § 10 point 5): the `looks` keep every landing, or
// its mark, in the picture at view widths 398 px (16:9) and 358 px (16:10), from the place where Pip
// has to decide.

import { describe, expect, it } from 'vitest'
import { stepSim } from '../../game/sim.ts'
import { TILE } from '../../physics/constants.ts'
import { CAMERA_LOOK_MARGIN_X, Camera, lookRight, lookTop, VIEW_H } from '../../render/camera.ts'
import { isOneWay, isSolid, parseLevel, tileAt } from '../../physics/tilemap.ts'
import { LEVEL_META, LEVEL_ROWS, ROOM_5_4_COLS as C } from './test-5-4.level.ts'
import { room5Way, stair3bPlan, toRoom3, toRoom5 } from './test-5-4-player.ts'

const map = parseLevel(LEVEL_ROWS)

describe('test-5-4 keeps every landing or its mark in the picture at view widths 398 and 358 px', () => {
  it('shows the far bank, the net and the way out, the plate and gate, and 3b’s deck’s end from where Pip decides', () => {
    // [view width, Pip's column at the decision, floor row, column that must be in view, its landing row]
    const cases = [
      [398, 24, 36, 42, 36], // step 1: the far bank from the pillar (the look starts at the wheel, col 15)
      [398, 50, 36, 67, 28], // step 2: the net and the way out from the chamber
      [398, 76, 28, 94, 28], // step 3: the plate and the gate from the first warp spot
      [398, 107, 18, 126, 18], // 3b: the deck's end from the front lamp
      [358, 24, 36, 42, 36],
      [358, 50, 36, 67, 28],
      [358, 76, 28, 94, 28],
      [358, 107, 18, 126, 18],
    ] as const
    for (const [width, col, floorRow, far, landRow] of cases) {
      const x = col * TILE
      const cam = new Camera()
      cam.setViewWidth(width)
      for (let f = 0; f < 120; f++) cam.update(x, floorRow * TILE - 14, 14, map.cols * TILE, map.rows * TILE, 0, true, 1, undefined, lookRight(LEVEL_META.looks, x))
      expect(cam.x + width, `width ${width}, col ${col}: col ${far} in view`).toBeGreaterThanOrEqual(far * TILE + 8)
      expect(x - cam.x, `width ${width}, Pip at col ${col}`).toBeGreaterThanOrEqual(32)
      // A solid part of the landing's column, or its one-way mark (3b's boards), is in the vertical picture.
      let seen = false
      for (let r = landRow; r < map.rows && r * TILE < cam.y + VIEW_H; r++) {
        const ch = tileAt(map, far, r)
        if ((isSolid(ch) || isOneWay(ch)) && (r + 1) * TILE > cam.y) seen = true
      }
      expect(seen, `width ${width}, landing row ${landRow} or its mark at col ${far} in view`).toBe(true)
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
