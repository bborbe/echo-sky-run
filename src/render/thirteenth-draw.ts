// What The Thirteenth Hour adds to the shared look on the play layer: the look room's pictures — the
// Dream-Eater's two walk frames and its squash, its closing ring round an Echo, and the ghost lamp lit
// and unlit. Nothing here is asked for by a level: these are the look's own drawings until their rules
// are built.

import type { ThirteenthHourKit, ThirteenthPicture } from '../levels/art-kit.ts'
import { DREAM_EATER_AWAKE, DREAM_EATER_KEYS, DREAM_EATER_SQUASH, DREAM_EATER_WALK } from './art/enemies.ts'
import type { Mask } from './art/mask.ts'
import { INK, THIRTEENTH_PAINT as P } from './art/palette.ts'
import { THIRTEENTH_LAMP_DARK, THIRTEENTH_LAMP_KEYS, THIRTEENTH_LAMP_LIT } from './art/thirteenth.ts'
import { canvasOf } from './crown-machines.ts'

type Ctx = CanvasRenderingContext2D

const DREAM_EATER_INKS: Readonly<Record<string, string>> = Object.fromEntries(
  Object.entries(DREAM_EATER_KEYS).map(([key, name]) => [key, INK[name]]),
)
const LAMP_INKS: Readonly<Record<string, string>> = Object.fromEntries(
  Object.entries(THIRTEENTH_LAMP_KEYS).map(([key, name]) => [key, INK[name]]),
)

export class ThirteenthArt {
  private readonly shown: readonly ThirteenthPicture[]
  private readonly baked = new Map<string, HTMLCanvasElement>()

  constructor(kit: ThirteenthHourKit) {
    this.shown = kit.shown ?? []
  }

  private picture(key: string, make: () => HTMLCanvasElement): HTMLCanvasElement {
    let img = this.baked.get(key)
    if (img === undefined) {
      img = make()
      this.baked.set(key, img)
    }
    return img
  }

  /** The look room's pictures: the Dream-Eater's frames and squash, its closing ring, the lamp lit and unlit. */
  drawShown(ctx: Ctx, viewW: number, camX: number, clock: number): void {
    for (const p of this.shown) {
      const x = Math.round(p.col * 16)
      if (p.kind !== 'ring' && (x < camX - 130 || x > camX + viewW + 130)) continue
      if (p.kind === 'ring') {
        // Culled by its own bounds: a ring may sit outside the strip the other pictures use.
        const cx = p.col * 16
        if (cx + p.r + 4 < camX || cx - p.r - 4 > camX + viewW) continue
        this.drawRing(ctx, cx, p.row * 16, p.r, clock)
        continue
      }
      if (p.kind === 'lamp') {
        this.drawLamp(ctx, x, p.floorRow * 16, p.look === 'lit')
        continue
      }
      const mask: Mask = p.look === 'squash' ? DREAM_EATER_SQUASH : p.look === 'awake' ? DREAM_EATER_AWAKE : DREAM_EATER_WALK[p.look === 'walk-a' ? 0 : 1]
      // The awake one faces the Echo: the masks face left, so it is turned.
      const img = this.picture(`dream-eater-${p.look}`, () => canvasOf(mask, DREAM_EATER_INKS, p.look === 'awake'))
      const floor = p.floorRow * 16
      ctx.drawImage(img, Math.round(x - img.width / 2), Math.round(floor - img.height))
    }
  }

  /** A ghost lamp of the look, lit (home) or dark: the snowy lamp mask, and the glow of a lit one. */
  drawLamp(ctx: Ctx, cx: number, floor: number, lit: boolean): void {
    const mask = lit ? THIRTEENTH_LAMP_LIT : THIRTEENTH_LAMP_DARK
    const img = this.picture(`lamp-${lit ? 'lit' : 'dark'}`, () => canvasOf(mask, LAMP_INKS))
    ctx.drawImage(img, Math.round(cx - img.width / 2), Math.round(floor - img.height))
    if (lit) {
      const glow = this.picture('lamp-glow', () => paintGlow(26))
      ctx.drawImage(glow, Math.round(cx - glow.width / 2), Math.round(floor - img.height - glow.height / 2 + 2))
    }
  }

  /**
   * The closing ring: a pale ring with a dark edge round the Echo it is about to eat, a little open at
   * the top so it reads as closing. The dark edge holds it against the snow and the pale ring against
   * the night sky.
   */
  private drawRing(ctx: Ctx, cx: number, cy: number, r: number, clock: number): void {
    const sweep = Math.PI * 2 * 0.88
    const start = -Math.PI / 2
    ctx.save()
    ctx.lineCap = 'round'
    // The dark edge, all the way round and a pixel wider.
    ctx.strokeStyle = INK.outline
    ctx.lineWidth = 5
    ctx.beginPath()
    ctx.arc(cx, cy, r, 0, Math.PI * 2)
    ctx.stroke()
    // The pale ring, closing: its gap turns slowly so the still frame shows a closing ring.
    ctx.strokeStyle = P.windowLit
    ctx.lineWidth = 2
    ctx.beginPath()
    // A continuous phase, never wrapped: the gap turns smoothly and never jumps at a loop boundary.
    const phase = clock * 0.002
    ctx.arc(cx, cy, r, start + phase, start + sweep + phase)
    ctx.stroke()
    // A dark inner hairline keeps the pale ring off the Echo's own glass; a tiny ring has no room for it.
    if (r > 2.2) {
      ctx.strokeStyle = INK.outline
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.arc(cx, cy, r - 1.8, 0, Math.PI * 2)
      ctx.stroke()
    }
    ctx.restore()
  }
}

/** A soft amber halo for a lit lamp. */
function paintGlow(size: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const c = canvas.getContext('2d')
  if (!c) throw new Error('no 2d context')
  const g = c.createRadialGradient(size / 2, size / 2, 1, size / 2, size / 2, size / 2)
  g.addColorStop(0, `${INK.amberWin}88`)
  g.addColorStop(0.45, `${INK.amberWin}33`)
  g.addColorStop(1, `${INK.amberWin}00`)
  c.fillStyle = g
  c.fillRect(0, 0, size, size)
  return canvas
}
