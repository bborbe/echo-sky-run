// The bridge between the ferry's rules (`ferry.ts`) and the level sim: it owns the fight's state, finds the
// ferry among the level's cargo, sends her from berth to berth, carries Pip through the steam flight, and
// passes on what is drawn (`ferry-show.ts`).

import { sendShip, type Cargo, type CargoField } from '../game/cargo.ts'
import type { BossBump, BossCarry, BossEcho, BossHook, BossStatus } from '../game/sim.ts'
import type { BoxOut, Prop } from '../game/props.ts'
import type { Box } from '../physics/collision.ts'
import { PLAYER_W, TILE } from '../physics/constants.ts'
import type { PlayerState } from '../physics/player.ts'
import {
  advanceFerry,
  createFerryState,
  FERRY_BOILER_H,
  FERRY_CRATE_PX,
  FERRY_CRATE_W,
  FERRY_DECK_Y,
  FERRY_FLIGHT_F,
  FERRY_LAMP_ON_F,
  FERRY_LAMP_PX,
  FERRY_ROUNDS,
  FERRY_WALL_COLS,
  ferryAttack,
  ferryBump,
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
import {
  FERRY_CRATE_LANDS_F,
  FERRY_FACE_END_PX,
  createFerryShow,
  ferryCue,
  ferryDrift,
  ferryEndingPip,
  ferryViewAt,
  stepFerryEnding,
  stepFerryEntrance,
  stepFerryShow,
  writeFerry,
} from './ferry-show.ts'

export interface FerryField extends BossHook {
  readonly state: FerryState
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
export function createFerryField(from?: { readonly state: FerryState; readonly started: boolean; readonly feet: number; readonly dusk: number }): FerryField {
  const state = from === undefined ? createFerryState() : { ...from.state }
  let started = from?.started ?? false
  /** Pip's feet on the latest step and the one before: a fast fall cannot skip the lamp. */
  let feetNow = from?.feet ?? Number.NaN
  let feetBefore = Number.NaN
  let pipX = 0
  let reducedMotion = false
  /** How far out of her berth she was before the latest step, unknown before the first; and whether it cast her off. */
  let sailedBefore = Number.NaN
  let castsOff = false
  /** True while the latest step had the boss carrying Pip in the steam flight. */
  let carried = false
  const pip = { x: 0, feet: 0, cheers: false }
  let ferry: Cargo | null = null
  const carry: { x: number; feet: number } = { x: 0, feet: 0 }
  const push = { vx: 0, vy: 0 }
  const hazard: BoxOut = { x: 0, y: 0, w: 0, h: 0 }
  const walls: readonly [BoxOut, BoxOut] = [{ x: 0, y: 0, w: 0, h: 0 }, { x: 0, y: 0, w: 0, h: 0 }]
  const show = createFerryShow()
  if (from !== undefined) show.dusk = from.dusk

  /** Place the fight in the round Pip starts in, with the ferry already in that round's berth. */
  const startAt = (cargo: CargoField, playerX: number): Cargo => {
    const ship = findFerry(cargo)
    ferry = ship
    if (!started) {
      // The debug URL may start him in a later round.
      started = true
      state.round = roundAt(playerX)
      state.hitsLanded = state.round
      if (state.round === FERRY_ROUNDS - 1) show.dusk = 1
      sendShip(ship, state.round, true)
    }
    state.x = ship.x
    return ship
  }

  return {
    state,
    sealsGoal: true,
    hidesGoal: true,
    keepsInView: FERRY_DECK_Y + 24,
    prime(cargo: CargoField, playerX: number): void {
      startAt(cargo, playerX)
    },
    steer(cargo: CargoField, player: PlayerState): BossCarry | null {
      // Looked up every step: a copied sim has a ship of its own.
      const ship = startAt(cargo, player.x)
      carried = false
      if (ferryDefeated(state)) return null
      if (player.grounded) {
        const middle = player.x + PLAYER_W / 2
        state.aboard = !ship.passing && player.y + player.h === ship.y && middle > ship.x && middle < ship.x + ship.w
      }
      if (state.flightF < 0) return null
      if (state.flightF === 0) sendShip(ship, state.round)
      state.flightF += 1
      ferryFlightAt(state, state.flightF, carry)
      if (state.flightF >= FERRY_FLIGHT_F) state.flightF = -1
      carried = true
      return carry
    },
    step(_echoes: readonly BossEcho[], _props: readonly Prop[]): void {
      if (ferry !== null) {
        state.x = ferry.x
        state.dx = ferry.x - ferry.prevX
        state.mooredF = ferry.passing ? 0 : state.mooredF + 1
        castsOff = !ferry.passing && ferry.sailed > 0 && sailedBefore === 0
        sailedBefore = ferry.sailed
      }
      advanceFerry(state)
      stepFerryShow(state, show)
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
      pipX = px
      return ferryHitsPlayer(state, px, py, pw, ph, hazard)
    },
    strike(px: number, py: number, pw: number, ph: number, falling: boolean): boolean {
      return ferryStrike(state, px, py, pw, ph, falling, feetBefore)
    },
    bump(px: number, py: number, pw: number, ph: number, falling: boolean): BossBump | null {
      return ferryBump(state, px, py, pw, ph, falling, feetBefore, push) ? push : null
    },
    entranceStep(skip: boolean): void {
      stepFerryEntrance(show, skip)
    },
    beginEnding(): void {
      if (show.endingF >= 0) return
      show.endingF = 0
      show.wonX = pipX
      show.wonFeet = feetNow
    },
    stepEnding(skip = false): boolean {
      return stepFerryEnding(show, skip)
    },
    endingPip(): BossCarry & { readonly cheers: boolean } {
      ferryEndingPip(state, show, reducedMotion, pip)
      return pip
    },
    setReducedMotion(on: boolean): void {
      reducedMotion = on
    },
    respawn(): void {
      respawnFerry(state)
      carried = false
      // After a death the fight starts at once.
      show.entranceF = -1
      show.pan = 0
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
      return createFerryField({ state, started, feet: feetNow, dusk: show.dusk })
    },
    key(): string {
      const s = state
      return [
        s.round, Math.min(s.mooredF, FERRY_LAMP_ON_F), s.aboard ? 1 : 0, s.cameAboard ? 1 : 0, s.armed ? 1 : 0, s.waitF, s.attack, s.attackF, s.bumpCooldown,
        s.flightF, s.flightX, s.flightFeet,
      ].join(':')
    },
    status(): BossStatus {
      const phase = ferryPhase(state)
      return {
        phase: Math.min(state.round, FERRY_ROUNDS - 1),
        hp: FERRY_ROUNDS - state.round,
        // The Baron's words for a warning and for a crash: the shell's cues and dust go by them. The crate's
        // dust and shake belong on the frame it lands, not on the frame it lets go.
        telegraph: phase === 'warn' ? 'announce' : phase === 'live' ? (ferryAttack(state) === 'crate' ? (state.attackF >= FERRY_CRATE_LANDS_F ? 'slam' : null) : 'roll') : null,
        frames: state.frames,
        hitsLanded: state.hitsLanded,
        damageTaken: state.damageTaken,
        intro: false,
        invulnFrames: ferryLampLit(state) ? 0 : 1,
        window: phase === 'warn' ? 'windup' : phase === 'live' ? 'active' : phase === 'wreck' ? 'recovery' : null,
        sprites: writeFerry(state, show, ferry?.passing === true, ferry?.sailed ?? 0),
        dusk: show.dusk,
        viewRight: state.aboard || show.endingF >= 0 ? state.x + ferryDrift(show) + FERRY_FACE_END_PX : undefined,
        entrance: show.entranceF >= 0,
        entranceFrame: Math.max(0, show.entranceF),
        endingFrame: show.endingF,
        viewAt: ferryViewAt(state),
        viewShare: show.pan,
        carrying: carried,
        ribbon: 'ferry-ribbon',
        clangs: state.clangs,
        clonks: state.clonks,
        lastBump: state.lastBump,
        ownHitSound: true,
        cue: ferryCue(state, show, castsOff),
        cueX: state.x + (phase === 'live' ? FERRY_CRATE_PX + FERRY_CRATE_W / 2 : FERRY_LAMP_PX),
        cueY: phase === 'live' ? FERRY_DECK_Y : FERRY_DECK_Y - FERRY_BOILER_H,
      }
    },
  }
}
