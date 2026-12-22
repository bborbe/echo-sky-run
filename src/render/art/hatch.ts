// The hatch a Chaser-Bot guards, and the marks that explain it: a framed opening with daylight falling
// through its planks, chevrons up through it, a trail along the cellar wall and a small picture.
//
// Everything is painted through one plain rectangle, in level pixels, so a test can record it. Blue means
// the Echo and red means the way up: the marks' red is painted only while the way is clear. The picture's
// own chevrons are a paler, painted red, so they never pass for lit ones.

import type { GuardedWay } from '../../levels/art-kit.ts'
import { TILE } from '../../physics/constants.ts'
import { MEADOW_PAINT } from './palette.ts'

export type PaintRect = (x: number, y: number, w: number, h: number, colour: string) => void

const P = MEADOW_PAINT
/** From one chevron to the next, and how thick each is. */
const CHEVRON_GAP = 12
const CHEVRON_THICK = 5
/** Frames for one pixel of their climb. */
const STEP_F = 5
/** Half the width of a chevron: wide enough that Super Pip does not cover one he stands in front of. */
const CHEVRON_REACH = 11
/** How deep a plank is drawn: chevrons pass behind it. */
const PLANK_H = 5

/** The planks from below: a brass frame round the opening, light in their gaps, and daylight to the floor. */
function paintHatch(rect: PaintRect, way: GuardedWay, clear: boolean): void {
  const { hatch } = way
  const x0 = hatch.fromCol * TILE
  const x1 = (hatch.toCol + 1) * TILE
  const top = hatch.row * TILE + PLANK_H
  const floor = hatch.floorRow * TILE
  // The daylight leans a little below the ceiling, as it does in the morning, and has a soft edge.
  for (let y = top; y < floor; y++) {
    const lean = Math.max(0, Math.round((y - (hatch.row + 1) * TILE) * 0.3))
    rect(x0 + 1 - lean, y, x1 - x0 - 2, 1, clear ? P.butter : P.cloudWarm)
    rect(x0 + 4 - lean, y, x1 - x0 - 8, 1, clear ? P.cloudWarm : P.petalWhite)
  }
  for (let x = x0 + 5; x < x1 - 4; x += 6) rect(x, hatch.row * TILE + 1, 2, PLANK_H - 1, clear ? P.butter : P.petalWhite)
  for (const x of [x0, x1 - 3]) {
    rect(x, top, 3, 13, P.butterShade)
    rect(x, top, 1, 13, P.butter)
  }
  rect(x0, top, x1 - x0, 2, P.butterShade)
}

/** One column of chevrons, `step` px on its way up. */
function paintMarks(rect: PaintRect, mark: GuardedWay['marks'][number], clear: boolean, step: number): void {
  const x = Math.round(mark.col * TILE)
  const floor = mark.floorRow * TILE
  const top = Math.round(mark.topRow * TILE)
  const plank = mark.plankRow * TILE
  // Pale until the way is clear, and paler still in the open air behind the bot.
  const [over, under] = clear ? [P.poppy, P.poppy] : [P.path, P.fenceShade]
  const bar = (at: number, from: number, to: number, colour: string): void => {
    if (to > from) rect(at, from, 1, to - from, colour)
  }
  for (let y = floor - step; y > top - CHEVRON_REACH; y -= CHEVRON_GAP) {
    for (let i = -CHEVRON_REACH; i <= CHEVRON_REACH; i++) {
      const from = Math.max(top, y + Math.abs(i))
      const to = Math.min(floor, y + Math.abs(i) + CHEVRON_THICK)
      bar(x + i, from, Math.min(to, plank), over)
      bar(x + i, Math.max(from, plank + PLANK_H), to, under)
    }
  }
}

/** The trail: blue dots and an arrow to the Echo's place, or red chevrons running back to the hatch. */
function paintTrail(rect: PaintRect, trail: GuardedWay['trail'], clear: boolean, step: number): void {
  const x0 = Math.round(trail.col * TILE)
  const w = Math.round(trail.tiles * TILE)
  const y = trail.floorRow * TILE - 11
  if (!clear) {
    for (let i = 0; i + 14 < w; i += 11) rect(x0 + i, y - 2, 5, 5, P.waterShade)
    for (let k = 0; k < 6; k++) rect(x0 + w - 7 + k, y - 5 + k, 1, 11 - 2 * k, P.waterShade)
    return
  }
  for (let x = x0 + w - step; x > x0 - CHEVRON_GAP; x -= CHEVRON_GAP) {
    for (let k = -5; k <= 5; k++) {
      const from = Math.max(x0, x + Math.abs(k))
      const to = Math.min(x0 + w, x + Math.abs(k) + CHEVRON_THICK)
      if (to > from) rect(from, y + k, to - from, 1, P.poppy)
    }
  }
}

/** The hatch, its chevrons and the trail. `frames` drives what runs; hold it at 0 for reduced motion. */
export function paintGuardedWay(rect: PaintRect, way: GuardedWay, clear: boolean, frames: number): void {
  const step = clear ? Math.floor(frames / STEP_F) % CHEVRON_GAP : 0
  paintHatch(rect, way, clear)
  for (const mark of way.marks) {
    if (clear || mark.onlyClear !== true) paintMarks(rect, mark, clear, step)
  }
  paintTrail(rect, way.trail, clear, step)
}

export const PICTURE_W = 47
export const PICTURE_H = 46

/** Where a figure of the picture stands: its middle and the line under its feet. */
export interface PictureSpot {
  readonly who: 'pip' | 'bot' | 'ghost'
  readonly x: number
  readonly floor: number
}

/** The small picture on the wall, framed like the board on the square. Answers where its figures go. */
export function paintWayPicture(rect: PaintRect, way: GuardedWay): readonly PictureSpot[] {
  const x = Math.round(way.picture.col * TILE)
  const y = Math.round(way.picture.row * TILE)
  rect(x, y, PICTURE_W, PICTURE_H, P.timber)
  rect(x, y, PICTURE_W, 1, P.timberLit)
  rect(x + 2, y + 2, PICTURE_W - 4, PICTURE_H - 4, P.fence)
  // The court's floor, the planks of the hatch in it, and the ring below.
  rect(x + 22, y + 21, PICTURE_W - 24, 3, P.brickShade)
  rect(x + 2, y + 21, 20, 2, P.timber)
  rect(x + PICTURE_W - 22, y + PICTURE_H - 5, 19, 3, P.water)
  for (const cy of [28, 35]) for (let k = -6; k <= 6; k++) rect(x + 12 + k, y + cy + Math.abs(k), 1, 3, P.poppyLit)
  return [
    { who: 'bot', x: x + PICTURE_W - 12, floor: y + 21 },
    { who: 'ghost', x: x + PICTURE_W - 12, floor: y + PICTURE_H - 5 },
    { who: 'pip', x: x + 12, floor: y + 25 },
  ]
}

/** A box in level pixels; `right` and `bottom` lie just past it. */
export interface WayBounds {
  readonly left: number
  readonly top: number
  readonly right: number
  readonly bottom: number
}

/** The box round everything a guarded way ever paints, lit or not, read off the painting itself. */
export function wayBounds(way: GuardedWay): WayBounds {
  let [left, top, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity]
  const measure: PaintRect = (x, y, w, h) => {
    left = Math.min(left, x)
    top = Math.min(top, y)
    right = Math.max(right, x + w)
    bottom = Math.max(bottom, y + h)
  }
  paintGuardedWay(measure, way, false, 0)
  for (let step = 0; step < CHEVRON_GAP; step++) paintGuardedWay(measure, way, true, step * STEP_F)
  paintWayPicture(measure, way)
  return { left, top, right, bottom }
}
