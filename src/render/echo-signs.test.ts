// What the signs, boards and machines now say: 5-2's sign keycaps and pictures, the ride board's marked
// lane, 2-4's departure keycaps, 4-1's side-wind board, 5-4's Chaser flash and the pendulum room's NO WARP
// HERE. Drawing and text only: every rule below is read off the simulation's own state, never changed by it.

import { beforeAll, describe, expect, it } from 'vitest'
import { WARP_HOLD_F } from '../echo/echo.ts'
import type { Enemy } from '../game/enemies.ts'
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
import { key as key54, lure3bWay, rules as rules54 } from '../levels/test/test-5-4-player.ts'
import { startRoom } from '../levels/test/test-5-4-search.ts'
import { TILE } from '../physics/constants.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { DEPART_BAND_H, DEPART_F, DEPART_H, DEPART_W } from './art/departure.ts'
import { textWidth } from './art/font.ts'
import { CROWN_INK, INK } from './art/palette.ts'
import { chaserFlashAt, CHASER_EYES_FLASH_F, stepChaserFlash, type ChaserFlashMap } from './chaser-flash.ts'
import { logicalViewWidth } from './camera.ts'
import { LEAP_STEP_GAP, LEAP_STEP_PANEL_H, LEAP_STEP_SIGN_H, LEAP_STEP_SIGN_LIFT, LEAP_STEP_SIGN_W, leapStepSignBox } from './leap-step-sign.ts'
import { STOMP_PANEL_H, STOMP_PANEL_W, STOMP_SIGN_H, STOMP_SIGN_LIFT, STOMP_SIGN_W, stompSignBox } from './stomp-sign.ts'
import { LEAD_AHEAD, LEAD_CHASER, LEAD_CHASER_H, LEAD_CHASER_W, LEAD_HOP, LEAD_KEY, LEAD_NET, LEAD_PANEL_H, LEAD_PANEL_W, LEAD_SIGN_H, LEAD_SIGN_LIFT, LEAD_SIGN_W, leadSignBox } from './lead-sign.ts'
import { CAP_H, CAP_LINE_H, keyLayout } from './sign-keycap.ts'
import { NO_WARP_CUE_IDLE, stepNoWarpCue, type NoWarpCueState } from './cue-facts.ts'
import { ECHO_REFUSED_F, Juice, NO_ROOM_TEXT, NO_WARP_TEXT, OUT_OF_ECHOES_TEXT, type StepFacts } from './juice.ts'
import { worldStateOf } from './preview.ts'
import { AIR_INK, WIND_BOARD_H, WIND_BOARD_W, arrowPieceSpan, drawWindBoard, windBoardBox } from './tempest-draw.ts'
import { THROWN_PANEL_W, THROWN_SIGN_H, THROWN_SIGN_LIFT, THROWN_SIGN_W, THROWN_WHEN_H, thrownSignBox } from './thrown-sign.ts'
import { THROWN_STAND_SIGN_H, THROWN_STAND_SIGN_LIFT, THROWN_STAND_SIGN_W, THROWN_STAND_WHEN_H, THROWN_STAND_THROW_H, thrownStandSignBox } from './thrown-stand-sign.ts'
import { WorldPainter, departureBoardBox, type BoardArt, type BoardPaint, type WorldState } from './world.ts'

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

const overlaps = (a: { x: number; y: number; w: number; h: number }, b: { x: number; y: number; w: number; h: number }): boolean =>
  a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y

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

function signPainted(
  room: Partial<EchoRoomRule> & { picture: EchoRoomRule['picture'] },
  state: Partial<WorldState> = {},
  o: { painter?: WorldPainter; sign?: { col: number; row: number }; camX?: number; camY?: number } = {},
): Painted {
  const sign = o.sign ?? SIGN_CELL
  // The synthetic map is small: a real room's lamp and won box sit outside it, and the drawing reads neither.
  const bare: Record<string, unknown> = { ...room, echoes: room.echoes ?? 1, sign, won: [{ col: 0, row: 0, cols: 26, rows: 9 }] }
  delete bare.lamp
  delete bare.lamps
  const rule = bare as unknown as EchoRoomRule
  const sim = createSim(SIGN_MAP, undefined, { echoRooms: [rule] })
  const r = recorder()
  const painter = o.painter ?? new WorldPainter(INK)
  painter.draw(r.ctx, 480, o.camX ?? 0, o.camY ?? 0, {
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

/** The sign board's outline rect: the drawn board (its outer frame), found in the picture itself. */
function signBoard(p: Painted, nearX: number): Rect {
  const board = p.rects.find((q) => q.style === INK.outline && q.w >= 44 && q.h >= 28 && Math.abs(q.x + q.w / 2 - nearX) < 80 && q.y > 40)
  expect(board, 'the sign board is drawn').toBeDefined()
  return board!
}

describe('the Echo sign of 5-2: the keycap says which key, the picture says what the Echo does', () => {
  it('shows C as a keycap in the top row and keeps the 44 px board’s right edge', () => {
    const p = signPainted({ echoes: 1, picture: 'stands', key: 'echo' })
    const board = signBoard(p, SIGN_CELL_X)
    expect([board.w, board.h]).toEqual([44, 28])
    expect(board.x + board.w).toBe(SIGN_CELL_X + 22)
    const left = board.x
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
    expect([keyW, boardW]).toEqual([47, 55])
    const board = signBoard(p, SIGN_CELL_X)
    expect([board.w, board.h]).toEqual([55, 28])
    expect(board.x).toBe(SIGN_CELL_X + 22 - 55)
    // The right edge is the 44 px board's right edge: it grows to the left only.
    expect(board.x + board.w).toBe(SIGN_CELL_X + 22)
    const left = board.x
    const kx = left + Math.round((boardW - keyW) / 2)
    expect(has(p, { x: kx, y: SIGN_TOP + 2, w: 47, h: 13, style: '#4A5878' })).toBe(true)
    expect(has(p, { x: kx + 1, y: SIGN_TOP + 3, w: 45, h: 10, style: '#FFFFFF' })).toBe(true)
    const glyphs = p.draws.filter((d) => d.args.length === 2 && d.args[1] === SIGN_TOP + 4)
    expect(glyphs).toHaveLength(7)
    expect(glyphs[0]!.args[0]).toBe(kx + Math.floor((47 - textWidth(label)) / 2))
    for (let i = 1; i < glyphs.length; i++) expect(glyphs[i]!.args[0] - glyphs[i - 1]!.args[0]).toBe(6)
  })

  it('reads the key names from the game’s own key state on the same painter across a rebind', () => {
    const painter = new WorldPainter(INK)
    const room = { echoes: 1, picture: 'moves' as const, key: 'run-echo' as const }
    const before = signPainted(room, { echoKey: 'C', runKey: 'CTRL' }, { painter })
    const label = 'CTRL+C'
    const keyW = Math.max(15, textWidth(label) + 6)
    const boardW = Math.max(44, keyW + 8, 28)
    expect([textWidth(label), keyW, boardW]).toEqual([35, 41, 49])
    const b1 = signBoard(before, SIGN_CELL_X)
    expect([b1.w, b1.x]).toEqual([49, SIGN_CELL_X + 22 - 49])
    expect(before.draws.filter((d) => d.args.length === 2 && d.args[1] === SIGN_TOP + 4)).toHaveLength(6)
    // Rebind Run to SPACE on the same painter: the very next draw shows the new key, with no stale cache.
    const after = signPainted(room, { echoKey: 'C', runKey: 'SPACE' }, { painter })
    const label2 = 'SPACE+C'
    const keyW2 = Math.max(15, textWidth(label2) + 6)
    const boardW2 = Math.max(44, keyW2 + 8, 28)
    const b2 = signBoard(after, SIGN_CELL_X)
    expect([b2.w, b2.x]).toEqual([boardW2, SIGN_CELL_X + 22 - boardW2])
    expect(after.draws.filter((d) => d.args.length === 2 && d.args[1] === SIGN_TOP + 4)).toHaveLength(label2.length)
  })

  it('wraps a long key name into lines inside the space left of the fixed right edge, never off the map', () => {
    // The first sign of 5-2 stands at col 2: its right edge is 62 px from the map's left edge, so a long name
    // cannot fit on one line. The same painter draws it before and after the rebind.
    const painter = new WorldPainter(INK)
    const room = { echoes: 1, picture: 'stands' as const, key: 'echo' as const }
    const short = signPainted(room, { echoKey: 'C' }, { painter, sign: { col: 2, row: 17 }, camY: 200 })
    const long = signPainted(room, { echoKey: 'CONTEXTMENU' }, { painter, sign: { col: 2, row: 17 }, camY: 200 })
    const cellX = 2 * TILE + TILE / 2
    const ground = 18 * TILE
    const b = signBoard(long, cellX)
    expect(b.x).toBeGreaterThanOrEqual(0)
    expect(b.x + b.w).toBe(cellX + 22)
    // 11 characters do not fit 54 px on one line: two lines, and the board grew upward (bottom on its post).
    const capH = 13 + 8
    expect(b.h).toBe(28 + 8)
    expect(b.y + b.h).toBe(ground - 6)
    const cap = long.rects.find((q) => q.style === '#4A5878' && q.y === b.y + 2)
    expect(cap, 'the wrapped keycap rim').toBeDefined()
    expect(cap!.h).toBe(capH)
    expect(cap!.x).toBeGreaterThanOrEqual(b.x + 2)
    expect(cap!.x + cap!.w).toBeLessThanOrEqual(b.x + b.w - 2)
    // Every glyph stays inside the board, on one of the two lines.
    const glyphs = long.draws.filter((d) => d.args.length === 2 && (d.args[1] === b.y + 4 || d.args[1] === b.y + 12))
    console.log('GLYPHS', glyphs.map((g) => g.args))
    expect(glyphs).toHaveLength(11)
    for (const g of glyphs) {
      expect(g.args[0]).toBeGreaterThanOrEqual(cap!.x + 1)
      expect(g.args[0] + 5).toBeLessThanOrEqual(cap!.x + cap!.w - 1)
    }
    expect(glyphs.filter((g) => g.args[1] === b.y + 4)).toHaveLength(8)
    expect(glyphs.filter((g) => g.args[1] === b.y + 12)).toHaveLength(3)
    // The short name on the same painter stayed a single line, 44 px wide, the same right edge.
    const s = signBoard(short, cellX)
    expect([s.w, s.h, s.x + s.w]).toEqual([44, 28, cellX + 22])
  })

  it('wraps a long run key and Echo key pair: up to four lines, still inside the map', () => {
    const p = signPainted(
      { echoes: 1, picture: 'moves', key: 'run-echo' },
      { echoKey: 'CONTEXTMENU', runKey: 'CONTROLLEFT' },
      { sign: { col: 2, row: 17 }, camY: 200 },
    )
    const cellX = 2 * TILE + TILE / 2
    const b = signBoard(p, cellX)
    expect(b.x).toBeGreaterThanOrEqual(0)
    expect(b.x + b.w).toBe(cellX + 22)
    const label = 'CONTROLLEFT+CONTEXTMENU'
    const glyphs = p.draws.filter((d) => d.args.length === 2 && d.args[1] > b.y + 3 && d.args[1] < b.y + b.h)
    expect(glyphs).toHaveLength(label.length)
    for (const g of glyphs) {
      expect(g.args[0]).toBeGreaterThanOrEqual(b.x + 1)
      expect(g.args[0] + 5).toBeLessThanOrEqual(b.x + b.w - 1)
      expect(g.args[1]).toBeGreaterThanOrEqual(b.y + 4)
      expect(g.args[1] + 7).toBeLessThanOrEqual(b.y + b.h - 2)
    }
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

  it('draws every 5-2 sign from its own rule: the right edge stays at cellX + 22, the board inside the map, and the throw clear of the lamp and flag', () => {
    const rooms = META_5_2.echoRooms
    expect(rooms.map((r) => r.picture)).toEqual(['stands', 'movesSlow', 'crates', 'stands', 'stands', 'moves', 'moves', 'movesLeft'])
    expect(rooms.map((r) => ('key' in r ? r.key : null))).toEqual(['echo', 'echo', null, 'echo', 'echo', 'run-echo', 'run-echo', 'echo'])
    for (const room of rooms) {
      const cellX = room.sign.col * TILE + TILE / 2
      const camX = Math.max(0, Math.round(cellX) - 240)
      const camY = room.sign.row * TILE - 100
      const p = signPainted({ ...room }, {}, { sign: room.sign, camX, camY })
      const board = signBoard(p, cellX)
      expect(board.x + board.w, `room at col ${room.sign.col}`).toBe(cellX + 22)
      expect(board.x, `room at col ${room.sign.col}: inside the map`).toBeGreaterThanOrEqual(0)
      if (room.sign.col === 2) expect(board.w).toBe(44)
    }
    // The throw's sign at 256: its drawn board clears the lamp at 259 (24 px wide, centred on its tile) and the flag at 261.
    const throwRoom = rooms[7]!
    const cellX = throwRoom.sign.col * TILE + TILE / 2
    const p = signPainted({ ...throwRoom }, {}, { sign: throwRoom.sign, camX: Math.round(cellX) - 240, camY: throwRoom.sign.row * TILE - 100 })
    const board = signBoard(p, cellX)
    expect(throwRoom.sign.col).toBe(C52.sign4b.col)
    expect(C52.sign4b.col).toBe(C52.lamp4b.col - 3)
    expect(board.x + board.w).toBeLessThan(C52.lamp4b.col * TILE - 4)
    expect(board.x + board.w).toBeLessThan(C52.checkpoint4.col * TILE)
  })
})

// ---------------------------------------------------------------------------------------------------
// 5-4 step 1's wide sign: two pictures at the boards' size, the bound keys on the keycaps
// ---------------------------------------------------------------------------------------------------

describe('5-4 step 1’s wide sign: the stomp with Run and Jump held, Pip on the Echo cast high above the ledge with the Echo key, the arrow to the bank', () => {
  const ROOM = META_5_4.echoRooms[0]!
  const BOX = stompSignBox(ROOM.sign.col, ROOM.sign.row)
  // One painter for the draws: a fresh WorldPainter bakes every sprite, which is the slow part.
  // Made on first use: the canvas shim is installed in `beforeAll`.
  let sharedPainter: WorldPainter | null = null
  const shared = (): WorldPainter => (sharedPainter ??= new WorldPainter(INK))
  /** A glyph's canvas is 5 x 7: the draws that are keycap letters. */
  const glyphDraws = (p: Painted): { x: number; y: number }[] =>
    p.draws
      .filter((d) => d.args.length === 2 && (d.img as { width?: number })?.width === 5 && (d.img as { height?: number })?.height === 7)
      .map((d) => ({ x: d.args[0]!, y: d.args[1]! }))

  it('is the room’s picture, and its box stands between the wall and the wheel, clear of the ghost display, the lamp and Pip at the spawn', () => {
    expect(ROOM.picture).toBe('stompStep')
    expect(ROOM.sign).toEqual({ col: 2, row: 37 })
    expect([STOMP_SIGN_W, STOMP_SIGN_H, STOMP_PANEL_W, STOMP_PANEL_H]).toEqual([150, 78, 71, 72])
    expect(BOX).toEqual({ x: 16, y: 490, w: 150, h: 78 })
    // Between the wall (col 0: x 0..16) and the wheel (its leftmost tread at x 168).
    expect(BOX.x).toBe(TILE)
    expect(BOX.x + BOX.w).toBeLessThanOrEqual(168)
    // Clear of the lamp at col 5 (x 80..96, glass from y 576) and of Pip at the spawn (x 48..60, y 594..608).
    expect(overlaps(BOX, { x: 5 * TILE, y: 36 * TILE, w: TILE, h: 2 * TILE }), 'the lamp').toBe(false)
    expect(overlaps(BOX, { x: 3 * TILE, y: 37 * TILE, w: 12, h: 14 }), 'Pip at the spawn').toBe(false)
    // Clear of the ghost display at the screen's top left: the plate at logical (5..24, 5..24), which at the
    // spawn (camera top = 608 - 144 = 464) lies at world y 469..488; the board's top (490) is below it.
    expect(overlaps(BOX, { x: 5, y: 464 + 5, w: 19, h: 18 }), 'the ghost display').toBe(false)
    expect(BOX.y).toBeGreaterThanOrEqual(464 + 24)
    // Inside the view at the spawn (its top is y 464 at the rest line), at 960x540 and 640x480.
    expect(BOX.x + BOX.w).toBeLessThanOrEqual(logicalViewWidth(640, 480))
    // The board's foot is STOMP_SIGN_LIFT px above the ground row 38, on the sign's own post.
    expect(BOX.y + BOX.h).toBe(38 * TILE - STOMP_SIGN_LIFT)
  })

  it('draws both panels on the dark board with the real sprites: Pip bouncing off the beetle, Pip on the Echo he cast high above the ledge, the arrow to the bank', () => {
    const p = signPainted({ ...ROOM }, {}, { painter: shared(), sign: ROOM.sign, camX: 0, camY: 464 })
    // The board's frame at its box, and its dark face: no light plate, the same dark ground as the other signs.
    expect(has(p, { x: BOX.x, y: BOX.y, w: 150, h: 78, style: INK.outline })).toBe(true)
    expect(has(p, { x: BOX.x + 2, y: BOX.y + 2, w: 146, h: 74, style: INK.panel })).toBe(true)
    const left = BOX.x + 3
    const top = BOX.y + 3
    const x2 = left + STOMP_PANEL_W + 2
    expect(p.rects.some((q) => q.style === INK.steelPale), 'no light plate on the dark board').toBe(false)
    // The divider between the two panels.
    expect(has(p, { x: left + STOMP_PANEL_W, y: top, w: 2, h: STOMP_PANEL_H, style: INK.brass }), 'the divider').toBe(true)
    // The sprites: Pip's jump frame on the plain beetle (panel 1, no Crown guards in the plain painter); the
    // platform high above the ledge with Pip standing on it (panel 2).
    const draws = (w: number, h: number): { x: number; y: number }[] =>
      p.draws
        .filter((d) => d.args.length === 2 && (d.img as { width?: number })?.width === w && (d.img as { height?: number })?.height === h)
        .map((d) => ({ x: d.args[0]!, y: d.args[1]! }))
    expect(draws(18, 18), 'the plain Royal Beetle').toContainEqual({ x: left + 12, y: top + 48 })
    expect(draws(32, 4), 'the Echo platform').toContainEqual({ x: x2 + 2, y: top + 32 })
    expect(draws(16, 16), 'Pip bouncing on the beetle').toContainEqual({ x: left + 6, y: top + 16 })
    expect(draws(16, 16), 'Pip standing on the Echo').toContainEqual({ x: x2 + 4, y: top + 16 })
    // Pip's feet (top + 32) stand on the Echo, clearly above the bank's top (top + 46).
    expect(top + 16 + 16).toBe(top + 32)
    expect(top + 32).toBeLessThan(top + 46)
    // The far bank in panel 2: solid, its bright grass lip over earth, right of the Echo and lower than Pip.
    expect(has(p, { x: x2 + 54, y: top + 46, w: 16, h: 1, style: INK.grassLip }), 'the bank’s grass lip').toBe(true)
    expect(has(p, { x: x2 + 54, y: top + 47, w: 16, h: 1, style: INK.grassLit }), 'the bank’s lit grass').toBe(true)
    expect(has(p, { x: x2 + 54, y: top + 48, w: 16, h: 24, style: INK.earthLight }), 'the bank’s earth').toBe(true)
    // The arrow from Pip on the Echo to the bank, in the Echo's bright rim: it starts beside Pip, rises
    // first (the jump off the ghost), and ends at the bank.
    const arrow = p.rects.filter((q) => q.style === INK.echoRim && q.w === 2 && q.h === 2 && q.x >= x2 && q.x < x2 + STOMP_PANEL_W && q.y >= top && q.y < top + STOMP_PANEL_H)
    expect(arrow.length, 'the arrow’s pixels').toBeGreaterThan(15)
    expect(Math.min(...arrow.map((q) => q.x)), 'the arrow starts beside Pip on the Echo').toBeGreaterThanOrEqual(x2 + 21)
    expect(Math.min(...arrow.map((q) => q.x))).toBeLessThanOrEqual(x2 + 26)
    expect(Math.max(...arrow.map((q) => q.x)), 'the arrow ends at the bank').toBeGreaterThanOrEqual(x2 + 48)
    expect(Math.max(...arrow.map((q) => q.y)), 'the arrow ends at the bank’s top').toBeGreaterThanOrEqual(top + 44)
    const startY = Math.min(...arrow.filter((q) => q.x <= x2 + 22).map((q) => q.y))
    expect(Math.min(...arrow.map((q) => q.y)), 'the arrow starts with a small rise (the jump)').toBeLessThan(startY)
  })

  it('shows Run and Jump held (sunk, hold bars full) in both pictures, and the Echo key tapped (sunk, no bar) directly under the ghost in picture 2, in the player’s own bound keys', () => {
    const p = signPainted({ ...ROOM }, { runKey: 'SHIFT', jumpKey: 'SPACE', echoKey: 'C' }, { painter: shared(), sign: ROOM.sign, camX: 0, camY: 464 })
    const left = BOX.x + 3
    const top = BOX.y + 3
    const x2 = left + STOMP_PANEL_W + 2
    // Run and Jump side by side: 'SHIFT' 33 + 2 + 'SPACE' 33 = 68, centred in the 71 px panel (x0 = 1).
    const runW = Math.max(15, textWidth('SHIFT') + 4)
    const jumpW = Math.max(15, textWidth('SPACE') + 4)
    expect([runW, jumpW]).toEqual([33, 33])
    for (const panelLeft of [left, x2]) {
      const x0 = panelLeft + Math.floor((STOMP_PANEL_W - (runW + 2 + jumpW)) / 2)
      for (const [x, w, name] of [[x0, runW, 'Run'], [x0 + runW + 2, jumpW, 'Jump']] as const) {
        const where = panelLeft === left ? 'picture 1' : 'picture 2'
        expect(has(p, { x, y: top + 3, w, h: 12, style: '#4A5878' }), `the ${name} keycap rim in ${where}, sunk 2 px`).toBe(true)
        expect(has(p, { x: x + 1, y: top + 4, w: w - 2, h: 9, style: '#FFFFFF' }), `the ${name} keycap face in ${where}`).toBe(true)
        expect(has(p, { x: x + 1, y: top + 4, w: w - 2, h: 9, style: INK.echo }), `the ${name} hold bar in ${where}, full`).toBe(true)
      }
    }
    // Echo, tapped: 'C' → 15 wide, directly under the ghost (centred under the 32 px platform at x 2..34:
    // x 10..25 of the panel), sunk 2 px, no hold bar.
    const echoW = Math.max(15, textWidth('C') + 4)
    const ex = x2 + 2 + Math.floor((32 - echoW) / 2)
    expect(ex).toBe(x2 + 10)
    expect(has(p, { x: ex, y: top + 40, w: echoW, h: 12, style: '#4A5878' }), 'the Echo keycap rim, sunk 2 px').toBe(true)
    expect(has(p, { x: ex + 1, y: top + 41, w: echoW - 2, h: 9, style: '#FFFFFF' }), 'the Echo keycap face').toBe(true)
    expect(has(p, { x: ex + 1, y: top + 41, w: echoW - 2, h: 9, style: INK.echo }), 'no hold bar on the Echo key').toBe(false)
    // The Echo keycap lies under the platform's span and below its bottom edge (top + 36).
    expect(ex).toBeGreaterThanOrEqual(x2 + 2)
    expect(ex + echoW).toBeLessThanOrEqual(x2 + 34)
    expect(top + 40).toBeGreaterThan(top + 36)
    // The glyphs: SHIFT and SPACE on the top row of both pictures; C under the ghost.
    const onLine = (y: number): number => glyphDraws(p).filter((g) => g.y === y).length
    expect(onLine(top + 5), 'SHIFT + SPACE on the top row of both pictures').toBe(5 + 5 + 5 + 5)
    expect(onLine(top + 42), 'C under the ghost').toBe(1)
    // The arrow is never under a keycap: none of its pixels overlaps the Run, Jump or Echo keycap.
    const arrow = p.rects.filter((q) => q.style === INK.echoRim && q.w === 2 && q.h === 2 && q.x >= x2 && q.x < x2 + STOMP_PANEL_W)
    for (const q of arrow) {
      expect(overlaps(q, { x: ex, y: top + 40, w: echoW, h: 12 }), 'an arrow pixel under the Echo keycap').toBe(false)
      expect(overlaps(q, { x: x2 + 1, y: top + 3, w: runW, h: 12 }), 'an arrow pixel under the Run keycap').toBe(false)
      expect(overlaps(q, { x: x2 + 36, y: top + 3, w: jumpW, h: 12 }), 'an arrow pixel under the Jump keycap').toBe(false)
    }
  })

  it('draws the Crown’s own Royal Beetle in its real colours when the painter has the Crown guards', () => {
    const crown = new WorldPainter(CROWN_INK, LIVE_5_4.artKit as ArtKit)
    const p = signPainted({ ...ROOM }, {}, { painter: crown, sign: ROOM.sign, camX: 0, camY: 464 })
    const left = BOX.x + 3
    const top = BOX.y + 3
    const draws = (w: number, h: number): { x: number; y: number }[] =>
      p.draws
        .filter((d) => d.args.length === 2 && (d.img as { width?: number })?.width === w && (d.img as { height?: number })?.height === h)
        .map((d) => ({ x: d.args[0]!, y: d.args[1]! }))
    // The Crown's beetle is 22 x 38, its box's middle at cx = 21 and its feet on the pillar top at 66.
    expect(draws(22, 38), 'the Crown’s Royal Beetle').toContainEqual({ x: left + 10, y: top + 28 })
    expect(draws(18, 18), 'no plain walk sprite beside it').toEqual([])
  })

  it('reads a rebind on the same painter, and wraps long key names inside their panel, no cap over the arrow or the ghost', () => {
    const painter = shared()
    const a = signPainted({ ...ROOM }, { runKey: 'SHIFT', jumpKey: 'SPACE', echoKey: 'C' }, { painter, sign: ROOM.sign, camX: 0, camY: 464 })
    const b = signPainted({ ...ROOM }, { runKey: 'SHIFT', jumpKey: 'W', echoKey: 'E' }, { painter, sign: ROOM.sign, camX: 0, camY: 464 })
    const left = BOX.x + 3
    const top = BOX.y + 3
    const x2 = left + STOMP_PANEL_W + 2
    // SHIFT + SPACE + SHIFT + SPACE + C's 21 glyphs become SHIFT + W + SHIFT + W + E's 13.
    expect(glyphDraws(a)).toHaveLength(21)
    expect(glyphDraws(b)).toHaveLength(13)
    // A long Jump key: BRACKETRIGHT (12) wraps to three lines at the narrower widths, so picture 2 draws
    // both held caps there without letters (picture 1 names them) and nothing reaches down over Pip.
    const long = signPainted({ ...ROOM }, { runKey: 'SHIFT', jumpKey: 'BRACKETRIGHT', echoKey: 'PRINTSCREEN' }, { painter, sign: ROOM.sign, camX: 0, camY: 464 })
    const glyphs = glyphDraws(long)
    // Every keycap glyph lies inside one of the two panels, above and below too.
    expect(glyphs.length).toBe(5 + 12 + 11) // picture 1: SHIFT + BRACKETRIGHT; picture 2: PRINTSCREEN (the held caps have no letters)
    for (const g of glyphs) {
      const inFirst = g.x >= left + 1 && g.x + 5 <= left + STOMP_PANEL_W - 1 && g.y >= top + 1 && g.y + 7 <= top + STOMP_PANEL_H - 1
      const inSecond = g.x >= x2 + 1 && g.x + 5 <= x2 + STOMP_PANEL_W - 1 && g.y >= top + 1 && g.y + 7 <= top + STOMP_PANEL_H - 1
      expect(inFirst || inSecond, `glyph at ${g.x},${g.y} inside a panel`).toBe(true)
    }
    // Picture 2: the three-line Jump key is drawn as a blank held cap, one line tall, beside the blank
    // Run cap (the ghost sits at top + 16); the long Echo key sits directly under the ghost, from the
    // panel's left edge.
    const caps = long.rects.filter((q) => q.style === '#4A5878' && q.x >= x2 && q.x < x2 + STOMP_PANEL_W)
    expect(caps.length, 'the Run, Jump and Echo keycaps in picture 2').toBe(3)
    const runCap = caps.find((q) => q.x === x2 + 1 && q.y === top + 3)!
    const jumpCap = caps.find((q) => q.x === x2 + 36 && q.y === top + 3)!
    const echoCap = caps.find((q) => q.y > top + 30)!
    expect(runCap, 'the blank Run cap at the top left').toMatchObject({ x: x2 + 1, y: top + 3, w: 33, h: 12 })
    expect(jumpCap, 'the blank Jump cap beside it, one line tall').toMatchObject({ x: x2 + 36, y: top + 3, w: 33, h: 12 })
    expect(echoCap, 'the long Echo key directly under the ghost').toMatchObject({ x: x2 + 1, y: top + 40, w: 45, h: 20 })
    // No cap covers the ghost: Pip (top + 16, x 4..20) on the platform (top + 32, x 2..34).
    const pip = { x: x2 + 4, y: top + 16, w: 16, h: 16 }
    const platform = { x: x2 + 2, y: top + 32, w: 32, h: 4 }
    for (const cap of caps) {
      expect(overlaps(cap, pip), `a cap over Pip: ${JSON.stringify(cap)}`).toBe(false)
      expect(overlaps(cap, platform), `a cap over the Echo: ${JSON.stringify(cap)}`).toBe(false)
    }
    // The arrow is clear of every cap and stays inside the panel.
    const arrow = long.rects.filter((q) => q.style === INK.echoRim && q.w === 2 && q.h === 2 && q.x >= x2 && q.x < x2 + STOMP_PANEL_W)
    expect(arrow.length).toBeGreaterThan(15)
    for (const q of arrow) {
      for (const cap of caps) expect(overlaps(q, cap), `an arrow pixel under a cap: ${JSON.stringify(cap)}`).toBe(false)
      expect(q.y + 2, 'the arrow stays inside the panel').toBeLessThanOrEqual(top + STOMP_PANEL_H - 1)
    }
  })

  it('holds the longest key names left in the table on Run, Jump and Echo — each alone and all together — with no cap over Pip, the ghost, the arrow or outside its panel', () => {
    // After the short names (CTRL, ALT, CMD, MENU, NUM ENT) the longest names a player can bind are these.
    const LONGEST = ['INTLBACKSLASH', 'BRACKETRIGHT', 'BRACKETLEFT', 'PRINTSCREEN', 'SCROLLLOCK', 'BACKSPACE', 'SEMICOLON']
    const painter = shared()
    const cases: { readonly name: string; readonly runKey: string; readonly jumpKey: string; readonly echoKey: string }[] = []
    for (const name of LONGEST) {
      cases.push({ name: `Run ${name}`, runKey: name, jumpKey: 'SPACE', echoKey: 'C' })
      cases.push({ name: `Jump ${name}`, runKey: 'SHIFT', jumpKey: name, echoKey: 'C' })
      cases.push({ name: `Echo ${name}`, runKey: 'SHIFT', jumpKey: 'SPACE', echoKey: name })
    }
    cases.push({ name: 'all together', runKey: 'INTLBACKSLASH', jumpKey: 'BRACKETRIGHT', echoKey: 'PRINTSCREEN' })
    cases.push({ name: 'all together, swapped', runKey: 'BRACKETRIGHT', jumpKey: 'INTLBACKSLASH', echoKey: 'INTLBACKSLASH' })
    const left = BOX.x + 3
    const top = BOX.y + 3
    const x2 = left + STOMP_PANEL_W + 2
    for (const c of cases) {
      const p = signPainted({ ...ROOM }, { runKey: c.runKey, jumpKey: c.jumpKey, echoKey: c.echoKey }, { painter, sign: ROOM.sign, camX: 0, camY: 464 })
      // Picture 2's ghost and arrow, from the real sprites.
      const pipDraw = p.draws.find((d) => d.args.length === 2 && (d.img as { width?: number })?.width === 16 && (d.img as { height?: number })?.height === 16 && d.args[0]! >= x2)
      const platDraw = p.draws.find((d) => d.args.length === 2 && (d.img as { width?: number })?.width === 32 && (d.img as { height?: number })?.height === 4)
      expect(pipDraw, `${c.name}: Pip drawn`).toBeDefined()
      expect(platDraw, `${c.name}: the Echo drawn`).toBeDefined()
      const pip = { x: pipDraw!.args[0]!, y: pipDraw!.args[1]!, w: 16, h: 16 }
      const platform = { x: platDraw!.args[0]!, y: platDraw!.args[1]!, w: 32, h: 4 }
      const caps = p.rects.filter((q) => q.style === '#4A5878' && q.x >= x2 && q.x < x2 + STOMP_PANEL_W)
      expect(caps.length, `${c.name}: the Run, Jump and Echo caps in picture 2`).toBe(3)
      const arrow = p.rects.filter((q) => q.style === INK.echoRim && q.w === 2 && q.h === 2 && q.x >= x2 && q.x < x2 + STOMP_PANEL_W)
      expect(arrow.length, `${c.name}: the arrow`).toBeGreaterThan(15)
      for (const cap of caps) {
        expect(cap.x, `${c.name}: a cap inside the panel`).toBeGreaterThanOrEqual(x2)
        expect(cap.x + cap.w, `${c.name}: a cap inside the panel`).toBeLessThanOrEqual(x2 + STOMP_PANEL_W)
        expect(cap.y, `${c.name}: a cap inside the panel`).toBeGreaterThanOrEqual(top)
        expect(cap.y + cap.h, `${c.name}: a cap inside the panel`).toBeLessThanOrEqual(top + STOMP_PANEL_H)
        expect(overlaps(cap, pip), `${c.name}: a cap over Pip ${JSON.stringify(cap)}`).toBe(false)
        expect(overlaps(cap, platform), `${c.name}: a cap over the Echo ${JSON.stringify(cap)}`).toBe(false)
        for (const q of arrow) expect(overlaps(cap, q), `${c.name}: a cap over the arrow ${JSON.stringify(cap)}`).toBe(false)
      }
      for (const q of arrow) {
        expect(q.x, `${c.name}: the arrow inside the panel`).toBeGreaterThanOrEqual(x2)
        expect(q.x + 2, `${c.name}: the arrow inside the panel`).toBeLessThanOrEqual(x2 + STOMP_PANEL_W)
        expect(q.y, `${c.name}: the arrow inside the panel`).toBeGreaterThanOrEqual(top)
        expect(q.y + 2, `${c.name}: the arrow inside the panel`).toBeLessThanOrEqual(top + STOMP_PANEL_H)
      }
      // Every glyph stays inside its panel too (picture 1 stacks long caps at the right).
      for (const g of glyphDraws(p)) {
        const inFirst = g.x >= left + 1 && g.x + 5 <= left + STOMP_PANEL_W - 1 && g.y >= top + 1 && g.y + 7 <= top + STOMP_PANEL_H - 1
        const inSecond = g.x >= x2 + 1 && g.x + 5 <= x2 + STOMP_PANEL_W - 1 && g.y >= top + 1 && g.y + 7 <= top + STOMP_PANEL_H - 1
        expect(inFirst || inSecond, `${c.name}: glyph at ${g.x},${g.y} inside a panel`).toBe(true)
      }
    }
  })
})

// ---------------------------------------------------------------------------------------------------
// 5-4 step 2's wide sign: two pictures at the boards' size, the Echo key alone (no SHIFT)
// ---------------------------------------------------------------------------------------------------

describe('5-4 step 2’s wide sign: Pip in a small hop taps the Echo key and the ghost leaves just below his feet; then the ghost at the king’s head height flying ahead, the king close behind it past the net, Pip on the net', () => {
  const ROOM = META_5_4.echoRooms[1]!
  const BOX = leadSignBox(ROOM.sign.col, ROOM.sign.row)
  let sharedPainter: WorldPainter | null = null
  const shared = (): WorldPainter => (sharedPainter ??= new WorldPainter(INK))
  /** A glyph's canvas is 5 x 7: the draws that are keycap letters. */
  const glyphDraws = (p: Painted): { x: number; y: number }[] =>
    p.draws
      .filter((d) => d.args.length === 2 && (d.img as { width?: number })?.width === 5 && (d.img as { height?: number })?.height === 7)
      .map((d) => ({ x: d.args[0]!, y: d.args[1]! }))
  const draws = (p: Painted, w: number, h: number): { x: number; y: number }[] =>
    p.draws
      .filter((d) => d.args.length === 2 && (d.img as { width?: number })?.width === w && (d.img as { height?: number })?.height === h)
      .map((d) => ({ x: d.args[0]!, y: d.args[1]! }))
  const paint = (state: Partial<WorldState> = {}, painter?: WorldPainter): Painted =>
    signPainted({ ...ROOM }, state, { painter: painter ?? shared(), sign: ROOM.sign, camX: 700, camY: 400 })
  const LEFT = BOX.x + 3
  const TOP = BOX.y + 3
  const X2 = LEFT + LEAD_PANEL_W + 2
  /** The Echo keycap's left edge and top in picture 1 (the same layout `lead-sign.ts` draws). */
  const capOf = (echoKey: string): { x: number; top: number; w: number; h: number } => {
    const k = keyLayout(echoKey)
    return { x: LEFT + Math.max(1, Math.min(LEAD_PANEL_W - 1 - k.w, LEAD_KEY.x + Math.floor((16 - k.w) / 2))), top: TOP + LEAD_KEY.top, w: k.w, h: k.h }
  }

  it('is the room’s picture at col 56, row 35: a 140 x 78 board hung 38 px above the chamber floor on its post, clear of the lamp and the ghost display', () => {
    expect(ROOM.picture).toBe('leads')
    expect(ROOM.sign).toEqual({ col: 56, row: 35 })
    expect([LEAD_SIGN_W, LEAD_SIGN_H, LEAD_PANEL_W, LEAD_PANEL_H, LEAD_SIGN_LIFT]).toEqual([140, 78, 66, 72, 38])
    expect(BOX).toEqual({ x: 834, y: 460, w: 140, h: 78 })
    // Above the chamber floor row 36 (its top y 576): the foot at 538, 24 px above Pip's head on the floor
    // (his top at 562) and 14.5 px above a normal cast's ghost (the Echo left in the air at y 552.5).
    expect(BOX.y + BOX.h).toBe(36 * TILE - LEAD_SIGN_LIFT)
    expect(BOX.y + BOX.h).toBe(538)
    // Inside the chamber's wall: right of the lamp at col 49 (x 784..800) and clear of the ghost display
    // at the screen's top left from the standing spots (camY 432: world y 437..456).
    expect(BOX.x).toBeGreaterThan(49 * TILE + TILE)
    expect(BOX.y).toBeGreaterThan(432 + 24)
    // Inside the map.
    expect(BOX.x).toBeGreaterThanOrEqual(0)
    expect(BOX.x + BOX.w).toBeLessThanOrEqual(ROWS_5_4[0]!.length * TILE)
  })

  it('draws both panels on the dark board: Pip in a small hop with speed lines, the hop arc and the Echo key tapped above him, the ghost leaving just below his feet, the net, Pip climbing it, the ghost at the king’s head height flying ahead and the king close behind it', () => {
    const p = paint()
    // The board's frame at its box, and its dark face: no light plate, the same dark ground as the other signs.
    expect(has(p, { x: BOX.x, y: BOX.y, w: 140, h: 78, style: INK.outline })).toBe(true)
    expect(has(p, { x: BOX.x + 2, y: BOX.y + 2, w: 136, h: 74, style: INK.panel })).toBe(true)
    expect(p.rects.some((q) => q.style === INK.steelPale), 'no light plate on the dark board').toBe(false)
    // The divider between the two panels.
    expect(has(p, { x: LEFT + LEAD_PANEL_W, y: TOP, w: 2, h: LEAD_PANEL_H, style: INK.brass }), 'the divider').toBe(true)
    // Picture 1: the chamber floor, Pip in a small hop above it with his speed lines and the hop arc under
    // him, the Echo key tapped above his head, and the ghost just leaving below his feet with its own speed lines.
    expect(has(p, { x: LEFT + 4, y: TOP + 64, w: 58, h: 1, style: INK.grassLip }), 'picture 1’s floor lip').toBe(true)
    expect(has(p, { x: LEFT + 4, y: TOP + 65, w: 58, h: 1, style: INK.grassLit }), 'picture 1’s lit floor').toBe(true)
    expect(has(p, { x: LEFT + 4, y: TOP + 66, w: 58, h: 6, style: INK.earthLight }), 'picture 1’s earth').toBe(true)
    expect(draws(p, 16, 16), 'Pip in the jump, a small hop above the floor').toContainEqual({ x: LEFT + LEAD_HOP.pipX, y: TOP + LEAD_HOP.pipY })
    // Pip's feet at y 56: 8 px above the floor (64) — a small hop, not high in the air.
    expect(TOP + LEAD_HOP.pipY + 16).toBe(TOP + LEAD_HOP.pipFeetY)
    expect(TOP + 64 - (TOP + LEAD_HOP.pipFeetY)).toBe(8)
    expect(draws(p, 32, 4), 'the ghost leaving just below his feet').toContainEqual({ x: LEFT + LEAD_HOP.ghostX, y: TOP + LEAD_HOP.ghostY })
    expect(TOP + LEAD_HOP.ghostY, 'the ghost leaves at his feet').toBe(TOP + LEAD_HOP.pipFeetY)
    expect(TOP + LEAD_HOP.ghostY + 4, 'the ghost in the air, just over the floor').toBeLessThan(TOP + 64)
    expect(has(p, { x: LEFT + 1, y: TOP + 42, w: 4, h: 1, style: INK.echoRim }), 'a speed line behind Pip').toBe(true)
    expect(has(p, { x: LEFT + 0, y: TOP + 46, w: 5, h: 1, style: INK.echoRim }), 'the second speed line behind Pip').toBe(true)
    expect(has(p, { x: LEFT + 24, y: TOP + 57, w: 7, h: 1, style: INK.echoRim }), 'a speed line behind the ghost').toBe(true)
    expect(has(p, { x: LEFT + 26, y: TOP + 59, w: 5, h: 1, style: INK.echoRim }), 'the second speed line behind the ghost').toBe(true)
    // The small hop arc: Echo-rim dots from the floor on Pip's left, up to his feet, down to the floor on his right.
    const arc = p.rects.filter((q) => q.style === INK.echoRim && q.w === 1 && q.h === 1 && q.x >= LEFT + 1 && q.x <= LEFT + 21 && q.y >= TOP + 54 && q.y <= TOP + 63)
    expect(arc.length, 'the hop arc’s dots').toBeGreaterThan(6)
    expect(Math.min(...arc.map((q) => q.x)), 'the arc starts at the floor on Pip’s left').toBeLessThanOrEqual(LEFT + 3)
    expect(Math.max(...arc.map((q) => q.x)), 'the arc ends at the floor on Pip’s right').toBeGreaterThanOrEqual(LEFT + 19)
    expect(Math.min(...arc.map((q) => q.y)), 'the arc rises to Pip’s feet').toBeLessThanOrEqual(TOP + 57)
    // Picture 2: the hall floor, the net at the left with its spar and side ropes, Pip climbing on it,
    // the small arrow up above him, the ghost at the king's head height flying ahead with its speed lines,
    // and the king close behind it.
    expect(has(p, { x: X2 + 0, y: TOP + 64, w: 66, h: 1, style: INK.grassLip }), 'picture 2’s floor lip').toBe(true)
    expect(has(p, { x: X2 + LEAD_NET.x, y: TOP + LEAD_NET.y, w: LEAD_NET.w, h: 1, style: INK.brassLight }), 'the net’s spar').toBe(true)
    expect(has(p, { x: X2 + LEAD_NET.x, y: TOP + LEAD_NET.y + 2, w: 1, h: 50, style: INK.brass }), 'the net’s left rope').toBe(true)
    expect(has(p, { x: X2 + LEAD_NET.x + LEAD_NET.w - 1, y: TOP + LEAD_NET.y + 2, w: 1, h: 50, style: INK.brass }), 'the net’s right rope').toBe(true)
    const mesh = p.rects.filter((q) => q.w === 1 && q.h === 1 && (q.style === INK.brass || q.style === INK.brassLight) && q.x >= X2 + LEAD_NET.x + 1 && q.x < X2 + LEAD_NET.x + LEAD_NET.w - 1 && q.y >= TOP + LEAD_NET.y + 2 && q.y < TOP + 64)
    expect(mesh.length, 'the net’s diamond mesh').toBeGreaterThan(40)
    expect(draws(p, 16, 18), 'Pip climbing the net').toContainEqual({ x: X2 + 2, y: TOP + 28 })
    // The arrow up above Pip: a shaft 2 px wide with a head widening upward.
    expect(has(p, { x: X2 + 9, y: TOP + 16, w: 2, h: 1, style: INK.echoRim }), 'the arrow’s tip').toBe(true)
    expect(has(p, { x: X2 + 7, y: TOP + 18, w: 6, h: 1, style: INK.echoRim }), 'the arrow’s head').toBe(true)
    expect(has(p, { x: X2 + 9, y: TOP + 19, w: 2, h: 7, style: INK.echoRim }), 'the arrow’s shaft').toBe(true)
    expect(draws(p, 32, 4), 'the ghost flying ahead at the king’s head height').toContainEqual({ x: X2 + LEAD_AHEAD.x, y: TOP + LEAD_AHEAD.y })
    expect(has(p, { x: X2 + 26, y: TOP + 19, w: 7, h: 1, style: INK.echoRim }), 'a speed line behind the ghost ahead').toBe(true)
    // The king in the plain painter: his 28 x 40 box close behind the ghost, on the floor, the visor's
    // one Echo-blue band (his prey is the ghost), his dust behind him.
    const king = { x: X2 + LEAD_CHASER.cx - LEAD_CHASER_W / 2, y: TOP + LEAD_CHASER.floor - LEAD_CHASER_H, w: LEAD_CHASER_W, h: LEAD_CHASER_H }
    expect(king).toEqual({ x: X2 + 18, y: TOP + 24, w: 28, h: 40 })
    expect(king.x + 1, 'the king’s picture past the net (his base starts 1 px in his box)').toBeGreaterThan(X2 + LEAD_NET.x + LEAD_NET.w)
    // The ghost ahead of him: its left edge past his box's middle and its right edge past his right edge.
    expect(LEAD_AHEAD.x, 'the ghost ahead of the king’s middle').toBeGreaterThan(LEAD_CHASER.cx)
    expect(LEAD_AHEAD.x + 32, 'the ghost ahead of the king’s right edge').toBeGreaterThan(king.x + king.w - X2)
    // The ghost at about the height of the king's head: the crown is the picture's rows 2..4 (y 26..28), the
    // helmet rows 5..14 (y 29..38) — the ghost sits at the crown's height, just above it.
    expect(LEAD_AHEAD.y, 'the ghost at the head’s height').toBe(22)
    expect(king.y + 2, 'the king’s crown top').toBe(TOP + 26)
    expect(LEAD_AHEAD.y + 4, 'the ghost just above the crown').toBeLessThanOrEqual(26)
    expect(has(p, { x: X2 + 18 + 4, y: TOP + 24 + 12, w: 20, h: 1, style: INK.echo }), 'the visor’s Echo band').toBe(true)
    expect(has(p, { x: X2 + 18 + 1, y: TOP + 24 + 35, w: 26, h: 5, style: INK.outline }), 'the king’s base').toBe(true)
    expect(has(p, { x: X2 + 18 - 6, y: TOP + 24 + 37, w: 4, h: 2, style: INK.steelMid }), 'the king’s dust behind him').toBe(true)
  })

  it('shows the Echo key alone: tapped (sunk, no hold bar) above Pip, the player’s own bound key, and no run key anywhere', () => {
    const p = paint({ echoKey: 'C', runKey: 'SHIFT' })
    const cap = capOf('C')
    expect(cap).toEqual({ x: LEFT + 6, top: TOP + 4, w: 15, h: 14 })
    // Sunk 2 px: the rim starts at top + 6, the face at top + 7, and there is no coloured side.
    expect(has(p, { x: cap.x, y: cap.top + 2, w: 15, h: 12, style: '#4A5878' }), 'the keycap rim, sunk').toBe(true)
    expect(has(p, { x: cap.x + 1, y: cap.top + 3, w: 13, h: 9, style: '#FFFFFF' }), 'the keycap face').toBe(true)
    expect(has(p, { x: cap.x + 1, y: cap.top + 3, w: 13, h: 9, style: INK.echo }), 'no hold bar: the key is tapped').toBe(false)
    // Its one glyph is the C, centred on the face.
    const glyphs = glyphDraws(p)
    expect(glyphs).toHaveLength(1)
    expect(glyphs[0]).toEqual({ x: cap.x + Math.floor((15 - textWidth('C')) / 2), y: cap.top + 4 })
    // No SHIFT: a rebound run key changes nothing on the picture; the echo key is the player’s own.
    const ctrl = paint({ echoKey: 'C', runKey: 'CTRL' })
    const sig = (q: Painted): string => q.rects.map((r) => `${r.x},${r.y},${r.w},${r.h},${r.style}`).join('|')
    expect(sig(ctrl)).toBe(sig(p))
    expect(glyphDraws(ctrl)).toEqual(glyphs)
    // Rebinding the Echo key changes the cap’s letter: 'E' is its own glyph, and the cap stays above Pip.
    const glyphImages = (q: Painted): unknown[] =>
      q.draws.filter((d) => d.args.length === 2 && (d.img as { width?: number })?.width === 5 && (d.img as { height?: number })?.height === 7).map((d) => d.img)
    const e = paint({ echoKey: 'E', runKey: 'SHIFT' })
    expect(glyphDraws(e)).toHaveLength(1)
    expect(glyphDraws(e)[0]).toEqual({ x: capOf('E').x + Math.floor((15 - textWidth('E')) / 2), y: cap.top + 4 })
    expect(glyphImages(e)[0]).not.toBe(glyphImages(p)[0])
  })

  it('draws the Crown’s own Royal Chaser in its real colours when the painter has the Crown guards, and no plain figure', () => {
    const crown = new WorldPainter(CROWN_INK, LIVE_5_4.artKit as ArtKit)
    const p = paint({}, crown)
    // The Crown's chaser is his 28 x 40 picture, its box's middle at cx = 32 and its rollers on the floor
    // at 64: drawn at (18, 24) of picture 2.
    expect(draws(p, 28, 40), 'the Crown’s Royal Chaser').toContainEqual({ x: X2 + LEAD_CHASER.cx - 14, y: TOP + LEAD_CHASER.floor - 40 })
    // No plain figure beside him: no steelMid dust rect and no plain base.
    expect(p.rects.some((q) => q.style === INK.steelMid), 'no plain king dust').toBe(false)
    // The plain painter draws no 28 x 40 picture: its own figure stands there instead.
    const plain = paint()
    expect(draws(plain, 28, 40)).toEqual([])
  })

  it('wraps the longest Echo key names inside picture 1, above Pip, with no cap over Pip, the ghost, the speed lines, the hop arc or the floor', () => {
    const LONGEST = ['INTLBACKSLASH', 'BRACKETRIGHT', 'BRACKETLEFT', 'PRINTSCREEN', 'SCROLLLOCK', 'BACKSPACE', 'SEMICOLON', 'CONTEXTMENU', 'CONTROLLEFT']
    const painter = shared()
    const pip = { x: LEFT + LEAD_HOP.pipX, y: TOP + LEAD_HOP.pipY, w: 16, h: 16 }
    const ghost = { x: LEFT + LEAD_HOP.ghostX, y: TOP + LEAD_HOP.ghostY, w: 32, h: 4 }
    const lines = [
      { x: LEFT + 1, y: TOP + 42, w: 4, h: 1 },
      { x: LEFT + 0, y: TOP + 46, w: 5, h: 1 },
      { x: LEFT + 1, y: TOP + 50, w: 4, h: 1 },
      { x: LEFT + 2, y: TOP + 54, w: 3, h: 1 },
      { x: LEFT + 24, y: TOP + 57, w: 7, h: 1 },
      { x: LEFT + 26, y: TOP + 59, w: 5, h: 1 },
    ]
    const hop = { x: LEFT + 1, y: TOP + 55, w: 21, h: 8 }
    const floor = { x: LEFT + 4, y: TOP + 64, w: 58, h: 8 }
    for (const name of LONGEST) {
      const p = paint({ echoKey: name }, painter)
      const k = keyLayout(name)
      const cap = capOf(name)
      expect(cap.w).toBe(k.w)
      expect(cap.h).toBe(k.h)
      expect(cap.x, `${name}: the cap inside picture 1`).toBeGreaterThanOrEqual(LEFT + 1)
      expect(cap.x + cap.w, `${name}: the cap inside picture 1`).toBeLessThanOrEqual(LEFT + LEAD_PANEL_W - 1)
      expect(cap.top, `${name}: the cap inside picture 1`).toBeGreaterThanOrEqual(TOP + 1)
      expect(cap.top + cap.h, `${name}: the cap above Pip’s head`).toBeLessThan(pip.y)
      expect(cap.top + cap.h, `${name}: the cap above the floor`).toBeLessThan(TOP + 64)
      const rim = { x: cap.x, y: cap.top + 2, w: cap.w, h: cap.h - 2 }
      expect(has(p, { ...rim, style: '#4A5878' }), `${name}: the rim`).toBe(true)
      for (const box of [pip, ghost, ...lines, hop, floor]) expect(overlaps(rim, box), `${name}: the cap over ${JSON.stringify(box)}`).toBe(false)
      // Every glyph of the name is drawn, on the cap's own lines, inside its face.
      const glyphs = glyphDraws(p)
      expect(glyphs, `${name}: glyphs`).toHaveLength(name.length)
      for (const g of glyphs) {
        expect(g.x, `${name}: a glyph inside the cap`).toBeGreaterThanOrEqual(cap.x + 1)
        expect(g.x + 5, `${name}: a glyph inside the cap`).toBeLessThanOrEqual(cap.x + cap.w - 1)
        expect(g.y, `${name}: a glyph on a line of the cap`).toBeGreaterThanOrEqual(cap.top + 4)
        expect(g.y + 7, `${name}: a glyph on a line of the cap`).toBeLessThanOrEqual(cap.top + cap.h - 1)
      }
      // Two lines at most: the first line at top + 4, the second 8 px lower.
      const ys = [...new Set(glyphs.map((g) => g.y))].sort((a, b) => a - b)
      expect(ys.length, `${name}: lines`).toBeLessThanOrEqual(2)
      if (ys.length === 2) expect(ys[1]! - ys[0]!).toBe(CAP_LINE_H)
      expect(k.h).toBe(CAP_H + (ys.length - 1) * CAP_LINE_H)
    }
  })
})

// ---------------------------------------------------------------------------------------------------
// 5-3's right chamber: the ball's left arrow throws Pip left through the window (no ghost, no C)
// ---------------------------------------------------------------------------------------------------

describe('5-3’s right chamber sign: the ball’s left arrow throws Pip left through the window', () => {
  const CELL = { col: 10, row: 7 }
  const BOX = thrownSignBox(CELL.col, CELL.row)
  /** The picture's top-left corner on the board's face (the board frame is the standard dark board). */
  const PX = BOX.x + 5
  const PY = BOX.y + 3
  /** The bottom (what happens) scene's top row. */
  const PY2 = PY + THROWN_WHEN_H + 2
  let sharedPainter: WorldPainter | null = null
  const shared = (): WorldPainter => (sharedPainter ??= new WorldPainter(INK))
  const paint = (state: Partial<WorldState> = {}, painter?: WorldPainter): Painted =>
    signPainted({ echoes: 1, picture: 'thrownLeft' }, { leftKey: '<', ...state }, { painter: painter ?? shared(), sign: CELL, camX: 0, camY: 0 })
  const box = (x: number, y: number, w: number, h: number): { x: number; y: number; w: number; h: number } => ({ x, y, w, h })
  const glyphsIn = (q: Painted): Draw[] =>
    q.draws.filter((d) => d.args.length === 2 && d.args[0]! >= BOX.x && d.args[0]! < BOX.x + BOX.w && d.args[1]! >= PY && d.args[1]! < PY + THROWN_WHEN_H)

  it('draws a dark board at its own box: the standard outline, brass rim and dark panel, no light plate', () => {
    expect([THROWN_SIGN_W, THROWN_SIGN_H, THROWN_SIGN_LIFT]).toEqual([74, 58, 4])
    expect(BOX).toEqual({ x: 131, y: 66, w: 74, h: 58 })
    const p = paint()
    expect(has(p, { x: BOX.x, y: BOX.y, w: 74, h: 58, style: INK.outline }), 'the board’s outline').toBe(true)
    expect(has(p, { x: BOX.x + 1, y: BOX.y + 1, w: 72, h: 56, style: INK.brass }), 'the brass rim').toBe(true)
    expect(has(p, { x: BOX.x + 2, y: BOX.y + 2, w: 70, h: 54, style: INK.panel }), 'the dark panel').toBe(true)
    expect(p.rects.some((r) => r.style === INK.steelPale), 'no light plate').toBe(false)
  })

  it('when: two balls with opposite arrows (left dim, right bright), Pip standing then running, the held key under the runner, no dotted arc', () => {
    const p = paint()
    // The left ball: dim (alpha 0.6), its white arrow to the RIGHT (top barb at the left, the row reaches right).
    expect(p.rects).toContainEqual({ x: PX + 4, y: PY + 7, w: 7, h: 1, style: INK.white, alpha: 0.6 })
    expect(p.rects).toContainEqual({ x: PX + 4, y: PY + 4, w: 1, h: 1, style: INK.white, alpha: 0.6 })
    expect(p.rects).toContainEqual({ x: PX + 3, y: PY + 7, w: 9, h: 1, style: INK.outline, alpha: 0.6 })
    // The right ball: bright (alpha 1), its white arrow to the LEFT (top barb at the right, the row reaches left).
    expect(p.rects).toContainEqual({ x: PX + 38, y: PY + 7, w: 7, h: 1, style: INK.white, alpha: 1 })
    expect(p.rects).toContainEqual({ x: PX + 44, y: PY + 4, w: 1, h: 1, style: INK.white, alpha: 1 })
    expect(p.rects).toContainEqual({ x: PX + 37, y: PY + 7, w: 9, h: 1, style: INK.outline, alpha: 1 })
    // The small arrow between the two balls (echoRim), right-pointing: 5 wide on its middle row.
    expect(has(p, { x: PX + 28, y: PY + 7, w: 5, h: 1, style: INK.echoRim }), 'the small arrow’s middle row').toBe(true)
    expect(has(p, { x: PX + 28, y: PY + 5, w: 1, h: 1, style: INK.echoRim }), 'its top row').toBe(true)
    expect(PX + 28).toBeGreaterThan(PX + 14)
    expect(PX + 32).toBeLessThan(PX + 34)
    // Pip stands still to the right of the left ball, and runs left right of the bright ball (2x mini Pip: fur 8 x 8),
    // two speed lines trailing behind him.
    expect(has(p, { x: PX + 17, y: PY + 4, w: 8, h: 8, style: INK.fur }), 'Pip standing').toBe(true)
    expect(has(p, { x: PX + 51, y: PY + 4, w: 8, h: 8, style: INK.fur }), 'Pip running').toBe(true)
    expect(has(p, { x: PX + 61, y: PY + 4, w: 3, h: 1, style: INK.echoRim }), 'a running speed line').toBe(true)
    expect(has(p, { x: PX + 61, y: PY + 9, w: 2, h: 1, style: INK.echoRim }), 'the second speed line').toBe(true)
    // No dotted arc: every echoRim pixel of the when scene is the small arrow between the balls or the speed lines.
    const arc = p.rects.filter((r) => r.style === INK.echoRim && r.y >= PY && r.y < PY + THROWN_WHEN_H)
    expect(arc.length).toBeGreaterThan(0)
    for (const r of arc) {
      const inArrow = r.x >= PX + 28 && r.x + r.w <= PX + 33 && r.y >= PY + 5 && r.y + r.h <= PY + 10
      const inLines = r.x >= PX + 61 && r.x + r.w <= PX + 64 && r.y >= PY + 4 && r.y + r.h <= PY + 10
      expect(inArrow || inLines, `echoRim at ${JSON.stringify(r)}`).toBe(true)
    }
    expect(arc.filter((r) => r.w === 1 && r.h === 1)).toHaveLength(2)
    // The held left keycap directly under the running Pip: '<' is 15 wide, sunk 2 px, the hold bar full.
    const keyX = PX + 47
    const keyTop = PY + 14
    expect(keyX, 'the key starts under the running Pip').toBeLessThanOrEqual(PX + 49)
    expect(keyX + 15, 'the key ends under the running Pip').toBeGreaterThanOrEqual(PX + 61)
    expect(keyTop, 'the key is below the Pip').toBeGreaterThanOrEqual(PY + 14)
    expect(has(p, { x: keyX, y: keyTop + 2, w: 15, h: 11, style: '#4A5878' }), 'the keycap rim').toBe(true)
    expect(has(p, { x: keyX + 1, y: keyTop + 3, w: 13, h: 8, style: '#FFFFFF' }), 'the keycap face').toBe(true)
    expect(has(p, { x: keyX + 1, y: keyTop + 3, w: 13, h: 8, style: INK.echo }), 'the full hold bar').toBe(true)
    const glyphs = glyphsIn(p)
    expect(glyphs).toHaveLength(1)
    expect(glyphs[0]!.args[1]).toBe(keyTop + 4)
    expect(glyphs[0]!.args[0]).toBe(keyX + Math.floor((15 - textWidth('<')) / 2))
    // The key covers no figure: it lies wholly below the figures' rows.
    const key = box(keyX, keyTop, 15, 13)
    for (const figure of [box(PX, PY, 14, 14), box(PX + 15, PY, 12, 14), box(PX + 34, PY, 14, 14), box(PX + 49, PY, 12, 14)]) {
      expect(overlaps(key, figure), 'the key over a figure').toBe(false)
    }
  })

  it('what: the opening is empty and high above the floor, Pip is in flight clear of wall and ball, the dotted path runs through the opening to an arrowhead behind the wall', () => {
    const p = paint()
    const x = PX
    const y = PY2
    // The floor line and the piece of wall in the room's blue, the bright-framed opening filled with sky.
    expect(has(p, { x, y: y + 15, w: THROWN_PANEL_W, h: 1, style: INK.grassLip }), 'the floor line').toBe(true)
    expect(has(p, { x: x + 6, y, w: 14, h: 15, style: INK.outline }), 'the wall').toBe(true)
    expect(has(p, { x: x + 7, y: y + 1, w: 12, h: 13, style: INK.earthLight }), 'the wall’s blue face').toBe(true)
    expect(has(p, { x: x + 9, y: y + 2, w: 8, h: 4, style: INK.earthPale }), 'the sky behind the opening').toBe(true)
    expect(has(p, { x: x + 8, y: y + 1, w: 10, h: 1, style: INK.white }), 'the window’s bright top').toBe(true)
    expect(has(p, { x: x + 8, y: y + 6, w: 10, h: 1, style: INK.echoRim }), 'the window’s bright sill').toBe(true)
    expect(has(p, { x: x + 8, y: y + 1, w: 1, h: 6, style: INK.echoRim }), 'the window’s left jamb').toBe(true)
    expect(has(p, { x: x + 17, y: y + 1, w: 1, h: 6, style: INK.echoRim }), 'the window’s right jamb').toBe(true)
    // The opening is as high above the floor as in the room: its 4 rows sit 9 rows above the floor row.
    const opening = box(x + 9, y + 2, 8, 4)
    expect(y + 15 - (y + 2 + 4)).toBe(9)
    // Pip is in flight between the wall and the ball, clear of both and of the opening; his fur face is at 2x.
    const pip = box(x + 23, y, 12, 14)
    const wall = box(x + 6, y, 14, 15)
    const ball = box(x + 47, y, 14, 14)
    expect(has(p, { x: x + 25, y: y + 4, w: 8, h: 8, style: INK.fur }), 'Pip in flight').toBe(true)
    expect(overlaps(pip, opening), 'Pip over the opening').toBe(false)
    expect(overlaps(pip, wall), 'Pip over the wall').toBe(false)
    expect(overlaps(pip, ball), 'Pip over the ball').toBe(false)
    expect(pip.y + pip.h, 'Pip above the floor row').toBeLessThan(y + 15)
    // Speed lines trail to his right; the ball at the right wears a bright white left arrow.
    expect(has(p, { x: x + 36, y: y + 4, w: 7, h: 1, style: INK.echoRim }), 'a speed line').toBe(true)
    expect(p.rects).toContainEqual({ x: x + 51, y: y + 7, w: 7, h: 1, style: INK.white, alpha: 1 })
    expect(p.rects).toContainEqual({ x: x + 57, y: y + 4, w: 1, h: 1, style: INK.white, alpha: 1 })
    // The dotted path: dots inside the empty opening, one a little beyond the wall, and the arrowhead behind it.
    const dotsInOpening = p.rects.filter((r) => r.style === INK.echoRim && r.w === 1 && r.h === 1 && overlaps(r, opening))
    expect(dotsInOpening.length, 'the dotted path through the opening').toBeGreaterThanOrEqual(3)
    expect(has(p, { x: x + 5, y: y + 4, w: 1, h: 1, style: INK.echoRim }), 'a dot beyond the wall').toBe(true)
    for (const r of [
      { x: x + 0, y: y + 4, w: 5, h: 1 },
      { x: x + 2, y: y + 3, w: 3, h: 1 },
      { x: x + 4, y: y + 2, w: 1, h: 1 },
      { x: x + 2, y: y + 5, w: 3, h: 1 },
      { x: x + 4, y: y + 6, w: 1, h: 1 },
    ]) {
      expect(has(p, { ...r, style: INK.echoRim }), `the arrowhead behind the wall at ${JSON.stringify(r)}`).toBe(true)
      expect(r.x + r.w, 'the arrowhead lies left of the wall').toBeLessThanOrEqual(x + 5)
    }
  })

  it('shows no ghost and no C key: no Echo platform, no Echo-key glyph; the key name follows the bound left key', () => {
    const painter = shared()
    const p = paint({}, painter)
    // No ghost: no Echo platform fill or outline anywhere, and no spent-ghost outline either.
    expect(p.rects.some((r) => r.style === INK.echoEdge || r.style === INK.echoDeep)).toBe(false)
    // Only the keycap's hold bar is Echo cyan, covering its whole face.
    expect(p.rects.filter((r) => r.style === INK.echo)).toEqual([
      { x: PX + 47 + 1, y: PY + 14 + 3, w: 13, h: 8, style: INK.echo, alpha: 1 },
    ])
    // One keycap only (one rim), and its one glyph is not the Echo key's C: compare with a C keycap on the same painter.
    expect(p.rects.filter((r) => r.style === '#4A5878')).toHaveLength(1)
    const cSign = signPainted({ echoes: 1, picture: 'stands', key: 'echo' }, {}, { painter })
    const cGlyph = cSign.draws.find((d) => d.args.length === 2 && d.args[1] === SIGN_TOP + 4)!
    expect(glyphsIn(p)).toHaveLength(1)
    expect(glyphsIn(p)[0]!.img).not.toBe(cGlyph.img)
    // Rebind on the same painter: A replaces <, and back to < is the same glyph again (no stale cache).
    const a = signPainted({ echoes: 1, picture: 'thrownLeft' }, { leftKey: 'A' }, { painter, sign: CELL, camX: 0, camY: 0 })
    const back = signPainted({ echoes: 1, picture: 'thrownLeft' }, { leftKey: '<' }, { painter, sign: CELL, camX: 0, camY: 0 })
    expect(glyphsIn(a)).toHaveLength(1)
    expect(glyphsIn(a)[0]!.img).not.toBe(glyphsIn(p)[0]!.img)
    expect(glyphsIn(a)[0]!.img).not.toBe(cGlyph.img)
    expect(glyphsIn(back)[0]!.img).toBe(glyphsIn(p)[0]!.img)
  })

  it('wraps a long bound left key wider inside the when scene, never over a figure', () => {
    const p = signPainted({ echoes: 1, picture: 'thrownLeft' }, { leftKey: 'CONTROLLEFT' }, { painter: shared(), sign: CELL, camX: 0, camY: 0 })
    const w = textWidth('CONTROL') + 6
    expect(w).toBe(47)
    const keyX = PX + 17
    const keyTop = PY + 14
    expect(has(p, { x: keyX, y: keyTop + 2, w, h: 18, style: '#4A5878' }), 'the two-line keycap rim').toBe(true)
    // Inside the board's face, and under the running Pip (its x range holds his).
    expect(keyX).toBeGreaterThanOrEqual(PX)
    expect(keyX + w).toBeLessThanOrEqual(PX + THROWN_PANEL_W)
    expect(keyTop + 20).toBeLessThanOrEqual(PY + THROWN_WHEN_H)
    expect(keyX).toBeLessThanOrEqual(PX + 49)
    expect(keyX + w).toBeGreaterThanOrEqual(PX + 61)
    // Clear of every figure: the key lies below their rows.
    const key = box(keyX, keyTop, w, 20)
    for (const figure of [box(PX, PY, 14, 14), box(PX + 15, PY, 12, 14), box(PX + 34, PY, 14, 14), box(PX + 49, PY, 12, 14)]) {
      expect(overlaps(key, figure), 'the key over a figure').toBe(false)
    }
    const glyphs = glyphsIn(p)
    expect(glyphs).toHaveLength(11)
    for (const g of glyphs) {
      expect(g.args[0]!, 'inside the keycap').toBeGreaterThanOrEqual(keyX + 1)
      expect(g.args[0]! + 5, 'inside the keycap').toBeLessThanOrEqual(keyX + w - 1)
      expect(g.args[1]!, 'inside the when scene').toBeGreaterThanOrEqual(PY)
      expect(g.args[1]! + 7, 'inside the when scene').toBeLessThanOrEqual(PY + THROWN_WHEN_H)
    }
    const ys = [...new Set(glyphs.map((g) => g.args[1]!))].sort((a, b) => a - b)
    expect(ys).toEqual([keyTop + 4, keyTop + 11])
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
// 2-4's departure boards: SHIFT and C as two keycaps in the reserved band at the top
// ---------------------------------------------------------------------------------------------------

describe('the departure boards of 2-4: the keycaps sit in their own band, never over Pip', () => {
  const DEPART_KIT = { name: 'brasswater-harbour', board: 'ride', departureBoards: [{ col: 2, floorRow: 8 }] } as unknown as ArtKit
  const BOARD_X = 2 * TILE
  const BOARD_Y = 8 * TILE - 9 - DEPART_H

  function boardPainted(painter: WorldPainter, frame: number | null, state: Partial<WorldState> = {}): Painted {
    const sim = createSim(RIDE_MAP)
    const r = recorder()
    painter.draw(r.ctx, 480, 0, 0, {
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
      frames: frame ?? 0,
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
      echoKey: 'C',
      runKey: 'SHIFT',
      ...state,
    })
    return r.painted()
  }

  it('draws SHIFT and C on the real 2-4 boards, in the band above the picture', () => {
    const kit = META_2_4.artKit as HarbourKit
    expect(kit.departureBoards).toEqual([
      { col: 178, floorRow: DOCK_ROW_2_4, post: 52 },
      { col: 217.3, floorRow: DOCK_ROW_2_4 },
    ])
    const sim = createSim(RIDE_MAP)
    const r = recorder()
    // The dock's camera y is 240 (the 2-4 dock shot): the whole board, band and all, is in view.
    new WorldPainter(INK, kit).draw(r.ctx, 800, 178 * TILE, 240, worldStateOf(sim, sim.player.x, sim.player.y))
    const p = r.painted()
    const caps = [37, 17] // max(17, textWidth('SHIFT')+8) and max(17, textWidth('C')+8)
    for (const board of kit.departureBoards!) {
      const x = Math.round(board.col * TILE)
      const y = board.floorRow * TILE - (board.post ?? 9) - DEPART_H
      const kx1 = x + 6
      const kx2 = kx1 + caps[0]! + 3
      expect(has(p, { x: kx1, y: y + 1, w: 37, h: 17, style: '#4A5878' }), `board ${board.col}: SHIFT rim`).toBe(true)
      expect(has(p, { x: kx1 + 1, y: y + 2, w: 35, h: 12, style: '#FFFFFF' }), `board ${board.col}: SHIFT face`).toBe(true)
      expect(has(p, { x: kx2, y: y + 1, w: 17, h: 17, style: '#4A5878' }), `board ${board.col}: C rim`).toBe(true)
      expect(has(p, { x: kx2 + 1, y: y + 2, w: 15, h: 12, style: '#FFFFFF' }), `board ${board.col}: C face`).toBe(true)
      // Both keycaps sit inside the face of the board: clear of the frame on every side, inside the band.
      expect(kx1).toBeGreaterThan(x + 3)
      expect(kx2 + 17).toBeLessThan(x + DEPART_W - 3)
      expect(y + 1 + 17).toBeLessThanOrEqual(y + DEPART_BAND_H)
    }
  })

  it('never covers Pip in any of the 300 poses: the picture lies below the reserved band', () => {
    const painter = new WorldPainter(INK, DEPART_KIT)
    for (let frame = 0; frame < DEPART_F; frame++) {
      const p = boardPainted(painter, frame)
      // The board's own frame spans the whole height (the band is part of the board).
      expect(p.rects.some((q) => q.x === BOARD_X && q.y === BOARD_Y && q.w === DEPART_W && q.h === DEPART_H), `frame ${frame}: the board frame`).toBe(true)
      // The pip sprite is the 16 x 16 image (pip-small-idle or pip-small-jump), drawn whole.
      const pips = p.draws.filter((d) => d.args.length === 2 && (d.img as { width: number }).width === 16 && (d.img as { height: number }).height === 16)
      expect(pips.length, `frame ${frame}: Pip is drawn`).toBeGreaterThan(0)
      for (const pip of pips) {
        const box = { x: pip.args[0]!, y: pip.args[1]!, w: 16, h: 16 }
        expect(box.y, `frame ${frame}: Pip’s top stays below the key band`).toBeGreaterThanOrEqual(BOARD_Y + DEPART_BAND_H)
        // Nothing of the key band (its dark rim or white face) touches him.
        for (const q of p.rects) {
          if (q.style !== '#4A5878' && q.style !== '#FFFFFF') continue
          if (q.y >= BOARD_Y + DEPART_BAND_H) continue
          expect(overlaps(box, q), `frame ${frame}: Pip ${JSON.stringify(box)} over key rect ${JSON.stringify(q)}`).toBe(false)
        }
      }
    }
  })

  it('fits long key names inside the band: two lines each, all glyphs inside their keycap', () => {
    const painter = new WorldPainter(INK, DEPART_KIT)
    const p = boardPainted(painter, 0, { runKey: 'CONTROLLEFT', echoKey: 'CONTEXTMENU' })
    // A wrapped name grows the board upward by one line (8 px): the frame is 8 px taller.
    const frame = p.rects.find((q) => q.x === BOARD_X && q.w === DEPART_W && q.h === DEPART_H + 8)
    expect(frame, 'the taller board frame').toBeDefined()
    const top = frame!.y
    expect(top + frame!.h).toBe(BOARD_Y + DEPART_H)
    const bandH = DEPART_BAND_H + 8
    const rims = p.rects.filter((q) => q.style === '#4A5878' && q.y === top + 1)
    expect(rims).toHaveLength(2)
    for (const rim of rims) {
      // Two lines: 17 + 8 tall; inside the band and the board's face.
      expect(rim.h).toBe(17 + 8)
      expect(rim.x).toBeGreaterThanOrEqual(BOARD_X + 3)
      expect(rim.x + rim.w).toBeLessThanOrEqual(BOARD_X + DEPART_W - 3)
      expect(rim.y + rim.h).toBeLessThanOrEqual(top + bandH)
    }
    // The two caps sit side by side inside the board's inner width, with the 3 px gap.
    expect(rims[1]!.x).toBe(rims[0]!.x + rims[0]!.w + 3)
    expect(rims[1]!.x + rims[1]!.w).toBeLessThanOrEqual(BOARD_X + DEPART_W - 6)
    // Every glyph of both names is drawn, on one of the two lines, inside its own keycap.
    const glyphs = p.draws.filter((d) => d.args.length === 2 && (d.args[1] === top + 5 || d.args[1] === top + 13))
    expect(glyphs).toHaveLength(11 + 11)
    for (const g of glyphs) {
      const cap = rims.find((rim) => g.args[0]! >= rim.x && g.args[0]! + 5 <= rim.x + rim.w)
      expect(cap, `glyph at ${g.args[0]}`).toBeDefined()
      expect(g.args[0]!).toBeGreaterThanOrEqual(cap!.x + 1)
      expect(g.args[0]! + 5).toBeLessThanOrEqual(cap!.x + cap!.w - 1)
    }
  })

  it('culls by the painted box: the posts’ tips and the wrapped key band lie inside departureBoardBox', () => {
    const painter = new WorldPainter(INK, DEPART_KIT)
    for (const [echoKey, runKey] of [['C', 'SHIFT'], ['CONTEXTMENU', 'CONTROLLEFT']] as const) {
      const p = boardPainted(painter, 0, { echoKey, runKey })
      const box = departureBoardBox(2, 8, 9, echoKey, runKey)
      const frame = p.rects.find((q) => q.x === BOARD_X && q.w === DEPART_W && q.h >= DEPART_H && q.h <= DEPART_H + 8)
      expect(frame, `${echoKey}: the frame`).toBeDefined()
      // The posts' tips stand 3 px above the frame's top and their feet on the floor line: the box holds both.
      expect(box.y).toBe(frame!.y - 3)
      expect(box.y + box.h).toBe(8 * TILE)
      const post = p.rects.find((q) => q.x === BOARD_X + 14 && q.y === box.y && q.h === frame!.h + 9 + 3)
      expect(post, `${echoKey}: the post’s tip at the box top`).toBeDefined()
      expect(post!.y + post!.h).toBe(box.y + box.h)
      // Every key rect of this board (in the band, over the board's columns) lies inside the box.
      for (const q of p.rects) {
        if (q.style !== '#4A5878' && q.style !== '#FFFFFF') continue
        if (q.x + q.w < BOARD_X || q.x > BOARD_X + DEPART_W) continue
        if (q.y < box.y || q.y >= box.y + DEPART_BAND_H + 8) continue
        expect(q.x).toBeGreaterThanOrEqual(box.x)
        expect(q.x + q.w).toBeLessThanOrEqual(box.x + box.w)
        expect(q.y).toBeGreaterThanOrEqual(box.y)
        expect(q.y + q.h).toBeLessThanOrEqual(box.y + box.h)
      }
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

  it('draws two of the hall’s wind arrows clearly apart, their heads at Pip (to the right), and the whole leap sprite', () => {
    // The live streak's own transform: a rightward arrow's bright head ends at its tip, its tail trails left.
    expect(arrowPieceSpan(30, 0, 2, 0)).toEqual({ lo: 28, hi: 30 })
    expect(arrowPieceSpan(30, 24, 25, 0)).toEqual({ lo: 5, hi: 6 })
    const r = recorder()
    const base = GROUND_4_1 * TILE
    const box = windBoardBox(88, GROUND_4_1)
    drawWindBoard(r.ctx, box.x, base, ART, null, PAINT)
    const p = r.painted()
    const x = box.x
    const y = base - 9 - WIND_BOARD_H
    // The cull's box is the painted box: every rect (frame, posts, arrows, sprite) lies inside it.
    for (const q of p.rects) {
      expect(q.x, 'inside the cull box (x)').toBeGreaterThanOrEqual(box.x)
      expect(q.x + q.w, 'inside the cull box (right)').toBeLessThanOrEqual(box.x + box.w)
      expect(q.y, 'inside the cull box (top)').toBeGreaterThanOrEqual(box.y)
      expect(q.y + q.h, 'inside the cull box (bottom)').toBeLessThanOrEqual(box.y + box.h)
    }
    expect(box.y, 'the posts’ tips stand 3 px above the board').toBe(y - 3)
    // The frame and its posts.
    expect(has(p, { x, y, w: 52, h: 32, style: PAINT.post })).toBe(true)
    expect(has(p, { x: x + 12, y: y - 3, w: 4, h: 32 + 9 + 3, style: PAINT.post })).toBe(true)
    expect(has(p, { x: x + 52 - 16, y: y - 3, w: 4, h: 32 + 9 + 3, style: PAINT.post })).toBe(true)
    // The arrows are the hall's own: AIR_INK, in two bands with a gap between them.
    const ink = p.rects.filter((q) => q.style === AIR_INK)
    const ys = [...new Set(ink.map((q) => q.y))].sort((a, b) => a - b)
    expect(ys.length).toBeGreaterThan(6)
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
    // The tip is at the right: the widest piece (the barbs, 7 px tall) sits at the right end of its arrow, the
    // fading tail (alpha 0.4, 1 px wide) at the left, so the arrows push right at Pip.
    for (const band of [ink.filter((q) => q.y < secondMin), ink.filter((q) => q.y >= secondMin)]) {
      const barbs = band.filter((q) => q.h === 7)
      const tail = band.filter((q) => q.w === 1 && q.alpha === 0.4)
      expect(barbs.length).toBeGreaterThan(0)
      expect(tail.length).toBeGreaterThan(0)
      // The arrow's tip (its rightmost ink) is 30 px into the board; the tail trails from 5 px in.
      expect(Math.max(...band.map((q) => q.x + q.w))).toBe(x + 30)
      expect(Math.min(...tail.map((q) => q.x))).toBe(x + 5)
      expect(Math.max(...tail.map((q) => q.x + q.w))).toBeLessThan(Math.min(...barbs.map((q) => q.x)))
    }
    // Every ink row lies inside the board's face.
    for (const q of ink) {
      expect(q.y).toBeGreaterThanOrEqual(y + 3)
      expect(q.y + q.h).toBeLessThanOrEqual(y + 29)
      expect(q.x).toBeGreaterThanOrEqual(x + 3)
      expect(q.x + q.w).toBeLessThanOrEqual(x + 49)
    }
    // The whole small jump sprite, at the right, drawn as one image (no source crop).
    const jumps = p.draws.filter((d) => d.img === leap)
    expect(jumps).toHaveLength(1)
    expect(jumps[0]!.args).toEqual([x + 52 - 16 - 4, y + Math.round((32 - 16) / 2)])
  })
})

// ---------------------------------------------------------------------------------------------------
// 5-4's Chaser: eyes blue on the ghost, one short flash aged by the game step
// ---------------------------------------------------------------------------------------------------

describe('the Chaser of 5-4 step 3b turns his eyes Echo blue when both lamps are dark, with one short flash', () => {
  it('plays the lure: the flash starts on the step his prey turns to the ghost, lasts 14 steps and comes once', () => {
    // The room's own entry state (the landing flag claimed, both lamps home), as the lure plan expects.
    const sim = startRoom(ROWS_5_4, rules54, 4, false)
    const chaser = sim.enemies.enemies.find((e: Enemy) => e.kind === 'royal-chaser' && Math.round(e.x / TILE) >= 100)
    expect(chaser, 'the Chaser of step 3b').toBeDefined()
    const flashes: ChaserFlashMap = new Map()
    const plan = lure3bWay()
    const series: { f: number; prey: string; echoes: number; lamps: string }[] = []
    for (let f = 0; f < 1400 && sim.deaths === 0 && sim.echoRoom === 4; f++) {
      const input = plan(sim, f) ?? key54(0)
      stepSim(sim, input)
      stepChaserFlash(flashes, sim.enemies.enemies, false)
      series.push({ f: chaserFlashAt(flashes, chaser!), prey: chaser!.chaserPrey ?? 'pip', echoes: sim.field.echoes.length, lamps: sim.lampGhosts.join('') })
    }
    expect(sim.deaths).toBe(0)
    // The turn: the step the prey first reads ghost (both lamps out, an Echo alive) starts the flash at 14.
    const turn = series.findIndex((s) => s.prey === 'ghost')
    expect(turn, 'the Chaser turns to a ghost').toBeGreaterThan(0)
    expect(series[turn - 1]!.prey).toBe('pip')
    expect(series[turn]!.lamps).toBe('outout')
    expect(series[turn]!.echoes).toBeGreaterThan(0)
    expect(series[turn]!.f).toBe(CHASER_EYES_FLASH_F)
    // 14 steps of flash: 14, 13, ..., 1, then none, once per turn.
    expect(series.slice(turn, turn + CHASER_EYES_FLASH_F).map((s) => s.f)).toEqual(Array.from({ length: CHASER_EYES_FLASH_F }, (_, i) => CHASER_EYES_FLASH_F - i))
    for (let i = turn + CHASER_EYES_FLASH_F; i < Math.min(series.length, turn + CHASER_EYES_FLASH_F + 20); i++) {
      expect(series[i]!.f, `step ${i}: no second flash`).toBe(0)
    }
    // A reset (death, room restart, room change) forgets the flash at once.
    expect(chaserFlashAt(flashes, chaser!)).toBe(0)
    stepChaserFlash(flashes, sim.enemies.enemies, true)
    expect(chaserFlashAt(flashes, chaser!)).toBe(0)
  })

  it('draws the ring on the Chaser himself while the step ages it, and only the steady blue eyes with reduced motion', () => {
    const sim = createSim(parseLevel(ROWS_5_4), undefined, profileRules(META_5_4))
    const chaser = sim.enemies.enemies.find((e: Enemy) => e.kind === 'royal-chaser' && Math.round(e.x / TILE) >= 100)!
    const flashes: ChaserFlashMap = new Map()
    const painter = new WorldPainter(INK, LIVE_5_4.artKit)
    const cx = chaser.x + chaser.w / 2
    const cy = chaser.y + chaser.h / 2
    const ring = (reducedMotion: boolean): Painted => {
      const r = recorder()
      const state = { ...worldStateOf(sim, sim.player.x, sim.player.y, reducedMotion), chaserFlash: (e: Enemy) => chaserFlashAt(flashes, e) }
      painter.draw(r.ctx, 480, 1720, 300, state)
      const p = r.painted()
      return { rects: p.rects, draws: p.draws, arcs: p.arcs.filter((a) => a.style === INK.echoRim && Math.hypot(a.x - cx, a.y - cy) <= 1) }
    }
    // Pip's prey: no flash.
    chaser.chaserPrey = 'pip'
    stepChaserFlash(flashes, sim.enemies.enemies, false)
    expect(ring(false).arcs).toEqual([])
    // The prey turns to the ghost: the step sets the flash; the ring shows until the step ages it out.
    chaser.chaserPrey = 'ghost'
    stepChaserFlash(flashes, sim.enemies.enemies, false)
    expect(chaserFlashAt(flashes, chaser)).toBe(CHASER_EYES_FLASH_F)
    const first = ring(false)
    expect(first.arcs).toHaveLength(1)
    expect(first.arcs[0]!.r).toBe(11)
    // Reduced motion: the steady blue eyes stay (the mask's own inks) and no ring is drawn.
    expect(ring(true).arcs).toEqual([])
    // Each game step ages it; the ring grows as it fades, and after 14 steps there is none.
    for (let i = 0; i < CHASER_EYES_FLASH_F - 1; i++) stepChaserFlash(flashes, sim.enemies.enemies, false)
    expect(chaserFlashAt(flashes, chaser)).toBe(1)
    expect(ring(false).arcs).toHaveLength(1)
    stepChaserFlash(flashes, sim.enemies.enemies, false)
    expect(chaserFlashAt(flashes, chaser)).toBe(0)
    expect(ring(false).arcs).toEqual([])
    // The eyes leave the ghost: the flash ends at once (nothing to age).
    chaser.chaserPrey = 'pip'
    stepChaserFlash(flashes, sim.enemies.enemies, false)
    chaser.chaserPrey = 'ghost'
    stepChaserFlash(flashes, sim.enemies.enemies, false)
    expect(chaserFlashAt(flashes, chaser)).toBe(CHASER_EYES_FLASH_F)
    chaser.chaserPrey = 'pip'
    stepChaserFlash(flashes, sim.enemies.enemies, false)
    expect(chaserFlashAt(flashes, chaser)).toBe(0)
    expect(ring(false).arcs).toEqual([])
  })
})

// ---------------------------------------------------------------------------------------------------
// 5-4 step 5: NO WARP HERE on a held Echo key, the tap keeps its own refusal
// ---------------------------------------------------------------------------------------------------

describe('the pendulum room of 5-4: holding C says NO WARP HERE once, a tap says NO ECHOES on release', () => {
  const map = parseLevel(ROWS_5_4)
  const rules = profileRules(META_5_4)

  /** A quiet StepFacts for the refusal bubble, carrying only what the cue under test sets. */
  function facts(over: Partial<StepFacts>): StepFacts {
    const box = { x: 100, y: 178, w: 12, h: 14 }
    return {
      inputDir: 0,
      grounded: true,
      wasGrounded: true,
      prevVy: 0,
      vx: 0,
      vy: 0,
      player: box,
      stomps: [],
      died: false,
      deathBox: box,
      deathSuper: false,
      bigHit: false,
      baronHit: false,
      echoPlaced: null,
      echoRefused: false,
      blockHit: null,
      pose: 'idle',
      poseFrame: 0,
      facing: 1,
      superForm: false,
      ...over,
    }
  }

  function room6(): SimState {
    const sim = createSim(map, undefined, rules)
    sim.echoRoom = 6
    sim.echoesLeft = 0
    sim.lampGhosts = ['out']
    sim.lampGhost = 'out'
    return sim
  }

  /** One real step of the room: the sim, the shell's cue state, and the real Juice reading the shell's facts. */
  function stepOnce(sim: SimState, juice: Juice, state: NoWarpCueState, input: { echoPressed?: boolean; echoHeldF?: number; reset?: boolean }): { state: NoWarpCueState; cue: boolean } {
    stepSim(sim, { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: input.echoPressed ?? false, echoHeldF: input.echoHeldF ?? 0 })
    const out = stepNoWarpCue(state, {
      roomOff: sim.rules.echoRooms?.[sim.echoRoom]?.warpOffCue === true && !simRoomWarp(sim),
      echoPressed: input.echoPressed ?? false,
      echoHeldF: input.echoHeldF ?? 0,
      placed: sim.placingHold,
      simLimitRefused: sim.echoLimitRefused,
      reset: input.reset ?? false,
    })
    juice.tick()
    juice.observe(facts({ echoLimitRefused: out.limitRefused, warpRefusedText: out.warpOffCue ? NO_WARP_TEXT : null }))
    return { state: out.state, cue: out.warpOffCue }
  }

  it('holds the tap’s refusal for the release, raises NO WARP HERE once on the hold, and keeps it visible while held', () => {
    // A tap: nothing on the press step, NO ECHOES on the release.
    const tapSim = room6()
    const tapJuice = new Juice()
    let state: NoWarpCueState = NO_WARP_CUE_IDLE
    let r = stepOnce(tapSim, tapJuice, state, { echoPressed: true, echoHeldF: 1 })
    state = r.state
    expect(tapSim.echoLimitRefused, 'the sim’s own refusal is there on the press step').toBe(true)
    expect([tapJuice.refusedCue, tapJuice.refusedText], 'the tap waits for the release').toEqual([0, expect.any(String)])
    r = stepOnce(tapSim, tapJuice, state, { echoHeldF: 0 })
    expect([tapJuice.refusedCue, tapJuice.refusedText]).toEqual([ECHO_REFUSED_F, OUT_OF_ECHOES_TEXT])
    expect(r.state).toEqual(NO_WARP_CUE_IDLE)
    // A hold: no bubble before the warp hold, NO WARP HERE on the hold step, once, then the bubble ages on
    // its own while the key stays held (never reset to the fade-in start).
    const sim = room6()
    const juice = new Juice()
    state = NO_WARP_CUE_IDLE
    r = stepOnce(sim, juice, state, { echoPressed: true, echoHeldF: 1 })
    state = r.state
    expect(juice.refusedCue).toBe(0)
    for (let f = 2; f < WARP_HOLD_F; f++) {
      r = stepOnce(sim, juice, state, { echoHeldF: f })
      state = r.state
      expect(juice.refusedCue, `held ${f}: no bubble yet`).toBe(0)
    }
    r = stepOnce(sim, juice, state, { echoHeldF: WARP_HOLD_F })
    state = r.state
    expect(r.cue).toBe(true)
    expect([juice.refusedCue, juice.refusedText]).toEqual([ECHO_REFUSED_F, NO_WARP_TEXT])
    // Still held: the cue ages (the bubble fades in and stays readable), no new refusal.
    for (let f = WARP_HOLD_F + 1; f <= WARP_HOLD_F + 10; f++) {
      r = stepOnce(sim, juice, state, { echoHeldF: f })
      state = r.state
      expect(r.cue, `held ${f}: one bubble`).toBe(false)
      expect(juice.refusedText).toBe(NO_WARP_TEXT)
      expect(juice.refusedCue).toBe(ECHO_REFUSED_F - (f - WARP_HOLD_F))
    }
    expect(ECHO_REFUSED_F - juice.refusedCue, 'the bubble’s fade-in has advanced').toBeGreaterThanOrEqual(4)
    // The release adds nothing: the press was spent on the hold cue.
    r = stepOnce(sim, juice, state, { echoHeldF: 0 })
    expect(r.cue).toBe(false)
    expect(juice.refusedText).toBe(NO_WARP_TEXT)
    expect(r.state).toEqual(NO_WARP_CUE_IDLE)
    expect(sim.warpFired, 'no warp fires').toBe(false)
    expect(sim.warpRefused, 'no warp is refused').toBe(false)
  })

  it('spends the press on a death, a restart or a room change, and never fires the cue in a room that warps', () => {
    // A death while held: the press is forgotten; holding on raises no cue.
    const sim = room6()
    const juice = new Juice()
    let state: NoWarpCueState = NO_WARP_CUE_IDLE
    let r = stepOnce(sim, juice, state, { echoPressed: true, echoHeldF: 1 })
    state = r.state
    r = stepOnce(sim, juice, state, { echoHeldF: 2, reset: true })
    state = r.state
    expect(state).toEqual(NO_WARP_CUE_IDLE)
    expect(juice.refusedCue).toBe(0)
    for (let f = 3; f <= WARP_HOLD_F + 2; f++) {
      r = stepOnce(sim, juice, state, { echoHeldF: f })
      state = r.state
      expect(r.cue, `held ${f} after the reset: no cue`).toBe(false)
    }
    // A room that warps never shows the cue: the sim's own refusal passes straight through.
    const warping = createSim(map, undefined, rules)
    warping.echoRoom = 4
    warping.echoesLeft = 0
    const wj = new Juice()
    r = stepOnce(warping, wj, NO_WARP_CUE_IDLE, { echoPressed: true, echoHeldF: 1 })
    expect(r.cue).toBe(false)
    r = stepOnce(warping, wj, r.state, { echoHeldF: WARP_HOLD_F })
    expect(r.cue).toBe(false)
    expect(NO_WARP_TEXT).toBe('NO WARP HERE')
    expect(META_5_4.echoRooms.map((x) => ('warpOffCue' in x ? x.warpOffCue : false))).toEqual([false, false, false, false, false, false, true])
  })
})


describe('a refusal bubble is fully drawn on its first frame', () => {
  const box = { x: 100, y: 178, w: 12, h: 14 }
  const facts = (over: Partial<StepFacts>): StepFacts => ({
    inputDir: 0,
    grounded: true,
    wasGrounded: true,
    prevVy: 0,
    vx: 0,
    vy: 0,
    player: box,
    stomps: [],
    died: false,
    deathBox: box,
    deathSuper: false,
    bigHit: false,
    baronHit: false,
    echoPlaced: null,
    echoRefused: false,
    blockHit: null,
    pose: 'idle',
    poseFrame: 0,
    facing: 1,
    superForm: false,
    ...over,
  })

  it('paints the red rim and its words at full alpha on the step the refusal is raised (NO ROOM)', () => {
    const j = new Juice()
    j.tick()
    j.observe(facts({ echoPressed: true, echoRefused: true, echoRefusal: 'wall', echoWall: { box, parts: [] } }))
    expect([j.refusedCue, j.refusedText]).toEqual([ECHO_REFUSED_F, NO_ROOM_TEXT])
    const p = signPainted({ picture: 'stands' }, { juice: j })
    const rim = p.rects.find((r) => r.style === INK.refuse && r.w === textWidth(NO_ROOM_TEXT) + 8 && r.h === 13)
    expect(rim, 'the refusal bubble is drawn on its first frame').toBeDefined()
    expect(rim!.alpha, 'at full alpha, not faded in').toBe(1)
    // Its words are drawn in the same frame, one glyph image per character.
    expect(p.draws.length).toBeGreaterThanOrEqual(NO_ROOM_TEXT.length)
  })

})

// ---------------------------------------------------------------------------------------------------
// 5-4 step 3: the slime leaps to the place Pip warps away from — stand on the gear, warp back
// ---------------------------------------------------------------------------------------------------

describe('5-4 step 3’s sign: the slime leaps to where Pip warps from, so Pip stands on the gear', () => {
  const CELL = { col: 65, row: 27 }
  const BOX = leapStepSignBox(CELL.col, CELL.row)
  const PX = BOX.x + 5
  const PY = BOX.y + 3
  const STEP = LEAP_STEP_PANEL_H + LEAP_STEP_GAP
  let sharedPainter: WorldPainter | null = null
  const shared = (): WorldPainter => (sharedPainter ??= new WorldPainter(INK))
  const paint = (state: Partial<WorldState> = {}): Painted =>
    signPainted({ echoes: 1, picture: 'leapStep' }, { echoKey: 'C', ...state }, { painter: shared(), sign: CELL, camX: BOX.x - 10, camY: BOX.y - 10 })
  const inPanel = (q: Painted, i: number): Rect[] => q.rects.filter((r) => r.y >= PY + i * STEP && r.y < PY + (i + 1) * STEP)
  /** The keycap's rim and face rects in one scene: the dark rim and the white face (and nothing else). */
  const capRects = (q: Painted, i: number): Rect[] =>
    inPanel(q, i).filter((r) => (r.style === '#4A5878' || r.style === '#FFFFFF') && r.y < PY + i * STEP + 24)
  /** Pip's own box at the Echo in one scene: 12 x 14 at x 73..84, rows 22..35. */
  const pipBox = (i: number): { x: number; y: number; w: number; h: number } => ({ x: PX + 73, y: PY + i * STEP + 22, w: 12, h: 14 })

  it('draws a dark board at its own box, left of the room’s flag: the standard outline, brass rim and dark panel, no light plate', () => {
    expect([LEAP_STEP_SIGN_W, LEAP_STEP_SIGN_H, LEAP_STEP_SIGN_LIFT]).toEqual([99, 136, 4])
    // Its right edge clears the flag at col 67 (drawn 13 px right: 1085); its foot is 4 px over the floor row 28.
    expect(BOX).toEqual({ x: 983, y: 308, w: 99, h: 136 })
    expect(BOX.x + BOX.w).toBeLessThan(67 * TILE + 13)
    expect(BOX.y + BOX.h).toBe(28 * TILE - LEAP_STEP_SIGN_LIFT)
    // The top sits below the view's top at the rest line (y 304 at the flag) and the left edge is in view
    // at 299 px even with the full sprint lead (cam.x 978.5 at the flag): whole in the picture.
    expect(BOX.y).toBeGreaterThanOrEqual(448 - 144)
    expect(BOX.x).toBeGreaterThan(67 * TILE + 8 + 64 - 16 - 149.5)
    const p = paint()
    expect(has(p, { x: BOX.x, y: BOX.y, w: 99, h: 136, style: INK.outline }), 'the board’s outline').toBe(true)
    expect(has(p, { x: BOX.x + 1, y: BOX.y + 1, w: 97, h: 134, style: INK.brass }), 'the brass rim').toBe(true)
    expect(has(p, { x: BOX.x + 2, y: BOX.y + 2, w: 95, h: 132, style: INK.panel }), 'the dark panel').toBe(true)
    expect(p.rects.some((r) => r.style === INK.steelPale), 'no light plate').toBe(false)
  })

  it('scene 1, step 1: the slime leaps from its shelf into the ring, where a pale outline of Pip stands; the real Pip is on the Echo at the door, the cyan warp points at it', () => {
    const p = paint()
    const scene = inPanel(p, 0)
    // The slime: the room's own live slime sprite, on its shelf above the ring.
    const slime = p.draws.filter((d) => d.args.length === 2 && (d.img as { width?: number })?.width === 24 && (d.img as { height?: number })?.height === 15)
    expect(slime.map((d) => ({ x: d.args[0]!, y: d.args[1]! })), 'the slime on its shelf').toContainEqual({ x: PX, y: PY })
    expect(has(p, { x: PX, y: PY + 15, w: 24, h: 1, style: INK.grassLip }), 'the shelf’s lip').toBe(true)
    // The ring on the floor at the left, the room's rose ring with its dark casing and bright glint.
    const ring = scene.filter((r) => r.style === INK.rose && r.x >= PX && r.x <= PX + 22 && r.y >= PY + 34)
    expect(ring.length, 'the ring on the floor').toBeGreaterThan(20)
    // The pale cyan outline of Pip where he warped away, standing in the ring (clear of the shelf).
    expect(has(p, { x: PX + 6, y: PY + 26, w: 2, h: 1, style: INK.echoRim }), 'the outline’s top-left').toBe(true)
    expect(has(p, { x: PX + 6, y: PY + 39, w: 2, h: 1, style: INK.echoRim }), 'the outline’s bottom-left').toBe(true)
    // The rose dotted leap from the slime down into the ring, with its arrowhead at the ring.
    const leap = scene.filter((r) => r.style === INK.roseLight && r.x >= PX + 14 && r.x <= PX + 24 && r.y >= PY + 19 && r.y <= PY + 38)
    expect(leap.length, 'the rose dotted leap and its arrowhead').toBeGreaterThanOrEqual(3)
    // The Echo platform at the door side (right) with the real Pip standing on it, and the Echo keycap above him.
    expect(has(p, { x: PX + 71, y: PY + 36, w: 16, h: 4, style: INK.outline }), 'the Echo platform').toBe(true)
    expect(has(p, { x: PX + 72, y: PY + 37, w: 14, h: 2, style: INK.echo }), 'the platform’s cyan').toBe(true)
    expect(scene.some((r) => r.style === INK.fur && r.x >= PX + 73 && r.x < PX + 85 && r.y >= PY + 22 && r.y < PY + 36), 'Pip standing at the Echo').toBe(true)
    const rim = scene.find((r) => r.style === '#4A5878' && r.x === PX + 71 && r.y === PY + 2 && r.h === 12)
    expect(rim, 'the Echo keycap rim, above Pip').toBeDefined()
    // The cyan dotted warp from the outline in the ring to the Echo, its arrowhead at the Echo.
    const warp = scene.filter((r) => r.style === INK.echoRim && r.x > PX + 20 && r.x <= PX + 70 && r.y >= PY + 30 && r.y <= PY + 39 && r.w <= 3)
    expect(warp.length, 'the cyan dotted warp and its arrowhead').toBeGreaterThanOrEqual(8)
  })

  it('scene 2, step 2: the slime sits in the ring and leaps from there onto the gear, where a pale outline of Pip stands; the real Pip is on the Echo at the door', () => {
    const p = paint()
    const scene = inPanel(p, 1)
    // The same slime sprite, sitting in the ring at the far left.
    const slime = p.draws.filter((d) => d.args.length === 2 && (d.img as { width?: number })?.width === 24 && (d.img as { height?: number })?.height === 15 && d.args[1]! >= PY + STEP)
    expect(slime.map((d) => ({ x: d.args[0]!, y: d.args[1]! })), 'the slime in the ring').toContainEqual({ x: PX - 1, y: PY + STEP + 25 })
    expect(scene.some((r) => r.style === INK.rose && r.x >= PX && r.x <= PX + 20 && r.y >= PY + STEP + 35), 'the ring under the slime').toBe(true)
    // The rose dotted leap from the ring onto the gear, with its arrowhead at the gear.
    const leap = scene.filter((r) => r.style === INK.roseLight && r.x >= PX + 20 && r.x <= PX + 36 && r.y >= PY + STEP + 22 && r.y <= PY + STEP + 34)
    expect(leap.length, 'the rose dotted leap onto the gear').toBeGreaterThanOrEqual(5)
    // The gear plate with the pale outline of Pip on it.
    expect(scene.some((r) => r.style === INK.violet && r.x >= PX + 28 && r.x <= PX + 44), 'the gear’s violet jewel').toBe(true)
    expect(has(p, { x: PX + 30, y: PY + STEP + 19, w: 2, h: 1, style: INK.echoRim }), 'the outline’s top-left on the gear').toBe(true)
    expect(scene.some((r) => r.style === INK.fur && r.x >= PX + 73 && r.x < PX + 85 && r.y >= PY + STEP + 22 && r.y < PY + STEP + 36), 'the real Pip at the Echo').toBe(true)
    expect(has(p, { x: PX + 71, y: PY + STEP + 36, w: 16, h: 4, style: INK.outline }), 'the Echo platform').toBe(true)
    const rim = scene.find((r) => r.style === '#4A5878' && r.x === PX + 71 && r.y === PY + STEP + 2 && r.h === 12)
    expect(rim, 'the Echo keycap rim, above Pip').toBeDefined()
    // The cyan dotted warp from the outline on the gear to the Echo, its arrowhead at the Echo.
    const warp = scene.filter((r) => r.style === INK.echoRim && r.x > PX + 42 && r.x <= PX + 70 && r.y >= PY + STEP + 26 && r.y <= PY + STEP + 39 && r.w <= 3)
    expect(warp.length, 'the cyan dotted warp from the gear and its arrowhead').toBeGreaterThanOrEqual(5)
  })

  it('scene 3, what happens: the slime sits on the gear, the wire is lit, the gate stands open and the real Pip stands at the Echo at the door side', () => {
    const p = paint()
    const scene = inPanel(p, 2)
    const slime = p.draws.filter((d) => d.args.length === 2 && (d.img as { width?: number })?.width === 24 && (d.img as { height?: number })?.height === 15 && d.args[1]! >= PY + 2 * STEP)
    expect(slime.map((d) => ({ x: d.args[0]!, y: d.args[1]! })), 'the slime on the gear').toContainEqual({ x: PX, y: PY + 2 * STEP + 13 })
    // The gear's jewel under the slime.
    expect(scene.some((r) => r.style === INK.violet && r.x >= PX + 8 && r.x <= PX + 20), 'the gear’s jewel').toBe(true)
    // The lit wire: brass-light with a white shine along the floor to the gate.
    expect(has(p, { x: PX + 21, y: PY + 2 * STEP + 36, w: 34, h: 2, style: INK.brassLight }), 'the lit wire').toBe(true)
    // The gate: its brass posts and the bright open passage.
    expect(scene.some((r) => r.style === INK.brass && r.x >= PX + 54 && r.h > 10), 'the gate’s brass posts').toBe(true)
    expect(scene.some((r) => r.style === INK.white && r.x >= PX + 59 && r.x < PX + 64), 'the open passage').toBe(true)
    // The real Pip stands at the Echo platform at the door side (right), away from the gear where the slime lands.
    expect(has(p, { x: PX + 71, y: PY + 2 * STEP + 36, w: 16, h: 4, style: INK.outline }), 'the Echo platform').toBe(true)
    expect(scene.some((r) => r.style === INK.fur && r.x >= PX + 73 && r.x < PX + 85 && r.y >= PY + 2 * STEP + 22 && r.y < PY + 2 * STEP + 36), 'Pip at the door side').toBe(true)
  })

  it('names the Echo key in use on its keycap in both warp panels: a rebound key is drawn in the cap', () => {
    const a = paint({ echoKey: 'C' })
    const b = paint({ echoKey: 'V' })
    for (const panel of [0, 1] as const) {
      const rimA = capRects(a, panel).find((r) => r.style === '#4A5878')!
      const rimB = capRects(b, panel).find((r) => r.style === '#4A5878')!
      const glyphIn = (p: Painted, rim: Rect): Draw | undefined =>
        p.draws.find((d) => d.args.length === 2 && d.args[0]! >= rim.x && d.args[0]! < rim.x + rim.w && d.args[1]! >= rim.y && d.args[1]! < rim.y + rim.h)
      expect(glyphIn(a, rimA), `panel ${panel + 1}: the default key drawn`).toBeDefined()
      expect(glyphIn(b, rimB), `panel ${panel + 1}: the rebound key drawn`).toBeDefined()
      expect(glyphIn(a, rimA)!.img, `panel ${panel + 1}: a rebound key is a different glyph`).not.toBe(glyphIn(b, rimB)!.img)
    }
  })

  it('keeps the real Pip whole in both warp panels and the cap inside the panel: C, RIGHT CTRL and BACKSPACE all fit, long names wrapping above his head', () => {
    for (const [key, w, h] of [['C', 15, 12], ['RIGHT CTRL', 45, 20], ['BACKSPACE', 45, 20]] as const) {
      const p = paint({ echoKey: key })
      for (const panel of [0, 1] as const) {
        const y0 = PY + panel * STEP
        const caps = capRects(p, panel)
        const rim = caps.find((r) => r.style === '#4A5878')
        expect(rim, `${key} panel ${panel + 1}: the keycap rim`).toBeDefined()
        expect([rim!.w, rim!.h, rim!.y], `${key} panel ${panel + 1}: the shared layout’s cap size, above Pip`).toEqual([w, h, y0 + 2])
        // The cap stays inside the 89 px panel: its right edge at x 87 at most, its left at x 1 at least.
        for (const r of caps) {
          expect(r.x, `${key} panel ${panel + 1}: the cap’s left inside the panel`).toBeGreaterThanOrEqual(PX + 1)
          expect(r.x + r.w, `${key} panel ${panel + 1}: the cap’s right inside the panel`).toBeLessThanOrEqual(PX + 88)
        }
        // Pip is uncovered: no cap pixel (rim or face) touches his 12 x 14 box.
        const pip = pipBox(panel)
        for (const r of caps) {
          const hits = r.x < pip.x + pip.w && r.x + r.w > pip.x && r.y < pip.y + pip.h && r.y + r.h > pip.y
          expect(hits, `${key} panel ${panel + 1}: the cap never covers Pip`).toBe(false)
        }
        // A wrapped name draws its glyphs on two lines inside the face: one row of glyphs per line.
        if (key !== 'C') {
          const glyphTops = new Set(p.draws.filter((d) => d.args.length === 2 && d.args[0]! >= rim!.x && d.args[0]! < rim!.x + rim!.w && d.args[1]! >= rim!.y && d.args[1]! < rim!.y + rim!.h).map((d) => d.args[1]!))
          expect(glyphTops.size, `${key} panel ${panel + 1}: two lines of glyphs`).toBe(2)
        }
      }
    }
  })
})

// ---------------------------------------------------------------------------------------------------
// 5-3 3b's left chamber: only a standing Pip is thrown
// ---------------------------------------------------------------------------------------------------

describe('5-3 3b’s left-chamber sign: the ball throws a standing Pip through the window', () => {
  const CELL = { col: 74, row: 51 }
  const BOX = thrownStandSignBox(CELL.col, CELL.row)
  const PX = BOX.x + 5
  const PY = BOX.y + 3
  let sharedPainter: WorldPainter | null = null
  const shared = (): WorldPainter => (sharedPainter ??= new WorldPainter(INK))
  const paint = (): Painted =>
    signPainted({ echoes: 1, picture: 'thrownStand' }, {}, { painter: shared(), sign: CELL, camX: BOX.x - 10, camY: BOX.y - 10 })

  it('draws a dark board at its own box, clear of the seed below and the flag right: the standard outline, brass rim and dark panel', () => {
    expect([THROWN_STAND_SIGN_W, THROWN_STAND_SIGN_H, THROWN_STAND_SIGN_LIFT]).toEqual([64, 58, 26])
    expect(BOX).toEqual({ x: 1168, y: 748, w: 64, h: 58 })
    // Its left edge sits on the chamber's wall (col 72 ends at 1168) and its right edge clears the flag at col 77 (1232).
    expect(BOX.x).toBe(73 * TILE)
    expect(BOX.x + BOX.w).toBeLessThanOrEqual(77 * TILE)
    expect(BOX.y + BOX.h).toBe(52 * TILE - THROWN_STAND_SIGN_LIFT)
    // Its foot hangs above the glow seed's tile (col 74, row 51: y 816..832), so the seed never covers the board.
    expect(BOX.y + BOX.h).toBeLessThanOrEqual(51 * TILE)
    const p = paint()
    expect(has(p, { x: BOX.x, y: BOX.y, w: 64, h: 58, style: INK.outline }), 'the board’s outline').toBe(true)
    expect(has(p, { x: BOX.x + 1, y: BOX.y + 1, w: 62, h: 56, style: INK.brass }), 'the brass rim').toBe(true)
    expect(has(p, { x: BOX.x + 2, y: BOX.y + 2, w: 60, h: 54, style: INK.panel }), 'the dark panel').toBe(true)
  })

  it('when: Pip in the jump (nothing under his feet), the bright ball at him with its arrow right, and a short flat arrow into the wall', () => {
    const p = paint()
    // The small dotted jump arc, from the floor up and down again.
    const arc = p.rects.filter((r) => r.style === INK.echoRim && r.w === 1 && r.h === 1 && r.x >= PX + 1 && r.x <= PX + 20 && r.y >= PY + 10 && r.y <= PY + 23)
    expect(arc.length, 'the dotted jump arc').toBeGreaterThanOrEqual(8)
    // Pip in the jump, with no Echo platform under him.
    const fur = p.rects.filter((r) => r.style === INK.fur && r.y >= PY && r.y < PY + THROWN_STAND_WHEN_H)
    expect(fur.length, 'Pip in the jump').toBeGreaterThanOrEqual(3)
    for (const r of fur) expect(r.x, 'Pip over the arc').toBeGreaterThanOrEqual(PX + 4)
    expect(p.rects.some((r) => r.style === INK.echo && r.y >= PY && r.y < PY + THROWN_STAND_WHEN_H), 'no Echo under him').toBe(false)
    // The ball at him, bright, its white arrowhead pointing right at alpha 1, and its chain up to the pivot.
    expect(p.rects).toContainEqual({ x: PX + 19, y: PY + 14, w: 7, h: 1, style: INK.white, alpha: 1 })
    expect(p.rects).toContainEqual({ x: PX + 18, y: PY + 14, w: 9, h: 1, style: INK.outline, alpha: 1 })
    expect(p.rects.some((r) => r.style === INK.steelLight && r.alpha === 1 && r.x > PX + 22 && r.y < PY + 14), 'the ball’s chain').toBe(true)
    // The short flat arrow from the ball into the wall: horizontal at the contact's height, no lift, arrowhead at the wall.
    const flat = p.rects.filter((r) => r.style === INK.echoRim && r.w === 1 && r.h === 1 && r.x >= PX + 28 && r.x <= PX + 40 && r.y === PY + 14)
    expect(flat.length, 'the flat arrow’s horizontal run').toBeGreaterThanOrEqual(3)
    expect(p.rects).toContainEqual({ x: PX + 39, y: PY + 14, w: 5, h: 1, style: INK.echoRim, alpha: 1 })
    // The wall at the right: plain earth, the thing he is pushed flat against.
    expect(has(p, { x: PX + 42, y: PY + 2, w: 12, h: 22, style: INK.outline }), 'the wall').toBe(true)
    expect(has(p, { x: PX + 43, y: PY + 3, w: 10, h: 20, style: INK.earthLight }), 'the wall’s earth').toBe(true)
  })

  it('what happens: Pip standing on his Echo, the bright ball at him, and a dotted arc with its arrowhead over the wall through the window', () => {
    const p = paint()
    const PY2 = PY + THROWN_STAND_WHEN_H + 2
    // The wall at the right with its bright-framed opening high in it.
    expect(has(p, { x: PX + 36, y: PY2, w: 18, h: 22, style: INK.outline }), 'the wall').toBe(true)
    expect(has(p, { x: PX + 38, y: PY2 + 1, w: 14, h: 1, style: INK.white }), 'the window’s bright top').toBe(true)
    expect(has(p, { x: PX + 38, y: PY2 + 8, w: 14, h: 1, style: INK.echoRim }), 'the window’s sill').toBe(true)
    // The dotted arc from Pip through the opening and beyond, with its arrowhead past the wall.
    const arc = p.rects.filter((r) => r.style === INK.echoRim && r.w === 1 && r.h === 1 && r.x >= PX + 14 && r.x <= PX + 50 && r.y <= PY2 + 3)
    expect(arc.length, 'the dotted arc over the wall').toBeGreaterThanOrEqual(8)
    expect(p.rects.some((r) => r.style === INK.echoRim && r.x >= PX + 51 && r.y <= PY2 + 5), 'the arrowhead beyond the wall').toBe(true)
    // Pip standing on his Echo at the left.
    expect(has(p, { x: PX + 2, y: PY2 + 18, w: 16, h: 4, style: INK.outline }), 'the Echo platform').toBe(true)
    expect(has(p, { x: PX + 3, y: PY2 + 19, w: 14, h: 2, style: INK.echo }), 'the Echo’s cyan').toBe(true)
    const fur = p.rects.filter((r) => r.style === INK.fur && r.y >= PY2 && r.y < PY2 + THROWN_STAND_THROW_H)
    expect(fur.length, 'Pip standing on the Echo').toBeGreaterThanOrEqual(3)
    for (const r of fur) expect(r.x, 'Pip over his Echo').toBeGreaterThanOrEqual(PX + 4)
    // The ball at him, bright: its white arrowhead pointing right at alpha 1, and its chain.
    expect(p.rects).toContainEqual({ x: PX + 21, y: PY2 + 12, w: 7, h: 1, style: INK.white, alpha: 1 })
    expect(p.rects).toContainEqual({ x: PX + 20, y: PY2 + 12, w: 9, h: 1, style: INK.outline, alpha: 1 })
    expect(p.rects.some((r) => r.style === INK.steelLight && r.alpha === 1 && r.x > PX + 24 && r.y < PY2 + 12), 'the ball’s chain').toBe(true)
  })
})
