import { beforeEach, describe, expect, it } from 'vitest'
import { VIEW_H } from './camera.ts'
import { createSim, stepSim, type SimInput } from '../game/sim.ts'
import { LEVEL_ROWS as ROWS_4_3 } from '../levels/level4-3.level.ts'
import { simRulesFor } from '../levels/sim-rules.ts'
import { GROUND, HOLES_A, LEDGE, LEDGE_COL, ROW_A } from '../levels/test/test-4-3.level.ts'
import { PLAYER_W, TILE } from '../physics/constants.ts'
import { parseLevel, tileAt } from '../physics/tilemap.ts'
import { DEATH_HOLD_F, Juice, type StepFacts } from './juice.ts'
import { installPixelCanvas, type Pixels } from './pixel-canvas.ts'
import { painterForLevel } from './painters.ts'
import { previewSourceForRows } from './preview.ts'

const MAP = parseLevel(ROWS_4_3)
const VIEW_W = 398
const FLOOR_Y = GROUND * TILE
const STILL: SimInput = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false }

beforeEach(() => installPixelCanvas())

/** A game canvas of the logical view size, with the Pixels helper that reads it back. */
function screen(): { canvas: HTMLCanvasElement; px: Pixels } {
  const canvas = document.createElement('canvas') as HTMLCanvasElement & { px: Pixels }
  canvas.width = VIEW_W
  canvas.height = VIEW_H
  return { canvas, px: canvas.px }
}

/** The death facts the shell builds when Pip dies at `box`, standing on a support or not. */
function deathFacts(box: { x: number; y: number; w: number; h: number }, supported: boolean): StepFacts {
  return {
    inputDir: 0,
    grounded: true,
    wasGrounded: true,
    prevVy: 0,
    vx: 0,
    vy: 0,
    player: box,
    stomps: [],
    died: true,
    deathBox: box,
    deathSuper: false,
    deathSupported: supported,
    bigHit: false,
    baronHit: false,
    echoPlaced: null,
    echoRefused: false,
    blockHit: null,
    pose: 'fall',
    poseFrame: 0,
    facing: 1,
    superForm: false,
  }
}

/** The reference frame: the same state drawn with no effect in the juice. */
const BASE = previewSourceForRows(ROWS_4_3, simRulesFor('4-3')).state

/** One painter for the test file: `painterForLevel` keeps one per level, and a draw keeps nothing for the next. */
let painter: ReturnType<typeof painterForLevel> | undefined
function thePainter(): ReturnType<typeof painterForLevel> {
  painter ??= painterForLevel('4-3')
  return painter
}

/** The reference frame per camera position: the same state drawn with an empty juice, drawn once. */
const REFERENCES = new Map<string, string[]>()

function reference(camX: number, camY: number): string[] {
  const key = `${camX},${camY}`
  let ref = REFERENCES.get(key)
  if (ref === undefined) {
    const refScreen = screen()
    thePainter().draw(refScreen.px.ctx, VIEW_W, camX, camY, { ...BASE, juice: new Juice(), frames: 0 })
    ref = new Array<string>(VIEW_W * VIEW_H)
    for (let y = 0; y < VIEW_H; y++) for (let x = 0; x < VIEW_W; x++) ref[y * VIEW_W + x] = refScreen.px.at(x, y)
    REFERENCES.set(key, ref)
  }
  return ref
}

/**
 * The screen rows the death pose paints, drawn through the level's real painter: every pixel that
 * differs from the same frame drawn with an empty juice. The camera puts the death spot at screen
 * (100, 150), so the row of a pixel is `worldY - camY`.
 */
function poseRows(juice: Juice, camX: number, camY: number): number[] {
  const ref = reference(camX, camY)
  const cur = screen()
  thePainter().draw(cur.px.ctx, VIEW_W, camX, camY, { ...BASE, juice, frames: 0 })
  const rows = new Set<number>()
  for (let y = 0; y < VIEW_H; y++) for (let x = 0; x < VIEW_W; x++) if (cur.px.at(x, y) !== ref[y * VIEW_W + x]) rows.add(y)
  return [...rows].sort((a, b) => a - b)
}

/** The 4-3 crush, played through the real sim: the death box before the fatal step, and his grounded flag then. */
function crushDeath(): { box: { x: number; y: number; w: number; h: number }; supported: boolean } {
  const sim = createSim(MAP, undefined, simRulesFor('4-3'))
  sim.player.x = 69 * TILE
  sim.player.y = FLOOR_Y - sim.player.h
  for (let f = 0; f < 400; f++) {
    const before = { x: sim.player.x, y: sim.player.y, w: PLAYER_W, h: sim.player.h, grounded: sim.player.grounded }
    stepSim(sim, STILL)
    if (sim.deaths > 0) return { box: { x: before.x, y: before.y, w: before.w, h: before.h }, supported: before.grounded }
  }
  throw new Error('4-3: no crush within 400 steps')
}

describe('the death pop on a support', () => {
  it('holds the pose on the floor for 4-3’s real crush, in every frame of the death pop', () => {
    const { box, supported } = crushDeath()
    expect(supported, 'he stood on the floor at the fatal step').toBe(true)
    expect(box.y + box.h).toBe(FLOOR_Y)
    const camX = box.x - 100
    const camY = FLOOR_Y - 150
    const juice = new Juice()
    juice.observe(deathFacts(box, supported))
    for (let age = 0; age < DEATH_HOLD_F; age++) {
      const rows = poseRows(juice, camX, camY)
      expect(rows.length, `age ${age}: the pose is drawn`).toBeGreaterThan(0)
      // The deepest row of the pose is above the floor's top (screen row 150): never inside the floor.
      expect(Math.max(...rows), `age ${age}: pose bottom`).toBeLessThan(FLOOR_Y - camY)
      juice.tickHold()
    }
  })

  it('holds the pose on a one-way plank the same way', () => {
    const col = LEDGE_COL - 1
    expect(tileAt(MAP, col, LEDGE), 'a one-way board, not a solid tile').toBe('=')
    const top = LEDGE * TILE
    const box = { x: col * TILE, y: top - 14, w: PLAYER_W, h: 14 }
    const camX = box.x - 100
    const camY = top - 150
    const juice = new Juice()
    juice.observe(deathFacts(box, true))
    for (let age = 0; age < DEATH_HOLD_F; age++) {
      const rows = poseRows(juice, camX, camY)
      expect(rows.length, `age ${age}: the pose is drawn`).toBeGreaterThan(0)
      expect(Math.max(...rows), `age ${age}: pose bottom`).toBeLessThan(top - camY)
      juice.tickHold()
    }
  })

  it('leaves a death over a pit and a death in the air exactly as before: the pop’s whole drop', () => {
    // Over the pit (cols 133..135): no support, so the pose drops its whole length at the last frame.
    const pitTop = ROW_A * TILE
    const pit = { x: HOLES_A[0] * TILE, y: pitTop - 14, w: PLAYER_W, h: 14 }
    expect([tileAt(MAP, HOLES_A[0], ROW_A), tileAt(MAP, HOLES_A[0], ROW_A + 3)]).toEqual(['.', '.'])
    const pitJuice = new Juice()
    pitJuice.observe(deathFacts(pit, false))
    for (let age = 0; age < DEATH_HOLD_F; age++) {
      const rows = poseRows(pitJuice, pit.x - 100, pitTop - 150)
      expect(Math.max(...rows), `pit age ${age}: bottom`).toBe(pitTop + Juice.deathPose(age).dy - 1 - (pitTop - 150))
      pitJuice.tickHold()
    }
    // 5 px above the floor: also no support, so the drop is the pop's own.
    const air = { x: 69 * TILE, y: FLOOR_Y - 5 - 14, w: PLAYER_W, h: 14 }
    const airJuice = new Juice()
    airJuice.observe(deathFacts(air, false))
    for (let age = 0; age < DEATH_HOLD_F; age++) {
      const rows = poseRows(airJuice, air.x - 100, FLOOR_Y - 5 - 150)
      expect(Math.max(...rows), `air age ${age}: bottom`).toBe(FLOOR_Y - 5 + Juice.deathPose(age).dy - 1 - (FLOOR_Y - 5 - 150))
      airJuice.tickHold()
    }
  })

  it('never changes the hop up, wherever he died', () => {
    // Age 5 is the pop's first upward frame (dy -3): the same rows on a support and without one.
    const box = { x: 69 * TILE, y: FLOOR_Y - 14, w: PLAYER_W, h: 14 }
    const held = new Juice()
    held.observe(deathFacts(box, true))
    const free = new Juice()
    free.observe(deathFacts(box, false))
    for (let age = 0; age < 5; age++) {
      held.tickHold()
      free.tickHold()
    }
    expect(Juice.deathPose(5).dy).toBeLessThan(0)
    expect(poseRows(held, box.x - 100, FLOOR_Y - 150)).toEqual(poseRows(free, box.x - 100, FLOOR_Y - 150))
  })
})
