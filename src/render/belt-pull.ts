// The sign of a belt's pull: the belt down there takes this Echo along.
//
// A few thin threads of dashes hang from the Echo and bend towards the way the belt runs, and their dashes run down them
// and on that way. It has no edge, no filling and no closed shape, so nothing about it looks like a thing to stand on;
// the wind's arrows are white, lie flat and have points. The simulation says where it pulls (`Echo.pullY`), so the sign
// is there exactly while an Echo is pulled, and only over a free line.

import type { Echo } from '../echo/echo.ts'
import { TILE } from '../physics/constants.ts'
import { CONVEYOR_LEFT, CONVEYOR_RIGHT, tileAt, type TileMap } from '../physics/tilemap.ts'
import type { WorldState } from './world.ts'

const THREADS = 3
/** From one dash to the next, how long one is, and how far they run in a frame: slow, since the threads themselves pass over a spot as well, and none may light up more than three times a second. */
const DASH_GAP = 12
const DASH = 6
const DASH_SPEED = 0.25
/** How far a thread's foot is ahead of its top, at most. */
const LEAN = 12

/** The way the belt under a pulled Echo runs. */
function beltWay(map: TileMap, y: number, from: number, to: number): 1 | -1 {
  for (let col = Math.floor(from / TILE); col * TILE < to; col++) {
    const ch = tileAt(map, col, Math.floor(y / TILE))
    if (ch === CONVEYOR_RIGHT) return 1
    if (ch === CONVEYOR_LEFT) return -1
  }
  return 1
}

/** Draw the threads from an Echo down to the belt that pulls it, in one ink. With reduced motion the dashes stand still. */
export function paintBeltPull(ctx: CanvasRenderingContext2D, echo: Echo, state: WorldState, ink: string): void {
  if (echo.pullY === undefined || echo.pullFrom === undefined || echo.pullTo === undefined) return
  // The Echo is drawn between two steps, the free stretch stands still: so the sign never reaches over a post.
  const prevX = echo.prevX ?? echo.x
  const x = Math.round(prevX + (echo.x - prevX) * state.alpha)
  const [from, to] = [Math.max(echo.pullFrom, x), Math.min(echo.pullTo, x + echo.w)]
  const top = Math.round(echo.y + echo.h)
  const h = echo.pullY - top
  if (to <= from || h <= 0) return
  const way = beltWay(state.map, echo.pullY, echo.pullFrom, echo.pullTo)
  const lean = Math.min(LEAN, Math.round(h * 0.4), Math.floor(echo.w / 2))
  const run = state.juice.reducedMotion ? 0 : state.frames * DASH_SPEED
  ctx.fillStyle = ink
  for (let i = 0; i < THREADS; i++) {
    const side = 2 + (i * (echo.w - 5 - lean)) / (THREADS - 1)
    for (let down = 0; down < h; down++) {
      // Each thread's dashes are a third ahead of the last one's: they do not line up as rungs, and of the three that pass over a spot at most two light it.
      const foot = down === h - 1
      if (!foot && (((down - run + i * (DASH_GAP / THREADS)) % DASH_GAP) + DASH_GAP) % DASH_GAP >= DASH) continue
      // Straight down at first, then more and more the belt's way; on the belt it lies down.
      const on = side + lean * (down / h) ** 1.7
      for (let k = 0; k < (foot ? 3 : 1); k++) {
        const at = way > 0 ? x + Math.round(on) + k : x + echo.w - 1 - Math.round(on) - k
        if (at >= from && at < to) ctx.fillRect(at, top + down, 1, 1)
      }
    }
  }
}
