// The bridge between the ferry's rules (`ferry.ts`) and the level sim: it owns the fight's state, finds the
// ferry among the level's cargo, sends her from berth to berth, carries Pip through the steam flight, and
// says what is drawn: which picture shows when is `ferryMood` and `ferryBoiler`, the pictures themselves are
// `src/render/art/ferry.ts`, and what only moves for show (blinks, puffs, foam) is `src/render/ferry-draw.ts`.

import { sendShip, type Cargo, type CargoField } from '../game/cargo.ts'
import type { BossBump, BossCarry, BossEcho, BossHook, BossSprite, BossStatus } from '../game/sim.ts'
import type { BoxOut, Prop } from '../game/props.ts'
import type { Box } from '../physics/collision.ts'
import { PLAYER_W, TILE } from '../physics/constants.ts'
import type { PlayerState } from '../physics/player.ts'
import {
  advanceFerry,
  createFerryState,
  FERRY_BARREL_FROM_PX,
  FERRY_BARREL_SIZE,
  FERRY_BARREL_TO_PX,
  FERRY_BARREL_WARN_F,
  FERRY_BERTH_COLS,
  FERRY_BOILER_H,
  FERRY_BOILER_PX,
  FERRY_BOILER_W,
  FERRY_CRATE_H,
  FERRY_CRATE_PX,
  FERRY_CRATE_UP_PX,
  FERRY_CRATE_W,
  FERRY_CRATE_WARN_F,
  FERRY_DECK_Y,
  FERRY_FLIGHT_F,
  FERRY_HOUSE_H,
  FERRY_HOUSE_PX,
  FERRY_HOUSE_W,
  FERRY_LAMP_H,
  FERRY_LAMP_ON_F,
  FERRY_LAMP_PX,
  FERRY_LAMP_W,
  FERRY_ROUNDS,
  FERRY_WALL_COLS,
  ferryAttack,
  ferryBarrelBox,
  ferryBump,
  ferryCrateBox,
  ferryDefeated,
  ferryFlightAt,
  ferryHitsPlayer,
  ferryLampLit,
  ferryPhase,
  ferryStrike,
  ferryWalls,
  respawnFerry,
  type FerryState,
} from './ferry.ts'

export interface FerryField extends BossHook {
  readonly state: FerryState
}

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

/** The cargo's one ship with berths. */
function findFerry(cargo: CargoField): Cargo {
  for (const c of cargo.cargo) if (c.spec.look === 'ship' && c.spec.berths !== undefined) return c
  throw new Error('the ferry boss needs a ship with berths')
}

/** The round whose stage an x lies in: the walls keep everybody in his own. */
function roundAt(x: number): number {
  let round = 0
  for (const col of FERRY_WALL_COLS) if (x > col * TILE) round += 1
  return round
}

/**
 * Build the fight for one sim. Allocates once; the step reuses its scratch objects. `from` copies another
 * field, so that a copied sim fights on alone.
 */
export function createFerryField(from?: { readonly state: FerryState; readonly started: boolean; readonly feet: number }): FerryField {
  const state = from === undefined ? createFerryState() : { ...from.state }
  let started = from?.started ?? false
  /** Pip's feet on the latest step and the one before: a fast fall cannot skip the lamp. */
  let feetNow = from?.feet ?? Number.NaN
  let feetBefore = Number.NaN
  let ferry: Cargo | null = null
  const carry: { x: number; feet: number } = { x: 0, feet: 0 }
  const push = { vx: 0, vy: 0 }
  const hazard: BoxOut = { x: 0, y: 0, w: 0, h: 0 }
  const drawn: BoxOut = { x: 0, y: 0, w: 0, h: 0 }
  const walls: readonly [BoxOut, BoxOut] = [{ x: 0, y: 0, w: 0, h: 0 }, { x: 0, y: 0, w: 0, h: 0 }]
  const pool: MutableSprite[] = Array.from({ length: 32 }, () => ({ name: '', x: 0, y: 0, w: 0, h: 0 }))
  const visible: MutableSprite[] = []

  return {
    state,
    sealsGoal: true,
    hidesGoal: true,
    keepsInView: FERRY_DECK_Y + 24,
    steer(cargo: CargoField, player: PlayerState): BossCarry | null {
      // Looked up every step: a copied sim has a ship of its own.
      ferry = findFerry(cargo)
      if (!started) {
        // The debug URL may start him in a later round.
        started = true
        state.round = roundAt(player.x)
        state.hitsLanded = state.round
        sendShip(ferry, state.round, true)
      }
      if (ferryDefeated(state)) return null
      if (player.grounded) {
        const middle = player.x + PLAYER_W / 2
        state.aboard = !ferry.passing && player.y + player.h === ferry.y && middle > ferry.x && middle < ferry.x + ferry.w
      }
      if (state.flightF < 0) return null
      if (state.flightF === 0) sendShip(ferry, state.round)
      state.flightF += 1
      ferryFlightAt(state, state.flightF, carry)
      if (state.flightF >= FERRY_FLIGHT_F) state.flightF = -1
      return carry
    },
    step(_echoes: readonly BossEcho[], _props: readonly Prop[]): void {
      if (ferry !== null) {
        state.x = ferry.x
        state.dx = ferry.x - ferry.prevX
        state.mooredF = ferry.passing ? 0 : state.mooredF + 1
      }
      advanceFerry(state)
    },
    solidsFor(player: PlayerState, out: Box[]): void {
      if (ferry === null || ferry.passing || ferryDefeated(state)) return
      // Where she is on this very frame: the cargo has moved, the fight not yet.
      const at = state.x
      state.x = ferry.x
      ferryWalls(state, walls[0], walls[1])
      state.x = at
      for (const wall of walls) {
        const feet = player.y + player.h
        const inside = player.x + PLAYER_W > wall.x && player.x < wall.x + wall.w && player.y < wall.y + wall.h
        // Over it he comes down on its top, and whoever is in it must get out: no wall to either.
        if (feet > wall.y && !inside) out.push(wall)
      }
    },
    hits(px: number, py: number, pw: number, ph: number): boolean {
      feetBefore = feetNow
      feetNow = py + ph
      return ferryHitsPlayer(state, px, py, pw, ph, hazard)
    },
    strike(px: number, py: number, pw: number, ph: number, falling: boolean): boolean {
      return ferryStrike(state, px, py, pw, ph, falling, feetBefore)
    },
    bump(px: number, py: number, pw: number, ph: number, falling: boolean): BossBump | null {
      return ferryBump(state, px, py, pw, ph, falling, feetBefore, push) ? push : null
    },
    respawn(): void {
      respawnFerry(state)
      feetNow = Number.NaN
      feetBefore = Number.NaN
      if (ferry !== null) {
        // The sim has just put her back in her berth.
        state.x = ferry.x
        state.dx = 0
      }
    },
    defeated(): boolean {
      return ferryDefeated(state)
    },
    copy(): BossHook {
      return createFerryField({ state, started, feet: feetNow })
    },
    key(): string {
      const s = state
      return [s.round, Math.min(s.mooredF, FERRY_LAMP_ON_F), s.aboard ? 1 : 0, s.waitF, s.attack, s.attackF, s.bumpCooldown, s.flightF, s.flightX, s.flightFeet].join(':')
    },
    status(): BossStatus {
      const phase = ferryPhase(state)
      return {
        phase: Math.min(state.round, FERRY_ROUNDS - 1),
        hp: FERRY_ROUNDS - state.round,
        // The Baron's words for a warning and for a crash: the shell's cues and dust go by them.
        telegraph: phase === 'warn' ? 'announce' : phase === 'live' ? (ferryAttack(state) === 'crate' ? 'slam' : 'roll') : null,
        frames: state.frames,
        hitsLanded: state.hitsLanded,
        damageTaken: state.damageTaken,
        intro: false,
        invulnFrames: ferryLampLit(state) ? 0 : 1,
        window: phase === 'warn' ? 'windup' : phase === 'live' ? 'active' : phase === 'wreck' ? 'recovery' : null,
        sprites: writeSprites(state, ferry?.passing === true, pool, visible, drawn),
        clangs: state.clangs,
        clonks: state.clonks,
        lastBump: state.lastBump,
        ownHitSound: true,
        cueX: state.x + (phase === 'live' ? FERRY_CRATE_PX + FERRY_CRATE_W / 2 : FERRY_LAMP_PX),
        cueY: phase === 'live' ? FERRY_DECK_Y : FERRY_DECK_Y - FERRY_BOILER_H,
      }
    },
  }
}

/** A place on the steam flight, for its trail. */
const spot = { x: 0, feet: 0 }

function loose(p: MutableSprite): void {
  p.dx = 0
  p.behind = false
}

/** What there is to see of the fight this frame: the rule boxes of `ferry.ts`, so picture and fight agree. */
function writeSprites(s: FerryState, passing: boolean, pool: MutableSprite[], visible: MutableSprite[], box: BoxOut): readonly BossSprite[] {
  let n = 0
  const put = (name: string, x: number, y: number, w: number, h: number, frame = 0): void => {
    const p = pool[n]
    p.name = name
    p.x = x
    p.y = y
    p.w = w
    p.h = h
    p.frame = frame
    p.dx = s.dx
    p.ax = undefined
    p.ay = undefined
    p.behind = passing
    visible[n++] = p
  }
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

  const mood = ferryMood(s)
  const houseX = s.x + FERRY_HOUSE_PX
  const houseY = FERRY_DECK_Y - FERRY_HOUSE_H
  for (let i = 0; i < FERRY_ROUNDS; i++) put(i < s.hitsLanded ? 'ferry-lamp-out' : 'ferry-lamp-on', s.x + FERRY_BOILER_PX + 7 + 13 * i, FERRY_DECK_Y + 11, 8, 8)
  put('ferry-house', houseX, houseY, FERRY_HOUSE_W, FERRY_HOUSE_H, FERRY_MOOD_FRAME[mood])
  const hop = s.flightF >= 0 && s.flightF < CAP_HOP_F ? s.flightF / CAP_HOP_F : 0
  put('ferry-cap', houseX, houseY + (mood === 'beaten' ? CAP_DOWN_PX : -Math.round(4 * CAP_HOP_PX * hop * (1 - hop))), FERRY_HOUSE_W, 25, FERRY_MOOD_FRAME[mood])
  const boiler = ferryBoiler(s)
  put('ferry-boiler', s.x + FERRY_BOILER_PX, FERRY_DECK_Y - FERRY_BOILER_H, FERRY_BOILER_W, FERRY_BOILER_H, FERRY_BOILER_FRAME[boiler])
  const whole = boiler === 'open' || boiler === 'shut'
  if (lit) put('fists-lamp-glow', lampX - 14, lampY - 8, 28, 24)
  // A burst boiler has lost its lamp.
  if (whole) put(lit ? 'fists-lamp-lit' : 'fists-lamp-dark', lampX - FERRY_LAMP_W / 2, lampY, FERRY_LAMP_W, FERRY_LAMP_H)
  if (lit) put('fists-arrow', lampX - 3, lampY - 13, 7, 5)

  // The two hatches show from her berth on in the rounds that use them, and not yet on the way there.
  if (s.round >= 1 && !passing && s.flightF < 0 && !ferryDefeated(s)) {
    const rattle = attack === 'barrel' && phase === 'warn' && Math.floor(s.attackF / RATTLE_F) % 2 === 0 ? 1 : 0
    put('ferry-hatch', s.x + FERRY_BARREL_FROM_PX - 10, FERRY_DECK_Y - 2 - rattle, 20, 4)
    put('ferry-hatch', s.x + FERRY_BARREL_TO_PX - 10, FERRY_DECK_Y - 2, 20, 4)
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
    }
  }
  // What hangs in the air stays where it is while she steams on, and in front of everything.
  if (s.flightF >= 0) {
    for (let f = s.flightF - (s.flightF % TRAIL_EVERY_F); f > 0 && s.flightF - f < TRAIL_F; f -= TRAIL_EVERY_F) {
      ferryFlightAt(s, f, spot)
      put('ferry-trail', spot.x + PLAYER_W / 2, spot.feet, 0, 0, s.flightF - f)
      loose(visible[n - 1])
    }
    if (s.flightF < BURST_CLOUD_F) {
      put('ferry-burst', s.flightX + PLAYER_W / 2, FERRY_DECK_Y - FERRY_BOILER_H, 0, 0, s.flightF)
      loose(visible[n - 1])
    }
  }
  visible.length = n
  return visible
}
