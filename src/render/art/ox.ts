// The Stormwright himself: a huge, tired, kind old ox in a blue oilskin and an orange storm hat, who fills the
// middle of his hall behind the play. Pure: every part is a sheet in the room's own pixels at rest
// (`ox-sheet.ts`); `ox-draw.ts` bakes it once and moves it.
//
// Pip rides past his forehead (y 76 to 92). There he is a middle tone on purpose: light enough for Pip's dark
// outline and dark enough for the Echo's pale glass (`ox-art.test.ts` measures both). His hat ends above Pip's
// ears, so that no orange Pip stands on an orange hat; its brim lies in its own shade.

import { OX_FLOOR_Y, OX_GEN_X } from '../../boss/ox.ts'
import { OxSheet } from './ox-sheet.ts'

export const OX_INK = {
  line: '#0A1822',
  coat: '#1F5770', coatLit: '#2C6E88', coatRim: '#4C93A8', coatDark: '#17455C', coatDeep: '#103448',
  collar: '#B9602C', collarLit: '#DB8344', collarDark: '#7E3D1B',
  face: '#86627A', faceLit: '#92708A', faceDark: '#6A4A62', faceDeep: '#4B3348',
  snout: '#A88C98', snoutLit: '#C2A8AE', snoutDark: '#7F6474', nostril: '#3A2636', gum: '#7A2F3A', tooth: '#EFE6D2',
  eye: '#F1EEDC', eyeShade: '#C9C4B4', lid: '#7A5870',
  hat: '#EC7D2D', hatLit: '#FBA65C', hatDark: '#C2611F', brim: '#AC541E', brimDark: '#A34E1C', band: '#6E3416',
  horn: '#D9C695', hornLit: '#F1E4BC', hornDark: '#B39C69', hornDeep: '#8E784C',
  brass: '#D3A23C', brassLit: '#F4D27C', brassDark: '#8A651F',
  steel: '#8FA5B5', steelLit: '#C6D6DD', steelDark: '#546A7B',
  iron: '#2F4A5C', ironDark: '#223746',
  knob: '#F07A2A', knobLit: '#FFC48A', knobDark: '#B34E18',
} as const
const K = OX_INK

/** His shoulders at rest, the lever's foot, and how long the lever is. */
export const OX_SHOULDERS = [[122, 156], [262, 156]] as const
export const OX_PIVOT = { x: 192, y: 203 } as const
export const OX_LEVER_LEN = 66
/** The lever's angle from upright when it lies right over, in radians. */
export const OX_LEVER_TILT = 0.9
/** The middles of his eyes, at rest. */
export const OX_EYES = [[178, 103], [206, 103]] as const
/** His nostrils, where the steam comes from. */
export const OX_NOSE = [[181, 129], [203, 129]] as const
/** Where the horns leave his head, and where their tips are: on the generators, which never move. */
const HORN_ROOT = { dx: 24, y: 86 }
const HORN_TIP_Y = 73

/** The knob's middle for a place of the lever, -1 to 1. */
export function oxKnob(lever: number): { readonly x: number; readonly y: number } {
  const a = lever * OX_LEVER_TILT
  return { x: Math.round(OX_PIVOT.x + Math.sin(a) * OX_LEVER_LEN), y: Math.round(OX_PIVOT.y - Math.cos(a) * OX_LEVER_LEN) }
}

/** The oilskin: broad old shoulders, folds, an orange collar that falls open over his chest. */
export function oxBody(): OxSheet {
  const s = new OxSheet(90, 108, 204, OX_FLOOR_Y - 108, K.line)
  s.poly(K.coat, 160, 116, 136, 124, 116, 134, 106, 148, 100, 172, 97, 209, 287, 209, 284, 172, 278, 148, 268, 134, 248, 124, 224, 116)
  s.on = true
  // light on the shoulders, shade down the sides and under the head
  s.poly(K.coatLit, 160, 116, 136, 124, 116, 134, 106, 148, 104, 160, 118, 146, 140, 134, 164, 128)
  s.poly(K.coatLit, 224, 116, 248, 124, 268, 134, 278, 148, 280, 160, 266, 146, 244, 134, 220, 128)
  s.limb(158, 117, 1.2, 136, 125, 1.2, K.coatRim).limb(136, 125, 1.2, 117, 135, 1.2, K.coatRim).limb(117, 135, 1.2, 107, 149, 1, K.coatRim)
  s.limb(226, 117, 1.2, 248, 125, 1.2, K.coatRim).limb(248, 125, 1.2, 267, 135, 1.2, K.coatRim).limb(267, 135, 1.2, 277, 149, 1, K.coatRim)
  s.poly(K.coatDark, 97, 209, 100, 176, 110, 168, 118, 209)
  s.poly(K.coatDark, 287, 209, 284, 176, 274, 168, 266, 209)
  s.poly(K.coatDark, 152, 209, 158, 170, 172, 150, 212, 150, 226, 170, 232, 209)
  s.poly(K.coatDeep, 164, 126, 220, 126, 214, 158, 192, 186, 170, 158)
  // folds that hang from the shoulders
  for (const [x0, y0, x1, y1] of [[132, 150, 126, 206], [146, 160, 142, 208], [252, 150, 258, 206], [238, 160, 242, 208]] as const) s.limb(x0, y0, 0.8, x1, y1, 1.6, K.coatDark)
  s.close()
  // the collar's two flaps, meeting low on his chest
  for (const d of [-1, 1] as const) {
    const at = (x: number): number => 192 + d * x
    s.poly(K.collar, at(34), 117, at(24), 113, at(0), 172, at(3), 182, at(9), 178)
    s.on = true
    s.poly(K.collarLit, at(34), 117, at(30), 115, at(5), 180, at(9), 178)
    s.poly(K.collarDark, at(25), 113, at(21), 113, at(-1), 170, at(1), 176)
    s.close()
  }
  return s
}

/** One horn, from where his head is (`hx`, `hy` px from rest) out to its tip, which stays. `side` 0 left, 1 right. */
export function oxHorn(side: number, hx: number, hy: number): OxSheet {
  const s = new OxSheet(side === 0 ? 66 : 196, 62, 122, 62, K.line)
  const d = side === 0 ? -1 : 1
  const x0 = 192 + hx + d * HORN_ROOT.dx
  const y0 = HORN_ROOT.y + hy
  const x1 = OX_GEN_X[side] + d * 5
  const y1 = HORN_TIP_Y
  // Out of his head, a long low sweep, and up again to the tip.
  const cx = (x0 + x1) / 2 + d * 4
  const cy = Math.max(y0, y1) + 14
  const at = (t: number): readonly [number, number, number] => {
    const u = 1 - t
    return [u * u * x0 + 2 * u * t * cx + t * t * x1, u * u * y0 + 2 * u * t * cy + t * t * y1, 11.5 - 8.5 * t ** 1.25]
  }
  const sweep = (hex: string, from: number, to: number, off: number, thin: number): void => {
    for (let i = 0; i <= 100; i++) {
      const t = from + ((to - from) * i) / 100
      const [x, y, r] = at(t)
      const rr = Math.max(0.7, r * thin)
      s.disc(x, y + r * off, rr, rr, hex)
    }
  }
  sweep(K.horn, 0, 1, 0, 1)
  s.on = true
  sweep(K.hornDark, 0, 1, 0.62, 0.55)
  sweep(K.hornDeep, 0, 0.9, 0.98, 0.3)
  sweep(K.hornLit, 0.06, 0.96, -0.55, 0.3)
  // growth rings near the head
  for (const t of [0.14, 0.2]) {
    const [x, y, r] = at(t)
    s.limb(x, y - r, 0.6, x + d * 2, y + r, 0.6, K.hornDark)
  }
  s.close()
  // a broad brass band, a narrow one further out
  for (const [t, w] of [[0.4, 3.2], [0.7, 1.8]] as const) {
    const [x, y, r] = at(t)
    s.limb(x, y - r - 0.5, w, x, y + r + 0.5, w, K.brass)
    s.on = true
    s.rect(x - w, y - r - 4, 2 * w, 6, K.brassLit).rect(x - w, y + r - 2, 2 * w, 8, K.brassDark)
    s.close()
  }
  return s
}

export type OxMood = 'tired' | 'blink' | 'stare' | 'strain' | 'wince' | 'yawn' | 'asleep' | 'wonder' | 'peek'
export const OX_MOODS: readonly OxMood[] = ['tired', 'blink', 'stare', 'strain', 'wince', 'yawn', 'asleep', 'wonder', 'peek']
/** In these moods his eyes are open and need pupils. */
export const OX_EYES_OPEN: Readonly<Record<OxMood, boolean>> = { tired: true, blink: false, stare: true, strain: true, wince: false, yawn: false, asleep: false, wonder: true, peek: false }

/** His head without the hat: a broad forehead, ears that hang, a pale soft snout, and the mood on it. */
export function oxHead(mood: OxMood): OxSheet {
  const s = new OxSheet(126, 48, 132, 114, K.line)
  const strain = mood === 'strain'
  // the ears hang when he is tired and lie back when he strains
  for (const d of [-1, 1] as const) {
    const at = (x: number): number => 192 + d * x
    const drop = strain || mood === 'stare' ? -7 : mood === 'wince' ? -3 : mood === 'asleep' ? 5 : 2
    s.poly(K.faceDark, at(24), 98, at(38), 99 + drop * 0.5, at(52), 105 + drop, at(50), 111 + drop, at(38), 115 + drop * 0.6, at(25), 110)
    s.on = true
    s.poly(K.snoutDark, at(30), 103, at(40), 104 + drop * 0.6, at(49), 107 + drop, at(40), 111 + drop * 0.6, at(30), 108)
    s.close()
  }
  // the scalp, seen only without the hat, with what is left of his hair
  s.disc(192, 74, 27, 11, K.faceLit)
  s.close()
  for (const [x, y, d] of [[184, 58, -3], [191, 53, 0], [198, 58, 4]] as const) s.poly(K.faceDeep, x - 3, 66, x + d, y, x + 4, 66)
  s.close()
  // the head
  s.poly(K.face, 163, 74, 168, 68, 216, 68, 221, 74, 222, 98, 218, 114, 214, 130, 170, 130, 166, 114, 162, 98)
  s.on = true
  s.poly(K.faceLit, 168, 72, 200, 72, 194, 84, 172, 88)
  s.poly(K.faceDark, 162, 100, 170, 108, 174, 132, 166, 132, 160, 100)
  s.poly(K.faceDark, 222, 100, 214, 108, 210, 132, 218, 132, 224, 100)
  s.poly(K.faceDark, 188, 108, 196, 108, 199, 122, 185, 122)
  // a tuft of old hair between the eyes
  s.poly(K.faceLit, 186, 72, 198, 72, 195, 84, 192, 91, 189, 84)
  s.close()
  // the snout: broad and soft
  const puff = strain ? 3 : mood === 'yawn' ? -1 : 0
  s.disc(192, 134, 23 + puff, 15, K.snout)
  s.disc(180 - puff, 137, 12, 11, K.snout).disc(204 + puff, 137, 12, 11, K.snout)
  if (mood === 'yawn' || mood === 'wince' || strain) s.disc(192, 143, 15, mood === 'yawn' ? 15 : 11, K.snout)
  s.on = true
  s.disc(192, 146, 26, 5, K.snoutDark)
  s.disc(188, 124, 15, 3.4, K.snoutLit)
  s.close()
  // nostrils, wide when he blows
  const wide = strain ? 1.5 : mood === 'stare' ? 0.7 : 0
  for (const [x, y] of OX_NOSE) {
    s.disc(x, y, 3.6 + wide, 2.6 + wide, K.nostril)
    s.close(false)
  }
  // the mouth
  if (mood === 'yawn') {
    s.disc(192, 146, 10, 9.5, K.nostril)
    s.on = true
    s.disc(192, 154, 7, 5, K.gum)
    s.close()
  } else if (strain) {
    s.rect(180, 139, 24, 7, K.tooth)
    s.on = true
    for (let x = 184; x < 204; x += 5) s.rect(x, 139, 1, 7, K.snoutDark)
    s.rect(180, 142, 24, 1, K.snoutDark)
    s.close()
  } else if (mood === 'wonder' || mood === 'asleep') {
    s.limb(182, 139, 0.9, 187, 142, 0.9, K.nostril).limb(187, 142, 0.9, 197, 142, 0.9, K.nostril).limb(197, 142, 0.9, 202, 139, 0.9, K.nostril)
    s.close(false)
  } else if (mood === 'stare') {
    s.limb(181, 141, 1, 203, 141, 1, K.nostril)
    s.close(false)
  } else if (mood === 'wince') {
    s.disc(192, 144, 7, 5, K.nostril)
    s.on = true
    s.disc(192, 148, 5, 2.5, K.gum)
    s.close()
  } else {
    // tired, and stubborn: flat, with the corners a little down
    s.limb(180, 142, 0.8, 184, 140, 0.8, K.nostril).limb(184, 140, 0.8, 200, 140, 0.8, K.nostril).limb(200, 140, 0.8, 204, 142, 0.8, K.nostril)
    s.close(false)
  }
  // the eyes
  for (const [i, [x, y]] of OX_EYES.entries()) {
    const d = i === 0 ? -1 : 1
    // Peeking, he opens only the one nearer to the door.
    const peeks = mood === 'peek' && i === 0
    if (OX_EYES_OPEN[mood] || peeks) {
      s.disc(x, y, 7.5, 7.5, K.eye)
      s.on = true
      s.rect(x - 8, y + 5, 16, 4, K.eyeShade)
      // the lids: heavy when he is tired, pressed down inside when he stares
      if (mood === 'tired' || peeks) s.rect(x - 9, y - 9, 18, 6, K.lid)
      else if (mood !== 'wonder') s.poly(K.lid, x - d * 9, y - 1, x + d * 9, y - 7, x + d * 9, y - 12, x - d * 9, y - 12)
      s.close()
    } else if (mood === 'wince') {
      s.limb(x + d * 6, y - 4, 1.1, x - d * 5, y + 1, 1.1, K.line).limb(x - d * 5, y + 1, 1.1, x + d * 6, y + 5, 1.1, K.line)
      s.close(false)
    } else {
      s.disc(x, y, 7.5, 7, K.lid)
      s.close()
      s.limb(x - 6, y + 2, 0.8, x, y + 4, 0.8, K.line).limb(x, y + 4, 0.8, x + 6, y + 2, 0.8, K.line)
      s.close(false)
    }
    // bags of a very long night
    if (mood !== 'wonder') s.limb(x - 5, y + 10, 0.6, x + 5, y + 10, 0.6, K.faceDeep).close(false)
    // the brows: raised inside when tired, hard down inside when he stares and pulls
    const [out, inn] = mood === 'stare' ? [-14, -5] : strain ? [-13, -4] : mood === 'wince' ? [-7, -11] : mood === 'wonder' ? [-14, -16] : mood === 'asleep' ? [-11, -11] : [-9, -13]
    const thick = mood === 'stare' || strain ? 2.4 : 1.6
    s.limb(x + d * 9, y + out, thick, x - d * 7, y + inn, thick, K.faceDeep)
    s.close(false)
  }
  return s
}

/** The storm hat, seen from the front: a round crown, a brim that droops, and shade under it. */
export function oxHat(): OxSheet {
  const s = new OxSheet(142, 34, 100, 46, K.line)
  s.poly(K.hat, 166, 66, 167, 54, 172, 45, 181, 39, 203, 39, 212, 45, 217, 54, 218, 66)
  s.on = true
  s.poly(K.hatLit, 169, 62, 171, 52, 177, 45, 190, 41, 184, 50, 180, 62)
  s.poly(K.hatDark, 208, 40, 220, 50, 220, 68, 206, 68, 210, 54)
  // the seams of the oilcloth, and the band
  s.limb(192, 39, 0.5, 193, 62, 0.5, K.hatDark)
  s.rect(160, 60, 64, 5, K.band).rect(160, 60, 64, 1, K.hatDark)
  s.close()
  s.poly(K.brim, 166, 63, 218, 63, 230, 67, 236, 73, 233, 75, 218, 73, 192, 72, 166, 73, 151, 75, 148, 73, 154, 67)
  s.on = true
  s.poly(K.hatDark, 166, 63, 218, 63, 230, 67, 234, 71, 218, 66, 166, 66, 150, 71, 154, 67)
  s.close()
  return s
}

/** Which way the elbow of an arm from (x0, y0) to (x1, y1) goes: down, and out of the way. */
function elbow(x0: number, y0: number, x1: number, y1: number, len: number, out: number): readonly [number, number] {
  const d = Math.hypot(x1 - x0, y1 - y0)
  const l = Math.max(len, d / 2 + 1.5)
  const h = Math.sqrt(l * l - (d * d) / 4)
  let nx = -(y1 - y0) / d
  let ny = (x1 - x0) / d
  if (ny < 0 || (Math.abs(ny) < 0.1 && nx * out < 0)) [nx, ny] = [-nx, -ny]
  return [(x0 + x1) / 2 + nx * h, Math.min(OX_FLOOR_Y - 9, (y0 + y1) / 2 + ny * h)]
}

/** One arm from its shoulder to its hand. `side` 0 left, 1 right; `bare` once he has pushed his sleeves back; `clench` 0 to 1 closes the fist. */
function arm(s: OxSheet, side: number, bx: number, by: number, hx: number, hy: number, r: number, bare: boolean, clench = 0): void {
  const x0 = OX_SHOULDERS[side][0] + bx
  const y0 = OX_SHOULDERS[side][1] + by
  const [ex, ey] = elbow(x0, y0, hx, hy, 42, side === 0 ? -1 : 1)
  const n = Math.max(1, Math.hypot(hx - ex, hy - ey))
  const [ux, uy] = [(hx - ex) / n, (hy - ey) / n]
  // Where the sleeve ends: at the wrist, or rolled up near the elbow.
  const cx = bare ? ex + ux * 12 : hx - ux * 9
  const cy = bare ? ey + uy * 12 : hy - uy * 9
  if (bare) {
    s.limb(ex, ey, 8, hx, hy, 6.5, K.face)
    s.on = true
    s.limb(ex, ey - 5, 2.4, hx, hy - 4, 2, K.faceLit).limb(ex, ey + 7, 2.6, hx, hy + 6, 2.2, K.faceDark)
    s.close()
  }
  const end = bare ? 9.5 : 8
  s.limb(x0, y0, r + 1, ex, ey, r - 1, K.coat).limb(ex, ey, r - 1, cx, cy, end, K.coat)
  s.on = true
  s.limb(x0, y0 - r * 0.6, 3, ex, ey - r * 0.6, 2.6, K.coatLit).limb(ex, ey - r * 0.6, 2.6, cx, cy - 5, 2.2, K.coatLit)
  s.limb(x0, y0 + r * 0.8, 3, ex, ey + r * 0.8, 3, K.coatDark).limb(ex, ey + r * 0.8, 3, cx, cy + 6, 2.4, K.coatDark)
  s.close()
  // the cuff with its orange hem; rolled up it shows its whole orange lining
  if (bare) {
    const across = (at: number, half: number, w: number, hex: string): OxSheet => s.limb(cx + ux * at - uy * half, cy + uy * at + ux * half, w, cx + ux * at + uy * half, cy + uy * at - ux * half, w, hex)
    across(5, 7.5, 3, K.collar)
    s.on = true
    across(3.6, 7.5, 1, K.collarLit)
    across(7.4, 8.5, 0.8, K.collarDark)
  } else {
    s.limb(cx, cy, end + 0.6, cx + ux * 2, cy + uy * 2, end + 0.6, K.coatDark)
    s.on = true
    s.limb(cx + ux * 5 - uy * 9, cy + uy * 5 + ux * 9, 1.4, cx + ux * 5 + uy * 9, cy + uy * 5 - ux * 9, 1.4, K.collar)
  }
  s.close()
  // a round old fist; closing, the fingers curl in and the thumb folds across the knuckles
  s.disc(hx, hy, 8.5 + clench * 1.5, 8 + clench, K.face)
  s.on = true
  s.disc(hx - 1, hy - 4, 6 + clench, 3, K.faceLit)
  s.disc(hx + 1, hy + 6, 8, 3, K.faceDark)
  const fold = Math.round(2 * clench)
  for (const f of [-3, 1, 5]) s.rect(hx + f, hy - 1, 1, 5 + fold, K.faceDeep)
  if (clench > 0) s.limb(hx - 5, hy + 1, 0.8 + 0.6 * clench, hx + 3, hy + 4, 0.8 + 0.6 * clench, K.faceDeep)
  s.close()
}

/** The lever on its foot; `broken` leaves the stump the haul of a whole night has left. */
function lever(s: OxSheet, at: number, broken: boolean): void {
  const knob = oxKnob(at)
  // the foot: a dark iron quadrant with a steel bearing
  s.disc(OX_PIVOT.x, OX_PIVOT.y + 4, 15, 13, K.ironDark)
  s.on = true
  s.disc(OX_PIVOT.x - 1, OX_PIVOT.y + 3, 12, 10, K.iron)
  s.close()
  const t = broken ? BREAK : 1
  const x1 = OX_PIVOT.x + (knob.x - OX_PIVOT.x) * t
  const y1 = OX_PIVOT.y + (knob.y - OX_PIVOT.y) * t
  s.limb(OX_PIVOT.x, OX_PIVOT.y, 2.6, x1, y1, 2.6, K.steel)
  s.on = true
  s.limb(OX_PIVOT.x - 1.5, OX_PIVOT.y, 0.8, x1 - 1.5, y1, 0.8, K.steelLit)
  s.close()
  s.disc(OX_PIVOT.x, OX_PIVOT.y, 5, 5, K.steelDark)
  s.on = true
  s.disc(OX_PIVOT.x - 1, OX_PIVOT.y - 1, 2, 2, K.steelLit)
  s.close()
  if (!broken) ball(s, knob.x, knob.y)
}
/** Where on its way up the lever breaks. */
const BREAK = 0.3

function ball(s: OxSheet, x: number, y: number): void {
  s.disc(x, y, 8, 8, K.knob)
  s.on = true
  s.disc(x + 2, y + 5, 8, 4, K.knobDark)
  s.disc(x - 2.5, y - 3, 2.4, 2, K.knobLit)
  s.close()
}

/** The part that broke off, round its own middle, turned by `turn` radians. */
export function oxBrokenLever(turn: number): OxSheet {
  const s = new OxSheet(-36, -36, 73, 73, K.line)
  const l = (OX_LEVER_LEN * (1 - BREAK)) / 2
  const [x, y] = [Math.sin(turn) * l, -Math.cos(turn) * l]
  s.limb(-x, -y, 2.6, x, y, 2.6, K.steel)
  s.close()
  ball(s, x, y)
  return s
}

/**
 * The lever with both his hands on it, and his arms. `at` -1 to 1; `bx`, `by` how far his shoulders are from rest;
 * `grip` 0 for the calm swing, 1 for the haul: then the sleeves bulge. His left hand holds low, his right hand high.
 */
export function oxArms(at: number, bx: number, by: number, grip: number, bare: boolean): OxSheet {
  const s = new OxSheet(90, 118, 204, OX_FLOOR_Y - 118, K.line)
  lever(s, at, false)
  const knob = oxKnob(at)
  for (const [i, t] of [[0, 0.5], [1, 0.76]] as const) arm(s, i, bx, by, OX_PIVOT.x + (knob.x - OX_PIVOT.x) * t, OX_PIVOT.y + (knob.y - OX_PIVOT.y) * t, 11 + grip * 1.5, bare)
  return s
}

/**
 * One arm off the lever, reaching to a hand at (hx, hy): the aimed fist slam's arm (the fist over the place,
 * on the floor) and the heads-up's closing fist raised at his shoulder. `side` 0 left, 1 right.
 */
export function oxSlamArm(side: number, bx: number, by: number, hx: number, hy: number, bare: boolean, clench: number): OxSheet {
  const s = new OxSheet(40, 8, 304, OX_FLOOR_Y - 8, K.line)
  arm(s, side, bx, by, hx, hy, 11, bare, clench)
  return s.crop()
}

/** The lever with the one hand that stays on it while the other arm does the work (`oxSlamArm`). */
export function oxLeverArm(at: number, side: number, bx: number, by: number, grip: number, bare: boolean): OxSheet {
  const s = new OxSheet(90, 118, 204, OX_FLOOR_Y - 118, K.line)
  lever(s, at, false)
  const knob = oxKnob(at)
  const t = side === 0 ? 0.5 : 0.76
  arm(s, side, bx, by, OX_PIVOT.x + (knob.x - OX_PIVOT.x) * t, OX_PIVOT.y + (knob.y - OX_PIVOT.y) * t, 11 + grip * 1.5, bare)
  return s.crop()
}

/** His arms off the lever, with his hands at (lx, ly) and (rx, ry); the lever stands behind them, or its stump. */
export function oxFreeArms(at: number, broken: boolean, lx: number, ly: number, rx: number, ry: number, by: number, bare: boolean): OxSheet {
  const s = new OxSheet(70, 26, 244, OX_FLOOR_Y - 26, K.line)
  lever(s, at, broken)
  arm(s, 0, 0, by, lx, ly, 11, bare)
  arm(s, 1, 0, by, rx, ry, 11, bare)
  return s
}

/** The glass of one hall window from its upper left pane, where the hall's own bars and frame stay: x and width, y and height. */
export const OX_PANES_X = [[0, 17], [19, 16], [36, 16], [54, 16]] as const
export const OX_PANES_Y = [[0, 27], [29, 26], [57, 29]] as const
/** The first morning he has ever seen, behind the glass; the sun stands `sun` px up over the sea, or not at all. */
export function oxDawn(sun: number | null): OxSheet {
  const s = new OxSheet(0, 0, 70, 86, K.line)
  const SKY = ['#5E93A8', '#86ACB0', '#B9C1A8', '#E8CC95', '#FFD98C', '#FFC873'] as const
  for (let y = 0; y < 66; y++) s.rect(0, y, 70, 1, SKY[Math.min(5, Math.floor(y / 11))])
  // the storm torn open: its last clouds, lit from below
  for (const [x, y, r] of [[8, 10, 11], [22, 7, 9], [60, 14, 12], [46, 9, 7], [6, 34, 6], [64, 38, 7]] as const) {
    s.disc(x, y, r * 1.5, r * 0.55, '#7D8FA0')
    s.disc(x, y + r * 0.3, r * 1.3, r * 0.28, '#FFC29A')
  }
  if (sun !== null) {
    s.disc(35, 66 - sun, 17, 17, '#FFE9A8')
    s.disc(35, 66 - sun, 12, 12, '#FFF8DC')
  }
  // the sea with the light on it, and the works in front of it
  s.rect(0, 64, 70, 22, '#C08E62')
  for (let i = 0; i < 7; i++) s.rect(35 - (sun === null ? 0 : 9 - i) - ((i * 5) % 4), 65 + i * 3, sun === null ? 3 : 18 - 2 * i, 1, '#FFEFC0')
  s.poly('#4F6472', 0, 60, 9, 60, 9, 50, 14, 50, 14, 66, 22, 72, 22, 87, 0, 87)
  s.poly('#4F6472', 70, 58, 62, 58, 62, 66, 54, 72, 52, 87, 70, 87)
  s.close(false)
  const pane = (v: number, of: readonly (readonly [number, number])[]): boolean => of.some(([a, n]) => v >= a && v < a + n)
  // The window with the sun is the right one: the fan in the wall hangs in front of its upper corner.
  const hidden = (x: number, y: number): boolean => sun !== null && Math.hypot(x - 69, y + 10) < 25.5
  for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) if (!pane(x, OX_PANES_X) || !pane(y, OX_PANES_Y) || hidden(x, y)) s.px[y * s.w + x] = 0
  return s
}
