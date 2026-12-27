/**
 * How far a sound's cue carries, in px: about a screen's reach around Pip. A machine or a ship further
 * than this is silent — sideways the edge of the picture (240 px), and up and down half its height
 * (VIEW_H / 2 = 112 px) above or below Pip's middle. Shared by World 4's machines and 2-4's ships, so
 * both measure the same reach.
 */
import { VIEW_H } from '../render/camera.ts'

/** Sideways reach from Pip's middle to the sounding box's nearest edge, in px. */
export const EARSHOT_X_PX = 240
/** Up-and-down reach from Pip's middle to the sounding box's nearest edge, in px: half the picture's height. */
export const EARSHOT_Y_PX = VIEW_H / 2

/** A box in level px: a machine's zone or a ship's own box. */
export interface EarshotBox {
  readonly x: number
  readonly y: number
  readonly w: number
  readonly h: number
}

/** True when `box` lies within earshot of Pip's middle at (px, py): about a screen's reach on both axes. */
export function withinEarshot(px: number, py: number, box: EarshotBox): boolean {
  return (
    px >= box.x - EARSHOT_X_PX &&
    px <= box.x + box.w + EARSHOT_X_PX &&
    py >= box.y - EARSHOT_Y_PX &&
    py <= box.y + box.h + EARSHOT_Y_PX
  )
}
