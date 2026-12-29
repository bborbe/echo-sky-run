/**
 * What one keydown does, as a pure decision. The shell's listener reads the DOM facts (modifier keys,
 * audio unlock, the fullscreen escape grace, the debug overlay) and hands the rest here, so the order
 * that matters — a press that dismisses the controls card, confirms a menu, starts a level or resumes
 * from pause is never ALSO a game press — is a unit test rather than something to eyeball.
 *
 * The order: the controls card, a waiting rebind row, the fullscreen escape, a boss's entrance to skip or
 * its fall to shorten, H / F / E, then the menu for any non-level screen, then pause, R, and the level's own keys.
 */
import type { Bindings } from './bindings.ts'
import { allCodes, backCodes } from './bindings.ts'
import { PAD_CONFIRM, PAD_DOWN, PAD_UP } from './gamepad.ts'
import type { GameScreen } from './screens.ts'

export type KeyRoute =
  | { readonly kind: 'dismiss-controls' }
  | { readonly kind: 'capture'; readonly code: string }
  | { readonly kind: 'cancel-capture' }
  | { readonly kind: 'skip-entrance' }
  | { readonly kind: 'skip-fall' }
  | { readonly kind: 'skip-ending' }
  | { readonly kind: 'controls' }
  | { readonly kind: 'fullscreen' }
  | { readonly kind: 'export-deaths' }
  | { readonly kind: 'menu'; readonly code: string }
  | { readonly kind: 'pause' }
  | { readonly kind: 'reset' }
  | { readonly kind: 'game'; readonly code: string; readonly dedicatedJump: boolean }
  | { readonly kind: 'repeat' }
  | { readonly kind: 'ignore' }

export interface KeyRouteState {
  readonly screen: GameScreen
  readonly controlsVisible: boolean
  readonly capturing: boolean
  readonly bindings: Bindings
  readonly deathRecorder: boolean
  /** A boss's entrance is playing (FISTS): any key skips it, once nothing lies over the level. */
  readonly entrance?: boolean
  /** A boss is falling after the winning hit (FISTS): any key shortens it, as it skips the entrance. */
  readonly fall?: boolean
  /** The screen the settings were opened from: `tiles` makes Esc a fixed menu key there. */
  readonly settingsOrigin?: GameScreen | null
}

export interface KeyRouteOptions {
  /** The key is an auto-repeat of a held key: swallowed, never a fresh press. */
  readonly repeat?: boolean
  /** The press is the pad's A button: a dedicated jump, never a key shared with up. */
  readonly dedicatedJump?: boolean
  /** The press came from the pad: its B and Start buttons cancel a waiting rebind row. */
  readonly pad?: boolean
  /** Esc is leaving fullscreen natively, so the browser owns this press. */
  readonly escapeLeavesFullscreen?: boolean
}

/**
 * The keys that confirm a menu's row (the shell's `menuKey`). The pad's A presses `PAD_CONFIRM`
 * there, whatever gameplay key jump is bound to.
 */
export const CONFIRM_CODES: ReadonlySet<string> = new Set(['Space', 'Enter', 'KeyK', PAD_CONFIRM])

/** True for a code the level's own handler claims: a bound action's key, or the pad's vertical codes. */
export function isLevelKey(bindings: Bindings, code: string): boolean {
  return allCodes(bindings).has(code) || code === PAD_UP || code === PAD_DOWN
}

/** Decide what one keydown does. Pure: the shell performs the returned action. */
export function routeKeyDown(state: KeyRouteState, code: string, options: KeyRouteOptions = {}): KeyRoute {
  // Any key dismisses the card, and the press that dismisses it is not also a game input — otherwise
  // reading the controls costs the player a jump. Only a fresh press: the auto-repeat of a held key
  // would open and close the card in turns.
  if (state.controlsVisible) return options.repeat === true ? { kind: 'repeat' } : { kind: 'dismiss-controls' }
  // A rebind row is waiting: the next press becomes that action's key and is not also a game input.
  // The key that chose the row may still be down: its repeats are not the answer. Escape on the
  // keyboard and B or Start on the pad cancel and keep the old key, whatever they are bound to.
  if (state.capturing) {
    if (options.repeat === true) return { kind: 'repeat' }
    const cancel = code === 'Escape' || (options.pad === true && backCodes(state.bindings).has(code))
    return cancel ? { kind: 'cancel-capture' } : { kind: 'capture', code }
  }
  // Esc leaves fullscreen natively; swallowing it as a pause or a skip would make one press do two things.
  if (code === 'Escape' && options.escapeLeavesFullscreen === true) return { kind: 'ignore' }
  // After the card and the rebind row, so a key meant for them does not skip what plays behind them.
  // Only a fresh press skips: the key that closed the card may still be down and repeating.
  if (state.screen === 'level' && state.entrance === true) {
    return options.repeat === true ? { kind: 'repeat' } : { kind: 'skip-entrance' }
  }
  if (state.screen === 'level' && state.fall === true) return options.repeat === true ? { kind: 'repeat' } : { kind: 'skip-fall' }
  // The Clockmaker's ending: any key skips it to the map, once its first second has passed (the shell
  // holds the clock and ignores the press until then). No card, fullscreen or export key outranks it. Only a fresh
  // press skips: the jump key of the last hit may still be down.
  if (state.screen === 'clockending') return options.repeat === true ? { kind: 'repeat' } : { kind: 'skip-ending' }
  if (code === 'KeyF') return { kind: 'fullscreen' }
  // E exports the recorded deaths, only when `?record=1` asked for a recorder.
  if (code === 'KeyE' && state.deathRecorder) return { kind: 'export-deaths' }
  // A menu screen owns every key: a stray press on the title must not start a run, and one on the
  // pause must not move Pip.
  // A held key moves the selection on, but it never confirms or goes back: that takes a fresh press.
  if (state.screen !== 'level') {
    // The pad's A confirms with the menu's own confirm code, whatever gameplay key jump is bound
    // to: rebinding jump must not take A out of the menus.
    if (options.dedicatedJump === true) {
      return options.repeat === true ? { kind: 'repeat' } : { kind: 'menu', code: PAD_CONFIRM }
    }
    // Esc is a fixed menu key on the level selection and on the settings opened from it, whatever
    // Pause and Spin are bound to; a waiting rebind row and fullscreen keep their handling above.
    const fixedMenuBack = code === 'Escape' && (state.screen === 'tiles' || (state.screen === 'settings' && state.settingsOrigin === 'tiles'))
    // An arrow moves the menu selection, and a held arrow keeps moving it: it always belongs to the
    // menu, even when Controls is bound to it.
    const menuArrow = code === 'ArrowUp' || code === 'ArrowDown' || code === 'ArrowLeft' || code === 'ArrowRight'
    if (menuArrow) return { kind: 'menu', code }
    const once = CONFIRM_CODES.has(code) || backCodes(state.bindings).has(code) || fixedMenuBack
    if (once) return options.repeat === true ? { kind: 'repeat' } : { kind: 'menu', code }
    // The Controls key opens the card outside a level only after the fixed menu keys: a Controls key
    // bound to K, an arrow or Space never takes that key away from the menus. H stays a fixed key.
    if (state.bindings.controls.includes(code) || code === 'KeyH') return options.repeat === true ? { kind: 'repeat' } : { kind: 'controls' }
    return { kind: 'menu', code }
  }
  // In a level the Controls key opens the card wherever it is bound; H stays a fixed key too.
  if (state.bindings.controls.includes(code) || code === 'KeyH') return options.repeat === true ? { kind: 'repeat' } : { kind: 'controls' }
  // Held, the pause key would open and close the pause menu in turns.
  if (state.bindings.pause.includes(code)) return options.repeat === true ? { kind: 'repeat' } : { kind: 'pause' }
  // R restarts the run; it is a fixed key, not a bindable action.
  if (code === 'KeyR') return { kind: 'reset' }
  if (!isLevelKey(state.bindings, code)) return { kind: 'ignore' }
  if (options.repeat === true) return { kind: 'repeat' }
  return { kind: 'game', code, dedicatedJump: options.dedicatedJump === true }
}
