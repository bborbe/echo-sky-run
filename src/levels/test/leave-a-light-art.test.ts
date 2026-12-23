import { describe, expect, it } from 'vitest'
import { NO_ASSISTS } from '../../game/assists.ts'
import { createEnemy } from '../../game/enemies.ts'
import { COIN_FLIES_F } from '../../game/glow-well.ts'
import { createSim, stepSim, type SimState } from '../../game/sim.ts'
import { PLAYER_W, TILE } from '../../physics/constants.ts'
import { NO_INPUT } from '../../physics/player.ts'
import { isOneWay, isSolid, parseLevel, tileAt } from '../../physics/tilemap.ts'
import { animation } from '../../render/art/catalogue.ts'
import { GLYPH_H, textWidth } from '../../render/art/font.ts'
import { PRISM_PAINT, paletteFor } from '../../render/art/palette.ts'
import { prismEnemyGlow, prismSuperSign, prismWakeWell, prismWarmWell } from '../../render/art/prism.ts'
import { VIEW_H } from '../../render/camera.ts'
import { BOARD_W, boxHitsSign, grewSuperAtFlag, WARP_BOARD_H, WARP_BOARD_W } from '../../render/world.ts'
import { TRIP_F, WarpFx, warpHintText } from '../../render/warp-fx.ts'
import {
  WAKE_CLIMB_F,
  WAKE_END_F,
  WAKE_START_F,
  WAKE_START_PX,
  drawCoinFlight,
  drawTreasure,
  drawWellGate,
  wakeActive,
  wakeFrontY,
  wakeSpill,
  wellLook,
} from '../../render/well-draw.ts'
import { SoundWatcher } from '../../audio/events.ts'
import type { SoundEvent } from '../../audio/recipes.ts'
import { simRulesFor } from '../sim-rules.ts'
import { CELLS, LEVEL_META, LEVEL_ROWS } from './test-leave-a-light.level.ts'
import { LeaveALightPlayer } from './leave-a-light-player.ts'
import { WellPlayer } from './warp-well-player.ts'
import { LEVEL_META as WARP_WELL_META, LEVEL_ROWS as WARP_WELL_ROWS } from './test-warp-well.level.ts'

const ID = 'test-leave-a-light'
const MAP = parseLevel(LEVEL_ROWS)
const PALETTE = paletteFor(ID)
const room = (): SimState => createSim(MAP, NO_ASSISTS, simRulesFor(ID))
const IDLE = { ...NO_INPUT, echoPressed: false }

describe('the 3-1 room art kit', () => {
  const kit = LEVEL_META.artKit

  it('teaches the drop and the return on the board at the sign', () => {
    expect(kit).toMatchObject({ name: 'prism-hollow', board: 'warp' })
  })

  it('stands every piece of decoration on solid ground in open air, and slings every slab it hangs from', () => {
    for (const d of kit.decor ?? []) {
      const col = Math.floor(d.col)
      if (d.kind === 'sling') {
        for (let c = col; c < d.col + d.tiles; c++) expect(isOneWay(tileAt(MAP, c, d.row)), `sling at ${c},${d.row}`).toBe(true)
        continue
      }
      const [rock, air] = 'floorRow' in d ? [d.floorRow, d.floorRow - 1] : [d.row, d.row + 1]
      expect(isSolid(tileAt(MAP, col, rock)), `${d.kind} at ${d.col} holds on to nothing`).toBe(true)
      expect(isSolid(tileAt(MAP, col, air)), `${d.kind} at ${d.col} is buried`).toBe(false)
    }
  })

  it('gives the three wells different places: warm rose, cold cyan and violet, and the deepest as the moment', () => {
    const inRegion = (from: number, to: number) => (kit.decor ?? []).filter((d) => d.col >= from && d.col <= to)
    const lamps = (ds: readonly { readonly kind: string; readonly lamp?: string; readonly tint?: string }[]): string =>
      [...new Set(ds.flatMap((d) => [d.lamp ?? '', d.tint ?? '']))].filter(Boolean).sort().join(',')
    const shallow = inRegion(CELLS[1].first, CELLS[1].pathEnd)
    const deeper = inRegion(CELLS[2].first, CELLS[2].pathEnd)
    const deepest = inRegion(CELLS[3].first, CELLS[3].pathEnd)
    expect(lamps(shallow)).toBe('rose')
    expect(lamps(deeper)).toBe('cyan,violet')
    expect(lamps(deepest)).toContain('rose')
    expect(lamps(deepest)).toContain('violet')
    expect(deepest.length).toBeGreaterThan(deeper.length)
    expect(deeper.length).toBeGreaterThan(shallow.length)
  })
})

describe('the glow seed looks like the lock on its gate', () => {
  const wells = room().wells

  interface Dab {
    readonly x: number
    readonly y: number
    readonly w: number
    readonly h: number
    readonly fill: string
  }
  const probe = (): { readonly ctx: CanvasRenderingContext2D; readonly dabs: Dab[] } => {
    const dabs: Dab[] = []
    let fill = ''
    const ctx = {
      globalAlpha: 1,
      globalCompositeOperation: 'source-over',
      set fillStyle(v: string) {
        fill = v
      },
      get fillStyle(): string {
        return fill
      },
      fillRect(x: number, y: number, w: number, h: number): void {
        dabs.push({ x, y, w, h, fill })
      },
    } as unknown as CanvasRenderingContext2D
    return { ctx, dabs }
  }

  it('draws a seed with its sprout and mint glass, never the gold gem', () => {
    const seed = probe()
    drawTreasure(seed.ctx, wells[1], PALETTE, 0)
    const fills = new Set(seed.dabs.map((d) => d.fill))
    expect(fills.has(PALETTE.leaf)).toBe(true)
    expect(fills.has(PALETTE.glowCyan)).toBe(true)
    expect(fills.has('#FFC94A')).toBe(false)
  })

  it('puts the same seed on the lock of the gate it opens, and the gold gem only on a coin gate', () => {
    const seedGate = probe()
    drawWellGate(seedGate.ctx, wells[1], PALETTE, 0)
    const seedFills = new Set(seedGate.dabs.map((d) => d.fill))
    expect(seedFills.has(PALETTE.leaf)).toBe(true)
    expect(seedFills.has(PALETTE.glowCyan)).toBe(true)
    expect(seedFills.has('#FFC94A')).toBe(false)

    const coinGate = probe()
    drawWellGate(coinGate.ctx, wells[0], PALETTE, 0)
    const coinFills = new Set(coinGate.dabs.map((d) => d.fill))
    expect(coinFills.has('#FFC94A')).toBe(true)
    expect(coinFills.has(PALETTE.leaf)).toBe(false)
  })

  it('flies the seed itself, not a plain square, to the lock it opens', () => {
    const well = { ...wells[1], sinceF: 12 }
    const flight = probe()
    drawCoinFlight(flight.ctx, well, PALETTE)
    const fills = new Set(flight.dabs.map((d) => d.fill))
    expect(fills.has(PALETTE.leaf)).toBe(true)
    expect(fills.has(PALETTE.glowCyan)).toBe(true)
    expect(fills.has('#FFFFFF')).toBe(true)
  })

  it('tells the wells apart by light and beam: a seed is mint, a coin is gold, the shallow light warm and the deep rose', () => {
    const warm = (w: (typeof wells)[number]): boolean => prismWarmWell(LEVEL_META.artKit, Math.round(w.gate.x / TILE))
    const looks = wells.map((w) => wellLook(w, PALETTE, warm(w)))
    expect(looks.map((l) => l.seed)).toEqual([false, true, true, false])
    expect(looks[1].beam).toBe(looks[2].beam)
    expect(looks[1].beam).not.toBe(looks[0].beam)
    expect(looks[0].beam).toBe(looks[3].beam)
    // Only step 2 is asked to warm; step 5 is the base rose, and step 2 without the kit's ask is rose too.
    expect(warm(wells[1])).toBe(true)
    expect(warm(wells[3])).toBe(false)
    expect(looks[1].lightBody).toBe(PRISM_PAINT.amber)
    expect(looks[3].lightBody).toBe(PRISM_PAINT.rose)
    expect(looks[1].lightBody).not.toBe(looks[3].lightBody)
    expect(looks[1].lightBright).toBe(PRISM_PAINT.amberLit)
    expect(wellLook(wells[1], PALETTE).lightBody).toBe(PRISM_PAINT.rose)
    expect(wellLook(wells[1], PALETTE).lightBright).toBe(PALETTE.glowRose)
    expect(Object.values(PRISM_PAINT)).toContain(looks[1].lightBody)
    expect(Object.values(PRISM_PAINT)).toContain(looks[3].lightBody)
  })
})

describe('the light is seen climbing after a quick warp', () => {
  const rimY = 7 * TILE

  it('climbs from below the rim to the rim and then spills, visible within a 0.3 s and 0.6 s warp', () => {
    expect(wakeActive(WAKE_START_F - 1)).toBe(false)
    expect(wakeActive(WAKE_START_F)).toBe(true)
    expect(wakeFrontY(WAKE_START_F, rimY)).toBe(rimY + WAKE_START_PX)
    expect(wakeFrontY(WAKE_START_F + WAKE_CLIMB_F, rimY)).toBe(rimY)
    for (let age = WAKE_START_F; age < WAKE_START_F + WAKE_CLIMB_F; age++) {
      expect(wakeFrontY(age + 1, rimY), `age ${age}`).toBeLessThan(wakeFrontY(age, rimY))
    }
    // A 0.3 s reaction after the landing (TRIP_F + 18): the front is inside the view at the rim.
    const quick = TRIP_F + 18
    expect(wakeFrontY(quick, rimY)).toBeLessThan(rimY + VIEW_H)
    expect(wakeFrontY(quick, rimY)).toBeGreaterThan(rimY)
    // A 0.6 s reaction after the landing (TRIP_F + 36): it has reached the rim and is spilling.
    const slow = TRIP_F + 36
    expect(wakeFrontY(slow, rimY)).toBe(rimY)
    expect(wakeSpill(slow)).toBeGreaterThan(0)
    expect(wakeSpill(WAKE_END_F)).toBe(1)
    expect(wakeActive(WAKE_END_F + 1)).toBe(false)
  })

  it('remembers the lit well under the ghost when a warp fires', () => {
    const sim = room()
    const fx = new WarpFx()
    fx.wakeGateCols = LEVEL_META.artKit.wakeWells ?? []
    const player = new LeaveALightPlayer({ warp: true, reactF: 18 })
    const wellsAtWarp: number[] = []
    let warpsSeen = 0
    for (let f = 0; f < 60 * 40 && player.warps < 2; f++) {
      const { x, y } = sim.player
      const input = player.input(sim)
      stepSim(sim, input)
      fx.step(sim, input, x, y, 'idle', 1)
      if (player.warps > warpsSeen) {
        warpsSeen = player.warps
        wellsAtWarp.push(fx.trip.well)
      }
    }
    expect(player.warps).toBe(2)
    // The first warp is out of the pit, whose coin well has no light; the second is out of step 2's well.
    expect(wellsAtWarp).toEqual([-1, 1])
  })
})

describe('the Spike-Beetle in Prism Hollow', () => {
  it('wears a crown of thorns and a rose warning glow, apart from the other cave enemies', () => {
    const crown = animation('spike-beetle-crown')
    expect(crown.frames[0]).toHaveLength(11)
    expect(crown.frames[0][0]).toHaveLength(18)
    const glow = prismEnemyGlow(createEnemy('spike-beetle', 0, 0), 0, PALETTE)
    expect(glow.rim).toBe(PRISM_PAINT.roseLit)
    expect(glow.colour).toBe(PRISM_PAINT.cap)
    expect(prismEnemyGlow(createEnemy('gear-goomba', 0, 0), 0, PALETTE).rim).toBe(PRISM_PAINT.violetLit)
  })
})

describe('the signs of the two moments', () => {
  it('announces Pip growing Super only when the midpoint flag does it', () => {
    const flag = { x: 109 * TILE, y: 9 * TILE }
    const on = { x: flag.x + 2, y: flag.y + TILE - 14, h: 14 }
    expect(grewSuperAtFlag('small', { power: 'super', player: on, superCheckpoint: flag })).toBe(true)
    expect(grewSuperAtFlag('super', { power: 'super', player: on, superCheckpoint: flag })).toBe(false)
    expect(grewSuperAtFlag('small', { power: 'small', player: on, superCheckpoint: flag })).toBe(false)
    expect(grewSuperAtFlag('small', { power: 'super', player: { x: 100, y: 100, h: 14 }, superCheckpoint: flag })).toBe(false)
    expect(grewSuperAtFlag('small', { power: 'super', player: on, superCheckpoint: null })).toBe(false)
  })

  it('moves the warp hint box off the painted board at the sign', () => {
    const sign = { col: 37, row: 3 }
    const px = sign.col * TILE
    const py = (sign.row + 1) * TILE - 14
    const w = textWidth(warpHintText('C')) + 10
    const h = GLYPH_H + 8
    const x = Math.round(px + PLAYER_W / 2 - w / 2)
    const above = { x, y: Math.round(py - h - 14), w, h }
    const below = { x, y: Math.round(py + 14 + 6), w, h }
    expect(boxHitsSign(MAP, above, WARP_BOARD_W)).toBe(true)
    expect(boxHitsSign(MAP, below, WARP_BOARD_W)).toBe(false)
    // The board itself fits inside one tile's column and the row above the floor.
    expect(WARP_BOARD_W).toBeGreaterThan(TILE * 3)
    expect(WARP_BOARD_H).toBeLessThanOrEqual(TILE * 4)
  })

  it('judges the box against the board the kit draws: 124 px for the warp board, 74 px for the Echo board', () => {
    // The warp board is centred on the sign tile's column; a box just outside the 74 px Echo board
    // does not cover it, though it would fall inside the wider warp board.
    const sign = { col: 37, row: 3 }
    const cx = sign.col * TILE + TILE / 2
    const box = { x: cx - BOARD_W / 2 - 14, y: 30, w: 10, h: 14 }
    expect(boxHitsSign(MAP, box, BOARD_W)).toBe(false)
    expect(boxHitsSign(MAP, box, WARP_BOARD_W)).toBe(true)
    // The same on the old warp-well room's Echo board: its box is not moved earlier than the board reaches.
    const old = parseLevel(WARP_WELL_ROWS)
    const ocx = 8 * TILE + TILE / 2
    const beside = { x: ocx - BOARD_W / 2 - 14, y: 110, w: 10, h: 14 }
    expect(boxHitsSign(old, beside, BOARD_W)).toBe(false)
    expect(boxHitsSign(old, beside, WARP_BOARD_W)).toBe(true)
    const on = { x: ocx - 20, y: 110, w: 40, h: 14 }
    expect(boxHitsSign(old, on, BOARD_W)).toBe(true)
  })

  it('shows the SUPER sign only in the room that asks for it', () => {
    expect(prismSuperSign(LEVEL_META.artKit)).toBe(true)
    expect(prismSuperSign(WARP_WELL_META.artKit)).toBe(false)
    expect(prismSuperSign({ name: 'prism-hollow' })).toBe(false)
    expect(prismSuperSign(undefined)).toBe(false)
  })
})

describe('the old warp-well room looks as before', () => {
  const OLD_ID = 'test-warp-well'
  const oldRoom = (): SimState => createSim(parseLevel(WARP_WELL_ROWS), NO_ASSISTS, simRulesFor(OLD_ID))

  it('keeps its lights rose: no warm well is asked for by its kit or by no kit at all', () => {
    const sim = oldRoom()
    const lit = sim.wells.filter((w) => w.spec.light !== undefined)
    expect(lit.length).toBe(2)
    for (const well of lit) {
      expect(prismWarmWell(WARP_WELL_META.artKit, Math.round(well.gate.x / TILE))).toBe(false)
      expect(prismWarmWell(undefined, Math.round(well.gate.x / TILE))).toBe(false)
      const look = wellLook(well, paletteFor(OLD_ID))
      expect(look.lightBody).toBe(PRISM_PAINT.rose)
      expect(look.lightBright).toBe(paletteFor(OLD_ID).glowRose)
    }
    // The 3-1 kit's ask is its own: its two named wells warm only there.
    expect(LEVEL_META.artKit.warmWells).toEqual([CELLS[1].last + 6])
    expect(prismWarmWell(LEVEL_META.artKit, CELLS[1].last + 6)).toBe(true)
    expect(prismWarmWell(WARP_WELL_META.artKit, CELLS[1].last + 6)).toBe(false)
  })

  it('plays no wake cue after its warps, because its kit asks for none', () => {
    expect(WARP_WELL_META.artKit.wakeWells).toBeUndefined()
    expect(prismWakeWell(WARP_WELL_META.artKit, 32)).toBe(false)
    expect(prismWakeWell(undefined, 70)).toBe(false)
    expect(LEVEL_META.artKit.wakeWells).toEqual([CELLS[1].last + 6, CELLS[3].last + 6])
    // Control: the probe can see a wake well when one is asked for.
    const play = (wakeGateCols: readonly number[]): number[] => {
      const sim = oldRoom()
      const fx = new WarpFx()
      fx.wakeGateCols = wakeGateCols
      const player = new WellPlayer({ warp: true })
      const recorded: number[] = []
      for (let f = 0; f < 60 * 60 && !sim.goalReached; f++) {
        const { x, y } = sim.player
        const input = player.input(sim)
        stepSim(sim, input)
        fx.step(sim, input, x, y, 'idle', 1)
        if (fx.trip.age === 0) recorded.push(fx.trip.well)
      }
      expect(sim.goalReached).toBe(true)
      return recorded
    }
    const oldWells = play([])
    expect(oldWells.length).toBeGreaterThanOrEqual(3)
    expect(oldWells.every((w) => w === -1)).toBe(true)
    // With the two lit gate columns named, the same run records both lit wells.
    const litCols = oldRoom()
      .wells.filter((w) => w.spec.light !== undefined)
      .map((w) => Math.round(w.gate.x / TILE))
    expect(play(litCols).filter((w) => w >= 0).length).toBeGreaterThanOrEqual(2)
  })
})

describe('a glow seed has its own two sounds', () => {
  it('speaks when taken and when its gate opens, and never as a Relic Coin’s well-wake', () => {
    const sim = room()
    const watcher = new SoundWatcher()
    const seed = sim.wells[1].coin
    sim.player.x = seed.x + (TILE - PLAYER_W) / 2
    sim.player.y = seed.y + TILE - sim.player.h
    const heard: SoundEvent[] = []
    for (let f = 0; f < COIN_FLIES_F + 4; f++) {
      watcher.before(sim, IDLE)
      stepSim(sim, IDLE)
      for (const e of watcher.after(sim, IDLE)) heard.push(e)
    }
    expect(heard.filter((e) => e === 'seed-taken')).toHaveLength(1)
    expect(heard.filter((e) => e === 'seed-gate')).toHaveLength(1)
    expect(heard).not.toContain('well-wake')
  })

  it('leaves a Relic Coin its well-wake and its gate silent to the seed sounds', () => {
    const sim = room()
    const watcher = new SoundWatcher()
    const coin = sim.wells[0].coin
    sim.player.x = coin.x + (TILE - PLAYER_W) / 2
    sim.player.y = coin.y + TILE - sim.player.h
    const heard: SoundEvent[] = []
    for (let f = 0; f < COIN_FLIES_F + 4; f++) {
      watcher.before(sim, IDLE)
      stepSim(sim, IDLE)
      for (const e of watcher.after(sim, IDLE)) heard.push(e)
    }
    expect(heard).toContain('well-wake')
    expect(heard).not.toContain('seed-taken')
    expect(heard).not.toContain('seed-gate')
  })
})
