/**
 * The one place a game action is resolved to keyboard codes. The keyboard handler, the pad and the
 * menus all read this table instead of hard-coding a code, so a rebind changes every path at once and
 * a pad button follows the key it stands for.
 *
 * Pure and DOM-free: the resolution rules are unit tests, and the shell only supplies the held set.
 */

/** Every action a player can bind. `spin` is the pad's B button; it has no keyboard default beyond that. */
export type Action = 'left' | 'right' | 'jump' | 'up' | 'down' | 'spin' | 'run' | 'echo' | 'pause' | 'controls'

/**
 * The actions in the order the settings screen lists them. `jump` stays ahead of `up` so a key bound
 * to both (ArrowUp, KeyW) still resolves to jump for the jump-press edge — up is read by its own
 * action, so pressing ArrowUp climbs rigging and jumps everywhere else, exactly as it always jumped.
 */
export const ACTIONS: readonly Action[] = ['left', 'right', 'jump', 'up', 'down', 'spin', 'run', 'echo', 'pause', 'controls']

/** One action's codes. More than one code is a synonym: left is both the arrow and A. */
export type Bindings = Readonly<Record<Action, readonly string[]>>

/**
 * Today's codes, exactly — the build's behaviour before this table existed. A player who never opens
 * the settings screen plays the same game, which is what the defaults test pins.
 */
export const DEFAULT_BINDINGS: Bindings = {
  left: ['ArrowLeft', 'KeyA'],
  right: ['ArrowRight', 'KeyD'],
  jump: ['Space', 'ArrowUp', 'KeyW'],
  // Climbing rigging. Up shares ArrowUp/KeyW with jump: up in front of a net grabs it, and the key
  // still jumps everywhere else. Down shares nothing with jump, so down plus Space drops off.
  up: ['ArrowUp', 'KeyW'],
  down: ['ArrowDown', 'KeyS'],
  spin: ['KeyX'],
  run: ['ShiftLeft', 'ShiftRight'],
  echo: ['KeyC'],
  pause: ['Escape', 'KeyP'],
  controls: ['KeyH'],
}

/** True when any of the action's codes is held. */
export function isHeld(held: { has(code: string): boolean }, bindings: Bindings, action: Action): boolean {
  for (const code of bindings[action]) if (held.has(code)) return true
  return false
}

/**
 * The fixed keys the shell handles whatever the bindings table says: R restarts the run, F toggles
 * fullscreen, E exports the death record while recording, H opens the controls card, Enter confirms
 * menus, the backtick opens the debug overlay, and the pad's own vertical codes belong to the pad.
 * No action may be bound to one of them (except controls' own default H).
 */
export const RESERVED_CODES: ReadonlySet<string> = new Set([
  'KeyR',
  'KeyF',
  'KeyE',
  'KeyH',
  'Enter',
  'Backquote',
  'PadUp',
  'PadDown',
])

/** Why a key cannot be bound to an action: reserved for the shell, or owned by another action. */
export type BindRefusal = 'reserved' | 'taken'

/** Why `code` conflicts for `action`, ignoring the action's own list: reserved, or another's key. */
function conflictFor(bindings: Bindings, action: Action, code: string): BindRefusal | null {
  // Controls' own default H opens the card and is also a fixed key: it is not a conflict for controls.
  if (RESERVED_CODES.has(code) && !(action === 'controls' && code === 'KeyH')) return 'reserved'
  for (const other of ACTIONS) {
    if (other === action || !bindings[other].includes(code)) continue
    if ((action === 'jump' && other === 'up') || (action === 'up' && other === 'jump')) continue
    return 'taken'
  }
  return null
}

/**
 * Why `code` cannot be bound to `action`, or null when it can. A key belongs to one action at a
 * time — binding Echo to D while Right has D would leave D meaning Right, so the capture refuses it
 * — except that jump and up share their keys on purpose (ArrowUp and KeyW climb and still jump).
 * The shell's fixed keys are refused for every action. A key the action already has is a no-op,
 * never a refusal.
 */
export function bindRefusal(bindings: Bindings, action: Action, code: string): BindRefusal | null {
  if (bindings[action].includes(code)) return null
  return conflictFor(bindings, action, code)
}

/**
 * The action a code stands for, or null. A code bound to two actions resolves to the first in
 * `ACTIONS` order, so the table is never ambiguous about which one a press means.
 */
export function actionForCode(bindings: Bindings, code: string): Action | null {
  for (const action of ACTIONS) if (bindings[action].includes(code)) return action
  return null
}

/** The names of the keys met so far, starting with those a code does not spell itself. */
const KEY_NAMES = new Map<string, string>([
  ['Space', 'SPACE'],
  ['ShiftLeft', 'SHIFT'],
  ['ShiftRight', 'SHIFT'],
  ['ControlLeft', 'CTRL'],
  ['ControlRight', 'CTRL'],
  ['AltLeft', 'ALT'],
  ['AltRight', 'ALT'],
  ['MetaLeft', 'CMD'],
  ['MetaRight', 'CMD'],
  ['ContextMenu', 'MENU'],
  ['ArrowLeft', '<'],
  ['ArrowRight', '>'],
  ['ArrowUp', 'UP'],
  ['ArrowDown', 'DOWN'],
  ['Escape', 'ESC'],
  ['NumpadEnter', 'NUM ENT'],
])

/** Real letters for key codes from the browser's keyboard layout (e.g. German KeyY -> Z), when known. */
const LAYOUT_LETTERS = new Map<string, string>()

/**
 * Note the letter a captured key press produced for its code (German KeyY gives z, KeyZ gives y), so
 * keyName shows the real keycap letter from then on. Only Key* and Digit* codes are kept; the key
 * itself still works by its code either way.
 */
export function noteKeyLetter(code: string, key: string): void {
  if (!/^(Key[A-Z]|Digit[0-9])$/.test(code) || key.length !== 1) return
  const letter = key.toUpperCase()
  if (/^[A-Z0-9]$/.test(letter)) LAYOUT_LETTERS.set(code, letter)
}

/**
 * Read the browser's keyboard layout map once, when it offers one (navigator.keyboard.getLayoutMap),
 * and keep its keycap letters. Without it the codes' own names stay, as before.
 */
export async function loadKeyLayout(
  nav: { readonly keyboard?: { readonly getLayoutMap?: () => Promise<Map<string, string>> } } | undefined,
): Promise<void> {
  try {
    const map = await nav?.keyboard?.getLayoutMap?.()
    if (map === undefined) return
    // A real press already captured wins over a late map reading.
    for (const [code, label] of map) if (!LAYOUT_LETTERS.has(code)) noteKeyLetter(code, label)
  } catch {
    // No layout map (an older browser or a refused permission): the codes' own names stay.
  }
}

/** Forget the layout letters (tests). */
export function clearKeyLayout(): void {
  LAYOUT_LETTERS.clear()
}

/**
 * What a key code is called on its keycap, in the overlay font's own characters. Asked for every drawn
 * frame, so each name is made once and kept.
 */
export function keyName(code: string): string {
  const layout = LAYOUT_LETTERS.get(code)
  if (layout !== undefined) return layout
  let name = KEY_NAMES.get(code)
  if (name === undefined) {
    name = code.replace(/^(Key|Digit|Numpad)/, '').toUpperCase()
    KEY_NAMES.set(code, name)
  }
  return name
}

/** Every bound code, for the handler's "is this a game key" gate. */
export function allCodes(bindings: Bindings): ReadonlySet<string> {
  const codes = new Set<string>()
  for (const action of ACTIONS) for (const code of bindings[action]) codes.add(code)
  return codes
}

/** The codes that mean "back": pause and the pad's B, which the menus already read as back. */
export function backCodes(bindings: Bindings): ReadonlySet<string> {
  return new Set([...bindings.pause, ...bindings.spin])
}

/**
 * One action rebound to `codes`. An empty list is refused (the action would become unusable), and the
 * result is a fresh object so the caller can compare identity to detect a no-op.
 *
 * A key belongs to one action at a time, so the new code is taken out of `up` and `down`: binding
 * jump to S must not leave S on down, and binding run to W must not leave W on up. `up` is the one
 * exception — it may share jump's keys (ArrowUp climbs and still jumps).
 */
export function rebind(bindings: Bindings, action: Action, codes: readonly string[]): Bindings {
  if (codes.length === 0) return bindings
  const fresh = new Set(codes)
  const next: Record<Action, readonly string[]> = { ...bindings, [action]: [...codes] }
  if (action !== 'down') next.down = bindings.down.filter((code) => !fresh.has(code))
  if (action !== 'up' && action !== 'jump') next.up = bindings.up.filter((code) => !fresh.has(code))
  return next
}

/** The next action in `ACTIONS` order, wrapping — what the rebind row cycles through. */
export function nextAction(action: Action): Action {
  const index = ACTIONS.indexOf(action)
  return ACTIONS[(index + 1) % ACTIONS.length]
}

/**
 * The stored bindings, field by field. A malformed action falls back to its default rather than
 * bricking the whole table — the same tolerant shape the volume settings use.
 *
 * A stored table may also hold a clash an older build accepted: a key another action owns, or one
 * the game reserves (Jump on F, Pause on Space). Only the actions in a clash change: the action that
 * held the clashing key gets its default keys back (those that are free), and every other stored
 * key stays — so repairing Pause on Space leaves Echo on Q alone. Between two stored actions the
 * later one in the table gives way, the same one a press resolves to. A table without a clash is
 * unchanged.
 */
export function sanitizeBindings(raw: unknown): Bindings {
  if (typeof raw !== 'object' || raw === null) return DEFAULT_BINDINGS
  const source = raw as Record<string, unknown>
  const out: Record<Action, readonly string[]> = { ...DEFAULT_BINDINGS }
  const stored = new Set<Action>()
  for (const action of ACTIONS) {
    const value = source[action]
    if (!Array.isArray(value)) continue
    if (!value.every((code): code is string => typeof code === 'string' && code !== '')) continue
    if (value.length === 0) continue
    out[action] = value
    stored.add(action)
  }
  // A saved table from before up/down existed keeps its own keys. Its new vertical actions get the
  // defaults only for codes no other action already uses — except that up may share jump's keys
  // (ArrowUp/KeyW climb and still jump), while down never takes a key jump is using.
  for (const action of ['up', 'down'] as const) {
    if (stored.has(action)) continue
    const taken = new Set<string>()
    for (const other of ACTIONS) {
      if (other === action) continue
      if (action === 'up' && other === 'jump') continue
      for (const code of out[other]) taken.add(code)
    }
    out[action] = DEFAULT_BINDINGS[action].filter((code) => !taken.has(code))
  }
  const repaired: Record<Action, readonly string[]> = { ...out }
  // First, a stored action holding a key the game reserves (Jump on F) takes its full default back;
  // any clash that default makes with another action is settled below, on the stored action.
  for (const action of ACTIONS) {
    if (!stored.has(action)) continue
    if (!repaired[action].some((code) => conflictFor(repaired, action, code) === 'reserved')) continue
    repaired[action] = DEFAULT_BINDINGS[action]
  }
  // Settle every clash on the action that should give way: the stored one when it clashes with a
  // default action, the later in the table when both are stored. It gets the default keys that are
  // free; when its own default is the clashing key (held by the other action), the other action
  // takes its default instead. A table whose defaults cannot free a key falls back to every default.
  const resetToFreeDefault = (who: Action): boolean => {
    const free = DEFAULT_BINDINGS[who].filter((code) => conflictFor(repaired, who, code) === null)
    if (free.length === 0) return false
    repaired[who] = free
    return true
  }
  for (let pass = 0; pass < ACTIONS.length * 2; pass++) {
    let settled = true
    for (const action of ACTIONS) {
      const conflict = repaired[action].find((code) => conflictFor(repaired, action, code) !== null)
      if (conflict === undefined) continue
      settled = false
      const kind = conflictFor(repaired, action, conflict)
      let culprit: Action = action
      let owner: Action | undefined
      if (kind === 'taken') {
        owner = ACTIONS.find(
          (other) =>
            other !== action &&
            repaired[other].includes(conflict) &&
            !((action === 'jump' && other === 'up') || (action === 'up' && other === 'jump')),
        )
        if (owner !== undefined) {
          const actionStored = stored.has(action)
          const ownerStored = stored.has(owner)
          if (actionStored && !ownerStored) culprit = action
          else if (!actionStored && ownerStored) culprit = owner
          else if (actionStored && ownerStored) culprit = ACTIONS.indexOf(action) > ACTIONS.indexOf(owner) ? action : owner
        }
      }
      if (resetToFreeDefault(culprit)) break
      const otherSide: Action | undefined = culprit === action ? owner : owner === culprit ? action : undefined
      if (otherSide !== undefined && resetToFreeDefault(otherSide)) break
      return DEFAULT_BINDINGS
    }
    if (settled) return repaired
  }
  return DEFAULT_BINDINGS
}

/** True when two tables are the same action by action, code by code. */
export function bindingsEqual(a: Bindings, b: Bindings): boolean {
  return ACTIONS.every((action) => {
    const left = a[action]
    const right = b[action]
    return left.length === right.length && left.every((code, i) => code === right[i])
  })
}
