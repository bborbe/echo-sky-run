// The Stormwright's ending: what is only seen after the sixth hit, while the run's time already stands. The lever
// breaks off, the fans run down, the lamps of the night shift go out, and it is bright anyway, because the sun
// rises: he has never seen a morning. He hangs his hat on a horn, yawns, lies down, and the way out opens. Pure:
// a frame of the ending goes in, places come out. No rule of the fight reads any of it.

import { OX_FLOOR_Y, OX_PAINT_RAMP, OX_ROOM_W, OX_SLAM_WINDUP_F, oxView, type OxState, type OxView } from './ox.ts'

/** The whole ending, and where a key takes it: he sleeps, the way out stands open. */
export const OX_ENDING_F = 350
export const OX_ENDING_SKIP_F = 322

/** When each thing happens, from and to, in frames of the ending. */
export const OX_ENDING = {
  /** The lever breaks at the first, its upper part lies on the floor at the second. */
  snap: [16, 52],
  fansDown: [0, 60],
  /** The first of the six lamps goes out, and the last. */
  lampsOut: [44, 80],
  sunrise: [62, 160],
  /** His hand takes the hat, hangs it on the horn, and comes back. */
  reach: [162, 176],
  hang: [176, 200],
  back: [200, 212],
  yawn: [214, 246],
  lie: [248, 286],
  door: [284, 312],
} as const

/** 0 before `span`, 1 after it, and smoothly between. */
export function oxShare(f: number, [from, to]: readonly [number, number]): number {
  const t = Math.max(0, Math.min(1, (f - from) / (to - from)))
  return t * t * (3 - 2 * t)
}

/**
 * The entrance, before round 1: the hall lies dim and still, and he sleeps over his lever. One eye opens and sees
 * Pip; he sits up, pulls his hat straight, takes hold and hauls, and the night shift runs again.
 */
export const OX_ENTRANCE_F = 190
export const OX_ENTRANCE = {
  /** One eye opens. */
  peek: 40,
  rise: [58, 82],
  /** His hand goes to the hat, the hat sits straight, and the hand comes down to the lever. */
  reach: [78, 90],
  straight: [90, 97],
  grab: [99, 114],
  haul: [118, 138],
  /** The generator on the right lights, then the one on the left; the hall gets bright. */
  lights: [138, 146],
  bright: [134, 160],
  wind: [150, 186],
} as const

export interface OxShow {
  /** Frames into the entrance, -1 once it is over. */
  entranceF: number
  /** Frames into the ending, -1 before it. */
  endingF: number
  /** Where Pip was at the winning hit. */
  wonX: number
  wonFeet: number
}

/** One frame of the ending; a key takes it to its last picture. True while it still shows. */
export function stepOxEnding(show: OxShow, skip: boolean): boolean {
  if (show.endingF < 0) return false
  show.endingF = Math.max(show.endingF + 1, skip ? OX_ENDING_SKIP_F : 0)
  return show.endingF < OX_ENDING_F
}

/** Pip in the ending: he springs off the generator, comes down beside the ox, and cheers for the morning. */
export function oxEndingPip(show: OxShow, out: { x: number; feet: number; cheers: boolean }): void {
  const f = show.endingF
  out.x = Math.max(24, Math.min(OX_ROOM_W - 40, show.wonX))
  out.feet = Math.min(OX_FLOOR_Y, show.wonFeet - 3.4 * f + 0.14 * f * f)
  out.cheers = out.feet >= OX_FLOOR_Y && f >= OX_ENDING.sunrise[0] + 30 && f < OX_ENDING.yawn[0]
}

/** The fight's live view: `OxView` plus the floor beat's own frame, for the drawing's lift. */
export interface OxLiveView extends OxView {
  /** Frames into the floor slam (0..43 wind-up, 44..49 blow), -1 when none — the lethal record reads as the blow's first frame. */
  readonly slamF: number
}

/** The view the fight draws from: the rules' view with the slam's own frame (not the wind clock, which a haul jumps). */
export function oxLiveView(s: OxState): OxLiveView {
  return { ...oxView(s), slamF: s.slamF >= 0 ? s.slamF : s.impact === 1 ? OX_SLAM_WINDUP_F : -1 }
}

/** The fight's last view with the ending running on it: the hit pose passes, the fans run down, nothing blows. */
export function oxEndingView(s: OxState, f: number): OxView {
  const view = oxLiveView(s)
  if (f < 0) return view
  // The rundown starts from the paint of the last live frame at the sixth hit, not from the defeated
  // view (whose streaks already point the next wind): a blow dies down in its own direction, and
  // still air has nothing to blow, so the streaks stay dark and still.
  const { way, strength: seed } = s.endPaint
  // The wheels coast to a stop, as far as the air's own ramp lets them.
  const run = 1 - (1 - Math.min(1, f / OX_ENDING.fansDown[1])) ** 2
  const left = 1 - run
  return {
    ...view,
    ending: f,
    frames: view.frames + f,
    hitAge: s.hitAge >= 0 && f < 18 ? f : -1,
    clangAge: -1,
    paint: { travel: view.paint.travel + (way * seed * run) / (OX_PAINT_RAMP / 4), way, strength: 0.5 * seed * left, turning: false, lift: left },
  }
}

/** One frame of the entrance; `skip` ends it. */
export function stepOxEntrance(show: OxShow, skip: boolean): void {
  if (show.entranceF < 0) return
  show.entranceF += 1
  if (skip || show.entranceF >= OX_ENTRANCE_F) show.entranceF = -1
}

/** Round 1's first view with the entrance running on it: at its last frame it is that view. */
export function oxEntranceView(s: OxState, f: number): OxView {
  const view = oxView(s)
  if (f < 0) return view
  const on = [f >= OX_ENTRANCE.lights[1], f >= OX_ENTRANCE.lights[0]] as const
  const both = (of: readonly [boolean, boolean]): readonly [boolean, boolean] => [of[0] && on[0], of[1] && on[1]]
  const wind = oxShare(f, OX_ENTRANCE.wind)
  return {
    ...view,
    entrance: f,
    lever: -1 + (view.lever + 1) * oxShare(f, OX_ENTRANCE.haul),
    open: both(view.open),
    glow: both(view.glow),
    arrow: both(view.arrow),
    // The wheels give a first turn with the haul and stand where round 1 starts them.
    paint: { ...view.paint, travel: view.paint.travel - 26 * (1 - oxShare(f, [OX_ENTRANCE.haul[0], OX_ENTRANCE_F])), strength: view.paint.strength * wind, lift: wind, late: OX_ENTRANCE_F - f },
  }
}
