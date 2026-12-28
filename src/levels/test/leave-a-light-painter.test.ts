// What the painter itself hands the canvas for two of the 3-1 room's signs, read off a recording context as
// `tether.test.ts` does: how long the SUPER sign stays, and where the warp hint's box goes.
import { beforeEach, describe, expect, it } from 'vitest'
import { NO_ASSISTS } from '../../game/assists.ts'
import { createSim, type SimState } from '../../game/sim.ts'
import { TILE } from '../../physics/constants.ts'
import { parseLevel } from '../../physics/tilemap.ts'
import { createPlayer } from '../../physics/player.ts'
import { textWidth } from '../../render/art/font.ts'
import { paletteFor } from '../../render/art/palette.ts'
import { VIEW_H } from '../../render/camera.ts'
import { FLAG_GREW_TEXT, Juice } from '../../render/juice.ts'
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

  // One painter for all three tests: baking the art is the slow part. A step count that goes back resets the sign.
  let p: WorldPainter
  let sim: SimState
  beforeEach(() => {
    p ??= new WorldPainter(palette, LEVEL_META.artKit)
    sim ??= room()
  })

  it('lasts by the game’s steps, however often the screen draws', () => {
    const upAt = (step: number): boolean => shows(p, sim, 100 + step, 'super')
    // The screen draws every step here once, and there eight times: the sign is up on the same steps.
    const lasts = (drawsPerStep: number): readonly boolean[] => {
      shows(p, sim, 0, 'small')
      expect(shows(p, sim, 100, 'small')).toBe(false)
      const up: boolean[] = []
      for (let step = 1; step <= SUPER_GROW_F; step += 6) {
        for (let d = 1; d < drawsPerStep; d++) upAt(step)
        up.push(upAt(step))
      }
      return up
    }
    const once = lasts(1)
    expect(once[0]).toBe(true)
    expect(once.at(-1)).toBe(false)
    expect(once.filter((up) => up).length * 6).toBeGreaterThan(45)
    expect(lasts(8)).toEqual(once)
  })

  it('waits through a pause', () => {
    shows(p, sim, 0, 'small')
    shows(p, sim, 100, 'small')
    for (let i = 0; i < 90; i++) expect(shows(p, sim, 101, 'super')).toBe(true)
  })

  it('is gone after a restart, also when that comes back to the same step', () => {
    shows(p, sim, 0, 'small')
    shows(p, sim, 100, 'small')
    expect(shows(p, sim, 101, 'super')).toBe(true)
    expect(shows(p, sim, 0, 'small')).toBe(false)
    expect(shows(p, sim, 101, 'small')).toBe(false)
  })

  it('gives the word to the flag-growth bubble when the reason is up, keeping the burst', () => {
    const drawWith = (juice: Juice, frames: number, power: 'small' | 'super'): readonly Dab[] => {
      const { ctx, dabs } = makeContext()
      p.draw(ctx, 320, sim.player.x - 160, sim.player.y - 100, stateOf(sim, { frames, power, juice }))
      return dabs
    }
    drawWith(new Juice(), 0, 'small')
    drawWith(new Juice(), 100, 'small')
    const j = new Juice()
    j.grewCue = 30
    const dabs = drawWith(j, 101, 'super')
    // One sign above Pip's head: the SUPER word stands down for the reason bubble, the burst stays.
    expect(dabs.some((d) => d.w === signW && d.ink === palette.brass), 'no SUPER word').toBe(false)
    expect(dabs.some((d) => d.w === textWidth(FLAG_GREW_TEXT) + 8 && d.ink === palette.brass), 'the flag reason bubble').toBe(true)
    expect(p.grewCue()?.text).toBe(FLAG_GREW_TEXT)
    // Without the reason up, the word is back on the same step.
    drawWith(new Juice(), 0, 'small')
    drawWith(new Juice(), 100, 'small')
    const plain = drawWith(new Juice(), 101, 'super')
    expect(plain.some((d) => d.w === signW && d.ink === palette.brass), 'the SUPER word').toBe(true)
  })

  it('draws no flag-growth bubble over a refusal bubble: the refusal wins the spot above Pip', () => {
    const drawWith = (juice: Juice, frames: number, power: 'small' | 'super'): void => {
      const { ctx } = makeContext()
      p.draw(ctx, 320, sim.player.x - 160, sim.player.y - 100, stateOf(sim, { frames, power, juice }))
    }
    drawWith(new Juice(), 0, 'small')
    drawWith(new Juice(), 100, 'small')
    const j = new Juice()
    j.grewCue = 30
    j.refusedCue = 30
    j.refusedText = 'JUMP THEN C'
    drawWith(j, 101, 'super')
    expect(p.grewCue()).toBeNull()
    expect(p.refusalCue()?.text).toBe('JUMP THEN C')
  })

  it('stands clear of the flag it explains: the bubble’s foot is above the pennant', () => {
    const flag = sim.superCheckpoint
    if (flag == null) throw new Error('the room has no midpoint flag')
    const feet = flag.y + TILE
    // A Super Pip on the flag tile: 26 px tall, his feet on the tile's floor where the 48 px flag stands.
    sim.player = createPlayer(flag.x + 2, feet - 26, 26)
    const drawWith = (juice: Juice, frames: number): void => {
      const { ctx } = makeContext()
      p.draw(ctx, 320, sim.player.x - 160, sim.player.y - 100, stateOf(sim, { frames, power: 'super', juice }))
    }
    drawWith(new Juice(), 0)
    drawWith(new Juice(), 100)
    const j = new Juice()
    j.grewCue = 30
    drawWith(j, 101)
    const box = p.grewCue()
    expect(box).not.toBeNull()
    // The pennant is the top 5 rows of the 48 px flag sprite standing on the feet: feet - 48 .. feet - 43.
    expect(box!.y + box!.h, 'the bubble’s foot stays above the pennant').toBeLessThanOrEqual(Math.round(feet - 48 - 4))
  })

  it('World 3: a refused C a few frames after the flag leaves one bubble, no SUPER word, and the reason after', () => {
    const drawWith = (juice: Juice, frames: number, power: 'small' | 'super'): readonly Dab[] => {
      const { ctx, dabs } = makeContext()
      p.draw(ctx, 320, sim.player.x - 160, sim.player.y - 100, stateOf(sim, { frames, power, juice }))
      return dabs
    }
    drawWith(new Juice(), 0, 'small')
    drawWith(new Juice(), 100, 'small')
    // The flag grows him at frame 101; a refused C a few frames later holds the refusal bubble.
    const during = new Juice()
    during.grewCue = 88
    during.refusedCue = 70
    during.refusedText = 'JUMP THEN C'
    const dabs = drawWith(during, 103, 'super')
    expect(p.refusalCue()?.text).toBe('JUMP THEN C')
    expect(p.grewCue()).toBeNull()
    expect(dabs.some((d) => d.w === signW && d.ink === palette.brass), 'no SUPER word under the refusal').toBe(false)
    // The refusal gone: the flag reason shows for its remaining time, still without the SUPER word.
    const after = new Juice()
    after.grewCue = 16
    const later = drawWith(after, 180, 'super')
    expect(p.refusalCue()).toBeNull()
    expect(p.grewCue()?.text).toBe(FLAG_GREW_TEXT)
    expect(later.some((d) => d.w === signW && d.ink === palette.brass), 'no SUPER word').toBe(false)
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
