import { describe, expect, it } from 'vitest'
import { EEL_1, FIRST, GROUND, LEVEL_4_2_ROWS, SIGN_COL } from '../levels/level4-2.level.ts'
import { TILE } from '../physics/constants.ts'
import { WIND_LEFT, WIND_RIGHT, isSolid, parseLevel, tileAt } from '../physics/tilemap.ts'
import { STREAM_BOARD_H, STREAM_BOARD_POST, STREAM_BOARD_W, STREAM_F, streamPicture } from './stream-board.ts'
import { drawTempestForce } from './tempest-draw.ts'

describe('the board at the first stream of 4-2', () => {
  const map = parseLevel(LEVEL_4_2_ROWS)

  it('hangs in the open, clear of the well’s wall and under the first roof', () => {
    const left = SIGN_COL * TILE + TILE / 2 - STREAM_BOARD_W / 2
    const top = GROUND * TILE - STREAM_BOARD_POST - STREAM_BOARD_H
    for (let x = left; x < left + STREAM_BOARD_W; x += 4) {
      for (let y = top; y < GROUND * TILE; y += 4) expect(isSolid(tileAt(map, Math.floor(x / TILE), Math.floor(y / TILE))), `${x},${y}`).toBe(false)
    }
    // It stands over the bank, not over the water he has to see.
    expect(left + STREAM_BOARD_W).toBeLessThan(FIRST.from * TILE)
    expect(SIGN_COL).toBeLessThan(EEL_1.from)
  })

  it('tells it in order: the key, the ghost, the drift with him beside it, the gate, and through', () => {
    const at = (t: number): ReturnType<typeof streamPicture> => streamPicture(t)
    expect([at(0).ghost, at(20).ghost, at(20).pressed]).toEqual([false, true, true])
    const all = Array.from({ length: STREAM_F }, (_, t) => at(t))
    for (let t = 1; t < STREAM_F; t++) {
      expect(all[t].drift).toBeGreaterThanOrEqual(all[t - 1].drift)
      expect(all[t].pip).toBeGreaterThanOrEqual(all[t - 1].pip)
      // Shut until the ghost has arrived, and he waits before it until it is open.
      if (all[t].drift < 1) expect(all[t].open).toBe(0)
      if (all[t].open < 1) expect(all[t].pip).toBeLessThanOrEqual(68)
    }
    expect(all.at(-1)).toMatchObject({ drift: 1, open: 1, pip: 90 })
    expect(streamPicture(STREAM_F + 20)).toEqual(streamPicture(20))
  })

  it('stands still with reduced motion, on the drift itself', () => {
    const still = streamPicture(null)
    expect(still).toMatchObject({ pressed: false, ghost: true, walks: false, open: 0 })
    expect(still.drift).toBeGreaterThan(0.3)
    expect(still.drift).toBeLessThan(0.8)
  })
})

describe('a steady draught in Tempest Works', () => {
  /** The columns the arrows' light lies on, in a field of one row, `frame` frames in. */
  function lit(ch: string, frame: number): number[] {
    const cols = new Set<number>()
    let ink = ''
    const ctx = {
      set fillStyle(v: string) { ink = v },
      globalAlpha: 1,
      fillRect(x: number, _y: number, w: number, h: number) {
        if (ink === '#F4FFFB' && h < TILE) for (let i = 0; i < w; i++) cols.add(x + i)
      },
    } as unknown as CanvasRenderingContext2D
    for (let col = 0; col < 12; col++) expect(drawTempestForce(ctx, ch, { x: col * TILE, floor: TILE, wave: 0 }, frame)).toBe(true)
    return [...cols].sort((a, b) => a - b)
  }

  it('shows its way by arrows that travel, and goes on for ever', () => {
    for (const [ch, way] of [[WIND_RIGHT, 1], [WIND_LEFT, -1]] as const) {
      const before = lit(ch, 200)
      const after = lit(ch, 204)
      const inside = before.filter((x) => x > 20 && x < 170)
      expect(inside.length).toBeGreaterThan(0)
      for (const x of inside) expect(after, `${ch} at ${x}`).toContain(x + way * 2)
    }
  })
})
