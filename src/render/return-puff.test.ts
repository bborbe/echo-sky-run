// B-1's return puff: a stomped room enemy of the current room shows a short puff at its place in the
// half second before the LAST living Echo fades and the room's enemies come back (settleLampGhost). The
// cue is opt-in (`returnPuff`): live 5-4 declares enemiesReturn but not the puff and keeps its look.

import { beforeAll, describe, expect, it } from 'vitest'
import { TILE } from '../physics/constants.ts'
import { createSim, stepSim } from '../game/sim.ts'
import { createEnemy } from '../game/enemies.ts'
import { parseLevel, findEnemySpawns } from '../physics/tilemap.ts'
import type { Echo } from '../echo/echo.ts'
import { INK } from './art/palette.ts'
import { Juice } from './juice.ts'
import { enemySpawnComputations, resetEnemySpawns, WorldPainter, type WorldState } from './world.ts'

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

// A checkpoint at col 5 splits the map in two rooms: room 0 is cols 0-4, room 1 cols 5-11. The Royal
// Beetle at col 8 is room 1's.
const MAP = parseLevel([
  '............',
  '............',
  '............',
  '..S..C..y..F',
  '############',
])
const BEETLE = findEnemySpawns(MAP).find((s) => s.kind === 'royal-beetle')!
const RULES = {
  echoRooms: [
    { echoes: 1, picture: 'turns' as const, sign: { col: 1, row: 3 }, won: [{ col: 4, row: 0, cols: 1, rows: 5 }], lamp: { col: 1, row: 4 }, enemiesReturn: true },
    { echoes: 1, picture: 'turns' as const, sign: { col: 6, row: 3 }, won: [{ col: 11, row: 0, cols: 1, rows: 5 }], lamp: { col: 6, row: 4 }, enemiesReturn: true },
  ],
}
const STILL = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false }

let painter: WorldPainter | null = null

interface DrawOpts {
  readonly room: number
  readonly returnPuff?: boolean
  readonly enemies?: WorldState['enemies']
  readonly echoes?: readonly Echo[]
}

/** Paint one frame of the sim with the room's lamp out and the beetle gone (stomped). */
function paint(sim: ReturnType<typeof createSim>, opts: DrawOpts): Rect[] {
  const state: WorldState = {
    map: sim.map,
    player: sim.player,
    prevX: sim.player.x,
    prevY: sim.player.y,
    echoes: opts.echoes ?? sim.field.echoes,
    enemies: opts.enemies ?? [],
    mushrooms: [],
    switches: sim.switches,
    nimbus: sim.nimbus,
    props: sim.props,
    frames: sim.frames,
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
    echoRoom: opts.room,
    checkpoints: sim.checkpoints,
    returnPuff: opts.returnPuff,
    lampGhost: 'out',
    lampGhosts: ['out'],
  }
  painter ??= new WorldPainter(INK)
  rects.length = 0
  painter.draw(context(), 400, 0, 0, state)
  return [...rects]
}

const cx = BEETLE.x + 8
const cy = BEETLE.y + 8
const near = (r: Rect, x: number, y: number, reach: number): boolean =>
  Math.abs(r.x + r.w / 2 - x) <= reach && Math.abs(r.y + r.h / 2 - y) <= reach
const puff = (list: Rect[]): Rect[] => list.filter((r) => r.style === INK.cloudShade && near(r, cx, cy, 10))
const echo = (life: number): Echo => ({ x: 6 * TILE, y: 4 * TILE - 4, w: 32, h: 4, life })

/** A sim in room 1 with the lamp out; its own enemies are stepped, the renderer is told the beetle is gone. */
function roomOne(): ReturnType<typeof createSim> {
  const sim = createSim(MAP, undefined, RULES)
  sim.echoRoom = 1
  sim.lampGhosts = ['out']
  sim.lampGhost = 'out'
  return sim
}

describe('the return puff of a stomped room enemy (B-1 step 6)', () => {
  beforeAll(() => {
    ;(globalThis as unknown as { document: unknown }).document = {
      createElement: () => ({ width: 0, height: 0, getContext: () => context() }),
    }
  })

  it('times from the LAST living Echo: two staggered Echoes, no puff while the first fades and the second lives on', () => {
    const sim = roomOne()
    // Two real Echoes placed 95 frames apart: the first has 25 frames left, the second 120.
    sim.field.echoes.push(echo(25), echo(120))
    stepSim(sim, STILL)
    expect(sim.field.echoes.map((e) => e.life), 'both ticked down').toEqual([24, 119])
    // The first Echo is in its last half second (24 f), the last one is not (119 f): no puff yet.
    expect(puff(paint(sim, { room: 1, returnPuff: true })), 'no puff while the last Echo lives on').toEqual([])
    // Step until the first has expired (25 frames) and the second is in its last 30.
    for (let f = 0; f < 89; f++) stepSim(sim, STILL)
    expect(sim.field.echoes.length, 'the first Echo is gone').toBe(1)
    const last = sim.field.echoes[0]!.life
    expect(last, 'the last Echo in its last half second').toBeLessThanOrEqual(30)
    expect(last).toBeGreaterThan(0)
    const list = paint(sim, { room: 1, returnPuff: true })
    expect(puff(list).length, 'the puff shows at the beetle\'s place').toBeGreaterThanOrEqual(3)
    expect(list.some((r) => r.style === INK.cream && near(r, cx, cy, 8)), 'its cream centre').toBe(true)
    // The last Echo expires: the room's enemies are back (nothing is missing), no puff.
    for (let f = 0; f < 31 && sim.field.echoes.length > 0; f++) stepSim(sim, STILL)
    expect(sim.field.echoes.length, 'both Echoes gone').toBe(0)
    expect(puff(paint(sim, { room: 1, returnPuff: true })), 'no puff with no Echo left').toEqual([])
  })

  it('is opt-in: live 5-4 declares enemiesReturn but not returnPuff, and shows no puff', () => {
    const sim = roomOne()
    sim.field.echoes.push(echo(20))
    expect(puff(paint(sim, { room: 1 })), 'no returnPuff, no puff').toEqual([])
    // The same frame with the setting on does show it.
    expect(puff(paint(sim, { room: 1, returnPuff: true })).length).toBeGreaterThanOrEqual(3)
  })

  it('shows nothing when the enemy is already back', () => {
    const sim = roomOne()
    sim.field.echoes.push(echo(20))
    const present = [createEnemy('royal-beetle', BEETLE.x, BEETLE.y)]
    expect(puff(paint(sim, { room: 1, returnPuff: true, enemies: present })), 'the beetle is home').toEqual([])
  })

  it('assigns the spawn to its room by the checkpoints, as the enemies\' return does: room 0\'s beetle does not puff in room 1', () => {
    // Room 0's own map area has no beetle, so a room-1 puff must not reach across the flag; and with
    // the room read as 0 the beetle at col 8 is outside room 0.
    const sim = roomOne()
    sim.field.echoes.push(echo(20))
    expect(puff(paint(sim, { room: 0, returnPuff: true })), 'col 8 is room 1, not room 0').toEqual([])
    expect(puff(paint(sim, { room: 1, returnPuff: true })).length).toBeGreaterThanOrEqual(3)
  })

  it('works the spawn list out once per map, not on every eligible frame', () => {
    resetEnemySpawns()
    const sim = roomOne()
    sim.field.echoes.push(echo(20))
    for (let f = 0; f < 5; f++) paint(sim, { room: 1, returnPuff: true })
    expect(enemySpawnComputations, 'one scan of the map for five frames').toBe(1)
  })
})
