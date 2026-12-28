// B-1 step 6's silent loss cue: a stomped enemy of the room comes back when the last Echo fades
// (settleLampGhost). A short puff at its place, in the half second before, says so — at the place where
// he is, not a word.

import { beforeAll, describe, expect, it } from 'vitest'
import { TILE } from '../physics/constants.ts'
import { createSim } from '../game/sim.ts'
import { createEnemy } from '../game/enemies.ts'
import { parseLevel, findEnemySpawns } from '../physics/tilemap.ts'
import type { Echo } from '../echo/echo.ts'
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
  '............',
  '............',
  '............',
  '..S...y....F',
  '############',
])
const SPAWN = findEnemySpawns(MAP).find((s) => s.kind === 'royal-beetle')!
const LAMP = { col: 2, row: 4 }

let painter: WorldPainter | null = null

function puffRects(opts: { life: number; beetlePresent?: boolean; lamp?: 'home' | 'out' }): Rect[] {
  const sim = createSim(MAP, undefined, {
    echoRooms: [
      {
        echoes: 1,
        picture: 'turns',
        sign: { col: 1, row: 3 },
        won: [{ col: 11, row: 0, cols: 1, rows: 5 }],
        lamp: LAMP,
        enemiesReturn: true,
      },
    ],
  })
  const echo: Echo = { x: 6 * TILE, y: 4 * TILE - 4, w: 32, h: 4, life: opts.life }
  const state: WorldState = {
    map: sim.map,
    player: sim.player,
    prevX: sim.player.x,
    prevY: sim.player.y,
    echoes: [echo],
    enemies: opts.beetlePresent === true ? [createEnemy('royal-beetle', SPAWN.x, SPAWN.y)] : [],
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
    lampGhost: opts.lamp ?? 'out',
    lampGhosts: [opts.lamp ?? 'out'],
  }
  painter ??= new WorldPainter(INK)
  rects.length = 0
  painter.draw(context(), 400, 0, 0, state)
  return [...rects]
}

const cx = SPAWN.x + 8
const cy = SPAWN.y + 8
const near = (r: Rect, x: number, y: number, reach: number): boolean =>
  Math.abs(r.x + r.w / 2 - x) <= reach && Math.abs(r.y + r.h / 2 - y) <= reach
const puff = (list: Rect[]): Rect[] => list.filter((r) => r.style === INK.cloudShade && near(r, cx, cy, 10))

describe('the return puff of a stomped room enemy (B-1 step 6)', () => {
  beforeAll(() => {
    ;(globalThis as unknown as { document: unknown }).document = {
      createElement: () => ({ width: 0, height: 0, getContext: () => context() }),
    }
  })

  it('shows at the enemy\'s place in the last half second of the last Echo', () => {
    const list = puffRects({ life: 20 })
    expect(puff(list).length).toBeGreaterThanOrEqual(3)
    expect(list.some((r) => r.style === INK.cream && near(r, cx, cy, 8))).toBe(true)
  })

  it('is silent while the Echo still has more than half a second', () => {
    expect(puff(puffRects({ life: 40 }))).toEqual([])
  })

  it('does not show when the enemy is already back, or the lamp is home', () => {
    expect(puff(puffRects({ life: 20, beetlePresent: true }))).toEqual([])
    expect(puff(puffRects({ life: 20, lamp: 'home' }))).toEqual([])
  })
})
