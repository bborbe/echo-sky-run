// The checkpoint of Tempest Works: a steel pole with a lamp on it, so that nobody takes it for the goal's gilded one.
// Unclaimed, its lamp is dark and a dull cloth hangs limp halfway down. Claimed, the lamp is lit and a broad bright flag
// flies from the top. The two differ in shape and in brightness, not in hue alone.

import { INK, TEMPEST_PAINT as P, TEMPEST_TERRAIN as T, TEMPEST_THEME } from './art/palette.ts'
import { MUSHROOM, MUSHROOM_KEYS } from './art/props.ts'

type Ctx = CanvasRenderingContext2D
const KEYS = { ...INK, ...TEMPEST_THEME.ink }

export const FLAG_W = 32
export const FLAG_H = 48
/** The steps of one wave through the flying cloth, and the frames each is shown. */
export const FLAG_STEPS = 4
const FLAG_STEP_F = 9
/** The pole's middle, where the shared flag has its own. */
const POLE = 8

/** The flying cloth: how long and how high it is, and how deep the notch in its end. */
const FLY = { x: POLE + 2, y: 7, len: 21, h: 14, notch: 5 } as const
/** The works' bolt on it. */
const BOLT = ['....##', '...##.', '..##..', '.#####', '...##.', '..##..', '.##...', '.#....']
/** The limp cloth, from where it is tied. */
const LIMP = ['dd....', 'dfd...', 'dffd..', 'dfdfd.', 'dfdfd.', 'dfdffd', 'dffdfd', 'ddfdfd', '.dfdfd', '.dfddd', '.ddd.d', '..d...']
const LIMP_Y = 20

function paintFlag(ctx: Ctx, claimed: boolean, step: number, minRow = 0, yOffset = 0): void {
  // Rows above `minRow` are skipped (the super picture paints the flag from row 7 down, below the
  // mushroom), and what is drawn is shifted down by `yOffset`.
  const dot = (ink: string, x: number, y: number, w = 1, h = 1): void => {
    const y0 = Math.max(y, minRow)
    const h0 = y + h - y0
    if (h0 <= 0) return
    ctx.fillStyle = ink
    ctx.fillRect(x, yOffset + y0, w, h0)
  }
  // The pole and its foot.
  dot(KEYS.outline, POLE - 1, 6, 4, FLAG_H - 7)
  dot(T.trimLit, POLE, 6, 1, FLAG_H - 8)
  dot(P.pipe, POLE + 1, 6, 1, FLAG_H - 8)
  dot(KEYS.outline, POLE - 4, FLAG_H - 4, 10, 4)
  dot(T.trimLit, POLE - 3, FLAG_H - 3, 8, 1)
  dot(P.pipe, POLE - 3, FLAG_H - 2, 8, 1)
  // The lamp on top.
  dot(KEYS.outline, POLE - 2, 0, 6, 7)
  dot(KEYS.outline, POLE - 3, 1, 8, 5)
  dot(claimed ? P.lampLit : P.pipeDark, POLE - 2, 1, 6, 5)
  dot(claimed ? '#FFFFFF' : P.pipe, POLE - 1, 2, 2, 2)
  if (!claimed) {
    LIMP.forEach((row, j) => {
      for (let i = 0; i < row.length; i++) if (row[i] !== '.') dot(row[i] === 'd' ? KEYS.outline : KEYS.steel, POLE + 3 + i, LIMP_Y + j)
    })
    return
  }
  const cloth = (u: number, y: number): boolean => {
    if (u < 0 || u >= FLY.len) return false
    // The wave runs out along the cloth and grows towards its end; at the pole it is held.
    const lift = Math.round(Math.sin(u * 0.5 - (step / FLAG_STEPS) * Math.PI * 2) * Math.min(1.6, u * 0.18))
    const v = y - FLY.y - lift
    if (v < 0 || v >= FLY.h) return false
    const middle = Math.abs(v - (FLY.h - 1) / 2)
    return u < FLY.len - FLY.notch || middle >= u - (FLY.len - FLY.notch)
  }
  for (let y = 0; y < FLAG_H; y++) {
    for (let x = FLY.x; x < FLAG_W; x++) {
      const u = x - FLY.x
      if (cloth(u, y)) dot(u % 9 > 6 ? KEYS.leafDark : KEYS.leaf, x, y)
      else if (cloth(u - 1, y) || cloth(u + 1, y) || cloth(u, y - 1) || cloth(u, y + 1)) dot(KEYS.outline, x, y)
    }
  }
  BOLT.forEach((row, j) => {
    for (let i = 0; i < row.length; i++) if (row[i] === '#') dot(KEYS.cream, FLY.x + 4 + i, FLY.y + 3 + j)
  })
}

/** The mushroom on the super flag's pole top rises this far above the flag's own top. */
const SUPER_TOP = 9

/** The checkpoint flags of a level; every picture is painted with the first one drawn. */
export class TempestFlags {
  private pictures: {
    readonly open: HTMLCanvasElement
    readonly claimed: readonly HTMLCanvasElement[]
    readonly superOpen: HTMLCanvasElement
    readonly superClaimed: readonly HTMLCanvasElement[]
  } | null = null

  /**
   * A flag whose tile's left edge is `x` and whose foot stands on `floor`. `clock` 0 holds the cloth
   * still. `superFlag` picks the cached picture with the Mushroom on the pole top (the flag that
   * makes Pip big), painted once with the rest.
   */
  draw(ctx: Ctx, x: number, floor: number, claimed: boolean, clock: number, superFlag = false, total?: number): void {
    this.pictures ??= {
      open: paint(false, 0, false),
      claimed: Array.from({ length: FLAG_STEPS }, (_, i) => paint(true, i, false)),
      superOpen: paint(false, 0, true),
      superClaimed: Array.from({ length: FLAG_STEPS }, (_, i) => paint(true, i, true)),
    }
    const step = Math.floor(clock / FLAG_STEP_F) % FLAG_STEPS
    const picture = superFlag
      ? claimed
        ? this.pictures.superClaimed[step]
        : this.pictures.superOpen
      : claimed
        ? this.pictures.claimed[step]
        : this.pictures.open
    // A low ceiling shortens the pole: the top (mushroom and cloth) stops under it and the foot stays.
    if (superFlag && total !== undefined && total < picture.height) {
      const foot = 4
      ctx.drawImage(picture, 0, 0, FLAG_W, total - foot, x, floor - total, FLAG_W, total - foot)
      ctx.drawImage(picture, 0, picture.height - foot, FLAG_W, foot, x, floor - foot, FLAG_W, foot)
      return
    }
    ctx.drawImage(picture, x, floor - picture.height)
  }
}

/** Paint the ? block's mushroom into an offscreen picture, in this look's own inks. */
function paintMushroom(ctx: Ctx, x: number, y: number): void {
  for (let row = 0; row < MUSHROOM.length; row++) {
    for (let col = 0; col < MUSHROOM[row].length; col++) {
      const ch = MUSHROOM[row][col]
      if (ch === '.') continue
      ctx.fillStyle = KEYS[MUSHROOM_KEYS[ch]]
      ctx.fillRect(x + col, y + row, 1, 1)
    }
  }
}

function paint(claimed: boolean, step: number, superFlag: boolean): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = FLAG_W
  canvas.height = FLAG_H + (superFlag ? SUPER_TOP : 0)
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('no 2d context')
  if (!superFlag) {
    paintFlag(ctx, claimed, step)
    return canvas
  }
  // The mushroom replaces the lamp: the flag is painted from row 7 down, below the 16 rows the
  // mushroom takes, and the lamp rows above it are left out.
  paintFlag(ctx, claimed, step, 7, SUPER_TOP)
  paintMushroom(ctx, 0, 0)
  return canvas
}
