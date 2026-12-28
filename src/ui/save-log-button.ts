// The SAVE LOG button. A DOM button rather than canvas text: it has to be a real click target at
// any window size, and the browser check asserts its label, its box and that it never takes focus.
//
// It sits in the top-right corner: the game's own panels (the pause menu, the results tally, the
// settings screen) are centred and start well below the top edge, and the hint and toast lines sit
// at the bottom, so the button covers none of them at 16:9 or 4:3. It is shown only while the session
// recorder is on, and never takes keyboard focus: out of the tab order, and the click that presses it
// is not allowed to focus it, so the game's keys keep working after a click.

const STYLE_ID = 'save-log-button-style'

const STYLES = `
#save-log-button {
  position: fixed; top: 8px; right: 8px; z-index: 11;
  padding: 5px 9px; border: 1px solid #c9a227; border-radius: 4px;
  background: rgba(20, 30, 40, 0.9); color: #f2f2f2;
  font: 11px/1.2 ui-monospace, monospace; letter-spacing: 1px;
  cursor: pointer; user-select: none;
}
#save-log-button:hover { background: rgba(40, 56, 72, 0.95); }
`

function installStyles(): void {
  if (document.getElementById(STYLE_ID) !== null) return
  const style = document.createElement('style')
  style.id = STYLE_ID
  style.textContent = STYLES
  document.head.append(style)
}

export interface SaveLogButton {
  setVisible(visible: boolean): void
  visible(): boolean
  element(): HTMLButtonElement
}

export function createSaveLogButton(root: HTMLElement, onClick: () => void): SaveLogButton {
  installStyles()
  const button = document.createElement('button')
  button.id = 'save-log-button'
  button.type = 'button'
  button.textContent = 'SAVE LOG'
  button.tabIndex = -1
  // A click must not leave the button focused: the game's keys would then have nowhere to go.
  button.addEventListener('pointerdown', (event) => event.preventDefault())
  button.addEventListener('mousedown', (event) => event.preventDefault())
  button.addEventListener('focus', () => button.blur())
  button.addEventListener('click', () => {
    button.blur()
    onClick()
  })
  button.style.display = 'none'
  root.append(button)
  let shown = false

  return {
    setVisible(visible: boolean): void {
      if (visible === shown) return
      shown = visible
      button.style.display = visible ? '' : 'none'
    },
    visible: () => shown,
    element: () => button,
  }
}
