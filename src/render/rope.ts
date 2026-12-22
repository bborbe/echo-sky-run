// The rope from Pip to the ghost a warp would take him back to. It is light, not hemp: two glowing strands
// twisted together with sparks running along them towards the ghost, in the Echo's own cyan. It has no
// hook, passes through rock and hangs equally slack at any length, so it reads as a way back and not as
// something to swing on or a leash. A dark edge carries it over a bright background.
//
// Drawn as whole pixels straight into the frame: no path, no gradient, nothing allocated.

import { ECHO_BLINK_F } from '../echo/echo.ts'
import type { InkName, Palette } from './art/palette.ts'

/** Pixels between the dabs the rope is made of, and the most it ever draws. */
const STEP_PX = 2
const MAX_DABS = 220
/** Shorter than this, Pip is standing on the ghost and there is nothing to show. */
const MIN_LENGTH_PX = 12
/** How far a slack rope hangs out of the straight line. */
export const SLACK_PX = 13
/** Pixels between two sparks. */
const SPARK_GAP = 16

/** A fixed value in 0..1 per dab and beat, for the strands that break. */
function noise(i: number, beat: number): number {
  const n = Math.imul(i + 11, 374761393) ^ Math.imul(beat + 7, 668265263)
  return ((Math.imul(n ^ (n >>> 13), 1274126177) >>> 8) & 1023) / 1023
}

export interface RopeLook {
  /** 0 slack to 1 pulled tight. */
  readonly tension: number
  /** Frames of life the ghost has left. */
  readonly life: number
  /** The simulation's frame count, or 0 for a still rope. */
  readonly clock: number
}

/** Draw the rope from (ax, ay), Pip, to (bx, by), the ghost platform. Returns the dabs drawn. */
export function drawRope(
  ctx: CanvasRenderingContext2D, palette: Palette, ax: number, ay: number, bx: number, by: number, look: RopeLook,
): number {
  const dx = bx - ax
  const dy = by - ay
  const length = Math.hypot(dx, dy)
  if (length < MIN_LENGTH_PX) return 0
  const n = Math.min(MAX_DABS, Math.ceil(length / STEP_PX))
  const { tension, life, clock } = look
  // Slack hangs down where the rope runs level and bows aside where it runs upright; tight, it shivers.
  const slack = Math.min(SLACK_PX, length * 0.22) * (1 - tension) ** 2
  const sway = Math.sin(clock / 22) * 2.5 * (1 - tension)
  const hang = (slack * Math.abs(dx)) / length
  const bow = ((dx < 0 ? -1 : 1) * slack * Math.abs(dy)) / length + sway
  const fray = life > ECHO_BLINK_F ? 0 : 1 - life / ECHO_BLINK_F
  const beat = Math.floor(clock / 4)
  const dim = fray > 0 && beat % 2 === 0
  const wide = tension > 0.5 ? 1 : 0
  let drawn = 0
  for (let pass = 0; pass < 3; pass++) {
    // The glow round it, its dark edge, then the strands themselves.
    ctx.globalAlpha = pass === 0 ? 0.16 + 0.24 * tension : pass === 1 ? 0.85 : dim ? 0.65 : 1
    ctx.fillStyle = palette[pass === 0 ? (fray > 0 ? 'refuse' : 'echo') : 'echoEdge']
    for (let i = 0; i <= n; i++) {
      const t = i / n
      const belly = 4 * t * (1 - t)
      // A fraying rope loses dabs from the middle out and its loose ends stand off the line.
      const broken = fray > 0 && noise(i >> 1, beat >> 1) < fray * 0.62 * (0.35 + belly)
      if (broken) continue
      const loose = fray > 0 ? Math.round((noise(i, beat >> 1) - 0.5) * 6 * fray) : 0
      const x = Math.round(ax + dx * t + belly * bow) + loose
      const y = Math.round(ay + dy * t + belly * hang)
      if (pass === 0) ctx.fillRect(x - 3, y - 3, 7, 7)
      else if (pass === 1) ctx.fillRect(x - 2, y - 2, 4 + wide, 4 + wide)
      else {
        ctx.fillStyle = palette[strandInk(i, fray, tension)]
        ctx.fillRect(x - 1, y - 1, 2 + wide, 2 + wide)
        drawn += 1
      }
    }
  }
  // Sparks run from Pip to the ghost, faster the tighter it is.
  ctx.globalAlpha = 1
  ctx.fillStyle = palette.white
  const run = (clock * (0.7 + 2.3 * tension)) % SPARK_GAP
  for (let at = run; at < length; at += SPARK_GAP) {
    const t = at / length
    const belly = 4 * t * (1 - t)
    ctx.fillRect(Math.round(ax + dx * t + belly * bow) - 1, Math.round(ay + dy * t + belly * hang) - 1, 3, 3)
  }
  return drawn
}

/** The colour of dab `i`: two strands by turns, both white when tight, one going red as it frays. */
function strandInk(i: number, fray: number, tension: number): InkName {
  const strand = (i >> 1) % 2 === 0
  if (fray > 0) return strand ? 'refuse' : 'echoRim'
  if (tension > 0.6) return strand ? 'white' : 'echoRim'
  return strand ? 'echoRim' : 'echo'
}
