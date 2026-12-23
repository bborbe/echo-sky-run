// Pip comes up from the depth of a well in Tempest Works, through the real `WorldPainter`: the water lies over him little
// by little, and the splash is at the surface, as his head breaks it.
import { beforeAll, describe, expect, it } from 'vitest'
import { createSim } from '../game/sim.ts'
import { TILE } from '../physics/constants.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { paletteFor } from './art/palette.ts'
import { Juice, type StepFacts } from './juice.ts'
import { Pixels, installPixelCanvas } from './pixel-canvas.ts'
import { surfaceAt } from './tempest-afloat.ts'
import { bakeSprites, WorldPainter, type WorldState } from './world.ts'

/** A well whose left half lies under a block. */
const MAP = parseLevel(['S..............F', '................', '................', '#######.........', '#######.........', '####~~~~~~######', '####~~~~~~######', '####~~~~~~######', '####~~~~~~######', '################'])
const LINE = 5 * TILE
const H = 14
const W = 12
const OPEN = 8 * TILE

let painter: WorldPainter
beforeAll(() => {
  installPixelCanvas()
  const palette = paletteFor('test-tempest')
  painter = new WorldPainter(palette, { name: 'tempest-works' }, bakeSprites(palette))
}, 60_000)

function picture(x: number, y: number, juice = new Juice()): Pixels {
  const sim = createSim(MAP, undefined, {})
  Object.assign(sim.player, { x, y, grounded: false })
  const px = new Pixels(MAP.cols * TILE, MAP.rows * TILE)
  painter.draw(px.ctx, px.wide, 0, 0, {
    map: MAP, player: sim.player, prevX: x, prevY: y, echoes: [], enemies: [], mushrooms: [], switches: sim.switches, nimbus: sim.nimbus,
    props: sim.props, frames: 30, usedBlocks: sim.usedBlocks, tick: 0, alpha: 1, power: 'small', invuln: 0, checkpointClaimed: false,
    respawnX: 0, pose: 'idle', poseFrame: 0, facing: 1, juice,
  } as unknown as WorldState)
  return px
}
/** The lower half of Pip, which is under water on the whole way: every pixel's three colours. */
function body(px: Pixels, x: number, y: number): number[] {
  const out: number[] = []
  for (let j = 8; j < H; j++) for (let i = 2; i < W - 2; i++) for (const k of [1, 3, 5]) out.push(parseInt(px.at(x + i, y + j).slice(k, k + 2), 16))
  return out
}
const change = (a: readonly number[], b: readonly number[]): number => Math.max(...a.map((v, i) => Math.abs(v - b[i])))

describe('Pip coming up from the depth', () => {
  it('goes from bright to washed little by little, on the way up and out from under a ceiling', () => {
    const up = Array.from({ length: 31 }, (_, i) => body(picture(OPEN, LINE + 30 - i), OPEN, LINE + 30 - i))
    const out = Array.from({ length: 33 }, (_, i) => body(picture(5 * TILE + i, LINE), 5 * TILE + i, LINE))
    for (const [way, steps] of [['up', up], ['out', out]] as const) {
      expect(change(steps[0], steps.at(-1)!), `${way}, in all`).toBeGreaterThan(60)
      for (let i = 1; i < steps.length; i++) expect(change(steps[i - 1], steps[i]), `${way}, step ${i}`).toBeLessThanOrEqual(16)
    }
  })

  it('splashes once, as his head breaks the surface, and at the surface', () => {
    const juice = new Juice()
    const drops = (): Juice['particles'] => juice.particles.filter((p) => p.active && p.kind === 'drop')
    const seen: number[] = []
    for (let y = LINE + 40; y >= LINE - H; y--) {
      const before = drops().length
      juice.observe({
        inputDir: 0, grounded: false, wasGrounded: false, prevVy: -1, vx: 0, vy: -1, player: { x: OPEN, y, w: W, h: H }, stomps: [], died: false,
        deathBox: { x: 0, y: 0, w: 0, h: 0 }, deathSuper: false, bigHit: false, baronHit: false, echoPlaced: null, echoRefused: false, blockHit: null,
        pose: 'idle', poseFrame: 0, facing: 1, superForm: false, afloat: surfaceAt(MAP, { x: OPEN, y, w: W, h: H }),
      } satisfies StepFacts)
      if (drops().length === before) continue
      seen.push(y)
      // What the splash adds to the picture lies around the line, none of it down at his feet.
      const [wet, dry] = [picture(OPEN, y, juice), picture(OPEN, y)]
      const rows = new Set<number>()
      for (let j = 0; j < wet.high; j++) for (let i = 0; i < wet.wide; i++) if (wet.at(i, j) !== dry.at(i, j)) rows.add(j - LINE)
      expect(rows.size).toBeGreaterThan(0)
      expect([Math.min(...rows) >= -8, Math.max(...rows) <= 2], [...rows].join(' ')).toEqual([true, true])
    }
    expect(seen).toEqual([LINE - 1])
  })
})
