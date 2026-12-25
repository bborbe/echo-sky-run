// The drawing-only fields a level's or test room's metadata declares, as the browser hands them to
// the renderer's draw state. One place for the read: a field declared by a room can never be dropped
// from the browser's state assembly by a lookup that only knows shipped levels, and the assembly is
// a unit test rather than lines in the DOM shell (`main.ts`).

import type { LaunchStrip, ThrowStrip } from '../game/pendulum.ts'
import type { JumpStrip } from '../game/echo-rooms.ts'
import type { TileRegion } from '../levels/art-kit.ts'
import type { CameraLook } from './camera.ts'
import type { GlassCase } from './glass-case.ts'
import type { RoomPicture } from './room-pictures.ts'

/** What a level's or test room's metadata may declare for the drawing alone. */
export interface LevelDrawFields {
  readonly glassCases?: readonly GlassCase[]
  readonly roomPictures?: readonly RoomPicture[]
  readonly openings?: readonly TileRegion[]
  readonly throwStrips?: readonly ThrowStrip[]
  readonly launchStrips?: readonly LaunchStrip[]
  readonly jumpStrips?: readonly JumpStrip[]
  /**
   * The Royal Beetle's visible fold (5-4 step 3b's tunnel): a folded beetle is drawn shaking for a few
   * frames. Off (absent) everywhere else, so 5-1 and 5-2 beetles draw as they always did.
   */
  readonly beetleFold?: boolean
  /** 5-4's chaser gaze: lifted only onto a real deck, never into thick rock. Drawing only. */
  readonly gazeDeckOnly?: boolean
  readonly looks?: readonly CameraLook[]
}

/** Every drawing-only field the browser's draw state reads from the metadata. */
export const LEVEL_DRAW_FIELDS = [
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

/**
 * The drawing fields of the level or test room's metadata, field for field. `looks` is the camera's
 * (not the renderer's): the shell keeps it out of the draw state and hands it to `lookRight`/`lookTop`.
 */
export function levelDrawFields(meta: LevelDrawFields | undefined): LevelDrawFields {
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
  }
}
