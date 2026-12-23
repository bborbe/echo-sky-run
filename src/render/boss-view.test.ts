import { beforeEach, describe, expect, it } from 'vitest'
import { createSim, stepSim, type SimInput } from '../game/sim.ts'
import { LEVEL_ROWS as FERRIER_ROWS } from '../levels/level2-B.level.ts'
import { LEVEL_ROWS as BARON_ROWS } from '../levels/levelBaron.level.ts'
import { simRulesFor } from '../levels/sim-rules.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { bossViewOf } from './boss-view.ts'
import { worldStateOf } from './preview.ts'
import { WorldPainter } from './world.ts'

const STILL: SimInput = {
  left: false,
  right: false,
  jump: false,
  jumpPressed: false,
  sprint: false,
  echoPressed: false,
}

function makeContext(): CanvasRenderingContext2D {
  const target: Record<string, unknown> = { fillStyle: '', globalAlpha: 1 }
  return new Proxy(target, {
    get(object, property) {
      if (property in object) return object[property as string]
      if (property === 'drawImage') return (): void => {}
      return (): void => {}
    },
    set(object, property, value) {
      object[property as string] = value
      return true
    },
  }) as unknown as CanvasRenderingContext2D
}

class StubCanvas {
  width = 0
  height = 0
  readonly context = makeContext()
  getContext(): CanvasRenderingContext2D {
    return this.context
  }
}

beforeEach(() => {
  ;(globalThis as unknown as { document: unknown }).document = {
    createElement: (): StubCanvas => new StubCanvas(),
  }
})

/** The exact fields main.ts hands the renderer for a live boss, built from the real sim's status. */
function bossFrame(rows: readonly string[], levelId: string): { painter: WorldPainter; drawn: string[] } {
  const sim = createSim(parseLevel(rows), undefined, simRulesFor(levelId))
  for (let f = 0; f < 4; f += 1) stepSim(sim, STILL)
  const status = sim.boss === null ? null : sim.boss.status()
  const state = {
    ...worldStateOf(sim, sim.player.x, sim.player.y),
    boss: bossViewOf(status),
    bossSprites: status?.sprites ?? [],
  }
  const painter = new WorldPainter()
  const drawn: string[] = []
  const frame = (painter as unknown as { frame: (name: string, i: number, f: -1 | 1) => HTMLCanvasElement }).frame.bind(painter)
  ;(painter as unknown as { frame: (name: string, i: number, f: -1 | 1) => HTMLCanvasElement }).frame = (name, i, f) => {
    drawn.push(name)
    return frame(name, i, f)
  }
  painter.draw(makeContext(), 320, 0, 0, state)
  return { painter, drawn }
}

describe('the single-box boss view is only for a boss without its own sprites', () => {
  it('draws the Ferrier’s hull and no baron sprite in 2-B', () => {
    const { painter, drawn } = bossFrame(FERRIER_ROWS, '2-B')
    expect(drawn).toContain('ferrier-hull')
    expect(drawn.filter((name) => name.startsWith('baron-'))).toEqual([])
    expect(painter.bossAnimation()).toBeNull()
  })

  it('draws the Clockwork Baron box for a boss status without sprites of its own', () => {
    const view = bossViewOf({
      phase: 0, hp: 3, telegraph: null, frames: 0, hitsLanded: 0, damageTaken: 0, intro: false, invulnFrames: 0, window: null,
    })
    expect(view).toBeDefined()
    expect(view?.y).toBe(160)
  })

  it('draws 1-B through the FISTS boss sprites, with no single-box view', () => {
    const { painter, drawn } = bossFrame(BARON_ROWS, '1-B')
    expect(painter.bossAnimation()).toBeNull()
    expect(drawn.filter((name) => name.startsWith('baron-'))).toEqual([])
  })

  it('has no view for a level with no boss', () => {
    expect(bossViewOf(null)).toBeUndefined()
  })
})
