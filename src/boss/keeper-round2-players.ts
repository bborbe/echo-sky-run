import { stepSim, type SimInput, type SimState } from '../game/sim.ts'
import { KEEPER_LESSON_STAY_F, KEEPER_ROOM_MIDDLE } from './keeper.ts'
import type { KeeperField } from './keeper-field.ts'

// Players for the tests of round 2 who do not solve it: what each does with his ghosts, and what the ring
// makes of him.

const STILL: SimInput = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false, echoHeldF: 0 }

export type CagePlayer = (sim: SimState) => SimInput

const keeper = (sim: SimState): KeeperField['state'] => (sim.boss as KeeperField).state

function toAndFro(sim: SimState): SimInput {
  return { ...STILL, right: sim.frames % 90 < 45, left: sim.frames % 90 >= 45 }
}

/** Jumps whenever the ring follows with no ghost out, leaves one on the `at`th step of the jump, and then does `after`. */
function leaves(at: number, after: (sim: SimState, ghostX: number) => SimInput): CagePlayer {
  let step = -1
  let ghostX = 0
  return (sim) => {
    if (step < 0 && sim.player.grounded && sim.field.echoes.length === 0 && sim.field.airCharges > 0 && keeper(sim).phase === 'ring-follow') {
      step = 0
      ghostX = sim.player.x + 6
      return { ...STILL, jump: true, jumpPressed: true }
    }
    if (step >= 0) {
      step += 1
      if (step <= at) return { ...STILL, jump: true, echoPressed: step === at, echoHeldF: step === at ? 1 : 0 }
      if (sim.player.grounded) step = -1
    }
    return after(sim, ghostX)
  }
}

/** Walks `px` away from the ghost towards the room's middle, and stands there. */
function away(px: number): (sim: SimState, ghostX: number) => SimInput {
  return (sim, ghostX) => {
    const d = ghostX + (ghostX < KEEPER_ROOM_MIDDLE ? px : -px) - (sim.player.x + 6)
    return { ...STILL, left: d < -3, right: d > 3 }
  }
}

/** Holds C as soon as the ring has locked on his ghost, before the walls are up. */
function warpsAtLock(): CagePlayer {
  let held = 0
  return leaves(22, (sim, ghostX) => {
    if (sim.field.echoes.length > 0 && (held > 0 || keeper(sim).phase === 'ring-stay')) {
      held += 1
      return { ...STILL, echoPressed: held === 1, echoHeldF: held }
    }
    held = 0
    return away(80)(sim, ghostX)
  })
}

/** Each entry makes a fresh player. */
export const CAGE_PLAYERS: Record<string, () => CagePlayer> = {
  'jumps, C at the top, stands': () => leaves(22, () => STILL),
  'jumps, C early, stands': () => leaves(10, () => STILL),
  'jumps, C, walks 32 px, stands': () => leaves(22, away(32)),
  'jumps, C, walks 48 px, stands': () => leaves(22, away(48)),
  'jumps, C, walks 80 px, stands': () => leaves(22, away(80)),
  'jumps, C, runs to and fro': () => leaves(22, toAndFro),
  'jumps, C, warps back whenever the ring locks': warpsAtLock,
  'never C, stands': () => () => STILL,
  'never C, runs to and fro': () => toAndFro,
  'never C, jumps': () => (sim) => ({ ...STILL, jump: true, jumpPressed: sim.player.grounded }),
}

/** Random keys that press jump as a hand does: a press is the frame the key goes down. */
export function randomCagePlayer(random: () => number): CagePlayer {
  let keys = STILL
  let hold = 0
  let held = 0
  return (sim) => {
    keys = { ...keys, jumpPressed: false }
    if (sim.frames % 5 === 0) {
      const d = random()
      const jump = random() < 0.55
      keys = { ...STILL, left: d < 0.35, right: d > 0.45, jump, jumpPressed: jump && !keys.jump, sprint: random() < 0.7 }
    }
    if (hold > 0) {
      hold -= 1
      held += 1
    } else {
      held = random() < 0.04 ? 1 : 0
      if (held === 1 && random() < 0.4) hold = 14
    }
    return { ...keys, echoPressed: held === 1, echoHeldF: held }
  }
}

export interface Round2Watch {
  /** The longest the ring followed without locking. */
  readonly longestFollow: number
  /** The longest without a cage closing while the ring was out, following or locked. */
  readonly longestNoCage: number
  readonly cages: number
  readonly hurts: number
  /** Hurts by the blow in a fast cage. */
  readonly fastHurts: number
}

/** Play `frames` of round 2 and note what the ring did. Stops when the round is won. */
export function watchRound2(sim: SimState, player: CagePlayer, frames: number): Round2Watch {
  const s = keeper(sim)
  let longestFollow = 0
  let noCage = 0
  let longestNoCage = 0
  let hurts = 0
  let fastHurts = 0
  const cagesBefore = s.cagesStarted
  for (let f = 0; f < frames && s.round === 2; f += 1) {
    const { deaths, power } = sim
    const stay = s.stayFrames
    stepSim(sim, player(sim))
    longestFollow = Math.max(longestFollow, s.followFrame)
    noCage = s.phase === 'ring-follow' || s.phase === 'ring-stay' ? noCage + 1 : 0
    longestNoCage = Math.max(longestNoCage, noCage)
    if (sim.deaths > deaths || (power === 'super' && sim.power === 'small')) {
      hurts += 1
      if (stay === KEEPER_LESSON_STAY_F) fastHurts += 1
      noCage = 0
    }
  }
  return { longestFollow, longestNoCage, cages: s.cagesStarted - cagesBefore, hurts, fastHurts }
}
