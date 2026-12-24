// The Stormwright's wind fight in plain shapes: the old ox behind the play, his horns reaching to the
// two generators, the lever that turns the fans, and the six lamps in the floor under the grate. No
// artwork beyond rectangles and triangles — honest blocks the size of the rules' own boxes, so the
// drawing and the fight cannot disagree.
//
// His face is kept dim so Pip and the Echo stand out clearly in front of him. Everything drawn here
// comes from the fight's own view (`oxView`): the lids, the glow, the red arrow, the lever, the lamps
// and the pose are the rules' state, never a second clock.

import type { OxView } from '../boss/ox.ts'
import {
  OX_BLADE_BOXES,
  OX_BLADE_H,
  OX_BLOW_F,
  OX_CYCLE_F,
  OX_FLOOR_Y,
  OX_GEN_REACH,
  OX_GEN_TOP_Y,
  OX_GEN_X,
  OX_HINT_CAST_FEET_Y,
  OX_HINT_CAST_P,
  OX_HINT_JUMP_F,
  OX_HINT_LEAP_DRIFT,
  OX_HINT_WIND_P,
  OX_LAMPS,
  OX_LEVER_F,
  OX_MIDDLE_X,
  OX_RIDE_TOP_Y,
  OX_ROOM_W,
} from '../boss/ox.ts'

const BODY = '#1E566A'
const BODY_DARK = '#153F4F'
const BODY_LIGHT = '#2A7188'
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
const LAMP_DARK = '#5C4B26'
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

/** A burst of rays around a point: the hit's warm flash or the clang's cool one. */
function burst(ctx: CanvasRenderingContext2D, cx: number, cy: number, age: number, reach0: number, ink: string, core: string): void {
  if (age < 0 || age >= 14) return
  const reach = reach0 + age * 2
  const rays: readonly (readonly [number, number])[] = [
    [0, -1],
    [0, 1],
    [-1, 0],
    [1, 0],
    [-0.707, -0.707],
    [0.707, -0.707],
    [-0.707, 0.707],
    [0.707, 0.707],
  ]
  for (const [dx, dy] of rays) {
    ctx.fillStyle = ink
    for (let r = reach - 12; r <= reach; r += 4) {
      if (r < 6) continue
      ctx.fillRect(Math.round(cx + dx * r) - 2, Math.round(cy + dy * r) - 2, 4, 4)
    }
  }
  ctx.fillStyle = core
  ctx.fillRect(cx - 6, cy - 6, 12, 12)
  ctx.fillStyle = ink
  ctx.fillRect(cx - 3, cy - 3, 6, 6)
}

/** One generator on a horn tip, with its lid, its glow and its red arrow. `side` 0 left, 1 right. */
function drawGenerator(ctx: CanvasRenderingContext2D, view: OxView, side: number): void {
  const x = OX_GEN_X[side]
  const left = x - OX_GEN_REACH
  const top = OX_GEN_TOP_Y
  const lit = view.lit[side]
  const open = view.open[side]
  // The lid: standing wide open behind the body (a 36 px brass panel, clearly raised, with the warm
  // inside showing) when the wind opens it; lying flush as a thin dark strip when shut. A dark
  // generator keeps its lid down. It is never a floor to land on: the landing surface is the body's
  // top edge at y 62.
  if (open) {
    ctx.fillStyle = BRASS_DARK
    ctx.fillRect(left, top - 16, OX_GEN_REACH * 2, 14)
    ctx.fillStyle = BRASS_LIGHT
    ctx.fillRect(left + 2, top - 14, OX_GEN_REACH * 2 - 4, 10)
    ctx.fillStyle = BRASS
    ctx.fillRect(left + 4, top - 12, OX_GEN_REACH * 2 - 8, 2)
    ctx.fillStyle = GLOW
    ctx.globalAlpha = 0.85
    ctx.fillRect(left + 6, top - 9, OX_GEN_REACH * 2 - 12, 5)
    ctx.globalAlpha = 1
  } else {
    ctx.fillStyle = BRASS_DARK
    ctx.fillRect(left + 1, top - 3, OX_GEN_REACH * 2 - 2, 3)
    ctx.fillStyle = lit ? BRASS : DARK_TOP
    ctx.fillRect(left + 3, top - 3, OX_GEN_REACH * 2 - 6, 1)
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
  // The warm glow while it is open (steady under the wind, flickering as it coasts).
  if (view.glow[side]) {
    ctx.fillStyle = GLOW
    ctx.globalAlpha = 0.4
    ctx.fillRect(left - 2, top - 18, OX_GEN_REACH * 2 + 4, 30)
    ctx.globalAlpha = 0.75
    ctx.fillRect(x - 10, top - 7, 20, 7)
    ctx.globalAlpha = 1
  }
  // The red arrow above the open lid, pointing down: only while the generator is open and lit.
  if (view.arrow[side]) {
    ctx.fillStyle = ARROW
    ctx.fillRect(x - 2, top - 46, 4, 8)
    tri(ctx, ARROW, x - 6, top - 39, x + 6, top - 39, x, top - 32)
  }
  // Dark for the round: a wisp of smoke, so it reads as done at a glance.
  if (!lit) smoke(ctx, x, top, view.frames)
  // A hit: a warm burst on the generator that was hit, on top of everything it drew. A clang: a
  // cool white burst on the one that refused the landing. Both unmistakable at a glance.
  if (view.hitAge >= 0 && view.hitSide === side) burst(ctx, x, top - 2, view.hitAge, 18, TOP_LINE, GLOW)
  if (view.clangAge >= 0 && view.clangSide === side) burst(ctx, x, top - 2, view.clangAge, 14, '#E8F4FF', BLADE)
}

/** The six lamps in the floor under the grate; the first `view.lamps` are lit. */
export function drawOxLamps(ctx: CanvasRenderingContext2D, view: OxView): void {
  const w = 9
  const gap = 3
  const total = OX_LAMPS * w + (OX_LAMPS - 1) * gap
  const first = OX_MIDDLE_X - Math.floor(total / 2)
  const y = OX_FLOOR_Y + 1
  for (let i = 0; i < OX_LAMPS; i++) {
    const x = first + i * (w + gap)
    const lit = i < view.lamps
    // A lamp, not a block: a dark brass housing with a rim and a lens; the unlit lens is a dim amber
    // glass, the lit one warm yellow with a glow and a white-hot middle.
    ctx.fillStyle = '#14140F'
    ctx.fillRect(x - 1, y - 1, w + 2, 8)
    ctx.fillStyle = BRASS_DARK
    ctx.fillRect(x, y, w, 6)
    ctx.fillStyle = BRASS
    ctx.fillRect(x, y, w, 1)
    ctx.fillStyle = lit ? LAMP_LIT : LAMP_DARK
    ctx.fillRect(x + 1, y + 2, w - 2, 3)
    if (lit) {
      ctx.fillStyle = GLOW
      ctx.globalAlpha = 0.4
      ctx.fillRect(x - 3, y - 3, w + 6, 13)
      ctx.globalAlpha = 1
      ctx.fillStyle = TOP_LINE
      ctx.fillRect(x + 3, y + 2, 3, 2)
    }
  }
}

/** A box drawn in dashes, 3 px on and 2 px off, with a dark rim so it reads on the wind and the ox alike. */
function dashedBox(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, ink: string): void {
  const dashes: [number, number, number, number][] = []
  for (let i = 0; i < w; i += 5) {
    dashes.push([x + i, y, Math.min(3, w - i), 2])
    dashes.push([x + i, y + h - 2, Math.min(3, w - i), 2])
  }
  for (let j = 0; j < h; j += 5) {
    dashes.push([x, y + j, 2, Math.min(3, h - j)])
    dashes.push([x + w - 2, y + j, 2, Math.min(3, h - j)])
  }
  ctx.fillStyle = '#0B2530'
  for (const [dx, dy, dw, dh] of dashes) ctx.fillRect(dx - 1, dy - 1, dw + 2, dh + 2)
  ctx.fillStyle = ink
  for (const [dx, dy, dw, dh] of dashes) ctx.fillRect(dx, dy, dw, dh)
}

/** The dashed ride's start place: Pip's middle at the room's spawn on the grate (x 176..188). */
const HINT_START_MID = 182

/** A small keycap with the Echo key's C, shown beside the dashed Pip at the jump apex. */
function cMark(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  ctx.fillStyle = '#0B2530'
  ctx.fillRect(x - 1, y - 1, 13, 13)
  ctx.fillStyle = HINT
  ctx.fillRect(x, y, 11, 11)
  ctx.fillStyle = '#0B2530'
  // a pixel C, open on the right
  ctx.fillRect(x + 3, y + 2, 5, 2)
  ctx.fillRect(x + 2, y + 3, 2, 5)
  ctx.fillRect(x + 3, y + 7, 5, 2)
}

/**
 * The dashed ride shown after 5 s without a hit in round 1, and again every 5 s without a hit: a
 * dashed Pip jumps at the grate to the jump apex, and there the C mark shows the cast — held long
 * enough to copy — then the Echo is left at the apex, rides it up into the fans' air, is carried by
 * the new wind to the open generator and leaps onto it. It starts at the lever's swing, so the ride
 * it shows is the ride that works against this wind: the Echo reaches the top while the old wind
 * still blows, waits out the still time, then drifts with the new wind to the generator it opens,
 * and the leap lands on it. Plain dashes only, drawn in front of the wind and behind Pip, so nobody
 * takes it for the real Pip or Echo.
 */
export function drawOxHint(ctx: CanvasRenderingContext2D, view: OxView): void {
  const p = view.hint
  if (p < 0) return
  const startCycle = (((view.frames - p) % OX_CYCLE_F) + OX_CYCLE_F) % OX_CYCLE_F
  const dir: 1 | -1 = startCycle === OX_BLOW_F - OX_LEVER_F ? -1 : 1
  const genX = OX_GEN_X[dir === -1 ? 0 : 1]
  const leapMid = genX - dir * OX_HINT_LEAP_DRIFT
  const leapP = OX_HINT_WIND_P + Math.abs(leapMid - HINT_START_MID)
  let feet = OX_FLOOR_Y
  let mid = HINT_START_MID
  let echoX = HINT_START_MID - 16
  let echoTop = OX_HINT_CAST_FEET_Y
  let echoShown = false
  let showC = false
  if (p < OX_HINT_JUMP_F) {
    // The jump on the grate, held to the top: rises to the jump apex by the cast.
    const t = p / OX_HINT_JUMP_F
    feet = OX_FLOOR_Y - (OX_FLOOR_Y - OX_HINT_CAST_FEET_Y) * (1 - (1 - t) * (1 - t))
  } else if (p < OX_HINT_CAST_P) {
    // At the jump apex: the C mark shows the cast there, held long enough to copy.
    feet = OX_HINT_CAST_FEET_Y
    showC = true
  } else {
    echoShown = true
    if (p < OX_HINT_WIND_P) {
      // The Echo rises at the room's own lift to the top of the updraft, then waits for the new wind.
      echoTop = Math.max(OX_RIDE_TOP_Y, OX_HINT_CAST_FEET_Y - (p - OX_HINT_CAST_P) * view.echoRise)
      feet = echoTop
    } else if (p < leapP) {
      echoTop = OX_RIDE_TOP_Y
      echoX = HINT_START_MID - 16 + dir * (p - OX_HINT_WIND_P)
      mid = echoX + 16
      feet = echoTop
    } else {
      const t = p - leapP
      echoTop = OX_RIDE_TOP_Y
      echoX = Math.max(16, Math.min(OX_ROOM_W - 16 - 32, HINT_START_MID - 16 + dir * (p - OX_HINT_WIND_P)))
      // The leap: jump held, then the fall; the Echo's drift carries him on the jump frame.
      const apex = 26.67
      const rise = t <= apex ? 5 * t - 0.5 * 0.1875 * t * t : 66.67
      const fall = t <= apex ? 0 : 0.5 * 0.375 * (t - apex) * (t - apex)
      feet = Math.min(OX_GEN_TOP_Y, OX_RIDE_TOP_Y - rise + fall)
      let dx = 0
      for (let k = 0; k < t && k < 17; k++) dx += Math.max(0, 1 - 0.0625 * k)
      mid = leapMid + dir * dx
    }
  }
  if (echoShown) dashedBox(ctx, echoX, echoTop, 32, 4, HINT)
  dashedBox(ctx, Math.round(mid) - 6, Math.round(feet) - 14, 12, 14, HINT)
  if (showC) cMark(ctx, Math.round(mid) + 10, Math.round(feet) - 30)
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
  // a quiet collar at his throat: a flat dark band, not orange, not lit and not pointing down, so
  // nobody takes it for a nozzle or a target — the two generators up on the horns are the targets
  ctx.fillStyle = BODY_DARK
  ctx.fillRect(168, 132, 48, 5)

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
  // the hat, jumping on a hit; on the hit he squeezes his eyes shut and opens his mouth (the yelp)
  const yelping = view.hitAge >= 0
  const jump = yelping && !reducedMotion ? Math.round(14 * Math.sin((Math.PI * view.hitAge) / 18)) : 0
  ctx.fillStyle = HAT
  ctx.fillRect(168, 62 - jump, 48, 18)
  ctx.fillStyle = HAT_DARK
  ctx.fillRect(168, 76 - jump, 48, 4)
  ctx.fillRect(158, 78 - jump, 68, 6)

  // --- eyes follow Pip (shut in a yelp on a hit)
  const eyes: readonly (readonly [number, number])[] = [[178, 100], [206, 100]]
  for (const [ex, ey] of eyes) {
    if (yelping) {
      ctx.fillStyle = EYE
      ctx.fillRect(ex, ey + 3, 10, 5)
      ctx.fillStyle = PUPIL
      ctx.fillRect(ex + 1, ey + 5, 8, 2)
      continue
    }
    ctx.fillStyle = EYE
    ctx.fillRect(ex, ey, 10, 11)
    const dx = Math.max(-1, Math.min(1, (pipX - (ex + 5)) / 48))
    const dy = Math.max(-1, Math.min(1, (pipY - (ey + 5)) / 60))
    const px = Math.round(ex + 3 + dx * 3)
    const py = Math.round(ey + 3 + dy * 3)
    ctx.fillStyle = PUPIL
    ctx.fillRect(px, py, 4, 4)
  }
  // snout, low and dim; the mouth opens on a hit
  ctx.fillStyle = SNOUT
  ctx.fillRect(176, 124, 32, 20)
  ctx.fillStyle = FACE
  ctx.fillRect(182, 130, 4, 4)
  ctx.fillRect(198, 130, 4, 4)
  if (yelping) {
    ctx.fillStyle = '#1B1720'
    ctx.fillRect(184, 137, 16, 7)
    ctx.fillStyle = HAT_DARK
    ctx.fillRect(188, 142, 8, 2)
  } else {
    ctx.fillRect(180, 140, 24, 3)
  }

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
