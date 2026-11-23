/**
 * Resolve a `?level=` id to the rows the level screen runs.
 *
 * Two namespaces share the parameter: a shipped level (the catalogue) and a grey-box test room
 * (`test-<name>`, `src/levels/test/`). An id in the test namespace that resolves to neither is a
 * typo in a debug URL, and the caller must surface it rather than fall back to 1-1 — a silent
 * fallback makes a broken test room look like a working one.
 *
 * Every other unknown id keeps the shell's long-standing fallback to the first shipped level.
 */
import { LEVEL_CATALOGUE, findLevel } from './catalogue.ts'
import { findTestRoom, isTestRoomId } from './test-rooms.ts'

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
  if (isTestRoomId(raw)) return { kind: 'unknown', id: raw }
  const fallback = LEVEL_CATALOGUE[0]
  return fallback === undefined
    ? { kind: 'unknown', id: raw }
    : { kind: 'level', id: fallback.id, rows: fallback.rows }
}
