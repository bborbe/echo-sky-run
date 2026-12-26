import { describe, expect, it } from 'vitest'
import { findForceZones } from '../game/forces.ts'
import { PISTON_CYCLE_F, PISTON_EXTEND_PX, pistonBox } from '../game/props.ts'
import { findSaws } from '../game/saw-blade.ts'
import { createSim, stepSim } from '../game/sim.ts'
import { METER_MAX, SPRINT_MAX, SUPER_H, TILE } from '../physics/constants.ts'
import { isOneWay, isSolid, parseLevel, tileAt } from '../physics/tilemap.ts'
import { migrate, recordBestRun, recordLevelBest, SAVE_VERSION } from '../save/save.ts'
import { bestRunTrace } from './best-run-ghost.ts'
import { findLevel, tileGroups } from './catalogue.ts'
import { verifyChallenge } from './challenge.ts'
import { FLAG_COLS, LEVEL_4_3_ROWS, LEVEL_META } from './level4-3.level.ts'
import { LEVEL_4_3_REPLAY } from './level4-3.replay.ts'
import { LEVEL_4_3_COIN_ROUTE, LEVEL_4_3_PROFILE, LEVEL_4_3_ROUTE, runLevel43FastRoute, runLevel43Route } from './level4-3.route.ts'
import { relicsKey, timesKey } from './revisions.ts'
import { runScriptedRoute } from './scripted-route.ts'
import { showsSignText } from './sign-text.ts'
import { simRulesFor } from './sim-rules.ts'
import { GROUND, LEDGE, LEDGE_COL, LEVEL_META as ROOM_META, LEVEL_ROWS as ROOM_ROWS, PISTON_COL } from './test/test-4-3.level.ts'

const MAP = parseLevel(LEVEL_4_3_ROWS)
const RULES = LEVEL_4_3_PROFILE.rules
const IDLE = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false }

/** The level's map with some of its characters taken out. */
const without = (chars: string): readonly string[] => LEVEL_4_3_ROWS.map((row) => [...row].map((ch) => (chars.includes(ch) ? '.' : ch)).join(''))
const run = (route: typeof LEVEL_4_3_ROUTE, rows: readonly string[] = LEVEL_4_3_ROWS): ReturnType<typeof runScriptedRoute> => runScriptedRoute(route, { rows, rules: RULES })

describe('level 4-3, Assembly Required', () => {
  it('is the accepted room: its map, its block, its look and its music', () => {
    // The room's own tests, `test/test-4-3.test.ts` and its searches, hold for the level because all of that is the same.
    expect(LEVEL_4_3_ROWS).toBe(ROOM_ROWS)
    expect(LEVEL_META.artKit).toBe(ROOM_META.artKit)
    expect([LEVEL_META.artKit.name, LEVEL_META.artKit.board, LEVEL_META.music]).toEqual(['tempest-works', 'belt', 'world-4'])
    expect(simRulesFor('4-3')).toEqual({ cargo: ROOM_META.cargo })
    expect(simRulesFor('4-3')).toEqual(simRulesFor('test-4-3'))
  })

  it('is in the catalogue under World 4, and on the level list behind 4-2', () => {
    const level = findLevel('4-3')!
    expect([level.name, level.set, level.role]).toEqual(['ASSEMBLY REQUIRED', 'WORLD 4', 'twist'])
    expect(tileGroups().find((group) => group.set === 'WORLD 4')?.items.map((item) => item.level)).toEqual(['4-1', '4-2', '4-3', '4-4', '4-B'])
    expect(level.rows).toEqual(LEVEL_4_3_ROWS)
    const count = (ch: string): number => LEVEL_4_3_ROWS.join('').split(ch).length - 1
    expect([...'SFicCprn?'].map((ch) => [ch, count(ch)])).toEqual([['S', 1], ['F', 1], ['i', 1], ['c', 3], ['C', 4], ['p', 1], ['r', 0], ['n', 0], ['?', 0]])
    expect(findSaws(MAP).map((saw) => saw.fault)).toEqual([null, null])
  })

  it('shows the room’s line at its sign', () => {
    expect(showsSignText('4-3')).toBe(true)
    expect(LEVEL_META.hint).toBe(ROOM_META.hint)
  })

  it('starts its times anew with its longer layout, and keeps counting the same three coins', () => {
    expect([timesKey('4-3'), relicsKey('4-3')]).toEqual(['4-3@2', '4-3'])
  })

  // The recorded clear of the shorter layout, 23.35 s: what a player's save and his shared links still hold.
  const OLD_RUN = '1x0,50x1,1x7,23x3,1xh,98x0,109x1,1x7,36x3,28x1,23xw,1x0,1x1,32x0,237x1,26xw,25x1,8xw,1x7,7x3,1xy,16x3,5xy,8xw,39x0,1x6,23x2,1xg,1x0,1x7,40x3,16x1,23xw,1x0,16x1,1x7,23x3,1xh,1x0,1x7,29x3,21x1,11xw,1x0,31x1,6x0,1x7,21x3,15xy,108x1,23xw,1x0,21x1,1x7,23x3,1xh,63x0,1x7,25x3,15xy,55x1'
  const OLD_FRAMES = 1401

  it('never runs the ghost of a best run from the shorter layout, and keeps that run in the save', () => {
    const save = migrate({ version: SAVE_VERSION, bestSeconds: null, bestTimes: { '4-3': OLD_FRAMES / 60 }, bestRuns: { '4-3': OLD_RUN } })
    expect(bestRunTrace(save, '4-3', MAP, RULES)).toBeNull()
    expect(save.bestRuns).toEqual({ '4-3': OLD_RUN })
    // A clear of the longer level shows its own ghost, and the old run is still there.
    const now = recordLevelBest(recordBestRun(save, '4-3', LEVEL_4_3_REPLAY.frames / 60, LEVEL_4_3_REPLAY.inputs), '4-3', LEVEL_4_3_REPLAY.frames / 60)
    expect(bestRunTrace(now, '4-3', MAP, RULES)).not.toBeNull()
    expect(now.bestRuns?.['4-3']).toBe(OLD_RUN)
  })

  it('refuses a challenge link from the shorter layout, and takes one from this', () => {
    expect(verifyChallenge({ level: '4-3', frames: OLD_FRAMES, inputs: OLD_RUN }, MAP, '4-3').ok).toBe(false)
    expect(verifyChallenge({ level: '4-3', frames: LEVEL_4_3_REPLAY.frames, inputs: LEVEL_4_3_REPLAY.inputs }, MAP, '4-3')).toEqual({ ok: true })
  })

  it('gives all three Relic Coins in one run', () => {
    const clear = run(LEVEL_4_3_COIN_ROUTE)
    expect([clear.won, clear.deaths, clear.coinsCollected]).toEqual([true, 0, 3])
  })

  it('is cleared without a coin, and small as far as the slit, whose flag makes him big', () => {
    const clear = run(LEVEL_4_3_ROUTE, without('c'))
    expect([clear.won, clear.deaths]).toEqual([true, 0])
    expect(runLevel43Route().coinsCollected).toBe(0)
  })

  it('takes the careful player over 20 s and the fast one over 15', () => {
    expect(runLevel43Route().frames / 60).toBeGreaterThan(20)
    expect(runLevel43FastRoute().frames / 60).toBeGreaterThan(15)
  })

  it('stands nothing where a flag flies', () => {
    for (const d of LEVEL_META.artKit.decor ?? []) {
      if (d.kind !== 'gauge' && d.kind !== 'lamp') continue
      for (const col of FLAG_COLS) expect(d.col > col && d.col < col + 2.5, `${d.kind} at ${d.col} beside the flag at ${col}`).toBe(false)
    }
  })
})

// A proof by the map, not a search. Before the ledge there is nothing that lifts him but the lift, and from the highest
// place he can stand on his highest jump ends below the ledge, whose wall goes down to the bottom of the map.
describe('4-3 cannot be finished without an Echo', () => {
  /** The highest his feet get over where he jumped, over every jump he can start in `sim`'s place, in px. */
  function highest(start: () => ReturnType<typeof createSim>, frames: number): number {
    let best = 0
    for (let wait = 0; wait < frames; wait++) {
      for (const tall of [false, true]) {
        const sim = start()
        const p = sim.player
        if (tall) {
          sim.power = 'super'
          p.y -= SUPER_H - p.h
          p.h = SUPER_H
        }
        for (let f = 0; f < wait; f++) {
          p.vx = 0
          stepSim(sim, IDLE)
        }
        // A sprint at full speed, whether he had the room for it or not.
        p.vx = SPRINT_MAX
        p.meter = METER_MAX
        for (let t = 0; t < 60; t++) {
          stepSim(sim, { ...IDLE, right: true, sprint: true, jump: true, jumpPressed: t === 0 })
          best = Math.max(best, GROUND * TILE - (p.y + p.h))
        }
      }
    }
    return best
  }

  it('has a wall from the ledge down to the bottom, and nothing before it that lifts him but the lift', () => {
    for (let row = LEDGE; row < MAP.rows; row++) expect(isSolid(tileAt(MAP, LEDGE_COL, row)), `row ${row}`).toBe(true)
    const before = (x: number): boolean => x < LEDGE_COL * TILE
    expect(new Set(findForceZones(MAP).filter((z) => before(z.x)).map((z) => z.kind))).toEqual(new Set(['conveyor', 'saw-blade']))
    const sim = createSim(MAP, undefined, RULES)
    expect(sim.enemies.enemies).toEqual([])
    expect(sim.cargo.cargo.filter((c) => before(c.x))).toEqual([])
    expect(sim.props.props.map((prop) => [prop.kind, prop.x / TILE])).toEqual([['piston', PISTON_COL]])
    // The only known tiles there: no net, no question block, no spring, no Nimbus.
    const tiles = new Set(LEVEL_4_3_ROWS.flatMap((row) => [...row.slice(0, LEDGE_COL)]))
    expect([...tiles].sort().join('')).toBe([...'#.<=>CSZcipz'].filter((ch) => ch !== 'Z').sort().join(''))
  })

  it('cannot be jumped: from the lift’s top at its highest he stays below the ledge, and everything else is lower', () => {
    const ledge = (GROUND - LEDGE) * TILE
    const stand = (col: number, row: number) => (): ReturnType<typeof createSim> => {
      const sim = createSim(MAP, undefined, RULES)
      sim.player.x = col * TILE
      sim.player.y = row * TILE - sim.player.h
      return sim
    }
    const [lift] = createSim(MAP, undefined, RULES).props.props
    const top = Math.max(...Array.from({ length: PISTON_CYCLE_F }, (_, f) => GROUND * TILE - pistonBox(lift, f).y))
    expect(top).toBe(2 * TILE + PISTON_EXTEND_PX)
    // From its head, on every frame of its stroke.
    const fromLift = highest(stand(PISTON_COL + 0.2, GROUND - 2), PISTON_CYCLE_F)
    expect(fromLift).toBeGreaterThan(top + 60)
    expect(fromLift).toBeLessThan(ledge)
    // Whatever else he can stand on before the ledge's lip is lower than the lift's top.
    for (let row = 0; row < GROUND; row++) {
      for (let col = 0; col < LEDGE_COL - 1; col++) {
        const surface = (isSolid(tileAt(MAP, col, row)) || isOneWay(tileAt(MAP, col, row))) && row > 0 && !isSolid(tileAt(MAP, col, row - 1))
        if (surface) expect((GROUND - row) * TILE, `${col},${row}`).toBeLessThanOrEqual(top)
      }
    }
    // And from flat ground the same jump rises less than that from the lift by the lift's height.
    expect(highest(stand(56, GROUND), 1)).toBeLessThan(ledge - top)
  })
})
