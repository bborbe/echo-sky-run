// The drawing-only metadata a level declares, resolved from the catalogue or a test room in one
// place, so the browser shell and the live-level lock read the same fields the same way. A shipped
// level wins an id collision, as `resolveLevel` does.

import type { JumpStrip } from '../game/echo-rooms.ts'
import type { LaunchStrip, ThrowStrip } from '../game/pendulum.ts'
import type { TileRegion } from '../levels/art-kit.ts'
import { findLevel } from '../levels/catalogue.ts'
import { findTestRoom } from '../levels/test-rooms.ts'
import type { CameraLook } from './camera.ts'
import type { GlassCase } from './glass-case.ts'
import type { RoomPicture } from './room-pictures.ts'

export interface LevelDrawMeta {
  readonly glassCases?: readonly GlassCase[]
  /** The plain look's pictures beyond the tiles (`src/render/room-pictures.ts`): rings, slime marks, plate wires. */
  readonly roomPictures?: readonly RoomPicture[]
  /** Tile regions drawn as a bright frame: an opening that must read as a passage. */
  readonly openings?: readonly TileRegion[]
  readonly throwStrips?: readonly ThrowStrip[]
  /** The crown's launch mark (5-4 step 5): the worn strip and arrow lit while the run can start. */
  readonly launchStrips?: readonly LaunchStrip[]
  /** The jump picture's marks for a moving-Echo room (`JumpStrip`): the worn strip and its arrow. */
  readonly jumpStrips?: readonly JumpStrip[]
  /**
   * The Royal Beetle's visible fold (5-4 3b's tunnel): a folded beetle is drawn shaking a few frames.
   * Off (absent) everywhere else, so 5-1 and 5-2 beetles draw as they always did.
   */
  readonly beetleFold?: boolean
  /** 5-4's chaser gaze: lifted only onto a real deck, never into thick rock. Drawing only. */
  readonly gazeDeckOnly?: boolean
  readonly looks?: readonly CameraLook[]
  readonly goggles: boolean
}

/** Every drawing-only field the shell reads from the metadata. */
export const LEVEL_DRAW_META_FIELDS = [
  'glassCases',
  'roomPictures',
  'openings',
  'throwStrips',
  'launchStrips',
  'jumpStrips',
  'beetleFold',
  'gazeDeckOnly',
  'looks',
] as const

/** The drawing metadata for `levelId`, whether it is a shipped level or a test room. */
export function levelDrawMeta(levelId: string): LevelDrawMeta {
  const meta = findLevel(levelId) ?? findTestRoom(levelId)
  return {
    glassCases: meta?.glassCases,
    roomPictures: meta?.roomPictures,
    openings: meta?.openings,
    throwStrips: meta?.throwStrips,
    launchStrips: meta?.launchStrips,
    jumpStrips: meta?.jumpStrips,
    beetleFold: meta?.beetleFold === true ? true : undefined,
    gazeDeckOnly: meta?.gazeDeckOnly === true ? true : undefined,
    looks: meta?.looks,
    goggles: findLevel(levelId)?.goggles !== undefined,
  }
}
