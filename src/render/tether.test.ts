// W5's drawn half. `tetherVisible()` is the `canWarp` predicate and stays true with the draw
// deleted, so this test reads the line itself: the two points the painter hands the context, and
// its absence when no Echo is alive. A canvas needs a browser, so the evidence is a recording
// double — the same shape `piston.test.ts` and `run-ghost.test.ts` already use.

import { beforeEach, describe, expect, it } from 'vitest'
import { createSim, type SimState } from '../game/sim.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { Juice } from './juice.ts'
import { WorldPainter, type WorldState } from './world.ts'

/** Open sky over a floor, spawn at the left, goal far right. */
const MAP = parseLevel([
  '........................................',
  '........................................',
  '........................................',
  '........................................',
  'S.....................................F.',
  '########################################',
])

interface Line {
  readonly from: { readonly x: number; readonly y: number }
  readonly to: { readonly x: number; readonly y: number }
}

/**
 * A recording 2d context. Only `moveTo`, `lineTo` and `stroke` are observed — the tether is the
 * only path `WorldPainter.draw` strokes — and everything else resolves to a no-op, so an unrelated
 * effect cannot fail this test.
 */
function makeContext(): { ctx: CanvasRenderingContext2D; lines: Line[] } {
  const lines: Line[] = []
  let from: { x: number; y: number } | null = null
  const target: Record<string, unknown> = {
    fillStyle: '',
    strokeStyle: '',
    font: '',
    globalAlpha: 1,
  }
  const proxy = new Proxy(target, {
    get(object, property) {
      if (property in object) return object[property as string]
      if (property === 'moveTo') {
        return (x: number, y: number): void => {
          from = { x, y }
        }
      }
      if (property === 'lineTo') {
        return (x: number, y: number): void => {
          if (from !== null) lines.push({ from, to: { x, y } })
        }
      }
      return (): void => {}
    },
    set(object, property, value) {
      object[property as string] = value
      return true
    },
  })
  return { ctx: proxy as unknown as CanvasRenderingContext2D, lines }
}

/** A canvas stub: the atlas bakes through `document.createElement('canvas')`. */
class StubCanvas {
  width = 0
  height = 0
  readonly context = makeContext().ctx
  getContext(): CanvasRenderingContext2D {
    return this.context
  }
}

beforeEach(() => {
  ;(globalThis as unknown as { document: unknown }).document = {
    createElement: (): StubCanvas => new StubCanvas(),
  }
})

function stateFor(sim: SimState, tether: { x: number; y: number } | null): WorldState {
  return {
    map: sim.map,
    player: sim.player,
    prevX: sim.player.x,
    prevY: sim.player.y,
    echoes: sim.field.echoes,
    tether,
    enemies: sim.enemies.enemies,
    mushrooms: sim.powers.mushrooms,
    switches: sim.switches,
    nimbus: sim.nimbus,
    props: sim.props,
    frames: 0,
    usedBlocks: sim.usedBlocks,
    tick: 0,
    alpha: 1,
    power: sim.power,
    invuln: 0,
    checkpointClaimed: false,
    respawnX: 0,
    pose: 'idle',
    poseFrame: 0,
    facing: 1,
    juice: new Juice(),
  }
}

describe('the world 3 tether', () => {
  it("tether-draws: the line runs from Pip's chest to the newest Echo's top centre", () => {
    const sim = createSim(MAP)
    const painter = new WorldPainter()
    const { ctx, lines } = makeContext()
    const at = { x: 300, y: 40 }

    painter.draw(ctx, 320, 0, 0, stateFor(sim, at))

    expect(lines).toHaveLength(1)
    // The far end is the point the warp would take him to — an Echo's top centre, never Pip.
    expect(lines[0].to).toEqual(at)
    // The near end is Pip's chest: his position, lifted eight pixels.
    expect(lines[0].from).toEqual({
      x: Math.round(sim.player.x),
      y: Math.round(sim.player.y - 8),
    })
  })

  it('tether-draws: no line is stroked when no Echo is alive', () => {
    const sim = createSim(MAP)
    const painter = new WorldPainter()
    const { ctx, lines } = makeContext()

    painter.draw(ctx, 320, 0, 0, stateFor(sim, null))

    expect(lines).toHaveLength(0)
  })
})
