// The first look before step 3 of Closing Time: the way on is a ledge out of reach from the floor, so Pip
// leaves his ghost in the shaft beside it as a step. A Glow-Bat in the cave behind the shaft's right wall
// dives at that ghost and crashes against the wall, one tile beside it, while Pip stands on the ledge on the
// other side. (A sprinting ghost can also reach the cave's roof; the roof is solid and the way on is the ledge.)
//
// "It cannot reach Pip" is a sweep: every place Pip's box can be, every ghost he could leave from one, and the
// bat in every part of its loop when that ghost appears. How it looks is measured too: how many of the useful
// ghosts draw it, how far it flies, where it ends, and what is on screen.
import { describe, expect, it } from 'vitest'
import { ECHO_H, ECHO_W } from '../../echo/echo.ts'
import { NO_ASSISTS } from '../../game/assists.ts'
import { createEnemy, GLOW_BAT_H, GLOW_BAT_W, stepGlowBat, type Enemy, type GlowBatState } from '../../game/enemies.ts'
import { createSim, stepSim, type SimState } from '../../game/sim.ts'
import { PLAYER_W, SMALL_H, SUPER_H, TILE } from '../../physics/constants.ts'
import { NO_INPUT } from '../../physics/player.ts'
import { isSolid, parseLevel, type TileMap } from '../../physics/tilemap.ts'
import { Camera, logicalViewWidth, VIEW_H } from '../../render/camera.ts'
import { simRulesFor } from '../sim-rules.ts'
import { ClosingTimePlayer, type ClosingTimeOptions } from './closing-time-player.ts'
import { CLOSING, FLOOR_ROW, LEVEL_ROWS } from './test-closing-time.level.ts'

const C = CLOSING
const MAP = parseLevel(LEVEL_ROWS)
const FLOOR = FLOOR_ROW * TILE
const SIZES = [
  ['Small', SMALL_H],
  ['Super', SUPER_H],
] as const
const STILL = { ...NO_INPUT, echoPressed: false }
const room = (): SimState => createSim(MAP, NO_ASSISTS, simRulesFor('test-closing-time'))
const lookBat = (sim: SimState): Enemy => sim.enemies.enemies.find((e) => e.baseX === C.lookBat * TILE)!

interface Spot {
  readonly x: number
  readonly y: number
}

function free(map: TileMap, x: number, y: number, w: number, h: number): boolean {
  if (x < 0 || y < 0 || x + w > map.cols * TILE || y + h > map.rows * TILE) return false
  for (let c = Math.floor(x / TILE); c <= Math.floor((x + w - 0.001) / TILE); c++) {
    for (let r = Math.floor(y / TILE); r <= Math.floor((y + h - 0.001) / TILE); r++) if (isSolid(map.tiles[r][c])) return false
  }
  return true
}

/** Every place Pip's box can be, 4 px apart, from door 2 to the wall of step 3: a flood fill, with no gravity. */
function pipSpots(map: TileMap, height: number): Spot[] {
  const start = { x: C.lookFirst * TILE, y: FLOOR - height }
  const seen = new Set<number>([start.x * 10000 + start.y])
  const spots: Spot[] = [start]
  for (let i = 0; i < spots.length; i++) {
    for (const [dx, dy] of [[4, 0], [-4, 0], [0, 4], [0, -4]] as const) {
      const x = spots[i].x + dx
      const y = spots[i].y + dy
      if (x < C.door2 * TILE || x > C.wallFirst * TILE || seen.has(x * 10000 + y) || !free(map, x, y, PLAYER_W, height)) continue
      seen.add(x * 10000 + y)
      spots.push({ x, y })
    }
  }
  return spots
}

/** The empty pixels between two boxes; 0 when they touch, negative when they overlap. */
function gap(ax: number, ay: number, aw: number, ah: number, bx: number, by: number, bw: number, bh: number): number {
  const dx = Math.max(bx - (ax + aw), ax - (bx + bw))
  const dy = Math.max(by - (ay + ah), ay - (by + bh))
  return dx > 0 && dy > 0 ? Math.hypot(dx, dy) : Math.max(dx, dy)
}

/** Every place the bat's box comes to, over all ghosts Pip can leave, with the bat in every part of its loop. */
function batPlaces(map: TileMap, spots: readonly Spot[], height: number): { places: Spot[]; dives: number } {
  const states: readonly GlowBatState[] = ['hover', 'announce', 'dive', 'recover', 'return']
  const places = new Map<string, Spot>()
  let dives = 0
  const before = { x: C.lookWall * TILE - 40, y: FLOOR - 58, w: ECHO_W, h: ECHO_H }
  for (const spot of spots) {
    const ghost = { x: spot.x - (ECHO_W - PLAYER_W) / 2, y: spot.y + height, w: ECHO_W, h: ECHO_H }
    // Out of the bat's reach from its place, however it goes on: nothing to run.
    if (Math.hypot(ghost.x + 16 - (C.lookBat * TILE + 8), ghost.y + 2 - (C.lookBatRow * TILE + 8)) > 96) continue
    if (!free(map, ghost.x, ghost.y, ECHO_W, ECHO_H)) continue
    for (const state of states) {
      const bat = createEnemy('glow-bat', C.lookBat * TILE, C.lookBatRow * TILE)
      // An earlier ghost brings it into that part of its loop; then this one is there instead.
      while (bat.batState !== state) stepGlowBat(bat, [before], map)
      let dived = false
      let home = 0
      for (let f = 0; f < 400 && home < 2; f++) {
        const was = bat.batState
        stepGlowBat(bat, [ghost], map)
        if (bat.batState === 'dive') dived = true
        if (bat.batState === 'hover' && was === 'hover') home += 1
        places.set(`${bat.x},${bat.y}`, { x: bat.x, y: bat.y })
      }
      if (dived) dives += 1
    }
  }
  return { places: [...places.values()], dives }
}

function closest(places: readonly Spot[], spots: readonly Spot[], height: number): number {
  let least = Number.POSITIVE_INFINITY
  // Only Pip's places in the bat's neighbourhood can be the closest ones.
  const near = spots.filter((s) => Math.abs(s.x - C.lookBat * TILE) < 8 * TILE)
  for (const b of places) {
    for (const s of near) least = Math.min(least, gap(b.x, b.y, GLOW_BAT_W, GLOW_BAT_H, s.x, s.y, PLAYER_W, height))
  }
  return least
}

describe('the first look at the Glow-Bat', () => {
  it.each(SIZES)('never brings the bat nearer than the wall is thick to any place a %s Pip can be', (_, height) => {
    const spots = pipSpots(MAP, height)
    const { places, dives } = batPlaces(MAP, spots, height)
    expect(spots.length).toBeGreaterThan(1000)
    expect(dives).toBeGreaterThan(500)
    expect(closest(places, spots, height)).toBe(TILE)
  })

  it('would be found out by that sweep if the wall had a hole', () => {
    const rows = [...LEVEL_ROWS]
    const row = FLOOR_ROW - 4
    rows[row] = rows[row].slice(0, C.lookWall) + '.' + rows[row].slice(C.lookWall + 1)
    // Pip's places behind the wall, and the bat's as the room has them.
    const inside = pipSpots(parseLevel(rows), SMALL_H).filter((s) => s.x > C.lookWall * TILE && s.y > (C.lookRoofRow + 1) * TILE && s.x < (C.lookBat + 1) * TILE)
    expect(closest(batPlaces(MAP, pipSpots(MAP, SMALL_H), SMALL_H).places, inside, SMALL_H)).toBeLessThan(0)
  })

  // The same in the real game: a slow player who stays by his ghost for the whole of the bat's loop.
  it.each(SIZES)('does not hurt a %s Pip who stays in the shaft, whatever he does there', (_, height) => {
    let dives = 0
    for (let x = C.lookWall * TILE - 40; x <= C.lookWall * TILE - 22; x += 2) {
      for (const what of ['stands', 'pushes right', 'jumps', 'drops off', 'warps back'] as const) {
        const sim = room()
        Object.assign(sim.player, { x, y: FLOOR - height, h: height, grounded: true })
        if (height === SUPER_H) sim.power = 'super'
        const power = sim.power
        const bat = lookBat(sim)
        let dived = false
        for (let f = 0; f < 200; f++) {
          const later = f > 60
          const hop = later && what === 'jumps' && f % 40 < 25
          stepSim(sim, {
            ...STILL,
            jump: f < 30 || hop,
            jumpPressed: f === 0 || (hop && f % 40 === 0),
            right: later && (what === 'pushes right' || what === 'jumps'),
            left: f > 30 && f < 75 && (what === 'drops off' || what === 'warps back'),
            echoPressed: f === 20 || (what === 'warps back' && f === 80),
            echoHeldF: what === 'warps back' && f >= 80 && f < 100 ? f - 79 : 0,
          })
          dived ||= bat.batState === 'dive'
        }
        if (dived) dives += 1
        expect([sim.deaths, sim.power], `x ${x} ${what}`).toEqual([0, power])
      }
    }
    expect(dives).toBeGreaterThan(40)
  })

  it('cannot be passed without a ghost: the ledge is out of reach from the floor', () => {
    // A sprint jump rises 88 px, and the ledge stands 7 rows up. A sprinting ghost does reach the cave's
    // roof (88 + 88 px against 9 rows), which is harmless: the roof is solid and the way on is the ledge.
    expect((FLOOR_ROW - C.lookLedgeRow) * TILE).toBeGreaterThan(88 + 16)
    expect((FLOOR_ROW - C.lookRoofRow) * TILE).toBeGreaterThan(68 + 68)
  })

  it('draws the bat to every ghost left in the shaft in the top half of the jump, and ends right beside it', () => {
    let drawn = 0
    for (let x = C.shaftFirst * TILE; x <= C.lookWall * TILE - 22; x += 2) {
      for (let tap = 16; tap <= 34; tap += 2) {
        const sim = room()
        Object.assign(sim.player, { x, y: FLOOR - SMALL_H, h: SMALL_H, grounded: true })
        const bat = lookBat(sim)
        for (let f = 0; f <= tap; f++) stepSim(sim, { ...STILL, jump: f < 30, jumpPressed: f === 0, echoPressed: f === tap })
        const ghost = sim.field.echoes[0]
        for (let f = 0; f < 100 && bat.batState !== 'recover'; f++) stepSim(sim, STILL)
        const where = `x ${x} tap ${tap}`
        expect(bat.batState, where).toBe('recover')
        // It starts about five tiles from the ghost, flies about three, and ends against the wall beside it.
        expect(Math.hypot(bat.baseX + 8 - (ghost.x + 16), bat.baseY + 8 - (ghost.y - 7)), where).toBeGreaterThan(4.5 * TILE)
        expect(Math.hypot(bat.x - bat.baseX, bat.y - bat.baseY), where).toBeGreaterThan(2.5 * TILE)
        expect(bat.x, where).toBe((C.lookWall + 1) * TILE)
        expect(Math.abs(bat.y + 8 - (ghost.y - 7)), where).toBeLessThan(2 * TILE)
        drawn += 1
      }
    }
    expect(drawn).toBe(60)
  })

  it('ends its dive with Pip on the ledge on the other side of the ghost, and all three on screen', () => {
    const sim = room()
    const player = new ClosingTimePlayer()
    const bat = lookBat(sim)
    const camera = new Camera()
    camera.setViewWidth(logicalViewWidth(960, 540))
    const inView = (x: number, y: number, w: number, h: number): boolean =>
      x >= camera.x && x + w <= camera.x + camera.width && y >= camera.y && y + h <= camera.y + VIEW_H
    while (bat.batState !== 'recover') {
      stepSim(sim, player.input(sim))
      const p = sim.player
      camera.update(p.x, p.y, p.h, MAP.cols * TILE, MAP.rows * TILE, p.vx, p.grounded)
      if (bat.batState === 'announce' || bat.batState === 'dive') {
        const ghost = sim.field.echoes[0]
        expect(inView(bat.x, bat.y, 16, 16), `bat at ${sim.frames}`).toBe(true)
        expect(inView(ghost.x, ghost.y - 14, 32, 18), `ghost at ${sim.frames}`).toBe(true)
      }
    }
    const ghost = sim.field.echoes[0]
    expect(sim.player.y + sim.player.h).toBeLessThanOrEqual(C.lookLedgeRow * TILE)
    expect(sim.player.x + PLAYER_W / 2).toBeLessThan(ghost.x + 16)
    expect(bat.x).toBeGreaterThan(ghost.x + 32)
    expect(sim.player.y + sim.player.h).toBeLessThan(ghost.y - 2 * TILE)
  })

  // One Echo at a time: the look's ghost must be gone, or nearly, when he gets to where he leaves the bait.
  it.each<ClosingTimeOptions>([{}, { lookTap: 14 }, { lookTap: 28 }, { lookTap: 34 }, { lookDelay: 15 }, { lookDelay: 45 }])(
    'leaves no wait of more than half a second before the bait of step 3 (%o)',
    (options) => {
      const sim = room()
      const player = new ClosingTimePlayer(options)
      const there = (): boolean => sim.player.x >= 72 * TILE && sim.player.grounded
      while (!there()) stepSim(sim, player.input(sim))
      expect(sim.deaths).toBe(0)
      // The tap comes 14 frames into the jump at the earliest.
      expect((sim.field.echoes[0]?.life ?? 0) - 14).toBeLessThanOrEqual(30)
    },
  )

  it('shares no ghost with the bat of step 3', () => {
    const wallBat = room().enemies.enemies.find((e) => e.baseX === C.bat * TILE)!
    expect(wallBat.baseX - C.lookBat * TILE).toBeGreaterThan(2 * 96)
  })
})
