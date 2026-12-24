// 5-4's Echo-assisted shortcut sweep — the ghost-inclusive counterpart of the random-key runs in
// `test-5-4.slow.test.ts`. Each room is reached by its own move (the ghost as a step in rooms 0 and 6,
// the moving ghost drawing the Chaser in room 1, the warp in rooms 2 and 4, the drifting ghost on
// step 4's switch in room 5; room 3, the stair, needs no Echo). The search allows the Echo key, the
// warp hold and sprinting, and prunes every branch that performs the room's move (`avoid`), so a
// found state is a real way through the room that skipped it.
//
// The search is coarse and bounded: keys are held a few frames at a time, states closer than a few
// pixels merge, and "not found" means nothing at that grain within the budget. "Found" is a real path,
// replayed through `stepSim`.
//
// Proved both ways: on the old room 2 (before the slime-only plate at (84,27)) the search finds the
// ghost-on-plate bypass, a ghost left low on the plate opening the gate without a warp; on the
// slime-only plate it finds none. The sweep over every room then records what remains in 5-4: room 3
// (the stair, which needs no Echo at all) and room 4 (3b) — an open finding, see the comment there.

import { describe, expect, it } from 'vitest'
import { stepSim } from '../../game/sim.ts'
import { flagRules } from '../level-rules.ts'
import { LEVEL_META, LEVEL_ROWS } from './test-5-4.level.ts'
import { huntShortcut, ROOM_AVOID, ROOM_BOUNDS, roomGoal, startRoom } from './test-5-4-search.ts'

const rules = flagRules(LEVEL_META as never)
const SEEDS = [4242, 1, 12345] as const
const STEPS = 4000

describe('the ghost-inclusive shortcut sweep', () => {
  it('catches the room 2 ghost-on-plate bypass on the old rules, and finds none on the slime-only plate', () => {
    // The old rules: no slime-only plate, so Pip or an Echo on the plate at (84,27) opens the gate.
    const oldRules = flagRules({ ...LEVEL_META, plates: undefined } as never)
    const old = huntShortcut({
      rows: LEVEL_ROWS,
      rules: oldRules,
      room: 2,
      grown: false,
      goal: roomGoal(2),
      avoid: ROOM_AVOID[2]!,
      bounds: ROOM_BOUNDS[2]!,
      steps: 12000,
      seed: 4242,
    })
    expect(old.found, 'old room 2: the ghost left on the plate opens the gate without a warp').not.toBeNull()
    // The found way replays from the room start through stepSim without a warp.
    const replay = startRoom(LEVEL_ROWS, oldRules, 2, false)
    let warped = false
    for (const inp of old.path!) {
      stepSim(replay, inp)
      if (replay.warpFired && !replay.warpRefused) warped = true
    }
    expect([replay.echoRoom, replay.deaths, warped], 'old room 2: replay claims the flag, no warp').toEqual([3, 0, false])

    // The fixed plate answers only the Mirror-Slime: none, small and grown, on every seed.
    for (const grown of [false, true]) {
      for (const seed of SEEDS) {
        const r = huntShortcut({
          rows: LEVEL_ROWS,
          rules,
          room: 2,
          grown,
          goal: roomGoal(2),
          avoid: ROOM_AVOID[2]!,
          bounds: ROOM_BOUNDS[2]!,
          steps: STEPS,
          seed,
          start: startRoom(LEVEL_ROWS, rules, 2, grown),
        })
        expect(r.found, `fixed room 2 grown ${grown} seed ${seed}: no shortcut`).toBeNull()
      }
    }
  })

  it('sweeps every room of 5-4 with the ghost allowed and finds only the stair and the recorded 3b shortcut', () => {
    const found: string[] = []
    for (let room = 0; room < 7; room++) {
      for (const grown of [false, true]) {
        const start = startRoom(LEVEL_ROWS, rules, room, grown)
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
            // Every found way must be real: replay it from the room start and claim the flag, no death.
            const replay = startRoom(LEVEL_ROWS, rules, room, grown)
            for (const inp of r.path!) stepSim(replay, inp)
            expect([replay.echoRoom > room || replay.goalReached, replay.deaths], `${room}:${grown ? 'grown' : 'small'} replay`).toEqual([true, 0])
            hit = true
            break
          }
        }
        if (hit) found.push(`${room}:${grown ? 'grown' : 'small'}`)
      }
    }
    console.log(`5-4 ghost-inclusive shortcut sweep (${SEEDS.length} seeds x ${STEPS} steps per room/tier): ${found.join(', ') || 'none'}`)
    // Recorded on the fixed plate and the fixed 5-4:
    //   room 3 (the stair) — the room needs no Echo at all (its own rule: no lamp, no Echo limit); the
    //     stair is climbed by walking and jumping, so it is expected in this list;
    //   room 4 (3b) — OPEN FINDING: take BOTH lamps (the page's "wrong idea"), leave a ghost on the
    //     deck; with both lamps out the Chaser goes after the ghost and parks on his lane under it
    //     (far behind), the player runs right along the deck, drops off the end and walks out, waiting
    //     for the ghost to fade (240 f) so the spiked beetle folds again; the small way takes one hit
    //     from the spiked beetle and uses the invulnerability. No warp is used. The page (§ 10 point 2)
    //     expected the wrong idea to fail, so the sweep reports it instead of hiding it.
    expect(found).toEqual(['3:small', '3:grown', '4:small', '4:grown'])
  }, 900_000)
})
