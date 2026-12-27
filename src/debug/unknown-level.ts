/**
 * The visible failure for a `?level=` id that names neither a shipped level nor a test room.
 *
 * A mistyped level address used to fall back to 1-1, so a broken test room looked like a working
 * one. This mounts the reason on the page in place of the game, and the shell stops: the id is
 * shown as plain text (it comes from the address bar, so it is never parsed as HTML and is cut when
 * long), with a link to the page without the `level` parameter so a player has a way on.
 */

/** The longest id shown in full: a longer one is cut, with an ellipsis. */
const SHOWN_MAX = 40

/** The page without its `level` parameter: where the link in the message goes. */
export function withoutLevel(href: string): string {
  const url = new URL(href)
  url.searchParams.delete('level')
  return url.toString()
}

/** The id as shown: plain text, cut when it is long. */
export function shownId(id: string): string {
  return id.length > SHOWN_MAX ? `${id.slice(0, SHOWN_MAX - 1)}…` : id
}

export function mountUnknownLevel(body: HTMLElement, id: string): HTMLElement {
  const shown = shownId(id)
  const el = document.createElement('div')
  el.id = 'unknown-level'
  el.setAttribute('role', 'alert')
  el.style.cssText = [
    'position:fixed',
    'inset:0',
    'display:flex',
    'flex-direction:column',
    'align-items:center',
    'justify-content:center',
    'padding:24px',
    'background:#0b1018',
    'color:#ff9a8a',
    'font:14px/1.6 ui-monospace,monospace',
    'text-align:center',
    'z-index:30',
  ].join(';')
  const first = document.createElement('p')
  first.style.cssText = 'margin:0 0 10px'
  // Plain text only: the id is whatever the address bar carried.
  first.textContent = `There is no level "${shown}".`
  const second = document.createElement('p')
  second.style.cssText = 'margin:0'
  second.append('Start the game here: ')
  const link = document.createElement('a')
  link.href = withoutLevel(location.href)
  link.textContent = link.href
  link.style.cssText = 'color:#ffd8c8;text-decoration:underline'
  second.append(link)
  el.append(first, second)
  body.append(el)
  return el
}
