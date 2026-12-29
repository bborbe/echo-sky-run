// The drawing-only metadata a level declares, resolved from the catalogue or a test room in one
// place, so the browser shell and the live-level lock read the same fields the same way. A shipped
// level wins an id collision, as `resolveLevel` does.

import type { JumpStrip, LevelSign } from '../game/echo-rooms.ts'
import type { LaunchStrip, ThrowStrip } from '../game/pendulum.ts'
import { findLevel, type LevelMeta } from '../levels/catalogue.ts'
import { findTestRoom } from '../levels/test-rooms.ts'
import type { CameraLook } from './camera.ts'
import type { GlassCase } from './glass-case.ts'
import type { RoomPicture } from './room-pictures.ts'
import type { HoleLampSpec } from './hole-lamps.ts'

export interface LevelDrawMeta {
  /** Sign boards a level draws without echo rooms (B-2): a picture and an optional keycap each. */
  readonly signs?: readonly LevelSign[]
  readonly glassCases?: readonly GlassCase[]
  /** The plain look's pictures beyond the tiles (`src/render/room-pictures.ts`): rings, slime marks, plate wires. */
  readonly roomPictures?: readonly RoomPicture[]
  /** B-4's shoulder lamps: a small lamp on each stone shoulder showing the hole blade's beat. Drawing only. */
  readonly holeLamps?: readonly HoleLampSpec[]
  /** B-4's tall blade warning: a faint outline of the wheel while it warns. Drawing only. */
  readonly sawWarningOutline?: boolean
  /** B-4's unlit cables get a pale edge on the night ground; every other room keeps the dark outline. Drawing only. */
  readonly cableEdge?: boolean
  readonly openings?: LevelMeta['openings']
  readonly throwStrips?: readonly ThrowStrip[]
  /** 5-3's lure cue: the mark that shows where a ghost draws the chaser or the slime. */
  readonly lureCue?: LevelMeta['lureCue']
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
  /** A bumped switch's shut gate rattles in place instead of lifting (B-1). Drawing only. */
  readonly doorRattle?: boolean
  /** The cable flashes in the frame the gear is pressed and the gate opens (B-3). Drawing only. */
  readonly gateFlashOnPress?: boolean
  /** A ghost with own speed leaves two or three speed lines behind it (B-3). Drawing only. */
  readonly echoSpeedLines?: boolean
  /** B-1's return puff: a short puff where a stomped room enemy comes back, in the last half second of the last Echo. Drawing only. */
  readonly returnPuff?: boolean
  readonly looks?: readonly CameraLook[]
  readonly goggles: boolean
}

/** Every drawing-only field the shell reads from the metadata. */
export const LEVEL_DRAW_META_FIELDS = [
  'signs',
  'glassCases',
  'roomPictures',
  'holeLamps',
  'sawWarningOutline',
  'cableEdge',
  'openings',
  'throwStrips',
  'lureCue',
  'launchStrips',
  'jumpStrips',
  'beetleFold',
  'gazeDeckOnly',
  'doorRattle',
  'gateFlashOnPress',
  'echoSpeedLines',
  'returnPuff',
  'looks',
] as const

/** The drawing metadata for `levelId`, whether it is a shipped level or a test room. */
export function levelDrawMeta(levelId: string): LevelDrawMeta {
  const meta = findLevel(levelId) ?? findTestRoom(levelId)
  return {
    signs: meta?.signs,
    glassCases: meta?.glassCases,
    roomPictures: meta?.roomPictures,
    holeLamps: meta?.holeLamps,
    sawWarningOutline: meta?.sawWarningOutline === true ? true : undefined,
    cableEdge: meta?.cableEdge === true ? true : undefined,
    openings: meta?.openings,
    throwStrips: meta?.throwStrips,
    lureCue: meta?.lureCue,
    launchStrips: meta?.launchStrips,
    jumpStrips: meta?.jumpStrips,
    beetleFold: meta?.beetleFold === true ? true : undefined,
    gazeDeckOnly: meta?.gazeDeckOnly === true ? true : undefined,
    doorRattle: meta?.doorRattle === true ? true : undefined,
    gateFlashOnPress: meta?.gateFlashOnPress === true ? true : undefined,
    echoSpeedLines: meta?.echoSpeedLines === true ? true : undefined,
    returnPuff: meta?.returnPuff === true ? true : undefined,
    looks: meta?.looks,
    // The Echo Goggles badge follows the level's or room's own metadata: the room `test-b-2` and the
    // level B-2 both declare `goggles`, so both draw the badge (one test compares the two).
    goggles: meta?.goggles !== undefined,
  }
}
