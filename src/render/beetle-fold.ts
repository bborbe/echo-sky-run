import type { RoyalBeetleState } from '../game/enemies.ts'

/** Frames a folded Royal Beetle is drawn shaking (the visible fold, drawing only). */
export const BEETLE_FOLD_SHOW_F = 12

/**
 * The Royal Beetle's visible fold (5-4 3b's tunnel). The sim folds a spiked beetle at once when its
 * lamp lights again (spiked -> walk, the frame the golden replays keep); the painter shows the fold by
 * drawing the shake picture for `BEETLE_FOLD_SHOW_F` frames, so a player waiting at the tunnel sees why
 * the way opens. Drawing only, and only where the level opts in (`cue`): every other level's beetles
 * draw exactly as before. Per-enemy history lives in WeakMaps keyed by the enemy object, so a painter
 * kept for a level (`painterForLevel`) never holds a beetle from a discarded run.
 */
export class BeetleFold {
  private readonly was = new WeakMap<object, RoyalBeetleState>()
  private readonly until = new WeakMap<object, number>()

  /**
   * The beetle picture's state: `state` itself unless `cue` is on and the beetle just folded
   * (spiked -> walk), when it is drawn shaking until `frames` reaches the fold's end.
   */
  look(enemy: object, state: RoyalBeetleState, frames: number, cue: boolean): RoyalBeetleState {
    if (!cue) return state
    const was = this.was.get(enemy)
    let until = this.until.get(enemy) ?? -1
    if (state === 'spiked') until = -1
    else if (was === 'spiked' && state === 'walk') until = frames + BEETLE_FOLD_SHOW_F
    this.was.set(enemy, state)
    if (until >= 0) {
      if (frames < until) {
        this.until.set(enemy, until)
        return 'shake'
      }
      this.until.delete(enemy)
    }
    return state
  }
}
