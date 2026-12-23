// The Crown's guards on the play layer. The pictures are `art/crown-guards.ts`; their rules live on another branch, so
// each is drawn from the few things those rules will say.

import { BEETLE_H, BEETLE_SHAKE_F, BEETLE_W, GUARD_INKS, beetleFolded, beetleShaking, beetleSpiked } from './art/crown-guards.ts'
import type { Mask } from './art/mask.ts'
import { canvasOf } from './crown-machines.ts'

type Ctx = CanvasRenderingContext2D

/** The beetle's state as `Enemy.royalState` and `Enemy.royalTimer` keep it. */
export type BeetleState = 'walk' | 'shake' | 'spiked'

export class CrownGuards {
  private readonly baked = new Map<string, HTMLCanvasElement>()

  private picture(key: string, right: boolean, make: () => Mask, inks = GUARD_INKS): HTMLCanvasElement {
    const id = `${key}-${right}`
    let img = this.baked.get(id)
    if (img === undefined) {
      img = canvasOf(make(), inks, right)
      this.baked.set(id, img)
    }
    return img
  }

  /**
   * A Royal Beetle, its box's middle at `x`, its feet on `floor`. `timer` counts the frames it has been shaking, `clock`
   * moves its legs. The masks face left; `right` turns them.
   */
  drawBeetle(ctx: Ctx, x: number, floor: number, state: BeetleState, timer: number, right: boolean, clock: number): void {
    const step = Math.floor(clock / 10) % 2 === 0 ? 0 : 1
    const stage = Math.min(2, Math.floor((timer * 3) / BEETLE_SHAKE_F)) as 0 | 1 | 2
    const side = Math.floor(timer / 2) % 2 === 0 ? 0 : 1
    const img = state === 'spiked'
      ? this.picture(`spiked-${step}`, right, () => beetleSpiked(step))
      : state === 'shake'
        ? this.picture(`shake-${stage}-${side}`, right, () => beetleShaking(stage, side))
        : this.picture(`folded-${step}`, right, () => beetleFolded(step))
    ctx.drawImage(img, Math.round(x - BEETLE_W / 2), Math.round(floor) - BEETLE_H)
  }
}
