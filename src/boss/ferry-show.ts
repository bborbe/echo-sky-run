// What there is to see of the ferry fight, frame by frame: which picture stands where. The rules are
// `ferry.ts`, the field that joins them to the level `ferry-field.ts`, the pictures `src/render/art/ferry.ts`,
// and what only moves for show (blinks, puffs, foam) `src/render/ferry-draw.ts`.

import type { SoundEvent } from '../audio/recipes.ts'
import type { BoxOut } from '../game/props.ts'
import type { BossSprite } from '../game/sim.ts'
import { PLAYER_W, TILE } from '../physics/constants.ts'
import {
  FERRY_BARREL_FROM_PX,
  FERRY_BARREL_ROLL_F,
  FERRY_BARREL_SIZE,
  FERRY_BARREL_TO_PX,
  FERRY_BARREL_WARN_F,
  FERRY_BERTH_COLS,
  FERRY_BOILER_H,
  FERRY_BOILER_PX,
  FERRY_BOILER_W,
  FERRY_COUGH_PX,
  FERRY_CRATE_FALL_F,
  FERRY_CRATE_H,
  FERRY_CRATE_UP_PX,
  FERRY_CRATE_WARN_F,
  FERRY_DECK_Y,
  FERRY_HOUSE_H,
  FERRY_HOUSE_PX,
  FERRY_HOUSE_W,
  FERRY_LAMP_H,
  FERRY_LAMP_PX,
  FERRY_LAMP_W,
  FERRY_PUFF_PX,
  FERRY_ROUNDS,
  ferryAttack,
  ferryBarrelBox,
  ferryCrateBox,
  ferryDefeated,
  ferryFlightAt,
  ferryLampLit,
  ferryPhase,
  type FerryState,
} from './ferry.ts'

/** A sprite the field writes in place; `BossSprite` is its read-only view. */
interface MutableSprite {
  name: string
  x: number
  y: number
  w: number
  h: number
  frame?: number
  dx?: number
  behind?: boolean
  ax?: number
  ay?: number
}

/** Where round 3's mooring line is made fast: the bollard at the end of the last pier, and a ring in her hull. */
const BOLLARD_X = 126.5 * TILE

/** Frames the crate takes to come down to where it hangs, and the barrel to come up out of its hatch. */
const CRATE_IN_F = 20
const BARREL_UP_F = 24
/** Frames the lids of the hatches rattle to and fro in. */
const RATTLE_F = 4

/** The boiler flies apart for this many frames of the steam flight; after them it lies open and smokes. */
const BURSTING_F = 14
/** How long the cloud of the burst stands where the boiler was hit. */
const BURST_CLOUD_F = 44
/** The cap's hop when the boiler bursts: how high, and frames until it is back on his head. */
const CAP_HOP_PX = 26
const CAP_HOP_F = 40
/** How far it slides over his eyes once he is beaten. */
const CAP_DOWN_PX = 17
/** The trail under a flying Pip: a puff every so many frames, each this old at its end. */
const TRAIL_EVERY_F = 5
const TRAIL_F = 40
/** Frames in which the empty hook goes up again after it has let the crate go. */
const HOOK_UP_F = 40

/** His face: the frame of `ferry-face`, in the order of `FERRY_MOODS`. */
export const FERRY_MOOD_FRAME = { calm: 0, strain: 1, hit: 2, beaten: 3 } as const
/** The boiler: the frame of `ferry-boiler`, in the order of `FERRY_BOILER_LOOKS`. */
export const FERRY_BOILER_FRAME = { shut: 0, open: 1, bursting: 2, burst: 3 } as const

/** Beaten at the end, hit while the steam has Pip, straining from the first frame of a warning to its end, else calm. */
export function ferryMood(s: FerryState): keyof typeof FERRY_MOOD_FRAME {
  if (ferryDefeated(s)) return 'beaten'
  if (s.flightF >= 0) return 'hit'
  const phase = ferryPhase(s)
  return phase === 'warn' || phase === 'live' ? 'strain' : 'calm'
}

/** Open while a landing counts; burst from the hit until she lies in her next berth, where it is mended and shut. */
export function ferryBoiler(s: FerryState): keyof typeof FERRY_BOILER_FRAME {
  if (ferryLampLit(s)) return 'open'
  if (s.flightF >= 0 && s.flightF < BURSTING_F) return 'bursting'
  return ferryDefeated(s) || (s.round > 0 && s.mooredF === 0) ? 'burst' : 'shut'
}

/** Frames of a barrel's drop through its hatch, after the roll. */
const BARREL_DROP_F = 8
/** His bow-side ear with some air: up to here the view shows him while Pip is aboard, in px from her stern. */
export const FERRY_FACE_END_PX = FERRY_HOUSE_PX + FERRY_HOUSE_W + 14
/** On her way to another berth: how far she sinks behind the pier, and the frames until she is that far off. */
const FAR_SINK_PX = 9
const FAR_F = 22
/** The line hangs from the pier until she has sailed this far. */
const SLACK_PX = 240
/** The evening comes in the second steam flight and takes this long. */
const DUSK_F = 170

// --- The entrance ------------------------------------------------------------------------------------

/** Frames of the entrance. The view is on him, and goes back to Pip from `FERRY_PAN_F` on. */
export const FERRY_ENTRANCE_F = 96
const FERRY_PAN_F = 64
/** The whistle comes up from behind his cap, and blows. */
const WHISTLE_UP_F = 6
export const FERRY_TOOT_F = 16
const TOOT_END_F = 48
const WHISTLE_PX = 26
/** After a skip the view is back at Pip in this many frames, while he may already run. */
const PAN_BACK_F = 14
/** What the view is centred on, in px from her stern: his face and the boiler, with room for the ribbon. */
const VIEW_AT_PX = 150

// --- The ending --------------------------------------------------------------------------------------

/** Frames of the ending; the results come after it. */
export const FERRY_ENDING_F = 108
/** He drifts on without steam, runs aground, the cap drops over his eyes, and up goes the white flag. */
export const FERRY_AGROUND_F = 46
const DRIFT_PX = 26
const CAP_DROP_F = 8
export const FERRY_CAP_DOWN_F = FERRY_AGROUND_F + CAP_DROP_F
export const FERRY_FLAG_F = 62
const FLAG_UP_F = 14
const FLAG_PX = 30
/** The bank he runs onto: its left end from her stern, once he lies on it, and how long it takes to show. */
const BANK_PX = 96
const BANK_F = 34
const BANK_UP_PX = 20
/** Pip comes down at the stern, this far from it, as he strands; then he cheers. */
const LANDS_PX = 34
const BLOWN_UP_PX = 74
const CHEER_F = 70
const CHEER_EVERY_F = 18
const CHEER_PX = 9
/** A key pressed sooner than this belongs to the winning jump and shortens nothing. */
const ENDING_KEY_F = 20

/** What is shown beyond the rules' state, and the lists it is written to: one object per fight, reused every frame. */
export interface FerryShow {
  /** 0 by day, 1 in the golden evening of the last round. */
  dusk: number
  /** Frames into the entrance, -1 once it is over; and how far the view is over at him, 0 to 1. */
  entranceF: number
  pan: number
  /** Frames into the ending, -1 before it; and where the winning stomp was: Pip's left edge and his feet. */
  endingF: number
  wonX: number
  wonFeet: number
  readonly pool: MutableSprite[]
  readonly visible: MutableSprite[]
  readonly box: BoxOut
}

export function createFerryShow(): FerryShow {
  return {
    dusk: 0,
    entranceF: 0,
    pan: 1,
    endingF: -1,
    wonX: 0,
    wonFeet: 0,
    pool: Array.from({ length: 40 }, () => ({ name: '', x: 0, y: 0, w: 0, h: 0 })),
    visible: [],
    box: { x: 0, y: 0, w: 0, h: 0 },
  }
}

/** The show's own step, after the rules' one. */
export function stepFerryShow(s: FerryState, show: FerryShow): void {
  if (s.round >= FERRY_ROUNDS - 1) show.dusk = Math.min(1, show.dusk + 1 / DUSK_F)
  if (show.pan > 0) show.pan = Math.max(0, show.pan - 1 / PAN_BACK_F)
  // Whoever steps the fight without a shell that holds it (a test, a tool) plays without the entrance.
  show.entranceF = -1
}

function smooth(t: number): number {
  const u = Math.max(0, Math.min(1, t))
  return u * u * (3 - 2 * u)
}

/** One frame of the entrance; `skip` ends it. */
export function stepFerryEntrance(show: FerryShow, skip: boolean): void {
  if (show.entranceF < 0) return
  show.entranceF += 1
  if (skip || show.entranceF >= FERRY_ENTRANCE_F) {
    // Skipped before its first frame was seen, there is no way back to show.
    if (!skip || show.entranceF === 1) show.pan = 0
    show.entranceF = -1
    return
  }
  show.pan = 1 - smooth((show.entranceF - FERRY_PAN_F) / (FERRY_ENTRANCE_F - FERRY_PAN_F))
}

/** The frame of a crate's attack on which it stands on the deck. */
export const FERRY_CRATE_LANDS_F = FERRY_CRATE_WARN_F + FERRY_CRATE_FALL_F - 1

/**
 * The sound this frame begins with, or null. Each hangs on one frame of the fight, the entrance or the ending;
 * `castsOff` is the frame on which she leaves her last berth.
 */
export function ferryCue(s: FerryState, show: FerryShow, castsOff: boolean): SoundEvent | null {
  if (show.entranceF >= 0) return show.entranceF === FERRY_TOOT_F ? 'ferry-toot' : null
  if (show.endingF >= 0) {
    if (show.endingF === FERRY_AGROUND_F) return 'ferry-aground'
    if (show.endingF === FERRY_CAP_DOWN_F) return 'ferry-cap'
    return show.endingF === FERRY_FLAG_F ? 'ferry-flag' : null
  }
  if (ferryDefeated(s)) return 'ferry-beaten'
  if (s.flightF === 0) return 'ferry-burst'
  const attack = ferryAttack(s)
  if (attack === 'crate') return s.attackF === 0 ? 'ferry-crate-warn' : s.attackF === FERRY_CRATE_LANDS_F ? 'ferry-crate-crash' : null
  if (attack === 'barrel') return s.attackF === 0 ? 'ferry-barrel-warn' : s.attackF === FERRY_BARREL_WARN_F ? 'ferry-barrel-roll' : null
  return castsOff ? 'ferry-cast-off' : null
}

/** Where the view looks while `pan` is over 0. */
export function ferryViewAt(s: FerryState): number {
  return s.x + VIEW_AT_PX
}

/** One frame of the ending: true while it still shows. `skip` goes to the stranding, or from there to the end. */
export function stepFerryEnding(show: FerryShow, skip: boolean): boolean {
  if (show.endingF < 0) return false
  const next = show.endingF + 1
  show.endingF = !skip || next < ENDING_KEY_F ? next : next < FERRY_AGROUND_F ? FERRY_AGROUND_F : FERRY_ENDING_F
  return show.endingF < FERRY_ENDING_F
}

/** How far he has drifted on since the last burst. */
export function ferryDrift(show: FerryShow): number {
  if (show.endingF < 0) return 0
  const t = Math.min(1, show.endingF / FERRY_AGROUND_F)
  return Math.round(DRIFT_PX * (1 - (1 - t) ** 2))
}

/** Pip in the ending: the burst throws him up and back to the stern, and there he hops for joy. Written into `out`. */
export function ferryEndingPip(s: FerryState, show: FerryShow, still: boolean, out: { x: number; feet: number; cheers: boolean }): void {
  const f = show.endingF
  const t = Math.min(1, f / FERRY_AGROUND_F)
  const toX = s.x + LANDS_PX + ferryDrift(show)
  out.x = show.wonX + (toX - show.wonX) * t
  out.feet = show.wonFeet + (FERRY_DECK_Y - show.wonFeet) * t - 4 * BLOWN_UP_PX * t * (1 - t)
  const hop = ((f - CHEER_F) % CHEER_EVERY_F) / CHEER_EVERY_F
  out.cheers = f >= CHEER_F && (still || hop < 0.75)
  if (f >= CHEER_F && !still) out.feet -= Math.round(4 * CHEER_PX * Math.min(1, hop / 0.75) * (1 - Math.min(1, hop / 0.75)))
}

/** A place on the steam flight, for its trail. */
const spot = { x: 0, feet: 0 }

/** Loose from her: it neither moves nor sinks with her, and it is in front. */
function loose(p: MutableSprite, y: number): void {
  p.dx = 0
  p.y = y
  p.behind = false
}

/** What there is to see of the fight this frame: the rule boxes of `ferry.ts`, so picture and fight agree. */
export function writeFerry(s: FerryState, show: FerryShow, passing: boolean, sailed: number): readonly BossSprite[] {
  const { pool, visible, box } = show
  // On her way she sinks a little from view and pales: she steams by on the far side of the pier.
  const far = !passing ? 0 : s.flightF >= 0 ? Math.min(1, s.flightF / FAR_F) : 1
  const low = Math.round(FAR_SINK_PX * far)
  const ending = show.endingF
  const drift = ferryDrift(show)
  let n = 0
  const put = (name: string, x: number, y: number, w: number, h: number, frame = 0): void => {
    const p = pool[n]
    p.name = name
    p.x = x + drift
    p.y = y + low
    p.w = w
    p.h = h
    p.frame = frame
    p.dx = ending < 0 ? s.dx : 0
    p.ax = undefined
    p.ay = undefined
    p.behind = passing
    visible[n++] = p
  }
  put('ferry-hull', s.x, FERRY_DECK_Y, 0, 0)
  const lit = ferryLampLit(s)
  const phase = ferryPhase(s)
  const attack = ferryAttack(s)
  const lampX = s.x + FERRY_LAMP_PX
  const lampY = FERRY_DECK_Y - FERRY_BOILER_H - FERRY_LAMP_H

  // Moored for the last time: the line says that she is tied up, and that she lies there, just out of the picture.
  // It hangs slack into the water, always under the deck's height, so that nobody takes it for a way.
  if (s.round === FERRY_ROUNDS - 1 && !passing && s.x === FERRY_BERTH_COLS[s.round] * TILE) {
    put('ferry-line', s.x + 3, FERRY_DECK_Y + 13, 0, 0)
    const line = visible[n - 1]
    line.ax = BOLLARD_X
    line.ay = FERRY_DECK_Y - 8
  }
  // Cast off: the line hangs from the pier, she goes with a great puff, and further out the engine coughs.
  if (s.round === FERRY_ROUNDS - 1 && !passing && sailed > 0 && s.dx >= 0) {
    if (sailed < SLACK_PX) {
      put('ferry-slack', BOLLARD_X, FERRY_DECK_Y - 8, 0, 0, Math.floor(sailed / 2))
      visible[n - 1].dx = 0
    }
    if (sailed < FERRY_PUFF_PX) put('ferry-cast', s.x + FERRY_HOUSE_PX, FERRY_DECK_Y - FERRY_HOUSE_H, FERRY_HOUSE_W, 0, Math.floor(sailed / 2))
    else if (sailed < FERRY_PUFF_PX + FERRY_COUGH_PX) put('ferry-cough', s.x + FERRY_HOUSE_PX, FERRY_DECK_Y - FERRY_HOUSE_H, FERRY_HOUSE_W, 0, Math.floor((sailed - FERRY_PUFF_PX) * 2))
  }

  // The mood of the fight; in the entrance he blows his whistle, and at the end he is hit until he strands.
  const f = show.entranceF
  const toots = f >= FERRY_TOOT_F && f < TOOT_END_F
  const mood = toots ? 'strain' : ending >= 0 && ending < FERRY_AGROUND_F ? 'hit' : ferryMood(s)
  const houseX = s.x + FERRY_HOUSE_PX
  const houseY = FERRY_DECK_Y - FERRY_HOUSE_H
  for (let i = 0; i < FERRY_ROUNDS; i++) put(i < s.hitsLanded ? 'ferry-lamp-out' : 'ferry-lamp-on', s.x + FERRY_BOILER_PX + 7 + 13 * i, FERRY_DECK_Y + 11, 8, 8)
  if (f >= WHISTLE_UP_F && f < TOOT_END_F + 8) {
    const up = Math.min(1, (f - WHISTLE_UP_F) / 6, (TOOT_END_F + 8 - f) / 6)
    put('ferry-whistle', houseX + 17, houseY + 4 - Math.round(WHISTLE_PX * up), 14, 30)
  }
  if (toots) put('ferry-toot', houseX + 24, houseY + 4 - WHISTLE_PX, 0, 0, f - FERRY_TOOT_F)
  if (ending >= FERRY_FLAG_F) put('ferry-surrender', houseX + 28, houseY + 8 - Math.round(FLAG_PX * smooth((ending - FERRY_FLAG_F) / FLAG_UP_F)), 26, 36)
  put('ferry-house', houseX, houseY, FERRY_HOUSE_W, FERRY_HOUSE_H, FERRY_MOOD_FRAME[mood])
  const burstF = ending >= 0 ? ending : s.flightF
  const hop = burstF >= 0 && burstF < CAP_HOP_F ? burstF / CAP_HOP_F : 0
  const capDown = ending < 0 ? 1 : Math.min(1, (ending - FERRY_AGROUND_F) / CAP_DROP_F)
  put('ferry-cap', houseX, houseY + (mood === 'beaten' ? Math.round(CAP_DOWN_PX * capDown) : -Math.round(4 * CAP_HOP_PX * hop * (1 - hop))), FERRY_HOUSE_W, 25, FERRY_MOOD_FRAME[mood])
  const boiler = ending >= 0 && ending < BURSTING_F ? 'bursting' : ferryBoiler(s)
  put('ferry-boiler', s.x + FERRY_BOILER_PX, FERRY_DECK_Y - FERRY_BOILER_H, FERRY_BOILER_W, FERRY_BOILER_H, FERRY_BOILER_FRAME[boiler])
  const whole = boiler === 'open' || boiler === 'shut'
  if (lit) put('fists-lamp-glow', lampX - 14, lampY - 8, 28, 24)
  // A burst boiler has lost its lamp.
  if (whole) put(lit ? 'fists-lamp-lit' : 'fists-lamp-dark', lampX - FERRY_LAMP_W / 2, lampY, FERRY_LAMP_W, FERRY_LAMP_H)
  if (lit) put('fists-arrow', lampX - 3, lampY - 13, 7, 5)

  // The two hatches show from her berth on in the rounds that use them, and not yet on the way there.
  if (s.round >= 1 && !passing && s.flightF < 0) {
    // The one before the boiler rattles, then stands open; the other opens for what rolls towards it.
    const since = attack === 'barrel' ? s.attackF : -1
    const up = FERRY_BARREL_WARN_F - BARREL_UP_F
    const gone = FERRY_BARREL_WARN_F + FERRY_BARREL_ROLL_F + BARREL_DROP_F
    const from = since < 0 || since > FERRY_BARREL_WARN_F + 8 ? 0 : since < up ? 1 + (Math.floor(since / RATTLE_F) % 2) : 3
    put('ferry-hatch', s.x + FERRY_BARREL_FROM_PX - 12, FERRY_DECK_Y - 5, 24, 8, from)
    put('ferry-hatch', s.x + FERRY_BARREL_TO_PX - 12, FERRY_DECK_Y - 5, 24, 8, since >= FERRY_BARREL_WARN_F && since < gone + 4 ? 3 : 0)
  }
  if (attack === 'crate' && ferryCrateBox(s, box)) {
    if (phase === 'warn') {
      put('ferry-shadow', box.x, FERRY_DECK_Y, box.w, 6, Math.min(2, Math.floor((3 * s.attackF) / FERRY_CRATE_WARN_F)))
      const still = Math.max(0, CRATE_IN_F - s.attackF) * 6
      put('ferry-crate', box.x + (still === 0 ? (Math.floor(s.attackF / RATTLE_F) % 2) * 2 - 1 : 0), box.y - still, box.w, box.h, 1)
    } else if (phase === 'live') {
      put('ferry-shadow', box.x, FERRY_DECK_Y, box.w, 6, 2)
      put('ferry-crate', box.x, box.y, box.w, box.h)
    } else if (phase === 'wreck') {
      put('ferry-wreck', box.x, FERRY_DECK_Y - 11, box.w, 12)
    }
    // The hook lets go and is hauled up, empty.
    const since = s.attackF - FERRY_CRATE_WARN_F
    if (since >= 0 && since < HOOK_UP_F) put('ferry-hook', box.x + box.w / 2 - 4, FERRY_DECK_Y - FERRY_CRATE_H - FERRY_CRATE_UP_PX - 20 - since * 3, 8, 12)
  }
  if (attack === 'barrel') {
    if (phase === 'warn') {
      const up = Math.min(1, Math.max(0, (s.attackF - (FERRY_BARREL_WARN_F - BARREL_UP_F)) / (BARREL_UP_F - 8)))
      const h = Math.round(FERRY_BARREL_SIZE * up)
      if (h > 0) put('ferry-barrel', s.x + FERRY_BARREL_FROM_PX - FERRY_BARREL_SIZE / 2, FERRY_DECK_Y - h, FERRY_BARREL_SIZE, h)
    } else if (ferryBarrelBox(s, box)) {
      put('ferry-barrel', box.x, box.y, box.w, box.h, Math.floor(s.attackF / 5) % 4)
    } else {
      // Its roll is over and it hurts nobody: it drops through the hatch.
      const down = s.attackF - FERRY_BARREL_WARN_F - FERRY_BARREL_ROLL_F
      const h = Math.round(FERRY_BARREL_SIZE * (1 - ((down + 1) / BARREL_DROP_F) ** 2))
      if (h > 0) put('ferry-barrel', s.x + FERRY_BARREL_TO_PX - FERRY_BARREL_SIZE / 2, FERRY_DECK_Y - h, FERRY_BARREL_SIZE, h)
    }
  }
  if (far > 0) put('ferry-far', s.x, FERRY_DECK_Y, 0, 0, Math.round(far * 100))
  if (ending >= 0) {
    // The bank lies there in the shallow water: it shows as he comes, and does not move with him.
    const up = Math.min(1, ending / BANK_F)
    put('ferry-bank', s.x + DRIFT_PX + BANK_PX - drift, FERRY_DECK_Y + 14 + Math.round(BANK_UP_PX * (1 - smooth(up))), 0, 0)
    if (ending < BURST_CLOUD_F) put('ferry-burst', show.wonX + PLAYER_W / 2 - drift, FERRY_DECK_Y - FERRY_BOILER_H, 0, 0, ending)
  }
  // What hangs in the air stays where it is while she steams on, and in front of everything.
  if (s.flightF >= 0) {
    for (let f = s.flightF - (s.flightF % TRAIL_EVERY_F); f > 0 && s.flightF - f < TRAIL_F; f -= TRAIL_EVERY_F) {
      ferryFlightAt(s, f, spot)
      put('ferry-trail', spot.x + PLAYER_W / 2, spot.feet, 0, 0, s.flightF - f)
      loose(visible[n - 1], spot.feet)
    }
    if (s.flightF < BURST_CLOUD_F) {
      put('ferry-burst', s.flightX + PLAYER_W / 2, FERRY_DECK_Y - FERRY_BOILER_H, 0, 0, s.flightF)
      loose(visible[n - 1], FERRY_DECK_Y - FERRY_BOILER_H)
    }
  }
  visible.length = n
  return visible
}
