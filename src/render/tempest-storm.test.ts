import { describe, expect, it } from 'vitest'
import { artKitFor, type TempestKit } from '../levels/art-kit.ts'
import { FLOOD, RIM } from '../levels/test/test-4-4.level.ts'
import { TILE } from '../physics/constants.ts'
import { isSolid, parseLevel, tileAt } from '../physics/tilemap.ts'
import { LEVEL_ROWS as ROOM_ROWS } from '../levels/test/test-4-4.level.ts'
import { TEMPEST_PAINT as P, paletteFor } from './art/palette.ts'
import { TempestArt } from './tempest-draw.ts'
import { STORM_F, STORM_FIRST_F, STORM_GAP_F, STORM_SECOND_FROM_F, STORM_SECOND_F, STORM_START, drawStorm, inStorm, stepStorm, stormAt, stormGlow } from './tempest-storm.ts'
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
    // Below the flood's surface he is not riding it: no flash starts there, and none is drawn.
    expect(inStorm(KIT, INSIDE, UNDER_Y)).toBe(false)
    for (const f of [1, 2, 3, 100, 102, 110]) expect(draw(f, false, INSIDE, UNDER_Y).filter(isWash), `frame ${f}`).toEqual([])
    // A flash that began above fades out its whole length while he is under: going under does not cut it off.
    expect(draw(10, false, INSIDE, RIDING_Y).filter(isWash)).toHaveLength(1)
    for (const f of [11, 20, 40, 60, 90]) expect(draw(f, false, INSIDE, UNDER_Y).filter(isWash), `frame ${f}`).toHaveLength(1)
    // Over at STORM_F, and none follows while he stays under.
    expect(draw(10 + STORM_F, false, INSIDE, UNDER_Y).filter(isWash)).toEqual([])
    for (const f of [10 + STORM_F + 1, 10 + STORM_GAP_F, 10 + STORM_GAP_F + 40]) expect(draw(f, false, INSIDE, UNDER_Y).filter(isWash), `frame ${f}`).toEqual([])
  })

  it('starts a flash on entering the zone and not again until the pause has passed and Pip has left in between', () => {
    let s = stepStorm(STORM_START, false, 0)
    expect(s).toEqual(STORM_START)
    s = stepStorm(s, true, 10)
    expect([s.from, s.n]).toEqual([10, 1])
    // Staying inside: no second flash, not even after the pause.
    for (let f = 11; f < 400; f++) s = stepStorm(s, true, f)
    expect([s.from, s.n]).toEqual([10, 1])
    // Out and back in after the pause: a new flash, and the count picks its bolt.
    s = stepStorm(s, false, 400)
    s = stepStorm(s, true, 401)
    expect([s.from, s.n]).toEqual([401, 2])
    // Out and back in within the pause: no new flash.
    s = stepStorm(s, false, 402)
    expect(stepStorm(s, true, 403)).toEqual(s)
  })

  it('crossing the surface up and down for five seconds sets off only the allowed flashes', () => {
    const draw = painter(KIT)
    // Bobbing in and out of the surface every 4 frames for 5 s (300 frames), inside the lightning's columns.
    let washes = 0
    let starts = 0
    let prev = false
    for (let f = 0; f < 300; f++) {
      const above = f % 8 < 4
      const wash = draw(f, false, INSIDE, above ? RIDING_Y : UNDER_Y).filter(isWash).length > 0
      if (wash && !prev) starts += 1
      if (wash) washes += 1
      prev = wash
    }
    // One start every STORM_GAP_F at most: frames 0, 120 and 240; the third flash runs past the window.
    expect(starts).toBe(3)
    expect(washes).toBe(STORM_F * 2 + (300 - 2 * STORM_GAP_F))
  })

  it('leaving the storm’s columns and coming back quickly sets off no second flash', () => {
    const draw = painter(KIT)
    expect(draw(10, false, INSIDE, RIDING_Y).filter(isWash)).toHaveLength(1)
    // Out of the columns at frames 50 and 51 and back in at 60: the flash runs its whole length, and the
    // pause since its start at 10 is not over, so no second flash follows.
    for (const f of [50, 51]) draw(f, false, OUTSIDE, RIDING_Y)
    for (const f of [94, 100, 129]) expect(draw(f, false, INSIDE, RIDING_Y).filter(isWash), `frame ${f}`).toEqual([])
    // The pause over, and he left in between: a new flash at 10 + STORM_GAP_F.
    expect(draw(10 + STORM_GAP_F, false, INSIDE, RIDING_Y).filter(isWash)).toHaveLength(1)
  })

  it('a new run does not replay the old run’s flash', () => {
    const draw = painter(KIT)
    expect(draw(1000, false, INSIDE, RIDING_Y).filter(isWash)).toHaveLength(1)
    // The clock runs back to 0 for a new run (one painter is kept per level): the flash that began at
    // 1000 is dropped, so nothing is drawn at frames 1000..1083 of the new run, wherever Pip is.
    for (let f = 0; f <= 1100; f++) expect(draw(f, false, OUTSIDE, RIDING_Y).filter(isWash), `frame ${f}`).toEqual([])
  })

  it('a new run that enters the zone starts its own flash', () => {
    const draw = painter(KIT)
    expect(draw(1000, false, INSIDE, RIDING_Y).filter(isWash)).toHaveLength(1)
    for (let f = 0; f < 1050; f++) draw(f, false, OUTSIDE, RIDING_Y)
    expect(draw(1050, false, INSIDE, RIDING_Y).filter(isWash)).toHaveLength(1)
    expect(draw(1052, false, INSIDE, RIDING_Y).filter(isWash)[0]!.alpha).toBeGreaterThan(0.4)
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
