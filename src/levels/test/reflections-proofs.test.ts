// Steps 2 and 5 of `test-reflections` cannot be passed without the slime's leap, and nobody is stuck. Each search
// here has a control that it can see a way through. The long searches are in `reflections-hole.slow.test.ts`.
import { describe, expect, it } from 'vitest'
import { ECHO_LIFE_F, ECHO_W } from '../../echo/echo.ts'
import { NO_ASSISTS } from '../../game/assists.ts'
import { MIRROR_SLIME_RANGE, mirrorSlimeLanding, WINDUP_F, WINDUP_RANGE_PX, type Enemy } from '../../game/enemies.ts'
import { createSim, stepSim, type SimState } from '../../game/sim.ts'
import { ACCEL, PLAYER_W, SMALL_H, SPRINT_MAX, SUPER_H, TILE } from '../../physics/constants.ts'
import { NO_INPUT } from '../../physics/player.ts'
import { isSolid, parseLevel, tileAt } from '../../physics/tilemap.ts'
import { simRulesFor } from '../sim-rules.ts'
import { footBound } from './reflections-bound.ts'
import { highestInHole } from './reflections-hole.ts'
import { ReflectionsPlayer } from './reflections-player.ts'
import { LEVEL_ROWS, REFLECTIONS } from './test-reflections.level.ts'

const MAP = parseLevel(LEVEL_ROWS)
const C = REFLECTIONS
const RULES = simRulesFor('test-reflections')
const room = (): SimState => createSim(MAP, NO_ASSISTS, RULES)
const STILL = { ...NO_INPUT, echoPressed: false }
const SIZES = [['Small', SMALL_H], ['Super', SUPER_H]] as const

function put(sim: SimState, x: number, feet: number, height: number): void {
  Object.assign(sim.player, { x, y: feet - height, h: height, vx: 0, vy: 0, grounded: true })
  sim.power = height === SUPER_H ? 'super' : 'small'
}
const slimeAt = (sim: SimState, col: number): Enemy => sim.enemies.enemies.find((e) => e.baseX === col * TILE)!

describe('step 2, the neck', () => {
  /**
   * From one spot, once the slime has seen him: run at the neck, jump on frame `jumpAt`, leave a ghost `tap` frames later (0: none), jump again
   * from it, and steer for the neck all along. True when he stands on the floor over it unhurt.
   */
  function through(x: number, jumpAt: number, tap: number, height: number, slime: boolean, sprint: boolean): boolean {
    const sim = room()
    if (!slime) sim.enemies.enemies.length = 0
    const onBlock = x + PLAYER_W > (C.neck - 1) * TILE && x < (C.neck + 2) * TILE
    put(sim, x, (onBlock ? C.blockRow : C.floor2) * TILE, height)
    for (let f = 0; f < WINDUP_F; f++) stepSim(sim, STILL)
    sim.player.meter = sprint ? 112 : 0
    const mid = C.neck * TILE + 2
    let was = false
    let jumped = -1
    for (let f = 0; f < 110; f++) {
      const p = sim.player
      if (p.grounded && (f === jumpAt || (jumped >= 0 && f > jumped + 1))) jumped = f
      const jump = jumped >= 0 && f - jumped < 28
      const dx = mid - p.x
      stepSim(sim, {
        ...STILL, sprint, jump, jumpPressed: jump && !was, echoPressed: tap > 0 && jumped >= 0 && f === jumped + tap,
        left: dx < -1 && !(p.vx < -Math.abs(dx) / 6), right: dx > 1 && !(p.vx > Math.abs(dx) / 6),
      })
      was = jump
      if (sim.deaths > 0 || sim.invuln > 0) return false
      if (p.grounded && p.y + p.h <= C.slabRow * TILE) return true
    }
    return false
  }

  it.each(SIZES)('lets no %s Pip up while the slime is in it, and lets him up when it is gone', (_, height) => {
    let tries = 0
    let open = 0
    for (let col = C.roomFirst; col <= C.roomLast; col += 0.5) {
      for (let jumpAt = 0; jumpAt <= 40; jumpAt += 8) {
        for (const tap of [0, 8, 20]) {
          for (const sprint of [true, false]) {
            tries++
            const at = `col ${col} jump ${jumpAt} tap ${tap}`
            expect(through(col * TILE, jumpAt, tap, height, true, sprint), at).toBe(false)
            if (through(col * TILE, jumpAt, tap, height, false, sprint)) open++
          }
        }
      }
    }
    expect(tries).toBeGreaterThan(600)
    expect(open).toBeGreaterThan(20)
  })

  it('has been in the slime\'s reach for longer than its warning before anyone gets there', () => {
    const slime = slimeAt(room(), C.neck)
    // From the edge of its reach to the neck at a full sprint, with 7 frames to spare.
    expect((WINDUP_RANGE_PX + PLAYER_W) / SPRINT_MAX).toBeGreaterThanOrEqual(WINDUP_F + 7)
    // Anywhere in the room he is within reach by height.
    expect(C.floor2 * TILE - SMALL_H).toBeLessThan(slime.y + slime.h + WINDUP_RANGE_PX)
    // The neck is one tile wide with rock on both sides: whoever is in it is in the slime's column.
    for (const col of [C.neck - 1, C.neck + 1]) expect(isSolid(tileAt(MAP, col, C.slabRow))).toBe(true)
    expect([slime.x, slime.w, slime.y + slime.h]).toEqual([C.neck * TILE, TILE, C.slabRow * TILE])
  })

  // The slime needs 18 frames to be a danger to somebody it has just seen. A Pip who warps to a ghost under the neck
  // from out of its sight, and jumps as he arrives, would be through it by then. So nobody with a ghost in there is
  // ever where the slime does not hear his warp.
  it('hears every warp from the room and the drop into it, and has a place to land for each', () => {
    const slime = slimeAt(room(), C.neck)
    const free = (x: number, y: number, h: number): boolean => {
      for (let c = Math.floor(x / TILE); c <= Math.floor((x + PLAYER_W - 0.001) / TILE); c++) {
        for (let r = Math.floor(y / TILE); r <= Math.floor((y + h - 0.001) / TILE); r++) if (isSolid(tileAt(MAP, c, r))) return false
      }
      return true
    }
    let spots = 0
    let furthest = 0
    for (const [, h] of SIZES) {
      for (let x = C.drop * TILE; x <= (C.roomLast + 1) * TILE - PLAYER_W; x += 2) {
        for (let feet = C.floor1 * TILE; feet <= C.floor2 * TILE; feet += 4) {
          const inDrop = x + PLAYER_W <= (C.drop + 2) * TILE
          if ((!inDrop && feet - h < C.slabRow * TILE) || !free(x, feet - h, h)) continue
          spots++
          furthest = Math.max(furthest, Math.hypot(x + PLAYER_W / 2 - slime.x - 8, feet - h / 2 - slime.y - 8))
          expect(mirrorSlimeLanding(MAP, { x, y: feet - h, w: PLAYER_W, h }), `${x},${feet}`).not.toBeNull()
        }
      }
    }
    expect(spots).toBeGreaterThan(1500)
    expect(furthest).toBeLessThan(MIRROR_SLIME_RANGE - 4)
  })

  it('has no way back up the drop but over a ghost in it, and from there the neck is too far', () => {
    // The highest jump, 86 px, against the drop, with more than a tile to spare.
    expect((C.floor2 - C.floor1) * TILE).toBeGreaterThan(86 + TILE)
    // The ghost he climbs out on lies under him: he arrives on it at most this far right, standing still.
    const arrival = (C.drop + 2) * TILE + 10
    const way = C.neck * TILE - arrival
    expect(Math.sqrt((2 * way) / ACCEL)).toBeGreaterThan(WINDUP_F + 10)
  })

  // A hit would take a Super Pip through as Small. Nothing before step 2 makes him Super.
  it('is only ever met by a Small Pip', () => {
    expect(LEVEL_ROWS.join('')).not.toContain('?')
    expect(room().superCheckpoint!.x).toBeGreaterThan(C.yardWall * TILE)
  })
})

describe('step 5, the plate', () => {
  const plateRight = (C.plate5.col + 1) * TILE
  /** The furthest right a ghost on the plate reaches. */
  const RIGHT = plateRight + ECHO_W - 0.01
  const QUERY = { plate: C.plate5, gate: C.gate5, slime: { col: C.slime5, row: C.floor4 - 1 } }

  it('is too long a way round for a ghost on the plate, by more than a second', () => {
    const frames = footBound(LEVEL_ROWS, { ...QUERY, closed: { col: C.hole5, row: C.gateFloor5 } })
    expect(frames).toBeGreaterThanOrEqual(ECHO_LIFE_F + 60)
    expect(frames).toBeLessThan(600)
  })

  it('and the hole is too high to get up through from there, by more than a tile', () => {
    const { highest, states } = highestInHole({ height: SMALL_H, top: C.plate5.row * TILE - 3.99, right: RIGHT, fine: 1 })
    expect(states).toBeGreaterThan(100_000)
    expect(highest - C.rim5.row * TILE).toBeGreaterThan(TILE)
  })

  // A ghost flush against a gate is a way in: he warps off the plate and is in the doorway before it shuts.
  it('leaves no place for a ghost that touches the gate, or from which he is in it a frame later', () => {
    const sim = room()
    const gate = sim.switches.doors.find((d) => d.x === C.gate5.col * TILE)!
    const free = (x: number, y: number, w: number, h: number): boolean => {
      for (let c = Math.floor(x / TILE); c <= Math.floor((x + w - 0.001) / TILE); c++) {
        for (let r = Math.floor(y / TILE); r <= Math.floor((y + h - 0.001) / TILE); r++) if (isSolid(tileAt(MAP, c, r))) return false
      }
      return true
    }
    let nearest = Infinity
    for (let x = (C.rim5.col - 1) * TILE; x < gate.x; x += 0.25) {
      for (let feet = (C.lowerGallery - 2) * TILE; feet <= gate.y + gate.h; feet += 0.25) {
        if (!free(x, feet - SMALL_H, PLAYER_W, SMALL_H) || !free(x - 10, feet, ECHO_W, 4)) continue
        // In the doorway itself he can only be once it is open.
        if (x + PLAYER_W > gate.x && feet > gate.y) continue
        const dx = Math.max(0, gate.x - (x + PLAYER_W))
        const dy = Math.max(0, gate.y - feet)
        nearest = Math.min(nearest, Math.max(dx, dy))
      }
    }
    // The first frame after a warp moves him less than half a pixel.
    expect(nearest).toBeGreaterThanOrEqual(4)
  })

  it.each(SIZES)('keeps the gate shut for a %s Pip who warps off the plate with the slime flat', (_, height) => {
    let closest = Infinity
    for (let x = (C.rim5.col + 1) * TILE + 10; x <= (C.gate5.col + 0) * TILE - 22; x += 2) {
      for (const up of [4, 5, 8, 14, 20, 32]) {
        for (const jump of [false, true]) {
          const sim = room()
          const slime = slimeAt(sim, C.slime5)
          slime.slimeState = 'squashed'
          const gate = sim.switches.doors.find((d) => d.x === C.gate5.col * TILE)!
          put(sim, C.plate5.col * TILE + 2, C.floor4 * TILE, height)
          sim.field.echoes.push({ x: x - 10, y: C.gateFloor5 * TILE - up, w: ECHO_W, h: 4, life: 240 })
          for (let f = 1; f <= 12; f++) stepSim(sim, { ...STILL, right: true, echoPressed: f === 1, echoHeldF: f, jump: jump && f === 12, jumpPressed: jump && f === 12 })
          expect(sim.field.echoes, `x ${x}`).toHaveLength(0)
          for (let f = 0; f < 120; f++) {
            stepSim(sim, { ...STILL, right: true })
            expect(gate.open, `x ${x} up ${up} frame ${f}`).toBe(false)
            closest = Math.min(closest, Math.max(gate.x - (sim.player.x + PLAYER_W), 0) + (f === 0 ? 0 : 1000))
          }
        }
      }
    }
    expect(closest).toBeGreaterThan(1)
  })
})

describe('step 4, the shaft', () => {
  it('brings him down on the slime, never into its side, at any speed and from any run-up', () => {
    for (const [, height] of SIZES) {
      for (let x = (C.shaft4 - 7) * TILE; x <= (C.shaft4 - 1) * TILE; x += 6) {
        for (const jumpAt of [-1, 0, 6, 12, 18, 24]) {
          for (const sprint of [true, false]) {
            const sim = room()
            const slime = slimeAt(sim, C.shaft4)
            put(sim, x, C.top4 * TILE, height)
            sim.player.meter = 112
            for (let f = 0; f < 200 && slime.slimeState === 'rest'; f++) {
              stepSim(sim, { ...STILL, right: true, sprint, jump: jumpAt >= 0 && f >= jumpAt && f < jumpAt + 20, jumpPressed: f === jumpAt })
            }
            expect(slime.slimeState, `x ${x} jump ${jumpAt}`).toBe('squashed')
            for (let f = 0; f < 60; f++) stepSim(sim, { ...STILL, right: true })
            expect(sim.invuln + sim.deaths, `x ${x} jump ${jumpAt}`).toBe(0)
          }
        }
      }
    }
  })
})

describe('nobody is stuck', () => {
  /** The scripted player from here on; a death on the way puts him back at a flag, and he goes on. */
  function finishes(sim: SimState): boolean {
    const player = new ReflectionsPlayer({ reactF: 18, look: false })
    for (let f = 0; f < 60 * 100 && !sim.goalReached; f++) stepSim(sim, player.input(sim))
    return sim.goalReached
  }

  const PLACES = [
    ['step 2, in the pocket', C.pocket, C.floor2, C.neck],
    ['step 4, before the shut gate', C.gate4.col - 2, C.floor4, C.shaft4],
    ['step 5, on the plate', C.plate5.col, C.floor4, C.slime5],
    ['step 5, before the shut gate', C.shaft5, C.gate5.row + 1, C.slime5],
  ] as const
  /** Where the step's slime can have gone, in and out of his reach. */
  const STRAYED: Record<number, readonly (readonly [number, number])[]> = {
    [C.neck]: [[C.neck, C.blockRow], [C.neck - 5, C.floor2], [C.pocket - 2, C.slabRow]],
    [C.shaft4]: [[C.shaft4 + 3, C.floor4], [C.gate4.col, C.floor4], [C.shaft4 - 2, C.top4], [C.gate4.col + 3, C.floor4]],
    [C.slime5]: [[C.gate5.col + 3, C.gate5.row + 1], [C.gate5.col + 6, C.gate5.row + 1], [C.rim5.col + 2, C.gateFloor5], [C.chimney5, C.slabs5[1]], [C.chimney5 + 3, C.floor4], [C.gate5.col + 5, C.lowerGallery]],
  }

  it.each(PLACES)('%s, wherever the slime went, flat or at home', (_, col, floor, home) => {
    for (const [, height] of SIZES) {
      for (const at of ['home', 'flat', ...STRAYED[home]] as const) {
        const sim = room()
        sim.wells[0].coin.collected = true
        for (const flag of sim.checkpoints) {
          if (flag.x > col * TILE) break
          sim.respawn = { x: flag.x, y: flag.y }
          sim.nextCheckpointIndex = Math.min(sim.nextCheckpointIndex + 1, sim.checkpoints.length - 1)
          sim.nextCheckpoint = sim.checkpoints[sim.nextCheckpointIndex]
        }
        put(sim, col * TILE + 2, floor * TILE, height)
        const slime = slimeAt(sim, home)
        if (at === 'flat') slime.slimeState = 'squashed'
        else if (at !== 'home') Object.assign(slime, { x: at[0] * TILE, y: (at[1] - 1) * TILE })
        expect(finishes(sim), `height ${height} slime ${String(at)}`).toBe(true)
      }
    }
  })
})
