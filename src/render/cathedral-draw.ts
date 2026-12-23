// 3-4's own things (`PrismKit.cathedral`): lifts that are open all round, the window the two bats hang in, the
// mark over a ghost the moving wall has gone over, the church that comes nearer from part to part, and the sun behind the last
// door. `RoomArt` in `closing-draw.ts` calls them; no other room has them.
//
// Nothing here is read back by a rule. Everything that moves goes by the run's frames, so a pause holds it. The big
// pictures are painted with the level.
import type { Enemy } from '../game/enemies.ts'
import { PISTON_HALF_F, pistonCycleT, pistonExtension, type Prop } from '../game/props.ts'
import { SWITCH_TIMED_DOOR_OPEN_F, type TimedDoor } from '../game/timed-door.ts'
import type { CathedralArt } from '../levels/art-kit.ts'
import { BATS_LATE_F, BATS_WARN_F, hangsIn, LIFT_WARN_FROM_F, liftSays, pastDoor, wallPassed, windowClear, windowFreeF } from '../levels/cathedral-cues.ts'
import { TILE } from '../physics/constants.ts'
import { isSolid, tileAt, type TileMap } from '../physics/tilemap.ts'
import {
  archHeight,
  churchPixel,
  GREAT_SPRING,
  greatWindowPixel,
  naveStone,
  PORTAL_HALF,
  PORTAL_SPRING,
  portalPixel,
  type GlassPixel,
} from './art/cathedral.ts'
import { PRISM_PAINT, PRISM_TERRAIN, type Palette } from './art/palette.ts'
import type { Changes } from './reflections-draw.ts'
import type { FrameLookup, WorldState } from './world.ts'

type Ctx = CanvasRenderingContext2D
interface Rect {
  readonly x: number
  readonly y: number
  readonly w: number
  readonly h: number
}
const seen = (v: Rect, x: number, y: number, w: number, h: number): boolean => x < v.x + v.w && x + w > v.x && y < v.y + v.h && y + h > v.y

function canvasOf(w: number, h: number): { readonly canvas: HTMLCanvasElement; readonly ctx: Ctx } {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('no 2d context')
  return { canvas, ctx }
}

/** A picture from a colour for each pixel: `#rrggbb` and how much of it, or null. */
function paint(w: number, h: number, at: (x: number, y: number) => readonly [string, number] | null): HTMLCanvasElement {
  const { canvas, ctx } = canvasOf(w, h)
  const image = ctx.createImageData(w, h)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dot = at(x, y)
      if (dot === null) continue
      const n = parseInt(dot[0].slice(1), 16)
      const i = (y * w + x) * 4
      image.data[i] = n >> 16
      image.data[i + 1] = (n >> 8) & 255
      image.data[i + 2] = n & 255
      image.data[i + 3] = Math.round(255 * Math.max(0, Math.min(1, dot[1])))
    }
  }
  ctx.putImageData(image, 0, 0)
  return canvas
}

interface Picture {
  readonly x: number
  readonly y: number
  readonly art: HTMLCanvasElement
}
const place = (ctx: Ctx, view: Rect, p: Picture): void => {
  if (seen(view, p.x, p.y, p.art.width, p.art.height)) ctx.drawImage(p.art, p.x, p.y)
}

// ---------------------------------------------------------------------------------------------------
// The lifts
// ---------------------------------------------------------------------------------------------------

/** The deck is a sawn slab of crystal, like every other thing down here that is stood on from above. */
const DECK_H = 6
const DECK_OVER = 2
/** The crossings of the shears between deck and foot. */
const SHEARS = 3

/** The press under the deck: its height, and how far down it hangs while it is folded away. */
const PRESS_H = 6
const PRESS_FOLDED = DECK_H + PRESS_H
/** The width of a stripe of the press and of the foot, and of a tooth. */
const STRIPE_W = 4

/**
 * A lift: a slab on open shears over a foot of iron. He stands on top of it, on the bright lip. Under the slab hangs a
 * press with teeth, striped like the foot it comes down on. While the lift goes up the press is folded away, and nothing
 * holds or hurts there. Before it turns the press comes out and foot and lamps blink amber; on the way down, when its
 * lower edge kills, all of that is red and so is the space under it, and a thin pane shows that its sides hold too.
 */
export function drawOpenLift(ctx: Ctx, prop: Prop, map: TileMap, frames: number, still: boolean, palette: Palette): void {
  const reach = pistonExtension(prop, frames)
  const t = pistonCycleT(prop, frames)
  const foot = prop.y + prop.h
  const deck = Math.round(prop.y - reach)
  const { x, w } = prop
  const under = deck + DECK_H
  const base = foot - 4
  const says = liftSays(t)
  const lit = says === 'falls' || (says === 'warn' && (still || (t - LIFT_WARN_FROM_F) % 10 < 6))
  const alarm = says === 'falls' ? palette.refuse : lit ? palette.amber : PRISM_PAINT.amberDeep
  // How far the press is out: down to where the edge that crushes is by the time the lift turns.
  const out = says === 'falls' ? prop.h : says === 'calm' ? PRESS_FOLDED : Math.round(PRESS_FOLDED + ((prop.h - PRESS_FOLDED) * (t - LIFT_WARN_FROM_F)) / (PISTON_HALF_F - LIFT_WARN_FROM_F))
  const edge = Math.min(deck + out, foot)
  // The pane, while the frame holds from the side, and the space under it, for as long as it is deadly.
  if (says === 'falls') {
    ctx.fillStyle = palette.refuse
    ctx.globalAlpha = 0.3
    ctx.fillRect(x + 1, edge, w - 2, Math.max(0, base - edge))
    ctx.fillStyle = PRISM_TERRAIN.slabLit
    ctx.globalAlpha = 0.2
    ctx.fillRect(x + 1, under, w - 2, Math.min(prop.h, foot - deck) - DECK_H)
    ctx.globalAlpha = 1
  }
  // The shears: thin rods that cross, light in front of dark, with a pin at every crossing.
  const high = (base - under) / SHEARS
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < SHEARS; i++) {
      const y0 = under + i * high
      for (let k = 0; k <= 12; k++) {
        const u = k / 12
        const px = Math.round(x + 4 + u * (w - 10))
        const py = Math.round(y0 + (pass === 0 ? 1 - u : u) * high)
        ctx.fillStyle = palette.outline
        ctx.fillRect(px - 1, py - 1, 4, 3)
      }
      for (let k = 0; k <= 12; k++) {
        const u = k / 12
        ctx.fillStyle = pass === 0 ? palette.steel : palette.steelPale
        ctx.fillRect(Math.round(x + 4 + u * (w - 10)), Math.round(y0 + (pass === 0 ? 1 - u : u) * high), 2, 1)
      }
    }
  }
  ctx.fillStyle = palette.brassLight
  for (let i = 0; i < SHEARS; i++) ctx.fillRect(x + w / 2 - 1, Math.round(under + (i + 0.5) * high) - 1, 2, 2)
  // The press on its two rods, with its teeth on the very edge that crushes.
  for (const rx of [x + 1, x + w - 3]) {
    ctx.fillStyle = palette.outline
    ctx.fillRect(rx - 1, under, 4, Math.max(0, edge - PRESS_H - under))
    ctx.fillStyle = palette.steelPale
    ctx.fillRect(rx, under, 1, Math.max(0, edge - PRESS_H - under))
  }
  for (let i = 0; i < w; i += STRIPE_W) {
    const hot = (i / STRIPE_W) % 2 === 0
    ctx.fillStyle = hot ? alarm : palette.outline
    ctx.fillRect(x + i, edge - PRESS_H, STRIPE_W, PRESS_H - 3)
    ctx.fillStyle = palette.outline
    ctx.fillRect(x + i, edge - 3, STRIPE_W, 2)
    ctx.fillStyle = says === 'calm' ? palette.steelMid : alarm
    ctx.fillRect(x + i, edge - 3, STRIPE_W - 1, 1)
    ctx.fillRect(x + i + 1, edge - 2, 1, 2)
  }
  // The deck.
  const dx = x - DECK_OVER
  const dw = w + 2 * DECK_OVER
  ctx.fillStyle = palette.outline
  ctx.fillRect(dx, deck, dw, DECK_H + 1)
  ctx.fillStyle = PRISM_TERRAIN.slab
  ctx.fillRect(dx + 1, deck + 1, dw - 2, DECK_H - 1)
  ctx.fillStyle = PRISM_TERRAIN.slabLit
  ctx.fillRect(dx + 1, deck + 1, dw - 2, 2)
  ctx.fillStyle = PRISM_TERRAIN.lip
  ctx.fillRect(dx, deck, dw, 1)
  ctx.fillRect(dx + 2, deck + 1, dw - 4, 1)
  ctx.fillStyle = PRISM_TERRAIN.crustDark
  for (let i = 6; i < dw - 2; i += 6) ctx.fillRect(dx + i, deck + 3, 1, DECK_H - 3)
  // The foot, and where it hangs beside a wall the two arms that hold it there.
  const col = Math.floor((x + w + 1) / TILE)
  if (!isSolid(tileAt(map, Math.floor(x / TILE), Math.floor((foot + 1) / TILE)))) {
    ctx.fillStyle = palette.outline
    for (let i = 0; i < 12; i++) ctx.fillRect(x + w - 4 - i * 2, foot + 10 - i, 5, 4)
    ctx.fillStyle = palette.steelMid
    for (let i = 0; i < 12; i++) ctx.fillRect(x + w - 3 - i * 2, foot + 11 - i, 3, 2)
    if (isSolid(tileAt(map, col, Math.floor(foot / TILE)))) {
      ctx.fillStyle = palette.outline
      ctx.fillRect(x + w - 3, foot - 6, 7, 24)
      ctx.fillStyle = palette.steelMid
      ctx.fillRect(x + w - 2, foot - 5, 4, 22)
      ctx.fillStyle = palette.steelPale
      ctx.fillRect(x + w - 1, foot - 3, 1, 1)
      ctx.fillRect(x + w - 1, foot + 13, 1, 1)
    }
  }
  // The foot he is crushed on: the stripes of the press again.
  ctx.fillStyle = palette.outline
  ctx.fillRect(x - 1, base - 1, w + 2, 6)
  for (let i = 0; i < w; i += STRIPE_W) {
    ctx.fillStyle = (i / STRIPE_W) % 2 === 0 ? alarm : palette.outline
    ctx.fillRect(x + i, base, STRIPE_W, 3)
  }
  ctx.fillStyle = palette.steelPale
  ctx.fillRect(x, base + 3, w, 1)
  const lamp = says === 'calm' || !lit ? palette.steelDeep : alarm
  for (const lx of [x + 2, x + w - 6]) {
    ctx.fillStyle = palette.outline
    ctx.fillRect(lx - 1, base - 4, 6, 5)
    ctx.fillStyle = lamp
    ctx.fillRect(lx, base - 3, 4, 3)
  }
}

// ---------------------------------------------------------------------------------------------------
// The bats
// ---------------------------------------------------------------------------------------------------

/** How long the blow of a bat on the floor is seen. */
export const STRIKE_F = 18
/** How far the frame of the bats' window stands out round their two cells. */
const FRAME_OUT = 4
const FRAME_RISE = 13
/** The outline of that frame from its left foot over the point to its right foot, as steps of light. */
const FRAME_STEPS = 27
const WINDOW_FULL_F = 100

/**
 * What the bats' window says: `held` they hang there or are still in the way, `free` they are away, `warn` they are on
 * their way home and he still gets through, `late` too late.
 */
export type WindowSays = 'held' | 'free' | 'warn' | 'late'
export function windowSays(free: number, clear: boolean): WindowSays {
  return free <= 0 || !clear ? 'held' : free > BATS_WARN_F ? 'free' : free > BATS_LATE_F ? 'warn' : 'late'
}

/** The i-th light of the frame, from the left foot up over the point and down to the right foot. */
function frameLight(i: number, x: number, y: number, w: number, h: number): readonly [number, number] {
  const side = i < FRAME_STEPS / 2 ? -1 : 1
  const k = Math.min(i, FRAME_STEPS - 1 - i)
  const half = w / 2 + FRAME_OUT
  const upright = 9
  if (k < upright) return [x + w / 2 + side * half, y + h - 2 - k * 4]
  const u = (k - upright) / ((FRAME_STEPS - 1) / 2 - upright)
  return [x + w / 2 + side * half * (1 - u ** 1.5), y + h - upright * 4 - u * (FRAME_RISE - 1)]
}

export function drawBatWindow(ctx: Ctx, view: Rect, spec: CathedralArt['batWindow'], enemies: readonly Enemy[], frames: number, frame: FrameLookup, still: boolean, palette: Palette): void {
  const x = spec.col * TILE
  const y = spec.fromRow * TILE
  const h = (spec.toRow - spec.fromRow + 1) * TILE
  const free = windowFreeF(spec, enemies)
  const says = windowSays(free, windowClear(spec, enemies))
  if (says === 'warn' || says === 'late') {
    // The way they come home by, for as long as they still have it before them.
    ctx.fillStyle = PRISM_PAINT.roseLit
    for (let n = 0; n < enemies.length; n++) {
      const e = enemies[n]
      if (!hangsIn(spec, e) || (e.batState !== 'recover' && e.batState !== 'return')) continue
      const far = Math.hypot(e.baseX - e.x, e.baseY - e.y)
      ctx.globalAlpha = 0.85
      for (let d = 14 + (still ? 0 : (frames >> 1) % 8); d < far - 8; d += 8) {
        ctx.fillRect(Math.round(e.x + e.w / 2 + ((e.baseX - e.x) * d) / far) - 1, Math.round(e.y + e.h / 2 + ((e.baseY - e.y) * d) / far) - 1, 2, 2)
      }
    }
    ctx.globalAlpha = 1
  }
  if (!seen(view, x - 20, y - 24, TILE + 40, h + 40)) return
  // An hourglass of light: it is full when they leave, and runs out from both feet to the point as they come home.
  const left = free === Infinity ? 1 : Math.max(0, Math.min(1, (free - BATS_LATE_F) / (WINDOW_FULL_F - BATS_LATE_F)))
  const off = !still && says === 'late' && frames % 8 < 3
  const lit = says === 'free' ? palette.echoRim : says === 'warn' ? palette.amber : says === 'late' ? PRISM_PAINT.rose : PRISM_PAINT.violet
  // Its own ground, whatever of the cavern stands behind: a bright fall would swallow the lights and the shadows. Dark
  // while a jump gets through, rose when it is too late, and the cave's own violet, still and dim, where they sleep.
  ctx.fillStyle = says === 'late' ? PRISM_PAINT.roseDeep : says === 'held' ? PRISM_PAINT.violetDeep : PRISM_TERRAIN.crack
  ctx.globalAlpha = says === 'held' ? 0.55 : 0.75
  ctx.fillRect(x - 3, y, TILE + 6, h)
  ctx.globalAlpha = 1
  if (says === 'free' || says === 'warn') {
    // Marks that run through it, the way he is to go, for as long as he gets through.
    ctx.fillStyle = says === 'free' ? palette.glowCyan : palette.amber
    const run = still ? 0 : (frames >> 2) % 7
    for (let row = 0; row < 2; row++) {
      const my = y + 8 + row * TILE
      for (let mx = -7 + run; mx < TILE; mx += 7) for (let i = 0; i < 4; i++) for (const up of [-1, 1]) if (mx + i >= 0 && mx + i < TILE - 1) ctx.fillRect(x + mx + i, my + up * (3 - i) - (up < 0 ? 1 : 0), 2, 2)
    }
  }
  if (says === 'held') {
    // A roost: a perch over each of them, and a bar across its foot.
    for (let row = 0; row <= 2; row++) {
      const by = y + row * TILE - (row === 2 ? 2 : 0)
      ctx.fillStyle = palette.outline
      ctx.fillRect(x - 4, by - 1, TILE + 8, 4)
      ctx.fillStyle = PRISM_PAINT.chainShade
      ctx.fillRect(x - 3, by, TILE + 6, 2)
      ctx.fillStyle = PRISM_PAINT.chain
      ctx.fillRect(x - 3, by, TILE + 6, 1)
    }
  }
  for (let i = 0; i < FRAME_STEPS; i++) {
    const [fx, fy] = frameLight(i, x, y, TILE, h)
    const k = Math.min(i, FRAME_STEPS - 1 - i) / ((FRAME_STEPS - 1) / 2)
    // At rest every third light glimmers and the others are out.
    const on = says === 'held' ? i % 3 === 1 : says === 'late' ? !off : k >= 1 - left
    ctx.fillStyle = palette.outline
    ctx.fillRect(Math.round(fx) - 2, Math.round(fy) - 2, 4, 4)
    ctx.fillStyle = on ? lit : palette.steelDeep
    ctx.fillRect(Math.round(fx) - 1, Math.round(fy) - 1, 2, 2)
  }
  if (says === 'held' || says === 'free') return
  // Their shadows are home before they are: the shape fills from the feet up, and opens its eyes when it is too late.
  const near = 1 - Math.max(0, free) / BATS_WARN_F
  for (let n = 0; n < enemies.length; n++) {
    const e = enemies[n]
    if (!hangsIn(spec, e)) continue
    const img = frame('glow-bat-hover', 0, 1)
    const bx = Math.round(e.baseX + e.w / 2 - img.width / 2)
    const by = Math.round(e.baseY + e.h / 2 - img.height / 2)
    const tall = Math.max(2, Math.round(img.height * near))
    ctx.globalAlpha = 0.3
    ctx.drawImage(img, bx, by)
    ctx.globalAlpha = off ? 0.6 : 0.95
    ctx.drawImage(img, 0, img.height - tall, img.width, tall, bx, by + img.height - tall, img.width, tall)
    ctx.globalAlpha = 1
    if (says !== 'late') continue
    ctx.fillStyle = off ? palette.white : palette.refuse
    ctx.fillRect(Math.round(e.baseX + e.w / 2) - 4, Math.round(e.baseY + e.h / 2) - 2, 3, 3)
    ctx.fillRect(Math.round(e.baseX + e.w / 2) + 1, Math.round(e.baseY + e.h / 2) - 2, 3, 3)
  }
}

/** A diving bat's trail behind it, and its blow on the floor. */
export function drawBatFlight(ctx: Ctx, view: Rect, e: Enemy, frame: FrameLookup, still: boolean, palette: Palette): void {
  if (e.kind !== 'glow-bat' || still || !seen(view, e.x - 90, e.y - 90, 196, 196)) return
  if (e.batState === 'dive') {
    const img = frame('glow-bat-dive', 0, e.batTargetX >= e.x + e.w / 2 ? -1 : 1)
    for (let i = 4; i > 0; i--) {
      if (e.batTimer < i * 3) continue
      ctx.globalAlpha = 0.42 - i * 0.08
      ctx.drawImage(img, Math.round(e.x + e.w / 2 - img.width / 2 - e.vx * i * 3), Math.round(e.y + e.h / 2 - img.height / 2 - e.vy * i * 3))
    }
    ctx.globalAlpha = 1
    return
  }
  if (e.batState !== 'recover' || e.batTimer >= STRIKE_F) return
  const t = e.batTimer / STRIKE_F
  const cx = Math.round(e.x + e.w / 2)
  const floor = Math.round(e.y + e.h)
  // A ring that runs out over the floor and down into the rock: it is seen from under the floor as well.
  const r = 8 + 52 * Math.sqrt(t)
  ctx.globalAlpha = 0.9 * (1 - t)
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2
    ctx.fillStyle = i % 2 === 0 ? palette.white : PRISM_PAINT.roseLit
    ctx.fillRect(Math.round(cx + Math.cos(a) * r) - 1, Math.round(floor - 4 + Math.sin(a) * r) - 1, 3, 3)
  }
  ctx.fillStyle = PRISM_PAINT.stem
  for (let side = -1; side <= 1; side += 2) for (let i = 0; i < 3; i++) ctx.fillRect(Math.round(cx + side * (8 + i * 4 + t * (14 + i * 6))) - 1, Math.round(floor - 3 - i * 3 * Math.sin(t * Math.PI)), 3, 3)
  ctx.globalAlpha = 1
}

// ---------------------------------------------------------------------------------------------------
// The room
// ---------------------------------------------------------------------------------------------------

/** How long the sun takes to come up when Pip is through the door, and the flash it begins with. */
export const SUNRISE_F = 40
const SUN_FLASH_F = 12
/** How long the mark over a ghost lasts when the wall has gone over it. */
export const PASSED_F = 26
const BEAM_W = 5 * TILE
const HOLE_SPREAD = 28

export class CathedralPainter {
  private readonly spec: CathedralArt
  private readonly palette: Palette
  private readonly changes: Changes
  private churches: readonly { readonly glow: Picture; readonly far: Picture }[] = []
  private nave: { readonly dark: Picture; readonly sun: Picture; readonly rays: Picture } | null = null
  private beam: Picture | null = null
  private fall: Picture | null = null
  private portal: { readonly dark: HTMLCanvasElement; readonly lit: HTMLCanvasElement } | null = null

  constructor(spec: CathedralArt, palette: Palette, changes: Changes) {
    this.spec = spec
    this.palette = palette
    this.changes = changes
  }

  /** The big pictures, painted with the level. */
  bake(): void {
    const P = PRISM_PAINT
    const { sunDoor } = this.spec
    this.churches = this.spec.church.map(({ col, footRow, height: H, light }) => {
      const cx = Math.round(col * TILE)
      const foot = Math.round(footRow * TILE)
      const half = Math.ceil(H * 0.36)
      // It stands in the mist: its foot fades out.
      const far = paint(2 * half, H, (x, y) => {
        const up = H - 1 - y
        const dot = churchPixel(x - half, up, H)
        return dot === null ? null : [mix(P[dot.asleep], P[dot.awake], light), Math.min(1, up / (H * 0.16))]
      })
      const r = Math.round(H * 0.6)
      const glow = paint(2 * r, 2 * r, (x, y) => [P.amber, 0.5 * light * Math.max(0, 1 - Math.hypot(x - r, y - r) / r) ** 1.6])
      return { far: { x: cx - half, y: foot - H, art: far }, glow: { x: cx - r, y: Math.round(foot - H * 0.47) - r, art: glow } }
    })

    const { nave, hole, col } = sunDoor
    const nx = nave.fromCol * TILE
    const ny = nave.fromRow * TILE
    const nw = (nave.toCol - nave.fromCol + 1) * TILE
    const nh = (nave.toRow - nave.fromRow + 1) * TILE
    const wx = Math.round(sunDoor.windowCol * TILE) - nx
    const sill = nh - 18
    const roseY = sill - GREAT_SPRING - 15
    const naveDot = (x: number, y: number, awake: boolean): readonly [string, number] => {
      const glass: GlassPixel | null = greatWindowPixel(x - wx, sill - y)
      if (glass !== null) return [P[awake ? glass.awake : glass.asleep], 1]
      const stone = P[naveStone(x, y, nw)]
      if (!awake) return [stone, 1]
      // Sunlight on the stone, strongest round the window.
      return [mix(stone, P.amber, 0.8 * Math.max(0.42, 1 - Math.hypot(x - wx, (y - roseY) * 0.7) / 150)), 1]
    }
    this.nave = {
      dark: { x: nx, y: ny, art: paint(nw, nh, (x, y) => naveDot(x, y, false)) },
      sun: { x: nx, y: ny, art: paint(nw, nh, (x, y) => naveDot(x, y, true)) },
      rays: {
        x: nx,
        y: ny,
        art: paint(nw, nh, (x, y) => {
          // Shafts that fall from the rose to the right and to the left, wider the further they get.
          const a = Math.atan2(x - wx, y - roseY)
          const r = Math.hypot(x - wx, y - roseY)
          const shaft = Math.max(0, Math.sin(a * 11 + 0.6)) ** 0.7
          return r < 20 ? null : [P.amberLit, 0.6 * shaft * Math.max(0, 1 - r / 190)]
        }),
      },
    }

    // What falls out of the open door into the hall: over the ghost and as far as the hole.
    const doorX = col * TILE
    const floor = (nave.toRow + 1) * TILE
    this.beam = {
      x: doorX - BEAM_W,
      y: floor - 64,
      art: paint(BEAM_W, 64, (x, y) => {
        const far = (BEAM_W - x) / BEAM_W
        const top = 26 - 24 * far
        if (y < top) return null
        return [y < top + 2 ? P.amberLit : P.amber, (y < top + 2 ? 0.8 : 0.6) * (1 - far) ** 0.6 + 0.1]
      }),
    }
    // And down the hole, to where Pip lands.
    const hw = (hole.toCol - hole.fromCol + 1) * TILE
    const hh = (hole.toRow - hole.fromRow + 1) * TILE
    this.fall = {
      x: hole.fromCol * TILE - HOLE_SPREAD,
      y: hole.fromRow * TILE,
      art: paint(hw + 2 * HOLE_SPREAD, hh, (x, y) => {
        const out = Math.max(0, y - (hh - 2 * TILE)) * (HOLE_SPREAD / (2 * TILE))
        return x < HOLE_SPREAD - out || x >= HOLE_SPREAD + hw + out ? null : [y > hh - 2 * TILE ? P.amber : P.amberLit, 0.8 - 0.35 * (y / hh)]
      }),
    }
    const ph = Math.ceil(archHeight(PORTAL_HALF, PORTAL_SPRING)) + 1
    const portal = (awake: boolean): HTMLCanvasElement =>
      paint(2 * PORTAL_HALF + 1, ph, (x, y) => {
        const dot = portalPixel(x - PORTAL_HALF, ph - 1 - y)
        return dot === null ? null : [P[awake ? dot.awake : dot.asleep], 1]
      })
    this.portal = { dark: portal(false), lit: portal(true) }
  }

  private door(state: WorldState): TimedDoor | undefined {
    const doors = state.timedDoors
    if (doors !== undefined) for (let i = 0; i < doors.length; i++) if (doors[i].x === this.spec.sunDoor.col * TILE) return doors[i]
    return undefined
  }

  /** Frames since Pip came through the door, or -1 while he is before it. */
  private through(state: WorldState): number {
    const door = this.door(state)
    if (door === undefined) return -1
    const past = pastDoor(this.spec.sunDoor, state.player.x) >= 0
    const since = this.changes.since(door, past, state.frames)
    return past ? since : -1
  }

  /** Behind the rock: the far church, the nave, and the light down the hole. */
  drawBehind(ctx: Ctx, view: Rect, state: WorldState, still: boolean): void {
    for (const c of this.churches) {
      place(ctx, view, c.glow)
      place(ctx, view, c.far)
    }
    const since = this.through(state)
    const door = this.door(state)
    const left = door === undefined ? 0 : Math.max(0, door.openUntil - state.frames)
    const open = left > 0
    if (open && this.fall !== null) {
      ctx.globalAlpha = Math.min(1, 0.35 + left / SWITCH_TIMED_DOOR_OPEN_F)
      place(ctx, view, this.fall)
      ctx.globalAlpha = 1
    }
    if (this.nave === null || !seen(view, this.nave.dark.x, this.nave.dark.y, this.nave.dark.art.width, this.nave.dark.art.height)) return
    place(ctx, view, this.nave.dark)
    // It comes up at once and then slowly fills the nave.
    const risen = since < 0 ? 0 : still ? 1 : 1 - (1 - Math.min(1, since / SUNRISE_F)) ** 3
    const sun = Math.max(risen, open ? 0.3 : 0)
    if (sun <= 0) return
    ctx.globalAlpha = sun
    place(ctx, view, this.nave.sun)
    ctx.globalAlpha = risen
    if (risen > 0) place(ctx, view, this.nave.rays)
    ctx.globalAlpha = 1
    if (risen <= 0 || still) return
    if (since < SUN_FLASH_F) {
      ctx.fillStyle = PRISM_PAINT.amberLit
      ctx.globalAlpha = 0.55 * (1 - since / SUN_FLASH_F)
      ctx.fillRect(this.nave.dark.x, this.nave.dark.y, this.nave.dark.art.width, this.nave.dark.art.height)
    }
    // Gold dust sinks through the light.
    ctx.fillStyle = PRISM_PAINT.heart
    const { x, y, art } = this.nave.dark
    for (let i = 0; i < 16; i++) {
      const t = ((state.frames + i * 53) % 260) / 260
      ctx.globalAlpha = risen * 0.8 * Math.sin(t * Math.PI)
      ctx.fillRect(Math.round(x + 24 + ((i * 41) % (art.width - 32)) + Math.sin(state.frames / 40 + i) * 4), Math.round(y + 20 + t * (art.height - 30)), i % 3 === 0 ? 2 : 1, i % 3 === 0 ? 2 : 1)
    }
    ctx.globalAlpha = 1
  }

  /** Round the shutters, under them: the portal, lit while the door is open and for as long as the sun is up behind it. */
  drawPortal(ctx: Ctx, view: Rect, door: TimedDoor, state: WorldState): void {
    if (this.portal === null || door.x !== this.spec.sunDoor.col * TILE || !seen(view, door.x - 40, door.y - 80, 96, 140)) return
    const lit = door.openUntil > state.frames || pastDoor(this.spec.sunDoor, state.player.x) >= 0
    const art = lit ? this.portal.lit : this.portal.dark
    ctx.drawImage(art, door.x + TILE / 2 - PORTAL_HALF, door.y + door.h - art.height)
  }

  /** The light that falls out of the open door. `out` is how far the leaves are out, 0 to 1. */
  drawBeam(ctx: Ctx, view: Rect, door: TimedDoor, frames: number, out: number, dimmed: boolean): void {
    if (this.beam === null || door.openUntil <= frames || out >= 1) return
    ctx.globalAlpha = (dimmed ? 0.45 : 1) * (1 - out)
    place(ctx, view, this.beam)
    ctx.globalAlpha = 1
  }

  /** Two marks round a ghost the wall has just gone over, to the left: from now on the way back to it leads past the wall. */
  drawPassed(ctx: Ctx, view: Rect, state: WorldState, still: boolean): void {
    const wall = state.walls?.[0]
    const echo = state.echoes[0]
    if (wall === undefined || echo === undefined) return
    const passed = wallPassed(wall, echo)
    const since = this.changes.since(echo, passed, state.frames)
    if (!passed || since >= PASSED_F || !seen(view, echo.x - 20, echo.y - 16, echo.w + 40, 24)) return
    const t = still ? 0 : since / PASSED_F
    ctx.globalAlpha = 1 - t
    ctx.fillStyle = this.palette.echoRim
    for (let side = -1; side <= 1; side += 2) {
      const mx = Math.round(echo.x + echo.w / 2 + side * (echo.w / 2 + 4 + 10 * t))
      ctx.fillRect(mx - 1, Math.round(echo.y) - 14, 2, 20)
      ctx.fillRect(mx - (side < 0 ? 0 : 4), Math.round(echo.y) - 14, 5, 2)
      ctx.fillRect(mx - (side < 0 ? 0 : 4), Math.round(echo.y) + 4, 5, 2)
    }
    ctx.globalAlpha = 1
  }

  drawBats(ctx: Ctx, view: Rect, state: WorldState, frame: FrameLookup, still: boolean): void {
    drawBatWindow(ctx, view, this.spec.batWindow, state.enemies, state.frames, frame, still, this.palette)
  }
}

/** `a` with `k` of `b` in it, both `#rrggbb`. */
function mix(a: string, b: string, k: number): string {
  const m = parseInt(a.slice(1), 16)
  const n = parseInt(b.slice(1), 16)
  const at = (shift: number): number => Math.round(((m >> shift) & 255) * (1 - k) + ((n >> shift) & 255) * k)
  return `#${((at(16) << 16) | (at(8) << 8) | at(0)).toString(16).padStart(6, '0')}`
}
