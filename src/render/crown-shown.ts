// The pictures of `CrownKit.shown`: World 5's own things as they will look, playing by themselves in the look's test
// room until their rules are there. Nothing here is asked for by a level.

import type { CrownPicture } from '../levels/art-kit.ts'
import { TILE } from '../physics/constants.ts'
import { COME_F, TAKE_F, type CrownMachines, type LampLook } from './crown-machines.ts'

/** Frames from one showing to the next. */
export const SHOW_F = 120

/** What a shown lamp does at a frame: he goes to Pip or comes home once in every showing, and it is dark or lit between. */
export function lampAt(look: 'lit' | 'dark' | 'taken' | 'coming', clock: number, x: number, floor: number): LampLook {
  const age = clock % SHOW_F
  if (look === 'taken') return age < TAKE_F ? { kind: 'taken', t: age / TAKE_F, x: x - 34, y: floor - 8 } : age < 80 ? { kind: 'dark' } : { kind: 'lit' }
  if (look === 'coming') return age < COME_F ? { kind: 'coming', t: age / COME_F, x: x + 52, y: floor - 62 } : age < 80 ? { kind: 'lit' } : { kind: 'dark' }
  return { kind: look }
}

export function drawShown(ctx: CanvasRenderingContext2D, machines: CrownMachines, shown: readonly CrownPicture[], viewW: number, camX: number, clock: number): void {
  for (const p of shown) {
    const x = Math.round(p.col * TILE)
    if (x < camX - 90 || x > camX + viewW + 90) continue
    const floor = p.floorRow * TILE
    machines.drawLamp(ctx, x, floor, lampAt(p.look, clock, x, floor), clock)
  }
}
