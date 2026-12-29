import { describe, expect, it } from 'vitest'
import { ACCEL, METER_MAX, PLAYER_W, SPRINT_MAX, TILE, WALK_MAX } from '../physics/constants.ts'
import {
  Camera,
  CAMERA_DEADZONE_X,
  CAMERA_EASE_X,
  CAMERA_GLIDE_X,
  CAMERA_KEEP_MARGIN_X,
  CAMERA_LEAD_FALL,
  CAMERA_LEAD_RAMP,
  CAMERA_LEAD_X,
  CAMERA_LOOK_MARGIN_X,
  CAMERA_MARGIN_Y,
  CAMERA_REST_LINE_Y,
  logicalViewWidth,
  lookBottomMargin,
  lookHoldMargin,
  lookInAir,
  lookRight,
  lookTop,
  lookTopDown,
  VIEW_H,
} from './camera.ts'
import { LEVEL_CATALOGUE } from '../levels/catalogue.ts'
import { TEST_ROOMS } from '../levels/test-rooms.ts'
import { createSim, stepSim } from '../game/sim.ts'
import { heightOf } from '../game/power.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { viewSettles } from './view-rest.ts'

const WORLD_W = 400 * TILE
const WORLD_H = 14 * TILE

/** Where Pip's centre sits on screen, in logical pixels. */
function playerScreenX(playerX: number, cameraX: number): number {
  return playerX + PLAYER_W / 2 - cameraX
}

/** The fixed step's own stop event (the sim's `cameraStop`); absent on older builds. */
function stopOf(sim: object): boolean {
  return (sim as { readonly cameraStop?: boolean }).cameraStop === true
}

/** Clear the glide through the camera's explicit cut; a no-op on a build that has no such method. */
function clearGlide(camera: Camera): void {
  ;(camera as unknown as { resetLag?: () => void }).resetLag?.()
}

/** Today's camera (master a132d815), horizontal part, to compare every frame against. */
class TodayCamera {
  x = 0
  over = 0
  viewW = 398
  setViewWidth(viewW: number): void {
    this.viewW = viewW
  }
  resetShift(): void {
    this.x -= this.over
    this.over = 0
  }
  update(playerX: number, worldW: number, vx: number, dt = 1, keepRight?: number, keepRightMargin: number = CAMERA_KEEP_MARGIN_X): void {
    const lean = CAMERA_LEAD_X * Math.max(-1, Math.min(1, vx / CAMERA_LEAD_RAMP))
    const focus = playerX + PLAYER_W / 2 + lean
    const from = this.x - this.over
    const viewCentre = from + this.viewW / 2
    let wantX = from
    if (focus > viewCentre + CAMERA_DEADZONE_X) wantX = focus - CAMERA_DEADZONE_X - this.viewW / 2
    else if (focus < viewCentre - CAMERA_DEADZONE_X) wantX = focus + CAMERA_DEADZONE_X - this.viewW / 2
    const maxX = Math.max(0, worldW - this.viewW)
    this.x = Math.max(0, Math.min(wantX, maxX))
    if (keepRight !== undefined || this.over !== 0) {
      const most = maxX - this.x
      const over =
        keepRight === undefined
          ? 0
          : Math.max(0, Math.min(Math.min(keepRight - this.viewW, playerX - keepRightMargin) - this.x, most))
      const gap = over - this.over
      const share = gap * (1 - Math.pow(1 - CAMERA_EASE_X, Math.max(dt, 0)))
      const glide = CAMERA_GLIDE_X * Math.max(dt, 0)
      this.over = Math.abs(gap) < 0.25 ? over : Math.min(most, this.over + Math.max(-glide, Math.min(share, glide)))
      this.x += this.over
    }
  }
}

/**
 * Walk the camera along a straight line of player positions at a constant speed and report where it
 * ended up. The step is also the velocity each frame sees, so the look-ahead ramps with the speed.
 */
function sweep(
  viewW: number,
  fromX: number,
  toX: number,
  step: number,
  lead: number = CAMERA_LEAD_X,
): { cameraX: number; playerX: number } {
  const camera = new Camera(lead)
  camera.setViewWidth(viewW)
  let last = fromX
  for (let x = fromX; step > 0 ? x <= toX : x >= toX; x += step) {
    last = x
    camera.update(x, 100, 14, WORLD_W, WORLD_H, step)
  }
  return { cameraX: camera.x, playerX: last }
}

describe('camera framing', () => {
  it('leans into the direction of travel by default', () => {
    // The operator rejected a look-ahead that pushed the view up to 30% of the screen ahead of a
    // sprint, then chose 64 px by playing. So the default stays under that rejected ceiling, and at a
    // sprint Pip sits that far nearer the centre than the dead zone alone would leave him.
    expect(CAMERA_LEAD_X).toBeGreaterThan(0)
    expect(CAMERA_LEAD_X).toBeLessThan(0.3 * VIEW_H)

    for (const viewW of [224, 398, 800]) {
      const right = sweep(viewW, 40 * TILE, 200 * TILE, SPRINT_MAX)
      expect(playerScreenX(right.playerX, right.cameraX)).toBeCloseTo(
        viewW / 2 + CAMERA_DEADZONE_X - CAMERA_LEAD_X,
        6,
      )

      const left = sweep(viewW, 360 * TILE, 200 * TILE, -SPRINT_MAX)
      expect(playerScreenX(left.playerX, left.cameraX)).toBeCloseTo(
        viewW / 2 - CAMERA_DEADZONE_X + CAMERA_LEAD_X,
        6,
      )

      // The original guard, kept: arriving from the left and arriving from the right land in the same
      // dead-zone band — offset by the lead, never by a fraction of the view — and Pip stays inside
      // that band plus the lead and one follow step.
      expect(Math.abs(right.cameraX - left.cameraX)).toBeLessThanOrEqual(
        2 * Math.abs(CAMERA_DEADZONE_X - CAMERA_LEAD_X) + 2 * SPRINT_MAX,
      )
      for (const { cameraX, playerX } of [right, left]) {
        expect(Math.abs(playerScreenX(playerX, cameraX) - viewW / 2)).toBeLessThanOrEqual(
          CAMERA_DEADZONE_X + CAMERA_LEAD_X + SPRINT_MAX + 1e-6,
        )
      }
    }
  })

  it('keeps the same lead at a walk and a sprint, so a slow descent is framed like a sprint', () => {
    // The lead used to scale with `vx / SPRINT_MAX`, so it shrank on a slow body and a jump made on a
    // descent landed outside the view the player had. It now reaches its full value by a walking
    // pace, so the framing is speed-independent across the running range.
    expect(CAMERA_LEAD_RAMP).toBeLessThanOrEqual(WALK_MAX)
    for (const viewW of [224, 398, 800]) {
      const walk = sweep(viewW, 40 * TILE, 200 * TILE, WALK_MAX)
      const sprint = sweep(viewW, 40 * TILE, 200 * TILE, SPRINT_MAX)
      expect(playerScreenX(walk.playerX, walk.cameraX)).toBeCloseTo(
        playerScreenX(sprint.playerX, sprint.cameraX),
        6,
      )
    }
  })

  it('takes a configured lead from the camera', () => {
    // `?lead=<px>` reaches the camera as its constructor value, so the framing has to follow it —
    // that is what lets the operator pick the number by playing rather than reading a test.
    const configured = CAMERA_LEAD_X / 2
    for (const viewW of [224, 398, 800]) {
      const right = sweep(viewW, 40 * TILE, 200 * TILE, SPRINT_MAX, configured)
      expect(playerScreenX(right.playerX, right.cameraX)).toBeCloseTo(
        viewW / 2 + CAMERA_DEADZONE_X - configured,
        6,
      )
    }
  })

  it('holds still while Pip is inside the dead zone', () => {
    const camera = new Camera()
    camera.setViewWidth(398)
    // Both positions sit inside the dead zone around the view centre, so neither may scroll. A
    // stopped Pip passes no velocity, so the look-ahead is zero and the band stays symmetric.
    camera.update(190, 100, 14, WORLD_W, WORLD_H)
    expect(camera.x).toBe(0)
    camera.update(200, 100, 14, WORLD_W, WORLD_H)
    expect(camera.x).toBe(0)
  })

  it('does not lurch when Pip turns around', () => {
    const camera = new Camera()
    camera.setViewWidth(398)

    // The speed ramps the way the simulation's does, not an instant sign flip: that is what makes a
    // turn safe at a large lead — the lean follows `vx` down through zero instead of jumping.
    let x = 200 * TILE
    let vx = SPRINT_MAX
    for (let i = 0; i < 200; i++) camera.update((x += SPRINT_MAX), 100, 14, WORLD_W, WORLD_H, (vx = Math.min(SPRINT_MAX, vx + ACCEL)))
    const before = camera.x

    for (let i = 0; i < 10; i++) camera.update((x -= SPRINT_MAX), 100, 14, WORLD_W, WORLD_H, (vx = Math.max(-SPRINT_MAX, vx - ACCEL)))

    // Ten frames at 3 px/f move Pip 30 px, and the lead eases down with the speed rather than
    // flipping; half the lead is the most it may add. A sign-flip implementation moves ~2× the lead
    // here and fails.
    expect(Math.abs(camera.x - before)).toBeLessThanOrEqual(10 * SPRINT_MAX + CAMERA_LEAD_X / 2)
  })

  it('does not scroll past the level edges', () => {
    const camera = new Camera()
    camera.setViewWidth(398)
    camera.update(0, 100, 14, WORLD_W, WORLD_H)
    expect(camera.x).toBe(0)

    for (let i = 0; i < 4000; i++) camera.update(WORLD_W - 1, 100, 14, WORLD_W, WORLD_H, SPRINT_MAX)
    expect(camera.x).toBe(WORLD_W - 398)
  })
})

describe('camera framing on a climb', () => {
  /** A world tall enough that no vertical clamp is in play around y = 2000. */
  const TALL_W = 400 * TILE
  const TALL_H = 200 * TILE
  const H = 14

  /** Where Pip's feet sit on screen, measured down from the view's top. */
  function feetOnScreen(camera: Camera, playerY: number): number {
    return playerY + H - camera.y
  }

  /** A camera settled on a standing Pip at `y`. */
  function settledAt(y: number): Camera {
    const camera = new Camera()
    camera.setViewWidth(398)
    camera.update(1000, y, H, TALL_W, TALL_H, 0, true)
    return camera
  }

  it('frames a standing Pip on the rest line at once after a reset', () => {
    const camera = settledAt(2000)
    expect(feetOnScreen(camera, 2000)).toBe(CAMERA_REST_LINE_Y)
    // Nine tiles above his feet: an eight-tile wall's top is in view.
    expect(CAMERA_REST_LINE_Y).toBeGreaterThanOrEqual(8.5 * TILE)
  })

  it('settles back to the rest line after a step up, within a second', () => {
    const camera = settledAt(2000)
    // He lands four tiles higher: at first he is above the rest line …
    const y = 2000 - 4 * TILE
    camera.update(1000, y, H, TALL_W, TALL_H, 0, true)
    expect(feetOnScreen(camera, y)).toBeLessThan(CAMERA_REST_LINE_Y)
    // … and the view follows him up until nine tiles show above his feet again.
    for (let i = 0; i < 60; i++) camera.update(1000, y, H, TALL_W, TALL_H, 0, true)
    expect(feetOnScreen(camera, y)).toBe(CAMERA_REST_LINE_Y)
  })

  it('covers the same ground per second at 120 Hz as at 60 Hz', () => {
    const y = 2000 - 4 * TILE
    const at60 = settledAt(2000)
    const at120 = settledAt(2000)
    // A quarter of a second: 15 updates of one frame, or 30 of half a frame.
    for (let i = 0; i < 15; i++) at60.update(1000, y, H, TALL_W, TALL_H, 0, true, 1)
    for (let i = 0; i < 30; i++) at120.update(1000, y, H, TALL_W, TALL_H, 0, true, 0.5)
    expect(at120.y).toBeCloseTo(at60.y, 6)
    // And it has genuinely moved by then, so the pair is not comparing two cameras at rest.
    expect(at60.y).toBeLessThan(2000 + H - CAMERA_REST_LINE_Y - TILE)
  })

  it('holds still through a jump: the view does not bob while Pip is in the air', () => {
    const camera = settledAt(2000)
    const before = camera.y
    // A full jump's rise, 67 px, airborne the whole way: he never nears the top margin.
    for (let rise = 0; rise <= 67; rise += 3) camera.update(1000, 2000 - rise, H, TALL_W, TALL_H, 0, false)
    expect(camera.y).toBe(before)
  })

  it('still follows an airborne Pip who nears an edge, on the frame he does', () => {
    const camera = settledAt(2000)
    // Carried far above the view in the air: the top margin holds.
    camera.update(1000, 2000 - 200, H, TALL_W, TALL_H, 0, false)
    expect(2000 - 200 - camera.y).toBe(CAMERA_MARGIN_Y)
    // A long fall: the bottom margin holds.
    camera.update(1000, 2400, H, TALL_W, TALL_H, 0, false)
    expect(feetOnScreen(camera, 2400)).toBe(VIEW_H - CAMERA_MARGIN_Y)
  })

  it('leaves a still frame with no ground state on the edge margin alone', () => {
    const camera = new Camera()
    camera.setViewWidth(398)
    camera.update(1000, 2000, H, TALL_W, TALL_H)
    expect(feetOnScreen(camera, 2000)).toBe(VIEW_H - CAMERA_MARGIN_Y)
  })
})

describe('the shift over to the right', () => {
  const W = 400 * TILE
  const H = 14 * TILE
  const px = 100 * TILE
  const keepRight = px + 300

  it('does not carry into the next run or across a respawn', () => {
    const cam = new Camera()
    cam.setViewWidth(398)
    const plain = new Camera()
    plain.setViewWidth(398)
    for (let f = 0; f < 60; f++) {
      cam.update(px, 100, 14, W, H, 0, true, 1, undefined, keepRight)
      plain.update(px, 100, 14, W, H, 0, true, 1)
    }
    expect(cam.x).toBeGreaterThan(plain.x)

    // The shift is gone at once, without the glide back, and the view's height does not jump: from
    // 30 px further down it glides, on a restart as on a respawn.
    const y = cam.y
    cam.resetShift()
    cam.update(px, 130, 14, W, H, 0, true, 1)
    plain.update(px, 130, 14, W, H, 0, true, 1)
    expect([cam.x, cam.y]).toEqual([plain.x, plain.y])
    expect(Math.abs(cam.y - y)).toBeLessThan(15)
  })
})

describe('a level that looks further to the right', () => {
  const looks = [{ fromCol: 20, showCol: 45 }]

  it('asks for the shown column only from its first column on, and lets go at the shown one', () => {
    expect(lookRight(looks, 20 * TILE - 1)).toBeUndefined()
    expect(lookRight(looks, 20 * TILE)).toBe(45 * TILE)
    expect(lookRight(looks, 45 * TILE - 1)).toBe(45 * TILE)
    expect(lookRight(looks, 45 * TILE)).toBeUndefined()
    expect(lookRight(undefined, 20 * TILE)).toBeUndefined()
  })

  it('lets a look bring Pip 16 px from the left edge, while the boss’s keepRight keeps its 40 px', () => {
    // A look's job is to show what the level asks the player to read before he commits; on a narrow window the
    // boss's 40 px reserve stops it short. The look's own margin is 16 px and the boss's stays 40.
    const x = 45 * TILE - 60
    const far = x + 600
    const settle = (margin?: number): Camera => {
      const cam = new Camera()
      cam.setViewWidth(398)
      for (let f = 0; f < 180; f++) cam.update(x, 100, 14, WORLD_W, WORLD_H, 0, true, 1, undefined, far, undefined, margin)
      return cam
    }
    const look = settle(CAMERA_LOOK_MARGIN_X)
    expect(x - look.x).toBeCloseTo(CAMERA_LOOK_MARGIN_X, 6)
    expect(CAMERA_LOOK_MARGIN_X).toBeLessThan(CAMERA_KEEP_MARGIN_X)
    // The boss's keepRight, passed with no margin, holds the same 40 px as before.
    expect(x - settle().x).toBeCloseTo(CAMERA_KEEP_MARGIN_X, 6)
  })

  it('reads holdMargin only inside the look’s range', () => {
    const hold = [{ fromCol: 20, showCol: 45, holdMargin: true }]
    expect(lookHoldMargin(hold, 20 * TILE - 1)).toBe(false)
    expect(lookHoldMargin(hold, 20 * TILE)).toBe(true)
    expect(lookHoldMargin(hold, 45 * TILE)).toBe(false)
    expect(lookHoldMargin(looks, 20 * TILE)).toBe(false)
    expect(lookHoldMargin(undefined, 20 * TILE)).toBe(false)
  })

  it('holds the view at the look’s margin on a jump from a standstill only when the look asks for it (holdMargin)', () => {
    // A jump from a standstill at 4:3 (299 px): the lead-ahead grows at ~4.8 px a frame while the shift
    // can only give back 4, so without holdMargin the view runs off with Pip at the left edge; with it
    // the view's left edge stays at the look's 16 px margin on every frame.
    const viewW = 299
    const far = 45 * TILE
    const run = (holdMargin: boolean): number => {
      const cam = new Camera()
      cam.setViewWidth(viewW)
      let x = 20 * TILE + 60
      let vx = 0
      let worst = Infinity
      // Settle standing: the view is pinned to the look's margin.
      for (let f = 0; f < 120; f++) cam.update(x, 100, 14, WORLD_W, WORLD_H, 0, true, 1, undefined, far, undefined, CAMERA_LOOK_MARGIN_X, false, false, undefined, false, holdMargin)
      // Then jump from a standstill: the lead ramps up as the speed does.
      for (let f = 0; f < 40; f++) {
        vx = Math.min(SPRINT_MAX, vx + ACCEL)
        x += vx
        cam.update(x, 100 - f * 2, 14, WORLD_W, WORLD_H, vx, false, 1, undefined, far, undefined, CAMERA_LOOK_MARGIN_X, false, false, undefined, false, holdMargin)
        worst = Math.min(worst, x - cam.x)
      }
      return worst
    }
    expect(run(false), 'without holdMargin the shift runs off with Pip').toBeLessThan(0)
    expect(run(true), 'with holdMargin Pip stays at the look’s margin').toBeGreaterThanOrEqual(CAMERA_LOOK_MARGIN_X)
  })

  it('shows it to a standing Pip, and never sends the view back or jumps while he sprints through', () => {
    const cam = new Camera()
    cam.setViewWidth(398)
    let x = 24 * TILE
    for (let f = 0; f < 90; f++) cam.update(x, 100, 14, WORLD_W, WORLD_H, 0, true, 1, undefined, lookRight(looks, x))
    expect(cam.x + 398).toBeGreaterThanOrEqual(45 * TILE - 1)
    expect(x - cam.x, 'Pip himself stays in the picture').toBeGreaterThanOrEqual(32)

    const run = new Camera()
    run.setViewWidth(398)
    x = 5 * TILE
    for (let f = 0; f < 60; f++) run.update(x, 100, 14, WORLD_W, WORLD_H, 0, true)
    let before = run.x
    for (; x < 60 * TILE; x += SPRINT_MAX) {
      run.update(x, 100, 14, WORLD_W, WORLD_H, SPRINT_MAX, false, 1, undefined, lookRight(looks, x))
      if (x > 6 * TILE) {
        expect(run.x - before, `at x ${x}`).toBeGreaterThanOrEqual(-0.01)
        expect(run.x - before, `at x ${x}`).toBeLessThanOrEqual(8)
      }
      before = run.x
    }
  })
})

describe('a level whose look also lifts the view to a row above', () => {
  const looks = [{ fromCol: 20, showCol: 45, showRow: 10 }]

  it('asks for the row only from its first column on, and lets go at the shown column', () => {
    expect(lookTop(looks, 20 * TILE - 1)).toBeUndefined()
    expect(lookTop(looks, 20 * TILE)).toBe(10 * TILE)
    expect(lookTop(looks, 45 * TILE - 1)).toBe(10 * TILE)
    expect(lookTop(looks, 45 * TILE)).toBeUndefined()
    expect(lookTop([{ fromCol: 20, showCol: 45 }], 30 * TILE)).toBeUndefined()
    expect(lookTop(undefined, 20 * TILE)).toBeUndefined()
  })

  it('lifts the view top to the row and eases it back once he leaves the range', () => {
    const cam = new Camera()
    cam.setViewWidth(398)
    const TALL = 40 * TILE
    const x = 24 * TILE
    const y = 21 * TILE - 14
    for (let f = 0; f < 120; f++) cam.update(x, y, 14, WORLD_W, TALL, 0, true, 1, undefined, lookRight(looks, x), lookTop(looks, x))
    expect(cam.y, 'the view top reaches the looked row').toBeLessThanOrEqual(10 * TILE + 1)
    expect(cam.y + VIEW_H, 'and Pip stays in the picture').toBeGreaterThan(y + 14)
    // Out of range: the view eases back down to its rest line (feet nine tiles from the top).
    for (let f = 0; f < 180; f++) cam.update(5 * TILE, y, 14, WORLD_W, TALL, 0, true, 1)
    expect(cam.y).toBeCloseTo(y + 14 - 144, 0)
  })

  it('holds the view still through a jump while the look is active', () => {
    const cam = new Camera()
    cam.setViewWidth(398)
    const TALL = 40 * TILE
    const x = 24 * TILE
    const y = 21 * TILE - 14
    for (let f = 0; f < 120; f++) cam.update(x, y, 14, WORLD_W, TALL, 0, true, 1, undefined, lookRight(looks, x), lookTop(looks, x))
    const standing = cam.y
    expect(standing).toBe(160)
    for (let rise = 0; rise <= 67; rise += 3) cam.update(x, y - rise, 14, WORLD_W, TALL, 0, false, 1, undefined, lookRight(looks, x), lookTop(looks, x))
    expect(cam.y).toBe(standing)
  })

  it('settles at the rest line minus the lift where the edge margin is not the binding floor', () => {
    // Feet on row 20: rest is 176 and the lift is 16, so the view settles at 160, above the bottom
    // margin's floor of 144. Before, the lift was subtracted every frame and the view sank to 144.
    const cam = new Camera()
    cam.setViewWidth(398)
    const TALL = 40 * TILE
    const x = 24 * TILE
    const y = 20 * TILE - 14
    for (let f = 0; f < 120; f++) cam.update(x, y, 14, WORLD_W, TALL, 0, true, 1, undefined, lookRight(looks, x), lookTop(looks, x))
    const rest = y + 14 - CAMERA_REST_LINE_Y
    expect(rest).toBe(176)
    expect(cam.y).toBeCloseTo(rest - (rest - 10 * TILE), 6)
  })

  it('clears the lift on reset', () => {
    const cam = new Camera()
    cam.setViewWidth(398)
    const TALL = 40 * TILE
    const x = 24 * TILE
    const y = 21 * TILE - 14
    for (let f = 0; f < 120; f++) cam.update(x, y, 14, WORLD_W, TALL, 0, true, 1, undefined, lookRight(looks, x), lookTop(looks, x))
    expect(cam.y).toBeLessThan(y + 14 - CAMERA_REST_LINE_Y)
    cam.reset()
    cam.update(x, y, 14, WORLD_W, TALL, 0, true, 1)
    expect(cam.y).toBe(y + 14 - CAMERA_REST_LINE_Y)
  })
  it('a look with its own bottom margin asks for it only in its range', () => {
    const own = [{ fromCol: 20, showCol: 45, showRow: 10, bottomMargin: 24 }]
    expect(lookBottomMargin(own, 20 * TILE - 1)).toBeUndefined()
    expect(lookBottomMargin(own, 20 * TILE)).toBe(24)
    expect(lookBottomMargin(own, 45 * TILE - 1)).toBe(24)
    expect(lookBottomMargin(own, 45 * TILE)).toBeUndefined()
    expect(lookBottomMargin(looks, 30 * TILE)).toBeUndefined()
    expect(lookBottomMargin(undefined, 20 * TILE)).toBeUndefined()
  })

  it('lets the view lift higher than the usual margin would, and not one pixel more than the look asks', () => {
    const settle = (bottomMargin: number | undefined): number => {
      const cam = new Camera()
      cam.setViewWidth(398)
      const y = 32 * TILE - 14
      for (let f = 0; f < 120; f++) cam.update(24 * TILE, y, 14, WORLD_W, 40 * TILE, 0, true, 1, undefined, undefined, 19 * TILE, undefined, false, false, bottomMargin)
      return cam.y
    }
    // Standing on row 32 with the look asking for row 19: the usual margin of 48 px stops the view at row 21.
    expect(settle(undefined)).toBe(32 * TILE - (VIEW_H - CAMERA_MARGIN_Y))
    // A look's own margin of 24 px lets it reach the row it asks for, and the bottom margin is kept exactly.
    expect(settle(24)).toBe(32 * TILE - (VIEW_H - 24))
    // With the margin of the look it never gets nearer the bottom than that margin.
    expect(settle(24) + VIEW_H - 32 * TILE).toBe(24)
  })

  it('a look without the field gives exactly the same view as before, the look of 5-2 included', () => {
    // 5-2's look at the pit: showRow 10, no bottom margin. Master's settled view is recorded here.
    const look = [{ fromCol: 30, showCol: 70, showRow: 10 }]
    const cam = new Camera()
    cam.setViewWidth(398)
    const y = 20 * TILE - 14
    for (let f = 0; f < 120; f++) cam.update(40 * TILE, y, 14, WORLD_W, 40 * TILE, 0, true, 1, undefined, lookRight(look, 40 * TILE), lookTop(look, 40 * TILE))
    expect(cam.y).toBe(10 * TILE)
    // And the same call with the margin left at its default reaches the same pixel.
    const other = new Camera()
    other.setViewWidth(398)
    for (let f = 0; f < 120; f++) other.update(40 * TILE, y, 14, WORLD_W, 40 * TILE, 0, true, 1, undefined, lookRight(look, 40 * TILE, y), lookTop(look, 40 * TILE, y), undefined, false, false, lookBottomMargin(look, 40 * TILE, y))
    expect(other.y).toBe(cam.y)
  })

  it('does not take the margin of one level along into the next', () => {
    const own = [{ fromCol: 20, showCol: 45, showRow: 19, bottomMargin: 24 }]
    const x = 24 * TILE
    const y = 32 * TILE - 14
    const cam = new Camera()
    cam.setViewWidth(398)
    for (let f = 0; f < 120; f++) cam.update(x, y, 14, WORLD_W, 40 * TILE, 0, true, 1, undefined, undefined, lookTop(own, x, y), undefined, false, false, lookBottomMargin(own, x, y))
    // A camera that stands as high, and was never in a look.
    const plain = new Camera()
    plain.setViewWidth(398)
    plain.x = cam.x
    plain.y = cam.y
    cam.startRun()
    plain.startRun()
    // The next level opens with Pip low in the view, and has no look.
    for (let f = 0; f < 60; f++) {
      cam.update(x, y, 14, WORLD_W, 40 * TILE, 0, false)
      plain.update(x, y, 14, WORLD_W, 40 * TILE, 0, false)
      expect(cam.y, `frame ${f}`).toBe(plain.y)
    }
  })

  // The lip keeps the lift of the view, the bank the look's own bottom margin: from the lip the view stands so low that
  // the margin has nothing to do on 4-3's first frame, from the bank so high that it alone decides where the view goes.
  it.each(['lip', 'bank'] as const)('shows 4-3 with the usual margins from its first frame on, for a player who left 4-1 on the %s of the step its look is made for', (place) => {
    const [from, to] = ['4-1', '4-3'].map((id) => LEVEL_CATALOGUE.find((level) => level.id === id)!)
    const cam = new Camera()
    cam.setViewWidth(398)
    /** One frame of the shell on this level, Pip small and standing with his left edge at `x` and his feet at `feet`. */
    const frame = (level: typeof from, x: number, feet: number, camera = cam): void => {
      const y = feet - 14
      const right = lookRight(level.looks, x, y)
      camera.update(x, y, 14, level.rows[0].length * TILE, level.rows.length * TILE, 0, true, 1, undefined, right, lookTop(level.looks, x, y), right === undefined ? undefined : CAMERA_LOOK_MARGIN_X, lookTopDown(level.looks, x, y), lookInAir(level.looks, x, y), lookBottomMargin(level.looks, x, y))
    }
    // On the lip before the hanging wind the view is lifted so far that he stands nearer its lower edge than anywhere else.
    const lip = from.looks!.find((look) => look.bottomMargin !== undefined)!
    const lipRow = 32
    // The bank begins in the look's last column, one row under the row it shows.
    const [col, row] = place === 'lip' ? [lip.fromCol + 5, lipRow] : [lip.showCol - 1, lip.showRow! + 1]
    expect(lookBottomMargin(from.looks, col * TILE, row * TILE - 14), 'the look is in force where he leaves').toBe(lip.bottomMargin)
    for (let f = 0; f < 180; f++) frame(from, col * TILE, row * TILE)
    if (place === 'lip') expect(cam.y + VIEW_H - lipRow * TILE).toBeLessThan(CAMERA_MARGIN_Y)
    // A camera that played the same level without its looks, moved to where this one stands.
    const plain = new Camera()
    plain.setViewWidth(398)
    for (let f = 0; f < 180; f++) frame({ ...from, looks: undefined }, col * TILE, row * TILE, plain)
    plain.y = cam.y
    for (const camera of [cam, plain]) camera.startRun()
    const spawnRow = to.rows.findIndex((row) => row.includes('S'))
    const x = to.rows[spawnRow].indexOf('S') * TILE
    const feet = (spawnRow + 1) * TILE
    frame(to, x, feet)
    // The view ends at the level's own edge at the latest; short of it he has the whole margin at once.
    const lowest = to.rows.length * TILE - VIEW_H
    expect(cam.y).toBeGreaterThanOrEqual(Math.min(lowest, feet - (VIEW_H - CAMERA_MARGIN_Y)))
    expect(feet - 14 - cam.y).toBeGreaterThanOrEqual(CAMERA_MARGIN_Y)
    if (place === 'bank') expect(cam.y, 'the bottom margin alone places the view').toBe(feet - (VIEW_H - CAMERA_MARGIN_Y))
    frame(to, x, feet, plain)
    expect([cam.x, cam.y]).toEqual([plain.x, plain.y])
  })

  it('glides to the looked row and back with a smooth ease, and never jumps', () => {
    const own = [{ fromCol: 20, showCol: 45, showRow: 19, bottomMargin: 24 }]
    const cam = new Camera()
    cam.setViewWidth(398)
    const y = 32 * TILE - 14
    // Settle first, with no look in range: the view rests at the usual margin.
    for (let f = 0; f < 120; f++) cam.update(5 * TILE, y, 14, WORLD_W, 40 * TILE, 0, true, 1)
    let last = cam.y
    let most = 0
    // 60 frames standing in range: the view lifts to its highest row.
    for (let f = 0; f < 60; f++) {
      cam.update(24 * TILE, y, 14, WORLD_W, 40 * TILE, 0, true, 1, undefined, undefined, lookTop(own, 24 * TILE, y), undefined, false, false, lookBottomMargin(own, 24 * TILE, y))
      most = Math.max(most, Math.abs(cam.y - last))
      last = cam.y
    }
    expect(cam.y).toBe(32 * TILE - (VIEW_H - 24))
    // 120 frames out of range: back to the rest line, still eased.
    for (let f = 0; f < 120; f++) {
      cam.update(5 * TILE, y, 14, WORLD_W, 40 * TILE, 0, true, 1)
      most = Math.max(most, Math.abs(cam.y - last))
      last = cam.y
    }
    expect(cam.y).toBeCloseTo(32 * TILE - CAMERA_REST_LINE_Y, 0)
    // The ease is a tenth of what is left per frame: the largest move is under 6 px on the way up and under 4 px on the way back.
    expect(most).toBeLessThan(6)
  })

})

describe('a line that stays in the picture', () => {
  /** The view's top after Pip has gone up to `top` and come back down to `then`. */
  const viewAt = (tops: readonly number[], keepY?: number): number[] => {
    const camera = new Camera()
    camera.setViewWidth(398)
    camera.update(600, 294, 26, 3136, 384, 0, true, 1, keepY)
    return tops.map((top) => {
      camera.update(600, top, 26, 3136, 384, 0, false, 1, keepY)
      return camera.y
    })
  }

  it('follows him up only until the line lies at its bottom edge, then only to keep him under its top', () => {
    expect(viewAt([294, 200, 160, 124, 160, 200], 344)).toEqual([160, 152, 120, 108, 120, 120])
    // Without the line the view goes up with him and stays there.
    expect(viewAt([294, 200, 160, 124, 160, 200])).toEqual([160, 152, 112, 76, 76, 76])
  })
})

describe('a look whose row lies below the rest line', () => {
  const TALL = 80 * TILE

  /** The view's top after Pip has stood at `y` in the look's range for two seconds. */
  const settledTop = (look: { readonly showRow?: number; readonly showRowDown?: boolean }, y: number): number => {
    const looks = [{ fromCol: 20, showCol: 45, ...look }]
    const cam = new Camera()
    cam.setViewWidth(398)
    const x = 24 * TILE
    for (let f = 0; f < 120; f++) cam.update(x, y, 14, WORLD_W, TALL, 0, true, 1, undefined, lookRight(looks, x), lookTop(looks, x), undefined, lookTopDown(looks, x))
    return cam.y
  }

  it('shifts the view down only when the look opts in with showRowDown', () => {
    // Feet on row 24: rest is 240. Row 20 (320) lies below the rest line: a plain showRow is lift-only and the
    // view stays at the rest line; the opt-in shifts the view down until the row is at the top.
    const y = 24 * TILE - 14
    const rest = y + 14 - CAMERA_REST_LINE_Y
    expect(rest).toBe(240)
    expect(settledTop({ showRow: 20 }, y)).toBeCloseTo(rest, 0)
    expect(settledTop({ showRow: 20, showRowDown: true }, y)).toBeCloseTo(20 * TILE, 0)
    // A row above the rest line still lifts the view as before, with or without the opt-in.
    const above = 20 * TILE - 14
    expect(settledTop({ showRow: 10 }, above)).toBeCloseTo(10 * TILE, 0)
    expect(settledTop({ showRow: 10, showRowDown: true }, above)).toBeCloseTo(10 * TILE, 0)
    expect(lookTopDown([{ fromCol: 20, showCol: 45, showRow: 10 }], 24 * TILE)).toBe(false)
    expect(lookTopDown([{ fromCol: 20, showCol: 45, showRow: 20, showRowDown: true }], 24 * TILE)).toBe(true)
  })

  it('leaves every other level’s looks lift-only: only 1-1’s hollow and well, the stack of 2-1 and 5-3’s 4b deck opt in to a downward shift', () => {
    const optIn: string[] = []
    const inAir: string[] = []
    for (const level of [...LEVEL_CATALOGUE, ...TEST_ROOMS]) {
      for (const look of level.looks ?? []) {
        if (look.showRow === undefined) continue
        for (const x of [look.fromCol * TILE, ((look.fromCol + look.showCol) / 2) * TILE, look.showCol * TILE - 1]) {
          expect(lookTopDown([look], x), `${level.id} look ${look.fromCol}..${look.showCol} at ${x}`).toBe(look.showRowDown === true)
        }
        if (look.showRowDown === true) optIn.push(`${level.id}:${look.fromCol}..${look.showCol}`)
        if (look.inAir === true) inAir.push(`${level.id}:${look.fromCol}..${look.showCol}`)
        // Where the row lies below the rest line, a look without the opt-in leaves the view at its rest line.
        if (look.showRowDown !== true) {
          const restFeetRow = look.showRow + 8
          const y = restFeetRow * TILE - 14
          expect(settledTop(look, y), `${level.id} ${look.fromCol}..${look.showCol}`).toBeCloseTo(y + 14 - CAMERA_REST_LINE_Y, 0)
        }
      }
    }
    // B-1's three looks (step 3's shaft, step 4's shelf and step 5's far lamp) opt in and are in-air: the
    // camera must shift down to show the low corridor, the shelf six tiles up and the far ledge. B-2's
    // three (steps 1, 4 and 6) opt in too; step 6's is in-air. B-1 to B-4 are the accepted rooms
    // as real levels, so their looks are listed under both ids. B-4's step 4 look (the two floors) opts in
    // and is in-air; its step 3 shaft look lifts without the downward shift. B-3's step 3 look opts in
    // (its tunnel), and its step 4 look too (row 9, so the stomp jump's landing in the pit is in view).
    expect(optIn).toEqual(['1-1:8..15', '1-1:33..35', '1-1:26..38', '2-1:125..142', '2-1:118..125', '5-3:127..142', 'B-1:76..92', 'B-1:104..124', 'B-1:150..159', 'B-2:1..24', 'B-2:85..108', 'B-2:147..174', 'B-3:57..81', 'B-3:83..106', 'B-4:102..125', 'test-5-3:127..142', 'test-b-1:76..92', 'test-b-1:104..124', 'test-b-1:150..159', 'test-b-2:1..24', 'test-b-2:85..108', 'test-b-2:147..174', 'test-b-3:57..81', 'test-b-3:83..106', 'test-b-4:102..125'])
    expect(inAir).toEqual(['1-1:33..35', '1-1:26..38', 'B-1:76..92', 'B-1:104..124', 'B-1:150..159', 'B-2:147..174', 'B-4:102..125', 'test-b-1:76..92', 'test-b-1:104..124', 'test-b-1:150..159', 'test-b-2:147..174', 'test-b-4:102..125'])
  })
})

describe('losing speed at once at a wall', () => {
  // A flat room with one obstacle: a wall, a shut Echo gate (a `D` door with no switch pressed), or,
  // under the momentum rule, a wall reached riding an Echo placed mid-air. The real simulation and the
  // real camera are stepped as the renderer steps them, so the numbers are the picture's own.
  const FLOOR = 10
  const W = 50
  const H = 12
  const IDLE = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false }

  type Obstacle = 'wall' | 'gate' | 'echo'

  interface Geometry {
    readonly rows: readonly string[]
    readonly startX: number
    readonly wallX: number
  }

  function geometry(obstacle: Obstacle, dir: 1 | -1): Geometry {
    const col = dir === 1 ? 30 : 18
    const rows: string[] = []
    for (let r = 0; r < H; r++) {
      let row = ''
      for (let c = 0; c < W; c++) {
        let ch = '.'
        if (r === FLOOR || r === FLOOR + 1) ch = '#'
        if (r === FLOOR - 1) {
          if (c === 2) ch = 'S'
          if (c === W - 2) ch = 'F'
          if (obstacle === 'gate' && c === col) ch = 'D'
        }
        // Eight tiles high: a jump (67 px) cannot clear the wall, the Echo's wall or the gate's frame,
        // so the run always meets it in the air as on the ground.
        if (obstacle === 'gate') {
          if (c === col && r >= FLOOR - 8 && r < FLOOR - 3) ch = '#'
        } else if (c === col && r >= FLOOR - 8 && r < FLOOR) {
          ch = '#'
        }
        row += ch
      }
      rows.push(row)
    }
    // The Echo run starts further back so the Echo is placed mid-air and he lands on it before it hits.
    const startX = obstacle === 'echo' ? (dir === 1 ? 12 : 34) * TILE : (dir === 1 ? 22 : 26) * TILE
    return { rows, startX, wallX: dir === 1 ? col * TILE : (col + 1) * TILE }
  }

  interface Measurement {
    readonly hit: number | null
    readonly normalMost: number
    readonly afterMost: number
    readonly rest: number
    readonly restWant: number
    readonly minEdgeBefore: number
    readonly minEdgeAfter: number
    readonly rode: boolean
  }

  function measure(obstacle: Obstacle, dir: 1 | -1, size: 'small' | 'super', mode: 'ground' | 'jump', runKey: boolean, viewW: number): Measurement {
    const g = geometry(obstacle, dir)
    const map = parseLevel(g.rows)
    const sim = createSim(map, undefined, obstacle === 'echo' ? { momentumEcho: true } : undefined)
    const p = sim.player
    const h = heightOf(size)
    Object.assign(p, { x: g.startX, y: FLOOR * TILE - h, h, vx: 0, vy: 0, grounded: true, meter: runKey ? METER_MAX : 0 })
    const cam = new Camera()
    cam.setViewWidth(viewW)
    let prevVx = 0
    let prevCam = 0
    let hit: number | null = null
    let normalMost = 0
    let afterMost = 0
    let minEdgeBefore = Infinity
    let minEdgeAfter = Infinity
    let rode = false
    let jumped = false
    let echoed = false
    for (let f = 0; f < 320; f++) {
      const input: any = { ...IDLE, right: dir === 1, left: dir === -1, sprint: runKey }
      const dist = dir === 1 ? g.wallX - (p.x + PLAYER_W) : p.x - g.wallX
      if (obstacle === 'echo') {
        if (!jumped && dist <= 200) {
          input.jumpPressed = true
          input.jump = true
          jumped = true
        } else if (jumped) {
          input.jump = true
          if (!echoed && p.vy < 0) {
            input.echoPressed = true
            echoed = true
          }
        }
      } else if (mode === 'jump') {
        if (!jumped && dist <= 16) {
          input.jumpPressed = true
          input.jump = true
          jumped = true
        } else if (jumped) {
          input.jump = true
        }
      }
      stepSim(sim, input)
      cam.update(p.x, p.y, p.h, map.cols * TILE, map.rows * TILE, p.vx, viewSettles(p, sim.field.echoes), 1, undefined, undefined, undefined, undefined, false, false, undefined, stopOf(sim))
      const d = cam.x - prevCam
      prevCam = cam.x
      const screenX = p.x + PLAYER_W / 2 - cam.x
      const edge = Math.min(screenX, viewW - screenX)
      const nearWall = dir === 1 ? p.x + PLAYER_W >= g.wallX - 3 : p.x <= g.wallX + 3
      if (hit === null && f > 10 && Math.abs(prevVx) > 0.5 && Math.abs(p.vx) < 1e-9 && nearWall) hit = f
      if (hit === null) {
        if (f > 0) normalMost = Math.max(normalMost, Math.abs(d))
        minEdgeBefore = Math.min(minEdgeBefore, edge)
        if (obstacle === 'echo' && p.grounded && p.onPlatform && sim.field.echoes.some((e) => (e.vx ?? 0) !== 0)) rode = true
      } else {
        afterMost = Math.max(afterMost, Math.abs(d))
        minEdgeAfter = Math.min(minEdgeAfter, edge)
      }
      prevVx = p.vx
    }
    const restWant = Math.min(
      Math.max(p.x + PLAYER_W / 2 + dir * CAMERA_DEADZONE_X - viewW / 2, 0),
      map.cols * TILE - viewW,
    )
    return { hit, normalMost, afterMost, rest: cam.x, restWant, minEdgeBefore, minEdgeAfter, rode }
  }

  it('moves the picture no further in a frame than a normal run does, for every obstacle, size, jump, key, direction and view', () => {
    const failures: string[] = []
    for (const obstacle of ['wall', 'gate', 'echo'] as const) {
      for (const dir of [1, -1] as const) {
        for (const size of ['small', 'super'] as const) {
          const modes = obstacle === 'echo' ? (['ground'] as const) : (['ground', 'jump'] as const)
          for (const mode of modes) {
            for (const runKey of [false, true]) {
              for (const [fmt, w] of [['4:3', 1440], ['16:9', 1920]] as const) {
                const label = `${obstacle} ${dir === 1 ? 'right' : 'left'} ${size} ${mode} ${runKey ? 'run key' : 'no run key'} ${fmt}`
                const r = measure(obstacle, dir, size, mode, runKey, logicalViewWidth(w, 1080))
                if (r.hit === null) {
                  failures.push(`${label}: never lost his speed at the obstacle`)
                  continue
                }
                if (obstacle === 'echo' && !r.rode) failures.push(`${label}: never rode the Echo`)
                if (r.afterMost > r.normalMost + 1e-6) {
                  failures.push(
                    `${label}: moved ${r.afterMost.toFixed(1)} px in one frame at the obstacle, normal running moves it at most ${r.normalMost.toFixed(1)}`,
                  )
                }
                if (Math.abs(r.rest - r.restWant) > 1e-6) {
                  failures.push(`${label}: rests at ${r.rest}, today's resting place is ${r.restWant}`)
                }
                if (r.minEdgeAfter < r.minEdgeBefore - 1e-6) {
                  failures.push(
                    `${label}: Pip came nearer to the edge (${r.minEdgeAfter.toFixed(1)} px) than today (${r.minEdgeBefore.toFixed(1)} px)`,
                  )
                }
              }
            }
          }
        }
      }
    }
    expect(failures, failures.join('\n')).toEqual([])
  })
})

describe('ordinary running, launches and landings match today’s camera frame for frame', () => {
  const FLOOR = 10
  const W = 70
  const H = 12
  const IDLE = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false }

  function room(fill?: (r: number, c: number) => string | null): string[] {
    const rows: string[] = []
    for (let r = 0; r < H; r++) {
      let row = ''
      for (let c = 0; c < W; c++) {
        let ch = '.'
        if (r === FLOOR || r === FLOOR + 1) ch = '#'
        if (r === FLOOR - 1 && c === 2) ch = 'S'
        if (r === FLOOR - 1 && c === W - 2) ch = 'F'
        const f = fill?.(r, c)
        if (f !== undefined && f !== null) ch = f
        row += ch
      }
      rows.push(row)
    }
    return rows
  }

  interface Scenario {
    readonly rows: readonly string[]
    readonly rules?: object
    readonly meter?: number
    readonly input: (f: number) => object
    readonly frames: number
  }

  /** Step the real simulation and compare the camera's x with today's on every frame. */
  function compareSim(name: string, sc: Scenario): void {
    const map = parseLevel(sc.rows)
    const sim = createSim(map, undefined, sc.rules as any)
    const p = sim.player
    const h = heightOf('small')
    Object.assign(p, { x: 30 * TILE, y: FLOOR * TILE - h, h, vx: 0, vy: 0, grounded: true, meter: sc.meter ?? 0 })
    const cam = new Camera()
    const today = new TodayCamera()
    cam.setViewWidth(398)
    today.setViewWidth(398)
    for (let f = 0; f < sc.frames; f++) {
      stepSim(sim, { ...IDLE, ...sc.input(f) } as any)
      cam.update(p.x, p.y, p.h, map.cols * TILE, map.rows * TILE, p.vx, viewSettles(p, sim.field.echoes, sim.cargo.cargo), 1, undefined, undefined, undefined, undefined, false, false, undefined, stopOf(sim))
      today.update(p.x, map.cols * TILE, p.vx)
      expect(cam.x, `${name} frame ${f}`).toBeCloseTo(today.x, 9)
    }
  }

  it('turns round, brakes, starts and lands exactly as today', () => {
    compareSim('turning round at full speed', {
      rows: room(),
      meter: METER_MAX,
      frames: 160,
      input: (f) => (f < 80 ? { right: true, sprint: true } : { left: true, sprint: true }),
    })
    compareSim('braking on the ground at full speed', {
      rows: room(),
      meter: METER_MAX,
      frames: 160,
      input: (f) => (f < 80 ? { right: true, sprint: true } : {}),
    })
    compareSim('starting from rest', { rows: room(), frames: 120, input: () => ({ right: true }) })
    compareSim('jumping and landing while running', {
      rows: room(),
      frames: 160,
      input: (f) => ({ right: true, jump: f < 16, jumpPressed: f === 0 }),
    })
    compareSim('landing and starting to run at once', {
      rows: room(),
      frames: 140,
      input: (f) => (f < 30 ? { jump: f < 16, jumpPressed: f === 0 } : { right: true }),
    })
  })

  it('launches and fast starts from wind, a belt and a moving Echo exactly as today', () => {
    compareSim('wind push', {
      rows: room((r, c) => (r === FLOOR - 1 && c >= 10 && c <= 40 ? 'A' : null)),
      frames: 140,
      input: () => ({ right: true }),
    })
    compareSim('belt carry', {
      rows: room((r, c) => (r === FLOOR && c >= 10 && c <= 40 ? '>' : null)),
      frames: 140,
      input: () => ({ right: true }),
    })
    compareSim('stepping on a moving Echo', {
      rows: room(),
      rules: { momentumEcho: true },
      frames: 120,
      input: (f) =>
        f < 40
          ? { right: true }
          : f === 40
            ? { right: true, jump: true, jumpPressed: true }
            : f === 41
              ? { right: true, jump: true, echoPressed: true }
              : f < 46
                ? { right: true, jump: true }
                : { right: true },
    })
    compareSim('braking on a moving Echo (its grip is stronger than ACCEL)', {
      rows: room(),
      rules: { momentumEcho: true },
      frames: 80,
      input: (f) =>
        f < 8
          ? { right: true, jump: true, jumpPressed: f === 0 }
          : f === 8
            ? { right: true, jump: true, echoPressed: true }
            : f < 12
              ? { right: true, jump: true }
              : {},
    })
  })

  /** Step the camera and today's camera through a hand-written speed sequence and compare every frame. */
  function compareVx(
    name: string,
    steps: readonly { readonly x: number; readonly vx: number; readonly dt?: number }[],
  ): void {
    const cam = new Camera()
    const today = new TodayCamera()
    cam.setViewWidth(398)
    today.setViewWidth(398)
    for (let i = 0; i < steps.length; i++) {
      const s = steps[i]!
      cam.update(s.x, 100, 14, WORLD_W, WORLD_H, s.vx, false, s.dt ?? 1)
      today.update(s.x, WORLD_W, s.vx, s.dt ?? 1)
      expect(cam.x, `${name} step ${i}`).toBeCloseTo(today.x, 9)
    }
  }

  it('a launch, a shell hit, a pendulum blow and a slow Echo stop all match today', () => {
    const run = (vxs: readonly number[]): { x: number; vx: number }[] => {
      let x = 30 * TILE
      return vxs.map((vx) => {
        x += vx
        return { x, vx }
      })
    }
    compareVx('launch from rest', run([0, 0, ...Array(40).fill(SPRINT_MAX)]))
    compareVx('shell bump along the run', run([...Array(30).fill(SPRINT_MAX), ...Array(30).fill(2.25)]))
    compareVx('shell bump the other way', run([...Array(30).fill(SPRINT_MAX), ...Array(30).fill(-2.25)]))
    compareVx('pendulum blow along the run', run([...Array(30).fill(SPRINT_MAX), ...Array(30).fill(2)]))
    compareVx('pendulum blow the other way', run([...Array(30).fill(SPRINT_MAX), ...Array(30).fill(-2)]))
    compareVx('platform braking at full speed', run([...Array(30).fill(SPRINT_MAX), 1.5, 0, 0, 0]))
    compareVx('dead stop on an Echo from a walk', run([...Array(30).fill(WALK_MAX), 0, 0, 0]))
    compareVx('warp teleport', [
      { x: 30 * TILE, vx: SPRINT_MAX },
      { x: 60 * TILE, vx: 0 },
      { x: 60 * TILE, vx: 0 },
    ])
  })

  it('glides the same ground per second at 120 Hz, 60 Hz and 30 Hz', () => {
    const glide = (dt: number): { xs: number[]; most: number } => {
      const cam = new Camera()
      cam.setViewWidth(398)
      let x = 30 * TILE
      for (let t = 0; t < 60; t += dt) {
        x += SPRINT_MAX * dt
        cam.update(x, 100, 14, WORLD_W, WORLD_H, SPRINT_MAX, false, dt)
      }
      const xs: number[] = []
      let prev = cam.x
      let most = 0
      for (let t = 0; t < 30; t += dt) {
        cam.update(x, 100, 14, WORLD_W, WORLD_H, 0, false, dt, undefined, undefined, undefined, undefined, false, false, undefined, t === 0)
        xs.push(cam.x)
        most = Math.max(most, Math.abs(cam.x - prev))
        prev = cam.x
      }
      return { xs, most }
    }
    const at60 = glide(1)
    const at120 = glide(0.5)
    const at30 = glide(2)
    for (let t = 2; t <= 28; t += 2) {
      expect(at60.xs[t - 1], `60 Hz at ${t} frames`).toBeCloseTo(at120.xs[2 * t - 1]!, 9)
      expect(at60.xs[t - 1], `30 Hz at ${t} frames`).toBeCloseTo(at30.xs[t / 2 - 1]!, 9)
    }
    const rest = 30 * TILE + 60 * SPRINT_MAX + PLAYER_W / 2 + CAMERA_DEADZONE_X - 398 / 2
    expect(at60.xs[29], 'settles at today’s resting place').toBeCloseTo(rest, 6)
    expect(at120.most).toBeLessThanOrEqual(CAMERA_LEAD_X * CAMERA_LEAD_FALL * 0.5 + 1e-9)
    expect(at30.most).toBeLessThanOrEqual(CAMERA_LEAD_X * CAMERA_LEAD_FALL * 2 + 1e-9)
  })

  it('follows him at once when he runs away while the glide still goes, never lagging by more than the rest of the glide', () => {
    const cam = new Camera()
    const today = new TodayCamera()
    cam.setViewWidth(398)
    today.setViewWidth(398)
    let x = 30 * TILE
    for (let f = 0; f < 120; f++) {
      cam.update(x, 100, 14, WORLD_W, WORLD_H, SPRINT_MAX)
      today.update(x, WORLD_W, SPRINT_MAX)
      x += SPRINT_MAX
    }
    cam.update(x, 100, 14, WORLD_W, WORLD_H, 0, false, 1, undefined, undefined, undefined, undefined, false, false, undefined, true)
    today.update(x, WORLD_W, 0)
    const restOfGlide = Math.abs(today.x - cam.x)
    expect(restOfGlide).toBeGreaterThan(1)
    expect(Math.abs(today.x - cam.x)).toBeGreaterThan(1)
    let vx = 0
    let prevX = cam.x
    let prevToday = today.x
    let followed = false
    for (let f = 0; f < 40; f++) {
      vx = Math.max(-SPRINT_MAX, vx - ACCEL)
      x -= SPRINT_MAX
      cam.update(x, 100, 14, WORLD_W, WORLD_H, vx)
      today.update(x, WORLD_W, vx)
      const camDelta = cam.x - prevX
      const todayDelta = today.x - prevToday
      expect(Math.abs(today.x - cam.x), `lag at frame ${f}`).toBeLessThanOrEqual(restOfGlide + 1e-9)
      if (todayDelta !== 0) {
        followed = true
        expect(Math.sign(camDelta), `same frame ${f}`).toBe(Math.sign(todayDelta))
        expect(Math.abs(camDelta - todayDelta), `frame ${f}`).toBeLessThanOrEqual(
          CAMERA_LEAD_X * CAMERA_LEAD_FALL + 1e-9,
        )
      }
      prevX = cam.x
      prevToday = today.x
    }
    expect(followed).toBe(true)
  })

  it('resetShift at a respawn leaves the view at today’s respawn place, mid-glide too', () => {
    const cam = new Camera()
    const today = new TodayCamera()
    cam.setViewWidth(398)
    today.setViewWidth(398)
    let x = 30 * TILE
    for (let f = 0; f < 120; f++) {
      cam.update(x, 100, 14, WORLD_W, WORLD_H, SPRINT_MAX)
      today.update(x, WORLD_W, SPRINT_MAX)
      x += SPRINT_MAX
    }
    cam.update(x, 100, 14, WORLD_W, WORLD_H, 0, false, 1, undefined, undefined, undefined, undefined, false, false, undefined, true)
    today.update(x, WORLD_W, 0)
    expect(Math.abs(today.x - cam.x)).toBeGreaterThan(1)
    cam.resetShift()
    today.resetShift()
    expect(cam.x).toBeCloseTo(today.x, 9)
    const rx = 40 * TILE
    for (let f = 0; f < 30; f++) {
      cam.update(rx, 100, 14, WORLD_W, WORLD_H, 0)
      today.update(rx, WORLD_W, 0)
      expect(cam.x, `after respawn frame ${f}`).toBeCloseTo(today.x, 9)
    }
  })

  it('a look ending matches today’s camera and never jumps, alone or with a glide going', () => {
    const looks = [{ fromCol: 20, showCol: 45 }]
    const cam = new Camera()
    const today = new TodayCamera()
    cam.setViewWidth(398)
    today.setViewWidth(398)
    let x = 5 * TILE
    for (let f = 0; f < 180; f++) {
      const keep = lookRight(looks, x)
      cam.update(x, 100, 14, WORLD_W, WORLD_H, SPRINT_MAX, false, 1, undefined, keep)
      today.update(x, WORLD_W, SPRINT_MAX, 1, keep)
      expect(cam.x, `frame ${f}`).toBeCloseTo(today.x, 9)
      x += SPRINT_MAX
    }

    // A look ending while the glide still goes: the two eases add, and neither jumps.
    const cam2 = new Camera()
    const today2 = new TodayCamera()
    cam2.setViewWidth(398)
    today2.setViewWidth(398)
    let x2 = 5 * TILE
    for (let f = 0; f < 100; f++) {
      cam2.update(x2, 100, 14, WORLD_W, WORLD_H, SPRINT_MAX, false, 1, undefined, lookRight(looks, x2))
      today2.update(x2, WORLD_W, SPRINT_MAX, 1, lookRight(looks, x2))
      x2 += SPRINT_MAX
    }
    let prev2 = cam2.x
    for (let f = 0; f < 60; f++) {
      const keep = f < 2 ? lookRight(looks, x2) : undefined
      cam2.update(x2, 100, 14, WORLD_W, WORLD_H, 0, false, 1, undefined, keep, undefined, undefined, false, false, undefined, f === 0)
      today2.update(x2, WORLD_W, 0, 1, keep)
      expect(Math.abs(cam2.x - prev2), `combined frame ${f}`).toBeLessThanOrEqual(
        CAMERA_GLIDE_X + CAMERA_LEAD_X * CAMERA_LEAD_FALL + 1e-9,
      )
      prev2 = cam2.x
    }
    expect(cam2.x).toBeCloseTo(today2.x, 6)
  })
})

describe('the stop is the fixed step’s, not the drawn frame’s', () => {
  const FLOOR = 10
  const W = 120
  const H = 14
  const IDLE = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false }
  const VIEW_W = logicalViewWidth(1920, 1080)

  function flat(fill?: (r: number, c: number) => string | null): string[] {
    const rows: string[] = []
    for (let r = 0; r < H; r++) {
      let row = ''
      for (let c = 0; c < W; c++) {
        let ch = '.'
        if (r === FLOOR || r === FLOOR + 1) ch = '#'
        if (r === FLOOR - 1 && c === 2) ch = 'S'
        if (r === FLOOR - 1 && c === W - 2) ch = 'F'
        const f = fill?.(r, c)
        if (f !== undefined && f !== null) ch = f
        row += ch
      }
      rows.push(row)
    }
    return rows
  }

  /** A shell-like loop: fixed 60 Hz steps, then a draw with interpolation and dt, like main.ts + renderer.ts. */
  class Shell {
    readonly sim: ReturnType<typeof createSim>
    readonly map: ReturnType<typeof parseLevel>
    readonly cam = new Camera()
    readonly today = new TodayCamera()
    readonly viewW: number
    prevX: number
    prevY: number
    pendingStop = false
    readonly newX: number[] = []
    readonly todayX: number[] = []

    constructor(rows: readonly string[], rules: object | undefined, startX: number, viewW: number = VIEW_W, meter = METER_MAX, floorRow = FLOOR) {
      this.map = parseLevel(rows)
      this.sim = createSim(this.map, undefined, rules as any)
      const p = this.sim.player
      const h = heightOf('small')
      Object.assign(p, { x: startX, y: floorRow * TILE - h, h, vx: 0, vy: 0, grounded: true, meter })
      this.viewW = viewW
      this.cam.setViewWidth(viewW)
      this.today.setViewWidth(viewW)
      this.prevX = p.x
      this.prevY = p.y
    }

    step(input: object): void {
      const p = this.sim.player
      this.prevX = p.x
      this.prevY = p.y
      const deathsBefore = this.sim.deaths
      const restartsBefore = this.sim.roomRestarts
      const warpBefore = this.sim.warpFired
      stepSim(this.sim, { ...IDLE, ...input } as any)
      if (stopOf(this.sim)) this.pendingStop = true
      if (this.sim.deaths > deathsBefore) {
        this.cam.resetShift()
        this.today.resetShift()
        this.pendingStop = false
      }
      if (this.sim.roomRestarts > restartsBefore) {
        clearGlide(this.cam)
        this.pendingStop = false
      }
      if (this.sim.warpFired && !warpBefore && !this.sim.warpRefused) {
        clearGlide(this.cam)
        this.pendingStop = false
      }
    }

    draw(dt = 1, alpha = 0): void {
      const p = this.sim.player
      const px = this.prevX + (p.x - this.prevX) * alpha
      const py = this.prevY + (p.y - this.prevY) * alpha
      this.cam.update(
        px,
        py,
        p.h,
        this.map.cols * TILE,
        this.map.rows * TILE,
        p.vx,
        viewSettles(p, this.sim.field.echoes, this.sim.cargo.cargo),
        dt,
        undefined,
        undefined,
        undefined,
        undefined,
        false,
        false,
        undefined,
        this.pendingStop,
      )
      this.today.update(px, this.map.cols * TILE, p.vx, dt)
      this.pendingStop = false
      this.newX.push(this.cam.x)
      this.todayX.push(this.today.x)
    }

    tick(input: object): void {
      this.step(input)
      this.draw(1, 0)
    }
  }

  it('an Echo braking over two fixed steps is no stop at 30 Hz', () => {
    const shell = new Shell(flat(), { momentumEcho: true }, 30 * TILE)
    const input = (f: number): object => {
      if (f < 40) return { right: true }
      if (f === 40) return { right: true, jump: true, jumpPressed: true }
      if (f === 41) return { right: true, jump: true, echoPressed: true }
      if (f < 46) return { right: true, jump: true }
      if (f < 72) return { right: true }
      return {}
    }
    let rode = false
    for (let f = 0; f < 90; f += 2) {
      shell.step(input(f))
      shell.step(input(f + 1))
      if (shell.sim.player.onPlatform) rode = true
      shell.draw(2, 0)
    }
    expect(rode, 'he stood on the Echo and braked on it').toBe(true)
    for (let i = 0; i < shell.newX.length; i++) {
      expect(shell.newX[i], `draw ${i}`).toBeCloseTo(shell.todayX[i]!, 9)
    }
  })

  it('a wall stop from walking speed glides like any other stop', () => {
    const wallCol = 40
    const rows = flat((r, c) => (c === wallCol && r >= FLOOR - 8 && r < FLOOR ? '#' : null))
    const shell = new Shell(rows, undefined, wallCol * TILE - PLAYER_W - 8, VIEW_W, 0)
    let stopAt = -1
    for (let f = 0; f < 80; f++) {
      shell.tick({ right: true })
      const i = shell.newX.length - 1
      if (stopAt < 0 && i > 1 && Math.abs(shell.newX[i]! - shell.todayX[i]!) > 1e-9) stopAt = i
    }
    expect(stopAt, 'a stop the glide eases').toBeGreaterThan(0)
    let normalMost = 0
    for (let i = 1; i < stopAt; i++) normalMost = Math.max(normalMost, Math.abs(shell.newX[i]! - shell.newX[i - 1]!))
    let afterMost = 0
    for (let i = stopAt; i < shell.newX.length; i++) afterMost = Math.max(afterMost, Math.abs(shell.newX[i]! - shell.newX[i - 1]!))
    expect(afterMost, `after the stop vs normal ${normalMost.toFixed(2)}`).toBeLessThanOrEqual(normalMost + 1e-9)
    expect(shell.newX[shell.newX.length - 1]).toBeCloseTo(shell.todayX[shell.todayX.length - 1]!, 6)
  })

  it('a short and a long warp cut the glide and keep today’s framing', () => {
    for (const [label, runFrames] of [['short', 30], ['long', 200]] as const) {
      const shell = new Shell(flat(), { warp: true }, 20 * TILE)
      let warpFrame = -1
      for (let f = 0; f < runFrames + 20; f++) {
        const input: any = { right: f < runFrames }
        if (f === 10) {
          input.jump = true
          input.jumpPressed = true
          input.right = true
        }
        if (f === 11) {
          input.jump = true
          input.echoPressed = true
          input.right = true
        }
        if (f > 11 && f < 16) input.jump = true
        if (f >= runFrames) input.echoHeldF = f - runFrames + 1
        shell.step(input)
        if (warpFrame < 0 && shell.sim.warpFired && !shell.sim.warpRefused) warpFrame = f
        // A partial frame after the warp: the renderer interpolates, so a long warp arrives in samples.
        shell.draw(1, warpFrame >= 0 && f <= warpFrame + 1 ? 0.2 : 0)
      }
      expect(warpFrame, `${label} warp fired`).toBeGreaterThan(0)
      for (let i = 0; i < shell.newX.length; i++) {
        expect(shell.newX[i], `${label} draw ${i}`).toBeCloseTo(shell.todayX[i]!, 9)
      }
      const p = shell.sim.player
      expect(p.x + PLAYER_W, `${label} Pip stays in the picture`).toBeGreaterThan(shell.cam.x)
      expect(p.x).toBeLessThan(shell.cam.x + shell.viewW)
    }
  })

  it('a cut and a stop within one drawn frame keep the camera on today’s place', () => {
    const wallCol = 30
    const rows = flat((r, c) => (c === wallCol && r >= FLOOR - 8 && r < FLOOR ? '#' : null))
    const shell = new Shell(rows, { warp: true }, 20 * TILE)
    let phase: 'right' | 'left' | 'warp' | 'run' = 'right'
    let jumpF = -1
    let echoF = -1
    let leftF = -1
    let hold = 0
    let warpF = -1
    let stopped = false
    for (let f = 0; f < 220; f++) {
      const input: any = {}
      if (phase === 'right') {
        input.right = true
        if (shell.sim.player.x >= 440 && jumpF < 0) {
          jumpF = f
          input.jumpPressed = true
          input.jump = true
        }
        if (jumpF >= 0 && f < jumpF + 4) input.jump = true
        if (jumpF >= 0 && echoF < 0 && shell.sim.player.x >= 455) {
          echoF = f
          input.echoPressed = true
          input.jump = true
        }
        if (echoF >= 0 && f === echoF + 1) {
          phase = 'left'
          leftF = f
        }
      } else if (phase === 'left') {
        input.left = true
        if (shell.sim.player.x <= 330 || f > leftF + 60) {
          phase = 'warp'
          hold = 0
        }
      } else if (phase === 'warp') {
        hold += 1
        input.echoHeldF = hold
      } else {
        input.right = true
      }
      shell.step(input)
      const warped = phase === 'warp' && shell.sim.warpFired && !shell.sim.warpRefused
      if (warped) {
        warpF = f
        phase = 'run'
      }
      // No draw between the cut and the stop: several fixed steps land in one drawn frame.
      if (phase !== 'run') {
        shell.draw(1, 0)
      } else if (!warped && shell.sim.cameraStop) {
        stopped = true
        break
      }
    }
    expect(warpF, 'the warp cut').toBeGreaterThan(0)
    expect(stopped, 'a stop after the cut in the same drawn frame').toBe(true)
    shell.draw(3, 0)
    const i = shell.newX.length - 1
    expect(shell.newX[i], 'the cut placed the camera; the stop is ignored').toBeCloseTo(shell.todayX[i]!, 9)
    const p = shell.sim.player
    expect(p.x + PLAYER_W, 'Pip stays in the picture').toBeGreaterThan(shell.cam.x)
    expect(p.x).toBeLessThan(shell.cam.x + shell.viewW)
  })

  it('a room restart cuts a running glide and keeps today’s framing', () => {
    const width = 40
    const rows = Array.from({ length: 6 }, (_, r) => {
      let line = ''
      for (let c = 0; c < width; c++) {
        let ch = '.'
        if (r >= 4) ch = '#'
        else if (c === 15) ch = '#'
        else if (r === 3 && c === 12) ch = 'S'
        else if (r === 3 && c === width - 3) ch = 'F'
        line += ch
      }
      return line
    })
    const shell = new Shell(rows, { echoLimit: 1, warp: true }, 12 * TILE, VIEW_W, METER_MAX, 4)
    shell.sim.echoesLeft = 0
    let restarted = -1
    for (let f = 0; f < 60; f++) {
      shell.tick(shell.sim.roomRestarts > 0 ? {} : { right: true })
      if (restarted < 0 && shell.sim.roomRestarts > 0) restarted = shell.newX.length - 1
    }
    expect(restarted, 'the room restarted').toBeGreaterThan(0)
    // The wall stop just before the restart leaves a glide running …
    expect(
      Math.abs(shell.newX[restarted - 1]! - shell.todayX[restarted - 1]!),
      'a glide is running at the restart',
    ).toBeGreaterThan(1)
    // … and the cut drops it at once: from the restart on the camera is today's place again.
    for (let i = restarted; i < shell.newX.length; i++) {
      expect(shell.newX[i], `draw ${i}`).toBeCloseTo(shell.todayX[i]!, 9)
    }
  })

  it('repeated stops never let the lag grow past the look-ahead', () => {
    const cam = new Camera()
    const today = new TodayCamera()
    cam.setViewWidth(398)
    today.setViewWidth(398)
    const px = 30 * TILE + 200
    for (let cycle = 0; cycle < 30; cycle++) {
      cam.update(px, 100, 14, WORLD_W, WORLD_H, SPRINT_MAX)
      today.update(px, WORLD_W, SPRINT_MAX)
      expect(Math.abs(today.x - cam.x), `cycle ${cycle} run`).toBeLessThanOrEqual(CAMERA_LEAD_X + 1e-9)
      cam.update(px, 100, 14, WORLD_W, WORLD_H, 0, false, 1, undefined, undefined, undefined, undefined, false, false, undefined, true)
      today.update(px, WORLD_W, 0)
      expect(Math.abs(today.x - cam.x), `cycle ${cycle} stop`).toBeLessThanOrEqual(CAMERA_LEAD_X + 1e-9)
      expect(cam.x).toBeGreaterThanOrEqual(0)
      expect(cam.x).toBeLessThanOrEqual(WORLD_W - 398)
    }
  })

  it('a stop and restart during a right look at the level’s right end stays inside the level', () => {
    const viewW = logicalViewWidth(1440, 1080)
    const worldW = 63 * TILE
    const maxX = worldW - viewW
    const cam = new Camera()
    const today = new TodayCamera()
    cam.setViewWidth(viewW)
    today.setViewWidth(viewW)
    const keepRight = worldW
    const px = 780
    for (let f = 0; f < 80; f++) {
      cam.update(px, 100, 14, worldW, WORLD_H, SPRINT_MAX, false, 1, undefined, keepRight)
      today.update(px, worldW, SPRINT_MAX, 1, keepRight)
      expect(cam.x, `run ${f}`).toBeCloseTo(today.x, 9)
    }
    for (let cycle = 0; cycle < 10; cycle++) {
      cam.update(px, 100, 14, worldW, WORLD_H, SPRINT_MAX, false, 1, undefined, keepRight)
      today.update(px, worldW, SPRINT_MAX, 1, keepRight)
      expect(cam.x, `cycle ${cycle} run`).toBeGreaterThanOrEqual(0)
      expect(cam.x, `cycle ${cycle} run`).toBeLessThanOrEqual(maxX + 1e-9)
      cam.update(px, 100, 14, worldW, WORLD_H, 0, false, 1, undefined, keepRight, undefined, undefined, false, false, undefined, true)
      today.update(px, worldW, 0, 1, keepRight)
      expect(cam.x, `cycle ${cycle} stop`).toBeGreaterThanOrEqual(0)
      expect(cam.x, `cycle ${cycle} stop`).toBeLessThanOrEqual(maxX + 1e-9)
    }
    for (let f = 0; f < 40; f++) {
      cam.update(px, 100, 14, worldW, WORLD_H, 0, false, 1, undefined, keepRight)
      today.update(px, worldW, 0, 1, keepRight)
    }
    expect(cam.x).toBeCloseTo(today.x, 6)
  })
})
