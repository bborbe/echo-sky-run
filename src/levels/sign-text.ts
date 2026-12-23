/** Whether walking past a level's `i` sign also shows a line of text at the bottom of the screen. */
import { artKitFor } from './art-kit.ts'
import { findLevel } from './catalogue.ts'
import { findTestRoom } from './test-rooms.ts'

/**
 * A kit level's sign is a painted board that carries the lesson itself, so it needs no line of text. A
 * shipped kit level's `hint` is its hint stone's line and stays there unless the level declares
 * `signText`; a test room that declares its own `hint` asks for the line at its sign.
 */
export function showsSignText(levelId: string): boolean {
  const room = findTestRoom(levelId)
  if (room !== undefined) return room.hint !== undefined || artKitFor(levelId) === undefined
  return findLevel(levelId)?.signText === true || artKitFor(levelId) === undefined
}
