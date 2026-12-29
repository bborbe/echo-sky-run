// World 3's checkpoint flag. In the cave's palette the shared pennant's two colours are nearly one, so this flag
// says it by its shape first: unclaimed, a dull cloth hangs limp halfway down a bare pole; claimed, a broad bright
// one flies from the top of it. The pole stands where the shared flag's does.

import type { Keys, Mask } from './mask.ts'
import { MUSHROOM } from './props.ts'

export const CAVE_FLAG_KEYS: Keys = {
  o: 'outline',
  a: 'brass',
  h: 'brassLight',
  s: 'brassDark',
  d: 'steelDeep',
  f: 'steel',
  g: 'leaf',
  G: 'leafDark',
  c: 'cream',
  r: 'capRed',
  k: 'copperDark',
  w: 'cream',
  W: 'white',
}

export const CAVE_FLAG_W = 24
const CAVE_FLAG_H = 48
/** The cloth ends this far down, so that a flag cut to a shorter pole keeps all of it. */
export const CAVE_FLAG_CLOTH_H = 24
/** The steps of one wave through the flying cloth. */
export const CAVE_FLAG_FRAMES = 4

/** Pole, knob and foot. The knob of a claimed flag is lit. */
function pole(x: number, y: number, lit: boolean): string {
  if (y < 5) return Math.hypot(x - 7.5, (y - 2) * 1.2) > 3.2 ? '.' : lit ? (x < 8 && y < 2 ? 'c' : 'h') : x < 8 && y < 2 ? 'a' : 's'
  if (y >= CAVE_FLAG_H - 3) return x >= 4 && x <= 11 ? (y === CAVE_FLAG_H - 3 ? 'a' : 's') : '.'
  return x === 7 || x === 9 ? 'o' : x === 8 ? 'h' : '.'
}

/** The flying cloth: its left edge, its length and height, and how deep the notch in its end is. */
const FLY_X = 10
const FLY_LEN = 14
const FLY_TOP = 5
const FLY_H = 13
const NOTCH = 5
function flying(x: number, y: number, step: number): string {
  const u = x - FLY_X
  if (u < 0 || u >= FLY_LEN) return '.'
  // The wave runs out along the cloth and grows towards its end; at the pole it is held.
  const lift = Math.round(Math.sin(u * 0.62 - (step / CAVE_FLAG_FRAMES) * Math.PI * 2) * Math.min(1.7, u * 0.3))
  const v = y - FLY_TOP - 2 - lift
  if (v < 0 || v >= FLY_H) return '.'
  const fromMiddle = Math.abs(v - (FLY_H - 1) / 2)
  if (u >= FLY_LEN - NOTCH && fromMiddle < u - (FLY_LEN - NOTCH)) return '.'
  if (fromMiddle < 1.6) return 'c'
  return v < FLY_H / 2 ? 'g' : u % 7 > 4 ? 'G' : 'g'
}

/** The limp cloth, row by row from where it is tied: it sags off the pole, falls in folds and ends in two tips. */
const LIMP_TOP = 9
const LIMP: readonly string[] = [
  'dd', 'dffd', 'ddffd', 'dfddffd', 'dfdddfd', 'dffddfd', 'ddfddfd', 'ddfdffd', '.dfdfdd', '.dfdfd', '.dfddfd', '.dffdfd', '.ddfddd', '..dd.dd', '...d..d',
]
function limp(x: number, y: number): string {
  return LIMP[y - LIMP_TOP]?.[x - 10] ?? '.'
}

function flag(cloth: (x: number, y: number) => string, lit: boolean): Mask {
  return Array.from({ length: CAVE_FLAG_H }, (_, y) =>
    Array.from({ length: CAVE_FLAG_W }, (_, x) => {
      const ink = pole(x, y, lit)
      return ink === '.' ? cloth(x, y) : ink
    }).join(''),
  )
}

export const CAVE_FLAG_OPEN: Mask = flag(limp, false)
export const CAVE_FLAG_CLAIMED: readonly Mask[] = Array.from({ length: CAVE_FLAG_FRAMES }, (_, i) => flag((x, y) => flying(x, y, i), true))

/**
 * The flag that makes Pip big: the same flag, with the Mushroom from the ? block in place of the
 * knob on the top of its pole — the same 16×16 drawing and size, baked into the cached flag sprite
 * (the knob rows are dropped, so the cloth below stays at the same place on the pole and is
 * unchanged). Open hangs limp and claimed flies, as every cave flag does.
 */
const SUPER_TOP: readonly string[] = MUSHROOM.map((row) => row.padEnd(CAVE_FLAG_W, '.'))
export const CAVE_FLAG_SUPER_OPEN: Mask = [...SUPER_TOP, ...CAVE_FLAG_OPEN.slice(5)]
export const CAVE_FLAG_SUPER_CLAIMED: readonly Mask[] = CAVE_FLAG_CLAIMED.map((m) => [...SUPER_TOP, ...m.slice(5)])
