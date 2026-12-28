// What the signs, boards and machines now say: 5-2's sign keycaps and pictures, the ride board's marked
// lane, 2-4's departure keycaps, 4-1's side-wind board, 5-4's Chaser flash and the pendulum room's NO WARP
// HERE. Drawing and text only: every rule below is read off the simulation's own state, never changed by it.

import { beforeAll, describe, expect, it } from 'vitest'
import { WARP_HOLD_F } from '../echo/echo.ts'
import type { EchoRoomRule } from '../game/echo-rooms.ts'
import { createSim, simRoomWarp, stepSim, type SimState } from '../game/sim.ts'
import type { ArtKit, HarbourKit, TempestKit } from '../levels/art-kit.ts'
import { LEVEL_META as META_2_2, LEVEL_ROWS as ROWS_2_2 } from '../levels/level2-2.level.ts'
import { DOCK_ROW as DOCK_ROW_2_4, LEVEL_META as META_2_4 } from '../levels/level2-4.level.ts'
import { LEVEL_META as META_2_B, LEVEL_ROWS as ROWS_2_B } from '../levels/level2-B.level.ts'
import { GROUND as GROUND_4_1, LEVEL_META as META_4_1 } from '../levels/level4-1.level.ts'
import { profileRules } from '../levels/level-rules.ts'
import { LEVEL_META as META_5_2, ROOM_5_2_COLS as C52 } from '../levels/test/test-5-2.level.ts'
import { LEVEL_META as META_5_4, LEVEL_ROWS as ROWS_5_4 } from '../levels/test/test-5-4.level.ts'
import { LEVEL_META as LIVE_5_4 } from '../levels/level5-4.level.ts'
import { TILE } from '../physics/constants.ts'
import { NO_INPUT } from '../physics/player.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { INK } from './art/palette.ts'
import { textWidth } from './art/font.ts'
import { warpOffCueShown } from './cue-facts.ts'
import { Juice, NO_WARP_TEXT } from './juice.ts'
import { worldStateOf } from './preview.ts'
import { AIR_INK, WIND_BOARD_H, WIND_BOARD_W, drawWindBoard } from './tempest-draw.ts'
import { WorldPainter, type BoardArt, type BoardPaint, type WorldState } from './world.ts'

type Rect = { readonly x: number; readonly y: number; readonly w: number; readonly h: number; readonly style: string; readonly alpha: number }
type Draw = { readonly img: unknown; readonly args: readonly number[] }
type Arc = { readonly x: number; readonly y: number; readonly r: number; readonly style: string }

/** What one draw painted: every filled rect, every drawImage and every stroked arc, in order. */
interface Painted {
  readonly rects: readonly Rect[]
  readonly draws: readonly Draw[]
  readonly arcs: readonly Arc[]
}

/** A 2d context that records the three calls the assertions read and ignores the rest. */
function recorder(): { ctx: CanvasRenderingContext2D; painted: () => Painted } {
  const rects: Rect[] = []
  const draws: Draw[] = []
  const arcs: Arc[] = []
  let lastArc: { x: number; y: number; r: number } | null = null
  const target: Record<string, unknown> = {
    fillStyle: '',
    strokeStyle: '',
    globalAlpha: 1,
    lineWidth: 1,
    save: (): void => {},
    restore: (): void => {},
    beginPath: (): void => {
      lastArc = null
    },
    arc: (x: number, y: number, r: number): void => {
      lastArc = { x, y, r }
    },
    stroke: (): void => {
      if (lastArc !== null) arcs.push({ ...lastArc, style: String(target.strokeStyle) })
    },
    fill: (): void => {},
    fillRect: (x: number, y: number, w: number, h: number): void => {
      rects.push({ x, y, w, h, style: String(target.fillStyle), alpha: Number(target.globalAlpha ?? 1) })
    },
    drawImage: (img: unknown, ...args: number[]): void => {
      draws.push({ img, args })
    },
    createLinearGradient: (): unknown => ({ addColorStop: (): void => {} }),
    createRadialGradient: (): unknown => ({ addColorStop: (): void => {} }),
    createImageData: (w: number, h: number): unknown => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    getImageData: (_x: number, _y: number, w: number, h: number): unknown => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
  }
  const ctx = new Proxy(target, {
    get: (o, key) => (key in o ? o[key as string] : (): void => {}),
    set: (o, key, value) => {
      o[key as string] = value
      return true
    },
  }) as unknown as CanvasRenderingContext2D
  return { ctx, painted: () => ({ rects: [...rects], draws: [...draws], arcs: [...arcs] }) }
}

/** A context for the canvases the painter bakes sprites into: nothing it paints is recorded. */
function silentContext(): CanvasRenderingContext2D {
  const target: Record<string, unknown> = {
    fillStyle: '',
    strokeStyle: '',
    globalAlpha: 1,
    lineWidth: 1,
    save: (): void => {},
    restore: (): void => {},
    beginPath: (): void => {},
    closePath: (): void => {},
    arc: (): void => {},
    stroke: (): void => {},
    fill: (): void => {},
    moveTo: (): void => {},
    lineTo: (): void => {},
    rect: (): void => {},
    clip: (): void => {},
    translate: (): void => {},
    scale: (): void => {},
    rotate: (): void => {},
    fillRect: (): void => {},
    clearRect: (): void => {},
    strokeRect: (): void => {},
    drawImage: (): void => {},
    putImageData: (): void => {},
    createLinearGradient: (): unknown => ({ addColorStop: (): void => {} }),
    createRadialGradient: (): unknown => ({ addColorStop: (): void => {} }),
    createImageData: (w: number, h: number): unknown => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    getImageData: (_x: number, _y: number, w: number, h: number): unknown => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    measureText: (): unknown => ({ width: 0 }),
  }
  return new Proxy(target, {
    get: (o, key) => (key in o ? o[key as string] : (): void => {}),
    set: (o, key, value) => {
      o[key as string] = value
      return true
    },
  }) as unknown as CanvasRenderingContext2D
}

class StubCanvas {
  width = 0
  height = 0
  getContext(): CanvasRenderingContext2D {
    return silentContext()
  }
}

beforeAll(() => {
  ;(globalThis as unknown as { document: unknown }).document = { createElement: (): StubCanvas => new StubCanvas() }
})

const has = (p: Painted, r: { x: number; y: number; w: number; h: number; style?: string }): boolean =>
  p.rects.some((q) => q.x === r.x && q.y === r.y && q.w === r.w && q.h === r.h && (r.style === undefined || q.style === r.style))

// ---------------------------------------------------------------------------------------------------
// The Echo sign: the keycap and the picture (5-2)
// ---------------------------------------------------------------------------------------------------

const SIGN_MAP = parseLevel([
  '..........................',
  '..........................',
  '..........................',
  '..........................',
  '..........................',
  '..........................',
  '..........................',
  '.S......................F.',
  '##########################',
])
const SIGN_CELL = { col: 3, row: 7 }
/** The sign's board top: the ground under its cell, 6 px of post, 28 px of board. */
const SIGN_TOP = (SIGN_CELL.row + 1) * TILE - 6 - 28
const SIGN_CELL_X = SIGN_CELL.col * TILE + TILE / 2

function signPainted(room: Partial<EchoRoomRule> & { picture: EchoRoomRule['picture'] }, state: Partial<WorldState> = {}): Painted {
  const rule: EchoRoomRule = {
    echoes: 1,
    sign: SIGN_CELL,
    won: [{ col: 0, row: 0, cols: 26, rows: 9 }],
    ...room,
  }
  const sim = createSim(SIGN_MAP, undefined, { echoRooms: [rule] })
  const r = recorder()
  const painter = new WorldPainter(INK)
  painter.draw(r.ctx, 400, 0, 0, {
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
    echoRooms: sim.rules.echoRooms,
    echoRoom: 0,
    ...state,
  })
  return r.painted()
}

describe('the Echo sign of 5-2: the keycap says which key, the picture says what the Echo does', () => {
  it('shows C as a keycap in the top row and keeps the 44 px board’s right edge', () => {
    const p = signPainted({ echoes: 1, picture: 'stands', key: 'echo' })
    const left = SIGN_CELL_X + 22 - 44
    expect(has(p, { x: left, y: SIGN_TOP, w: 44, h: 28, style: INK.outline }), 'the 44 px board').toBe(true)
    expect(has(p, { x: left + 2, y: SIGN_TOP + 2, w: 40, h: 24, style: INK.panel })).toBe(true)
    // The keycap: 15 px wide (C is 5 px, plus 6, at least 15), 13 px tall, in the top row of the board.
    const kx = left + Math.round((44 - 15) / 2)
    expect(has(p, { x: kx, y: SIGN_TOP + 2, w: 15, h: 13, style: '#4A5878' }), 'the keycap rim').toBe(true)
    expect(has(p, { x: kx + 1, y: SIGN_TOP + 3, w: 13, h: 10, style: '#FFFFFF' }), 'the keycap face').toBe(true)
    // One glyph, the C, centred on the keycap; the picture below it, at the same place as a ghost-row sign.
    const glyphs = p.draws.filter((d) => d.args.length === 2 && d.args[1] === SIGN_TOP + 4)
    expect(glyphs).toHaveLength(1)
    expect(glyphs[0]!.args[0]).toBe(kx + Math.floor((15 - textWidth('C')) / 2))
    const px = left + Math.round((44 - 24) / 2)
    expect(has(p, { x: px + 6, y: SIGN_TOP + 15 + 7, w: 12, h: 3, style: INK.echoEdge }), 'the stands platform').toBe(true)
  })

  it('shows SHIFT+C for the flying Echo as one wider keycap: the board grows left only, its right edge stays', () => {
    const p = signPainted({ echoes: 1, picture: 'moves', key: 'run-echo' })
    const label = 'SHIFT+C'
    const keyW = Math.max(15, textWidth(label) + 6)
    const boardW = Math.max(44, keyW + 8, 24 + 4)
    const left = SIGN_CELL_X + 22 - boardW
    expect([keyW, boardW]).toEqual([47, 55])
    expect(left).toBe(SIGN_CELL_X + 22 - 55)
    expect(has(p, { x: left, y: SIGN_TOP, w: 55, h: 28, style: INK.outline }), 'the wider board').toBe(true)
    // The right edge is the 44 px board's right edge: it grows to the left only.
    expect(left + boardW).toBe(SIGN_CELL_X + 22)
    const kx = left + Math.round((boardW - keyW) / 2)
    expect(has(p, { x: kx, y: SIGN_TOP + 2, w: 47, h: 13, style: '#4A5878' })).toBe(true)
    expect(has(p, { x: kx + 1, y: SIGN_TOP + 3, w: 45, h: 10, style: '#FFFFFF' })).toBe(true)
    const glyphs = p.draws.filter((d) => d.args.length === 2 && d.args[1] === SIGN_TOP + 4)
    expect(glyphs).toHaveLength(7)
    expect(glyphs[0]!.args[0]).toBe(kx + Math.floor((47 - textWidth(label)) / 2))
    for (let i = 1; i < glyphs.length; i++) expect(glyphs[i]!.args[0] - glyphs[i - 1]!.args[0]).toBe(6)
  })

  it('reads the key names from the game’s own key state, so a rebound run key moves the keycap and the board', () => {
    const p = signPainted({ echoes: 1, picture: 'moves', key: 'run-echo' }, { echoKey: 'C', runKey: 'CTRL' })
    const label = 'CTRL+C'
    const keyW = Math.max(15, textWidth(label) + 6)
    const boardW = Math.max(44, keyW + 8, 28)
    const left = SIGN_CELL_X + 22 - boardW
    expect([textWidth(label), keyW, boardW]).toEqual([35, 41, 49])
    expect(has(p, { x: left, y: SIGN_TOP, w: 49, h: 28, style: INK.outline })).toBe(true)
    const glyphs = p.draws.filter((d) => d.args.length === 2 && d.args[1] === SIGN_TOP + 4)
    expect(glyphs).toHaveLength(6)
  })

  it('draws the slow Echo with one short tick, the fast Echo with two speed lines, and the thrown Echo mirrored left', () => {
    const slow = signPainted({ echoes: 1, picture: 'movesSlow', key: 'echo' })
    const fast = signPainted({ echoes: 1, picture: 'moves', key: 'echo' })
    const thrown = signPainted({ echoes: 1, picture: 'movesLeft', key: 'echo' })
    const left = SIGN_CELL_X + 22 - 44
    const px = left + Math.round((44 - 24) / 2)
    const py = SIGN_TOP + 15
    // Slow: one 3 px tick at the platform's left, and no speed lines.
    expect(has(slow, { x: px + 0, y: py + 5, w: 3, h: 1, style: INK.echoRim })).toBe(true)
    expect(has(slow, { x: px + 0, y: py + 3, w: 4, h: 1, style: INK.echoRim })).toBe(false)
    expect(has(slow, { x: px + 3, y: py + 7, w: 10, h: 3, style: INK.echoEdge }), 'the short platform').toBe(true)
    // Fast: two speed lines behind it.
    expect(has(fast, { x: px + 0, y: py + 3, w: 4, h: 1, style: INK.echoRim })).toBe(true)
    expect(has(fast, { x: px + 0, y: py + 6, w: 5, h: 1, style: INK.echoRim })).toBe(true)
    // Thrown: the platform sits on the right, the speed lines trail to the right and the arrowhead points left.
    expect(has(thrown, { x: px + 11, y: py + 7, w: 10, h: 3, style: INK.echoEdge }), 'the mirrored platform').toBe(true)
    expect(has(thrown, { x: px + 20, y: py + 3, w: 4, h: 1, style: INK.echoRim })).toBe(true)
    expect(has(thrown, { x: px + 7, y: py + 2, w: 2, h: 7, style: INK.echoRim }), 'the left arrowhead').toBe(true)
    // And the three are plainly different pictures.
    const sig = (p: Painted): string => p.rects.map((r) => `${r.x},${r.y},${r.w},${r.h},${r.style}`).join('|')
    expect(new Set([sig(slow), sig(fast), sig(thrown)]).size).toBe(3)
  })

  it('draws the crossing’s crates with no key and no platform: Pip on crate one, an arrow, crate two, water below', () => {
    const p = signPainted({ echoes: 0, picture: 'crates' })
    const left = SIGN_CELL_X - 22
    const bx = left + 4
    const by = SIGN_TOP + 4
    // The board stays the plain 44 px one, and carries no keycap.
    expect(has(p, { x: left, y: SIGN_TOP, w: 44, h: 28, style: INK.outline })).toBe(true)
    expect(p.rects.some((r) => r.style === '#4A5878'), 'no keycap rim').toBe(false)
    // Crate one, Pip on top, crate two, the arrow across the gap and the water line below.
    expect(has(p, { x: bx + 0, y: by + 13, w: 14, h: 8, style: INK.outline }), 'crate one').toBe(true)
    expect(has(p, { x: bx + 22, y: by + 9, w: 14, h: 12, style: INK.outline }), 'crate two').toBe(true)
    expect(has(p, { x: bx + 3, y: by + 3, w: 8, h: 8, style: INK.fur }), 'Pip’s face on crate one').toBe(true)
    expect(has(p, { x: bx + 14, y: by + 6, w: 6, h: 2, style: INK.echoRim }), 'the arrow across the gap').toBe(true)
    expect(has(p, { x: bx + 14, y: by + 18, w: 8, h: 2, style: '#4FA9CC' }), 'the water line').toBe(true)
    // No Echo platform anywhere on the crossing's board.
    const board = p.rects.filter((r) => r.x >= left && r.x + r.w <= left + 44 && r.y >= SIGN_TOP && r.y + r.h <= SIGN_TOP + 28)
    expect(board.some((r) => r.style === INK.echoEdge)).toBe(false)
  })

  it('stands the throw’s sign at 256 clear of the lamp at 259 and the flag at 261, and keeps every 5-2 sign’s right edge', () => {
    const rooms = META_5_2.echoRooms
    expect(rooms.map((r) => r.picture)).toEqual(['stands', 'movesSlow', 'crates', 'stands', 'stands', 'moves', 'moves', 'movesLeft'])
    expect(rooms.map((r) => ('key' in r ? r.key : null))).toEqual(['echo', 'echo', null, 'echo', 'echo', 'run-echo', 'run-echo', 'echo'])
    expect(rooms[7]!.sign).toEqual({ col: C52.sign4b.col, row: 14 })
    expect(C52.sign4b.col).toBe(C52.lamp4b.col - 3)
    expect(C52.checkpoint4.col).toBe(C52.lamp4b.col + 2)
    for (const room of rooms) {
      const key = 'key' in room ? room.key : undefined
      const keyLabel = key === undefined ? null : key === 'run-echo' ? 'SHIFT+C' : 'C'
      const keyW = keyLabel === null ? 0 : Math.max(15, textWidth(keyLabel) + 6)
      const picW = 24
      const ghosts = room.echoes ?? 0
      const rowW = ghosts > 0 ? ghosts * 10 + (ghosts - 1) * 2 : 0
      const boardW = keyLabel === null ? Math.max(44, rowW + 8, picW + 4) : Math.max(44, keyW + 8, picW + 4)
      const cellX = room.sign.col * TILE + TILE / 2
      const right = keyLabel === null ? Math.round(cellX - boardW / 2) + boardW : cellX + 22
      // Every 5-2 sign keeps the 44 px board's right edge, cellX + 22: a keycap board grows to the left only.
      expect(right, `room at col ${room.sign.col}`).toBe(cellX + 22)
    }
    // The throw's board at 256: 44 wide (key C), its right edge clear of the lamp image and the flag.
    const throwRoom = rooms[7]!
    const cellX = throwRoom.sign.col * TILE + TILE / 2
    const boardRight = cellX + 22
    const lampLeft = C52.lamp4b.col * TILE - 4 // the lamp mask is 24 wide, centred on its tile
    expect(boardRight).toBeLessThan(lampLeft)
    expect(lampLeft - boardRight).toBeGreaterThanOrEqual(10)
    expect(boardRight).toBeLessThan(C52.checkpoint4.col * TILE)
    // The crossing's board is the plain 44 px one, no key.
    expect('key' in rooms[2]!).toBe(false)
    expect(rooms[2]!.picture).toBe('crates')
  })
})

// ---------------------------------------------------------------------------------------------------
// The ride board's marked lane (2-2, 2-4, 2-B)
// ---------------------------------------------------------------------------------------------------

const RIDE_MAP = parseLevel([
  '..............',
  '..............',
  '..............',
  '..............',
  '..............',
  '..............',
  '..............',
  '.S.....i....F.',
  '##############',
])

function ridePainted(rideMarks: HarbourKit['rideMarks']): Painted {
  const kit = { name: 'brasswater-harbour', board: 'ride', ...(rideMarks !== undefined ? { rideMarks } : {}) } as unknown as ArtKit
  const sim = createSim(RIDE_MAP)
  const r = recorder()
  new WorldPainter(INK, kit).draw(r.ctx, 480, 0, 0, {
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
    juice: worldStateOf(sim, sim.player.x, sim.player.y).juice,
  })
  return r.painted()
}

describe('the ride board marks the lane that does the job', () => {
  it('marks 2-2’s board slow, 2-4’s fast, and 2-B’s first slow and second fast', () => {
    expect((META_2_2.artKit as HarbourKit).rideMarks).toEqual([{ col: 146, lane: 'slow' }])
    expect((META_2_4.artKit as HarbourKit).rideMarks).toEqual([{ col: 125, lane: 'fast' }])
    expect((META_2_B.artKit as HarbourKit).rideMarks).toEqual([{ col: 66, lane: 'slow' }, { col: 119, lane: 'fast' }])
    // Each mark stands on a board tile of its own level.
    expect(ROWS_2_2.some((row) => row[146] === 'i')).toBe(true)
    expect(ROWS_2_B.some((row) => row[66] === 'i' && row[119] === 'i')).toBe(true)
  })

  it('frames the slow lane (the top one) and dims the bottom one; the fast lane is the bottom one', () => {
    // The board before the pit stands at col 7, row 7: cell x 112, floor 128; 140 x 63 with C and SHIFT.
    const cellX = 7 * TILE
    const boardW = 140
    const boardH = 63
    const x = Math.round(cellX + TILE / 2 - boardW / 2)
    const y = 8 * TILE - 9 - boardH
    const top = { x: x + 3, y: y + 3, w: boardW - 6, h: 28 }
    const bottom = { x: x + 3, y: y + 3 + 28, w: boardW - 6, h: 28 }
    const DIM = '#1A1330'
    const GOLD = '#FFD873'
    const slow = ridePainted([{ col: 7, lane: 'slow' }])
    const fast = ridePainted([{ col: 7, lane: 'fast' }])
    const plain = ridePainted(undefined)
    // No mark: the board is drawn as before, with neither the dim nor the gold frame.
    expect(plain.rects.some((r) => r.style === DIM || r.style === GOLD)).toBe(false)
    // Slow: the top lane is framed in gold with a 2 px border, the bottom lane is dimmed.
    const slowDim = slow.rects.find((r) => r.style === DIM)
    expect(slowDim).toMatchObject({ ...bottom, alpha: 0.55 })
    expect(has(slow, { ...top, h: 2, style: GOLD }), 'the gold frame’s top edge').toBe(true)
    expect(has(slow, { x: top.x, y: top.y + top.h - 2, w: top.w, h: 2, style: GOLD }), 'the gold frame’s foot').toBe(true)
    expect(has(slow, { x: top.x, y: top.y, w: 2, h: top.h, style: GOLD })).toBe(true)
    expect(has(slow, { x: top.x + top.w - 2, y: top.y, w: 2, h: top.h, style: GOLD })).toBe(true)
    // Fast: the bottom lane is framed, the top lane is dimmed.
    const fastDim = fast.rects.find((r) => r.style === DIM)
    expect(fastDim).toMatchObject({ ...top, alpha: 0.55 })
    expect(has(fast, { ...bottom, h: 2, style: GOLD }), 'the gold frame’s top edge').toBe(true)
    expect(has(fast, { x: bottom.x, y: bottom.y + bottom.h - 2, w: bottom.w, h: 2, style: GOLD })).toBe(true)
  })
})

// ---------------------------------------------------------------------------------------------------
// 2-4's departure boards: SHIFT and C as two keycaps in the sky at the top left
// ---------------------------------------------------------------------------------------------------

describe('the departure boards of 2-4 show SHIFT and C in the sky at the top left', () => {
  it('draws both keycaps on both boards, clear of the ship and the frame', () => {
    const kit = META_2_4.artKit as HarbourKit
    expect(kit.departureBoards).toEqual([
      { col: 178, floorRow: DOCK_ROW_2_4, post: 52 },
      { col: 217.3, floorRow: DOCK_ROW_2_4 },
    ])
    const sim = createSim(RIDE_MAP)
    const r = recorder()
    new WorldPainter(INK, kit).draw(r.ctx, 800, 178 * TILE, 0, worldStateOf(sim, sim.player.x, sim.player.y))
    const p = r.painted()
    const DEPART_W = 138
    const DEPART_H = 70
    const caps = [37, 17] // max(17, textWidth('SHIFT')+8) and max(17, textWidth('C')+8)
    for (const board of kit.departureBoards!) {
      const x = Math.round(board.col * TILE)
      const y = board.floorRow * TILE - (board.post ?? 9) - DEPART_H
      expect(x).toBeGreaterThanOrEqual(178 * TILE)
      expect(x + DEPART_W).toBeLessThanOrEqual(178 * TILE + 800)
      const kx1 = x + 6
      const kx2 = kx1 + caps[0]! + 3
      // The rim, the white face and the side of each keycap, both in the top-left sky of the board.
      expect(has(p, { x: kx1, y: y + 6, w: 37, h: 17, style: '#4A5878' }), `board ${board.col}: SHIFT rim`).toBe(true)
      expect(has(p, { x: kx1 + 1, y: y + 7, w: 35, h: 12, style: '#FFFFFF' }), `board ${board.col}: SHIFT face`).toBe(true)
      expect(has(p, { x: kx2, y: y + 6, w: 17, h: 17, style: '#4A5878' }), `board ${board.col}: C rim`).toBe(true)
      expect(has(p, { x: kx2 + 1, y: y + 7, w: 15, h: 12, style: '#FFFFFF' }), `board ${board.col}: C face`).toBe(true)
      // Both keycaps sit inside the face of the board: clear of the frame on every side.
      expect(kx1).toBeGreaterThan(x + 3)
      expect(kx2 + 17).toBeLessThan(x + DEPART_W - 3)
      expect(y + 6 + 17).toBeLessThan(y + DEPART_H - 3)
    }
  })
})

// ---------------------------------------------------------------------------------------------------
// 4-1's side-wind board
// ---------------------------------------------------------------------------------------------------

describe('the side-wind board of 4-1: all of Pip in his jump sprite, pushed by the hall’s own arrows', () => {
  const PAINT = { post: '#101010', postLit: '#202020', face: '#303030', seam: '#404040', keySide: '#505050', arrow: '#606060' } as unknown as BoardPaint
  const leap = { width: 16, height: 16 } as HTMLCanvasElement
  const ART = { leap, ride: leap, ghost: leap, platform: leap, glyph: () => leap } as unknown as BoardArt

  it('stands on the hall floor at col 88, below the fan air and clear of the updraft', () => {
    const kit = META_4_1.artKit as TempestKit
    expect(kit.windBoards).toEqual([{ col: 88, floorRow: GROUND_4_1 }])
    const x = 88 * TILE
    const base = GROUND_4_1 * TILE
    const top = base - 9 - WIND_BOARD_H
    expect([WIND_BOARD_W, WIND_BOARD_H]).toEqual([52, 32])
    // On the floor (its posts reach the ground line) and below the hall's fan air (rows 28..29).
    expect(top + WIND_BOARD_H + 9).toBe(base)
    expect(top).toBeGreaterThan((GROUND_4_1 - 7) * TILE)
    // Left of the updraft (cols 97..99) and of the hall's standing spot.
    expect(x + WIND_BOARD_W).toBeLessThan(97 * TILE)
  })

  it('draws two of the hall’s wind arrows clearly apart, in the hall’s own air ink, and the whole leap sprite', () => {
    const r = recorder()
    drawWindBoard(r.ctx, 0, 200, ART, null, PAINT)
    const p = r.painted()
    const y = 200 - 9 - WIND_BOARD_H
    // The frame and its posts.
    expect(has(p, { x: 0, y, w: 52, h: 32, style: PAINT.post })).toBe(true)
    expect(has(p, { x: 12, y: y - 3, w: 4, h: 32 + 9 + 3, style: PAINT.post })).toBe(true)
    expect(has(p, { x: 52 - 16, y: y - 3, w: 4, h: 32 + 9 + 3, style: PAINT.post })).toBe(true)
    // The arrows are the hall's own: AIR_INK, in two bands with a gap between them.
    const ink = p.rects.filter((q) => q.style === AIR_INK)
    const ys = [...new Set(ink.map((q) => q.y))].sort((a, b) => a - b)
    expect(ys.length).toBeGreaterThan(6)
    // Split the bands at the widest jump between the rows of ink: the gap between the two arrows.
    let split = -1
    let widest = 0
    for (let i = 1; i < ys.length; i++) {
      if (ys[i]! - ys[i - 1]! > widest) {
        widest = ys[i]! - ys[i - 1]!
        split = i
      }
    }
    expect(split, 'two arrows').toBeGreaterThan(0)
    const secondMin = ys[split]!
    const firstBottom = Math.max(...ink.filter((q) => q.y < secondMin).map((q) => q.y + q.h))
    expect(secondMin - firstBottom, 'rows of face between the two arrows').toBeGreaterThanOrEqual(3)
    // Every ink row lies inside the board's face.
    for (const q of ink) {
      expect(q.y).toBeGreaterThanOrEqual(y + 3)
      expect(q.y + q.h).toBeLessThanOrEqual(y + 29)
      expect(q.x).toBeGreaterThanOrEqual(3)
      expect(q.x + q.w).toBeLessThanOrEqual(49)
    }
    // The whole small jump sprite, at the right, drawn as one image (no source crop).
    const jumps = p.draws.filter((d) => d.img === leap)
    expect(jumps).toHaveLength(1)
    expect(jumps[0]!.args).toEqual([52 - 16 - 4, y + Math.round((32 - 16) / 2)])
  })
})

// ---------------------------------------------------------------------------------------------------
// 5-4's Chaser: eyes blue on the ghost, one short flash on the turn
// ---------------------------------------------------------------------------------------------------

describe('the Chaser of 5-4 step 3b turns his eyes Echo blue when both lamps are dark, with one short flash', () => {
  const map = parseLevel(ROWS_5_4)
  const rules = profileRules(META_5_4)
  const kit = LIVE_5_4.artKit

  function chaserFrame(painter: WorldPainter, sim: SimState, chaser: { x: number; y: number; w: number; h: number }): Painted {
    const r = recorder()
    painter.draw(r.ctx, 480, 1720, 300, worldStateOf(sim, sim.player.x, sim.player.y))
    const cx = chaser.x + chaser.w / 2
    const cy = chaser.y + chaser.h / 2
    const p = r.painted()
    // The flash is the only Echo-blue arc and the only 2 x 2 Echo-blue sparks around this Chaser.
    const near = (x: number, y: number): boolean => Math.abs(x - cx) <= 24 && Math.abs(y - cy) <= 24
    return {
      rects: p.rects.filter((q) => q.style === INK.echoRim && near(q.x, q.y)),
      draws: p.draws,
      arcs: p.arcs.filter((a) => a.style === INK.echoRim && Math.hypot(a.x - cx, a.y - cy) <= 1),
    }
  }

  it('flashes once when his prey turns to the ghost, and not again while he keeps to it', () => {
    const sim = createSim(map, undefined, rules)
    const chaser = sim.enemies.enemies.find((e) => e.kind === 'royal-chaser' && Math.round(e.x / TILE) >= 100)
    expect(chaser, 'the Chaser of step 3b').toBeDefined()
    const painter = new WorldPainter(INK, kit)
    // While at least one lamp burns he follows Pip: no flash, no Echo-blue sparks.
    chaser!.chaserPrey = 'pip'
    const before = chaserFrame(painter, sim, chaser!)
    expect(before.arcs).toEqual([])
    expect(before.rects.filter((q) => q.w === 2 && q.h === 2)).toEqual([])
    // Both lamps dark: his prey turns to the ghost, and the flash starts on that frame.
    chaser!.chaserPrey = 'ghost'
    const rings: number[] = []
    let sparks = 0
    for (let f = 0; f < 16; f++) {
      const p = chaserFrame(painter, sim, chaser!)
      if (p.arcs.length === 0) continue
      expect(p.arcs.length, `frame ${f}: one ring`).toBe(1)
      rings.push(p.arcs[0]!.r)
      sparks += p.rects.filter((q) => q.w === 2 && q.h === 2).length
    }
    // 14 frames of flash: the ring starts at 11 px and spreads to just under 20, the sparks ride it out.
    expect(rings).toHaveLength(14)
    expect(rings.map((r) => Math.round(r))).toEqual([11, 12, 12, 13, 14, 14, 15, 16, 16, 17, 17, 18, 19, 19])
    expect(sparks).toBe(14 * 5)
    // He keeps to the ghost: the blue eyes stay (the mask's own inks) but the flash does not come again.
    const after = chaserFrame(painter, sim, chaser!)
    expect(after.arcs).toEqual([])
    expect(after.rects.filter((q) => q.w === 2 && q.h === 2)).toEqual([])
    // Back to Pip and to the ghost again: a new turn, a new flash, once.
    chaser!.chaserPrey = 'pip'
    expect(chaserFrame(painter, sim, chaser!).arcs).toEqual([])
    chaser!.chaserPrey = 'ghost'
    expect(chaserFrame(painter, sim, chaser!).arcs).toHaveLength(1)
    expect(chaserFrame(painter, sim, chaser!).arcs).toHaveLength(1)
  })
})

// ---------------------------------------------------------------------------------------------------
// 5-4 step 5: NO WARP HERE on a held Echo key, the tap keeps its own refusal
// ---------------------------------------------------------------------------------------------------

describe('the pendulum room of 5-4: holding C says NO WARP HERE, a tap does not', () => {
  const map = parseLevel(ROWS_5_4)
  const rules = profileRules(META_5_4)

  it('shows the cue only on a hold past the warp hold, in the one room that declares it', () => {
    const sim = createSim(map, undefined, rules)
    sim.echoRoom = 6
    sim.echoesLeft = 0
    expect(simRoomWarp(sim), 'step 5 has no warp').toBe(false)
    expect(NO_WARP_TEXT).toBe('NO WARP HERE')
    // A tap (held under the hold) never says it.
    expect(warpOffCueShown(sim, 0)).toBe(false)
    expect(warpOffCueShown(sim, 1)).toBe(false)
    expect(warpOffCueShown(sim, WARP_HOLD_F - 1)).toBe(false)
    expect(warpOffCueShown(sim, WARP_HOLD_F)).toBe(true)
    // The press itself: the room's own refusal is NO ECHOES, and the sim's state is untouched by the cue.
    stepSim(sim, { ...NO_INPUT, echoPressed: true, echoHeldF: 1 })
    expect(sim.echoLimitRefused, 'the tap’s own refusal').toBe(true)
    expect(sim.warpRefused).toBe(false)
    expect(warpOffCueShown(sim, 1)).toBe(false)
    for (let f = 2; f <= WARP_HOLD_F; f++) {
      stepSim(sim, { ...NO_INPUT, echoPressed: false, echoHeldF: f })
      expect(warpOffCueShown(sim, f), `held ${f}`).toBe(f >= WARP_HOLD_F)
    }
    expect(sim.warpFired, 'no warp fires').toBe(false)
    expect(sim.warpRefused, 'no warp is refused').toBe(false)
    // A room that warps never shows the cue, and no other room declares it.
    sim.echoRoom = 4
    expect(simRoomWarp(sim), 'step 3b warps').toBe(true)
    expect(warpOffCueShown(sim, WARP_HOLD_F)).toBe(false)
    expect(META_5_4.echoRooms.map((r) => ('warpOffCue' in r ? r.warpOffCue : false))).toEqual([false, false, false, false, false, false, true])
  })
})
