// The Stormwright's ending: what is only seen after the sixth hit, while the run's time already stands. The lever
// breaks off, the fans run down, the lamps of the night shift go out, and it is bright anyway, because the sun
// rises: he has never seen a morning. He hangs his hat on a horn, yawns, lies down, and the way out opens. Pure:
// a frame of the ending goes in, places come out. No rule of the fight reads any of it.

import { OX_FLOOR_Y, OX_PAINT_RAMP, OX_ROOM_W, oxView, type OxState, type OxView } from './ox.ts'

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

export interface OxShow {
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

/** The fight's last view with the ending running on it: the hit pose passes, the fans run down, nothing blows. */
export function oxEndingView(s: OxState, f: number): OxView {
  const view = oxView(s)
  if (f < 0) return view
  const way = view.paint.way
  // The wheels coast to a stop, as far as the air's own ramp lets them.
  const run = 1 - (1 - Math.min(1, f / OX_ENDING.fansDown[1])) ** 2
  const left = 1 - run
  return {
    ...view,
    ending: f,
    frames: view.frames + f,
    hitAge: s.hitAge >= 0 && f < 18 ? f : -1,
    clangAge: -1,
    paint: { travel: view.paint.travel + (way * run) / (OX_PAINT_RAMP / 4), way, strength: 0.5 * left, turning: false, lift: left },
  }
}
