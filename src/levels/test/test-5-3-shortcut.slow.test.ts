// 5-3's Echo-assisted shortcut sweep — the ghost-inclusive counterpart of the no-Echo random runs in
// `test-5-3.slow.test.ts`. Each room's exit is reached by one intended move: the Echo warp (rooms 0,
// 1, 4, 5, 7) or the pendulum blow (rooms 2, 3, 6). The search allows the Echo key, the warp hold and
// sprinting, and prunes every branch that performs the intended move (`avoid`), so a found state is a
// real way through the room that skipped it.
//
// The search is coarse and bounded: keys are held a few frames at a time, states closer than a few
// pixels merge, and "not found" means nothing at that grain within the budget. "Found" is a real path,
// replayed through `stepSim`.
//
// Events are read as events, not as per-frame flags: a warp is the frame the warp latch fires and is
// not refused (a held key after a refused warp is no warp), and a blow is the frame the 40-frame
// cooldown is set by the bob rather than by a warp. Without that, a refused warp followed by a held
// key let a real standing throw through and pruned a shortcut that only took an airborne nudge.
//
// Every found shortcut is named by its way and its size, so a new way in a room that already has one
// makes the expectation fail. Proved both ways: on the old 35ea3bfc 4b fence the grown crest-Echo
// bypass is found (the small crest way is the replay proof in `test-5-3-crest.test.ts`); on the raised
// fence 4b has none.

import { describe, expect, it } from 'vitest'
import { NO_ASSISTS } from '../../game/assists.ts'
import { createSim, stepSim, type SimState } from '../../game/sim.ts'
import { parseLevel } from '../../physics/tilemap.ts'
import { flagRules } from '../level-rules.ts'
import { LEVEL_META, LEVEL_ROWS } from './test-5-3.level.ts'
import { toRoom1, toRoom2, toRoom3, toRoom4, toRoom5, toRoom6, toRoom7 } from './test-5-3-player.ts'
import { huntShortcut, ROOM_AVOID, ROOM_BOUNDS, roomGoal, startRoom } from './test-5-3-search.ts'

const rules = flagRules(LEVEL_META as never)
const map = parseLevel(LEVEL_ROWS)
const SEEDS = [4242, 1, 12345] as const
const STEPS = 4000

/** The rooms' real entry states: the spawn for room 0, the previous flag claimed for the rest. */
const enters: readonly ((grown: boolean) => SimState)[] = [
  () => createSim(map, NO_ASSISTS, rules),
  toRoom1,
  toRoom2,
  toRoom3,
  toRoom4,
  toRoom5,
  toRoom6,
  toRoom7,
]

/** The old 35ea3bfc 4b fence: everything above row 30 at col 136 was open air. */
const OLD_ROWS = LEVEL_ROWS.map((row, r) => (r < 30 ? row.slice(0, 136) + '.' + row.slice(137) : row))

/**
 * What way a found path takes through its room, named from what Pip actually did on the replayed path:
 *   window-crossing — crossed the 3b window (col 82) from the left chamber into the right one, in the
 *                     window's rows, without the intended warp;
 *   updraft-ride    — stood on an Echo in the step 4 shaft and rode it up through the plank to the
 *                     tunnel floor, without the intended warp;
 *   other           — anything else: a new way, which the expectation below does not list.
 */
function wayName(room: number, grown: boolean, path: readonly Parameters<typeof stepSim>[1][]): string {
  const sim = enters[room]!(grown)
  let prevCol = (sim.player.x + 6) / 16
  let windowCrossing = false
  let rodeUpdraft = false
  for (const inp of path) {
    stepSim(sim, inp)
    const col = (sim.player.x + 6) / 16
    const feet = (sim.player.y + sim.player.h) / 16
    if (prevCol < 82 && col >= 82 && feet > 36.5 && feet < 42) windowCrossing = true
    prevCol = col
    if (sim.player.grounded) {
      for (const e of sim.field.echoes) {
        if (Math.abs(e.y - (sim.player.y + sim.player.h)) >= 0.6) continue
        const cx = e.x + e.w / 2
        // The two wind columns of 5-3: step 4's shaft (cols 117..120) and step 5's updraft (188..192).
        if (cx >= 117 * 16 && cx <= 121 * 16) rodeUpdraft = true
      }
    }
    if (sim.echoRoom > room || sim.deaths > 0) break
  }
  if (room === 4 && windowCrossing) return 'window-crossing'
  if (room === 5 && rodeUpdraft) return 'updraft-ride'
  return 'other'
}

describe('the ghost-inclusive shortcut sweep', () => {
  it('catches the old 35ea3bfc 4b fence bypass for grown Pip on the old geometry', () => {
    // Small Pip's crest-Echo way through 4b is the replay proof in `test-5-3-crest.test.ts`.
    const r = huntShortcut({
      rows: OLD_ROWS,
      rules,
      room: 6,
      grown: true,
      goal: roomGoal(6),
      avoid: ROOM_AVOID[6]!,
      bounds: ROOM_BOUNDS[6]!,
      steps: 12000,
      seed: 12345,
    })
    expect(r.found, 'old 4b grown: the Echo-assisted fence bypass is found').not.toBeNull()
    // The found way replays from the room start through stepSim without a blow.
    const sim = startRoom(OLD_ROWS, rules, 6, true)
    for (const inp of r.path!) stepSim(sim, inp)
    expect([sim.echoRoom, sim.deaths], 'old 4b grown: replay clears room 6').toEqual([7, 0])
  })

  it('finds no shortcut in 4b on the fixed fence, small and grown', () => {
    for (const grown of [false, true]) {
      for (const seed of SEEDS) {
        const r = huntShortcut({
          rows: LEVEL_ROWS,
          rules,
          room: 6,
          grown,
          goal: roomGoal(6),
          avoid: ROOM_AVOID[6]!,
          bounds: ROOM_BOUNDS[6]!,
          steps: STEPS,
          seed,
          start: enters[6]!(grown),
        })
        expect(r.found, `4b grown ${grown} seed ${seed}: no Echo-assisted shortcut`).toBeNull()
      }
    }
  })

  it('sweeps every room of 5-3 with the ghost allowed and names every shortcut by its way and size', () => {
    const found: string[] = []
    for (let room = 0; room < 8; room++) {
      for (const grown of [false, true]) {
        const start = enters[room]!(grown)
        for (const seed of SEEDS) {
          const r = huntShortcut({
            rows: LEVEL_ROWS,
            rules,
            room,
            grown,
            goal: roomGoal(room),
            avoid: ROOM_AVOID[room]!,
            bounds: ROOM_BOUNDS[room]!,
            steps: STEPS,
            seed,
            start,
          })
          if (r.found === null) continue
          // One named entry per room, tier and way, however many seeds reach the same way. Every seed is asked:
          // a later seed may find a way the first one did not.
          const name = `${room}:${grown ? 'grown' : 'small'}:${wayName(room, grown, r.path!)}`
          if (!found.includes(name)) found.push(name)
        }
      }
    }
    console.log(
      `5-3 ghost-inclusive shortcut sweep (${SEEDS.length} seeds x ${STEPS} steps per room/tier): ${found.join(', ') || 'none'}`,
    )
    // Recorded on this map (open findings, none the 4b fence bypass):
    //   room 4 (3b part 2) — Pip stands on an Echo in the left chamber, is thrown by the bob's left
    //     sweep through the window into the right chamber, and runs out past the gate. Accepted as a
    //     second correct way (the page and the test name both ways openly): room4ThrowPlan clears the
    //     room small and grown; the sign keeps the intended way. Room 3 (3b part 1) is closed by the
    //     ceiling top running three tiles past the window (row 36 cols 83..85).
    //   room 5 (step 4)    — Pip rides the Echo up the updraft through the plank to the tunnel floor
    //     instead of leaving it and warping to it: accepted as a second correct way (the page and the
    //     test say so openly). The warp from an Echo in the wind is still needed in room 7 (step 5),
    //     where the sweep finds no way without the warp.
    expect(found).toEqual(['4:small:window-crossing', '4:grown:window-crossing', '5:small:updraft-ride', '5:grown:updraft-ride'])
  }, 600_000)
})
