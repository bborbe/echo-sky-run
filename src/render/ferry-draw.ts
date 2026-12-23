// The Ferrier on screen. The fight says which picture stands where (`ferry-field.ts`); here is what only
// moves for show: eyes that follow Pip, blinks, breath, steam, foam. All of it is read from the clock and
// Pip's place, so nothing is remembered between two frames, nothing is allocated, and the fight never knows.

import { FERRY_BARREL_SIZE, FERRY_COUGH_PX, FERRY_DECK_Y } from '../boss/ferry.ts'
import { FERRY_MOOD_FRAME } from '../boss/ferry-show.ts'
import { TILE } from '../physics/constants.ts'
import { FERRY_BOILER_PAD_TOP, FERRY_BOILER_PAD_X, FERRY_EAR, FERRY_EYES, FERRY_FACE_PAD, FERRY_FLAG, FERRY_HULL_H, FERRY_HULL_W, FERRY_PUFF, FERRY_PUFF_SIZE, FERRY_WATERLINE } from './art/ferry.ts'
import { DUSK_WATER, HARBOUR_PAINT, HARBOUR_THEME, type Palette } from './art/palette.ts'
import type { FixtureSprite, FrameLookup } from './world.ts'

/** What of a frame his pictures need. One object per painter, written anew for each frame. */
export interface FerryLook {
  readonly frame: FrameLookup
  readonly palette: Palette
  /** The sim's frame count, or null under reduced motion: then everything holds still. */
  readonly clock: number | null
  /** The same for what goes on moving while the fight is held: the rendered frames. */
  readonly tick: number
  /** How far the golden evening has come, 0 to 1. */
  readonly dusk: number
  /** Pip's middle, for his eyes. */
  readonly pipX: number
  readonly pipY: number
  /** The top of the view, where ropes come from. */
  readonly top: number
}

/** How deep the mooring line hangs, and how much of that is over the water. */
const LINE_SAG_PX = 26
const LINE_DRY_PX = 13

/** He blinks for this long, once in so many frames. */
const BLINK_F = 7
const BLINK_EVERY_F = 210
/** How far a pupil wanders from the middle of his eye. */
const LOOK_X = 4
/** The calm plume: puffs from his bow-side ear, one every so many frames, each living this long. */
const PLUME_EVERY_F = 26
const PLUME_F = 104
/** When he strains, both ears whistle: short, hard puffs. */
const WHISTLE_EVERY_F = 6
const WHISTLE_F = 24
/** The cloud of the burst: puffs flung in a fan, and the bits that fly with them. */
const CLOUD_PUFFS = 13
const CLOUD_F = 44
const BITS = 7
const TRAIL_F = 40
/** The puff of the cast-off, and the coughs further out. */
const CAST_PUFFS = 11
const CAST_F = 46
const COUGHS = 3
const COUGH_EVERY_F = Math.floor((FERRY_COUGH_PX * 2) / COUGHS)
/** From her stern to the wheelhouse, where the sprites of her steam stand. */
const FERRY_HOUSE_AT = 192
/** On the far side of the pier the air lies over her. */
const FAR_AIR = 0.28

/** Her hull with its foam and flag; the deck's top row is the ship's own. */
export function drawFerryHull(ctx: CanvasRenderingContext2D, x: number, deck: number, look: FerryLook): void {
  const { clock } = look
  ctx.drawImage(look.frame('ferry-flag', clock === null ? 0 : Math.floor(clock / 9) % FERRY_FLAG.length, 1), x + 3, deck - FERRY_FLAG[0].length)
  ctx.drawImage(look.frame('ferry-hull', 0, 1), x, deck)
  // Under the waterline she is only a shade in the water.
  ctx.fillStyle = HARBOUR_PAINT.waterNear
  ctx.globalAlpha = 0.75
  ctx.fillRect(x + 4, deck + FERRY_WATERLINE + 1, FERRY_HULL_W - 20, FERRY_HULL_H - FERRY_WATERLINE - 1)
  if (look.dusk > 0) {
    ctx.fillStyle = DUSK_WATER
    ctx.globalAlpha = 0.85 * look.dusk
    ctx.fillRect(x + 4, deck + FERRY_WATERLINE + 1, FERRY_HULL_W - 20, FERRY_HULL_H - FERRY_WATERLINE - 1)
  }
  ctx.globalAlpha = 1
  ctx.drawImage(look.frame('ferry-foam', clock === null ? 0 : Math.floor(clock / 20) % 2, 1), x + 2, deck + FERRY_WATERLINE - 1)
}

/** A puff of steam with its middle at (x, y). `t` runs from 0 to 1: it grows, and thins out at the end. */
function puff(ctx: CanvasRenderingContext2D, look: FerryLook, x: number, y: number, t: number, from: number, to: number, name = 'ferry-puff'): void {
  if (t < 0 || t >= 1) return
  const size = Math.min(FERRY_PUFF.length - 1, from + Math.floor((to - from + 1) * t))
  ctx.globalAlpha = t < 0.6 ? 1 : 1 - (t - 0.6) / 0.4
  ctx.drawImage(look.frame(name, size, 1), Math.round(x) - FERRY_PUFF_SIZE / 2, Math.round(y) - FERRY_PUFF_SIZE / 2)
  ctx.globalAlpha = 1
}

function drawEars(ctx: CanvasRenderingContext2D, s: FixtureSprite, x: number, y: number, look: FerryLook): void {
  const { clock } = look
  const right = x + s.w + FERRY_EAR.out
  if (s.frame === FERRY_MOOD_FRAME.strain) {
    // Steam out of both ears. The one over the boiler stays short of the lamp.
    for (let i = 0; i < WHISTLE_F / WHISTLE_EVERY_F; i++) {
      const t = (((clock ?? 9) + i * WHISTLE_EVERY_F) % WHISTLE_F) / WHISTLE_F
      puff(ctx, look, x - FERRY_EAR.out - 2 - 5 * t, y + FERRY_EAR.y - 2 - 26 * t, t, 0, 2)
      puff(ctx, look, right + 3 + 24 * t, y + FERRY_EAR.y - 10 * t, t, 0, 3)
    }
    return
  }
  if (s.frame !== FERRY_MOOD_FRAME.calm) return
  for (let i = 0; i < PLUME_F / PLUME_EVERY_F; i++) {
    const t = (((clock ?? 30) + i * PLUME_EVERY_F) % PLUME_F) / PLUME_F
    puff(ctx, look, right + 2 + 9 * t + 2 * Math.sin(t * 7), y + FERRY_EAR.y - 3 - 46 * t, t, 0, 2)
  }
}

function drawFace(ctx: CanvasRenderingContext2D, s: FixtureSprite, x: number, y: number, look: FerryLook): void {
  const { clock } = look
  const mood = s.frame ?? 0
  drawEars(ctx, s, x, y, look)
  ctx.drawImage(look.frame('ferry-face', mood, 1), x - FERRY_FACE_PAD, y)
  if (mood === FERRY_MOOD_FRAME.beaten) return
  const eyeY = y + FERRY_EYES.y
  const dx = look.pipX - (x + s.w / 2)
  const dy = look.pipY - eyeY
  const far = Math.max(1, Math.hypot(dx, dy))
  const scared = mood === FERRY_MOOD_FRAME.hit
  // Under the calm lid and the pressed brow there is only the lower half of the eye to look out of.
  const px = Math.round((LOOK_X * dx) / far)
  const py = scared ? Math.round((4 * dy) / far) : 2 + Math.round(Math.max(-1, Math.min(2, (3 * dy) / far)))
  const img = look.frame('ferry-pupil', scared ? 1 : 0, 1)
  for (const cx of EYES) ctx.drawImage(img, x + cx - 2 + px, eyeY - 3 + py)
  if (mood === FERRY_MOOD_FRAME.calm && clock !== null && clock % BLINK_EVERY_F < BLINK_F) ctx.drawImage(look.frame('ferry-lids', 0, 1), x, y + 23)
}
const EYES = [FERRY_EYES.left, FERRY_EYES.right] as const

/** The burst: a fan of steam from the boiler's top, and rivets and shreds of copper flying out of it. */
function drawBurst(ctx: CanvasRenderingContext2D, x: number, y: number, f: number, look: FerryLook): void {
  const { palette: p } = look
  for (let i = 0; i < CLOUD_PUFFS; i++) {
    const a = Math.PI * (1.04 - (1.08 * i) / (CLOUD_PUFFS - 1))
    const t = (f - (i % 3) * 3) / CLOUD_F
    const reach = (26 + ((i * 7) % 5) * 7) * (1 - (1 - Math.min(1, t)) ** 3)
    puff(ctx, look, x + Math.cos(a) * reach * 1.25, y - Math.sin(a) * reach - 6 * t, t, 1, 4)
  }
  if (f < 5 || f >= 34) return
  for (let i = 0; i < BITS; i++) {
    const vx = (i - (BITS - 1) / 2) * 0.95
    const vy = -3.6 - ((i * 5) % 4) * 0.5
    const bx = Math.round(x + vx * f)
    const by = Math.round(y + vy * f + 0.11 * f * f)
    const w = i % 2 === 0 ? 6 : 4
    ctx.fillStyle = p.outline
    ctx.fillRect(bx, by, w, (f + i * 3) % 8 < 4 ? 5 : 4)
    ctx.fillStyle = i % 3 === 0 ? p.brassLight : p.copper
    ctx.fillRect(bx + 1, by + 1, w - 2, 2)
  }
}

/**
 * Off she goes: great puffs out of both ears, and the wash of her screw boils up at the stern, where he looks.
 * She runs from under all of it. It stays low and behind her, so that the deck he jumps for is clear.
 */
function drawCastOff(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, f: number, look: FerryLook): void {
  const stern = x - FERRY_HOUSE_AT
  for (let i = 0; i < CAST_PUFFS; i++) {
    const age = f - i * 4
    const t = age / CAST_F
    if (t < 0 || t >= 1) continue
    const side = i % 2 === 0 ? -1 : 1
    const from = side < 0 ? x - FERRY_EAR.out - 2 : x + w + FERRY_EAR.out + 2
    puff(ctx, look, from - 1.3 * age + side * 7 * t, y + FERRY_EAR.y - 6 - 52 * Math.sqrt(t) - (i % 3) * 5, t, 2, 4)
    for (let j = 0; j < 3; j++) puff(ctx, look, stern - 4 - 1.4 * age - j * 9, FERRY_DECK_Y + 20 - (14 + j * 9) * Math.sqrt(t) + ((i + j) % 2) * 5, t, 2, 4)
  }
  if (look.clock === null) return
  for (let i = 0; i < 9; i++) {
    const t = ((look.clock + i * 7) % 28) / 28
    const size = t < 0.6 ? 4 : 3
    fill(ctx, Math.round(stern + 5 - (30 + (i % 3) * 9) * t), FERRY_DECK_Y + FERRY_WATERLINE + 1 - Math.round((22 + (i % 4) * 9) * t * (1 - t)), size, size - 1, HARBOUR_PAINT.foam)
  }
}

/** The cough: three dark clouds, each with a jolt, before the engine catches again. */
function drawCough(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, f: number, look: FerryLook): void {
  for (let i = 0; i < COUGHS; i++) {
    const age = f - i * COUGH_EVERY_F
    for (let j = 0; j < 3; j++) {
      const t = (age - j * 2) / 30
      puff(ctx, look, x + w + FERRY_EAR.out + 3 + 13 * t + j * 5, y + FERRY_EAR.y - 22 * t - j * 6, t, 1, 3, 'ferry-soot')
      puff(ctx, look, x - FERRY_EAR.out - 1 + 9 * t, y + FERRY_EAR.y - 6 - 40 * t - j * 6, t, 0, 2, 'ferry-soot')
    }
  }
}

function fill(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, ink: string): void {
  ctx.fillStyle = ink
  ctx.fillRect(x, y, w, h)
}

/** A plain box with a dark edge. */
function box(ctx: CanvasRenderingContext2D, p: Palette, x: number, y: number, w: number, h: number, ink: string): void {
  fill(ctx, x, y, w, h, p.outline)
  if (w >= 3 && h >= 3) fill(ctx, x + 1, y + 1, w - 2, h - 2, ink)
}

/** A piece of the mooring line: hemp, twisted, with a dark edge under it. `at` counts along it. */
function rope(ctx: CanvasRenderingContext2D, p: Palette, x: number, y: number, w: number, h: number, at: number): void {
  fill(ctx, x, y, w, h, at % 4 === 0 ? p.timberDark : p.timberLight)
  fill(ctx, x, y + h, w, 1, p.outline)
}

/** Two turns round the bollard at (ax, ay), along the boards and down over the pier's edge to `to`. Returns that edge. */
function drawMadeFast(ctx: CanvasRenderingContext2D, p: Palette, ax: number, ay: number, to: number): number {
  const edge = Math.ceil(ax / TILE) * TILE + TILE
  for (let i = 0; i < 9; i++) {
    rope(ctx, p, ax + 3 + i, ay, 1, 2, i)
    rope(ctx, p, ax + 3 + i, ay + 3, 1, 2, i + 2)
  }
  for (let px = ax + 11; px < edge + 2; px++) rope(ctx, p, px, ay + 5, 1, 2, px)
  for (let y = ay + 7; y < to; y++) fill(ctx, edge, y, 2, 1, y % 4 === 0 ? p.timberDark : p.timberLight)
  return edge
}

/** Where the streaks stand over a falling crate. */
const STREAKS = [6, 22, 38] as const

/** Paint one `ferry-*` sprite of the boss's list with its left edge at `x`. */
export function drawFerry(ctx: CanvasRenderingContext2D, s: FixtureSprite, x: number, look: FerryLook): void {
  const { clock, palette: p } = look
  const y = Math.round(s.y)
  const frame = s.frame ?? 0
  switch (s.name) {
    case 'ferry-house':
      drawFace(ctx, s, x, y, look)
      return
    case 'ferry-cap': {
      // It rises and falls with his breath, and rattles on its steam before he throws.
      const calm = frame === FERRY_MOOD_FRAME.calm && clock !== null && clock % 96 < 40 ? 1 : 0
      const strain = frame === FERRY_MOOD_FRAME.strain && clock !== null ? Math.floor(clock / 3) % 2 : 0
      ctx.drawImage(look.frame('ferry-cap', 0, 1), x, y + calm - strain * 2)
      return
    }
    case 'ferry-hull':
      drawFerryHull(ctx, x, y, look)
      return
    case 'ferry-far':
      // Only she and what goes with her is on the canvas yet: the air is laid over just that.
      ctx.globalCompositeOperation = 'source-atop'
      ctx.globalAlpha = (FAR_AIR * frame) / 100
      fill(ctx, x - 40, look.top, FERRY_HULL_W + 90, 260, HARBOUR_THEME.sky.mid ?? p.white)
      ctx.globalAlpha = 1
      ctx.globalCompositeOperation = 'source-over'
      return
    case 'ferry-cast':
      drawCastOff(ctx, x, y, s.w, frame, look)
      return
    case 'ferry-toot': {
      // The whistle's steam shoots up, and what it says stands beside it.
      for (let i = 0; i < 7; i++) {
        const t = (((clock === null ? 12 : frame) + i * 4) % 28) / 28
        puff(ctx, look, x + ((i % 3) - 1) * 9 * t + 5 * t, y + 2 - 34 * t, t, 1, 4)
      }
      const jolt = clock === null ? 0 : frame % 6 < 3 ? 0 : 1
      ctx.drawImage(look.frame('ferry-toot', 0, 1), x - 84 - jolt, y - 14 - jolt)
      return
    }
    case 'ferry-surrender':
      ctx.drawImage(look.frame('ferry-surrender', clock === null ? 0 : Math.floor(look.tick / 9) % 3, 1), x, y)
      return
    case 'ferry-cough':
      drawCough(ctx, x, y, s.w, frame, look)
      return
    case 'ferry-boiler': {
      const shake = frame === 2 && clock !== null ? (clock % 2) * 2 - 1 : 0
      ctx.drawImage(look.frame('ferry-boiler', frame, 1), x - FERRY_BOILER_PAD_X + shake, y - FERRY_BOILER_PAD_TOP)
      // A burst boiler smokes until it is mended.
      if (frame === 3) {
        for (let i = 0; i < 3; i++) {
          const t = (((clock ?? 12) + i * 14) % 42) / 42
          puff(ctx, look, x + 14 + i * 10 - 10 * t, y + 8 - 34 * t, t, 1, 3)
        }
      }
      return
    }
    case 'ferry-trail':
      puff(ctx, look, x + ((frame * 7) % 3) - 1, y + 2 + frame * 0.25, frame / TRAIL_F, 1, 3)
      return
    case 'ferry-burst':
      drawBurst(ctx, x, y, frame, look)
      return
    case 'ferry-crate': {
      const mid = x + s.w / 2
      if (frame === 1) {
        // On its rope: the hook, and the sling down to two corners.
        fill(ctx, mid - 1, look.top, 2, y - 20 - look.top, p.outline)
        for (let d = 0; d <= 18; d++) {
          fill(ctx, mid - 1 - d, y - 10 + Math.floor(d / 2), 2, 2, p.outline)
          fill(ctx, mid - 1 + d, y - 10 + Math.floor(d / 2), 2, 2, p.outline)
        }
        ctx.drawImage(look.frame('ferry-hook', 0, 1), mid - 4, y - 20)
      } else if (s.y + s.h < FERRY_DECK_Y) {
        // Streaks over it while it falls.
        for (const at of STREAKS) fill(ctx, x + at, y - 16 - (at % 5) * 2, 3, 13, p.white)
      }
      ctx.drawImage(look.frame('ferry-crate', 0, 1), x, y)
      return
    }
    case 'ferry-hook':
      fill(ctx, x + 3, look.top, 2, y - look.top, p.outline)
      ctx.drawImage(look.frame('ferry-hook', 0, 1), x, y)
      return
    case 'ferry-shadow':
      ctx.globalAlpha = clock !== null && Math.floor(clock / 6) % 2 === 0 ? 0.65 : 1
      ctx.drawImage(look.frame('ferry-shadow', frame, 1), x, y + 1)
      ctx.globalAlpha = 1
      return
    case 'ferry-lamp-on':
    case 'ferry-lamp-out':
    case 'ferry-wreck':
    case 'ferry-hatch':
    case 'ferry-whistle':
    case 'ferry-bank':
      ctx.drawImage(look.frame(s.name, frame, 1), x, y)
      return
    case 'ferry-line': {
      const ax = s.ax ?? x
      const edge = drawMadeFast(ctx, p, ax, s.ay ?? y, y)
      // Slack from there to the ring in her hull; what hangs in the water is seen through it.
      for (let px = edge; px <= x; px += 1) {
        const t = (px - edge) / (x - edge)
        const py = Math.round(y + LINE_SAG_PX * 4 * t * (1 - t))
        ctx.globalAlpha = py > y + LINE_DRY_PX ? 0.35 : 1
        rope(ctx, p, px, py, 1, 2, px)
      }
      ctx.globalAlpha = 1
      box(ctx, p, x - 3, y - 3, 7, 7, p.brass)
      fill(ctx, x - 1, y - 1, 2, 2, p.outline)
      return
    }
    case 'ferry-slack': {
      // Let go: it swings back to the pier and hangs down into the water.
      const edge = drawMadeFast(ctx, p, x, y, y + 21)
      const swing = Math.max(0, 1 - frame / 34)
      for (let d = 0; d <= 26; d++) {
        const px = edge + Math.round(swing * d * 2.2 + 1.5 * Math.sin(d / 6 + frame / 9) * (d / 26))
        ctx.globalAlpha = d > 16 ? 0.35 : 1
        rope(ctx, p, px, y + 21 + Math.round(d * (1 - 0.6 * swing)), 2, 2, d)
      }
      ctx.globalAlpha = 1
      return
    }
    case 'ferry-barrel':
      // Coming up or going down, only what is over the deck is seen.
      ctx.drawImage(look.frame('ferry-barrel', frame, 1), 0, 0, FERRY_BARREL_SIZE, s.h, x, y, FERRY_BARREL_SIZE, s.h)
      return
    default:
      throw new Error(`no ferry picture ${s.name}`)
  }
}
