// The camera on every recorded live-level run, in 4:3: frames outside a glide match master's camera
// within floating-point rounding, and at every Echo press no gear, cable or gate that is in the
// picture on master is out of it now.
import { describe, expect, it } from 'vitest'
import { createSim, stepSim } from '../game/sim.ts'
import { RATING_INPUTS } from '../levels/rating-inputs.ts'
import { simRulesFor } from '../levels/sim-rules.ts'
import { TILE } from '../physics/constants.ts'
import { parseLevel, tileAt, RIGGING } from '../physics/tilemap.ts'
import {
  Camera,
  CAMERA_DEADZONE_X,
  CAMERA_EASE_X,
  CAMERA_GLIDE_X,
  CAMERA_LEAD_FALL,
  CAMERA_LEAD_RAMP,
  CAMERA_LEAD_X,
  CAMERA_LOOK_MARGIN_X,
  logicalViewWidth,
  lookBottomMargin,
  lookHoldMargin,
  lookInAir,
  lookRight,
  lookTop,
  lookTopDown,
  VIEW_H,
} from './camera.ts'
import { levelDrawMeta } from './draw-meta.ts'
import { viewSettles } from './view-rest.ts'

/** Frames after a stop during which the glide may still be easing (the look-ahead fades in 14). */
const GLIDE_FRAMES = Math.ceil(1 / CAMERA_LEAD_FALL) + 2

/** Master's camera (a132d815), horizontal and vertical, to compare against. */
class MasterCamera {
  x = 0
  y = 0
  over = 0
  topLift = 0
  topMargin = 48
  bottomMargin = 48
  unsettled = true
  viewW = 398
  setViewWidth(viewW: number): void {
    this.viewW = viewW
  }
  resetShift(): void {
    this.x -= this.over
    this.over = 0
  }
  update(
    playerX: number,
    playerY: number,
    playerH: number,
    worldW: number,
    worldH: number,
    vx = 0,
    settles = false,
    dt = 1,
    keepY?: number,
    keepRight?: number,
    keepTop?: number,
    keepRightMargin: number = 40,
    keepTopDown = false,
    keepTopInAir = false,
    bottomMargin: number = 48,
  ): void {
    const clamp = (v: number, l: number, h: number): number => Math.max(l, Math.min(v, h))
    const lean = CAMERA_LEAD_X * clamp(vx / CAMERA_LEAD_RAMP, -1, 1)
    const focus = playerX + 6 + lean
    const from = this.x - this.over
    const viewCentre = from + this.viewW / 2
    let wantX = from
    if (focus > viewCentre + CAMERA_DEADZONE_X) wantX = focus - CAMERA_DEADZONE_X - this.viewW / 2
    else if (focus < viewCentre - CAMERA_DEADZONE_X) wantX = focus + CAMERA_DEADZONE_X - this.viewW / 2
    this.x = clamp(wantX, 0, Math.max(0, worldW - this.viewW))
    if (keepRight !== undefined || this.over !== 0) {
      const most = Math.max(0, worldW - this.viewW) - this.x
      const over = keepRight === undefined ? 0 : clamp(Math.min(keepRight - this.viewW, playerX - keepRightMargin) - this.x, 0, most)
      const gap = over - this.over
      const share = gap * (1 - Math.pow(1 - CAMERA_EASE_X, Math.max(dt, 0)))
      const glide = CAMERA_GLIDE_X * Math.max(dt, 0)
      this.over = Math.abs(gap) < 0.25 ? over : Math.min(most, this.over + clamp(share, -glide, glide))
      this.x += this.over
    }
    const top = playerY
    const bottom = playerY + playerH
    const rest = bottom - 144
    const lift = keepTop !== undefined && (keepTopDown || rest > keepTop) ? rest - keepTop : 0
    const liftGap = lift - this.topLift
    this.topLift = Math.abs(liftGap) < 0.5 ? lift : this.topLift + liftGap * (1 - Math.pow(1 - 0.1, Math.max(dt, 0)))
    let wantY = this.y
    if (settles) {
      const target = rest - this.topLift
      const gap = target - wantY
      if (this.unsettled || Math.abs(gap) < 0.5) wantY = target
      else wantY += gap * (1 - Math.pow(1 - 0.1, Math.max(dt, 0)))
      this.unsettled = false
    } else if (keepTopInAir && keepTop !== undefined && wantY < keepTop) {
      wantY += (keepTop - wantY) * (1 - Math.pow(1 - 0.1, Math.max(dt, 0)))
    }
    const marginGap = bottomMargin - this.bottomMargin
    this.bottomMargin = Math.abs(marginGap) < 0.25 ? bottomMargin : this.bottomMargin + marginGap * (1 - Math.pow(1 - 0.1, Math.max(dt, 0)))
    if (keepTopInAir) this.topMargin = 16
    else this.topMargin += (48 - this.topMargin) * (1 - Math.pow(1 - 0.1, Math.max(dt, 0)))
    if (bottom > wantY + VIEW_H - this.bottomMargin) wantY = bottom - (VIEW_H - this.bottomMargin)
    else if (top < wantY + this.topMargin) wantY = top - this.topMargin
    if (keepY !== undefined && wantY < keepY - VIEW_H) wantY = Math.min(keepY - VIEW_H, Math.max(wantY, top - 16))
    this.y = clamp(wantY, 0, Math.max(0, worldH - VIEW_H))
    if (keepTopInAir && !settles) this.topLift = rest - this.y
  }
}

interface Box {
  readonly x: number
  readonly y: number
  readonly w: number
  readonly h: number
}

function overlaps(a: Box, b: Box): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y
}

describe('the camera on the recorded live-level runs, 4:3', () => {
  const viewW = logicalViewWidth(1440, 1080)
  const replayIds = RATING_INPUTS.filter((r) => r.replay !== undefined).map((r) => r.id)

  it('covers every recorded live level', () => {
    expect(replayIds.length).toBeGreaterThanOrEqual(20)
  })

  for (const id of replayIds) {
    it(`${id}: frames outside a glide equal master’s camera, and a press keeps every gear, cable and gate in view`, () => {
      const entry = RATING_INPUTS.find((r) => r.id === id)!
      const replay = entry.replay!
      const map = parseLevel(replay.rows)
      const rules = simRulesFor(id)
      const meta = levelDrawMeta(id)
      const sim = createSim(map, undefined, rules)
      const cam = new Camera()
      const master = new MasterCamera()
      cam.setViewWidth(viewW)
      master.setViewWidth(viewW)
      const worldW = map.cols * TILE
      const worldH = map.rows * TILE
      const rigging: Box[] = []
      for (let r = 0; r < map.rows; r++) {
        for (let c = 0; c < map.cols; c++) {
          if (tileAt(map, c, r) === RIGGING) rigging.push({ x: c * TILE, y: r * TILE, w: TILE, h: TILE })
        }
      }
      const failures: string[] = []
      let glideUntil = -1
      let frame = 0
      for (const input of replay.inputs) {
        const deathsBefore = sim.deaths
        const restartsBefore = sim.roomRestarts
        const warpBefore = sim.warpFired
        stepSim(sim, input)
        frame += 1
        const p = sim.player
        const keepRight = lookRight(meta.looks, p.x, p.y)
        const keepTop = lookTop(meta.looks, p.x, p.y)
        const keepTopDown = lookTopDown(meta.looks, p.x, p.y)
        const keepTopInAir = lookInAir(meta.looks, p.x, p.y)
        const args = [
          p.x,
          p.y,
          p.h,
          worldW,
          worldH,
          p.vx,
          viewSettles(p, sim.field.echoes, sim.cargo.cargo),
          1,
          undefined,
          keepRight,
          keepTop,
          keepRight === undefined ? undefined : CAMERA_LOOK_MARGIN_X,
          keepTopDown,
          keepTopInAir,
        ] as const
        if (sim.deaths > deathsBefore) {
          cam.resetShift()
          master.resetShift()
        }
        if (sim.roomRestarts > restartsBefore) (cam as unknown as { resetLag?: () => void }).resetLag?.()
        if (sim.warpFired && !warpBefore && !sim.warpRefused) (cam as unknown as { resetLag?: () => void }).resetLag?.()
        const bottomMargin = lookBottomMargin(meta.looks, p.x, p.y)
        const holdMargin = keepRight !== undefined && lookHoldMargin(meta.looks, p.x, p.y)
        cam.update(...args, bottomMargin, sim.cameraStop, holdMargin)
        master.update(...args, bottomMargin)
        if (sim.cameraStop) glideUntil = frame + GLIDE_FRAMES
        if (frame > glideUntil) {
          // A look that asks for `holdMargin` keeps the view's left edge at its margin on Pip where master's
          // shift ran off with him (a jump from a standstill: the lead-ahead grows faster than the shift
          // gives back); every other frame equals master's.
          const heldAtMargin = holdMargin && p.x - master.x < CAMERA_LOOK_MARGIN_X
          if (!heldAtMargin && Math.abs(cam.x - master.x) > 1e-9) {
            failures.push(`${id} frame ${frame}: x ${cam.x} vs master ${master.x} with no glide`)
          }
          if (Math.abs(cam.y - master.y) > 1e-9) {
            failures.push(`${id} frame ${frame}: y ${cam.y} vs master ${master.y}`)
          }
        }
        if (input.echoPressed) {
          const masterView: Box = { x: master.x, y: master.y, w: viewW, h: VIEW_H }
          const newView: Box = { x: cam.x, y: cam.y, w: viewW, h: VIEW_H }
          const objects: (Box & { readonly kind: string })[] = [
            ...sim.switches.switches.map((s) => ({ ...s, kind: 'gear' })),
            ...sim.switches.doors.map((d) => ({ ...d, kind: 'gate' })),
            ...rigging.map((b) => ({ ...b, kind: 'cable' })),
          ]
          for (const o of objects) {
            if (overlaps(o, masterView) && !overlaps(o, newView)) {
              failures.push(
                `${id} frame ${frame}: ${o.kind} at ${o.x},${o.y} in master’s picture (left ${master.x}) is out of the new one (left ${cam.x})`,
              )
            }
          }
        }
      }
      expect(failures.slice(0, 10), failures.join('\n')).toEqual([])
    }, 15_000)
  }
})
