import { beforeEach, describe, expect, it } from 'vitest'
import { VIEW_H } from './camera.ts'
import { installPixelCanvas, NOTHING, Pixels } from './pixel-canvas.ts'
import {
  CLOCKMAKER_CREDITS,
  CLOCKMAKER_ENDING_IGNORE_SKIP_S,
  CLOCKMAKER_ENDING_TOTAL_S,
  CLOCKMAKER_LAST_TICK_S,
  CLOCKMAKER_MUSIC_START_S,
  CLOCKMAKER_PICTURE_S,
  CLOCKMAKER_TICK_S,
  clearClockmakerEndingCache,
  clockmakerEndingAt,
  clockmakerEndingDone,
  clockmakerEndingSkippable,
  drawClockmaker,
  drawClockmakerEnding,
  drawFinishedMark,
  cloudBox,
  picture1Hammer,
  picture4Clouds,
  picture4Names,
  picture5Nodes,
} from './clockmaker-ending.ts'
import { textWidth } from './art/font.ts'
import { INK } from './art/palette.ts'
import { WORLD5_AREA } from '../levels/map.ts'
import { CLOCKMAKER_LEVEL_ID } from '../levels/catalogue.ts'

const WIDTHS = [398, 358, 299] // 16:9, 16:10, 4:3 logical widths at 224 px high

function frameAt(viewW: number, seconds: number): Pixels {
  const canvas = document.createElement('canvas') as unknown as { px: Pixels; width: number; height: number }
  canvas.width = viewW
  canvas.height = VIEW_H
  const px = canvas.px
  // Paint the frame on the canvas the shell's document hands out.
  drawClockmakerEnding(px.ctx, viewW, seconds)
  return px
}

beforeEach(() => {
  installPixelCanvas()
  clearClockmakerEndingCache()
})

describe('the Clockmaker ending timeline', () => {
  it('runs five pictures in order and lasts between 20 and 30 seconds', () => {
    expect(CLOCKMAKER_PICTURE_S.length).toBe(5)
    expect(CLOCKMAKER_ENDING_TOTAL_S).toBeGreaterThanOrEqual(20)
    expect(CLOCKMAKER_ENDING_TOTAL_S).toBeLessThanOrEqual(30)
    let start = 0
    for (let i = 0; i < CLOCKMAKER_PICTURE_S.length; i++) {
      expect(clockmakerEndingAt(start)).toEqual({ picture: i + 1, local: 0, done: false })
      expect(clockmakerEndingAt(start + CLOCKMAKER_PICTURE_S[i] - 0.001).picture).toBe(i + 1)
      start += CLOCKMAKER_PICTURE_S[i]
    }
    expect(start).toBe(CLOCKMAKER_ENDING_TOTAL_S)
    expect(clockmakerEndingAt(start).done).toBe(true)
    expect(clockmakerEndingDone(start)).toBe(true)
    expect(clockmakerEndingDone(start - 0.01)).toBe(false)
  })

  it('ignores keys for the first second and then lets any key skip', () => {
    expect(CLOCKMAKER_ENDING_IGNORE_SKIP_S).toBeGreaterThanOrEqual(0.8)
    expect(CLOCKMAKER_ENDING_IGNORE_SKIP_S).toBeLessThanOrEqual(1.2)
    expect(clockmakerEndingSkippable(0)).toBe(false)
    expect(clockmakerEndingSkippable(CLOCKMAKER_ENDING_IGNORE_SKIP_S - 0.01)).toBe(false)
    expect(clockmakerEndingSkippable(CLOCKMAKER_ENDING_IGNORE_SKIP_S)).toBe(true)
  })

  it('slows the tick to one last beat and starts the music after a short silence', () => {
    const gaps = CLOCKMAKER_TICK_S.slice(1).map((t, i) => t - CLOCKMAKER_TICK_S[i])
    for (let i = 1; i < gaps.length; i++) expect(gaps[i]).toBeGreaterThan(gaps[i - 1])
    expect(CLOCKMAKER_LAST_TICK_S).toBeGreaterThan(CLOCKMAKER_TICK_S[CLOCKMAKER_TICK_S.length - 1])
    expect(CLOCKMAKER_MUSIC_START_S).toBeGreaterThan(CLOCKMAKER_LAST_TICK_S)
    // The music starts inside picture 1, so the new track carries the rest of the ending.
    expect(CLOCKMAKER_MUSIC_START_S).toBeLessThan(CLOCKMAKER_PICTURE_S[0])
  })

  it('has exactly the three credit lines the owner accepted, with no roles', () => {
    expect(CLOCKMAKER_CREDITS).toEqual(['ECHO SKY RUN', 'A GAME BY BENJAMIN BORBE', 'THANK YOU FOR PLAYING'])
  })
})

describe('the Clockmaker ending pictures', () => {
  it('paints every pixel of every picture at 16:9, 16:10 and 4:3', () => {
    const starts = [0, 5, 10, 16, 21]
    for (const viewW of WIDTHS) {
      for (let i = 0; i < starts.length; i++) {
        const px = frameAt(viewW, starts[i] + 1.5)
        let untouched = 0
        for (let y = 0; y < VIEW_H; y += 4) {
          for (let x = 0; x < viewW; x += 4) if (px.at(x, y) === NOTHING) untouched += 1
        }
        expect(untouched, `picture ${i + 1} at ${viewW}px`).toBe(0)
      }
    }
  })

  it('keeps every line of text inside a 4:3 view with a margin', () => {
    const lines: readonly (readonly [string, number])[] = [
      ...CLOCKMAKER_CREDITS.map((line) => [line, 1] as const),
      ['THE END', 4],
      [WORLD5_AREA.heading, 1],
      ...WORLD5_AREA.nodeIds.map((id) => [id, 1] as const),
    ]
    for (const [line, scale] of lines) {
      expect(textWidth(line) * scale, line).toBeLessThanOrEqual(WIDTHS[2] - 24)
    }
    // The world names of picture 4 stay inside the view too, under their own islands.
    for (const viewW of WIDTHS) {
      for (const n of picture4Names(viewW)) {
        expect(n.x0, `${n.name} at ${viewW}px`).toBeGreaterThanOrEqual(4)
        expect(n.x1, `${n.name} at ${viewW}px`).toBeLessThanOrEqual(viewW - 4)
      }
    }
  })

  it('keeps picture 1’s hammer clear of the right edge and off the big gear’s middle at 16:9, 16:10 and 4:3', () => {
    for (const viewW of WIDTHS) {
      const h = picture1Hammer(viewW)
      // At least 6 px of picture between the handle's end and the right edge.
      expect(viewW - h.x1, `hammer at ${viewW}px`).toBeGreaterThanOrEqual(6)
      // The head starts right of the gear's hub (its middle), never on it.
      expect(h.x0, `hammer at ${viewW}px`).toBeGreaterThan(h.gearX)
      expect(h.x0).toBeGreaterThanOrEqual(0)
    }
  })

  it('keeps every cloud of picture 4 clear of the world names at 16:9, 16:10 and 4:3', () => {
    for (const viewW of WIDTHS) {
      const names = picture4Names(viewW)
      const clouds = picture4Clouds(viewW)
      for (const c of clouds) {
        const box = cloudBox(c)
        for (const n of names) {
          const apart = box.x1 < n.x0 || box.x0 > n.x1 || box.y1 < n.y0 || box.y0 > n.y1
          expect(apart, `cloud at ${Math.round(c.cx)},${c.cy} r${c.r} touches ${n.name} at ${viewW}px`).toBe(true)
        }
      }
    }
  })

  it('shows the five ghosts and Pip in picture 3, in the five worlds', () => {
    const px = frameAt(398, 10 + 4.5)
    const echo = [0x9f, 0xe8, 0xff]
    const fur = [0xe0, 0x58, 0x2a]
    const has = (x: number, y: number, want: number[]): boolean => {
      const hex = px.at(x, y)
      return [1, 3, 5].every((k, i) => parseInt(hex.slice(k, k + 2), 16) === want[i])
    }
    const runs: number[] = []
    let run = -1
    for (let x = 0; x < 398; x++) {
      let echoHere = false
      for (let y = 90; y <= 112 && !echoHere; y++) if (has(x, y, echo)) echoHere = true
      if (echoHere) {
        if (run === -1) run = x
      } else if (run !== -1) {
        runs.push(run)
        run = -1
      }
    }
    if (run !== -1) runs.push(run)
    // Merge runs closer than 4 px: one run per ghost.
    const ghosts: number[] = []
    for (const r of runs) {
      if (ghosts.length === 0 || r - ghosts[ghosts.length - 1] > 10) ghosts.push(r)
    }
    expect(ghosts.length).toBe(5)
    let furPixels = 0
    for (let y = 90; y <= 112; y++) for (let x = 0; x < 398; x++) if (has(x, y, fur)) furPixels += 1
    expect(furPixels).toBeGreaterThan(40)
  })

  it('loses the last lit quarter of the big clock face in picture 1', () => {
    const lit = frameAt(398, 0.1)
    const dark = frameAt(398, 4.5)
    const amber = (px: Pixels): number => {
      let n = 0
      for (let y = 40; y < 84; y++) {
        for (let x = 64; x < 108; x++) {
          if ((x + 0.5 - 108) ** 2 + (y + 0.5 - 84) ** 2 > 44 * 44) continue
          const hex = px.at(x, y)
          if (parseInt(hex.slice(1, 3), 16) > 200 && parseInt(hex.slice(3, 5), 16) > 180 && parseInt(hex.slice(5, 7), 16) < 150) n += 1
        }
      }
      return n
    }
    expect(amber(lit)).toBeGreaterThan(200)
    expect(amber(dark)).toBe(0)
  })

  it('names THE END and the three credits over the map in picture 5, at rest', () => {
    const start = CLOCKMAKER_PICTURE_S.slice(0, 4).reduce((a, b) => a + b, 0)
    const early = drawClockmakerEnding(frameAt(398, start + 0.5).ctx, 398, start + 0.5)
    expect(early.lines).toContain('THE END')
    expect(early.lines).not.toContain(CLOCKMAKER_CREDITS[0])
    const rest = drawClockmakerEnding(frameAt(398, start + 4).ctx, 398, start + 4)
    expect(rest.picture).toBe(5)
    expect(rest.lines).toEqual(['THE END', ...CLOCKMAKER_CREDITS])
  })

  it('puts the Clockmaker tile 5-B last in the map row, with room for its finished mark at every width', () => {
    expect(CLOCKMAKER_LEVEL_ID).toBe('5-B')
    expect(WORLD5_AREA.nodeIds).toEqual(['5-1', '5-2', '5-3', '5-4', '5-B'])
    expect(WORLD5_AREA.nodeIds[WORLD5_AREA.nodeIds.length - 1]).toBe(CLOCKMAKER_LEVEL_ID)
    for (const viewW of WIDTHS) {
      const nodes = picture5Nodes(viewW)
      expect(nodes.map((n) => n.id)).toEqual(['5-1', '5-2', '5-3', '5-4', '5-B'])
      // Each tile box sits inside the view, and the last tile leaves room for the mark to its right.
      expect(nodes[0].x).toBeGreaterThanOrEqual(8)
      expect(nodes[nodes.length - 1].x + 30 + 18).toBeLessThanOrEqual(viewW - 8)
    }
  })
})

describe('the placeholder Clockmaker and the finished mark', () => {
  it('draws the placeholder in one function', () => {
    const canvas = document.createElement('canvas') as unknown as { px: Pixels; width: number; height: number }
    canvas.width = 398
    canvas.height = VIEW_H
    const px = canvas.px
    drawClockmaker(px.ctx, 200, 200)
    let inked = 0
    for (let y = 80; y < 200; y++) for (let x = 170; x < 230; x++) if (px.at(x, y) !== NOTHING) inked += 1
    expect(inked).toBeGreaterThan(500)
  })

  it('draws the finished mark the map and picture 5 share', () => {
    const canvas = document.createElement('canvas') as unknown as { px: Pixels; width: number; height: number }
    canvas.width = 40
    canvas.height = 40
    const px = canvas.px
    drawFinishedMark(px.ctx, 4, 4)
    expect(px.at(7, 11)).toBe('#FFD873')
    expect(px.at(7, 11)).not.toBe(INK.panel)
  })
})
