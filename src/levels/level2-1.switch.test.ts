/**
 * The rolling switch of 2-1: he leaves a slow Echo from the casting plank, it rolls over a switch that hangs too high for
 * him, and meanwhile he drops down and runs through the gate. Played through the real step, small and Super. The search
 * for a way without an Echo is in `level2-1.switch.slow.test.ts`.
 */
import { describe, expect, it } from 'vitest'
import { createSim, stepSim, type SimInput, type SimState } from '../game/sim.ts'
import { METER_MAX, PLAYER_W, SUPER_H, TILE, WALK_MAX } from '../physics/constants.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { Camera, CAMERA_LOOK_MARGIN_X, logicalViewWidth, lookRight, VIEW_H } from '../render/camera.ts'
import { DOCK_ROW, LEVEL_META, LEVEL_ROWS, ROLL } from './level2-1.level.ts'
import { LEVEL_2_1_PROFILE } from './level2-1.route.ts'

const MAP = parseLevel(LEVEL_ROWS)
const IDLE: SimInput = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false }
const PLANK = ROLL.plank.fromCol

function stand(col: number, row: number, tall: boolean, meter = 0): SimState {
  const sim = createSim(MAP, undefined, LEVEL_2_1_PROFILE.rules)
  if (tall) {
    sim.power = 'super'
    sim.player.h = SUPER_H
  }
  sim.player.x = col * TILE
  sim.player.y = row * TILE - sim.player.h
  sim.player.grounded = true
  sim.player.meter = meter
  return sim
}
const feet = (sim: SimState): number => (sim.player.y + sim.player.h) / TILE
const through = (sim: SimState): boolean => sim.player.x > (ROLL.wallCol + 1) * TILE

interface Cast {
  /** Where he jumps off the plank, how many frames later he presses, and whether the run key is down all the while. */
  readonly from: number
  readonly echoAt: number
  readonly run?: boolean
  readonly tall?: boolean
  /** Called on the frame after the press. */
  readonly pressed?: (sim: SimState, camera: Camera) => void
  readonly viewW?: number
}

/** Off the plank to the right, the press, back down into the way in, and right as far as it goes. */
function cast({ from, echoAt, run = false, tall = false, pressed, viewW = logicalViewWidth(1920, 1080) }: Cast): SimState {
  const sim = stand(PLANK + 0.1, ROLL.plank.row, tall, run ? METER_MAX : 0)
  const p = sim.player
  const camera = new Camera()
  camera.setViewWidth(viewW)
  // Half a second on the plank first: he has come up the stairs, and the view has moved over.
  const look = (): void => camera.update(p.x, p.y, p.h, MAP.cols * TILE, MAP.rows * TILE, p.vx, p.grounded, 1, undefined, lookRight(LEVEL_META.looks, p.x), undefined, CAMERA_LOOK_MARGIN_X)
  for (let f = 0; f < 30; f++) {
    stepSim(sim, IDLE)
    look()
  }
  let left = -1
  for (let f = 0; f < 700 && !through(sim); f++) {
    // On the plank and in the jump he is never out of the picture himself, not even in part.
    if (left < 0 || f - left <= echoAt) expect(p.x, `frame ${f}`).toBeGreaterThanOrEqual(camera.x)
    if (left < 0 && p.x >= from * TILE) left = f
    const t = left < 0 ? -1 : f - left
    const before = t <= echoAt
    // Down again: back to the gap before the slab, and right as soon as he is below it.
    const ahead = (ROLL.mouthCol + 0.4) * TILE - p.x - p.vx * Math.abs(p.vx) * 4
    const falls = !before && feet(sim) <= ROLL.slab.row + 1.2
    stepSim(sim, {
      ...IDLE,
      right: before || (falls ? ahead > 2 : true),
      left: falls && ahead < -2,
      sprint: run && before,
      jump: t >= 0 && before && t < 40,
      jumpPressed: t === 0,
      echoPressed: t === echoAt,
    })
    look()
    if (t === echoAt) pressed?.(sim, camera)
  }
  return sim
}

describe('the rolling switch of 2-1', () => {
  it('opens to a slow Echo from every take-off on the plank, and for a third of a second of presses, small and Super', () => {
    for (const tall of [false, true]) {
      for (const from of [PLANK, PLANK + 0.4, PLANK + 0.8, PLANK + 1.2, PLANK + 1.6]) {
        for (let echoAt = 15; echoAt <= 34; echoAt++) {
          const sim = cast({ from, echoAt, tall })
          expect([through(sim), sim.deaths], `${tall ? 'Super' : 'small'}, off at ${from}, press at ${echoAt}`).toEqual([true, 0])
        }
      }
    }
  })

  it('is shut again before he is there when he leaves the Echo at a run', () => {
    for (const tall of [false, true]) {
      for (const from of [PLANK + 0.8, PLANK + 1.2, PLANK + 1.6]) {
        for (let echoAt = 12; echoAt <= 34; echoAt += 2) {
          expect(through(cast({ from, echoAt, run: true, tall })), `off at ${from}, press at ${echoAt}`).toBe(false)
        }
      }
    }
  })

  it('lets nobody through who leaves no Echo, whether he walks, hops or runs, from the stack and from every stair', () => {
    const starts = [[128, 19], [131.5, 19], [133.6, 17], [PLANK + 0.4, ROLL.plank.row]] as const
    for (const tall of [false, true]) {
      for (const sprint of [false, true]) {
        for (const [col, row] of starts) {
          for (const rhythm of [0, 20, 45]) {
            for (let shift = 0; shift < 60; shift += rhythm === 0 ? 60 : 20) {
              const sim = stand(col, row, tall, sprint ? METER_MAX : 0)
              for (let f = 0; f < 300; f++) stepSim(sim, { ...IDLE, right: true, sprint, jump: (f + shift) % 60 < rhythm, jumpPressed: rhythm > 0 && (f + shift) % 60 === 0 })
              expect(sim.player.x, `from ${col},${row}, sprint ${sprint}, ${rhythm} of 60 frames held`).toBeLessThan((ROLL.wallCol + 1) * TILE)
            }
          }
        }
      }
    }
  })

  it.each([['4:3', 1440], ['16:9', 1920]] as const)('in %s he sees the whole switch on the very frame he presses', (_, w) => {
    const viewW = logicalViewWidth(w, 1080)
    let seen = 0
    for (const tall of [false, true]) {
      for (const from of [PLANK, PLANK + 1.6]) {
        for (const echoAt of [15, 24, 34]) {
          cast({
            from,
            echoAt,
            tall,
            viewW,
            pressed: (_sim, camera) => {
              seen++
              expect((ROLL.gear.col + 1) * TILE, `off at ${from}, press at ${echoAt}`).toBeLessThanOrEqual(camera.x + viewW)
              expect(ROLL.gear.row * TILE).toBeGreaterThanOrEqual(camera.y)
              expect((ROLL.gear.row + 1) * TILE).toBeLessThanOrEqual(camera.y + VIEW_H)
            },
          })
        }
      }
    }
    expect(seen).toBe(12)
  })

  it('shows the Echo where a slow one works', () => {
    if (LEVEL_META.artKit.name !== 'brasswater-harbour') throw new Error('not the harbour')
    expect(LEVEL_META.artKit.echoSpots).toEqual([ROLL.spot])
    const sim = stand(ROLL.spot.col - PLAYER_W / 2 / TILE, ROLL.spot.row, false)
    sim.player.grounded = false
    sim.player.vx = WALK_MAX
    stepSim(sim, { ...IDLE, echoPressed: true })
    let lit = 0
    for (let f = 0; f < 240; f++) {
      stepSim(sim, IDLE)
      if (sim.switches.doors[0].open) lit++
    }
    expect(lit).toBeGreaterThan(30)
    expect(feet(sim)).toBeLessThanOrEqual(DOCK_ROW)
  })
})
