// B-4's shoulder lamps: a small lamp standing on each stone shoulder of a one-tile gear hole, showing
// the blade's beat from a safe distance (the paper's section 3): dark while the blade is in, blinking
// in the sparks, bright while it is out. Drawing only: a level declares the lamps (`holeLamps`) and
// the simulation never reads them.

import { sawState } from '../game/forces.ts'
import { TILE } from '../physics/constants.ts'
import { isThirteenthPalette, type Palette } from './art/palette.ts'

/** One shoulder lamp: its tile, and the blade cell whose beat it shows. */
export interface HoleLampSpec {
  /** The shoulder column the lamp stands on. */
  readonly col: number
  /** The shoulder's floor row: the lamp's foot sits on its top edge. */
  readonly row: number
  /** The blade cell the lamp's beat follows. */
  readonly bladeCol: number
  readonly bladeRow: number
}

/** The lamp's box: about 10 px wide and 10 px tall, standing on the shoulder's top edge. */
export const HOLE_LAMP_W = 10
export const HOLE_LAMP_H = 10

/** How a shoulder lamp reads the blade's beat at a frame. */
export type HoleLampLight = 'bright' | 'dark' | 'blink-on' | 'blink-off'

/**
 * The lamp's light for a frame: bright while the blade is out, dark while it is in, and blinking
 * every 6 frames during the sparks (warning). Under reduced motion the sparks hold one steady warning
 * light instead of blinking.
 */
export function holeLampLight(frames: number, reducedMotion = false): HoleLampLight {
  const state = sawState(frames)
  if (state === 'out') return 'bright'
  if (state === 'in') return 'dark'
  if (reducedMotion) return 'blink-on'
  return Math.floor((((frames % 180) + 180) % 180) / 6) % 2 === 0 ? 'blink-on' : 'blink-off'
}

/** Draw one shoulder lamp at its tile, its foot on the shoulder's top edge. */
export function drawHoleLamp(
  ctx: CanvasRenderingContext2D,
  spec: HoleLampSpec,
  light: HoleLampLight,
  palette: Palette,
): void {
  const x = spec.col * TILE + Math.floor((TILE - HOLE_LAMP_W) / 2)
  const base = spec.row * TILE
  const lit = light === 'bright' || light === 'blink-on'
  // The foot: a small brass plate on the stone.
  ctx.fillStyle = palette.outline
  ctx.fillRect(x, base - 2, HOLE_LAMP_W, 2)
  ctx.fillStyle = palette.brass
  ctx.fillRect(x + 1, base - 2, HOLE_LAMP_W - 2, 1)
  // The stem.
  ctx.fillStyle = palette.brassDark
  ctx.fillRect(x + 4, base - 5, 2, 3)
  // In the night look a pale rim holds the dark lamp off the navy sky (the plain look's dark outline
  // already reads on the bright day sky).
  if (isThirteenthPalette(palette)) {
    ctx.fillStyle = palette.steelPale
    ctx.fillRect(x, base - HOLE_LAMP_H - 1, HOLE_LAMP_W, 7)
    ctx.fillRect(x + 1, base - HOLE_LAMP_H - 2, HOLE_LAMP_W - 2, 1)
  }
  // The glass: 8 x 6 px under a 6 px cap, dark with no light, amber and white when lit.
  ctx.fillStyle = palette.outline
  ctx.fillRect(x + 1, base - HOLE_LAMP_H, 8, 6)
  ctx.fillRect(x + 2, base - HOLE_LAMP_H - 1, 6, 1)
  if (lit) {
    ctx.fillStyle = palette.white
    ctx.fillRect(x + 3, base - HOLE_LAMP_H + 1, 2, 2)
    ctx.fillStyle = palette.amber
    ctx.fillRect(x + 5, base - HOLE_LAMP_H + 1, 3, 4)
    ctx.fillRect(x + 2, base - HOLE_LAMP_H + 2, 1, 3)
  } else {
    ctx.fillStyle = palette.steelDeep
    ctx.fillRect(x + 2, base - HOLE_LAMP_H + 1, 6, 4)
  }
}
