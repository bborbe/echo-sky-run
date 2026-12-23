// The leap board: only where a level asks for it, beside the board at its sign, and never under the hold hint.
import { describe, expect, it } from 'vitest'
import { LEVEL_META, LEVEL_ROWS, REFLECTIONS as C } from '../levels/test/test-reflections.level.ts'
import { artKitFor } from '../levels/art-kit.ts'
import { LEVEL_CATALOGUE } from '../levels/catalogue.ts'
import { SMALL_H, TILE } from '../physics/constants.ts'
import { isSolid, parseLevel, tileAt } from '../physics/tilemap.ts'
import { VIEW_H } from './camera.ts'
import { clearOfLeapBoards, drawLeapBoard, LEAP_BOARD_H, LEAP_BOARD_W, leapBoardBox, leapBoardKeys, type LeapBoardArt } from './leap-board.ts'

const BOARDS = LEVEL_META.artKit.leapBoards!
const box = leapBoardBox(BOARDS[0])

interface Drawn { readonly name: string; readonly x: number; readonly y: number; readonly w: number; readonly h: number; readonly alpha: number }

function drawn(frame: number | null): { sprites: Drawn[]; rects: Drawn[] } {
  const sprites: Drawn[] = []
  const rects: Drawn[] = []
  const ctx = {
    globalAlpha: 1,
    fillStyle: '',
    fillRect(x: number, y: number, w: number, h: number): void { rects.push({ name: this.fillStyle, x, y, w, h, alpha: this.globalAlpha }) },
    drawImage(img: { name: string; width: number; height: number }, x: number, y: number): void { sprites.push({ name: img.name, x, y, w: img.width, h: img.height, alpha: this.globalAlpha }) },
  }
  const sprite = (name: string, width: number, height: number): HTMLCanvasElement => ({ name, width, height }) as unknown as HTMLCanvasElement
  const art: LeapBoardArt = {
    walk: sprite('walk', 16, 16), stand: sprite('stand', 16, 16), ghost: sprite('ghost', 16, 16), platform: sprite('platform', 32, 5),
    slime: sprite('slime', 18, 18), leap: sprite('leap', 18, 18), glyph: (ch) => sprite(`key ${ch}`, 5, 7),
  }
  drawLeapBoard(ctx as unknown as CanvasRenderingContext2D, BOARDS[0], art, 'C', frame)
  return { sprites, rects }
}

describe('the leap board', () => {
  it('is in this room and shipped 3-3 alone, and the board at its sign stays', () => {
    expect(BOARDS).toHaveLength(1)
    expect(LEVEL_META.artKit.board).toBe('warp')
    for (const level of LEVEL_CATALOGUE) {
      if (level.id === '3-3') expect(artKitFor(level.id), level.id).toEqual(LEVEL_META.artKit)
      else expect(artKitFor(level.id) ?? {}, level.id).not.toHaveProperty('leapBoards')
    }
  })

  it('hangs on solid rock beside the pit, whole in the picture of a Pip who stands in it', () => {
    const map = parseLevel(LEVEL_ROWS)
    for (let c = Math.floor(box.x / TILE); c <= Math.floor((box.x + box.w - 1) / TILE); c++) {
      for (let r = Math.floor(box.y / TILE); r <= Math.floor((box.y + box.h - 1) / TILE); r++) expect(isSolid(tileAt(map, c, r)), `${c},${r}`).toBe(true)
    }
    // Half of the 16:9 view, from the middle of the pit; his feet stand 80 px over the picture's lower edge.
    const middle = ((C.roomFirst + C.roomLast + 1) / 2) * TILE
    expect(box.x).toBeGreaterThan(middle - 199)
    expect(box.y + box.h).toBeLessThan(C.floor2 * TILE + 80)
    expect(box.y).toBeGreaterThan(C.floor2 * TILE + 80 - VIEW_H)
  })

  it('keeps every picture inside its frame, and shows three', () => {
    for (const frame of [null, 0, 55, 80]) {
      const { sprites, rects } = drawn(frame)
      for (const s of [...sprites, ...rects]) {
        expect(s.x, s.name).toBeGreaterThanOrEqual(box.x)
        expect(s.y, s.name).toBeGreaterThanOrEqual(box.y)
        expect(s.x + s.w, s.name).toBeLessThanOrEqual(box.x + LEAP_BOARD_W)
        expect(s.y + s.h, s.name).toBeLessThanOrEqual(box.y + LEAP_BOARD_H)
      }
      expect(sprites.filter((s) => s.name === 'ghost')).toHaveLength(2)
      expect(sprites.filter((s) => s.name === 'slime')).toHaveLength(4)
    }
  })

  it('has the slimes come down where he stood, on the far side from where he is then', () => {
    const { sprites } = drawn(null)
    const last = sprites.filter((s) => s.y > box.y + (2 * LEAP_BOARD_H) / 3)
    const held = sprites.filter((s) => s.name === 'stand')[0]
    const outline = last.find((s) => s.name === 'stand' && s.alpha < 1)!
    const pip = last.find((s) => s.name === 'stand' && s.alpha === 1)!
    const ghost = sprites.find((s) => s.name === 'ghost')!
    expect(outline.x).toBe(held.x)
    expect(Math.abs(pip.x - ghost.x)).toBeLessThan(8)
    for (const s of last.filter((s) => s.name === 'leap')) {
      expect(s.x).toBeGreaterThan(outline.x)
      expect(s.x + s.w).toBeLessThan(pip.x + pip.w)
    }
    expect(last.some((s) => s.name === 'slime' || s.name === 'ghost')).toBe(false)
  })

  it('taps the first key and holds the second until its bar is full', () => {
    const down = (which: 'tapped' | 'held'): number => Array.from({ length: 120 }, (_, f) => leapBoardKeys(f)[which]).filter(Boolean).length
    expect(down('tapped')).toBe(20)
    expect(down('held')).toBe(100)
    expect(leapBoardKeys(119).full).toBe(1)
    expect(leapBoardKeys(null)).toEqual({ tapped: false, held: true, full: 1 })
  })

  it('sends a hint box that would cover it to its side, and leaves every other alone', () => {
    const hint = { x: box.x + 60, y: C.floor2 * TILE - SMALL_H - 29, w: 165, h: 15 }
    expect(clearOfLeapBoards(BOARDS, hint)).toBe(box.x + box.w + 2)
    expect(clearOfLeapBoards(BOARDS, { ...hint, y: box.y - 20 })).toBeNull()
    expect(clearOfLeapBoards(undefined, hint)).toBeNull()
  })
})
