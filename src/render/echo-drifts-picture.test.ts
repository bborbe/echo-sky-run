// The sign picture "drifts" (5-4 § 6 point 5): the Echo afloat on two short waves, distinct from every
// other picture on a room's sign, drawn at the sign's own board.

import { beforeAll, describe, expect, it } from 'vitest'
import { TILE } from '../physics/constants.ts'
import { createSim } from '../game/sim.ts'
import { parseLevel } from '../physics/tilemap.ts'
import type { EchoPicture } from '../game/echo-rooms.ts'
import { INK } from './art/palette.ts'
import { Juice } from './juice.ts'
import { WorldPainter, type WorldState } from './world.ts'

type Rect = { readonly x: number; readonly y: number; readonly w: number; readonly h: number; readonly style: string }
const rects: Rect[] = []

function context(): CanvasRenderingContext2D {
  const target: Record<string, unknown> = {
    fillStyle: '',
    fillRect: (x: number, y: number, w: number, h: number): void => {
      rects.push({ x, y, w, h, style: String(target.fillStyle) })
    },
    createLinearGradient: (): unknown => ({ addColorStop: (): void => {} }),
    createRadialGradient: (): unknown => ({ addColorStop: (): void => {} }),
    createImageData: (w: number, h: number): unknown => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    getImageData: (_x: number, _y: number, w: number, h: number): unknown => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
  }
  return new Proxy(target, { get: (o, key) => (key in o ? o[key as string] : (): void => {}) }) as unknown as CanvasRenderingContext2D
}

const MAP = parseLevel([
  '..........................',
  '..........................',
  '..........................',
  '..........................',
  '..........................',
  '..........................',
  '..........................',
  '..S.....................F.',
  '##########################',
])
const SIGN = { col: 3, row: 7 }

let painter: WorldPainter | null = null

/** Render one frame of a room with the given sign picture (and optionally a lamp) and return every filled rect. */
function pictureRects(picture: EchoPicture, lamp?: { readonly col: number; readonly row: number }): Rect[] {
  const sim = createSim(MAP, undefined, {
    echoRooms: [
      {
        echoes: 1,
        picture,
        sign: SIGN,
        won: [{ col: 0, row: 0, cols: 26, rows: 9 }],
        ...(lamp !== undefined ? { lamp } : {}),
      },
    ],
  })
  const state: WorldState = {
    map: sim.map,
    player: sim.player,
    prevX: sim.player.x,
    prevY: sim.player.y,
    echoes: sim.field.echoes,
    enemies: [],
    mushrooms: [],
    switches: sim.switches,
    nimbus: sim.nimbus,
    props: sim.props,
    frames: 0,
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
    echoesLeft: sim.echoesLeft,
    echoLimit: 1,
    echoRooms: sim.rules.echoRooms,
    echoFlashF: 0,
    echoRelightF: -1,
    echoRoom: 0,
  }
  painter ??= new WorldPainter(INK)
  rects.length = 0
  painter.draw(context(), 400, 0, 0, state)
  return [...rects]
}

describe('the sign picture "drifts"', () => {
  beforeAll(() => {
    ;(globalThis as unknown as { document: unknown }).document = {
      createElement: () => ({ width: 0, height: 0, getContext: () => context() }),
    }
  })

  it('is drawn on the sign board and is distinct from every other picture', () => {
    const pictures: EchoPicture[] = ['stands', 'moves', 'warps', 'rises', 'drifts']
    const drawn = pictures.map((p) => pictureRects(p).map((r) => `${r.x},${r.y},${r.w},${r.h},${r.style}`).join('|'))
    for (let i = 0; i < pictures.length; i++) {
      for (let j = i + 1; j < pictures.length; j++) {
        expect(drawn[i], `${pictures[i]} vs ${pictures[j]}`).not.toBe(drawn[j])
      }
    }
    // The picture sits on the board: 24 x 10 px under the ghost row, at the sign's own column.
    const boardW = 44
    const left = Math.round(SIGN.col * TILE + TILE / 2 - boardW / 2)
    const top = (SIGN.row + 1) * TILE - 6 - 28
    const px = left + Math.round((boardW - 24) / 2)
    const py = top + 15
    const drifts = pictureRects('drifts')
    const at = (x: number, y: number, w: number, h: number): Rect | undefined =>
      drifts.find((r) => r.x === px + x && r.y === py + y && r.w === w && r.h === h)
    expect(at(0, 8, 4, 1)?.style, 'left wave').toBe(INK.echoRim)
    expect(at(17, 8, 4, 1)?.style, 'right wave').toBe(INK.echoRim)
    expect(at(6, 3, 12, 3)?.style, 'the platform').toBe(INK.echoEdge)
  })

  it('is drawn on a lamp room’s sign too: the board and the drifts picture beside the lamp (5-4 step 4)', () => {
    // A lamp room's sign used to be skipped; 5-4's step 4 declares drifts and has a lamp, so its sign
    // must draw like any other.
    const LAMP = { col: 20, row: 8 }
    const withLamp = pictureRects('drifts', LAMP)
    const boardW = 44
    const left = Math.round(SIGN.col * TILE + TILE / 2 - boardW / 2)
    const top = (SIGN.row + 1) * TILE - 6 - 28
    const panel = withLamp.find((r) => r.x === left + 2 && r.y === top + 2 && r.w === boardW - 4 && r.h === 24)
    expect(panel?.style, 'the sign board is drawn in a lamp room').toBe(INK.panel)
    const px = left + Math.round((boardW - 24) / 2)
    const py = top + 15
    const at = (x: number, y: number, w: number, h: number): Rect | undefined =>
      withLamp.find((r) => r.x === px + x && r.y === py + y && r.w === w && r.h === h)
    expect(at(0, 8, 4, 1)?.style, 'left wave').toBe(INK.echoRim)
    expect(at(17, 8, 4, 1)?.style, 'right wave').toBe(INK.echoRim)
    expect(at(6, 3, 12, 3)?.style, 'the platform').toBe(INK.echoEdge)
  })

  it('turns: the Echo on a gear and the gate it opens, open — distinct from every other picture', () => {
    const pictures: EchoPicture[] = ['stands', 'moves', 'warps', 'rises', 'drifts', 'turns']
    const drawn = pictures.map((p) => pictureRects(p).map((r) => `${r.x},${r.y},${r.w},${r.h},${r.style}`).join('|'))
    expect(new Set(drawn).size, 'turns is its own picture').toBe(pictures.length)
    const boardW = 44
    const left = Math.round(SIGN.col * TILE + TILE / 2 - boardW / 2)
    const top = (SIGN.row + 1) * TILE - 6 - 28
    const px = left + Math.round((boardW - 24) / 2)
    const py = top + 15
    const turns = pictureRects('turns')
    const at = (x: number, y: number, w: number, h: number): Rect | undefined =>
      turns.find((r) => r.x === px + x && r.y === py + y && r.w === w && r.h === h)
    expect(at(1, 1, 12, 3)?.style, 'the Echo platform sitting on the gear').toBe(INK.echoEdge)
    expect(at(2, 6, 11, 2)?.style, 'the gear').toBe(INK.outline)
    expect(at(6, 6, 3, 2)?.style, 'its hub').toBe(INK.steel)
    expect(at(15, 0, 9, 2)?.style, 'the gate lintel').toBe(INK.outline)
    expect(at(19, 2, 1, 2)?.style, 'the shutter raised clear').toBe(INK.steel)
  })
})
