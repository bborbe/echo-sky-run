// The FEEDBACK note box. A DOM text field over the paused game: a remark stays tied to the place and
// moment it is about, and while it is open every key belongs to the field — Enter keeps the note, Esc
// goes back without it, and no key reaches the game (no movement, no shortcut, no pause toggle).
//
// The shell owns what a kept note means (it goes into the session log); this module owns only the
// field, its visibility and the key decision.

const STYLE_ID = 'feedback-box-style'

const STYLES = `
#feedback-box {
  position: fixed; left: 50%; top: 50%; transform: translate(-50%, -50%);
  width: min(360px, 84vw); padding: 14px 16px; border-radius: 8px;
  border: 1px solid #c9a227; background: rgba(20, 30, 40, 0.96); color: #f2f2f2;
  font: 13px/1.4 ui-monospace, monospace; z-index: 12;
  box-shadow: 0 10px 40px rgba(0, 0, 0, 0.45);
}
#feedback-box h2 { margin: 0 0 8px; font-size: 12px; letter-spacing: 2px; color: #c9a227; }
#feedback-box input {
  box-sizing: border-box; width: 100%; padding: 6px 8px; border-radius: 4px;
  border: 1px solid #6b7a88; background: #101820; color: #f2f2f2;
  font: 13px ui-monospace, monospace; outline: none;
}
#feedback-box .hint { margin: 8px 0 0; font-size: 11px; opacity: 0.7; }
`

function installStyles(): void {
  if (document.getElementById(STYLE_ID) !== null) return
  const style = document.createElement('style')
  style.id = STYLE_ID
  style.textContent = STYLES
  document.head.append(style)
}

export interface FeedbackBox {
  open(): void
  close(): void
  isOpen(): boolean
  /** The typed text, trimmed. */
  text(): string
  /**
   * What a keydown does while the box is open: `keep` on Enter, `cancel` on Escape, `type` for every
   * other key (left to the field itself, so the character lands and nothing reaches the game).
   */
  keyDown(event: KeyboardEvent): 'keep' | 'cancel' | 'type'
}

export function createFeedbackBox(root: HTMLElement): FeedbackBox {
  installStyles()
  const box = document.createElement('div')
  box.id = 'feedback-box'
  box.setAttribute('role', 'dialog')
  box.setAttribute('aria-label', 'Feedback')

  const title = document.createElement('h2')
  title.textContent = 'FEEDBACK'
  box.append(title)

  const input = document.createElement('input')
  input.id = 'feedback-input'
  input.type = 'text'
  input.maxLength = 280
  input.autocomplete = 'off'
  input.spellcheck = false
  input.placeholder = 'what happened here?'
  box.append(input)

  const hint = document.createElement('p')
  hint.className = 'hint'
  hint.textContent = 'Enter — keep · Esc — back'
  box.append(hint)

  box.style.display = 'none'
  root.append(box)
  let open = false

  // Focus stays in the field while the box is open: a Tab or a click elsewhere cannot move it away.
  input.addEventListener('blur', () => {
    if (!open) return
    queueMicrotask(() => {
      if (open && document.activeElement !== input) input.focus()
    })
  })

  return {
    open(): void {
      open = true
      input.value = ''
      box.style.display = ''
      input.focus()
    },
    close(): void {
      open = false
      input.value = ''
      box.style.display = 'none'
      input.blur()
    },
    isOpen: () => open,
    text: () => input.value.trim(),
    keyDown(event: KeyboardEvent): 'keep' | 'cancel' | 'type' {
      if (!open) return 'type'
      if (event.code === 'Tab') {
        // One field: Tab has nowhere else to go inside the box, so it stays in the field.
        event.preventDefault()
        return 'type'
      }
      if (event.code === 'Enter' || event.code === 'NumpadEnter') {
        event.preventDefault()
        // A held Enter auto-repeats: only a fresh press keeps the note, never the repeat.
        return event.repeat ? 'type' : 'keep'
      }
      if (event.code === 'Escape') {
        event.preventDefault()
        return 'cancel'
      }
      return 'type'
    },
  }
}
