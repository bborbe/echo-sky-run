// The views of `test-5-4` "THE ELEVENTH HOUR" (5-4 § 10 point 5): the `looks` keep every landing, or
// its mark, in the picture at view widths 398 px (16:9) and 358 px (16:10), from the place where Pip
// has to decide.

import { describe, expect, it } from 'vitest'
import { TILE } from '../../physics/constants.ts'
import { Camera, lookRight, VIEW_H } from '../../render/camera.ts'
import { isOneWay, isSolid, parseLevel, tileAt } from '../../physics/tilemap.ts'
import { LEVEL_META, LEVEL_ROWS } from './test-5-4.level.ts'

const map = parseLevel(LEVEL_ROWS)

describe('test-5-4 keeps every landing or its mark in the picture at view widths 398 and 358 px', () => {
  it('shows the far bank, the net and the way out, the plate and gate, and 3b’s deck’s end from where Pip decides', () => {
    // [view width, Pip's column at the decision, floor row, column that must be in view, its landing row]
    const cases = [
      [398, 24, 36, 42, 36], // step 1: the far bank from the pillar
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
})
