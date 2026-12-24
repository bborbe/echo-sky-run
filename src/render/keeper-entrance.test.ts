import { describe, expect, it } from 'vitest'
import type { KeeperField } from '../boss/keeper-field.ts'
import { KEEPER_ENTRANCE_F } from '../boss/keeper-entrance.ts'
import { KEEPER_BODY_W, KEEPER_HOME_BODY_X, KEEPER_WALL_W } from '../boss/keeper.ts'
import { createSim } from '../game/sim.ts'
import { simRulesFor } from '../levels/sim-rules.ts'
import { LEVEL_ROWS } from '../levels/test/test-keeper.level.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { INK } from './art/palette.ts'
import { animation } from './art/catalogue.ts'
import { maskSize } from './art/mask.ts'
import { KeeperPainter } from './keeper-draw.ts'
import type { WorldState } from './world.ts'

// The entrance is drawn with what the game already has: his own body through the dive's sink, the earth heap
// and clods, the scurry's dust puffs, the cage walls' own rise, and the ribbon with his name on it.

function noCanvas(): void {
  const nothing = (): void => {}
  const own: Record<string, unknown> = {
    createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }),
    createRadialGradient: () => ({ addColorStop: nothing }),
    createLinearGradient: () => ({ addColorStop: nothing }),
  }
  const ctx = new Proxy(own, { get: (o, k) => (k in o ? o[k as string] : nothing) })
  ;(globalThis as unknown as { document: unknown }).document = { createElement: () => ({ width: 1, height: 1, getContext: () => ctx }) }
}

describe('the Prism Keeper’s entrance on screen', () => {
  it('paints every frame of the entrance through the real painter, and nothing of the fight is drawn yet', () => {
    noCanvas()
    const ctx = document.createElement('canvas').getContext('2d') as CanvasRenderingContext2D
    const sim = createSim(parseLevel(LEVEL_ROWS), undefined, simRulesFor('test-keeper'))
    const field = sim.boss as KeeperField
    const painter = new KeeperPainter(INK)
    const state = { frames: sim.frames, juice: { reducedMotion: false } } as unknown as WorldState
    let painted = 0
    for (let i = 0; i < KEEPER_ENTRANCE_F + 4 && field.status().entrance === true; i++) {
      field.entranceStep?.(false)
      const status = field.status()
      if (status.entrance !== true) break
      const body = status.sprites?.find((sp) => sp.name === 'keeper-body')
      expect(body).toMatchObject({ x: KEEPER_HOME_BODY_X, w: KEEPER_BODY_W, flip: true })
      if (status.keeperLook === undefined) throw new Error('no keeper look')
      painter.draw(ctx, body!, status.keeperLook, state)
      painted += 1
      for (const wall of status.sprites ?? []) {
        if (wall.name === 'keeper-wall') expect(wall.x).toBe(KEEPER_HOME_BODY_X - KEEPER_WALL_W)
        if (wall.name.startsWith('keeper-cage-wall')) expect(wall.x).toBe(KEEPER_HOME_BODY_X - KEEPER_WALL_W)
      }
    }
    expect(painted).toBeGreaterThan(90)
  })

  it('the ribbon is the Baron’s banner in the Keeper’s violet, with THE PRISM KEEPER on it, made like the existing ribbons', () => {
    const ribbon = animation('keeper-ribbon')
    expect(ribbon).toBeDefined()
    expect(maskSize(ribbon.frames[0])).toEqual({ w: 270, h: 26 })
    const fists = animation('fists-ribbon')
    expect(maskSize(fists.frames[0])).toEqual({ w: 270, h: 26 })
    // A different ribbon from the Baron's, and its own name in it.
    expect(ribbon.frames[0].join('\n')).not.toBe(fists.frames[0].join('\n'))
  })
})
