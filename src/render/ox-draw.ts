// The Stormwright's wind fight on screen: the old ox behind the play, his horns with the two generators, the lever
// that turns the fans, and the six lamps in the floor under the grate. His parts are painted once
// (`art/ox.ts`) and moved here.
//
// Everything drawn here comes from the fight's own view (`oxView`): the lids, the glow, the red arrow, the lever,
// the lamps and every pose are the rules' state, never a second clock. What a landing counts on (the two
// generators) is still drawn at the size of the rules' own boxes and never moves.

import type { OxView } from '../boss/ox.ts'
import type { OxLiveView } from '../boss/ox-show.ts'
import {
  OX_BLADE_BOXES,
  OX_BLADE_H,
  OX_BLADE_PERIOD_F,
  OX_BLOW_F,
  OX_CYCLE_F,
  OX_FLOOR_Y,
  OX_GEN_REACH,
  OX_GEN_TOP_Y,
  OX_GEN_X,
  OX_HALF_F,
  OX_HINT_CAST_FEET_Y,
  OX_HINT_CAST_P,
  OX_HINT_JUMP_F,
  OX_HINT_LEAP_DRIFT,
  OX_HINT_WIND_P,
  OX_HIT_POSE_F,
  OX_LAMPS,
  OX_LEVER_F,
  OX_LOOK_F,
  OX_MIDDLE_X,
  OX_PULL_F,
  OX_RIDE_TOP_Y,
  OX_ROOM_W,
  OX_SLAM_BLOW_F,
  OX_SLAM_H,
  OX_SLAM_HALF_W,
  OX_SLAM_HEADS_UP_F,
  OX_SLAM_R1_WINDUP,
  OX_SLAM_R2_WINDUP,
  OX_SLAM_R3_WINDUP,
  OX_SLAM_TOP_Y,
  OX_SLAM_WINDUP_F,
  OX_STRIP_FROM_F,
  OX_STRIP_TO_F,
  OX_STRIP_X0,
  OX_STRIP_X1,
  OX_STRIP_Y0,
  OX_STRIP_Y1,
} from '../boss/ox.ts'
import { PIP_SMALL } from './art/pip.ts'
import {
  OX_EYES,
  OX_EYES_OPEN,
  OX_INK,
  OX_LEVER_LEN,
  OX_LEVER_TILT,
  OX_NOSE,
  OX_PIVOT,
  OX_SHOULDERS,
  oxArms,
  oxBody,
  oxFreeArms,
  oxHat,
  oxHead,
  oxHorn,
  oxLeverArm,
  oxSlamArm,
  type OxMood,
} from './art/ox.ts'
import { OxSheet } from './art/ox-sheet.ts'
import { drawOxEnding, drawOxMorning, oxLampBurns } from './ox-ending.ts'
import { drawOxEntrance, drawOxNight } from './ox-entrance.ts'
import { FONT, GLYPH_GAP, GLYPH_H, GLYPH_W, textWidth } from './art/font.ts'

const BODY_DARK = '#153F4F'
const BODY_LIGHT = '#2A7188'
const EYE = '#D6E2DC'
const PUPIL = '#1B1720'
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
const KNOB = '#F07A2A'
/** An unlit lamp: cold glass, its rim, its shine and the dark wire in it, on the bracket's iron. */
const LAMP_DARK = '#5F7F8E'
const LAMP_RIM = '#2E4A5A'
const LAMP_SHINE = '#D3E6E8'
const LAMP_WIRE = '#14273A'
const LAMP_BED = '#0F2530'
const LAMP_LIT = '#FFD27A'
/** The steam of round 3's haul. */
const STEAM = '#E8E4DC'
const STEAM_SHADE = '#AFC3C8'
/** The aimed fist slam's floor band: its dark shadow and hatch, its warn edge, its bright shock and white-hot core. */
const SLAM_SHADE = '#06161F'
const SLAM_HATCH = '#0D2B3A'
const SLAM_EDGE = '#FF5A2A'
const SLAM_SHOCK = '#FFE45C'
const SLAM_CORE = '#FFFFFF'
/** Round 3's strip edge: white, so it stands off his hat, his face, the horns, the updraft and the dark hall alike. */
const STRIP_EDGE = '#FFFFFF'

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

/** A landing on a shut or dark box: two short cold arcs either side of it, as from a struck pot, and chips of paint that fall. */
function clang(ctx: CanvasRenderingContext2D, x: number, top: number, age: number): void {
  if (age >= 14) return
  const out = OX_GEN_REACH + 3 + Math.floor(age / 2)
  ctx.globalAlpha = age < 8 ? 1 : (14 - age) / 6
  for (const d of [-1, 1] as const) {
    for (let k = 0; k < 2; k++) {
      const at = x + d * (out + k * 5)
      const h = 4 + k * 2
      ctx.fillStyle = k === 0 ? '#E8F4FF' : BLADE
      ctx.fillRect(at - 1, top + 5 - h, 2, 2 * h)
      ctx.fillRect(at - 1 - d * 2, top + 3 - h, 2, 2)
      ctx.fillRect(at - 1 - d * 2, top + 5 + h, 2, 2)
    }
    ctx.fillStyle = BLADE_DARK
    ctx.fillRect(Math.round(x + d * (8 + age * 0.9)), Math.round(top - 4 - age * 0.8 + 0.16 * age * age), 3, 2)
  }
  ctx.globalAlpha = 1
}

/** One generator on a horn tip, with its lid, its glow and its red arrow. `side` 0 left, 1 right. */
export function drawGenerator(ctx: CanvasRenderingContext2D, view: OxView, side: number): void {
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
    // Two hinges hold it up.
    ctx.fillStyle = OX_INK.line
    ctx.fillRect(left + 3, top - 3, 5, 3)
    ctx.fillRect(left + OX_GEN_REACH * 2 - 8, top - 3, 5, 3)
    ctx.fillRect(left - 1, top - 17, OX_GEN_REACH * 2 + 2, 16)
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
  // Its housing: a dark foot and sides, a shaded belly, rivets, and the round window of the coil in the middle.
  const w = OX_GEN_REACH * 2
  ctx.fillStyle = OX_INK.line
  ctx.fillRect(left, top + 11, w, 1)
  ctx.fillRect(left, top + 2, 1, 10)
  ctx.fillRect(left + w - 1, top + 2, 1, 10)
  ctx.fillStyle = lit ? BRASS_DARK : '#262723'
  ctx.fillRect(left + 1, top + 8, w - 2, 3)
  ctx.fillStyle = lit ? BRASS_LIGHT : '#55554C'
  ctx.fillRect(left + 1, top + 3, w - 2, 1)
  for (const at of [3, 7, w - 9, w - 5]) ctx.fillRect(left + at, top + 6, 2, 2)
  ctx.fillStyle = OX_INK.line
  ctx.fillRect(x - 6, top + 4, 12, 7)
  ctx.fillRect(x - 4, top + 3, 8, 8)
  ctx.fillStyle = !lit ? '#1B2A33' : open ? GLOW : '#A4531F'
  ctx.fillRect(x - 5, top + 5, 10, 5)
  ctx.fillRect(x - 3, top + 4, 6, 6)
  ctx.fillStyle = !lit ? '#33424B' : open ? '#FFF8DC' : '#D98A44'
  for (let k = -4; k <= 2; k += 3) ctx.fillRect(x + k, top + 5, 1, 4)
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
  // A hit: a warm star on the generator that was hit, on top of everything it drew. A clang is no star at all:
  // the box only rings, cold and small.
  if (view.hitAge >= 0 && view.hitSide === side) burst(ctx, x, top - 2, view.hitAge, 18, TOP_LINE, GLOW)
  if (view.clangAge >= 0 && view.clangSide === side) clang(ctx, x, top, view.clangAge)
}

const LAMP = { w: 9, gap: 4 } as const
const LAMP_LIGHT_H = 16

/**
 * The six lamps under the grate; the first `view.lamps` are lit. Off, each is a cold grey glass bulb with a dark wire,
 * in a brass socket on a bracket; lit, its glass is warm and its light stands over the floor, where the eye that
 * watches the top of the picture still catches it.
 */
export function drawOxLamps(ctx: CanvasRenderingContext2D, view: OxView): void {
  const { w, gap } = LAMP
  const first = OX_MIDDLE_X - Math.floor((OX_LAMPS * w + (OX_LAMPS - 1) * gap) / 2)
  const y = OX_FLOOR_Y + 1
  // The bracket all six stand on, under the floor's bright line.
  ctx.fillStyle = LAMP_BED
  ctx.fillRect(first - 5, y, OX_LAMPS * (w + gap) - gap + 10, 13)
  ctx.fillStyle = DRIVE.lit
  ctx.fillRect(first - 4, y + 11, OX_LAMPS * (w + gap) - gap + 8, 1)
  for (let i = 0; i < OX_LAMPS; i++) {
    const x = first + i * (w + gap)
    const lit = i < view.lamps && (view.ending === undefined || oxLampBurns(i, view.ending))
    // The lamp a hit has just lit flares up.
    const fresh = lit && view.hitAge >= 0 && i === view.lamps - 1 ? 1 - view.hitAge / OX_HIT_POSE_F : 0
    if (lit) {
      ctx.fillStyle = GLOW
      for (const [grow, up, alpha] of [[4, LAMP_LIGHT_H, 0.12], [2, LAMP_LIGHT_H - 5, 0.16], [0, LAMP_LIGHT_H - 9, 0.22]] as const) {
        ctx.globalAlpha = Math.min(1, alpha * (1 + 2 * fresh))
        const rise = up + Math.round(18 * fresh)
        ctx.fillRect(x - grow, y - rise, w + 2 * grow, rise + 8)
      }
      ctx.globalAlpha = 1
    }
    // The glass: round at the top, with the wire or the light in it.
    ctx.fillStyle = lit ? '#C98A2E' : LAMP_RIM
    ctx.fillRect(x + 1, y, w - 2, 1)
    ctx.fillRect(x, y + 1, w, 5)
    ctx.fillStyle = lit ? LAMP_LIT : LAMP_DARK
    ctx.fillRect(x + 2, y + 1, w - 4, 1)
    ctx.fillRect(x + 1, y + 2, w - 2, 3)
    if (lit) {
      ctx.fillStyle = '#FFF8DC'
      ctx.fillRect(x + 3, y + 1, 3, 3)
    } else {
      ctx.fillStyle = LAMP_WIRE
      ctx.fillRect(x + 3, y + 3, 1, 2)
      ctx.fillRect(x + 4, y + 2, 1, 1)
      ctx.fillRect(x + 5, y + 3, 1, 2)
      ctx.fillStyle = LAMP_SHINE
      ctx.fillRect(x + 2, y + 1, 1, 2)
    }
    // The socket.
    ctx.fillStyle = BRASS
    ctx.fillRect(x + 1, y + 6, w - 2, 2)
    ctx.fillStyle = BRASS_DARK
    ctx.fillRect(x + 1, y + 8, w - 2, 1)
    ctx.fillRect(x + 2, y + 9, w - 4, 2)
  }
  if (view.entrance !== undefined) drawOxNight(ctx, view.entrance)
  if (view.ending !== undefined) drawOxMorning(ctx, view.ending)
}

/** The dark rim behind the hint's dashes, so they read on the wind and the ox alike. */
const HINT_RIM = '#0B2530'

/**
 * The hint's Pip: Pip's own 16 x 16 shape (`PIP_SMALL`), drawn as a dark silhouette with a cyan 2 x 2
 * dash in every other 2 x 2 block, so it reads as the player — ears, hat, body and feet — and not as
 * a reticle. `mid` is his middle x, `feet` his feet y (the mask's bottom row).
 */
function hintPip(ctx: CanvasRenderingContext2D, mid: number, feet: number, pose: 'jump' | 'idle'): void {
  const mask = PIP_SMALL[pose][0]
  const left = Math.round(mid) - 8
  const top = Math.round(feet) - mask.length
  ctx.fillStyle = HINT_RIM
  for (let y = 0; y < mask.length; y++) {
    for (let x = 0; x < mask[y].length; x++) {
      if (mask[y][x] !== '.') ctx.fillRect(left + x - 1, top + y - 1, 3, 3)
    }
  }
  ctx.fillStyle = HINT
  for (let y = 0; y < mask.length; y++) {
    for (let x = 0; x < mask[y].length; x++) {
      if (mask[y][x] !== '.' && ((x >> 1) + (y >> 1)) % 2 === 0) ctx.fillRect(left + x, top + y, 1, 1)
    }
  }
}

/**
 * The hint's Echo: the game's Echo box, 32 x 4, drawn as the game draws its platform — a dark rim, a
 * bright top line and a cyan body — in the hint colour. Solid, unlike the dashed Pip, so the player
 * sees which one is the Echo he stands on.
 */
function hintEcho(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  ctx.fillStyle = HINT_RIM
  ctx.fillRect(x - 1, y - 1, 34, 6)
  ctx.fillStyle = HINT
  ctx.fillRect(x, y, 32, 1)
  ctx.fillStyle = '#E8F8FF'
  ctx.fillRect(x + 1, y + 1, 30, 1)
  ctx.fillStyle = HINT
  ctx.fillRect(x + 1, y + 2, 30, 1)
  ctx.fillRect(x, y + 3, 32, 1)
  ctx.fillStyle = HINT_RIM
  ctx.fillRect(x, y + 1, 1, 2)
  ctx.fillRect(x + 31, y + 1, 1, 2)
}

/** The dashed ride's start place: Pip's middle at the room's spawn on the grate (x 176..188). */
const HINT_START_MID = 182

/** A small keycap with the Echo key's C, shown beside the dashed Pip at the jump apex. */
function cMark(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  ctx.fillStyle = HINT_RIM
  ctx.fillRect(x - 1, y - 1, 13, 13)
  ctx.fillStyle = HINT
  ctx.fillRect(x, y, 11, 11)
  ctx.fillStyle = HINT_RIM
  // a pixel C, open on the right
  ctx.fillRect(x + 3, y + 2, 5, 2)
  ctx.fillRect(x + 2, y + 3, 2, 5)
  ctx.fillRect(x + 3, y + 7, 5, 2)
}

// --- Round 3's hop hint: the dashed Pip hops over the steam strip ---------------------------------

/** The dashed Pip stands on his ghost at the ride height, this far either side of the frame's middle. */
const HOP_SIDE_PX = 32
/** The take-off: the lever's pull, the 20th of the warning frame's 43 frames (19 frames after its first). */
const HOP_TAKEOFF_P = OX_LOOK_F - 1
/** The held jump's apex, frames after take-off, and its height: the round 1 hint's leap. */
const HOP_APEX_F = 26.67
const HOP_APEX_PX = 66.67

/**
 * The round-3 hop hint's memory. Presentation only: the fight's rules never read it, and it follows
 * the views the room draws in order. The hint shows until the first steam haul has been cleared,
 * and comes back after a steam death; leaving round 3 (a retry, a new visit) forgets it.
 */
let hopCleared = false
let hopInHaul = false
let hopSawBlow = false
/** The frame's side the dashed Pip stands on, latched when a haul's warning starts, clear of the real Pip. */
let hopMid = OX_MIDDLE_X + HOP_SIDE_PX

function forgetHop(): void {
  hopCleared = false
  hopInHaul = false
  hopSawBlow = false
}

/** Follow round 3's views: a haul's steam blow ended without the death record is cleared; the death record brings the hint back. */
function trackHop(view: OxView): void {
  if (view.pausing || view.defeated || view.entrance !== undefined || view.ending !== undefined) {
    forgetHop()
    return
  }
  // The killing steam's one-step record: the blow's strip with the pull already cleared.
  if (view.strip === 'blow' && view.pull < 0) {
    forgetHop()
    return
  }
  if (view.looking || view.pull >= 0) {
    if (!hopInHaul) {
      // A new warning frame: the dashed Pip stands on the side of the frame away from the real Echo,
      // so the real Pip never hides him; the side stays put while the Echo drifts.
      hopMid = (view.following ? view.echoX : OX_MIDDLE_X) <= OX_MIDDLE_X ? OX_MIDDLE_X + HOP_SIDE_PX : OX_MIDDLE_X - HOP_SIDE_PX
    }
    hopInHaul = true
    if (view.strip === 'blow') hopSawBlow = true
    return
  }
  if (hopInHaul) {
    // The haul is over and no death record came: its steam blow was cleared.
    if (hopSawBlow || view.answered) hopCleared = true
    hopInHaul = false
    hopSawBlow = false
  }
}

/** Frames from the warning frame's first shown frame (0) to its blow's last frame; -1 when no warning frame shows. */
function hopFrame(view: OxView): number {
  if (view.looking) return view.look - 1
  if (view.pull >= 0) return OX_LOOK_F - 1 + view.pull
  return -1
}

/**
 * Round 3's steam hint: while the warning frame shows, a dashed Pip — round 1's hint Pip, in its
 * hint colour and dark rim — stands on his ghost at the ride height inside the frame, then hops
 * over it on the real held jump: he takes off as the ox pulls the lever (the frame's 20th frame)
 * and is at his apex above the strip while the steam blows. It shows until the first steam haul
 * has been cleared, and again after a steam death. Under reduced motion the hop is shown as two
 * still pictures: standing while the ox looks, and at the apex from the pull on, so the moment he
 * takes off still reads.
 */
export function drawSteamHop(ctx: CanvasRenderingContext2D, view: OxView, reducedMotion = false): void {
  trackHop(view)
  const p = hopFrame(view)
  if (p < 0 || hopCleared) return
  const t = p - HOP_TAKEOFF_P
  let feet = OX_RIDE_TOP_Y
  let pose: 'jump' | 'idle' = 'idle'
  if (t >= 0) {
    if (reducedMotion) {
      feet = OX_RIDE_TOP_Y - HOP_APEX_PX
    } else {
      // The held jump, as round 1's hint leaps: up on the held gravity to the apex, then the fall.
      const rise = t <= HOP_APEX_F ? 5 * t - 0.5 * 0.1875 * t * t : HOP_APEX_PX
      const fall = t <= HOP_APEX_F ? 0 : 0.5 * 0.375 * (t - HOP_APEX_F) * (t - HOP_APEX_F)
      feet = OX_RIDE_TOP_Y - rise + fall
    }
    pose = 'jump'
  }
  hintPip(ctx, hopMid, feet, pose)
}

/**
 * The dashed ride shown after 5 s without a hit in round 1, and again every 5 s without a hit: a
 * dashed Pip (Pip's own shape) jumps at the grate to the jump apex, and there the C mark shows the
 * cast — held long enough to copy — then an Echo, drawn as the game's 32 x 4 Echo box, appears under
 * him and he rides it up into the fans' air, is carried by the new wind to the open generator and
 * leaps onto it. It starts at the lever's swing, so the ride it shows is the ride that works against
 * this wind: the Echo reaches the top while the old wind still blows, waits out the still time, then
 * drifts with the new wind to the generator it opens, and the leap lands on it. Drawn in front of the
 * wind and behind Pip, so nobody takes it for the real Pip or Echo. In round 3 it is the steam hop
 * (`drawSteamHop`) instead.
 */
export function drawOxHint(ctx: CanvasRenderingContext2D, view: OxView, reducedMotion = false): void {
  if (view.round === 3) {
    drawSteamHop(ctx, view, reducedMotion)
    return
  }
  forgetHop()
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
  let pose: 'jump' | 'idle' = 'jump'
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
      pose = 'idle'
    } else if (p < leapP) {
      echoTop = OX_RIDE_TOP_Y
      echoX = HINT_START_MID - 16 + dir * (p - OX_HINT_WIND_P)
      mid = echoX + 16
      feet = echoTop
      pose = 'idle'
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
  if (echoShown) hintEcho(ctx, echoX, echoTop)
  hintPip(ctx, mid, feet, pose)
  if (showC) cMark(ctx, Math.round(mid) + 10, Math.round(feet) - 30)
}

/** The two wall fans the lever turns: the Tempest Works wheels of this room (col 0.6 / 22.4, row 5.0). */
const FAN_HUBS: readonly (readonly [number, number])[] = [
  [10, 80],
  [358, 80],
]
/** The post beside each fan, down which its drive shaft runs. */
const SHAFT_X = [24, 360] as const
const SHAFT_TOP = 100
const DRIVE = { edge: '#14273A', dark: '#1F3A4D', mid: '#2B4959', lit: '#456E7E' } as const

/**
 * How the lever turns the fans: a shaft runs down the post beside each fan, and a chain along the foot of the wall
 * joins both to the lever. It lies in the wall's own dark tones, so nobody stands on it or shies from it; its
 * thread and its links move only while the lever does.
 */
function drawDrive(ctx: CanvasRenderingContext2D, lever: number): void {
  const turn = (((Math.round(lever * 20) % 8) + 8) % 8)
  for (const x of SHAFT_X) {
    ctx.fillStyle = DRIVE.edge
    ctx.fillRect(x - 4, SHAFT_TOP, 8, OX_FLOOR_Y - SHAFT_TOP)
    ctx.fillStyle = DRIVE.mid
    ctx.fillRect(x - 3, SHAFT_TOP, 6, OX_FLOOR_Y - SHAFT_TOP)
    ctx.fillStyle = DRIVE.lit
    for (let y = SHAFT_TOP + turn; y < OX_FLOOR_Y - 12; y += 8) {
      ctx.fillRect(x - 3, y + 2, 2, 2)
      ctx.fillRect(x - 1, y + 1, 2, 2)
      ctx.fillRect(x + 1, y, 2, 2)
    }
    for (const y of [SHAFT_TOP + 8, 150, OX_FLOOR_Y - 11]) {
      const foot = y > 190 ? 11 : 5
      ctx.fillStyle = DRIVE.edge
      ctx.fillRect(x - 7, y, 14, foot)
      ctx.fillStyle = DRIVE.dark
      ctx.fillRect(x - 6, y + 1, 12, foot - 2)
    }
  }
  // The chain at the foot of the wall.
  ctx.fillStyle = DRIVE.edge
  ctx.fillRect(SHAFT_X[0] + 7, OX_FLOOR_Y - 5, SHAFT_X[1] - SHAFT_X[0] - 14, 5)
  ctx.fillStyle = DRIVE.mid
  for (let x = SHAFT_X[0] + 8 + turn; x < SHAFT_X[1] - 11; x += 8) ctx.fillRect(x, OX_FLOOR_Y - 4, 4, 2)
  // Each fan's hub, the same orange as the lever's knob: one machine.
  for (const [fx, fy] of FAN_HUBS) {
    ctx.fillStyle = HINT_RIM
    ctx.fillRect(fx - 4, fy - 4, 8, 8)
    ctx.fillStyle = KNOB
    ctx.fillRect(fx - 3, fy - 3, 6, 6)
    ctx.fillStyle = '#FFB050'
    ctx.fillRect(fx - 2, fy - 2, 2, 2)
  }
}

// ---------------------------------------------------------------------------------------------------
// His parts, painted once
// ---------------------------------------------------------------------------------------------------

export interface Baked {
  readonly sheet: OxSheet
  readonly canvas: HTMLCanvasElement | null
}
/** Every picture of him that has been shown, by its name and its place. There are a few hundred small ones at most. */
const BAKED = new Map<number, Baked>()

function bake(sheet: OxSheet): Baked {
  // Without a page (the tests) the pixels themselves are drawn, row by row.
  if (typeof document === 'undefined') return { sheet, canvas: null }
  const canvas = document.createElement('canvas')
  canvas.width = sheet.w
  canvas.height = sheet.h
  const ctx = canvas.getContext('2d')
  if (ctx === null) throw new Error('no 2d context')
  const image = ctx.createImageData(sheet.w, sheet.h)
  const data = new Uint32Array(image.data.buffer)
  const inks = sheet.inks.map((hex) => {
    if (hex === '') return 0
    const n = parseInt(hex.slice(1), 16)
    return (0xff000000 | ((n & 255) << 16) | (n & 0xff00) | (n >> 16)) >>> 0
  })
  for (let i = 0; i < data.length; i++) data[i] = inks[sheet.px[i]]
  ctx.putImageData(image, 0, 0)
  return { sheet, canvas }
}

export function part(key: number, paint: () => OxSheet): Baked {
  let art = BAKED.get(key)
  if (art === undefined) {
    art = bake(paint())
    BAKED.set(key, art)
  }
  return art
}

/** The attack's own baked arms: cropped sheets, capped so a long fight at many places cannot grow without limit. */
const ATTACK_CACHE_CAP = 48
const ATTACK_BAKED = new Map<number, Baked>()
function attackPart(key: number, paint: () => OxSheet): Baked {
  const hit = ATTACK_BAKED.get(key)
  if (hit !== undefined) return hit
  if (ATTACK_BAKED.size >= ATTACK_CACHE_CAP) {
    const oldest = ATTACK_BAKED.keys().next().value
    if (oldest !== undefined) ATTACK_BAKED.delete(oldest)
  }
  const art = bake(paint())
  ATTACK_BAKED.set(key, art)
  return art
}

/** Lay a part down, moved by (dx, dy) from its place at rest; nothing of him goes under the floor. */
export function lay(ctx: CanvasRenderingContext2D, { sheet, canvas }: Baked, dx: number, dy: number): void {
  const x = sheet.left + dx
  const y = sheet.top + dy
  const h = Math.min(sheet.h, OX_FLOOR_Y - y)
  if (canvas !== null) {
    ctx.drawImage(canvas, 0, 0, sheet.w, h, x, y, sheet.w, h)
    return
  }
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < sheet.w; ) {
      const ink = sheet.px[j * sheet.w + i]
      let to = i + 1
      while (to < sheet.w && sheet.px[j * sheet.w + to] === ink) to++
      if (ink !== 0) {
        ctx.fillStyle = sheet.inks[ink]
        ctx.fillRect(x + i, y + j, to - i, 1)
      }
      i = to
    }
  }
}

export const PART = { body: 0, hat: 1, head: 10, puff: 30, dawn: 100, broken: 120, horn: 10_000, arms: 100_000, slamLever: 1_000_000, slamArm: 2_000_000 } as const
export const MOOD_AT: Readonly<Record<OxMood, number>> = { tired: 0, blink: 1, stare: 2, strain: 3, wince: 4, yawn: 5, asleep: 6, wonder: 7, peek: 8 }
/** The lever's places his arms are painted for, either side of the middle. */
const LEVER_STEPS = 20

/** Where every part of him is this frame. */
export interface OxPose {
  mood: OxMood
  /** The head and the hat, px from rest; the horns follow with their roots, never with their tips. */
  hx: number
  hy: number
  /** The hat's own way up. */
  hat: number
  /** The shoulders. */
  bx: number
  by: number
  /** 1 while he hauls. */
  grip: number
  /** His sleeves are pushed back: the sign of round 3, on him from the pause before it. */
  bare: boolean
  /** Where his hands are while they are off the lever, or null. */
  hands: readonly [lx: number, ly: number, rx: number, ry: number] | null
}

const POSE: OxPose = { mood: 'tired', hx: 0, hy: 0, hat: 0, bx: 0, by: 0, grip: 0, bare: false, hands: null }
/** How far his head goes towards the Echo he stares at, and with the haul. */
const STARE_PX = 9
const HAUL_HEAD_PX = 12
const HAUL_BODY_PX = 8
const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v))

/** How hard he hauls, 0 to 1, `p` frames into the pull: a jerk, held, and back. */
export function oxHaul(p: number): number {
  if (p < 0) return 0
  if (p < 5) return 1 - (1 - (p + 1) / 5) ** 2
  return p < 20 ? 1 : clamp((OX_PULL_F - p) / 10, 0, 1)
}

/** His pose for this view. The object is the same one every time. */
export function oxPose(view: OxView, reducedMotion = false): OxPose {
  const small = reducedMotion ? 0.35 : 1
  const breath = !reducedMotion && view.frames % 100 >= 50 ? 1 : 0
  const towards = view.following ? clamp(Math.round((view.echoX - OX_MIDDLE_X) / 14), -4, 4) : 0
  POSE.mood = !reducedMotion && view.frames % 150 >= 143 ? 'blink' : 'tired'
  POSE.hx = Math.round(towards * small)
  POSE.hy = breath
  POSE.hat = 0
  POSE.bx = 0
  POSE.by = 0
  POSE.grip = 0
  POSE.hands = null
  POSE.bare = view.round === 3 || (view.pausing && view.roundsWon === 2 && view.pause >= ROLL_F)
  if (view.looking) {
    // He stares at the Echo: brows down, his whole head pushed towards it.
    const t = Math.min(1, view.look / 8)
    POSE.mood = 'stare'
    POSE.hx = Math.round((towards + (Math.sign(view.lean) * STARE_PX - towards) * t) * small)
    POSE.hy = Math.round(3 * t * small)
  } else if (view.pull >= 0) {
    // And hauls: head, shoulders, arms and the roots of his horns all go the lever's way.
    const e = oxHaul(view.pull)
    const way = view.lever < 0 ? -1 : 1
    const from = view.following && view.pull < 15 ? (view.echoX < OX_MIDDLE_X ? -STARE_PX : STARE_PX) : towards
    const shake = !reducedMotion && e === 1 && view.pull % 4 < 2 ? way : 0
    POSE.mood = 'strain'
    POSE.hx = Math.round((from + (way * HAUL_HEAD_PX - from) * e) * small) + shake
    POSE.hy = Math.round((3 + 5 * e) * small)
    POSE.bx = Math.round(way * HAUL_BODY_PX * e * small)
    POSE.by = Math.round(4 * e * small)
    POSE.grip = 1
  }
  if (view.pausing && view.roundsWon === 2) readyForRound3(view.pause, small, reducedMotion)
  // The floor beat: his angry brows and bared teeth from the wind-up to the blow, in every round.
  if (view.slam !== 'none') POSE.mood = 'strain'
  if (view.hitAge >= 0) {
    POSE.mood = 'wince'
    POSE.hy = reducedMotion ? 1 : 3
    if (!reducedMotion) POSE.hat = Math.round(14 * Math.sin((Math.PI * view.hitAge) / OX_HIT_POSE_F))
  }
  return POSE
}

/** The pause before round 3: he lets go, pushes his sleeves back, spits into his hands, rubs them, and takes hold again. */
const ROLL_F = 30
const SPIT_F = 44
const SPIT = '#BFE9EE'
const GRAB_F = 70
function readyForRound3(f: number, small: number, reducedMotion: boolean): void {
  if (f >= GRAB_F) {
    // Both hands are back on the lever, and he stares at Pip, head low.
    POSE.mood = 'stare'
    POSE.hy = Math.round(6 * Math.min(1, (f - GRAB_F) / 5) * small)
    return
  }
  if (f < 16) return
  const rub = reducedMotion ? 0 : f >= SPIT_F + 6 ? Math.round(3 * Math.sin((f * Math.PI) / 5)) : 0
  if (f < ROLL_F) POSE.hands = HANDS_ROLL
  else {
    HANDS_RUB[0] = 185 + rub
    HANDS_RUB[1] = 164 - rub
    HANDS_RUB[2] = 201 - rub
    HANDS_RUB[3] = 164 + rub
    POSE.hands = HANDS_RUB
  }
  POSE.mood = f >= SPIT_F && f < SPIT_F + 6 ? 'strain' : 'stare'
  POSE.hy = Math.round((f >= SPIT_F && f < SPIT_F + 6 ? 6 : 3) * small)
}
const HANDS_ROLL = [160, 176, 224, 176] as const
const HANDS_RUB: [number, number, number, number] = [0, 0, 0, 0]

/** A ball of steam, `r` px across half of it: pale, with its shade below. */
function puffSheet(r: number): OxSheet {
  const s = new OxSheet(-r - 2, -r - 2, 2 * r + 5, 2 * r + 5, STEAM_SHADE)
  s.disc(0, 0, r, r, STEAM_SHADE)
  s.on = true
  s.disc(-r * 0.15, -r * 0.25, r * 0.85, r * 0.75, STEAM)
  return s.close(false)
}
/** One baked steam puff of radius `r`, painted once like the rest of his parts. */
const PUFF_PAINTS: (() => OxSheet)[] = []
function puff(r: number): Baked {
  let paint = PUFF_PAINTS[r]
  if (paint === undefined) paint = PUFF_PAINTS[r] = () => puffSheet(r)
  return part(PART.puff + r, paint)
}
const PUFF_F = 20
const PUFF_EVERY_F = 2
const PUFFS = 8

/** Steam shoots from both nostrils, out to the sides and up to where Pip rides; `fade` dims it before it merges with the strip. */
export function drawSteam(ctx: CanvasRenderingContext2D, pull: number, dx: number, dy: number, reducedMotion: boolean, fade = 1): void {
  if (fade <= 0) return
  for (let i = 0; i < (reducedMotion ? 2 : PUFFS); i++) {
    const t = (pull - i * PUFF_EVERY_F) / PUFF_F
    if (t < 0 || t >= 1) continue
    const out = 1 - (1 - t) ** 2
    const size = reducedMotion ? 4 : 5 + Math.floor(t * 5) * 2
    const puff = part(PART.puff + size, () => puffSheet(size))
    ctx.globalAlpha = (t < 0.5 ? 0.95 : 1.9 * (1 - t)) * fade
    for (const [k, [x, y]] of OX_NOSE.entries()) {
      const d = k === 0 ? -1 : 1
      lay(ctx, puff, Math.round(x + dx + d * (12 + 50 * out * (reducedMotion ? 0.3 : 1))), Math.round(y + dy + 3 - (50 + (i % 3) * 8) * out ** 1.3 * (reducedMotion ? 0.3 : 1)))
    }
  }
  ctx.globalAlpha = 1
}

/** His coat and the horns on his head, in this pose; the head and hat follow (`drawOxHead`). */
export function drawOxCoat(ctx: CanvasRenderingContext2D, pose: OxPose): void {
  lay(ctx, part(PART.body, oxBody), pose.bx, pose.by)
  for (let side = 0; side < 2; side++) lay(ctx, part(PART.horn + (side * 64 + pose.hx + 32) * 64 + pose.hy + 16, () => oxHorn(side, pose.hx, pose.hy)), 0, 0)
}

/** His head and hat, in this pose. */
export function drawOxHead(ctx: CanvasRenderingContext2D, pose: OxPose): void {
  lay(ctx, part(PART.head + MOOD_AT[pose.mood], () => oxHead(pose.mood)), pose.hx, pose.hy)
  lay(ctx, part(PART.hat, oxHat), pose.hx, pose.hy - pose.hat)
}

/** Him, from his coat to his hat, in this pose. The lever and the arms on it come later (`drawOxArms`). */
export function drawOxBody(ctx: CanvasRenderingContext2D, pose: OxPose): void {
  drawOxCoat(ctx, pose)
  drawOxHead(ctx, pose)
}

/** His pupils, looking at (x, y). */
export function drawPupils(ctx: CanvasRenderingContext2D, pose: OxPose, x: number, y: number, only = -1): void {
  if (!OX_EYES_OPEN[pose.mood] && only < 0) return
  for (const [ex, ey] of OX_EYES) {
    if (only >= 0 && ex !== OX_EYES[only][0]) continue
    const px = Math.round(ex + pose.hx + clamp((x - ex) / 40, -1, 1) * 3)
    const py = Math.round(ey + pose.hy + 1 + clamp((y - ey) / 50, -1, 1) * 2)
    ctx.fillStyle = PUPIL
    ctx.fillRect(px - 2, py - 2, 4, 4)
    ctx.fillStyle = EYE
    ctx.fillRect(px - 2, py - 2, 1, 1)
  }
}

/** His arms off the lever. They are shown for seconds in a whole fight, so one picture is kept, the latest. */
let free: { readonly key: string; readonly art: Baked } | null = null
export function drawFreeArms(ctx: CanvasRenderingContext2D, lever: number, broken: boolean, hands: readonly [number, number, number, number], by: number, bare: boolean): void {
  const [lx, ly, rx, ry] = hands
  const key = `${lever} ${broken} ${lx} ${ly} ${rx} ${ry} ${by} ${bare}`
  if (free?.key !== key) free = { key, art: bake(oxFreeArms(lever, broken, lx, ly, rx, ry, by, bare)) }
  lay(ctx, free.art, 0, 0)
}

function armsAt(step: number, bx: number, by: number, grip: number, bare: boolean): Baked {
  const key = PART.arms + (((step + 32) * 64 + bx + 32) * 64 + (by + 16) * 2 + grip) * 2 + (bare ? 1 : 0)
  return part(key, () => oxArms(step / LEVER_STEPS, bx, by, grip, bare))
}

function leverArmAt(step: number, side: number, bx: number, by: number, grip: number, bare: boolean): Baked {
  const key = PART.slamLever + (((((step + 32) * 64 + bx + 32) * 64 + (by + 16) * 2 + grip) * 2 + side) * 2 + (bare ? 1 : 0))
  const hit = ATTACK_BAKED.get(key)
  if (hit !== undefined) return hit
  return attackPart(key, () => oxLeverArm(step / LEVER_STEPS, side, bx, by, grip, bare))
}

/** The slam arm's hand positions are kept to a 2 px grid, so the baked pictures stay a small, fixed set. */
function slamArmAt(side: number, bx: number, by: number, hx: number, hy: number, bare: boolean, clench: number): Baked {
  const key = PART.slamArm + ((((((hx + 16) * 512 + (hy + 16)) * 32 + (by + 16)) * 32 + (bx + 16)) * 2 + side) * 2 + (bare ? 1 : 0)) * 5 + clench
  const hit = ATTACK_BAKED.get(key)
  if (hit !== undefined) return hit
  return attackPart(key, () => oxSlamArm(side, bx, by, hx, hy, bare, clench / 4))
}

/** While the lever still rests, one place of the coming swing is painted a frame, so the swing itself paints nothing. */
const warmed = [-LEVER_STEPS, -LEVER_STEPS]
function warmArms(bare: boolean): void {
  if (typeof document === 'undefined') return
  const i = bare ? 1 : 0
  if (warmed[i] > LEVER_STEPS) return
  armsAt(warmed[i], 0, 0, 0, bare)
  warmed[i] += 1
}

/** The lever with both hands on it. */
export function drawOxArms(ctx: CanvasRenderingContext2D, lever: number, pose: OxPose): void {
  const step = Math.round(lever * LEVER_STEPS)
  if (pose.hands !== null) {
    drawFreeArms(ctx, step / LEVER_STEPS, false, pose.hands, pose.by, pose.bare)
    return
  }
  lay(ctx, armsAt(step, pose.bx, pose.by, pose.grip, pose.bare), 0, 0)
  warmArms(pose.bare)
}

// --- The aimed fist slam's arm: his own arm lifts the fist, and the fist lands ---------------------

/**
 * The raised fist's centre above the place, the frames it takes to rise there, and its centre on the floor.
 * The wind-up arm is drawn behind his head and hat, so the fist clears the hat's top (y 39) at the place.
 */
const RAISED_Y = 26
const RISE_F = 8
const BLOW_Y = OX_FLOOR_Y - 9
/** The heads-up fist: lifted this far above and this far out from his shoulder, clear of his face. */
const HEADS_UP_UP = 34
const HEADS_UP_OUT = 10
/** Reduced motion: the arm drifts this far towards its raised side and lifts this much in the wind-up, then lands on the blow. */
const REDUCED_SIDE = 0.12
const REDUCED_LIFT = 12
/** How near the middle the raised fist still stands beside his head, clear of his face and ears (x 132 left, 252 right). */
const RAISED_BESIDE_X = 132

/** Where his slam arm's hand is on this view (the same object every time). */
export interface OxSlamHand {
  /** 0 left, 1 right: the shoulder nearer the place (or, in the heads-up, nearer Pip). */
  readonly side: 0 | 1
  readonly hx: number
  readonly hy: number
  /** 0 to 1: the fist's fingers closing. */
  readonly clench: number
}
const HAND: { side: 0 | 1; hx: number; hy: number; clench: number } = { side: 0, hx: 0, hy: 0, clench: 0 }
const even = (v: number): number => Math.round(v / 2) * 2

/** The frames into round 1's heads-up (0..39), from the wind clock the view carries. */
function headsUpFrame(view: OxView): number {
  const first = OX_SLAM_R1_WINDUP - OX_SLAM_HEADS_UP_F
  return (((view.frames - first) % OX_CYCLE_F) + OX_CYCLE_F) % OX_CYCLE_F
}

/**
 * The frames into the running floor beat's 50 (0..43 the wind-up, 44..49 the blow). The live view carries
 * the beat's own frame (`OxLiveView.slamF`); a bare `oxView` (a test built from the rules' view alone)
 * falls back to the wind clock, which advances with the round's elapsed frame except after a haul.
 */
function beatFrame(view: OxView): number {
  const live = (view as Partial<OxLiveView>).slamF
  if (live !== undefined) return live
  const base = view.round === 1 ? OX_SLAM_R1_WINDUP : view.round === 2 ? OX_SLAM_R2_WINDUP : OX_SLAM_R3_WINDUP
  const period = view.round === 1 ? OX_CYCLE_F : view.round === 2 ? OX_BLADE_PERIOD_F : OX_HALF_F
  for (let k = 0; k < 6; k++) {
    const start = (((base + period * k) % OX_CYCLE_F) + OX_CYCLE_F) % OX_CYCLE_F
    const off = (((view.frames - start) % OX_CYCLE_F) + OX_CYCLE_F) % OX_CYCLE_F
    if (off < OX_SLAM_WINDUP_F + OX_SLAM_BLOW_F) return off
  }
  return 0
}

/** The hand on the lever for `side` at `lever`, in room px (the same object every time). */
const GRIP = { x: 0, y: 0 }
function leverGrip(side: 0 | 1, lever: number): typeof GRIP {
  const a = lever * OX_LEVER_TILT
  const kx = Math.round(OX_PIVOT.x + Math.sin(a) * OX_LEVER_LEN)
  const ky = Math.round(OX_PIVOT.y - Math.cos(a) * OX_LEVER_LEN)
  const t = side === 0 ? 0.5 : 0.76
  GRIP.x = OX_PIVOT.x + (kx - OX_PIVOT.x) * t
  GRIP.y = OX_PIVOT.y + (ky - OX_PIVOT.y) * t
  return GRIP
}

/**
 * Where the slam arm's hand is: the heads-up's fist raised at his shoulder and closing over its 40 f (the
 * raised pose from its first tick); the wind-up's fist rising from where the arm was to above the place;
 * the blow's fist on the floor at the place. Under reduced motion the arm stays close to where it was:
 * the heads-up fist at his shoulder, the wind-up only lifting a little from its starting pose and the blow
 * dropping a little further, so there is no jump at the onset and the full band is still shown.
 */
export function oxSlamHand(view: OxView, pipX: number, reducedMotion = false): OxSlamHand {
  if (view.headsUp) {
    const side: 0 | 1 = pipX <= OX_MIDDLE_X ? 0 : 1
    const f = headsUpFrame(view)
    // A distinct, closing fist from the first tick: steps 1..4 (a quarter closed to fully shut) over the 40 f.
    const step = Math.min(4, Math.floor((f * 4) / OX_SLAM_HEADS_UP_F) + 1)
    const sx = OX_SHOULDERS[side][0]
    const sy = OX_SHOULDERS[side][1]
    HAND.side = side
    HAND.hx = even(sx + (side === 0 ? -HEADS_UP_OUT : HEADS_UP_OUT))
    HAND.hy = even(sy - HEADS_UP_UP)
    HAND.clench = step / 4
    return HAND
  }
  const side: 0 | 1 = view.slamPlace <= OX_MIDDLE_X ? 0 : 1
  HAND.side = side
  HAND.clench = 1
  // Where the arm was when the wind-up began: the heads-up's raised fist in round 1 (same arm), else the lever hand.
  const sx = OX_SHOULDERS[side][0]
  const sy = OX_SHOULDERS[side][1]
  let x0: number
  let y0: number
  if (view.round === 1 && side === (pipX <= OX_MIDDLE_X ? 0 : 1)) {
    x0 = sx + (side === 0 ? -HEADS_UP_OUT : HEADS_UP_OUT)
    y0 = sy - HEADS_UP_UP
  } else {
    const grip = leverGrip(side, view.lever)
    x0 = grip.x
    y0 = grip.y
  }
  const rx = view.slamPlace
  // The raised fist is lifted beside his head (clear of his face and ears): at the place when that lies beside
  // him, else beside his head on the nearer side — and it comes down to the place on the blow.
  const raisedX = side === 0 ? Math.min(rx, RAISED_BESIDE_X) : Math.max(rx, OX_ROOM_W - RAISED_BESIDE_X)
  if (view.slam === 'blow') {
    HAND.hx = even(rx)
    HAND.hy = BLOW_Y
    return HAND
  }
  const p = Math.min(1, Math.max(0, beatFrame(view)) / RISE_F)
  const e = 1 - (1 - p) * (1 - p)
  if (reducedMotion) {
    // Close to the starting pose: a small drift towards the raised side and a little lift, no jump at the onset.
    HAND.hx = even(x0 + (raisedX - x0) * REDUCED_SIDE * e)
    HAND.hy = even(y0 - REDUCED_LIFT * e)
    return HAND
  }
  HAND.hx = even(x0 + (raisedX - x0) * e)
  HAND.hy = even(y0 + (RAISED_Y - y0) * e)
  return HAND
}

/**
 * The slam arm alone, drawn behind his head and hat (and in front of his coat and horns) so his face stays
 * fully visible at every place: the wind-up's raised fist stands above the hat, his heads-up fist at his shoulder.
 */
export function drawOxSlamArm(ctx: CanvasRenderingContext2D, view: OxView, pose: OxPose, pipX: number, reducedMotion = false): void {
  const hand = oxSlamHand(view, pipX, reducedMotion)
  lay(ctx, slamArmAt(hand.side, pose.bx, pose.by, hand.hx, hand.hy, pose.bare, Math.round(hand.clench * 4)), 0, 0)
}

/** The lever and the hand still on it while the other arm does the work: the far arm keeps the lever. */
export function drawOxLeverArm(ctx: CanvasRenderingContext2D, view: OxView, pose: OxPose, pipX: number, reducedMotion = false): void {
  const hand = oxSlamHand(view, pipX, reducedMotion)
  const step = Math.round(view.lever * LEVER_STEPS)
  const far: 0 | 1 = hand.side === 0 ? 1 : 0
  lay(ctx, leverArmAt(step, far, pose.bx, pose.by, pose.grip, pose.bare), 0, 0)
}

/**
 * The run-key sign, shown in round 2 above the outer half of each belt: a dark board with a cyan
 * keycap showing the run key's name (as the hint's C keycap) and a small arrow towards the grate,
 * the way to walk back against the outward belt. Plain shapes, drawn by the fight like the rest of
 * the room.
 */
function runKeySign(ctx: CanvasRenderingContext2D, x: number, y: number, runKey: string, arrow: 1 | -1): void {
  const capW = Math.max(17, textWidth(runKey) + 8)
  const w = capW + 18
  const h = 22
  ctx.fillStyle = HINT_RIM
  ctx.fillRect(x - 1, y - 1, w + 2, h + 2)
  ctx.fillStyle = BODY_DARK
  ctx.fillRect(x, y, w, h)
  ctx.fillStyle = BODY_LIGHT
  ctx.fillRect(x, y, w, 1)
  // the keycap: dark rim, cyan face with a darker side, the name in the game's own 5 x 7 font
  const kx = x + 3
  const ky = y + 2
  ctx.fillStyle = HINT_RIM
  ctx.fillRect(kx - 1, ky - 1, capW + 2, 19)
  ctx.fillStyle = HINT
  ctx.fillRect(kx, ky, capW, 17)
  ctx.fillStyle = '#6FB8D0'
  ctx.fillRect(kx, ky + 14, capW, 3)
  ctx.fillStyle = HINT_RIM
  let gx = kx + Math.floor((capW - textWidth(runKey)) / 2)
  for (const ch of runKey) {
    const glyph = FONT[ch]
    if (glyph !== undefined) {
      for (let gy = 0; gy < GLYPH_H; gy++) {
        for (let cx = 0; cx < GLYPH_W; cx++) {
          if (glyph[gy][cx] !== '.') ctx.fillRect(gx + cx, ky + 4 + gy, 1, 1)
        }
      }
    }
    gx += GLYPH_W + GLYPH_GAP
  }
  // an arrow towards the grate: the way back against the belt
  const ax = x + capW + 6
  const shaftX = arrow === 1 ? ax : ax + 4
  const tipX = arrow === 1 ? ax + 9 : ax + 1
  const baseX = arrow === 1 ? ax + 4 : ax + 6
  ctx.fillStyle = KNOB
  ctx.fillRect(shaftX, y + 10, 5, 2)
  tri(ctx, KNOB, baseX, y + 6, baseX, y + 16, tipX, y + 11)
}

/** The snort fades out over the last frames before the strip's blow, so no harmless puff merges with the damaging strip. */
function steamFade(view: OxView): number {
  if (view.strip === 'blow') return 0
  if (view.pull < OX_STRIP_FROM_F - 4) return 1
  return Math.max(0, (OX_STRIP_FROM_F - view.pull) / 4)
}

/**
 * The aimed fist slam's floor band, over exactly the hit rectangle [place - 48, place + 48] x [194, 208]:
 * the wind-up's shadow — dark, hatched, with a clear warn edge on its top and its ends — and the blow's
 * bright shock with its white-hot core. Nothing of either is drawn outside the rectangle.
 */
export function drawOxSlamBand(ctx: CanvasRenderingContext2D, view: OxView): void {
  if (view.slam === 'none') return
  const x0 = view.slamPlace - OX_SLAM_HALF_W
  const w = OX_SLAM_HALF_W * 2
  const y0 = OX_SLAM_TOP_Y
  if (view.slam === 'windup') {
    ctx.fillStyle = SLAM_SHADE
    ctx.fillRect(x0, y0, w, OX_SLAM_H)
    ctx.fillStyle = SLAM_HATCH
    for (let x = x0 + 4; x < x0 + w - 4; x += 6) ctx.fillRect(x, y0 + 4, 2, OX_SLAM_H - 7)
  } else {
    ctx.fillStyle = SLAM_SHOCK
    ctx.fillRect(x0, y0, w, OX_SLAM_H)
    ctx.fillStyle = SLAM_CORE
    ctx.fillRect(x0 + 6, y0 + 3, w - 12, OX_SLAM_H - 6)
  }
}

/**
 * The band's boundary over the foreground parts (the fist, the lever, the arm): the shadow's warn edge on
 * its top and ends, and the blow's continuous bright rim all round the impact rectangle, so the damage
 * area reads whole over the arm that lands on it. Kept inside the rectangle's own pixels.
 */
export function drawOxSlamBandEdge(ctx: CanvasRenderingContext2D, view: OxView): void {
  if (view.slam === 'none') return
  const x0 = view.slamPlace - OX_SLAM_HALF_W
  const w = OX_SLAM_HALF_W * 2
  const y0 = OX_SLAM_TOP_Y
  ctx.fillStyle = view.slam === 'windup' ? SLAM_EDGE : SLAM_SHOCK
  ctx.fillRect(x0, y0, w, 2)
  ctx.fillRect(x0, y0, 2, OX_SLAM_H)
  ctx.fillRect(x0 + w - 2, y0, 2, OX_SLAM_H)
  if (view.slam === 'blow') ctx.fillRect(x0, y0 + OX_SLAM_H - 2, w, 2)
}

/**
 * Round 3's haul strip, over exactly x 128..256, y 76..96: the warning's clear edge on the rectangle's
 * own boundary (from the look's first frame to the blow), and the blow's steam in the wind's own look
 * (the haul's puffs), filled and clipped to the rectangle, nothing outside.
 */
export function drawOxSlamStrip(ctx: CanvasRenderingContext2D, view: OxView, reducedMotion = false): void {
  if (view.strip === 'none') return
  const x0 = OX_STRIP_X0
  const y0 = OX_STRIP_Y0
  const w = OX_STRIP_X1 - OX_STRIP_X0
  const h = OX_STRIP_Y1 - OX_STRIP_Y0
  if (view.strip === 'warn') {
    // The clear edge on the rectangle's own boundary: its four sides, 2 px, inside the rectangle.
    ctx.fillStyle = STRIP_EDGE
    ctx.fillRect(x0, y0, w, 2)
    ctx.fillRect(x0, y0 + h - 2, w, 2)
    ctx.fillRect(x0, y0, 2, h)
    ctx.fillRect(x0 + w - 2, y0, 2, h)
    return
  }
  // The blow: steam in the wind's own look, filled over the rectangle; every puff is placed with its
  // whole sheet inside the rectangle, so nothing of it is drawn outside.
  const f = view.pull >= OX_STRIP_FROM_F ? Math.min(OX_STRIP_TO_F, view.pull) - OX_STRIP_FROM_F : OX_STRIP_TO_F - OX_STRIP_FROM_F
  ctx.fillStyle = STEAM_SHADE
  ctx.fillRect(x0, y0, w, h)
  const n = reducedMotion ? 3 : 8
  for (let i = 0; i < n; i++) {
    const r = 5 + ((i + f) % 3)
    const cx = x0 + r + 2 + ((i * 37 + f * 11) % (w - 2 * r - 4))
    const cy = y0 + r + 2 + ((i * 13 + f * 5) % (h - 2 * r - 4))
    lay(ctx, puff(r), cx, cy)
  }
}

/** The aimed fist slam's drawn shapes on the floor and in the air: the band and round 3's strip (the arm is drawn with the arms). */
export function drawOxSlam(ctx: CanvasRenderingContext2D, view: OxView, reducedMotion = false): void {
  drawOxSlamBand(ctx, view)
  drawOxSlamBandEdge(ctx, view)
  drawOxSlamStrip(ctx, view, reducedMotion)
}

/**
 * The ox, his horns, the generators, the lever and the lamps, behind the play. `pipX`/`pipY` are Pip's
 * middle: his eyes follow. `reducedMotion` keeps the big moves small and the hat on. `runKey` is the run key's name,
 * shown on the round 2 sign near the belts.
 */
export function drawOx(ctx: CanvasRenderingContext2D, view: OxView, pipX: number, pipY: number, reducedMotion = false, runKey = 'SHIFT'): void {
  drawDrive(ctx, view.lever)
  if (view.entrance !== undefined) {
    drawOxEntrance(ctx, view, view.entrance, pipX, pipY, reducedMotion)
    return
  }
  if (view.ending !== undefined) {
    drawOxEnding(ctx, view, view.ending, reducedMotion)
    return
  }
  const pose = oxPose(view, reducedMotion)
  const attack = view.headsUp || view.slam !== 'none'
  drawOxCoat(ctx, pose)
  // The lever and the far arm stay as they are, under the floor band: the warning's shadow and the blow's shock
  // cover the lever, so neither is broken up by it.
  if (attack) drawOxLeverArm(ctx, view, pose, pipX, reducedMotion)
  drawOxSlamBand(ctx, view)
  // The slam arm passes in front of his coat, horns and the band, but behind his head and hat, so his face stays
  // visible and the fist stays on the impact at its middle.
  if (attack) drawOxSlamArm(ctx, view, pose, pipX, reducedMotion)
  // The band's own boundary over the arm: the warning's edge and the impact's bright rim stay whole.
  drawOxSlamBandEdge(ctx, view)
  drawOxHead(ctx, pose)
  // In round 3 his eyes follow the Echo from the cast on (`view.following`), in the other rounds Pip.
  drawPupils(ctx, pose, view.following ? view.echoX : pipX, view.following ? view.echoY : pipY)
  // He spits into his hands.
  if (view.pausing && view.roundsWon === 2 && view.pause >= SPIT_F && view.pause < SPIT_F + 8) {
    ctx.fillStyle = SPIT
    for (const [dx, dy, s] of [[-5, 0, 2], [1, 2, 3], [6, -1, 2]] as const) ctx.fillRect(OX_MIDDLE_X + pose.hx + dx, 148 + pose.hy + dy + (view.pause - SPIT_F), s, s)
  }
  // The snort with which he takes hold for round 3 is the same steam as the haul's.
  if (view.pausing && view.roundsWon === 2 && view.pause >= GRAB_F) drawSteam(ctx, view.pause - GRAB_F, pose.hx, pose.hy, reducedMotion)
  if (view.pull >= 0) drawSteam(ctx, view.pull, pose.hx, pose.hy, reducedMotion, steamFade(view))
  if (!attack) drawOxArms(ctx, view.lever, pose)

  // --- the two generators on the horn tips, in front of the horns
  drawGenerator(ctx, view, 0)
  drawGenerator(ctx, view, 1)

  // --- round 2's run-key sign: above each belt's outer half, seen before a player is carried to the blades
  if (view.round === 2 && !view.defeated) {
    const signW = Math.max(17, textWidth(runKey) + 8) + 18
    runKeySign(ctx, 20, 158, runKey, 1)
    runKeySign(ctx, OX_ROOM_W - 20 - signW, 158, runKey, -1)
  }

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

  // --- round 3's steam strip: its clear edge, and the blow's steam, over him and in front of the play
  drawOxSlamStrip(ctx, view, reducedMotion)
}
