// A glow well: a shaft with a Relic Coin at the bottom, a gate the coin opens, and light that wakes when
// the coin is taken. The light first swells in the floor, then rises, holds and sinks back for good.
// Standing in it hurts. A well without `light` is the safe one a room teaches with.
//
// Pure and deterministic: the light's height is a function of the frames since the coin was taken. A
// level opts in through `SimRules.wells`; without it nothing here runs. The reachability solver does not
// key on this state yet, so a shipped level that uses a well has to add it there first;
// `level-rules.guard.test.ts` fails until it does.

import type { Box } from '../physics/collision.ts'
import { TILE } from '../physics/constants.ts'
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
  readonly coin: { readonly col: number; readonly row: number }
  readonly gate: { readonly col: number; readonly row: number }
  readonly light?: WellLightSpec
}

export interface GlowWell {
  readonly spec: GlowWellSpec
  readonly coin: RelicCoin
  readonly gate: Box
  /** Frames since the coin was taken, -1 before. Stops counting once the light has gone. */
  sinceF: number
}

export function createGlowWells(specs: readonly GlowWellSpec[], coins: readonly RelicCoin[]): GlowWell[] {
  return specs.map((spec) => {
    const coin = coins.find((c) => c.x === spec.coin.col * TILE && c.y === spec.coin.row * TILE)
    if (coin === undefined) throw new Error(`glow well: no Relic Coin at ${spec.coin.col},${spec.coin.row}`)
    const h = GATE_TILES_H * TILE
    return { spec, coin, gate: { x: spec.gate.col * TILE, y: (spec.gate.row + 1) * TILE - h, w: TILE, h }, sinceF: -1 }
  })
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
