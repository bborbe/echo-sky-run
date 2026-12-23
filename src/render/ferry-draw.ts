// The grey pictures of the ferry fight: plain boxes in the harbour's inks for her boiler, her wheelhouse
// and what she throws, until her art is drawn. A dark edge marks everything that touches Pip.

import { TILE } from '../physics/constants.ts'
import type { Palette } from './art/palette.ts'
import type { FixtureSprite } from './world.ts'

/** How deep the mooring line hangs, and how much of that is over the water. */
const LINE_SAG_PX = 26
const LINE_DRY_PX = 13

/** Paint one `ferry-*` sprite of the boss's list with its left edge at `x`. */
export function drawFerryBox(ctx: CanvasRenderingContext2D, s: FixtureSprite, x: number, p: Palette): void {
  const y = Math.round(s.y)
  const box = (bx: number, by: number, w: number, h: number, face: string): void => {
    ctx.fillStyle = p.outline
    ctx.fillRect(bx, by, w, h)
    if (w < 3 || h < 3) return
    ctx.fillStyle = face
    ctx.fillRect(bx + 1, by + 1, w - 2, h - 2)
  }
  const fill = (bx: number, by: number, w: number, h: number, ink: string): void => {
    ctx.fillStyle = ink
    ctx.fillRect(bx, by, w, h)
  }
  switch (s.name) {
    case 'ferry-boiler':
      box(x, y, s.w, s.h, s.frame === 1 ? p.brass : p.steel)
      for (const row of [9, 28]) fill(x + 1, y + row, s.w - 2, 2, p.steelDeep)
      return
    case 'ferry-house':
      box(x, y, s.w, s.h, p.cream)
      // Two windows for eyes; they narrow while he takes aim.
      for (const at of [8, 27]) {
        box(x + at, y + 18, 13, 14, p.white)
        fill(x + at + 2, y + (s.frame === 1 ? 25 : 22), 4, s.frame === 1 ? 4 : 7, p.outline)
        if (s.frame === 1) fill(x + at, y + 18, 13, 6, p.outline)
      }
      return
    case 'ferry-pip':
      box(x, y, s.w, s.h, s.frame === 1 ? p.steelDeep : p.brassLight)
      return
    case 'ferry-line': {
      const [ax, ay] = [s.ax ?? x, s.ay ?? y]
      // Two turns round the bollard, along the boards, and down over the pier's edge.
      const edge = Math.ceil(ax / TILE) * TILE + TILE
      const rope = (px: number, py: number, w: number, h: number): void => {
        fill(px, py, w, h, p.brassLight)
        fill(px, py + h, w, 1, p.refuse)
      }
      rope(ax + 3, ay + 1, 9, 1)
      rope(ax + 3, ay + 4, 9, 1)
      fill(edge, ay + 7, 2, y - ay - 7, p.brassLight)
      rope(ax + 11, ay + 6, edge - ax - 9, 1)
      // Slack from there to the ring in her hull; what hangs in the water is seen through it.
      for (let px = edge; px <= x; px += 1) {
        const t = (px - edge) / (x - edge)
        const py = Math.round(y + LINE_SAG_PX * 4 * t * (1 - t))
        ctx.globalAlpha = py > y + LINE_DRY_PX ? 0.35 : 1
        rope(px, py, 1, 1)
      }
      ctx.globalAlpha = 1
      box(x - 3, y - 3, 6, 6, p.brassLight)
      return
    }
    case 'ferry-hatch':
      box(x, y, s.w, s.h, p.steelLight)
      return
    case 'ferry-shadow':
      ctx.globalAlpha = 0.55
      fill(x, y, s.w, s.h, p.outline)
      ctx.globalAlpha = 1
      return
    case 'ferry-crate':
      // Its chain runs up out of the picture until it is let go.
      if (s.frame === 1) fill(x + s.w / 2 - 1, y - 200, 2, 200, p.outline)
      box(x, y, s.w, s.h, p.refuse)
      box(x + 5, y + 5, s.w - 10, s.h - 10, p.brass)
      return
    case 'ferry-wreck':
      for (const [at, w, h] of [[0, 15, 5], [13, 12, 8], [26, 10, 4], [35, 13, 6]] as const) box(x + at, y + s.h - h, w, h, p.brass)
      return
    case 'ferry-barrel': {
      box(x, y, s.w, s.h, p.refuse)
      if (s.h < 12) return
      const at = [2, 6, 10, 6][s.frame ?? 0]
      fill(x + at, y + 2, 3, s.h - 4, p.brassLight)
      return
    }
    default:
      throw new Error(`no ferry box ${s.name}`)
  }
}
