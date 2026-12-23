// How a glow well looks: the light standing in the hole over a treasure nobody has taken, the gate the
// treasure opens, and the flood that wakes under the floor. Everything is read off the simulation's own
// wells, so the rim of the light a player sees is the height that hurts him.
//
// A glow seed has a picture of its own: a mint sprout in a teardrop of cyan glass. The lock on its gate
// carries the same picture, and the seed flies into that lock when taken, so a player sees which gate
// its taking opens. The three wells of a room are told apart by light as well as by place: the shallow
// well's slow light is warm amber, the deep well's is rose, and a seed's beam and lock are mint.

import { COIN_FLIES_F, GATE_OPENS_F, LIGHT_GRACE_PX, lightHeight, type GlowWell } from '../game/glow-well.ts'
import { TILE } from '../physics/constants.ts'
import { isSolid, tileAt, type TileMap } from '../physics/tilemap.ts'
import { PRISM_PAINT, type Palette } from './art/palette.ts'
import { GLOW_SEED, GLOW_SEED_KEYS } from './art/seed.ts'
import type { Keys, Mask } from './art/mask.ts'

const GOLD = '#FFC94A'
const GOLD_LIT = '#FFF0B8'
/** Height of one step of a light that fades, in px. */
const BAND = 4

/** The colours of one well's look: its beam over the treasure and the flood that wakes under it. */
export interface WellLook {
  /** True for a glow seed's mint beam, false for a Relic Coin's gold. */
  readonly seed: boolean
  readonly beam: string
  readonly beamLit: string
  readonly lightBody: string
  readonly lightBright: string
  readonly lightRim: string
  readonly lightSpark: string
}

/**
 * A well's look. A seed's beam is the mint of its own picture; a coin's is gold. The shallow well's
 * light is warm amber and the deep well's rose, so a player knows which well he is in from the glow
 * alone — depth in rows, not a rule: the shallowest lit well warms, the deepest burns rose.
 */
export function wellLook(well: GlowWell, palette: Palette): WellLook {
  const light = well.spec.light
  const warm = light !== undefined && light.floorRow <= 20
  const seed = well.seed
  return {
    seed,
    beam: seed ? PRISM_PAINT.water : GOLD,
    beamLit: seed ? PRISM_PAINT.waterLit : GOLD_LIT,
    lightBody: warm ? PRISM_PAINT.amber : PRISM_PAINT.rose,
    lightBright: warm ? PRISM_PAINT.amberLit : palette.glowRose,
    lightRim: warm ? PRISM_PAINT.amberLit : palette.roseLight,
    lightSpark: warm ? PRISM_PAINT.amberLit : palette.roseLight,
  }
}

/** Paint a small mask in the level's palette at a whole-pixel corner. */
function paintMask(ctx: CanvasRenderingContext2D, mask: Mask, keys: Keys, palette: Palette, x: number, y: number): void {
  for (let ry = 0; ry < mask.length; ry++) {
    const row = mask[ry]
    for (let rx = 0; rx < row.length; rx++) {
      const ch = row[rx]
      if (ch === '.') continue
      ctx.fillStyle = palette[keys[ch]]
      ctx.fillRect(x + rx, y + ry, 1, 1)
    }
  }
}

/** The seed's own size, and where its centre sits in its mask. */
const SEED_W = GLOW_SEED[0].length
const SEED_H = GLOW_SEED.length

/** Paint the glow seed with its top-left corner at `x, y`. */
export function paintGlowSeed(ctx: CanvasRenderingContext2D, palette: Palette, x: number, y: number): void {
  paintMask(ctx, GLOW_SEED, GLOW_SEED_KEYS, palette, Math.round(x), Math.round(y))
}

/** The gold standing in the well, brightest at the treasure, and the motes that rise out of the hole. */
export function drawWellGold(ctx: CanvasRenderingContext2D, well: GlowWell, holeX: number, holeW: number, topY: number, floorY: number, frames: number, palette: Palette): void {
  if (well.coin.collected) return
  const look = wellLook(well, palette)
  const reach = floorY - topY
  ctx.fillStyle = look.beam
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
  ctx.fillStyle = look.beamLit
  for (let i = 0; i < 9; i++) {
    const up = (frames * (0.4 + (i % 3) * 0.13) + i * 37) % reach
    ctx.globalAlpha = 0.9 * (1 - up / reach) + 0.1
    ctx.fillRect(Math.round(holeX + 5 + ((i * 23) % (holeW - 10)) + Math.sin(frames / 25 + i) * 3), Math.round(floorY - up), 2, 2)
  }
  ctx.globalAlpha = 1
}

/** The seed at rest: a mint star behind it, the seed bobbing on it, and a glint crossing once in a while. */
function drawSeed(ctx: CanvasRenderingContext2D, palette: Palette, cx: number, cy: number, frames: number): void {
  const bob = Math.round(Math.sin(frames / 18) * 1.5)
  const pulse = 0.5 + 0.5 * Math.sin(frames / 14)
  // Four short rays and four short diagonals, in the seed's own mint: never the coin's gold star.
  ctx.fillStyle = PRISM_PAINT.cyanLit
  const reach = 4 + Math.round(pulse * 3)
  for (const [ax, ay] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
    for (let r = 10; r < 10 + reach; r += 2) {
      ctx.globalAlpha = 0.75 - (r - 10) * 0.12
      ctx.fillRect(Math.round(cx + ax * r) - 1, Math.round(cy + bob + ay * r) - 1, 2, 2)
    }
  }
  for (const [ax, ay] of [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const) {
    ctx.globalAlpha = 0.45
    ctx.fillRect(Math.round(cx + ax * 8), Math.round(cy + bob + ay * 8), 1, 1)
  }
  ctx.globalAlpha = 1
  paintGlowSeed(ctx, palette, cx - SEED_W / 2, cy + bob - SEED_H / 2)
  // A glint crosses it every second and a half, a different beat from the coin's.
  const glint = (frames % 96) - 6
  if (glint >= -6 && glint <= 6) {
    ctx.fillStyle = palette.white
    const half = 6 - Math.abs(glint)
    ctx.fillRect(Math.round(cx + glint), Math.round(cy + bob - half), 1, half * 2)
  }
}

/** The seed on the gate's lock, with its own light once the gate has opened for it. */
function drawSeedLock(ctx: CanvasRenderingContext2D, palette: Palette, cx: number, cy: number, open: boolean, frames: number): void {
  const bob = open ? 0 : Math.round(Math.sin(frames / 16) * 1)
  if (open) {
    ctx.fillStyle = PRISM_PAINT.cyanLit
    const reach = 6 + Math.round(2 * (0.5 + 0.5 * Math.sin(frames / 10)))
    for (const [ax, ay] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      for (let r = 10; r < 10 + reach; r += 2) {
        ctx.globalAlpha = 0.8 - (r - 10) * 0.12
        ctx.fillRect(Math.round(cx + ax * r) - 1, Math.round(cy + ay * r) - 1, 2, 2)
      }
    }
    ctx.globalAlpha = 1
  }
  paintGlowSeed(ctx, palette, cx - SEED_W / 2, cy + bob - SEED_H / 2)
}

/** The treasure itself: a big cut gem of gold that turns, with rays round it — or a glow seed. */
export function drawTreasure(ctx: CanvasRenderingContext2D, well: GlowWell, palette: Palette, frames: number): void {
  if (well.coin.collected) return
  if (well.seed) {
    drawSeed(ctx, palette, well.coin.x + TILE / 2, well.coin.y + TILE / 2, frames)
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

/** Taken, the treasure bursts and flies through the rock to its lock, trailing its own colour: that is what it was for. */
export function drawCoinFlight(ctx: CanvasRenderingContext2D, well: GlowWell, palette: Palette): void {
  const age = well.sinceF
  if (age < 0 || age > COIN_FLIES_F) return
  const cx = well.coin.x + TILE / 2
  const cy = well.coin.y + TILE / 2
  const { gate } = well
  const look = wellLook(well, palette)
  if (well.seed) {
    // The seed bursts in mint motes and arcs into the lock that wears its picture.
    ctx.fillStyle = look.beamLit
    for (let i = 0; i < 12 && age < 18; i++) {
      const a = (i * Math.PI) / 6
      const r = 8 + 26 * Math.sqrt(age / 18)
      ctx.globalAlpha = 1 - age / 18
      ctx.fillRect(Math.round(cx + Math.cos(a) * r) - 1, Math.round(cy + Math.sin(a) * r) - 1, 3, 3)
    }
    for (let i = 6; i >= 0; i--) {
      const t = Math.max(0, age - 4 - i * 0.9) / (COIN_FLIES_F - 4)
      const s = t * t * (3 - 2 * t)
      const x = cx + (gate.x + gate.w / 2 - cx) * s
      const y = cy + (gate.y + gate.h / 2 - cy) * s - 24 * 4 * s * (1 - s)
      ctx.globalAlpha = 1 - i / 7
      if (i > 0) {
        ctx.fillStyle = look.beam
        ctx.fillRect(Math.round(x) - 1, Math.round(y) - 1, 2, 2)
      } else {
        ctx.globalAlpha = 1
        paintGlowSeed(ctx, palette, x - SEED_W / 2, y - SEED_H / 2)
      }
    }
    ctx.globalAlpha = 1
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

/**
 * The gate: crystal bars with a lock in the treasure's own shape — the gold gem for a Relic Coin, the
 * seed's own picture for a glow seed. It slides up once the treasure is taken.
 */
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
  if (well.seed) {
    drawSeedLock(ctx, palette, x + w / 2, cy, well.sinceF >= COIN_FLIES_F, frames)
    return
  }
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
  const look = wellLook(well, palette)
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
    ctx.fillStyle = look.lightBright
    ctx.globalAlpha = (front ? 0.25 : 0.9) * (0.25 + 0.75 * near) * (0.5 + 0.5 * beat)
    const swell = 2 + Math.round(near * (LIGHT_GRACE_PX - 2))
    ctx.fillRect(x, floor - swell, w, swell)
    if (!front) {
      ctx.globalAlpha *= 0.35
      ctx.fillRect(x, floor - swell * 4, w, swell * 3)
    }
  } else {
    const top = floor - Math.round(height)
    ctx.fillStyle = look.lightBody
    ctx.globalAlpha = front ? 0.35 : 0.85
    ctx.fillRect(x, top, w, floor - top)
    ctx.fillStyle = look.lightBright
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
        ctx.fillStyle = look.lightRim
        ctx.fillRect(x + i, top + wave + 1, 4, 2)
      }
    }
  }
  if (front) {
    ctx.fillStyle = look.lightSpark
    const base = floor - height
    for (let i = 0; i < 12; i++) {
      const up = (frames * (0.8 + (i % 4) * 0.25) + i * 29) % 44
      ctx.globalAlpha = 1 - up / 44
      ctx.fillRect(Math.round(x + 4 + ((i * 53) % (w - 8))), Math.round(base - up), 2, 2)
    }
  }
  ctx.globalAlpha = 1
}

// ---------------------------------------------------------------------------------------------------
// The light seen climbing after a warp back
// ---------------------------------------------------------------------------------------------------

/** Frames after a warp fires when the climbing light enters the view at the rim. */
export const WAKE_START_F = 8
/** Frames the light takes to climb from below the rim to the rim itself. */
export const WAKE_CLIMB_F = 30
/** Frames the rim keeps glowing and shedding motes up to the ghost once the light has reached it. */
export const WAKE_SPILL_F = 34
/** The last frame of the cue; WarpFx keeps its trip alive this long so the painter can draw it. */
export const WAKE_END_F = WAKE_START_F + WAKE_CLIMB_F + WAKE_SPILL_F
/** How far below the rim the climbing front starts, in px: just under a view at the rim. */
export const WAKE_START_PX = 5 * TILE

/**
 * The height of the climbing light's front `age` frames after a warp fired: it rises from below the
 * rim up to `rimY` over WAKE_CLIMB_F frames. Picture only — the light that hurts keeps its own height.
 */
export function wakeFrontY(age: number, rimY: number): number {
  const t = Math.max(0, Math.min(1, (age - WAKE_START_F) / WAKE_CLIMB_F))
  const from = rimY + WAKE_START_PX
  return from - (from - rimY) * t
}

/** 0 until the front reaches the rim, then 0 to 1 over the spill. */
export function wakeSpill(age: number): number {
  const t = (age - (WAKE_START_F + WAKE_CLIMB_F)) / WAKE_SPILL_F
  return Math.max(0, Math.min(1, t))
}

/** True while the climbing-light cue is on screen. */
export function wakeActive(age: number): boolean {
  return age >= WAKE_START_F && age <= WAKE_END_F
}

/**
 * After a warp back from a well whose light has woken, show what the light is doing behind Pip: a
 * front of light climbing the open shaft to the rim, then the rim glowing and shedding motes up the
 * ghost's line. Pure picture — it never changes the height of the light that hurts.
 */
export function drawWellWake(
  ctx: CanvasRenderingContext2D,
  well: GlowWell,
  palette: Palette,
  map: TileMap,
  age: number,
  rimY: number,
  ghostX: number,
  ghostY: number,
): void {
  const light = well.spec.light
  if (light === undefined || !wakeActive(age)) return
  const look = wellLook(well, palette)
  const rimRow = Math.floor(rimY / TILE)
  const floorY = light.floorRow * TILE
  const front = wakeFrontY(age, rimY)
  const spill = wakeSpill(age)
  // Only the columns of the well that open onto the rim show the climb: the chamber's mouth.
  let x0 = Infinity
  let x1 = -Infinity
  for (let col = light.firstCol; col <= light.lastCol; col++) {
    if (isSolid(tileAt(map, col, rimRow))) continue
    x0 = Math.min(x0, col * TILE)
    x1 = Math.max(x1, (col + 1) * TILE)
  }
  if (x0 >= x1) return
  const low = Math.min(floorY, rimY + WAKE_START_PX + TILE)
  // The column of light below the front, in the open air of the shaft only.
  for (let col = light.firstCol; col <= light.lastCol; col++) {
    if (isSolid(tileAt(map, col, rimRow))) continue
    for (let y = Math.max(front, rimY); y < low; y += 2) {
      if (isSolid(tileAt(map, col, Math.floor(y / TILE)))) continue
      const near = 1 - (y - front) / Math.max(1, low - front)
      ctx.fillStyle = look.lightBody
      ctx.globalAlpha = 0.18 + 0.34 * near
      ctx.fillRect(col * TILE, Math.round(y), TILE, 2)
    }
  }
  // The bright front itself, across the open mouth.
  for (let col = light.firstCol; col <= light.lastCol; col++) {
    if (isSolid(tileAt(map, col, rimRow))) continue
    const y = Math.round(front)
    if (isSolid(tileAt(map, col, Math.floor(y / TILE)))) continue
    ctx.fillStyle = look.lightBright
    ctx.globalAlpha = 0.95
    ctx.fillRect(col * TILE, y, TILE, 2)
    ctx.fillStyle = palette.white
    ctx.globalAlpha = 0.75
    ctx.fillRect(col * TILE + 2, y, TILE - 4, 1)
  }
  ctx.globalAlpha = 1
  if (spill > 0) {
    const fade = 1 - spill
    // The rim glows where the light reaches it.
    ctx.fillStyle = look.lightBright
    ctx.globalAlpha = 0.8 * fade
    ctx.fillRect(x0, rimY - 1, x1 - x0, 2)
    ctx.fillStyle = look.lightRim
    ctx.globalAlpha = 0.45 * fade
    ctx.fillRect(x0, rimY - 4, x1 - x0, 3)
    // Motes rise out of the mouth and along the ghost's line, up to where Pip came back.
    const midX = (x0 + x1) / 2
    for (let i = 0; i < 14; i++) {
      const t = ((age - WAKE_START_F - WAKE_CLIMB_F) * (1.1 + (i % 3) * 0.25) + i * 11) % 48
      const k = Math.min(1, t / 48)
      const x = Math.round(midX + (ghostX - midX) * k + Math.sin(i * 2.1 + age / 9) * 6)
      const y = Math.round(rimY - (rimY - ghostY) * k - t * 0.7)
      ctx.fillStyle = i % 4 === 0 ? palette.white : look.lightSpark
      ctx.globalAlpha = (1 - k) * fade + 0.15
      ctx.fillRect(x - 1, y - 1, 2, 2)
    }
    ctx.globalAlpha = 1
  }
}
