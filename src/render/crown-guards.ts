// The Crown's guards on the play layer. The pictures are `art/crown-guards.ts`; their rules live on another branch, so
// each is drawn from the few things those rules will say.

import {
  BEETLE_H, BEETLE_LEGS, BEETLE_SHAKE_F, BEETLE_W, CHASER_H, CHASER_TURN_F, CHASER_W, GUARD_INKS, ROLLER_STEPS, beetleFolded, beetleShaking, beetleSpiked, chaserMask, type ChaserPose,
} from './art/crown-guards.ts'
import type { Mask } from './art/mask.ts'
import { INK } from './art/palette.ts'
import { canvasOf } from './crown-machines.ts'

type Ctx = CanvasRenderingContext2D

/** What the Chaser does. `turn` counts the frames since his target changed; `way` is his step this frame, in px. */
export interface ChaserLook {
  readonly does: 'stand' | 'roll' | 'turn' | 'reach' | 'lookUp'
  readonly prey: 'pip' | 'ghost'
  readonly right: boolean
  readonly turn: number
  readonly way: number
}

/** The look the sim's `Enemy` fields give the Crown's Chaser: his state, his prey, the side he faces and his step. */
export function chaserLookOf(e: {
  readonly chaserLook?: 'stand' | 'roll' | 'turn' | 'reach' | 'lookUp'
  readonly chaserPrey?: 'pip' | 'ghost'
  readonly chaserDir?: number
  readonly chaserTimer?: number
  readonly chaserWay?: number
}): ChaserLook {
  return {
    does: e.chaserLook ?? 'stand',
    prey: e.chaserPrey ?? 'pip',
    right: (e.chaserDir ?? -1) > 0,
    turn: e.chaserTimer ?? 0,
    way: e.chaserWay ?? 0,
  }
}

/** After a ghost his eyes are the ghost's own light: it is the ghost that has them. */
const GHOST_INKS: Readonly<Record<string, string>> = { ...GUARD_INKS, Y: INK.echo }
const DUST = ['#FFEFD0', '#B88C92'] as const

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
   * moves its legs. The masks face left; `right` turns them. `stretch` is how far its shell rises on its legs, in px,
   * when it strains up at a switch it is too low for: the shell rises whole, only the legs grow.
   */
  drawBeetle(ctx: Ctx, x: number, floor: number, state: BeetleState, timer: number, right: boolean, clock: number, stretch = 0): void {
    const step = Math.floor(clock / 10) % 2 === 0 ? 0 : 1
    const stage = Math.min(2, Math.floor((timer * 3) / BEETLE_SHAKE_F)) as 0 | 1 | 2
    const side = Math.floor(timer / 2) % 2 === 0 ? 0 : 1
    const img = state === 'spiked'
      ? this.picture(`spiked-${step}`, right, () => beetleSpiked(step))
      : state === 'shake'
        ? this.picture(`shake-${stage}-${side}`, right, () => beetleShaking(stage, side))
        : this.picture(`folded-${step}`, right, () => beetleFolded(step))
    const [left, top] = [Math.round(x - BEETLE_W / 2), Math.round(floor) - BEETLE_H]
    if (stretch <= 0) {
      ctx.drawImage(img, left, top)
      return
    }
    const shell = BEETLE_H - BEETLE_LEGS
    ctx.drawImage(img, 0, 0, BEETLE_W, shell, left, top - stretch, BEETLE_W, shell)
    ctx.drawImage(img, 0, shell, BEETLE_W, BEETLE_LEGS, left, top + shell - stretch, BEETLE_W, BEETLE_LEGS + stretch)
  }

  /**
   * A Royal Chaser, his box's middle at `x`, his rollers on `floor`. The rollers turn with the way he has come, so they
   * stand when he stands.
   */
  drawChaser(ctx: Ctx, x: number, floor: number, look: ChaserLook, clock: number): void {
    const { does, prey } = look
    const speed = Math.abs(look.way)
    const wheel = ((Math.floor(x / 1.6) % ROLLER_STEPS) + ROLLER_STEPS) % ROLLER_STEPS
    // A turn goes through the front: a third of it from one side, a third seen from before, a third to the other.
    const third = does === 'turn' ? Math.min(2, Math.floor((look.turn * 3) / CHASER_TURN_F)) : -1
    const right = third === 0 ? !look.right : look.right
    const pose: ChaserPose = {
      view: third === 1 ? 'front' : 'right',
      arm: does === 'reach' ? 'reach' : does === 'lookUp' ? 'up' : 'down',
      wheel: look.right ? wheel : ROLLER_STEPS - 1 - wheel,
      lean: does === 'turn' || does === 'lookUp' ? 0 : does === 'reach' || speed > 1.5 ? 2 : speed > 0 ? 1 : 0,
      prey,
    }
    const key = `chaser-${pose.view}-${pose.arm}-${pose.wheel}-${pose.lean}-${prey}`
    // Dust where the rollers grip: it stays behind him, low on the floor, for he never leaves it.
    if (speed > 1.5 || third === 1) {
      const back = look.right ? -1 : 1
      for (let i = 0; i < 4; i++) {
        const age = (clock + i * 5) % 20
        const r = 2 + Math.floor(age / 7)
        ctx.fillStyle = DUST[i % 2]
        ctx.globalAlpha = 0.9 - age * 0.04
        ctx.fillRect(Math.round(x + back * (9 + age * 0.8)) - r, floor - 1 - r - Math.floor(age / 6), r * 2, r + 1)
      }
      ctx.globalAlpha = 1
    }
    ctx.drawImage(this.picture(key, !right, () => chaserMask(pose), prey === 'ghost' ? GHOST_INKS : GUARD_INKS), Math.round(x - CHASER_W / 2), Math.round(floor) - CHASER_H)
  }
}
