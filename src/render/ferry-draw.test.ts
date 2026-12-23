import { beforeAll, describe, expect, it } from 'vitest'
import {
  createFerryState, FERRY_BOILER_H, FERRY_BOILER_W, FERRY_CRATE_H, FERRY_CRATE_W, FERRY_CRATE_WARN_F, FERRY_DECK_Y, FERRY_HOUSE_H, FERRY_HOUSE_W,
  FERRY_LAMP_ON_F, FERRY_ROUNDS, ferryPhase, type FerryState,
} from '../boss/ferry.ts'
import type { FerryField } from '../boss/ferry-field.ts'
import { FERRY_BOILER_FRAME, FERRY_MOOD_FRAME, ferryBoiler, ferryMood } from '../boss/ferry-show.ts'
import type { SimState } from '../game/sim.ts'
import { ferrierSim, playRoom } from '../levels/test/test-ferrier.runs.ts'
import { stepSim } from '../game/sim.ts'
import { IDLE } from '../levels/test/test-ferrier.runs.ts'
import { FERRY_BOILER, FERRY_BOILER_LOOKS, FERRY_BOILER_PAD_TOP, FERRY_BOILER_PAD_X, FERRY_CAP, FERRY_CRATE, FERRY_FACE, FERRY_FACE_PAD, FERRY_HULL, FERRY_HULL_H, FERRY_HULL_W, FERRY_MOODS } from './art/ferry.ts'
import { INK } from './art/palette.ts'
import { drawFerry, drawFerryHull, type FerryLook } from './ferry-draw.ts'
import type { FixtureSprite } from './world.ts'

// Which picture of the Ferrier shows when, on the fight itself; and that box and picture line up.

const state = (part: Partial<FerryState>): FerryState => ({ ...createFerryState(), ...part })
const fight = (sim: SimState): FerryState => (sim.boss as FerryField).state
const spritesOf = (sim: SimState): readonly FixtureSprite[] => sim.boss?.status().sprites ?? []
const find = (sim: SimState, name: string): FixtureSprite | undefined => spritesOf(sim).find((s) => s.name === name)

describe('his mood', () => {
  it('is calm at rest, strains from the first frame of a warning until the crash, is hit in the flight and beaten at the end', () => {
    const aboard = { aboard: true, mooredF: 99 }
    expect(ferryMood(state(aboard))).toBe('calm')
    for (const attackF of [0, FERRY_CRATE_WARN_F - 1, FERRY_CRATE_WARN_F + 5]) expect(ferryMood(state({ ...aboard, attackF }))).toBe('strain')
    expect(ferryPhase(state({ ...aboard, attackF: FERRY_CRATE_WARN_F + 14 }))).toBe('wreck')
    expect(ferryMood(state({ ...aboard, attackF: FERRY_CRATE_WARN_F + 14 }))).toBe('calm')
    expect(ferryMood(state({ round: 1, flightF: 0 }))).toBe('hit')
    expect(ferryMood(state({ round: 1, flightF: 89 }))).toBe('hit')
    expect(ferryMood(state({ round: FERRY_ROUNDS }))).toBe('beaten')
  })

  it('has its own frame of the face', () => {
    expect(FERRY_MOODS.map((mood) => FERRY_MOOD_FRAME[mood])).toEqual([0, 1, 2, 3])
    expect(new Set(FERRY_FACE.map((f) => f.join('/'))).size).toBe(4)
  })
})

describe('his boiler', () => {
  it('is shut until the lamp lights, then open, bursts on a hit, stays burst on the way and at the end', () => {
    expect(ferryBoiler(state({ mooredF: FERRY_LAMP_ON_F - 1 }))).toBe('shut')
    expect(ferryBoiler(state({ mooredF: FERRY_LAMP_ON_F }))).toBe('open')
    expect(ferryBoiler(state({ round: 1, flightF: 0 }))).toBe('bursting')
    expect(ferryBoiler(state({ round: 1, flightF: 14 }))).toBe('burst')
    expect(ferryBoiler(state({ round: 1, mooredF: 0 }))).toBe('burst')
    expect(ferryBoiler(state({ round: 1, mooredF: 1 }))).toBe('shut')
    expect(ferryBoiler(state({ round: FERRY_ROUNDS, mooredF: 0 }))).toBe('burst')
  })

  it('in the chase is shut, its lamp dark, until one whole attack has passed since he came aboard', () => {
    expect(ferryBoiler(state({ round: 2, mooredF: 100 }))).toBe('shut')
    expect(ferryBoiler(state({ round: 2, mooredF: 100, armed: true }))).toBe('open')
  })

  it('has its own frame each, and is flat and full width at the top while it is whole', () => {
    expect(FERRY_BOILER_LOOKS.map((look) => FERRY_BOILER_FRAME[look])).toEqual([0, 1, 2, 3])
    for (const look of ['shut', 'open'] as const) {
      const mask = FERRY_BOILER[FERRY_BOILER_FRAME[look]]
      const inBox = `${'.'.repeat(FERRY_BOILER_PAD_X)}#{${FERRY_BOILER_W}}${'.'.repeat(FERRY_BOILER_PAD_X)}`
      mask.forEach((row, y) => {
        const want = y < FERRY_BOILER_PAD_TOP ? /^\.+$/ : new RegExp(`^${inBox.replaceAll('.', '\\.')}$`)
        expect(row.replace(/[^.]/g, '#'), `${look} row ${y}`).toMatch(want)
      })
      expect(mask.length - FERRY_BOILER_PAD_TOP).toBe(FERRY_BOILER_H)
    }
  })
})

describe('picture and box', () => {
  it('are the same size: hull, head with its cap, and crate', () => {
    expect([FERRY_HULL[0].length, FERRY_HULL.length]).toEqual([FERRY_HULL_W, FERRY_HULL_H])
    expect(FERRY_HULL[0]).not.toContain('.')
    expect([FERRY_CRATE[0].length, FERRY_CRATE.length]).toEqual([FERRY_CRATE_W, FERRY_CRATE_H])
    expect(FERRY_CAP[1].replaceAll('.', '')).toHaveLength(FERRY_HOUSE_W)
    // Over the boiler his head is a wall: closed at both sides of its box from under the cap to the deck.
    for (const face of FERRY_FACE) {
      for (let y = 25; y < FERRY_HOUSE_H; y++) expect([face[y][FERRY_FACE_PAD], face[y][FERRY_FACE_PAD + FERRY_HOUSE_W - 1]], `row ${y}`).not.toContain('.')
    }
  })
})

describe('a played round 1', () => {
  it('shows every picture at its moment, and nothing of the later rounds', () => {
    const seen = new Set<string>()
    let bursts = 0
    let last: FixtureSprite | undefined
    playRoom(0, {
      limit: 640,
      each: (sim) => {
        const s = fight(sim)
        for (const sprite of spritesOf(sim)) if (sprite.name.startsWith('ferry-')) seen.add(sprite.name)
        expect(find(sim, 'ferry-house')?.frame).toBe(FERRY_MOOD_FRAME[ferryMood(s)])
        expect(find(sim, 'ferry-boiler')?.frame).toBe(FERRY_BOILER_FRAME[ferryBoiler(s)])
        const lit = spritesOf(sim).filter((x) => x.name === 'ferry-lamp-on').length
        expect(lit).toBe(FERRY_ROUNDS - s.hitsLanded)
        expect(find(sim, 'fists-arrow') !== undefined).toBe(ferryBoiler(s) === 'open')
        const burst = find(sim, 'ferry-burst')
        if (burst === undefined) return
        // The cloud stands where he was hit, in front, while the ferry steams on behind the wall.
        bursts += 1
        if (last !== undefined) expect(burst.x).toBe(last.x)
        expect([burst.dx, burst.behind]).toEqual([0, false])
        last = { ...burst }
      },
    })
    expect(bursts).toBeGreaterThan(30)
    expect([...seen].sort()).toEqual([
      'ferry-boiler', 'ferry-burst', 'ferry-cap', 'ferry-crate', 'ferry-far', 'ferry-hook', 'ferry-house', 'ferry-hull', 'ferry-lamp-on', 'ferry-lamp-out', 'ferry-shadow', 'ferry-trail', 'ferry-wreck',
    ])
  })
})

describe('rounds 2 and 3', () => {
  it('rattles the hatch before the boiler, opens it for the barrel, and drops the barrel through the other', () => {
    const sim = ferrierSim(1, { x: 93 * 16 + 20 })
    const seen: string[] = []
    let last = ''
    for (let f = 0; f < 170; f++) {
      stepSim(sim, IDLE)
      const hatches = spritesOf(sim).filter((s) => s.name === 'ferry-hatch')
      const barrel = find(sim, 'ferry-barrel')
      const now = `${hatches.map((h) => (h.frame === 1 || h.frame === 2 ? 'rattle' : h.frame === 3 ? 'open' : 'shut')).join('+')}${barrel === undefined ? '' : ' barrel'}`
      // What hurts is always seen whole; before and after, it comes up and goes down.
      if (barrel !== undefined && ferryPhase(fight(sim)) === 'live') expect([barrel.w, barrel.h]).toEqual([16, 16])
      if (barrel !== undefined) expect(barrel.y + barrel.h).toBe(FERRY_DECK_Y)
      if (now !== last) seen.push(now)
      last = now
    }
    expect(seen.slice(0, 8)).toEqual(['shut+shut', 'rattle+shut', 'open+shut', 'open+shut barrel', 'open+open barrel', 'shut+open barrel', 'shut+open', 'shut+shut'])
  })

  it('is tied up, casts off with a puff, and coughs further out', () => {
    const seen: string[] = []
    playRoom(2, {
      each: (sim) => {
        const now = ['ferry-line', 'ferry-cast', 'ferry-cough'].find((name) => find(sim, name) !== undefined) ?? 'sails'
        if (seen.at(-1) !== now) seen.push(now)
      },
    })
    expect(seen).toEqual(['ferry-line', 'ferry-cast', 'ferry-cough', 'sails'])
  })

  it('turns the light golden in the second steam flight and not before, and at once for a start in round 3', () => {
    let before = 0
    let full = -1
    playRoom(0, {
      each: (sim) => {
        const s = fight(sim)
        const dusk = sim.boss?.status().dusk ?? -1
        if (s.round < 2) expect(dusk).toBe(0)
        else {
          expect(dusk).toBeGreaterThanOrEqual(before)
          if (dusk < 1) expect(find(sim, 'ferry-line')).toBeUndefined()
          else if (full < 0) full = sim.frames
        }
        before = dusk
      },
    })
    expect(full).toBeGreaterThan(0)
    const sim = ferrierSim(2)
    stepSim(sim, IDLE)
    expect(sim.boss?.status().dusk).toBe(1)
    const other = ferrierSim(1)
    stepSim(other, IDLE)
    expect(other.boss?.status().dusk).toBe(0)
  })

  it('steams by behind the pier: paler and lower, but only on the way', () => {
    let far = 0
    playRoom(0, {
      limit: 700,
      each: (sim) => {
        const air = find(sim, 'ferry-far')
        const hull = find(sim, 'ferry-hull')
        const passing = sim.cargo.cargo[1].passing
        expect(air !== undefined).toBe(passing)
        if (!passing) expect(hull?.y).toBe(FERRY_DECK_Y)
        else if (air?.frame === 100) {
          far += 1
          expect([hull?.y, hull?.behind, spritesOf(sim).filter((s) => s.behind === true).at(-1)?.name]).toEqual([FERRY_DECK_Y + 9, true, 'ferry-far'])
        }
      },
    })
    expect(far).toBeGreaterThan(100)
  })
})

describe('the painter', () => {
  const canvases = new Map<string, HTMLCanvasElement>()
  const draws: { name: string; x: number; y: number }[] = []
  const names = new Map<unknown, string>()
  const frame = (name: string, index: number): HTMLCanvasElement => {
    const key = `${name}:${index}`
    let img = canvases.get(key)
    if (img === undefined) {
      img = {} as HTMLCanvasElement
      canvases.set(key, img)
      names.set(img, key)
    }
    return img
  }
  let ctx: CanvasRenderingContext2D
  beforeAll(() => {
    ctx = {
      globalAlpha: 1, fillStyle: '', fillRect: () => {},
      drawImage: (img: unknown, x: number, y: number) => void draws.push({ name: names.get(img) ?? '?', x, y }),
    } as unknown as CanvasRenderingContext2D
  })
  const look = (part: Partial<FerryLook> = {}): FerryLook => ({ frame, palette: INK, clock: 60, tick: 0, dusk: 0, pipX: 0, pipY: 0, top: 0, ...part })
  const head = { name: 'ferry-house', x: 100, y: FERRY_DECK_Y - FERRY_HOUSE_H, w: FERRY_HOUSE_W, h: FERRY_HOUSE_H, frame: 0 }
  const paint = (s: FixtureSprite, l: FerryLook): typeof draws => {
    draws.length = 0
    drawFerry(ctx, s, s.x, l)
    return [...draws]
  }

  it('turns his eyes to Pip, and shuts them for a blink', () => {
    const pupils = (pipX: number): number[] => paint(head, look({ pipX, pipY: head.y + 32 })).filter((d) => d.name === 'ferry-pupil:0').map((d) => d.x)
    const [left, right] = [pupils(0), pupils(400)]
    expect([left.length, right.length]).toEqual([2, 2])
    expect(right[0] - left[0]).toBe(8)
    expect(paint(head, look({ clock: 0 })).some((d) => d.name === 'ferry-lids:0')).toBe(true)
    expect(paint(head, look({ clock: 60 })).some((d) => d.name === 'ferry-lids:0')).toBe(false)
    expect(paint({ ...head, frame: FERRY_MOOD_FRAME.beaten }, look()).some((d) => d.name.startsWith('ferry-pupil'))).toBe(false)
  })

  it('holds still under reduced motion, and lets the deck lie still always', () => {
    const still = look({ clock: null })
    for (const mood of [0, 1, 2, 3]) expect(paint({ ...head, frame: mood }, still)).toEqual(paint({ ...head, frame: mood }, still))
    const hullAt = (clock: number): unknown => {
      draws.length = 0
      drawFerryHull(ctx, 50, FERRY_DECK_Y, look({ clock }))
      return draws.find((d) => d.name === 'ferry-hull:0')
    }
    for (let clock = 0; clock < 240; clock += 7) expect(hullAt(clock)).toEqual({ name: 'ferry-hull:0', x: 50, y: FERRY_DECK_Y })
  })

  it('knows every picture the fight can ask for in all three rounds', () => {
    playRoom(0, { each: (sim) => { for (const s of spritesOf(sim)) if (s.name.startsWith('ferry-')) drawFerry(ctx, s, s.x, look({ clock: sim.frames })) } })
    const sim = ferrierSim(2)
    stepSim(sim, IDLE)
    expect(find(sim, 'ferry-line')).toBeDefined()
    expect(() => drawFerry(ctx, { ...head, name: 'ferry-nonsense' }, 0, look())).toThrow(/no ferry picture/)
  })
})
