import { beforeAll, describe, expect, it } from 'vitest'
import type { Echo } from '../../echo/echo.ts'
import { createSim } from '../../game/sim.ts'
import { artKitFor, type CrownKit } from '../../levels/art-kit.ts'
import { LEVEL_CATALOGUE } from '../../levels/catalogue.ts'
import { TEST_ROOMS, findTestRoom } from '../../levels/test-rooms.ts'
import { FLOOR, PLACES } from '../../levels/test/test-crown.level.ts'
import { TILE } from '../../physics/constants.ts'
import { isOneWay, isSolid, parseLevel, tileAt } from '../../physics/tilemap.ts'
import { BLINK, BODY, CrownArt } from '../crown-draw.ts'
import { RIM, rimAround, rimOf } from '../crown-rim.ts'
import { PALACE_FRONTS, PALACE_W } from '../crown-palace.ts'
import { CROWN_LAYERS, drawCrownLive } from '../crown-scene.ts'
import { Juice } from '../juice.ts'
import { HAZE_TOP } from '../parallax.ts'
import { NOTHING, Pixels, installPixelCanvas } from '../pixel-canvas.ts'
import { WorldPainter, bakeSprites, kitGrid, type WorldState } from '../world.ts'
import { CROWN_INKS } from './crown-machines.ts'
import { BOARD_H, BRACKET_H, isCrown, isCrownDecorIndex, pitsOf } from './crown.ts'
import { ECHO_PLATFORM, RING_SIZE, ghostMask } from './fx.ts'
import { flipMask, type Mask } from './mask.ts'
import { CROWN_PAINT, CROWN_TERRAIN, CROWN_THEME, INK, paletteFor } from './palette.ts'
import { PIP_SMALL, PIP_SUPER } from './pip.ts'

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
const { night, deep: _deep, deeper: _deeper, deepest: _deepest, pit: _pit, ...SCENERY } = CROWN_PAINT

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

describe('the rim is stamped as it was searched', () => {
  // The reference is the first rim, which searched a 19 × 19 window round every pixel. The rim is now stamped from the
  // distance to the shape, and must give the same pixel for every pose, side and frame.
  const before = (shape: readonly (readonly boolean[])[], grow = 9): readonly (readonly (number | null)[])[] => {
    const at = (x: number, y: number): boolean => shape[y - grow]?.[x - grow] === true
    return Array.from({ length: shape.length + grow * 2 }, (_, y) =>
      Array.from({ length: shape[0].length + grow * 2 }, (_, x) => {
        let near = Infinity
        for (let j = -9; j <= 9; j++) for (let i = -9; i <= 9; i++) if (at(x + i, y + j)) near = Math.min(near, Math.hypot(i, j))
        return RIM[Math.max(0, Math.round(near) - 1)] ?? null
      }),
    )
  }
  const rimOfBefore = (ghost: Mask): { readonly rows: readonly (readonly (number | null)[])[]; readonly foot: number } => {
    const reach = RIM.length
    const w = ECHO_PLATFORM[0].length + reach * 2
    const foot = reach + RING_SIZE + ghost.length
    const h = foot + ECHO_PLATFORM.length + reach
    const shape = Array.from({ length: h }, () => Array.from({ length: w }, () => false))
    const put = (mask: Mask, x: number, y: number): void => mask.forEach((row, j) => [...row].forEach((ch, i) => ch !== '.' && (shape[y + j][x + i] = true)))
    put(ECHO_PLATFORM, reach, foot)
    put(ghost, Math.round((w - ghost[0].length) / 2), foot - ghost.length + 1)
    const c = (RING_SIZE - 1) / 2
    const left = Math.round((w - RING_SIZE) / 2)
    for (let j = 0; j < RING_SIZE; j++) for (let i = 0; i < RING_SIZE; i++) if (Math.hypot(i - c, j - c) <= c + 0.4) shape[reach + j][left + i] = true
    return { rows: before(shape, 0), foot }
  }
  const cases: readonly (readonly [string, Mask])[] = [
    ['small idle 0', ghostMask(PIP_SMALL.idle[0])],
    ['small idle 1', ghostMask(PIP_SMALL.idle[1])],
    ['small idle 0, turned', ghostMask(flipMask(PIP_SMALL.idle[0]))],
    ['small run 0', ghostMask(PIP_SMALL.run[0])],
    ['small run 3, turned', ghostMask(flipMask(PIP_SMALL.run[3]))],
    ['small jump 0', ghostMask(PIP_SMALL.jump[0])],
    ['small skid 0, turned', ghostMask(flipMask(PIP_SMALL.skid[0]))],
    ['super idle 0', ghostMask(PIP_SUPER.idle[0])],
    ['super run 1, turned', ghostMask(flipMask(PIP_SUPER.run[1]))],
    ['super land 0', ghostMask(PIP_SUPER.land[0])],
  ]

  it.each(cases)('%s: the rim is pixel for pixel the searched one', (_, ghost) => {
    expect(rimOf(ghost)).toEqual(rimOfBefore(ghost))
  })

  it('stamps a shape grown on every side, as the lamp’s glass is', () => {
    const size = 21
    const disc = Array.from({ length: size }, (_, j) => Array.from({ length: size }, (_, i) => Math.hypot(i - size / 2 + 0.5, j - size / 2 + 0.5) <= 9.6))
    expect(rimAround(disc)).toEqual(before(disc))
    // An empty shape has no rim at all.
    expect(rimAround(Array.from({ length: 4 }, () => [false, false, false]))).toEqual(before(Array.from({ length: 4 }, () => [false, false, false])))
  })
})

/** The widest view the game shows on a 21:9 screen, and a level longer than any planned. */
const WIDEST = 523
const TILES = 200
/** The strips a player would know again: a second palace or island is a repeat, a second cloud is not. */
const KNOWN_AGAIN = ['sun', 'isles', 'palace'] as const

describe('the sky over the Crown', () => {
  it('shows no landmark twice in a level of 200 tiles', () => {
    for (const name of KNOWN_AGAIN) {
      const layer = CROWN_LAYERS.find((l) => l.name === name)!
      expect(layer.drift ?? 0, name).toBe(0)
      expect(layer.width, name).toBeGreaterThanOrEqual(TILES * TILE * layer.factor + WIDEST)
    }
  })

  it('passes at least four different palace fronts on that way, each whole and none over another', () => {
    const { factor } = CROWN_LAYERS.find((l) => l.name === 'palace')!
    const end = (TILES * TILE - 398) * factor + 398
    expect(PALACE_FRONTS.filter((f) => f.x + f.reach <= end).length).toBeGreaterThanOrEqual(4)
    expect(new Set(PALACE_FRONTS.map((f) => f.paint)).size).toBe(PALACE_FRONTS.length)
    PALACE_FRONTS.forEach((f, i) => {
      const next = PALACE_FRONTS[i + 1]
      expect(f.x + f.reach, f.name).toBeLessThan(next === undefined ? PALACE_W : next.x - next.reach)
    })
  })

  it('leaves nothing in a pit but the dusk, which gets darker on the way down', () => {
    for (const layer of CROWN_LAYERS) if (layer.name !== 'deep') expect(layer.fadeTo, layer.name).toBeLessThanOrEqual(HAZE_TOP)
    const down = [CROWN_PAINT.cloudDeep, CROWN_PAINT.deep, CROWN_PAINT.deeper, CROWN_PAINT.deepest, CROWN_PAINT.pit].map(grey)
    for (let i = 1; i < down.length; i++) expect(down[i]).toBeLessThan(down[i - 1] - 15)
  })

  it('moves nothing but clouds and rays', () => {
    const calls = (name: string, frames: number): string => {
      const seen: string[] = []
      const own: Record<string, unknown> = {}
      drawCrownLive(new Proxy(own, { get: (o, k) => (k in o ? o[k as string] : (...a: number[]) => void seen.push(`${String(k)} ${a.map((v) => v.toFixed(2)).join()}`)), set: (o, k, v) => ((o[k as string] = v), true) }) as unknown as CanvasRenderingContext2D, name, frames)
      return seen.join(' ')
    }
    // The rays keep their places, and only breathe.
    expect(calls('sun', 0)).toBe(calls('sun', 500))
    expect(calls('sun', 0)).toContain('lineTo')
    for (const { name } of CROWN_LAYERS) if (name !== 'sun') expect(calls(name, 500), name).toBe('')
  })
})

describe('the ground of the Crown', () => {
  const map = parseLevel(findTestRoom(ID)!.rows)
  const { grid, colours } = kitGrid(map, kit(), paletteFor(ID))
  const value = (x: number, y: number): number => grid.data[y * grid.w + x]
  const fenced = (col: number, row: number): boolean => (kit().fences ?? []).some((f) => col >= f.fromCol && col <= f.toCol && row >= f.fromRow && row <= f.toRow)

  it('fills every solid, and marks what Pip can stand on with the bright line and nothing else', () => {
    const wrong: string[] = []
    let tops = 0
    for (let row = 0; row < map.rows; row++) {
      for (let col = 0; col < map.cols; col++) {
        const ch = tileAt(map, col, row)
        if ((!isSolid(ch) && !isOneWay(ch)) || fenced(col, row)) continue
        const top = row > 0 && !isSolid(tileAt(map, col, row - 1))
        if ((colours[value(col * TILE + 8, row * TILE + 1)] === CROWN_TERRAIN.lip) !== top) wrong.push(`${col},${row} ${top ? 'has no' : 'has a'} bright line`)
        if (top) tops++
        const deep = isSolid(ch) ? TILE : BOARD_H
        for (let y = 0; y < deep; y++) {
          for (let x = 0; x < TILE; x++) {
            const v = value(col * TILE + x, row * TILE + y)
            if (v === 0 || isCrownDecorIndex(v)) wrong.push(`${col},${row} is bare`)
          }
        }
      }
    }
    expect([...new Set(wrong)].slice(0, 5)).toEqual([])
    expect(tops).toBeGreaterThan(150)
  })

  it('paints nothing in the open that has a solid’s colour but the brackets of a board', () => {
    const wrong: string[] = []
    for (let row = 0; row < map.rows; row++) {
      for (let col = 0; col < map.cols; col++) {
        const ch = tileAt(map, col, row)
        if (isSolid(ch)) continue
        const from = isOneWay(ch) ? BOARD_H + BRACKET_H : 0
        for (let y = from; y < TILE; y++) for (let x = 0; x < TILE; x++) if (value(col * TILE + x, row * TILE + y) !== 0 && !isCrownDecorIndex(value(col * TILE + x, row * TILE + y))) wrong.push(`${col},${row}`)
        // No bright line under a board: a bracket is no step.
        if (isOneWay(ch)) for (let y = BOARD_H; y < TILE; y++) for (let x = 0; x < TILE; x++) if (colours[value(col * TILE + x, row * TILE + y)] === CROWN_TERRAIN.lip) wrong.push(`${col},${row} bracket`)
      }
    }
    expect([...new Set(wrong)].slice(0, 5)).toEqual([])
  })

  it('shows what lies behind a fence between its bars, and bars all the way', () => {
    const [f] = kit().fences!
    for (let y = f.fromRow * TILE; y < (f.toRow + 1) * TILE; y++) {
      const row = Array.from({ length: TILE }, (_, x) => value(f.fromCol * TILE + x, y))
      expect(row.some((v) => v !== 0 && !isCrownDecorIndex(v)), `bars at ${y}`).toBe(true)
    }
    const between = value(f.fromCol * TILE + 7, (f.fromRow + 1) * TILE + 4)
    expect(between === 0 || isCrownDecorIndex(between)).toBe(true)
  })

  it('finds every pit from edge to edge, and leaves no wall of a hall in it', () => {
    const pits = pitsOf(map)
    expect(pits.map((p) => [p.x / TILE, (p.x + p.w) / TILE - 1])).toEqual([PLACES.pit, PLACES.far, PLACES.drop, PLACES.last].map(([from, to]) => [from, to]))
    for (const p of pits) {
      expect(p.y).toBe(FLOOR * TILE)
      for (let y = p.y; y < p.y + p.h; y += 5) for (let x = p.x; x < p.x + p.w; x += 3) expect(value(x, y)).toBe(0)
    }
    // Between two floors of different height it begins at the lower one, and a hole under a roof is no less a pit.
    expect(pitsOf(parseLevel(['....', '#...', '#..#', '#..#']))).toEqual([{ x: 16, y: 32, w: 32, h: 32 }])
    expect(pitsOf(parseLevel(['#...', '....', '####']))).toEqual([])
  })
})

describe('World 5’s levels wear the look, and no other place yet', () => {
  it('is asked for by 5-1 to 5-4, the Clockmaker’s 5-B and its own room alone', () => {
    expect(LEVEL_CATALOGUE.filter((level) => isCrown(level.artKit)).map((level) => level.id)).toEqual(['5-1', '5-2', '5-3', '5-4', '5-B'])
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

  const ghost0 = ghostMask(PIP_SMALL.idle[0])
  const gx0 = ECHO.x + Math.round((ECHO.w - ghost0[0].length) / 2)
  const gy0 = ECHO.y - ghost0.length + 1
  const ringX0 = ECHO.x + Math.round((ECHO.w - RING_SIZE) / 2)
  const ringY0 = gy0 - RING_SIZE - 1

  it('keeps his platform’s own colours, and moves the rim with him between two steps', () => {
    const still = draw(crown, {})
    expect(still.at(ECHO.x + 16, ECHO.y + 1)).toBe(INK.echoRim)
    const moving = draw(crown, { x: ECHO.x + 6 }, 0.5)
    for (let x = ECHO.x - 10; x < ECHO.x + 44; x++) for (const y of [ECHO.y - 30, ECHO.y - 4, ECHO.y + 5]) expect(moving.at(x + 3, y)).toBe(still.at(x, y))
  })

  it('wears his rim of night beside his ghost, his platform and his ring, and it moves with him', () => {
    const still = draw(crown, {})
    const plainStill = draw(plain, {})
    // One px outside each of his three parts: the night laid at its strongest, where no other world has it.
    const beside: readonly (readonly [string, number, number, string])[] = [
      ['platform', ECHO.x - 1, ECHO.y + 1, '#2A2661'],
      ['ghost', gx0 - 1, gy0 + 8, '#2A235D'],
      ['ring', ringX0 + 6, ringY0 - 1, '#2A2661'],
    ]
    for (const [what, x, y, ink] of beside) {
      expect(still.at(x, y), what).toBe(ink)
      expect(plainStill.at(x, y), what).not.toBe(ink)
    }
    // The same rim pixel, three px on with the Echo as it is drawn between two steps.
    expect(draw(crown, { x: ECHO.x + 6 }, 0.5).at(ECHO.x - 1 + 3, ECHO.y + 1)).toBe('#2A2661')
  })

  it('keeps his bright edge line at a hidden blink, and lays his body under himself', () => {
    // Hidden: the last-second blink is on an off frame (life 32).
    const hidden = draw(crown, { life: 32 })
    expect(grey(hidden.at(gx0 + 10, gy0 + 14))).toBeGreaterThan(200)
    expect(grey(draw(plain, { life: 32 }).at(gx0 + 10, gy0 + 14))).toBeLessThan(150)
    // His glass is laid under himself at BODY, then drawn again with the shared ghost: stronger than one pass.
    const still = draw(crown, {})
    expect(BODY).toBeGreaterThan(0.5)
    expect(still.at(gx0 + 9, gy0 + 9)).toBe('#4C9FC4')
    expect(draw(plain, {}).at(gx0 + 9, gy0 + 9)).not.toBe('#4C9FC4')
  })

  it('leaves another world’s hidden platform at its own faint strength', () => {
    const hiddenPlain = draw(plain, { life: 32 })
    const hiddenCrown = draw(crown, { life: 32 })
    expect(hiddenPlain.at(ECHO.x + 1, ECHO.y + 1)).toBe('#5E6889')
    expect(grey(hiddenCrown.at(ECHO.x + 1, ECHO.y + 1))).toBeGreaterThan(grey(hiddenPlain.at(ECHO.x + 1, ECHO.y + 1)) + 30)
    expect(BLINK.platform).toBeGreaterThan(0.6)
  })

  it('draws gate, hatch, switch and flags in their own look, and opens what an Echo holds', () => {
    const room = parseLevel(['....................', '......#...#.........', '......#...#.........', '......#DDD#.........', 'S.s..D...........C.F', '####################'])
    const sim = createSim(room)
    const picture = (): Pixels => {
      const px = new Pixels(room.cols * TILE, room.rows * TILE)
      crown.draw(px.ctx, px.wide, 0, 0, {
        map: room, player: sim.player, prevX: sim.player.x, prevY: sim.player.y, echoes: [], enemies: [], mushrooms: [], switches: sim.switches, timedDoors: [], cargo: [], nimbus: sim.nimbus, props: sim.props,
        frames: 10, usedBlocks: sim.usedBlocks, tick: 0, alpha: 1, power: 'small', invuln: 0, checkpointClaimed: false, respawnX: TILE, pose: 'idle', poseFrame: 0, facing: 1, juice: new Juice(),
      } as unknown as WorldState)
      return px
    }
    const count = (px: Pixels, ink: string, col: number, row: number, cols: number, rows: number): number => {
      let n = 0
      for (let y = row * TILE; y < (row + rows) * TILE; y++) for (let x = col * TILE; x < (col + cols) * TILE; x++) if (px.at(x, y) === ink.toUpperCase()) n++
      return n
    }
    const shut = picture()
    for (const [what, n, least] of [
      ['the gate’s glass', count(shut, INK.echo, 5, 2, 1, 3), 30], ['the switch', count(shut, INK.echo, 2, 4, 1, 1), 5], ['the hatch’s ledge', count(shut, CROWN_TERRAIN.lip, 7, 1, 3, 1), 80],
      ['its glass', count(shut, INK.echo, 7, 1, 3, 1), 25], ['the flag', count(shut, CROWN_INKS.p, 17, 1, 1, 4), 20], ['the goal', count(shut, CROWN_INKS.I, 18, 1, 2, 4), 100],
    ] as const) expect(n, what).toBeGreaterThan(least)
    for (const door of sim.switches.doors) door.open = true
    const open = picture()
    // The doorway and the shaft show what lies behind them.
    expect(count(open, INK.echo, 5, 2, 1, 3)).toBe(0)
    expect(open.at(5 * TILE + 8, 3 * TILE)).toBe(NOTHING)
    expect(open.at(8 * TILE + 8, 2 * TILE)).toBe(NOTHING)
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

describe('the Crown’s own pictures', () => {
  const ROOM = parseLevel(findTestRoom(ID)!.rows)
  let room: WorldPainter
  beforeAll(() => {
    installPixelCanvas()
    const palette = paletteFor(ID)
    room = new WorldPainter(palette, kit(), bakeSprites(palette))
  }, 60_000)
  const drawRoom = (camX: number, camY: number, frames = 0, reducedMotion = false, w = 398, h = 224): Pixels => {
    const sim = createSim(ROOM)
    const px = new Pixels(w, h)
    const juice = new Juice()
    juice.reducedMotion = reducedMotion
    room.draw(px.ctx, w, camX, camY, {
      map: ROOM, player: sim.player, prevX: sim.player.x, prevY: sim.player.y, echoes: [], enemies: [], mushrooms: [], switches: sim.switches, timedDoors: [], cargo: [], nimbus: sim.nimbus, props: sim.props,
      frames, usedBlocks: sim.usedBlocks, tick: 0, alpha: 1, power: 'small', invuln: 0, checkpointClaimed: false, respawnX: TILE, pose: 'idle', poseFrame: 0, facing: 1, juice,
    } as unknown as WorldState)
    return px
  }

  it('paints the dusk in every pit', () => {
    const art = new CrownArt(kit())
    const seen: number[][] = []
    const ctx = { drawImage: (img: { width: number; height: number }, x: number, y: number) => void seen.push([x, y, img.width, img.height]) } as unknown as CanvasRenderingContext2D
    art.drawPits(ctx, ROOM, 10000, 0)
    expect(seen).toEqual(pitsOf(ROOM).map((p) => [p.x, p.y, p.w, p.h]))
  })

  it('draws the worn strip on the floor, its two end lamps without a dark outline', () => {
    const camY = 128
    const px = drawRoom(1850, camY)
    const [x, floor] = [121 * TILE, 18 * TILE]
    // The polished white middle of the strip lies over the floor's ledge.
    expect(px.at(x + 40 - 1850, floor + 1 - camY)).toBe('#FFFFFF')
    // Each lamp's glass is lit, and where its dark outline stood the hall's wall shows instead.
    expect(px.at(x - 3 + 2 - 1850, floor - 7 - camY)).toBe('#FEF2D6')
    expect(px.at(x + 80 - 3 + 2 - 1850, floor - 7 - camY)).toBe('#FEF2D6')
    expect(grey(px.at(x - 3 - 1 - 1850, floor - 10 - camY))).toBeGreaterThan(100)
    expect(grey(px.at(x + 80 - 3 - 1 - 1850, floor - 10 - camY))).toBeGreaterThan(100)
  })

  it('plays the shown pictures, and at rest under reduced motion shows the lamps and the rolling Chaser still', () => {
    const camY = 128
    const patch = (px: Pixels, lampX: number, camX: number): string => {
      const left = Math.round(lampX) - 12
      const top = 18 * TILE - 43
      let out = ''
      for (let y = 0; y < 43; y++) for (let x = 0; x < 24; x++) out += px.at(left + x - camX, top + y - camY)
      return out
    }
    // The two plain lamps at rest, and the two that go and come, held still by reduced motion.
    const rest = drawRoom(1200, camY)
    expect(rest.at(1319 - 1200, 262 - camY)).toBe('#9FE8FF')
    expect(rest.at(1383 - 1200, 262 - camY)).toBe('#4B4168')
    const lit = patch(rest, 82.5 * TILE, 1200)
    const dark = patch(rest, 86.5 * TILE, 1200)
    const still = drawRoom(2800, camY, 50, true)
    expect(patch(still, 181.5 * TILE, 2800)).toBe(lit)
    expect(patch(still, 184.5 * TILE, 2800)).toBe(dark)
    // Moving, the same two are in flight or away, not at rest.
    const moving = drawRoom(2800, camY, 50, false)
    expect(patch(moving, 181.5 * TILE, 2800)).not.toBe(lit)
    expect(patch(moving, 184.5 * TILE, 2800)).not.toBe(dark)
    // The rolling Chaser stands under reduced motion with no dust behind him; moving, the dust is there.
    const rolling = 202 * TILE
    const dust = (px: Pixels): number => {
      let n = 0
      for (let y = 280; y < 288; y++) for (let x = rolling + 18; x < rolling + 27; x++) if (px.at(x - 3150, y - camY) !== NOTHING) n++
      return n
    }
    expect(dust(drawRoom(3150, camY, 10, true))).toBe(0)
    expect(dust(drawRoom(3150, camY, 10, false))).toBeGreaterThan(0)
  })
})
