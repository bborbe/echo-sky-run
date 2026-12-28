// A switch placed by its cell (`SimRules.plates`): one switch, drawn once as a flat plate as wide as what it presses
// with, and nothing at all without the rule.
import { beforeEach, describe, expect, it } from 'vitest'
import { NO_ASSISTS } from '../game/assists.ts'
import { createSim, stepSim, type SimRules, type SimState } from '../game/sim.ts'
import type { Door } from '../game/switches.ts'
import { TILE } from '../physics/constants.ts'
import { NO_INPUT } from '../physics/player.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { INK, PRISM_PAINT } from './art/palette.ts'
import { Juice } from './juice.ts'
import { drawPlates, PLATE_CABLE_FLASH_F, PLATE_DOWN_PX, PLATE_UP_PX, PLATE_WIRE_DIM } from './plate-draw.ts'
import { WorldPainter } from './world.ts'

const ROWS = ['....................', '....................', '....................', '....................', '.S....s..M.....D..F.', '####################']
const MAP = parseLevel(ROWS)
const STILL = { ...NO_INPUT, echoPressed: false }
const sim = (rules: SimRules = {}): SimState => createSim(MAP, NO_ASSISTS, rules)
const cells = (s: SimState): number[] => s.switches.switches.map((sw) => sw.x / TILE)

/** A context that notes where sprites are drawn; everything else does nothing. */
function recorder(): { ctx: CanvasRenderingContext2D; at: [number, number][] } {
  const at: [number, number][] = []
  const target: Record<string, unknown> = {
    fillStyle: '', strokeStyle: '', font: '', globalAlpha: 1,
    drawImage: (_: unknown, ...n: number[]): void => { at.push(n.length > 4 ? [n[4], n[5]] : [n[0], n[1]]) },
  }
  return { ctx: new Proxy(target, { get: (o, k) => (k in o ? o[k as string] : (): void => {}) }) as unknown as CanvasRenderingContext2D, at }
}

beforeEach(() => {
  ;(globalThis as unknown as { document: unknown }).document = {
    createElement: () => ({ width: 0, height: 0, getContext: () => recorder().ctx }),
  }
})

let painter: WorldPainter | null = null
/** How often something is drawn at the top-left corner of a cell of the plates' row. */
function drawnAt(s: SimState, col: number): number {
  const { ctx, at } = recorder()
  painter ??= new WorldPainter()
  painter.draw(ctx, 320, 0, 0, {
    map: s.map, player: s.player, prevX: s.player.x, prevY: s.player.y, echoes: [], enemies: [], mushrooms: [],
    switches: s.switches, nimbus: s.nimbus, props: s.props, frames: 0, usedBlocks: s.usedBlocks, tick: 0, alpha: 1,
    power: s.power, invuln: 0, checkpointClaimed: false, respawnX: 0, pose: 'idle', poseFrame: 0, facing: 1, juice: new Juice(),
  })
  return at.filter(([x, y]) => x === col * TILE && y === 4 * TILE).length
}

describe('a switch placed by its cell', () => {
  it('is not there without the rule, and changes nothing then', () => {
    expect(cells(sim())).toEqual([6])
    expect(cells(sim({ plates: [] }))).toEqual([6])
    expect(drawnAt(sim(), 9)).toBe(0)
  })

  it('stands beside the tiles\' own, and one in a cell that has an `s`, or named twice, is one switch', () => {
    expect(cells(sim({ plates: [{ col: 9, row: 4 }] }))).toEqual([6, 9])
    expect(cells(sim({ plates: [{ col: 6, row: 4 }, { col: 9, row: 4 }, { col: 9, row: 4 }] }))).toEqual([6, 9])
  })

  it('is pressed by the Mirror-Slime at home on it, and holds the gate next to it', () => {
    for (const [rules, open] of [[{ plates: [{ col: 9, row: 4 }] }, true], [{}, false]] as const) {
      const s = sim(rules)
      stepSim(s, STILL)
      expect(s.switches.doors[0].open).toBe(open)
    }
  })

  it('presses over all its tiles, and one that covers an `s` is not a second switch', () => {
    const s = sim({ plates: [{ col: 8, row: 4, tiles: 3 }] })
    expect(s.switches.switches[1]).toMatchObject({ x: 8 * TILE, w: 3 * TILE })
    expect(cells(sim({ plates: [{ col: 5, row: 4, tiles: 3 }] }))).toEqual([6])
  })

  it('leaves the picture of an `s` alone, also when it names the same cell', () => {
    expect(drawnAt(sim({ plates: [{ col: 6, row: 4 }] }), 6)).toBe(1)
    expect(drawnAt(sim(), 6)).toBe(1)
    // Its own is no sprite.
    expect(drawnAt(sim({ plates: [{ col: 9, row: 4 }] }), 9)).toBe(0)
  })

  /** Every filled box the plates of `s` draw. */
  function boxes(s: SimState, pressed: boolean, flashSince?: (door: Door) => number | null): { x: number; y: number; w: number; h: number; alpha: number; color: string }[] {
    const out: { x: number; y: number; w: number; h: number; alpha: number; color: string }[] = []
    const ctx = { fillStyle: '', globalAlpha: 1, fillRect(x: number, y: number, w: number, h: number): void { out.push({ x, y, w, h, alpha: this.globalAlpha, color: this.fillStyle }) } }
    drawPlates(ctx as unknown as CanvasRenderingContext2D, s.switches, () => pressed, INK, flashSince)
    return out
  }

  it('is drawn once, from end to end of what it presses with, lower under a weight', () => {
    const s = sim({ plates: [{ col: 8, row: 4, tiles: 3 }, { col: 8, row: 4, tiles: 3 }] })
    for (const [pressed, h] of [[false, PLATE_UP_PX], [true, PLATE_DOWN_PX]] as const) {
      const drawn = boxes(s, pressed).filter((b) => b.x >= 8 * TILE && b.x <= 8 * TILE + 1)
      expect(drawn).toHaveLength(3)
      expect(drawn[0]).toMatchObject({ x: 8 * TILE, w: 3 * TILE, y: 5 * TILE - h - 1 })
    }
    expect(boxes(sim(), true)).toEqual([])
  })

  it('has a wire to a gate right under it, dim until it is pressed', () => {
    const rows = ['.S....M......F.', '#########.#####', '....#####.#####', '....#####.#####', '....#####.#####', '....#####D#####', '###############']
    const s = createSim(parseLevel(rows), NO_ASSISTS, { plates: [{ col: 8, row: 0, tiles: 3 }] })
    const gate = s.switches.doors[0]
    const wire = (pressed: boolean) => boxes(s, pressed).filter((b) => b.x > gate.x && b.w < TILE)
    expect(wire(false).map((b) => [b.y, b.y + b.h, b.alpha])).toEqual([[TILE, gate.y, PLATE_WIRE_DIM], [TILE, gate.y, PLATE_WIRE_DIM]])
    expect(wire(true).every((b) => b.alpha === 1)).toBe(true)
  })

  it('runs a cable to a gate elsewhere at the plate\'s row: dim, lit when pressed, one bright flash when it shuts', () => {
    const s = sim({ plates: [{ col: 9, row: 4 }] })
    const sw = s.switches.switches[1]
    const gate = s.switches.doors[0]
    const x0 = sw.x + sw.w
    const w = gate.x - x0
    const y = sw.y + Math.floor(sw.h / 2)
    const cable = (pressed: boolean, flashSince?: (door: Door) => number | null) =>
      boxes(s, pressed, flashSince).filter((b) => (b.x === x0 && b.w === w) || (b.x === x0 - 1 && b.w === w + 2))
    const dim = cable(false)
    expect(dim.map((b) => [b.y, b.h, b.alpha, b.color])).toEqual([[y - 2, 4, PLATE_WIRE_DIM, INK.outline], [y - 1, 2, PLATE_WIRE_DIM, PRISM_PAINT.cyanDeep]])
    expect(cable(true).every((b) => b.alpha === 1)).toBe(true)
    expect(cable(true)[1].color).toBe(PRISM_PAINT.waterLit)
    // The frame it shuts: white, full height, bright, then dark again once the flash is over.
    const flash = cable(false, () => 0)
    expect(flash.every((b) => b.alpha === 1)).toBe(true)
    expect(flash.filter((b) => b.color === INK.white)).toHaveLength(2)
    expect(flash.filter((b) => b.color === INK.white && b.h === 4)).toHaveLength(1)
    expect(cable(false, () => PLATE_CABLE_FLASH_F).filter((b) => b.color === INK.white)).toHaveLength(2)
    expect(cable(false, () => PLATE_CABLE_FLASH_F + 1).map((b) => b.alpha)).toEqual([PLATE_WIRE_DIM, PLATE_WIRE_DIM])
    expect(cable(false, () => null).map((b) => b.alpha)).toEqual([PLATE_WIRE_DIM, PLATE_WIRE_DIM])
    // A plate whose gate stands under it draws no cable: the vertical wire is all there is.
    const rows = ['.S....M......F.', '#########.#####', '....#####.#####', '....#####.#####', '....#####.#####', '....#####D#####', '###############']
    const under = createSim(parseLevel(rows), NO_ASSISTS, { plates: [{ col: 8, row: 0, tiles: 3 }] })
    expect(boxes(under, false).filter((b) => b.w >= 8 && b.w < TILE)).toEqual([])
  })
})
