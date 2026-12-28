// Steps 2 and 5 of `test-reflections` cannot be passed without the slime's leap, as far as the searches here tell
// states apart, and nobody is stuck. Step 4 has no such proof: no ordinary play gets past its guard without the ghost,
// but keys that are right to the frame do (`reflections-guard.ts`). Each search here has a control that it can see a
// way through. The long searches are in `reflections.slow.test.ts`.
import { describe, expect, it } from 'vitest'
import { ECHO_LIFE_F, ECHO_W, WARP_HOLD_F } from '../../echo/echo.ts'
import { NO_ASSISTS } from '../../game/assists.ts'
import { WINDUP_F, type Enemy } from '../../game/enemies.ts'
import { createSim, stepSim, type SimState } from '../../game/sim.ts'
import { PLAYER_W, SMALL_H, SUPER_H, TILE } from '../../physics/constants.ts'
import { NO_INPUT } from '../../physics/player.ts'
import { isSolid, parseLevel, tileAt } from '../../physics/tilemap.ts'
import { CAMERA_DEADZONE_X } from '../../render/camera.ts'
import { simRulesFor } from '../sim-rules.ts'
import { footBound } from './reflections-bound.ts'
import { guardTries, NO_PILLAR, randomTries, WAY_FROM, WAY_PAST } from './reflections-guard.ts'
import { ReflectionsPlayer } from './reflections-player.ts'
import { wayThroughTunnel } from './reflections-tunnel.ts'
import { LEVEL_ROWS, REFLECTIONS } from './test-reflections.level.ts'

const MAP = parseLevel(LEVEL_ROWS)
const C = REFLECTIONS
const RULES = simRulesFor('test-reflections')
const room = (): SimState => createSim(MAP, NO_ASSISTS, RULES)
const STILL = { ...NO_INPUT, echoPressed: false }
// The searches take one to three seconds each on a free machine, and every other test here is far quicker: a slow one
// gets the time.
const SEARCH_MS = 60_000
/** Random tries at step 4's guard: a short look here, thousands in the slow file. */
const TRIES = 1000
const SIZES = [['Small', SMALL_H], ['Super', SUPER_H]] as const

function put(sim: SimState, x: number, feet: number, height: number): void {
  Object.assign(sim.player, { x, y: feet - height, h: height, vx: 0, vy: 0, grounded: true })
  sim.power = height === SUPER_H ? 'super' : 'small'
}
const slimeAt = (sim: SimState, col: number): Enemy => sim.enemies.enemies.find((e) => e.baseX === col * TILE)!

describe('step 2, the tunnel', () => {
  it.each(SIZES)('lets no %s Pip through, or on top of a slime, while both are in it', (_, height) => {
    const shut = wayThroughTunnel(height, 32)
    expect(shut.way).toBeNull()
    expect(shut.states).toBeGreaterThan(20_000)
    expect(shut.hits).toBeGreaterThan(100)
    expect(shut.furthest).toBeLessThan((C.tunnelLast + 0.5) * TILE)
    // With both gone it is open. That neither would do alone against a Small Pip is in the slow file.
    expect(wayThroughTunnel(height, 32, []).way).toBe('through')
  }, SEARCH_MS)

  // A slime needs 18 frames to be a danger to somebody it has just seen, and a warp can bring him from out of its sight.
  it('is too long to be through before the slimes are a danger, from a ghost right in front of them', () => {
    const sim = room()
    sim.enemies.enemies.length = 0
    put(sim, C.tunnelFirst * TILE - PLAYER_W, C.floor2 * TILE, SMALL_H)
    sim.player.meter = 112
    for (let f = 0; f < WINDUP_F; f++) stepSim(sim, { ...STILL, right: true, sprint: true })
    expect(sim.player.x + PLAYER_W).toBeLessThan((C.slimes2[1].col + 1) * TILE - 8)
  })

  it('hears every warp from the pit, and takes both slimes out of the tunnel', () => {
    for (let x = C.roomFirst * TILE; x <= (C.tunnelFirst - 2) * TILE; x += 8) {
      const sim = room()
      put(sim, x, C.floor2 * TILE, SMALL_H)
      sim.field.echoes.push({ x: C.roomLast * TILE - 16, y: C.floor2 * TILE - 24, w: ECHO_W, h: 4, life: 200 })
      for (let f = 1; f <= WARP_HOLD_F + 1; f++) stepSim(sim, { ...STILL, echoPressed: f === 1, echoHeldF: f })
      const slimes = C.slimes2.map((home) => slimeAt(sim, home.col))
      expect(slimes.map((e) => e.slimeState), `x ${x}`).toEqual(['announce', 'announce'])
      for (const e of slimes) expect(e.slimeTargetX + e.w).toBeLessThanOrEqual(C.tunnelFirst * TILE)
    }
  })

  // The slimes fly over his head on their way, and lie behind him then: he goes out on the other side.
  it('hurts nobody who warps from two tiles or more away, wherever before the tunnel his ghost is', () => {
    let runs = 0
    for (let ghost = C.roomFirst + 2.5; ghost <= C.tunnelFirst - 0.75; ghost += 0.25) {
      for (const up of [6, 20, 40]) {
        for (let from = C.roomFirst; from <= ghost - 2; from += 0.5) {
          const sim = room()
          put(sim, from * TILE, C.floor2 * TILE, SMALL_H)
          const box = { x: ghost * TILE - 10, y: C.floor2 * TILE - up, w: ECHO_W, h: 4, life: 200 }
          // Not into the rock over the tunnel, or its floor: the game refuses those.
          if (box.x + box.w > C.tunnelFirst * TILE && up > 28) continue
          sim.field.echoes.push(box)
          for (let f = 1; f <= WARP_HOLD_F + 1; f++) stepSim(sim, { ...STILL, echoPressed: f === 1, echoHeldF: f })
          const slimes = C.slimes2.map((home) => slimeAt(sim, home.col))
          for (let f = 0; f < 300 && sim.player.x < C.out2 * TILE; f++) {
            const p = sim.player
            const go = slimes.every((e) => e.slimeState === 'rest')
            stepSim(sim, { ...STILL, right: go, jump: go && p.x > (C.tunnelLast + 0.5) * TILE, jumpPressed: go && p.grounded && p.x > (C.tunnelLast + 0.5) * TILE })
          }
          runs++
          const at = `ghost ${ghost} up ${up} from ${from}`
          expect(sim.deaths, at).toBe(0)
          expect(sim.player.x, at).toBeGreaterThanOrEqual(C.out2 * TILE)
        }
      }
    }
    expect(runs).toBeGreaterThan(100)
  })

  // A hit would take a Super Pip through as Small. Nothing before step 2 makes him Super.
  it('is only ever met by a Small Pip', () => {
    expect(LEVEL_ROWS.join('')).not.toContain('?')
    expect(room().superCheckpoint!.x).toBeGreaterThan(C.entry5 * TILE)
  })
})

describe('step 5, the plate', () => {
  /** The open shaft, shut at the gate's floor: that it is too high is in the slow file. */
  const SHAFT = Array.from({ length: C.shaftLast5 - C.shaftFirst5 + 1 }, (_, i) => ({ col: C.shaftFirst5 + i, row: C.gateFloor5 }))

  it('is too long a way round for a ghost on the plate, by more than a second', () => {
    const frames = footBound(LEVEL_ROWS, { plate: C.plate5, gate: C.gate5, closed: SHAFT })
    expect(frames).toBeGreaterThanOrEqual(ECHO_LIFE_F + 60)
    expect(frames).toBeLessThan(600)
  })

  it.each(SIZES)('and a ghost in the open shaft is a step up to the gate for a %s Pip, with a quarter of a second for the tap', (_, height) => {
    const taps: number[] = []
    for (let tap = 6; tap <= 40; tap++) {
      const sim = room()
      put(sim, (C.shaftFirst5 + 1.25) * TILE, C.floor5 * TILE, height)
      let second = -1
      let was = false
      let up = false
      for (let f = 0; f < 170 && !up; f++) {
        const p = sim.player
        if (second < 0 && sim.field.echoes.length > 0 && p.grounded) second = f + 4
        const jump = f <= Math.min(27, tap) || (second > 0 && f >= second && f < second + 28)
        stepSim(sim, { ...STILL, jump, jumpPressed: jump && !was, right: second > 0 && f > second + 14, echoPressed: f === tap })
        was = jump
        up = p.grounded && p.y + height === C.gateFloor5 * TILE
      }
      if (up) taps.push(tap)
    }
    expect(taps.length).toBeGreaterThanOrEqual(15)
  })

  it('shows the ladder and the gate to whoever stands on the plate', () => {
    // Half the 16:9 view, and the camera's dead zone on the worse side.
    const reach = 199 - CAMERA_DEADZONE_X
    const mid = (C.plate5.col + 0.5) * TILE
    expect((C.gate5.col + 0.5) * TILE - mid).toBeLessThan(reach)
    expect(mid - (C.ladder5 - 1) * TILE).toBeLessThan(reach)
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
    for (let x = C.shaftFirst5 * TILE; x < gate.x; x += 0.25) {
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
    for (let x = C.shaftFirst5 * TILE + 10; x <= C.gate5.col * TILE - 22; x += 2) {
      for (const up of [4, 5, 8, 14, 20, 32]) {
        for (const jump of [false, true]) {
          const sim = room()
          const slime = slimeAt(sim, C.slime5.col)
          slime.slimeState = 'squashed'
          const gate = sim.switches.doors.find((d) => d.x === C.gate5.col * TILE)!
          put(sim, C.plate5.col * TILE + 2, C.floor5 * TILE, height)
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
  }, SEARCH_MS)
})

describe('step 3, the bridge', () => {
  /** Run at the slime and jump `before` px before it, held for `hold` frames. What became of him and of it. */
  function over(before: number, hold: number, height: number): 'over' | 'stomp' | 'hurt' {
    const sim = room()
    const slime = slimeAt(sim, C.slime3)
    put(sim, C.out2 * TILE, C.slabRow * TILE, height)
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

  // The first corridor under it was dug so high that the floor before the gate had a hole at its right end.
  it('leads on through the gate alone: with it shut, no open cell joins the bridge to the corridor below', () => {
    const { col, row } = C.gate3
    const shut = (c: number, r: number): boolean => isSolid(tileAt(MAP, c, r)) || (c === col && r > row - 3 && r <= row)
    const reach = (blocked: (c: number, r: number) => boolean): Set<string> => {
      const seen = new Set<string>([`${C.bridgeLast + 1},${C.slabRow}`])
      for (const cell of seen) {
        const [c, r] = cell.split(',').map(Number)
        for (const [cc, rr] of [[c + 1, r], [c - 1, r], [c, r + 1], [c, r - 1]]) if (!blocked(cc, rr)) seen.add(`${cc},${rr}`)
      }
      return seen
    }
    const below = `${C.bridgeLast},${C.floor4 - 1}`
    expect(reach((c, r) => isSolid(tileAt(MAP, c, r))).has(below)).toBe(true)
    expect(reach(shut).has(below)).toBe(false)
  })

  it.each(SIZES)('keeps a %s Pip who stomped the slime before the gate, whichever side he tries, and lets him through once it is back', (_, height) => {
    for (const side of [-1, 1]) {
      for (const every of [0, 50]) {
        const sim = room()
        const slime = slimeAt(sim, C.slime3)
        const gate = sim.switches.doors.find((d) => d.x === C.gate3.col * TILE)!
        slime.slimeState = 'squashed'
        put(sim, C.bridgeLast * TILE, C.floor3 * TILE, height)
        const at = `side ${side} jump every ${every}`
        for (let f = 0; f < 170; f++) {
          const jump = every > 0 && f % every < 28
          stepSim(sim, { ...STILL, left: side < 0, right: side > 0, sprint: true, jump, jumpPressed: jump && f % every === 0 })
          expect(gate.open, at).toBe(false)
          expect(sim.player.y + height, at).toBeLessThanOrEqual(C.floor3 * TILE)
          expect(sim.player.x, at).toBeGreaterThan(gate.x)
        }
        for (let f = 0; f < 600 && sim.player.y + height < C.floor4 * TILE; f++) stepSim(sim, { ...STILL, left: gate.open })
        expect(sim.deaths + sim.invuln, at).toBe(0)
        expect(sim.player.y + height, at).toBe(C.floor4 * TILE)
      }
    }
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

describe('step 4, the guard over the shaft', () => {
  /**
   * What a player did in the first rooms: he lets the guard come over him at the lane's far end, waits, and runs back
   * with Shift, jumping at `at` and, `gap` frames after each landing, again. True when he is out past it unhurt.
   */
  function lureAndRun(from: number, wait: number, at: number, gap: number, height: number, map = MAP): boolean {
    const sim = createSim(map, NO_ASSISTS, RULES)
    put(sim, from * TILE, (from >= C.ledgeFirst ? C.ledge4 : C.floor4) * TILE, height)
    for (let f = 0; f < wait; f++) stepSim(sim, STILL)
    sim.player.meter = 112
    let held = 0
    let stood = 0
    let jumped = false
    for (let f = 0; f < 240 && sim.deaths + sim.invuln === 0; f++) {
      const p = sim.player
      stood = p.grounded ? stood + 1 : 0
      if (held === 0 && p.grounded && (jumped ? stood > gap : p.x >= at * TILE)) {
        held = 28
        jumped = true
      }
      stepSim(sim, { ...STILL, right: true, sprint: true, jump: held > 0, jumpPressed: held === 28 })
      held = Math.max(0, held - 1)
      if (p.x > C.out4 * TILE - 8 && p.y + height <= C.laneRow4 * TILE && sim.deaths + sim.invuln === 0) return true
    }
    return false
  }
  const PLANS: [number, number, number, number][] = []
  for (const from of [53, 55, 57, 58, 58.9]) for (const wait of [40, 120]) for (let at = from; at <= C.shaft4 + 1; at += 0.5) for (const gap of [0, 10]) PLANS.push([from, wait, at, gap])

  it.each(SIZES)('is not beaten by a %s Pip who lures it to the far end and runs back', (_, height) => {
    expect(PLANS.length).toBeGreaterThan(200)
    for (const [from, wait, at, gap] of PLANS) expect(lureAndRun(from, wait, at, gap, height), `from ${from} wait ${wait} jump at ${at} gap ${gap}`).toBe(false)
  })

  it('would be without the pillar he has to go round, which the guard walks straight over', () => {
    const map = parseLevel(NO_PILLAR)
    expect(PLANS.some(([from, wait, at, gap]) => lureAndRun(from, wait, at, gap, SMALL_H, map))).toBe(true)
    expect(randomTries(NO_PILLAR, 2, TRIES)).toBeGreaterThan(0)
  })

  it('is not beaten by holding right and jumping three times at random', () => {
    expect(randomTries(LEVEL_ROWS, 2, TRIES)).toBe(0)
  })

  // The open half (row 22, col 62) must open no way past the guard without a ghost. Tries drop through
  // the gap, turn and walk on: the room gets nowhere, a control with the wall beside the lower floor
  // opened (cols 64..69, rows 23 and 24) is a bypass, and the same control with column 62 closed is not.
  it('the open half opens no way past the guard without a ghost: dropping through column 62, turning and walking right gets nowhere on the room, while the control with the wall beside the lower floor opened is past, and not with column 62 closed', () => {
    const openWall = (rows: readonly string[]): readonly string[] => {
      const g = rows.map((r) => r.split(''))
      for (let c = C.out4; c < C.out4 + 6; c++) for (const r of [C.ledge4, C.ledge4 + 1]) g[r]![c] = '.'
      return g.map((r) => r.join(''))
    }
    const closeGap = (rows: readonly string[]): readonly string[] => {
      const g = rows.map((r) => r.split(''))
      g[C.slabs4[0]!]![C.shaft4] = '='
      return g.map((r) => r.join(''))
    }
    // Hold left to drop through the gap, turn and walk right; past the guard is beyond its lane (out4 - 8 px).
    const walk = (rows: readonly string[]): { past: boolean; feet: number } => {
      const sim = createSim(parseLevel(rows), NO_ASSISTS, RULES)
      Object.assign(sim.player, { x: C.shaft4 * TILE + 2, y: C.slabs4[0]! * TILE - SMALL_H, vx: 0, vy: 0, grounded: true })
      for (let f = 0; f < 40; f++) stepSim(sim, { ...STILL, left: true })
      for (let f = 0; f < 160; f++) {
        stepSim(sim, { ...STILL, right: true })
        if (sim.player.x > C.out4 * TILE - 8) return { past: true, feet: sim.player.y + sim.player.h }
      }
      return { past: false, feet: sim.player.y + sim.player.h }
    }
    const real = walk(LEVEL_ROWS)
    expect(real.past, 'the room: no way past the guard through the open half').toBe(false)
    expect(real.feet, 'the room: he drops through the open half to the lower floor').toBe(C.floor4 * TILE)
    const bypass = openWall(LEVEL_ROWS)
    expect(walk(bypass).past, 'the control with the wall beside the lower floor opened: the opening is a bypass').toBe(true)
    expect(walk(closeGap(bypass)).past, 'the control with column 62 closed: no bypass').toBe(false)
  })

  // The shelf's open left half: from the remaining slab (column 63) holding left reaches the floor below
  // unharmed, small and Super, from a range of places and moments; closed again it stays on the shelf.
  it('the open half is a safe drop: holding left from the remaining slab reaches the floor below unharmed (small and Super, a range of x and moments), and stays on the shelf with column 62 closed', () => {
    const closeGap = (rows: readonly string[]): readonly string[] => {
      const g = rows.map((r) => r.split(''))
      g[C.slabs4[0]!]![C.shaft4] = '='
      return g.map((r) => r.join(''))
    }
    const drop = (rows: readonly string[], h: number, x: number, wait: number): { floor: boolean; hurt: boolean; feet: number } => {
      const sim = createSim(parseLevel(rows), NO_ASSISTS, RULES)
      Object.assign(sim.player, { x, y: C.slabs4[0]! * TILE - h, h, vx: 0, vy: 0, grounded: true })
      sim.power = h > SMALL_H ? 'super' : 'small'
      for (let f = 0; f < wait; f++) stepSim(sim, STILL)
      if (sim.deaths > 0 || sim.invuln > 0) return { floor: false, hurt: true, feet: sim.player.y + sim.player.h }
      const power = sim.power
      for (let f = 0; f < 120; f++) {
        stepSim(sim, { ...STILL, left: true })
        if (sim.deaths > 0 || sim.invuln > 0 || sim.power !== power) return { floor: false, hurt: true, feet: sim.player.y + sim.player.h }
        if (sim.player.grounded && Math.abs(sim.player.y + sim.player.h - C.floor4 * TILE) < 0.01) return { floor: true, hurt: false, feet: sim.player.y + sim.player.h }
      }
      return { floor: false, hurt: false, feet: sim.player.y + sim.player.h }
    }
    for (const h of [SMALL_H, SUPER_H]) {
      for (const x of [C.shaft4 * TILE + 16, C.shaft4 * TILE + 18, C.shaft4 * TILE + 20]) {
        for (const wait of [0, 90, 240]) {
          const r = drop(LEVEL_ROWS, h, x, wait)
          const who = `${h === SMALL_H ? 'small' : 'Super'} from x ${x}, wait ${wait}`
          expect(r.hurt, `${who}: unharmed`).toBe(false)
          expect(r.floor, `${who}: reaches the lower floor`).toBe(true)
        }
      }
    }
    const closed = drop(closeGap(LEVEL_ROWS), SMALL_H, C.shaft4 * TILE + 18, 0)
    expect(closed.floor, 'with column 62 closed he stays on the shelf').toBe(false)
    expect(closed.feet, 'with column 62 closed he is still on the shelf').toBe(C.slabs4[0]! * TILE)
  })

  // The step is not proven: this is a way past the guard without a ghost, in the real simulation.
  it('can be passed without a ghost, by keys that are right to the frame, with and without Shift', () => {
    for (const sprint of [false, true]) expect(guardTries(LEVEL_ROWS, WAY_FROM, sprint)(WAY_PAST), `sprint ${sprint}`).toBe(true)
    // It is those keys that do it.
    expect(guardTries(LEVEL_ROWS, WAY_FROM)([WAY_PAST[0]])).toBe(false)
  })

  it('and hardly by any others: two places to start from, and four of thirty changes by one frame', () => {
    const past = guardTries(LEVEL_ROWS, WAY_FROM)
    const places: number[] = []
    for (let i = -64; i <= 64; i++) if (guardTries(LEVEL_ROWS, WAY_FROM + i / 64)(WAY_PAST)) places.push(i)
    expect(places).toEqual([0, 1])
    let changed = 0
    for (let i = 0; i < WAY_PAST.length; i++) for (const by of [-1, 1]) if (past(WAY_PAST.map((n, k) => (k === i ? n + by : n)))) changed += 1
    expect(changed).toBe(4)
  })

  it('stays over the ghost he leaves on the ledge, and there is a second and a half of it left when he is through', () => {
    for (let col = C.ledgeFirst + 0.5; col <= C.ledgeLast + 0.75; col += 0.25) {
      for (const tapF of [4, 7, 10, 13, 16, 20]) {
        const sim = room()
        put(sim, (C.ledgeFirst - 4) * TILE, C.floor4 * TILE, SMALL_H)
        const player = new ReflectionsPlayer({ ghost4: col, tapF, hopF: tapF })
        let left = -1
        for (let f = 0; f < 700 && sim.deaths === 0 && player.step !== 'step5'; f++) {
          stepSim(sim, player.input(sim))
          if (left < 0 && sim.player.x > C.shaft4 * TILE && sim.player.y + SMALL_H <= C.laneRow4 * TILE) left = sim.field.echoes[0]?.life ?? 0
        }
        expect(player.step, `col ${col} tap ${tapF}`).toBe('step5')
        expect(sim.deaths).toBe(0)
        expect(left).toBeGreaterThanOrEqual(90)
      }
    }
  })

  it('hurts nobody who stands anywhere below it, or jumps anywhere but in the shaft', () => {
    for (const [, height] of SIZES) {
      for (let x = (C.ledgeFirst - 4) * TILE; x <= C.out4 * TILE - PLAYER_W; x += 8) {
        const onLedge = x + PLAYER_W > C.ledgeFirst * TILE && x < (C.ledgeLast + 1) * TILE
        const sim = room()
        put(sim, x, (onLedge ? C.ledge4 : C.floor4) * TILE, height)
        for (let f = 0; f < 240; f++) {
          const jump = x < C.shaft4 * TILE - PLAYER_W && f > 60 && f % 60 < 28
          stepSim(sim, { ...STILL, jump, jumpPressed: jump && f % 60 === 0 })
        }
        expect(sim.deaths + sim.invuln, `x ${x}`).toBe(0)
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
    ['step 2, in the pit', C.roomFirst, C.floor2, C.slimes2[0].col],
    ['step 2, before the tunnel', C.roomLast, C.floor2, C.slimes2[0].col],
    ['step 3, before the shut gate', C.bridgeLast, C.floor3, C.slime3],
    ['step 5, on the plate', C.plate5.col, C.floor5, C.slime5.col],
    ['step 5, before the shut gate', C.gatePit5, C.gate5.row + 1, C.slime5.col],
  ] as const
  /** Where the step's slime can have gone, in and out of his reach. */
  const STRAYED: Record<number, readonly (readonly [number, number])[]> = {
    [C.slimes2[0].col]: [[C.roomFirst + 2, C.floor2], [C.roomLast - 1, C.floor2], [C.tunnelLast, C.floor2], [C.out2 + 1, C.slabRow]],
    [C.slime3]: [[C.bridgeFirst, C.slabRow], [C.bridgeLast, C.slabRow], [C.bridgeLast, C.floor3], [C.gate3.col, C.floor3], [C.hole3Last + 1, C.floor3]],
    [C.slime5.col]: [[C.gate5.col + 3, C.gate5.row + 1], [C.gate5.col + 6, C.gate5.row + 1], [C.shaftLast5 + 2, C.gateFloor5], [C.shaftFirst5 + 1, C.floor5], [C.ladder5, C.slabs5[1]], [C.ladder5 + 3, C.floor5], [C.gate5.col + 5, C.lowerGallery]],
  }

  it.each(PLACES)('%s, wherever the slime went, flat or at home', (_, col, floor, home) => {
    // Only the flag of step 5 makes him Super.
    for (const height of home === C.slime5.col ? [SMALL_H, SUPER_H] : [SMALL_H]) {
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
        // Step 2's two go together.
        if (home === C.slimes2[0].col) Object.assign(slimeAt(sim, C.slimes2[1].col), { slimeState: slime.slimeState }, at === 'home' ? {} : { x: slime.x, y: slime.y })
        expect(finishes(sim), `height ${height} slime ${String(at)}`).toBe(true)
      }
    }
  })
})
