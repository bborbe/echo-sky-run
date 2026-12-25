/** The full level check of 5-2. Slow by design: it runs the level's space to the spec's cap. */
import { describe, expect, it } from 'vitest'
import { ECHO_LIFE_F } from '../echo/echo.ts'
import { createSim, stepSim } from '../game/sim.ts'
import { LEVEL_5_2_SPEC } from '../levels/level5-2.spec.ts'
import { LEVEL_5_2_PROFILE, level52RouteInputs } from '../levels/level5-2.route.ts'
import { ROOM_5_2_COLS as C } from '../levels/test/test-5-2.level.ts'
import { TILE } from '../physics/constants.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { ECHO_MARGIN_FLOOR, levelCheck } from './level-check.ts'

describe('level-check 5-2, Minute Hand', () => {
  // Unverified, all but the structure. The check plays the map without its enemies, and here they are the mechanism:
  // the Royal Chaser holds room 0's plate and its gate, the Royal Beetle presses the far bank's switch, the containers
  // are the crossing and the lift is 2b's. On the check's map the route stops at room 0's gate, and every search stops
  // at its cap. Check M cannot be read there either: for a momentum-Echo level the check replays the level's own route
  // on the enemy-stripped map (`echoMarginLine` strips the enemies with `stripEnemiesAndItems`), and the stripped map
  // removes the Royal Chaser that opens room 0's gate, so the route never reaches the goal and the check reports that
  // its route "does not reach the goal" — a limit of the stripped map, not a verdict on the level. Its evidence is
  // measured on the populated level below, timed to the frame Pip is out of danger. That the goal can be reached is
  // proven by the route in `levels/level5-2.test.ts`; that no room can be left without its ghost is searched in
  // `levels/test/test-5-2.slow.test.ts`.
  it('finds nothing wrong, and claims only the structure', () => {
    const report = levelCheck(LEVEL_5_2_SPEC)
    const status = Object.fromEntries(report.lines.map((line) => [line.check, line.status]))
    const { 'Echo timing margin (check M)': _margin, ...rest } = status
    expect(rest, JSON.stringify(report.lines, null, 1)).toEqual({
      structure: 'pass',
      'reachable (goal, Echo)': 'unverified',
      'no-Echo goal (spec: unreachable)': 'unverified',
      ...Object.fromEntries(LEVEL_5_2_SPEC.beats.flatMap(({ id }) => [[`beat "${id}" with Echo`, 'unverified'], [`beat "${id}" without Echo`, 'unverified']])),
    })
    // The stripped map removes the enemies, so check M's own replay of the route cannot reach the goal and the check
    // has no margin to read; that is the harness's limit, not the level's failure. The margin is read below.
    expect(report.lines.find((line) => line.check === 'Echo timing margin (check M)')!.detail).toBe(
      "the level's own route does not reach the goal, so its margins say nothing",
    )
  })

  it('keeps every Echo alive until its work is done, on the level with its enemies in (check M)', () => {
    // Check M on the populated level, along the level's own route: each of the seven Echoes is timed from its
    // placement to the frame Pip is out of danger, not to his first landing — the first landing ends room 0's gate
    // ghost's and the throw's bait too early, and the far bank's gate ghost's too late. The gate Echoes (rooms 0 and
    // the far bank) are done when Pip is past the gate they hold open; the 1b ghost when he lands past the pit; the
    // 2b, room 3 and ride ghosts when he lands on their ledge, wall and island; the throw's ghost when he lands on
    // the exit floor, out of the Chaser's reach (the Chaser's floor ends at the lane's right end, col 262).
    const map = parseLevel(LEVEL_5_2_PROFILE.rows)
    const sim = createSim(map, undefined, LEVEL_5_2_PROFILE.rules)
    const placed: number[] = []
    const done: (number | undefined)[] = []
    const seen = new Set<object>()
    let frame = 0
    for (const input of level52RouteInputs()) {
      stepSim(sim, input)
      frame += 1
      for (const echo of sim.field.echoes) {
        if (seen.has(echo)) continue
        seen.add(echo)
        placed.push(frame)
        done.push(undefined)
      }
      const p = sim.player
      const grounded = p.grounded && !p.onPlatform
      const mark = (i: number, when: boolean): void => {
        if (when && placed[i] !== undefined && frame > placed[i]! && done[i] === undefined) done[i] = frame
      }
      mark(0, p.x >= (C.gate.col + 1) * TILE)
      mark(1, grounded && p.x >= (C.post1 + 1) * TILE)
      mark(2, p.x >= (C.gate2.col + 1) * TILE)
      mark(3, grounded && p.x >= C.exitLedgeFirst * TILE)
      mark(4, grounded && p.x >= C.wall3First * TILE)
      mark(5, grounded && p.x >= C.islandFirst * TILE)
      mark(6, grounded && p.x >= C.wall4 * TILE && Math.abs(p.y + p.h - C.exitFloorRow * TILE) < 0.6)
      if (sim.goalReached) break
    }
    expect(sim.goalReached).toBe(true)
    expect(placed).toHaveLength(7)
    expect(done.every((f) => f !== undefined), JSON.stringify({ placed, done })).toBe(true)
    const elapsed = placed.map((place, i) => done[i]! - place)
    for (let i = 0; i < elapsed.length; i++) {
      // At least a fifth of the Echo's life is left when its work is done, and it finishes before the expiry blink
      // (the last 60 f of its 240 f life).
      expect(1 - elapsed[i]! / ECHO_LIFE_F, `Echo ${i + 1}: ${elapsed[i]} f of ${ECHO_LIFE_F}`).toBeGreaterThanOrEqual(ECHO_MARGIN_FLOOR)
      expect(elapsed[i]!, `Echo ${i + 1} before the blink`).toBeLessThanOrEqual(ECHO_LIFE_F - 60)
    }
    // The 1b ghost is the longest: 176 f, so the route still clears with only 179 f of Echo life (61 f short of the
    // Echo's 240 f), every Echo's work done before the blink.
    expect(Math.max(...elapsed)).toBe(176)
    const short = { ...LEVEL_5_2_PROFILE.rules, echoLifeF: 179 }
    const replay = createSim(map, undefined, short)
    for (const input of level52RouteInputs()) stepSim(replay, input)
    expect([replay.goalReached, replay.deaths, replay.frames]).toEqual([true, 0, 2806])
  })
})
