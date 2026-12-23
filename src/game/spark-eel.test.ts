import { describe, expect, it } from 'vitest'
import { ECHO_H, ECHO_W } from '../echo/echo.ts'
import { parseLevel, type TileMap } from '../physics/tilemap.ts'
import { NO_ASSISTS } from './assists.ts'
import {
  EEL_ANNOUNCE_F,
  EEL_CALM_F,
  EEL_PERIOD_F,
  EEL_SHOCK_F,
  eelPhase,
  eelStretchCells,
  eelStrikes,
  findForceZones,
  type ForceZone,
} from './forces.ts'
import { createSim, stepSim, type SimInput, type SimState } from './sim.ts'

const STILL: SimInput = {
  left: false,
  right: false,
  jump: false,
  jumpPressed: false,
  sprint: false,
  echoPressed: false,
}

const COLS = 30
const EEL_COL = 12
const WATER_LEFT = 10
const WATER_RIGHT = 26

/**
 * A stream two tiles deep (rows 1 and 2), flowing right, with the Spark-Eel at col 12 of the top row.
 * The bank ends at col 9, so the stretch's first column (col 10) touches it; the spawn stands on that
 * bank and the goal on the far one.
 */
function eelRoom(bridge = false): TileMap {
  const row0 = Array.from({ length: COLS }, () => '.')
  row0[1] = 'S'
  row0[COLS - 2] = 'F'
  if (bridge) for (let c = WATER_LEFT; c <= WATER_LEFT + 4; c++) row0[c] = '#'
  const water: string[] = Array.from({ length: COLS }, (_, c) => (c >= WATER_LEFT && c <= WATER_RIGHT ? '}' : '#'))
  water[EEL_COL] = 'Z'
  const row2 = Array.from({ length: COLS }, (_, c) => (c >= WATER_LEFT && c <= WATER_RIGHT ? '}' : '#'))
  const floor = Array.from({ length: COLS }, () => '#')
  return parseLevel([row0.join(''), water.join(''), row2.join(''), floor.join('')])
}

const ROOM = eelRoom()
const BRIDGE_ROOM = eelRoom(true)
const EEL_ZONE = findForceZones(ROOM).find((z) => z.kind === 'spark-eel') as ForceZone
/** The stretch's first and last pixel columns: cols 10 to 14, so x 160 to 240. */
const STRETCH_LEFT = WATER_LEFT * 16
const STRETCH_RIGHT = (WATER_LEFT + 5) * 16

describe('the Spark-Eel clock', () => {
  it('runs 240 frames: 150 calm, 45 announcement, 45 shock, and repeats over two cycles', () => {
    expect([EEL_PERIOD_F, EEL_CALM_F, EEL_ANNOUNCE_F, EEL_SHOCK_F]).toEqual([240, 150, 45, 45])
    expect(EEL_CALM_F + EEL_ANNOUNCE_F + EEL_SHOCK_F).toBe(EEL_PERIOD_F)
    for (let f = 0; f < 2 * EEL_PERIOD_F; f++) {
      const t = f % EEL_PERIOD_F
      const want = t < 150 ? 'calm' : t < 195 ? 'announcement' : 'shock'
      expect(eelPhase(f), `frame ${f}`).toBe(want)
    }
    for (let f = 0; f < EEL_PERIOD_F; f++) expect(eelPhase(f + EEL_PERIOD_F)).toBe(eelPhase(f))
  })

  it('counts 150 calm, 45 announcement and 45 shock frames in each cycle', () => {
    const count = { calm: 0, announcement: 0, shock: 0 }
    for (let f = 0; f < EEL_PERIOD_F; f++) count[eelPhase(f)] += 1
    expect(count).toEqual({ calm: 150, announcement: 45, shock: 45 })
  })
})

describe('the Spark-Eel stretch', () => {
  it('is the water from two tiles before it to two tiles behind it, at the full depth of the stream', () => {
    const cells = eelStretchCells(ROOM, EEL_COL, 1)
    // Five columns (10..14) at the stream's two rows (1 and 2).
    expect(cells).toHaveLength(10)
    for (let c = WATER_LEFT; c <= WATER_LEFT + 4; c++) {
      for (const r of [1, 2]) {
        expect(cells).toContainEqual({ x: c * 16, y: r * 16, w: 16, h: 16 })
      }
    }
    expect(EEL_ZONE.stretch).toEqual(cells)
  })

  it('never goes beyond the water: a column with no water there contributes nothing', () => {
    // The stream ends at col 11 (the eel at col 12 is its last water): the stretch stops at the water.
    const map = parseLevel([
      '................',
      '##########}Z#####',
      '##########}}#####',
      '################',
    ])
    const cells = eelStretchCells(map, 11, 1)
    expect(cells).toEqual([
      { x: 10 * 16, y: 16, w: 16, h: 16 },
      { x: 10 * 16, y: 32, w: 16, h: 16 },
      { x: 11 * 16, y: 16, w: 16, h: 16 },
      { x: 11 * 16, y: 32, w: 16, h: 16 },
    ])
  })

  it('stops at the first column without connected water: nothing behind a wall is electric', () => {
    // A one-tile wall on each side of the eel, with water behind both walls.
    const map = parseLevel([
      '................',
      '...}}}#Z#}}}....',
      '################',
    ])
    const cells = eelStretchCells(map, 7, 1)
    expect(cells).toEqual([{ x: 7 * 16, y: 16, w: 16, h: 16 }])
    // An Echo in the water behind either wall is outside the stretch.
    const zone = findForceZones(map).find((z) => z.kind === 'spark-eel') as ForceZone
    for (const col of [3, 4, 5, 9, 10, 11]) {
      expect(eelStrikes(zone, { x: col * 16, y: 12, w: ECHO_W, h: ECHO_H }, true), `col ${col}`).toBe(false)
    }
    expect(eelStrikes(zone, { x: 7 * 16, y: 12, w: ECHO_W, h: ECHO_H }, true)).toBe(true)
  })

  it('follows each column over its own full depth in a stepped bed, also above the eel row', () => {
    // The eel sits at the bottom of a deep pocket (col 5, rows 1..3); the stream above is one row
    // deep (row 1) across cols 2..8.
    const map = parseLevel([
      '.S..........F.',
      '..}}}}}}}}}}..',
      '..###}###.....',
      '..###Z###.....',
      '##############',
    ])
    const cells = eelStretchCells(map, 5, 3)
    // Five columns (3..7): the eel's own column over rows 1..3, the others over row 1 only.
    expect(cells).toHaveLength(3 + 4)
    for (const r of [1, 2, 3]) expect(cells).toContainEqual({ x: 5 * 16, y: r * 16, w: 16, h: 16 })
    for (const c of [3, 4, 6, 7]) expect(cells).toContainEqual({ x: c * 16, y: 16, w: 16, h: 16 })
    expect(cells.some((c) => c.y !== 16 && c.x !== 5 * 16)).toBe(false)
    // The shallow water above the eel's row is electric: a shock hits Pip in it at col 3.
    const sim = createSim(map, NO_ASSISTS)
    sim.frames = EEL_CALM_F + EEL_ANNOUNCE_F - 1
    sim.player.x = 3 * 16
    sim.player.y = 16
    sim.player.vx = 0
    sim.player.vy = 0
    sim.player.grounded = false
    stepSim(sim, STILL)
    expect(eelPhase(sim.frames)).toBe('shock')
    expect(sim.forceHit).toBe(true)
  })

  it('takes every run of the next column that connects: a ledge under water does not leave the water beside the eel safe', () => {
    // The eel's column (col 6) is three rows deep (rows 1..3); the next column (col 7) has a ledge
    // at row 2, splitting its water into a run above the ledge and one below it, level with the eel.
    const map = parseLevel([
      '.S..........F...',
      '...}}}}}}.......',
      '...}}}}#}}......',
      '...}}}Z}}.......',
      '################',
    ])
    const cells = eelStretchCells(map, 6, 3)
    expect(cells).toContainEqual({ x: 7 * 16, y: 16, w: 16, h: 16 }) // above the ledge
    expect(cells).toContainEqual({ x: 7 * 16, y: 48, w: 16, h: 16 }) // below the ledge, level with the eel
    // Pip in the water below the ledge is hit by the shock.
    const sim = createSim(map, NO_ASSISTS)
    sim.frames = EEL_CALM_F + EEL_ANNOUNCE_F - 1
    sim.player.x = 7 * 16
    sim.player.y = 48
    sim.player.vx = 0
    sim.player.vy = 0
    sim.player.grounded = false
    stepSim(sim, STILL)
    expect(eelPhase(sim.frames)).toBe('shock')
    expect(sim.forceHit).toBe(true)
  })

  it('an eel tile is flowing water in the direction of its neighbour in the row', () => {
    const right = findForceZones(ROOM).filter((z) => z.kind === 'flowing-water' && z.w === 16)
    expect(right.some((z) => z.x === EEL_COL * 16 && z.y === 16 && z.dir === 1)).toBe(true)
    const leftMap = parseLevel(['................', '##{{{{{{{{{{Z{{{', '################'])
    const left = findForceZones(leftMap).filter((z) => z.kind === 'spark-eel')
    expect(left).toHaveLength(1)
    expect(left[0].dir).toBe(-1)
    const leftFlow = findForceZones(leftMap).filter((z) => z.kind === 'flowing-water' && z.w === 16)
    expect(leftFlow.some((z) => z.dir === -1)).toBe(true)
  })
})

/** Step a sim `frames` times with no input. */
function run(sim: SimState, frames: number): void {
  for (let i = 0; i < frames; i++) stepSim(sim, STILL)
}

/** Put Pip at a spot and step the one shock frame (frame 195 is the first shock frame). */
function stepShockAt(sim: SimState, x: number, y: number, map: TileMap = ROOM): { hit: boolean; died: boolean } {
  // Wind the sim to the frame before the shock, then place him where the test wants him.
  sim.frames = EEL_CALM_F + EEL_ANNOUNCE_F - 1
  sim.player.x = x
  sim.player.y = y
  sim.player.vx = 0
  sim.player.vy = 0
  sim.player.grounded = false
  stepSim(sim, STILL)
  expect(eelPhase(sim.frames)).toBe('shock')
  void map
  return { hit: sim.forceHit, died: sim.deaths > 0 }
}

describe('Pip and the Spark-Eel shock', () => {
  it('in the water: costs him one hit', () => {
    const sim = createSim(ROOM, NO_ASSISTS)
    // Submerged in the bottom row of the stretch.
    const out = stepShockAt(sim, 11 * 16, 20)
    expect(out.hit).toBe(true)
    expect(out.died).toBe(true)
  })

  it('on the water (floating at the surface): costs him one hit', () => {
    const sim = createSim(ROOM, NO_ASSISTS)
    // His box in the surface row of the stretch, as a floating Pip sits.
    const out = stepShockAt(sim, 11 * 16, 16)
    expect(out.hit).toBe(true)
  })

  it('beside the water (on the bank): safe', () => {
    const sim = createSim(ROOM, NO_ASSISTS)
    // Standing on the bank at col 9, right beside the stretch's first column.
    const out = stepShockAt(sim, 9 * 16, 0)
    expect(out.hit).toBe(false)
    expect(out.died).toBe(false)
  })

  it('above the water (in the air over it): safe', () => {
    const sim = createSim(ROOM, NO_ASSISTS)
    // A jump over the stretch: his box wholly above the surface when the shock fires.
    const out = stepShockAt(sim, 11 * 16, -16)
    expect(out.hit).toBe(false)
    expect(out.died).toBe(false)
  })

  it('on a bridge above the water: safe', () => {
    const sim = createSim(BRIDGE_ROOM, NO_ASSISTS)
    // Standing on the bridge tile (row 0, top y = 0) over the stretch.
    const out = stepShockAt(sim, 11 * 16, -16, BRIDGE_ROOM)
    expect(out.hit).toBe(false)
    expect(out.died).toBe(false)
  })

  it('outside the shock frames: in the water is safe', () => {
    const sim = createSim(ROOM, NO_ASSISTS)
    sim.frames = 0 // calm
    sim.player.x = 11 * 16
    sim.player.y = 20
    sim.player.vx = 0
    sim.player.vy = 0
    sim.player.grounded = false
    stepSim(sim, STILL)
    expect(eelPhase(sim.frames)).toBe('calm')
    expect(sim.forceHit).toBe(false)
    expect(sim.deaths).toBe(0)
  })

  it('during the announcement: in the water is safe, not a hit early', () => {
    const sim = createSim(ROOM, NO_ASSISTS)
    sim.frames = EEL_CALM_F - 1 // the next frame is the first announcement frame
    sim.player.x = 11 * 16
    sim.player.y = 20
    sim.player.vx = 0
    sim.player.vy = 0
    sim.player.grounded = false
    stepSim(sim, STILL)
    expect(eelPhase(sim.frames)).toBe('announcement')
    expect(sim.forceHit).toBe(false)
    expect(sim.deaths).toBe(0)
  })

  it('only touching the water surface (standing on a pier at the surface): safe in a shock', () => {
    // A pier tile in the surface row beside the eel's stretch water, with Pip at its edge: his feet
    // are at the water's top, so he only touches the surface and is not in the water.
    const COLS = 30
    const row0 = Array.from({ length: COLS }, () => '.')
    row0[1] = 'S'
    row0[COLS - 2] = 'F'
    const row1: string[] = Array.from({ length: COLS }, (_, c) => (c >= 2 && c <= 26 ? '}' : '#'))
    row1[11] = '#' // the pier tile, in the surface row
    row1[12] = 'Z'
    const row2 = Array.from({ length: COLS }, (_, c) => (c >= 2 && c <= 26 ? '}' : '#'))
    const pier = parseLevel([row0.join(''), row1.join(''), row2.join(''), '#'.repeat(COLS)])
    const sim = createSim(pier, NO_ASSISTS)
    sim.frames = EEL_CALM_F + EEL_ANNOUNCE_F - 1
    sim.player.x = 11 * 16 - 6
    sim.player.y = 16 - sim.player.h
    sim.player.vx = 0
    sim.player.vy = 0
    sim.player.grounded = false
    stepSim(sim, STILL)
    expect(eelPhase(sim.frames)).toBe('shock')
    expect(sim.player.grounded).toBe(true)
    expect(sim.player.y + sim.player.h).toBe(16)
    expect(sim.forceHit).toBe(false)
    expect(sim.deaths).toBe(0)
  })
})

describe('an Echo sent into the Spark-Eel stretch at every frame of the cycle', () => {
  /** Send an Echo in at the stretch's upstream edge on the frame after `sim.frames === startAt`. */
  function sendIn(startAt: number): { survived: boolean; inStretch: number } {
    const sim = createSim(ROOM, NO_ASSISTS)
    run(sim, startAt)
    // On the surface, its right edge one pixel inside the stretch's first column.
    sim.field.echoes.push({
      x: STRETCH_LEFT - ECHO_W + 1,
      y: 16 - ECHO_H,
      prevX: STRETCH_LEFT - ECHO_W + 1,
      prevY: 16 - ECHO_H,
      w: ECHO_W,
      h: ECHO_H,
      life: 1000,
    })
    let inStretch = 0
    for (let f = 0; f < 400; f++) {
      const echo = sim.field.echoes[0]
      if (echo === undefined) return { survived: false, inStretch }
      const box = { x: echo.x, y: echo.y, w: echo.w, h: echo.h }
      const wasInStretch = eelStrikes(EEL_ZONE, box, true)
      stepSim(sim, STILL)
      const shock = eelPhase(sim.frames) === 'shock'
      const live = sim.field.echoes.length > 0
      // The rule: the shock destroys an Echo in the stretch water or lying on it.
      expect(live, `frame ${sim.frames}, start ${startAt}`).toBe(!(shock && wasInStretch))
      if (wasInStretch) inStretch += 1
      if (!live) return { survived: false, inStretch }
      // Its left edge is past the stretch's last column: it has passed the whole stretch.
      if (sim.field.echoes[0].x >= STRETCH_RIGHT) return { survived: true, inStretch }
    }
    throw new Error(`the Echo never left the stretch (start ${startAt})`)
  }

  it('survives or dies exactly by the rule on every one of the 240 frames, and 85 of them let it through', () => {
    const through: number[] = []
    const inStretch: number[] = []
    for (let start = 0; start < EEL_PERIOD_F; start++) {
      const result = sendIn(start)
      if (result.survived) {
        through.push(start)
        inStretch.push(result.inStretch)
      }
    }
    // Every pass takes the same 111 frames in the stretch.
    expect(new Set(inStretch).size).toBe(1)
    expect(inStretch[0]).toBe(111)
    // The calm and the announcement together are 195 frames: 195 - 111 = 84, plus the send that
    // wraps into the next calm (frame 239), so 85 of the 240 frames let an Echo through.
    expect(through.length).toBe(85)
    // The frames that let it through are the 84 at the start of the cycle and the one that wraps.
    expect(through).toEqual([...Array.from({ length: 84 }, (_, i) => i), 239])
  })

  it('an Echo lying on the surface is destroyed by a shock, a momentum Echo too', () => {
    const sim = createSim(ROOM, NO_ASSISTS, { momentumEcho: true })
    sim.frames = EEL_CALM_F + EEL_ANNOUNCE_F - 1
    sim.field.echoes.push({
      x: 11 * 16,
      y: 16 - ECHO_H,
      prevX: 11 * 16,
      prevY: 16 - ECHO_H,
      w: ECHO_W,
      h: ECHO_H,
      life: 240,
      vx: 0,
    })
    stepSim(sim, STILL)
    expect(eelPhase(sim.frames)).toBe('shock')
    expect(sim.field.echoes).toHaveLength(0)
  })

  it('an Echo in the calm passes the stretch untouched', () => {
    const sim = createSim(ROOM, NO_ASSISTS)
    sim.field.echoes.push({
      x: STRETCH_LEFT - ECHO_W + 1,
      y: 16 - ECHO_H,
      prevX: STRETCH_LEFT - ECHO_W + 1,
      prevY: 16 - ECHO_H,
      w: ECHO_W,
      h: ECHO_H,
      life: 1000,
    })
    for (let f = 0; f < 50; f++) stepSim(sim, STILL)
    expect(sim.field.echoes).toHaveLength(1)
    expect(sim.field.echoes[0].x).toBeGreaterThan(STRETCH_LEFT)
  })
})
