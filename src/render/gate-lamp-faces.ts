// The lamp faces at a room's gate (B-1 steps 4 and 5): one ghost face per lamp, on a small plate
// above the gate, drawn with the corner counter's own ghost so the meaning is known at a glance.
// The faces tell the room's rule at the gate: a lit pair means the gate is open or opening, an
// empty/lit pair means it is shut, and a face blinks in the last second of the ghost that is about
// to go. Pure and DOM-free: the painter draws what this says.

import { ECHO_BLINK_F, type Echo } from '../echo/echo.ts'

/** The face's size: the corner counter's ghost, 11 x 10 logical px. */
export const GATE_FACE_W = 11
export const GATE_FACE_H = 10
/** The gap between two faces and the plate's padding around them — the corner counter's own. */
export const GATE_FACE_GAP = 3
export const GATE_FACE_PAD = 3
/** How far the plate stands above the top of the gate's door. */
export const GATE_FACE_LIFT = 2

/** One face's look: the filled ghost, or the empty outline. */
export type GateFaceLook = 'full' | 'spent'

/** The plate's box in level pixels. */
export interface GateFacesBox {
  readonly left: number
  readonly top: number
  readonly w: number
  readonly h: number
}

/**
 * The plate's box: `count` ghost faces side by side, padded like the corner counter, centred on the
 * gate's tile and standing `GATE_FACE_LIFT` px over the top of its door.
 */
export function gateFacesBox(door: { readonly x: number; readonly y: number; readonly w: number }, count: number): GateFacesBox {
  const w = GATE_FACE_PAD * 2 + count * GATE_FACE_W + Math.max(0, count - 1) * GATE_FACE_GAP
  const h = GATE_FACE_PAD * 2 + GATE_FACE_H
  return { left: Math.round(door.x + door.w / 2 - w / 2), top: door.y - GATE_FACE_LIFT - h, w, h }
}

/**
 * One look per face at a room's gate, in lamp order. The rule, read off the lamps and their Echoes:
 *
 * - Every lamp of the room is out — the gate is open, or the Royal Beetle is still raising its
 *   plate: both faces stay lit (`full`) until the last living ghost is gone, and both blink in the
 *   last second (`ECHO_BLINK_F` frames) of the longest-living ghost, on the Echo's own 4-frame
 *   cadence (the outline on the frames the Echo is hidden). A lit pair therefore always means the
 *   gate is open or opening; once no ghost lives, both faces are the empty outline.
 * - Before that — one ghost out and another carried or home — each face follows its own lamp: lit
 *   while that lamp's ghost is out as an Echo, the empty outline (`spent`) while it is in its lamp
 *   or carried, blinking in its own ghost's last second. A face whose ghost has faded (life 0) is
 *   empty. So an empty/lit pair only ever means the gate is shut.
 * - No lamp out: both faces are the empty outline.
 *
 * `out` is the caller's array to fill (the painter keeps one, so a frame allocates nothing).
 */
export function gateFaceLooks(
  ghosts: readonly ('home' | 'carried' | 'out')[],
  echoes: readonly (Echo | null)[] | undefined,
  count: number,
  out: GateFaceLook[] = [],
): GateFaceLook[] {
  out.length = count
  let allOut = count > 0
  for (let i = 0; i < count; i++) if (ghosts[i] !== 'out') allOut = false
  if (allOut) {
    let longest = 0
    for (let i = 0; i < count; i++) {
      const echo = echoes?.[i] ?? null
      if (echo !== null && echo.life > longest) longest = echo.life
    }
    const blink = longest > 0 && longest <= ECHO_BLINK_F && Math.floor(longest / 4) % 2 === 0
    const look: GateFaceLook = longest > 0 && !blink ? 'full' : 'spent'
    for (let i = 0; i < count; i++) out[i] = look
    return out
  }
  for (let i = 0; i < count; i++) {
    if (ghosts[i] !== 'out') {
      out[i] = 'spent'
      continue
    }
    const echo = echoes?.[i] ?? null
    const living = echo !== null && echo.life > 0
    const hidden = living && echo.life <= ECHO_BLINK_F && Math.floor(echo.life / 4) % 2 === 0
    out[i] = living && !hidden ? 'full' : 'spent'
  }
  return out
}
