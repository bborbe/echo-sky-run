/**
 * Resolve a `?level=` id to the rows the level screen runs.
 *
 * Two namespaces share the parameter: a shipped level (the catalogue) and a grey-box test room
 * (`test-<name>`, `src/levels/test/`). An id that resolves to neither is a typo in a level address,
 * and the caller must surface it rather than fall back to 1-1 — a silent fallback makes a broken
 * test room or a mistyped level address look like a working one.
 */
import { findLevel } from './catalogue.ts'
import { findTestRoom } from './test-rooms.ts'

export type LevelResolution =
  | { readonly kind: 'level' | 'test'; readonly id: string; readonly rows: readonly string[] }
  | { readonly kind: 'unknown'; readonly id: string }

/** The rows for a level or test-room id, or undefined when the id names neither. */
export function rowsFor(id: string): readonly string[] | undefined {
  return findLevel(id)?.rows ?? findTestRoom(id)?.rows
}

/** Resolve a `?level=` id to the level to run, or to the unknown id the caller must report. */
export function resolveLevel(raw: string): LevelResolution {
  const level = findLevel(raw)
  if (level !== undefined) return { kind: 'level', id: level.id, rows: level.rows }
  const room = findTestRoom(raw)
  if (room !== undefined) return { kind: 'test', id: room.id, rows: room.rows }
  return { kind: 'unknown', id: raw }
}
