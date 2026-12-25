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
// (the stair, which needs no Echo at all) and room 4 (3b)'s second correct way, the lure (two ways:
// warp or lure). Each found shortcut is named by its way (lamps taken, warps, hits, whether Pip
// waited, whether the Chaser was held), so a new shortcut in a room that already has one makes the
// test fail.
//
// The search's warp test is the latch edge (`warpFired` rising with the arrival accepted): `warpFired`
// stays up while the Echo key is held and `warpRefused` clears on the next frame, so
// `warpFired && !warpRefused` alone would count a held key after a refused warp as a warp (the 5-3
// search's bug, repaired here).

import { describe, expect, it } from 'vitest'
import { stepSim, type SimInput } from '../../game/sim.ts'
import { flagRules } from '../level-rules.ts'
import { LEVEL_META, LEVEL_ROWS } from './test-5-4.level.ts'
import { huntShortcut, ROOM_AVOID, ROOM_BOUNDS, roomGoal, startRoom } from './test-5-4-search.ts'

const rules = flagRules(LEVEL_META as never)
const SEEDS = [4242, 1, 12345] as const
const STEPS = 4000

/** Name a found way by what it did: lamps taken, ghosts placed, real warps, hits, waiting, Chaser held. */
function describePath(room: number, grown: boolean, path: readonly SimInput[]): string {
  const sim = startRoom(LEVEL_ROWS, rules, room, grown)
  let lampsTaken = 0
  let ghosts = 0
  let warps = 0
  let hits = 0
  let wait = 0
  let longestWait = 0
  let parked = 0
  const everTaken = sim.lampGhosts.map(() => false)
  let prevEchoes = 0
  let prevInv = sim.invuln
  let prevWarp = sim.warpFired
  for (const inp of path) {
    stepSim(sim, inp)
    sim.lampGhosts.forEach((g, i) => {
      const on = g === 'carried' || g === 'out'
      if (on && !everTaken[i]) lampsTaken += 1
      everTaken[i] = on
    })
    if (sim.field.echoes.length > prevEchoes) ghosts += 1
    prevEchoes = sim.field.echoes.length
    if (sim.warpFired && !prevWarp && !sim.warpRefused) warps += 1
    prevWarp = sim.warpFired
    if (sim.invuln > prevInv) hits += 1
    prevInv = sim.invuln
    if (sim.player.grounded && Math.abs(sim.player.vx) < 0.05) {
      wait += 1
      longestWait = Math.max(longestWait, wait)
    } else wait = 0
    if (sim.enemies.enemies.some((e) => e.kind === 'royal-chaser' && e.chaserPrey === 'ghost')) parked += 1
  }
  const size = grown ? 'grown' : 'small'
  return `${room}:${size}:lamps=${lampsTaken} warps=${warps} hits=${hits} ${longestWait >= 60 ? 'waited' : 'no wait'} ${parked >= 30 ? 'Chaser held' : 'Chaser after Pip'}`
}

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

  it('sweeps every room of 5-4 with the ghost allowed and finds only the stair and 3b’s lure way', () => {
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
            found.push(describePath(room, grown, r.path!))
            hit = true
            break
          }
        }
        void hit
      }
    }
    console.log(`5-4 ghost-inclusive shortcut sweep (${SEEDS.length} seeds x ${STEPS} steps per room/tier): ${found.join(' | ') || 'none'}`)
    // Recorded on the fixed 5-4, each named by its way:
    //   room 3 (the stair) — the room needs no Echo at all (its own rule: no lamp, no Echo limit); the
    //     stair is climbed by walking and jumping, so it is expected in this list.
    //   room 4 (3b) — a SECOND CORRECT WAY, not a bug: World 5 is the mastery world and combining old
    //     tricks is fine. Take both lamps and leave both ghosts on the deck: the Chaser goes after the
    //     newest ghost and parks under it, and the player runs out (the small way waits at the step's
    //     foot for the ghosts to fade, the grown way takes one hit from the spiked beetle and uses the
    //     invulnerability). The page says "two ways: warp or lure"; the warp way stays the faster one
    //     for a grown Pip (the slow test measures both from the room's entry).
    // Closed, so no longer found:
    //   room 2 (step 3) — the ghost left on the plate at (84,27) no longer opens the gate: the plate
    //     answers the Mirror-Slime alone and refuses the ghost with the usual bubble and sound.
    // A new shortcut in any room, or a second way in a listed room, changes this list and fails the test.
    expect(found).toEqual([
      '3:small:lamps=0 warps=0 hits=0 no wait Chaser after Pip',
      '3:grown:lamps=0 warps=0 hits=0 no wait Chaser after Pip',
      '4:small:lamps=2 warps=0 hits=0 no wait Chaser held',
      '4:grown:lamps=2 warps=0 hits=1 no wait Chaser held',
    ])
  }, 900_000)
})
