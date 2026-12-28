// The Royal Chaser's one-shot eye flash, aged by game steps rather than draws: it starts on the step his
// prey turns from Pip to a ghost, lasts CHASER_EYES_FLASH_F steps, is frozen while the game is paused
// (no step runs) and ends the moment his eyes leave the ghost or the attempt resets (death, room restart,
// room change). Drawing only: the simulation's prey rule is untouched.
import type { Enemy } from '../game/enemies.ts'

/** How many game steps the flash lasts, the turn's own step included. */
export const CHASER_EYES_FLASH_F = 14

/** One Chaser's flash state: whether he followed a ghost last step, and the steps of flash left. */
export interface ChaserFlash {
  readonly ghost: boolean
  readonly f: number
}

export type ChaserFlashMap = Map<Enemy, ChaserFlash>

/**
 * One fixed step of the flash state for every Royal Chaser in the level:
 * - a Chaser first seen this run does not flash (the transition is what flashes);
 * - the step his prey turns to a ghost starts the flash at CHASER_EYES_FLASH_F;
 * - while he keeps to the ghost it counts down one a step;
 * - the step his prey leaves the ghost it ends at once;
 * - `reset` (a death, a room restart, a room change, the level's end) forgets every flash.
 */
export function stepChaserFlash(map: ChaserFlashMap, enemies: readonly Enemy[], reset: boolean): void {
  if (reset) {
    map.clear()
    return
  }
  for (let i = 0; i < enemies.length; i++) {
    const e = enemies[i]!
    if (e.kind !== 'royal-chaser') continue
    const ghost = e.chaserPrey === 'ghost'
    const prev = map.get(e)
    if (prev === undefined) {
      map.set(e, { ghost, f: 0 })
      continue
    }
    let f = prev.f
    if (ghost && !prev.ghost) f = CHASER_EYES_FLASH_F
    else if (!ghost) f = 0
    else if (f > 0) f -= 1
    map.set(e, { ghost, f })
  }
}

/** The flash frames left to draw for one Chaser (0 when it does not flash). */
export function chaserFlashAt(map: ChaserFlashMap, enemy: Enemy): number {
  const state = map.get(enemy)
  return state === undefined ? 0 : state.f
}
