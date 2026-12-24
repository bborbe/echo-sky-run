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
// Proved both ways: on the old 35ea3bfc geometry (4b's fence top at row 30, 8 tiles above the deck)
// the search finds the Echo-assisted bypass in 4b, small and grown; on the fixed fence (top row 18,
// 20 tiles above the deck) it finds none. The sweep over every room then records the shortcuts that
// remain in 5-3 (3b part 1, 3b part 2 and step 4 — pre-existing, not the 4b bypass); it fails if a new
// room or tier joins the set, so a new Echo-assisted shortcut cannot slip in unnoticed.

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

describe('the ghost-inclusive shortcut sweep', () => {
  it('catches the old 35ea3bfc 4b fence bypass, small and grown, on the old geometry', () => {
    for (const grown of [false, true]) {
      const r = huntShortcut({
        rows: OLD_ROWS,
        rules,
        room: 6,
        grown,
        goal: roomGoal(6),
        avoid: ROOM_AVOID[6]!,
        bounds: ROOM_BOUNDS[6]!,
        steps: 12000,
        seed: 12345,
      })
      expect(r.found, `old 4b grown ${grown}: the Echo-assisted fence bypass is found`).not.toBeNull()
      // The found way replays from the room start through stepSim without a blow.
      const sim = startRoom(OLD_ROWS, rules, 6, grown)
      for (const inp of r.path!) stepSim(sim, inp)
      expect([sim.echoRoom, sim.deaths], `old 4b grown ${grown}: replay clears room 6`).toEqual([7, 0])
    }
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

  it('sweeps every room of 5-3 with the ghost allowed and finds only the recorded pre-existing shortcuts', () => {
    const found: string[] = []
    for (let room = 0; room < 8; room++) {
      for (const grown of [false, true]) {
        const start = enters[room]!(grown)
        let hit = false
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
          if (r.found !== null) {
            hit = true
            break
          }
        }
        if (hit) found.push(`${room}:${grown ? 'grown' : 'small'}`)
      }
    }
    console.log(
      `5-3 ghost-inclusive shortcut sweep (${SEEDS.length} seeds x ${STEPS} steps per room/tier): ${found.join(', ') || 'none'}`,
    )
    // Recorded on the fixed 4b, reported as open findings (none is the 4b fence bypass):
    //   room 3 (3b part 1) — Pip walks off the ceiling's right edge and drifts into the window's fence
    //     sill (row 41), then steps left into the left chamber and claims the at-height flag without the blow;
    //   room 4 (3b part 2) — the Echo's spring climbs from the left chamber's floor through the window
    //     (rows 37..40) into the right chamber, skipping the bob-carried ghost and the warp;
    //   room 5 (step 4)    — Pip rides the Echo up the updraft through the plank to the tunnel floor
    //     instead of leaving it and warping to it.
    expect(found).toEqual(['3:small', '3:grown', '4:small', '4:grown', '5:small', '5:grown'])
  }, 600_000)
})
