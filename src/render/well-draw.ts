// How a glow well looks: gold light standing in the hole over a coin nobody has taken, the gate the coin
// opens, and the rose flood that wakes under the floor. Everything is read off the simulation's own wells,
// so the rim of the light a player sees is the height that hurts him.

import { COIN_FLIES_F, GATE_OPENS_F, LIGHT_GRACE_PX, lightHeight, type GlowWell } from '../game/glow-well.ts'
import { TILE } from '../physics/constants.ts'
import { PRISM_PAINT, type Palette } from './art/palette.ts'

const GOLD = '#FFC94A'
const GOLD_LIT = '#FFF0B8'
/** Height of one step of a light that fades, in px. */
const BAND = 4

/** The gold standing in the well, brightest at the coin, and the motes that rise out of the hole. */
export function drawWellGold(ctx: CanvasRenderingContext2D, well: GlowWell, holeX: number, holeW: number, topY: number, floorY: number, frames: number): void {
  if (well.coin.collected) return
  const reach = floorY - topY
  ctx.fillStyle = GOLD
  ctx.globalCompositeOperation = 'lighter'
  for (let y = 0; y < reach; y += BAND) {
    const near = y / reach
    ctx.globalAlpha = 0.1 + 0.3 * near + 0.03 * Math.sin(frames / 30)
    // The beam narrows towards the top, so it reads as coming from below.
    const inset = Math.round((1 - near) * holeW * 0.16)
    ctx.fillRect(holeX + inset, topY + y, holeW - inset * 2, BAND)
    ctx.globalAlpha *= 0.8
    ctx.fillRect(holeX + inset + 14, topY + y, holeW - inset * 2 - 28, BAND)
  }
  ctx.globalCompositeOperation = 'source-over'
  ctx.fillStyle = GOLD_LIT
  for (let i = 0; i < 9; i++) {
    const up = (frames * (0.4 + (i % 3) * 0.13) + i * 37) % reach
    ctx.globalAlpha = 0.9 * (1 - up / reach) + 0.1
    ctx.fillRect(Math.round(holeX + 5 + ((i * 23) % (holeW - 10)) + Math.sin(frames / 25 + i) * 3), Math.round(floorY - up), 2, 2)
  }
  ctx.globalAlpha = 1
}

/** A glow seed's placeholder until it has a picture of its own: a plain square, 10 px, centred on `cx, cy`. */
function drawSeed(ctx: CanvasRenderingContext2D, palette: Palette, cx: number, cy: number): void {
  ctx.fillStyle = palette.outline
  ctx.fillRect(cx - 6, cy - 6, 12, 12)
  ctx.fillStyle = palette.white
  ctx.fillRect(cx - 5, cy - 5, 10, 10)
}

/** The coin itself: a big cut gem of gold that turns, with rays round it. It covers the small one. */
export function drawTreasure(ctx: CanvasRenderingContext2D, well: GlowWell, palette: Palette, frames: number): void {
  if (well.coin.collected) return
  if (well.seed) {
    drawSeed(ctx, palette, well.coin.x + TILE / 2, well.coin.y + TILE / 2)
    return
  }
  const cx = well.coin.x + TILE / 2
  const cy = well.coin.y + TILE / 2 - 2 + Math.round(Math.sin(frames / 18) * 1.5)
  ctx.fillStyle = GOLD_LIT
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4 + frames / 70
    ctx.globalAlpha = i % 2 === 0 ? 0.8 : 0.45
    for (let r = 13; r < (i % 2 === 0 ? 22 : 18); r += 2) ctx.fillRect(Math.round(cx + Math.cos(a) * r), Math.round(cy + Math.sin(a) * r), 2, 2)
  }
  ctx.globalAlpha = 1
  gem(ctx, cx, cy, 10, palette.outline)
  gem(ctx, cx, cy, 9, GOLD)
  gem(ctx, cx - 1, cy - 1, 5, GOLD_LIT)
  // A glint crosses it every second and a half.
  const glint = (frames % 90) - 8
  if (glint >= -8 && glint <= 8) {
    ctx.fillStyle = palette.white
    const half = 8 - Math.abs(glint)
    ctx.fillRect(cx + glint, cy - half, 2, half * 2)
  }
}

/** Taken, the coin bursts and flies through the rock to its lock, trailing gold: that is what it was for. */
export function drawCoinFlight(ctx: CanvasRenderingContext2D, well: GlowWell, palette: Palette): void {
  const age = well.sinceF
  if (age < 0 || age > COIN_FLIES_F) return
  const cx = well.coin.x + TILE / 2
  const cy = well.coin.y + TILE / 2
  const { gate } = well
  if (well.seed) {
    // The placeholder flies straight to the lock, so the gate that opens is seen to be its doing.
    const s = age / COIN_FLIES_F
    drawSeed(ctx, palette, Math.round(cx + (gate.x + gate.w / 2 - cx) * s), Math.round(cy + (gate.y + gate.h / 2 - cy) * s))
    return
  }
  ctx.fillStyle = GOLD_LIT
  for (let i = 0; i < 14 && age < 18; i++) {
    const a = (i * Math.PI) / 7
    const r = 8 + 34 * Math.sqrt(age / 18)
    ctx.globalAlpha = 1 - age / 18
    ctx.fillRect(Math.round(cx + Math.cos(a) * r) - 1, Math.round(cy + Math.sin(a) * r) - 1, 3, 3)
  }
  for (let i = 9; i >= 0; i--) {
    const t = Math.max(0, age - 4 - i * 0.8) / (COIN_FLIES_F - 4)
    const s = t * t * (3 - 2 * t)
    const x = Math.round(cx + (gate.x + gate.w / 2 - cx) * s)
    const y = Math.round(cy + (gate.y + gate.h / 2 - cy) * s - 24 * 4 * s * (1 - s))
    ctx.globalAlpha = 1 - i / 10
    if (i > 0) ctx.fillRect(x - 2, y - 2, 4, 4)
    else {
      gem(ctx, x, y, 8, palette.outline)
      gem(ctx, x, y, 7, GOLD)
      gem(ctx, x - 1, y - 1, 4, GOLD_LIT)
    }
  }
  ctx.globalAlpha = 1
}

/** A diamond `r` px from its centre to each point. */
function gem(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, colour: string): void {
  ctx.fillStyle = colour
  for (let y = -r; y <= r; y++) ctx.fillRect(cx - (r - Math.abs(y)), cy + y, (r - Math.abs(y)) * 2 + 1, 1)
}

/** The gate: crystal bars with a lock in the coin's own shape. It slides up once the coin is taken. */
export function drawWellGate(ctx: CanvasRenderingContext2D, well: GlowWell, palette: Palette, frames: number): void {
  const { x, y, w, h } = well.gate
  const open = well.coin.collected ? Math.max(0, Math.min(1, (well.sinceF - COIN_FLIES_F) / (GATE_OPENS_F - COIN_FLIES_F))) : 0
  const shown = Math.round(h * (1 - open))
  if (shown > 0) {
    ctx.fillStyle = palette.outline
    ctx.fillRect(x, y, w, shown)
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = PRISM_PAINT.violet
      ctx.fillRect(x + 1 + i * 5, y, 4, shown - 1)
      ctx.fillStyle = PRISM_PAINT.violetLit
      ctx.fillRect(x + 1 + i * 5, y, 1, shown - 1)
    }
  }
  const cy = y + h / 2 - (h - shown)
  if (cy < y + 8) return
  gem(ctx, x + w / 2, cy, 10, palette.outline)
  gem(ctx, x + w / 2, cy, 9, GOLD)
  gem(ctx, x + w / 2, cy, 6, well.sinceF >= COIN_FLIES_F || (!well.coin.collected && frames % 80 < 12) ? GOLD_LIT : '#3A2A12')
}

/**
 * The flood. Before it rises the floor swells and spits sparks; then a bright rim climbs. `front` is the
 * pass over Pip: thin, so he is still seen inside the last of it.
 */
export function drawWellLight(ctx: CanvasRenderingContext2D, well: GlowWell, palette: Palette, frames: number, front: boolean): void {
  const light = well.spec.light
  if (light === undefined || well.sinceF < 0) return
  const x = light.firstCol * TILE
  const w = (light.lastCol + 1 - light.firstCol) * TILE
  const floor = light.floorRow * TILE
  const waking = well.sinceF < light.wakeF
  const height = lightHeight(well)
  if (!waking && height <= 0) return
  if (waking) {
    // Swelling: light seeps out of the floor in quickening beats. It stays under the height that hurts.
    const near = well.sinceF / light.wakeF
    const beat = 0.5 + 0.5 * Math.sin((well.sinceF * well.sinceF) / (light.wakeF * 3.2))
    ctx.fillStyle = palette.glowRose
    ctx.globalAlpha = (front ? 0.25 : 0.9) * (0.25 + 0.75 * near) * (0.5 + 0.5 * beat)
    const swell = 2 + Math.round(near * (LIGHT_GRACE_PX - 2))
    ctx.fillRect(x, floor - swell, w, swell)
    if (!front) {
      ctx.globalAlpha *= 0.35
      ctx.fillRect(x, floor - swell * 4, w, swell * 3)
    }
  } else {
    const top = floor - Math.round(height)
    ctx.fillStyle = PRISM_PAINT.rose
    ctx.globalAlpha = front ? 0.35 : 0.85
    ctx.fillRect(x, top, w, floor - top)
    ctx.fillStyle = palette.glowRose
    for (let i = 0; i < 4; i++) {
      ctx.globalAlpha = (front ? 0.2 : 0.55) * (1 - i / 4)
      ctx.fillRect(x, top + i * BAND, w, BAND)
    }
    if (!front) {
      // Its shine runs ahead of it up the walls.
      for (let i = 1; i <= 7; i++) {
        ctx.globalAlpha = 0.26 * (1 - i / 8)
        ctx.fillRect(x, top - i * BAND, w, BAND)
      }
    } else {
      ctx.globalAlpha = 1
      for (let i = 0; i < w; i += 4) {
        const wave = Math.round(Math.sin(i / 11 + frames / 7) * 1.4)
        ctx.fillStyle = palette.white
        ctx.fillRect(x + i, top + wave - 1, 4, 2)
        ctx.fillStyle = palette.roseLight
        ctx.fillRect(x + i, top + wave + 1, 4, 2)
      }
    }
  }
  if (front) {
    ctx.fillStyle = palette.roseLight
    const base = floor - height
    for (let i = 0; i < 12; i++) {
      const up = (frames * (0.8 + (i % 4) * 0.25) + i * 29) % 44
      ctx.globalAlpha = 1 - up / 44
      ctx.fillRect(Math.round(x + 4 + ((i * 53) % (w - 8))), Math.round(base - up), 2, 2)
    }
  }
  ctx.globalAlpha = 1
}
