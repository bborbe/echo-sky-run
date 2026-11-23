/**
 * The visible failure for a `?level=` id that names neither a shipped level nor a test room.
 *
 * A mistyped debug URL used to fall back to 1-1, so a broken test room looked like a working one.
 * This mounts the reason on the page in place of the game, and the shell stops: the id is shown,
 * and no level is started.
 */
export function mountUnknownLevel(body: HTMLElement, id: string): HTMLElement {
  const el = document.createElement('div')
  el.id = 'unknown-level'
  el.setAttribute('role', 'alert')
  el.textContent = `Unknown level id "${id}" — no shipped level and no test room has that id.`
  el.style.cssText = [
    'position:fixed',
    'inset:0',
    'display:grid',
    'place-items:center',
    'padding:24px',
    'background:#0b1018',
    'color:#ff9a8a',
    'font:14px/1.6 ui-monospace,monospace',
    'text-align:center',
    'z-index:30',
  ].join(';')
  body.append(el)
  return el
}
