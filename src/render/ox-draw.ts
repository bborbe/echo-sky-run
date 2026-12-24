// The Stormwright's wind fight in plain shapes: the old ox behind the play, his horns reaching to the
// two generators, the lever that turns the fans, and the six lamps in the floor under the grate. No
// artwork beyond rectangles and triangles — honest blocks the size of the rules' own boxes, so the
// drawing and the fight cannot disagree.
//
// His face is kept dim so Pip and the Echo stand out clearly in front of him. Everything drawn here
// comes from the fight's own view (`oxView`): the lids, the glow, the red arrow, the lever, the lamps
// and the pose are the rules' state, never a second clock.

import type { OxView } from '../boss/ox.ts'
import { OX_BLADE_BOXES, OX_BLADE_H, OX_FLOOR_Y, OX_GEN_REACH, OX_GEN_TOP_Y, OX_GEN_X, OX_LAMPS, OX_MIDDLE_X } from '../boss/ox.ts'

const BODY = '#1E566A'
const BODY_DARK = '#153F4F'
const BODY_LIGHT = '#2A7188'
const COLLAR = '#D9742A'
const FACE = '#4A3F50'
const FACE_LIGHT = '#5C4F63'
const SNOUT = '#6A5A70'
const EYE = '#D6E2DC'
const PUPIL = '#1B1720'
const HAT = '#E8782A'
const HAT_DARK = '#B8581C'
const HORN = '#E6D6AE'
const HORN_DARK = '#B7A47A'
const BRASS = '#B8892E'
const BRASS_LIGHT = '#E8C45A'
const BRASS_DARK = '#6E4E18'
const TOP_LINE = '#FFF3B8'
const DARK_BODY = '#3A3A36'
const DARK_TOP = '#8E8A7A'
const SMOKE = '#B9B6AE'
const BLADE = '#AEB6BF'
const BLADE_DARK = '#5E6670'
const WARN = '#FFB052'
const HINT = '#9FD4E8'
const GLOW = '#FFD27A'
const ARROW = '#E03A2A'
const LEVER = '#8A93A0'
const LEVER_DARK = '#5A626E'
const KNOB = '#F07A2A'
const LAMP_DARK = '#3A3A32'
const LAMP_LIT = '#FFD27A'

/** A triangle of one ink. */
function tri(ctx: CanvasRenderingContext2D, ink: string, x0: number, y0: number, x1: number, y1: number, x2: number, y2: number): void {
  ctx.fillStyle = ink
  ctx.beginPath()
  ctx.moveTo(x0, y0)
  ctx.lineTo(x1, y1)
  ctx.lineTo(x2, y2)
  ctx.closePath()
  ctx.fill()
}

/** The wisp of smoke over a dark generator: three grey puffs that drift up and fade. */
function smoke(ctx: CanvasRenderingContext2D, x: number, top: number, frame: number): void {
  for (let i = 0; i < 3; i++) {
    const age = (frame + i * 9) % 27
    const rise = Math.floor(age / 3)
    ctx.fillStyle = SMOKE
    ctx.globalAlpha = 0.75 * (1 - age / 27)
    ctx.fillRect(x - 2 + ((i * 5 + age) % 7) - 3, top - 16 - rise, 4, 3)
    ctx.fillRect(x + 1 + ((i * 5 + age) % 7) - 3, top - 14 - rise, 3, 3)
    ctx.globalAlpha = 1
  }
}

/** One generator on a horn tip, with its lid, its glow and its red arrow. `side` 0 left, 1 right. */
function drawGenerator(ctx: CanvasRenderingContext2D, view: OxView, side: number): void {
  const x = OX_GEN_X[side]
  const left = x - OX_GEN_REACH
  const top = OX_GEN_TOP_Y
  const lit = view.lit[side]
  const open = view.open[side]
  // The lid: folded up behind the body when open (a narrow upright plate, never a floor to land on),
  // lying down along the back edge when shut. A dark generator keeps its lid down.
  if (open) {
    ctx.fillStyle = BRASS
    ctx.fillRect(x - 3, top - 15, 6, 15)
    ctx.fillStyle = BRASS_DARK
    ctx.fillRect(x - 1, top - 14, 2, 13)
  } else {
    ctx.fillStyle = BRASS_DARK
    ctx.fillRect(left + 2, top - 4, OX_GEN_REACH * 2 - 4, 3)
  }
  // The brass body sits on the horn tip: 36 wide, 12 high, top at y 62. Dark and unlit once hit.
  ctx.fillStyle = BRASS_DARK
  ctx.fillRect(left, top, OX_GEN_REACH * 2, 12)
  ctx.fillStyle = lit ? BRASS : DARK_BODY
  ctx.fillRect(left + 1, top + 2, OX_GEN_REACH * 2 - 2, 9)
  // The top edge at y 62 is the brightest, clearest line: the surface a landing keeps.
  ctx.fillStyle = lit ? TOP_LINE : DARK_TOP
  ctx.fillRect(left, top, OX_GEN_REACH * 2, 2)
  if (lit) {
    ctx.fillStyle = BRASS_LIGHT
    ctx.fillRect(left + 4, top + 3, OX_GEN_REACH * 2 - 8, 1)
  }
  // The warm glow while it is open (steady under the wind, flickering as it coasts): never wider than the body.
  if (view.glow[side]) {
    ctx.fillStyle = GLOW
    ctx.globalAlpha = 0.38
    ctx.fillRect(left, top - 16, OX_GEN_REACH * 2, 26)
    ctx.globalAlpha = 0.7
    ctx.fillRect(x - 8, top - 8, 16, 8)
    ctx.globalAlpha = 1
  }
  // The red arrow above it, pointing down: only while the generator is open and lit.
  if (view.arrow[side]) {
    ctx.fillStyle = ARROW
    ctx.fillRect(x - 2, top - 30, 4, 8)
    tri(ctx, ARROW, x - 6, top - 23, x + 6, top - 23, x, top - 16)
  }
  // Dark for the round: a wisp of smoke, so it reads as done at a glance.
  if (!lit) smoke(ctx, x, top, view.frames)
}

/** The six lamps in the floor under the grate; the first `view.lamps` are lit. */
export function drawOxLamps(ctx: CanvasRenderingContext2D, view: OxView): void {
  const w = 7
  const gap = 3
  const total = OX_LAMPS * w + (OX_LAMPS - 1) * gap
  const first = OX_MIDDLE_X - Math.floor(total / 2)
  const y = OX_FLOOR_Y + 2
  for (let i = 0; i < OX_LAMPS; i++) {
    const x = first + i * (w + gap)
    const lit = i < view.lamps
    ctx.fillStyle = '#14140F'
    ctx.fillRect(x - 1, y - 1, w + 2, 6)
    ctx.fillStyle = lit ? LAMP_LIT : LAMP_DARK
    ctx.fillRect(x, y, w, 4)
    if (lit) {
      ctx.fillStyle = GLOW
      ctx.globalAlpha = 0.35
      ctx.fillRect(x - 3, y - 4, w + 6, 12)
      ctx.globalAlpha = 1
    }
  }
}

/** A box drawn in dashes, 2 px on and 2 px off: the hint's outline. */
function dashedBox(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, ink: string): void {
  ctx.fillStyle = ink
  for (let i = 0; i < w; i += 4) {
    ctx.fillRect(x + i, y, Math.min(2, w - i), 2)
    ctx.fillRect(x + i, y + h - 2, Math.min(2, w - i), 2)
  }
  for (let j = 0; j < h; j += 4) {
    ctx.fillRect(x, y + j, 2, Math.min(2, h - j))
    ctx.fillRect(x + w - 2, y + j, 2, Math.min(2, h - j))
  }
}

/**
 * The dashed ride: a dashed Pip jumps at the grate, leaves a dashed Echo that rises in the updraft
 * and is carried by the wind. Plain outline only, so nobody takes it for the real Pip or Echo.
 */
function drawHint(ctx: CanvasRenderingContext2D, view: OxView): void {
  const p = view.hint
  let echoX = OX_MIDDLE_X - 16
  let echoFeet = OX_FLOOR_Y
  let pipFeet = OX_FLOOR_Y
  if (p >= 20 && p < 34) {
    pipFeet = OX_FLOOR_Y - Math.round(70 * Math.sin((Math.PI * (p - 20)) / 14))
  } else if (p >= 34) {
    echoFeet = OX_FLOOR_Y - Math.min(116, (p - 34) * 2)
    if (p > 92) echoX = OX_MIDDLE_X - 16 + view.wind * (p - 92)
    pipFeet = echoFeet
  }
  const pipX = p >= 34 ? echoX + 16 - 6 : OX_MIDDLE_X - 6
  if (p >= 34) dashedBox(ctx, echoX, echoFeet, 32, 4, HINT)
  dashedBox(ctx, pipX, pipFeet - 14, 12, 14, HINT)
}

/**
 * The ox, his horns, the generators, the lever and the lamps, behind the play. `pipX`/`pipY` are Pip's
 * middle: his eyes follow. `reducedMotion` holds the hat jump still.
 */
export function drawOx(ctx: CanvasRenderingContext2D, view: OxView, pipX: number, pipY: number, reducedMotion = false): void {
  // --- body: the blue oilskin, filling the middle of the room behind the play
  ctx.fillStyle = BODY_DARK
  ctx.fillRect(96, 140, 192, 68)
  ctx.fillStyle = BODY
  ctx.fillRect(100, 132, 184, 76)
  ctx.fillStyle = BODY_LIGHT
  ctx.fillRect(112, 136, 20, 72)
  ctx.fillRect(252, 136, 20, 72)
  // the orange collar at his throat
  ctx.fillStyle = COLLAR
  tri(ctx, COLLAR, 168, 132, 192, 160, 216, 132)
  ctx.fillStyle = BODY
  tri(ctx, BODY, 178, 132, 192, 150, 206, 132)

  // --- horns: from the head's sides out to the generator tips
  tri(ctx, HORN, 164, 116, OX_GEN_X[0], OX_GEN_TOP_Y + 8, OX_GEN_X[0], OX_GEN_TOP_Y + 20)
  tri(ctx, HORN, 220, 116, OX_GEN_X[1], OX_GEN_TOP_Y + 8, OX_GEN_X[1], OX_GEN_TOP_Y + 20)
  ctx.fillStyle = HORN_DARK
  ctx.fillRect(OX_GEN_X[0], OX_GEN_TOP_Y + 16, 12, 4)
  ctx.fillRect(OX_GEN_X[1] - 12, OX_GEN_TOP_Y + 16, 12, 4)
  // the band of the horn near the head
  ctx.fillStyle = HORN_DARK
  ctx.fillRect(132, 100, 6, 20)
  ctx.fillRect(246, 100, 6, 20)

  // --- head: dim, so Pip and the Echo read in front of it
  ctx.fillStyle = FACE
  ctx.fillRect(164, 84, 56, 64)
  ctx.fillStyle = FACE_LIGHT
  ctx.fillRect(166, 86, 52, 6)
  // ears
  ctx.fillStyle = FACE
  ctx.fillRect(152, 104, 12, 10)
  ctx.fillRect(220, 104, 12, 10)
  // the hat, jumping on a hit
  const jump = view.hitAge >= 0 && !reducedMotion ? Math.round(8 * Math.sin((Math.PI * view.hitAge) / 18)) : 0
  ctx.fillStyle = HAT
  ctx.fillRect(168, 62 - jump, 48, 18)
  ctx.fillStyle = HAT_DARK
  ctx.fillRect(168, 76 - jump, 48, 4)
  ctx.fillRect(158, 78 - jump, 68, 6)

  // --- eyes follow Pip
  const eyes: readonly (readonly [number, number])[] = [[178, 100], [206, 100]]
  for (const [ex, ey] of eyes) {
    ctx.fillStyle = EYE
    ctx.fillRect(ex, ey, 10, 11)
    const dx = Math.max(-1, Math.min(1, (pipX - (ex + 5)) / 48))
    const dy = Math.max(-1, Math.min(1, (pipY - (ey + 5)) / 60))
    const px = Math.round(ex + 3 + dx * 3)
    const py = Math.round(ey + 3 + dy * 3)
    ctx.fillStyle = PUPIL
    ctx.fillRect(px, py, 4, 4)
  }
  // snout, low and dim
  ctx.fillStyle = SNOUT
  ctx.fillRect(176, 124, 32, 20)
  ctx.fillStyle = FACE
  ctx.fillRect(182, 130, 4, 4)
  ctx.fillRect(198, 130, 4, 4)
  ctx.fillRect(180, 140, 24, 3)

  // --- the lever: a rod from his hand, its knob swinging across 60 f before the wind stops
  const pivotX = 250
  const pivotY = 198
  const reach = 42
  const angle = view.lever * 0.85
  const knobX = Math.round(pivotX + Math.sin(angle) * reach)
  const knobY = Math.round(pivotY - Math.cos(angle) * reach)
  ctx.fillStyle = LEVER_DARK
  ctx.fillRect(pivotX - 5, pivotY - 5, 10, 10)
  // the rod, stepped in 4 px pieces
  ctx.fillStyle = LEVER
  for (let i = 0; i <= 10; i++) {
    const t = i / 10
    ctx.fillRect(Math.round(pivotX + (knobX - pivotX) * t) - 2, Math.round(pivotY + (knobY - pivotY) * t) - 2, 4, 4)
  }
  ctx.fillStyle = KNOB
  ctx.fillRect(knobX - 6, knobY - 6, 12, 12)
  ctx.fillStyle = '#FFB050'
  ctx.fillRect(knobX - 4, knobY - 4, 4, 4)

  // --- the two generators on the horn tips, in front of the horns
  drawGenerator(ctx, view, 0)
  drawGenerator(ctx, view, 1)

  // --- round 1's hint: after 5 s without a hit, a dashed Pip shows the ride once
  if (view.hint >= 0) drawHint(ctx, view)

  // --- round 2's blades at the belt ends: out 45 f (teeth up), warning 45 f (an amber strip on the floor)
  if (view.blade !== null && view.blade !== 'in') {
    const top = OX_FLOOR_Y - OX_BLADE_H
    for (let i = 0; i < OX_BLADE_BOXES.length; i++) {
      const [a, b] = OX_BLADE_BOXES[i]
      if (view.blade === 'warning') {
        ctx.fillStyle = WARN
        ctx.fillRect(a + 2, OX_FLOOR_Y - 3, b - a - 4, 3)
        for (let x = a + 4; x < b - 4; x += 6) ctx.fillRect(x, OX_FLOOR_Y - 6, 2, 3)
        continue
      }
      // The blade: a toothed bar standing 14 px over the floor, its teeth pointing up.
      ctx.fillStyle = BLADE_DARK
      ctx.fillRect(a, OX_FLOOR_Y - 6, b - a, 6)
      ctx.fillStyle = BLADE
      ctx.fillRect(a + 1, OX_FLOOR_Y - 9, b - a - 2, 4)
      for (let x = a + 2; x < b - 4; x += 8) {
        tri(ctx, BLADE, x, OX_FLOOR_Y - 8, x + 4, top, x + 8, OX_FLOOR_Y - 8)
      }
      ctx.fillStyle = BLADE_DARK
      ctx.fillRect(Math.floor((a + b) / 2) - 3, OX_FLOOR_Y - 8, 6, 6)
    }
  }
}
