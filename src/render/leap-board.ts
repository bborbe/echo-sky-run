// The leap board: how a slime is fetched out of the way, in three pictures from top to bottom. It hangs on the rock,
// at a cell the level names (`PrismKit.leapBoards`), so a level can have it beside the board at its sign.
//
// Every picture is the same place seen from the side: rock on the left, a floor, and on the right a tunnel with two
// slimes in it. The rose mark on the floor is where Pip stands when he goes back, and it is where they come down.
//
//   1  he taps the Echo key in front of the slimes, leaves his ghost there and walks off to the left;
//   2  on the mark by the rock he holds the key, and goes back to the ghost;
//   3  the slimes fly to the mark, where he stood, and he walks out through the empty tunnel.
import { TILE } from '../physics/constants.ts'
import { GLYPH_GAP, GLYPH_W, textWidth } from './art/font.ts'
import { PRISM_PAINT, PRISM_TERRAIN } from './art/palette.ts'

export const LEAP_BOARD_W = 116
export const LEAP_BOARD_H = 92
/** One picture inside the frame, and where in it the mark, the ghost and the two slimes' middles are. */
const PICTURE_W = LEAP_BOARD_W - 6
const PICTURE_H = 28
const FLOOR = PICTURE_H - 2
const MARK = 17
const GHOST = 63
const UPPER = 86
const LOWER = 99
/** How often the key is tapped in the first picture, and for how much of it it is down. */
const TAP_EVERY_F = 60
const TAP_F = 10
/** The second picture's key: it goes down, fills up over this long, stays full, and comes up again. */
const HOLD_EVERY_F = 120
const HOLD_FROM_F = 20
const HOLD_FILL_F = 40

export interface LeapBoardSpec {
  /** Its top-left corner, in tiles; fractions allowed. */
  readonly col: number
  readonly row: number
}

export interface LeapBoardArt {
  readonly walk: HTMLCanvasElement
  readonly stand: HTMLCanvasElement
  readonly ghost: HTMLCanvasElement
  readonly platform: HTMLCanvasElement
  readonly slime: HTMLCanvasElement
  readonly leap: HTMLCanvasElement
  readonly glyph: (ch: string) => HTMLCanvasElement
}

interface Box {
  readonly x: number
  readonly y: number
  readonly w: number
  readonly h: number
}

export function leapBoardBox(spec: LeapBoardSpec): Box {
  return { x: Math.round(spec.col * TILE), y: Math.round(spec.row * TILE), w: LEAP_BOARD_W, h: LEAP_BOARD_H }
}

/** The left edge for a hint box that would cover one of the boards: just right of that board. Null when it covers none. */
export function clearOfLeapBoards(boards: readonly LeapBoardSpec[] | undefined, box: Box): number | null {
  for (const spec of boards ?? []) {
    const b = leapBoardBox(spec)
    if (box.x < b.x + b.w && box.x + box.w > b.x && box.y < b.y + b.h && box.y + box.h > b.y) return b.x + b.w + 2
  }
  return null
}

/** How the two keys look on a frame: whether each is down, and how full the held one is. Null is the still picture. */
export function leapBoardKeys(frame: number | null): { readonly tapped: boolean; readonly held: boolean; readonly full: number } {
  if (frame === null) return { tapped: false, held: true, full: 1 }
  const t = frame % HOLD_EVERY_F
  return {
    tapped: frame % TAP_EVERY_F >= TAP_EVERY_F - TAP_F,
    held: t >= HOLD_FROM_F,
    full: Math.max(0, Math.min(1, (t - HOLD_FROM_F) / HOLD_FILL_F)),
  }
}

export function drawLeapBoard(ctx: CanvasRenderingContext2D, spec: LeapBoardSpec, art: LeapBoardArt, key: string, frame: number | null): void {
  const board = leapBoardBox(spec)
  const P = PRISM_PAINT
  const keys = leapBoardKeys(frame)
  let left = 0
  let top = 0
  const rect = (colour: string, x: number, y: number, w: number, h: number): void => {
    ctx.fillStyle = colour
    ctx.fillRect(left + x, top + y, w, h)
  }
  /** A sprite with its middle at `cx` and its feet at `feet`. */
  const stand = (img: HTMLCanvasElement, cx: number, feet: number): void => {
    ctx.drawImage(img, left + cx - Math.round(img.width / 2), top + feet - img.height)
  }
  const arrow = (colour: string, from: number, to: number, y: number): void => {
    const dir = Math.sign(to - from)
    rect(colour, dir > 0 ? from : to + 5, y - 1, Math.abs(to - from) - 5, 3)
    for (let i = 0; i < 5; i++) rect(colour, dir > 0 ? to - 1 - i : to + i, y - i, 1, 2 * i + 1)
  }
  /** A keycap; `full` is how much of a hold is done, shown as the hold's own bar on the cap. A
   *  long key name wraps inside the picture instead of running past its edge. */
  const keycap = (right: number, y: number, h: number, down: boolean, full: number): void => {
    const maxW = Math.max(15, right - 2)
    const maxTextW = Math.max(GLYPH_W, maxW - 6)
    const lines: string[] = []
    let line = ''
    for (const ch of key) {
      if (line !== '' && textWidth(line + ch) > maxTextW) {
        lines.push(line)
        line = ch
      } else line += ch
    }
    if (line !== '' || lines.length === 0) lines.push(line)
    const textW = Math.max(...lines.map((l) => textWidth(l)))
    const w = Math.max(15, textW + 6)
    const capH = Math.max(h, lines.length * 7 + (lines.length - 1) + 4)
    const y0 = Math.min(y, Math.max(0, PICTURE_H - capH))
    const x = right - w
    const sink = down ? 2 : 0
    rect('#4A5878', x, y0 + sink, w, capH - sink)
    rect('#FFFFFF', x + 1, y0 + 1 + sink, w - 2, capH - 5)
    if (full > 0) rect(P.cyanLit, x + 1, y0 + 1 + sink, Math.round((w - 2) * full), capH - 5)
    if (!down) rect(P.violet, x + 1, y0 + capH - 3, w - 2, 2)
    for (let i = 0; i < lines.length; i++) {
      let gx = x + Math.floor((w - textWidth(lines[i])) / 2)
      for (const ch of lines[i]) {
        ctx.drawImage(art.glyph(ch), left + gx, top + y0 + sink + 2 + i * (7 + 1))
        gx += GLYPH_W + GLYPH_GAP
      }
    }
  }

  // The frame, and the pins that hold it to the rock.
  left = board.x
  top = board.y
  rect(P.chainShade, 0, 0, board.w, board.h)
  rect(P.chainLit, 0, 0, board.w, 1)
  for (const [x, y] of [[0, 0], [board.w - 3, 0], [0, board.h - 3], [board.w - 3, board.h - 3]] as const) rect(P.chainLit, x, y, 3, 3)

  for (let picture = 0; picture < 3; picture++) {
    left = board.x + 3
    top = board.y + 3 + picture * (PICTURE_H + 1)
    rect(P.stem, 0, 0, PICTURE_W, PICTURE_H)
    // The place: rock, floor, the rock over the tunnel, and the mark.
    rect(PRISM_TERRAIN.basaltLit, 0, 0, 5, PICTURE_H)
    rect(PRISM_TERRAIN.basaltLit, 0, FLOOR, PICTURE_W, 2)
    rect(PRISM_TERRAIN.basaltLit, UPPER - 8, 0, PICTURE_W - UPPER + 8, 5)
    if (picture > 0) {
      rect(P.roseDeep, MARK - 10, FLOOR - 1, 20, 3)
      rect(P.cap, MARK - 9, FLOOR, 18, 1)
    }
    if (picture < 2) {
      stand(art.slime, UPPER, FLOOR - 8)
      stand(art.slime, LOWER, FLOOR)
      stand(art.platform, GHOST, FLOOR)
      stand(art.ghost, GHOST, FLOOR - 4)
    }
  }

  // 1: the key, tapped by the ghost it leaves, and Pip on his way to the rock.
  top = board.y + 3
  keycap(53, 1, 14, keys.tapped, 0)
  stand(art.walk, 29, FLOOR)
  arrow(P.roseDeep, 20, 7, FLOOR - 8)

  // 2: on the mark he holds it, and the way back leads to the ghost.
  top += PICTURE_H + 1
  stand(art.stand, MARK, FLOOR)
  keycap(46, 11, 14, keys.held, keys.full)
  arrow(P.cyanDeep, 26, 54, 5)

  // 3: down on the mark, where only his outline is left; he is where the ghost was, and the tunnel is free.
  top += PICTURE_H + 1
  ctx.globalAlpha = 0.35
  stand(art.stand, MARK, FLOOR)
  ctx.globalAlpha = 1
  // Their way, from the tunnel over his head to the mark.
  rect(P.roseDeep, MARK - 1, 2, UPPER - 8 - MARK, 3)
  rect(P.roseDeep, MARK - 1, 2, 3, 4)
  for (let i = 0; i < 5; i++) rect(P.roseDeep, MARK - 4 + i, 6 + i, 9 - 2 * i, 1)
  stand(art.leap, 48, 19)
  stand(art.leap, 34, 21)
  stand(art.stand, GHOST + 4, FLOOR)
  arrow(P.roseDeep, 80, 106, FLOOR - 9)
}
