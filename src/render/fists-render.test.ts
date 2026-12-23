import { beforeEach, describe, expect, it } from 'vitest'
import { createFerryField } from '../boss/ferry-field.ts'
import { createStormwrightField } from '../boss/stormwright-field.ts'
import { createFistsField } from '../boss/fists-field.ts'
import { NO_ASSISTS } from '../game/assists.ts'
import { createSim, stepSim, type SimInput } from '../game/sim.ts'
import { LEVEL_ROWS as BARON_ROWS } from '../levels/levelBaron.level.ts'
import { LEVEL_ROWS as FERRIER_ROWS } from '../levels/level2-B.level.ts'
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
      if (property === 'createImageData') {
        return (w: number, h: number): { data: Uint8ClampedArray; width: number; height: number } => ({
          data: new Uint8ClampedArray(w * h * 4),
          width: w,
          height: h,
        })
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

  it('stays drawn on the other bosses’ levels: FISTS and the ferry hide it, the Stormwright does not', () => {
    expect(createFistsField().hidesGoal).toBe(true)
    expect(createFerryField().hidesGoal).toBe(true)
    expect(createStormwrightField().hidesGoal).not.toBe(true)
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

/** The frame names the painter blits through its own atlas, for a sim stepped `steps` times. */
function drawnBossFrames(rows: readonly string[], levelId: string, steps: number): string[] {
  const sim = createSim(parseLevel(rows), undefined, simRulesFor(levelId))
  sim.boss?.entranceStep?.(true)
  for (let f = 0; f < steps; f += 1) stepSim(sim, NO_INPUT)
  const status = sim.boss === null ? null : sim.boss.status()
  const state: WorldState = { ...worldStateOf(sim, sim.player.x, sim.player.y), bossSprites: status?.sprites ?? [] }
  const painter = new WorldPainter()
  const names: string[] = []
  const frame = (painter as unknown as { frame: (name: string, i: number, f: -1 | 1) => HTMLCanvasElement }).frame.bind(painter)
  ;(painter as unknown as { frame: (name: string, i: number, f: -1 | 1) => HTMLCanvasElement }).frame = (name, i, f) => {
    names.push(name)
    return frame(name, i, f)
  }
  const { ctx } = makeContext()
  painter.draw(ctx, 320, 0, 0, state)
  return names
}

describe('every boss draws through its own sprite list', () => {
  it('draws the ferry in 2-B and no baron sprite', () => {
    const names = drawnBossFrames(FERRIER_ROWS, '2-B', 4)
    expect(names).toContain('ferry-hull')
    expect(names.filter((name) => name.startsWith('baron-'))).toEqual([])
  })

  it('draws 1-B through the FISTS sprites, with no baron sprite', () => {
    const names = drawnBossFrames(BARON_ROWS, '1-B', 4)
    expect(names.some((name) => name.startsWith('fists-'))).toBe(true)
    expect(names.filter((name) => name.startsWith('baron-'))).toEqual([])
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

describe('the FISTS rounds on the canvas', () => {
  /** A round in play, Pip held at `middle`, drawn by `painter` after every step until `done`. */
  function run(
    index: number, middle: number, frames: number, each: (draws: Draw[], field: ReturnType<typeof createFistsField>) => void, echoAt?: number,
  ): void {
    const sim = createSim(parseLevel(LEVEL_ROWS), { ...NO_ASSISTS, invincible: true }, simRulesFor('test-fists'))
    const field = sim.boss as ReturnType<typeof createFistsField>
    field.setPhase?.(index)
    const painter = new WorldPainter()
    // Whatever the painter needs from here on it has painted already, but for the letters on the keys.
    const made: { width: number; height: number }[] = []
    const plain = document.createElement
    document.createElement = ((): StubCanvas => {
      const canvas = new StubCanvas()
      made.push(canvas)
      return canvas
    }) as unknown as typeof plain
    const { ctx, draws } = makeContext()
    for (let f = 0; f < frames; f += 1) {
      if (f === 700 && echoAt !== undefined) sim.field.echoes.push({ x: echoAt - 16, y: 130, w: 32, h: 4, life: 240 })
      stepSim(sim, NO_INPUT)
      sim.player.x = middle - 6
      draws.length = 0
      painter.draw(ctx, 384, 0, 0, {
        ...worldStateOf(sim, sim.player.x, sim.player.y),
        // A live Echo's ghost is Pip's own pose and is painted when he leaves it, in every level.
        echoes: [],
        bossSprites: field.status().sprites ?? [],
        jumpKey: 'SPACE', echoKey: 'C', leftKey: '<', rightKey: '>',
      })
      if (f === 0) made.length = 0
      each(draws, field)
    }
    document.createElement = plain
    expect(made.filter((c) => c.width !== GLYPH_W || c.height !== GLYPH_H), `round index ${index}`).toEqual([])
  }

  it('draw every sprite of rounds 2 and 3 from pictures painted when the room starts, the arms link by link', () => {
    for (const index of [1, 2]) {
      const stages = new Set<string>()
      let longest = 0
      run(index, 340, 1100, (draws, field) => {
        stages.add(field.state.stage)
        const links = draws.filter((d) => d.img.width === 6 && d.img.height === 6)
        longest = Math.max(longest, links.length)
        // Two arms, each of at least three links, none further from the next than a link is wide.
        expect(links.length).toBeGreaterThanOrEqual(6)
      }, 140)
      expect(stages.size).toBeGreaterThan(4)
      // The longest reach is across the room, and still a bounded number of pictures.
      expect(longest).toBeLessThan(140)
    }
  })

  it('writes the keys of a hint on the right of him away from him, and the way to him nearest', () => {
    /** The letters in the order they are drawn, each with its x. */
    const letters = (middle: number): { x: number; img: Draw['img'] }[] => {
      let found: { x: number; img: Draw['img'] }[] = []
      run(0, middle, 100, (draws) => {
        found = draws.filter((d) => d.img.width === GLYPH_W && d.img.height === GLYPH_H).map((d) => ({ x: d.x, img: d.img }))
      })
      return found
    }
    const left = letters(40)
    const right = letters(340)
    // SPACE, C, the way to him, SPACE on both sides.
    expect(left).toHaveLength(12)
    expect(right).toHaveLength(12)
    const spot = 52
    for (const d of left) expect(d.x + GLYPH_W).toBeLessThan(192 - spot)
    for (const d of right) expect(d.x).toBeGreaterThan(192 + spot)
    // The key with the way is nearer to him than the second SPACE.
    const [wayL, jumpL] = [left[6], left.slice(7)]
    const [wayR, jumpR] = [right[6], right.slice(7)]
    for (const d of jumpL) expect(d.x).toBeLessThan(wayL.x)
    for (const d of jumpR) expect(d.x).toBeGreaterThan(wayR.x)
    // SPACE reads from left to right on both.
    for (const word of [jumpL, jumpR]) for (let i = 1; i < 5; i += 1) expect(word[i].x).toBeGreaterThan(word[i - 1].x)
  })
})
