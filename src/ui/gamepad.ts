// Gamepad → the keys the game already reads (game description § 6). The pad never talks to the
// simulation: it presses the same key codes a keyboard does, so there is one input path, one set of
// rules, and a pad press shows up in exactly the place a key press does. The codes come from the
// bindings table, so a rebound action moves the pad with the keyboard.
//
// Standard mapping (https://w3c.github.io/gamepad/#remapping), Xbox button names.

import { DEFAULT_BINDINGS, keyName, type Action, type Bindings } from './bindings.ts'

/** Standard-mapping button indices. */
export const PAD = {
  A: 0,
  B: 1,
  X: 2,
  Y: 3,
  LB: 4,
  RB: 5,
  LT: 6,
  RT: 7,
  SELECT: 8,
  START: 9,
  LS: 10,
  RS: 11,
  UP: 12,
  DOWN: 13,
  LEFT: 14,
  RIGHT: 15,
} as const

/** The part of a Gamepad this module reads. A real `Gamepad` fits; a test builds a plain object. */
export interface PadSnapshot {
  readonly axes: readonly number[]
  readonly buttons: readonly { readonly pressed: boolean; readonly value: number }[]
}

export interface PadBinding {
  readonly button: number
  /** The button's name as a player knows it. */
  readonly name: string
  /** The action the button stands for, resolved through the bindings table when the pad is read. */
  readonly action: Action
}

/**
 * The spec's § 6 mapping. Movement is the left stick and the D-pad; the vertical axis and D-pad
 * up/down send `PadUp` / `PadDown`, never ArrowUp — ArrowUp is a jump key, so mapping the stick to it
 * would make a nudge jump. The menus read the Pad codes for navigation and the level reads them as up
 * and down for climbing rigging, so a pad player climbs with the D-pad or the stick and jumps with A.
 *
 * The triggers are analog: RT is Echo and LT is Run / carry, read by `value` (see `TRIGGER_THRESHOLD`).
 * X, Y and LB stay bound as aliases, so an older habit still works — the card names the trigger.
 *
 * Every entry names an **action**, never a key: `padCodes` resolves it through the live bindings
 * table, so a rebound action moves the pad button with the keyboard key.
 */
export const PAD_BINDINGS: readonly PadBinding[] = [
  { button: PAD.A, name: 'A', action: 'jump' },
  { button: PAD.B, name: 'B', action: 'spin' },
  { button: PAD.RT, name: 'RT', action: 'echo' },
  { button: PAD.LT, name: 'LT', action: 'run' },
  { button: PAD.SELECT, name: 'SELECT', action: 'controls' },
  { button: PAD.START, name: 'Start', action: 'pause' },
  // Aliases: the buttons the triggers replaced, kept because they are otherwise free.
  { button: PAD.X, name: 'X', action: 'run' },
  { button: PAD.Y, name: 'Y', action: 'echo' },
  { button: PAD.LB, name: 'LB', action: 'controls' },
  { button: PAD.LEFT, name: 'D-pad ←', action: 'left' },
  { button: PAD.RIGHT, name: 'D-pad →', action: 'right' },
]

/**
 * The D-pad up/down buttons. They send the Pad codes rather than an action: the menus navigate with
 * them and the level reads them as up/down for rigging, while ArrowUp (a jump key) stays jump.
 */
export const PAD_MENU_BINDINGS: readonly { readonly button: number; readonly code: string }[] = [
  { button: PAD.UP, code: 'PadUp' },
  { button: PAD.DOWN, code: 'PadDown' },
]

/** The pad's own vertical codes (D-pad up/down, left stick Y): menus navigate with them, the level climbs with them. */
export const PAD_UP = 'PadUp'
export const PAD_DOWN = 'PadDown'

/**
 * The pad's own confirm code: the menus read a press of the pad's A button as this, whatever
 * gameplay key jump is bound to. A rebound jump must not take A out of the menus.
 */
export const PAD_CONFIRM = 'PadConfirm'

/** The codes only the pad sends; the menus and the level both read them. */
export const MENU_ONLY_CODES: ReadonlySet<string> = new Set([PAD_UP, PAD_DOWN])

/** Stick deflection that counts as a direction. Worn sticks rest off zero, so this is not 0. */
export const STICK_DEAD_ZONE = 0.35

/**
 * A trigger counts as held past this much travel. RT/LT report a `value` between 0 and 1 and do not
 * reliably set `pressed`, so a `.pressed`-only read would leave both triggers dead. Digital buttons
 * report `value` 1 while down, so the same threshold covers them.
 */
export const TRIGGER_THRESHOLD = 0.5

const held = (pad: PadSnapshot, i: number): boolean => {
  const button = pad.buttons[i]
  return button !== undefined && (button.pressed === true || button.value >= TRIGGER_THRESHOLD)
}

/**
 * The codes the pad is holding right now — the whole input state, not an edge list. The shell diffs
 * this against the previous frame, which is what makes a button already down when the pad appears a
 * press rather than a swallowed first input.
 *
 * Each button resolves through `bindings` to the first code of its action, so a rebound action moves
 * the pad button with the keyboard key — one table, one input path. Deduplicated: an alias and its
 * primary can be down together, and one action is one code.
 */
export function padCodes(pad: PadSnapshot, bindings: Bindings = DEFAULT_BINDINGS): string[] {
  const codes = new Set<string>()
  for (const binding of PAD_BINDINGS) {
    if (!held(pad, binding.button)) continue
    const code = bindings[binding.action][0]
    if (code !== undefined) codes.add(code)
  }
  for (const binding of PAD_MENU_BINDINGS) {
    if (held(pad, binding.button)) codes.add(binding.code)
  }
  const x = pad.axes[0] ?? 0
  const left = bindings.left[0]
  const right = bindings.right[0]
  if (left !== undefined && x <= -STICK_DEAD_ZONE) codes.add(left)
  if (right !== undefined && x >= STICK_DEAD_ZONE) codes.add(right)
  const y = pad.axes[1] ?? 0
  if (y <= -STICK_DEAD_ZONE) codes.add('PadUp')
  if (y >= STICK_DEAD_ZONE) codes.add('PadDown')
  return [...codes]
}

/**
 * The key code the pad's A button dispatches right now, or null. A pad press is a dedicated jump: the
 * shell marks the one keydown it sends for A, so the handler treats it as a jump that is never
 * "shared with up" — A jumps off rigging even when jump is bound only to ArrowUp or up is rebound to
 * Space. One press still dispatches exactly one keydown.
 */
export function padJumpCode(pad: PadSnapshot, bindings: Bindings = DEFAULT_BINDINGS): string | null {
  if (!held(pad, PAD.A)) return null
  return bindings.jump[0] ?? null
}

/** The name of the pad button that stands for an action: the first one the table lists for it. */
export function padButtonName(action: Action): string {
  return PAD_BINDINGS.find((binding) => binding.action === action)?.name ?? ''
}

/**
 * The name of the control for `action` on the device in use: the pad's own button when a pad is in
 * use, else the bound key's name (`keyName`). The one place a hint, sign or picture asks what to
 * press, so a rebind or a controller is named correctly everywhere.
 */
export function controlName(isPad: boolean, bindings: Bindings, action: Action): string {
  return isPad ? padButtonName(action) : keyName(bindings[action][0] ?? '')
}

/** The pad to read: the first connected standard-mapping pad, else the first connected one. */
export function pickPad<T extends { connected: boolean; mapping: string }>(
  pads: readonly (T | null)[],
): T | null {
  const live = pads.filter((p): p is T => p !== null && p.connected)
  return live.find((p) => p.mapping === 'standard') ?? live[0] ?? null
}

/** The `key` value that goes with a code — a synthetic event with the wrong one still works here,
 * but a listener that reads `key` (and the browser's own handling) expects them to agree. */
export function keyForCode(code: string): string {
  if (code === 'Space') return ' '
  if (code === 'ShiftLeft' || code === 'ShiftRight') return 'Shift'
  if (code === 'PadUp') return 'ArrowUp'
  if (code === 'PadDown') return 'ArrowDown'
  if (code.startsWith('Arrow') || code === 'Escape') return code
  return code.replace(/^(Key|Digit)/, '').toLowerCase()
}
