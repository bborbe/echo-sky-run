// The shared "needs an Echo" step suite for the bonus levels (B-1, and later B-2, B-3, B-4):
//
// From the step's start (the map's own spawn for room 0, the step's flag for the others), the Echo key
// never pressed, on the populated map, small and big, a search over rounded states (Pip 2 px, enemies
// 4 px, the meter in 16-point bands, the room's enemies and every door's open bit in the key; see
// src/toolkit/no-echo-ways.ts) finds no way to the next flag (or the goal in the last room): the
// frontier empties without reaching it. Every seed is first asserted to stand clear of solid ground on
// his floor. The controls: a two-tile gap the same search crosses, and a gate Pip opens with his own
// body and crosses (both found, so the search does find a way when there is one).
//
// A found way fails the test with the step's name; an unfinished search (state cap, wall-clock limit,
// frame limit) fails too — never a pass, never a hang. The test's own timeout (20 min) is the backstop.

import { describe, expect, it } from 'vitest'
import { overlapsSolid } from '../../physics/collision.ts'
import { PLAYER_W } from '../../physics/constants.ts'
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

    it('control: a gate Pip opens with his own body and crosses is found by the same search', () => {
      // Gear at col 5, gate at col 6 (one tile apart): standing on the gear opens the gate; stepping
      // into the door keeps it open while he overlaps it; stepping out past it, the gate shuts behind him.
      const rows = ['......#...', '..........', '..........', '.S...sD..F', '##########']
      const ctrl = noEchoWorld(rows, { ...world.rules, echoRooms: undefined }, [])
      const r = searchNoEcho({
        starts: [startAtPlace(ctrl, { col: 1, row: 4, height: 14 }, 0)],
        target: (s) => s.goalReached,
        maxStates: 200_000,
        maxMs: 60_000,
      })
      expect(r.found, `control body gate: ${JSON.stringify({ found: r.found, unfinished: r.unfinished, states: r.states })}`).toBe(true)
      expect(r.unfinished).toBeNull()
    })

    it('every seed of the step stands clear of solid ground on his floor, small and big', () => {
      for (const big of [false, true]) {
        const starts = startsAtFlag(world, room, big)
        expect(starts.length, `${label} ${big ? 'big' : 'small'}: seeds`).toBeGreaterThan(0)
        for (const s of starts) {
          const p = s.player
          const box = { x: p.x, y: p.y, w: PLAYER_W, h: p.h }
          expect(overlapsSolid(box, world.map), `${label} ${big ? 'big' : 'small'}: seed at col ${p.x / 16}, row ${(p.y + p.h) / 16} overlaps solid`).toBe(false)
          expect(p.grounded, `${label} ${big ? 'big' : 'small'}: seed stands on his floor`).toBe(true)
        }
      }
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
