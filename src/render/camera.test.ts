import { describe, expect, it } from 'vitest'
import { ACCEL, PLAYER_W, SPRINT_MAX, TILE, WALK_MAX } from '../physics/constants.ts'
import {
  Camera,
  CAMERA_DEADZONE_X,
  CAMERA_KEEP_MARGIN_X,
  CAMERA_LEAD_RAMP,
  CAMERA_LEAD_X,
  CAMERA_LOOK_MARGIN_X,
  CAMERA_MARGIN_Y,
  CAMERA_REST_LINE_Y,
  lookBottomMargin,
  lookInAir,
  lookRight,
  lookTop,
  lookTopDown,
  VIEW_H,
} from './camera.ts'
import { LEVEL_CATALOGUE } from '../levels/catalogue.ts'
import { TEST_ROOMS } from '../levels/test-rooms.ts'

const WORLD_W = 400 * TILE
const WORLD_H = 14 * TILE

/** Where Pip's centre sits on screen, in logical pixels. */
function playerScreenX(playerX: number, cameraX: number): number {
  return playerX + PLAYER_W / 2 - cameraX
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

  it('shows 4-3 with the usual margins from its first frame on, for a player who left 4-1 on the step its look is made for', () => {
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
    for (let f = 0; f < 180; f++) frame(from, (lip.fromCol + 5) * TILE, lipRow * TILE)
    expect(cam.y + VIEW_H - lipRow * TILE).toBeLessThan(CAMERA_MARGIN_Y)
    // A camera that played the same level without its looks, moved to where this one stands.
    const plain = new Camera()
    plain.setViewWidth(398)
    for (let f = 0; f < 180; f++) frame({ ...from, looks: undefined }, (lip.fromCol + 5) * TILE, lipRow * TILE, plain)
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
    expect(optIn).toEqual(['1-1:8..15', '1-1:33..35', '1-1:26..37', '2-1:125..142', '2-1:118..125', '5-3:127..142', 'test-5-3:127..142'])
    expect(inAir).toEqual(['1-1:33..35', '1-1:26..37'])
  })
})
