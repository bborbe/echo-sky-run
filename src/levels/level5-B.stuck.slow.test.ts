/**
 * Nobody gets stuck in the Clockmaker's rooms, whatever he did there: random play with the Echo key in every room,
 * small and big, from the moment a scripted run through the whole level starts it (the rooms before it are won). After it
 * either the room is won, or he can still have it: hands off, and from a place the blows do not reach by walking on to
 * the right, he is sent back to the room's flag, and from there the scripted player wins the room without another death.
 *   STUCK_RUNS=300 npx vitest run --project slow --fsModuleCache=false level5-B.stuck     (default 1500 per room and size)
 */
import { expect, it } from 'vitest'
import { stepSim, type SimState } from '../game/sim.ts'
import { TILE } from '../physics/constants.ts'
import { clockmakerRoomSpec } from '../boss/clockmaker.ts'
import { CM_JOINED_LAYOUT } from '../boss/clockmaker-joined.ts'
import { cloneSim } from '../toolkit/reachability.ts'
import { findLevel } from './catalogue.ts'
import { simRulesFor } from './sim-rules.ts'
import { LEVEL_ROWS } from './test/test-5-B.level.ts'
import { joinedField, joinedRoomPlan, playJoinedRun, startJoinedLevel } from './test/test-5-B-player.ts'
import { IDLE, key } from './test/test-clockmaker-player.ts'

const RUNS = Number(process.env.STUCK_RUNS ?? 1500)
type Room = 1 | 2 | 3 | 4

/** The level as a run through it finds `room`: on the step the room starts, the rooms before it won. */
function atRoom(room: Room, grown: boolean): SimState {
  const sim = startJoinedLevel(grown)
  let found: SimState | null = null
  playJoinedRun(sim, { onInput: () => (found ??= joinedField(sim).active === room ? cloneSim(sim) : null) })
  return found!
}

/** Random keys for 2 to 16 seconds. The Echo key goes down for a tap up to a long hold, counted as the game counts it. */
function playAtRandom(sim: SimState, seed: number): void {
  let s = Math.imul(seed, 2654435761) & 0x7fffffff
  const random = (): number => (s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff) / 0x7fffffff
  const length = 120 + Math.floor(random() * 840)
  let left = 0
  let dir = 0
  let sprint = false
  let jumpAt = -1
  let echoLeft = 0
  let echoHeldF = 0
  let age = 0
  for (let f = 0; f < length && !sim.goalReached; f++, age++, left--) {
    if (left <= 0) {
      const way = random()
      dir = way < 0.55 ? 1 : way < 0.9 ? -1 : 0
      sprint = random() < 0.5
      jumpAt = random() < 0.5 ? Math.floor(random() * 8) : -1
      left = 1 + Math.floor(random() * 40)
      age = 0
    }
    const echoPressed = echoLeft <= 0 && random() < 0.02
    if (echoPressed) echoLeft = 1 + Math.floor(random() * random() * 90)
    echoHeldF = echoLeft > 0 ? echoHeldF + 1 : 0
    echoLeft -= 1
    stepSim(sim, {
      left: dir < 0,
      right: dir > 0,
      sprint,
      jump: jumpAt >= 0 && age >= jumpAt,
      jumpPressed: age === jumpAt,
      echoPressed,
      echoHeldF,
    })
  }
}

it('the live level is the room these runs play', () => {
  // All but the sign tiles, which touch nothing (`level5-B.level.ts`).
  expect(findLevel('5-B')!.rows).toEqual(LEVEL_ROWS.map((row) => row.replaceAll('i', '.')))
  expect(RUNS, 'STUCK_RUNS').toBeGreaterThan(0)
  expect(simRulesFor('5-B').echoRooms).toEqual(simRulesFor('test-5-B').echoRooms)
})

for (const room of [1, 2, 3, 4] as const satisfies readonly Room[]) {
  for (const grown of [false, true]) {
    it(`room ${room}, ${grown ? 'big' : 'small'}: after random play he wins or can start the room again, and wins it then`, { timeout: 900_000 }, () => {
      const won = (sim: SimState): boolean => joinedField(sim).stateOf(room)!.roomWon
      const stuck: string[] = []
      const lost: string[] = []
      const elsewhere: string[] = []
      const start = atRoom(room, grown)
      const flagX = joinedField(start).originOf(room) + clockmakerRoomSpec(room).spawn.col * TILE
      let atOnce = 0
      let safe = 0
      for (let seed = 1; seed <= RUNS; seed++) {
        const sim = cloneSim(start)
        playAtRandom(sim, seed)
        if (won(sim)) {
          atOnce += 1
          continue
        }
        const before = sim.deaths
        const back = (): boolean => sim.deaths > before || won(sim)
        for (let f = 0; f < 960 && !back(); f++) stepSim(sim, key(0))
        if (!back()) safe += 1
        // Out of the safe place: three seconds to the right with a jump now and then, then two cycles hands off.
        for (let go = 0; go < 6 && !back(); go++) {
          for (let f = 0; f < 180 && !back(); f++) stepSim(sim, key(1, f % 60 < 20, f % 60 === 0))
          for (let f = 0; f < 960 && !back(); f++) stepSim(sim, key(0))
        }
        if (won(sim)) continue
        const where = `seed ${seed}: column ${Math.round((sim.player.x - joinedField(sim).originOf(room)) / TILE)}, feet at row ${Math.round((sim.player.y + sim.player.h) / TILE)}`
        if (!back()) {
          stuck.push(where)
          continue
        }
        // Back at the room's flag: the scripted player goes for the win.
        if (Math.abs(sim.player.x - flagX) > 1 || sim.lampGhost !== 'home') elsewhere.push(`${where}, ghost ${sim.lampGhost}`)
        const deaths = sim.deaths
        const plan = joinedRoomPlan(room, CM_JOINED_LAYOUT)
        for (let f = 0; f < 2400 && !won(sim); f++) stepSim(sim, plan(sim, f) ?? IDLE)
        if (!won(sim) || sim.deaths > deaths) lost.push(`${where}, deaths ${deaths} to ${sim.deaths}`)
      }
      console.log(`CLOCKMAKER stuck room ${room} ${grown ? 'big' : 'small'}: ${RUNS} runs, ${atOnce} won by chance, ${safe} in a safe place first, ${stuck.length} stuck, ${lost.length} not won after`)
      expect(stuck.slice(0, 8), 'nobody is stuck').toEqual([])
      expect(elsewhere.slice(0, 8), 'he is back at the flag of the room, its ghost in the lamp').toEqual([])
      expect(lost.slice(0, 8), 'the scripted player wins the room afterwards, without a death').toEqual([])
    })
  }
}
