// A glow well: a shaft with a treasure at the bottom, a gate the treasure opens, and light that wakes
// when the treasure is taken. The light first swells in the floor, then rises, holds and sinks back
// for good. Standing in it hurts. A well without `light` is the safe one a room teaches with.
//
// The treasure is either one of the level's Relic Coins (`coin`, a `c` tile) or a glow seed: a well
// treasure placed by coordinates in the well's own spec, so a room with more wells than the three
// coins needs no new tile letter. The gate stays open once the treasure is taken, seed or coin.
//
// Pure and deterministic: the light's height is a function of the frames since the coin was taken. A
// level opts in through `SimRules.wells`; without it nothing here runs. The reachability solver copies
// and keys this state on a warp level; `level-rules.guard.test.ts` refuses a level with wells and no
// warp rule.

import type { Box } from '../physics/collision.ts'
import { EPS, TILE } from '../physics/constants.ts'
import type { RelicCoin } from './relic-coins.ts'

/** The gate is three tiles tall, written by its bottom tile like every door. */
export const GATE_TILES_H = 3
/** How long the light stays at its highest, and how fast it sinks, in frames and px per frame. */
export const LIGHT_HOLD_F = 60
export const LIGHT_SINK_PX_F = 2
/** Pip's feet may be this deep in the light before it hurts: its rim is a warning, not a trap. */
export const LIGHT_GRACE_PX = 8

/** A rectangle of open cells that fills with light, `floorRow` being the solid row under it. */
export interface WellLightSpec {
  readonly firstCol: number
  readonly lastCol: number
  readonly floorRow: number
  /** The highest the surface ever gets, in level px. Whatever stands above it is safe. */
  readonly topY: number
  /**
   * Frames from the grab until the light leaves the floor. It creeps at first, so it is seen long before
   * it hurts, and is up to `risePxF` after `creepF` frames.
   */
  readonly wakeF: number
  readonly creepF: number
  readonly risePxF: number
}

export interface GlowWellSpec {
  /** The Relic Coin (`c` tile) at the bottom of the well. Exactly one of `coin` and `seed` is set. */
  readonly coin?: { readonly col: number; readonly row: number }
  /** A glow seed: a well treasure that is not a Relic Coin, placed by its top-left cell. */
  readonly seed?: { readonly col: number; readonly row: number }
  readonly gate: { readonly col: number; readonly row: number }
  readonly light?: WellLightSpec
}

export interface GlowWell {
  readonly spec: GlowWellSpec
  /** The treasure: the Relic Coin `coin` names, or a glow seed of its own (not in the Relic Coin list). */
  readonly coin: RelicCoin
  /** True when the treasure is a glow seed, not one of the level's Relic Coins. */
  readonly seed: boolean
  readonly gate: Box
  /** Frames since the treasure was taken, -1 before. Stops counting once the light has gone. */
  sinceF: number
}

export function createGlowWells(specs: readonly GlowWellSpec[], coins: readonly RelicCoin[]): GlowWell[] {
  return specs.map((spec) => {
    if ((spec.coin === undefined) === (spec.seed === undefined)) {
      throw new Error(`glow well: give exactly one of coin or seed at gate ${spec.gate.col},${spec.gate.row}`)
    }
    const h = GATE_TILES_H * TILE
    const gate = { x: spec.gate.col * TILE, y: (spec.gate.row + 1) * TILE - h, w: TILE, h }
    if (spec.seed !== undefined) {
      const seed: RelicCoin = { x: spec.seed.col * TILE, y: spec.seed.row * TILE, collected: false }
      return { spec, coin: seed, seed: true, gate, sinceF: -1 }
    }
    const at = spec.coin!
    const coin = coins.find((c) => c.x === at.col * TILE && c.y === at.row * TILE)
    if (coin === undefined) throw new Error(`glow well: no Relic Coin at ${at.col},${at.row}`)
    return { spec, coin, seed: false, gate, sinceF: -1 }
  })
}

/** One shared seed box, so the collect pass does not allocate per seed per frame. */
const SEED_BOX = { x: 0, y: 0, w: TILE, h: TILE }

/** True when the two boxes overlap on both axes. Touching exactly does not count. */
function overlapsSeed(a: Box, b: Box): boolean {
  return a.x + a.w > b.x + EPS && a.x < b.x + b.w - EPS && a.y + a.h > b.y + EPS && a.y < b.y + b.h - EPS
}

/** Collect every uncollected glow seed Pip overlaps. Returns how many this call collected. */
export function collectGlowSeeds(wells: readonly GlowWell[], player: Box): number {
  let got = 0
  for (const well of wells) {
    if (!well.seed || well.coin.collected) continue
    SEED_BOX.x = well.coin.x
    SEED_BOX.y = well.coin.y
    if (overlapsSeed(player, SEED_BOX)) {
      well.coin.collected = true
      got += 1
    }
  }
  return got
}

/** Frames from the grab until the well is calm again. */
export function wellLastsF(well: GlowWell): number {
  const light = well.spec.light
  if (light === undefined) return GATE_OPENS_F
  return Math.ceil(light.wakeF + riseF(light) + LIGHT_HOLD_F + (light.floorRow * TILE - light.topY) / LIGHT_SINK_PX_F)
}

/** Frames the light takes from the floor to its highest. */
function riseF(light: WellLightSpec): number {
  return (light.floorRow * TILE - light.topY) / light.risePxF + light.creepF / 2
}

/** The coin is seen to fly to the gate's lock, and the gate then slides up. The solid gate is gone at once. */
export const COIN_FLIES_F = 34
export const GATE_OPENS_F = 60

/** How high the light stands over the well's floor now, in px. */
export function lightHeight(well: GlowWell): number {
  const light = well.spec.light
  if (light === undefined || well.sinceF < light.wakeF) return 0
  const reach = light.floorRow * TILE - light.topY
  const t = well.sinceF - light.wakeF
  if (t < light.creepF) return (light.risePxF * t * t) / (2 * light.creepF)
  if (t < riseF(light)) return light.risePxF * (t - light.creepF / 2)
  const sinking = t - riseF(light) - LIGHT_HOLD_F
  return Math.max(0, Math.min(reach, reach - sinking * LIGHT_SINK_PX_F))
}

/** Advance every well one fixed step. Call it after the frame's coins are collected. */
export function stepGlowWells(wells: readonly GlowWell[]): void {
  for (const well of wells) {
    if (well.coin.collected && well.sinceF < wellLastsF(well)) well.sinceF += 1
  }
}

/** Append the gates still shut to the frame's solids. */
export function fillWellGates(wells: readonly GlowWell[], out: Box[]): void {
  for (const well of wells) if (!well.coin.collected) out.push(well.gate)
}

/** True when a well's light reaches Pip. */
export function lightHurts(wells: readonly GlowWell[], player: Box): boolean {
  for (const well of wells) {
    const light = well.spec.light
    if (light === undefined) continue
    const h = lightHeight(well)
    if (h <= LIGHT_GRACE_PX) continue
    const floor = light.floorRow * TILE
    const feet = player.y + player.h
    if (player.x + player.w <= light.firstCol * TILE || player.x >= (light.lastCol + 1) * TILE) continue
    if (feet > floor - h + LIGHT_GRACE_PX && player.y < floor) return true
  }
  return false
}
