import { describe, expect, it } from 'vitest'
import { createSim, stepSim, type SimInput, type SimState } from '../../game/sim.ts'
import { TILE } from '../../physics/constants.ts'
import { isSolid, parseLevel, tileAt } from '../../physics/tilemap.ts'
import { isDecorIndex, meadowGrid } from '../../render/art/meadow.ts'
import { CAMERA_REST_LINE_Y, VIEW_H } from '../../render/camera.ts'
import { decodeInputs } from '../replay-format.ts'
import { CATCH_ROW, HOME_ROW, LAUNCH_ROW, LEVEL_META, LEVEL_ROWS, PIT } from './test-1-1.level.ts'

/**
 * One full run, there and back, as per-frame input: the plank, the pit and the leap through the sails
 * each on an Echo, then home over the roofs. Enemies and props are the shipped room's own.
 */
const RUN =
  '1x0,42x1,1x7,39x3,1x1,1x0,1x7,59x3,1x1,3x0,40xw,10x0,3x1,1x0,2x1,1x0,2x1,1x0,1x1,21x0,1x7,24x2,' +
  '1xi,4x2,25x3,14x1,1x0,6x1,1x7,35x3,1x1,1x0,1x7,63x3,1x1,1x0,4x1,1x0,15x1,1x7,24x3,1xj,29x3,30x1,' +
  '1x0,35x1,1x0,38x1,1x0,84x1,1x7,35x3,1x1,1x0,39xw,8x0,1x1,1x0,3x1,1x0,2x1,1x0,1x1,1x0,1x1,1x0,1xC,' +
  '35x2,1xw,1x0,17xw,6x0,2x1,1x0,4x1,1x0,2x1,1x0,1x1,1x0,1x1,1x0,1xC,35x2,1xw,1x0,24xw,7x0,5x1,1x0,' +
  '4x1,1x0,2x1,1x0,3x1,1x0,1x1,33x0,32xw,1xC,24xy,1xO,29xy,30xw,1x0,59xw,1xC,26xy,15xw,1xC,26xy,' +
  '33xw,1xC,26xy,42xw,1xC,26xy,63xw,1xC,26xy,39xw'

/** The same run with the first leap at the sails left without its Echo: down to the grass, round, again. */
const MISS =
  '1x0,42x1,1x7,39x3,1x1,1x0,1x7,59x3,1x1,3x0,40xw,10x0,3x1,1x0,2x1,1x0,2x1,1x0,1x1,21x0,1x7,24x2,' +
  '1xi,4x2,25x3,14x1,1x0,6x1,1x7,35x3,1x1,1x0,1x7,63x3,1x1,1x0,4x1,1x0,15x1,1x7,24x3,1xj,29x3,30x1,' +
  '1x0,35x1,1x0,38x1,1x0,84x1,1x7,35x3,1x1,1x0,39xw,8x0,1x1,1x0,3x1,1x0,2x1,1x0,1x1,1x0,1x1,1x0,1xC,' +
  '35x2,1xw,1x0,17xw,6x0,2x1,1x0,4x1,1x0,2x1,1x0,1x1,1x0,1x1,1x0,1xC,35x2,1xw,1x0,24xw,7x0,5x1,1x0,' +
  '4x1,1x0,2x1,1x0,3x1,1x0,1x1,33x0,32xw,1xC,36xy,22x3,74x2,1xw,1x0,103x1,1x7,35x3,1x1,1x0,39xw,8x0,' +
  '1x1,1x0,3x1,1x0,2x1,1x0,1x1,1x0,1x1,1x0,1xC,35x2,1xw,1x0,17xw,6x0,2x1,1x0,4x1,1x0,2x1,1x0,1x1,' +
  '1x0,1x1,1x0,1xC,35x2,1xw,1x0,24xw,7x0,5x1,1x0,4x1,1x0,2x1,1x0,3x1,1x0,1x1,33x0,32xw,1xC,24xy,1xO,' +
  '29xy,30xw,1x0,59xw,1xC,26xy,15xw,1xC,26xy,33xw,1xC,26xy,42xw,1xC,26xy,63xw,1xC,26xy,39xw'

const MAP = parseLevel(LEVEL_ROWS)

/** Step a run to its end, calling `each` after every frame. */
function play(inputs: readonly SimInput[], each: (sim: SimState) => void = () => {}): SimState {
  const sim = createSim(MAP)
  for (const input of inputs) {
    stepSim(sim, input)
    each(sim)
  }
  return sim
}

/** The row whose top Pip stands on, or null in the air. */
const standingRow = (sim: SimState): number | null =>
  sim.player.grounded ? (sim.player.y + sim.player.h) / TILE : null

describe('First Flight', () => {
  it('is cleared from the start without a death, a sprint or Nimbus', () => {
    const inputs = decodeInputs(RUN)
    expect(inputs.some((input) => input.sprint)).toBe(false)
    let rode = false
    const sim = play(inputs, (s) => (rode ||= s.nimbus.mounted))
    expect(sim.goalReached).toBe(true)
    expect(sim.deaths).toBe(0)
    expect(rode).toBe(false)
  })

  it('forgives a missed leap: onto the valley grass, back up, and home without a death', () => {
    let launched = false
    let caught = false
    let home = false
    const sim = play(decodeInputs(MISS), (s) => {
      const row = standingRow(s)
      const col = s.player.x / TILE
      if (row === LAUNCH_ROW && col > 66) launched = true
      if (launched && row === 21 && col > 55 && col < 67) caught = true
      if (row === HOME_ROW && col < 56) {
        expect(caught).toBe(true)
        home = true
      }
    })
    expect(home).toBe(true)
    expect(sim.goalReached).toBe(true)
    expect(sim.deaths).toBe(0)
  })

  it('needs the Echo: the same run without it never reaches the goal', () => {
    expect(play(decodeInputs(RUN).map((input) => ({ ...input, echoPressed: false }))).goalReached).toBe(false)
  })

  it('keeps the pit beyond a jump without an Echo, from a run-up, walked or sprinted', () => {
    const farBank = (PIT.toCol + 1) * TILE
    const cross = (sprint: boolean, leapX: number, echoAfter: number | null): boolean => {
      const sim = createSim(MAP)
      sim.enemies.enemies.length = 0
      const p = sim.player
      // From the gallery's dip, over its lip, down to the shelf and off the edge at `leapX`.
      p.x = 27.5 * TILE
      p.y = 16 * TILE - p.h
      let hopped = false
      let air = -1
      for (let f = 0; f < 400 && sim.deaths === 0; f++) {
        const hop = !hopped && p.grounded && p.x + 12 > 31.9 * TILE
        const leap = air < 0 && p.grounded && p.x >= leapX
        if (hop) hopped = true
        if (leap) air = 0
        else if (air >= 0) air++
        stepSim(sim, { left: false, right: true, sprint, jump: true, jumpPressed: hop || leap, echoPressed: air === echoAfter })
        if (p.grounded && !p.onPlatform && p.x + 12 > farBank) return true
      }
      return false
    }
    const edges = Array.from({ length: 22 }, (_, i) => PIT.fromCol * TILE - 22 + i)
    for (const sprint of [false, true]) for (const x of edges) expect(cross(sprint, x, null), `leap at ${x}, sprint ${sprint}`).toBe(false)
    // With one, early or late off the top of the jump, it is crossed from anywhere near the edge.
    for (const after of [26, 32, 38, 44]) expect(cross(false, PIT.fromCol * TILE - 12, after), `Echo after ${after}`).toBe(true)
  })

  it('shows the grass that catches a miss to a player standing on the launch ledge', () => {
    const viewBottom = LAUNCH_ROW * TILE - CAMERA_REST_LINE_Y + VIEW_H
    expect(viewBottom - CATCH_ROW * TILE).toBeGreaterThanOrEqual(TILE)
    expect(LEVEL_ROWS[CATCH_ROW].slice(64, 67)).toBe('###')
    expect(LEVEL_ROWS[CATCH_ROW - 1].slice(64, 67)).toBe('...')
  })

  it('is drawn with the meadow kit, its decoration never inside a solid and always standing on one', () => {
    const kit = LEVEL_META.artKit
    expect(kit.name).toBe('windmill-meadows')
    const grid = meadowGrid(MAP, kit)
    for (let y = 0; y < grid.h; y++) {
      for (let x = 0; x < grid.w; x++) {
        if (!isSolid(tileAt(MAP, Math.floor(x / TILE), Math.floor(y / TILE)))) continue
        if (isDecorIndex(grid.data[y * grid.w + x])) throw new Error(`decoration inside a solid at ${x},${y}`)
      }
    }
    for (const d of kit.decor ?? []) {
      if (d.kind === 'arch') {
        for (let col = d.col; col < d.col + d.tiles; col++) expect(isSolid(tileAt(MAP, col, d.row)), `arch under ${col}`).toBe(true)
        continue
      }
      expect(isSolid(tileAt(MAP, Math.floor(d.col), d.floorRow)), `${d.kind} at ${d.col} has no floor`).toBe(true)
      expect(isSolid(tileAt(MAP, Math.floor(d.col), d.floorRow - 1)), `${d.kind} at ${d.col} is buried`).toBe(false)
    }
  })
})
