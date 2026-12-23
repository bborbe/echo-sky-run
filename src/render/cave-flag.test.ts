// World 3's checkpoint flag: told apart unclaimed and claimed by its shape and its brightness, not by hue, and moved
// by the run's own frames. Read off what `WorldPainter` hands the canvas, on a small map so that baking is quick.
import { beforeAll, describe, expect, it } from 'vitest'
import { NO_ASSISTS } from '../game/assists.ts'
import { createSim } from '../game/sim.ts'
import type { ArtKit } from '../levels/art-kit.ts'
import { TEST_ROOMS } from '../levels/test-rooms.ts'
import { TILE } from '../physics/constants.ts'
import { isSolid, parseLevel, tileAt } from '../physics/tilemap.ts'
import { CAVE_FLAG_CLOTH_H, CAVE_FLAG_FRAMES, CAVE_FLAG_W } from './art/cave-flag.ts'
import { animation } from './art/catalogue.ts'
import { CLEAR, type Mask } from './art/mask.ts'
import { paletteFor } from './art/palette.ts'
import { Juice } from './juice.ts'
import { bakeSprites, WorldPainter, type WorldState } from './world.ts'

const MAP = parseLevel([...Array.from({ length: 6 }, () => '............'), '.S..C...f.F.', '############'])
const FLOOR = 7 * TILE
const PALETTE = paletteFor('test-leave-a-light')

interface Blit { readonly name: string; readonly img: unknown; readonly x: number; readonly y: number; readonly h: number }
const names = new Map<unknown, string>()
function recorder(): { ctx: CanvasRenderingContext2D; blits: Blit[] } {
  const blits: Blit[] = []
  const pixels = (w: number, h: number): unknown => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h })
  const target: Record<string, unknown> = {
    drawImage: (img: { height: number }, ...a: number[]): void => {
      blits.push({ name: names.get(img) ?? '', img, x: a.length > 4 ? a[4] : a[0], y: a.length > 4 ? a[5] : a[1], h: a.length > 4 ? a[7] : img.height })
    },
    createImageData: pixels,
    createLinearGradient: () => ({ addColorStop: (): void => {} }), createRadialGradient: () => ({ addColorStop: (): void => {} }),
  }
  return { ctx: new Proxy(target, { get: (o, k) => (k in o ? o[k as string] : (): void => {}) }) as unknown as CanvasRenderingContext2D, blits }
}

const KITS = {
  tall: { name: 'prism-hollow' },
  short: { name: 'prism-hollow', flagPx: 30 },
  meadow: { name: 'windmill-meadows' },
  harbour: { name: 'brasswater-harbour' },
} as const satisfies Record<string, ArtKit>
const painters = new Map<string, WorldPainter>()
beforeAll(() => {
  ;(globalThis as unknown as { document: unknown }).document = { createElement: () => ({ width: 0, height: 0, getContext: () => recorder().ctx }) }
  const sprites = bakeSprites(PALETTE)
  for (const [name, baked] of sprites.atlas) for (const img of [...baked.right, ...baked.left]) names.set(img, name)
  for (const [id, kit] of Object.entries(KITS)) painters.set(id, new WorldPainter(PALETTE, kit, sprites))
}, 30_000)

/** The flags drawn at column `col`, both parts of each. */
function flags(kit: keyof typeof KITS, col: number, over: Partial<WorldState> = {}, still = false): Blit[] {
  const sim = createSim(MAP, NO_ASSISTS, {})
  const juice = new Juice()
  juice.reducedMotion = still
  const { ctx, blits } = recorder()
  painters.get(kit)!.draw(ctx, 192, 0, 0, {
    map: MAP, player: sim.player, prevX: 0, prevY: 0, echoes: [], enemies: [], mushrooms: [], switches: sim.switches, nimbus: sim.nimbus,
    props: sim.props, frames: 1000, usedBlocks: sim.usedBlocks, tick: 0, alpha: 1, power: 'small', invuln: 0, checkpointClaimed: true,
    respawnX: 5 * TILE, pose: 'idle', poseFrame: 0, facing: 1, juice, ...over,
  })
  return blits.filter((b) => /flag|checkpoint/.test(b.name) && b.x === col * TILE)
}

describe('the cave’s checkpoint flag', () => {
  it('hangs until its own flag is claimed, and flies from then on, at both lengths of pole', () => {
    for (const [kit, tall] of [['tall', 48], ['short', 30]] as const) {
      // The flag in column 4 is claimed, the one in column 8, set for a jump over it, is not yet.
      for (const [col, name] of [[4, 'cave-flag-claimed'], [8, 'cave-flag-open']] as const) {
        const parts = flags(kit, col)
        expect(new Set(parts.map((b) => b.name)), `${kit} ${col}`).toEqual(new Set([name]))
        expect(Math.min(...parts.map((b) => b.y)), `${kit} ${col}`).toBe(FLOOR - tall)
        expect(Math.max(...parts.map((b) => b.y + b.h)), `${kit} ${col}`).toBe(FLOOR)
        // The upper part holds all of the cloth.
        expect(parts[0].h).toBeGreaterThanOrEqual(CAVE_FLAG_CLOTH_H)
      }
      expect(new Set(flags(kit, 4, { checkpointClaimed: false }).map((b) => b.name))).toEqual(new Set(['cave-flag-open']))
    }
  })

  it('waves by the run’s frames, not the screen’s, and holds still with reduced motion', () => {
    const pictures = (over: (k: number) => Partial<WorldState>, still = false): number =>
      new Set(Array.from({ length: 64 }, (_, k) => flags('short', 4, over(k), still)[0].img)).size
    expect(pictures((k) => ({ frames: k }))).toBe(CAVE_FLAG_FRAMES)
    expect(pictures((k) => ({ frames: 1000, tick: k }))).toBe(1)
    expect(pictures((k) => ({ frames: k, tick: k }), true)).toBe(1)
    // An unclaimed one hangs still in any case.
    expect(new Set(Array.from({ length: 64 }, (_, k) => flags('short', 8, { frames: k, tick: k })[0].img)).size).toBe(1)
  })

  it('leaves the flags of the other worlds and every goal flag as they are', () => {
    for (const kit of ['meadow', 'harbour'] as const) {
      expect(flags(kit, 4).map((b) => b.name)).toEqual(['checkpoint-claimed'])
      expect(flags(kit, 8).map((b) => b.name)).toEqual(['checkpoint-open'])
    }
    for (const kit of Object.keys(KITS) as (keyof typeof KITS)[]) expect(flags(kit, 10).map((b) => b.name), kit).toEqual(['goal-flag'])
  })

  it('is told apart with the colours taken away: by where its cloth is, how far it reaches and how light it is', () => {
    const grey = (name: string, ch: string): number => {
      const hex = PALETTE[animation(name).keys[ch]]
      return [1, 3, 5].reduce((n, at) => n + parseInt(hex.slice(at, at + 2), 16), 0) / 3
    }
    /** The cloth is all that is right of the pole; its own edge does not count. */
    const cloth = (name: string, mask: Mask): { reach: number; middle: number; light: number; area: number } => {
      let [reach, rows, light, area] = [0, 0, 0, 0]
      mask.slice(0, CAVE_FLAG_CLOTH_H).forEach((row, y) => {
        for (let x = 10; x < row.length; x++) {
          if (row[x] === CLEAR || animation(name).keys[row[x]] === 'outline' || y < 5) continue
          reach = Math.max(reach, x - 9)
          rows += y
          light += grey(name, row[x])
          area++
        }
      })
      return { reach, middle: rows / area, light: light / area, area }
    }
    const open = cloth('cave-flag-open', animation('cave-flag-open').frames[0])
    for (const frame of animation('cave-flag-claimed').frames) {
      const claimed = cloth('cave-flag-claimed', frame)
      expect(claimed.reach).toBeGreaterThan(1.8 * open.reach)
      expect(claimed.area).toBeGreaterThan(1.8 * open.area)
      expect(claimed.middle).toBeLessThan(open.middle - 2)
      expect(claimed.light).toBeGreaterThan(open.light + 40)
    }
  })

  it('has open air for its cloth in every room of the cave', () => {
    let seen = 0
    for (const { id, artKit, rows } of TEST_ROOMS) {
      if (artKit?.name !== 'prism-hollow') continue
      const map = parseLevel(rows)
      const tall = artKit.flagPx ?? 48
      rows.forEach((line, row) =>
        [...line].forEach((ch, col) => {
          if (ch !== 'C' && ch !== 'f') return
          seen++
          const top = (row + 1) * TILE - tall
          for (let y = top; y < top + CAVE_FLAG_CLOTH_H; y++) {
            for (let x = col * TILE; x < col * TILE + CAVE_FLAG_W; x += 4) expect(isSolid(tileAt(map, Math.floor(x / TILE), Math.floor(y / TILE))), `${id} flag ${col},${row}`).toBe(false)
          }
        }),
      )
    }
    expect(seen).toBeGreaterThan(4)
  })
})
