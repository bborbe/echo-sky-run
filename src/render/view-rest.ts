// Whether the view settles on its rest line under Pip this frame: the one answer for everything that moves a
// `Camera` along with him. The renderer, the autopilot and the scripted routes all ask here, so the blind-jump
// check and the tests measure the view the game draws. Pure and DOM-free, like the camera itself.
import type { Box } from '../physics/collision.ts'
import { PLAYER_W } from '../physics/constants.ts'
import type { PlayerState } from '../physics/player.ts'

/** How far his feet may be off a top he stands on, in px: rounding, no more. */
const FEET_EPS = 0.01

function underfoot(player: PlayerState, top: Box): boolean {
  return Math.abs(player.y + player.h - top.y) <= FEET_EPS && player.x + PLAYER_W > top.x && player.x < top.x + top.w
}

/**
 * True while Pip stands on something the view may come to rest on: ground, a deck, a tread, an Echo that lies still.
 *
 * An Echo under way is not that. It carries him over a gap on one height, like a long jump, and what he has to see
 * lies under him: the water, the buoys, the bank. So the view treats the ride as it treats the air and holds its
 * height, and only its edge margins move it. It settles once the Echo stops, or he stands on anything else; cargo
 * level with the Echo is what carries him, as in the simulation.
 */
export function viewSettles(
  player: PlayerState,
  echoes: readonly (Box & { readonly vx?: number })[],
  cargo: readonly Box[] = [],
): boolean {
  if (!player.grounded) return false
  if (!player.onPlatform) return true
  for (let i = 0; i < cargo.length; i++) if (underfoot(player, cargo[i])) return true
  for (let i = 0; i < echoes.length; i++) if ((echoes[i].vx ?? 0) !== 0 && underfoot(player, echoes[i])) return false
  return true
}
