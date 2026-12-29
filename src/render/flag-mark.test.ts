// The mushroom mark on the flag that makes Pip big, across every world's look: the shared pennant
// (World 1 and World 2), the cave flag (World 3), the tempest flag (World 4) and the crown flag
// (World 5). Read off what `WorldPainter` hands the canvas, and off the shared pennant's masks.
import { beforeAll, describe, expect, it } from 'vitest'
import { NO_ASSISTS } from '../game/assists.ts'
import { createSim } from '../game/sim.ts'
import type { ArtKit } from '../levels/art-kit.ts'
import { TILE } from '../physics/constants.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { MUSHROOM_MARK } from './art/mushroom-mark.ts'
import { paletteFor } from './art/palette.ts'
import { CHECKPOINT_CLAIMED, CHECKPOINT_OPEN, CHECKPOINT_SUPER_CLAIMED, CHECKPOINT_SUPER_OPEN, FLAG_KEYS } from './art/props.ts'
import { Juice } from './juice.ts'
import { bakeSprites, WorldPainter, type WorldState } from './world.ts'

const MAP = parseLevel([...Array.from({ length: 6 }, () => '............'), '.S..C...f.F.', '############'])
const FLOOR = 7 * TILE
const PALETTE = paletteFor('test-leave-a-light')
/** The flag at column 8 (row 6) is the one the simulation would place at superCheckpoint. */
const SUPER = { x: 8 * TILE, y: FLOOR - TILE }
const RED_PX = MUSHROOM_MARK.join('').split('').filter((ch) => ch === 'r').length
const WHITE_PX = MUSHROOM_MARK.join('').split('').filter((ch) => ch === 'W').length

interface Blit { readonly name: string; readonly x: number; readonly y: number }
interface Fill { readonly x: number; readonly y: number; readonly w: number; readonly h: number; readonly style: string }
const names = new Map<unknown, string>()

function recorder(): { ctx: CanvasRenderingContext2D; blits: Blit[]; fills: Fill[] } {
  const blits: Blit[] = []
  const fills: Fill[] = []
  const pixels = (w: number, h: number): unknown => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h })
  const target: Record<string, unknown> = {
    fillStyle: '',
    globalAlpha: 1,
    fillRect: (x: number, y: number, w: number, h: number): void => {
      if (Number(target.globalAlpha) <= 0) return
      fills.push({ x, y, w, h, style: String(target.fillStyle) })
    },
    drawImage: (img: { height: number }, ...a: number[]): void => {
      blits.push({ name: names.get(img) ?? '', x: a.length > 4 ? a[4] : a[0], y: a.length > 4 ? a[5] : a[1] })
    },
    createImageData: pixels,
    getImageData: (_x: number, _y: number, w: number, h: number): unknown => pixels(w, h),
    createLinearGradient: () => ({ addColorStop: (): void => {} }),
    createRadialGradient: () => ({ addColorStop: (): void => {} }),
  }
  return { ctx: new Proxy(target, { get: (o, k) => (k in o ? o[k as string] : (): void => {}) }) as unknown as CanvasRenderingContext2D, blits, fills }
}

const KITS = {
  meadow: { name: 'windmill-meadows' },
  harbour: { name: 'brasswater-harbour' },
  prism: { name: 'prism-hollow' },
  tempest: { name: 'tempest-works' },
  crown: { name: 'crown-of-hours' },
} as const satisfies Record<string, ArtKit>
const painters = new Map<string, WorldPainter>()

beforeAll(() => {
  ;(globalThis as unknown as { document: unknown }).document = {
    createElement: () => ({ width: 0, height: 0, getContext: () => recorder().ctx }),
  }
  const sprites = bakeSprites(PALETTE)
  for (const [name, baked] of sprites.atlas) for (const img of [...baked.right, ...baked.left]) names.set(img, name)
  for (const [id, kit] of Object.entries(KITS)) painters.set(id, new WorldPainter(PALETTE, kit, sprites))
}, 30_000)

function draw(kit: keyof typeof KITS, over: Partial<WorldState> = {}): { blits: Blit[]; fills: Fill[] } {
  const sim = createSim(MAP, NO_ASSISTS, {})
  const { ctx, blits, fills } = recorder()
  painters.get(kit)!.draw(ctx, 192, 0, 0, {
    map: MAP, player: sim.player, prevX: 0, prevY: 0, echoes: [], enemies: [], mushrooms: [], switches: sim.switches, nimbus: sim.nimbus,
    props: sim.props, frames: 1000, usedBlocks: sim.usedBlocks, tick: 0, alpha: 1, power: 'small', invuln: 0, checkpointClaimed: true,
    respawnX: 5 * TILE, pose: 'idle', poseFrame: 0, facing: 1, juice: new Juice(), ...over,
  })
  return { blits, fills }
}

/** The mark's fillRect pixels in the box round the flag at column `col`, claimed or open. */
function markFills(kit: keyof typeof KITS, col: number, over: Partial<WorldState>, style: string): number {
  const { fills } = draw(kit, over)
  const left = col * TILE - 4
  const right = col * TILE + 40
  return fills.filter((f) => f.style === style && f.x >= left && f.x <= right && f.y >= FLOOR - 52 && f.y <= FLOOR).length
}

describe('the mushroom mark on the flag that makes Pip big', () => {
  it('the shared pennant’s marked masks carry the mark’s cap red and white; the plain masks carry neither', () => {
    const marks = (masks: readonly (readonly string[])[]): number => masks.flat().join('').split('').filter((ch) => ch === 'r' || ch === 'W').length
    expect(marks(CHECKPOINT_SUPER_OPEN)).toBeGreaterThan(0)
    expect(marks(CHECKPOINT_SUPER_CLAIMED)).toBeGreaterThan(0)
    expect(marks(CHECKPOINT_OPEN)).toBe(0)
    expect(marks(CHECKPOINT_CLAIMED)).toBe(0)
    expect(FLAG_KEYS.r).toBe('capRed')
    expect(FLAG_KEYS.W).toBe('white')
    expect(RED_PX).toBe(6)
    expect(WHITE_PX).toBe(2)
  })

  it.each(['meadow', 'harbour'] as const)('%s: the super flag is drawn with the marked pennant before and after claimed; the other flag stays plain', (kit) => {
    for (const claimed of [true, false]) {
      const over = { superCheckpoint: SUPER, checkpointClaimed: claimed, respawnX: claimed ? 9 * TILE : 0 }
      const { blits } = draw(kit, over)
      const at = (col: number): string[] => blits.filter((b) => /flag|checkpoint/.test(b.name) && b.x === col * TILE).map((b) => b.name)
      expect(new Set(at(8)), `${kit} super claimed=${claimed}`).toEqual(new Set([claimed ? 'checkpoint-super-claimed' : 'checkpoint-super-open']))
      expect(new Set(at(4)), `${kit} plain claimed=${claimed}`).toEqual(new Set([claimed ? 'checkpoint-claimed' : 'checkpoint-open']))
    }
  })

  it.each(['prism', 'tempest', 'crown'] as const)('%s: only the super flag wears the mark, before and after claimed, in cap red with its white spots', (kit) => {
    for (const claimed of [true, false]) {
      const over = { superCheckpoint: SUPER, checkpointClaimed: claimed, respawnX: claimed ? 9 * TILE : 0 }
      const plain = { ...over, superCheckpoint: null }
      // The mark is painted over the flag: exactly its pixels, only at the super flag.
      expect(markFills(kit, 8, over, PALETTE.capRed) - markFills(kit, 8, plain, PALETTE.capRed), `${kit} claimed=${claimed} cap`).toBe(RED_PX)
      expect(markFills(kit, 8, over, PALETTE.white) - markFills(kit, 8, plain, PALETTE.white), `${kit} claimed=${claimed} spots`).toBe(WHITE_PX)
      // The other flag is unchanged by the super flag standing beside it.
      expect(markFills(kit, 4, over, PALETTE.capRed), `${kit} claimed=${claimed} other`).toBe(markFills(kit, 4, plain, PALETTE.capRed))
      expect(markFills(kit, 4, over, PALETTE.white), `${kit} claimed=${claimed} other`).toBe(markFills(kit, 4, plain, PALETTE.white))
    }
  })
})
