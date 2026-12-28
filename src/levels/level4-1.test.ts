import { describe, expect, it } from 'vitest'
import { createSim, type SimState } from '../game/sim.ts'
import { TILE } from '../physics/constants.ts'
import { NIMBUS, parseLevel, tileAt } from '../physics/tilemap.ts'
import { migrate, recordBestRun, recordLevelBest, SAVE_VERSION } from '../save/save.ts'
import { bestRunTrace } from './best-run-ghost.ts'
import { findLevel, tileGroups } from './catalogue.ts'
import { challengeRefusalText, verifyChallenge } from './challenge.ts'
import { FLAG, GOAL_COL, LEVEL_4_1_ROWS, LEVEL_META, NIMBUS_CELL, SHAFT_FOOT } from './level4-1.level.ts'
import { LEVEL_4_1_REPLAY } from './level4-1.replay.ts'
import { LEVEL_4_1_COIN_ROUTE, LEVEL_4_1_PROFILE, LEVEL_4_1_ROUTE, runLevel41FastRoute, runLevel41Route } from './level4-1.route.ts'
import { enemyFreeRows } from './record.ts'
import { runScriptedRoute, scriptedRouteInputs } from './scripted-route.ts'
import { showsSignText } from './sign-text.ts'
import { simRulesFor } from './sim-rules.ts'
import { LEVEL_META as ROOM_META, LEVEL_ROWS as ROOM_ROWS } from './test/test-4-1.level.ts'
import { Pilot, playOn } from './test/test-4-1-player.ts'

/** The level's map with some of its characters taken out. */
const without = (chars: string): readonly string[] => LEVEL_4_1_ROWS.map((row) => [...row].map((ch) => (chars.includes(ch) ? '.' : ch)).join(''))
const run = (route: typeof LEVEL_4_1_ROUTE, rows: readonly string[] = LEVEL_4_1_ROWS): ReturnType<typeof runScriptedRoute> =>
  runScriptedRoute(route, { rows, rules: LEVEL_4_1_PROFILE.rules })

describe('level 4-1, Updraft', () => {
  it('is the accepted room, with its look and its music, and Nimbus put in', () => {
    // The room's own tests, `test/test-4-1.test.ts` and its searches, hold for the level because the map is the same.
    const changed = LEVEL_4_1_ROWS.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === ROOM_ROWS[r]![c] ? [] : [[c, r]])))
    expect(changed).toEqual([[NIMBUS_CELL.col, NIMBUS_CELL.row]])
    expect(tileAt(parseLevel(LEVEL_4_1_ROWS), NIMBUS_CELL.col, NIMBUS_CELL.row)).toBe(NIMBUS)
    expect(LEVEL_META.artKit).toEqual(ROOM_META.artKit)
    expect(LEVEL_META.music).toBe(ROOM_META.music)
    expect(LEVEL_META.music).toBe('world-4')
    expect(simRulesFor('4-1')).toEqual({})
  })

  it('is in the catalogue under World 4, and on the level list', () => {
    const level = findLevel('4-1')!
    expect([level.name, level.set, level.role]).toEqual(['UPDRAFT', 'WORLD 4', 'intro'])
    // World 4's old set piece stays off the list; the Stormwright's rig is the world's exam.
    expect(tileGroups().find((group) => group.set === 'WORLD 4')?.items.map((item) => item.level)).toEqual(['4-1', '4-2', '4-3', '4-4', '4-B'])
    expect(level.rows).toEqual(LEVEL_4_1_ROWS)
    // The picture on the board is the whole lesson: there is no line to show, and none is shown.
    expect(level.hint).toBeUndefined()
    expect(showsSignText('4-1')).toBe(false)
    const count = (ch: string): number => LEVEL_4_1_ROWS.join('').split(ch).length - 1
    expect([...'SFicCgwn'].map((ch) => [ch, count(ch)])).toEqual([['S', 1], ['F', 1], ['i', 1], ['c', 3], ['C', 5], ['g', 1], ['w', 1], ['n', 1]])
  })

  // The recorded clear of the layout before the hanging wind: what a player's save and his shared links still hold.
  const OLD_RUN = '1x0,60x1,14xw,1x1,13xw,1x1,1xw,1x1,1x0,1x1,1x6,23x2,1xg,18x0,120x1,1xC,19xy,24xw,37x1,10xw,1x1,9xw,1x1,1xw,1x0,1x1,1x7,29x3,57x1,1x7,13x3,79x1,24xw,1x1,1xw,1x1,1x0,1x1,1x6,23x2,1xg,50x0,32xw,38x1,16xw,1x1,1x0,1xw,1x6,23x2,1xg,82x0,220x1,16xw,1x1,11xw,1x1,1x0,1x1,81x0,1x6,23x2,1xg,86x0,208x1,17xw,1x1,9xw,1x1,1xw,1x0,1x1,182x0,1x7,23x3,1xh,148x0,19xw,1xC,11xy,34x1,15xw,1x1,1xw,2x1,1xw,2x1,1xw,1x1,2xw,2x1,1xw,1x1,1xw,1x1,1xw,1x1,1xw,1x1,2xw,2x1,1xw,1x1,1xw,1x1,1xw,1x1,1xw,1x1,2xw,2x1,1xw,1x1,1xw,1x1,1xw,1x1,1xw,1x1,2xw,2x1,1xw,3x1,1xw,1x1,1xw,1x0,1xw,1xC,17xy,12x3,7x1,1x7,29x3,121x1,23xw,1x0,1x1,1x7,19x3,139x1,23xw,1x1,1xw,1x0,1x1,1x6,23x2,1xg,114x0,81x1'
  const OLD_FRAMES = 2636
  /** The map the recorder plays on. */
  const BARE = parseLevel(enemyFreeRows(LEVEL_4_1_ROWS))
  const RULES = LEVEL_4_1_PROFILE.rules

  it('never runs the ghost of a best run from the shorter layout, and keeps that run in the save', () => {
    const save = migrate({ version: SAVE_VERSION, bestSeconds: null, bestTimes: { '4-1@2': OLD_FRAMES / 60 }, bestRuns: { '4-1@2': OLD_RUN } })
    expect(bestRunTrace(save, '4-1', BARE, RULES)).toBeNull()
    const now = recordLevelBest(recordBestRun(save, '4-1', LEVEL_4_1_REPLAY.frames / 60, LEVEL_4_1_REPLAY.inputs), '4-1', LEVEL_4_1_REPLAY.frames / 60)
    expect(bestRunTrace(now, '4-1', BARE, RULES)).not.toBeNull()
    expect(now.bestRuns?.['4-1@2']).toBe(OLD_RUN)
  })

  it('refuses a challenge link from the shorter layout with the message for an old link, and takes one from this', () => {
    const verdict = verifyChallenge({ level: '4-1', frames: OLD_FRAMES, inputs: OLD_RUN }, BARE, '4-1')
    expect(verdict.ok).toBe(false)
    if (!verdict.ok) expect(challengeRefusalText(verdict.reason)).toBe('THIS CHALLENGE DOES NOT FIT THE LEVEL AS IT IS NOW')
    expect(verifyChallenge({ level: '4-1', frames: LEVEL_4_1_REPLAY.frames, inputs: LEVEL_4_1_REPLAY.inputs }, BARE, '4-1')).toEqual({ ok: true })
  })

  it('gives all three Relic Coins in one run', () => {
    const clear = run(LEVEL_4_1_COIN_ROUTE)
    expect([clear.won, clear.deaths, clear.coinsCollected]).toEqual([true, 0, 3])
  })

  it('is cleared small, without Nimbus, and without a coin', () => {
    // No flag, so nothing makes him Super; no cloud; no coins to take.
    for (const rows of [without('C'), without('n'), without('c'), without('Cnc')]) {
      const clear = run(LEVEL_4_1_ROUTE, rows)
      expect([clear.won, clear.deaths]).toEqual([true, 0])
    }
    expect(runLevel41FastRoute().coinsCollected).toBe(0)
  })

  it('is not shorter than a minute’s walk: the careful clear takes over 50 s, the fast one over 35', () => {
    expect(runLevel41Route().frames / 60).toBeGreaterThan(50)
    expect(runLevel41FastRoute().frames / 60).toBeGreaterThan(35)
  })

  it('has nothing he can carry: a shell let go in the air would be a step up to the bank beside the hanging wind', () => {
    const kinds = createSim(parseLevel(LEVEL_4_1_ROWS), undefined, LEVEL_4_1_PROFILE.rules).enemies.enemies.map((e) => e.kind)
    expect(kinds.sort()).toEqual(['gear-goomba', 'gust-wing'])
  })

  it('keeps the wing off the last flag and the goomba off the first', () => {
    const sim = createSim(parseLevel(LEVEL_4_1_ROWS), undefined, LEVEL_4_1_PROFILE.rules)
    const p = new Pilot(false, sim)
    for (let f = 0; f < 2400; f++) {
      p.step()
      for (const e of sim.enemies.enemies) {
        const col = e.x / TILE
        if (e.kind === 'gear-goomba') expect(col).toBeGreaterThan(FLAG.goomba + 2)
        else if (e.y + e.h > SHAFT_FOOT * TILE - 40) expect(col).toBeLessThan(FLAG.shaft - 1)
      }
    }
    expect(sim.deaths).toBe(0)
  })
})

describe('Nimbus', () => {
  const atFoot = (col: number, mounted = false): Pilot => {
    const sim: SimState = createSim(parseLevel(LEVEL_4_1_ROWS), undefined, LEVEL_4_1_PROFILE.rules)
    sim.player.x = col * TILE
    sim.player.y = SHAFT_FOOT * TILE - sim.player.h
    sim.nimbus.mounted = mounted
    const p = new Pilot(false, sim)
    p.wait(2)
    return p
  }

  it('waits off the way: neither the careful nor the coin route touches him', () => {
    for (const route of [LEVEL_4_1_ROUTE, LEVEL_4_1_COIN_ROUTE]) {
      const inputs = scriptedRouteInputs(route, LEVEL_4_1_ROWS, LEVEL_4_1_PROFILE.rules)
      const p = new Pilot(false, createSim(parseLevel(LEVEL_4_1_ROWS), undefined, LEVEL_4_1_PROFILE.rules))
      for (const input of inputs) {
        p.step(input)
        expect(p.sim.nimbus.mounted).toBe(false)
      }
      expect(p.sim.goalReached).toBe(true)
    }
  })

  it('is mounted with a hop onto the kerb he waits on, and goes along to the flag', () => {
    const p = atFoot(159)
    for (let f = 0; f < 60; f++) p.step({ right: true })
    for (let f = 0; f < 90 && !p.sim.nimbus.mounted; f++) p.step({ right: true, jump: f < 20, jumpPressed: f === 0 })
    expect(p.sim.nimbus.mounted).toBe(true)
    playOn(p, { run: false, coins: false, direct: true, hop: false })
    expect([p.sim.goalReached, p.sim.deaths, p.sim.nimbus.mounted]).toEqual([true, 0, true])
    expect(p.sim.player.x).toBeGreaterThan((GOAL_COL - 1) * TILE)
  })

  it('helps with a fall: with the jump key held it takes at least twice as long from the top of the shaft', () => {
    const fall = (mounted: boolean): number => {
      const p = atFoot(157.6, mounted)
      p.sim.player.y -= 10 * TILE
      p.sim.player.grounded = false
      let frames = 0
      for (; !p.onSolid; frames++) p.step({ jump: true })
      return frames
    }
    expect(fall(true)).toBeGreaterThan(2 * fall(false))
  })

  it('comes after the pit, where he would spoil the turn of the fan', () => {
    expect(NIMBUS_CELL.col).toBeGreaterThan(FLAG.shaft)
  })
})
