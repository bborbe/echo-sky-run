// The mushroom on the pole top of the flag that makes Pip big, baked into each world's own flag
// drawing (shared pennant for Worlds 1 and 2, cave flag for World 3, tempest flag for World 4,
// crown flag for World 5): the ? block's 16×16 mushroom in place of the knob, open and claimed,
// with the cloth unchanged and the plain flags untouched.
import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { NO_ASSISTS } from '../game/assists.ts'
import { createSim } from '../game/sim.ts'
import type { ArtKit } from '../levels/art-kit.ts'
import { TILE } from '../physics/constants.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { CAVE_FLAG_CLAIMED, CAVE_FLAG_OPEN, CAVE_FLAG_SUPER_CLAIMED, CAVE_FLAG_SUPER_OPEN } from './art/cave-flag.ts'
import { flagMask as crownFlagMask } from './art/crown-machines.ts'
import { paletteFor } from './art/palette.ts'
import { CHECKPOINT_CLAIMED, CHECKPOINT_OPEN, CHECKPOINT_SUPER_CLAIMED, CHECKPOINT_SUPER_OPEN, MUSHROOM, MUSHROOM_KEYS } from './art/props.ts'
import { flagCeilingBottom } from './super-flag.ts'
import { FLAG_GREW_F, Juice } from './juice.ts'
import { superFlagMask } from './crown-machines.ts'
import { bakeSprites, WorldPainter, type WorldState } from './world.ts'

const MAP = parseLevel([...Array.from({ length: 6 }, () => '............'), '.S..C...f.F.', '############'])
const FLOOR = 7 * TILE
const PALETTE = paletteFor('test-leave-a-light')
/** The flag at column 8 (row 6) is the one the simulation would place at superCheckpoint. */
const SUPER = { x: 8 * TILE, y: FLOOR - TILE }

interface Blit { readonly name: string; readonly x: number; readonly y: number; readonly h: number }
interface Fill { readonly x: number; readonly y: number; readonly w: number; readonly h: number; readonly style: string }
interface CreatedCanvas { readonly width: number; readonly height: number; readonly fills: Fill[] }
const names = new Map<unknown, string>()
let created: CreatedCanvas[] = []

function makeCanvas(): { canvas: { width: number; height: number; getContext: () => CanvasRenderingContext2D }; fills: Fill[] } {
  const fills: Fill[] = []
  const target: Record<string, unknown> = {
    fillStyle: '',
    globalAlpha: 1,
    fillRect: (x: number, y: number, w: number, h: number): void => {
      if (Number(target.globalAlpha) <= 0) return
      fills.push({ x, y, w, h, style: String(target.fillStyle) })
    },
    drawImage: (): void => {},
    createImageData: (w: number, h: number): unknown => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }),
    getImageData: (_x: number, _y: number, w: number, h: number): unknown => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }),
    createLinearGradient: () => ({ addColorStop: (): void => {} }),
    createRadialGradient: () => ({ addColorStop: (): void => {} }),
  }
  const canvas = {
    width: 0,
    height: 0,
    getContext: (): CanvasRenderingContext2D => {
      created.push({ width: canvas.width, height: canvas.height, fills })
      return new Proxy(target, { get: (o, k) => (k in o ? o[k as string] : (): void => {}) }) as unknown as CanvasRenderingContext2D
    },
  }
  return { canvas, fills }
}

function recorder(): { ctx: CanvasRenderingContext2D; blits: Blit[] } {
  const blits: Blit[] = []
  const target: Record<string, unknown> = {
    fillStyle: '',
    globalAlpha: 1,
    fillRect: (): void => {},
    drawImage: (img: { height: number }, ...a: number[]): void => {
      blits.push({ name: names.get(img) ?? '', x: a.length > 4 ? a[4] : a[0], y: a.length > 4 ? a[5] : a[1], h: a.length > 4 ? a[7] : img.height })
    },
    createImageData: (w: number, h: number): unknown => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }),
    getImageData: (_x: number, _y: number, w: number, h: number): unknown => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }),
    createLinearGradient: () => ({ addColorStop: (): void => {} }),
    createRadialGradient: () => ({ addColorStop: (): void => {} }),
  }
  return { ctx: new Proxy(target, { get: (o, k) => (k in o ? o[k as string] : (): void => {}) }) as unknown as CanvasRenderingContext2D, blits }
}

const KITS = {
  meadow: { name: 'windmill-meadows' },
  harbour: { name: 'brasswater-harbour' },
  prism: { name: 'prism-hollow' },
  tempest: { name: 'tempest-works' },
  crown: { name: 'crown-of-hours' },
} as const satisfies Record<string, ArtKit>
const painters = new Map<string, WorldPainter>()
let sprites: ReturnType<typeof bakeSprites>

beforeAll(() => {
  ;(globalThis as unknown as { document: unknown }).document = { createElement: () => makeCanvas().canvas }
  sprites = bakeSprites(PALETTE)
  for (const [name, baked] of sprites.atlas) for (const img of [...baked.right, ...baked.left]) names.set(img, name)
  for (const [id, kit] of Object.entries(KITS)) painters.set(id, new WorldPainter(PALETTE, kit, sprites))
}, 30_000)

/** A fresh painter for one look: its baked flag pictures are created again on the first draw. */
function freshPainter(kit: keyof typeof KITS): WorldPainter {
  const painter = new WorldPainter(PALETTE, KITS[kit], sprites)
  painters.set(kit, painter)
  return painter
}

beforeEach(() => {
  created = []
})

function draw(kit: keyof typeof KITS, over: Partial<WorldState> = {}): { blits: Blit[]; created: CreatedCanvas[] } {
  const sim = createSim(MAP, NO_ASSISTS, {})
  const { ctx, blits } = recorder()
  created = []
  painters.get(kit)!.draw(ctx, 192, 0, 0, {
    map: MAP, player: sim.player, prevX: 0, prevY: 0, echoes: [], enemies: [], mushrooms: [], switches: sim.switches, nimbus: sim.nimbus,
    props: sim.props, frames: 1000, usedBlocks: sim.usedBlocks, tick: 0, alpha: 1, power: 'small', invuln: 0, checkpointClaimed: true,
    respawnX: 5 * TILE, pose: 'idle', poseFrame: 0, facing: 1, juice: new Juice(), ...over,
  })
  return { blits, created }
}

/** The flag blits drawn at column `col` (the two parts of a cave flag count as one picture). */
function flagBlits(kit: keyof typeof KITS, col: number, over: Partial<WorldState>): Blit[] {
  return draw(kit, over).blits.filter((b) => /flag|checkpoint/.test(b.name) && b.x === col * TILE)
}

describe('the mushroom on the pole top is baked into the flag that makes Pip big', () => {
  it('the shared pennant’s super masks are the plain pennant with the ? block mushroom in place of the knob', () => {
    for (const [superMasks, plainMasks] of [
      [CHECKPOINT_SUPER_OPEN, CHECKPOINT_OPEN],
      [CHECKPOINT_SUPER_CLAIMED, CHECKPOINT_CLAIMED],
    ] as const) {
      for (const [i, mask] of superMasks.entries()) {
        expect(mask).toHaveLength(16 + plainMasks[i].length - 4)
        expect(mask.slice(0, 16)).toEqual([...MUSHROOM])
        // The cloth and pole below the knob are the plain flag's, row for row.
        expect(mask.slice(16)).toEqual(plainMasks[i].slice(4))
      }
    }
    for (const mask of [...CHECKPOINT_OPEN, ...CHECKPOINT_CLAIMED]) {
      expect(mask).toHaveLength(48)
      expect(mask.join('').split('').some((ch) => ch === 'r' || ch === 'W' || ch === 'k')).toBe(false)
    }
  })

  it('the cave flag’s super masks are the plain cave flag with the mushroom in place of the knob', () => {
    const top = MUSHROOM.map((row) => row.padEnd(CAVE_FLAG_OPEN[0].length, '.'))
    expect(CAVE_FLAG_SUPER_OPEN).toHaveLength(16 + CAVE_FLAG_OPEN.length - 5)
    expect(CAVE_FLAG_SUPER_OPEN.slice(0, 16)).toEqual(top)
    expect(CAVE_FLAG_SUPER_OPEN.slice(16)).toEqual(CAVE_FLAG_OPEN.slice(5))
    for (const [i, mask] of CAVE_FLAG_SUPER_CLAIMED.entries()) {
      expect(mask.slice(0, 16)).toEqual(top)
      expect(mask.slice(16)).toEqual(CAVE_FLAG_CLAIMED[i].slice(5))
    }
  })

  it('the crown flag’s super masks are the plain crown flag with the mushroom in place of the ball', () => {
    const crownChars = MUSHROOM.map((row) => row.replace(/r/g, 'A').replace(/W/g, 'H').replace(/w/g, 'V').replace(/k/g, 'X').padEnd(crownFlagMask(false, 0)[0].length, '.'))
    for (const claimed of [true, false]) {
      for (let step = 0; step < 4; step++) {
        const mask = superFlagMask(claimed, step)
        expect(mask).toHaveLength(16 + crownFlagMask(claimed, step).length - 7)
        expect(mask.slice(0, 16)).toEqual(crownChars)
        expect(mask.slice(16)).toEqual(crownFlagMask(claimed, step).slice(7))
      }
    }
  })

  it.each(['meadow', 'harbour'] as const)('%s: the super flag is drawn as the marked pennant, open and claimed; the plain flag stays plain', (kit) => {
    for (const claimed of [true, false]) {
      const over = { superCheckpoint: SUPER, checkpointClaimed: claimed, respawnX: claimed ? 9 * TILE : 0 }
      const superBlits = flagBlits(kit, 8, over)
      const plainBlits = flagBlits(kit, 4, over)
      expect(new Set(superBlits.map((b) => b.name)), `${kit} claimed=${claimed}`).toEqual(new Set([claimed ? 'checkpoint-super-claimed' : 'checkpoint-super-open']))
      expect(superBlits[0].h, 'the mushroom rises above the pennant').toBe(60)
      expect(new Set(plainBlits.map((b) => b.name))).toEqual(new Set([claimed ? 'checkpoint-claimed' : 'checkpoint-open']))
      expect(plainBlits[0].h).toBe(48)
    }
  })

  it('prism: the super cave flag is drawn with the mushroom baked in, open and claimed; the plain flag stays plain', () => {
    for (const claimed of [true, false]) {
      const over = { superCheckpoint: SUPER, checkpointClaimed: claimed, respawnX: claimed ? 9 * TILE : 0 }
      const superBlits = flagBlits('prism', 8, over)
      const plainBlits = flagBlits('prism', 4, over)
      expect(new Set(superBlits.map((b) => b.name)), `claimed=${claimed}`).toEqual(new Set([claimed ? 'cave-flag-super-claimed' : 'cave-flag-super-open']))
      expect(Math.min(...superBlits.map((b) => b.y))).toBe(FLOOR - 59)
      expect(new Set(plainBlits.map((b) => b.name))).toEqual(new Set([claimed ? 'cave-flag-claimed' : 'cave-flag-open']))
      expect(Math.min(...plainBlits.map((b) => b.y))).toBe(FLOOR - 48)
    }
  })

  it('tempest: the super flag picture is 57 tall with the mushroom painted in its top 16 rows, and the plain flag stays 48', () => {
    for (const claimed of [true, false]) {
      freshPainter('tempest')
      const over = { superCheckpoint: SUPER, checkpointClaimed: claimed, respawnX: claimed ? 9 * TILE : 0 }
      const superDraw = draw('tempest', over)
      const superFlagBlits = superDraw.blits.filter((b) => b.name === '' && b.x === 8 * TILE && b.y === FLOOR - 57)
      expect(superFlagBlits).toHaveLength(1)
      const superCanvas = superDraw.created.find((c) => c.width === 32 && c.height === 57)
      expect(superCanvas, 'the baked super picture').toBeDefined()
      const top = superCanvas!.fills.filter((f) => f.y < 16)
      expect(top.some((f) => f.style === PALETTE.capRed), 'mushroom cap red').toBe(true)
      expect(top.some((f) => f.style === PALETTE.white), 'mushroom spots').toBe(true)
      expect(top.every((f) => f.x >= 0 && f.x < 32)).toBe(true)
      const plainCanvas = superDraw.created.find((c) => c.width === 32 && c.height === 48)
      expect(plainCanvas, 'the baked plain picture').toBeDefined()
      expect(plainCanvas!.fills.some((f) => f.style === PALETTE.capRed)).toBe(false)
      const plainDraw = draw('tempest', { ...over, superCheckpoint: null })
      expect(plainDraw.blits.filter((b) => b.name === '' && b.x === 8 * TILE && b.y === FLOOR - 48)).toHaveLength(1)
    }
  })

  it('crown: the super flag picture is 59 tall with the mushroom baked in; the plain flag stays 50', () => {
    for (const claimed of [true, false]) {
      freshPainter('crown')
      const over = { superCheckpoint: SUPER, checkpointClaimed: claimed, respawnX: claimed ? 9 * TILE : 0 }
      const superDraw = draw('crown', over)
      expect(superDraw.blits.filter((b) => b.name === '' && b.x === 8 * TILE && b.y === FLOOR - 59)).toHaveLength(1)
      const superCanvas = superDraw.created.find((c) => c.width === 34 && c.height === 59)
      expect(superCanvas, 'the baked super picture').toBeDefined()
      expect(superCanvas!.fills.some((f) => f.style === PALETTE.capRed), 'mushroom cap red').toBe(true)
      expect(superCanvas!.fills.some((f) => f.style === PALETTE.white), 'mushroom spots').toBe(true)
      const plainCanvas = superDraw.created.find((c) => c.width === 34 && c.height === 50)
      expect(plainCanvas, 'the baked plain picture').toBeDefined()
      expect(plainCanvas!.fills.some((f) => f.style === PALETTE.capRed)).toBe(false)
      const plainDraw = draw('crown', { ...over, superCheckpoint: null })
      expect(plainDraw.blits.filter((b) => b.name === '' && b.x === 8 * TILE && b.y === FLOOR - 50)).toHaveLength(1)
    }
  })

  it('bakes the tempest and crown super pictures once and reuses them on later frames', () => {
    for (const kit of ['tempest', 'crown'] as const) {
      freshPainter(kit)
      const over = { superCheckpoint: SUPER, checkpointClaimed: true, respawnX: 9 * TILE }
      const sim = createSim(MAP, NO_ASSISTS, {})
      const state = (): WorldState => ({
        map: MAP, player: sim.player, prevX: 0, prevY: 0, echoes: [], enemies: [], mushrooms: [], switches: sim.switches, nimbus: sim.nimbus,
        props: sim.props, frames: 1000, usedBlocks: sim.usedBlocks, tick: 0, alpha: 1, power: 'small', invuln: 0,
        pose: 'idle', poseFrame: 0, facing: 1, juice: new Juice(), ...over,
      })
      const painter = painters.get(kit)!
      const first = recorder()
      created = []
      painter.draw(first.ctx, 192, 0, 0, state())
      const baked = created.length
      const second = recorder()
      painter.draw(second.ctx, 192, 0, 0, state())
      expect(created.length, `${kit} creates no new canvas on the next frame`).toBe(baked)
    }
  })

  it('the mushroom’s inks are real palette colours in every look', () => {
    for (const name of Object.values(MUSHROOM_KEYS)) expect(PALETTE[name], name).toBeTruthy()
  })

  it('shortens the pole under a ceiling that overlaps the mushroom, so the top stops at the ceiling bottom and the foot stays on the floor', () => {
    // A ceiling tile two rows above the flag cell: its bottom is the flag's plain top (FLOOR - 48).
    const ceilingRow = 6 - 3
    const rows = Array.from({ length: 8 }, (_, r) => {
      const row = Array.from({ length: 12 }, () => '.')
      if (r === 6) row[1] = 'S'
      if (r === 6) row[4] = 'C'
      if (r === 6) row[8] = 'f'
      if (r === 6) row[10] = 'F'
      if (r === ceilingRow) row[8] = '#'
      if (r === 7) row.fill('#')
      return row.join('')
    })
    const map = parseLevel(rows)
    expect(flagCeilingBottom(map, 8 * TILE, FLOOR - 60)).toBe(FLOOR - 48)
    const state = (extra: Partial<WorldState> = {}): WorldState => {
      const sim = createSim(map, NO_ASSISTS, {})
      return {
        map, player: sim.player, prevX: 0, prevY: 0, echoes: [], enemies: [], mushrooms: [], switches: sim.switches, nimbus: sim.nimbus,
        props: sim.props, frames: 1000, usedBlocks: sim.usedBlocks, tick: 0, alpha: 1, power: 'small', invuln: 0,
        checkpointClaimed: true, respawnX: 9 * TILE, superCheckpoint: SUPER, pose: 'idle', poseFrame: 0, facing: 1, juice: new Juice(), ...extra,
      }
    }
    const drawState = (kit: keyof typeof KITS, over: Partial<WorldState> = {}): Blit[] => {
      const { ctx, blits } = recorder()
      painters.get(kit)!.draw(ctx, 192, 0, 0, state(over))
      return blits
    }
    // Shared pennant: 60 -> 48 tall, top part 45 rows at FLOOR-48 and the 3-row foot at FLOOR-3.
    const meadow = drawState('meadow').filter((b) => /flag|checkpoint/.test(b.name) && b.x === 8 * TILE)
    expect(meadow.map((b) => [b.y, b.h])).toEqual([[FLOOR - 48, 45], [FLOOR - 3, 3]])
    // Cave flag: 59 -> 48 tall, top part 42 rows at FLOOR-48 and the 6-row foot at FLOOR-6.
    const prism = drawState('prism').filter((b) => b.name.startsWith('cave-flag-') && b.x === 8 * TILE)
    expect(prism.map((b) => [b.y, b.h])).toEqual([[FLOOR - 48, 42], [FLOOR - 6, 6]])
    // Tempest and crown: 57/59 -> 48 tall, foot 4 rows.
    expect(drawState('tempest').filter((b) => b.name === '' && b.x === 8 * TILE).map((b) => [b.y, b.h])).toEqual([[FLOOR - 48, 44], [FLOOR - 4, 4]])
    expect(drawState('crown').filter((b) => b.name === '' && b.x === 8 * TILE).map((b) => [b.y, b.h])).toEqual([[FLOOR - 48, 44], [FLOOR - 4, 4]])
  })

  it('shortens the tempest pole under a switchboard overlapping the mushroom', () => {
    const sim = createSim(MAP, NO_ASSISTS, {})
    const kit = { name: 'tempest-works', decor: [{ kind: 'board', col: 7.5, row: 2, tiles: 2 }] } as unknown as ArtKit
    const painter = new WorldPainter(PALETTE, kit, sprites)
    const { ctx, blits } = recorder()
    painter.draw(ctx, 192, 0, 0, {
      map: MAP, player: sim.player, prevX: 0, prevY: 0, echoes: [], enemies: [], mushrooms: [], switches: sim.switches, nimbus: sim.nimbus,
      props: sim.props, frames: 1000, usedBlocks: sim.usedBlocks, tick: 0, alpha: 1, power: 'small', invuln: 0, checkpointClaimed: true,
      respawnX: 9 * TILE, superCheckpoint: SUPER, pose: 'idle', poseFrame: 0, facing: 1, juice: new Juice(),
    })
    // Board bottom 64: the 57-tall picture is shortened to FLOOR - 64 = 48.
    expect(blits.filter((b) => b.name === '' && b.x === 8 * TILE).map((b) => [b.y, b.h])).toEqual([[FLOOR - 48, 44], [FLOOR - 4, 4]])
  })

  it('lifts FLAG MAKES YOU BIG above the super flag’s mushroom cap', () => {
    const sim = createSim(MAP, NO_ASSISTS, {})
    const juice = new Juice()
    juice.grewCue = FLAG_GREW_F - 3
    const { ctx } = recorder()
    const painter = new WorldPainter(PALETTE)
    painter.draw(ctx, 192, 0, 0, {
      map: MAP, player: { ...sim.player, x: 8 * TILE, y: FLOOR - 26, h: 26 }, prevX: 8 * TILE, prevY: FLOOR - 26,
      echoes: [], enemies: [], mushrooms: [], switches: sim.switches, nimbus: sim.nimbus, props: sim.props, frames: 1000, usedBlocks: sim.usedBlocks,
      tick: 0, alpha: 1, power: 'super', invuln: 0, checkpointClaimed: true, respawnX: 9 * TILE, superCheckpoint: SUPER,
      pose: 'idle', poseFrame: 0, facing: 1, juice,
    })
    const box = painter.grewCue()!
    // The bubble's bottom stays clear of the super flag's top (60 px over the floor).
    expect(box.y + box.h).toBeLessThanOrEqual(FLOOR - 60)
  })
})
