/**
 * Room above Pip in 2-2. The view follows him up only as far as the map has rows, so a jump off the level's
 * highest places needs open sky in the map (operator, 2026-12-22, about another room: "I've reached the top
 * of the screen. The viewport does not move higher."). Played with the real step and the real camera.
 */
import { describe, expect, it } from 'vitest'
import { createSim, stepSim, type SimInput, type SimState } from '../game/sim.ts'
import { METER_MAX, SPRINT_MAX, SUPER_H, TILE } from '../physics/constants.ts'
import { isOneWay, isSolid, parseLevel, tileAt } from '../physics/tilemap.ts'
import { Camera, CAMERA_REST_LINE_Y, logicalViewWidth, VIEW_H } from '../render/camera.ts'
import { viewSettles } from '../render/view-rest.ts'
import { TOOLKIT_VIEWPORT } from '../toolkit/autopilot.ts'
import { CARGO, DOCK_ROW, GOODS_ROW, HIGH_ROW, LEVEL_META, LEVEL_ROWS, MOMENT, SKY_ROWS } from './level2-2.level.ts'
import { LEVEL_2_2_FAST_ROUTE, LEVEL_2_2_PROFILE, LEVEL_2_2_ROUTE } from './level2-2.route.ts'
import { createRouteDriver, type RouteWaypoint } from './scripted-route.ts'

const IDLE: SimInput = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false }
/** The rows of open sky on top. Without them the highest cargo has too few rows above it. */
const SKY = SKY_ROWS
const NO_SKY = LEVEL_ROWS.slice(SKY)
/** The map cut down to where the far dock has eight rows above it: the same jumps leave the picture. */
const CUT = LEVEL_ROWS.slice(18)
/** The level's own rules without the cargo: the sweep measures a jump from the map's own ground. */
const RULES = { ...LEVEL_2_2_PROFILE.rules, cargo: [] }
/** The underside of the roof over the yard, in px: the row below the last roof row. */
const ROOF_UNDERSIDE_Y = (SKY_ROWS + 15 + 1) * TILE

interface Place {
  readonly name: string
  readonly atCol: number
  readonly row: number
}
/** The highest places he can stand on: the far dock, the two goods stacks and the dock. */
const PLACES: readonly Place[] = [
  { name: 'the far dock', atCol: 170, row: HIGH_ROW },
  { name: 'the practice goods', atCol: 137, row: GOODS_ROW },
  { name: 'the first goods', atCol: 22, row: GOODS_ROW },
  { name: 'the dock', atCol: 40, row: DOCK_ROW },
]

interface Seen {
  /** The least room between the picture's top edge and his head, in px: below 0 he is out of it. */
  room: number
  /** How often he stood on the Echo before the second jump. */
  rode: number
}

/** Jump at a full sprint from a place, leave an Echo `echo` frames in (never at -1), and jump again off it at `hop`. */
function jump(rows: readonly string[], place: Place, tier: SimState['power'], echo: number, hop: number, seen: Seen): void {
  const map = parseLevel(rows)
  const sim = createSim(map, undefined, RULES)
  if (tier === 'super') {
    sim.power = 'super'
    sim.player.h = SUPER_H
  }
  sim.player.x = place.atCol * TILE
  sim.player.y = (place.row - (LEVEL_ROWS.length - rows.length)) * TILE - sim.player.h
  sim.player.vx = SPRINT_MAX
  sim.player.meter = METER_MAX
  const camera = new Camera()
  camera.setViewWidth(logicalViewWidth(TOOLKIT_VIEWPORT.width, TOOLKIT_VIEWPORT.height))
  const look = (settles: boolean): void => camera.update(sim.player.x, sim.player.y, sim.player.h, map.cols * TILE, map.rows * TILE, sim.player.vx, settles)
  look(true)
  for (let f = 0; f < (echo < 0 ? 60 : hop + 45); f++) {
    const held = echo < 0 || f < echo || f >= hop
    if (f === hop && sim.player.onPlatform) seen.rode++
    stepSim(sim, { ...IDLE, right: held, sprint: true, jump: held, jumpPressed: f === 0 || f === hop, echoPressed: f === echo })
    look(viewSettles(sim.player, sim.field.echoes))
    seen.room = Math.min(seen.room, sim.player.y - camera.y)
  }
}

function sweep(rows: readonly string[], place: Place, withEcho: boolean): Seen {
  const seen: Seen = { room: Infinity, rode: 0 }
  for (const tier of ['small', 'super'] as const) {
    if (!withEcho) jump(rows, place, tier, -1, -1, seen)
    // Left on the way up, at the top and on the way down; and off it at once, or after the view has settled.
    else for (let echo = 16; echo <= 40; echo += 2) for (const wait of [2, 4, 7, 11, 16, 60]) jump(rows, place, tier, echo, echo + wait, seen)
  }
  return seen
}

/** What the picture shows of the last ride, from the lift of the moment until he is on the far dock. */
interface LastRide {
  frames: number
  /** Frames with the roof's underside above the picture's bottom edge. */
  roof: number
  /** Frames with the far dock's top in the picture. */
  dock: number
  /** The least room over his head on the whole route, in px. */
  room: number
}

function lastRide(route: readonly RouteWaypoint[]): LastRide {
  const map = parseLevel(LEVEL_ROWS)
  const sim = createSim(map, undefined, LEVEL_2_2_PROFILE.rules)
  const driver = createRouteDriver(route)
  const camera = new Camera()
  const viewW = logicalViewWidth(TOOLKIT_VIEWPORT.width, TOOLKIT_VIEWPORT.height)
  camera.setViewWidth(viewW)
  const seen: LastRide = { frames: 0, roof: 0, dock: 0, room: Infinity }
  for (let f = 0; f < 4000 && !sim.goalReached; f++) {
    stepSim(sim, driver.input(sim))
    const p = sim.player
    camera.update(p.x, p.y, p.h, map.cols * TILE, map.rows * TILE, p.vx, viewSettles(p, sim.field.echoes, sim.cargo.cargo))
    seen.room = Math.min(seen.room, p.y - camera.y)
    if (!p.onPlatform || p.x < MOMENT.lift.col * TILE || p.x > MOMENT.farDock.from * TILE) continue
    seen.frames++
    if (ROOF_UNDERSIDE_Y <= camera.y + VIEW_H) seen.roof++
    if (HIGH_ROW * TILE <= camera.y + VIEW_H) seen.dock++
  }
  return seen
}

describe('the view on the last ride of 2-2', () => {
  const ROUTES = [['careful', LEVEL_2_2_ROUTE], ['fast', LEVEL_2_2_FAST_ROUTE]] as const

  it.each(ROUTES)('shows the roof and the far dock all the way, and Pip, on the %s route', (_, route) => {
    const seen = lastRide(route)
    expect(seen.frames).toBeGreaterThan(60)
    expect(seen.roof).toBe(seen.frames)
    expect(seen.dock).toBe(seen.frames)
    expect(seen.room).toBeGreaterThanOrEqual(0)
  })
})

describe('the room above Pip in 2-2', () => {
  for (const place of PLACES) {
    it(`keeps him in the picture on every jump off ${place.name}`, () => {
      expect(sweep(LEVEL_ROWS, place, false).room, 'one jump').toBeGreaterThanOrEqual(0)
      const twice = sweep(LEVEL_ROWS, place, true)
      expect(twice.room, 'an Echo and a second jump').toBeGreaterThanOrEqual(0)
      expect(twice.rode, 'second jumps that did start on the Echo').toBeGreaterThan(20)
    })
  }

  it('would notice a jump out of the picture off the far dock: the same jumps with the sky cut away', () => {
    expect(sweep(CUT, PLACES[0]!, false).room).toBeLessThan(sweep(LEVEL_ROWS, PLACES[0]!, false).room)
    expect(sweep(CUT, PLACES[0]!, true).room).toBeLessThan(-SUPER_H)
  })

  it('has nine free rows over every place he can stand on, cargo at its highest included', () => {
    const highest = (rows: readonly string[], cargo: readonly (typeof CARGO)[number][]): number => {
      const map = parseLevel(rows)
      let top = map.rows
      for (let row = 1; row < map.rows; row++) {
        for (let col = 0; col < map.cols; col++) {
          const ch = tileAt(map, col, row)
          if (isOneWay(ch) || (isSolid(ch) && !isSolid(tileAt(map, col, row - 1)))) top = Math.min(top, row)
        }
      }
      for (const c of cargo) {
        if (c.look === 'ship') continue
        top = Math.min(top, c.row + (c.path.axis === 'y' ? Math.min(0, c.path.tiles) : 0))
      }
      return top
    }
    expect(highest(LEVEL_ROWS, CARGO)).toBeGreaterThanOrEqual(CAMERA_REST_LINE_Y / TILE)
    // The moment's stack at the top of its shaft is the highest cargo: nine rows under the top.
    expect(highest(LEVEL_ROWS, CARGO)).toBe(SKY_ROWS + 1)
    // Without the sky rows the same cargo has one row under the top: the check would fail it.
    const sunk = CARGO.map((c) => (c.look === 'ship' ? c : { ...c, row: c.row - SKY }))
    expect(highest(NO_SKY, sunk)).toBe(1)
  })

  it('is open sky and nothing else: the roof and the walls reach the top, and air between them', () => {
    for (const row of LEVEL_ROWS.slice(0, SKY)) expect(row).toBe(LEVEL_ROWS[SKY])
    expect(LEVEL_META.artKit.winchHouses![0]!.fromRow).toBe(0)
  })
})
