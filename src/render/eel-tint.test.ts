// The Spark-Eel's stretch tint: painted by each water cell's own painter (so the tiles to the eel's
// right cannot cover it). In the calm it is not tinted at all — the stream looks harmless because it
// is — then a slow warning blink in the announcement (at most three a second, steady with reduced
// motion) and bright white-blue in the shock.

import { beforeEach, describe, expect, it } from 'vitest'
import { createSim } from '../game/sim.ts'
import { FLOW_RIGHT, SPARK_EEL, parseLevel } from '../physics/tilemap.ts'
import { INK } from './art/palette.ts'
import { Juice } from './juice.ts'
import { PROP_TILES, eelStretchComputations, eelStretchIndex, resetEelStretchIndex, type WorldState } from './world.ts'

interface Dab {
  readonly x: number
  readonly y: number
  readonly w: number
  readonly h: number
  readonly ink: string
  readonly alpha: number
}

function makeContext(): { ctx: CanvasRenderingContext2D; dabs: Dab[] } {
  const dabs: Dab[] = []
  const target: Record<string, unknown> = {
    fillStyle: '', strokeStyle: '', font: '', globalAlpha: 1,
    fillRect: (x: number, y: number, w: number, h: number): void => {
      dabs.push({ x, y, w, h, ink: String(target.fillStyle), alpha: Number(target.globalAlpha) })
    },
    drawImage: (): void => {},
  }
  const ctx = new Proxy(target, { get: (o, k) => (k in o ? o[k as string] : (): void => {}) })
  return { ctx: ctx as unknown as CanvasRenderingContext2D, dabs }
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

/** A stream with one Spark-Eel at col 8; its stretch covers cols 6..10. */
const MAP = parseLevel([
  '.S' + '.'.repeat(17) + 'F',
  '..}}}}}}Z}}}}}}.....',
  '####################',
])
const EEL_COL = 8
const WATER_RIGHT_OF_EEL = EEL_COL + 1
const WATER_LEFT_OF_EEL = EEL_COL - 1

function stateAt(sim: ReturnType<typeof createSim>, frame: number, reducedMotion = false): WorldState {
  const juice = new Juice()
  juice.reducedMotion = reducedMotion
  return {
    map: sim.map, player: sim.player, prevX: sim.player.x, prevY: sim.player.y, echoes: [],
    enemies: sim.enemies.enemies, mushrooms: sim.powers.mushrooms, switches: sim.switches, nimbus: sim.nimbus,
    props: sim.props, frames: frame, usedBlocks: sim.usedBlocks, tick: frame, alpha: 1, power: sim.power,
    invuln: 0, checkpointClaimed: false, respawnX: 0, pose: 'idle', poseFrame: 0, facing: 1, juice,
  }
}

/** The full-cell tint dab a painter draws for the cell at `col` in the water row, or undefined. */
function tintAt(col: number, frame: number, reducedMotion = false): Dab | undefined {
  const sim = createSim(MAP)
  const paint = PROP_TILES.get(FLOW_RIGHT)!
  const { ctx, dabs } = makeContext()
  paint(ctx, { x: col * 16, floor: 2 * 16, wave: 0 }, () => ({ width: 0, height: 0 }) as HTMLCanvasElement, stateAt(sim, frame, reducedMotion))
  return dabs.find((d) => d.x === col * 16 && d.y === 16 && d.w === 16 && d.h === 16 && d.ink !== INK.echo && d.ink !== INK.echoRim)
}

describe('the Spark-Eel stretch tint', () => {
  it('is painted on the water tile to the right of the eel and to its left alike', () => {
    const right = tintAt(WATER_RIGHT_OF_EEL, 160)
    const left = tintAt(WATER_LEFT_OF_EEL, 160)
    expect(right, 'the water right of the eel is tinted in the warning').toBeDefined()
    expect(left, 'the water left of the eel is tinted in the warning').toBeDefined()
    expect([right!.ink, right!.alpha]).toEqual([left!.ink, left!.alpha])
    // Outside the stretch no tint is painted.
    expect(tintAt(EEL_COL + 4, 160)).toBeUndefined()
  })

  it('looks like the rest of the stream in the calm (untinted), a warning colour in the announcement, and bright white-blue in the shock', () => {
    // The calm water is safe for Pip and the ghost: the stretch is not tinted, so the stream reads harmless.
    expect(tintAt(WATER_RIGHT_OF_EEL, 100), 'the calm stretch is not tinted').toBeUndefined()
    expect(tintAt(WATER_LEFT_OF_EEL, 100), 'the calm stretch is not tinted on the left either').toBeUndefined()
    const announce = tintAt(WATER_RIGHT_OF_EEL, 160)!
    const shock = tintAt(WATER_RIGHT_OF_EEL, 200)!
    expect(shock.ink).toBe(INK.white)
    expect(announce.ink).not.toBe(shock.ink)
  })

  it('blinks at most three times a second in the announcement', () => {
    // The announcement of two cycles: frames 150..194 and 390..434 (45 frames each, 90 in all).
    const alphas: number[] = []
    for (const base of [150, 390]) for (let f = base; f < base + 45; f++) alphas.push(tintAt(WATER_RIGHT_OF_EEL, f)!.alpha)
    let runs = 1
    let run = 1
    for (let i = 1; i < alphas.length; i++) {
      if (alphas[i] === alphas[i - 1]) run += 1
      else {
        runs += 1
        run = 1
      }
    }
    // At least two states (a blink), and every run at least 10 frames: one blink is 20 frames, so at
    // most three a second.
    expect(runs).toBeGreaterThan(1)
    let len = 1
    for (let i = 1; i < alphas.length; i++) {
      if (alphas[i] === alphas[i - 1]) len += 1
      else {
        expect(len, `run ending at frame index ${i}`).toBeGreaterThanOrEqual(10)
        len = 1
      }
    }
    // Within one 45-frame announcement there are at most three bright runs (three a second).
    const first = alphas.slice(0, 45)
    const bright = first[0]
    let brightRuns = first[0] === bright ? 1 : 0
    for (let i = 1; i < first.length; i++) if (first[i] === bright && first[i - 1] !== bright) brightRuns += 1
    expect(brightRuns).toBeLessThanOrEqual(3)
  })

  it('does not flicker with reduced motion: one steady warning colour', () => {
    const seen = new Set<string>()
    for (let f = 150; f < 195; f++) {
      const dab = tintAt(WATER_RIGHT_OF_EEL, f, true)!
      seen.add(`${dab.ink}@${dab.alpha}`)
    }
    expect(seen.size).toBe(1)
    const steady = tintAt(WATER_RIGHT_OF_EEL, 160, true)!
    const shock = tintAt(WATER_RIGHT_OF_EEL, 200, true)!
    expect(steady.ink).not.toBe(shock.ink)
    // With reduced motion too, the calm stretch is untinted: the stream looks harmless while it is.
    expect(tintAt(WATER_RIGHT_OF_EEL, 100, true)).toBeUndefined()
  })

  it('the eel tile itself paints its water and the tint once, under the body', () => {
    const sim = createSim(MAP)
    const paint = PROP_TILES.get(SPARK_EEL)!
    const { ctx, dabs } = makeContext()
    paint(ctx, { x: EEL_COL * 16, floor: 2 * 16, wave: 0 }, () => ({ width: 0, height: 0 }) as HTMLCanvasElement, stateAt(sim, 160))
    const tints = dabs.filter((d) => d.ink === INK.amber && d.x === EEL_COL * 16 && d.w === 16 && d.h === 16)
    expect(tints).toHaveLength(1)
    // The body is drawn over the tint: its dark outline comes after the amber.
    const tintIndex = dabs.findIndex((d) => d.ink === INK.amber && d.x === EEL_COL * 16)
    const bodyIndex = dabs.findIndex((d, i) => i > tintIndex && d.ink === INK.outline)
    expect(bodyIndex).toBeGreaterThan(tintIndex)
  })

  it('works the stretch out once per map, and a level without an eel costs one empty index', () => {
    resetEelStretchIndex()
    const sim = createSim(MAP)
    const paint = PROP_TILES.get(FLOW_RIGHT)!
    for (let f = 100; f < 110; f++) {
      for (let col = 2; col < 15; col++) {
        const { ctx } = makeContext()
        paint(ctx, { x: col * 16, floor: 2 * 16, wave: 0 }, () => ({ width: 0, height: 0 }) as HTMLCanvasElement, stateAt(sim, f))
      }
    }
    // 13 water cells x 10 frames: still one computation for the map.
    expect(eelStretchComputations).toBe(1)
    expect(eelStretchIndex(sim.map)).toBe(eelStretchIndex(sim.map))

    resetEelStretchIndex()
    const noEel = parseLevel(['.S' + '.'.repeat(17) + 'F', '..' + '}'.repeat(14) + '....', '####################'])
    const bare = createSim(noEel)
    for (let f = 100; f < 110; f++) {
      for (let col = 2; col < 14; col++) {
        const { ctx } = makeContext()
        paint(ctx, { x: col * 16, floor: 2 * 16, wave: 0 }, () => ({ width: 0, height: 0 }) as HTMLCanvasElement, stateAt(bare, f))
      }
    }
    expect(eelStretchComputations).toBe(1)
    expect(eelStretchIndex(noEel).size).toBe(0)
  })
})
