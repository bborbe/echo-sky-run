import { beforeEach, describe, expect, it } from 'vitest'
import { buildGhostTrace } from '../game/ghost.ts'
import type { GhostTrace } from '../game/ghost.ts'
import { createSim, stepSim, type SimState } from '../game/sim.ts'
import { LEVEL_1_1_ROWS } from '../levels/level1-1.level.ts'
import { LEVEL_1_1_REPLAY } from '../levels/level1-1.replay.ts'
import { decodeInputs } from '../levels/replay-format.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { SMALL_W } from '../physics/constants.ts'
import { spriteOrigin } from './anchor.ts'
import { Juice } from './juice.ts'
import { WorldPainter, type WorldState } from './world.ts'

/** The same enemy-free map the recorded run was made on. */
const MAP = parseLevel(LEVEL_1_1_ROWS.map((row) => row.replace(/[gt?]/g, '.')))

/** The alpha the painter draws a recorded ghost at — the identity the test counts draws by. */
const GHOST_ALPHA = 0.55

interface Draw {
  readonly img: unknown
  readonly x: number
  readonly y: number
  readonly alpha: number
}

/**
 * A recording 2d context. `paint()` needs only `fillStyle` and `fillRect`; the world draw needs
 * `clearRect`, `save`/`restore`, `translate` and `drawImage`. Anything else resolves to a no-op, so
 * a new effect cannot fail this test for a reason unrelated to the ghost.
 */
function makeContext(): { ctx: CanvasRenderingContext2D; draws: Draw[] } {
  const draws: Draw[] = []
  const target: Record<string, unknown> = {
    fillStyle: '',
    strokeStyle: '',
    font: '',
    globalAlpha: 1,
  }
  const proxy = new Proxy(target, {
    get(object, property) {
      if (property in object) return object[property as string]
      if (property === 'drawImage') {
        return (img: unknown, x: number, y: number): void => {
          draws.push({ img, x, y, alpha: object.globalAlpha as number })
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

/** A canvas stub: `paint()` writes pixels into one, and the level bake reads its size back. */
class StubCanvas {
  width = 0
  height = 0
  readonly context = makeContext().ctx
  getContext(): CanvasRenderingContext2D {
    return this.context
  }
}

beforeEach(() => {
  // The atlas bakes through `document.createElement('canvas')`; node has no document.
  ;(globalThis as unknown as { document: unknown }).document = {
    createElement: (): StubCanvas => new StubCanvas(),
  }
})

function stateFor(sim: SimState, ghost: GhostTrace | null, frames: number): WorldState {
  return {
    map: sim.map,
    player: sim.player,
    prevX: sim.player.x,
    prevY: sim.player.y,
    echoes: sim.field.echoes,
    enemies: sim.enemies.enemies,
    mushrooms: sim.powers.mushrooms,
    switches: sim.switches,
    nimbus: sim.nimbus,
    props: sim.props,
    frames,
    ghosts: ghost === null ? undefined : [{ trace: ghost, label: '' }],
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

/** The ghost draws the world painter emitted this frame. */
function ghostDraws(draws: readonly Draw[]): Draw[] {
  return draws.filter((draw) => draw.alpha === GHOST_ALPHA)
}

describe('the run ghost in the live frame', () => {
  it('draws the recorded run at the world position it held on every frame', () => {
    const inputs = decodeInputs(LEVEL_1_1_REPLAY.inputs)
    const trace = buildGhostTrace(MAP, inputs, {})

    // The baseline is the sim's own step, never `buildGhostTrace`: comparing the ghost against the
    // trace that produced it would be the trace agreeing with itself.
    const baseline: { x: number; y: number }[] = []
    const sim = createSim(MAP)
    for (const input of inputs) {
      stepSim(sim, input)
      baseline.push({ x: sim.player.x, y: sim.player.y })
    }

    const painter = new WorldPainter()
    const { ctx, draws } = makeContext()

    for (let frame = 0; frame < trace.frames.length; frame++) {
      draws.length = 0
      painter.draw(ctx, 320, 0, 0, stateFor(sim, trace, frame))

      const ghosts = ghostDraws(draws)
      expect(ghosts, `frame ${frame} must draw exactly one ghost`).toHaveLength(1)

      const img = ghosts[0].img as { width: number; height: number }
      const expected = spriteOrigin(
        { x: baseline[frame].x, y: baseline[frame].y, w: SMALL_W, h: 14 },
        img.width,
        img.height,
      )
      expect(ghosts[0].x, `frame ${frame} x`).toBe(expected.x)
      expect(ghosts[0].y, `frame ${frame} y`).toBe(expected.y)
    }
  })

  it('holds the last frame once the recording has finished', () => {
    const trace = buildGhostTrace(MAP, decodeInputs(LEVEL_1_1_REPLAY.inputs), {})
    const sim = createSim(MAP)
    const painter = new WorldPainter()
    const { ctx, draws } = makeContext()

    // Well past the 431st frame: a ghost that vanished at the goal would leave the screen empty
    // while the player is still running, which reads as a bug rather than as a finished run.
    painter.draw(ctx, 320, 0, 0, stateFor(sim, trace, trace.frames.length + 60))

    const ghosts = ghostDraws(draws)
    expect(ghosts).toHaveLength(1)
    const img = ghosts[0].img as { width: number; height: number }
    const last = trace.frames[trace.frames.length - 1]
    const expected = spriteOrigin({ x: last.x, y: last.y, w: SMALL_W, h: 14 }, img.width, img.height)
    expect(ghosts[0].x).toBe(expected.x)
    expect(ghosts[0].y).toBe(expected.y)
  })

  it('draws a spawn frame at tick 0 and each later tick at its own step', () => {
    const inputs = decodeInputs(LEVEL_1_1_REPLAY.inputs)
    const trace = buildGhostTrace(MAP, inputs, {}, { spawn: true })
    const spawn = createSim(MAP)
    const sim = createSim(MAP)
    const painter = new WorldPainter()
    const { ctx, draws } = makeContext()

    draws.length = 0
    painter.draw(ctx, 320, 0, 0, stateFor(sim, trace, 0))
    const atSpawn = ghostDraws(draws)
    expect(atSpawn).toHaveLength(1)
    const spawnImg = atSpawn[0].img as { width: number; height: number }
    const spawnOrigin = spriteOrigin(
      { x: spawn.player.x, y: spawn.player.y, w: SMALL_W, h: 14 },
      spawnImg.width,
      spawnImg.height,
    )
    expect(atSpawn[0].x).toBe(spawnOrigin.x)
    expect(atSpawn[0].y).toBe(spawnOrigin.y)

    stepSim(sim, inputs[0])
    draws.length = 0
    painter.draw(ctx, 320, 0, 0, stateFor(sim, trace, 1))
    const atOne = ghostDraws(draws)
    expect(atOne).toHaveLength(1)
    const oneImg = atOne[0].img as { width: number; height: number }
    const oneOrigin = spriteOrigin({ x: sim.player.x, y: sim.player.y, w: SMALL_W, h: 14 }, oneImg.width, oneImg.height)
    expect(atOne[0].x).toBe(oneOrigin.x)
    expect(atOne[0].y).toBe(oneOrigin.y)
  })

  it('draws nothing when no ghost is switched on', () => {
    const sim = createSim(MAP)
    const painter = new WorldPainter()
    const { ctx, draws } = makeContext()

    painter.draw(ctx, 320, 0, 0, stateFor(sim, null, 0))

    expect(ghostDraws(draws)).toHaveLength(0)
  })

  it('moves with the input stream, so a different run draws a different ghost', () => {
    const inputs = decodeInputs(LEVEL_1_1_REPLAY.inputs)
    const recorded = buildGhostTrace(MAP, inputs, {})
    const substituted = buildGhostTrace(
      MAP,
      inputs.map((input) => ({ ...input, right: false, sprint: false })),
      {},
    )

    const sim = createSim(MAP)
    const painter = new WorldPainter()
    const { ctx, draws } = makeContext()

    draws.length = 0
    painter.draw(ctx, 320, 0, 0, stateFor(sim, recorded, 120))
    const fromRecorded = ghostDraws(draws).map((draw) => ({ x: draw.x, y: draw.y }))

    draws.length = 0
    painter.draw(ctx, 320, 0, 0, stateFor(sim, substituted, 120))
    const fromSubstituted = ghostDraws(draws).map((draw) => ({ x: draw.x, y: draw.y }))

    expect(fromSubstituted).not.toEqual(fromRecorded)
  })
})
