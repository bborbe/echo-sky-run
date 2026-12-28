// How a level's sign line looks while it is up. The shell owns the element; this is only its style, so the line
// can be tested without a page.
import type { EnemyKind } from '../game/enemies.ts'
import type { ArtKit, TileRegion } from '../levels/art-kit.ts'
import { TILE } from '../physics/constants.ts'
import { PRISM_PAINT } from '../render/art/palette.ts'

const BASE =
  'position:fixed;left:50%;bottom:48px;transform:translateX(-50%);padding:10px 16px;border-radius:8px;' +
  'background:rgba(20,30,40,.92);color:#5dbb63;font:13px ui-monospace,monospace;z-index:10'

/** True when the line hangs under its board and moves with it, instead of standing still on the screen. */
export function isCaption(kit: ArtKit | undefined): boolean {
  return kit?.name === 'prism-hollow' && (kit.board === 'door' || kit.caption === true)
}

/**
 * The style of the sign's line: small, green and at the bottom. A room in the dark that asks for it, or whose board
 * is about doors, says it larger, in the clocks' own brass, as the caption of that board: at the bottom it lay on the
 * hole it sends the player down, and at the top on the board itself. In Tempest Works it is larger and cream with an
 * orange border, except on 4-2's stream board; on a belt board it stands at the top.
 */
export function signLineStyle(kit: ArtKit | undefined): string {
  // Where a belt is the lesson the line lay on it: there it stands at the top.
  if (kit?.name === 'tempest-works' && kit.board === 'belt') return `${BASE};bottom:auto;top:20px;font-size:16px`
  // Green on the dark halls of Tempest Works was hard to read; 4-2's stream board keeps the plain line.
  if (kit?.name === 'tempest-works' && kit.board !== 'stream') return `${BASE};font-size:16px;color:#fff3d0;border:1px solid #f0a050`
  if (!isCaption(kit)) return BASE
  return `${BASE};font-size:18px;bottom:auto;left:0;top:0;transform:none;white-space:nowrap;color:${PRISM_PAINT.amberLit};border:1px solid ${PRISM_PAINT.amber}`
}

interface Size {
  readonly w: number
  readonly h: number
}
interface Box extends Size {
  readonly x: number
  readonly y: number
}

/** Px of the page between the board's foot and the line, and between the line and the window's edge. */
const GAP = 6
const EDGE = 8

/**
 * Where the caption's upper left corner goes, in px of the page: centred under its board, wherever the camera has
 * the board. Pushed in from the sides of the window, and never further up than its top edge. It never goes above
 * the board's foot, so the two cannot overlap.
 */
export function captionAt(board: Box, camera: { readonly x: number; readonly y: number }, line: Size, page: Size, viewH: number): { readonly x: number; readonly y: number } {
  const scale = page.h / viewH
  const middle = (board.x + board.w / 2 - camera.x) * scale
  return {
    x: Math.round(Math.max(EDGE, Math.min(middle - line.w / 2, page.w - line.w - EDGE))),
    y: Math.round(Math.max(EDGE, (board.y + board.h - camera.y) * scale + GAP)),
  }
}

/**
 * True once the line has said its piece: Pip is past the room's column for it or back before its other one, a ghost
 * stands where it asks for one, or the enemy it speaks of is dead. `enemies` is the sim's live list; omitted, the
 * enemy rule is not asked.
 */
export function signLineDone(
  room: { readonly hintGoneAtCol?: number; readonly hintGoneBeforeCol?: number; readonly hintGoneAtGhost?: TileRegion; readonly hintGoneAtEnemy?: EnemyKind } | undefined,
  pipX: number,
  ghosts: readonly Box[],
  enemies?: readonly { readonly kind: EnemyKind; readonly dead: boolean }[],
): boolean {
  if (room?.hintGoneAtCol !== undefined && pipX >= room.hintGoneAtCol * TILE) return true
  if (room?.hintGoneBeforeCol !== undefined && pipX < room.hintGoneBeforeCol * TILE) return true
  if (room?.hintGoneAtEnemy !== undefined && enemies !== undefined && !enemies.some((e) => e.kind === room.hintGoneAtEnemy && !e.dead)) return true
  const spot = room?.hintGoneAtGhost
  if (spot === undefined) return false
  return ghosts.some((g) => {
    const col = (g.x + g.w / 2) / TILE
    const row = g.y / TILE
    return col >= spot.fromCol && col < spot.toCol + 1 && row >= spot.fromRow && row < spot.toRow + 1
  })
}
