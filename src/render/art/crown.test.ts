import { beforeAll, describe, expect, it } from 'vitest'
import type { Echo } from '../../echo/echo.ts'
import { createSim } from '../../game/sim.ts'
import { artKitFor, type CrownKit } from '../../levels/art-kit.ts'
import { LEVEL_CATALOGUE } from '../../levels/catalogue.ts'
import { TEST_ROOMS, findTestRoom } from '../../levels/test-rooms.ts'
import { TILE } from '../../physics/constants.ts'
import { isOneWay, isSolid, parseLevel, tileAt } from '../../physics/tilemap.ts'
import { BLINK, RIM, rimOf } from '../crown-draw.ts'
import { Juice } from '../juice.ts'
import { Pixels, installPixelCanvas } from '../pixel-canvas.ts'
import { WorldPainter, bakeSprites, kitGrid, type WorldState } from '../world.ts'
import { BOARD_H, isCrown } from './crown.ts'
import { ECHO_PLATFORM, ghostMask } from './fx.ts'
import { CROWN_PAINT, CROWN_TERRAIN, CROWN_THEME, INK, paletteFor } from './palette.ts'
import { PIP_SMALL } from './pip.ts'

const ID = 'test-crown'
function kit(): CrownKit {
  const own = artKitFor(ID)
  if (!isCrown(own)) throw new Error(`${ID} is not drawn as Crown of Hours`)
  return own
}
const channels = (hex: string): readonly [number, number, number] => {
  const n = parseInt(hex.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}
const grey = (hex: string): number => {
  const [r, g, b] = channels(hex)
  return 0.299 * r + 0.587 * g + 0.114 * b
}
const { night, ...SCENERY } = CROWN_PAINT

describe('the Echo before the evening sky', () => {
  it('has no blue behind him: he is the one cool thing in the picture', () => {
    for (const [name, hex] of [...Object.entries(CROWN_THEME.sky), ...Object.entries(SCENERY)]) {
      const [r, , b] = channels(hex)
      expect(r, `${name} ${hex}`).toBeGreaterThanOrEqual(b - 4)
    }
  })

  it('is brighter than the clouds behind the play height, and they are far from his rim', () => {
    for (const name of ['cloud', 'cloudShade', 'cloudDeep'] as const) {
      expect(grey(INK.echo) - grey(CROWN_PAINT[name]), name).toBeGreaterThan(25)
      expect(grey(CROWN_PAINT[name]) - grey(night), name).toBeGreaterThan(80)
    }
  })

  it('wears a rim round himself, his platform and his ring that is dark at the edge and ends softly', () => {
    const ghost = ghostMask(PIP_SMALL.idle[0])
    const { rows, foot } = rimOf(ghost)
    const middle = rows[0].length / 2
    // Right over and under the platform, at both its ends, and over the ring.
    for (const [x, y] of [[middle, foot + ECHO_PLATFORM.length], [middle - 17, foot + 1], [middle + 16, foot + 1]]) expect(rows[y][x]).toBeGreaterThanOrEqual(RIM[1])
    expect(rows[RIM.length - 1][Math.floor(middle)]).toBeGreaterThanOrEqual(RIM[1])
    for (const row of [rows[0], rows[rows.length - 1]]) for (const alpha of row) expect(alpha ?? 0).toBeLessThanOrEqual(RIM[RIM.length - 1])
    for (let i = 1; i < RIM.length; i++) expect(RIM[i]).toBeLessThan(RIM[i - 1])
  })
})

describe('the ground of the Crown', () => {
  it('fills every solid, and marks what Pip can stand on with the bright line and nothing else', () => {
    const map = parseLevel(findTestRoom(ID)!.rows)
    const { grid, colours } = kitGrid(map, kit(), paletteFor(ID))
    const wrong: string[] = []
    let tops = 0
    for (let row = 0; row < map.rows; row++) {
      for (let col = 0; col < map.cols; col++) {
        const ch = tileAt(map, col, row)
        const at = (x: number, y: number): string => colours[grid.data[(row * TILE + y) * grid.w + col * TILE + x]]
        if (!isSolid(ch) && !isOneWay(ch)) {
          for (let i = 0; i < TILE * TILE; i++) if (grid.data[(row * TILE + (i >> 4)) * grid.w + col * TILE + (i & 15)] !== 0) wrong.push(`${col},${row} is open but painted`)
          continue
        }
        const top = row > 0 && !isSolid(tileAt(map, col, row - 1))
        if (at(8, 1) !== CROWN_TERRAIN.lip === top) wrong.push(`${col},${row} ${top ? 'has no' : 'has a'} bright line`)
        if (top) tops++
        const deep = isSolid(ch) ? TILE : BOARD_H
        for (let y = 0; y < deep; y++) if (grid.data[(row * TILE + y) * grid.w + col * TILE + 8] === 0) wrong.push(`${col},${row} is bare at ${y}`)
      }
    }
    expect([...new Set(wrong)].slice(0, 5)).toEqual([])
    expect(tops).toBeGreaterThan(150)
  })
})

describe('no other place wears the look yet', () => {
  it('is asked for by its own room alone', () => {
    expect(LEVEL_CATALOGUE.filter((level) => isCrown(level.artKit)).map((level) => level.id)).toEqual([])
    expect(TEST_ROOMS.filter((room) => isCrown(room.artKit)).map((room) => room.id)).toEqual([ID])
  })
})

describe('an Echo through the real painter', () => {
  const MAP = parseLevel(['................', '................', '................', '................', 'S..............F', '################'])
  const ECHO = { x: 96, y: 48, w: 32, h: 4 }
  let crown: WorldPainter
  let plain: WorldPainter
  beforeAll(() => {
    installPixelCanvas()
    const palette = paletteFor(ID)
    const sprites = bakeSprites(palette)
    crown = new WorldPainter(palette, { name: 'crown-of-hours' }, sprites)
    plain = new WorldPainter(palette, { name: 'tempest-works' }, sprites)
  }, 60_000)
  const draw = (painter: WorldPainter, echo: Partial<Echo>, alpha = 1): Pixels => {
    const sim = createSim(MAP)
    const px = new Pixels(MAP.cols * TILE, MAP.rows * TILE)
    painter.draw(px.ctx, px.wide, 0, 0, {
      map: MAP, player: sim.player, prevX: sim.player.x, prevY: sim.player.y, echoes: [{ ...ECHO, prevX: ECHO.x, prevY: ECHO.y, life: 200, ...echo }], enemies: [], mushrooms: [], switches: sim.switches,
      timedDoors: [], cargo: [], nimbus: sim.nimbus, props: sim.props, frames: 10, usedBlocks: sim.usedBlocks, tick: 0, alpha, power: 'small',
      invuln: 0, checkpointClaimed: false, respawnX: TILE, pose: 'idle', poseFrame: 0, facing: 1, juice: new Juice(),
    } as unknown as WorldState)
    return px
  }

  it('keeps his platform’s own colours, and moves the rim with him between two steps', () => {
    const still = draw(crown, {})
    expect(still.at(ECHO.x + 16, ECHO.y + 1)).toBe(INK.echoRim)
    const moving = draw(crown, { x: ECHO.x + 6 }, 0.5)
    for (let x = ECHO.x - 10; x < ECHO.x + 44; x++) for (const y of [ECHO.y - 30, ECHO.y - 4, ECHO.y + 5]) expect(moving.at(x + 3, y)).toBe(still.at(x, y))
  })

  it('stays in sight between two blinks', () => {
    const between = draw(crown, { life: 36 })
    const seen = (px: Pixels): number => {
      let n = 0
      for (let y = ECHO.y - 18; y < ECHO.y; y++) for (let x = ECHO.x + 6; x < ECHO.x + 26; x++) if (grey(px.at(x, y)) > 150) n++
      return n
    }
    expect(seen(between)).toBeGreaterThan(25)
    expect(seen(draw(plain, { life: 36 }))).toBeLessThan(seen(between) / 2)
    expect(BLINK.platform).toBeGreaterThan(0.45)
  })
})
