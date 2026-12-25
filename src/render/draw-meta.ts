// The drawing-only metadata a level declares, resolved from the catalogue or a test room in one
// place, so the browser shell and the live-level lock read the same fields the same way. A shipped
// level wins an id collision, as `resolveLevel` does.

import type { ThrowStrip } from '../game/pendulum.ts'
import { findLevel, type LevelMeta } from '../levels/catalogue.ts'
import { findTestRoom } from '../levels/test-rooms.ts'
import type { CameraLook } from './camera.ts'
import type { GlassCase } from './glass-case.ts'

export interface LevelDrawMeta {
  readonly glassCases?: readonly GlassCase[]
  readonly openings?: LevelMeta['openings']
  readonly throwStrips?: readonly ThrowStrip[]
  readonly lureCue?: LevelMeta['lureCue']
  readonly looks?: readonly CameraLook[]
  readonly goggles: boolean
}

/** The drawing metadata for `levelId`, whether it is a shipped level or a test room. */
export function levelDrawMeta(levelId: string): LevelDrawMeta {
  const meta = findLevel(levelId) ?? findTestRoom(levelId)
  return {
    glassCases: meta?.glassCases,
    openings: meta?.openings,
    throwStrips: meta?.throwStrips,
    lureCue: meta?.lureCue,
    looks: meta?.looks,
    goggles: findLevel(levelId)?.goggles !== undefined,
  }
}
