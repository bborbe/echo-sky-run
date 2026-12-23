/** Whether walking past a level's `i` sign also shows a line of text at the bottom of the screen. */
import { artKitFor } from './art-kit.ts'
import { findTestRoom } from './test-rooms.ts'

/**
 * A kit level's sign is a painted board that carries the lesson itself, so it needs no line of text. A
 * shipped kit level's `hint` is its hint stone's line and stays there; only a test room that declares its
 * own `hint` asks for the line at its sign.
 */
export function showsSignText(levelId: string): boolean {
  return artKitFor(levelId) === undefined || findTestRoom(levelId)?.hint !== undefined
}
