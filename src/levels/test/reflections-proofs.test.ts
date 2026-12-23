// Steps 2 and 5 of `test-reflections` cannot be passed without the slime's leap, and nobody is stuck. Each search
// here has a control that it can see a way through. The long searches are in `reflections-hole.slow.test.ts`.
import { describe, expect, it } from 'vitest'
import { ECHO_LIFE_F, ECHO_W } from '../../echo/echo.ts'
import { NO_ASSISTS } from '../../game/assists.ts'
import { MIRROR_SLIME_RANGE, mirrorSlimeLanding, WINDUP_F, WINDUP_RANGE_PX, type Enemy } from '../../game/enemies.ts'
import { createSim, stepSim, type SimState } from '../../game/sim.ts'
import { ACCEL, JUMP_V_SPRINT, PLAYER_W, SMALL_H, SPRINT_MAX, SUPER_H, TILE } from '../../physics/constants.ts'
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
    put(sim, x, (onBlock ? C.blockRow : x < (C.landingLast + 1) * TILE - PLAYER_W + 1 ? C.landingFloor : C.floor2) * TILE, height)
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
      // Back up the drop over a ghost is not through.
      if (p.grounded && p.y + p.h <= C.slabRow * TILE && p.x > (C.dropLast + 1) * TILE) return true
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
    // Anywhere in the room he is within reach by height, but for the landing, two pixels too low. From its edge he
    // runs under the roof first and then has the rest of the way up before him: five frames too long as well.
    expect(C.floor2 * TILE - SMALL_H).toBeLessThan(slime.y + slime.h + WINDUP_RANGE_PX)
    const run = (C.neck * TILE - 4 - ((C.landingLast + 1) * TILE - PLAYER_W)) / SPRINT_MAX
    const underRoof = (C.slabRow + 1) * TILE + SMALL_H
    expect(run + (underRoof - slime.y) / JUMP_V_SPRINT).toBeGreaterThanOrEqual(WINDUP_F + 3)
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
      for (let x = C.roomFirst * TILE; x <= (C.roomLast + 1) * TILE - PLAYER_W; x += 2) {
        for (let feet = C.floor1 * TILE; feet <= C.landingFloor * TILE; feet += 4) {
          const inDrop = x >= C.dropFirst * TILE && x + PLAYER_W <= (C.dropLast + 1) * TILE
          if ((!inDrop && feet - h < C.slabRow * TILE) || !free(x, feet - h, h)) continue
          spots++
          furthest = Math.max(furthest, Math.hypot(x + PLAYER_W / 2 - slime.x - 8, feet - h / 2 - slime.y - 8))
          expect(mirrorSlimeLanding(MAP, { x, y: feet - h, w: PLAYER_W, h }), `${x},${feet}`).not.toBeNull()
        }
      }
    }
    expect(spots).toBeGreaterThan(1500)
    expect(furthest).toBeLessThan(MIRROR_SLIME_RANGE - 0.5)
  })

  it('has no way back up the drop but over a ghost in it, and from there the neck is too far', () => {
    // The highest jump, 86 px, against the drop, with more than a tile to spare.
    expect((C.landingFloor - C.floor1) * TILE).toBeGreaterThan(86 + TILE)
    // The ghost he climbs out on lies under him: he arrives on it at most this far right, standing still. He has to
    // run to the neck under the roof before he can rise in it: the run, and then the slime's own height.
    const arrival = (C.dropLast + 1) * TILE + 10
    const way = C.neck * TILE - 4 - arrival
    const run = Math.sqrt((2 * way) / ACCEL)
    const rise = (TILE + SMALL_H) / JUMP_V_SPRINT
    expect(run + rise).toBeGreaterThan(WINDUP_F + 5)
  })

  // The first room refused the ghost twice at its narrow landing.
  it('takes a ghost left anywhere in a jump from the landing, but for a tap in its first moments beside the step', () => {
    let taken = 0
    let tries = 0
    for (let x = C.dropFirst * TILE; x <= (C.landingLast + 1) * TILE - PLAYER_W; x += 4) {
      for (let tap = 1; tap <= 40; tap++) {
        const sim = room()
        put(sim, x, C.landingFloor * TILE, SMALL_H)
        for (let f = 0; f <= tap; f++) stepSim(sim, { ...STILL, jump: f < 28, jumpPressed: f === 0, echoPressed: f === tap })
        tries++
        taken += sim.field.echoes.length
      }
    }
    expect(taken / tries).toBeGreaterThan(0.9)
  })

  // A hit would take a Super Pip through as Small. Nothing before step 2 makes him Super.
  it('is only ever met by a Small Pip', () => {
    expect(LEVEL_ROWS.join('')).not.toContain('?')
    expect(room().superCheckpoint!.x).toBeGreaterThan(C.entry5 * TILE)
  })
})

describe('step 5, the plate', () => {
  const plateRight = (C.plate5.col + 1) * TILE
  /** The furthest right a ghost on the plate reaches. */
  const RIGHT = plateRight + ECHO_W - 0.01
  const QUERY = { plate: C.plate5, gate: C.gate5, slime: { col: C.slime5, row: C.floor5 - 1 } }

  it('is too long a way round for a ghost on the plate, by more than a second', () => {
    const frames = footBound(LEVEL_ROWS, { ...QUERY, closed: { col: C.hole5, row: C.gateFloor5 } })
    expect(frames).toBeGreaterThanOrEqual(ECHO_LIFE_F + 60)
    expect(frames).toBeLessThan(600)
  })

  it('and the hole is too high to get up through from there, by more than a tile', () => {
    const { highest, states } = highestInHole({ height: SMALL_H, top: C.plate5.row * TILE - 3.99, right: RIGHT, fine: 1 })
    expect(states).toBeGreaterThan(100_000)
    expect(highest - C.rim5.row * TILE).toBeGreaterThan(TILE)
    // About a second on a free machine, and every other test here is far quicker: a slow one gets the time.
  }, 60_000)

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

describe('step 3, the bridge', () => {
  /** Run at the slime and jump `before` px before it, held for `hold` frames. What became of him and of it. */
  function over(before: number, hold: number, height: number): 'over' | 'stomp' | 'hurt' {
    const sim = room()
    const slime = slimeAt(sim, C.slime3)
    put(sim, (C.roomLast + 1) * TILE, C.slabRow * TILE, height)
    let from = -1
    for (let f = 0; f < 160; f++) {
      const p = sim.player
      if (from < 0 && slime.x - (p.x + PLAYER_W) <= before) from = f
      stepSim(sim, { ...STILL, right: true, jump: from >= 0 && f < from + hold, jumpPressed: f === from })
      if (sim.deaths + sim.invuln > 0) return 'hurt'
      if (slime.slimeState === 'squashed') return 'stomp'
      if (p.x > (C.bridgeLast + 1) * TILE) return 'over'
    }
    return 'hurt'
  }

  it('is passed over the slime with a jump from anywhere in a tile and a half, and not without one', () => {
    const good: number[] = []
    for (let before = 0; before <= 60; before += 2) if (over(before, 26, SMALL_H) === 'over') good.push(before)
    expect(good.length * 2).toBeGreaterThanOrEqual(24)
    expect(good.length * 2).toBeLessThan(56)
    expect(over(-100, 0, SMALL_H)).toBe('hurt')
  })

  it('leaves him a whole tile clear of the slime on both sides of it, on the bridge and before the gate', () => {
    for (const [col, floor] of [[C.bridgeFirst, C.slabRow], [C.bridgeLast, C.slabRow], [C.bridgeLast, C.floor3]] as const) {
      const sim = room()
      const slime = slimeAt(sim, C.slime3)
      slime.slimeState = 'squashed'
      put(sim, col * TILE + 2, floor * TILE, SMALL_H)
      for (let f = 0; f < 400; f++) stepSim(sim, STILL)
      expect(slime.slimeState).toBe('rest')
      expect(sim.deaths).toBe(0)
      expect(Math.max(slime.x - (sim.player.x + PLAYER_W), sim.player.x - (slime.x + slime.w), sim.player.y - (slime.y + slime.h))).toBeGreaterThan(TILE)
    }
  })
})

describe('step 4, the guard over the bay', () => {
  /** Dash from `x`, on to the block, and up `gap` frames after landing on it, without a ghost. True when he is past it unhurt. */
  function dash(x: number, gap: number, height: number, sprint: boolean): boolean {
    const sim = room()
    put(sim, x, C.floor4 * TILE, height)
    sim.player.meter = sprint ? 112 : 0
    let was = false
    let landed = -1
    for (let f = 0; f < 200 && sim.deaths + sim.invuln === 0; f++) {
      const p = sim.player
      const onBlock = p.grounded && p.y + p.h <= C.blockTop4 * TILE + 1
      if (onBlock && landed < 0) landed = f
      const jump = landed < 0 ? p.x > (C.block4 - 2) * TILE && f % 40 < 24 : f >= landed + gap && f < landed + gap + 28
      stepSim(sim, { ...STILL, sprint, right: !(onBlock && p.x > (C.block4 + 0.4) * TILE), jump, jumpPressed: jump && !was })
      was = jump
      if (p.x > (C.bayLast + 1) * TILE && p.y + p.h <= C.slabRow4 * TILE + 1) return true
    }
    return false
  }

  it('does not let him dash past it, at a full sprint either', () => {
    for (const [, height] of SIZES) {
      for (let col = C.bayFirst - 6; col <= C.bayLast - 2; col += 1) {
        for (let gap = 0; gap <= 60; gap += 10) for (const sprint of [true, false]) expect(dash(col * TILE, gap, height, sprint), `col ${col} gap ${gap}`).toBe(false)
      }
    }
  })

  it('stays over the ghost he leaves anywhere at the bay\'s near end, with a tap a tenth of a second or later into the hop', () => {
    for (let col = C.bayFirst - 1; col <= C.bayFirst + 1; col += 0.5) {
      for (const tapF of [7, 10, 13]) {
        const sim = room()
        put(sim, (C.bayFirst - 5) * TILE, C.floor4 * TILE, SMALL_H)
        const player = new ReflectionsPlayer({ ghost4: col, tapF, hopF: tapF })
        for (let f = 0; f < 600 && sim.deaths === 0 && player.step !== 'step5'; f++) stepSim(sim, player.input(sim))
        expect(player.step, `col ${col} tap ${tapF}`).toBe('step5')
        expect(sim.deaths).toBe(0)
      }
    }
  })
})

describe('a Pip who comes back to a flag', () => {
  it('is left alone there, wherever the slimes and the bot were', () => {
    for (const [i, flag] of room().checkpoints.entries()) {
      for (const dx of [-24, 0, 24]) {
        const sim = room()
        sim.respawn = { x: flag.x, y: flag.y + TILE - SMALL_H }
        sim.nextCheckpointIndex = Math.min(i + 1, sim.checkpoints.length - 1)
        sim.nextCheckpoint = sim.checkpoints[sim.nextCheckpointIndex]
        for (const e of sim.enemies.enemies) Object.assign(e, { x: flag.x + dx, y: flag.y })
        put(sim, flag.x, MAP.rows * TILE + 40, SMALL_H)
        stepSim(sim, STILL)
        expect(sim.deaths).toBe(1)
        for (let f = 0; f < 300; f++) stepSim(sim, STILL)
        expect(sim.deaths, `flag ${flag.x / TILE}`).toBe(1)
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
['step 3, before the shut gate', C.bridgeLast, C.floor3, C.slime3],
    ['step 5, on the plate', C.plate5.col, C.floor5, C.slime5],
    ['step 5, before the shut gate', C.shaft5, C.gate5.row + 1, C.slime5],
  ] as const
  /** Where the step's slime can have gone, in and out of his reach. */
  const STRAYED: Record<number, readonly (readonly [number, number])[]> = {
    [C.neck]: [[C.neck, C.blockRow], [C.neck - 5, C.floor2], [C.pocket - 2, C.slabRow]],
[C.slime3]: [[C.bridgeFirst, C.slabRow], [C.bridgeLast, C.slabRow], [C.bridgeLast, C.floor3], [C.gate3.col, C.floor3], [C.hole3Last + 1, C.floor3]],
    [C.slime5]: [[C.gate5.col + 3, C.gate5.row + 1], [C.gate5.col + 6, C.gate5.row + 1], [C.rim5.col + 2, C.gateFloor5], [C.chimney5, C.slabs5[1]], [C.chimney5 + 3, C.floor5], [C.gate5.col + 5, C.lowerGallery]],
  }

  it.each(PLACES)('%s, wherever the slime went, flat or at home', (_, col, floor, home) => {
    // Only the flag of step 5 makes him Super.
    for (const height of home === C.slime5 ? [SMALL_H, SUPER_H] : [SMALL_H]) {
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
