// The lamp faces at a room's gate (B-1 steps 4 and 5): one ghost face per lamp, on a small plate
// above the gate, drawn with the corner counter's own ghost so the meaning is known at a glance.
// A face is lit while its own lamp's ghost is out as an Echo and an empty outline while the ghost is
// in its lamp or carried; in its ghost's last second it blinks on the Echo's own cadence, so the
// player sees the time run out at the gate. Pure and DOM-free: the painter draws what this says.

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
 * One look per face at a room's gate, in lamp order. A face is lit (`full`) while its own lamp's
 * ghost is out as an Echo and the empty outline (`spent`) while it is in its lamp or carried — read
 * from the lamp's own state, never from how many Echoes live. In the ghost's last second
 * (`ECHO_BLINK_F` frames left) the face blinks on the Echo's own 4-frame cadence: the outline on the
 * frames the Echo is hidden, the filled face on the others.
 */
export function gateFaceLooks(
  ghosts: readonly ('home' | 'carried' | 'out')[],
  echoes: readonly (Echo | null)[] | undefined,
  count: number,
): GateFaceLook[] {
  const looks: GateFaceLook[] = []
  for (let i = 0; i < count; i++) {
    if (ghosts[i] !== 'out') {
      looks.push('spent')
      continue
    }
    const echo = echoes?.[i] ?? null
    const hidden = echo !== null && echo.life <= ECHO_BLINK_F && Math.floor(echo.life / 4) % 2 === 0
    looks.push(hidden ? 'spent' : 'full')
  }
  return looks
}
