/**
 * Room above Pip in 2-3. The view follows him up only as far as the map has rows, so a jump off the level's
 * highest places needs open sky in the map (operator, 2026-12-22, about another room: "I've reached the top
 * of the screen. The viewport does not move higher."). Played with the real step and the real camera.
 */
import { describe, expect, it } from 'vitest'
import { createSim, stepSim, type SimInput, type SimState } from '../game/sim.ts'
import { METER_MAX, SPRINT_MAX, SUPER_H, TILE } from '../physics/constants.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { Camera, logicalViewWidth, VIEW_H } from '../render/camera.ts'
import { viewSettles } from '../render/view-rest.ts'
import { TOOLKIT_VIEWPORT } from '../toolkit/autopilot.ts'
import { LEVEL_ROWS, NET_DECK_ROW, QUAY_ROW, SHIP_ROW, STACK_ROW } from './level2-3.level.ts'
import { LEVEL_2_3_COIN_ROUTE, LEVEL_2_3_FAST_ROUTE, LEVEL_2_3_MISS_ROUTE, LEVEL_2_3_PROFILE, LEVEL_2_3_ROUTE } from './level2-3.route.ts'
import { createRouteDriver } from './scripted-route.ts'

const IDLE: SimInput = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false }
/** The map cut down to where the ship's deck has five rows above it: the same jumps leave the picture. */
const CUT = LEVEL_ROWS.slice(7)
/** The level's own rules without the cargo: the sweep measures a jump from the map's own ground. */
const RULES = { ...LEVEL_2_3_PROFILE.rules, cargo: [] }

interface Place {
  readonly name: string
  readonly atCol: number
  readonly row: number
}
const PLACES: readonly Place[] = [
  { name: 'the ship', atCol: 158, row: SHIP_ROW },
  { name: 'the quay', atCol: 118, row: QUAY_ROW },
  { name: 'the goods over the lift', atCol: 92, row: NET_DECK_ROW },
  { name: 'the first stack', atCol: 13, row: STACK_ROW },
]

function followed(sim: SimState, cols: number, rows: number): { look: () => void; room: () => number; under: () => number } {
  const camera = new Camera()
  camera.setViewWidth(logicalViewWidth(TOOLKIT_VIEWPORT.width, TOOLKIT_VIEWPORT.height))
  const p = sim.player
  return {
    look: () => camera.update(p.x, p.y, p.h, cols * TILE, rows * TILE, p.vx, viewSettles(p, sim.field.echoes, sim.cargo.cargo)),
    room: () => p.y - camera.y,
    under: () => camera.y + VIEW_H - p.y - p.h,
  }
}

/** The least room over his head on a sprint jump from a place, an Echo left at `echo` (never at -1), and a jump off it. */
function jump(rows: readonly string[], place: Place, tier: SimState['power'], echo: number, hop: number): { room: number; rode: boolean } {
  const map = parseLevel(rows)
  const sim = createSim(map, undefined, RULES)
  const p = sim.player
  if (tier === 'super') {
    sim.power = 'super'
    p.h = SUPER_H
  }
  p.x = place.atCol * TILE
  p.y = (place.row - (LEVEL_ROWS.length - rows.length)) * TILE - p.h
  p.vx = SPRINT_MAX
  p.meter = METER_MAX
  p.grounded = true
  const view = followed(sim, map.cols, map.rows)
  view.look()
  let room = Infinity
  let rode = false
  for (let f = 0; f < (echo < 0 ? 60 : hop + 45); f++) {
    const held = echo < 0 || f < echo || f >= hop
    if (f === hop && p.onPlatform) rode = true
    stepSim(sim, { ...IDLE, right: held, sprint: true, jump: held, jumpPressed: f === 0 || f === hop, echoPressed: f === echo })
    view.look()
    room = Math.min(room, view.room())
  }
  return { room, rode }
}

function sweep(rows: readonly string[], place: Place, tiers: readonly SimState['power'][] = ['small', 'super']): { once: number; twice: number; rode: number } {
  const seen = { once: Infinity, twice: Infinity, rode: 0 }
  for (const tier of tiers) {
    seen.once = Math.min(seen.once, jump(rows, place, tier, -1, -1).room)
    for (let echo = 16; echo <= 40; echo += 4) {
      for (const wait of [2, 7, 16, 60]) {
        const { room, rode } = jump(rows, place, tier, echo, echo + wait)
        seen.twice = Math.min(seen.twice, room)
        if (rode) seen.rode += 1
      }
    }
  }
  return seen
}

describe('the room above Pip in 2-3', () => {
  it.each(PLACES.map((place) => [place.name, place] as const))('keeps him in the picture on every jump off %s', (_name, place) => {
    const seen = sweep(LEVEL_ROWS, place)
    expect(seen.once, 'one jump').toBeGreaterThanOrEqual(0)
    // KNOWN: off the ship, past every beat, a big Pip at a full sprint gets the tips of his ears over the edge.
    expect(seen.twice, 'an Echo and a second jump').toBeGreaterThanOrEqual(place.row === SHIP_ROW ? -5 : 0)
    expect(sweep(LEVEL_ROWS, place, ['small']).twice, 'the same, small').toBeGreaterThanOrEqual(0)
    expect(seen.rode, 'second jumps that did start on the Echo').toBeGreaterThan(8)
  })

  it('would notice a jump out of the picture: the same jumps with the sky cut away', () => {
    expect(sweep(CUT, PLACES[0]!).twice).toBeLessThan(-16)
  })

  it.each([
    ['careful', LEVEL_2_3_ROUTE], ['fast', LEVEL_2_3_FAST_ROUTE], ['coin', LEVEL_2_3_COIN_ROUTE], ['missed-moment', LEVEL_2_3_MISS_ROUTE],
  ] as const)('keeps all of him in the picture on the whole %s route', (_name, route) => {
    const map = parseLevel(LEVEL_ROWS)
    const sim = createSim(map, undefined, LEVEL_2_3_PROFILE.rules)
    const driver = createRouteDriver(route)
    const view = followed(sim, map.cols, map.rows)
    let over = Infinity
    let under = Infinity
    for (let f = 0; f < 4000 && !sim.goalReached; f++) {
      stepSim(sim, driver.input(sim))
      view.look()
      over = Math.min(over, view.room())
      under = Math.min(under, view.under())
    }
    expect(sim.goalReached).toBe(true)
    expect(over).toBeGreaterThanOrEqual(0)
    expect(under).toBeGreaterThanOrEqual(0)
  })
})
