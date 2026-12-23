// What the painter itself hands the canvas for two of the 3-1 room's signs, read off a recording context as
// `tether.test.ts` does: how long the SUPER sign stays, and where the warp hint's box goes.
import { beforeEach, describe, expect, it } from 'vitest'
import { NO_ASSISTS } from '../../game/assists.ts'
import { createSim, type SimState } from '../../game/sim.ts'
import { TILE } from '../../physics/constants.ts'
import { parseLevel } from '../../physics/tilemap.ts'
import { textWidth } from '../../render/art/font.ts'
import { paletteFor } from '../../render/art/palette.ts'
import { VIEW_H } from '../../render/camera.ts'
import { Juice } from '../../render/juice.ts'
import { WarpFx } from '../../render/warp-fx.ts'
import { SUPER_GROW_F, WorldPainter, type WorldState } from '../../render/world.ts'
import { simRulesFor } from '../sim-rules.ts'
import { LEVEL_META, LEVEL_ROWS } from './test-leave-a-light.level.ts'
import { LEVEL_META as OLD_META, LEVEL_ROWS as OLD_ROWS } from './test-warp-well.level.ts'

interface Dab { readonly w: number; readonly ink: string }

function makeContext(): { ctx: CanvasRenderingContext2D; dabs: Dab[] } {
  const dabs: Dab[] = []
  const gradient = { addColorStop: (): void => {} }
  const pixels = (w: number, h: number): { data: Uint8ClampedArray; width: number; height: number } =>
    ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h })
  const target: Record<string, unknown> = {
    fillStyle: '', strokeStyle: '', font: '', globalAlpha: 1,
    fillRect: (_x: number, _y: number, w: number): void => { dabs.push({ w, ink: String(target.fillStyle) }) },
    createLinearGradient: () => gradient, createRadialGradient: () => gradient, createPattern: () => null,
    createImageData: pixels, getImageData: (_x: number, _y: number, w: number, h: number) => pixels(w, h),
  }
  const ctx = new Proxy(target, { get: (o, k) => (k in o ? o[k as string] : (): void => {}) })
  return { ctx: ctx as unknown as CanvasRenderingContext2D, dabs }
}

beforeEach(() => {
  ;(globalThis as unknown as { document: unknown }).document = {
    createElement: () => ({ width: 0, height: 0, getContext: () => makeContext().ctx }),
  }
})

function stateOf(sim: SimState, over: Partial<WorldState> = {}): WorldState {
  return {
    map: sim.map, player: sim.player, prevX: sim.player.x, prevY: sim.player.y, echoes: sim.field.echoes,
    wells: sim.wells, enemies: sim.enemies.enemies, mushrooms: sim.powers.mushrooms, switches: sim.switches,
    nimbus: sim.nimbus, props: sim.props, frames: sim.frames, usedBlocks: sim.usedBlocks, tick: 0, alpha: 1,
    power: sim.power, superCheckpoint: sim.superCheckpoint, invuln: 0, checkpointClaimed: false, respawnX: 0,
    pose: 'idle', poseFrame: 0, facing: 1, juice: new Juice(), ...over,
  }
}

describe('the SUPER sign as drawn', () => {
  const palette = paletteFor('test-leave-a-light')
  const painter = (): WorldPainter => new WorldPainter(palette, LEVEL_META.artKit)
  const signW = textWidth('SUPER') + 10
  const room = (): SimState => {
    const sim = createSim(parseLevel(LEVEL_ROWS), NO_ASSISTS, simRulesFor('test-leave-a-light'))
    const flag = sim.superCheckpoint
    if (flag == null) throw new Error('the room has no midpoint flag')
    sim.player.x = flag.x + 2
    sim.player.y = flag.y + TILE - sim.player.h
    return sim
  }
  const shows = (p: WorldPainter, sim: SimState, frames: number, power: 'small' | 'super'): boolean => {
    const { ctx, dabs } = makeContext()
    p.draw(ctx, 320, sim.player.x - 160, sim.player.y - 100, stateOf(sim, { frames, power }))
    return dabs.some((d) => d.w === signW && d.ink === palette.brass)
  }

  it('lasts the same number of steps however often the screen draws', () => {
    const lasts = (drawsPerStep: number): number => {
      const p = painter()
      const sim = room()
      expect(shows(p, sim, 100, 'small')).toBe(false)
      let steps = 0
      for (let f = 101; f < 101 + SUPER_GROW_F + 20; f++) {
        let up = false
        for (let d = 0; d < drawsPerStep; d++) up = shows(p, sim, f, 'super')
        if (up) steps += 1
      }
      return steps
    }
    const once = lasts(1)
    expect(once).toBeGreaterThan(45)
    expect(once).toBeLessThan(SUPER_GROW_F)
    expect(lasts(2)).toBe(once)
  })

  it('waits through a pause, and is gone after a restart', () => {
    const p = painter()
    const sim = room()
    shows(p, sim, 100, 'small')
    for (let i = 0; i < 200; i++) expect(shows(p, sim, 101, 'super')).toBe(true)
    expect(shows(p, sim, 0, 'small')).toBe(false)
    expect(shows(p, sim, 1, 'small')).toBe(false)
  })
})

describe('the warp hint at a sign, as drawn', () => {
  const hintAtSign = (rows: readonly string[], id: string, kit: ConstructorParameters<typeof WorldPainter>[1]): { boxY: number; headY: number; feetY: number } => {
    const sim = createSim(parseLevel(rows), NO_ASSISTS, simRulesFor(id))
    const row = rows.findIndex((r) => r.includes('i'))
    sim.player.x = rows[row].indexOf('i') * TILE
    sim.player.y = (row + 1) * TILE - sim.player.h
    const warp = new WarpFx()
    warp.hintF = 30
    const p = new WorldPainter(paletteFor(id), kit)
    p.draw(makeContext().ctx, 320, sim.player.x - 160, sim.player.y - VIEW_H / 2, stateOf(sim, { warp }))
    const box = p.warpHint()
    if (box === null) throw new Error('no hint drawn')
    return { boxY: box.y, headY: sim.player.y, feetY: sim.player.y + sim.player.h }
  }

  it('goes under Pip at 3-1’s warp board, which it would hide', () => {
    const { boxY, feetY } = hintAtSign(LEVEL_ROWS, 'test-leave-a-light', LEVEL_META.artKit)
    expect(boxY).toBeGreaterThan(feetY)
  })

  it('stays over Pip’s head in the old warp-well room', () => {
    const { boxY, headY } = hintAtSign(OLD_ROWS, 'test-warp-well', OLD_META.artKit)
    expect(boxY).toBeLessThan(headY)
  })
})
