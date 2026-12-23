// The long searches in 3-4's room: ways past a step without its idea, and places that are a trap. A search that finds
// nothing proves nothing: it merges states a few pixels apart. What is proven is in `cathedral-room.test.ts`, by arithmetic.
import { describe, expect, it } from 'vitest'
import { NO_ASSISTS } from '../../game/assists.ts'
import { createSim, stepSim, type SimState } from '../../game/sim.ts'
import { mirrorSlimeLanding } from '../../game/enemies.ts'
import { PLAYER_W, SMALL_H, SUPER_H, TILE } from '../../physics/constants.ts'
import { parseLevel } from '../../physics/tilemap.ts'
import { simRulesFor } from '../sim-rules.ts'
import { randomDoorTries, savedApproaches } from './cathedral-door.ts'
import { asSuper, WITHOUT } from './cathedral-ideas.ts'
import { CathedralPlayer } from './cathedral-player.ts'
import { runPast, searchPast } from './cathedral-search.ts'
import { CATHEDRAL, LEVEL_ROWS } from './test-cathedral.level.ts'

const C = CATHEDRAL
const MAP = parseLevel(LEVEL_ROWS)

describe('a way past a step without its idea', () => {
  it.each([
    ['the two bats, as Small Pip', WITHOUT.bats],
    ['the two bats, as Super Pip', asSuper(WITHOUT.bats)],
    ['the slime in the gap', WITHOUT.slime],
  ])('is not found at %s, without a ghost, by a search that runs out of states at its coarse key', (_, step) => {
    expect(searchPast(step)).toMatchObject({ past: false, finished: true })
  }, 120_000)

  // With ghosts there are too many states. The cap is what the nightly run has time for.
  it.each([
    ['the two bats', WITHOUT.bats],
    ['the slime in the gap', WITHOUT.slime],
  ])('is not found at %s with ghosts and warps that wake nobody, by a capped search', (_, step) => {
    expect(searchPast(step, { ghosts: true, cap: 400_000 }).past).toBe(false)
  }, 180_000)
})

describe('the same searches with one creature less', () => {
  const lacks = (step: typeof WITHOUT.bats | typeof WITHOUT.slime, col: number, row: number) => ({
    ...step,
    // The step's own `idea` takes a missing bat for one that is awake.
    idea: (sim: SimState): boolean => sim.enemies.enemies.some((e) => e.batState !== 'hover'),
    rows: step.rows.map((r, i) => (i === row ? `${r.slice(0, col)}.${r.slice(col + 1)}` : r)),
  })
  it.each([
    ['the lower bat', lacks(WITHOUT.bats, C.roomLast, C.ledge - 1)],
    ['the upper bat', lacks(WITHOUT.bats, C.roomLast, C.ledge - 2)],
    ['the slime', lacks(WITHOUT.slime, C.slime, C.floor2 - 1)],
  ])('find the way without %s', (_, step) => {
    expect(searchPast(step).past).toBe(true)
  }, 120_000)

  it.each([
    ['the upper bat', lacks(WITHOUT.bats, C.roomLast, C.ledge - 2)],
    ['the slime', lacks(WITHOUT.slime, C.slime, C.floor2 - 1)],
  ])('and so does plain running without %s', (_, step) => {
    expect(runPast(step).past).toBeGreaterThan(0)
  }, 120_000)
})

describe('the last door without ghost and warp', () => {
  it.each([SMALL_H, SUPER_H])('is passed by hardly any random keys of a Pip %i px tall', (h) => {
    expect(randomDoorTries(h, 5, 20_000)).toBeLessThanOrEqual(2)
    // Of the hops and runs that reach the switch, one in about a thousand can be saved at all, by the one right frame.
    const { touched, saved } = savedApproaches(h, 6, 10_000)
    expect(touched).toBeGreaterThan(5000)
    expect(saved).toBeGreaterThan(0)
    expect(saved / touched).toBeLessThan(1 / 400)
  }, 180_000)
})

describe('plain running', () => {
  const clocks = Array.from({ length: 5 }, (_, i) => i * 60)
  it.each([
    ['the tower without its pistons', WITHOUT.pistons, {}],
    ['the wall without the warp', WITHOUT.wall, { grain: 6, clocks, startCol: C.pocket }],
    ['the slime in the gap', WITHOUT.slime, {}],
    ['the two bats', WITHOUT.bats, {}],
    ['the shutters without the warp', WITHOUT.shutters, {}],
  ])('gets nobody past %s, Small or Super', (name, step, options) => {
    // Super Pip does not fit through the gap at all.
    for (const w of step === WITHOUT.slime ? [step] : [step, asSuper(step)]) {
      const { tries, past } = runPast(w, options)
      expect(tries, name).toBeGreaterThan(3000)
      expect(past, name).toBe(0)
    }
  }, 180_000)
})

describe('no place is a trap', () => {
  const solid = (c: number, r: number): boolean => (LEVEL_ROWS[r]?.[c] ?? '#') === '#'
  /** Every spot Pip can stand on in these columns, `px` apart. */
  function spots(from: number, to: number, px: number, h: number): { x: number; y: number }[] {
    const out: { x: number; y: number }[] = []
    for (let x = from * TILE; x <= (to + 1) * TILE - PLAYER_W; x += px) {
      const cols = [Math.floor(x / TILE), Math.floor((x + PLAYER_W - 0.01) / TILE)]
      for (let r = 1; r < LEVEL_ROWS.length; r++) {
        if (!cols.some((c) => solid(c, r) || LEVEL_ROWS[r][c] === '=')) continue
        const top = Math.floor((r * TILE - h) / TILE)
        let free = true
        for (let row = top; row < r; row++) free &&= !cols.some((c) => solid(c, row))
        if (free) out.push({ x, y: r * TILE - h })
      }
    }
    return out
  }
  const landings = new Map<string, { x: number; y: number }>()
  for (const s of spots(C.pocket, C.roomFirst + 3, 16, SMALL_H)) {
    const at = mirrorSlimeLanding(MAP, { ...s, w: PLAYER_W, h: SMALL_H })
    if (at !== null && at.y > C.corridorFloor * TILE) landings.set(`${at.x} ${at.y}`, at)
  }
  type Slime = 'home' | 'flat' | { x: number; y: number }
  const HOME: readonly Slime[] = ['home', { x: C.pocket * TILE, y: (C.floor2 - 1) * TILE }]

  function start(spot: { x: number; y: number }, h: number, lies: Slime, clock: number): SimState | null {
    const sim = createSim(MAP, NO_ASSISTS, simRulesFor('test-cathedral'))
    sim.frames = clock
    Object.assign(sim.player, { ...spot, h, grounded: true })
    sim.power = h > SMALL_H ? 'super' : 'small'
    for (const c of sim.checkpoints) {
      if (c.x > spot.x) continue
      sim.respawn = { x: c.x, y: c.y }
      sim.nextCheckpointIndex = Math.min(sim.nextCheckpointIndex + 1, sim.checkpoints.length - 1)
    }
    sim.nextCheckpoint = sim.checkpoints[sim.nextCheckpointIndex]
    const slime = sim.enemies.enemies.find((e) => e.kind === 'mirror-slime')!
    if (lies === 'flat') slime.slimeState = 'squashed'
    else if (lies !== 'home') Object.assign(slime, lies)
    // Not inside an enemy or the wall: the game never has him so with the contact still to come.
    const inside = (e: { x: number; y: number; w: number; h: number }): boolean => spot.x + PLAYER_W > e.x - 1 && spot.x < e.x + e.w + 1 && spot.y + h > e.y && spot.y < e.y + e.h
    stepSim(sim, { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false })
    if (sim.enemies.enemies.some(inside) || inside(sim.walls[0]) || sim.deaths > 0) return null
    return sim
  }

  const finishes = (sim: SimState): boolean => {
    const player = new CathedralPlayer({ reactF: 18 })
    for (let f = 0; f < 3600 && !sim.goalReached && sim.deaths < 4; f++) stepSim(sim, player.input(sim))
    return sim.goalReached
  }

  it.each([
    ['step 1', 1, C.towerLast, [SMALL_H], ['home'] as Slime[], [0, 60]],
    ['step 2', C.towerLast + 1, C.gapLast, [SMALL_H], ['home', 'flat', ...landings.values()] as Slime[], [0, 150]],
    ['step 3', C.roomFirst, C.roomLast + 3, [SMALL_H, SUPER_H], HOME, [0]],
    ['step 4', C.roomLast + 4, C.goal, [SMALL_H, SUPER_H], HOME.slice(0, 1), [0]],
  ])('in %s: the goal is reached from every standing place', (_, from, to, heights, slimes, clocks) => {
    let starts = 0
    const trapped: string[] = []
    let seed = 3
    const random = (): number => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff
    for (const h of heights) for (const spot of spots(from, to, 16, h)) for (const lies of slimes) for (const clock of clocks) {
      const sim = start(spot, h, lies, clock)
      if (sim === null) continue
      starts++
      let done = finishes(sim)
      // The player knows one way. Other ways to begin, by random keys, before he takes over: one that works is enough.
      for (let t = 0; t < 40 && !done; t++) {
        const again = start(spot, h, lies, clock)!
        let jumped = false
        let echoF = 0
        for (let i = 0; i < 12; i++) {
          const keys = ['l', 'r', 'lj', 'rj', 'c', 'j', '', 'rc', 'lc'][Math.floor(random() * 9)]
          for (let f = 5 + Math.floor(random() * 40); f > 0; f--) {
            const jump = keys.includes('j')
            echoF = keys.includes('c') ? echoF + 1 : 0
            stepSim(again, { left: keys.includes('l'), right: keys.includes('r'), jump, jumpPressed: jump && !jumped, sprint: false, echoPressed: echoF === 1, echoHeldF: echoF })
            jumped = jump
          }
        }
        done = finishes(again)
      }
      if (!done) trapped.push(`${h} at ${spot.x / TILE},${(spot.y + h) / TILE} slime ${JSON.stringify(lies)} clock ${clock}`)
    }
    expect(starts).toBeGreaterThan(20)
    expect(trapped).toEqual([])
  }, 240_000)
})
