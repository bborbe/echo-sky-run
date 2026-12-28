import { describe, expect, it } from 'vitest'
import { EEL_PERIOD_F, EEL_REACH_TILES } from '../game/forces.ts'
import { createSim, stepSim } from '../game/sim.ts'
import { echoHoldsSwitch, switchOf } from '../game/switches.ts'
import { TILE } from '../physics/constants.ts'
import { findTile, isSolid, parseLevel, SPAWN, tileAt } from '../physics/tilemap.ts'
import { findLevel, tileGroups } from './catalogue.ts'
import { EEL_1, EEL_2, FIRST, FLAG_COLS, GATES, LAST, LEVEL_4_2_ROWS, LEVEL_META, SIGN_COL, STREAM } from './level4-2.level.ts'
import { LEVEL_4_2_COIN_ROUTE, LEVEL_4_2_PROFILE, LEVEL_4_2_ROUTE, runLevel42FastRoute, runLevel42Route } from './level4-2.route.ts'
import { relicsKey, timesKey } from './revisions.ts'
import { createRouteDriver, runScriptedRoute } from './scripted-route.ts'
import { showsSignText } from './sign-text.ts'
import { simRulesFor } from './sim-rules.ts'
import { LEVEL_ROWS as ROOM_ROWS } from './test/test-4-2.level.ts'
import { Pilot, race } from './test/test-4-2-player.ts'
import { signLineDone } from '../ui/sign-line.ts'

/** The level's map with some of its characters taken out. */
const without = (chars: string): readonly string[] => LEVEL_4_2_ROWS.map((row) => [...row].map((ch) => (chars.includes(ch) ? '.' : ch)).join(''))
const run = (route: typeof LEVEL_4_2_ROUTE, rows: readonly string[] = LEVEL_4_2_ROWS): ReturnType<typeof runScriptedRoute> =>
  runScriptedRoute(route, { rows, rules: LEVEL_4_2_PROFILE.rules })

describe('level 4-2, The Spillway', () => {
  it('is the accepted room, tile for tile, with the look and the music of World 4', () => {
    // The room's own tests, `test/test-4-2.test.ts` and its searches, hold for the level because the map is the same.
    expect(LEVEL_4_2_ROWS).toEqual(ROOM_ROWS)
    expect(LEVEL_META.artKit.name).toBe('tempest-works')
    expect(LEVEL_META.music).toBe('world-4')
    expect(simRulesFor('4-2')).toEqual({ wholeGhostPresses: true })
    // The accepted room's rules, plus the one the shipped level adds: the whole Echo presses its gears.
    expect(simRulesFor('4-2')).toEqual({ ...simRulesFor('test-4-2'), wholeGhostPresses: true })
  })

  it('is in the catalogue under World 4, and on the level list behind 4-1', () => {
    const level = findLevel('4-2')!
    expect([level.name, level.set, level.role]).toEqual(['THE SPILLWAY', 'WORLD 4', 'develop'])
    expect(tileGroups().find((group) => group.set === 'WORLD 4')?.items.map((item) => item.level)).toEqual(['4-1', '4-2', '4-3', '4-4', '4-B'])
    expect(level.rows).toEqual(LEVEL_4_2_ROWS)
    const count = (ch: string): number => LEVEL_4_2_ROWS.join('').split(ch).length - 1
    expect([...'SFicCxZsDn'].map((ch) => [ch, count(ch)])).toEqual([['S', 1], ['F', 1], ['i', 1], ['c', 3], ['C', 4], ['x', 1], ['Z', 3], ['s', 2], ['D', 2], ['n', 0]])
  })

  it('says at its sign what the picture cannot: he leaves the ghost while he swims', () => {
    expect(showsSignText('4-2')).toBe(true)
    expect(LEVEL_META.hint).toContain('stream carries your ghost')
    // The words say where: in the water, so a ghost left just above the surface does not read as the same.
    expect(LEVEL_META.hint).toContain('in the water')
  })

  it('takes that line down as he swims off, and not while he reads it on the bank or at its edge', () => {
    const doneAt = (col: number): boolean => signLineDone(LEVEL_META, col * TILE, [])
    expect([SIGN_COL, FIRST.from, FIRST.from + 2, FIRST.from + 3].map(doneAt)).toEqual([false, false, false, true])
  })

  it('takes that line down when the ghost lies in the first stream, and not for one that hangs over it', () => {
    const { sim } = new Pilot(false, createSim(parseLevel(LEVEL_4_2_ROWS), undefined, LEVEL_4_2_PROFILE.rules))
    const driver = createRouteDriver(LEVEL_4_2_ROUTE)
    for (let f = 0; f < 600 && sim.field.echoes.length === 0; f++) stepSim(sim, driver.input(sim))
    expect(signLineDone(LEVEL_META, sim.player.x, sim.field.echoes)).toBe(true)
    const [echo] = sim.field.echoes
    expect(signLineDone(LEVEL_META, sim.player.x, [{ ...echo, y: echo.y - 2 * TILE }])).toBe(false)
  })

  it('counts its times and coins from the first layout on: no older level had the id', () => {
    expect([timesKey('4-2'), relicsKey('4-2')]).toEqual(['4-2', '4-2'])
  })

  it('gives all three Relic Coins in one run', () => {
    const clear = run(LEVEL_4_2_COIN_ROUTE)
    expect([clear.won, clear.deaths, clear.coinsCollected]).toEqual([true, 0, 3])
  })

  it('is cleared small, and without a coin', () => {
    // No flag, so nothing makes him Super; no coins to take.
    for (const rows of [without('C'), without('c'), without('Cc')]) {
      const clear = run(LEVEL_4_2_ROUTE, rows)
      expect([clear.won, clear.deaths]).toEqual([true, 0])
    }
    expect(runLevel42FastRoute().coinsCollected).toBe(0)
  })

  it('takes the careful player over 30 s and the fast one over 25', () => {
    expect(runLevel42Route().frames / 60).toBeGreaterThan(30)
    expect(runLevel42FastRoute().frames / 60).toBeGreaterThan(25)
  })

  it('keeps every flag out of the eels’ water, so nobody comes back into a shock', () => {
    for (const { eel } of [EEL_1, EEL_2, LAST]) {
      for (const col of FLAG_COLS) expect(Math.abs(col - eel)).toBeGreaterThan(EEL_REACH_TILES + 4)
    }
  })

  it('stands nothing where a flag flies', () => {
    for (const d of LEVEL_META.artKit.decor ?? []) {
      if (d.kind !== 'gauge' && d.kind !== 'lamp') continue
      for (const col of FLAG_COLS) expect(d.col > col && d.col < col + 2.5, `${d.kind} at ${d.col} beside the flag at ${col}`).toBe(false)
    }
  })

  it('opens each gate for the Echo on its own switch, and for nothing else on the way', () => {
    const sim = createSim(parseLevel(LEVEL_4_2_ROWS), undefined, LEVEL_4_2_PROFILE.rules)
    const driver = createRouteDriver(LEVEL_4_2_ROUTE)
    const p = new Pilot(false, sim)
    const opened = new Set<number>()
    while (!sim.goalReached) {
      p.step(driver.input(sim))
      for (const door of sim.switches.doors) {
        if (!door.open) continue
        opened.add(door.x / TILE)
        const inside = sim.player.x < door.x + door.w && sim.player.x + 12 > door.x
        expect(inside || echoHoldsSwitch({ switches: [switchOf(sim.switches, door)!], doors: [] }, sim.field.echoes)).toBe(true)
      }
    }
    expect([...opened]).toEqual([...GATES])
  })

  // A proof by the map, not a search. A gate is open while something is on its switch or while he is in it, so without
  // an Echo he has to come from the switch into the gate within one frame.
  it('cannot be finished without an Echo: the first gate shuts its whole column, and he is far from it on its switch', () => {
    const map = parseLevel(LEVEL_4_2_ROWS)
    const { switches: field, enemies } = createSim(map, undefined, LEVEL_4_2_PROFILE.rules)
    const gate = field.doors[0]
    const [col, top] = [gate.x / TILE, gate.y / TILE]
    const inGate = (c: number, r: number): boolean => c === col && r >= top && r < top + gate.h / TILE
    expect([col, gate.w, gate.latches]).toEqual([GATES[0], TILE, false])
    // Only he or an Echo can press the switch.
    expect(enemies.enemies.map((e) => e.kind)).not.toContain('mirror-slime')
    // From over the picture down to the floor: a wall but for the gate.
    for (let row = -1; row < map.rows; row++) expect(isSolid(tileAt(map, col, row)), `row ${row}`).toBe(!inGate(col, row))

    /** The fewest tiles from a cell to every cell he could get to if he could fly. */
    const ways = (from: readonly [number, number], open: boolean): Map<string, number> => {
      const far = new Map([[from.join(), 0]])
      const next = [from]
      for (const [c, r] of next) {
        for (const [x, y] of [[c + 1, r], [c - 1, r], [c, r + 1], [c, r - 1]] as const) {
          if (y < -1 || y >= map.rows || far.has(`${x},${y}`) || isSolid(tileAt(map, x, y)) || (!open && inGate(x, y))) continue
          far.set(`${x},${y}`, far.get(`${c},${r}`)! + 1)
          next.push([x, y])
        }
      }
      return far
    }
    const spawn = findTile(map, SPAWN)!
    const cells = [...ways([spawn.x / TILE, spawn.y / TILE], false).keys()].map((at) => Number(at.split(',')[0]))
    expect(Math.max(...cells)).toBe(col - 1)
    const sw = switchOf(field, gate)!
    const fromSwitch = ways([sw.x / TILE, sw.y / TILE], true)
    const tiles = Math.min(...[0, 1, 2].map((r) => fromSwitch.get(`${col},${top + r}`)!))
    // Around the floor between them: over 160 px, where one frame moves him a few.
    expect(tiles).toBeGreaterThan(10)
  })

  it('destroys an Echo that is sent into the shock, and lets him try again from the bank', () => {
    const p = new Pilot(false, createSim(parseLevel(LEVEL_4_2_ROWS), undefined, LEVEL_4_2_PROFILE.rules))
    p.sim.player.x = (LAST.from - 2) * TILE
    p.sim.player.y = STREAM * TILE - p.sim.player.h
    expect(() => race(p, { call: 100 })).toThrow()
    expect(p.sim.field.echoes).toHaveLength(0)
    p.until('the bank', () => p.onSolid && p.col < LAST.from, () => ({ left: true }), 900)
    p.until('the clock', () => p.sim.frames % EEL_PERIOD_F === 0)
    race(p)
    expect([p.col > GATES[1], p.sim.deaths]).toEqual([true, 0])
  })
})
