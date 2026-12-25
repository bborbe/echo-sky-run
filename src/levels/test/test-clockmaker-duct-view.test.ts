// The view width and what of the room is in the picture: at the slit (no view shift; the glowing wire
// carries the lever's state to the 4:3 view) and at the entry (shutter and key fully in the picture).
// Run: npx vitest run --project fast src/levels/test/test-clockmaker-duct-view.test.ts

import { describe, expect, it } from 'vitest'
import { Camera, logicalViewWidth, VIEW_H } from '../../render/camera.ts'
import { CM4_LEVER, CM4_SHUTTER, CM4_SLIT, CM4_WIRE_X0, CM4_WIRE_X1, CM_FLOOR_Y, CM_ROOM4 } from '../../boss/clockmaker.ts'
import { stepSim } from '../../game/sim.ts'
import { TILE } from '../../physics/constants.ts'
import { clockmakerField, key, startClockmakerRoom } from './test-clockmaker-player.ts'
import { CLOCKMAKER_ROOMS } from './test-clockmaker.level.ts'

const ROOM_W = CLOCKMAKER_ROOMS[4].spec.cols * TILE
const ROOM_H = 14 * TILE

function visible(box: { x: number; w: number }, left: number, viewW: number): number {
  return Math.max(0, Math.min(box.x + box.w, left + viewW) - Math.max(box.x, left))
}

/** The camera's left edge after 240 settled frames with Pip at (x, feet). */
function settledLeft(x: number, feet: number, viewW: number): number {
  const cam = new Camera()
  cam.setViewWidth(viewW)
  cam.reset()
  for (let f = 0; f < 240; f++) cam.update(x, feet - 14, 14, ROOM_W, ROOM_H, 0, true, 1)
  return cam.x
}

describe('view width, the slit view and the entry view', () => {
  it('measures the view, the slit view (no shift, the wire at 4:3) and the entry view', () => {
    for (const [w, h, name] of [
      [1920, 1080, '16:9'],
      [1280, 720, '16:9'],
      [1280, 800, '16:10'],
      [1024, 768, '4:3'],
    ] as const) {
      const viewW = logicalViewWidth(w, h)
      // At the slit: Pip at the wall (x 144), standing on the floor and jumping at the slit height.
      for (const feet of [CM_FLOOR_Y, 128]) {
        const left = settledLeft(CM4_SLIT.x + CM4_SLIT.w, feet, viewW)
        expect(left, `no view shift at the slit (${name}, feet ${feet})`).toBe(0)
      }
      const left = settledLeft(CM4_SLIT.x + CM4_SLIT.w, 128, viewW)
      const shutterPx = visible(CM4_SHUTTER, left, viewW)
      const keyPx = visible(CM_ROOM4.key, left, viewW)
      const leverPx = visible(CM4_LEVER, left, viewW)
      const ductPx = visible(CM4_SLIT, left, viewW)
      const wireRunPx = visible({ x: CM4_WIRE_X0, w: CM4_WIRE_X1 - CM4_WIRE_X0 }, left, viewW)
      const wireUpPx = left <= CM4_WIRE_X0 && CM4_WIRE_X0 < left + viewW ? CM4_LEVER.y - 6 : 0
      console.log(`VIEW ${name} ${w}x${h}: view ${viewW} px (VIEW_H ${VIEW_H}); at the slit camera left ${left}, picture x ${left}..${left + viewW}: lever ${leverPx}/16, duct ${ductPx}/128, shutter ${shutterPx}/16, key ${keyPx}/32, wire ceiling run ${wireRunPx}/${CM4_WIRE_X1 - CM4_WIRE_X0}, wire up-leg ${wireUpPx}/${CM4_LEVER.y - 6}`)
      expect(leverPx, 'the lever in the slit is in the picture').toBe(16)
      expect(ductPx, 'the duct is in the picture').toBe(128)
      expect(wireUpPx + wireRunPx, 'the glowing wire is visible from the slit at every view width').toBeGreaterThan(100)
    }
    // At the entry (the flag at the ledge's left end): the shutter is fully in the picture at all three
    // widths; the key at 16:9, 25/32 at 16:10 and not at 4:3 (the plain camera at the flag).
    const flagX = CM_ROOM4.spawn.col * TILE
    for (const [w, h, name] of [
      [1920, 1080, '16:9'],
      [1280, 800, '16:10'],
      [1024, 768, '4:3'],
    ] as const) {
      const viewW = logicalViewWidth(w, h)
      const left = settledLeft(flagX, CM_ROOM4.spawn.row * TILE + TILE, viewW)
      const shutterPx = visible(CM4_SHUTTER, left, viewW)
      const keyPx = visible(CM_ROOM4.key, left, viewW)
      console.log(`VIEW entry ${name}: view ${viewW} px, camera left ${left}, picture x ${left}..${left + viewW}: shutter ${shutterPx}/16, key ${keyPx}/32`)
      expect(shutterPx, `entry ${name}: the shutter is fully in the picture`).toBe(16)
      expect(keyPx, `entry ${name}: the key in the picture`).toBe(name === '16:9' ? 32 : name === '16:10' ? 25 : 0)
    }
  })

  it('the wire lights in the same frame the ghost holds the lever and goes dark when it is let go', () => {
    const sim = startClockmakerRoom(4, false, 180)
    for (let f = 0; f < 400; f++) {
      const p = sim.player
      if (p.grounded && p.x <= CM4_SLIT.x + CM4_SLIT.w + 0.01 && sim.lampGhost === 'carried' && Math.abs(p.y + p.h - CM_FLOOR_Y) < 0.01) break
      stepSim(sim, key(sim.lampGhost === 'carried' ? -1 : 1))
    }
    for (let f = 0; f <= 23; f++) stepSim(sim, key(-1, f < 45, f === 0, false, f === 23))
    let heldAt = -1
    let litAt = -1
    let darkAt = -1
    let releasedAt = -1
    for (let f = 0; f < 400 && darkAt < 0; f++) {
      stepSim(sim, key(-1, f < 10))
      const v = clockmakerField(sim).view
      if (heldAt < 0 && v.leverHeld) heldAt = f
      if (heldAt >= 0 && litAt < 0 && v.wire?.lit === true) litAt = f
      if (heldAt >= 0 && releasedAt < 0 && !v.leverHeld) releasedAt = f
      if (releasedAt >= 0 && darkAt < 0 && v.wire?.lit === false) darkAt = f
    }
    console.log(`WIRE lever held at f ${heldAt}, wire lit at f ${litAt}; lever let go at f ${releasedAt}, wire dark at f ${darkAt}`)
    expect(litAt, 'the wire lights in the same frame the ghost holds the lever').toBe(heldAt)
    expect(darkAt, 'the wire goes dark in the same frame the lever is let go').toBe(releasedAt)
  })
})
