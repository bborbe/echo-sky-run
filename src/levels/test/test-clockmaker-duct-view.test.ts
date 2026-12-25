// The view width and what of the far right is in the picture when Pip stands at the slit wall.
import { describe, expect, it } from 'vitest'
import { Camera, logicalViewWidth, VIEW_H } from '../../render/camera.ts'
import { DUCT_KEY, DUCT_SHUTTER, DUCT_WALL_X, DUCT_COLS, DUCT_ROWS, DUCT_FLOOR_Y } from './test-clockmaker-duct.ts'
import { TILE } from '../../physics/constants.ts'

function visible(box: { x: number; w: number }, left: number, viewW: number): number {
  return Math.max(0, Math.min(box.x + box.w, left + viewW) - Math.max(box.x, left))
}

describe('view width and what is in the picture at the slit', () => {
  it('measures the view and the visible shutter and key at the slit', () => {
    const worldW = DUCT_COLS * TILE
    const worldH = DUCT_ROWS * TILE
    for (const [w, h, name] of [
      [1920, 1080, '16:9'],
      [1280, 720, '16:9'],
      [1280, 800, '16:10'],
      [1024, 768, '4:3'],
    ] as const) {
      const viewW = logicalViewWidth(w, h)
      const cam = new Camera()
      cam.setViewWidth(viewW)
      cam.reset()
      // Stand at the slit wall (x 144, feet on the floor), still, and let the view settle.
      for (let f = 0; f < 240; f++) cam.update(DUCT_WALL_X, DUCT_FLOOR_Y - 14, 14, worldW, worldH, 0, true, 1)
      const left = cam.x
      const shutterPx = visible(DUCT_SHUTTER, left, viewW)
      const keyPx = visible(DUCT_KEY, left, viewW)
      console.log(`VIEW ${name} ${w}x${h}: view width ${viewW} px (VIEW_H ${VIEW_H}), camera left ${left} px, picture x ${left}..${left + viewW}; shutter (x ${DUCT_SHUTTER.x}..${DUCT_SHUTTER.x + DUCT_SHUTTER.w}) visible ${shutterPx} of 16 px; key (x ${DUCT_KEY.x}..${DUCT_KEY.x + DUCT_KEY.w}) visible ${keyPx} of 32 px`)
      expect(viewW).toBe(logicalViewWidth(w, h))
    }
    // Also with the lean while he runs at the wall leftwards (vx = -2.25): the view stays clamped at 0.
    const cam = new Camera()
    cam.setViewWidth(398)
    cam.reset()
    for (let f = 0; f < 240; f++) cam.update(DUCT_WALL_X, DUCT_FLOOR_Y - 14, 14, worldW, worldH, -2.25, true, 1)
    console.log(`VIEW with leftward lean at the wall: camera left ${cam.x}`)
    expect(cam.x).toBe(0)
  })
})
