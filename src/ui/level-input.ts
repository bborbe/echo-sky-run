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

/** Which input produced a press: the keyboard, or the pad's synthetic key events. */
export type InputSource = 'keyboard' | 'pad'

/**
 * The keys held right now, kept per input source. The pad and the keyboard never release each
 * other's keys: a direction held on the keyboard stays down when the pad is unplugged, and a pad
 * release never drops a key the keyboard still holds. `has` reads the union, so gameplay reads one
 * held state.
 */
export class HeldKeys implements Iterable<string> {
  private readonly sources: Readonly<Record<InputSource, Set<string>>> = { keyboard: new Set(), pad: new Set() }

  /** Hold `code` for `source`: the keyboard unless the press came from the pad. */
  add(code: string, source: InputSource = 'keyboard'): void {
    this.sources[source].add(code)
  }

  /** Release `code` for `source` only: the other source's hold on the same key stays. */
  delete(code: string, source: InputSource = 'keyboard'): void {
    this.sources[source].delete(code)
  }

  /** True when either source holds `code`. */
  has(code: string): boolean {
    return this.sources.keyboard.has(code) || this.sources.pad.has(code)
  }

  /** How many distinct codes are held across both sources. */
  get size(): number {
    return this.codes().size
  }

  clear(): void {
    this.sources.keyboard.clear()
    this.sources.pad.clear()
  }

  *[Symbol.iterator](): Iterator<string> {
    yield* this.codes()
  }

  private codes(): Set<string> {
    return new Set([...this.sources.keyboard, ...this.sources.pad])
  }
}

/** An empty held-key set, one source per input. */
export function createHeldKeys(): HeldKeys {
  return new HeldKeys()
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
  held: HeldKeys,
  edge: KeyEdge,
  bindings: Bindings,
  code: string,
  dedicatedJump = false,
  source: InputSource = 'keyboard',
): void {
  const action = actionForCode(bindings, code)
  if (action === 'jump') {
    const shared = !dedicatedJump && bindings.up.includes(code)
    edge.jumpShared = edge.jump ? edge.jumpShared === true && shared : shared
    edge.jump = true
  }
  if (action === 'echo') edge.echo = true
  held.add(code, source)
}

/** A key came up: only its own source releases it. */
export function releaseKey(held: HeldKeys, code: string, source: InputSource = 'keyboard'): void {
  held.delete(code, source)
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
  held: HeldKeys,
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
