// Polls navigator.getGamepads() once per animation frame and holds the key codes the pad stands for
// (src/ui/gamepad.ts). Holding, not tapping: this is a platformer, so the run key and the stick are
// held for as long as the button is. A connection change shows a toast.
import { DEFAULT_BINDINGS, type Bindings } from './bindings.ts'
import { keyForCode, padCodes, padJumpCode, pickPad } from './gamepad.ts'

export interface GamepadShell {
  /** The connected pad's id, or null. */
  id(): string | null
  /**
   * True when a pad is connected right now, read fresh from the browser rather than from the last
   * poll. The controls card asks this when it opens, so its labels follow the input in hand even if
   * the card opens in the same tick a pad appears.
   */
  isConnected(): boolean
  /** How many codes the pad holds this frame — the debug overlay shows it. */
  heldCount(): number
  stop(): void
}

export interface GamepadOptions {
  /** Called on connect and on disconnect, so the controls card can switch its labels. */
  onConnect?: (connected: boolean) => void
  /** Overridable for a test that does not want an animation frame loop. */
  requestFrame?: (cb: () => void) => void
  /**
   * The live bindings, read on every poll. A getter rather than a value so a rebind made in the
   * settings screen takes effect on the next frame without remounting the pad.
   */
  bindings?: () => Bindings
}

const TOAST_MS = 2500

/** The key events the pad raised: the shell tells them apart from the keyboard's own presses. */
const PAD_EVENTS = new WeakSet<Event>()

/** The keydown events the pad's A button raised: a dedicated jump, never a key shared with up. */
const PAD_JUMP_EVENTS = new WeakSet<Event>()

/** True when the pad raised this event: its key is held and released by the pad's own source. */
export function isPadEvent(event: Event): boolean {
  return PAD_EVENTS.has(event)
}

/** True when this event is the pad's A button going down — a dedicated jump. */
export function isPadJumpEvent(event: Event): boolean {
  return PAD_JUMP_EVENTS.has(event)
}

function dispatch(code: string, down: boolean, dedicatedJump = false): void {
  const event = new KeyboardEvent(down ? 'keydown' : 'keyup', {
    code,
    key: keyForCode(code),
    bubbles: true,
    cancelable: true,
  })
  PAD_EVENTS.add(event)
  if (down && dedicatedJump) PAD_JUMP_EVENTS.add(event)
  window.dispatchEvent(event)
}

/**
 * Mount the pad. Every frame reads the pad fresh, so a released button or a disconnected pad can
 * never leave a key stuck down — the same reason the keyboard path clears `held` on blur.
 */
export function mountGamepad(nav: Navigator = navigator, options: GamepadOptions = {}): GamepadShell {
  const read = (): ReturnType<typeof pickPad<Gamepad>> =>
    typeof nav.getGamepads === 'function' ? pickPad([...nav.getGamepads()]) : null
  const requestFrame = options.requestFrame ?? ((cb: () => void) => requestAnimationFrame(cb))

  let held = new Set<string>()
  let connected: string | null = null
  let toastAt = 0

  const toast = document.createElement('div')
  toast.id = 'pad-toast'
  toast.hidden = true
  toast.style.cssText =
    'position:fixed;left:50%;top:16px;transform:translateX(-50%);padding:8px 14px;border-radius:8px;' +
    'background:rgba(20,30,40,.92);color:#f2f2f2;font:12px ui-monospace,monospace;z-index:12'
  document.body.append(toast)

  const poll = (now: number): void => {
    const pad = read()
    const id = pad?.id ?? null

    if (id !== connected) {
      connected = id
      toast.textContent = id === null ? 'Controller disconnected' : 'Controller connected'
      toast.hidden = false
      toastAt = now + TOAST_MS
      options.onConnect?.(id !== null)
    }
    if (!toast.hidden && now >= toastAt) toast.hidden = true

    // The first frame after a pad appears sees every button already down as a new press. That is
    // deliberate: browsers reveal a pad only once one of its buttons is pressed, so that press is
    // the player's first input and must not be thrown away waiting for a second one.
    const bindings = options.bindings?.() ?? DEFAULT_BINDINGS
    const current = new Set(pad === null ? [] : padCodes(pad, bindings))
    const jumpCode = pad === null ? null : padJumpCode(pad, bindings)
    for (const code of current) if (!held.has(code)) dispatch(code, true, code === jumpCode)
    for (const code of held) if (!current.has(code)) dispatch(code, false)
    held = current

    requestFrame(() => poll(performance.now()))
  }

  requestFrame(() => poll(performance.now()))

  return {
    id: () => connected,
    isConnected: () => read() !== null,
    heldCount: () => held.size,
    stop() {
      for (const code of held) dispatch(code, false)
      held = new Set<string>()
      toast.remove()
    },
  }
}
