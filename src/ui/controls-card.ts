// The controls card. A DOM overlay rather than canvas text: it has to be readable at any window
// size and the browser check asserts its labels, so real elements are worth more than pixels.
//
// The rows are the moves the level has (`level-moves.ts`), never a generic list: a level without
// nets does not tell the player to climb rigging, and the old `Spin jump` row — a move the game does
// not have — is gone from every level.

import { keyName, type Bindings } from './bindings.ts'
import { padButtonName } from './gamepad.ts'
import { LEVEL_MOVES, moveRows, type LevelMove } from './level-moves.ts'

/** The Echo line with the Echo key's name: today's words with the default C. */
export function echoHint(key: string): string {
  return `${key} leaves a ghost platform where you are — jump on it`
}

/** The one line that explains the twist. It is the whole reason the card exists. */
export const ECHO_HINT = echoHint('C')

export interface ControlsCard {
  show(): void
  hide(): void
  visible(): boolean
  /** Switch between keyboard and pad labels. */
  setPad(connected: boolean): void
  /** True when the pad labels are showing. */
  isPad(): boolean
}

export interface ControlsCardOptions {
  /**
   * Read every time the card opens, so the labels follow the input that is connected now. The
   * connect event alone is not enough: a card opened while a pad is already live must not show
   * keyboard codes just because no event fired since it was built.
   */
  padConnected?: () => boolean
  /**
   * The moves of the level the card opens on, read every time it opens so the card follows the
   * level it is over. Absent shows every move the game can have (the full card).
   */
  moves?: () => readonly LevelMove[]
  /** The player's key bindings, read every time the card opens so a rebind shows at once. */
  bindings?: () => Bindings
}

const STYLE_ID = 'controls-card-style'

/** Injected once. Kept next to the markup so a change to one is hard to forget in the other. */
const STYLES = `
#controls-card {
  position: fixed; inset: 0; margin: auto;
  width: min(420px, 86vw); height: fit-content;
  padding: 18px 22px; border-radius: 10px;
  background: rgba(20, 30, 40, 0.94); color: #f2f2f2;
  font: 13px/1.5 ui-monospace, monospace;
  box-shadow: 0 10px 40px rgba(0, 0, 0, 0.45);
  z-index: 10;
}
#controls-card h2 { margin: 0 0 10px; font-size: 12px; letter-spacing: 2px; color: #c9a227; }
#controls-card dl { display: grid; grid-template-columns: auto 1fr; gap: 2px 16px; margin: 0; }
#controls-card dt { color: #9fe8ff; }
#controls-card dd { margin: 0; }
#controls-card .echo-hint { margin: 12px 0 0; color: #5dbb63; }
#controls-card .dismiss { margin: 10px 0 0; opacity: 0.65; font-size: 12px; }
`

function installStyles(): void {
  if (document.getElementById(STYLE_ID) !== null) return
  const style = document.createElement('style')
  style.id = STYLE_ID
  style.textContent = STYLES
  document.head.append(style)
}

/** What the card shows for a set of moves, bindings and device. Pure, so tests read the same lines. */
export function controlsCardView(
  moves: readonly LevelMove[],
  bindings: Bindings | undefined,
  pad: boolean,
): { readonly rows: readonly { readonly action: string; readonly keys: string }[]; readonly hint: string; readonly footer: string } {
  const rows = moveRows(moves, bindings).map((row) => ({ action: row.action, keys: pad ? row.pad : row.keys }))
  const echoMoved = bindings !== undefined && (bindings.echo.length !== 1 || bindings.echo[0] !== 'KeyC')
  const hint = bindings === undefined ? ECHO_HINT : echoHint(pad && echoMoved ? padButtonName('echo') : keyName(bindings.echo[0] ?? 'KeyC'))
  const controlsKey = bindings === undefined ? 'H' : keyName(bindings.controls[0] ?? 'KeyH')
  const footer = pad ? 'View / Back — controls again · any button — start' : `${controlsKey} — controls again · any key — start`
  return { rows, hint, footer }
}

/**
 * Build the card into `root`. It starts hidden; the caller decides when it is on screen, because
 * "first start only" and "H brings it back" are the shell's rules, not the card's.
 */
export function createControlsCard(root: HTMLElement, options: ControlsCardOptions = {}): ControlsCard {
  installStyles()

  const card = document.createElement('div')
  card.id = 'controls-card'
  card.setAttribute('role', 'dialog')
  card.setAttribute('aria-label', 'Controls')

  const title = document.createElement('h2')
  title.textContent = 'CONTROLS'
  card.append(title)

  const list = document.createElement('dl')
  card.append(list)

  const hint = document.createElement('p')
  hint.className = 'echo-hint'
  hint.textContent = ECHO_HINT
  card.append(hint)

  const footer = document.createElement('p')
  footer.className = 'dismiss'
  footer.textContent = 'H — controls again · any key — start'
  card.append(footer)

  let pad = false
  let shown = false

  function render(): void {
    list.replaceChildren()
    const view = controlsCardView(options.moves?.() ?? LEVEL_MOVES, options.bindings?.(), pad)
    for (const row of view.rows) {
      const dt = document.createElement('dt')
      dt.textContent = row.action
      const dd = document.createElement('dd')
      dd.textContent = row.keys
      list.append(dt, dd)
    }
    hint.textContent = view.hint
    footer.textContent = view.footer
    card.dataset.layout = pad ? 'pad' : 'keyboard'
  }

  function setPad(connected: boolean): void {
    if (pad === connected) return
    pad = connected
    render()
  }

  render()
  card.style.display = 'none'
  root.append(card)

  return {
    show() {
      // Follow the input connected right now, not the state the last event left behind, and the
      // moves of the level the card is opened over.
      setPad(options.padConnected?.() ?? pad)
      render()
      shown = true
      card.style.display = ''
    },
    hide() {
      shown = false
      card.style.display = 'none'
    },
    visible: () => shown,
    setPad,
    isPad: () => pad,
  }
}
