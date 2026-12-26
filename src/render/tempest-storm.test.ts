import { describe, expect, it } from 'vitest'
import { artKitFor, type TempestKit } from '../levels/art-kit.ts'
import { FLOOD, RIM } from '../levels/test/test-4-4.level.ts'
import { TILE } from '../physics/constants.ts'
import { isSolid, parseLevel, tileAt } from '../physics/tilemap.ts'
import { LEVEL_ROWS as ROOM_ROWS } from '../levels/test/test-4-4.level.ts'
import { TEMPEST_PAINT as P, paletteFor } from './art/palette.ts'
import { TempestArt } from './tempest-draw.ts'
import { STORM_F, STORM_FIRST_F, STORM_SECOND_FROM_F, STORM_SECOND_F, drawStorm, inStorm, stormAt, stormGlow } from './tempest-storm.ts'
import type { Ctx } from './scene-brush.ts'

interface Dab { readonly x: number; readonly y: number; readonly w: number; readonly h: number; readonly ink: string; readonly alpha: number }

function stubCanvas(): void {
  ;(globalThis as unknown as { document: unknown }).document = {
    createElement: () => {
      const target: Record<string, unknown> = { fillStyle: '', globalAlpha: 1, fillRect: () => {}, createRadialGradient: () => ({ addColorStop: () => {} }), createLinearGradient: () => ({ addColorStop: () => {} }) }
      return { width: 0, height: 0, getContext: () => new Proxy(target, { get: (o, k) => (k in o ? o[k as string] : (): void => {}), set: (o, k, v) => Reflect.set(o, k, v) }) }
    },
  }
}

/** One Tempest Works look drawn frame after frame: each call returns the rectangles painted on that frame. */
function painter(kit: TempestKit): (frame: number, still: boolean, pipX: number, pipY: number, viewTop?: number) => Dab[] {
  stubCanvas()
  const art = new TempestArt(kit, paletteFor('4-4'))
  const map = parseLevel(ROOM_ROWS)
  return (frame: number, still: boolean, pipX: number, pipY: number, viewTop = 0): Dab[] => {
    const rects: Dab[] = []
    const target: Record<string, unknown> = {
      fillStyle: '',
      globalAlpha: 1,
      fillRect: (x: number, y: number, w: number, h: number): void => void rects.push({ x, y, w, h, ink: String(target.fillStyle), alpha: Number(target.globalAlpha) }),
      stroke: () => {},
      createRadialGradient: () => ({ addColorStop: () => {} }),
      createLinearGradient: () => ({ addColorStop: () => {} }),
    }
    const ctx = new Proxy(target, { get: (o, k) => (k in o ? o[k as string] : (): void => {}), set: (o, k, v) => Reflect.set(o, k, v) }) as unknown as Ctx
    art.draw(ctx, map, map.cols * TILE, 0, frame, still, undefined, undefined, pipX, pipY, viewTop)
    return rects
  }
}

const KIT = artKitFor('4-4') as TempestKit
const MAP = parseLevel(ROOM_ROWS)
const INSIDE = ((FLOOD.from + FLOOD.end) / 2) * TILE
const OUTSIDE = (FLOOD.from - 3) * TILE
/** Pip's box top while he rides the flood: on its surface, above the flood's row. */
const RIDING_Y = RIM * TILE - 16
/** Pip's box top when he is carried back under the flood: below the flood's surface, inside the storm's columns. */
const UNDER_Y = 19 * TILE
const isWash = (d: Dab): boolean => d.ink === P.waterLit && d.w > 500
/** The column the bolt comes down in: the middle of the storm's stretch. */
const BOLT_COL = (FLOOD.from + FLOOD.end) / 2

describe('the storm of the moment over the flood of 4-4', () => {
  it('is the level’s own: the kit names the flood’s columns, the surface row and the roof the bolt lands on', () => {
    expect(KIT.storm).toEqual({ fromCol: FLOOD.from, toCol: FLOOD.end, row: 10, surfaceRow: RIM })
    // Row 10 is the roof tile the bolt ends on; the rows under it are air, so a bolt ending at 12
    // (the canopy row) went through the roof and ended beside the block.
    expect(isSolid(tileAt(MAP, BOLT_COL, 10))).toBe(true)
    expect([isSolid(tileAt(MAP, BOLT_COL, 11)), isSolid(tileAt(MAP, BOLT_COL, 12))]).toEqual([false, false])
    expect([inStorm(KIT, INSIDE, RIDING_Y), inStorm(KIT, OUTSIDE, RIDING_Y)]).toEqual([true, false])
    // A room without a storm never has one.
    expect(inStorm({ name: 'tempest-works' }, INSIDE, RIDING_Y)).toBe(false)
  })

  it('comes in two strokes and fades to nothing within STORM_F frames', () => {
    expect([stormGlow(-1), stormGlow(0), stormGlow(STORM_F), stormGlow(STORM_F + 10)]).toEqual([0, 1 / 3, 0, 0])
    expect(stormGlow(2)).toBe(1)
    // The first stroke fades to the short dark, the second rises from it, then a slow fade to nothing.
    expect(stormGlow(STORM_FIRST_F - 1)).toBeLessThan(0.6)
    expect(stormGlow(STORM_SECOND_FROM_F + 1)).toBeGreaterThan(stormGlow(STORM_SECOND_FROM_F))
    expect(stormGlow(STORM_SECOND_F - 1)).toBeGreaterThan(0.9)
    for (let age = STORM_SECOND_F; age < STORM_F; age++) expect(stormGlow(age), `age ${age}`).toBeLessThan(stormGlow(age - 1))
    expect(stormAt(-1, 0)).toBeNull()
    expect(stormAt(STORM_F, 0)).toBeNull()
    expect(stormAt(0, 3)).toEqual({ n: 3, age: 0, glow: stormGlow(0) })
  })

  it('lights the whole works while Pip is in the flood, and not before it or after the flash', () => {
    const draw = painter(KIT)
    // Before he reaches the flood there is no wash.
    for (const f of [1, 2, 3]) expect(draw(f, false, OUTSIDE, RIDING_Y).filter(isWash)).toEqual([])
    // Walking into the stretch on frame 100: frame 102 is the top of the first stroke, and the wash covers the whole view.
    expect(draw(99, false, OUTSIDE, RIDING_Y).filter(isWash)).toEqual([])
    // It begins the frame he enters, at a third of its strength, and peaks two frames later.
    expect(draw(100, false, INSIDE, RIDING_Y).filter(isWash)).toHaveLength(1)
    const lit = draw(102, false, INSIDE, RIDING_Y).filter(isWash)
    expect(lit).toHaveLength(1)
    expect(lit[0]!.alpha).toBeGreaterThan(0.4)
    expect([lit[0]!.x, lit[0]!.y, lit[0]!.w]).toEqual([0, 0, 138 * TILE])
    // It lasts STORM_F frames from the frame he entered, then it is over though he stays in the stretch.
    for (let f = 103; f < 100 + STORM_F; f++) expect(draw(f, false, INSIDE, RIDING_Y).filter(isWash), `frame ${f}`).toHaveLength(1)
    for (let f = 100 + STORM_F; f <= 100 + STORM_F + 3; f++) expect(draw(f, false, INSIDE, RIDING_Y).filter(isWash), `frame ${f}`).toEqual([])
  })

  it('stays calm while Pip is carried back below the flood, inside the lightning’s columns', () => {
    const draw = painter(KIT)
    // Below the flood's surface he is not riding it: no storm starts, and none is drawn.
    expect(inStorm(KIT, INSIDE, UNDER_Y)).toBe(false)
    for (const f of [1, 2, 3, 100, 102, 110]) expect(draw(f, false, INSIDE, UNDER_Y).filter(isWash), `frame ${f}`).toEqual([])
    // Falling into the flood stops a storm already on: the wash ends the frame he goes under.
    expect(draw(10, false, INSIDE, RIDING_Y).filter(isWash)).toHaveLength(1)
    expect(draw(11, false, INSIDE, UNDER_Y).filter(isWash)).toEqual([])
    // Back up on the flood after the carry-back: a fresh storm, because he left the stretch.
    expect(draw(12, false, INSIDE, RIDING_Y).filter(isWash)).toHaveLength(1)
  })

  it('stays calm under reduced motion: nothing flashes while he is in the flood', () => {
    const draw = painter(KIT)
    for (const f of [100, 101, 102, 103, 110]) expect(draw(f, true, INSIDE, RIDING_Y).filter(isWash), `frame ${f}`).toEqual([])
  })

  it('strikes again on the next ride, and hurts nobody: it is only drawing', () => {
    const draw = painter(KIT)
    for (const f of [100, 102]) draw(f, false, INSIDE, RIDING_Y)
    // Out of the stretch and in again: a second storm.
    for (const f of [300, 301, 302]) expect(draw(f, false, OUTSIDE, RIDING_Y).filter(isWash)).toEqual([])
    expect(draw(400, false, INSIDE, RIDING_Y).filter(isWash)).toHaveLength(1)
    const again = draw(402, false, INSIDE, RIDING_Y).filter(isWash)
    expect(again).toHaveLength(1)
    expect(again[0]!.alpha).toBeGreaterThan(0.4)
    // The storm's own draw changes no simulation state: it takes a ctx, the kit and the frame alone.
    expect(drawStorm.length).toBe(7)
  })
})
