/**
 * Room above Pip in 2-1. The view follows him up only as far as the map has rows, so a jump off the level's highest
 * places needs open sky in the map (operator, 2026-12-22, about another room: "I've reached the top of the screen.
 * The viewport does not move higher."). Played with the real step and the real camera.
 */
import { describe, expect, it } from 'vitest'
import { createSim, stepSim, type SimInput, type SimState } from '../game/sim.ts'
import { METER_MAX, SPRINT_MAX, SUPER_H, TILE } from '../physics/constants.ts'
import { isOneWay, isSolid, parseLevel, tileAt } from '../physics/tilemap.ts'
import { Camera, CAMERA_REST_LINE_Y, logicalViewWidth, VIEW_H } from '../render/camera.ts'
import { viewSettles } from '../render/view-rest.ts'
import { TOOLKIT_VIEWPORT } from '../toolkit/autopilot.ts'
import { BUOY_COLS, HIGH_ROW, LEVEL_META, LEVEL_ROWS, MOMENT, ROLL } from './level2-1.level.ts'
import { LEVEL_2_1_FAST_ROUTE, LEVEL_2_1_PROFILE, LEVEL_2_1_ROUTE } from './level2-1.route.ts'
import { createRouteDriver, type RouteWaypoint } from './scripted-route.ts'

const IDLE: SimInput = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false }
/** The rows of open sky on top. Without them the level is the one that let him out of the picture. */
const SKY = 11
const NO_SKY = LEVEL_ROWS.slice(SKY)

interface Place {
  readonly name: string
  readonly atCol: number
  readonly row: number
}
/** The warehouse stack from its left post and past its right one, and the crate at the quay's edge, a row over it. */
const PLACES: readonly Place[] = [
  { name: 'the stack', atCol: 117, row: HIGH_ROW },
  { name: 'the end of the stack', atCol: 126, row: HIGH_ROW },
  { name: 'the crate on the quay', atCol: 61, row: HIGH_ROW - 1 },
  { name: 'the casting plank', atCol: ROLL.plank.fromCol, row: ROLL.plank.row },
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
  const sim = createSim(map, undefined, LEVEL_2_1_PROFILE.rules)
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

/** What the picture shows of the last ride, from his first step on the Echo until he is over the ship. */
interface LastRide {
  frames: number
  /** Frames with the waterline, and so the whole of every buoy near him, above the picture's bottom edge. */
  water: number
  /** The fewest buoys in the picture on a frame, from the launch to the last of them. */
  buoys: number
  /** The least room over his head on the whole route, in px. */
  room: number
  /** The view's longest way up or down in one frame of the ride, getting on and off included, in px. */
  step: number
}

function lastRide(route: readonly RouteWaypoint[], settles: (sim: SimState) => boolean): LastRide {
  const map = parseLevel(LEVEL_ROWS)
  const sim = createSim(map, undefined, LEVEL_2_1_PROFILE.rules)
  const driver = createRouteDriver(route)
  const camera = new Camera()
  const viewW = logicalViewWidth(TOOLKIT_VIEWPORT.width, TOOLKIT_VIEWPORT.height)
  camera.setViewWidth(viewW)
  const seen: LastRide = { frames: 0, water: 0, buoys: Infinity, room: Infinity, step: 0 }
  for (let f = 0; f < 4000 && !sim.goalReached; f++) {
    stepSim(sim, driver.input(sim))
    const p = sim.player
    const before = camera.y
    camera.update(p.x, p.y, p.h, map.cols * TILE, map.rows * TILE, p.vx, settles(sim))
    seen.room = Math.min(seen.room, p.y - camera.y)
    if (p.x > (MOMENT.edgeCol + 1) * TILE) seen.step = Math.max(seen.step, Math.abs(camera.y - before))
    if (!p.onPlatform || p.x < (MOMENT.edgeCol + 1) * TILE || p.x > MOMENT.landCol * TILE) continue
    seen.frames++
    if (LEVEL_META.artKit.buoys!.waterY <= camera.y + VIEW_H) seen.water++
    seen.buoys = Math.min(seen.buoys, BUOY_COLS.filter((c) => c * TILE >= camera.x && (c + 1) * TILE <= camera.x + viewW).length)
  }
  return seen
}

describe('the view on the last ride of 2-1', () => {
  const ROUTES = [['careful', LEVEL_2_1_ROUTE], ['fast', LEVEL_2_1_FAST_ROUTE]] as const

  it.each(ROUTES)('shows the water and the buoys all the way, and Pip, on the %s route', (_, route) => {
    const seen = lastRide(route, (sim) => viewSettles(sim.player, sim.field.echoes))
    expect(seen.frames).toBeGreaterThan(90)
    expect(seen.water).toBe(seen.frames)
    expect(seen.buoys).toBeGreaterThanOrEqual(2)
    expect(seen.room).toBeGreaterThanOrEqual(0)
    // No jolt: never faster than he jumps.
    expect(seen.step).toBeLessThan(6)
  })

  it.each(ROUTES)('would lose them if the view settled on the moving Echo, on the %s route', (_, route) => {
    const seen = lastRide(route, (sim) => sim.player.grounded)
    expect(seen.water).toBeLessThan(seen.frames / 10)
  })
})

describe('the room above Pip in 2-1', () => {
  for (const place of PLACES) {
    it(`keeps him in the picture on every jump off ${place.name}`, () => {
      expect(sweep(LEVEL_ROWS, place, false).room, 'one jump').toBeGreaterThanOrEqual(0)
      const twice = sweep(LEVEL_ROWS, place, true)
      expect(twice.room, 'an Echo and a second jump').toBeGreaterThanOrEqual(0)
      expect(twice.rode, 'second jumps that did start on the Echo').toBeGreaterThan(20)
    })

    it(`would notice a jump out of the picture off ${place.name}: the same jumps under no sky`, () => {
      expect(sweep(NO_SKY, place, false).room).toBeLessThan(-SUPER_H)
      expect(sweep(NO_SKY, place, true).room).toBeLessThan(-SUPER_H)
    })
  }

  it('has nine free rows over every place he can stand on', () => {
    const highest = (rows: readonly string[]): number => {
      const map = parseLevel(rows)
      for (let row = 1; row < map.rows; row++) {
        for (let col = 0; col < map.cols; col++) {
          const ch = tileAt(map, col, row)
          if (isOneWay(ch) || (isSolid(ch) && !isSolid(tileAt(map, col, row - 1)))) return row
        }
      }
      return map.rows
    }
    expect(highest(LEVEL_ROWS)).toBeGreaterThanOrEqual(CAMERA_REST_LINE_Y / TILE)
    expect(highest(NO_SKY)).toBe(3)
  })

  it('is open sky and nothing else: the walls and the two posts that reach the top, the switch, and air', () => {
    // The gear is no solid: he goes through it.
    expect(LEVEL_ROWS[ROLL.gear.row][ROLL.gear.col]).toBe('s')
    for (const row of LEVEL_ROWS.slice(0, SKY)) expect(row.replace('s', '.')).toBe(LEVEL_ROWS[SKY])
  })
})
