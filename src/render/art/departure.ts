// The ships that leave: the harbour's steam launch and the great steamer that is the last one of the day, the
// steam and the lamp that say one is about to cast off, and the clock of the board that shows how to catch her.
//
// The hull is what carries Pip, so it is drawn like a dock, in solid inks and a dark edge, on exactly the ship's
// box. Everything over the deck is scenery: pale inks, no dark edge, and no level line that could pass for a floor.

import type { ShipBuild } from '../../levels/art-kit.ts'
import type { DecorInk, HarbourPen } from './harbour.ts'
import { TILE } from '../../physics/constants.ts'
import type { Cargo } from '../../game/cargo.ts'

/** A spot on a ship: px from her left side, and px over her deck. */
interface Spot {
  readonly x: number
  readonly up: number
}

/** What moves on each ship, and how high her picture stands over the deck. */
export const SHIP_FIT: Readonly<Record<ShipBuild, { readonly over: number; readonly funnel: Spot; readonly whistle: Spot; readonly lamp: Spot }>> = {
  launch: { over: 48, funnel: { x: 46, up: 34 }, whistle: { x: 55, up: 30 }, lamp: { x: 7, up: 36 } },
  steamer: { over: 84, funnel: { x: 43, up: 72 }, whistle: { x: 57, up: 58 }, lamp: { x: 7, up: 44 } },
}

// ---------------------------------------------------------------------------------------------------
// The ships
// ---------------------------------------------------------------------------------------------------

/** A lantern on a staff at the stern, and under it the blue flag with the white square: she is about to sail. */
function drawStern(pen: HarbourPen, deck: number, lamp: Spot): void {
  const top = deck - lamp.up
  pen.rect(lamp.x - 1, top, 1, lamp.up, 'pileLit')
  pen.rect(lamp.x, top, 1, lamp.up, 'pileShade')
  pen.rect(lamp.x - 3, deck - 2, 6, 2, 'iron')
  pen.rect(lamp.x - 4, top - 5, 8, 9, 'gilt')
  pen.rect(lamp.x - 3, top - 4, 6, 7, 'canvasShade')
  pen.rect(lamp.x - 3, top - 7, 6, 2, 'giltLit')
  pen.rect(lamp.x - 1, top - 8, 2, 1, 'giltShade')
  pen.rect(lamp.x - 4, top + 3, 8, 1, 'giltShade')
  const fy = top + 7
  pen.rect(lamp.x + 1, fy, 15, 11, 'flagNavy')
  pen.rect(lamp.x + 6, fy + 3, 5, 5, 'flagWhite')
}

/** A funnel, `w` px wide: cream with a turquoise band, a brass rim, and a navy mouth. It leans back a little. */
function drawFunnel(pen: HarbourPen, cx: number, foot: number, top: number, w: number): void {
  for (let y = top; y < foot; y++) {
    const x = cx - Math.floor(w / 2) + Math.round((y - top) * 0.08)
    const v = y - top
    for (let u = 0; u < w; u++) {
      const round = u / (w - 1)
      let ink: DecorInk
      if (v < 5) ink = 'navy'
      else if (v < 7) ink = round < 0.4 ? 'giltLit' : 'gilt'
      else if (v >= 12 && v < 21) ink = round < 0.6 ? 'roofLit' : 'roof'
      else ink = round < 0.1 || round > 0.72 ? 'canvasShade' : round < 0.42 ? 'flagWhite' : 'canvas'
      pen.dot(x + u, y, ink)
    }
  }
}

/** The brass whistle beside the funnel. */
function drawWhistle(pen: HarbourPen, deck: number, foot: number, at: Spot): void {
  pen.rect(at.x - 1, deck - at.up + 4, 2, foot - (deck - at.up) - 4, 'giltShade')
  pen.rect(at.x - 2, deck - at.up, 4, 5, 'giltLit')
  pen.rect(at.x - 2, deck - at.up + 5, 4, 1, 'giltShade')
}

/** What a steam launch carries over her deck: a stubby funnel on its boiler, and the stern's lamp and flag. */
export function drawLaunchTop(pen: HarbourPen, deck: number): void {
  const { funnel, whistle, lamp } = SHIP_FIT.launch
  for (let v = 0; v < 13; v++) {
    const inset = v < 3 ? 3 - v : 0
    pen.rect(33 + inset, deck - 13 + v, 28 - inset * 2, 1, v < 3 ? 'ironLit' : v === 7 ? 'gilt' : 'iron')
  }
  drawFunnel(pen, funnel.x, deck - 12, deck - funnel.up, 11)
  drawWhistle(pen, deck, deck - 12, whistle)
  drawStern(pen, deck, lamp)
}

/** A row of lit panes in brass frames. */
function panes(pen: HarbourPen, x: number, y: number, n: number, step: number): void {
  for (let i = 0; i < n; i++) {
    pen.rect(x + i * step, y, 8, 8, 'giltShade')
    pen.rect(x + i * step + 1, y + 1, 6, 6, 'pane')
    pen.rect(x + i * step + 2, y + 2, 2, 3, 'flagWhite')
  }
}

/** A cambered roof, highest in its middle, so it never lies there like a plank. */
function camber(pen: HarbourPen, x: number, y: number, w: number, rise: number): void {
  for (let u = 0; u < w; u++) {
    const t = (u / (w - 1)) * 2 - 1
    const up = Math.round(rise * (1 - t * t))
    pen.rect(x + u, y - up, 1, up + 3, 'roof')
    pen.dot(x + u, y - up, 'roofLit')
  }
}

/** The great steamer over her deck: saloon, bridge, tall funnel, a mast forward and lines of lamps between them. */
export function drawSteamerTop(pen: HarbourPen, deck: number, w: number): void {
  const { funnel, whistle, lamp } = SHIP_FIT.steamer
  const mast = w - 40
  // Lines of little lamps from the stern over funnel and mast down to the bow.
  const line = (x0: number, y0: number, x1: number, y1: number, sag: number): void => {
    for (let x = x0; x <= x1; x++) {
      const u = (x - x0) / (x1 - x0)
      const y = Math.round(y0 + (y1 - y0) * u + 4 * sag * u * (1 - u))
      pen.dot(x, y, 'hempShade')
      if ((x - x0) % 11 === 6) {
        pen.rect(x - 1, y + 1, 3, 3, 'pane')
        pen.dot(x, y + 2, 'flagWhite')
      }
    }
  }
  line(funnel.x + 8, deck - funnel.up + 8, mast, deck - 74, 7)
  line(mast + 2, deck - 74, w - 6, deck - 9, 6)
  // The mast, with its gaff and pennant.
  pen.rect(mast, deck - 78, 1, 78, 'pileLit')
  pen.rect(mast + 1, deck - 78, 2, 78, 'pileShade')
  pen.rect(mast - 1, deck - 80, 5, 2, 'gilt')
  for (let v = 0; v < 7; v++) pen.rect(mast - 16 + 2 * Math.abs(v - 3), deck - 77 + v, 16 - 2 * Math.abs(v - 3), 1, v < 4 ? 'flagTeal' : 'flagGilt')
  drawFunnel(pen, funnel.x, deck - 18, deck - funnel.up, 17)
  drawWhistle(pen, deck, deck - 18, whistle)
  // The saloon, and the bridge on its forward end.
  const from = 27
  const to = 124
  pen.rect(from, deck - 20, to - from, 20, 'canvas')
  for (let x = from + 5; x < to; x += 7) pen.rect(x, deck - 20, 1, 20, 'canvasShade')
  pen.rect(from, deck - 4, to - from, 4, 'wood')
  pen.rect(from, deck - 4, to - from, 1, 'woodLit')
  panes(pen, from + 6, deck - 16, 7, 13)
  pen.rect(86, deck - 41, 32, 20, 'woodLit')
  pen.rect(86, deck - 41, 32, 1, 'wood')
  for (let x = 91; x < 118; x += 6) pen.rect(x, deck - 41, 1, 20, 'wood')
  panes(pen, 90, deck - 37, 3, 9)
  camber(pen, from - 3, deck - 22, to - from + 6, 3)
  camber(pen, 83, deck - 43, 38, 3)
  // A ventilator with its mouth turned forward, and a lifebelt.
  pen.rect(70, deck - 33, 4, 9, 'giltShade')
  pen.rect(70, deck - 33, 1, 9, 'gilt')
  pen.rect(69, deck - 37, 8, 5, 'gilt')
  pen.rect(75, deck - 36, 2, 3, 'navy')
  for (let v = -4; v <= 4; v++) {
    for (let u = -4; u <= 4; u++) {
      const r = Math.hypot(u, v)
      if (r < 4.6 && r > 1.9) pen.dot(111 + u, deck - 11 + v, Math.abs(u) < 2 || Math.abs(v) < 2 ? 'flagCoral' : 'flagWhite')
    }
  }
  drawStern(pen, deck, lamp)
}

// ---------------------------------------------------------------------------------------------------
// The sign that she is about to leave
// ---------------------------------------------------------------------------------------------------

/** So near her mark, in px, a ship gets ready: her lamp flashes, her whistle blows and the steam comes thick. */
export const READY_PX = 9 * TILE
/** Frames from one puff of steam to the next once she is ready; at rest she lets off every fourth alone. */
export const PUFF_F = 9
export const PUFF_LIFE_F = 108
/** Frames one blast of the whistle lasts, and from one to the next. */
export const BLAST_F = 46
export const BLAST_EVERY_F = 150
/** The lamp's flash: lit so long out of every so many frames. */
const FLASH_ON_F = 34
const FLASH_F = 56

/** True while a ship is out, or Pip's front is near enough to her mark that his next leap will send her off. */
export function shipReady(ship: Cargo, playerFront: number): boolean {
  if (ship.spec.look !== 'ship') return false
  return ship.sailed > 0 || playerFront >= ship.spec.voyage.markCol * TILE - READY_PX
}

/** Whether the stern lamp is lit, `age` frames after she got ready; dark before. */
export function lampLit(age: number): boolean {
  return age >= 0 && age % FLASH_F < FLASH_ON_F
}

/** Whether the puff let off on frame `at` is there: every one since she got ready on `readyAt`, before that every fourth. */
export function puffThere(at: number, readyAt: number): boolean {
  return at % (PUFF_F * 4) === 0 || (readyAt >= 0 && at >= readyAt)
}

/** How long the whistle has been blowing, or -1 while it is silent: as she gets ready, again and again, and as she casts off. */
export function blastAge(age: number, sailedF: number): number {
  if (age < 0) return -1
  if (sailedF > 0) return sailedF < BLAST_F ? sailedF : -1
  const t = age % BLAST_EVERY_F
  return t < BLAST_F ? t : -1
}

/** The steps a puff grows through, and the px its largest is wide. */
export const PUFF_STEPS = 7
export const PUFF_SIZE = 25

/** One step of a puff of steam: three round lobes, lit from above and grey below, so no cloud of the sky hides it. */
export function puffMask(step: number): readonly string[] {
  const r = 4 + step * 1.05
  const mid = (PUFF_SIZE - 1) / 2
  return Array.from({ length: PUFF_SIZE }, (_, y) =>
    Array.from({ length: PUFF_SIZE }, (_, x) => {
      const [u, v] = [x - mid, y - mid]
      const inside = Math.min(Math.hypot(u + r * 0.45, v - r * 0.15) - r * 0.72, Math.hypot(u - r * 0.5, v - r * 0.2) - r * 0.62, Math.hypot(u, v + r * 0.3) - r * 0.72)
      if (inside > 0) return '.'
      return v > r * 0.3 ? 's' : v < -r * 0.25 || (v < 0 && u < -r * 0.3) ? 'w' : 'c'
    }).join(''),
  )
}

// ---------------------------------------------------------------------------------------------------
// The board
// ---------------------------------------------------------------------------------------------------

/** The board's size, and the frames of one showing. */
export const DEPART_W = 138
/** The picture's height: the water, the dock, the ship and Pip's whole jump. */
export const DEPART_ANIM_H = 70
/**
 * The key strip reserved above the picture for two one-line keycaps (the keys are never over Pip). A long key
 * name wraps to two lines and the board grows upward by 8 px for it (the bottom stays on its posts).
 */
export const DEPART_BAND_H = 19
/** The whole board at the default bindings: the key strip and the picture under it. */
export const DEPART_H = DEPART_ANIM_H + DEPART_BAND_H
export const DEPART_F = 300
/** On these frames he leaps and she casts off, the Echo is under him, he is over her deck, he drops, and he stands on it. */
export const DEPART_AT = { leap: 44, echo: 70, over: 172, drop: 200, down: 216 } as const
/** The frame shown to a player who wants no motion: he stands on the Echo, over her deck. */
export const DEPART_STILL = DEPART_AT.over

export interface DepartPose {
  /** The ship's way out, 0 to 1. */
  readonly ship: number
  /** His way over the water, and the Echo's, 0 to 1. */
  readonly pip: number
  readonly echo: number
  /** His height: 0 on dock and deck, 1 on the Echo. */
  readonly up: number
  readonly airborne: boolean
  readonly echoThere: boolean
}

/** Where everyone on the board is on `frame` of a showing. */
export function departAt(frame: number): DepartPose {
  const t = frame % DEPART_F
  const { leap, echo, over, drop: off, down } = DEPART_AT
  const share = (from: number, to: number): number => Math.max(0, Math.min(1, (t - from) / (to - from)))
  const jump = share(leap, echo)
  const ride = share(echo, over)
  const drop = share(off, down)
  // Up a little higher than the Echo and down onto it, then off it onto the deck.
  const up = t < echo ? Math.sin(jump * Math.PI * 0.62) / Math.sin(Math.PI * 0.62) : 1 - drop * drop
  const pip = 0.12 * jump + 0.88 * ride
  return { ship: share(leap, over), pip, echo: Math.max(0.12, pip), up, airborne: (t > leap && t < echo) || (t > off && t < down), echoThere: t >= echo && t < DEPART_F - 24 }
}
