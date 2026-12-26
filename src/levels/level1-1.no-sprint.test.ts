/**
 * What 1-1 promises: a player who does not sprint needs the Echo.
 *
 * Three places hold that promise, one after the other: the first plank, the well (`level1-1.test.ts`) and the pit. The plank of the first Echo lesson hangs higher
 * than a jump, and the pit is wider than one. A full sprint beats both, which are accepted expert
 * moves in `level1-1.spec.ts` (the well between them needs an Echo at any speed); each sweep runs it too, as the control that shows the sweep can find a
 * way across. The mill is not a third barrier: a plank ridden up from the grass carries home without an
 * Echo at any speed (`level1-1.test.ts`), so the promise rests on these.
 *
 * These are sweeps of launches from every foothold. The search over whole runs is in the slow tier,
 * `level1-1.no-sprint.slow.test.ts`.
 */
import { describe, expect, it } from 'vitest'
import { STOMP_BOUNCE } from '../game/enemies.ts'
import { createSim, stepSim } from '../game/sim.ts'
import { METER_MAX, PLAYER_W, RUN_MAX, SMALL_H, SPRINT_MAX, SUPER_H, TILE, WALK_MAX } from '../physics/constants.ts'
import { parseLevel, tileAt } from '../physics/tilemap.ts'
import { LEVEL_ROWS, PIT, WELL } from './level1-1.level.ts'

const MAP = parseLevel(LEVEL_ROWS)
const PLANK = { row: 15, fromCol: 23, toCol: 25 } as const
const FAR_BANK_X = (PIT.toCol + 1) * TILE

interface Launch {
  readonly x: number
  readonly feet: number
  readonly h: number
  readonly vx: number
  /** The direction held in the air. */
  readonly steer: -1 | 0 | 1
  readonly sprint: boolean
  /** Frames between the start and the jump press: past an edge this is the coyote window. */
  readonly late?: number
  /** Start with a stomp's bounce instead of a jump. */
  readonly bounce?: boolean
}

/** Fly one launch with the jump held until Pip lands or dies: where he stands and how high he came. */
function fly(launch: Launch): { feet: number; x: number; highest: number; died: boolean } {
  const sim = createSim(MAP)
  sim.enemies.enemies.length = 0
  const p = sim.player
  sim.power = launch.h === SUPER_H ? 'super' : 'small'
  p.h = launch.h
  p.x = launch.x
  p.y = launch.feet - launch.h
  p.vx = launch.vx
  p.meter = launch.sprint ? METER_MAX : 0
  p.grounded = launch.bounce !== true
  if (launch.bounce === true) p.vy = -STOMP_BOUNCE
  const press = launch.bounce === true ? -1 : (launch.late ?? 0)
  let highest = launch.feet
  for (let f = 0; f < 300 && sim.deaths === 0; f++) {
    stepSim(sim, {
      left: launch.steer < 0,
      right: launch.steer > 0,
      jump: f >= press,
      jumpPressed: f === press,
      sprint: launch.sprint,
      echoPressed: false,
    })
    if (sim.deaths > 0) break
    highest = Math.min(highest, p.y + p.h)
    if (f > press + 1 && p.grounded) break
  }
  return { feet: p.y + p.h, x: p.x, highest, died: sim.deaths > 0 }
}

/** The surface under a box at `x`, given each column's own: the higher of the one or two it covers. */
function surface(rowOf: (col: number) => number, x: number): number {
  return Math.min(rowOf(Math.floor(x / TILE)), rowOf(Math.floor((x + PLAYER_W - 0.01) / TILE))) * TILE
}

describe('without a sprint, the first Echo lesson needs the Echo', () => {
  /** The valley floor up to the gallery's wall. */
  const valley = (col: number): number => (col <= 7 ? 20 : col <= 10 ? 19 : col <= 14 ? 18 : col <= 23 ? 21 : 20)

  function sweep(sprint: boolean, fromCol: number, heights: readonly number[]) {
    const results: { at: string; plank: boolean; highest: number }[] = []
    for (let x = fromCol * TILE; x <= 26 * TILE - PLAYER_W; x += 2) {
      for (const h of heights) {
        for (const speed of sprint ? [SPRINT_MAX] : [0, WALK_MAX, RUN_MAX]) {
          for (const steer of [-1, 0, 1] as const) {
            const run = fly({ x, feet: surface(valley, x), h, vx: steer * speed, steer, sprint })
            results.push({ at: `x ${x}, height ${h}, speed ${steer * speed}`, plank: run.feet <= PLANK.row * TILE, highest: run.highest })
          }
        }
      }
    }
    return results
  }

  for (const [size, h] of [['small', SMALL_H], ['Super', SUPER_H]] as const) {
    it(`hangs the practice plank above a standing, a walking and a running jump of ${size} Pip from the ground under it`, () => {
      for (let col = PLANK.fromCol; col <= PLANK.toCol; col++) expect(tileAt(MAP, col, PLANK.row)).toBe('=')
      const jumps = sweep(false, 15, [h])
      expect(jumps.length).toBeGreaterThan(500)
      // Written so that a NaN counts as a fault too.
      expect(jumps.filter((jump) => !(jump.highest > PLANK.row * TILE)).map((jump) => jump.at)).toEqual([])
    })

    it(`lets no jump of ${size} Pip without a sprint land on the plank or the gallery, from anywhere in the valley before it`, () => {
      expect(sweep(false, 1, [h]).filter((jump) => jump.plank).map((jump) => jump.at)).toEqual([])
    })
  }

  it('is reached by a full sprint jump: the accepted expert route, and proof the sweep can find a way', () => {
    expect(sweep(true, 1, [SMALL_H, SUPER_H]).some((jump) => jump.plank)).toBe(true)
  })
})

describe('without a sprint, the pit needs the Echo', () => {
  /** The gallery, its lips, the well's perch and lid, and the plank out of it: every foothold before the pit. */
  const gallery = (col: number): number => (col === 26 || col === 32 ? 15 : col <= 31 ? 16 : col === WELL.fromCol ? WELL.perchRow : col < WELL.plankCol ? 15 : WELL.plankRow)

  function crossings(sprint: boolean, heights: readonly number[]): { attempts: number; crossed: string[] } {
    const crossed: string[] = []
    let attempts = 0
    const fly1 = (launch: Omit<Launch, 'steer' | 'sprint'>): void => {
      attempts += 1
      const run = fly({ ...launch, steer: 1, sprint })
      if (!run.died && run.x + PLAYER_W > FAR_BANK_X) crossed.push(JSON.stringify(launch))
    }
    for (const h of heights) {
      for (const vx of sprint ? [SPRINT_MAX] : [0, WALK_MAX, RUN_MAX]) {
        // Every pixel up to the pit's edge; `late` walks a launch over it into the coyote window.
        for (let x = 26 * TILE; x < PIT.fromCol * TILE; x += 1) {
          for (const late of [0, 3, 6]) fly1({ x, feet: surface(gallery, Math.min(x, PIT.fromCol * TILE - PLAYER_W)), h, vx, late })
        }
        // A stomp on the walker penned in the dip, anywhere over the pen.
        for (let x = 27 * TILE; x <= 32 * TILE - PLAYER_W; x += 2) {
          for (const up of [8, 16, 24]) fly1({ x, feet: 16 * TILE - up, h, vx, bounce: true })
        }
      }
    }
    return { attempts, crossed }
  }

  // One test per size: together they are the whole sweep, and each stays well inside the time limit.
  for (const [size, h] of [['small', SMALL_H], ['super', SUPER_H]] as const) {
    it(`${size}: is crossed by no standing, walking or running jump, coyote jump or stomp bounce`, () => {
      const { attempts, crossed } = crossings(false, [h])
      expect(attempts).toBeGreaterThan(1500)
      expect(crossed).toEqual([])
    })
  }

  it('is crossed by a full sprint jump: the accepted expert route, and proof the sweep can find a way', () => {
    expect(crossings(true, [SMALL_H, SUPER_H]).crossed.length).toBeGreaterThan(0)
  })
})
