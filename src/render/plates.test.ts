// A switch placed by its cell (`SimRules.plates`): one switch, drawn once, and nothing at all without the rule.
import { beforeEach, describe, expect, it } from 'vitest'
import { NO_ASSISTS } from '../game/assists.ts'
import { createSim, stepSim, type SimRules, type SimState } from '../game/sim.ts'
import { TILE } from '../physics/constants.ts'
import { NO_INPUT } from '../physics/player.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { Juice } from './juice.ts'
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

  it('is drawn once, as an `s` is', () => {
    const s = sim({ plates: [{ col: 9, row: 4 }, { col: 6, row: 4 }] })
    expect(drawnAt(s, 6)).toBe(drawnAt(sim(), 6))
    expect(drawnAt(s, 6)).toBe(1)
    expect(drawnAt(s, 9)).toBe(1)
  })
})
