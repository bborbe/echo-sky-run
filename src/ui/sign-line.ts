// How a level's sign line looks while it is up. The shell owns the element; this is only its style, so the line
// can be tested without a page.
import type { ArtKit } from '../levels/art-kit.ts'
import { PRISM_PAINT } from '../render/art/palette.ts'

const BASE =
  'position:fixed;left:50%;bottom:48px;transform:translateX(-50%);padding:10px 16px;border-radius:8px;' +
  'background:rgba(20,30,40,.92);color:#5dbb63;font:13px ui-monospace,monospace;z-index:10'

/**
 * The style of the sign's line in a level of this kit: small, green and at the bottom. A room in the dark whose
 * board is about doors says it larger, in the clocks' own brass, and over the board: at the bottom it lay on the
 * hole it sends the player down.
 */
export function signLineStyle(kit: ArtKit | undefined): string {
  if (kit?.name !== 'prism-hollow' || kit.board !== 'door') return BASE
  return `${BASE};font-size:18px;bottom:auto;top:20px;color:${PRISM_PAINT.amberLit};border:1px solid ${PRISM_PAINT.amber}`
}
