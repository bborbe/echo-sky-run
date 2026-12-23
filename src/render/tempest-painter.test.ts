// Every machine of Tempest Works through the real `WorldPainter`: that it is called at all, in the right order, and with
// nothing drawn over it. What each machine shows is `tempest-machines.test.ts`.

import { beforeAll, describe, expect, it } from 'vitest'
import type { Echo } from '../echo/echo.ts'
import { createSim, stepSim, type SimState } from '../game/sim.ts'
import type { CargoSpec } from '../game/cargo.ts'
import { TILE } from '../physics/constants.ts'
import { NO_INPUT } from '../physics/player.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { INK, TEMPEST_PAINT as P, TEMPEST_TERRAIN as T, TEMPEST_THEME, paletteFor } from './art/palette.ts'
import { Juice } from './juice.ts'
import { Pixels, installPixelCanvas } from './pixel-canvas.ts'
import { bakeSprites, WorldPainter, type WorldState } from './world.ts'

const MAP = parseLevel([
  // 0         1         2         3
  // 0123456789012345678901234567890123456789
  '........................................',
  '........................................',
  'S......................................F',
  '........................................',
  '..............====......................',
  '........................z...............',
  '.C......................z.s..D..T..s.K..',
  '###}}}}}}}}}}#~~~~#>>>>#################',
  '###}}}}Z}}}}}#~c~~######################',
  '########################################',
])
const STILL = { axis: 'y', tiles: 0, speed: 1, holdF: 60 } as const
const CARGO: readonly CargoSpec[] = [
  { look: 'container', solid: true, col: 19, row: 1, cols: 3, rows: 2, path: STILL },
  { look: 'pallet', col: 8, row: 4, cols: 2, rows: 1, path: STILL },
]
/** An eel's announcement, a saw's warning, and a timed door shut and half filled. */
const FRAME = 160

let painter: WorldPainter
beforeAll(() => {
  installPixelCanvas()
  const palette = paletteFor('test-tempest')
  painter = new WorldPainter(palette, { name: 'tempest-works' }, bakeSprites(palette))
}, 60_000)

function room(): SimState {
  return createSim(MAP, undefined, { cargo: CARGO })
}
function picture(sim: SimState, frames = FRAME): Pixels {
  const px = new Pixels(MAP.cols * TILE, MAP.rows * TILE)
  painter.draw(px.ctx, px.wide, 0, 0, {
    map: MAP, player: sim.player, prevX: sim.player.x, prevY: sim.player.y, echoes: sim.field.echoes, enemies: [], mushrooms: [], switches: sim.switches,
    timedDoors: sim.timedDoors, cargo: sim.cargo.cargo, nimbus: sim.nimbus, props: sim.props, frames, usedBlocks: sim.usedBlocks, tick: 0, alpha: 1, power: 'small',
    invuln: 0, checkpointClaimed: true, respawnX: TILE, pose: 'idle', poseFrame: 0, facing: 1, juice: new Juice(),
  } as unknown as WorldState)
  return px
}
/** How many pixels of a box of tiles have exactly this colour: a veil over them would change it. */
function count(px: Pixels, ink: string, col: number, row: number, cols: number, rows: number): number {
  let n = 0
  for (let y = row * TILE; y < (row + rows) * TILE; y++) for (let x = col * TILE; x < (col + cols) * TILE; x++) if (px.at(x, y) === ink) n++
  return n
}

describe('Tempest Works through the real painter', () => {
  it('draws every machine, and nothing over it', () => {
    const px = picture(room())
    const seen = {
      'the current': count(px, P.foam, 3, 7, 3, 2) > 30,
      'the water’s line': count(px, P.waterLit, 3, 7, 10, 1) >= 160,
      'still water': count(px, P.waterLit, 14, 7, 4, 1) >= 64,
      'the coin over its water': count(px, TEMPEST_THEME.ink!.brass!, 15, 8, 1, 1) > 20,
      'the eel': count(px, P.eel, 5, 8, 5, 1) > 60,
      'its warning': count(px, T.hazard, 5, 7, 5, 2) > 20,
      'the grating': count(px, T.lip, 14, 4, 4, 1) >= 64,
      'the belt': count(px, T.panel, 19, 7, 4, 1) > 40,
      'the saw': count(px, T.hazard, 24, 5, 1, 1) > 15,
      'the switch': count(px, INK.echo, 26, 6, 1, 1) > 20,
      'its sign': count(px, T.panel, 26, 4, 1, 1) > 30,
      'the gate': count(px, T.trimLit, 29, 4, 1, 3) > 60,
      'the gate’s sign': count(px, T.panel, 29, 5, 1, 1) > 30,
      'the timed door': count(px, T.glass, 32, 4, 1, 3) > 100,
      'the switch-started door': count(px, T.panelDark, 37, 4, 1, 3) > 60,
      'the hanging block': count(px, T.lip, 19, 1, 3, 1) >= 46 && count(px, T.hazard, 19, 2, 3, 1) > 60,
      'the hanging plate': count(px, T.lip, 8, 4, 2, 1) >= 32,
      'the checkpoint': count(px, TEMPEST_THEME.ink!.leaf!, 1, 4, 2, 2) > 80,
    }
    expect(Object.entries(seen).filter(([, ok]) => !ok).map(([what]) => what)).toEqual([])
  })

  it('shows an Echo on a switch: button down, both signs lit, the gate open, and no other switch', () => {
    const sim = room()
    // Its underside inside the switch's tile, as one left on the button.
    sim.field.echoes.push({ x: 26 * TILE - 8, y: 7 * TILE - 6, prevX: 26 * TILE - 8, prevY: 7 * TILE - 6, w: 32, h: 4, life: 200 } as Echo)
    const shut = picture(room())
    stepSim(sim, { ...NO_INPUT, echoPressed: false })
    expect(sim.switches.doors[0].open).toBe(true)
    const px = picture(sim)
    // The groove of a raised button is gone once it is held down.
    expect([count(shut, INK.echoDeep, 26, 6, 1, 1) > 5, count(px, INK.echoDeep, 26, 6, 1, 1)]).toEqual([true, 0])
    expect([count(shut, INK.echo, 29, 4, 1, 3), count(px, INK.echo, 29, 4, 1, 1) > 30]).toEqual([0, true])
    expect(count(px, T.trimLit, 29, 5, 1, 2)).toBeLessThan(count(shut, T.trimLit, 29, 5, 1, 2) / 3)
    expect(count(px, T.panel, 35, 4, 1, 1)).toBe(count(shut, T.panel, 35, 4, 1, 1))
  })

  it('leaves the switch of a switch-started door dark under an Echo, which cannot start it, and lights it under Pip', () => {
    const sim = room()
    sim.field.echoes.push({ x: 35 * TILE - 8, y: 7 * TILE - 6, prevX: 35 * TILE - 8, prevY: 7 * TILE - 6, w: 32, h: 4, life: 200 } as Echo)
    const up = count(picture(room()), INK.echoDeep, 35, 6, 1, 1)
    expect(up).toBeGreaterThan(5)
    expect(count(picture(sim), INK.echoDeep, 35, 6, 1, 1)).toBeGreaterThan(0)
    const pressed = room()
    Object.assign(pressed.player, { x: 35 * TILE + 2, y: 7 * TILE - pressed.player.h })
    expect(count(picture(pressed), INK.echo, 35, 4, 1, 1)).toBeGreaterThan(30)
  })
})
