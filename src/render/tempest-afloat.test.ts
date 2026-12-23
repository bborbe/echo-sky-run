// Who floats in Tempest Works' water is drawn in it, not on it: read off what `WorldPainter` hands the canvas.
import { beforeAll, describe, expect, it } from 'vitest'
import type { Echo } from '../echo/echo.ts'
import { createSim } from '../game/sim.ts'
import type { ArtKit } from '../levels/art-kit.ts'
import { TILE } from '../physics/constants.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { paletteFor } from './art/palette.ts'
import { Juice, type StepFacts } from './juice.ts'
import { ECHO_SINK, PIP_SINK, SKIN, sinkOf, surfaceAt } from './tempest-afloat.ts'
import { bakeSprites, WorldPainter, type WorldState } from './world.ts'

const DRY = parseLevel(['S..............F', '................', '................', '................', '################', '################'])
/** A stream and a pool, level with their banks. */
const LEVEL = parseLevel(['S..............F', '................', '................', '................', '####}}}}~~~~####', '####}}}}~~~~####', '################'])
const LINE = 4 * TILE

describe('how deep who floats is drawn', () => {
  const pip = (x: number, feet: number): { x: number; y: number; w: number; h: number } => ({ x, y: feet - 14, w: 12, h: 14 })

  it('is the full depth on the surface, and nothing on the bank, in the air or on dry ground', () => {
    expect([surfaceAt(LEVEL, pip(100, LINE)), sinkOf(LEVEL, pip(100, LINE), PIP_SINK)]).toEqual([LINE, PIP_SINK])
    expect(sinkOf(LEVEL, pip(20, LINE), PIP_SINK)).toBe(0)
    expect(sinkOf(LEVEL, pip(100, LINE - 6), PIP_SINK)).toBe(0)
    expect(surfaceAt(DRY, pip(100, LINE))).toBeNull()
  })

  it('never jumps: by the pixel out to the bank on either side, and by the pixel up from below', () => {
    for (const [from, to] of [[40, 90], [150, 200]]) {
      for (let x = from; x < to; x++) expect(Math.abs(sinkOf(LEVEL, pip(x + 1, LINE), PIP_SINK) - sinkOf(LEVEL, pip(x, LINE), PIP_SINK)), `at ${x}`).toBeLessThanOrEqual(1)
    }
    for (let d = 0; d < 20; d++) {
      const drawn = d + sinkOf(LEVEL, pip(100, LINE + d), PIP_SINK)
      expect(drawn).toBe(Math.max(d, PIP_SINK))
    }
  })
})

interface Op { readonly name: string; readonly x: number; readonly y: number; readonly h: number }
const names = new Map<unknown, string>()
let washes: { y: number; op: string; alpha: number }[] = []
function recorder(): { ctx: CanvasRenderingContext2D; ops: Op[] } {
  const ops: Op[] = []
  const pixels = (w: number, h: number): unknown => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h })
  const target: Record<string, unknown> = {
    drawImage: (img: { height: number; inside?: string }, ...a: number[]): void => {
      const name = names.get(img) ?? ''
      if (name.startsWith('pip-')) inside = name
      ops.push({ name: name || (a.length > 4 && a[2] === a[6] && inside !== '' ? inside : ''), x: a.length > 4 ? a[4] : a[0], y: a.length > 4 ? a[5] : a[1], h: a.length > 4 ? a[7] : a.length > 2 ? a[3] : img.height })
    },
    fillRect: (_x: number, y: number): void => {
      if (target.globalCompositeOperation === 'source-atop') washes.push({ y, op: 'source-atop', alpha: Number(target.globalAlpha) })
    },
    createImageData: pixels,
    createLinearGradient: () => ({ addColorStop: (): void => {} }), createRadialGradient: () => ({ addColorStop: (): void => {} }),
  }
  return { ctx: new Proxy(target, { get: (o, k) => (k in o ? o[k as string] : (): void => {}) }) as unknown as CanvasRenderingContext2D, ops }
}
/** The sprite last drawn, so that its copy through the scratch picture keeps its name. */
let inside = ''

const painters = new Map<string, WorldPainter>()
beforeAll(() => {
  ;(globalThis as unknown as { document: unknown }).document = { createElement: () => { const { ctx } = recorder(); return { width: 0, height: 0, getContext: () => ctx } } }
  const palette = paletteFor('test-tempest')
  const sprites = bakeSprites(palette)
  for (const [name, baked] of sprites.atlas) for (const img of [...baked.right, ...baked.left]) names.set(img, name)
  for (const [id, kit] of [['works', { name: 'tempest-works' }], ['plain', undefined]] as const) painters.set(id, new WorldPainter(palette, kit as ArtKit | undefined, sprites))
}, 30_000)

/** Pip with his feet at `feet`, and an Echo, as the painter draws them: the last place of each sprite. */
function drawn(kit: string, map: typeof LEVEL, x: number, feet: number, echo?: Partial<Echo>): { pip: Op; platform?: Op } {
  const sim = createSim(map, undefined, {})
  Object.assign(sim.player, { x, y: feet - sim.player.h, grounded: echo !== undefined })
  const { ctx, ops } = recorder()
  inside = ''
  washes = []
  const echoes = echo === undefined ? [] : [{ x: 90, y: LINE - 4, w: 32, h: 4, life: 200, ...echo } as Echo]
  painters.get(kit)!.draw(ctx, 256, 0, 0, {
    map, player: sim.player, prevX: x, prevY: sim.player.y, echoes, enemies: [], mushrooms: [], switches: sim.switches, nimbus: sim.nimbus,
    props: sim.props, frames: 30, usedBlocks: sim.usedBlocks, tick: 0, alpha: 1, power: 'small', invuln: 0, checkpointClaimed: false,
    respawnX: 0, pose: 'idle', poseFrame: 0, facing: 1, juice: new Juice(),
  } as unknown as WorldState)
  return { pip: ops.filter((o) => o.name.startsWith('pip-small')).at(-1)!, platform: ops.filter((o) => o.name === 'echo-platform').at(-1) }
}

describe('the drawn picture', () => {
  it('sinks Pip in, with the water washed over what is under its line, and leaves a plain room as it was', () => {
    const dry = drawn('works', LEVEL, 20, LINE).pip
    expect(washes).toEqual([])
    const wet = drawn('works', LEVEL, 100, LINE).pip
    expect(wet.y - dry.y).toBe(PIP_SINK)
    expect(washes).toHaveLength(1)
    // In the scratch picture's own px: from the water's line down, and thin enough to see him through it.
    expect(washes[0].y).toBe(LINE + SKIN - wet.y)
    expect(washes[0].alpha).toBeLessThanOrEqual(0.55)
    const under = PIP_SINK - SKIN
    expect([under >= 4, under <= 7]).toEqual([true, true])
    expect(drawn('plain', LEVEL, 100, LINE).pip.y).toBe(dry.y)
    expect(washes).toEqual([])
  })

  it('lays an Echo into the water, and takes who stands on it down with it', () => {
    const plain = drawn('plain', LEVEL, 100, LINE - 4, {})
    const works = drawn('works', LEVEL, 100, LINE - 4, {})
    expect(works.platform!.y - plain.platform!.y).toBe(ECHO_SINK)
    expect(works.pip.y - plain.pip.y).toBe(ECHO_SINK)
    const air = { y: LINE - 30 }
    expect(drawn('works', LEVEL, 100, LINE - 30, air).platform!.y).toBe(drawn('plain', LEVEL, 100, LINE - 30, air).platform!.y)
  })
})

describe('the splash', () => {
  const facts = (afloat: boolean, prevVy: number): StepFacts => ({
    inputDir: 0, grounded: false, wasGrounded: false, prevVy, vx: 0, vy: 0, player: { x: 0, y: 0, w: 12, h: 14 }, stomps: [], died: false,
    deathBox: { x: 0, y: 0, w: 0, h: 0 }, deathSuper: false, bigHit: false, baronHit: false, echoPlaced: null, echoRefused: false, blockHit: null,
    pose: 'idle', poseFrame: 0, facing: 1, superForm: false, afloat,
  })
  const drops = (juice: Juice): number => juice.particles.filter((p) => p.active && p.kind === 'drop').length

  it('comes once, as he falls in, and is small when he only slides in', () => {
    const juice = new Juice()
    juice.observe(facts(false, 4))
    expect(drops(juice)).toBe(0)
    juice.observe(facts(true, 4))
    const big = drops(juice)
    juice.observe(facts(true, 0))
    expect(drops(juice)).toBe(big)
    const gentle = new Juice()
    gentle.observe(facts(true, 0))
    expect(drops(gentle)).toBeGreaterThan(0)
    expect(drops(gentle)).toBeLessThan(big)
  })
})
