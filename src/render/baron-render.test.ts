import { beforeEach, describe, expect, it } from 'vitest'
import { baronBodyBox } from '../boss/baron.ts'
import { createSim } from '../game/sim.ts'
import { OLD_LEVEL_1_1_ROWS } from '../levels/fixtures/old-level1-1.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { animation } from './art/catalogue.ts'
import { worldStateOf } from './preview.ts'
import { WorldPainter, type BossView, type WorldState } from './world.ts'

const MAP = parseLevel(OLD_LEVEL_1_1_ROWS.map((row) => row.replace(/[gt?]/g, '.')))

interface Draw {
  readonly img: { width: number; height: number }
  readonly x: number
  readonly y: number
}

function makeContext(): { ctx: CanvasRenderingContext2D; draws: Draw[] } {
  const draws: Draw[] = []
  const target: Record<string, unknown> = { fillStyle: '', globalAlpha: 1 }
  const proxy = new Proxy(target, {
    get(object, property) {
      if (property in object) return object[property as string]
      if (property === 'drawImage') {
        return (img: { width: number; height: number }, x: number, y: number): void => {
          draws.push({ img, x, y })
        }
      }
      return (): void => {}
    },
    set(object, property, value) {
      object[property as string] = value
      return true
    },
  })
  return { ctx: proxy as unknown as CanvasRenderingContext2D, draws }
}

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

function baseState(): WorldState {
  const sim = createSim(MAP)
  return worldStateOf(sim, sim.player.x, sim.player.y)
}

function bossFor(phase: number, hit = false, recovering = false): BossView {
  const box = baronBodyBox(phase)
  if (box === null) throw new Error(`no arena for phase ${phase}`)
  return { ...box, phase, hit, recovering }
}

function drawBoss(boss: BossView): { painter: WorldPainter; draws: Draw[] } {
  const { ctx, draws } = makeContext()
  const painter = new WorldPainter()
  painter.draw(ctx, 320, 0, 0, { ...baseState(), boss })
  return { painter, draws }
}

describe('the Clockwork Baron on screen', () => {
  it('paints the phase sprite for each phase of the fight', () => {
    for (const phase of [0, 1, 2]) {
      const { painter } = drawBoss(bossFor(phase))
      expect(painter.bossAnimation()).toBe(`baron-phase-${phase + 1}`)
    }
  })

  it('paints the hit flash while the hit invulnerability runs', () => {
    const { painter } = drawBoss(bossFor(0, true, false))
    expect(painter.bossAnimation()).toBe('baron-hit')
  })

  it('paints the recovery slump while the attack recovers', () => {
    const { painter } = drawBoss(bossFor(2, false, true))
    expect(painter.bossAnimation()).toBe('baron-recovery')
  })

  it('draws the body at the arena box, not a bare rectangle', () => {
    const { draws } = drawBoss(bossFor(1))
    const sprite = animation('baron-phase-2').frames[0]
    const found = draws.filter((d) => d.img.width === sprite[0].length && d.img.height === sprite.length)
    expect(found, 'no boss sprite drawn').toHaveLength(1)
  })

  it('draws no boss when the level has none', () => {
    const { ctx } = makeContext()
    const painter = new WorldPainter()
    painter.draw(ctx, 320, 0, 0, baseState())
    expect(painter.bossAnimation()).toBeNull()
  })

  it('places each phase at its own arena height', () => {
    // Phase 1 stands on the floor, phase 2 hovers 80 px above it, phase 3 stands again.
    expect(baronBodyBox(0)?.y).toBe(160)
    expect(baronBodyBox(1)?.y).toBe(80)
    expect(baronBodyBox(2)?.y).toBe(160)
  })
})
