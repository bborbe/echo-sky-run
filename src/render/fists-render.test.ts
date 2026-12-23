import { beforeEach, describe, expect, it } from 'vitest'
import { createBossField } from '../boss/field.ts'
import { createFistsField } from '../boss/fists-field.ts'
import { createSim, stepSim, type SimInput } from '../game/sim.ts'
import { LEVEL_ROWS } from '../levels/test/test-fists.level.ts'
import { simRulesFor } from '../levels/sim-rules.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { DEFAULT_BINDINGS, keyName, rebind, type Bindings } from '../ui/bindings.ts'
import { GLYPH_H, GLYPH_W } from './art/font.ts'
import { worldStateOf } from './preview.ts'
import { WorldPainter, type WorldState } from './world.ts'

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

function fistsState(): WorldState {
  const sim = createSim(parseLevel(LEVEL_ROWS), undefined, simRulesFor('test-fists'))
  return worldStateOf(sim, sim.player.x, sim.player.y)
}

function draw(state: WorldState, viewW = 384): Draw[] {
  const { ctx, draws } = makeContext()
  new WorldPainter().draw(ctx, viewW, 0, 0, state)
  return draws
}

const NO_INPUT: SimInput = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false }

/** The goal tile of the test room stands at col 22: its flag is drawn at x 352. */
const GOAL_X = 22 * 16

describe('the goal pole', () => {
  it('is not drawn in the FISTS room, and is drawn in the same room without the hide', () => {
    const state = fistsState()
    expect(state.hideGoal).toBe(true)
    const hidden = draw(state)
    expect(hidden.filter((d) => d.x === GOAL_X)).toHaveLength(0)
    // Positive control: the very same room with the hide off draws the pole.
    const shown = draw({ ...state, hideGoal: false })
    expect(shown.filter((d) => d.x === GOAL_X).length).toBeGreaterThan(0)
  })

  it('stays drawn on the other bosses’ levels: only FISTS hides it', () => {
    expect(createFistsField().hidesGoal).toBe(true)
    expect(createBossField().hidesGoal).not.toBe(true)
  })
})

describe('the FISTS room on screen', () => {
  it('draws the entrance ribbon in view space only while the entrance plays', () => {
    const state = fistsState()
    const viewW = 398
    const ribbonX = Math.round((viewW - 270) / 2)
    const during = draw({ ...state, fistsEntrance: true }, viewW)
    expect(during.some((d) => d.x === ribbonX && d.y === 4 && d.img.width === 270)).toBe(true)
    const after = draw({ ...state, fistsEntrance: false }, viewW)
    expect(after.some((d) => d.img.width === 270)).toBe(false)
  })

  it('draws the boss sprites through the list: the board, the plate and the boss body', () => {
    const sim = createSim(parseLevel(LEVEL_ROWS), undefined, simRulesFor('test-fists'))
    const field = sim.boss as ReturnType<typeof createFistsField>
    field.entranceStep?.(true)
    const state: WorldState = { ...worldStateOf(sim, sim.player.x, sim.player.y), bossSprites: field.status().sprites ?? [] }
    const draws = draw(state)
    // The body's 56 × 95 frame is drawn at its rule box.
    expect(draws.some((d) => d.img.width === 56 && d.img.height === 95 && d.x === 164 && d.y === 97)).toBe(true)
    // The board is 115 wide, the plate 124.
    expect(draws.some((d) => d.img.width === 115)).toBe(true)
    expect(draws.some((d) => d.img.width === 124)).toBe(true)
  })
})

describe('the key caps of the FISTS hint', () => {
  it('carry the names of the keys that are bound now', () => {
    const sim = createSim(parseLevel(LEVEL_ROWS), undefined, simRulesFor('test-fists'))
    const field = sim.boss as ReturnType<typeof createFistsField>
    field.entranceStep?.(true)
    for (let i = 0; i < 100; i += 1) stepSim(sim, NO_INPUT)
    const painter = new WorldPainter()
    /** The letters on the caps, in the order they are drawn: jump, Echo, the way to him, jump again. */
    const letters = (bindings: Bindings): Draw['img'][] => {
      const { ctx, draws } = makeContext()
      painter.draw(ctx, 384, 0, 0, {
        ...worldStateOf(sim, sim.player.x, sim.player.y),
        bossSprites: field.status().sprites ?? [],
        jumpKey: keyName(bindings.jump[0]),
        echoKey: keyName(bindings.echo[0]),
        rightKey: keyName(bindings.right[0]),
      })
      return draws.map((d) => d.img).filter((img) => img.width === GLYPH_W && img.height === GLYPH_H)
    }
    // SPACE, C, >, SPACE.
    const usual = letters(DEFAULT_BINDINGS)
    expect(usual).toHaveLength(12)
    expect(usual.slice(0, 5).map((g) => usual.indexOf(g))).toEqual([0, 1, 2, 3, 4])
    // The Echo's key rebound to Q: its cap alone changes.
    const rebound = letters(rebind(DEFAULT_BINDINGS, 'echo', ['KeyQ']))
    expect(rebound).toHaveLength(12)
    expect(rebound.map((g, i) => g === usual[i])).toEqual(usual.map((_, i) => i !== 5))
    // Jump on J: one letter instead of five on both of its caps, and the same letter.
    const jumpJ = letters(rebind(DEFAULT_BINDINGS, 'jump', ['KeyJ']))
    expect(jumpJ).toHaveLength(4)
    expect(jumpJ[0]).toBe(jumpJ[3])
    expect(jumpJ[1]).toBe(usual[5])
  })
})
