// The shared "needs an Echo" step suite for the bonus levels (B-1, and later B-2, B-3, B-4):
//
// From the step's flag, the Echo key never pressed, on the populated map, small and big, an exhaustive
// search over rounded states (Pip 2 px, enemies 4 px, the meter in 16-point bands; see
// src/toolkit/no-echo-ways.ts) finds no way to the next flag (or the goal in the last room): the
// frontier empties without reaching it. The search's own control is a two-tile gap the same search
// crosses: it finds a way when there is one.
//
// A found way fails the test with the step's name; an unfinished search (state cap, wall-clock limit,
// frame limit) fails too — never a pass, never a hang. The test's own timeout (20 min) is the backstop.

import { describe, expect, it } from 'vitest'
import { noEchoWorld, roomEnemyFilter, searchNoEcho, startAtPlace, startsAtFlag, type NoEchoWorld } from '../../toolkit/no-echo-ways.ts'

export interface NoEchoStep {
  /** 'B-1' */
  readonly level: string
  /** 'step 1a' */
  readonly step: string
  readonly world: NoEchoWorld
  /** The room index in the level's echoRooms (0 = the spawn's room). */
  readonly room: number
  /** The search's wall-clock limit; default 15 min. */
  readonly maxMs?: number
}

const MAX_STATES = 4_000_000

export function describeNoEchoStep(step: NoEchoStep): void {
  const { level, step: label, world, room } = step
  const maxMs = step.maxMs ?? 15 * 60_000
  const last = room >= world.rooms.length - 1
  const target = (s: { echoRoom: number; goalReached: boolean }): boolean => (last ? s.goalReached : s.echoRoom > room)
  describe(`${level} ${label} needs an Echo (room ${room})`, () => {
    it('control: the same search crosses a two-tile gap (a way found when there is one)', () => {
      const rows = ['........................', '........................', '........................', 'S......................F', '####..##################']
      const ctrl = noEchoWorld(rows, { ...world.rules, echoRooms: undefined }, [])
      const r = searchNoEcho({
        starts: [startAtPlace(ctrl, { col: 0, row: 4, height: 14 }, 0)],
        target: (s) => s.goalReached,
        maxStates: 200_000,
        maxMs: 60_000,
      })
      expect(r.found, `control two-tile gap: ${JSON.stringify({ found: r.found, unfinished: r.unfinished, states: r.states })}`).toBe(true)
      expect(r.unfinished).toBeNull()
    })

    it.each([
      { big: false, size: 'small' },
      { big: true, size: 'big' },
    ])('$size: no way to the next flag or the goal without the Echo key', ({ big, size }) => {
      const r = searchNoEcho({
        starts: startsAtFlag(world, room, big),
        target,
        keyEnemies: roomEnemyFilter(world, room),
        maxStates: MAX_STATES,
        maxMs,
      })
      process.stdout.write(
        `${level} ${label} no-Echo (${size}, room ${room}): found ${r.found} exhausted ${r.exhausted} unfinished ${r.unfinished} | states ${r.states} | frames ${r.frames} | ${r.seconds.toFixed(1)} s\n`,
      )
      expect(r.found, `${label} ${size}: a way to the next flag was found without the Echo key`).toBe(false)
      expect(r.unfinished, `${label} ${size}: unfinished (${r.unfinished}) after ${r.states} states`).toBeNull()
      expect(r.exhausted, `${label} ${size}: the frontier did not empty`).toBe(true)
    }, 20 * 60_000)
  })
}
