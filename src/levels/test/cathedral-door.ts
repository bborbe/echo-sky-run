// Step 4's door without the ghost and without the warp. Nobody is likely to find the way, but there is one: Pip comes down
// on the edge of the hall's floor with his feet exactly on its height. That counts as ground, but it does not take his
// fall speed away. He slips on into the hole with his coyote frames, touches the switch, and has one frame left in which
// a jump takes him out again. It is written down here and replayed in the real simulation, so that nobody takes the step
// for proven, together with tries at random that say how far off ordinary play is.
import { NO_ASSISTS } from '../../game/assists.ts'
import { createSim, stepSim } from '../../game/sim.ts'
import { SMALL_H, TILE } from '../../physics/constants.ts'
import { NO_INPUT } from '../../physics/player.ts'
import { parseLevel } from '../../physics/tilemap.ts'
import { simRulesFor } from '../sim-rules.ts'
import { seeded } from './reflections-guard.ts'
import { CATHEDRAL as C, LEVEL_ROWS } from './test-cathedral.level.ts'

/** The jump key down for `tap` frames and left held for `left`; from frame `again` on, jump and right. */
export interface DoorKeys {
  readonly tap: number
  readonly left: number
  readonly again: number
  readonly sprint?: boolean
}
/** Where he stands in the hall with an empty meter, as his left edge in px, and the keys. */
export const DOOR_FROM = 1142
export const DOOR_WAY: DoorKeys = { tap: 1, left: 22, again: 32 }

export interface DoorTry {
  readonly through: boolean
  /** The frame of the first touch of the switch, or -1. */
  readonly touched: number
  /** What the door's clock has left when he is through. */
  readonly left: number
}

/** Tries in the hall, with its bat, from any place in it. Neither Echo nor warp: the key is never pressed. */
export function doorTries(height = SMALL_H, rows: readonly string[] = LEVEL_ROWS): (x: number, keys: DoorKeys) => DoorTry {
  const sim = createSim(parseLevel(rows), NO_ASSISTS, simRulesFor('test-cathedral'))
  sim.enemies.enemies = sim.enemies.enemies.filter((e) => e.baseX === C.bat * TILE)
  Object.assign(sim.player, { x: DOOR_FROM, y: C.hallFloor * TILE - height, h: height, grounded: true })
  const power = height > SMALL_H ? 'super' : 'small'
  const player = { ...sim.player }
  const bat = { ...sim.enemies.enemies[0] }
  const door = sim.timedDoors[0]
  const { frames } = sim
  const still = { ...NO_INPUT, echoPressed: false }
  return (x, { tap, left, again, sprint = false }) => {
    sim.frames = frames
    sim.deaths = 0
    sim.power = power
    sim.invuln = 0
    Object.assign(sim.player, player, { x })
    Object.assign(sim.enemies.enemies[0], bat)
    door.openUntil = -1
    let was = false
    let touched = -1
    for (let f = 0; f < again + 80; f++) {
      const jump = f < tap || f >= again
      stepSim(sim, { ...still, left: f < left && f < again, right: f >= again, sprint, jump, jumpPressed: jump && !was })
      was = jump
      if (touched < 0 && door.openUntil > 0) touched = f
      if (sim.deaths > 0 || sim.power !== power) break
      if (sim.player.x >= (C.door + 1) * TILE) return { through: true, touched, left: door.openUntil - sim.frames }
      // Too deep in the hole for any jump, or back on his way without having touched the switch.
      if (sim.player.y > C.hallFloor * TILE + 48 || (f > again && touched < 0)) break
    }
    return { through: false, touched, left: 0 }
  }
}

/** A random hop or run to the left, from anywhere right of the hole. */
function approach(random: () => number): { x: number; tap: number; left: number; sprint: boolean } {
  const upTo = (n: number): number => Math.floor(random() * n)
  return { x: (C.hole + 1) * TILE + upTo((C.hallLast - C.hole) * TILE - 12), tap: upTo(35), left: 1 + upTo(60), sprint: random() < 0.5 }
}

/** How many of `count` tries get through whose second jump comes at any frame up to the 90th. */
export function randomDoorTries(height: number, seed: number, count: number): number {
  const random = seeded(seed)
  const attempt = doorTries(height)
  let past = 0
  for (let i = 0; i < count; i++) {
    const { x, ...keys } = approach(random)
    if (attempt(x, { ...keys, again: keys.tap + 1 + Math.floor(random() * 90) }).through) past += 1
  }
  return past
}

/** How many of `count` approaches that reach the switch can be saved by a second jump on some one frame after the touch. */
export function savedApproaches(height: number, seed: number, count: number): { readonly touched: number; readonly saved: number } {
  const random = seeded(seed)
  const attempt = doorTries(height)
  let touched = 0
  let saved = 0
  for (let i = 0; i < count; i++) {
    const { x, ...keys } = approach(random)
    const at = attempt(x, { ...keys, again: 300 }).touched
    if (at < 0) continue
    touched += 1
    for (let again = Math.max(keys.tap + 1, at); again <= at + 7; again++) {
      if (!attempt(x, { ...keys, again }).through) continue
      saved += 1
      break
    }
  }
  return { touched, saved }
}
