// An Echo that floats in Tempest Works' water, and Pip on it, through the real `WorldPainter`: the picture shows them where
// they are. Drawn lower, there is air over his head where the game has a ceiling.
import { beforeAll, describe, expect, it } from 'vitest'
import type { Echo } from '../echo/echo.ts'
import { createSim } from '../game/sim.ts'
import { TILE } from '../physics/constants.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { TEMPEST_PAINT as P, paletteFor } from './art/palette.ts'
import { Juice } from './juice.ts'
import { Pixels, installPixelCanvas } from './pixel-canvas.ts'
import { bakeSprites, WorldPainter, type WorldState } from './world.ts'

const MAP = parseLevel(['S..............F', '................', '................', '................', '................', '####}}}}~~~~####', '####}}}}~~~~####', '################'])
const LINE = 5 * TILE
const LEFT = 6 * TILE

let painter: WorldPainter
beforeAll(() => {
  installPixelCanvas()
  const palette = paletteFor('test-tempest')
  painter = new WorldPainter(palette, { name: 'tempest-works' }, bakeSprites(palette))
}, 60_000)

/** The room with an Echo whose underside is at `under`, or with none, and Pip on it or far away. */
function picture(under: number | null, rider: boolean): Pixels {
  const sim = createSim(MAP, undefined, {})
  const echo = { x: LEFT, y: (under ?? 0) - 4, prevX: LEFT, prevY: (under ?? 0) - 4, w: 32, h: 4, life: 200 } as Echo
  Object.assign(sim.player, rider ? { x: LEFT + 10, y: echo.y - sim.player.h, grounded: true } : { x: TILE, y: LINE - sim.player.h, grounded: true })
  const px = new Pixels(MAP.cols * TILE, MAP.rows * TILE)
  painter.draw(px.ctx, px.wide, 0, 0, {
    map: MAP, player: sim.player, prevX: sim.player.x, prevY: sim.player.y, echoes: under === null ? [] : [echo], enemies: [], mushrooms: [], switches: sim.switches,
    nimbus: sim.nimbus, props: sim.props, frames: 30, usedBlocks: sim.usedBlocks, tick: 0, alpha: 1, power: 'small', invuln: 0, checkpointClaimed: false,
    respawnX: 0, pose: 'idle', poseFrame: 0, facing: 1, juice: new Juice(),
  } as unknown as WorldState)
  return px
}
/** The first row, over `under`, that differs between two pictures in the columns from `from` to `to`. */
function firstRow(a: Pixels, b: Pixels, from: number, to: number, under: number): number {
  for (let y = 0; y < a.high; y++) for (let x = from; x < to; x++) if (a.at(x, y) !== b.at(x, y)) return y - under
  return Infinity
}

describe('an Echo in the water', () => {
  it('is drawn at most a pixel under where it is, and so is Pip on it', () => {
    const AIR = LINE - 24
    // Beside the ghost only its platform is seen; what Pip adds to the picture is Pip.
    const platform = (under: number): number => firstRow(picture(under, false), picture(null, false), LEFT, LEFT + 5, under)
    const pip = (under: number): number => firstRow(picture(under, true), picture(under, false), LEFT, LEFT + 32, under)
    for (const [who, top] of [['the Echo', platform], ['Pip', pip]] as const) {
      expect(top(AIR), who).toBeLessThan(0)
      const lower = top(LINE) - top(AIR)
      expect([lower >= 0, lower <= 1], `${who}: ${lower} px lower`).toEqual([true, true])
    }
  })

  it('still floats: the water comes up to it, and foam laps over both ends of its edge', () => {
    const px = picture(LINE, false)
    const row = (y: number, from: number, to: number): string[] => Array.from({ length: to - from }, (_, i) => px.at(from + i, y))
    expect(new Set(row(LINE + 1, LEFT + 8, LEFT + 24))).toEqual(new Set([P.waterDeep]))
    for (const from of [LEFT, LEFT + 28]) expect(row(LINE, from, from + 4)).toEqual(Array(4).fill(P.foam))
    expect(row(LINE, LEFT + 10, LEFT + 22)).not.toContain(P.foam)
  })
})
