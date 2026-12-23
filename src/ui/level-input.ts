/**
 * The level's keyboard/pad input path, pure and DOM-free so it is a unit test: a raw key code (from
 * the keyboard, or from the pad's synthetic key events) goes into `pressKey`/`releaseKey`, and
 * `readLevelInput` turns the held set into the frame's `SimInput`. The shell's own listeners only
 * supply the codes and the menu/pause decisions.
 */
import type { SimInput } from '../game/sim.ts'
import { actionForCode, isHeld, type Bindings } from './bindings.ts'
import { PAD_DOWN, PAD_UP } from './gamepad.ts'

export { PAD_DOWN, PAD_UP }

/** The one-frame press edges, latched on keydown and cleared by the shell once the step reads them. */
export interface KeyEdge {
  jump: boolean
  echo: boolean
  /** True when the jump press came from a key that is also bound to up (ArrowUp, KeyW). */
  jumpShared?: boolean
}

/**
 * A game key went down. Latches the jump and Echo press edges by action, then holds the code. A code
 * bound to both jump and up (ArrowUp, KeyW) resolves to jump for the edge — its up meaning is read
 * from the held set by `readLevelInput`.
 *
 * If two jump keys go down in the same step, a dedicated key wins: once a non-shared jump press is
 * latched (Space, or a pad's A press marked `dedicatedJump`) a later ArrowUp in the same frame
 * cannot make it shared, and a dedicated press after a shared one clears the shared flag.
 */
export function pressKey(
  held: Set<string>,
  edge: KeyEdge,
  bindings: Bindings,
  code: string,
  dedicatedJump = false,
): void {
  const action = actionForCode(bindings, code)
  if (action === 'jump') {
    const shared = !dedicatedJump && bindings.up.includes(code)
    edge.jumpShared = edge.jump ? edge.jumpShared === true && shared : shared
    edge.jump = true
  }
  if (action === 'echo') edge.echo = true
  held.add(code)
}

/** A key came up. */
export function releaseKey(held: Set<string>, code: string): void {
  held.delete(code)
}

/**
 * The level's input for this step. `up` and `down` read their bound actions, plus the pad's vertical
 * codes; `jump` reads the jump action and the latched press edge, unchanged from before climbing.
 *
 * `climbing` is Pip's current state (the shell passes `sim.player.climb`). While he holds on to a
 * net, a jump press from a key that is ALSO bound to up (ArrowUp, KeyW) jumps off only when it can
 * mean nothing else: with left or right held, or where up cannot climb any further (`atTop`, asked
 * only then). Otherwise it is suppressed as a jump press — a keyboard player releases and presses up
 * again to keep climbing. With down held it never throws him off, so rolling from down to up keeps
 * hold; only when jump has no key of its own (every jump key is also an up key) does it drop him there.
 */
export function readLevelInput(
  held: ReadonlySet<string>,
  bindings: Bindings,
  edge: KeyEdge,
  climbing = false,
  atTop: () => boolean = () => false,
): SimInput {
  const left = isHeld(held, bindings, 'left')
  const right = isHeld(held, bindings, 'right')
  const down = isHeld(held, bindings, 'down') || held.has(PAD_DOWN)
  let jumpPressed = edge.jump
  if (climbing && edge.jump && edge.jumpShared === true) {
    const dedicatedJump = bindings.jump.some((code) => !bindings.up.includes(code))
    jumpPressed = down ? !dedicatedJump : left !== right || atTop()
  }
  return {
    left,
    right,
    jump: isHeld(held, bindings, 'jump'),
    jumpPressed,
    sprint: isHeld(held, bindings, 'run'),
    up: isHeld(held, bindings, 'up') || held.has(PAD_UP),
    down,
    echoPressed: edge.echo,
  }
}
