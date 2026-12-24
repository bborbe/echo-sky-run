/**
 * World 3's Echo time on the careful scripted clear (0.6 s to react), one test per level: every ghost
 * the clear needs is used inside its life, with the spare frames named.
 *
 * A ghost placed on frame f has `ECHO_LIFE_F` = 240 frames of life: it is placed on f, ticked down to
 * 239 at the end of that frame, and is still usable through frame f + 239. `lastNeeded` is the last
 * frame on which the clear needs that ghost, by its job:
 *
 *   warp      the frame the warp fires (`sim.warpFired`): the ghost is consumed there.
 *   platform  the last frame Pip stands on it (grounded, on the platform, feet on its top): the next
 *             frame he is off it.
 *   bat-bait  the frame the Glow-Bat locks it (`batState` enters `announce`, the same frame as the
 *             placement): the dive spot is fixed from then on, and the bat dives to it even if the
 *             ghost is gone (glow-bat.test.ts, "dives at the spot even when the Echo is gone before
 *             the dive starts").
 *   bot-bait  the last frame Pip is within `CHASER_RANGE` of the Chaser-Bot while the ghost is the
 *             bot's target (`chaserTarget`): with the ghost gone the bot would go for Pip from there.
 *
 * `elapsed` = lastNeeded - place. `spare` = (place + ECHO_LIFE_F - 1) - lastNeeded = 239 - elapsed:
 * the frames the last-needed moment could slip and the ghost would still be there. The brief's "180
 * frames" is not the shipped constant: no World 3 rule overrides `ECHO_LIFE_F`, so the life is 240.
 */
import { describe, expect, it } from 'vitest'
import { ECHO_LIFE_F, ECHO_W, type Echo } from '../echo/echo.ts'
import { NO_ASSISTS } from '../game/assists.ts'
import { CHASER_RANGE, chaserTarget } from '../game/enemies.ts'
import { createSim, stepSim, type SimInput, type SimState } from '../game/sim.ts'
import { PLAYER_W } from '../physics/constants.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { LEVEL_3_1_ROWS } from './level3-1.level.ts'
import { LEVEL_3_1_PROFILE, level31RouteInputs } from './level3-1.route.ts'
import { LEVEL_3_2_ROWS } from './level3-2.level.ts'
import { LEVEL_3_2_PROFILE, level32RouteInputs } from './level3-2.route.ts'
import { LEVEL_3_3_ROWS } from './level3-3.level.ts'
import { LEVEL_3_3_PROFILE, level33RouteInputs } from './level3-3.route.ts'
import { LEVEL_3_4_ROWS } from './level3-4.level.ts'
import { LEVEL_3_4_PROFILE, level34RouteInputs } from './level3-4.route.ts'
import type { ProfileRules } from '../toolkit/level.ts'

type Use = 'warp' | 'platform' | 'bat-bait' | 'bot-bait'

interface GhostTime {
  readonly kind: Use
  readonly place: number
  readonly lastNeeded: number
  readonly elapsed: number
  readonly spare: number
}

/** One bat in the announce state on a frame where it was not on the previous frame. */
function batLocks(sim: SimState, prev: readonly string[]): boolean {
  let locked = false
  sim.enemies.enemies.forEach((e, i) => {
    if (e.kind !== 'glow-bat') return
    if (e.batState === 'announce' && prev[i] !== 'announce') locked = true
  })
  return locked
}

/** Measure every ghost placement of a scripted clear. `kinds` names each placement's job, in order. */
function ghostTimes(rows: readonly string[], rules: ProfileRules, inputs: readonly SimInput[], kinds: readonly Use[]): GhostTime[] {
  const sim = createSim(parseLevel(rows), NO_ASSISTS, rules)
  const echoes: { e: Echo; frame: number; idx: number }[] = []
  const last: (number | null)[] = kinds.map(() => null)
  let prevWarp = false
  let prevBat: string[] = sim.enemies.enemies.map(() => '')
  let frame = 0
  for (const input of inputs) {
    const before = sim.field.echoes.slice()
    stepSim(sim, input)
    frame += 1
    for (const e of sim.field.echoes) if (!echoes.some((q) => q.e === e)) echoes.push({ e, frame, idx: echoes.length })
    expect(echoes.length, `more ghosts than the ${kinds.length} named`).toBeLessThanOrEqual(kinds.length)
    const newest = echoes.at(-1)
    if (sim.warpFired && !prevWarp && newest !== undefined) {
      expect(kinds[newest.idx], `warp on ghost #${newest.idx}`).toBe('warp')
      last[newest.idx] = frame
    }
    prevWarp = sim.warpFired
    const p = sim.player
    if (p.grounded && p.onPlatform) {
      for (const q of echoes) {
        const e = q.e
        if (!before.includes(e)) continue
        if (Math.abs(p.y + p.h - e.y) < 1.01 && p.x + PLAYER_W > e.x && p.x < e.x + ECHO_W && kinds[q.idx] === 'platform') last[q.idx] = frame
      }
    }
    if (newest !== undefined && kinds[newest.idx] === 'bat-bait' && sim.field.echoes.includes(newest.e) && batLocks(sim, prevBat)) {
      last[newest.idx] = frame
    }
    prevBat = sim.enemies.enemies.map((e) => (e.kind === 'glow-bat' ? e.batState : ''))
    const bot = sim.enemies.enemies.find((e) => e.kind === 'chaser-bot')
    if (bot !== undefined && newest !== undefined && kinds[newest.idx] === 'bot-bait' && sim.field.echoes.length > 0) {
      const box = { x: p.x, y: p.y, w: PLAYER_W, h: p.h }
      const target = chaserTarget(bot, box, sim.field.echoes)
      const dist = Math.hypot(p.x + PLAYER_W / 2 - (bot.x + bot.w / 2), p.y + p.h / 2 - (bot.y + bot.h / 2))
      if (target === newest.e && dist <= CHASER_RANGE) last[newest.idx] = frame
    }
  }
  expect(sim.goalReached, 'the careful clear reaches the goal').toBe(true)
  expect(sim.deaths, 'the careful clear takes no death').toBe(0)
  expect(echoes).toHaveLength(kinds.length)
  return echoes.map((q, i) => {
    const lastNeeded = last[i]
    expect(lastNeeded, `ghost #${i} (${kinds[i]}) was never used`).not.toBeNull()
    const elapsed = lastNeeded! - q.frame
    return { kind: kinds[i]!, place: q.frame, lastNeeded: lastNeeded!, elapsed, spare: ECHO_LIFE_F - 1 - elapsed }
  })
}

/** The table rows a test pins: kind, place, last needed, elapsed, spare. */
const rowsOf = (times: readonly GhostTime[]) => times.map((t) => [t.kind, t.place, t.lastNeeded, t.elapsed, t.spare])

/** Every ghost is alive at its last-needed frame, and the spare is what the table names. */
function expectAlive(times: readonly GhostTime[]): void {
  for (const t of times) {
    expect(t.lastNeeded - t.place, 'used inside its life').toBeLessThanOrEqual(ECHO_LIFE_F - 1)
    expect(ECHO_LIFE_F - t.elapsed, 'life left on the last-needed frame').toBeGreaterThanOrEqual(1)
    expect(t.spare).toBe(ECHO_LIFE_F - 1 - t.elapsed)
  }
}

describe('World 3 Echo time on the careful clear', () => {
  it('3-1 Leave a Light: 6 ghosts, smallest spare 71 f (wells 3 and 4)', () => {
    const times = ghostTimes(LEVEL_3_1_ROWS, LEVEL_3_1_PROFILE.rules, level31RouteInputs(), [
      'platform', // step 0: the step up at the foot of the first block
      'warp', // well 1
      'warp', // well 2
      'platform', // the beetle bed: lands on it f1025, jumps off f1027
      'warp', // well 3
      'warp', // well 4
    ])
    expectAlive(times)
    expect(rowsOf(times)).toEqual([
      ['platform', 84, 110, 26, 213],
      ['warp', 374, 523, 149, 90],
      ['warp', 659, 813, 154, 85],
      ['platform', 1025, 1026, 1, 238],
      ['warp', 1273, 1441, 168, 71],
      ['warp', 1590, 1758, 168, 71],
    ])
    expect(Math.min(...times.map((t) => t.spare))).toBe(71)
  })

  it('3-2 Closing Time: 5 ghosts, smallest spare 86 f (door 5)', () => {
    const times = ghostTimes(LEVEL_3_2_ROWS, LEVEL_3_2_PROFILE.rules, level32RouteInputs(), [
      'warp', // door 2
      'platform', // the first look: the ghost in the shaft as the step to the ledge
      'bat-bait', // the Glow-Bat at the low wall: locked on the placement frame
      'warp', // the moving wall's ledge
      'warp', // door 5
    ])
    expectAlive(times)
    expect(rowsOf(times)).toEqual([
      ['warp', 422, 571, 149, 90],
      ['platform', 678, 692, 14, 225],
      ['bat-bait', 941, 941, 0, 239],
      ['warp', 1522, 1657, 135, 104],
      ['warp', 1914, 2067, 153, 86],
    ])
    expect(Math.min(...times.map((t) => t.spare))).toBe(86)
  })

  it('3-3 Reflections: 4 ghosts, smallest spare 64 f (the Chaser-Bot bait)', () => {
    const times = ghostTimes(LEVEL_3_3_ROWS, LEVEL_3_3_PROFILE.rules, level33RouteInputs(), [
      'warp', // step 1: the pit's glow seed
      'warp', // step 2: the tunnel's two slimes
      'bot-bait', // step 4: the ghost on the ledge; Pip is out of the bot's 96 px range on f1210
      'warp', // step 5: the plate and the gate
    ])
    expectAlive(times)
    expect(rowsOf(times)).toEqual([
      ['warp', 98, 196, 98, 141],
      ['warp', 386, 512, 126, 113],
      ['bot-bait', 1034, 1209, 175, 64],
      ['warp', 2122, 2271, 149, 90],
    ])
    expect(Math.min(...times.map((t) => t.spare))).toBe(64)
  })

  it('3-4 Shattered Cathedral: 3 ghosts, smallest spare 68 f (the last door)', () => {
    const times = ghostTimes(LEVEL_3_4_ROWS, LEVEL_3_4_PROFILE.rules, level34RouteInputs(), [
      'warp', // step 2: the moving wall
      'bat-bait', // step 3: the two bats, both locked on the placement frame
      'warp', // step 4: the cathedral door
    ])
    expectAlive(times)
    expect(rowsOf(times)).toEqual([
      ['warp', 613, 740, 127, 112],
      ['bat-bait', 1006, 1006, 0, 239],
      ['warp', 1435, 1606, 171, 68],
    ])
    expect(Math.min(...times.map((t) => t.spare))).toBe(68)
  })
})
