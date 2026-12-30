// The world half of the renderer: everything drawn inside the game's camera — the baked level
// tiles, props, blocks, enemies, Echoes, Pip and the juice's effects. Extracted so a still preview
// can paint into its own offscreen canvas with the same code the live frame uses, instead of a
// second renderer that would drift from it.
//
// It owns no canvas of its own: every method draws into the context and camera it is handed, so the
// live renderer and the preview cache share one painter and one set of baked art.

import { ECHO_BLINK_F, ECHO_H, ECHO_LIFE_F, ECHO_W, echoMouthReach, type Echo, type EchoMouthSpec } from '../echo/echo.ts'
import type { GlowWell } from '../game/glow-well.ts'
import { type LaunchStrip,
  PENDULUM,
  pendulumAt,
  pendulumBob,
  pendulumDirection,
  pendulumDropPoints,
  pendulumFramesToRelease,
  pendulumLaunchesRight,
  pendulumOverlaps,
  type Pendulum,
  type ThrowStrip,
} from '../game/pendulum.ts'
import { ECHO_LAMP_RELIGHT_F, echoRoomAtColumn, lampBox, lampsLitWhileRelighting, roomLamps, type EchoPicture, type EchoRoomRule, type JumpStrip, type LevelSign, type LureCue, type SignKey } from '../game/echo-rooms.ts'
import type { ArtKit, ChainRun, EchoSpot, GateGuide, HarbourKit, MeadowKit, PrismKit, ShipBuild, Stamp, TileRegion, WaterWheel } from '../levels/art-kit.ts'
import { wayIsClear } from '../levels/guarded-way.ts'
import { chaserTarget, DREAM_EATER_RING_F, gullAtHome, ROYAL_CHASER_TURN_F, type Enemy } from '../game/enemies.ts'
import { ghostFrameAt, ghostFrameIndexAt, type GhostTrace } from '../game/ghost.ts'
import type { NimbusField } from '../game/nimbus.ts'
import { cargoGives, type Cargo, type CargoSpec } from '../game/cargo.ts'
import { gullSeaLine, signalLitF, type GullPlunge } from '../game/harbour-watch.ts'
import { drawFerry, drawFerryHull, type FerryLook } from './ferry-draw.ts'
import { gateCreep, gateHangs, pressBox, sluiceGates, type SluiceGate } from './gate-warning.ts'
export { GATE_CREEP_PX, gateCreep, gateHangs, sluiceGates, type SluiceGate } from './gate-warning.ts'
import { GATE_FACE_GAP, GATE_FACE_PAD, GATE_FACE_W, gateFaceLooks, gateFacesBox, type GateFaceLook, type GateFacesBox } from './gate-lamp-faces.ts'
import { CRATE_CRAB_REACH_PX, CRATE_CRAB_WINDUP_F } from '../game/enemies.ts'
import type { Mushroom, PowerTier } from '../game/power.ts'
import {
  pistonCycleT,
  pistonExtension,
  pistonMove,
  pistonWarning,
  windmillAngle,
  windmillTreadBox,
  PISTON_CYCLE_F,
  PISTON_HALF_F,
  PISTON_WARN_F,
  WINDMILL_TREADS,
  type Prop,
  type PropField,
} from '../game/props.ts'
import { beetleReach, DOOR_H, gateBent, gateCued, switchNudged, switchOf, switchPressed, type Door, type EchoSwitch, type GateCue, type SwitchField } from '../game/switches.ts'
import type { RelicCoinField } from '../game/relic-coins.ts'
import { SWITCH_TIMED_DOOR_OPEN_F, timedDoorOpen, type TimedDoor } from '../game/timed-door.ts'
import type { KeeperClockView, KeeperLook } from '../game/sim.ts'
import { KeeperPainter } from './keeper-draw.ts'
import { CONVEYOR_PIP_SPEED_PX_F, FAN_CLOCK, eelPhase, eelStretchCells, fanTravel, findForceZones, type ForceZone, flowDirection, type FanClock } from '../game/forces.ts'
import type { OxView } from '../boss/ox.ts'
import { drawOx, drawOxHint, drawOxLamps } from './ox-draw.ts'
import type { ClockmakerDraw } from '../boss/clockmaker-joined.ts'
import { drawClockmaker, drawClockmakerFloor, type ClockmakerLook } from './clockmaker-draw.ts'
import { movingWallX, type MovingWall } from '../game/walls.ts'
import { PLAYER_W, SMALL_W, SPRINT_MAX, TILE, WALK_MAX } from '../physics/constants.ts'
import type { PlayerState } from '../physics/player.ts'
import {
  CHECKPOINT,
  CHECKPOINT_AT_HEIGHT,
  DREAM_EATER,
  CHASER_BOT,
  CONVEYOR_LEFT,
  CONVEYOR_RIGHT,
  CRATE_CRAB,
  DOOR,
  ECHO_SWITCH,
  FAN_LEFT,
  FAN_RIGHT,
  FLOW_LEFT,
  FLOW_RIGHT,
  GEAR_GOOMBA,
  GLOW_BAT,
  GOAL,
  GUST_WING,
  HINT_STONE,
  HOOK_GULL,
  HOOK_GULL_ON_NET,
  LATCHED_DOOR,
  MIRROR_SLIME,
  ROYAL_BEETLE,
  ROYAL_CHASER,
  MOVING_WALL,
  NIMBUS,
  PISTON,
  PISTON_PHASE_1,
  PISTON_PHASE_2,
  PISTON_PHASE_3,
  QUESTION,
  RELIC_COIN,
  SAW_BLADE,
  SECRET_SWITCH,
  SIGN,
  SPAWN,
  SPARK_EEL,
  SPIKE_BEETLE,
  STEAM_TURTLE,
  SWITCH_TIMED_DOOR,
  TIMED_DOOR,
  TIMED_DOOR_PHASE_1,
  TIMED_DOOR_PHASE_2,
  TIMED_DOOR_PHASE_3,
  UPDRAFT,
  WATER,
  WIND_LEFT,
  WIND_RIGHT,
  WINDMILL,
  findEnemySpawns,
  isOneWay,
  isRigging,
  isSolid,
  tileAt,
  type TileMap,
} from '../physics/tilemap.ts'
import { CATALOGUE, animation } from './art/catalogue.ts'
import { FONT, GLYPH_GAP, GLYPH_H, GLYPH_W, textWidth } from './art/font.ts'
import { paintGuardedWay, paintWayPicture, wayBounds, type WayBounds } from './art/hatch.ts'
import { ECHO_KEYS, RING_SIZE, SPAWN_RING_RADII, ghostMask, litSegments, spawnRingMask } from './art/fx.ts'
import { CLEAR, flipMask, type Keys, type Mask } from './art/mask.ts'
import { flagCeilingBottom, isSuperFlag } from './super-flag.ts'
import { PILE_WATERLINE, BUOY_H, BUOY_LAMP, BUOY_W, FLAG_FRAMES, FLAG_W, SLING_H, SWITCH_PLATE_H, SWITCH_PLATE_W, buoyColour, buoyMask, cargoGrid, flagColour, flagMask, harbourColours, harbourGrid, harbourSwitchColour, harbourSwitchMask, isHarbour, sailGrid } from './art/harbour.ts'
import { SAIL_FRAMES } from './art/harbour-ship.ts'
import {
  BLAST_F, DEPART_ANIM_H, DEPART_BAND_H, DEPART_STILL, DEPART_W, PUFF_F, PUFF_LIFE_F, PUFF_SIZE, PUFF_STEPS, SHIP_FIT,
  blastAge, departAt, lampLit, puffMask, puffThere, shipReady,
} from './art/departure.ts'
import { hash, type KitGrid, NO_PAD, type Pad } from './art/kit-grid.ts'
import { BELL_H, BELL_W, bellInk, stampLook } from './art/mill.ts'
import {
  PINWHEEL_FRAMES,
  PINWHEEL_SIZE,
  COG_FRAMES,
  FALL_PERIOD,
  WHEEL_FRAMES,
  WHEEL_R,
  WHEEL_SIZE,
  chainPath,
  cogInk,
  meadowColours,
  meadowGrid,
  pinwheelColour,
  pinwheelHub,
  pinwheelMask,
  waterWheelInk,
  waterfallGrid,
} from './art/meadow.ts'
import { DIAL_STEPS, DIAL_STEP_F, dialHandInk } from './art/vault.ts'
import { CROWN_INK, CROWN_PAINT, CROWN_TERRAIN, DUSK_LIGHT, DUSK_WATER, HARBOUR_PAINT, HARBOUR_TERRAIN, INK, isThirteenthPalette, MEADOW_PAINT, MEADOW_TERRAIN, TEMPEST_PAINT, PRISM_PAINT, PRISM_TERRAIN, TEMPEST_TERRAIN, THIRTEENTH_PAINT, THIRTEENTH_TERRAIN, type InkName, type Palette } from './art/palette.ts'
import { isPrism, paintRim, prismColours, prismEnemyGlow, prismGrid, prismLights, prismSuperSign, prismWarmWell, type PrismLight } from './art/prism.ts'
import { PIP_SMALL, PIP_SUPER, type PipPose } from './art/pip.ts'
import {
  PISTON_LEGS_MAX,
  PISTON_LEGS_MIN,
  PISTON_ROTOR_BLADE,
  PISTON_ROTOR_DROP,
  PISTON_ROTOR_SWEEP_X,
  PISTON_WINDOW_X,
  PISTON_WINDOW_Y,
  WINDMILL_SPIN_FRAMES,
} from './art/props.ts'
import { crownColours, crownGrid, isCrown } from './art/crown.ts'
import { isThirteenth, thirteenthColours, thirteenthGrid } from './art/thirteenth.ts'
import { LAMP_GLASS, LAMP_H, LAMP_W } from './art/crown-machines.ts'
import { isTempest, tempestColours, tempestGrid } from './art/tempest.ts'
import { tileMask, tileShape } from './art/tiles.ts'
import { bake, paint, type Baked } from './atlas.ts'
import type { NearMill } from './background.ts'
import { overlayOrigin, spriteOrigin } from './anchor.ts'
import { VIEW_H } from './camera.ts'
import { COIN_CUE_F, ECHO_REFUSED_F, FLAG_GREW_F, isAirTouchLine, Juice, LIFT_SPENT_F, NIMBUS_CUE_F, SECRET_FLASH_F, SECRET_FOUND_F, nimbusGlideText } from './juice.ts'
import { clearOfLeapBoards, drawLeapBoard, LEAP_BOARD_W, type LeapBoardArt, type LeapBoardSpec } from './leap-board.ts'
import { drawPassBoard, PASS_BOARD_W, type PassBoardSpec } from './pass-board.ts'
import { drawLeapStepSign, leapStepSignBox, type LeapStepSignArt } from './leap-step-sign.ts'
import { drawStompSign, stompSignBox, type StompSignArt } from './stomp-sign.ts'
import { drawLeadSign, leadSignBox, type LeadSignArt } from './lead-sign.ts'
import { keyLayout, type KeyLayout } from './sign-keycap.ts'
import { drawPlates, PLATE_CABLE_FLASH_F } from './plate-draw.ts'
import { drawHoleLamp, holeLampLight, type HoleLampSpec } from './hole-lamps.ts'
import { drawDoorWires } from './door-wire.ts'
import { drawCaseFrame, drawCasePane, type GlassCase } from './glass-case.ts'
import { drawRoomPicturesBehind, drawRoomPicturesOver, type PictureView, type RoomPicture } from './room-pictures.ts'
import { BeetleFold } from './beetle-fold.ts'
import { chaserGazeY } from './chaser-gaze.ts'
import { CHASER_EYES_FLASH_F } from './chaser-flash.ts'
import { drawPictureArrow } from './picture-arrow.ts'
import { DOOR_BOARD_W, RoomArt } from './closing-draw.ts'
import { drawCrystalWall, drawWallPosts } from './wall-draw.ts'
import { ceilingOver, drawWeightLift } from './weight-lift.ts'
import { drawRope } from './rope.ts'
import { drawBeltBoard } from './belt-board.ts'
import { BLINK, BODY, CROWN_WIRE_DIM, CrownArt } from './crown-draw.ts'
import { ThirteenthArt } from './thirteenth-draw.ts'
import { liveLamp } from './crown-machines.ts'
import { chaserLookOf } from './crown-guards.ts'
import { TempestArt, drawRiseBoard, drawTempestForce, drawWindBoard, fanLook, windBoardBox } from './tempest-draw.ts'
import { drawStreamBoard } from './stream-board.ts'
import { drawThrownSign, thrownSignBox, type ThrownSignArt } from './thrown-sign.ts'
import { drawThrownStandSign, thrownStandSignBox, type ThrownStandSignArt } from './thrown-stand-sign.ts'
import { drawRideOverBoard, RIDE_BOARD_H, RIDE_BOARD_POST, RIDE_BOARD_W } from './ride-board.ts'
import { SawPictures, plainSaw } from './saw-picture.ts'
import { ECHO_SINK, PIP_SINK, drawRipple, sinkOf, surfaceAt, type RippleInks } from './tempest-afloat.ts'
import { relicFoundOf } from '../levels/completion.ts'
import { MACHINE_TILES, TEMPEST_PULL } from './tempest-machines.ts'
import { paintBeltPull } from './belt-pull.ts'
import { drawCoinFlight, drawSeedLink, drawTreasure, drawWellGate, drawWellGold, drawWellLight, paintGlowSeed } from './well-draw.ts'
import { SHATTER_F, TRIP_F, tripShare, warpHintText, type WarpFx } from './warp-fx.ts'
import { artCanvas } from './art-store.ts'

/** The lamps of a room that is not the current one: every ghost home (a room left behind or not reached). */
const NO_LAMP_GHOSTS: readonly ('home' | 'carried' | 'out')[] = []

/**
 * Everything the world painter reads from a frame. `RenderState` adds the shell's own fields (the
 * menu, the run timer), so the painter can also be driven by a preview's opening state.
 */
/**
 * The run ghost's own tint. Deliberately not the Echo's cyan: the Echo already owns that colour, and
 * a copy that reads as the Echo — or as Pip — breaks the self-copy rule in the design guide. Warm
 * brass keeps it legible against the sky and unmistakably a recording.
 */
const RUN_GHOST_KEYS: Keys = {
  e: 'steelDeep',
  r: 'cream',
  c: 'brassLight',
  k: 'brassDark',
  w: 'white',
}

/** The alpha a recorded ghost is drawn at, so it never reads as the live player. */
const RUN_GHOST_ALPHA = 0.55

/** One recorded run drawn beside the live attempt, and the name tag it carries. */
export interface GhostView {
  readonly trace: GhostTrace
  readonly label: string
}

/** The Echo Goggles badge's screen position: top-left, clear of the HUD-free play area's edges. */
const GOGGLES_BADGE_X = 4
const GOGGLES_BADGE_Y = 4
/** The Echo-limit badge's screen position: top-left, the same corner as the goggles badge. */
const ECHO_BADGE_X = 4
const ECHO_BADGE_Y = 4

/** The launch arrow's pixels in the strip's middle: [x, y, isHead] from its top-left, built once. */
/** True when a floor picture at (x0, floorY) `w` wide meets the view: the worn strip and its arrow above it. */
function pictureInView(view: PictureView, x0: number, w: number, floorY: number): boolean {
  return x0 + w + 2 > view.x && x0 - 2 < view.x + view.w && floorY + 2 > view.y && floorY - 24 < view.y + view.h
}

const THROW_ARROW: readonly (readonly [number, number, boolean])[] = (() => {
  const pixels = new Map<string, boolean>()
  for (let y = 0; y <= 8; y++) for (let x = 0; x <= 12; x++) if (x >= 12 - y) pixels.set(`${x},${y}`, true)
  for (let k = 0; k <= 5; k++) {
    for (const [x, y] of [[1 + k, 11 - k], [2 + k, 11 - k], [1 + k, 10 - k]] as const) {
      const key = `${x},${y}`
      if (!pixels.has(key)) pixels.set(key, false)
    }
  }
  return [...pixels.entries()].map(([key, head]) => {
    const [x, y] = key.split(',').map(Number) as [number, number]
    return [x, y, head] as const
  })
})()

export interface WorldState {
  readonly map: TileMap
  readonly player: PlayerState
  /** The player's position at the previous fixed step, blended with the current one by `alpha`. */
  readonly prevX: number
  readonly prevY: number
  readonly echoes: readonly Echo[]
  /**
   * World 3's warp as it looks: the rope to the ghost a warp would return Pip to, on the same predicate
   * the rule uses, the trip back, and the hint. Absent on every caller that predates the warp.
   */
  readonly warp?: WarpFx
  /** The level's glow wells. Absent or empty on every level without one. */
  readonly wells?: readonly GlowWell[]
  /** World 5's pendulums, by their `o`/`O` pivots. Absent on every level without one. */
  readonly pendulums?: readonly Pendulum[]
  readonly enemies: readonly Enemy[]
  readonly mushrooms: readonly Mushroom[]
  /** ? blocks already emptied, keyed "col,row". */
  readonly usedBlocks: ReadonlySet<string>
  readonly tick: number
  /** Blend factor between the last two fixed steps. */
  readonly alpha: number
  readonly power: PowerTier
  /** Invincibility frames left: Pip blinks while it runs. */
  readonly invuln: number
  /** The level grants the Echo Goggles (1-S alone): the badge is drawn while they are active. */
  readonly goggles?: boolean
  /**
   * World 5's Echo limit: how many Echoes the room has left, and the room's limit. Absent on every
   * level without the limit, and then no badge is drawn.
   */
  readonly echoesLeft?: number
  readonly echoLimit?: number
  /** World 5's per-room Echo rules: the rooms' signs are drawn in the world, and the corner shows lamps. */
  readonly echoRooms?: readonly EchoRoomRule[]
  /** A level's own sign boards (B-2): a picture and an optional keycap at its declared tile. Drawing only. */
  readonly signs?: readonly LevelSign[]
  /** A bumped switch's shut gate rattles in place (a 1 px shake and a brass bolt) instead of lifting (B-1). Drawing only. */
  readonly doorRattle?: boolean
  /** The cable flashes in the frame the gear is pressed and the gate opens (B-3), not when the gate shuts. Drawing only. */
  readonly gateFlashOnPress?: boolean
  /** A ghost with own speed leaves two or three speed lines behind it (B-3). Drawing only. */
  readonly echoSpeedLines?: boolean
  /** Frames left on the just-spent lamp's flash, and frames since a room restart's relight began (-1 = none). */
  readonly echoFlashF?: number
  readonly echoRelightF?: number
  /** The current room's first ghost-lamp state, shared by every lamp of the earlier rooms. */
  readonly lampGhost?: 'home' | 'carried' | 'out'
  /** Every lamp's state in the current room, in lamp order (one entry for a one-lamp room). */
  readonly lampGhosts?: readonly ('home' | 'carried' | 'out')[]
  /** The Echo each lamp of the current room gave when it went out, in lamp order: its life drives the gate face's blink. */
  readonly lampEchoes?: readonly (Echo | null)[]
  readonly echoRoom?: number
  /** The level's checkpoints (flags), in order: the rooms' enemies come back and the puff shows by the same room column. */
  readonly checkpoints?: readonly { readonly x: number }[]
  /** Switch-and-gate pairs declared by the level (`gateCues`): their cable, flash and `gate-shut` sound. */
  readonly gateCues?: readonly GateCue[]
  /** B-1's return puff: on only where the level declares it (`returnPuff`). Drawing only. */
  readonly returnPuff?: boolean
  /** The level's closed glass cases, drawn over the solid tiles that make them. */
  readonly glassCases?: readonly GlassCase[]
  /** The room's plain-look pictures beyond the tiles: floor rings, slime marks and plate wires. */
  readonly roomPictures?: readonly RoomPicture[]
  /** B-4's shoulder lamps: a small lamp on each stone shoulder showing the hole blade's beat. Drawing only. */
  readonly holeLamps?: readonly HoleLampSpec[]
  /** B-4's tall blade warning: a faint outline of the wheel while it warns (only where declared). Drawing only. */
  readonly sawWarningOutline?: boolean
  /** B-4's pale edge on the unlit cables. Drawing only. */
  readonly cableEdge?: boolean
  /** Tile regions drawn as a bright frame: an opening a reader must see as a passage (3b's window). */
  readonly openings?: readonly TileRegion[]
  /** The throw pictures beside each pivot: the worn strip, the ledge lip and its guide lights. */
  readonly throwStrips?: readonly ThrowStrip[]
  /** An in-room lure cue: a faint ghost outline at the Echo's stand spot and the Chaser's look-up mark. */
  readonly lureCue?: LureCue
  /** The crown's launch mark (5-4 step 5): the worn strip and arrow lit while the run can start. Drawing only. */
  readonly launchStrips?: readonly LaunchStrip[]
  /** The jump pictures for moving-Echo rooms: the worn strip on the floor and its one clear arrow. */
  readonly jumpStrips?: readonly JumpStrip[]
  /** The Royal Beetle's visible fold (5-4 3b's tunnel): a folded beetle is drawn shaking a few frames. Drawing only. */
  readonly beetleFold?: boolean
  /** 5-4's chaser gaze: lifted only onto a real deck, never into thick rock. Drawing only. */
  readonly gazeDeckOnly?: boolean
  /**
   * Display-only: the Royal Chaser's one-shot eye flash, the game steps of flash left for this enemy (0 for
   * none). Aged by the presentation step (`stepChaserFlash`), never by the draw, so it is frozen in pause.
   */
  readonly chaserFlash?: (enemy: Enemy) => number
  /** Display-only: the small blue light flying from a faded Echo back to its lamp (t 0..1). */
  readonly lampFly?: { readonly fromX: number; readonly fromY: number; readonly toX: number; readonly toY: number; readonly t: number }
  /** Display-only: the ghost Pip has just taken out of the lamp of room `room`, on his way to him (t 0..1). */
  readonly lampTake?: { readonly room: number; readonly t: number }
  /**
   * Display-only: where the ghost was when the Chaser caught Pip (or where it faded), shown for a few
   * seconds after the room restarts as a mark that fades out (t 0..1). Absent on every other room.
   */
  readonly echoMiss?: { readonly x: number; readonly y: number; readonly t: number }
  /**
   * Display-only: a pendulum bob touched an airborne Pip and only pushed him sideways (never lifted) —
   * the bob's centre, the way it was going (-1 left, 1 right) and t 0..1 over the cue's life. A flat
   * streak in the push's way and a short drop, dull; never a ring, never red, never a shake.
   */
  readonly bobPass?: { readonly x: number; readonly y: number; readonly dir: number; readonly t: number }
  /**
   * Display-only: the lamp hint applies — the room's lamp holds its ghost again and Pip has made no
   * progress for a few seconds: a bright pulsing ring is drawn round the current room's lit lamp.
   */
  readonly lampHint?: boolean
  /** Timed doors, drawn on the boxes the collision uses: a shut one a slab, an open one parted jambs. */
  readonly timedDoors?: readonly TimedDoor[]
  /** The Prism Keeper's round 3 clock: its dial, shutter and wire. Absent on every other room. */
  readonly keeperClock?: KeeperClockView
  /** The Prism Keeper's pose and moment. Absent in every other room. */
  readonly keeperLook?: KeeperLook
  /** Moving walls, drawn at the frame's position along their tracks. */
  readonly walls?: readonly MovingWall[]
  readonly checkpointClaimed: boolean
  /** The last claimed respawn point's x — every flag at or left of it draws claimed, and a flag
   * further right stays open until it is reached. */
  readonly respawnX: number
  /** The midpoint flag that grants Super, as the simulation placed it. Optional: previews may omit it. */
  readonly superCheckpoint?: { readonly x: number; readonly y: number } | null
  /**
   * True once this run has touched the level's secret switch: it draws sunk and stays so. Drawing
   * only — the latch is the simulation's `secretSwitchTouched`. Absent on previews and before a touch.
   */
  readonly secretSwitchDown?: boolean
  /** Pip's pose, from the shell's animator. */
  readonly pose: PipPose
  readonly poseFrame: number
  readonly facing: -1 | 1
  /** Echo switches and the doors they hold open. Drawn from these boxes, never re-derived from tiles. */
  readonly switches: SwitchField
  /** Nimbus, the companion mount: where it waits, whether Pip rides it, and whether it has fled. */
  readonly nimbus: NimbusField
  /** Pistons and windmills, placed by the sim at load. Their state is a pure function of `frames`. */
  readonly props: PropField
  /** The level's Relic Coins, so a collected coin is not drawn. Optional: previews may omit it. */
  readonly relicCoins?: RelicCoinField
  /**
   * How many of the level's Relic Coins the save already records (an earlier run counts too). The
   * coin cue shows the larger of this and this run's count, so it agrees with the level selection.
   */
  readonly relicFound?: number
  /**
   * The simulation's own frame count. A prop's extension and angle are derived from it, so the
   * drawn prop and the box `pistonSolid` tests read the same clock — `tick` advances per rendered
   * frame and would drift from the fixed step.
   */
  readonly frames: number
  /** The room's fan clock when a boss owns one (the Stormwright's wind); absent is the level clock, `FAN_CLOCK`. */
  readonly fanClock?: FanClock
  /** True when the room's belt arrows show the outward way this frame (the Stormwright's round 2). */
  readonly beltsFlipped?: boolean
  /** True when the boss has the room's belts stopped this frame. */
  readonly beltsStopped?: boolean
  /** The Stormwright's wind fight in plain shapes: generators, lids, lever, lamps and face. Absent on every other room. */
  readonly ox?: OxView
  /** The Clockmaker's joined fight in plain shapes: figure, dial, key, tool, warnings and outline. Absent on every other room. */
  readonly clockmaker?: ClockmakerDraw
  /** The level's duct mouths (`SimRules.echoMouths`): the gold mouth box reads the same reach rule. */
  readonly echoMouths?: readonly EchoMouthSpec[]
  /** The frame a boss's pendulum swings on (the Clockmaker's room 3 clock); absent is the level clock. */
  readonly pendulumFrame?: number
  /** The level's moving cargo, as the sim holds it. */
  readonly cargo?: readonly Cargo[]
  /**
   * The cargo's own blend between its last two places, 1 while the world is held still. Pip's previous
   * place is reset on a held step and the cargo's is the sim's, so `alpha` would slide it back and forth
   * under him there. Absent means `alpha`.
   */
  readonly cargoAlpha?: number
  /**
   * The recorded runs drawn beside the live attempt, each with its name tag. Empty or absent when
   * none is switched on — that is what "all off" means, so nothing needs a separate flag. Indexed
   * by `frames`, never `tick`, for the same reason as the props above — a ghost that read the
   * rendered clock would drift from the run it is replaying.
   */
  readonly ghosts?: readonly GhostView[]
  /** The juice the loop is running. */
  readonly juice: Juice
  /** What the button that leaves an Echo is called on the input in hand; the Echo board shows it. */
  readonly echoKey?: string
  /** The same for the run key; the harbour's ride board shows it beside the Echo's. */
  readonly runKey?: string
  /** The same for jump, left and right; the FISTS hint shows them. */
  readonly jumpKey?: string
  readonly leftKey?: string
  readonly rightKey?: string
  /** The frame each of the level's bell buoys last rang on, -1 for a silent one. Absent: none has rung. */
  readonly buoysRungAt?: readonly number[]
  /** The rule that a Hook-Gull hovering at its place hurts (`SimRules.gullGuards`): it then shows that it does. */
  readonly gullGuards?: boolean
  /** Where the harbour's gull last dived into the sea. Absent: it has not. */
  readonly gullPlunge?: GullPlunge
  /**
   * Test-only: extra catalogue sprites drawn at fixed spots. The `?fixture=world1-new` scene fills it
   * with one of every new world-1 sprite, so the screenshot review and readability check can measure
   * art the shipped level does not place yet.
   */
  readonly fixture?: readonly FixtureSprite[]
  /**
   * The boss's own sprite list this frame, in level px (`BossStatus.sprites`). This list is what the
   * readability check measures, and it lets a boss draw more than one sprite (the Ferrier's hull,
   * hatch and bell, the FISTS board and body).
   */
  readonly bossSprites?: readonly FixtureSprite[]
  /**
   * True while the FISTS entrance plays: his name goes up on a ribbon over the top of the view. The
   * ribbon is drawn in view space, not world space, so it stays whole at 4:3.
   */
  readonly fistsEntrance?: boolean
  /** The ribbon that entrance hangs up; the Baron's when absent. */
  readonly ribbon?: string
  /** True while the boss's ending plays, with the fight over. */
  readonly bossShows?: boolean
  /** Where the view is while a boss shows himself far from Pip (`BossStatus.viewAt`), and how far it is over there. */
  readonly viewAt?: number
  readonly viewShare?: number
  /**
   * True when the level's goal flag must not be drawn (FISTS: the goal tile sits in the sky and its
   * pole would hang half in view at the ceiling). The tile still exists; only the drawing is hidden.
   */
  readonly hideGoal?: boolean
  /** How far the golden evening has come (`BossStatus.dusk`); absent means day. */
  readonly dusk?: number
  /** A line in level px that the view keeps in the picture (`Camera.update`). */
  readonly keepY?: number
  /** An x in level px that the view keeps in the picture to Pip's right (`Camera.update`). */
  readonly keepRight?: number
  /** A row's top in level px that the view eases up to so it is in the picture (`Camera.update`, `looks[].showRow`). */
  readonly keepTop?: number
  /** True when the look's row lies below the rest line and the view shifts down to it (`looks[].showRowDown`). */
  readonly keepTopDown?: boolean
  /** True when the view goes down to the look's row while Pip is in the air too (`looks[].inAir`). */
  readonly keepTopInAir?: boolean
  /** How near Pip may come to the left edge while `keepRight` holds the view over; absent keeps `CAMERA_KEEP_MARGIN_X`. */
  readonly keepRightMargin?: number
  /** True when the look in range holds the view's left edge at `keepRightMargin` on Pip (`looks[].holdMargin`). */
  readonly keepRightHold?: boolean
  /** How near Pip may come to the bottom edge while a look is in range (`looks[].bottomMargin`); absent keeps `CAMERA_MARGIN_Y`. */
  readonly keepBottomMargin?: number
}

/** One sprite the fixture scene draws at a fixed world position, its box matching the baked frame. */
export interface FixtureSprite {
  readonly name: string
  readonly x: number
  readonly y: number
  readonly w: number
  readonly h: number
  /** Frame index into the animation, 0 when absent. */
  readonly frame?: number
  /** True to draw the frame mirrored. */
  readonly flip?: boolean
  /** For a sprite drawn between two points (a FISTS chain arm): the other end, in level px. */
  readonly ax?: number
  readonly ay?: number
  /** As in `BossSprite`: its motion in the last step, whether it goes behind the level, and whether it is drawn last. */
  readonly dx?: number
  readonly behind?: boolean
  readonly front?: boolean
  /** How opaque it is drawn, 1 when absent. */
  readonly alpha?: number
}

/** Draw-ready frames for every animation, both facings. */
type Atlas = ReadonlyMap<string, Baked>

/** Resolve a baked catalogue frame — a prop painter's only route to the art. */
export type FrameLookup = (name: string, index: number, facing: -1 | 1) => HTMLCanvasElement

/** A prop tile's cell: its left edge, the floor it stands on, and a time-driven frame index. */
export interface PropCell {
  readonly x: number
  /** The y of the cell's bottom edge — a feet-anchored prop's last row. */
  readonly floor: number
  /** A frame index derived from the tick, so a waving prop needs no clock of its own. */
  readonly wave: number
  /** True for a sign board hung above its cell (`CrownKit.boardDy`): it stands on no legs, but hangs from its hooks. */
  readonly hung?: boolean
}

/** Paint one prop tile. The palette is the level's own, so a prop's inks follow its theme. */
export type PropPainter = (
  ctx: CanvasRenderingContext2D,
  cell: PropCell,
  frame: FrameLookup,
  state: WorldState,
  palette?: Palette,
) => void

/** The door the sim placed at this box, or undefined when the cell carries no door. */
function doorAt(state: WorldState, x: number, y: number): Door | undefined {
  for (const door of state.switches.doors) if (door.x === x && door.y === y) return door
  return undefined
}

/** The switch the sim placed at this box. */
function switchAt(state: WorldState, x: number, y: number): EchoSwitch | undefined {
  for (const sw of state.switches.switches) if (sw.x === x && sw.y === y) return sw
  return undefined
}

/**
 * True when this Echo switch is the nearest switch of a switch-started timed door (5-1's clock gate K): the
 * gear that starts a clock gate wears the clock face, so the gear and the clock gate read as one machine.
 * The same nearest-by-centre rule the sim's `stepSwitchTimedDoors` uses; drawing only.
 */
function clockGateSwitch(state: WorldState, sw: EchoSwitch): boolean {
  const doors = state.timedDoors
  if (doors === undefined) return false
  for (let i = 0; i < doors.length; i++) {
    const door = doors[i]!
    if (door.switched !== true) continue
    let nearest: EchoSwitch | null = null
    let best = Number.POSITIVE_INFINITY
    for (const s of state.switches.switches) {
      const d = Math.abs(s.x + s.w / 2 - (door.x + door.w / 2))
      if (d < best) {
        best = d
        nearest = s
      }
    }
    if (nearest === sw) return true
  }
  return false
}


/**
 * The piston or windmill the sim placed on this cell. The sim feet-anchors a prop, so its top-left
 * is the cell's bottom edge minus its own height; matching on that keeps the drawn prop and the sim
 * box the same rectangle, whichever prop size the level uses.
 */
function propAt(state: WorldState, cell: PropCell): Prop | undefined {
  for (const prop of state.props.props) {
    if (prop.x === cell.x && prop.y === cell.floor - prop.h) return prop
  }
  return undefined
}

/**
 * True when the tile directly under a prop's base is solid — the prop stands in the ground rather than
 * hanging in the air. A piston that does not is drawn hovering on its rotor base: a bare shoe in the air
 * reads as a base with nothing holding it up.
 */
function standsOnGround(state: WorldState, prop: Prop): boolean {
  const baseRow = Math.round((prop.y + prop.h) / TILE)
  const firstCol = Math.floor(prop.x / TILE)
  const lastCol = Math.floor((prop.x + prop.w - 1) / TILE)
  for (let col = firstCol; col <= lastCol; col++) {
    if (isSolid(tileAt(state.map, col, baseRow))) return true
  }
  return false
}

/** Prepared sign plates with a moved Echo key, per palette and key name (a moved key is a new picture). */
const SIGN_PLATE_PICTURES = new WeakMap<Palette, Map<string, HTMLCanvasElement>>()

/**
 * The sign plate carrying a live Echo key name, painted once through the art store so a lost picture
 * paints itself again from its recipe, which reads the key name it was made with.
 */
export function signPlatePicture(echoKey: string, palette: Palette, blank: HTMLCanvasElement): HTMLCanvasElement {
  let byKey = SIGN_PLATE_PICTURES.get(palette)
  if (byKey === undefined) {
    byKey = new Map()
    SIGN_PLATE_PICTURES.set(palette, byKey)
  }
  let img = byKey.get(echoKey)
  if (img !== undefined) return img
  const glyphs = [...echoKey].filter((ch) => FONT[ch] !== undefined)
  const textW = glyphs.length * (GLYPH_W + GLYPH_GAP) - GLYPH_GAP
  const plateW = Math.max(16, textW + 6)
  img = artCanvas(plateW, blank.height, (ctx) => {
    const left = Math.floor((plateW - blank.width) / 2)
    ctx.drawImage(blank, left, 0)
    if (plateW > blank.width) {
      const x = left + blank.width / 2 - Math.floor(plateW / 2)
      ctx.fillStyle = palette.outline
      ctx.fillRect(x, 1, plateW, 11)
      ctx.fillStyle = palette.pebble
      ctx.fillRect(x + 1, 2, plateW - 2, 9)
      ctx.fillStyle = palette.earthLight
      ctx.fillRect(x + 1, 3, plateW - 2, 7)
      ctx.fillStyle = palette.earthDark
      ctx.fillRect(x + 1, 10, plateW - 2, 1)
    }
    const gx = Math.floor((plateW - textW) / 2)
    ctx.fillStyle = palette.steel
    let cx = gx
    for (const ch of glyphs) {
      const glyph = FONT[ch]
      for (let r = 0; r < GLYPH_H; r++) {
        for (let c = 0; c < GLYPH_W; c++) if (glyph[r][c] !== '.') ctx.fillRect(cx + c, 3 + r, 1, 1)
      }
      cx += GLYPH_W + GLYPH_GAP
    }
  })
  byKey.set(echoKey, img)
  return img
}

/** The live key name stamped on a sign plate: the default C keeps the sign's own art. */
export function drawSignPlate(ctx: CanvasRenderingContext2D, cell: PropCell, frame: FrameLookup, echoKey: string, palette: Palette): number {
  if (echoKey === 'C') {
    const img = frame('sign', 0, 1)
    ctx.drawImage(img, cell.x, cell.floor - img.height)
    return img.height
  }
  const blank = frame('sign-blank', 0, 1)
  const img = signPlatePicture(echoKey, palette, blank)
  ctx.drawImage(img, cell.x + TILE / 2 - Math.floor(img.width / 2), cell.floor - img.height)
  return img.height
}

const DRAW_SIGN: PropPainter = (ctx, cell, frame, state, palette = INK) => {
  drawSignPlate(ctx, cell, frame, state.echoKey ?? DEFAULT_ECHO_KEY, palette)
}

/**
 * The hint stone: a stone with an amber diamond floating above it — the feature that introduces the
 * plate by being jumped at rather than by being walked past.
 *
 * The mark is its own sprite, never the `?` block's. Drawn as `qblock-full`, even translucent and
 * lifted, it read as the object it introduces: the operator learned "? shows help" from the stone,
 * then jumped at a real `?` block expecting help and reported "the second ? does not show
 * anything". A diamond cannot be mistaken for a block.
 */
const DRAW_HINT_STONE: PropPainter = (ctx, cell, frame, state, palette = INK) => {
  const stoneH = drawSignPlate(ctx, cell, frame, state.echoKey ?? DEFAULT_ECHO_KEY, palette)
  const mark = frame('hint-mark', 0, 1)
  ctx.drawImage(mark, cell.x, cell.floor - stoneH - mark.height)
}

/**
 * Break a line into the fewest lines that fit `maxW` pixels: at spaces, and inside a word only when
 * the word alone is wider than the line (a long key name like BACKSPACE).
 */
/** Break a key name into the fewest lines that fit `maxTextW` pixels, inside a word when it must. */
/** One board keycap's geometry: its lines, size, and where the face, side strip and glyphs sit. */
export interface BoardCapLayout {
  readonly lines: readonly string[]
  readonly keyW: number
  readonly capH: number
  readonly ky: number
  readonly faceH: number
  readonly sideY: number
  readonly sideH: number
  readonly textYs: readonly number[]
}

/**
 * Lay out a board's keycap for `key`: today's 17 px cap and pixels for the default key, growing taller
 * and wrapping inside `maxTextW` for a long name. `bottomLimit` is the rim's bottom edge (exclusive):
 * the Echo board's floor, or the cap's own bottom on the warp board.
 */
export function boardCapLayout(key: string, maxTextW: number, pressed: boolean, topY: number, bottomLimit: number): BoardCapLayout {
  const lines = wrapKeyLines(key, maxTextW)
  const textW = Math.max(...lines.map((l) => textWidth(l)))
  const keyW = Math.max(17, textW + 8)
  const capH = 17 + (lines.length - 1) * 8
  const ky = topY + (pressed ? 2 : 0)
  const faceH = capH - 5
  const sideY = ky + capH - 4
  const sideH = Math.max(1, bottomLimit - 1 - sideY)
  const textH = lines.length * 7 + (lines.length - 1)
  const start = ky + 1 + Math.ceil((faceH - textH) / 2)
  const textYs = lines.map((_, i) => start + i * 8)
  return { lines, keyW, capH, ky, faceH, sideY, sideH, textYs }
}

export function wrapKeyLines(key: string, maxTextW: number): string[] {
  const lines: string[] = []
  let line = ''
  for (const ch of key) {
    if (line !== '' && textWidth(line + ch) > maxTextW) {
      lines.push(line)
      line = ch
    } else line += ch
  }
  if (line !== '' || lines.length === 0) lines.push(line)
  return lines
}

export function wrapPixelText(text: string, maxW: number): string[] {
  const lines: string[] = []
  let line = ''
  for (const word of text.split(' ')) {
    const candidate = line === '' ? word : `${line} ${word}`
    if (textWidth(candidate) <= maxW) {
      line = candidate
      continue
    }
    if (line !== '') {
      lines.push(line)
      line = ''
    }
    if (textWidth(word) <= maxW) {
      line = word
      continue
    }
    let part = ''
    for (const ch of word) {
      if (part !== '' && textWidth(part + ch) > maxW) {
        lines.push(part)
        part = ch
      } else part += ch
    }
    line = part
  }
  if (line !== '' || lines.length === 0) lines.push(line)
  return lines
}

/**
 * Per flag, not one shared bit: with several respawn points, claiming the early one must not make
 * the midpoint flag look armed before it can respawn Pip.
 */
function flagClaimed(state: WorldState, x: number): boolean {
  return state.checkpointClaimed && x <= state.respawnX
}

/** The shared pennant's foot rows (the last rows of its 48-row mask), drawn at the floor on a short pole. */
const PENNANT_FOOT = 3

const DRAW_CHECKPOINT: PropPainter = (ctx, cell, frame, state) => {
  const claimed = flagClaimed(state, cell.x)
  // The flag that makes Pip big is the same pennant with the ? block's mushroom baked in place of
  // the pole knob; the other flags keep the plain pennant.
  const superFlag = isSuperFlag(state, cell.x, cell.floor - TILE)
  const name = superFlag
    ? claimed
      ? 'checkpoint-super-claimed'
      : 'checkpoint-super-open'
    : claimed
      ? 'checkpoint-claimed'
      : 'checkpoint-open'
  const img = frame(name, cell.wave, 1)
  if (!superFlag) {
    ctx.drawImage(img, cell.x, cell.floor - img.height)
    return
  }
  // A ceiling right over the pole top shortens the pole so the mushroom sits below it; the cloth
  // moves down with the top, and the foot stays on the floor.
  const ceiling = flagCeilingBottom(state.map, cell.x, cell.floor - img.height)
  const total = ceiling === null ? img.height : Math.min(img.height, cell.floor - ceiling)
  if (total >= img.height) {
    ctx.drawImage(img, cell.x, cell.floor - img.height)
    return
  }
  ctx.drawImage(img, 0, 0, img.width, total - PENNANT_FOOT, cell.x, cell.floor - total, img.width, total - PENNANT_FOOT)
  ctx.drawImage(img, 0, img.height - PENNANT_FOOT, img.width, PENNANT_FOOT, cell.x, cell.floor - PENNANT_FOOT, img.width, PENNANT_FOOT)
}

const DRAW_GOAL: PropPainter = (ctx, cell, frame) => {
  const img = frame('goal-flag', cell.wave, 1)
  ctx.drawImage(img, cell.x, cell.floor - img.height)
}

/** A box that touches nothing, for asking a switch whether an Echo alone presses it. */
const NOBODY = { x: -1e6, y: -1e6, w: 0, h: 0 } as const
/** How bright an idle switch plate reads — the art ships one frame, so lit-versus-idle is the alpha. */
const SWITCH_IDLE_ALPHA = 0.8
/** How far a pressed plate sinks into the floor: the plate keeps its footprint and loses this height. */
export const SWITCH_SINK_PX = 4
/**
 * How far a switch jumps, and its gate lifts, when something bumps it without pressing it
 * (`switchNudged`: a folded Royal Beetle, or a Royal Chaser rolling over the plate).
 */
export const SWITCH_NUDGE_PX = 2
export const DOOR_NUDGE_PX = 4
/**
 * Frames of the one-shot flash round a Royal Chaser the moment his eyes turn Echo blue (5-4's 3b hall:
 * the moment both lamps go dark and he starts following the ghost). The blue eyes then stay as long as the
 * rule keeps him on the ghost; the flash comes once. Drawing only. The state and its step live in
 * `chaser-flash.ts`; the painter reads the frames left from the state it is given.
 */
export { CHASER_EYES_FLASH_F } from './chaser-flash.ts'
/** Where the flash's sparks sit round the Chaser's centre, as shares of the ring's spread (hoisted: no per-draw array). */
const CHASER_FLASH_SPARKS: readonly (readonly [number, number])[] = [[-13, -9], [12, -10], [-14, 8], [13, 8], [0, -14]]
/** B-3's beltStands sign: the belt's brass marks and the white dotted line from Pip up to the Echo, as px in its 36 x 20 picture (hoisted: no per-draw array). */
const BELT_STANDS_MARKS: readonly number[] = [12, 15, 18, 21]
const BELT_STANDS_DOTS: readonly (readonly [number, number])[] = [[10, 9], [13, 8], [16, 7], [19, 6], [22, 5], [24, 4]]
/** B-3's beltRuns sign: the belt's brass marks. */
const BELT_RUNS_MARKS: readonly number[] = [10, 13, 16, 19, 22]
/** B-3's speed lines behind a ghost with its own speed: [dy, length] px, the rim first and then the shorter cream core (hoisted: no per-draw array). */
const ECHO_SPEED_RIM_LINES: readonly (readonly [number, number])[] = [[2, 5], [6, 7], [10, 4]]
const ECHO_SPEED_CORE_LINES: readonly (readonly [number, number])[] = [[2, 3], [6, 4], [10, 2]]
/** How far a Royal Beetle's back rises on its legs when it stretches up at a switch. */
export const BEETLE_STRETCH_PX = 5
/** The rows of legs at the bottom of his walking frame. */
const BEETLE_LEGS_PX = 6

/**
 * The Echo switch: a plate you stand on, and it visibly goes down while Pip or an Echo stands on it.
 * Two cues fire on the same frame — the plate sinks `SWITCH_SINK_PX` and it stops being dimmed — so
 * the cause and the door's response are readable in one frame rather than inferred from a colour.
 * Pressed is the same `switchPressed` read the sim steps the door from, so the plate cannot show
 * pressed while the door it holds stays shut.
 */
const DRAW_ECHO_SWITCH: PropPainter = (ctx, cell, frame, state) => {
  const sw = switchAt(state, cell.x, cell.floor - TILE)
  const pressed = sw !== undefined && switchPressed(sw, pressBox(state.player), state.echoes, state.enemies, state.echoRooms !== undefined)
  const nudged = sw !== undefined && !pressed && switchNudged(sw, state.enemies)
  const img = frame('echo-switch', 0, 1)
  const x = sw?.x ?? cell.x
  const y = sw?.y ?? cell.floor - TILE
  ctx.globalAlpha = pressed || nudged ? 1 : SWITCH_IDLE_ALPHA
  if (pressed || nudged) {
    const sink = pressed ? SWITCH_SINK_PX : SWITCH_NUDGE_PX
    const sunk = img.height - sink
    ctx.drawImage(img, 0, 0, img.width, sunk, x, y + sink, img.width, sunk)
  } else {
    ctx.drawImage(img, x, nudged ? y - SWITCH_NUDGE_PX : y)
  }
  ctx.globalAlpha = 1
}

/** The width of each jamb a held door leaves standing. The gap between them is the opening. */
export const DOOR_JAMB_PX = 3

/**
 * The Echo door: drawn on exactly the box `closedDoors` hands the player's collision, so the wall a
 * player walks into and the wall they see are the same rectangle.
 *
 * Held, the door PARTS: two full-alpha jambs at the edges with a clear gap between them, so the
 * doorway is something you can see through rather than a faded copy of a shut door. The earlier read
 * was the same sprite at 25 % alpha, which the operator could not tell from a door that had not
 * moved — "only the doors or not working, or i dont understand them".
 */
const DRAW_ECHO_DOOR: PropPainter = (ctx, cell, frame, state, palette = INK) => {
  const door = doorAt(state, cell.x, cell.floor - DOOR_H)
  const x = door?.x ?? cell.x
  const y = door?.y ?? cell.floor - DOOR_H
  // Three Echo doors side by side in a floor (the same y, the same height, flush) are one hatch:
  // the leftmost door draws the 48 x 48 hatch, shut or open, and the others draw nothing.
  if (door !== undefined) {
    const doors = state.switches.doors
    let left = door
    let count = 1
    for (let moved = true; moved; ) {
      moved = false
      for (let i = 0; i < doors.length; i++) {
        const o = doors[i]
        if (o.y !== left.y || o.h !== left.h) continue
        if (o.x + o.w === left.x) {
          left = o
          count += 1
          moved = true
        }
      }
    }
    for (let moved = true; moved; ) {
      moved = false
      for (let i = 0; i < doors.length; i++) {
        const o = doors[i]
        if (o.y !== left.y || o.h !== left.h) continue
        if (o.x === left.x + count * o.w) {
          count += 1
          moved = true
        }
      }
    }
    if (count === 3) {
      if (door !== left) return
      const hatch = frame(door.open ? 'hatch-open' : 'hatch-shut', 0, 1)
      ctx.drawImage(hatch, left.x, door.y)
      // The leaf sinks into the open hatch through the last second of the Echo that holds it.
      const creep = door.open ? Math.min(hatch.height, gateCreep(state, left)) : 0
      if (creep > 0) ctx.drawImage(frame('hatch-shut', 0, 1), 0, 0, hatch.width, creep, left.x, door.y, hatch.width, creep)
      return
    }
  }
  const img = frame('echo-door', 0, 1)
  if (door?.open !== true) {
    // A bumped or rolled-over switch lifts its gate a few pixels and lets it fall back; the collision
    // stays shut, so it is a hint and no way through. A level that declares `doorRattle` (B-1) rattles
    // it in place instead, as the Crown look's gate does: a 1 px shake either side and a brass bolt at
    // its foot, so no gap opens under the leaf.
    const sw = door === undefined ? null : switchOf(state.switches, door)
    const bumped = sw !== null && switchNudged(sw, state.enemies)
    if (bumped && state.doorRattle === true) {
      const shake = state.juice.reducedMotion ? 1 : Math.floor(state.frames / 2) % 2 === 0 ? 1 : -1
      ctx.drawImage(img, x + shake, y)
      // The brass bolt at the foot: the gate is held, not opened.
      const rect = (colour: string, rx: number, ry: number, w: number, h: number): void => {
        ctx.fillStyle = colour
        ctx.fillRect(rx, ry, w, h)
      }
      rect(palette.outline, x + 4, y + 40, 8, 1)
      rect(palette.outline, x + 4, y + 47, 8, 1)
      rect(palette.brass, x + 4, y + 41, 8, 6)
      rect(palette.brassLight, x + 4, y + 41, 8, 2)
      rect(palette.brassDark, x + 4, y + 45, 8, 2)
      rect(palette.outline, x + 7, y + 43, 2, 3)
      return
    }
    const lift = bumped ? DOOR_NUDGE_PX : 0
    ctx.drawImage(img, x, y - lift)
    return
  }
  const jamb = Math.min(DOOR_JAMB_PX, Math.floor(img.width / 2))
  ctx.drawImage(img, 0, 0, jamb, img.height, x, y, jamb, img.height)
  ctx.drawImage(img, img.width - jamb, 0, jamb, img.height, x + img.width - jamb, y, jamb, img.height)
  // The leaf sinks into the open doorway through the last second of the Echo that holds it.
  const creep = Math.min(img.height, gateCreep(state, door))
  if (creep > 0) ctx.drawImage(img, 0, 0, img.width, creep, x, y, img.width, creep)
}

/**
 * A moving wall: drawn once per track, from its first `j` cell, on the 16×128 box the collision uses
 * at this frame, with a post at each end of the track. The other cells of the track draw nothing.
 */
const DRAW_MOVING_WALL: PropPainter = (ctx, cell, _frame, state) => {
  const walls = state.walls
  if (walls === undefined) return
  for (const wall of walls) {
    if (wall.minX !== cell.x || wall.y + wall.h !== cell.floor) continue
    drawWallPosts(ctx, wall)
    drawCrystalWall(ctx, wall, Math.round(movingWallX(wall, state.frames)))
  }
}

/** How far the secret switch sinks into its cell once touched: it stays down for the rest of the run. */
export const SECRET_SWITCH_SINK_PX = 6

/**
 * The secret switch: the brass plate that unlocks the secret level. It latches on contact and stays
 * down: the first touch of a run sinks it by `SECRET_SWITCH_SINK_PX` (the top of the plate slides
 * into the floor, its foot clipped) and a short golden flash plays round it — the flash still plays
 * under reduced motion, since it is the switch's own answer and not motion decoration. Both are
 * drawing only; the latch and the save are the simulation's and the shell's.
 */
const DRAW_SECRET_SWITCH: PropPainter = (ctx, cell, frame, state, palette = INK) => {
  const img = frame('secret-switch', 0, 1)
  const top = cell.floor - TILE
  if (state.secretSwitchDown === true) {
    const sunk = img.height - SECRET_SWITCH_SINK_PX
    ctx.drawImage(img, 0, 0, img.width, sunk, cell.x, top + SECRET_SWITCH_SINK_PX, img.width, sunk)
  } else {
    ctx.drawImage(img, cell.x, top)
  }
  const flash = state.juice.secretFlash
  if (flash > 0) {
    // A golden flash: a white core and four growing rays out from the plate's centre, fading as the
    // frames run out. Drawn the same way under reduced motion.
    const t = 1 - flash / SECRET_FLASH_F
    const cx = cell.x + TILE / 2
    const cy = top + TILE / 2
    const reach = 3 + t * 10
    ctx.globalAlpha = Math.max(0, 1 - t)
    ctx.fillStyle = palette.brassLight
    for (let i = 1; i <= Math.round(reach); i++) {
      ctx.fillRect(Math.round(cx + i * 1.15) - 1, cy - 1, 2, 2)
      ctx.fillRect(Math.round(cx - i * 1.15) - 1, cy - 1, 2, 2)
      ctx.fillRect(cx - 1, Math.round(cy - i * 0.8) - 1, 2, 2)
      ctx.fillRect(cx - 1, Math.round(cy + i * 0.8) - 1, 2, 2)
    }
    ctx.fillStyle = palette.white
    ctx.globalAlpha = Math.max(0, (1 - t) * 0.95)
    const core = Math.max(1, Math.round(4 - t * 3))
    ctx.fillRect(Math.round(cx - core), Math.round(cy - core), core * 2, core * 2)
    ctx.globalAlpha = 1
  }
}

/** A Relic Coin: a brass diamond that bobs a pixel; it vanishes once the sim has collected it. */
const COIN_SIZE = 10
const DRAW_RELIC_COIN: PropPainter = (ctx, cell, _frame, state, palette = INK) => {
  const coin = state.relicCoins?.coins.find((c) => c.x === cell.x && c.y === cell.floor - TILE)
  if (coin?.collected === true) return
  const x = cell.x + (TILE - COIN_SIZE) / 2
  const y = cell.floor - TILE + (TILE - COIN_SIZE) / 2 + (cell.wave % 2 === 0 ? 0 : 1)
  ctx.fillStyle = palette.outline
  ctx.fillRect(x, y, COIN_SIZE, COIN_SIZE)
  ctx.fillStyle = palette.brass
  ctx.fillRect(x + 1, y + 1, COIN_SIZE - 2, COIN_SIZE - 2)
  ctx.fillStyle = palette.brassLight
  ctx.fillRect(x + 2, y + 2, 3, 3)
}

/**
 * The Relic Coin as the cave's cut gem draws it, 9×9: a gold diamond with its light middle. The coin
 * cue shows this beside the count, so the player recognises what was just taken.
 */
const COIN_GEM: readonly string[] = [
  '....b....',
  '...hbb...',
  '..ccbbb..',
  '.hccbbbb.',
  'bbbbsssss',
  '.bbbssss.',
  '..bbsss..',
  '...bss...',
  '....s....',
]
const COIN_GEM_KEYS: Readonly<Record<string, InkName>> = { h: 'brassLight', b: 'brass', s: 'brassDark', c: 'cream' }

/** One scratch box for the Echo's water read, so the draw loop allocates nothing per Echo. */
const ECHO_WATER_BOX = { x: 0, y: 0, w: 0, h: 0 }
/** The floating Echo's ripple in Tempest Works' own water colours, and in the Echo cyan every other stream draws. */
const TEMPEST_RIPPLE: RippleInks = { foam: TEMPEST_PAINT.foam, light: TEMPEST_PAINT.waterLit }
const ECHO_RIPPLE: RippleInks = { foam: INK.echo, light: INK.echoRim }

/**
 * World 4's force tiles, drawn as the wind, water, belt and blade the sim reads: a wind cell shows
 * travelling streaks in its direction, a water cell a translucent fill, flowing water that fill with
 * arrows that travel with its current, a Spark-Eel its stretch and a long body with eyes, a conveyor
 * a solid belt with travelling arrowheads. The saws are `saw-picture.ts`. Art beyond this placeholder
 * is world 4's art task.
 */
const DRAW_WIND: PropPainter = (ctx, cell, _frame, _state, palette = INK) => {
  ctx.globalAlpha = 0.55
  ctx.fillStyle = palette.cream
  const phase = (cell.x / TILE + cell.wave) % 4
  ctx.fillRect(cell.x + phase * 4, cell.floor - TILE + 4, 6, 1)
  ctx.fillRect(cell.x + ((phase + 2) % 4) * 4, cell.floor - TILE + 10, 5, 1)
  ctx.globalAlpha = 1
}

const DRAW_WATER: PropPainter = (ctx, cell, _frame, state, palette = INK) => {
  ctx.globalAlpha = 0.4
  ctx.fillStyle = palette.echo
  ctx.fillRect(cell.x, cell.floor - TILE, TILE, TILE)
  ctx.globalAlpha = 1
  ctx.fillStyle = palette.echoRim
  ctx.fillRect(cell.x, cell.floor - TILE, TILE, 1)
  paintEelTint(ctx, cell, state, palette)
}

/** Frames one announcement blink lasts: lit for half, dimmed for half — three blinks a second. */
const EEL_BLINK_F = 20

/**
 * Every Spark-Eel's stretch on a map, as `col * 65536 + row` keys, worked out once per map: the water
 * painters look a cell up in every frame, and a level without an eel costs a miss on an empty set.
 */
let EEL_STRETCH = new WeakMap<TileMap, ReadonlySet<number>>()
/** How many times a map's stretch index has been worked out — a test counts it, never times it. */
export let eelStretchComputations = 0
/** Drop the stretch index and its count, for tests. */
export function resetEelStretchIndex(): void {
  EEL_STRETCH = new WeakMap<TileMap, ReadonlySet<number>>()
  eelStretchComputations = 0
}
/** The stretch cells of every Spark-Eel on this map, as `col * 65536 + row` keys. */
export function eelStretchIndex(map: TileMap): ReadonlySet<number> {
  const cached = EEL_STRETCH.get(map)
  if (cached !== undefined) return cached
  const index = new Set<number>()
  for (let r = 0; r < map.rows; r++) {
    for (let c = 0; c < map.cols; c++) {
      if (tileAt(map, c, r) !== SPARK_EEL) continue
      const cells = eelStretchCells(map, c, r)
      for (let i = 0; i < cells.length; i++) index.add((cells[i].x / TILE) * 65536 + cells[i].y / TILE)
    }
  }
  eelStretchComputations += 1
  EEL_STRETCH.set(map, index)
  return index
}

/** True when this cell is one of a Spark-Eel's stretch cells. */
function inEelStretch(map: TileMap, col: number, row: number): boolean {
  return eelStretchIndex(map).has(col * 65536 + row)
}

/**
 * `findEnemySpawns` once per map: the return puff asks for the enemy spawns on every eligible draw
 * frame, and the scan allocates a list for the whole map. Worked out once per map, as the eel index is.
 */
let ENEMY_SPAWNS = new WeakMap<TileMap, ReturnType<typeof findEnemySpawns>>()
/** How many times a map's enemy spawn list has been worked out — a test counts it, never times it. */
export let enemySpawnComputations = 0
/** Drop the enemy spawn cache and its count, for tests. */
export function resetEnemySpawns(): void {
  ENEMY_SPAWNS = new WeakMap<TileMap, ReturnType<typeof findEnemySpawns>>()
  enemySpawnComputations = 0
}
/** Every enemy spawn of this map, in the map's own order, worked out once per map. */
export function enemySpawnsOf(map: TileMap): ReturnType<typeof findEnemySpawns> {
  const cached = ENEMY_SPAWNS.get(map)
  if (cached !== undefined) return cached
  const spawns = findEnemySpawns(map)
  enemySpawnComputations += 1
  ENEMY_SPAWNS.set(map, spawns)
  return spawns
}

/**
 * A Spark-Eel's stretch over this cell, painted on the cell's own water tile so the water tiles to
 * the eel's right cannot cover it. In the calm the stretch is not tinted at all: it looks like the
 * rest of the stream, because it is safe then (a player swims in to the coin while the eel is calm).
 * The danger shows only when it is real: a blinking warning amber in the announcement (one blink of
 * `EEL_BLINK_F` frames, so at most three a second, and steady with reduced motion) and bright
 * white-blue in the shock.
 */
function paintEelTint(ctx: CanvasRenderingContext2D, cell: PropCell, state: WorldState, palette: Palette): void {
  const col = Math.floor(cell.x / TILE)
  const row = Math.floor((cell.floor - 1) / TILE)
  if (!inEelStretch(state.map, col, row)) return
  const top = cell.floor - TILE
  const phase = eelPhase(state.frames)
  if (phase === 'shock') {
    ctx.globalAlpha = 0.8
    ctx.fillStyle = palette.white
    ctx.fillRect(cell.x, top, TILE, TILE)
    ctx.globalAlpha = 0.5
    ctx.fillStyle = palette.echo
    ctx.fillRect(cell.x, top, TILE, TILE)
  } else if (phase === 'announcement') {
    const lit = state.juice?.reducedMotion === true || state.frames % EEL_BLINK_F < EEL_BLINK_F / 2
    ctx.globalAlpha = lit ? 0.6 : 0.25
    ctx.fillStyle = palette.amber
    ctx.fillRect(cell.x, top, TILE, TILE)
  }
  ctx.globalAlpha = 1
}

/**
 * From one arrowhead to the next, in px. A spot on the belt so lights up 2.9 times a second at the belt's speed,
 * never more than three times, and even a belt one tile long always shows a part of one.
 */
const BELT_ARROW_GAP = 21
/** An arrowhead's half height, and the length of its arms along the belt. */
const BELT_ARROW_H = 4
const BELT_ARROW_ARM = 3

/**
 * A belt: arrowheads that point the way it runs and travel with it, a pixel for every pixel it carries Pip.
 * They belong to the world, not to the cell, so they run on over the edges of the tiles. With reduced motion
 * each tile holds one, standing still.
 */
function drawBelt(ctx: CanvasRenderingContext2D, cell: PropCell, state: WorldState, palette: Palette, dir: 1 | -1): void {
  const top = cell.floor - TILE
  ctx.fillStyle = palette.steelDeep
  ctx.fillRect(cell.x, top, TILE, TILE)
  ctx.fillStyle = palette.steelPale
  const still = state.juice.reducedMotion
  const gap = still ? TILE : BELT_ARROW_GAP
  const travel = still ? 0 : dir * CONVEYOR_PIP_SPEED_PX_F * state.frames
  // Seven pixels in the middle of sixteen; the odd one lies behind the arrow.
  const first = still ? (dir === 1 ? 5 : 4) : 0
  for (let px = 0; px < TILE; px++) {
    // How far this column of pixels is behind an arrow's tail, along the world.
    const at = ((((cell.x + px - first - travel) % gap) + gap) % gap)
    const along = dir === 1 ? at : BELT_ARROW_H + BELT_ARROW_ARM - 1 - at
    for (let row = -BELT_ARROW_H; row <= BELT_ARROW_H; row++) {
      // The tip is furthest along in the middle row; the arms fall back from it.
      const arm = along - (BELT_ARROW_H - Math.abs(row))
      if (arm >= 0 && arm < BELT_ARROW_ARM) ctx.fillRect(cell.x + px, top + TILE / 2 + row, 1, 1)
    }
  }
}

const DRAW_CONVEYOR_RIGHT: PropPainter = (ctx, cell, _frame, state, palette = INK) => {
  drawBelt(ctx, cell, state, palette, 1)
}

const DRAW_CONVEYOR_LEFT: PropPainter = (ctx, cell, _frame, state, palette = INK) => {
  drawBelt(ctx, cell, state, palette, -1)
}

/** Whether a map has any of World 4's forces, asked once per map. */
const MAPS_WITH_FORCES = new WeakMap<TileMap, boolean>()
function hasForces(map: TileMap): boolean {
  let known = MAPS_WITH_FORCES.get(map)
  if (known === undefined) {
    known = findForceZones(map).length > 0
    MAPS_WITH_FORCES.set(map, known)
  }
  return known
}

/** A lane of air holds one streak every two tiles. */
const AIR_PERIOD = 2 * TILE
/** The two lanes of a cell, across the way the air goes. */
const AIR_LANES = [4, 11] as const
/**
 * One streak from its tip backwards: how far behind the tip a piece starts and ends, how far it reaches to
 * each side, and how strong it is. An arrow head, a short body and a tail that fades.
 */
const AIR_STREAK = [
  [0, 1, 0, 1],
  [1, 2, 1, 1],
  [2, 3, 2, 1],
  [3, 6, 0, 1],
  [6, 9, 0, 0.6],
  [9, 13, 0, 0.3],
] as const

/**
 * The piece of one lane's streak that lies in this cell. `tip` is where its tip is along the air's way, in
 * world px, and `dir` which way it points. Each cell draws only its own share, so a streak runs on over the
 * cells of a field without a jump and never sticks out of it. Pale air alone is lost against the pale sky:
 * a dark line runs along each streak, and the two together read on any ground.
 */
function drawAirStreak(ctx: CanvasRenderingContext2D, cell: PropCell, upright: boolean, lane: number, tip: number, dir: 1 | -1, strength: number, palette: Palette): void {
  const top = cell.floor - TILE
  const start = upright ? top : cell.x
  const across = (upright ? cell.x : top) + lane
  const at = (((tip - start) % AIR_PERIOD) + AIR_PERIOD) % AIR_PERIOD
  for (let ink = 0; ink < 2; ink++) {
    ctx.fillStyle = ink === 0 ? palette.steelDeep : palette.cream
    for (const [from, to, side, alpha] of AIR_STREAK) {
      ctx.globalAlpha = strength * alpha * (ink === 0 ? 0.7 : 1)
      for (let lap = -AIR_PERIOD; lap <= AIR_PERIOD; lap += AIR_PERIOD) {
        const low = Math.max(0, at + lap + (dir > 0 ? 1 - to : from))
        const high = Math.min(TILE, at + lap + (dir > 0 ? 1 - from : to))
        if (high <= low) continue
        // The dark line lies one px beside the pale streak.
        const v = across - side + (ink === 0 ? 1 : 0)
        if (upright) ctx.fillRect(v, start + low, 2 * side + 1, high - low)
        else ctx.fillRect(start + low, v, high - low, 2 * side + 1)
      }
    }
  }
  ctx.globalAlpha = 1
}

/** The updrafts of a map as the game knows them (`findForceZones`), asked once per map. */
const MAP_UPDRAFTS = new WeakMap<TileMap, readonly ForceZone[]>()

/**
 * The outline of an updraft that hangs over a floor (`TempestKit.windEdge`): a pale body and a bright line down its
 * left side and along its foot. It is laid on the game's own zones, so the line is the first pixel that lifts an Echo.
 */
export function drawWindEdge(ctx: CanvasRenderingContext2D, map: TileMap, col: number, palette: Palette = INK): void {
  let zones = MAP_UPDRAFTS.get(map)
  if (zones === undefined) MAP_UPDRAFTS.set(map, (zones = findForceZones(map).filter(({ kind }) => kind === 'updraft')))
  const own = zones.filter(({ x, w }) => x <= col * TILE && col * TILE < x + w)
  const foot = Math.max(...own.map(({ y, h }) => y + h))
  ctx.fillStyle = palette.cream
  for (const { x, y, w, h } of own) {
    ctx.globalAlpha = 0.12
    ctx.fillRect(x, y, w, h)
    ctx.globalAlpha = 0.75
    ctx.fillRect(x, y, 2, h)
    if (y + h === foot) ctx.fillRect(x + 2, foot - 2, w - 2, 2)
  }
  ctx.globalAlpha = 1
}

/** An updraft: streaks that rise as fast as the Echo they carry (`ox.echoRise` in the ox's room, 1 px a frame elsewhere). */
const DRAW_UPDRAFT: PropPainter = (ctx, cell, _frame, state, palette = INK) => {
  const col = Math.floor(cell.x / TILE)
  const rise = state.ox?.echoRise ?? 1
  for (let i = 0; i < AIR_LANES.length; i++) {
    drawAirStreak(ctx, cell, true, AIR_LANES[i], col * 13 + i * 19 - state.frames * rise, -1, 0.9, palette)
  }
}

/**
 * A fan: streaks that travel with the air (`fanTravel`) and point where it goes. In the fan's still time they
 * hang, dimmed, and in the last part of it they have turned round and brighten: that is the way it blows next.
 */
function drawFanStreaks(ctx: CanvasRenderingContext2D, cell: PropCell, state: WorldState, palette: Palette, dir: 1 | -1): void {
  const clock = state.fanClock ?? FAN_CLOCK
  const { way, turning, due, half } = fanLook(state.frames, dir, clock)
  const t = due * half
  const strength = t < clock.blowF ? 0.9 : turning ? 0.65 : 0.4
  // The phase belongs to the world and the row, not to the cell. A streak turns round about its middle.
  const row = Math.floor(cell.floor / TILE)
  const travel = fanTravel(state.frames, dir, clock) + way * 6
  for (let i = 0; i < AIR_LANES.length; i++) {
    drawAirStreak(ctx, cell, false, AIR_LANES[i], row * 13 + i * 19 + travel, way, strength, palette)
  }
}

const DRAW_FAN_RIGHT: PropPainter = (ctx, cell, _frame, state, palette = INK) => {
  drawFanStreaks(ctx, cell, state, palette, 1)
}

const DRAW_FAN_LEFT: PropPainter = (ctx, cell, _frame, state, palette = INK) => {
  drawFanStreaks(ctx, cell, state, palette, -1)
}

/** Neighbouring saw cells are one blade, so no cell is painted by itself: `SawPictures` lays the blades over the props. */
const DRAW_SAW_BLADE: PropPainter = () => {}

/**
 * Flowing water: the still water's translucent fill and rim, with the wind's own air-streak arrows
 * (`drawAirStreak`) travelling with the current — one px a frame, the current's own 1 px/f — pointing
 * the way the water flows. The phase belongs to the row and the lane, so the arrows run on across the
 * stream's tiles.
 */
function drawCurrentArrows(ctx: CanvasRenderingContext2D, cell: PropCell, state: WorldState, palette: Palette, dir: 1 | -1): void {
  const top = cell.floor - TILE
  ctx.globalAlpha = 0.4
  ctx.fillStyle = palette.echo
  ctx.fillRect(cell.x, top, TILE, TILE)
  ctx.globalAlpha = 1
  ctx.fillStyle = palette.echoRim
  ctx.fillRect(cell.x, top, TILE, 1)
  const row = Math.floor(cell.floor / TILE)
  const travel = dir * state.frames
  for (let i = 0; i < AIR_LANES.length; i++) {
    drawAirStreak(ctx, cell, false, AIR_LANES[i], row * 13 + i * 19 + travel, dir, 0.9, palette)
  }
  paintEelTint(ctx, cell, state, palette)
}

const DRAW_FLOW_RIGHT: PropPainter = (ctx, cell, _frame, state, palette = INK) => {
  drawCurrentArrows(ctx, cell, state, palette, 1)
}

const DRAW_FLOW_LEFT: PropPainter = (ctx, cell, _frame, state, palette = INK) => {
  drawCurrentArrows(ctx, cell, state, palette, -1)
}

/**
 * A Spark-Eel and its stretch. The stretch itself is painted by each water cell's own painter (see
 * `paintEelTint`), so the water tiles to the eel's right cannot cover its tint; this painter draws
 * the eel's own cell as flowing water with the tint over it, then the eel: a long dark body with a
 * head and two eyes, facing the current.
 */
const DRAW_SPARK_EEL: PropPainter = (ctx, cell, _frame, state, palette = INK) => {
  const col = Math.floor(cell.x / TILE)
  const dir = flowDirection(state.map, col, Math.floor((cell.floor - 1) / TILE))
  // The eel's own cell is flowing water of the stretch: drawCurrentArrows paints its water and its
  // tint (once), and the body goes over them.
  drawCurrentArrows(ctx, cell, state, palette, dir)
  const cy = cell.floor - TILE / 2
  const left = dir > 0 ? cell.x + 1 : cell.x + TILE - 15
  ctx.fillStyle = palette.outline
  ctx.fillRect(left, cy - 2, 14, 5)
  ctx.fillStyle = palette.steelDeep
  ctx.fillRect(left + 1, cy - 1, 12, 3)
  const headX = dir > 0 ? left + 9 : left
  ctx.fillStyle = palette.echoEdge
  ctx.fillRect(headX, cy - 3, 5, 7)
  ctx.fillStyle = palette.echoDeep
  ctx.fillRect(headX + 1, cy - 2, 3, 5)
  // Two eyes on the head, each a white dot with a dark pupil.
  const eyeX = headX + 1
  for (let e = 0; e < 2; e++) {
    ctx.fillStyle = palette.white
    ctx.fillRect(eyeX + e * 2, cy - 2, 2, 2)
    ctx.fillStyle = palette.outline
    ctx.fillRect(eyeX + e * 2, cy - 2, 1, 1)
  }
}

/** The timed door: shut reads as a solid bar; open leaves only its jambs, matching the sim's box. */
const DRAW_TIMED_DOOR: PropPainter = (ctx, cell, _frame, state, palette = INK) => {
  const door = state.timedDoors?.find((d) => d.x === cell.x && d.y === cell.floor - DOOR_H)
  const open = door !== undefined && timedDoorOpen(door, state.frames)
  const x = door?.x ?? cell.x
  const y = door?.y ?? cell.floor - DOOR_H
  const w = door?.w ?? TILE
  const h = door?.h ?? DOOR_H
  if (open) {
    ctx.fillStyle = palette.brassDark
    ctx.fillRect(x, y, DOOR_JAMB_PX, h)
    ctx.fillRect(x + w - DOOR_JAMB_PX, y, DOOR_JAMB_PX, h)
    return
  }
  ctx.fillStyle = palette.outline
  ctx.fillRect(x, y, w, h)
  ctx.fillStyle = palette.brass
  ctx.fillRect(x + 1, y + 1, w - 2, h - 2)
}

/** Frames per warning blink: 3 lit, 3 dark, six beats across the 18-frame warning window. */
const LAMP_BEAT_F = 3

/** How long the strike's sparks fly, and how long the dust rolls after the head seats, in frames. */
const PISTON_SPARK_F = 7
const PISTON_DUST_F = 12
/** The disc a spinning blade sweeps, as a translucent bar under each rotor. */
const ROTOR_SWEEP_ALPHA = 0.4

/**
 * A loose-pixel puff of radius `r` about (`x`, `y`): two overlapping rectangles, so it reads as a round
 * blob without an outline (spec § 9: effects are loose pixels). The caller sets the ink and the alpha.
 */
function puff(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  ctx.fillRect(x - r, y - r + 1, r * 2, r * 2 - 2)
  ctx.fillRect(x - r + 1, y - r, r * 2 - 2, r * 2)
}

/**
 * How many frames ago the head stopped rising, or -1 when that was not within the spark's
 * `PISTON_SPARK_F` frames. The stop is the one frame of the rising half on which the head still moved
 * up and after which it does not: `t` 60 under open sky, earlier when the stroke is clipped. Read from
 * `pistonExtension` alone — the same clipped stroke the head is drawn on — so the sim is not consulted
 * and a head with no room to rise never sparks. Neither does one on its way to or from an Echo: it is
 * still moving, and its reach on this frame does not say where it was a few frames ago.
 */
function framesSinceStop(prop: Prop, frames: number, t: number): number {
  if (prop.reach !== undefined && prop.stop !== undefined && prop.reach !== prop.stop) return -1
  for (let k = 0; k < PISTON_SPARK_F; k++) {
    const at = t - k
    if (at < 1) return -1
    if (at > PISTON_HALF_F) continue
    const here = pistonExtension(prop, frames - k)
    if (here <= pistonExtension(prop, frames - k - 1)) continue
    if (at === PISTON_HALF_F || pistonExtension(prop, frames - k + 1) <= here) return k
  }
  return -1
}

/**
 * A piston, drawn as a scissor lift with a timing gauge (the operator's 2026-12-07 pick: head H2, mount
 * M2, effects FX1–FX4). The head rides up with the frame's extension and the legs stand between its
 * underside and the floor line. Everything comes from the sim's own prop and the sim's own frame
 * count, so the head a player sees is the box `pistonBox` collides with rather than a second animation
 * clock, and every effect is a pure function of the prop's cycle `t` — the same frame always paints the
 * same pixels. Art only: nothing here is read back by the sim.
 */
const DRAW_PISTON: PropPainter = (ctx, cell, frame, state, palette = INK) => {
  const prop = propAt(state, cell)
  if (prop === undefined) return

  const head = frame('piston-head', 0, 1)
  const origin = spriteOrigin(prop, head.width, head.height)
  const extension = pistonExtension(prop, state.frames)
  const headY = origin.y - extension
  const left = origin.x
  const floor = prop.y + prop.h
  const t = pistonCycleT(prop, state.frames)
  const grounded = standsOnGround(state, prop)

  // The rotor base, only where the base hangs in the air: a shoe with nothing under it reads as a base
  // nothing holds up (operator, 2026-12-07: "the pistons in the air are kind of strange"), so there it
  // hovers on two rotors. Drawn first, under everything: the sweep, then the blades over it. The blade
  // alternates wide and narrow every two frames, which is all a spinning blade seen edge-on is.
  if (!grounded) {
    const rotor = frame('piston-rotor', Math.floor(t / 2) % 2, 1)
    ctx.globalAlpha = ROTOR_SWEEP_ALPHA
    ctx.fillStyle = palette.white
    // The sweep is as wide as the wide blade and no wider, so it stays inside the shoe's own width.
    ctx.fillRect(left + PISTON_ROTOR_SWEEP_X[0], floor + 13, 2 * PISTON_ROTOR_BLADE, 3)
    ctx.fillRect(left + PISTON_ROTOR_SWEEP_X[1], floor + 13, 2 * PISTON_ROTOR_BLADE, 3)
    ctx.globalAlpha = 1
    ctx.drawImage(rotor, left, floor + PISTON_ROTOR_DROP)
  }

  // The shoe: a static slotted plate whose top edge sits on the box's floor line (`prop.y + prop.h`),
  // drawn before the head and legs so they read on top of it. It is the same rectangle on every frame —
  // it does not move with the stroke — so the height of the legs above it is what tells rest, rising,
  // full reach and sinking apart.
  ctx.drawImage(frame('piston-shoe', 0, 1), left, floor)

  ctx.drawImage(head, left, headY)

  // The window shows what the head really does next, as one 10 × 8 sprite filling the inset: an arrow
  // up while it waits to rise or rises, a calm bar at full reach, an arrow down while it drops, and a
  // two-bar still sign while an Echo (or a ceiling) holds it still — an Echo can pull a raised head
  // down under a rising clock, hold it, or let it go to rise under a falling one. The arrow down blinks
  // 3 on / 3 off in the warning window, steady under reduced motion. One blit per frame, and nothing
  // here moves a frame of the sim's own.
  const move = pistonMove(prop, state.frames)
  const symbol =
    move === 'up' ? 'piston-symbol-up' : move === 'standing' ? 'piston-symbol-calm' : move === 'held' ? 'piston-symbol-held' : 'piston-symbol-down'
  const blinkOff =
    move === 'down' &&
    state.juice?.reducedMotion !== true &&
    pistonWarning(prop, state.frames) &&
    Math.floor((t - (PISTON_CYCLE_F - PISTON_WARN_F)) / LAMP_BEAT_F) % 2 === 1
  if (!blinkOff) ctx.drawImage(frame(symbol, 0, 1), left + PISTON_WINDOW_X, headY + PISTON_WINDOW_Y)

  // The scissor legs: the frame drawn for this reach, its rows stretched by under a pixel so they run
  // from the head's underside to the floor line exactly, whatever fraction the extension is on. Below
  // 3 px of reach the head sits on its shoe and no legs show.
  if (extension >= PISTON_LEGS_MIN) {
    const rows = Math.min(PISTON_LEGS_MAX, Math.round(extension))
    const legs = frame('piston-legs', rows - PISTON_LEGS_MIN, 1)
    ctx.drawImage(legs, 0, legs.height - rows, legs.width, rows, left, headY + head.height, legs.width, extension)
  }

  // FX1 — steam vents at both feet through the warning: a cream puff that rises and widens, and a
  // white one that hugs the foot.
  if (t >= PISTON_CYCLE_F - PISTON_WARN_F) {
    const k = (t - (PISTON_CYCLE_F - PISTON_WARN_F)) / PISTON_WARN_F
    for (let side = -1; side <= 1; side += 2) {
      const bx = side < 0 ? left - 3 : left + 39
      ctx.globalAlpha = 0.85
      ctx.fillStyle = palette.cream
      puff(ctx, bx + side * Math.round(k * 5), floor - 3 - Math.round(k * 12), 2 + Math.round(k * 2))
      ctx.globalAlpha = 0.9
      ctx.fillStyle = palette.white
      puff(ctx, bx + side * Math.round(k * 2), floor - 2 - Math.round(k * 5), 2)
    }
    ctx.globalAlpha = 1
  }

  // FX2 — sparks off the head's top corners from the frame it stops rising: full reach under open sky,
  // or the frame it meets a ceiling or an Echo when the stroke is clipped.
  const k = framesSinceStop(prop, state.frames, t)
  if (k >= 0) {
    const top = Math.round(headY)
    for (let side = -1; side <= 1; side += 2) {
      const sx = side < 0 ? left : left + 35
      ctx.fillStyle = palette.brassLight
      ctx.fillRect(sx + side * (1 + k), top - 1 - k, 2, 1)
      ctx.fillStyle = palette.white
      ctx.fillRect(sx + side * (2 + k), top + 2, 2, 1)
      ctx.fillStyle = palette.amber
      ctx.fillRect(sx + side * k, top - 3 - k, 1, 1)
    }
  }

  // FX3 — dust rolls out along the floor after the head seats. Only on a floor (a hovering piston has
  // none to roll along), and not on the first cycle: at level load the head has not landed, it has only
  // ever been there.
  if (grounded && t < PISTON_DUST_F && state.frames + prop.phase >= PISTON_CYCLE_F) {
    const k = t / PISTON_DUST_F
    const out = Math.round(k * 9)
    const r = 4 - Math.round(k * 2)
    const y = floor - 2 - Math.round(k * 2)
    ctx.globalAlpha = 0.8 - k * 0.6
    ctx.fillStyle = palette.cream
    puff(ctx, left - 2 - out, y, r)
    puff(ctx, left + 38 + out, y, r)
    ctx.globalAlpha = 1
  }
}

/** One shared box for the painter's tread read: filled per tread, drawn, never retained. */
const TREAD_BOX = { x: 0, y: 0, w: 0, h: 0 }

/**
 * A windmill: the turning wheel, centred on its hub cell, and its four treads drawn level on top of
 * it. Each tread is drawn on the box `windmillTreadBox` hands the player's collision for the same
 * frame, so the step a player sees is the step that takes him.
 */
const DRAW_WINDMILL: PropPainter = (ctx, cell, frame, state) => {
  const prop = propAt(state, cell)
  if (prop === undefined) return
  // The art ships a quarter turn in `WINDMILL_SPIN_FRAMES` steps, so the angle picks the nearest
  // one: rounding rather than flooring keeps a drawn spar within half a step of its tread.
  const index = Math.round(windmillAngle(prop, state.frames) / (Math.PI / 2 / WINDMILL_SPIN_FRAMES))
  const wheel = frame('windmill-spin', index, 1)
  ctx.drawImage(
    wheel,
    Math.round(prop.x + prop.w / 2 - wheel.width / 2),
    Math.round(prop.y + prop.h / 2 - wheel.height / 2),
  )
  const tread = frame('windmill-tread', 0, 1)
  for (let k = 0; k < WINDMILL_TREADS; k++) {
    const box = windmillTreadBox(prop, state.frames, k, TREAD_BOX)
    ctx.drawImage(tread, Math.round(box.x), Math.round(box.y))
  }
}

/**
 * The windmills of a kit level, for the painted layer: the hub, the ground straight below it where the
 * tower stands, and the angle the treads are on this frame. Read from the sim's own props, so the sails
 * a player sees and the treads that carry him turn as one.
 */
export function nearMills(map: TileMap, field: PropField, frames: number): NearMill[] {
  const mills: NearMill[] = []
  for (const prop of field.props) {
    if (prop.kind !== 'windmill') continue
    const x = prop.x + prop.w / 2
    const y = prop.y + prop.h / 2
    let row = Math.floor(y / TILE)
    while (row < map.rows && !isSolid(tileAt(map, Math.floor(x / TILE), row))) row++
    mills.push({ x, y, foot: row * TILE, angle: windmillAngle(prop, frames) })
  }
  return mills
}

/**
 * A kit level's windmill in the play layer: its four treads alone, since the mill itself is on the
 * painted layer. A tread is the kit's own plank, dark-edged like every other thing Pip can stand on,
 * bolted to its spar; the sails and the tower carry no dark edge, and he passes through them.
 */
const DRAW_KIT_WINDMILL: PropPainter = (ctx, cell, _frame, state, palette = INK) => {
  const prop = propAt(state, cell)
  if (prop === undefined) return
  for (let k = 0; k < WINDMILL_TREADS; k++) {
    const box = windmillTreadBox(prop, state.frames, k, TREAD_BOX)
    const x = Math.round(box.x)
    const y = Math.round(box.y)
    ctx.fillStyle = palette.outline
    ctx.fillRect(x, y, box.w, 6)
    ctx.fillStyle = MEADOW_TERRAIN.stoneLit
    ctx.fillRect(x + 1, y + 1, box.w - 2, 1)
    ctx.fillStyle = MEADOW_TERRAIN.stone
    ctx.fillRect(x + 1, y + 2, box.w - 2, 2)
    ctx.fillStyle = MEADOW_TERRAIN.stoneShade
    ctx.fillRect(x + 1, y + 4, box.w - 2, 1)
    // The bolt it turns on.
    ctx.fillStyle = palette.outline
    ctx.fillRect(x + box.w / 2 - 3, y - 1, 6, 8)
    ctx.fillStyle = palette.brass
    ctx.fillRect(x + box.w / 2 - 2, y, 4, 6)
    ctx.fillStyle = palette.brassLight
    ctx.fillRect(x + box.w / 2 - 2, y, 2, 2)
  }
}

/** The key the board names when the shell gives none: the default binding. */
const DEFAULT_ECHO_KEY = 'C'
/** The jump key's name when the shell gives none: the default binding. */
const DEFAULT_JUMP_KEY = 'SPACE'
/** The left key's name when the shell gives none: the default binding. */
const DEFAULT_LEFT_KEY = '<'
/** The board's size, and how far its lower edge stands off the ground on its posts. */
export const BOARD_W = 74
const BOARD_H = 54
const BOARD_POST = 9

/** The pictures on the Echo board, painted from Pip's and the Echo's own sprites. */
export interface BoardArt {
  readonly leap: HTMLCanvasElement
  readonly ride: HTMLCanvasElement
  readonly ghost: HTMLCanvasElement
  readonly platform: HTMLCanvasElement
  readonly glyph: (ch: string) => HTMLCanvasElement
}

/** The board's own paint, from the kit it stands in. */
export interface BoardPaint {
  readonly post: string
  readonly postLit: string
  readonly face: string
  readonly seam: string
  readonly keySide: string
  readonly arrow: string
}
/** The frame and the canvas of an Echo's picture in the harbour. */
const HARBOUR_SPOT = { timber: HARBOUR_PAINT.navy, timberLit: HARBOUR_PAINT.navyLit, pane: HARBOUR_PAINT.canvas } as const
/** The frame and the pane of an Echo's picture in the works. */
const TEMPEST_SPOT = { timber: TEMPEST_TERRAIN.glassFrame, timberLit: TEMPEST_TERRAIN.trimLit, pane: TEMPEST_PAINT.dial } as const

const BOARD_PAINTS: Readonly<Record<ArtKit['name'], BoardPaint>> = {
  'windmill-meadows': {
    post: MEADOW_PAINT.timber,
    postLit: MEADOW_PAINT.timberLit,
    face: MEADOW_PAINT.fence,
    seam: MEADOW_PAINT.fenceShade,
    keySide: MEADOW_PAINT.petalBlue,
    arrow: MEADOW_PAINT.sail,
  },
  'brasswater-harbour': {
    post: HARBOUR_PAINT.navy,
    postLit: HARBOUR_PAINT.navyLit,
    face: HARBOUR_PAINT.canvas,
    seam: HARBOUR_PAINT.canvasShade,
    keySide: HARBOUR_PAINT.navyLit,
    arrow: HARBOUR_PAINT.giltShade,
  },
  'prism-hollow': {
    post: PRISM_PAINT.chainShade,
    postLit: PRISM_PAINT.chainLit,
    face: PRISM_PAINT.stem,
    seam: PRISM_PAINT.stemShade,
    keySide: PRISM_PAINT.violet,
    arrow: PRISM_PAINT.roseDeep,
  },
  'tempest-works': {
    post: TEMPEST_TERRAIN.glassFrame,
    postLit: TEMPEST_TERRAIN.trimLit,
    face: TEMPEST_PAINT.dial,
    seam: TEMPEST_PAINT.stack,
    keySide: TEMPEST_TERRAIN.trim,
    arrow: TEMPEST_PAINT.lampDeep,
  },
  'crown-of-hours': {
    post: CROWN_TERRAIN.bodyDark,
    postLit: CROWN_TERRAIN.gold,
    face: CROWN_TERRAIN.lip,
    seam: CROWN_TERRAIN.lipShade,
    keySide: CROWN_TERRAIN.shine,
    arrow: CROWN_PAINT.dialMark,
  },
  'thirteenth-hour': {
    post: THIRTEENTH_TERRAIN.bodyDark,
    postLit: THIRTEENTH_TERRAIN.lip,
    face: THIRTEENTH_TERRAIN.lip,
    seam: THIRTEENTH_TERRAIN.lipShade,
    keySide: THIRTEENTH_TERRAIN.ice,
    arrow: THIRTEENTH_TERRAIN.bodyDeep,
  },
}

/** The Echo board's drawn box on its cell: its hooks above the frame and its legs down to the cell's floor. */
export function echoBoardBox(cell: PropCell): { readonly x: number; readonly y: number; readonly w: number; readonly h: number } {
  return { x: cell.x + TILE / 2 - BOARD_W / 2, y: cell.floor - BOARD_POST - BOARD_H - 3, w: BOARD_W, h: BOARD_POST + BOARD_H + 3 }
}

/** The posts, planks and pictures of the Echo board; `key` is the button that leaves an Echo now. */
function drawEchoBoard(
  ctx: CanvasRenderingContext2D,
  cell: PropCell,
  art: BoardArt,
  key: string,
  pressed: boolean,
  P: BoardPaint,
  top: number,
): void {
  const rect = (colour: string, x: number, y: number, w: number, h: number): void => {
    ctx.fillStyle = colour
    ctx.fillRect(x, y, w, h)
  }
  const box = echoBoardBox(cell)
  const x = box.x
  const y = box.y + 3
  if (cell.hung === true) {
    // A hung board stands on no legs: its two hooks hold it, and a thin chain runs from each up to the picture's
    // upper edge (`top`, the camera's top): no link is drawn above it, and the loop ends at it for every camera.
    for (const px of [x + 10, x + BOARD_W - 14]) {
      rect(P.post, px, box.y, 4, 3)
      rect(P.postLit, px, box.y, 1, 3)
      const cx = px + 2
      for (let cy = box.y, i = 0; cy > top; cy -= 4, i++) {
        if (i % 2 === 0) {
          // A link edge on: a thin bar.
          rect(P.post, cx - 1, cy - 4, 2, 4)
          rect(P.postLit, cx - 1, cy - 4, 1, 4)
        } else {
          // A link flat: its ring, the sky showing through the middle.
          rect(P.post, cx - 2, cy - 4, 4, 1)
          rect(P.post, cx - 2, cy - 1, 4, 1)
          rect(P.post, cx - 2, cy - 4, 1, 4)
          rect(P.post, cx + 1, cy - 4, 1, 4)
        }
      }
    }
  } else {
    for (const px of [x + 10, x + BOARD_W - 14]) {
      rect(P.post, px, box.y, 4, box.h)
      rect(P.postLit, px, box.y, 1, box.h)
    }
  }
  // Four planks in a frame, limewashed so the pictures stand clear of the grain.
  rect(P.post, x, y, BOARD_W, BOARD_H)
  rect(P.postLit, x, y, BOARD_W, 1)
  rect(P.face, x + 3, y + 3, BOARD_W - 6, BOARD_H - 6)
  for (let i = 1; i < 4; i++) rect(P.seam, x + 3, y + 3 + i * 12, BOARD_W - 6, 1)
  for (const [nx, ny] of [[4, 4], [BOARD_W - 6, 4], [4, BOARD_H - 6], [BOARD_W - 6, BOARD_H - 6]] as const) {
    rect(P.post, x + nx, y + ny, 2, 2)
  }
  // Left: Pip at the top of a jump, and the key to press there.
  const floor = y + BOARD_H - 5
  ctx.drawImage(art.leap, x + 7, y + 6)
  const cap = boardCapLayout(key, 26, pressed, floor - 17, floor)
  const kx = x + 17 - Math.floor(cap.keyW / 2)
  rect('#4A5878', kx, cap.ky, cap.keyW, floor - cap.ky)
  rect('#FFFFFF', kx + 1, cap.ky + 1, cap.keyW - 2, cap.faceH)
  rect(P.keySide, kx + 1, cap.sideY, cap.keyW - 2, cap.sideH)
  for (let i = 0; i < cap.lines.length; i++) {
    let gx = kx + Math.floor((cap.keyW - textWidth(cap.lines[i])) / 2)
    for (const ch of cap.lines[i]) {
      ctx.drawImage(art.glyph(ch), gx, cap.textYs[i])
      gx += GLYPH_W + GLYPH_GAP
    }
  }
  // Right: the double it leaves, and Pip springing up from it.
  const right = x + 53
  ctx.drawImage(art.platform, right - art.platform.width / 2, floor - 7)
  ctx.drawImage(art.ghost, right - Math.round(art.ghost.width / 2), floor - 6 - art.ghost.height)
  ctx.drawImage(art.leap, right - Math.round(art.leap.width / 2), y + 5)
  // From the key to the double.
  rect(P.arrow, x + 30, y + 24, 5, 2)
  for (let i = 0; i < 3; i++) rect(P.arrow, x + 35 + i, y + 22 + i, 1, 6 - i * 2)
}

/** The run key's name when the shell gives none: the default binding. */
const DEFAULT_RUN_KEY = 'SHIFT'
/** The ride board: one lane per rider, each as long as this, and the frames of one showing. */
const LANE_W = 66
const LANE_H = 28
const LANE_F = 200
/** Where the slow rider gets to while the fast one crosses the whole lane: the Echo's two speeds. */
const SLOW_SHARE = WALK_MAX / SPRINT_MAX

/** Where a rider stands on his lane, 0 to 1, on `frame` of a showing; `share` is how far he ever gets. */
export function laneAt(frame: number, share: number): number {
  const t = ((frame % LANE_F) - 40) / 80
  return Math.max(0, Math.min(1, t)) * share
}

/**
 * The ride board: two riders start from the same mark, the keys that sent each one off before him. Left with
 * the Echo's key alone, the Echo drifts and gets a part of the way; with the run key held too, it flies.
 */
function drawRideBoard(
  ctx: CanvasRenderingContext2D,
  cell: PropCell,
  art: BoardArt,
  echoKey: string,
  runKey: string,
  frame: number | null,
  P: BoardPaint,
  mark?: 'slow' | 'fast',
): void {
  const rect = (colour: string, x: number, y: number, w: number, h: number): void => {
    ctx.fillStyle = colour
    ctx.fillRect(x, y, w, h)
  }
  const keyW = (name: string): number => Math.max(17, textWidth(name) + 8)
  const keysW = keyW(runKey) + 3 + keyW(echoKey)
  const w = 6 + keysW + 6 + LANE_W + 5
  const h = 2 * LANE_H + 7
  const x = Math.round(cell.x + TILE / 2 - w / 2)
  const y = cell.floor - BOARD_POST - h
  for (const px of [x + 12, x + w - 16]) {
    rect(P.post, px, y - 3, 4, h + BOARD_POST + 3)
    rect(P.postLit, px, y - 3, 1, h + BOARD_POST + 3)
  }
  rect(P.post, x, y, w, h)
  rect(P.postLit, x, y, w, 1)
  rect(P.face, x + 3, y + 3, w - 6, h - 6)
  rect(P.seam, x + 3, y + 3 + LANE_H, w - 6, 1)
  for (const [nx, ny] of [[4, 4], [w - 6, 4], [4, h - 6], [w - 6, h - 6]] as const) rect(P.post, x + nx, y + ny, 2, 2)

  const keycap = (name: string, kx: number, floor: number, down: boolean): void => {
    const cap = keyW(name)
    const ky = floor - 17 + (down ? 2 : 0)
    rect('#4A5878', kx, ky, cap, floor - ky)
    rect('#FFFFFF', kx + 1, ky + 1, cap - 2, 12)
    rect(P.keySide, kx + 1, ky + 13, cap - 2, floor - ky - 14)
    let gx = kx + Math.floor((cap - textWidth(name)) / 2)
    for (const ch of name) {
      ctx.drawImage(art.glyph(ch), gx, ky + 4)
      gx += GLYPH_W + GLYPH_GAP
    }
  }
  // The Echo's key goes down as the riders leave; the run key is down before it and stays down.
  const t = frame === null ? null : frame % LANE_F
  const lane = x + 6 + keysW + 6
  const track = LANE_W - art.platform.width
  for (const [i, share] of [SLOW_SHARE, 1].entries()) {
    const floor = y + 3 + (i + 1) * LANE_H - 3
    if (i === 1) keycap(runKey, x + 6, floor, t === null || (t >= 18 && t < 130))
    keycap(echoKey, x + 6 + keyW(runKey) + 3, floor, t !== null && t >= 32 && t < 50)
    const at = Math.round((frame === null ? share : laneAt(frame, share)) * track)
    rect(P.seam, lane, floor - 1, LANE_W, 1)
    // How far he has come, as a trail behind his Echo.
    rect(P.arrow, lane, floor - 1, at + 2, 1)
    if (i === 1) for (const [dy, len] of [[-13, 9], [-9, 14], [-5, 9]] as const) rect(P.arrow, lane + Math.max(0, at - len - 1), floor + dy, Math.min(len, at), 1)
    ctx.drawImage(art.platform, lane + at, floor - 6)
    ctx.drawImage(art.ride, lane + at + Math.round((art.platform.width - art.ride.width) / 2), floor - 5 - art.ride.height)
  }
  if (mark !== undefined) {
    // Which lane does the job here: the other lane is dimmed, the chosen one is framed in gold with a
    // white pointer at its left. The top lane is the slow one (C), the bottom lane the run key's.
    const top = { x: x + 3, y: y + 3, w: w - 6, h: LANE_H }
    const bottom = { x: x + 3, y: y + 3 + LANE_H, w: w - 6, h: LANE_H }
    const chosen = mark === 'slow' ? top : bottom
    const other = mark === 'slow' ? bottom : top
    ctx.fillStyle = '#1A1330'
    ctx.globalAlpha = 0.55
    ctx.fillRect(other.x, other.y, other.w, other.h)
    ctx.globalAlpha = 1
    ctx.fillStyle = '#FFD873'
    ctx.fillRect(chosen.x, chosen.y, chosen.w, 2)
    ctx.fillRect(chosen.x, chosen.y + chosen.h - 2, chosen.w, 2)
    ctx.fillRect(chosen.x, chosen.y, 2, chosen.h)
    ctx.fillRect(chosen.x + chosen.w - 2, chosen.y, 2, chosen.h)
    const py = chosen.y + Math.floor(chosen.h / 2)
    ctx.fillStyle = '#FFFFFF'
    ctx.fillRect(chosen.x - 6, py - 1, 6, 2)
    ctx.fillRect(chosen.x - 4, py - 3, 1, 6)
    ctx.fillRect(chosen.x - 3, py - 2, 1, 4)
    ctx.fillRect(chosen.x - 2, py - 1, 1, 2)
  }
}

/** A stern lamp's light, warmer than any lantern of the harbour. */
const SHIP_LAMP = '#FFB43C'
const puffColour = (ch: string): string => (ch === 'w' ? HARBOUR_PAINT.flagWhite : ch === 'c' ? HARBOUR_PAINT.canvasShade : HARBOUR_PAINT.rock)

/** Frames a sail holds one step of the wind. */
const SAIL_PACE_F = 8
/** Frames the splash of a gull's plunge lasts, and the crown it throws up: each tongue's place, height and width. */
const PLUNGE_F = 48
const PLUNGE_TONGUES: readonly (readonly [dx: number, tall: number, w: number])[] = [[-15, 17, 6], [-7, 27, 7], [1, 36, 8], [8, 25, 7], [15, 15, 6]]
/** How near Pip comes before a gull that guards its place beats its wings faster, in px: the reach of a jump and a ride. */
export const GULL_WARN_PX = 15 * TILE
/** The Hook-Gull's sight, in px: its line without the dark edge, the box on what it aims at, and the room round the bird. */
export const AIM_LINE_PX = 2
export const AIM_BOX_PX = 12
const AIM_CLEAR_PX = 10
// Kept, not built per frame. The canvas asks for arrays it may write to, and does not write.
const AIM_DASH: number[] = [4, 3]
const AIM_SOLID: number[] = []

/** The warp board's size: three beats across, the same height as the Echo board. */
export const WARP_BOARD_W = 124
export const WARP_BOARD_H = 54

/**
 * True when `box` would cover the painted board of any sign tile in the map. `boardW` is the width
 * of the board the kit actually draws — 74 for the shared Echo board, 124 for the warp board — so a
 * box is judged against the picture that is really there.
 */
export function boxHitsSign(map: TileMap, box: { x: number; y: number; w: number; h: number }, boardW: number): boolean {
  const first = Math.max(0, Math.floor((box.x - boardW) / TILE))
  const last = Math.min(map.cols - 1, Math.floor((box.x + box.w + boardW) / TILE))
  for (let row = 0; row < map.rows; row++) {
    for (let col = first; col <= last; col++) {
      if (tileAt(map, col, row) !== SIGN) continue
      const bx = col * TILE + TILE / 2 - boardW / 2
      const by = (row + 1) * TILE - BOARD_POST - WARP_BOARD_H
      if (box.x < bx + boardW && box.x + box.w > bx && box.y < by + WARP_BOARD_H + BOARD_POST && box.y + box.h > by) return true
    }
  }
  return false
}

/** The right edge of the last sign's board that stands at or left of `x` plus its own width. */
function signBoardRight(map: TileMap, x: number, boardW: number): number {
  for (let col = Math.min(map.cols - 1, Math.floor((x + boardW) / TILE)); col >= 0; col--) {
    for (let row = 0; row < map.rows; row++) if (tileAt(map, col, row) === SIGN) return col * TILE + TILE / 2 + boardW / 2
  }
  return x
}

/**
 * The warp board: what the room's sign line says, in three pictures left to right — leave the ghost
 * (the Echo key down, Pip jumping off the ghost it leaves on its platform), drop (a down arrow into
 * the well, with the glow seed waiting at its bottom), and come back up (the same well with the ghost
 * waiting on its platform at the rim and Pip back on it, an up arrow climbing out of the hole).
 */
function drawWarpBoard(
  ctx: CanvasRenderingContext2D,
  cell: PropCell,
  art: BoardArt,
  key: string,
  pressed: boolean,
  P: BoardPaint,
  palette: Palette,
): void {
  const rect = (colour: string, rx: number, ry: number, w: number, h: number): void => {
    ctx.fillStyle = colour
    ctx.fillRect(rx, ry, w, h)
  }
  const W = WARP_BOARD_W
  const H = WARP_BOARD_H
  const x = Math.round(cell.x + TILE / 2 - W / 2)
  const y = cell.floor - BOARD_POST - H
  for (const px of [x + 14, x + W - 18]) {
    rect(P.post, px, y - 3, 4, H + BOARD_POST + 3)
    rect(P.postLit, px, y - 3, 1, H + BOARD_POST + 3)
  }
  rect(P.post, x, y, W, H)
  rect(P.postLit, x, y, W, 1)
  rect(P.face, x + 3, y + 3, W - 6, H - 6)
  for (const [nx, ny] of [[4, 4], [W - 6, 4], [4, H - 6], [W - 6, H - 6]] as const) rect(P.post, x + nx, y + ny, 2, 2)
  // Two seams divide the three beats.
  rect(P.seam, x + 44, y + 3, 1, H - 6)
  rect(P.seam, x + 80, y + 3, 1, H - 6)
  const rim = y + 22

  // Beat 1 — leave your ghost: the Echo key held down, Pip jumping off the ghost on its platform.
  const capProbe = boardCapLayout(key, 30, pressed, y + 6, 0)
  const cap = boardCapLayout(key, 30, pressed, y + 6, capProbe.ky + capProbe.capH)
  const kx = x + 6
  rect('#4A5878', kx, cap.ky, cap.keyW, cap.capH)
  rect('#FFFFFF', kx + 1, cap.ky + 1, cap.keyW - 2, cap.faceH)
  rect(P.keySide, kx + 1, cap.sideY, cap.keyW - 2, cap.sideH)
  for (let i = 0; i < cap.lines.length; i++) {
    let gx = kx + Math.floor((cap.keyW - textWidth(cap.lines[i])) / 2)
    for (const ch of cap.lines[i]) {
      ctx.drawImage(art.glyph(ch), gx, cap.textYs[i])
      gx += GLYPH_W + GLYPH_GAP
    }
  }
  ctx.drawImage(art.platform, x + 8, y + 42)
  ctx.drawImage(art.ghost, x + 23, y + 26)
  ctx.drawImage(art.leap, x + 23, y + 4)
  // From Pip down to the ghost he left.
  rect(P.arrow, x + 30, y + 20, 2, 3)
  rect(P.arrow, x + 28, y + 23, 6, 1)
  rect(P.arrow, x + 29, y + 24, 4, 1)
  rect(P.arrow, x + 30, y + 25, 2, 1)

  // Beat 2 — the drop: a down arrow into the well, the glow seed at the bottom in its own light.
  const cx2 = x + 63
  rect(P.arrow, cx2 - 1, y + 4, 3, 6)
  rect(P.arrow, cx2 - 3, y + 10, 7, 1)
  rect(P.arrow, cx2 - 2, y + 11, 5, 1)
  rect(P.arrow, cx2 - 1, y + 12, 3, 1)
  rect(P.arrow, cx2, y + 13, 1, 1)
  rect(P.seam, x + 47, rim, 8, 1)
  rect(P.seam, x + 72, rim, 8, 1)
  rect(P.post, x + 55, rim + 1, 16, 26)
  rect(PRISM_PAINT.waterDeep, x + 56, rim + 2, 14, 24)
  rect(PRISM_PAINT.water, x + 57, rim + 13, 12, 12)
  rect(PRISM_PAINT.waterLit, x + 58, rim + 20, 10, 5)
  paintGlowSeed(ctx, palette, x + 55, y + 34)

  // Beat 3 — come back up: the ghost waiting on its platform at the rim, Pip back on it, the way up lit.
  rect(P.seam, x + 84, rim, 8, 1)
  rect(P.seam, x + 116, rim, 5, 1)
  rect(P.post, x + 96, rim + 1, 16, 26)
  rect(PRISM_PAINT.waterDeep, x + 97, rim + 2, 14, 24)
  rect(PRISM_PAINT.water, x + 98, rim + 15, 12, 10)
  // The climb out of the well: an up arrow from its bottom to the rim.
  const cx3 = x + 104
  rect(P.arrow, cx3, rim + 1, 1, 1)
  rect(P.arrow, cx3 - 1, rim + 2, 3, 1)
  rect(P.arrow, cx3 - 2, rim + 3, 5, 1)
  rect(P.arrow, cx3 - 3, rim + 4, 7, 1)
  rect(P.arrow, cx3 - 1, rim + 5, 3, 13)
  ctx.drawImage(art.platform, x + 88, y + 18)
  ctx.drawImage(art.ghost, x + 90, y + 2)
  ctx.drawImage(art.ride, x + 106, y + 2)
}

/** A Chaser-Bot's eyes and its sign: red for Pip, the Echo's blue for an Echo. */
const BOT_ANGER = '#FF4A3D'
const ECHO_BLUE = '#46C8F5'

export { wayIsClear }

/** The ruse board: the pictures on it, and its size. */
interface RuseArt {
  readonly bot: HTMLCanvasElement
  readonly ghost: HTMLCanvasElement
  readonly pip: HTMLCanvasElement
}
const RUSE_W = 116
/** A cargo signal's lamp: its radius, how far it hangs under the roof, its rays' reach, and its colour when lit. */
const SIGNAL_R = 10
const SIGNAL_DROP = 26
const SIGNAL_RAY_R = 24
/** How far the arrow beside a lamp reaches from its middle, so culling keeps the whole arrow in view. */
const SIGNAL_ARROW_REACH = 56
const SIGNAL_GO = '#5CF08A'
/** The brass bell beside a signal's lamp: how far left it hangs, how long it swings, and its profile. */
const SIGNAL_BELL_AT = 16
const SIGNAL_BELL_F = 42
const SIGNAL_BELL_ROWS: readonly (readonly [number, number])[] = [[0, 1], [1, 2], [2, 2], [3, 3], [4, 3], [5, 4]]

/** How long a rung buoy rocks and sends rings out, and how far they go. */
const BUOY_RING_F = 54
const BUOY_RING_R = 34
/** How deep the shallows are over their sand. */
const LOW_WATER_PX = 6
const RUSE_H = 48

/**
 * The ruse in two pictures, left to right, with the cellar's own marks. First: the Echo stands in its
 * ring, and the bot leaves the hatch and runs to it. Then: the chevrons are lit, and Pip goes up.
 */
function drawRuseBoard(ctx: CanvasRenderingContext2D, x: number, base: number, art: RuseArt): void {
  const P = MEADOW_PAINT
  const y = base - BOARD_POST - RUSE_H
  const rect = (colour: string, rx: number, ry: number, w: number, h: number): void => {
    ctx.fillStyle = colour
    ctx.fillRect(x + rx, y + ry, w, h)
  }
  for (const px of [12, RUSE_W - 16]) {
    rect(P.timber, px, -3, 4, RUSE_H + BOARD_POST + 3)
    rect(P.timberLit, px, -3, 1, RUSE_H + BOARD_POST + 3)
  }
  rect(P.timber, 0, 0, RUSE_W, RUSE_H)
  rect(P.timberLit, 0, 0, RUSE_W, 1)
  const stand = (img: HTMLCanvasElement, cx: number, floor: number): void =>
    ctx.drawImage(img, x + cx - Math.round(img.width / 2), y + floor - img.height)
  const half = (RUSE_W - 9) / 2
  for (const [i, left] of [3, 6 + half].entries()) {
    rect(P.fence, left, 3, half, RUSE_H - 6)
    // The court's floor with the hatch in it, and the ring at the far end below.
    rect(P.brickShade, left, 23, 4, 3)
    rect(P.brickShade, left + 19, 23, half - 19, 3)
    rect(P.water, left + half - 22, RUSE_H - 7, 20, 3)
    stand(art.ghost, left + half - 12, RUSE_H - 7)
    if (i === 0) {
      // The bot on its way, over the arrow it runs along.
      stand(art.bot, left + 20, 23)
      rect(P.waterShade, left + 31, 13, 9, 3)
      for (let k = 0; k < 5; k++) rect(P.waterShade, left + 40 + k, 10 + k, 1, 9 - 2 * k)
    } else {
      stand(art.bot, left + half - 12, 23)
      stand(art.pip, left + 12, 25)
      for (const cy of [29, 36]) for (let k = -5; k <= 5; k++) rect(P.poppy, left + 11 + k, cy + Math.abs(k), 1, 3)
    }
  }
}

/** The lure board: its size, its left part with a lane for each ghost, and the frames of one showing. */
export const LURE_W = 112
export const LURE_H = 69
const LURE_LANE_W = 74
const LURE_LANE_H = 31
const LURE_F = 200

interface LureArt {
  readonly still: HTMLCanvasElement
  readonly platform: HTMLCanvasElement
  readonly hover: HTMLCanvasElement
  readonly dive: HTMLCanvasElement
  readonly climb: HTMLCanvasElement
}

/** How far the flying ghost, the gull after it and Pip on the net are on `frame` of a showing, each 0 to 1. */
export function lureAt(frame: number): { readonly ghost: number; readonly gull: number; readonly pip: number } {
  const t = frame % LURE_F
  const over = (from: number, to: number): number => Math.max(0, Math.min(1, (t - from) / (to - from)))
  return { ghost: over(30, 100), gull: over(55, 100), pip: over(80, 150) }
}

/**
 * What a Hook-Gull goes for, in three pictures. Above, a ghost that stands: the gull stays where it is. Below, a
 * ghost that flies, with its trail: the gull leaves its place and dives at it. On the right, while it is away, Pip
 * goes up the net. `frame` is null for a player who wants no motion: the end of the showing stands there then.
 */
function drawLureBoard(ctx: CanvasRenderingContext2D, x: number, base: number, art: LureArt, frame: number | null, P: BoardPaint): void {
  const y = base - BOARD_POST - LURE_H
  const rect = (colour: string, rx: number, ry: number, w: number, h: number): void => {
    ctx.fillStyle = colour
    ctx.fillRect(x + rx, y + ry, w, h)
  }
  for (const px of [12, LURE_W - 16]) {
    rect(P.post, px, -3, 4, LURE_H + BOARD_POST + 3)
    rect(P.postLit, px, -3, 1, LURE_H + BOARD_POST + 3)
  }
  rect(P.post, 0, 0, LURE_W, LURE_H)
  rect(P.postLit, 0, 0, LURE_W, 1)
  rect(P.face, 3, 3, LURE_W - 6, LURE_H - 6)
  rect(P.seam, 3, 3 + LURE_LANE_H, LURE_LANE_W, 1)
  rect(P.seam, 3 + LURE_LANE_W, 3, 1, LURE_H - 6)
  const at = lureAt(frame ?? LURE_F - 1)
  const lay = (img: HTMLCanvasElement, rx: number, ry: number): void => ctx.drawImage(img, x + Math.round(rx), y + Math.round(ry))
  const perch = LURE_LANE_W - art.hover.width - 2
  for (let lane = 0; lane < 2; lane++) {
    const floor = 3 + (lane + 1) * LURE_LANE_H - 2
    const go = lane === 0 ? 0 : at.ghost * 24
    if (lane === 1) {
      // The trail that says it flies: longer the further it has come.
      for (let i = 0; i < 3; i++) rect(P.arrow, 6 + i * 2, floor - 6 - i * 5, Math.max(0, go - i * 2), 1)
    }
    lay(art.platform, 6 + go, floor - 5)
    lay(art.still, 6 + go + (art.platform.width - art.still.width) / 2, floor - 4 - art.still.height)
    // The gull at its place, and, for the ghost that flies, down and after it.
    if (lane === 0 || at.gull === 0) lay(art.hover, perch, 5 + lane * LURE_LANE_H)
    else lay(art.dive, perch - at.gull * 16, 5 + LURE_LANE_H + at.gull * 8)
  }
  // The net, the way up, and Pip on it.
  const net = 3 + LURE_LANE_W + 6
  for (let ry = 5; ry < LURE_H - 5; ry += 6) rect(P.seam, net, ry, 20, 1)
  for (let rx = 0; rx <= 20; rx += 5) rect(P.seam, net + rx, 5, 1, LURE_H - 10)
  rect(P.arrow, net + 9, 11, 3, 7)
  for (let i = 0; i < 5; i++) rect(P.arrow, net + 10 - i, 6 + i, 1 + i * 2, 1)
  lay(art.climb, net + 10 - art.climb.width / 2, LURE_H - 6 - art.climb.height - at.pip * 24)
}

/** The line spacing of a keycap's wrapped label: one overlay-font line (7 px) and 1 px between lines. */
const KEYCAP_LINE_H = GLYPH_H + 1

/**
 * Split a key name into lines of at most `maxChars` characters: at a '+' when one falls inside the first
 * `maxChars` (the run key and the Echo key stay whole where they can), otherwise at the character. Every
 * line is non-empty and at most `maxChars` long; a name that already fits stays on one line.
 */
function wrapKeyLabel(label: string, maxChars: number): string[] {
  const lines: string[] = []
  let rest = label
  while (rest.length > maxChars) {
    let cut = maxChars
    const plus = rest.lastIndexOf('+', maxChars - 1)
    if (plus >= 0) cut = plus + 1
    lines.push(rest.slice(0, cut))
    rest = rest.slice(cut)
  }
  lines.push(rest)
  return lines
}

/** A keycap's width for its lines: the widest line plus the side padding, at least `minW`. */
function keycapWidth(lines: readonly string[], minW: number, pad: number): number {
  let widest = 0
  for (const line of lines) widest = Math.max(widest, textWidth(line))
  return Math.max(minW, widest + pad)
}

/** One room's sign laid out: its board box (the top-left corner, in level px) and its keycap, if any. */
interface SignBox {
  readonly left: number
  readonly top: number
  readonly w: number
  readonly h: number
  readonly picW: number
  readonly keyLines: readonly string[] | null
  readonly keyW: number
}

/**
 * Where a room's sign stands and how big its board is. A keycap board keeps the 44 px board's right edge
 * (cellX + 22) and grows to the left only; a key name too long for the space left of that edge (to the map's
 * own left edge) wraps into lines, and every extra line grows the board upward (the bottom stays on its post).
 */
/** What a sign board draws: a room's sign, or a level's own `signs` entry (no Echo row). */
type SignSpec = {
  readonly echoes?: number | null
  readonly picture: EchoPicture
  readonly key?: SignKey
  readonly sign: { readonly col: number; readonly row: number }
}

function echoSignBox(room: SignSpec, state: WorldState): SignBox {
  if (room.picture === 'stompStep') {
    // The wide step-1 sign: two panels side by side at the boards' size, between the wall and the wheel,
    // its foot lifted clear of the ghost display and the lamp (see `stomp-sign.ts`).
    const box = stompSignBox(room.sign.col, room.sign.row)
    return { left: box.x, top: box.y, w: box.w, h: box.h, picW: 24, keyLines: null, keyW: 0 }
  }
  if (room.picture === 'leads') {
    // The wide step-2 sign: two panels side by side at the boards' size, on the chamber floor before the
    // threshold (see `lead-sign.ts`).
    const box = leadSignBox(room.sign.col, room.sign.row)
    return { left: box.x, top: box.y, w: box.w, h: box.h, picW: 24, keyLines: null, keyW: 0 }
  }
  if (room.picture === 'thrownLeft') {
    // 5-3's thrown-left sign: two dark scenes stacked on the board's own face (see `thrown-sign.ts`).
    const box = thrownSignBox(room.sign.col, room.sign.row)
    return { left: box.x, top: box.y, w: box.w, h: box.h, picW: 24, keyLines: null, keyW: 0 }
  }
  if (room.picture === 'leapStep') {
    // 5-4 step 3's sign: three dark scenes stacked on the board's own face (see `leap-step-sign.ts`).
    const box = leapStepSignBox(room.sign.col, room.sign.row)
    return { left: box.x, top: box.y, w: box.w, h: box.h, picW: 24, keyLines: null, keyW: 0 }
  }
  if (room.picture === 'thrownStand') {
    // 5-3 3b's left-chamber sign: two dark scenes stacked on the board's own face (see `thrown-stand-sign.ts`).
    const box = thrownStandSignBox(room.sign.col, room.sign.row)
    return { left: box.x, top: box.y, w: box.w, h: box.h, picW: 24, keyLines: null, keyW: 0 }
  }
  const ghosts = room.echoes ?? 0
  const rowW = ghosts > 0 ? ghosts * WorldPainter.GHOST_W + (ghosts - 1) * WorldPainter.GHOST_GAP : 0
  const picW = room.picture === 'lures' ? 52 : 24
  const keyLabel =
    room.key === undefined
      ? null
      : room.key === 'run-echo'
        ? `${state.runKey ?? DEFAULT_RUN_KEY}+${state.echoKey ?? DEFAULT_ECHO_KEY}`
        : (state.echoKey ?? DEFAULT_ECHO_KEY)
  const cellX = Math.round(room.sign.col * TILE + TILE / 2)
  const maxBoardW = Math.max(44, cellX + 22)
  const maxKeyW = maxBoardW - 8
  const maxChars = Math.max(1, Math.floor((maxKeyW - 5) / (GLYPH_W + GLYPH_GAP)))
  const keyLines = keyLabel === null ? null : wrapKeyLabel(keyLabel, maxChars)
  const keyW = keyLines === null ? 0 : keycapWidth(keyLines, 15, 6)
  const baseH = room.picture === 'throws' || room.picture === 'carried' ? 42 : room.picture === 'lures' ? 51 : 28
  const boardH = baseH + (keyLines === null ? 0 : (keyLines.length - 1) * KEYCAP_LINE_H)
  const boardW = keyLines === null ? Math.max(44, rowW + 8, picW + 4) : Math.max(44, keyW + 8, picW + 4)
  const left = keyLines === null ? Math.round(cellX - boardW / 2) : cellX + 22 - boardW
  const bottom = (room.sign.row + 1) * TILE - 6
  return { left, top: bottom - boardH, w: boardW, h: boardH, picW, keyLines, keyW }
}

interface DepartArt {
  readonly idle: HTMLCanvasElement
  readonly leap: HTMLCanvasElement
  readonly still: HTMLCanvasElement
  readonly platform: HTMLCanvasElement
  readonly puffs: readonly HTMLCanvasElement[]
  /** The keys' letters on the board's keycaps. */
  readonly glyph: (ch: string) => HTMLCanvasElement
}
/** The dark line of a painted board: its keys' edges, and the ship and dock on this one. */
const BOARD_DARK = '#4A5878'
/** The board's floor line, its water line and the Echo's height over the floor, in px. */
const DEPART_FLOOR = 51
const DEPART_WATER = 58
const DEPART_UP = 20
/** Where he stands on the dock, how far he goes, her stern before she sails, and how far she goes. */
const DEPART_PIP = { x: 16, way: 94 } as const
const DEPART_SHIP = { x: 46, way: 45, w: 38 } as const

/** The gap between the departure board's two keycaps. */
const DEPART_CAP_GAP = 3

/** A departure board laid out: its keycap lines and widths, the band's height and its top y on the board's posts. */
interface DepartLayout {
  readonly runLines: readonly string[]
  readonly echoLines: readonly string[]
  readonly runW: number
  readonly echoW: number
  readonly bandH: number
  readonly boardH: number
  readonly y: number
}

/**
 * Lay out a departure board: each keycap fits half the band's inner width; a name too long for its share
 * wraps into lines, and every extra line grows the board upward (its bottom stays on its posts).
 */
function departureLayout(base: number, post: number, echoKey: string, runKey: string): DepartLayout {
  const maxCapW = Math.floor((DEPART_W - 12 - DEPART_CAP_GAP) / 2)
  const maxChars = Math.max(1, Math.floor((maxCapW - 7) / (GLYPH_W + GLYPH_GAP)))
  const runLines = wrapKeyLabel(runKey, maxChars)
  const echoLines = wrapKeyLabel(echoKey, maxChars)
  const runW = keycapWidth(runLines, 17, 8)
  const echoW = keycapWidth(echoLines, 17, 8)
  const capH = (lines: readonly string[]): number => 17 + (lines.length - 1) * KEYCAP_LINE_H
  const bandH = Math.max(DEPART_BAND_H, Math.max(capH(runLines), capH(echoLines)) + 2)
  const boardH = DEPART_ANIM_H + bandH
  return { runLines, echoLines, runW, echoW, bandH, boardH, y: base - post - boardH }
}

/**
 * A departure board's painted box: the board (its wrapped key band included), its posts' tips 3 px above the
 * board and their feet on the floor line. The cull and the drawing read the same box.
 */
export function departureBoardBox(col: number, floorRow: number, post: number, echoKey: string, runKey: string): { readonly x: number; readonly y: number; readonly w: number; readonly h: number } {
  const layout = departureLayout(floorRow * TILE, post, echoKey, runKey)
  return { x: Math.round(col * TILE), y: layout.y - 3, w: DEPART_W, h: layout.boardH + post + 3 }
}

/**
 * How to catch a ship that leaves, in one moving picture: he leaps off the dock and she casts off on the same
 * frame, a fast Echo carries him after her, he stands still on it until he is over her deck, and drops. `frame` is
 * null for a player who wants no motion: he then stands over her deck, with the arrow down to it.
 *
 * The board's top band is reserved for the two keycaps (the run key, then the Echo key) and the picture lies
 * below it, so no pose of the jump ever passes under a keycap. A long key name is wrapped to fit its share of
 * the band, so the label never leaves the board.
 */
function drawDepartureBoard(ctx: CanvasRenderingContext2D, x: number, base: number, post: number, art: DepartArt, frame: number | null, P: BoardPaint, echoKey = 'C', runKey = 'SHIFT'): void {
  const L = departureLayout(base, post, echoKey, runKey)
  const { runLines, echoLines, runW, echoW, bandH, boardH, y } = L
  const capH = (lines: readonly string[]): number => 17 + (lines.length - 1) * KEYCAP_LINE_H
  const rect = (colour: string, rx: number, ry: number, w: number, h: number): void => {
    ctx.fillStyle = colour
    ctx.fillRect(x + Math.round(rx), y + Math.round(ry), Math.round(w), h)
  }
  // The picture's own rects sit under the key strip: the board's y plus the band.
  const ay = y + bandH
  const arect = (colour: string, rx: number, ry: number, w: number, h: number): void => {
    ctx.fillStyle = colour
    ctx.fillRect(x + Math.round(rx), ay + Math.round(ry), Math.round(w), h)
  }
  const H = HARBOUR_PAINT
  for (const px of [14, DEPART_W - 18]) {
    rect(P.post, px, -3, 4, boardH + post + 3)
    rect(P.postLit, px, -3, 1, boardH + post + 3)
  }
  rect(P.post, 0, 0, DEPART_W, boardH)
  rect(P.postLit, 0, 0, DEPART_W, 1)
  rect(P.face, 3, 3, DEPART_W - 6, boardH - 6)
  const keycap = (lines: readonly string[], capW: number, kx: number, ky: number): void => {
    const h = capH(lines)
    rect('#4A5878', kx, ky, capW, h)
    rect('#FFFFFF', kx + 1, ky + 1, capW - 2, h - 5)
    rect(P.keySide, kx + 1, ky + h - 4, capW - 2, 4)
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i]!
      let gx = Math.round(kx + Math.floor((capW - textWidth(line)) / 2))
      for (const ch of line) {
        ctx.drawImage(art.glyph(ch), x + gx, y + ky + 4 + i * KEYCAP_LINE_H)
        gx += GLYPH_W + GLYPH_GAP
      }
    }
  }
  keycap(runLines, runW, 6, 1)
  keycap(echoLines, echoW, 6 + runW + DEPART_CAP_GAP, 1)
  const at = departAt(frame ?? DEPART_STILL)
  // The water, and the dock he leaves.
  arect(H.water, 3, DEPART_WATER, DEPART_W - 6, DEPART_ANIM_H - 3 - DEPART_WATER)
  arect(H.waterLit, 3, DEPART_WATER, DEPART_W - 6, 1)
  arect(BOARD_DARK, 3, DEPART_FLOOR, 27, 2)
  arect(H.wood, 3, DEPART_FLOOR + 2, 27, 4)
  arect(H.pileShade, 20, DEPART_FLOOR + 6, 4, 8)
  // The ship: her steam blows back, and her wake shows how far she has gone.
  const sx = DEPART_SHIP.x + Math.round(at.ship * DEPART_SHIP.way)
  const moving = at.ship > 0
  if (moving) {
    // An arrow in the water, from her berth to where she is now.
    const bow = sx + DEPART_SHIP.w - 12
    arect(H.flagWhite, DEPART_SHIP.x, DEPART_WATER + 4, bow - DEPART_SHIP.x, 2)
    for (let i = 0; i < 4; i++) arect(H.flagWhite, bow + i, DEPART_WATER + 1 + i, 1, 8 - i * 2)
  }
  // Under way one puff is left of it, so it never hides who flies over her.
  for (let i = 0; i < (moving ? 1 : 3); i++) {
    const puff = art.puffs[i]
    const back = moving ? 5 : 1 + i * 2
    ctx.drawImage(puff, x + sx + 14 - back - Math.floor(PUFF_SIZE / 2), ay + DEPART_FLOOR - 17 - i * 5 - Math.floor(PUFF_SIZE / 2))
  }
  arect(BOARD_DARK, sx + 11, DEPART_FLOOR - 16, 7, 10)
  arect(H.flagCoral, sx + 11, DEPART_FLOOR - 12, 7, 3)
  arect(P.post, sx + 7, DEPART_FLOOR - 7, 21, 7)
  for (let i = 0; i < 3; i++) arect(H.pane, sx + 10 + i * 6, DEPART_FLOOR - 5, 3, 3)
  for (let v = 0; v < 9; v++) arect(v === 1 ? H.flagWhite : BOARD_DARK, sx + (v >> 2), DEPART_FLOOR + v, DEPART_SHIP.w - (v >> 2) - v, 1)
  // His way so far, as the trail of a fast Echo.
  const floor = DEPART_FLOOR - at.up * DEPART_UP
  const px = DEPART_PIP.x + at.pip * DEPART_PIP.way
  const ex = DEPART_PIP.x + at.echo * DEPART_PIP.way
  const line = DEPART_FLOOR - DEPART_UP
  if (at.echoThere) {
    const from = DEPART_PIP.x + 0.12 * DEPART_PIP.way - 6
    for (let i = 0; i < 3; i++) arect(P.arrow, from + i * 5, line - 2 - i * 5, Math.max(0, ex - art.platform.width / 2 - 3 - from - i * 5), 1)
    ctx.drawImage(art.platform, x + Math.round(ex - art.platform.width / 2), ay + line)
    if (at.up < 0.98) ctx.drawImage(art.still, x + Math.round(ex - art.still.width / 2), ay + line + 1 - art.still.height)
  }
  // Over her deck: down here.
  if (at.pip === 1 && at.up > 0.2) {
    const tip = DEPART_FLOOR - 2
    arect(BOARD_DARK, ex - 3, tip - 14, 7, 9)
    for (let i = 0; i < 7; i++) arect(BOARD_DARK, ex - i, tip - i, 1 + i * 2, 1)
    arect(H.flagGilt, ex - 2, tip - 13, 5, 8)
    for (let i = 0; i < 5; i++) arect(H.flagGilt, ex - i, tip - 1 - i, 1 + i * 2, 1)
  }
  const pip = at.airborne ? art.leap : art.idle
  ctx.drawImage(pip, x + Math.round(px - pip.width / 2), ay + Math.round(floor) + (at.up === 1 ? 1 : 0) - pip.height)
}

/**
 * Every tile character `drawProps` paints, and the painter that draws it. This map is the only place
 * a prop tile is registered, so a shipped level using a character with no entry here fails
 * `tile-coverage.test.ts` by name instead of shipping an invisible prop.
 */
export const PROP_TILES: ReadonlyMap<string, PropPainter> = new Map([
  [SIGN, DRAW_SIGN],
  [HINT_STONE, DRAW_HINT_STONE],
  [CHECKPOINT, DRAW_CHECKPOINT],
  [CHECKPOINT_AT_HEIGHT, DRAW_CHECKPOINT],
  [GOAL, DRAW_GOAL],
  [ECHO_SWITCH, DRAW_ECHO_SWITCH],
  [SECRET_SWITCH, DRAW_SECRET_SWITCH],
  [DOOR, DRAW_ECHO_DOOR],
  // A latching door is drawn identically to a plain one; only its open/closed state differs.
  [LATCHED_DOOR, DRAW_ECHO_DOOR],
  [MOVING_WALL, DRAW_MOVING_WALL],
  [PISTON, DRAW_PISTON],
  // The phase tiles are the same machine on a different clock (D3); the sim places a prop for each.
  [PISTON_PHASE_1, DRAW_PISTON],
  [PISTON_PHASE_2, DRAW_PISTON],
  [PISTON_PHASE_3, DRAW_PISTON],
  [WINDMILL, DRAW_WINDMILL],
  [RELIC_COIN, DRAW_RELIC_COIN],
  [WIND_RIGHT, DRAW_WIND],
  [WIND_LEFT, DRAW_WIND],
  [WATER, DRAW_WATER],
  [FLOW_RIGHT, DRAW_FLOW_RIGHT],
  [FLOW_LEFT, DRAW_FLOW_LEFT],
  [SPARK_EEL, DRAW_SPARK_EEL],
  [CONVEYOR_RIGHT, DRAW_CONVEYOR_RIGHT],
  [CONVEYOR_LEFT, DRAW_CONVEYOR_LEFT],
  [SAW_BLADE, DRAW_SAW_BLADE],
  [UPDRAFT, DRAW_UPDRAFT],
  [FAN_RIGHT, DRAW_FAN_RIGHT],
  [FAN_LEFT, DRAW_FAN_LEFT],
  [TIMED_DOOR, DRAW_TIMED_DOOR],
  // The phase tiles are the same door on a different clock; K is the switch-started door.
  [TIMED_DOOR_PHASE_1, DRAW_TIMED_DOOR],
  [TIMED_DOOR_PHASE_2, DRAW_TIMED_DOOR],
  [TIMED_DOOR_PHASE_3, DRAW_TIMED_DOOR],
  [SWITCH_TIMED_DOOR, DRAW_TIMED_DOOR],
])

/**
 * The tile characters that spawn a moving entity rather than standing a prop on the cell: Pip's
 * spawn, the enemies and Nimbus. Each is drawn from the sim's own list, so a character listed here
 * with no spawner — or a spawner with no entry here — is a level character nothing ever shows.
 */
export const ENTITY_TILES: ReadonlyMap<string, 'player' | 'enemy' | 'nimbus'> = new Map([
  [SPAWN, 'player'],
  [GEAR_GOOMBA, 'enemy'],
  [STEAM_TURTLE, 'enemy'],
  [SPIKE_BEETLE, 'enemy'],
  [GUST_WING, 'enemy'],
  [CHASER_BOT, 'enemy'],
  [CRATE_CRAB, 'enemy'],
  [HOOK_GULL, 'enemy'],
  [HOOK_GULL_ON_NET, 'enemy'],
  [GLOW_BAT, 'enemy'],
  [MIRROR_SLIME, 'enemy'],
  [ROYAL_BEETLE, 'enemy'],
  [ROYAL_CHASER, 'enemy'],
  [DREAM_EATER, 'enemy'],
  [NIMBUS, 'nimbus'],
])

/** One frame of a kit's moving piece, as a canvas. */
function paintKitMask(mask: readonly string[], colour: (ch: string) => string): HTMLCanvasElement {
  return artCanvas(mask[0].length, mask.length, (ctx) => {
    mask.forEach((row, y) => {
      ;[...row].forEach((ch, x) => {
        if (ch === CLEAR) return
        ctx.fillStyle = colour(ch)
        ctx.fillRect(x, y, 1, 1)
      })
    })
  })
}

/** One step of a turning wheel, as a square canvas: `ink` names each pixel's colour, or none. */
function paintWheel(size: number, ink: (x: number, y: number) => keyof typeof MEADOW_PAINT | null): HTMLCanvasElement {
  return artCanvas(size, size, (ctx) => {
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const name = ink(x, y)
        if (name === null) continue
        ctx.fillStyle = MEADOW_PAINT[name]
        ctx.fillRect(x, y, 1, 1)
      }
    }
  })
}

/** How far a gate's leaf travels a frame: hauled up in a dozen, down in three. */
const GATE_UP_PX = 5
const GATE_DOWN_PX = 16
/** A gate at the end of a lift is seen from afar: it takes most of a second, so the eye can follow it up. */
const GUIDED_GATE_UP_PX = 1.5
/** How much of a raised leaf still shows under a stone lintel. */
const GATE_TOE_PX = 6
/** How long the dust of a fallen gate rolls. */
const GATE_DUST_F = 16

/** The hanging gear's outer radius in px, a little past its tile so it reads across a hall. */
const GEAR_R = 12
const GEAR_TEETH = 8
/** The steps of its turn from one tooth to the next. */
const GEAR_STEPS = 6

/** One step of the gear, in the palette's own steel and Echo blue, edged all round. */
function paintGear(step: number, lit: boolean, palette: Palette): HTMLCanvasElement {
  const side = GEAR_R * 2
  return artCanvas(side, side, (ctx) => {
    const inside = (x: number, y: number): boolean => {
      const dx = x + 0.5 - GEAR_R
      const dy = y + 0.5 - GEAR_R
      const turn = (Math.atan2(dy, dx) / (Math.PI * 2)) * GEAR_TEETH + step / GEAR_STEPS + GEAR_TEETH
      return Math.hypot(dx, dy) < (turn % 1 < 0.5 ? GEAR_R : GEAR_R - 3)
    }
    for (let y = 0; y < side; y++) {
      for (let x = 0; x < side; x++) {
        if (!inside(x, y)) continue
        const dx = x + 0.5 - GEAR_R
        const dy = y + 0.5 - GEAR_R
        const r = Math.hypot(dx, dy)
        const edge = !inside(x - 1, y) || !inside(x + 1, y) || !inside(x, y - 1) || !inside(x, y + 1)
        ctx.fillStyle =
          edge || (r > 5 && r < 6.2) ? palette.outline
          : r >= 6.2 ? (dx + dy < 0 ? palette.steelPale : palette.steelMid)
          : lit && r < 3 ? palette.white
          : lit || dx + dy < -4 ? palette.echoRim
          : palette.echo
        ctx.fillRect(x, y, 1, 1)
      }
    }
  })
}
const GEARS = new WeakMap<Palette, readonly HTMLCanvasElement[]>()

/** The gear at rest first, then the lit one's steps. */
function gearsFor(palette: Palette): readonly HTMLCanvasElement[] {
  let gears = GEARS.get(palette)
  if (gears === undefined) {
    gears = [paintGear(0, false, palette), ...Array.from({ length: GEAR_STEPS }, (_, i) => paintGear(i, true, palette))]
    GEARS.set(palette, gears)
  }
  return gears
}

/** A kit level's Echo switch: a big blue gear on a chain. Pressed, it turns and its heart lights up. */
const DRAW_KIT_GEAR: PropPainter = (ctx, cell, _frame, state, palette = INK) => {
  const sw = switchAt(state, cell.x, cell.floor - TILE)
  if (sw === undefined) return
  const gears = gearsFor(palette)
  const img = switchPressed(sw, pressBox(state.player), state.echoes, state.enemies, state.echoRooms !== undefined) ? gears[1 + (Math.floor(state.frames / 3) % GEAR_STEPS)] : gears[0]
  ctx.drawImage(img, sw.x + sw.w / 2 - GEAR_R, sw.y + sw.h / 2 - GEAR_R)
}

/** The harbour switch's two plates, baked once: the idle brass plate and the lit one. */
const HARBOUR_SWITCHES: { idle?: HTMLCanvasElement; lit?: HTMLCanvasElement } = {}

function harbourSwitchPlate(lit: boolean): HTMLCanvasElement {
  const key = lit ? 'lit' : 'idle'
  HARBOUR_SWITCHES[key] ??= paintKitMask(harbourSwitchMask(lit), harbourSwitchColour)
  return HARBOUR_SWITCHES[key] as HTMLCanvasElement
}

/**
 * The harbour's Echo switch: a brass plate with a big Echo-blue button on a brass-capped post, in the
 * same footprint as the other kits' switch so the box Pip and an Echo press is the one drawn. Pressed it
 * sinks by `SWITCH_SINK_PX` and its button lights, with an Echo glow behind it, so the press reads on
 * the same frame as the door opens.
 */
const DRAW_HARBOUR_SWITCH: PropPainter = (ctx, cell, _frame, state) => {
  const sw = switchAt(state, cell.x, cell.floor - TILE)
  if (sw === undefined) return
  const pressed = switchPressed(sw, pressBox(state.player), state.echoes, state.enemies, state.echoRooms !== undefined)
  const img = harbourSwitchPlate(pressed)
  const x = Math.round(sw.x + sw.w / 2 - SWITCH_PLATE_W / 2)
  const y = cell.floor - SWITCH_PLATE_H
  if (!pressed) {
    ctx.globalAlpha = 0.94
    ctx.drawImage(img, x, y)
    ctx.globalAlpha = 1
    return
  }
  ctx.globalAlpha = 0.32
  ctx.fillStyle = INK.echo
  ctx.beginPath()
  ctx.arc(cell.x + TILE / 2, y + SWITCH_PLATE_H / 2, 15, 0, Math.PI * 2)
  ctx.fill()
  ctx.globalAlpha = 1
  const sunk = img.height - SWITCH_SINK_PX
  ctx.drawImage(img, 0, 0, img.width, sunk, x, y + SWITCH_SINK_PX, img.width, sunk)
}

/** The bell's body, painted once per palette. */
const BELLS = new WeakMap<Palette, HTMLCanvasElement>()

function bellFor(palette: Palette): HTMLCanvasElement {
  let canvas = BELLS.get(palette)
  if (canvas !== undefined) return canvas
  canvas = artCanvas(BELL_W, BELL_H, (ctx) => {
    const inks = { edge: palette.outline, brass: palette.brass, lit: palette.brassLight, dark: palette.brassDark }
    for (let y = 0; y < BELL_H; y++) {
      for (let x = 0; x < BELL_W; x++) {
        const ink = bellInk(x, y)
        if (ink === null) continue
        ctx.fillStyle = inks[ink]
        ctx.fillRect(x, y, 1, 1)
      }
    }
  })
  BELLS.set(palette, canvas)
  return canvas
}

/** True when Pip is at the goal: the box is the sim's own, `overlapsGoal`. */
function atGoal(player: PlayerState, x: number, floor: number): boolean {
  return player.x + PLAYER_W > x && player.x < x + TILE && player.y + player.h > floor - 3 * TILE && player.y < floor
}

/** A stamp's red: darker than Pip and than the brick. */
const STAMP_RED = '#9E2B2F'
const STAMP_LIT = '#CF4A48'
const STAMP_DARK = '#671B22'

/** What a kit's gate shows between frames: how much of its leaf hangs in the doorway, and when it last fell. */
interface GateView {
  readonly gate: SluiceGate
  /** Open sky over the lintel: the leaf is seen standing up there while it is raised. */
  readonly tall: boolean
  hangs: number
  fell: number
}

/** One room's gate-face plate: the room, how many faces it shows, and the plate's box in level px. */
interface GateFacePlate {
  readonly room: number
  readonly count: number
  readonly box: GateFacesBox
}

/**
 * A kit level's whole static play layer and the colours of its grid. The one place a kit's name picks
 * its tiles, and exported so the harbour's test can prove no meadow tile comes out of it.
 */
export function kitGrid(
  map: TileMap,
  kit: ArtKit,
  palette: Palette,
  pad: Pad = NO_PAD,
): { readonly grid: KitGrid; readonly colours: readonly string[] } {
  return isHarbour(kit)
    ? { grid: harbourGrid(map, kit, pad), colours: harbourColours(palette) }
    : isPrism(kit)
      ? { grid: prismGrid(map, kit, pad), colours: prismColours(palette) }
      : isTempest(kit)
        ? { grid: tempestGrid(map, kit, pad), colours: tempestColours(palette) }
        : isCrown(kit)
          ? { grid: crownGrid(map, kit, pad), colours: crownColours(palette) }
          : isThirteenth(kit)
            ? { grid: thirteenthGrid(map, kit, pad), colours: thirteenthColours(palette) }
            : { grid: meadowGrid(map, kit, pad), colours: meadowColours(palette) }
}

/** The glow round something that shines, as wide as `r` and fading to nothing at its rim. */
function paintLight(light: PrismLight): HTMLCanvasElement {
  return artCanvas(light.r * 2, light.r * 2, (ctx, canvas) => {
    const glow = ctx.createRadialGradient(light.r, light.r, 1, light.r, light.r, light.r)
    glow.addColorStop(0, `${light.colour}FF`)
    glow.addColorStop(0.35, `${light.colour}66`)
    glow.addColorStop(1, `${light.colour}00`)
    ctx.fillStyle = glow
    ctx.fillRect(0, 0, canvas.width, canvas.height)
  })
}

/** Every sprite in one palette's colours: the whole atlas and the Echo's rings. Never painted on again. */
export interface Sprites {
  readonly atlas: Atlas
  readonly rings: readonly HTMLCanvasElement[]
  readonly spawnRings: readonly HTMLCanvasElement[]
}

/** The sprites that keep the World 5 gold in The Thirteenth Hour's look: its palette turns brass to slate. */
const WORLD5_GOLD = /^(royal-(beetle|chaser)-|goal-flag$)/

export function bakeSprites(palette: Palette): Sprites {
  // The Thirteenth Hour's look greys its brass, so its World 5 enemies (the Royal Beetle and the Royal
  // Chaser) and the goal flag are baked in the World 5 palette: gold body, gold crown, a golden goal.
  // Every other look bakes them in its own palette, as before.
  const gold = isThirteenthPalette(palette)
  // The look's slate steel greys the gear's rim: its echo switches are baked one step lighter (steelMid
  // reads as steelLight), so the gears at 15 and 171 stand out against the night sky.
  const lighter = gold ? { ...palette, steelMid: palette.steelLight } : palette
  const inkFor = (name: string): Palette => (gold && WORLD5_GOLD.test(name) ? CROWN_INK : gold && name === 'echo-switch' ? lighter : palette)
  return {
    atlas: new Map(CATALOGUE.map((anim) => [anim.name, bake(anim.frames, anim.keys, inkFor(anim.name))])),
    rings: animation('echo-timer-ring').frames.map((m) => paint(m, ECHO_KEYS, palette)),
    spawnRings: SPAWN_RING_RADII.map((r) => paint(spawnRingMask(r), ECHO_KEYS, palette)),
  }
}

/** Frames the "SUPER" cue at the midpoint flag stays up, and how long its word is fully opaque. */
export const SUPER_GROW_F = 84
const SUPER_WORD_F = 62
/**
 * How far above its usual spot the flag-growth bubble sits, px: clear of the checkpoint flag
 * standing under the flag tile, with the mushroom on its pole top (Super Pip is 26 px, the flag's
 * top 60 px over his feet; 60 - 26 + 4 - 4 = 34 leaves the mushroom and pennant in view).
 */
const FLAG_BUBBLE_LIFT = 34
/** The full heights of the tempest and crown super-flag pictures (mushroom on the pole top included). */
const TEMPEST_SUPER_H = 57
const CROWN_SUPER_H = 59
const TEMPEST_FLAG_H = 48
const CROWN_FLAG_H = 50

/**
 * True on the frame Pip grows from Small to Super while standing on the midpoint flag — the rule's
 * own trigger, so the sign appears exactly when the growth does and nowhere else.
 */
export function grewSuperAtFlag(
  prev: PowerTier,
  state: { readonly power: PowerTier; readonly player: { readonly x: number; readonly y: number; readonly h: number }; readonly superCheckpoint?: { readonly x: number; readonly y: number } | null },
): boolean {
  if (prev !== 'small' || state.power !== 'super' || state.superCheckpoint == null) return false
  const tile = state.superCheckpoint
  const p = state.player
  return p.x + PLAYER_W > tile.x && p.x < tile.x + TILE && p.y + p.h > tile.y && p.y < tile.y + TILE
}

/**
 * How many columns of the room's own material are baked beside each edge for a view `viewW` wide: a
 * room narrower than the view gets enough to fill it from either edge, plus one for the screen shake.
 * A room at least as wide as the view gets none — the camera keeps the view inside the map — so a
 * wide level is drawn exactly as before, its own shake and all.
 */
export function widePad(map: TileMap, viewW: number): number {
  if (map.cols === 0 || map.cols * TILE >= viewW) return 0
  return Math.ceil(viewW / TILE) - map.cols + 1
}

/** The map with `pad` columns on each side, each copying the edge column's tiles. */
function extendMap(map: TileMap, pad: number): TileMap {
  return {
    cols: map.cols + pad * 2,
    rows: map.rows,
    tiles: map.tiles.map((row) => row[0]!.repeat(pad) + row + row[map.cols - 1]!.repeat(pad)),
  }
}

/** A level's baked play layer and the pad baked beside it on each side. */
interface BakedLevel {
  readonly canvas: HTMLCanvasElement
  readonly pad: number
}

export class WorldPainter {
  /** The level's own colours: the base `INK` for 1-1, a themed table for the others. */
  private readonly palette: Palette
  /** Room 4's drawing look, reused each frame so the fixed draw allocates nothing. */
  private readonly clockLook: {
    reducedMotion: boolean
    lampGhost?: 'home' | 'carried' | 'out'
    echoes: readonly { readonly x: number; readonly y: number; readonly w: number; readonly h: number; readonly life?: number; readonly maxLife?: number }[]
    gold: boolean
    echoKey?: string
  } = { reducedMotion: false, echoes: [], gold: false }
  /** The art kit the level opted into, or undefined for the original tiles. */
  private readonly kit: ArtKit | undefined
  /** The kit's pinwheel heads, one canvas per step of a quarter turn. Baked on first use. */
  private pinwheels: readonly HTMLCanvasElement[] | null = null
  /** The harbour's flying cargo flag, one canvas per step of its ripple. Baked on first use. */
  private flags: readonly HTMLCanvasElement[] | null = null
  /** The prism kit's rim light round an enemy, one per sprite frame and colour, and the glows behind it. */
  private readonly rims = new Map<string, WeakMap<HTMLCanvasElement, HTMLCanvasElement>>()
  private readonly enemyGlows = new Map<string, HTMLCanvasElement>()
  /** The prism kit's lights, each with its painted glow. Baked on first use. */
  private lights: readonly { readonly light: PrismLight; readonly glow: HTMLCanvasElement }[] | null = null
  private board: BoardArt | null = null
  private leapBoard: LeapBoardArt | null = null
  private stompSign: StompSignArt | null = null
  private leapStepSign: LeapStepSignArt | null = null
  private thrownStandSign: ThrownStandSignArt | null = null
  private leadSign: LeadSignArt | null = null
  /** The wide step-2 sign's Echo key layout, kept per bound key name so a frame allocates nothing. */
  private leadSignKey: { readonly name: string; readonly layout: KeyLayout } | null = null
  /** 5-4 step 3's sign Echo key layout, kept per bound key name so a frame allocates nothing. */
  private leapStepKey: { readonly name: string; readonly layout: KeyLayout } | null = null
  private lureArt: LureArt | undefined
  private departArt: DepartArt | undefined
  /** 5-3's wide thrown-left sign art: its glyphs and mini Pip, baked on first use. */
  private thrownSign: ThrownSignArt | null = null
  /** The steps of a puff of steam. Baked on first use. */
  private puffs: readonly HTMLCanvasElement[] | null = null
  /** The frame each departing ship got ready on, by her place in the kit's list; -1 while she lies at rest. */
  private readonly readyAt: number[] = []
  /** The last frame each of them moved on, so that her steam stands over her again once she lies still. */
  private readonly movedAt: number[] = []
  /** The harbour's bell buoy, its lamp dark. Baked on first use. */
  private buoy: HTMLCanvasElement | null = null
  /** The harbour's sails, each with one canvas per step of the wind. Baked on first use. */
  private sails: readonly { readonly frames: readonly HTMLCanvasElement[]; readonly x: number; readonly y: number }[] | null = null
  /** All that is ever painted of the kit's guarded way, measured on first use. */
  private wayBox: WayBounds | null = null
  /** Each piece of moving cargo with its sling, baked on first use. */
  private readonly cargoArt = new Map<CargoSpec, HTMLCanvasElement>()
  private wheels: readonly HTMLCanvasElement[] | null = null
  private readonly chains: readonly (readonly (readonly [number, number])[])[]
  /** What the kit's machinery shows: each gate's leaf, and how far the wheel has turned. */
  private readonly gates = new WeakMap<readonly Door[], readonly GateView[]>()
  /** The gate-face plates of a run's doors, found once: each room with `gateFaces`, its lamp count and plate box. */
  private readonly gateFacePlates = new WeakMap<readonly Door[], readonly GateFacePlate[]>()
  /** The gate faces' looks, refilled per plate (one array for the painter, so a frame allocates nothing). */
  private readonly gateFaceLooks: GateFaceLook[] = []
  private readonly falls = new Map<number, HTMLCanvasElement>()
  private readonly cogs = new Map<number, readonly HTMLCanvasElement[]>()
  /** The indoor clocks' hands by reach: the step they stand at, and its picture. The next step replaces it. */
  private readonly hands = new Map<number, { readonly step: number; readonly img: HTMLCanvasElement }>()
  private wheelTurn = 0
  /** The tick on which the bell was rung, or null while it hangs still. */
  private rung: number | null = null
  private machineFrame = 0
  private readonly atlas: Atlas
  private readonly ghosts = new Map<string, Baked>()
  private readonly flashGhosts = new Map<string, Baked>()
  private readonly edgeGhosts = new Map<string, Baked>()
  private readonly runGhosts = new Map<string, Baked>()
  private readonly rings: readonly HTMLCanvasElement[]
  private readonly spawnRings: readonly HTMLCanvasElement[]
  /**
   * The static tiles of each map, baked once. A WeakMap, so a reset's discarded map is collected
   * rather than accumulating a canvas per restart, while a preview's cached map keeps its bake.
   */
  private readonly levels = new WeakMap<TileMap, BakedLevel>()
  /**
   * The prop painters' route to the art, bound once. A module-level table cannot hold `this`, so the
   * lookup is passed in — and it is a field rather than a per-frame closure so a frame allocates
   * nothing here.
   */
  private readonly frameLookup: FrameLookup = (name, index, facing) => this.frame(name, index, facing)
  private readonly moved = { name: '', x: 0, y: 0, w: 0, h: 0 } as { -readonly [K in keyof FixtureSprite]: FixtureSprite[K] }
  /** The first row under the foam of the piers' piles, for a kit with piers. */
  private readonly waterline: number | null
  private readonly ferry: { -readonly [K in keyof FerryLook]: FerryLook[K] }
  /** Painted glyph canvases per ink, so a text line costs one drawImage per glyph, not a repaint. */
  private readonly glyphs = new Map<string, Map<string, HTMLCanvasElement>>()
  /** The plain-tile shapes baked for this palette, kept so a level's repaint reuses them. */
  private readonly tileShapes = new Map<string, HTMLCanvasElement>()
  /**
   * The refusal cue's box and text as last drawn, in world coordinates. Null when no cue is up. The
   * browser check reads it to prove the cue reached the canvas at a known place.
   */
  private refusalBox: { text: string; x: number; y: number; w: number; h: number } | null = null
  private grewBox: { text: string; x: number; y: number; w: number; h: number } | null = null
  private secretBox: { text: string; x: number; y: number; w: number; h: number } | null = null
  private nimbusBox: { text: string; x: number; y: number; w: number; h: number } | null = null
  /** The Relic Coin cue's box and text as last drawn, in world coordinates. Null when no cue is up. */
  private coinBox: { text: string; x: number; y: number; w: number; h: number } | null = null
  /** The tier last drawn, and the "SUPER" cue at the midpoint flag: the sim frame it began on, -1 when none is up. */
  private lastPower: PowerTier = 'small'
  private readonly grow = { from: -1, age: -1, x: 0, y: 0 }
  /** What a Prism Hollow room's own kit adds to the shared look; null in every other kit. */
  private readonly room: RoomArt | null
  /** The level's row of pixels at the top of the view this frame. */
  private viewTop = 0
  /** The moving parts of a Tempest Works level; null in every other kit. */
  private readonly tempest: TempestArt | null
  /** What a Crown of Hours level adds to the shared look; null in every other kit. */
  private readonly crown: CrownArt | null
  /** The Thirteenth Hour's look room pictures; null in every other kit. */
  private readonly thirteenth: ThirteenthArt | null
  /** The Royal Beetle's visible fold, per enemy (WeakMaps): used only where the level opts in. */
  private readonly beetleFold = new BeetleFold()
  /** The saws of every other level; Tempest Works draws its own. */
  private readonly saws: SawPictures

  constructor(palette: Palette = INK, kit?: ArtKit, sprites: Sprites = bakeSprites(palette)) {
    this.palette = palette
    this.kit = kit
    this.chains = (isHarbour(kit) || kit?.name === 'windmill-meadows' ? (kit.chains ?? []) : []).map(chainPath)
    this.atlas = sprites.atlas
    this.rings = sprites.rings
    this.spawnRings = sprites.spawnRings
    const piles = isHarbour(kit) ? kit.decor?.find((d) => d.kind === 'piles') : undefined
    this.waterline = piles?.kind === 'piles' ? (piles.row + 1) * TILE + (piles.drop ?? PILE_WATERLINE) + 2 : null
    this.ferry = { frame: this.frameLookup, palette, clock: null, tick: 0, dusk: 0, pipX: 0, pipY: 0, top: 0 }
    this.room = isPrism(kit) ? new RoomArt(kit, palette, this.frameLookup) : null
    this.tempest = isTempest(kit) ? new TempestArt(kit, palette) : null
    this.crown = isCrown(kit) ? new CrownArt(kit) : null
    this.thirteenth = isThirteenth(kit) ? new ThirteenthArt(kit) : null
    this.saws = new SawPictures(plainSaw(palette))
  }

  /**
   * A new run starts the level's storm over (4-4): the painter is kept for the whole run and beyond,
   * so the old run's flash is not carried into the new one.
   */
  resetStorm(): void {
    this.tempest?.resetStorm()
  }

  /**
   * Draw one frame of the world into `ctx`, clearing it first and translating to the camera. The
   * camera is a parameter rather than painter state, so the live frame and a preview still can be
   * drawn from the same painter at different scrolls.
   */
  draw(ctx: CanvasRenderingContext2D, viewW: number, camX: number, camY: number, state: WorldState): void {
    const juice = state.juice
    this.viewTop = Math.floor(camY)
    // Draw between the last two fixed steps, so a display faster than 60 Hz does not judder.
    const px = state.prevX + (state.player.x - state.prevX) * state.alpha
    const py = state.prevY + (state.player.y - state.prevY) * state.alpha
    // The midpoint flag makes Pip Super: notice the growth as it happens, for a short sign at the flag.
    if (prismSuperSign(this.kit) && grewSuperAtFlag(this.lastPower, state)) {
      this.grow.from = state.frames
      this.grow.x = Math.round(px + PLAYER_W / 2)
      this.grow.y = Math.round(py)
    }
    // Its age is the simulation's, not the screen's: the same second at any refresh rate, held by a pause,
    // and dropped by a restart, which sets the frame count back.
    this.grow.age = this.grow.from < 0 ? -1 : state.frames - this.grow.from
    if (this.grow.age < 0 || this.grow.age > SUPER_GROW_F) this.grow.from = this.grow.age = -1
    this.lastPower = state.power

    ctx.clearRect(0, 0, viewW, VIEW_H)
    ctx.save()
    ctx.translate(-camX, -camY)
    // A meadow level's mill stands behind the terrain, planks and all: where one swings past a stone
    // edge it goes behind it.
    const meadow = this.kit?.name === 'windmill-meadows' ? this.kit : undefined
    if (meadow !== undefined) this.drawProps(ctx, viewW, camX, state, WINDMILL)
    const gates = meadow === undefined ? [] : this.stepMachinery(state)
    if (meadow !== undefined) {
      this.drawWheels(ctx, meadow, state, false)
      for (const view of gates) if (view.tall) this.drawRaisedLeaf(ctx, view)
    }
    const kitFrames = juice.reducedMotion ? 0 : state.frames
    // The prism's lamps shine on the cavern behind them, and then, more faintly, on the rock itself.
    if (isPrism(this.kit)) this.drawLights(ctx, viewW, camX, this.kit, kitFrames, 0.5)
    this.room?.look(camX, camY, viewW, VIEW_H)
    this.room?.drawBehind(ctx, state, juice.reducedMotion)
    if (state.wells !== undefined) this.drawWellsBehind(ctx, state.wells, kitFrames)
    if (isHarbour(this.kit)) this.drawSails(ctx, viewW, camX, camY, this.kit, kitFrames)
    // A ferry on her way to another berth passes behind the piers and walls, boiler and all.
    this.drawCargo(ctx, camY, state, true)
    this.drawBossSprites(ctx, camY, state, true)
    this.drawLevel(ctx, state.map, viewW, camX)
    this.crown?.drawPits(ctx, state.map, viewW, camX)
    this.crown?.drawStrips(ctx, viewW, camX, kitFrames)
    this.tempest?.draw(ctx, state.map, viewW, camX, state.frames, juice.reducedMotion, state.fanClock ?? FAN_CLOCK, state.ox?.paint, px, py, camY)
    if (isTempest(this.kit)) {
      for (const { col, floorRow } of this.kit.rides ?? []) {
        const bx = Math.round(col * TILE)
        const base = floorRow * TILE
        // Cull by the board's own box: RIDE_BOARD_W x RIDE_BOARD_H on its post, its tips 3 px above the board.
        if (bx + RIDE_BOARD_W < camX || bx > camX + viewW || base - RIDE_BOARD_H - RIDE_BOARD_POST - 3 > camY + VIEW_H || base < camY) continue
        this.board ??= this.boardArt()
        drawRideOverBoard(ctx, bx, base, this.board, state.echoKey ?? DEFAULT_ECHO_KEY, juice.reducedMotion ? null : state.frames, BOARD_PAINTS[this.kit.name])
      }
      for (const { col, floorRow } of this.kit.windBoards ?? []) {
        // Cull by the board's own painted box (the posts' tips and feet included): nothing off screen is drawn.
        const box = windBoardBox(col, floorRow)
        if (box.x + box.w < camX || box.x > camX + viewW || box.y > camY + VIEW_H || box.y + box.h < camY) continue
        this.board ??= this.boardArt()
        drawWindBoard(ctx, box.x, floorRow * TILE, this.board, juice.reducedMotion ? null : state.frames, BOARD_PAINTS[this.kit.name])
      }
    }
    // Tempest Works pairs a door with its switch by a sign instead of a wire.
    if (state.timedDoors !== undefined && this.tempest === null && this.room?.drawWires(ctx, state, juice.reducedMotion) !== true) drawDoorWires(ctx, state.timedDoors, state.switches, state.frames, this.palette, this.crown === null ? undefined : CROWN_WIRE_DIM, state.map)
    const view = { x: camX, y: camY, w: viewW, h: VIEW_H }
    if (state.roomPictures !== undefined) drawRoomPicturesBehind(ctx, state.roomPictures, state.switches.doors, this.palette, view)
    if (isPrism(this.kit)) {
      this.drawLights(ctx, viewW, camX, this.kit, kitFrames, 0.2, 'lighter')
      this.drawLeapBoards(ctx, viewW, camX, this.kit.leapBoards, state)
      this.drawPassBoards(ctx, viewW, camX, this.kit.cathedral?.passBoards, state)
    }
    if (isHarbour(this.kit)) {
      this.drawBuoys(ctx, viewW, camX, this.kit, state)
      this.drawSignals(ctx, viewW, camX, this.kit, state)
      this.kit.chains?.forEach((chain, c) => this.drawChain(ctx, chain, this.chains[c], state))
      for (const spot of this.kit.echoSpots ?? []) this.drawEchoSpot(ctx, spot, state, camX, camY, viewW, HARBOUR_SPOT)
    }
    if (isHarbour(this.kit)) {
      this.drawLureBoards(ctx, viewW, camX, this.kit, juice.reducedMotion ? null : state.frames)
      this.drawDepartureBoards(ctx, viewW, camX, camY, this.kit, juice.reducedMotion ? null : state.frames, state.echoKey ?? DEFAULT_ECHO_KEY, state.runKey ?? DEFAULT_RUN_KEY)
    }
    if (this.kit !== undefined) this.drawMovers(ctx, viewW, camX, this.kit, juice.reducedMotion ? 0 : state.frames)
    if (meadow !== undefined) {
      this.drawWater(ctx, meadow, juice.reducedMotion ? 0 : state.frames)
      this.drawWheels(ctx, meadow, state, true)
      this.drawCogs(ctx, meadow)
      this.drawDialHands(ctx, meadow, kitFrames)
      this.drawGates(ctx, meadow, state, gates)
    }
    if (meadow !== undefined) {
      this.drawRuseBoards(ctx, meadow)
      for (const spot of meadow.echoSpots ?? []) this.drawEchoSpot(ctx, spot, state, camX, camY, viewW)
      this.drawGuardedWay(ctx, viewW, camX, camY, meadow, state)
    }
    this.tempest?.machines.draw(ctx, state, viewW, camX, camY)
    // The Stormwright's ox sits behind the play and behind the wind: the streaks of the air rows are
    // painted over him by `drawProps` next, and Pip and the Echo over both.
    if (state.ox !== undefined) drawOx(ctx, state.ox, state.player.x + PLAYER_W / 2, state.player.y + state.player.h / 2, juice.reducedMotion, state.runKey ?? DEFAULT_RUN_KEY)
    // A glow seed's link wire lies on the floor and climbs the wall behind what stands on it: the board,
    // the flag and the lamp are drawn over it by drawProps next.
    if (state.wells !== undefined) for (const well of state.wells) drawSeedLink(ctx, well, state.map, this.palette, { camX, camY, viewW, viewH: VIEW_H })
    if (isTempest(this.kit) && this.kit.windEdge !== undefined) drawWindEdge(ctx, state.map, this.kit.windEdge, this.palette)
    // A dark glass case's backing and rim go UNDER its pressure plate (B-1): the plate is drawn by
    // drawProps next, then the beetle, then the pane. A live case keeps its frame above the props, as before.
    for (const c of state.glassCases ?? []) if (c.dark === true) drawCaseFrame(ctx, c, this.palette)
    this.drawProps(ctx, viewW, camX, state)
    // Over the wind's arrows, which would hide the key, and behind Pip and every real Echo.
    if (isTempest(this.kit)) for (const spot of this.kit.echoSpots ?? []) this.drawEchoSpot(ctx, spot, state, camX, camY, viewW, TEMPEST_SPOT)
    if (state.clockmaker !== undefined) {
      const cm = state.clockmaker
      this.clockLook.reducedMotion = juice.reducedMotion
      this.clockLook.lampGhost = state.lampGhost
      this.clockLook.echoes = state.echoes
      let gold = false
      const mouth = state.echoMouths?.[0]
      if (mouth !== undefined && cm.room === 4 && !cm.preview && !cm.roomWon && state.lampGhost === 'carried' && state.echoes.length === 0 && !state.player.grounded) {
        const bx = state.player.x - (ECHO_W - PLAYER_W) / 2
        const by = state.player.y + state.player.h
        gold = echoMouthReach(bx, by, mouth)
      }
      this.clockLook.gold = gold
      this.clockLook.echoKey = state.echoKey ?? DEFAULT_ECHO_KEY
      drawClockmaker(ctx, cm, this.crown !== null && this.crown !== undefined, this.clockLook as ClockmakerLook)
    }
    if (state.roomPictures !== undefined) drawRoomPicturesOver(ctx, state.roomPictures, this.palette, view)
    if (state.ox !== undefined) drawOxLamps(ctx, state.ox)
    // The dashed ride in front of the ox and the wind's streaks, behind the real Pip and Echo.
    if (state.ox !== undefined) drawOxHint(ctx, state.ox, juice.reducedMotion, state.echoKey ?? DEFAULT_ECHO_KEY)
    for (const c of state.glassCases ?? []) if (c.dark !== true) drawCaseFrame(ctx, c, this.palette)
    this.crown?.drawShown(ctx, viewW, camX, juice.reducedMotion ? 0 : state.frames, juice.reducedMotion)
    this.thirteenth?.drawShown(ctx, viewW, camX, juice.reducedMotion ? 0 : state.frames)
    this.drawJumpStrips(ctx, state, view)
    this.drawLaunchStrips(ctx, state, view)
    this.drawEchoRoomSigns(ctx, state, viewW, camX, camY)
    this.drawEchoRoomLampsWorld(ctx, state)
    this.drawGateLampFaces(ctx, state, viewW, camX, camY)
    if (state.clockmaker !== undefined) drawClockmakerFloor(ctx, state.clockmaker, this.clockLook as ClockmakerLook)
    this.drawPendulums(ctx, state, camX, camY, viewW)
    this.drawPendulumRings(ctx, state)
    this.drawBobPass(ctx, state)
    this.drawEchoMiss(ctx, state, view)
    this.drawLureCue(ctx, state, camX, camY, viewW)
    this.drawOpenings(ctx, state)
    this.drawHoleLamps(ctx, state, camX, camY, viewW)
    if (this.tempest === null) {
      const sawSeen = (x: number, y: number, w: number, h: number): boolean => x + w > camX && x < camX + viewW && y + h > camY && y < camY + VIEW_H
      this.saws.draw(ctx, state.map, state.frames, juice.reducedMotion, sawSeen)
      if (state.sawWarningOutline === true) {
        // On the night sky the plain amber sits near the sky's own lightness: the lighter warm ink reads there.
        const warnInk = isThirteenthPalette(this.palette) ? THIRTEENTH_PAINT.windowLit : this.palette.amber
        this.saws.drawWarningOutlines(ctx, state.map, state.frames, juice.reducedMotion, sawSeen, warnInk, this.palette.outline)
      }
    }
    this.drawCargo(ctx, camY, state, false)
    if (isHarbour(this.kit)) {
      this.drawDepartures(ctx, viewW, camX, this.kit, state)
      this.drawBeamsOver(ctx, viewW, camX, this.kit, state.map)
    }
    if (state.wells !== undefined) {
      for (const well of state.wells) {
        drawTreasure(ctx, well, this.palette, kitFrames)
        drawWellGate(ctx, well, this.palette, kitFrames)
      }
    }
    this.drawBlocks(ctx, state)
    this.drawBossSprites(ctx, camY, state, false)
    if (state.dusk !== undefined && state.dusk > 0) this.drawDuskLight(ctx, viewW, camX, camY, state.dusk)
    this.drawFixture(ctx, state)
    for (const mushroom of state.mushrooms) this.drawMushroom(ctx, mushroom)
    this.room?.drawUnderEnemies(ctx, state, juice.reducedMotion)
    for (const enemy of state.enemies) {
      this.drawEnemy(ctx, enemy, state)
      this.room?.drawCrash(ctx, enemy, state, juice.reducedMotion)
    }
    this.drawReturnPuff(ctx, state)
    for (const c of state.glassCases ?? []) drawCasePane(ctx, c, this.palette)
    this.drawNimbus(ctx, state)
    if (!juice.dying()) {
      for (const echo of state.echoes) {
        paintBeltPull(ctx, echo, state, this.tempest === null ? this.palette.copper : TEMPEST_PULL)
      }
      // In the Stormwright's ending the Echo that won it fades with the storm.
      if ((state.ox?.ending ?? 0) < 24) for (const echo of state.echoes) this.drawEcho(ctx, echo, state)
    }
    this.drawAims(ctx, state)
    if (!juice.dying() && state.warp !== undefined) this.drawWarp(ctx, px, py, state, state.warp)
    this.drawEffects(ctx, camY, juice)
    if (!juice.dying()) this.drawRunGhosts(ctx, state)
    if (!juice.dying() && state.warp?.travelling() !== true) this.drawPlayer(ctx, px, py, state)
    // The curtain of spray falls in front of whoever glides through it: after Pip, before the particles.
    if (isHarbour(this.kit)) this.drawPlunge(ctx, state)
    if (isHarbour(this.kit)) this.drawSpray(ctx, viewW, camX, this.kit, state)
    if (state.wells !== undefined) {
      for (const well of state.wells) {
        drawWellLight(ctx, well, this.palette, kitFrames, true, this.warmWell(well))
        drawCoinFlight(ctx, well, this.palette)
      }
    }
    this.drawParticles(ctx, juice)
    this.drawSuperGrow(ctx, state.juice.grewCue > 0)
    if (isHarbour(this.kit)) this.drawLowWater(ctx, viewW, camX, this.kit, kitFrames)
    this.drawWarpHint(ctx, px, py, state, viewW, camX, camY)
    this.drawWallSign(ctx, juice)
    // Boss pictures that must read over everything in the play layer, Pip and the particles included:
    // the Keeper's red arrow.
    this.drawBossSprites(ctx, camY, state, false, true)
    // Last, so the one bubble reads over Pip, the effects and the particles rather than behind them.
    this.drawCues(ctx, px, py, state, viewW, camX, camY)
    this.drawFistsRibbon(ctx, state, viewW, camX, camY)
    ctx.restore()
    // Screen space, so the badges stay put while the camera scrolls.
    if (state.goggles === true) this.drawGogglesBadge(ctx)
    if (state.echoRooms !== undefined) {
      if (state.echoLimit !== undefined && state.echoesLeft !== undefined) {
        this.drawEchoRoomLamps(
          ctx,
          state.echoesLeft,
          state.echoLimit,
          state.echoFlashF ?? 0,
          state.echoRelightF ?? -1,
          state.lampGhost,
          state.lampGhosts,
        )
      }
    } else if (state.echoLimit !== undefined && state.echoesLeft !== undefined) {
      this.drawEchoLimitBadge(ctx, state.echoesLeft)
    }
  }

  /** A ghost of Pip in the corner and on the signs: 11 x 10 logical px, 3 px apart. */
  static readonly GHOST_W = 11
  private static readonly GHOST_H = 10
  static readonly GHOST_GAP = 3
  /** The corner plate's distance from the screen edge and its padding around the ghosts. */
  private static readonly PLATE_X = 6
  private static readonly PLATE_Y = 6
  private static readonly PLATE_PAD = 3

  /**
   * Pip's head with ears as a little ghost, in the Echo's light blue: `o` outline (the eyes too), `e`
   * fill, `r` the bright rim. The same shape filled or as an outline says "one Echo left" or
   * "spent" without relying on colour.
   */
  private static readonly ECHO_GHOST: readonly string[] = [
    '..oo...oo..',
    '.orre.orre.',
    '.oeeeeeeeo.',
    'oeeeeeeeeeo',
    'oreeeeeeeeo',
    'oeooeeeooeo',
    'oeooeeeooeo',
    'oeeeeeeeeeo',
    '.oeeeeeeeo.',
    '..ooooooo..',
  ]

  /**
   * One Echo ghost. `full` is filled in the Echo's light blue with dark eyes; `spent` is only the
   * closed outline of the same shape, no fill; `flash` is the white flash of a ghost just spent;
   * `recall` is the same outline in the Echo's light blue, the ghost waiting in a dark lamp to be
   * called back.
   */
  private drawEchoGhost(ctx: CanvasRenderingContext2D, x: number, y: number, look: 'full' | 'spent' | 'flash' | 'recall'): void {
    const mask = WorldPainter.ECHO_GHOST
    const solid = (col: number, row: number): boolean =>
      row >= 0 && row < mask.length && col >= 0 && col < mask[row]!.length && mask[row]![col] !== '.'
    for (let row = 0; row < mask.length; row++) {
      const line = mask[row]!
      for (let col = 0; col < line.length; col++) {
        const ch = line[col]!
        if (ch === '.') continue
        if (look === 'flash') {
          ctx.fillStyle = this.palette.white
          ctx.fillRect(x + col, y + row, 1, 1)
          continue
        }
        if (look === 'spent' || look === 'recall') {
          const edge = !solid(col - 1, row) || !solid(col + 1, row) || !solid(col, row - 1) || !solid(col, row + 1)
          if (!edge) continue
          ctx.fillStyle = look === 'recall' ? this.palette.echo : this.palette.echoDeep
          ctx.fillRect(x + col, y + row, 1, 1)
          continue
        }
        ctx.fillStyle = ch === 'o' ? this.palette.echoEdge : ch === 'r' ? this.palette.echoRim : this.palette.echo
        ctx.fillRect(x + col, y + row, 1, 1)
      }
    }
  }

  /** Mini Pip, 6 x 7 px, standing: ears, orange head, brass goggles and a cream muzzle. `scale` doubles it (12 x 14). */
  private drawMiniPip(ctx: CanvasRenderingContext2D, x: number, y: number, scale = 1): void {
    const rect = (ink: InkName, px: number, py: number, w: number, h: number): void => {
      ctx.fillStyle = this.palette[ink]
      ctx.fillRect(x + px * scale, y + py * scale, w * scale, h * scale)
    }
    rect('outline', 0, 1, 6, 6)
    rect('outline', 0, 0, 2, 2)
    rect('outline', 4, 0, 2, 2)
    rect('fur', 1, 2, 4, 4)
    rect('fur', 0, 1, 1, 1)
    rect('fur', 5, 1, 1, 1)
    rect('brass', 1, 3, 4, 1)
    rect('lens', 2, 3, 1, 1)
    rect('lens', 4, 3, 1, 1)
    rect('cream', 2, 5, 2, 1)
  }

  /** The Echo's blue platform, 12 x 3 px, with a bright top rim. */
  private drawMiniPlatform(ctx: CanvasRenderingContext2D, x: number, y: number, w = 12): void {
    ctx.fillStyle = this.palette.echoEdge
    ctx.fillRect(x, y, w, 3)
    ctx.fillStyle = this.palette.echo
    ctx.fillRect(x + 1, y, w - 2, 2)
    ctx.fillStyle = this.palette.echoRim
    ctx.fillRect(x + 1, y, w - 2, 1)
  }

  /**
   * The room's sign picture, as a 24 x 10 picture on the board: what the Echo does to solve the room.
   *   stands — the blue platform with Pip standing on it (the ghost as a step);
   *   moves  — the platform with two speed lines and an arrowhead to the right (the ghost runs ahead);
   *   under  — the same under a low hanging block (the Clockmaker's room 2);
   *   warps  — Pip, a dotted curve, the platform (Pip warps back to the ghost);
   *   rises  — the platform with two arrowheads up (the way up);
   *   drifts — the platform riding two wave lines (a ghost the water carries along);
   *   turns  — the platform on a brass gear and the gate it opens, its shutter raised clear (B-1's gears).
   *   carried — two panels, see `drawCarriedPicture`;
   *   duct   — the slit with the ghost blown left to the lever, the glowing wire, the shutter raised.
   */
  private drawEchoPicture(ctx: CanvasRenderingContext2D, x: number, y: number, picture: EchoRoomRule['picture']): void {
    const rect = (ink: InkName, px: number, py: number, w: number, h: number): void => {
      ctx.fillStyle = this.palette[ink]
      ctx.fillRect(x + px, y + py, w, h)
    }
    if (picture === 'throws') {
      this.drawThrowPicture(ctx, x, y)
    } else if (picture === 'carried') {
      this.drawCarriedPicture(ctx, x, y)
    } else if (picture === 'lures') {
      this.drawLurePicture(ctx, x, y)
    } else if (picture === 'stands') {
      this.drawMiniPlatform(ctx, x + 6, y + 7)
      this.drawMiniPip(ctx, x + 9, y + 1)
    } else if (picture === 'moves' || picture === 'under' || picture === 'movesSlow') {
      this.drawMiniPlatform(ctx, x + 3, y + 7, 10)
      if (picture === 'under') {
        // The low hanging block over the ghost (room 2's passage): grass top, earth, a dark lower edge.
        rect('outline', 4, 0, 8, 3)
        rect('earth', 5, 0, 6, 2)
        rect('grass', 5, 0, 6, 1)
      }
      if (picture === 'movesSlow') {
        // The slow Echo: one short tick behind it, no speed lines, and the clear arrowhead pointing right.
        rect('echoRim', 0, 5, 3, 1)
      } else {
        // Two speed lines trailing behind, and a clear arrowhead pointing right.
        rect('echoRim', 0, 3, 4, 1)
        rect('echoRim', 0, 6, 5, 1)
      }
      rect('echoRim', 15, 2, 2, 7)
      rect('echoRim', 15, 3, 3, 5)
      rect('echoRim', 15, 4, 4, 3)
      rect('echoRim', 15, 5, 6, 1)
    } else if (picture === 'movesLeft') {
      // The throw: the same Echo and arrowhead mirrored, thrown to the left.
      this.drawMiniPlatform(ctx, x + 11, y + 7, 10)
      rect('echoRim', 20, 3, 4, 1)
      rect('echoRim', 19, 6, 5, 1)
      rect('echoRim', 7, 2, 2, 7)
      rect('echoRim', 6, 3, 3, 5)
      rect('echoRim', 5, 4, 4, 3)
      rect('echoRim', 3, 5, 6, 1)
    } else if (picture === 'crates') {
      // No Echo in the room: Pip on one crate, an arrow to the next, water below the gap.
      this.drawCratesPicture(ctx, x, y)
    } else if (picture === 'duct') {
      // The bellows duct: the slit with the ghost blown left to the lever (the streaks), the glowing
      // wire up the wall and along the ceiling, and the shutter raised (up) at the right.
      rect('steel', 1, 6, 16, 4)
      rect('copper', 1, 6, 3, 4)
      rect('brass', 1, 6, 3, 1)
      rect('echo', 11, 7, 4, 2)
      rect('echoRim', 11, 7, 4, 1)
      rect('echoRim', 5, 7, 4, 1)
      rect('echoRim', 7, 9, 3, 1)
      rect('brassLight', 2, 2, 1, 4)
      rect('brassLight', 2, 1, 17, 1)
      rect('copperDark', 19, 0, 4, 3)
      rect('copper', 20, 0, 2, 2)
    } else if (picture === 'warps') {
      this.drawMiniPip(ctx, x + 1, y + 1)
      this.drawMiniPlatform(ctx, x + 12, y + 7)
      // The dotted curve from Pip back to the platform.
      for (const [px, py] of [[8, 1], [9, 2], [10, 3], [11, 4], [12, 5], [11, 6], [9, 7]] as const) rect('echoRim', px, py, 1, 1)
    } else if (picture === 'turns') {
      // The Echo sits on a gear and the gate it opens stands open: the blue platform on a brass gear at
      // the left, and the gate at the right with its shutter raised clear of the way.
      rect('brass', 3, 4, 1, 1)
      rect('brass', 7, 4, 1, 1)
      rect('brass', 11, 4, 1, 1)
      rect('outline', 3, 5, 9, 1)
      rect('outline', 2, 6, 11, 2)
      rect('outline', 3, 8, 9, 1)
      rect('brass', 4, 5, 7, 1)
      rect('brass', 4, 6, 7, 2)
      rect('brass', 4, 8, 7, 1)
      rect('brass', 1, 6, 1, 2)
      rect('brass', 13, 6, 1, 2)
      rect('brass', 4, 9, 1, 1)
      rect('brass', 7, 9, 1, 1)
      rect('brass', 10, 9, 1, 1)
      rect('steel', 6, 6, 3, 2)
      rect('brassLight', 6, 6, 1, 1)
      this.drawMiniPlatform(ctx, x + 1, y + 1)
      // The gate: a lintel and two posts, the shutter raised at the top of the open passage.
      rect('outline', 15, 0, 9, 2)
      rect('brass', 16, 1, 7, 1)
      rect('outline', 15, 2, 2, 8)
      rect('outline', 22, 2, 2, 8)
      rect('brass', 16, 2, 1, 8)
      rect('brass', 22, 2, 1, 8)
      rect('outline', 18, 2, 3, 2)
      rect('steel', 19, 2, 1, 2)
    } else if (picture === 'drifts') {
      // The platform afloat on two short waves, drifting with the current.
      this.drawMiniPlatform(ctx, x + 6, y + 3)
      rect('echoRim', 0, 8, 4, 1)
      rect('echoRim', 2, 7, 1, 1)
      rect('echoRim', 4, 9, 3, 1)
      rect('echoRim', 17, 8, 4, 1)
      rect('echoRim', 18, 7, 1, 1)
      rect('echoRim', 16, 9, 3, 1)
    } else if (picture === 'leaps') {
      this.drawLeapPicture(ctx, x, y)
    } else {
      this.drawMiniPlatform(ctx, x + 6, y + 8, 12)
      // Two clear arrowheads up, standing on the platform.
      for (const px of [9, 15]) {
        rect('echoRim', px, 0, 1, 1)
        rect('echoRim', px - 1, 1, 3, 1)
        rect('echoRim', px - 2, 2, 5, 1)
        rect('echoRim', px, 3, 1, 5)
      }
    }
  }

  /**
   * The high-jump sign (24 x 10 px, B-2 step 5): the boat on the water at the bottom left, a dotted arc
   * rising from it, Pip high at the top of the arc and the gear he is jumping to at the top right.
   */
  private drawLeapPicture(ctx: CanvasRenderingContext2D, x: number, y: number): void {
    const rect = (ink: InkName, px: number, py: number, w: number, h: number): void => this.pictureRect(ctx, x, y, ink, px, py, w, h)
    // The boat on the water, and the wave line beside it.
    this.drawMiniPlatform(ctx, x + 1, y + 7, 10)
    rect('echoRim', 12, 9, 4, 1)
    rect('echoRim', 14, 8, 1, 1)
    rect('echoRim', 17, 9, 4, 1)
    rect('echoRim', 19, 8, 1, 1)
    // The dotted arc up from the boat to Pip.
    for (const [px, py] of [[6, 6], [7, 5], [8, 4]] as const) rect('echoRim', px, py, 1, 1)
    // Pip high at the top of the arc.
    this.drawMiniPip(ctx, x + 9, y + 0)
    // The gear at the top right: teeth, dark edge, brass ring and its steel hub.
    rect('brass', 18, 0, 1, 1)
    rect('brass', 22, 0, 1, 1)
    rect('outline', 18, 1, 5, 1)
    rect('outline', 17, 2, 7, 2)
    rect('outline', 18, 4, 5, 1)
    rect('brass', 19, 1, 3, 1)
    rect('brass', 18, 2, 5, 2)
    rect('brass', 19, 4, 3, 1)
    rect('brass', 16, 2, 1, 2)
    rect('brass', 23, 2, 1, 2)
    rect('brass', 18, 5, 1, 1)
    rect('brass', 22, 5, 1, 1)
    rect('steel', 20, 2, 1, 2)
  }

  /**
   * B-2 step 7's sign picture (36 x 20 px, filling the 44 x 28 board as the crates picture does): left,
   * Pip on the stream at its edge, a white arrow in the water pointing left; a dotted line over the edge
   * and down; Pip on the blue ghost platform low in the gap; a dotted line with an arrowhead up to the
   * far bank with its grass top. No key, no words.
   */
  private drawFallsPicture(ctx: CanvasRenderingContext2D, x: number, y: number): void {
    const rect = (ink: InkName, px: number, py: number, w: number, h: number): void => this.pictureRect(ctx, x, y, ink, px, py, w, h)
    // The stream on its bed, the brink at x 11, and its arrow pointing left.
    rect('echoDeep', 0, 8, 11, 5)
    rect('echoRim', 0, 8, 11, 1)
    rect('earthLight', 0, 13, 11, 7)
    rect('echoRim', 2, 10, 5, 1)
    rect('echoRim', 3, 9, 1, 3)
    // Over the edge and down, dotted.
    rect('white', 12, 4, 1, 1)
    rect('white', 14, 5, 1, 1)
    rect('white', 15, 7, 1, 1)
    rect('white', 16, 9, 1, 1)
    // Up and over, with its arrowhead.
    rect('white', 22, 9, 1, 1)
    rect('white', 23, 7, 1, 1)
    rect('white', 24, 5, 1, 1)
    rect('white', 26, 4, 1, 1)
    rect('white', 28, 4, 1, 1)
    rect('white', 30, 3, 1, 1)
    rect('white', 28, 2, 1, 1)
    rect('white', 28, 6, 1, 1)
    rect('white', 29, 5, 1, 1)
    rect('white', 29, 3, 1, 1)
    // The far bank, with its grass top.
    rect('grass', 31, 8, 5, 1)
    rect('earthLight', 31, 9, 5, 11)
    // The ghost in the gap.
    rect('echoEdge', 13, 17, 12, 3)
    rect('echo', 14, 17, 10, 2)
    rect('echoRim', 14, 17, 10, 1)
    // Pip on the stream, and Pip on the ghost low in the gap.
    this.drawMiniPip(ctx, x + 4, y + 1)
    this.drawMiniPip(ctx, x + 16, y + 10)
  }

  /**
   * B-2 step 6's sign picture (36 x 20 px, filling the 44 x 28 board as the crates picture does): the
   * stream across the bottom; on its surface the first blue ghost platform at the left end, faint
   * ghost platforms along the way, a stone standing in the water, the last ghost platform beyond the
   * stone, and one white arrow to the right above it. No key, no words: start here, the ghost drifts
   * over the stone.
   */
  private drawOverstonePicture(ctx: CanvasRenderingContext2D, x: number, y: number): void {
    const rect = (ink: InkName, px: number, py: number, w: number, h: number): void => this.pictureRect(ctx, x, y, ink, px, py, w, h)
    // The stream across the bottom, its bright surface and its bed.
    rect('echoDeep', 0, 9, 36, 5)
    rect('echoRim', 0, 9, 36, 1)
    rect('earthLight', 0, 14, 36, 6)
    // The first ghost platform on the water at the left end.
    this.drawMiniPlatform(ctx, x + 2, y + 8, 10)
    // Faint ghost platforms along the way, a step above the water surface.
    rect('echoRim', 13, 7, 3, 1)
    rect('echoRim', 16, 7, 1, 1)
    rect('echoRim', 23, 7, 3, 1)
    rect('echoRim', 25, 7, 1, 1)
    // The stone standing in the water.
    rect('outline', 17, 3, 6, 10)
    rect('earth', 18, 4, 4, 8)
    rect('earthLight', 18, 4, 4, 2)
    rect('earthPale', 18, 4, 2, 1)
    // The last ghost platform beyond the stone.
    this.drawMiniPlatform(ctx, x + 26, y + 8, 9)
    // One white arrow to the right, above it.
    rect('white', 24, 2, 7, 1)
    rect('white', 31, 1, 1, 1)
    rect('white', 32, 2, 1, 1)
    rect('white', 31, 3, 1, 1)
  }

  /**
   * B-3 step 1's sign picture (36 x 20 px, filling the 44 x 28 board as the crates picture does): Pip
   * stands on the floor beside a belt, a white dotted line rises to the Echo (the blue ghost platform)
   * on the gear at the belt's end. No key, no words.
   */
  private drawBeltStandsPicture(ctx: CanvasRenderingContext2D, x: number, y: number): void {
    const rect = (ink: InkName, px: number, py: number, w: number, h: number): void => this.pictureRect(ctx, x, y, ink, px, py, w, h)
    // The floor, and the belt running right along it.
    rect('earthLight', 0, 16, 36, 4)
    rect('outline', 10, 16, 15, 2)
    rect('steel', 11, 16, 13, 1)
    for (const px of BELT_STANDS_MARKS) rect('brassLight', px, 16, 2, 1)
    // Pip standing beside the belt.
    this.drawMiniPip(ctx, x + 2, y + 10)
    // The gear at the belt's end: teeth, dark edge, brass ring and its steel hub.
    rect('brass', 27, 5, 1, 1)
    rect('brass', 32, 5, 1, 1)
    rect('outline', 27, 6, 6, 1)
    rect('outline', 26, 7, 8, 2)
    rect('outline', 27, 9, 6, 1)
    rect('brass', 28, 6, 4, 1)
    rect('brass', 27, 7, 6, 2)
    rect('brass', 28, 9, 4, 1)
    rect('brass', 25, 7, 1, 2)
    rect('brass', 34, 7, 1, 2)
    rect('brass', 27, 10, 1, 1)
    rect('brass', 32, 10, 1, 1)
    rect('steel', 30, 7, 1, 2)
    // The Echo on the gear: the blue ghost platform on its top.
    this.drawMiniPlatform(ctx, x + 26, y + 2, 9)
    // The white dotted line from Pip up to the Echo.
    for (const [px, py] of BELT_STANDS_DOTS) rect('white', px, py, 1, 1)
  }

  /**
   * B-3 step 4's sign picture (36 x 20 px, filling the 44 x 28 board): Pip runs onto a belt, the Echo
   * (the blue ghost platform with Pip on it) rides it, a long white arrow points to the far wall with
   * the gear on it. No key, no words.
   */
  private drawBeltRunsPicture(ctx: CanvasRenderingContext2D, x: number, y: number): void {
    const rect = (ink: InkName, px: number, py: number, w: number, h: number): void => this.pictureRect(ctx, x, y, ink, px, py, w, h)
    // The floor and the belt.
    rect('earthLight', 0, 16, 36, 4)
    rect('outline', 8, 16, 15, 2)
    rect('steel', 9, 16, 13, 1)
    for (const px of BELT_RUNS_MARKS) rect('brassLight', px, 16, 2, 1)
    // Pip running onto the belt's left end.
    this.drawMiniPip(ctx, x + 1, y + 10)
    // The Echo riding the belt, with Pip on it.
    this.drawMiniPlatform(ctx, x + 10, y + 12, 12)
    this.drawMiniPip(ctx, x + 13, y + 6)
    // The long white arrow to the far wall.
    rect('white', 22, 9, 6, 1)
    rect('white', 27, 8, 1, 1)
    rect('white', 28, 9, 1, 1)
    rect('white', 27, 10, 1, 1)
    // The far wall and the gear on it.
    rect('outline', 31, 2, 5, 14)
    rect('earthLight', 32, 3, 3, 12)
    rect('brass', 29, 3, 1, 1)
    rect('brass', 34, 3, 1, 1)
    rect('outline', 29, 4, 6, 1)
    rect('outline', 28, 5, 8, 2)
    rect('outline', 29, 7, 6, 1)
    rect('brass', 30, 4, 4, 1)
    rect('brass', 29, 5, 6, 2)
    rect('brass', 30, 7, 4, 1)
    rect('brass', 27, 5, 1, 2)
    rect('brass', 36, 5, 1, 2)
    rect('brass', 29, 8, 1, 1)
    rect('brass', 34, 8, 1, 1)
    rect('steel', 32, 5, 1, 2)
  }

  /**
   * The pendulum room's sign picture, two panels one above the other (24 x 22 px, the same 24 px wide
   * as every other sign picture so the board keeps its place):
   *   top — the bob throws Pip up: a bright brass ball on a short rod, motion marks, an up-right arrow
   *         and mini Pip above it;
   *   bottom — Pip stands on the Echo beside the ledge: the platform with mini Pip on it, an up-right
   *            arrow to a solid ledge with a bright lip.
   */
  private drawThrowPicture(ctx: CanvasRenderingContext2D, x: number, y: number): void {
    const rect = (ink: InkName, px: number, py: number, w: number, h: number): void => this.pictureRect(ctx, x, y, ink, px, py, w, h)
    // Top panel: the ball throws the fox up.
    this.drawBobThrowPanel(ctx, x, y)
    // Bottom panel: Pip stands on the Echo beside the ledge.
    const by = 12
    this.drawMiniPlatform(ctx, x + 1, y + by + 8, 12)
    this.drawMiniPip(ctx, x + 4, y + by + 1)
    this.pictureArrow(ctx, x, y, 'echoRim', 12, by + 6, 17, by + 3)
    rect('outline', 19, by + 2, 5, 9)
    rect('earthLight', 20, by + 4, 3, 6)
    rect('brassLight', 19, by + 2, 5, 2)
    rect('white', 19, by + 2, 2, 2)
  }

  /**
   * 4b's sign picture: the second half only — the pendulum's ball (pivot, rod, iron ball) swinging
   * right, one full right arrow in the swing direction, and the Royal Chaser at the right. The first
   * half (the Echo's spot above the deck and the Chaser looking up at it) is shown in the room by
   * `drawLureCue`.
   */
  private drawLurePicture(ctx: CanvasRenderingContext2D, x: number, y: number): void {
    const rect = (ink: InkName, px: number, py: number, w: number, h: number): void => this.pictureRect(ctx, x, y, ink, px, py, w, h)
    const by = 0
    rect('outline', 0, by + 26, 52, 1)
    rect('earthLight', 0, by + 27, 52, 3)
    rect('outline', 0, by, 11, 3)
    rect('brass', 1, by + 1, 9, 1)
    rect('steelLight', 4, by + 3, 2, 2)
    rect('steel', 4, by + 5, 2, 2)
    rect('steelLight', 4, by + 7, 2, 2)
    rect('steel', 4, by + 9, 2, 2)
    ctx.fillStyle = this.palette.outline
    ctx.beginPath()
    ctx.arc(x + 8, y + by + 15, 6.5, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = this.palette.steelLight
    ctx.beginPath()
    ctx.arc(x + 8, y + by + 15, 5.5, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = this.palette.steel
    ctx.beginPath()
    ctx.arc(x + 9, y + by + 16, 4, 0, Math.PI * 2)
    ctx.fill()
    rect('white', 4, by + 12, 2, 2)
    // One full right arrow in the swing direction, free of ball and Chaser.
    rect('echoRim', 15, by + 14, 8, 2)
    rect('echoRim', 23, by + 12, 2, 6)
    rect('echoRim', 25, by + 13, 2, 4)
    rect('echoRim', 27, by + 14, 2, 2)
    rect('echoRim', 29, by + 14, 1, 2)
    // The Royal Chaser at the right: a dark horned creature with white eyes and red pupils.
    rect('outline', 33, by + 16, 4, 3)
    rect('outline', 45, by + 16, 4, 3)
    rect('outline', 31, by + 18, 20, 10)
    rect('steel', 32, by + 19, 18, 8)
    rect('white', 34, by + 20, 5, 4)
    rect('white', 43, by + 20, 5, 4)
    rect('capRed', 36, by + 21, 2, 2)
    rect('capRed', 45, by + 21, 2, 2)
    rect('outline', 35, by + 25, 2, 2)
    rect('outline', 38, by + 25, 2, 2)
    rect('outline', 41, by + 25, 2, 2)
    rect('outline', 44, by + 25, 2, 2)
  }

  /** The ball throws the fox up: the throw picture's top panel, and the lure picture's bottom panel. */
  private drawBobThrowPanel(ctx: CanvasRenderingContext2D, x: number, y: number): void {
    const rect = (ink: InkName, px: number, py: number, w: number, h: number): void => this.pictureRect(ctx, x, y, ink, px, py, w, h)
    rect('steelLight', 1, 3, 2, 2)
    rect('steelLight', 3, 5, 2, 2)
    ctx.fillStyle = this.palette.outline
    ctx.beginPath()
    ctx.arc(x + 6.5, y + 7.5, 4.4, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = this.palette.brassLight
    ctx.beginPath()
    ctx.arc(x + 6.5, y + 7.5, 3.4, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = this.palette.brass
    ctx.beginPath()
    ctx.arc(x + 7.5, y + 8.5, 2.4, 0, Math.PI * 2)
    ctx.fill()
    rect('white', 4, 6, 2, 2)
    rect('steelPale', 0, 10, 3, 1)
    this.pictureArrow(ctx, x, y, 'echoRim', 11, 8, 16, 3)
    this.drawMiniPip(ctx, x + 18, y)
  }

  /** One ink rectangle of a sign picture, at the picture's origin (x, y). */
  private pictureRect(ctx: CanvasRenderingContext2D, x: number, y: number, ink: InkName, px: number, py: number, w: number, h: number): void {
    ctx.fillStyle = this.palette[ink]
    ctx.fillRect(x + px, y + py, w, h)
  }

  /** The up-right arrow of the pendulum sign pictures, from (fromX, fromY) to (toX, toY). */
  private pictureArrow(ctx: CanvasRenderingContext2D, x: number, y: number, ink: InkName, fromX: number, fromY: number, toX: number, toY: number): void {
    const steps = Math.max(Math.abs(toX - fromX), Math.abs(toY - fromY))
    for (let i = 0; i <= steps; i++) {
      const px = Math.round(fromX + ((toX - fromX) * i) / steps)
      const py = Math.round(fromY + ((toY - fromY) * i) / steps)
      this.pictureRect(ctx, x, y, ink, px, py, 2, 2)
    }
    // An up-right head at the end: its top edge and its right edge.
    for (let k = 0; k <= 2; k++) {
      this.pictureRect(ctx, x, y, ink, toX - k + 1, toY, k + 2, 2)
      this.pictureRect(ctx, x, y, ink, toX + 1, toY + k, 2, k + 2)
    }
  }

  /**
   * The Clockmaker's parcel room, two panels one above the other (24 x 22 px):
   *   top — the bob on its rod with the ghost hanging under it, and an arrow to the right;
   *   bottom — Pip before a wall, the ghost high behind it, and an arrow from him over the wall to the ghost.
   */
  private drawCarriedPicture(ctx: CanvasRenderingContext2D, x: number, y: number): void {
    const rect = (ink: InkName, px: number, py: number, w: number, h: number): void => {
      ctx.fillStyle = this.palette[ink]
      ctx.fillRect(x + px, y + py, w, h)
    }
    // Top panel: the bob on its rod takes the ghost along at its side.
    rect('steelLight', 6, 0, 1, 2)
    rect('outline', 2, 1, 7, 7)
    rect('brassLight', 3, 2, 5, 5)
    rect('brass', 5, 4, 3, 3)
    rect('white', 3, 2, 2, 1)
    this.drawMiniPlatform(ctx, x + 9, y + 5, 8)
    rect('echoRim', 18, 5, 3, 1)
    rect('echoRim', 20, 3, 1, 5)
    rect('echoRim', 21, 4, 1, 3)
    rect('echoRim', 22, 5, 1, 1)
    // Bottom panel: Pip goes over the wall to the ghost behind it.
    this.drawMiniPip(ctx, x, y + 17)
    rect('grass', 9, 13, 4, 1)
    rect('earthLight', 9, 14, 4, 10)
    this.drawMiniPlatform(ctx, x + 14, y + 20, 10)
    for (const [px, py] of [[3, 14], [5, 12], [7, 11], [9, 10], [11, 10], [13, 10], [15, 11], [17, 12]] as const) rect('white', px, py, 1, 1)
    // The arrowhead, down onto the ghost.
    rect('white', 16, 14, 5, 1)
    rect('white', 17, 15, 3, 1)
    rect('white', 18, 16, 1, 2)
  }

  /** Frames a stomped enemy's return puff shows before the room's enemies come back. */
  private static readonly RETURN_PUFF_F = 30

  /**
   * A short puff at the place of a stomped enemy of the current room, in the half second before the
   * LAST living Echo of the room fades and the room's enemies come back (settleLampGhost). Opt-in
   * (`returnPuff`): B-1 alone shows it, so live 5-4 keeps its look. The room is the enemies' own:
   * `echoRoomAtColumn` over the checkpoints, as `restoreRoomEnemies` assigns them. Drawing only.
   */
  private drawReturnPuff(ctx: CanvasRenderingContext2D, state: WorldState): void {
    if (state.returnPuff !== true) return
    const rooms = state.echoRooms
    const room = state.echoRoom ?? 0
    const rule = rooms?.[room]
    if (rooms === undefined || rule === undefined || rule.enemiesReturn !== true) return
    const lamps = state.lampGhosts ?? (state.lampGhost !== undefined ? [state.lampGhost] : [])
    if (lamps.length === 0 || !lamps.includes('out')) return
    if (state.echoes.length === 0) return
    // The enemies come back when the LAST Echo fades: the one with the most life left, not the first.
    let life = 0
    for (const e of state.echoes) if (e.life > life) life = e.life
    if (life > WorldPainter.RETURN_PUFF_F) return
    const t = 1 - life / WorldPainter.RETURN_PUFF_F
    for (const spawn of enemySpawnsOf(state.map)) {
      if (spawn.kind === 'royal-chaser') continue
      if (echoRoomAtColumn(rooms, state.checkpoints ?? [], spawn.x) !== room) continue
      let present = false
      for (const e of state.enemies) {
        if (e.kind === spawn.kind && e.baseX === spawn.x && e.baseY === spawn.y && !e.dead) {
          present = true
          break
        }
      }
      if (present) continue
      const cx = spawn.x + 8
      const cy = spawn.y + 8
      const grow = Math.round(t * 2)
      ctx.fillStyle = this.palette.cloudShade
      for (const [dx, dy, r] of [[-4, 2, 2], [3, 0, 2], [0, 4, 3]] as const) {
        const rr = r + grow
        ctx.fillRect(Math.round(cx + dx - rr), Math.round(cy + dy - rr), rr * 2, rr * 2)
      }
      ctx.fillStyle = this.palette.cream
      ctx.fillRect(Math.round(cx - 1), Math.round(cy - 2), 2, 2)
    }
  }

  /** The frame a cued gate shut, while its cable's one flash lasts; null otherwise. The state is the run's (`door.shutF`). */
  private static cableFlashF(door: Door, state: WorldState): number | null {
    // A level that declares `gateFlashOnPress` (B-3) flashes in the frame its gear is pressed and the
    // gate opens; every other level flashes when the gate shuts, as before.
    const since = state.gateFlashOnPress === true ? door.openF : door.shutF
    if (since === undefined) return null
    const f = state.frames - since
    return f >= 0 && f <= PLATE_CABLE_FLASH_F ? f : null
  }

  /**
   * One room's sign: a board on a post, bottom on the ground, about 44 x 28 px plus its post. On top
   * one ghost per Echo of the room (filled; none in a room without a limit), below the picture of
   * what the Echo does there. No words. The board widens for more than three ghosts, for the
   * pendulum's two-panel picture, and for 5-3's wide thrown-left sign (two dark scenes, no ghost row).
   *
   * A room that declares `key` (5-2's rooms) shows the keycap in that top row instead of the small
   * ghost row: the corner counter already shows the room's Echoes, and the keycap says which key the
   * Echo that does the job is left with. A keycap board keeps the 44 px board's right edge (it grows
   * to the left only), so it never reaches a lamp or a flag beside its cell; a long key name wraps into
   * more lines inside the space left of that edge, growing the board upward, so the label never leaves
   * the board or the map.
   *
   * `stompStep` (5-4 step 1) is the wide two-picture board instead: 150 x 78 px, hung 40 px above the
   * ground on the same post, its two panels painted by `stomp-sign.ts` with the player's bound keys.
   * `leads` (5-4 step 2) is the other wide two-picture board: 140 x 78 px, on the standard post, its two
   * panels painted by `lead-sign.ts` with the player's bound Echo key.
   */
  private drawEchoSign(ctx: CanvasRenderingContext2D, room: SignSpec, box: SignBox, state: WorldState): void {
    const ghosts = room.echoes ?? 0
    const ghostW = WorldPainter.GHOST_W
    const gap = WorldPainter.GHOST_GAP
    const rowW = ghosts > 0 ? ghosts * ghostW + (ghosts - 1) * gap : 0
    const { left, top, w: boardW, h: boardH, picW, keyLines, keyW } = box
    const cellX = Math.round(room.sign.col * TILE + TILE / 2)
    const bottom = top + boardH
    // The post reaches down to the floor row under the sign: 6 px for the 44 px board, 4 px for 5-3's
    // lower-hung thrown-left board, and the wide step-1 sign hangs 40 px up on the sign's own post.
    // The post, bottom on the ground, and the board on top of it.
    const postH = Math.max(0, (room.sign.row + 1) * TILE - bottom)
    ctx.fillStyle = this.palette.outline
    ctx.fillRect(cellX - 2, bottom, 4, postH)
    ctx.fillStyle = this.palette.brass
    ctx.fillRect(cellX - 1, bottom, 2, postH)
    ctx.fillStyle = this.palette.outline
    ctx.fillRect(left, top, boardW, boardH)
    ctx.fillStyle = this.palette.brass
    ctx.fillRect(left + 1, top + 1, boardW - 2, boardH - 2)
    ctx.fillStyle = this.palette.panel
    ctx.fillRect(left + 2, top + 2, boardW - 4, boardH - 4)
    if (room.picture === 'stompStep') {
      // 5-4 step 1's wide sign: two pictures side by side, the player's own bound keys on the keycaps.
      this.drawStompSignPanels(ctx, left + 3, top + 3, state)
      return
    }
    if (room.picture === 'leads') {
      // 5-4 step 2's wide sign: two pictures side by side, the player's own bound Echo key on the keycap.
      this.drawLeadSignPanels(ctx, left + 3, top + 3, state)
      return
    }
    if (room.picture === 'thrownLeft') {
      // 5-3's right chamber: the ball's left arrow throws Pip left through the window, the held left key
      // on its keycap; no ghost row and no Echo key (see `thrown-sign.ts`).
      drawThrownSign(ctx, left + 5, top + 3, this.thrownSignArt(), this.palette, state.leftKey ?? DEFAULT_LEFT_KEY)
      return
    }
    if (room.picture === 'leapStep') {
      // 5-4 step 3: the slime leaps to the place Pip has just left — the ring, then the gear plate —
      // the Echo keycap above the real Pip at the door (see `leap-step-sign.ts`).
      const echoKey = state.echoKey ?? DEFAULT_ECHO_KEY
      if (this.leapStepKey === null || this.leapStepKey.name !== echoKey) this.leapStepKey = { name: echoKey, layout: keyLayout(echoKey) }
      drawLeapStepSign(ctx, left + 5, top + 3, this.leapStepSignArt(), this.palette, this.leapStepKey.layout)
      return
    }
    if (room.picture === 'thrownStand') {
      // 5-3 3b's left chamber: the ball going right throws a standing Pip (on his Echo) through the
      // window; no ghost row and no Echo key (see `thrown-stand-sign.ts`).
      drawThrownStandSign(ctx, left + 5, top + 3, this.thrownStandSignArt(), this.palette)
      return
    }
    if (keyLines !== null) {
      // The keycap in the top row, the picture below it (moved down for every extra line of the keycap).
      const capH = 13 + (keyLines.length - 1) * KEYCAP_LINE_H
      this.drawSignKeycap(ctx, left + Math.round((boardW - keyW) / 2), top + 2, keyLines, keyW)
      this.drawEchoPicture(ctx, left + Math.round((boardW - picW) / 2), top + 2 + capH, room.picture)
    } else if (room.picture === 'crates') {
      // No Echo in the room: the crates picture fills the board.
      this.drawCratesPicture(ctx, left + 4, top + 4)
    } else if (room.picture === 'falls') {
      // B-2 step 7's sign: the whole move, no key, fills the board (36 x 20 px, as crates).
      this.drawFallsPicture(ctx, left + 4, top + 4)
    } else if (room.picture === 'overstone') {
      // B-2 step 6's sign: the ghost on the stream drifting over the stone, no key (36 x 20 px).
      this.drawOverstonePicture(ctx, left + 4, top + 4)
    } else if (room.picture === 'beltStands') {
      // B-3 step 1's sign: Pip stands beside a belt, the Echo on the gear at its end, no key (36 x 20 px).
      this.drawBeltStandsPicture(ctx, left + 4, top + 4)
    } else if (room.picture === 'beltRuns') {
      // B-3 step 4's sign: Pip running onto a belt, the long arrow with Pip on the Echo, the far wall's gear (36 x 20 px).
      this.drawBeltRunsPicture(ctx, left + 4, top + 4)
    } else if (ghosts > 0) {
      // The ghosts on top, centred; the picture below them.
      const gx = left + Math.round((boardW - rowW) / 2)
      for (let i = 0; i < ghosts; i++) this.drawEchoGhost(ctx, gx + i * (ghostW + gap), top + 3, 'full')
      this.drawEchoPicture(ctx, left + Math.round((boardW - picW) / 2), top + 15, room.picture)
    } else {
      this.drawEchoPicture(ctx, left + Math.round((boardW - picW) / 2), top + 9, room.picture)
    }
  }

  /** 5-4 step 1's wide sign: the two pictures, painted from the room's own sprites (see `stomp-sign.ts`). */
  private drawStompSignPanels(ctx: CanvasRenderingContext2D, left: number, top: number, state: WorldState): void {
    this.stompSign ??= {
      pipJump: this.frame('pip-small-jump', 0, 1),
      beetle: this.frame('royal-beetle-walk', 0, 1),
      platform: this.frame('echo-platform', 0, 1),
      glyph: (ch) => this.glyph(ch, 'outline'),
      // The Crown's own Royal Beetle (blue-violet, gold crown): the one on the pillar, not the plain walk sprite.
      ...(this.crown !== null
        ? {
            drawBeetle: (c: CanvasRenderingContext2D, cx: number, floor: number): void => {
              this.crown?.guards.drawBeetle(c, cx, floor, 'walk', 0, true, 0)
            },
          }
        : {}),
    }
    drawStompSign(
      ctx,
      left,
      top,
      this.stompSign,
      this.palette,
      state.runKey ?? DEFAULT_RUN_KEY,
      state.jumpKey ?? DEFAULT_JUMP_KEY,
      state.echoKey ?? DEFAULT_ECHO_KEY,
    )
  }

  /** 5-4 step 2's wide sign: the two pictures, painted from the room's own sprites (see `lead-sign.ts`). */
  private drawLeadSignPanels(ctx: CanvasRenderingContext2D, left: number, top: number, state: WorldState): void {
    this.leadSign ??= {
      pipJump: this.frame('pip-small-jump', 0, 1),
      pipClimb: this.frame('pip-small-climb', 0, 1),
      platform: this.frame('echo-platform', 0, 1),
      glyph: (ch) => this.glyph(ch, 'outline'),
      // The Crown's own Royal Chaser (blue-violet with his gold crown), rolling after the ghost: the
      // guards' own picture, his visor's one band the ghost's light.
      ...(this.crown !== null
        ? {
            drawChaser: (c: CanvasRenderingContext2D, cx: number, floor: number): void => {
              this.crown?.guards.drawChaser(c, cx, floor, { does: 'roll', prey: 'ghost', right: true, turn: 0, way: 3 }, 0)
            },
          }
        : {}),
    }
    const echoKey = state.echoKey ?? DEFAULT_ECHO_KEY
    if (this.leadSignKey === null || this.leadSignKey.name !== echoKey) this.leadSignKey = { name: echoKey, layout: keyLayout(echoKey) }
    drawLeadSign(ctx, left, top, this.leadSign, this.palette, this.leadSignKey.layout)
  }

  /** 5-3's wide thrown-left sign: the two dark scenes, painted from the painter's palette and the bound left key. */
  private thrownSignArt(): ThrownSignArt {
    return (this.thrownSign ??= {
      glyph: (ch) => this.glyph(ch, 'outline'),
      pip: (ctx, x, y) => this.drawMiniPip(ctx, x, y, 2),
    })
  }

  /** 5-4 step 3's sign: the room's own slime sprite and Pip, painted from the painter's palette. */
  private leapStepSignArt(): LeapStepSignArt {
    return (this.leapStepSign ??= {
      glyph: (ch) => this.glyph(ch, 'outline'),
      pip: (ctx, x, y) => this.drawMiniPip(ctx, x, y, 2),
      slime: this.frame('live-slime-board', 0, 1),
    })
  }

  /** 5-3 3b's left-chamber sign: Pip and the pendulum's bob, painted from the painter's palette. */
  private thrownStandSignArt(): ThrownStandSignArt {
    return (this.thrownStandSign ??= {
      pip: (ctx, x, y) => this.drawMiniPip(ctx, x, y, 2),
    })
  }

  /** The sign's keycap: dark rim, white face, coloured side, the key's name in the outline ink, one line per line. */
  private drawSignKeycap(ctx: CanvasRenderingContext2D, x: number, y: number, lines: readonly string[], capW: number): void {
    const capH = 13 + (lines.length - 1) * KEYCAP_LINE_H
    ctx.fillStyle = '#4A5878'
    ctx.fillRect(x, y, capW, capH)
    ctx.fillStyle = '#FFFFFF'
    ctx.fillRect(x + 1, y + 1, capW - 2, capH - 3)
    ctx.fillStyle = this.palette.steelPale
    ctx.fillRect(x + 1, y + capH - 2, capW - 2, 2)
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i]!
      let gx = Math.round(x + Math.floor((capW - textWidth(line)) / 2))
      for (const ch of line) {
        ctx.drawImage(this.glyph(ch, 'outline'), gx, y + 2 + i * KEYCAP_LINE_H)
        gx += GLYPH_W + GLYPH_GAP
      }
    }
  }

  /**
   * The crossing's picture (36 x 20 px, filling the 44 x 28 board): Pip stands on crate one, an arrow
   * points to crate two, and the water line lies below the gap. No Echo in the room, so no platform.
   */
  private drawCratesPicture(ctx: CanvasRenderingContext2D, x: number, y: number): void {
    const rect = (colour: string, px: number, py: number, w: number, h: number): void => {
      ctx.fillStyle = colour
      ctx.fillRect(x + px, y + py, w, h)
    }
    const P = this.palette
    // Crate one (left): a timber crate, 14 x 8, with Pip (2x the sign's mini Pip, 12 x 14) on top.
    rect(P.outline, 0, 13, 14, 8)
    rect(P.timber, 1, 14, 12, 6)
    rect(P.timberLight, 1, 14, 12, 1)
    rect(P.timberDark, 7, 15, 1, 5)
    this.drawMiniPip(ctx, x + 1, y - 1, 2)
    // Crate two (right): taller, 14 x 12.
    rect(P.outline, 22, 9, 14, 12)
    rect(P.timber, 23, 10, 12, 10)
    rect(P.timberLight, 23, 10, 12, 1)
    rect(P.timberDark, 29, 11, 1, 9)
    // The arrow across the gap, from crate one to crate two.
    rect(P.echoRim, 14, 6, 6, 2)
    rect(P.echoRim, 19, 3, 2, 8)
    rect(P.echoRim, 20, 4, 2, 6)
    rect(P.echoRim, 21, 5, 1, 4)
    // The water line below the gap.
    rect('#4FA9CC', 14, 18, 8, 2)
    rect('#E9FBFF', 14, 18, 8, 1)
    rect('#4FA9CC', 15, 16, 1, 2)
    rect('#4FA9CC', 19, 15, 1, 3)
  }

  /** How many px this Royal Beetle stretches up right now, at whichever switch hangs over his back. */

  private beetleStretch(enemy: Enemy, state: WorldState): number {
    let reach = 0
    for (const sw of state.switches.switches) reach = Math.max(reach, beetleReach(sw, enemy))
    return Math.round(Math.min(1, reach * 1.5) * BEETLE_STRETCH_PX)
  }

  /** Every room's sign, drawn in the world at its declared tile — a lamp room's too (5-1's page: each sign stands before its room). */
  private drawEchoRoomSigns(ctx: CanvasRenderingContext2D, state: WorldState, viewW: number, camX: number, camY: number): void {
    const rooms = state.echoRooms
    if (rooms !== undefined) {
      for (let i = 0; i < rooms.length; i++) {
        const room = rooms[i]!
        const box = echoSignBox(room, state)
        // Nothing off screen is drawn: cull by the board's own box and its post's foot (the post reaches
        // down to the floor row under the sign: 6 px for the 44 px board, 40 px for the wide step-1 sign).
        const post = Math.max(0, (room.sign.row + 1) * TILE - (box.top + box.h))
        if (box.left + box.w < camX || box.left > camX + viewW || box.top > camY + VIEW_H || box.top + box.h + post < camY) continue
        this.drawEchoSign(ctx, room, box, state)
      }
    }
    // A level's own sign boards (B-2), drawn the same way, without an Echo row. No iterable is built
    // when the level declares none: every live level draws through here each frame.
    if (state.signs !== undefined) {
      for (const sign of state.signs) {
        const box = echoSignBox(sign, state)
        const post = Math.max(0, (sign.sign.row + 1) * TILE - (box.top + box.h))
        if (box.left + box.w < camX || box.left > camX + viewW || box.top > camY + VIEW_H || box.top + box.h + post < camY) continue
        this.drawEchoSign(ctx, sign, box, state)
      }
    }
  }

  /** The release frame of a ghost carried by a bob, as a WeakMap: the first frame the painter saw it hung. */
  private readonly hungAt = new WeakMap<Echo, number>()

  /**
   * An in-room lure cue: a faint ghost outline on the exact spot where the Echo should stand (drawn
   * like the faint warp ring at a drop point), and a small "!" over the room's Royal Chaser, so the
   * player sees that he looks up at the ghost above him.
   */
  /** The room's Royal Chaser for the lure cue, found once per enemies list and room (the list is the live array). */
  private lureChaser: { readonly enemies: unknown; readonly room: number; readonly enemy: Enemy | null } | null = null

  private drawLureCue(ctx: CanvasRenderingContext2D, state: WorldState, camX: number, camY: number, viewW: number): void {
    const cue = state.lureCue
    if (cue === undefined) return
    const inView = (x: number, y: number, w: number, h: number): boolean => x + w > camX && x < camX + viewW && y + h > camY && y < camY + VIEW_H
    const cx = cue.echo.x + 16
    const cy = cue.echo.y - 8
    if (inView(cue.echo.x - 20, cy - 20, 72, 36)) {
      ctx.globalAlpha = 0.35
      ctx.strokeStyle = this.palette.echoRim
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.arc(cx, cy, 15, 0, Math.PI * 2)
      ctx.stroke()
      ctx.globalAlpha = 0.55
      this.drawEchoGhost(ctx, Math.round(cx - 5.5), Math.round(cy - 5), 'spent')
      ctx.fillStyle = this.palette.echo
      ctx.fillRect(cue.echo.x, cue.echo.y, 32, 4)
      ctx.globalAlpha = 1
    }
    let hit = this.lureChaser
    if (hit === null || hit.enemies !== state.enemies || hit.room !== cue.chaserRoom) {
      const enemy = state.enemies.find((e) => e.kind === 'royal-chaser' && (e.chaserRoom ?? 0) === cue.chaserRoom) ?? null
      hit = { enemies: state.enemies, room: cue.chaserRoom, enemy }
      this.lureChaser = hit
    }
    const enemy = hit.enemy
    if (enemy === null || enemy.dead || !inView(enemy.x, enemy.y - 16, enemy.w, enemy.h + 16)) return
    const ex = Math.round(enemy.x + enemy.w / 2)
    // The "!" stands right above the Chaser's crown, below the hall's ceiling (the deck's underside), so the
    // player sees it over him, not on the deck above.
    const markY = enemy.y - 13
    ctx.fillStyle = this.palette.outline
    ctx.fillRect(ex - 2, markY - 1, 4, 12)
    ctx.fillStyle = this.palette.echoRim
    ctx.fillRect(ex - 1, markY, 2, 7)
    ctx.fillRect(ex - 1, markY + 8, 2, 2)
  }


  /**
   * A faint warp ring at the far-side drop point while a bob carries a ghost: it fills as the swing
   * nears the release turning point and flashes around the ghost for a few frames when the bob sets it
   * down, so a player who placed the ghost on the near side sees where the warp will take them.
   */
  private drawPendulumRings(ctx: CanvasRenderingContext2D, state: WorldState): void {
    const pframe = state.pendulumFrame ?? state.frames
    for (let i = 0; i < state.echoes.length; i++) {
      const e = state.echoes[i]!
      if (e.pendulumSide !== undefined && e.pendulumPivotX !== undefined && e.pendulumPivotY !== undefined) {
        const releaseAt = e.pendulumReleaseAt === 80 ? 80 : 0
        const delta = pendulumFramesToRelease(pframe, releaseAt)
        const drops = pendulumDropPoints({ x: e.pendulumPivotX, y: e.pendulumPivotY })
        const drop = e.pendulumSide > 0 ? drops.right : drops.left
        const cx = drop.x + e.w / 2
        const cy = drop.y - 8
        const progress = 1 - delta / 160
        ctx.globalAlpha = 0.3
        ctx.strokeStyle = this.palette.echoRim
        ctx.lineWidth = 2
        ctx.beginPath()
        ctx.arc(cx, cy, 15, 0, Math.PI * 2)
        ctx.stroke()
        ctx.globalAlpha = 0.55
        ctx.beginPath()
        ctx.arc(cx, cy, 15, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * progress)
        ctx.stroke()
        ctx.globalAlpha = 1
      } else if (e.pendulumTaken === true && e.pendulumSide === undefined) {
        let at = this.hungAt.get(e)
        if (at === undefined) {
          at = state.frames
          this.hungAt.set(e, at)
        }
        const age = state.frames - at
        if (age >= 0 && age <= 12) {
          ctx.globalAlpha = 0.85 * (1 - age / 12)
          ctx.strokeStyle = this.palette.echoRim
          ctx.lineWidth = 2
          ctx.beginPath()
          ctx.arc(e.x + e.w / 2, e.y - 8, 15 + age, 0, Math.PI * 2)
          ctx.stroke()
          ctx.globalAlpha = 1
        }
      }
    }
    // A smooth bob lets a ghost pass through: a bright ring round any ghost it is crossing shows it is not taken.
    if (state.pendulums !== undefined) {
      for (let p = 0; p < state.pendulums.length; p++) {
        const pend = state.pendulums[p]!
        if (pend.carries) continue
        const bob = pendulumBob(pend, pframe)
        for (let i = 0; i < state.echoes.length; i++) {
          const e = state.echoes[i]!
          if (!pendulumOverlaps(e, bob)) continue
          ctx.globalAlpha = 0.85
          ctx.strokeStyle = this.palette.echoRim
          ctx.lineWidth = 2
          ctx.beginPath()
          ctx.arc(e.x + e.w / 2, e.y + e.h / 2, 19, 0, Math.PI * 2)
          ctx.stroke()
          ctx.globalAlpha = 1
        }
      }
    }
  }

  /** A bright frame around each declared opening: its upper edge and exit lip read as a passage. */
  private drawOpenings(ctx: CanvasRenderingContext2D, state: WorldState): void {
    const list = state.openings
    if (list === undefined || list.length === 0) return
    for (let i = 0; i < list.length; i++) {
      const o = list[i]!
      const x = o.fromCol * TILE
      const y = o.fromRow * TILE
      const w = (o.toCol - o.fromCol + 1) * TILE
      const h = (o.toRow - o.fromRow + 1) * TILE
      ctx.strokeStyle = this.palette.outline
      ctx.lineWidth = 3
      ctx.strokeRect(x - 1, y - 1, w + 2, h + 2)
      ctx.strokeStyle = this.palette.echoRim
      ctx.lineWidth = 1
      ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1)
    }
  }

  /**
   * World 5's pendulums, in the plain look: an iron rod from the pivot to the bob, a round brass bob with
   * a dark outline, and the pivot as a brass disc. Drawn over the tiles and behind Pip and the Echoes, so
   * a carried ghost hangs visibly in front of the bob.
   */
  private drawPendulums(ctx: CanvasRenderingContext2D, state: WorldState, camX: number, camY: number, viewW: number): void {
    const list = state.pendulums
    if (list === undefined || list.length === 0) return
    const pframe = state.pendulumFrame ?? state.frames
    for (let i = 0; i < list.length; i++) {
      const p = list[i]!
      const at = pendulumAt(pframe)
      const cx = p.x + at.x
      const cy = p.y + at.y
      // A short fading motion trail behind the bob: it fades at each turnaround and comes back on the return.
      for (const back of [6, 4, 2]) {
        const was = pendulumAt(pframe - back)
        ctx.globalAlpha = 0.06 + (6 - back) * 0.025
        ctx.fillStyle = this.palette.brass
        ctx.beginPath()
        ctx.arc(p.x + was.x, p.y + was.y, PENDULUM.box / 2 - 3, 0, Math.PI * 2)
        ctx.fill()
      }
      ctx.globalAlpha = 1
      // The declared throw picture beside this pivot: the permanent worn strip, the launch chevron on
      // it, the ledge's lip and the guide lights up its wall.
      const strip = state.throwStrips?.find((s) => s.pivot.col === p.col && s.pivot.row === p.row)
      if (strip !== undefined) this.drawThrowMarks(ctx, state, p, strip, camX, camY, viewW)
      // A carrier bob shows both its drop points; the one a carried ghost is headed for lights on pickup.
      if (p.carries) {
        let selected: 1 | -1 | 0 = 0
        for (let e = 0; e < state.echoes.length; e++) {
          const echo = state.echoes[e]!
          if (echo.pendulumSide !== undefined && echo.pendulumPivotX === p.x && echo.pendulumPivotY === p.y) selected = echo.pendulumSide
        }
        const drops = pendulumDropPoints(p)
        // A room that declares `dropMarksOff` (5-3 3b's both chambers) shows no drop-point brackets:
        // they mark the turning points, which players read as a place to stand; the carry stays visible.
        const dropMarks = state.echoRooms?.[state.echoRoom ?? 0]?.dropMarksOff !== true
        if (dropMarks) {
          for (const drop of [drops.left, drops.right]) {
            if (!this.dropIsClear(state.map, drop.x, drop.y)) continue
            this.drawDropMarker(ctx, drop.x, drop.y, selected === drop.side, pframe)
          }
        }
      }
      // Rod: a dark bar with a thin steel highlight.
      ctx.strokeStyle = this.palette.outline
      ctx.lineWidth = 3
      ctx.beginPath()
      ctx.moveTo(p.x, p.y)
      ctx.lineTo(cx, cy)
      ctx.stroke()
      ctx.strokeStyle = this.palette.steelLight
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.moveTo(p.x, p.y)
      ctx.lineTo(cx, cy)
      ctx.stroke()
      // Pivot: a brass disc.
      ctx.fillStyle = this.palette.outline
      ctx.beginPath()
      ctx.arc(p.x, p.y, 7, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = this.palette.brass
      ctx.beginPath()
      ctx.arc(p.x, p.y, 5, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = this.palette.brassLight
      ctx.fillRect(Math.round(p.x) - 2, Math.round(p.y) - 2, 2, 2)
      // Bob: a round brass weight with a dark outline and a small highlight.
      ctx.fillStyle = this.palette.outline
      ctx.beginPath()
      ctx.arc(cx, cy, PENDULUM.box / 2, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = this.palette.brass
      ctx.beginPath()
      ctx.arc(cx, cy, PENDULUM.box / 2 - 2, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = this.palette.brassLight
      ctx.fillRect(Math.round(cx) - 6, Math.round(cy) - 7, 3, 3)
      ctx.fillRect(Math.round(cx) - 9, Math.round(cy) - 3, 2, 2)
      // The way the bob is going, as a high-contrast arrow on its face (at a turn, the way it leaves).
      this.drawBobArrow(ctx, Math.round(cx), Math.round(cy), pendulumDirection(pframe))
    }
  }

  /** A 7 x 7 right- or left-pointing arrow in dark outline and white, centred on the bob. */
  private drawBobArrow(ctx: CanvasRenderingContext2D, cx: number, cy: number, dir: 1 | -1): void {
    const pal = this.palette
    for (let r = 0; r < 7; r++) {
      const w = 7 - Math.abs(3 - r) * 2
      const x = dir > 0 ? cx - 3 : cx + 4 - w
      ctx.fillStyle = pal.outline
      ctx.fillRect(x, cy - 3 + r, w, 1)
    }
    for (let r = 1; r < 6; r++) {
      const w = 5 - Math.abs(3 - r) * 2
      const x = dir > 0 ? cx - 2 : cx + 3 - w
      ctx.fillStyle = pal.white
      ctx.fillRect(x, cy - 3 + r, w, 1)
    }
  }

  /** True when a ghost set down at (x, y) does not lie inside a solid tile. */
  private dropIsClear(map: TileMap, x: number, y: number): boolean {
    const c1 = Math.floor((x + ECHO_W - 0.01) / TILE)
    const r1 = Math.floor((y + ECHO_H - 0.01) / TILE)
    for (let c = Math.floor(x / TILE); c <= c1; c++) {
      for (let r = Math.floor(y / TILE); r <= r1; r++) {
        if (isSolid(tileAt(map, c, r))) return false
      }
    }
    return true
  }

  /** A drop point's pad (a 32 x 9 bracket round where the ghost sits): dim, or lit with a pulse and a down arrow. */
  private drawDropMarker(ctx: CanvasRenderingContext2D, x: number, y: number, lit: boolean, frames: number): void {
    const pal = this.palette
    const px = Math.round(x)
    const py = Math.round(y) - 2
    const brackets = (ink: InkName, dx: number, dy: number, t: number): void => {
      ctx.fillStyle = pal[ink]
      ctx.fillRect(px + dx, py + dy, 7, t)
      ctx.fillRect(px + dx, py + dy, t, 9)
      ctx.fillRect(px + 25 + dx, py + dy, 7, t)
      ctx.fillRect(px + 32 - t + dx, py + dy, t, 9)
      ctx.fillRect(px + dx, py + 9 - t + dy, 7, t)
      ctx.fillRect(px + 25 + dx, py + 9 - t + dy, 7, t)
    }
    ctx.globalAlpha = 0.9
    brackets('outline', -1, -1, 3)
    ctx.globalAlpha = lit ? 0.85 + 0.15 * Math.sin(frames / 6) : 0.85
    brackets(lit ? 'white' : 'echoRim', 0, 0, 1)
    if (lit) {
      ctx.globalAlpha = 0.95
      ctx.fillStyle = pal.white
      ctx.fillRect(px + 12, py - 6, 8, 2)
      ctx.fillRect(px + 13, py - 4, 6, 2)
      ctx.fillRect(px + 14, py - 2, 4, 2)
    }
    ctx.globalAlpha = 1
  }

  /**
   * The throw picture beside one pivot: the permanent worn strip on the floor, one clear up-right arrow
   * in the middle of the strip (bright while the rightward pass can still strike a standing Pip on the
   * strip, dim on the return pass), the ledge's lip and the three guide lights up its wall.
   */
  private drawThrowMarks(ctx: CanvasRenderingContext2D, state: WorldState, p: Pendulum, strip: ThrowStrip, camX: number, camY: number, viewW: number): void {
    const pal = this.palette
    const x0 = strip.firstCol * TILE
    const w = (strip.lastCol - strip.firstCol + 1) * TILE
    const floorY = strip.floorRow * TILE
    // Cull the whole picture (strip, arrow, lip and guide lights) when it lies outside the view.
    const bx0 = Math.min(x0, strip.lip.col * TILE, strip.lights.col * TILE) - 8
    const bx1 = Math.max(x0 + w, strip.lip.col * TILE + 3 * TILE, strip.lights.col * TILE + 16) + 8
    const by0 = Math.min(floorY, strip.lip.row * TILE, ...strip.lights.rows.map((r) => r * TILE)) - 32
    if (bx1 <= camX || bx0 >= camX + viewW || floorY + 8 <= camY || by0 >= camY + VIEW_H) return
    // The permanent strip: a bright gold band with a dark edge, a shine and scuffs, never hidden by the swing.
    ctx.fillStyle = pal.outline
    ctx.fillRect(x0 - 2, floorY - 4, w + 4, 5)
    ctx.fillStyle = pal.brassLight
    ctx.fillRect(x0, floorY - 3, w, 3)
    ctx.fillStyle = pal.white
    ctx.fillRect(x0 + Math.round(w * 0.3), floorY - 3, Math.round(w * 0.4), 1)
    ctx.fillStyle = pal.brass
    for (let u = 4; u < w - 4; u += 8) ctx.fillRect(x0 + u, floorY - 1, 4, 1)
    // One clear up-right arrow in the middle of the strip (13 x 13 px, about the fox's size): a wide
    // solid arrowhead (9 px at its base) at the top-right corner with a thick 3-px shaft from the
    // bottom-left. Bright while launchable, dim otherwise, with a dark shadow so it reads on the pale sky.
    const lit = pendulumLaunchesRight(p, state.frames, strip.firstCol, strip.lastCol, strip.floorRow)
    const ax = Math.round(x0 + w / 2) - 6
    const ay = floorY - 21
    // All shadows first, then all bright pixels, so no later shadow darkens an earlier pixel.
    ctx.fillStyle = pal.outline
    for (const [x, y] of THROW_ARROW) ctx.fillRect(ax + x + 1, ay + y + 1, 1, 1)
    for (const [x, y, head] of THROW_ARROW) {
      ctx.fillStyle = lit ? (head ? pal.white : pal.echoRim) : pal.steelLight
      ctx.fillRect(ax + x, ay + y, 1, 1)
    }
    // The lip: a bright top edge on the ledge's first tiles and a bright line down its left face.
    const lx = strip.lip.col * TILE
    const ly = strip.lip.row * TILE
    ctx.fillStyle = pal.outline
    ctx.fillRect(lx - 2, ly - 3, 3 * TILE + 2, 5)
    ctx.fillStyle = pal.echoRim
    ctx.fillRect(lx, ly - 2, 3 * TILE, 2)
    ctx.fillStyle = pal.white
    ctx.fillRect(lx, ly - 2, 3 * TILE, 1)
    ctx.fillStyle = pal.outline
    ctx.fillRect(lx - 1, ly, 4, 3 * TILE)
    ctx.fillStyle = pal.echoRim
    ctx.fillRect(lx, ly, 2, 3 * TILE)
    // The guide lights up the wall, every third row, leading to the lip.
    for (const row of strip.lights.rows) {
      const gx = strip.lights.col * TILE + 6
      const gy = row * TILE + 8
      ctx.fillStyle = pal.outline
      ctx.beginPath()
      ctx.arc(gx, gy, 4.5, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = pal.echoRim
      ctx.beginPath()
      ctx.arc(gx, gy, 3, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = pal.white
      ctx.fillRect(gx - 1, gy - 1, 2, 2)
    }
  }

  /**
   * A bob touching an airborne Pip: he is pushed sideways, never lifted. A flat dull streak in the
   * way of the push and a short drop under the contact — no ring (a ring reads as a hit that counted),
   * no red, no shake. `t` runs 0..1 over the cue's life.
   */
  private drawBobPass(ctx: CanvasRenderingContext2D, state: WorldState): void {
    const pass = state.bobPass
    if (pass === undefined || pass.t < 0 || pass.t >= 1) return
    const pal = this.palette
    const cx = Math.round(pass.x)
    const cy = Math.round(pass.y)
    const dir = pass.dir < 0 ? -1 : 1
    const fade = 1 - pass.t
    // The flat streak beside the bob (its edge is 16 px from its centre), in the push's way: three dull
    // bars at the contact's height, the middle one longest.
    const reach = 10 + Math.round(18 * pass.t)
    const start = cx + dir * 14
    ctx.globalAlpha = 0.75 * fade
    ctx.fillStyle = pal.steelPale
    ctx.fillRect(dir > 0 ? start : start - reach, cy - 3, reach, 2)
    ctx.fillRect(dir > 0 ? start : start - reach - 4, cy, reach + 4, 2)
    ctx.fillRect(dir > 0 ? start : start - Math.round(reach * 0.6), cy + 3, Math.round(reach * 0.6), 2)
    // A short drop under the bob's lower edge: two dull dashes falling, no lift.
    ctx.globalAlpha = 0.75 * fade
    ctx.fillStyle = pal.steel
    const drop = 6 + Math.round(10 * pass.t)
    ctx.fillRect(cx - 1, cy + 18, 2, 4)
    ctx.fillRect(cx - 1, cy + 18 + drop, 2, 3)
    ctx.globalAlpha = 1
  }

  /**
   * The miss mark (5-4 step 2): after the Chaser catches Pip and the room restarts, a ghost outline
   * on a dashed Echo platform with a bright ring, on the spot where the ghost was when it was needed
   * — the ghost that was out at the catch, or where the last one faded — holding bright for the first
   * three fifths of its life and fading out over the rest (t 0..1). Drawing only.
   */
  private drawEchoMiss(ctx: CanvasRenderingContext2D, state: WorldState, view: PictureView): void {
    const miss = state.echoMiss
    if (miss === undefined || miss.t < 0 || miss.t >= 1) return
    const pal = this.palette
    const px = Math.round(miss.x)
    const py = Math.round(miss.y)
    // The mark's bounds: the ghost outline above the spot and the ring round (px + ECHO_W/2, py - 6).
    if (px - 4 > view.x + view.w || px + ECHO_W + 4 < view.x || py - 26 > view.y + view.h || py + ECHO_H + 8 < view.y) return
    const alpha = miss.t <= 0.6 ? 1 : 1 - (miss.t - 0.6) / 0.4
    ctx.globalAlpha = alpha
    // The ghost itself, the Echo's light-blue outline, over the spot where it was.
    this.drawEchoGhost(ctx, px + Math.floor((ECHO_W - 11) / 2), py - 14, 'recall')
    // Its platform, dashed: four bright dashes along the top and bottom of the 32 x 4 box.
    for (let u = 0; u < ECHO_W; u += 8) {
      ctx.fillStyle = pal.outline
      ctx.fillRect(px + u - 1, py - 2, 6, 3)
      ctx.fillRect(px + u - 1, py + ECHO_H - 1, 6, 3)
      ctx.fillStyle = pal.echoRim
      ctx.fillRect(px + u, py - 1, 4, 1)
      ctx.fillRect(px + u, py + ECHO_H, 4, 1)
    }
    // A bright ring round the mark, so it reads as "here" from across the room.
    ctx.globalAlpha = alpha * 0.85
    ctx.strokeStyle = pal.echoRim
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.arc(px + ECHO_W / 2, py - 6, 17, 0, Math.PI * 2)
    ctx.stroke()
    ctx.globalAlpha = 1
  }

  /** The permanent worn strip on a floor: a bright gold band with a dark edge, a shine and scuffs. */
  private drawWornStrip(ctx: CanvasRenderingContext2D, x0: number, w: number, floorY: number): void {
    const pal = this.palette
    ctx.fillStyle = pal.outline
    ctx.fillRect(x0 - 2, floorY - 4, w + 4, 5)
    ctx.fillStyle = pal.brassLight
    ctx.fillRect(x0, floorY - 3, w, 3)
    ctx.fillStyle = pal.white
    ctx.fillRect(x0 + Math.round(w * 0.3), floorY - 3, Math.round(w * 0.4), 1)
    ctx.fillStyle = pal.brass
    for (let u = 4; u < w - 4; u += 8) ctx.fillRect(x0 + u, floorY - 1, 4, 1)
  }

  /**
   * The plain look's jump picture for a moving-Echo room (5-4 step 2): a worn strip on the floor at the
   * columns to jump from, and one clear arrow above its middle showing which way the ghost will travel
   * (the same shaft-and-wide-head drawing as the throw strips). The strip stays on the floor; the arrow
   * is bright while it applies — Pip is in that room with the lamp's ghost in hand — and dim otherwise.
   */
  /**
   * The crown's launch mark: the worn strip before the lip and its right arrow, lit while the beat
   * allows the run to start — from the strike at the left end for `windowF` frames — and dim otherwise.
   * The window is the game's own; the mark only shows the moment (5-4 step 5).
   */
  private drawLaunchStrips(ctx: CanvasRenderingContext2D, state: WorldState, view: PictureView): void {
    const list = state.launchStrips
    if (list === undefined || list.length === 0) return
    const phase = ((state.frames % PENDULUM.period) + PENDULUM.period) % PENDULUM.period
    for (const strip of list) {
      const x0 = strip.firstCol * TILE
      const w = (strip.lastCol - strip.firstCol + 1) * TILE
      const floorY = strip.floorRow * TILE
      if (!pictureInView(view, x0, w, floorY)) continue
      this.drawWornStrip(ctx, x0, w, floorY)
      drawPictureArrow(ctx, this.palette, strip.dir, Math.round(x0 + w / 2), floorY, phase <= strip.windowF, true)
    }
  }

  private drawJumpStrips(ctx: CanvasRenderingContext2D, state: WorldState, view: PictureView): void {
    const list = state.jumpStrips
    if (list === undefined || list.length === 0) return
    for (const strip of list) {
      const x0 = strip.firstCol * TILE
      const w = (strip.lastCol - strip.firstCol + 1) * TILE
      const floorY = strip.floorRow * TILE
      if (!pictureInView(view, x0, w, floorY)) continue
      this.drawWornStrip(ctx, x0, w, floorY)
      const lit = state.echoRoom === strip.room && state.lampGhost === 'carried'
      drawPictureArrow(ctx, this.palette, strip.dir, Math.round(x0 + w / 2), floorY, lit)
    }
  }

  /**
   * The lamp hint's ring: a bright pulsing circle round the lit lamp's glass, so after a wasted ghost
   * the player sees the lamp holds the ghost again and the way back is open. Steady under reduced motion.
   */
  private drawLampHintRing(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, reducedMotion: boolean, frames: number): void {
    ctx.globalAlpha = reducedMotion ? 0.85 : 0.55 + 0.35 * Math.sin((frames / 10) * Math.PI * 2)
    ctx.strokeStyle = this.palette.echoRim
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.arc(cx, cy, r, 0, Math.PI * 2)
    ctx.stroke()
    ctx.globalAlpha = 1
  }

  /** B-4's shoulder lamps: a small lamp on each stone shoulder, its light following the hole blade's beat. */
  private drawHoleLamps(ctx: CanvasRenderingContext2D, state: WorldState, camX: number, camY: number, viewW: number): void {
    const lamps = state.holeLamps
    if (lamps === undefined || lamps.length === 0) return
    const light = holeLampLight(state.frames, state.juice.reducedMotion)
    for (const lamp of lamps) {
      const x = lamp.col * TILE
      const y = lamp.row * TILE - 12
      if (x + TILE < camX || x > camX + viewW || y > camY + VIEW_H || y + 24 < camY) continue
      drawHoleLamp(ctx, lamp, light, this.palette)
    }
  }

  /** The ghost lamps: a two-tile post with a round glass head, lit with a small ghost inside when home. */
  private drawEchoRoomLampsWorld(ctx: CanvasRenderingContext2D, state: WorldState): void {
    const rooms = state.echoRooms
    if (rooms === undefined) return
    const current = state.echoRoom ?? 0
    // The Thirteenth Hour's ghost lamps are the plain lamp: the ghost itself in its glass, in Echo cyan
    // with a cyan glow when home, dark with the empty outline when it is out. (Its palette's brass
    // greys the post; the ghost stays cyan.) The look room's own lamp picture is not a ghost lamp.
    if (this.crown !== null) {
      const { lampFly, lampTake, player, juice } = state
      const take = lampTake === undefined ? undefined : { ...lampTake, toX: player.x + PLAYER_W / 2, toY: player.y + player.h / 2 }
      const now = { room: current, ghost: state.lampGhost, fly: lampFly, take, still: juice.reducedMotion }
      for (let i = 0; i < rooms.length; i++) {
        const lamps = roomLamps(rooms, i)
        for (let j = 0; j < lamps.length; j++) {
          const box = lampBox(lamps[j]!)
          // A lamp of the current room shows its own ghost; the lamps of earlier rooms share the first one.
          const ghost = i === current ? (state.lampGhosts?.[j] ?? (j === 0 ? state.lampGhost : undefined)) : state.lampGhost
          const lampNow = ghost === now.ghost ? now : { ...now, ghost }
          this.crown.machines.drawLamp(ctx, box.x + TILE / 2, box.y + box.h, liveLamp(i, lampNow), juice.reducedMotion ? 0 : state.frames)
          if (i === current && state.lampHint === true) {
            const left = Math.round(box.x + TILE / 2) - LAMP_W / 2
            const top = box.y + box.h - LAMP_H
            this.drawLampHintRing(ctx, left + LAMP_GLASS.x + 0.5, top + LAMP_GLASS.y + 0.5, Math.ceil(LAMP_GLASS.r) + 5, juice.reducedMotion, state.frames)
          }
        }
      }
      return
    }
    for (let i = 0; i < rooms.length; i++) {
      const lamps = roomLamps(rooms, i)
      for (let j = 0; j < lamps.length; j++) {
      const lamp = lamps[j]!
      const box = lampBox(lamp)
      const cx = box.x + TILE / 2
      const ground = box.y + box.h
      // A returning ghost darkens only the lamp it flies to: the flight's destination is that lamp's head.
      const flyActive =
        i === current &&
        state.lampFly !== undefined &&
        state.lampFly.t < 1 &&
        Math.abs(state.lampFly.toX - cx) < 0.5 &&
        Math.abs(state.lampFly.toY - (ground - 24)) < 0.5
      // A lamp of the current room shows its own ghost; the lamps of earlier rooms share the first one.
      // Lamps of later rooms have not been reached yet and stay lit.
      const lampState = i === current ? (state.lampGhosts?.[j] ?? (j === 0 ? state.lampGhost : undefined)) : state.lampGhost
      const home = i > current || lampState === undefined || lampState === 'home'
      const glowing = home && !flyActive
      const bob = glowing ? Math.round(Math.sin((state.frames / 24) * Math.PI * 2)) : 0
      const headY = ground - 24 + bob
      // Post and base, two tiles high.
      ctx.fillStyle = this.palette.outline
      ctx.fillRect(cx - 3, ground - 18, 6, 18)
      ctx.fillRect(box.x + 2, ground - 2, TILE - 4, 2)
      ctx.fillStyle = this.palette.brass
      ctx.fillRect(cx - 1, ground - 18, 2, 16)
      // Glass head.
      ctx.fillStyle = this.palette.outline
      ctx.beginPath()
      ctx.arc(cx, headY, 8, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = glowing ? this.palette.echoDeep : this.palette.panel
      ctx.beginPath()
      ctx.arc(cx, headY, 7, 0, Math.PI * 2)
      ctx.fill()
      ctx.strokeStyle = glowing ? this.palette.echoRim : this.palette.steelDeep
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.arc(cx, headY, 7, 0, Math.PI * 2)
      ctx.stroke()
      if (glowing) {
        ctx.globalAlpha = 0.22
        ctx.fillStyle = this.palette.echo
        ctx.beginPath()
        ctx.arc(cx, headY, 11, 0, Math.PI * 2)
        ctx.fill()
        ctx.globalAlpha = 1
        this.drawEchoGhost(ctx, cx - 5, headY - 5, 'full')
        // The lamp hint: a bright pulsing ring round the glass, so the way back reads after a wasted ghost.
        if (i === current && state.lampHint === true) this.drawLampHintRing(ctx, cx, headY, 13, state.juice.reducedMotion, state.frames)
      } else if (i === current && lampState === 'out') {
        // The ghost is out at work: the dark lamp shows he can be called back by touching it — a
        // quiet pulsing outline of the ghost inside the glass, still under reduced motion.
        const still = state.juice.reducedMotion
        ctx.globalAlpha = still ? 0.55 : 0.55 + 0.2 * Math.sin((state.frames / 90) * Math.PI * 2)
        this.drawEchoGhost(ctx, cx - 5, headY - 5, 'recall')
        ctx.globalAlpha = 1
      } else {
        ctx.globalAlpha = 0.35
        this.drawEchoGhost(ctx, cx - 5, headY - 5, 'spent')
        ctx.globalAlpha = 1
      }
      }
    }
    const fly = state.lampFly
    if (fly !== undefined && fly.t < 1) {
      const t = Math.max(0, fly.t)
      const x = fly.fromX + (fly.toX - fly.fromX) * t
      const y = fly.fromY + (fly.toY - fly.fromY) * t
      ctx.globalAlpha = 0.3
      ctx.fillStyle = this.palette.echo
      ctx.beginPath()
      ctx.arc(x, y, 6, 0, Math.PI * 2)
      ctx.fill()
      ctx.globalAlpha = 1
      ctx.fillStyle = this.palette.echoRim
      ctx.beginPath()
      ctx.arc(x, y, 3, 0, Math.PI * 2)
      ctx.fill()
    }
  }

  /**
   * The lamp faces at a room's gate (B-1 steps 4 and 5, `gateFaces`): one ghost face per lamp on a
   * small plate above the gate's door, drawn with the corner counter's own plate and ghost so the
   * meaning is known. The rule the faces show is `gateFaceLooks`'s: both lit while every lamp of the
   * room is out (the gate open or opening), each face on its own lamp before that, both blinking in
   * the last second of the ghost that is about to go. Only the current room's lamps have a state of
   * their own: a room not yet reached, or one left behind (its lamps reset at its flag), shows every
   * ghost home. The plates (the door and the box) are found once per run of doors and the looks array
   * is reused, so a frame allocates nothing here. Drawing only — the sim never reads it.
   */
  private drawGateLampFaces(ctx: CanvasRenderingContext2D, state: WorldState, viewW: number, camX: number, camY: number): void {
    const rooms = state.echoRooms
    if (rooms === undefined) return
    let plates = this.gateFacePlates.get(state.switches.doors)
    if (plates === undefined) {
      const found: GateFacePlate[] = []
      for (let i = 0; i < rooms.length; i++) {
        const gate = rooms[i]!.gateFaces
        if (gate === undefined) continue
        const door = state.switches.doors.find((d) => d.x === gate.col * TILE)
        if (door === undefined) continue
        const count = roomLamps(rooms, i).length
        if (count === 0) continue
        found.push({ room: i, count, box: gateFacesBox(door, count) })
      }
      plates = found
      this.gateFacePlates.set(state.switches.doors, found)
    }
    for (let p = 0; p < plates.length; p++) {
      const plate = plates[p]!
      const box = plate.box
      if (box.left + box.w < camX || box.left > camX + viewW || box.top > camY + VIEW_H || box.top + box.h < camY) continue
      const current = plate.room === state.echoRoom
      const ghosts = current ? (state.lampGhosts ?? (state.lampGhost === undefined ? NO_LAMP_GHOSTS : [state.lampGhost])) : NO_LAMP_GHOSTS
      const looks = gateFaceLooks(ghosts, current ? state.lampEchoes : undefined, plate.count, this.gateFaceLooks)
      ctx.fillStyle = this.palette.outline
      ctx.fillRect(box.left - 1, box.top - 1, box.w + 2, box.h + 2)
      ctx.fillStyle = this.palette.panel
      ctx.fillRect(box.left, box.top, box.w, box.h)
      for (let j = 0; j < plate.count; j++) {
        this.drawEchoGhost(ctx, box.left + GATE_FACE_PAD + j * (GATE_FACE_W + GATE_FACE_GAP), box.top + GATE_FACE_PAD, looks[j]!)
      }
    }
  }

  /**
   * World 5's per-room Echo supply in the corner: one ghost per Echo of the room, filled for each
   * Echo left and an outline for each one spent, on a dark plate 6 px from the screen edge with
   * 3 px of padding. A ghost that is spent flashes white for its 20 frames and then turns into the
   * outline; after a room restart the ghosts fill again one after the other within 30 frames.
   */
  private drawEchoRoomLamps(
    ctx: CanvasRenderingContext2D,
    left: number,
    limit: number,
    flashF: number,
    relightF: number,
    lampGhost?: 'home' | 'carried' | 'out',
    lampGhosts?: readonly ('home' | 'carried' | 'out')[],
  ): void {
    const ghostW = WorldPainter.GHOST_W
    const gap = WorldPainter.GHOST_GAP
    const pad = WorldPainter.PLATE_PAD
    const px = WorldPainter.PLATE_X
    const py = WorldPainter.PLATE_Y
    const w = pad * 2 + limit * ghostW + Math.max(0, limit - 1) * gap
    const h = pad * 2 + WorldPainter.GHOST_H
    ctx.fillStyle = this.palette.outline
    ctx.fillRect(px - 1, py - 1, w + 2, h + 2)
    ctx.fillStyle = this.palette.panel
    ctx.fillRect(px, py, w, h)
    const lit = relightF >= 0 && relightF < ECHO_LAMP_RELIGHT_F ? lampsLitWhileRelighting(limit, relightF) : left
    for (let i = 0; i < limit; i++) {
      const gx = px + pad + i * (ghostW + gap)
      const gy = py + pad
      if (lampGhosts !== undefined) {
        // A lamp room: one slot per lamp, full while its ghost is in Pip's hand.
        if (lampGhosts[i] === 'carried') this.drawEchoGhost(ctx, gx, gy, 'full')
        else this.drawEchoGhost(ctx, gx, gy, 'spent')
      } else if (lampGhost !== undefined) {
        // A lamp room: the little ghost while Pip carries it, the outline while he does not.
        if (lampGhost === 'carried' && i === 0) this.drawEchoGhost(ctx, gx, gy, 'full')
        else this.drawEchoGhost(ctx, gx, gy, 'spent')
      } else if (i < lit) this.drawEchoGhost(ctx, gx, gy, 'full')
      else if (relightF < 0 && flashF > 0 && i === left) this.drawEchoGhost(ctx, gx, gy, 'flash')
      else this.drawEchoGhost(ctx, gx, gy, 'spent')
    }
  }

  /**
   * World 5's Echo limit badge: how many Echoes the room has left, top-left, readable before the
   * player needs one. Red at zero, so an empty supply reads as a state rather than a missing count.
   */
  private drawEchoLimitBadge(ctx: CanvasRenderingContext2D, left: number): void {
    const text = `ECHO ${left}`
    const w = textWidth(text) + 8
    const h = GLYPH_H + 6
    ctx.fillStyle = this.palette.brass
    ctx.fillRect(ECHO_BADGE_X, ECHO_BADGE_Y, w, h)
    ctx.fillStyle = this.palette.panel
    ctx.fillRect(ECHO_BADGE_X + 1, ECHO_BADGE_Y + 1, w - 2, h - 2)
    this.text(ctx, text, ECHO_BADGE_X + 4, ECHO_BADGE_Y + 3, left > 0 ? 'cream' : 'refuse')
  }

  /**
   * The Echo Goggles badge: the level's own grant, drawn top-left while it is active. A level that
   * grants no goggles draws nothing here — 1-1 to 1-4 and 1-B stay HUD-free.
   */
  private drawGogglesBadge(ctx: CanvasRenderingContext2D): void {
    const baked = this.atlas.get('echo-goggles')
    if (baked === undefined) return
    ctx.drawImage(baked.right[0], GOGGLES_BADGE_X, GOGGLES_BADGE_Y)
  }

  /** The refusal cue's box and text as last drawn, in world coordinates. Null when none is up. */
  refusalCue(): { text: string; x: number; y: number; w: number; h: number } | null {
    return this.refusalBox
  }

  /** The flag-growth bubble's box and text as last drawn, in world coordinates. Null when none is up. */
  grewCue(): { text: string; x: number; y: number; w: number; h: number } | null {
    return this.grewBox
  }

  /** The Relic Coin cue's box and text as last drawn, in world coordinates. Null when none is up. */
  coinCue(): { text: string; x: number; y: number; w: number; h: number } | null {
    return this.coinBox
  }

  /** The SECRET LEVEL FOUND bubble's box and text as last drawn, in world coordinates. Null when none is up. */
  secretCue(): { text: string; x: number; y: number; w: number; h: number } | null {
    return this.secretBox
  }

  /** The Nimbus glide hint's box and text as last drawn, in world coordinates. Null when none is up. */
  nimbusCue(): { text: string; x: number; y: number; w: number; h: number } | null {
    return this.nimbusBox
  }

  /**
   * The sign of an Echo a wall refused: the ghost's pale blue outline of where it would have stood,
   * and a crossed-out red plate on each part that sticks in the wall. Drawn over the tiles, so the
   * wall never hides the red mark. Red on a dark edge with a cream cross, so it holds on the sky, on
   * stone, in the dark and without colour; the outline is dashed so it is no platform.
   */
  private drawWallSign(ctx: CanvasRenderingContext2D, juice: Juice): void {
    const sign = juice.wallSign
    if (sign === null) return
    const { alpha, knock } = juice.wallSignLook()
    const box = sign.box
    const left = Math.round(box.x) + knock
    const right = Math.round(box.x + box.w) + knock
    const mid = Math.round(box.y + box.h / 2)
    const top = mid - 7
    const bottom = mid + 7
    ctx.globalAlpha = alpha
    // The ghost's outline: the Echo's pale blue around where it would have stood, as tall as the
    // ghost's own frame, with a dashed edge so it reads as a ghost and not a platform. A dark edge
    // behind it holds it on the pale sky, as the Echo's own edge does.
    ctx.fillStyle = this.palette.echoEdge
    ctx.fillRect(left - 2, top - 1, 4, bottom - top + 3)
    ctx.fillRect(right - 2, top - 1, 4, bottom - top + 3)
    for (let x = left + 2; x < right - 2; x += 6) {
      const dash = Math.min(4, right - 2 - x)
      ctx.fillRect(x, top - 1, dash, 1)
      ctx.fillRect(x, bottom + 1, dash, 1)
    }
    ctx.fillStyle = this.palette.echo
    ctx.fillRect(left - 1, top, 2, bottom - top + 1)
    ctx.fillRect(right - 1, top, 2, bottom - top + 1)
    for (let x = left + 2; x < right - 2; x += 6) {
      const dash = Math.min(4, right - 2 - x)
      ctx.fillRect(x, top, dash, 1)
      ctx.fillRect(x, bottom, dash, 1)
    }
    // The part in the wall is the red plate, over the wall's own tiles and over the outline's end.
    for (const part of sign.parts) {
      // At an end the plate starts at the wall's face and lies on the wall, however little sticks in.
      const atLeft = part.x === box.x
      const atRight = part.x + part.w === box.x + box.w
      const cx =
        knock +
        (atLeft === atRight
          ? Math.round(part.x + part.w / 2)
          : atLeft
            ? Math.round(part.x + part.w) - 8
            : Math.round(part.x) + 8)
      const cy = Math.round(part.y + part.h / 2)
      ctx.fillStyle = this.palette.panel
      ctx.fillRect(cx - 8, cy - 8, 17, 17)
      ctx.fillStyle = this.palette.refuse
      ctx.fillRect(cx - 7, cy - 7, 15, 15)
      ctx.fillStyle = this.palette.cream
      for (let i = -5; i <= 5; i++) {
        ctx.fillRect(cx + i - (i > 0 ? 1 : 0), cy + i, 2, 1)
        ctx.fillRect(cx + i - (i > 0 ? 1 : 0), cy - i, 2, 1)
      }
    }
    ctx.globalAlpha = 1
  }

  /**
   * The bubbles above Pip: exactly one is drawn at a time, decided here and nowhere else. In order:
   * the refusal (the answer to the press just made), the spent-Echo lift sign, the flag-growth
   * reason, the secret-found message, the Nimbus glide hint, the Relic Coin cue. The lift sign joins
   * only its own refusal — the charge spent, whose words go under its picture in the same bubble —
   * never another refusal (`NO ROOM` keeps its red bubble). The coin cue waits its turn: its time
   * stands still while any other bubble is up (see `tick`), so it shows afterwards with its full
   * time left.
   */
  private drawCues(
    ctx: CanvasRenderingContext2D,
    px: number,
    py: number,
    state: WorldState,
    viewW: number,
    camX: number,
    camY: number,
  ): void {
    this.refusalBox = null
    this.grewBox = null
    this.secretBox = null
    this.nimbusBox = null
    this.coinBox = null
    const j = state.juice
    if (j.refusedCue > 0) {
      if (j.liftSpentCue > 0 && j.refusedCharge && j.refusedJoinedLift) {
        this.refusalBox = this.drawLiftSpentBubble(ctx, px, py, j.refusedText, j.liftSpentCue, viewW, camX, camY)
      } else {
        // The air-touch lines (5-3 3b: STAND ON YOUR GHOST, STAND ON THE GROUND) go above the ball when
        // the ball is close, so they never cover the ball or Pip, as far as the view allows; every other
        // line stays above Pip.
        const ballTop = state.bobPass === undefined ? null : Math.round(state.bobPass.y) - PENDULUM.box / 2
        const bubblePy = isAirTouchLine(j.refusedText) && ballTop !== null ? Math.min(py, ballTop) : py
        this.refusalBox = this.drawBubble(ctx, j.refusedText, ECHO_REFUSED_F - j.refusedCue, j.refusedCue, px, bubblePy, 'refuse', viewW, camX, camY, false)
      }
      return
    }
    if (j.liftSpentCue > 0) {
      this.drawLiftSpentBubble(ctx, px, py, null, j.liftSpentCue, viewW, camX, camY)
      return
    }
    if (j.grewCue > 0) {
      // Lifted clear of the flag it explains: the checkpoint flag is a 48 px sprite standing on the
      // floor under the flag tile, its pennant at the top (feet - 48 .. feet - 39). Pip is Super when
      // the flag grows him (26 px tall), so the bubble's foot goes 22 px higher than the usual spot
      // above his head, leaving the pennant and the pole top in view.
      this.grewBox = this.drawBubble(ctx, j.grewText, FLAG_GREW_F - j.grewCue, j.grewCue, px, py - FLAG_BUBBLE_LIFT, 'brass', viewW, camX, camY)
      return
    }
    if (j.secretCue > 0) {
      // SECRET LEVEL FOUND, in the same brass bubble as FLAG MAKES YOU BIG, above Pip.
      this.secretBox = this.drawBubble(ctx, j.secretText, SECRET_FOUND_F - j.secretCue, j.secretCue, px, py, 'brass', viewW, camX, camY)
      return
    }
    if (j.nimbusCue > 0) {
      // HOLD <jump key> TO GLIDE, in the same brass bubble, once per level run when Pip gets on.
      // The words are built as they are drawn from the jump control in hand, so a rebind or another
      // device changes them at once.
      this.nimbusBox = this.drawBubble(ctx, nimbusGlideText(state.jumpKey ?? 'SPACE'), NIMBUS_CUE_F - j.nimbusCue, j.nimbusCue, px, py, 'brass', viewW, camX, camY)
      return
    }
    if (j.coinCue > 0) this.drawCoinBubble(ctx, px, py, state, j.coinCue, viewW, camX, camY)
  }

  /**
   * The Relic Coin cue: the coin just taken, drawn as the level draws it — a small gold diamond with
   * its light middle — beside the count found in this level (`1/3`), in a brass-rimmed bubble above
   * Pip. The count is the shared rule of completion.ts: the larger of the save's and this run's,
   * clamped to the coins the level places, so it agrees with the clear panel and the level selection.
   */
  private drawCoinBubble(
    ctx: CanvasRenderingContext2D,
    px: number,
    py: number,
    state: WorldState,
    cue: number,
    viewW: number,
    camX: number,
    camY: number,
  ): void {
    const total = state.relicCoins?.coins.length ?? 0
    if (total <= 0) return
    const found = relicFoundOf(state.relicFound ?? 0, state.relicCoins?.collected ?? 0, total)
    const line = `${found}/${total}`
    const padX = 4
    const padY = 3
    const gem = COIN_GEM.length
    const w = padX * 2 + gem + 3 + textWidth(line)
    const h = padY * 2 + gem
    const minX = Math.round(camX + 2)
    const maxX = Math.round(camX + viewW - w - 2)
    const centred = Math.round(px + PLAYER_W / 2 - w / 2)
    const x = Math.max(minX, Math.min(centred, maxX))
    const y = Math.max(Math.round(camY + 2), Math.round(py - h - 4))
    ctx.globalAlpha = Math.min(1, (COIN_CUE_F - cue) / 3, cue / 10)
    ctx.fillStyle = this.palette.brass
    ctx.fillRect(x, y, w, h)
    ctx.fillStyle = this.palette.panel
    ctx.fillRect(x + 1, y + 1, w - 2, h - 2)
    const gx = x + padX
    const gy = y + padY
    for (let row = 0; row < COIN_GEM.length; row++) {
      for (let col = 0; col < COIN_GEM[row].length; col++) {
        const ch = COIN_GEM[row][col]
        if (ch === '.') continue
        ctx.fillStyle = this.palette[COIN_GEM_KEYS[ch]]
        ctx.fillRect(gx + col, gy + row, 1, 1)
      }
    }
    this.text(ctx, line, gx + gem + 3, gy + 1, 'cream')
    ctx.globalAlpha = 1
    this.coinBox = { text: line, x, y, w, h }
  }

  /**
   * The spent-Echo sign on a lift: the empty ghost outline (as the boards draw a spent Echo, eyes and
   * all), a down arrow and a short ground line — "used up; you get it back on the ground". A calm
   * steel rim, no red. With `words` (the charge refusal's own text) the words sit under the picture
   * in the same bubble, so the press never says less than off a lift.
   */
  private drawLiftSpentBubble(
    ctx: CanvasRenderingContext2D,
    px: number,
    py: number,
    words: string | null,
    cue: number,
    viewW: number,
    camX: number,
    camY: number,
  ): { text: string; x: number; y: number; w: number; h: number } {
    const w = words === null ? 26 : Math.max(26, textWidth(words) + 8)
    const h = words === null ? 29 : 38
    const minX = Math.round(camX + 2)
    const maxX = Math.round(camX + viewW - w - 2)
    const centred = Math.round(px + PLAYER_W / 2 - w / 2)
    const x = Math.max(minX, Math.min(centred, maxX))
    const y = Math.max(Math.round(camY + 2), Math.round(py - h - 4))
    ctx.globalAlpha = Math.min(1, (LIFT_SPENT_F - cue) / 3, cue / 10)
    ctx.fillStyle = this.palette.steelLight
    ctx.fillRect(x, y, w, h)
    ctx.fillStyle = this.palette.panel
    ctx.fillRect(x + 1, y + 1, w - 2, h - 2)
    const cx = x + Math.round(w / 2)
    this.drawSpentGhost(ctx, cx - 5, y + 4)
    // The arrow down: a 1 px shaft and a 5 px head, clear of the ground line below.
    ctx.fillStyle = this.palette.cream
    ctx.fillRect(cx, y + 15, 1, 2)
    ctx.fillRect(cx - 2, y + 17, 5, 1)
    ctx.fillRect(cx - 1, y + 18, 3, 1)
    ctx.fillRect(cx, y + 19, 1, 1)
    // The short ground line.
    ctx.fillRect(cx - 8, y + 23, 16, 1)
    ctx.fillStyle = this.palette.steelLight
    ctx.fillRect(cx - 8, y + 24, 16, 1)
    if (words !== null) this.text(ctx, words, Math.round(x + (w - textWidth(words)) / 2), y + 28, 'cream')
    ctx.globalAlpha = 1
    return { text: words ?? '', x, y, w, h }
  }

  /** The spent Echo's outline: the ghost's edge and its two eyes, in the deep Echo cyan of a spent ghost. */
  private drawSpentGhost(ctx: CanvasRenderingContext2D, x: number, y: number): void {
    const mask = WorldPainter.ECHO_GHOST
    const solid = (col: number, row: number): boolean =>
      row >= 0 && row < mask.length && col >= 0 && col < mask[row].length && mask[row][col] !== '.'
    ctx.fillStyle = this.palette.echoDeep
    for (let row = 0; row < mask.length; row++) {
      for (let col = 0; col < mask[row].length; col++) {
        if (mask[row][col] === '.') continue
        const edge = !solid(col - 1, row) || !solid(col + 1, row) || !solid(col, row - 1) || !solid(col, row + 1)
        const eye = (row === 5 || row === 6) && (col === 2 || col === 3 || col === 7 || col === 8)
        if (edge || eye) ctx.fillRect(x + col, y + row, 1, 1)
      }
    }
  }

  /**
   * One bubble above Pip: an opaque panel in the palette's rim ink carrying the overlay text, centred
   * over his head and kept inside the view so it never clips off a screen edge. Fades in over its
   * first frames and out over its last, so it does not pop on and off.
   */
  private drawBubble(
    ctx: CanvasRenderingContext2D,
    text: string,
    age: number,
    cue: number,
    px: number,
    py: number,
    rim: InkName,
    viewW: number,
    camX: number,
    camY: number,
    fadeIn = true,
  ): { text: string; x: number; y: number; w: number; h: number } {
    const padX = 4
    const padY = 3
    // A long key name wraps inside the view instead of pushing the bubble past its edge.
    const lines = wrapPixelText(text, Math.max(GLYPH_W * 2, viewW - 8))
    const lineW = Math.max(...lines.map((l) => textWidth(l)))
    const w = lineW + padX * 2
    const h = lines.length * GLYPH_H + (lines.length - 1) + padY * 2
    const minX = Math.round(camX + 2)
    const maxX = Math.round(camX + viewW - w - 2)
    const centred = Math.round(px + PLAYER_W / 2 - w / 2)
    const x = Math.max(minX, Math.min(centred, maxX))
    const y = Math.max(Math.round(camY + 2), Math.round(py - h - 4))
    // A refusal shows at once (visible on its first frame — the reason must not wait for a fade);
    // the other bubbles fade in over their first frames and out over their last.
    ctx.globalAlpha = Math.min(1, fadeIn ? age / 3 : 1, cue / 10)
    ctx.fillStyle = this.palette[rim]
    ctx.fillRect(x, y, w, h)
    ctx.fillStyle = this.palette.panel
    ctx.fillRect(x + 1, y + 1, w - 2, h - 2)
    for (let i = 0; i < lines.length; i++) this.text(ctx, lines[i], x + padX, y + padY + i * (GLYPH_H + 1), 'cream')
    ctx.globalAlpha = 1
    return { text, x, y, w, h }
  }

  /** One glyph in an ink, painted once. */
  private glyph(ch: string, ink: InkName): HTMLCanvasElement {
    let cache = this.glyphs.get(ink)
    if (!cache) {
      cache = new Map()
      this.glyphs.set(ink, cache)
    }
    let img = cache.get(ch)
    if (!img) {
      img = paint(FONT[ch] ?? FONT[' '], { '#': ink }, this.palette)
      cache.set(ch, img)
    }
    return img
  }

  /** One line of pixel text at whole-pixel coordinates, each glyph pixel a palette ink. */
  private text(ctx: CanvasRenderingContext2D, line: string, x: number, y: number, ink: InkName): void {
    let gx = Math.round(x)
    const gy = Math.round(y)
    for (const ch of line) {
      ctx.drawImage(this.glyph(ch, ink), gx, gy)
      gx += GLYPH_W + GLYPH_GAP
    }
  }

  /** A frame of a catalogue animation, for a facing. */
  private frame(name: string, index: number, facing: -1 | 1): HTMLCanvasElement {
    const baked = this.atlas.get(name)
    if (!baked) throw new Error(`no baked animation ${name}`)
    const frames = facing === 1 ? baked.right : baked.left
    return frames[((index % frames.length) + frames.length) % frames.length]
  }

  /**
   * The pad columns the level's play layer was actually baked with on each side: `widePad` at the
   * widest bake so far. A bake is never shrunk when the view gets narrower, so after a resize the
   * painted level can be wider than `widePad` alone would say.
   */
  drawnPad(map: TileMap, viewW: number): number {
    return Math.max(this.levels.get(map)?.pad ?? 0, widePad(map, viewW))
  }

  /**
   * Bake the level's static tiles once: every solid cell, auto-tiled by its open sides. A room
   * narrower than the view (`widePad`) bakes extra columns of its own edge material on both sides,
   * through the same tile painter, so its wall and floor run on to the view's edge — masonry, not a
   * repeated strip — rather than the painted backdrop with no room under it. A level at least as
   * wide as the view bakes no extra column and is drawn exactly as before. Nothing inside the room
   * changes: the room's own columns are painted at their own coordinates.
   */
  private drawLevel(ctx: CanvasRenderingContext2D, map: TileMap, viewW: number, _camX: number): void {
    const pad = widePad(map, viewW)
    let baked = this.levels.get(map)
    if (baked === undefined || baked.pad < pad) {
      baked = { canvas: this.bakeLevel(map, pad), pad }
      this.levels.set(map, baked)
    }
    ctx.drawImage(baked.canvas, -baked.pad * TILE, 0)
  }

  /** Bake a level's play layer: the room, and for a narrow room the pad columns beside it. */
  private bakeLevel(map: TileMap, pad: number): HTMLCanvasElement {
    return artCanvas((map.cols + pad * 2) * TILE, map.rows * TILE, (lctx) => {
      if (this.kit !== undefined) {
        const { grid, colours } = kitGrid(map, this.kit, this.palette, { left: pad, right: pad })
        this.putGrid(lctx, grid, colours)
        return
      }
      const cache = this.tileShapes
      this.paintPlainTiles(lctx, map, pad * TILE, 0, map.cols, cache)
      if (pad > 0) {
        const extended = extendMap(map, pad)
        this.paintPlainTiles(lctx, extended, 0, 0, pad, cache)
        this.paintPlainTiles(lctx, extended, 0, pad + map.cols, pad * 2 + map.cols, cache)
      }
    })
  }

  /** Paint the solid and one-way cells of columns [first, last) of `map`, at `offsetX` plus their column. */
  private paintPlainTiles(
    ctx: CanvasRenderingContext2D,
    map: TileMap,
    offsetX: number,
    first: number,
    last: number,
    cache: Map<string, HTMLCanvasElement>,
  ): void {
    for (let row = 0; row < map.rows; row++) {
      for (let col = first; col < last; col++) {
        const ch = tileAt(map, col, row)
        if (ch === QUESTION) continue
        if (isSolid(ch)) {
          const shape = tileShape(map, col, row)
          const key = JSON.stringify(shape)
          let img = cache.get(key)
          if (!img) {
            img = paint(tileMask(shape), animation('tile-top').keys, this.palette)
            cache.set(key, img)
          }
          ctx.drawImage(img, offsetX + col * TILE, row * TILE)
        } else if (isOneWay(ch)) {
          ctx.fillStyle = this.palette.outline
          ctx.fillRect(offsetX + col * TILE, row * TILE, TILE, 5)
          ctx.fillStyle = this.palette.brass
          ctx.fillRect(offsetX + col * TILE, row * TILE + 1, TILE, 3)
        }
      }
    }
  }

  /**
   * The moving cargo, hung from a cable out of the view, and the ships. Drawn between its last two steps like Pip, so
   * a rider and his deck never shiver against each other. `passing` picks the ships between two berths or the rest.
   */
  private drawCargo(ctx: CanvasRenderingContext2D, camY: number, state: WorldState, passing: boolean): void {
    if (state.cargo === undefined) return
    for (const c of state.cargo) {
      if (c.passing !== passing) continue
      const alpha = state.cargoAlpha ?? state.alpha
      const x = Math.round(c.prevX + (c.x - c.prevX) * alpha)
      // A lift gives a little while a Royal Chaser rolls over it: a hint that it feels him.
      const give = c.passing ? 0 : cargoGives(c, state.enemies) ? 2 : 0
      const deck = Math.round(c.prevY + (c.y - c.prevY) * alpha) + give
      if (c.spec.look === 'ship' && c.spec.berths !== undefined) {
        // The ship with berths is the Ferrier himself: his fight draws him, and a still without it his hull.
        if (state.bossSprites === undefined) drawFerryHull(ctx, x, deck, this.ferryLook(state, camY))
        continue
      }
      if (this.tempest !== null && c.spec.look !== 'ship') {
        this.tempest.machines.drawCargo(ctx, c, state.cargoAlpha ?? state.alpha, camY)
        continue
      }
      if (this.crown !== null && c.spec.look !== 'ship' && c.spec.calls?.by !== 'chaser') {
        // The Crown's own containers: a lacquered chest under a gold sling, its finish telling the two apart.
        const finish = c.spec.finish === 'teal' ? 'teal' : 'timber'
        this.crown.machines.drawContainer(ctx, x, deck, c.spec.cols, c.spec.rows, finish)
        continue
      }
      if (c.spec.look !== 'ship' && c.spec.calls?.by === 'chaser' && state.map !== undefined) {
        drawWeightLift(ctx, x, deck, c.w, ceilingOver(state.map, c.spec.col * TILE, c.spec.row * TILE), this.palette)
        continue
      }
      let art = this.cargoArt.get(c.spec)
      const build = this.buildOf(state.cargo.indexOf(c))
      if (art === undefined) {
        const grid = cargoGrid(c.spec, build)
        art = artCanvas(grid.w, grid.h, (actx) => {
          this.putGrid(actx, grid, harbourColours(this.palette))
        })
        this.cargoArt.set(c.spec, art)
      }
      const y = deck - (build === undefined ? SLING_H : SHIP_FIT[build].over)
      if (c.spec.look !== 'ship' && c.spec.finish === 'ferry') this.drawCargoChain(ctx, x + Math.round(c.w / 2), camY, y)
      else if (c.spec.look !== 'ship' && y > camY) {
        ctx.fillStyle = HARBOUR_PAINT.iron
        ctx.fillRect(x + Math.round(c.w / 2) - 1, camY, 2, y - camY)
      }
      ctx.drawImage(art, x, y)
      this.drawNetsOver(ctx, state.map, x, x + art.width, y + art.height)
    }
  }

  /** The ferry line's cargo hangs on a chain: links seen flat and edge on by turns, counted up from the hook. */
  private drawCargoChain(ctx: CanvasRenderingContext2D, x: number, top: number, hook: number): void {
    for (let y = hook - 5, i = 0; y > top - 6; y -= 5, i++) {
      ctx.fillStyle = HARBOUR_PAINT.iron
      if (i % 2 === 1) ctx.fillRect(x - 1, y, 2, 6)
      else {
        ctx.fillRect(x - 3, y, 6, 6)
        ctx.fillStyle = HARBOUR_PAINT.ironLit
        ctx.fillRect(x - 3, y, 2, 5)
        ctx.clearRect(x - 1, y + 2, 2, 2)
      }
    }
  }

  /** The low sun on all that stands in the level so far: docks, cargo and ferry, but not Pip and his Echo. */
  private drawDuskLight(ctx: CanvasRenderingContext2D, viewW: number, camX: number, camY: number, dusk: number): void {
    ctx.globalCompositeOperation = 'source-atop'
    ctx.globalAlpha = 0.17 * dusk
    ctx.fillStyle = DUSK_LIGHT
    ctx.fillRect(camX, camY, viewW, VIEW_H)
    // What is baked under the piers' waterline is their reflection in the water of the day.
    ctx.globalAlpha = 0.8 * dusk
    ctx.fillStyle = DUSK_WATER
    if (this.waterline !== null) ctx.fillRect(camX, this.waterline, viewW, camY + VIEW_H - this.waterline)
    ctx.globalAlpha = 1
    ctx.globalCompositeOperation = 'source-over'
  }

  /** How the ship at place `index` of the cargo is built; undefined for a plain one and for every other piece. */
  private buildOf(index: number): ShipBuild | undefined {
    if (!isHarbour(this.kit) || this.kit.departures === undefined) return undefined
    for (const d of this.kit.departures) if (d.cargo === index) return d.build
    return undefined
  }

  /**
   * What says that a ship is about to leave. At rest she lets off a little steam and is fast to her mooring; near
   * her mark her stern lamp flashes, her whistle blows and the steam comes thick; and as he leaps the line is gone,
   * she whistles once more and draws a wake. It reads the ship and Pip, and no rule reads it.
   */
  private drawDepartures(ctx: CanvasRenderingContext2D, viewW: number, camX: number, kit: HarbourKit, state: WorldState): void {
    if (kit.departures === undefined || state.cargo === undefined) return
    const still = state.juice.reducedMotion
    const P = HARBOUR_PAINT
    const alpha = state.cargoAlpha ?? state.alpha
    for (let i = 0; i < kit.departures.length; i++) {
      const d = kit.departures[i]
      const c = state.cargo[d.cargo]
      if (c === undefined || c.spec.look !== 'ship') continue
      if (!shipReady(c, state.player.x + PLAYER_W)) this.readyAt[i] = -1
      else if ((this.readyAt[i] ?? -1) < 0 || this.readyAt[i] > state.frames) this.readyAt[i] = state.frames
      const readyAt = this.readyAt[i]
      const x = Math.round(c.prevX + (c.x - c.prevX) * alpha)
      if (x - 8 * TILE > camX + viewW || x + c.w + 2 * TILE < camX) continue
      const fit = SHIP_FIT[d.build]
      const deck = Math.round(c.y)
      const { speed } = c.spec.voyage
      const age = readyAt < 0 ? -1 : state.frames - readyAt
      if (d.moor !== undefined && c.sailed === 0) this.drawMooring(ctx, Math.round(d.moor[0] * TILE), Math.round(d.moor[1] * TILE), x + 3, deck + 9)
      if (c.x !== c.prevX) {
        this.movedAt[i] = state.frames
        // Her wake: foam that thins out behind her, or ahead of her stern on the way home.
        const beat = still ? 0 : state.frames % 12
        ctx.fillStyle = P.foam
        for (let k = 0; k < 4; k++) ctx.fillRect(x - 2 - k * 13 - beat, deck + c.h - 3 + (k % 2) * 2, 11 - k * 2, 1)
        ctx.fillStyle = P.waterLit
        ctx.fillRect(x + 4, deck + c.h - 2, c.w - 34, 1)
      }
      this.drawSteam(ctx, x + fit.funnel.x, deck - fit.funnel.up - 2, still ? readyAt + PUFF_LIFE_F : state.frames, readyAt, c.sailed, speed, state.frames - (this.movedAt[i] ?? 0))
      this.drawLampAndWhistle(ctx, x, deck, d.build, still && age >= 0 ? BLAST_F >> 1 : age, still ? 0 : Math.round(c.sailed / speed), still)
    }
  }

  /** A slack line from a ship's stern to what she is fast to. */
  private drawMooring(ctx: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number): void {
    const n = x1 - x0
    for (let k = 0; k <= n; k++) {
      const u = k / n
      ctx.fillStyle = k % 4 === 0 ? HARBOUR_PAINT.hemp : HARBOUR_PAINT.hempShade
      ctx.fillRect(x0 + k, Math.round(y0 + (y1 - y0) * u + n * 0.5 * u * (1 - u)), 1, 2)
    }
  }

  /** The steam from a funnel at `x`, `y`: each puff rises, grows and thins where the ship was as she let it off, `restF` frames after she last moved. */
  private drawSteam(ctx: CanvasRenderingContext2D, x: number, y: number, frames: number, readyAt: number, sailed: number, speed: number, restF: number): void {
    this.puffs ??= Array.from({ length: PUFF_STEPS }, (_, k) => paintKitMask(puffMask(k), puffColour))
    for (let at = Math.floor(frames / PUFF_F) * PUFF_F; at > frames - PUFF_LIFE_F; at -= PUFF_F) {
      if (!puffThere(at, readyAt)) continue
      const age = frames - at
      const t = age / PUFF_LIFE_F
      const left = Math.min(sailed, Math.max(0, age - restF) * speed)
      const px = x - left - age * 0.42 + 2 * Math.sin(at * 1.7 + age / 19)
      const img = this.puffs[Math.min(PUFF_STEPS - 1, Math.floor(t * PUFF_STEPS))]
      ctx.globalAlpha = t < 0.45 ? 0.95 : 0.95 * (1 - (t - 0.45) / 0.55)
      ctx.drawImage(img, Math.round(px - PUFF_SIZE / 2), Math.round(y - 3 - 34 * Math.sqrt(t) - PUFF_SIZE / 2))
    }
    ctx.globalAlpha = 1
  }

  /** The stern lamp, lit with its glow, and the whistle's jet and the rings of its sound. */
  private drawLampAndWhistle(ctx: CanvasRenderingContext2D, x: number, deck: number, build: ShipBuild, age: number, sailedF: number, still: boolean): void {
    const { lamp, whistle } = SHIP_FIT[build]
    const P = HARBOUR_PAINT
    if (still ? age >= 0 : lampLit(age)) {
      const cx = x + lamp.x
      const cy = deck - lamp.up - 1
      ctx.fillStyle = SHIP_LAMP
      ctx.globalAlpha = 0.28
      ctx.beginPath()
      ctx.arc(cx, cy, 15, 0, Math.PI * 2)
      ctx.fill()
      ctx.globalAlpha = 0.5
      ctx.beginPath()
      ctx.arc(cx, cy, 9, 0, Math.PI * 2)
      ctx.fill()
      ctx.globalAlpha = 1
      ctx.fillRect(cx - 3, cy - 3, 6, 7)
      ctx.fillStyle = P.flagWhite
      ctx.fillRect(cx - 2, cy - 2, 4, 4)
    }
    const blast = still ? age : blastAge(age, sailedF)
    if (blast < 0) return
    const wx = x + whistle.x
    const wy = deck - whistle.up
    // A thin jet, straight up and widening.
    const tall = Math.min(24, blast * 3)
    ctx.fillStyle = P.flagWhite
    ctx.globalAlpha = Math.min(1, (BLAST_F - blast) / 14)
    for (let v = 0; v < tall; v += 2) {
      const half = 1 + v / 7
      ctx.fillRect(Math.round(wx - half + (still ? 0 : Math.sin(v + blast))), wy - v - 2, Math.round(half * 2), 2)
    }
    ctx.strokeStyle = SHIP_LAMP
    ctx.lineWidth = 2
    for (let lead = 0; lead <= 24; lead += 12) {
      const at = blast - lead
      if (at < 0) continue
      ctx.globalAlpha = Math.max(0, 0.95 * (1 - at / BLAST_F))
      ctx.beginPath()
      ctx.arc(wx, wy + 1, 7 + at * 0.8, -Math.PI * 0.32, Math.PI * 0.32)
      ctx.stroke()
      ctx.beginPath()
      ctx.arc(wx, wy + 1, 7 + at * 0.8, Math.PI * 0.68, Math.PI * 1.32)
      ctx.stroke()
    }
    ctx.globalAlpha = 1
  }

  /** The hanging beams once more from the baked level, in front of the ship and the steam that pass under them. */
  private drawBeamsOver(ctx: CanvasRenderingContext2D, viewW: number, camX: number, kit: HarbourKit, map: TileMap): void {
    const baked = this.levels.get(map)
    if (kit.beams === undefined || baked === undefined) return
    const level = baked.canvas
    const off = baked.pad * TILE
    for (const b of kit.beams) {
      const x = b.fromCol * TILE
      const y = b.fromRow * TILE
      const w = (b.toCol - b.fromCol + 1) * TILE
      const h = (b.toRow - b.fromRow + 1) * TILE
      if (x + w > camX && x < camX + viewW) ctx.drawImage(level, off + x, y, w, h, x, y, w, h)
    }
  }

  /**
   * The nets hang in front of the cargo, or Pip climbing one would seem to hang on the container behind it:
   * the net's cells in these columns, down to `bottom`, once more from the baked level.
   */
  private drawNetsOver(ctx: CanvasRenderingContext2D, map: TileMap, left: number, right: number, bottom: number): void {
    const baked = this.levels.get(map)
    if (baked === undefined) return
    const level = baked.canvas
    const off = baked.pad * TILE
    for (let row = 0; row < map.rows && row * TILE < bottom; row++) {
      for (let col = Math.floor(left / TILE); col * TILE < right; col++) {
        if (!isRigging(tileAt(map, col, row))) continue
        ctx.drawImage(level, off + col * TILE, row * TILE, TILE, TILE, col * TILE, row * TILE, TILE, TILE)
      }
    }
  }

  /** One grid of a kit's palette indices, as pixels at the context's origin. */
  private putGrid(ctx: CanvasRenderingContext2D, grid: KitGrid, colours: readonly string[]): void {
    const rgb = colours.map((hex) => parseInt(hex.slice(1), 16))
    const image = ctx.createImageData(grid.w, grid.h)
    for (let i = 0; i < grid.data.length; i++) {
      if (grid.data[i] === 0) continue
      const c = rgb[grid.data[i]]
      image.data[i * 4] = c >> 16
      image.data[i * 4 + 1] = (c >> 8) & 255
      image.data[i * 4 + 2] = c & 255
      image.data[i * 4 + 3] = 255
    }
    ctx.putImageData(image, 0, 0)
  }

  /**
   * The kit's own moving pieces: pinwheels turning on their sticks, cargo flags flying from their poles.
   * Each keeps its own pace, so a row never marches in step.
   */
  private drawMovers(ctx: CanvasRenderingContext2D, viewW: number, camX: number, kit: ArtKit, frames: number): void {
    if (kit.name === 'brasswater-harbour') {
      for (const d of kit.decor ?? []) {
        if (d.kind !== 'flagpole') continue
        const x = Math.round(d.col * TILE) + 2
        if (x + FLAG_W < camX || x > camX + viewW) continue
        this.flags ??= Array.from({ length: FLAG_FRAMES }, (_, i) => paintKitMask(flagMask(i), flagColour))
        const pace = 6 + (Math.floor(d.col) % 3)
        ctx.drawImage(this.flags[Math.floor(frames / pace) % this.flags.length], x, d.floorRow * TILE - d.height)
      }
      return
    }
    if (isPrism(kit) || isTempest(kit) || isCrown(kit) || isThirteenth(kit)) return
    const half = (PINWHEEL_SIZE - 1) / 2
    for (const d of kit.decor ?? []) {
      if (d.kind !== 'pinwheel') continue
      const hub = pinwheelHub(d)
      if (hub.x + half < camX || hub.x - half > camX + viewW) continue
      this.pinwheels ??= Array.from({ length: PINWHEEL_FRAMES * 4 }, (_, i) => paintKitMask(pinwheelMask(i), pinwheelColour))
      const pace = 5 + (Math.floor(d.col) % 3)
      ctx.drawImage(this.pinwheels[Math.floor(frames / pace) % this.pinwheels.length], hub.x - half, hub.y - half)
    }
  }

  /**
   * The bell buoys, riding the swell. One that has rung keeps its lamp lit, so the row shows how far the ride
   * has come; while its bell sounds it rocks, and rings go out from it.
   */
  private drawBuoys(ctx: CanvasRenderingContext2D, viewW: number, camX: number, kit: HarbourKit, state: WorldState): void {
    if (kit.buoys === undefined) return
    const still = state.juice.reducedMotion
    const frames = still ? 0 : state.frames
    this.buoy ??= paintKitMask(buoyMask(), buoyColour)
    for (const [i, col] of kit.buoys.cols.entries()) {
      const cx = (col + 0.5) * TILE
      if (cx + BUOY_RING_R < camX || cx - BUOY_RING_R > camX + viewW) continue
      const rungAt = state.buoysRungAt?.[i] ?? -1
      const age = rungAt < 0 ? Infinity : state.frames - rungAt
      const water = kit.buoys.waterY + Math.round(1.5 * Math.sin(frames / 34 + col))
      const rock = 0.05 * Math.sin(frames / 27 + col * 2) + (age < BUOY_RING_F && !still ? 0.3 * Math.sin(age / 4) * Math.exp(-age / 22) : 0)
      ctx.save()
      ctx.translate(cx, water + 2)
      if (!still) ctx.rotate(rock)
      ctx.drawImage(this.buoy, -(BUOY_W - 1) / 2, -BUOY_H)
      if (rungAt >= 0) {
        ctx.fillStyle = HARBOUR_PAINT.flagWhite
        ctx.fillRect(BUOY_LAMP.x - (BUOY_W - 1) / 2, BUOY_LAMP.y - BUOY_H, BUOY_LAMP.w, BUOY_LAMP.h)
        ctx.globalAlpha = 0.3
        ctx.fillStyle = HARBOUR_PAINT.giltLit
        ctx.beginPath()
        ctx.arc(0.5, 4 - BUOY_H, 9, 0, Math.PI * 2)
        ctx.fill()
      }
      ctx.restore()
      // The water it sits in, over the drum's foot.
      ctx.fillStyle = HARBOUR_PAINT.foam
      ctx.fillRect(Math.round(cx) - 13, water, 26, 1)
      ctx.fillStyle = HARBOUR_PAINT.waterLit
      ctx.fillRect(Math.round(cx) - 10, water + 1, 20, 1)
      if (age >= BUOY_RING_F || still) continue
      ctx.strokeStyle = HARBOUR_PAINT.giltLit
      ctx.lineWidth = 2
      for (const lead of [0, 9]) {
        const at = age - lead
        if (at < 0) continue
        ctx.globalAlpha = Math.max(0, 0.9 * (1 - at / BUOY_RING_F))
        ctx.beginPath()
        ctx.arc(cx, water - 18, 8 + (at / BUOY_RING_F) * (BUOY_RING_R - 8), 0, Math.PI * 2)
        ctx.stroke()
      }
      ctx.globalAlpha = 1
    }
  }

  /**
   * The cargo signals: a round lamp on a short rod under the roof, a dark pane until its piece of cargo has
   * arrived. Lit it is larger, pale green with a white heart, and throws rays, so it does not rest on colour alone.
   */
  private drawSignals(ctx: CanvasRenderingContext2D, viewW: number, camX: number, kit: HarbourKit, state: WorldState): void {
    for (const signal of kit.signals ?? []) {
      const cx = Math.round(signal.col * TILE)
      const span = signal.points === undefined ? SIGNAL_RAY_R : SIGNAL_ARROW_REACH
      if (cx + span < camX || cx - span > camX + viewW || state.cargo === undefined) continue
      const lit = signalLitF(signal, state.cargo, state.frames)
      const top = (signal.row + 1) * TILE
      const cy = top + SIGNAL_DROP
      const disc = (r: number, colour: string): void => {
        ctx.fillStyle = colour
        ctx.beginPath()
        ctx.arc(cx, cy, r, 0, Math.PI * 2)
        ctx.fill()
      }
      ctx.fillStyle = HARBOUR_TERRAIN.girderDark
      ctx.fillRect(cx - 1, top, 3, SIGNAL_DROP)
      this.drawSignalBell(ctx, cx - SIGNAL_BELL_AT, top, lit, state)
      if (signal.points !== undefined) this.drawSignalArrow(ctx, cx, cy, signal.points === 'right' ? 1 : -1, lit >= 0)
      if (lit < 0) {
        disc(SIGNAL_R, HARBOUR_TERRAIN.girderDark)
        disc(SIGNAL_R - 2, HARBOUR_TERRAIN.girder)
        continue
      }
      ctx.globalAlpha = 0.35
      disc(SIGNAL_R + 9, SIGNAL_GO)
      ctx.globalAlpha = 1
      ctx.strokeStyle = SIGNAL_GO
      ctx.lineWidth = 3
      const reach = state.juice.reducedMotion ? SIGNAL_RAY_R : Math.min(SIGNAL_RAY_R, SIGNAL_R + 6 + 2 * lit)
      ctx.beginPath()
      for (let i = 0; i < 8; i++) {
        const [dx, dy] = [Math.cos((i * Math.PI) / 4), Math.sin((i * Math.PI) / 4)]
        ctx.moveTo(cx + dx * (SIGNAL_R + 4), cy + dy * (SIGNAL_R + 4))
        ctx.lineTo(cx + dx * reach, cy + dy * reach)
      }
      ctx.stroke()
      disc(SIGNAL_R + 2, HARBOUR_TERRAIN.girderDark)
      disc(SIGNAL_R, SIGNAL_GO)
      disc(SIGNAL_R - 5, HARBOUR_PAINT.flagWhite)
    }
  }

  /**
   * The brass bell that hangs beside a signal's lamp: it swings and sends its rings out as the lamp lights,
   * so the moment the lift stands is heard as well as seen. It rocks a hair in the wind while dark.
   */
  private drawSignalBell(ctx: CanvasRenderingContext2D, x: number, top: number, lit: number, state: WorldState): void {
    const still = state.juice.reducedMotion
    const age = lit < 0 ? Infinity : lit
    const swing = still ? 0 : lit < 0 ? 0.03 * Math.sin(state.frames / 34) : age < SIGNAL_BELL_F ? 0.55 * Math.cos(age / 3.2) * Math.exp(-age / 14) : 0
    ctx.fillStyle = HARBOUR_TERRAIN.girderDark
    ctx.fillRect(x - 1, top, 3, 8)
    ctx.save()
    ctx.translate(x, top + 8)
    if (!still) ctx.rotate(swing)
    const rows = SIGNAL_BELL_ROWS
    for (const [dy, half] of rows) {
      ctx.fillStyle = HARBOUR_TERRAIN.girderDark
      ctx.fillRect(-half - 1, dy, half * 2 + 3, 1)
    }
    for (const [dy, half] of rows) {
      ctx.fillStyle = dy <= 1 ? HARBOUR_PAINT.giltLit : HARBOUR_PAINT.gilt
      ctx.fillRect(-half, dy, half * 2 + 1, 1)
    }
    ctx.fillStyle = HARBOUR_PAINT.giltShade
    ctx.fillRect(-1, 6, 3, 2)
    ctx.fillStyle = HARBOUR_TERRAIN.girderDark
    ctx.fillRect(-1, 8, 3, 2)
    ctx.fillStyle = HARBOUR_PAINT.giltShade
    ctx.fillRect(-1, 8, 2, 1)
    ctx.restore()
    if (lit < 0 || age >= SIGNAL_BELL_F || still) return
    ctx.strokeStyle = HARBOUR_PAINT.giltLit
    ctx.lineWidth = 2
    for (const lead of [0, 10]) {
      const at = age - lead
      if (at < 0) continue
      ctx.globalAlpha = Math.max(0, 0.85 * (1 - at / SIGNAL_BELL_F))
      ctx.beginPath()
      ctx.arc(x, top + 14, 6 + (at / SIGNAL_BELL_F) * 16, 0, Math.PI * 2)
      ctx.stroke()
    }
    ctx.globalAlpha = 1
  }

  /** The arrow beside a signal's lamp: a plain solid shape, dark with a pale core, or lit. */
  private drawSignalArrow(ctx: CanvasRenderingContext2D, cx: number, cy: number, dir: 1 | -1, lit: boolean): void {
    const arrow = (grow: number, colour: string): void => {
      ctx.fillStyle = colour
      ctx.beginPath()
      for (const [x, y] of [[-grow, -3 - grow], [11, -3 - grow], [11, -9 - grow], [22 + grow * 1.5, 0], [11, 9 + grow], [11, 3 + grow], [-grow, 3 + grow]]) {
        ctx.lineTo(cx + dir * (SIGNAL_RAY_R + 4 + x), cy + y)
      }
      ctx.closePath()
      ctx.fill()
    }
    arrow(2, HARBOUR_TERRAIN.girderDark)
    arrow(0, lit ? SIGNAL_GO : HARBOUR_PAINT.canvas)
  }

  /** The low water over the sand and the low dock, in front of whoever wades in it: he stands in it, not on it. */
  private drawLowWater(ctx: CanvasRenderingContext2D, viewW: number, camX: number, kit: HarbourKit, frames: number): void {
    for (const s of kit.shallows ?? []) this.drawWaterStrip(ctx, s, viewW, camX, frames)
    for (const s of kit.lowDock ?? []) this.drawWaterStrip(ctx, s, viewW, camX, frames)
  }

  /** One strip of low water, its lit edge and its foam crests running in. */
  private drawWaterStrip(ctx: CanvasRenderingContext2D, s: { readonly fromCol: number; readonly toCol: number; readonly row: number }, viewW: number, camX: number, frames: number): void {
    const left = Math.max(s.fromCol * TILE, Math.floor(camX))
    const right = Math.min((s.toCol + 1) * TILE, Math.ceil(camX + viewW))
    if (right <= left) return
    const top = s.row * TILE - LOW_WATER_PX
    ctx.globalAlpha = 0.55
    ctx.fillStyle = HARBOUR_PAINT.water
    ctx.fillRect(left, top + 1, right - left, LOW_WATER_PX + 1)
    ctx.globalAlpha = 0.9
    ctx.fillStyle = HARBOUR_PAINT.waterLit
    ctx.fillRect(left, top, right - left, 1)
    // Little crests that run in over the sand.
    ctx.fillStyle = HARBOUR_PAINT.foam
    const first = Math.floor((left - frames / 3) / 38) - 1
    for (let i = first; i * 38 + frames / 3 < right; i++) {
      const x = Math.round(i * 38 + frames / 3)
      const from = Math.max(left, x)
      const to = Math.min(right, x + 13 + (Math.abs(i * 7) % 9))
      if (to > from) ctx.fillRect(from, top - (i % 2 === 0 ? 0 : 1), to - from, 1)
    }
    ctx.globalAlpha = 1
  }

  /**
   * The curtain of spray under a lifted container: water pours off its underside down to the dock, foams
   * where it lands, and splashes round Pip when he glides through it. Art only: the sim never reads it.
   */
  private drawSpray(ctx: CanvasRenderingContext2D, viewW: number, camX: number, kit: HarbourKit, state: WorldState): void {
    if (kit.sprays === undefined || state.cargo === undefined) return
    const still = state.juice.reducedMotion
    const frames = still ? 0 : state.frames
    const alpha = state.cargoAlpha ?? state.alpha
    const P = HARBOUR_PAINT
    for (const spray of kit.sprays) {
      const c = state.cargo[spray.cargo]
      if (c === undefined || c.spec.look === 'ship') continue
      const x0 = Math.round(c.prevX + (c.x - c.prevX) * alpha)
      const x1 = x0 + c.w
      if (x1 < camX - 8 || x0 > camX + viewW + 8) continue
      const bottom = Math.round(c.prevY + (c.y - c.prevY) * alpha) + c.h
      const floor = (c.spec.row + c.spec.rows) * TILE
      const fall = floor - bottom
      if (fall <= 0) continue
      // The sheet of falling water, so the gap reads as one curtain and not as separate drops.
      ctx.globalAlpha = 0.3
      ctx.fillStyle = P.water
      ctx.fillRect(x0, bottom, c.w, fall)
      ctx.globalAlpha = 0.7
      for (let x = x0; x < x1; x++) {
        const speed = 2 + (((x % 3) + 3) % 3)
        const len = 10 + Math.floor(hash(x, 7) * 14)
        const gap = 5 + Math.floor(hash(x, 11) * 8)
        const span = len + gap
        const phase = Math.floor(hash(x, 3) * span)
        const offset = (((phase + frames * speed) % span) + span) % span
        ctx.fillStyle = x % 3 === 0 ? P.waterLit : x % 3 === 1 ? P.foam : P.waterPale
        for (let y = bottom + offset; y < floor; y += span) {
          ctx.fillRect(x, Math.round(y), 1, Math.min(len, Math.round(floor - y)))
        }
      }
      // The lip the water spills over, and the foam where it lands on the dock.
      ctx.globalAlpha = 1
      ctx.fillStyle = P.foam
      ctx.fillRect(x0, bottom, c.w, 2)
      ctx.fillStyle = P.waterLit
      ctx.fillRect(x0, bottom + 2, c.w, 1)
      ctx.fillStyle = P.foam
      ctx.fillRect(x0 - 3, floor - 2, c.w + 6, 2)
      ctx.fillStyle = P.waterLit
      ctx.fillRect(x0 - 1, floor - 4, c.w + 2, 1)
      for (let x = x0 - 4; x < x1 + 4; x++) {
        const crest = Math.floor(hash(x, 23) * 9)
        if ((x + frames) % crest === 0) {
          ctx.fillStyle = P.foam
          ctx.fillRect(x, floor - 4, 2, 1)
        }
      }
      // The splash round Pip as he passes through it.
      const p = state.player
      if (p.x + PLAYER_W > x0 && p.x < x1 && p.y + p.h > bottom && p.y < floor) {
        const cx = Math.round(p.x + PLAYER_W / 2)
        const cy = Math.round(p.y + p.h / 2)
        ctx.fillStyle = P.foam
        for (let i = 0; i < 10; i++) {
          const a = i * 0.63 + frames * 0.09
          const r = 7 + ((frames * 2 + i * 5) % 13)
          ctx.fillRect(cx + Math.round(Math.cos(a) * r), cy + Math.round(Math.sin(a) * r * 0.8) - 4, 2, 2)
        }
        ctx.fillStyle = P.waterLit
        for (let i = 0; i < 6; i++) {
          const a = i * 1.05 - frames * 0.12
          const r = 5 + ((frames * 3 + i * 7) % 11)
          ctx.fillRect(cx + Math.round(Math.cos(a) * r), cy + Math.round(Math.sin(a) * r * 0.7), 1, 2)
        }
      }
      ctx.globalAlpha = 1
    }
  }

  /** The airship's sails, behind the level: the nets hang in front of them. Each fills at its own time. */
  private drawSails(ctx: CanvasRenderingContext2D, viewW: number, camX: number, camY: number, kit: HarbourKit, frames: number): void {
    if (kit.sails === undefined) return
    this.sails ??= kit.sails.map((sail) => {
      const steps = Array.from({ length: SAIL_FRAMES }, (_, i) => sailGrid(sail, i))
      const baked = steps.map(({ grid }) =>
        artCanvas(grid.w, grid.h, (sctx) => {
          this.putGrid(sctx, grid, harbourColours(this.palette))
        }),
      )
      return { frames: baked, x: steps[0].x, y: steps[0].y }
    })
    for (const [i, sail] of this.sails.entries()) {
      const img = sail.frames[(Math.floor(frames / SAIL_PACE_F) + i * 5) % SAIL_FRAMES]
      if (sail.x + img.width < camX || sail.x > camX + viewW || sail.y + img.height < camY || sail.y > camY + VIEW_H) continue
      ctx.drawImage(img, sail.x, sail.y)
    }
  }

  /**
   * A gull going into the sea: a crown of water thrown up where it went in, drops falling back, and rings that
   * run out over the surface. The rings lie flat, so the place reads as water and not as a wall.
   */
  private drawPlunge(ctx: CanvasRenderingContext2D, state: WorldState): void {
    const plunge = state.gullPlunge
    if (plunge === undefined) return
    const age = state.frames - plunge.frame
    if (age < 0 || age >= PLUNGE_F) return
    const P = HARBOUR_PAINT
    const x = Math.round(plunge.x)
    const y = Math.round(plunge.y)
    const still = state.juice.reducedMotion
    ctx.lineWidth = 2
    for (const lead of still ? [0] : [0, 10, 20]) {
      const at = still ? PLUNGE_F / 3 : age - lead
      if (at < 0) continue
      const reach = 8 + (at / PLUNGE_F) * 30
      ctx.globalAlpha = Math.max(0, 0.95 * (1 - (still ? age : at) / PLUNGE_F))
      ctx.strokeStyle = lead === 10 ? P.waterLit : P.foam
      ctx.beginPath()
      ctx.ellipse(x, y + 2, reach, reach * 0.24, 0, 0, Math.PI * 2)
      ctx.stroke()
    }
    if (!still) {
      // The crown: tongues of water that thin out and curl away from the middle, up fast and down slowly.
      const rise = age < 7 ? age / 7 : Math.max(0, 1 - (age - 7) / 20)
      ctx.globalAlpha = 0.95
      for (const [dx, tall, w] of PLUNGE_TONGUES) {
        const h = Math.round(tall * rise)
        for (let k = 0; k < h; k++) {
          const up = k / tall
          const half = Math.max(0.5, (w / 2) * (1 - (k / h) ** 1.6))
          const at = x + dx * (0.45 + 1.1 * up * up)
          ctx.fillStyle = P.waterLit
          ctx.fillRect(Math.round(at - half) - 1, y - k, Math.round(half * 2) + 2, 1)
          ctx.fillStyle = P.foam
          ctx.fillRect(Math.round(at - half), y - k, Math.max(1, Math.round(half * 2)), 1)
        }
      }
      ctx.fillStyle = P.foam
      if (rise > 0) ctx.fillRect(x - 13, y - 1, 26, 3)
      // Drops thrown out of it, each on its own arc.
      for (let i = 0; i < 14; i++) {
        const vx = (hash(i, 61) - 0.5) * 2.6
        const vy = -1.9 - hash(i, 67) * 1.6
        const dy = vy * age + 0.075 * age * age
        if (dy > 0) continue
        const size = i % 3 === 0 ? 3 : 2
        ctx.fillStyle = i % 4 === 1 ? P.waterLit : P.foam
        ctx.fillRect(Math.round(x + vx * age), Math.round(y + dy), size, size)
      }
    }
    ctx.globalAlpha = 1
  }

  /** Move the kit's machinery to this frame: the gates' leaves, and the wheel, which a held gate speeds up. */
  private stepMachinery(state: WorldState): readonly GateView[] {
    const passed = Math.min(Math.max(state.frames - this.machineFrame, 0), 8)
    this.machineFrame = state.frames
    const doors = state.switches.doors
    if (!state.juice.reducedMotion) this.wheelTurn += passed * (doors.some((d) => d.open) ? 0.42 : 0.12)
    let views = this.gates.get(doors)
    if (views === undefined) {
      views = sluiceGates(doors).map((box) => {
        const col = Math.floor(box.x / TILE)
        const row = Math.floor(box.y / TILE)
        const tall = !isSolid(tileAt(state.map, col, row - 2))
        // Where the wall hangs down over a gate's top (1-4's shutter), the leaf fills the doorway that is left.
        let lid = 0
        while (lid < box.h - TILE && isSolid(tileAt(state.map, col, row + lid / TILE))) lid += TILE
        const gate = lid === 0 ? box : { ...box, y: box.y + lid, h: box.h - lid }
        return { gate, tall, hangs: gate.h, fell: -GATE_DUST_F }
      })
      this.gates.set(doors, views)
    }
    const guide = this.kit?.name === 'windmill-meadows' ? this.kit.gateGuide : undefined
    for (const view of views) {
      const guided = guide !== undefined && view.gate.doors.some((d) => d.x === guide.door.col * TILE)
      const want = gateHangs(state, view.gate, view.tall ? 0 : GATE_TOE_PX)
      if (want === view.gate.h && view.hangs < want && view.hangs + passed * GATE_DOWN_PX >= want) view.fell = state.frames
      view.hangs = view.hangs < want ? Math.min(want, view.hangs + passed * GATE_DOWN_PX) : Math.max(want, view.hangs - passed * (guided ? GUIDED_GATE_UP_PX : GATE_UP_PX))
    }
    return views
  }

  /** The kit's water wheels: those out of doors behind the terrain, those indoors before their back wall. */
  private drawWheels(ctx: CanvasRenderingContext2D, kit: MeadowKit, state: WorldState, indoors: boolean): void {
    if (kit.wheels === undefined) return
    this.wheels ??= Array.from({ length: WHEEL_FRAMES }, (_, i) => paintWheel(WHEEL_SIZE, (x, y) => waterWheelInk(i, x, y)))
    for (const wheel of kit.wheels) {
      if ((wheel.indoors === true) !== indoors) continue
      ctx.save()
      if (indoors) this.clipToAir(ctx, state.map, wheel)
      this.drawWheel(ctx, wheel, this.wheels)
      ctx.restore()
    }
  }

  /** Keep a wheel out of the ground it stands in front of: only the open cells around it are painted. */
  private clipToAir(ctx: CanvasRenderingContext2D, map: TileMap, wheel: WaterWheel): void {
    const reach = Math.ceil(WHEEL_R / TILE) + 1
    ctx.beginPath()
    for (let row = Math.floor(wheel.row) - reach; row <= wheel.row + reach; row++) {
      for (let col = Math.floor(wheel.col) - reach; col <= wheel.col + reach; col++) {
        if (!isSolid(tileAt(map, col, row))) ctx.rect(col * TILE, row * TILE, TILE, TILE)
      }
    }
    ctx.clip()
  }

  private drawWheel(ctx: CanvasRenderingContext2D, wheel: WaterWheel, frames: readonly HTMLCanvasElement[]): void {
    const step = Math.floor(this.wheelTurn)
    const hx = Math.round(wheel.col * TILE)
    const hy = Math.round(wheel.row * TILE)
    ctx.drawImage(frames[step % WHEEL_FRAMES], hx - WHEEL_R, hy - WHEEL_R)
    // The water: off the flume's lip, down the wheel's far side in the buckets, and off as spray.
    for (let i = 0; i < 64; i++) {
      const a = -Math.PI / 2 - (i / 64) * Math.PI * 0.86
      const r = WHEEL_R - 2 + ((i * 7) % 4)
      ctx.fillStyle = (i + step) % 5 < 2 ? MEADOW_PAINT.waterLit : MEADOW_PAINT.water
      ctx.fillRect(Math.round(hx + Math.cos(a) * r), Math.round(hy + Math.sin(a) * r), 2, 3)
    }
  }

  /** The kit's falls, scrolling down, and the glints that run along its flumes. */
  private drawWater(ctx: CanvasRenderingContext2D, kit: MeadowKit, frames: number): void {
    for (const d of kit.water ?? []) {
      const x = Math.round(d.col * TILE)
      const w = Math.round(d.tiles * TILE)
      if (d.kind === 'flume') {
        const y = Math.round(d.row * TILE)
        const run = d.runs === 'right' ? frames : -frames
        // The flow's own marks, in the shape World 4's streams use: one 5 × 2 wave-crest sprite per
        // mark, travelling with the current inside the water band below the trough's rim.
        const crest = this.frame('water-crest', 0, 1)
        for (let i = 0; i * 28 < w; i++) {
          const at = (((i * 28 + run) % w) + w) % w
          ctx.drawImage(crest, 0, 0, Math.min(crest.width, w - at), crest.height, x + at, y + 3, Math.min(crest.width, w - at), crest.height)
        }
        continue
      }
      let art = this.falls.get(w)
      if (art === undefined) {
        const grid = waterfallGrid(w)
        art = artCanvas(grid.w, grid.h, (actx) => {
          this.putGrid(actx, grid, meadowColours(this.palette))
        })
        this.falls.set(w, art)
      }
      const bottom = Math.round(d.toRow * TILE)
      // The strip slides down through the fall's own height: its first slice is the period's tail.
      let from = (FALL_PERIOD - ((frames * 2) % FALL_PERIOD)) % FALL_PERIOD
      for (let y = Math.round(d.fromRow * TILE); y < bottom; from = 0) {
        const h = Math.min(FALL_PERIOD - from, bottom - y)
        ctx.drawImage(art, 0, from, w, h, x, y, w, h)
        y += h
      }
      // Spray where it lands.
      ctx.fillStyle = MEADOW_PAINT.waterLit
      for (let i = 0; i < 7; i++) ctx.fillRect(x - 3 + ((i * 11 + Math.floor(frames / 5) * 5) % (w + 6)), bottom - 2 - ((i * 5 + Math.floor(frames / 4)) % 5), 2, 2)
    }
  }

  /** The mill's cogs, turning with its wheel. Drawn over the houses' back walls, so they stand in open air. */
  private drawCogs(ctx: CanvasRenderingContext2D, kit: MeadowKit): void {
    if (kit.cogs === undefined) return
    for (const cog of kit.cogs) {
      let frames = this.cogs.get(cog.reach)
      if (frames === undefined) {
        frames = Array.from({ length: COG_FRAMES }, (_, i) => paintWheel(cog.reach * 2 + 1, (x, y) => cogInk(cog.reach, i, x, y)))
        this.cogs.set(cog.reach, frames)
      }
      const step = Math.floor(this.wheelTurn) % COG_FRAMES
      const img = frames[cog.turns === 'left' ? step : (COG_FRAMES - step) % COG_FRAMES]
      ctx.drawImage(img, Math.round(cog.col * TILE) - cog.reach, Math.round(cog.row * TILE) - cog.reach)
    }
  }

  /** The hands of the kit's indoor clocks: the long one steps once a second, or stands with reduced motion. */
  private drawDialHands(ctx: CanvasRenderingContext2D, kit: MeadowKit, frames: number): void {
    if (kit.dials === undefined) return
    const step = Math.floor(frames / DIAL_STEP_F) % (DIAL_STEPS * 12)
    for (const { col, row, reach } of kit.dials) {
      let hands = this.hands.get(reach)
      if (hands?.step !== step) {
        hands = { step, img: paintWheel(reach * 2 + 1, (x, y) => dialHandInk(reach, step, x, y)) }
        this.hands.set(reach, hands)
      }
      ctx.drawImage(hands.img, Math.round(col * TILE) - reach, Math.round(row * TILE) - reach)
    }
  }

  /** A tall gate's leaf over its lintel, standing in its frame: from anywhere in view, the way is open. */
  private drawRaisedLeaf(ctx: CanvasRenderingContext2D, view: GateView): void {
    const { gate, hangs } = view
    if (hangs >= gate.h) return
    ctx.save()
    ctx.beginPath()
    ctx.rect(gate.x, gate.y - gate.h - TILE, gate.w, gate.h + TILE)
    ctx.clip()
    this.drawLeaf(ctx, gate, gate.h - hangs + Math.min(TILE, gate.h - hangs))
    ctx.restore()
  }

  /**
   * A kit level's Echo doors: sluice gates of dark-edged oak, on exactly the boxes the collision has.
   * Shut, the leaf fills its opening and lands in a roll of dust. Held, it runs up, and a big gate's way
   * through lights up: lamps at its posts and morning on its floor, out towards whoever is coming.
   */
  private drawGates(ctx: CanvasRenderingContext2D, kit: MeadowKit, state: WorldState, views: readonly GateView[]): void {
    for (const view of views) {
      const { gate, hangs } = view
      const open = gate.doors.some((d) => d.open)
      if (view.tall) this.drawWayThrough(ctx, gate, open, state)
      if (hangs > 0) {
        ctx.save()
        ctx.beginPath()
        ctx.rect(gate.x, gate.y, gate.w, gate.h)
        ctx.clip()
        this.drawLeaf(ctx, gate, gate.h - hangs)
        ctx.restore()
      }
      const age = state.frames - view.fell
      if (age < 0 || age >= GATE_DUST_F || state.juice.reducedMotion) continue
      ctx.fillStyle = MEADOW_PAINT.chalk
      for (const side of [-1, 1]) {
        for (let i = 0; i < 5; i++) {
          const size = 4 - Math.floor(age / 5)
          const out = age * (0.5 + i * 0.22)
          const x = side < 0 ? gate.x - out - size : gate.x + gate.w + out
          ctx.fillRect(Math.round(x), Math.round(gate.y + gate.h - size - i * age * 0.14), size, size)
        }
      }
    }
    if (kit.gateGuide !== undefined) this.drawGateGuide(ctx, kit.gateGuide, state, views)
    kit.chains?.forEach((chain, c) => this.drawChain(ctx, chain, this.chains[c], state))
  }

  /**
   * A high gate while it is held: its leaf stands over the lintel, the morning falls through onto the
   * planks of the lift, and chevrons ride up on the lift's head. Never over a lift that is down or sinking.
   */
  private drawGateGuide(ctx: CanvasRenderingContext2D, guide: GateGuide, state: WorldState, views: readonly GateView[]): void {
    const doorX = guide.door.col * TILE
    const view = views.find((v) => v.gate.doors.some((d) => d.x === doorX && d.y + d.h === (guide.door.row + 1) * TILE))
    if (view === undefined) return
    const { gate, hangs } = view
    if (hangs < gate.h) {
      // In front of the wall it runs up on, with a rail either side.
      const up = gate.h - hangs
      ctx.fillStyle = this.palette.outline
      for (const x of [gate.x - 2, gate.x + gate.w]) ctx.fillRect(x, gate.y - gate.h, 2, gate.h)
      ctx.save()
      ctx.beginPath()
      ctx.rect(gate.x, gate.y - gate.h - 2, gate.w, gate.h + 2)
      ctx.clip()
      this.drawLeaf(ctx, gate, up)
      ctx.restore()
    }
    if (!gate.doors.some((d) => d.open)) return
    const shine = 1 - hangs / gate.h
    const floor = guide.lift.row * TILE
    const left = guide.lightFromCol * TILE
    const light = ctx.createLinearGradient(gate.x + gate.w, gate.y, left, floor)
    light.addColorStop(0, `rgba(255,250,214,${0.95 * shine})`)
    light.addColorStop(0.55, `rgba(255,244,184,${0.75 * shine})`)
    light.addColorStop(1, `rgba(255,236,150,${0.45 * shine})`)
    ctx.fillStyle = light
    ctx.beginPath()
    ctx.moveTo(gate.x + gate.w, gate.y)
    ctx.lineTo(gate.x, gate.y)
    ctx.lineTo(left, floor)
    ctx.lineTo(gate.x, floor)
    ctx.lineTo(gate.x, gate.y + gate.h)
    ctx.lineTo(gate.x + gate.w, gate.y + gate.h)
    ctx.fill()
    // Where it lands: a bright patch on the floor he boards from.
    ctx.fillStyle = `rgba(255,246,190,${0.9 * shine})`
    ctx.fillRect(left, floor - 2, gate.x - left, 4)
    for (const prop of state.props.props) {
      if (prop.kind !== 'piston' || prop.x !== guide.lift.col * TILE) continue
      const t = pistonCycleT(prop, state.frames)
      const head = prop.y - pistonExtension(prop, state.frames)
      if (t >= PISTON_HALF_F || head > floor) continue
      ctx.fillStyle = MEADOW_PAINT.poppy
      // Either side of whoever stands on it.
      for (const x of [prop.x + 4, prop.x + prop.w - 5]) {
        for (let n = 0; n < 2; n++) for (let i = -4; i <= 4; i++) ctx.fillRect(x + i, head - 12 - n * 8 + Math.abs(i), 1, 4)
      }
    }
  }

  /**
   * A press's stamp: red iron with teeth, on a ram out of the frame above, over a striped plate on the
   * floor. It shakes and its lamps blink before it comes down, and the plate glows red while it does. All
   * of it is read from the piston's own cycle; the box is the sim's.
   */
  private drawStamp(ctx: CanvasRenderingContext2D, stamp: Stamp, state: WorldState): void {
    const x = stamp.col * TILE
    const floor = (stamp.row + 1) * TILE
    const prop = propAt(state, { x, floor, wave: 0 })
    if (prop === undefined) return
    const { falling, lit, shake } = stampLook(pistonCycleT(prop, state.frames), state.juice.reducedMotion)
    const y = prop.y - pistonExtension(prop, state.frames)
    const w = prop.w
    const top = stamp.frameRow * TILE
    const ink = this.palette
    const rect = (colour: string, rx: number, ry: number, rw: number, rh: number): void => {
      ctx.fillStyle = colour
      ctx.fillRect(rx, ry, rw, rh)
    }
    // Where it lands: a plate in the floor, in warning stripes.
    if (lit) {
      ctx.globalAlpha = falling ? 0.3 : 0.18
      rect(BOT_ANGER, x, y + prop.h, w, floor - y - prop.h)
      ctx.globalAlpha = 1
    }
    rect(ink.outline, x - 2, floor - 1, w + 4, 8)
    for (let i = 0; i < w + 2; i++) {
      for (let j = 0; j < 6; j++) rect(((i + j) >> 2) % 2 === 0 ? (lit ? BOT_ANGER : ink.brass) : ink.steelDeep, x - 1 + i, floor + j, 1, 1)
    }
    // The ram, and the collar it comes out of.
    rect(ink.outline, x + 9, top, 14, Math.max(0, y - top) + 2)
    rect(ink.steelMid, x + 10, top, 12, Math.max(0, y - top))
    rect(ink.steelPale, x + 11, top, 3, Math.max(0, y - top))
    rect(ink.outline, x + 3, top, 26, 5)
    rect(ink.steelLight, x + 4, top, 24, 3)
    // The stamp: a dark cap, a red body, a row of teeth to the edge of its box.
    const sx = x + shake
    rect(ink.outline, sx, y, w, prop.h - 8)
    rect(ink.steelDeep, sx + 1, y + 1, w - 2, 4)
    rect(ink.steelLight, sx + 1, y + 1, w - 2, 1)
    rect(STAMP_RED, sx + 1, y + 6, w - 2, prop.h - 16)
    rect(STAMP_LIT, sx + 1, y + 6, w - 2, 2)
    rect(STAMP_DARK, sx + 1, y + prop.h - 12, w - 2, 2)
    for (const bx of [3, w - 5]) rect(ink.steelPale, sx + bx, y + 10, 2, 2)
    // Its lamp.
    rect(ink.outline, sx + w / 2 - 5, y + 9, 10, 8)
    rect(lit ? '#FFF0A0' : STAMP_DARK, sx + w / 2 - 4, y + 10, 8, 6)
    if (lit) rect('#FFFFFF', sx + w / 2 - 2, y + 11, 4, 3)
    for (let n = 0; n < 4; n++) {
      for (let j = 0; j < 8; j++) {
        const half = 4 - Math.floor(j / 2)
        rect(ink.outline, sx + n * 8 + 4 - half, y + prop.h - 8 + j, half * 2, 1)
        if (half > 1) rect(j < 2 ? ink.steelMid : ink.steelPale, sx + n * 8 + 5 - half, y + prop.h - 8 + j, half * 2 - 2, 1)
      }
    }
  }

  /** The Echo's picture where one belongs, framed like 1-1's board: the double on its platform, and the key. */
  private drawEchoSpot(
    ctx: CanvasRenderingContext2D,
    spot: EchoSpot,
    state: WorldState,
    camX: number,
    camY: number,
    viewW: number,
    P: { readonly timber: string; readonly timberLit: string; readonly pane: string } = MEADOW_PAINT,
  ): void {
    const cx = Math.round(spot.col * TILE)
    const line = Math.round(spot.row * TILE)
    // A two-Echo picture stacks a second ghost platform 40 px over the first: its frame is 88 px tall
    // and hangs from 61 px above the lower platform's line, so both ghosts, both platforms and both C
    // keys stay whole inside the pane.
    const two = spot.twoEchoes === true
    const w = 44
    const h = two ? 88 : 50
    const x = cx - w / 2
    const y = two ? line - 61 : line - 26
    // Off the view nothing of the sign is seen: draw nothing, so no frame and no key label is spent on it.
    if (x + w < camX || x > camX + viewW || y + h < camY || y > camY + VIEW_H) return
    ctx.fillStyle = P.timber
    ctx.fillRect(x, y, w, h)
    ctx.fillStyle = P.timberLit
    ctx.fillRect(x, y, w, 1)
    ctx.fillStyle = P.pane
    ctx.fillRect(x + 3, y + 3, w - 6, h - 6)
    const key = state.echoKey ?? DEFAULT_ECHO_KEY
    const keyW = Math.max(15, textWidth(key) + 8)
    const kx = cx - Math.floor(keyW / 2)
    const bob = !state.juice.reducedMotion && state.frames % 60 >= 44 ? 1 : 0
    const rows = two ? 2 : 1
    for (let i = 0; i < rows; i++) {
      const at = two && i === 0 ? line - 40 : line
      this.drawEchoPlatform(ctx, cx, at, key, keyW, kx, bob, spot.gear === true && at === line, spot.rolls === 'right' && !two)
    }
  }

  /** One ghost platform of an Echo sign with its own keycap under it: the ghost stands on the platform, the key bobs below. */
  private drawEchoPlatform(
    ctx: CanvasRenderingContext2D,
    cx: number,
    at: number,
    key: string,
    keyW: number,
    kx: number,
    bob: number,
    gear: boolean,
    rolls: boolean,
  ): void {
    const platform = this.frame('echo-platform', 0, 1)
    const ghost = this.ghost('idle', 0, 1, false, false)
    ctx.drawImage(platform, cx - platform.width / 2, at)
    ctx.drawImage(ghost, cx - Math.round(ghost.width / 2), at + 1 - ghost.height)
    if (rolls) {
      ctx.fillStyle = '#4A5878'
      ctx.fillRect(cx + 9, at - 9, 6, 2)
      for (let n = 0; n < 4; n++) ctx.fillRect(cx + 14 + n, at - 11 + n, 1, 6 - 2 * n)
    }
    if (gear) ctx.drawImage(gearsFor(this.palette)[0], cx + 8 - GEAR_R, at + 2 - GEAR_R)
    const ky = at + 7 + bob
    ctx.fillStyle = '#4A5878'
    ctx.fillRect(kx, ky, keyW, at + 21 - ky)
    ctx.fillStyle = '#FFFFFF'
    ctx.fillRect(kx + 1, ky + 1, keyW - 2, 11)
    let gx = kx + Math.floor((keyW - textWidth(key)) / 2)
    for (const ch of key) {
      ctx.drawImage(this.glyph(ch, 'outline'), gx, ky + 3)
      gx += GLYPH_W + GLYPH_GAP
    }
  }

  /** A big gate's opening: two lamps, dark while it is shut, and the light that falls through it when it is not. */
  private drawWayThrough(ctx: CanvasRenderingContext2D, gate: SluiceGate, open: boolean, state: WorldState): void {
    const floor = gate.y + gate.h
    if (open) {
      const reach = 5 * TILE
      const beyond = 2 * TILE
      const from = gate.x - beyond
      const light = ctx.createLinearGradient(from, 0, gate.x + gate.w + reach, 0)
      light.addColorStop(0, 'rgba(255,250,214,0)')
      light.addColorStop(beyond / (beyond + gate.w + reach), 'rgba(255,250,214,0.92)')
      light.addColorStop((beyond + gate.w) / (beyond + gate.w + reach), 'rgba(255,240,176,0.8)')
      light.addColorStop(1, 'rgba(255,240,176,0)')
      ctx.fillStyle = light
      ctx.fillRect(from, gate.y, beyond + gate.w, gate.h)
      ctx.beginPath()
      ctx.moveTo(gate.x + gate.w, gate.y)
      ctx.lineTo(gate.x + gate.w + reach, floor)
      ctx.lineTo(gate.x + gate.w, floor)
      ctx.fill()
      // It lies on the paving too, and ripples the way he should run.
      ctx.fillRect(from, floor + 1, beyond + gate.w + reach, 3)
      const run = state.juice.reducedMotion ? 0 : Math.floor(state.frames / 2)
      // The red of the finger post at the start: it means the same here.
      ctx.fillStyle = MEADOW_PAINT.poppy
      for (let i = 0; i < 4; i++) {
        const x = gate.x + gate.w + 48 - ((i * 24 + run) % 96)
        if (x < gate.x + 4) continue
        for (let k = 0; k < 8; k++) {
          ctx.fillRect(x + k, floor - 18 - k, 5, 1)
          ctx.fillRect(x + k, floor - 18 + k, 5, 1)
        }
      }
    }
    for (const x of [gate.x - 9, gate.x + gate.w + 3]) {
      ctx.fillStyle = MEADOW_PAINT.timber
      ctx.fillRect(x + 2, gate.y, 2, 5)
      ctx.fillRect(x, gate.y + 5, 6, 1)
      ctx.fillRect(x, gate.y + 14, 6, 1)
      ctx.fillStyle = open ? MEADOW_PAINT.butter : MEADOW_PAINT.chalkDeep
      ctx.fillRect(x, gate.y + 6, 6, 8)
      if (open) {
        ctx.fillStyle = MEADOW_PAINT.petalWhite
        ctx.fillRect(x + 1, gate.y + 7, 4, 5)
      }
    }
  }

  /**
   * The chain from a gear to its gate, over whatever wall it crosses: steel links with the Echo's blue
   * in them, and a brass pulley where it turns. While its gate is held, lit links run along it.
   */
  private drawChain(ctx: CanvasRenderingContext2D, chain: ChainRun, path: readonly (readonly [number, number])[], state: WorldState): void {
    const open = state.switches.doors.some((d) => d.open && d.x === chain.door.col * TILE && d.y + d.h === (chain.door.row + 1) * TILE)
    const run = state.juice.reducedMotion ? 0 : state.frames
    ctx.fillStyle = this.palette.steelDeep
    for (const [x, y] of path) ctx.fillRect(x - 2, y - 2, 4, 4)
    path.forEach(([x, y], i) => {
      const at = (((i - (open ? run : 0)) % 12) + 12) % 12
      if (at % 6 === 5) return
      ctx.fillStyle = open ? (at < 6 ? '#FFFFFF' : this.palette.echoRim) : MEADOW_PAINT.petalBlue
      ctx.fillRect(x - 1, y - 1, 2, 2)
    })
    for (const [c, r] of chain.points.slice(1, -1)) {
      const x = Math.round(c * TILE)
      const y = Math.round(r * TILE)
      ctx.fillStyle = this.palette.outline
      ctx.fillRect(x - 5, y - 3, 10, 6)
      ctx.fillRect(x - 3, y - 5, 6, 10)
      ctx.fillStyle = this.palette.brass
      ctx.fillRect(x - 4, y - 2, 8, 4)
      ctx.fillRect(x - 2, y - 4, 4, 8)
      ctx.fillStyle = this.palette.brassLight
      ctx.fillRect(x - 2, y - 3, 2, 2)
    }
  }

  private drawLeaf(ctx: CanvasRenderingContext2D, gate: SluiceGate, lift: number): void {
    const { x, w, h } = gate
    const P = MEADOW_TERRAIN
    const rect = (colour: string, rx: number, ry: number, rw: number, rh: number): void => {
      ctx.fillStyle = colour
      ctx.fillRect(rx, ry, rw, rh)
    }
    const y = gate.y - lift
    rect(this.palette.outline, x, y, w, h)
    // Upright boards.
    const boards = Math.max(2, Math.round(w / 8))
    const bw = (w - 2) / boards
    for (let b = 0; b < boards; b++) {
      const bx = Math.round(x + 1 + b * bw)
      rect(b % 2 ? P.stone : P.stoneLit, bx, y + 1, Math.round(bw) - 1, h - 2)
      rect(P.stoneShade, bx + Math.round(bw) - 2, y + 1, 1, h - 2)
    }
    // Iron straps, studded, and a heavy toe.
    const straps = Math.max(2, Math.round(h / 24))
    for (let s = 0; s < straps; s++) {
      const sy = Math.round(y + 5 + (s * (h - 18)) / (straps - 1))
      rect(this.palette.outline, x, sy, w, 6)
      rect(MEADOW_PAINT.slate, x + 1, sy + 1, w - 2, 3)
      rect(MEADOW_PAINT.petalBlue, x + 1, sy + 1, w - 2, 1)
      for (let b = 0; b < boards; b++) rect('#FFFFFF', Math.round(x + b * bw + bw / 2), sy + 2, 1, 1)
    }
    rect(this.palette.outline, x, y + h - 6, w, 6)
    rect(this.palette.brass, x + 1, y + h - 5, w - 2, 3)
    rect(this.palette.brassLight, x + 1, y + h - 5, w - 2, 1)
    // The switch's own gear on a wide leaf: the two belong together.
    if (w > TILE) ctx.drawImage(gearsFor(this.palette)[0], Math.round(x + w / 2 - GEAR_R), Math.round(y + h / 2 - GEAR_R))
  }

  /** The prism's glowcaps, crystals and lamps, each breathing slowly at its own pace. */
  private drawLights(
    ctx: CanvasRenderingContext2D,
    viewW: number,
    camX: number,
    kit: PrismKit,
    frames: number,
    alpha: number,
    blend: GlobalCompositeOperation = 'source-over',
  ): void {
    this.lights ??= prismLights(kit).map((light) => ({ light, glow: paintLight(light) }))
    ctx.globalCompositeOperation = blend
    for (const { light, glow } of this.lights) {
      if (light.x + light.r < camX || light.x - light.r > camX + viewW) continue
      ctx.globalAlpha = alpha * (0.88 + 0.12 * Math.sin(frames / 48 + light.x))
      ctx.drawImage(glow, light.x - light.r, light.y - light.r)
    }
    ctx.globalAlpha = 1
    ctx.globalCompositeOperation = 'source-over'
  }

  /**
   * The sign, the checkpoint, the goal, the Echo switch and its door: sprites standing on their cell.
   * `only` draws one kind of tile; a kit's windmills are drawn that way, ahead of the terrain.
   */
  private drawProps(
    ctx: CanvasRenderingContext2D,
    viewW: number,
    camX: number,
    state: WorldState,
    only?: string,
  ): void {
    const map = state.map
    // Six tiles of margin: a windmill is drawn from its hub cell and reaches five tiles either side.
    const first = Math.max(0, Math.floor(camX / TILE) - 6)
    const last = Math.min(map.cols - 1, Math.ceil((camX + viewW) / TILE) + 6)
    const wave = Math.floor(state.tick / 10)
    // Only the meadow paints its mills on the horizon; every other level keeps the clockwork wheel.
    const kit = this.kit?.name === 'windmill-meadows' ? this.kit : undefined
    const meadow = kit !== undefined
    const slabs = only === undefined && this.room?.drawWalls(ctx, state, state.juice.reducedMotion) === true
    for (let row = 0; row < map.rows; row++) {
      for (let col = first; col <= last; col++) {
        const ch = tileAt(map, col, row)
        if (only !== undefined ? ch !== only : meadow && ch === WINDMILL) continue
        if (this.kit !== undefined && ch === SIGN) {
          const dx = isCrown(this.kit) ? (this.kit.boardDx?.find((b) => b.col === col)?.dx ?? 0) : 0
          const dy = isCrown(this.kit) ? (this.kit.boardDy?.find((b) => b.col === col)?.dy ?? 0) : 0
          this.drawBoard(ctx, { x: col * TILE + dx, floor: (row + 1) * TILE - dy, wave, hung: dy !== 0 }, state, this.kit, this.viewTop)
          continue
        }
        if (ch === MOVING_WALL && slabs) continue
        if (this.room?.drawProp(ctx, ch, col * TILE, (row + 1) * TILE, state, state.juice.reducedMotion) === true) continue
        if (ch === GOAL && state.hideGoal === true) continue
        if (this.crown !== null && this.drawCrownProp(ctx, this.crown, ch, col * TILE, (row + 1) * TILE, state)) continue
        if (isTempest(this.kit) && MACHINE_TILES.has(ch)) continue
        if (this.tempest !== null && (ch === CHECKPOINT || ch === CHECKPOINT_AT_HEIGHT)) {
          const claimed = flagClaimed(state, col * TILE)
          const superFlag = isSuperFlag(state, col * TILE, row * TILE)
          const floor = (row + 1) * TILE
          // The flag that makes Pip big carries the Mushroom baked in place of the pole lamp; a
          // ceiling or a switchboard right over the pole top shortens the pole under it.
          const total = superFlag ? this.shortSuperFlagTotal(state, col * TILE, floor, TEMPEST_SUPER_H) : TEMPEST_FLAG_H
          this.tempest.flags.draw(ctx, col * TILE, floor, claimed, state.juice.reducedMotion ? 0 : state.frames, superFlag, total)
          continue
        }
        if (isTempest(this.kit) && drawTempestForce(ctx, ch, { x: col * TILE, floor: (row + 1) * TILE, wave }, state.frames, this.viewTop, state.fanClock ?? FAN_CLOCK, state.ox?.paint)) continue
        if (kit?.bell === true && ch === GOAL) {
          this.drawBell(ctx, col * TILE, (row + 1) * TILE, state)
          continue
        }
        if (meadow && (ch === DOOR || ch === LATCHED_DOOR)) continue
        const stamp = kit?.stamps?.find((s) => s.col === col && s.row === row)
        if (stamp !== undefined) {
          this.drawStamp(ctx, stamp, state)
          continue
        }
        const paint =
          meadow && ch === WINDMILL
            ? DRAW_KIT_WINDMILL
            : meadow && ch === ECHO_SWITCH
              ? DRAW_KIT_GEAR
              : isHarbour(this.kit) && ch === ECHO_SWITCH
                ? DRAW_HARBOUR_SWITCH
                : PROP_TILES.get(ch)
        if (paint === undefined) continue
        paint(ctx, { x: col * TILE, floor: (row + 1) * TILE, wave }, this.frameLookup, state, this.palette)
      }
    }
    if (only !== undefined) return
    // A switch placed by its cell (`SimRules.plates`) has no `s` tile for the loop above to find.
    if (this.crown !== null) {
      for (const sw of state.switches.switches) {
        if (sw.plate !== true) continue
        this.crown.machines.drawPlate(ctx, state.switches, sw, switchPressed(sw, pressBox(state.player), state.echoes, state.enemies, state.echoRooms !== undefined))
      }
    } else if (this.room?.drawPlates(ctx, state, state.juice.reducedMotion) !== true) {
      const cues = { gateCues: state.gateCues }
      drawPlates(
        ctx,
        state.switches,
        (sw) => switchPressed(sw, pressBox(state.player), state.echoes, state.enemies, state.echoRooms !== undefined),
        this.palette,
        (door) => WorldPainter.cableFlashF(door, state),
        (door) => gateCued(state.switches, door, cues),
        (door) => gateBent(state.switches, door, cues),
        state.cableEdge === true,
      )
    }
    if (slabs || state.walls === undefined) return
    // A wall travels further from its first cell than the margin above, so one whose cell is out of view is
    // still drawn.
    for (const wall of state.walls) {
      const col = wall.minX / TILE
      if (col >= first && col <= last) continue
      DRAW_MOVING_WALL(ctx, { x: wall.minX, floor: wall.y + wall.h, wave }, this.frameLookup, state, this.palette)
    }
  }

  /**
   * The height a super flag is drawn at: its full picture, or shorter when a solid ceiling or a
   * tempest switchboard overlaps the mushroom on its pole top — the top stops at the obstruction's
   * bottom, so the cloth moves down with it and the foot stays on the floor.
   */
  private shortSuperFlagTotal(state: WorldState, x: number, floor: number, full: number): number {
    let total = full
    const ceiling = flagCeilingBottom(state.map, x, floor - full)
    if (ceiling !== null) total = Math.min(total, floor - ceiling)
    const board = this.flagBoardBottom(x, floor - full)
    if (board !== null) total = Math.min(total, floor - board)
    return total
  }

  /** The bottom of a tempest switchboard overlapping the 16 px box at (x, top), or null. */
  private flagBoardBottom(x: number, top: number): number | null {
    if (this.kit === undefined || !isTempest(this.kit)) return null
    let bottom: number | null = null
    for (const d of this.kit.decor ?? []) {
      if (d.kind !== 'board') continue
      const bx = Math.round(d.col * TILE)
      const by = Math.round(d.row * TILE)
      const bw = Math.round(d.tiles * TILE)
      const bh = 2 * TILE
      if (bx < x + 16 && bx + bw > x && by < top + 16 && by + bh > top) bottom = Math.max(bottom ?? -Infinity, by + bh)
    }
    return bottom
  }

  /** A machine of the Crown of Hours in a cell; false for a tile it has no picture of its own for. */
  private drawCrownProp(ctx: CanvasRenderingContext2D, crown: CrownArt, ch: string, x: number, floor: number, state: WorldState): boolean {
    const clock = state.juice.reducedMotion ? 0 : state.frames
    if (ch === DOOR || ch === LATCHED_DOOR) {
      const door = doorAt(state, x, floor - DOOR_H)
      // A bumped switch rattles its gate in place: a hint whose gate it is, and no way through. A latching
      // door carries its hook on the wall above it, open and empty while shut, closed on the leaf while latched.
      const sw = door === undefined ? null : switchOf(state.switches, door)
      crown.machines.drawDoor(ctx, state.map, state.switches.doors, door ?? { x, y: floor - DOOR_H, open: false }, sw !== null && switchNudged(sw, state.enemies), door === undefined ? 0 : gateCreep(state, door), clock)
    } else if (ch === SWITCH_TIMED_DOOR) {
      const door = state.timedDoors?.find((d) => d.x === x && d.y === floor - DOOR_H)
      crown.machines.drawClockGate(ctx, x, floor - DOOR_H, door === undefined ? 0 : (door.openUntil - state.frames) / SWITCH_TIMED_DOOR_OPEN_F)
    } else if (ch === ECHO_SWITCH) {
      const sw = switchAt(state, x, floor - TILE)
      const pressed = sw !== undefined && switchPressed(sw, pressBox(state.player), state.echoes, state.enemies, state.echoRooms !== undefined)
      crown.machines.drawSwitch(ctx, x, floor - TILE, pressed, sw !== undefined && switchNudged(sw, state.enemies), sw !== undefined && clockGateSwitch(state, sw))
    } else if (ch === CHECKPOINT || ch === CHECKPOINT_AT_HEIGHT) {
      const dx = isCrown(this.kit) ? (this.kit.flagDx?.find((f) => f.col === Math.round(x / TILE))?.dx ?? 0) : 0
      const claimed = flagClaimed(state, x)
      // The flag that makes Pip big carries the Mushroom baked in place of the pole ball; a ceiling
      // right over the pole top shortens the pole under it.
      const superFlag = isSuperFlag(state, x, floor - TILE)
      const total = superFlag ? this.shortSuperFlagTotal(state, x + dx, floor, CROWN_SUPER_H) : CROWN_FLAG_H
      crown.machines.drawFlag(ctx, x + dx, floor, claimed, clock, superFlag, total)
    }
    else if (ch === GOAL) crown.machines.drawGoal(ctx, x, floor, clock)
    else return false
    return true
  }

  /**
   * The goal as a bell, on its rope from the beam over the goal's cell. It stirs a little in the wind, so
   * the eye finds it; rung, it swings out wide and sends rings into the air.
   */
  private drawBell(ctx: CanvasRenderingContext2D, x: number, floor: number, state: WorldState): void {
    if (!atGoal(state.player, x, floor)) this.rung = null
    else this.rung ??= state.tick
    const age = this.rung === null ? 0 : state.tick - this.rung
    const still = state.juice.reducedMotion
    const swing = this.rung === null ? 0.05 * Math.sin(state.frames / 40) : 0.6 * Math.cos(age / 9) * Math.exp(-age / 260)
    const cx = x + TILE / 2
    // Its lip hangs at the foot of the goal's own box.
    const hang = floor - BELL_H - 1
    ctx.save()
    ctx.translate(cx, hang)
    if (!still) ctx.rotate(swing)
    ctx.fillStyle = this.palette.outline
    ctx.fillRect(-2, BELL_H - 3, 5, 5)
    ctx.fillStyle = this.palette.brassLight
    ctx.fillRect(-1, BELL_H - 1, 3, 2)
    ctx.drawImage(bellFor(this.palette), -BELL_W / 2, 0)
    ctx.restore()
    if (this.rung === null || still) return
    ctx.lineWidth = 2
    for (let i = 0; i < 3; i++) {
      const at = (age + i * 24) % 72
      if (age < at) continue
      ctx.globalAlpha = Math.max(0, 0.8 - at / 80)
      ctx.strokeStyle = i % 2 ? MEADOW_PAINT.petalWhite : MEADOW_PAINT.butter
      ctx.beginPath()
      ctx.arc(cx, hang + 12, 18 + at * 0.9, 0, Math.PI * 2)
      ctx.stroke()
    }
    ctx.globalAlpha = 1
  }

  /** The sprites every small board is painted from. */
  private boardArt(): BoardArt {
    return {
      leap: this.frame('pip-small-jump', 0, 1),
      ride: this.frame('pip-small-idle', 0, 1),
      ghost: this.ghost('jump', 0, 1, false, false),
      platform: this.frame('echo-platform', 0, 1),
      glyph: (ch) => this.glyph(ch, 'outline'),
    }
  }

  /**
   * A kit level's sign is a painted board: the Echo lesson as a picture, with the key's own name. The
   * key goes down once a second, which is what says "press" without a word.
   */
  private drawBoard(ctx: CanvasRenderingContext2D, cell: PropCell, state: WorldState, kit: ArtKit, top: number): void {
    this.board ??= this.boardArt()
    if (kit.name === 'brasswater-harbour' && kit.board === 'ride') {
      const frame = state.juice.reducedMotion ? null : state.frames
      const lane = kit.rideMarks?.find((m) => m.col === Math.round(cell.x / TILE))?.lane
      drawRideBoard(ctx, cell, this.board, state.echoKey ?? DEFAULT_ECHO_KEY, state.runKey ?? DEFAULT_RUN_KEY, frame, BOARD_PAINTS[kit.name], lane)
      return
    }
    if (kit.name === 'prism-hollow' && kit.board === 'warp') {
      const pressed = !state.juice.reducedMotion && state.frames % 60 >= 44
      drawWarpBoard(ctx, cell, this.board, state.echoKey ?? DEFAULT_ECHO_KEY, pressed, BOARD_PAINTS[kit.name], this.palette)
      return
    }
    if (kit.name === 'prism-hollow' && kit.board === 'door' && this.room !== null) {
      const pressed = !state.juice.reducedMotion && state.frames % 60 >= 44
      this.room.drawBoard(ctx, cell.x, cell.floor, this.board, state.echoKey ?? DEFAULT_ECHO_KEY, pressed, BOARD_PAINTS[kit.name])
      return
    }
    if (isTempest(kit) && kit.board === 'stream') {
      const walk = [0, 1].map((i) => this.frame('pip-small-run', i, 1))
      drawStreamBoard(ctx, cell, this.board, walk, state.echoKey ?? DEFAULT_ECHO_KEY, state.juice.reducedMotion ? null : state.frames, BOARD_PAINTS[kit.name])
      return
    }
    if (isTempest(kit) && kit.board === 'belt') {
      drawBeltBoard(ctx, cell, this.board, state.echoKey ?? DEFAULT_ECHO_KEY, state.juice.reducedMotion ? null : state.frames, BOARD_PAINTS[kit.name])
      return
    }
    if (isTempest(kit)) {
      drawRiseBoard(ctx, cell, this.board, state.echoKey ?? DEFAULT_ECHO_KEY, state.juice.reducedMotion ? null : state.frames, BOARD_PAINTS[kit.name])
      return
    }
    const pressed = !state.juice.reducedMotion && state.frames % 60 >= 44
    drawEchoBoard(ctx, cell, this.board, state.echoKey ?? DEFAULT_ECHO_KEY, pressed, BOARD_PAINTS[kit.name], top)
  }

  /** The leap boards, painted from the sprites of the room itself. */
  private drawLeapBoards(ctx: CanvasRenderingContext2D, viewW: number, camX: number, boards: readonly LeapBoardSpec[] | undefined, state: WorldState): void {
    if (boards === undefined) return
    const art = this.slimeBoardArt()
    const frame = state.juice.reducedMotion ? null : state.frames
    for (const spec of boards) {
      const x = spec.col * TILE
      if (x < camX + viewW && x + LEAP_BOARD_W > camX) drawLeapBoard(ctx, spec, art, state.echoKey ?? DEFAULT_ECHO_KEY, frame)
    }
  }

  /** The pass boards, from the same sprites. */
  private drawPassBoards(ctx: CanvasRenderingContext2D, viewW: number, camX: number, boards: readonly PassBoardSpec[] | undefined, state: WorldState): void {
    if (boards === undefined) return
    const frame = state.juice.reducedMotion ? null : state.frames
    for (const spec of boards) {
      const x = spec.col * TILE
      if (x < camX + viewW && x + PASS_BOARD_W > camX) drawPassBoard(ctx, spec, this.slimeBoardArt(), state.echoKey ?? DEFAULT_ECHO_KEY, frame)
    }
  }

  private slimeBoardArt(): LeapBoardArt {
    const live = isPrism(this.kit) && this.kit.liveSlimes === true
    return (this.leapBoard ??= {
      walk: this.frame('pip-small-run', 0, -1),
      stand: this.frame('pip-small-idle', 0, 1),
      ghost: this.ghost('jump', 0, 1, false, false),
      platform: this.frame('echo-platform', 0, 1),
      slime: this.frame(live ? 'live-slime-board' : 'mirror-slime-rest', 0, 1),
      leap: this.frame(live ? 'live-slime-board-leap' : 'mirror-slime-leap', 0, 1),
      glyph: (ch) => this.glyph(ch, 'outline'),
    })
  }

  /** The kit's boards about luring a gull, painted from the very sprites they are about. */
  private drawLureBoards(ctx: CanvasRenderingContext2D, viewW: number, camX: number, kit: HarbourKit, frame: number | null): void {
    for (const b of kit.lureBoards ?? []) {
      const x = Math.round(b.col * TILE)
      if (x > camX + viewW || x + LURE_W < camX) continue
      this.lureArt ??= {
        still: this.ghost('idle', 0, 1, false, false),
        platform: this.frame('echo-platform', 0, 1),
        hover: this.frame('hook-gull-fly', 0, 1),
        dive: this.frame('hook-gull-dive', 0, 1),
        climb: this.frame('pip-small-climb', 0, 1),
      }
      drawLureBoard(ctx, x, b.floorRow * TILE, this.lureArt, frame, BOARD_PAINTS[kit.name])
    }
  }

  /** The kit's boards about the ship that leaves, painted from Pip's and the Echo's own sprites. */
  private drawDepartureBoards(ctx: CanvasRenderingContext2D, viewW: number, camX: number, camY: number, kit: HarbourKit, frame: number | null, echoKey: string, runKey: string): void {
    if (kit.departureBoards === undefined) return
    for (const b of kit.departureBoards) {
      const x = Math.round(b.col * TILE)
      const post = b.post ?? BOARD_POST
      // Cull by the board's own painted box (its wrapped key band and its posts' tips and feet included).
      const box = departureBoardBox(b.col, b.floorRow, post, echoKey, runKey)
      if (box.x > camX + viewW || box.x + box.w < camX || box.y > camY + VIEW_H || box.y + box.h < camY) continue
      this.puffs ??= Array.from({ length: PUFF_STEPS }, (_, k) => paintKitMask(puffMask(k), puffColour))
      this.departArt ??= {
        idle: this.frame('pip-small-idle', 0, 1),
        leap: this.frame('pip-small-jump', 0, 1),
        still: this.ghost('idle', 0, 1, false, false),
        platform: this.frame('echo-platform', 0, 1),
        puffs: this.puffs,
        glyph: (ch) => this.glyph(ch, 'outline'),
      }
      drawDepartureBoard(ctx, x, b.floorRow * TILE, post, this.departArt, frame, BOARD_PAINTS[kit.name], echoKey, runKey)
    }
  }

  /** The kit's ruse boards, painted from the very sprites they are about. */
  private drawRuseBoards(ctx: CanvasRenderingContext2D, kit: MeadowKit): void {
    if (kit.ruseBoards === undefined) return
    const art = { bot: this.frame('chaser-bot-walk', 0, 1), ghost: this.ghost('idle', 0, 1, false, false), pip: this.frame('pip-small-jump', 0, 1) }
    for (const b of kit.ruseBoards) drawRuseBoard(ctx, Math.round(b.col * TILE), b.floorRow * TILE, art)
  }

  /** The guarded way: its hatch, its picture, and the marks that turn red and run while the guard is away. */
  private drawGuardedWay(ctx: CanvasRenderingContext2D, viewW: number, camX: number, camY: number, kit: MeadowKit, state: WorldState): void {
    const way = kit.guardedWay
    if (way === undefined) return
    this.wayBox ??= wayBounds(way)
    const box = this.wayBox
    if (box.right <= camX || box.left >= camX + viewW || box.bottom <= camY || box.top >= camY + VIEW_H) return
    const paint = (x: number, y: number, w: number, h: number, colour: string): void => {
      ctx.fillStyle = colour
      ctx.fillRect(x, y, w, h)
    }
    paintGuardedWay(paint, way, wayIsClear(way, state.enemies, state.echoes, state.player), state.juice.reducedMotion ? 0 : state.frames)
    const spots = paintWayPicture(paint, way)
    const art = { bot: this.frame('chaser-bot-walk', 0, 1), ghost: this.ghost('idle', 0, 1, false, false), pip: this.frame('pip-small-jump', 0, 1) }
    // Faded like old paint, so the real ones in front of it stay the brightest.
    ctx.globalAlpha = 0.7
    for (const spot of spots) {
      const img = art[spot.who]
      ctx.drawImage(img, spot.x - Math.round(img.width / 2), spot.floor - img.height)
    }
    ctx.globalAlpha = 1
  }

  /**
   * What a Chaser-Bot is after, on its face and over its head: Pip gets red eyes and a red `!`, an Echo
   * blue eyes and the Echo's ring. Idle, it keeps its plain white eyes.
   */
  private drawBotMood(ctx: CanvasRenderingContext2D, bot: Enemy, prey: 'pip' | 'echo'): void {
    const x = Math.round(bot.x) - 1
    const y = Math.round(bot.y) - 2
    ctx.fillStyle = prey === 'pip' ? BOT_ANGER : ECHO_BLUE
    for (const eye of [4, 12]) ctx.fillRect(x + eye, y + 3, 2, 2)
    const cx = x + 9
    if (prey === 'pip') {
      this.drawAlarm(ctx, cx, y - 2)
      return
    }
    for (let dy = -5; dy <= 5; dy++) {
      for (let dx = -5; dx <= 5; dx++) {
        const r = Math.hypot(dx, dy)
        if (r > 5.4) continue
        ctx.fillStyle = r > 4.2 || (r < 2.6 && r > 1.4) ? this.palette.outline : r <= 1.4 ? '#FFFFFF' : ECHO_BLUE
        ctx.fillRect(cx + dx, y - 7 + dy, 1, 1)
      }
    }
  }

  /** ? blocks: a shimmer every couple of seconds while full, flat bronze once used, a bump when hit. */
  private drawBlocks(ctx: CanvasRenderingContext2D, state: WorldState): void {
    const map = state.map
    // Shimmer frames 1 and 2 play briefly once every 96 ticks; frame 0 the rest of the time.
    const phase = state.tick % 96
    const shimmer = phase < 6 ? 1 : phase < 12 ? 2 : 0
    for (let row = 0; row < map.rows; row++) {
      for (let col = 0; col < map.cols; col++) {
        if (tileAt(map, col, row) !== QUESTION) continue
        const used = state.usedBlocks.has(`${col},${row}`)
        const lift = state.juice.blockLift(col, row)
        const img = used ? this.frame('qblock-used', 0, 1) : this.frame('qblock-full', shimmer, 1)
        ctx.drawImage(img, col * TILE, row * TILE - lift)
      }
    }
  }

  private drawMushroom(ctx: CanvasRenderingContext2D, m: Mushroom): void {
    ctx.drawImage(this.frame('mushroom', 0, 1), Math.round(m.x), Math.round(m.y))
  }

  /**
   * Nimbus, the companion mount. It waits where the level placed it until Pip rides it — then it is
   * drawn under his feet, since it carries him — and it is absent entirely while a throw-off has it
   * fleeing.
   */
  private drawNimbus(ctx: CanvasRenderingContext2D, state: WorldState): void {
    const field = state.nimbus
    const n = field.nimbus
    if (n === null || n.flee > 0) return
    const img = this.frame('nimbus-fly', Math.floor(state.tick / 8), 1)
    const box = field.mounted
      ? { x: state.player.x, y: state.player.y, w: PLAYER_W, h: state.player.h }
      : { x: n.x, y: n.y, w: n.w, h: n.h }
    const o = spriteOrigin(box, img.width, img.height)
    ctx.drawImage(img, o.x, o.y)
  }

  /** The Prism Keeper, made when a room first shows him. */
  private keeper: KeeperPainter | null = null

  /**
   * The boss's own sprite list, drawn where it says it is. A FISTS chain arm is painted from its two
   * ends (the shoulder anchor and the fist), and the lamp's glow is a soft halo behind the lamp.
   */
  private drawBossSprites(ctx: CanvasRenderingContext2D, camY: number, state: WorldState, behind: boolean, frontOnly = false): void {
    if (state.bossSprites === undefined) return
    for (const sprite of state.bossSprites) {
      if ((sprite.behind === true) !== behind) continue
      // The last pass draws only the front sprites (the Keeper's red arrow); the ordinary pass skips them.
      if ((sprite.front === true) !== frontOnly) continue
      // One that stands on a moving deck is drawn between two steps, exactly as the deck is.
      const back = (sprite.dx ?? 0) * (1 - (state.cargoAlpha ?? state.alpha))
      if (sprite.name.startsWith('ferry-')) {
        drawFerry(ctx, sprite, Math.round(sprite.x - back), this.ferryLook(state, camY))
        continue
      }
      const s = back === 0 ? sprite : this.shifted(sprite, back)
      if (state.keeperLook !== undefined && s.name.startsWith('keeper-')) {
        this.keeper ??= new KeeperPainter(this.palette)
        if (this.keeper.draw(ctx, s, state.keeperLook, state)) continue
      }
      if (s.name === 'fists-chain-left' || s.name === 'fists-chain-right') {
        this.drawFistsChain(ctx, s)
        continue
      }
      if (s.name === 'fists-lamp-glow') {
        this.drawFistsGlow(ctx, s)
        continue
      }
      if (s.name === 'fists-hint-card') {
        // Pale, and the room still shows through it.
        ctx.globalAlpha = 0.7
        ctx.fillStyle = this.palette.cream
        ctx.fillRect(Math.round(s.x) + 1, Math.round(s.y), s.w - 2, s.h)
        ctx.fillRect(Math.round(s.x), Math.round(s.y) + 1, s.w, s.h - 2)
        ctx.globalAlpha = 1
        continue
      }
      if (s.name === 'fists-cap-jump') {
        this.drawFistsCap(ctx, state.jumpKey ?? DEFAULT_JUMP_KEY, s, s.x)
        continue
      }
      if (s.name === 'fists-cap-echo') {
        this.drawFistsCap(ctx, state.echoKey ?? DEFAULT_ECHO_KEY, s, s.x)
        continue
      }
      if (s.name === 'fists-cap-left' || s.name === 'fists-cap-right') {
        const way = s.name === 'fists-cap-left' ? (state.leftKey ?? '<') : (state.rightKey ?? '>')
        this.drawFistsCap(ctx, way, s, s.x)
        continue
      }
      if (s.name === 'fists-cap-leap') {
        // Jump and, at the same time, towards him: two caps side by side, the way to him the nearer one.
        const way = s.flip === true ? (state.leftKey ?? '<') : (state.rightKey ?? '>')
        this.drawFistsCap(ctx, state.jumpKey ?? DEFAULT_JUMP_KEY, s, this.drawFistsCap(ctx, way, s, s.x))
        continue
      }
      if (s.name === 'fists-cap-run') {
        // Out of round 2's clap: the jump key and the way together, as round 1's leap pair draws them.
        const way = s.flip === true ? (state.leftKey ?? '<') : (state.rightKey ?? '>')
        this.drawFistsCap(ctx, state.jumpKey ?? DEFAULT_JUMP_KEY, s, this.drawFistsCap(ctx, way, s, s.x))
        continue
      }
      if (s.alpha !== undefined) ctx.globalAlpha = s.alpha
      ctx.drawImage(this.frame(s.name, s.frame ?? 0, s.flip === true ? -1 : 1), Math.round(s.x), Math.round(s.y))
      if (s.alpha !== undefined) ctx.globalAlpha = 1
    }
  }

  /** `sprite` moved back by `back` px, in the painter's one scratch copy: nothing allocated per frame. */
  private shifted(sprite: FixtureSprite, back: number): FixtureSprite {
    const s = this.moved
    s.name = sprite.name
    s.x = sprite.x - back
    s.y = sprite.y
    s.w = sprite.w
    s.h = sprite.h
    s.frame = sprite.frame
    s.flip = sprite.flip
    s.alpha = sprite.alpha
    s.front = sprite.front
    s.ax = sprite.ax
    s.ay = sprite.ay
    return s
  }

  /** What the Ferrier's pictures need to know of the frame: his clock, where Pip is, and the view's top. */
  private ferryLook(state: WorldState, camY: number): FerryLook {
    const look = this.ferry
    // Held for his entrance or over, the fight's clock stands still, and he breathes on by the rendered one.
    look.tick = state.tick
    look.clock = state.juice.reducedMotion ? null : state.fistsEntrance === true || state.bossShows === true ? state.tick : state.frames
    look.dusk = state.dusk ?? 0
    look.pipX = state.player.x + PLAYER_W / 2
    look.pipY = state.player.y + state.player.h / 2
    look.top = camY
    return look
  }

  /**
   * A key of the FISTS hint, as the Echo board draws its own: from `x` away from him, as wide as its name.
   * Frame 1 is the key that is due: pressed down on a yellow face. Frame 0 is grey, frame 2 plain.
   * Returns where the next cap beside it starts.
   */
  private drawFistsCap(ctx: CanvasRenderingContext2D, key: string, s: FixtureSprite, x: number): number {
    const p = this.palette
    const w = Math.max(17, textWidth(key) + 8)
    const kx = Math.round(s.flip === true ? x : x - w)
    const due = s.frame === 1
    const floor = Math.round(s.y) + s.h
    const ky = floor - 17 + (due ? 2 : 0)
    // Opaque in every state: over the board and the window a see-through cap cannot be read.
    const back = s.frame === 0
    ctx.fillStyle = back ? p.steel : p.outline
    ctx.fillRect(kx, ky, w, floor - ky)
    ctx.fillStyle = due ? p.brassLight : back ? p.steelLight : p.white
    ctx.fillRect(kx + 1, ky + 1, w - 2, 12)
    ctx.fillStyle = due ? p.brass : back ? p.steel : p.echoDeep
    ctx.fillRect(kx + 1, ky + 13, w - 2, floor - ky - 14)
    let gx = kx + Math.floor((w - textWidth(key)) / 2)
    for (const ch of key) {
      ctx.drawImage(this.glyph(ch, back ? 'steelDeep' : 'outline'), gx, ky + 4)
      gx += GLYPH_W + GLYPH_GAP
    }
    return s.flip === true ? kx + w + 2 : kx - 2
  }

  /**
   * A FISTS chain arm: round steel links from the shoulder anchor (`ax`, `ay`) to the middle of the
   * fist's box, so the arm joins the two in every position. Pixel beads, on the grid.
   */
  private drawFistsChain(ctx: CanvasRenderingContext2D, s: FixtureSprite): void {
    const ax = s.ax ?? s.x + s.w / 2
    const ay = s.ay ?? s.y + s.h / 2
    const bx = s.x + s.w / 2
    const by = s.y + s.h / 2
    const dx = bx - ax
    const dy = by - ay
    const len = Math.sqrt(dx * dx + dy * dy)
    const links = Math.max(2, Math.round(len / 4))
    const link = this.frame('fists-link', 0, 1)
    for (let i = 0; i <= links; i += 1) {
      const t = i / links
      ctx.drawImage(link, Math.round(ax + dx * t) - 3, Math.round(ay + dy * t) - 3)
    }
  }

  /** The lit lamp's halo: two soft rings of brass light behind the lamp, still under reduced motion. */
  private drawFistsGlow(ctx: CanvasRenderingContext2D, s: FixtureSprite): void {
    const cx = s.x + s.w / 2
    const cy = s.y + s.h / 2
    ctx.fillStyle = this.palette.brassLight
    ctx.globalAlpha = 0.22
    ctx.beginPath()
    ctx.arc(cx, cy, 15, 0, Math.PI * 2)
    ctx.fill()
    ctx.globalAlpha = 0.34
    ctx.beginPath()
    ctx.arc(cx, cy, 10, 0, Math.PI * 2)
    ctx.fill()
    ctx.globalAlpha = 1
  }

  /** The FISTS entrance ribbon and the skip mark, in view space over the top of the picture. */
  private drawFistsRibbon(
    ctx: CanvasRenderingContext2D,
    state: WorldState,
    viewW: number,
    camX: number,
    camY: number,
  ): void {
    if (state.fistsEntrance !== true) return
    const img = this.frame(state.ribbon ?? 'fists-ribbon', 0, 1)
    ctx.drawImage(img, Math.round(camX + (viewW - img.width) / 2), Math.round(camY + 4))
    const skip = this.frame('fists-skip', 0, 1)
    const sx = Math.round(camX + viewW - skip.width - 6)
    ctx.drawImage(skip, sx, Math.round(viewW >= 310 ? camY + 6 : camY + 34))
  }

  /** The `?fixture=world1-new` scene: one of every new sprite, drawn at its fixed spot. */
  private drawFixture(ctx: CanvasRenderingContext2D, state: WorldState): void {
    if (state.fixture === undefined) return
    const wave = Math.floor(state.tick / 10)
    for (const s of state.fixture) {
      ctx.drawImage(this.frame(s.name, wave, 1), Math.round(s.x), Math.round(s.y))
    }
  }

  private drawEnemy(ctx: CanvasRenderingContext2D, enemy: Enemy, state: WorldState): void {
    // A creature in a room's own look keeps to the run's frames in its light too.
    const kit = isPrism(this.kit) ? this.kit : undefined
    const own = (enemy.kind === 'mirror-slime' && kit?.liveSlimes === true) || (enemy.kind === 'chaser-bot' && kit?.guards === true)
    const tick = own ? (state.juice.reducedMotion ? 0 : state.frames) : state.tick
    let facing: -1 | 1 = enemy.vx > 0 ? -1 : 1
    let prey: 'pip' | 'echo' | null = null
    // The `!`: it has seen a ghost and is about to dive.
    const warns = enemy.kind === 'hook-gull' && (enemy.lock ?? 0) > 0 && (enemy.dive ?? 0) === 0
    let seaLine = Infinity
    if (enemy.kind === 'chaser-bot' && this.kit?.name === 'windmill-meadows' && this.kit.botMoods === true) {
      const target = chaserTarget(enemy, pressBox(state.player), state.echoes)
      if (target !== null) {
        prey = state.echoes.includes(target as Echo) ? 'echo' : 'pip'
        // It looks where it wants to go, also against a wall. Right under its prey it stops turning.
        const off = target.x + target.w / 2 - (enemy.x + enemy.w / 2)
        facing = off > 3 ? -1 : 1
      }
    }
    let img: HTMLCanvasElement
    const lit = isPrism(this.kit) ? prismEnemyGlow(enemy, tick, this.palette) : this.tempest?.enemyLight(enemy)
    if (lit !== undefined) this.drawEnemyGlow(ctx, lit)
    if (this.room?.drawEnemy(ctx, enemy, state, state.juice.reducedMotion) === true) return
    if (this.crown !== null && enemy.kind === 'royal-beetle') {
      const crownLook = this.beetleFold.look(enemy, enemy.royalState ?? 'walk', state.frames, state.beetleFold === true)
      this.crown.guards.drawBeetle(ctx, enemy.x + enemy.w / 2, enemy.y + enemy.h, crownLook, enemy.royalTimer ?? 0, enemy.vx > 0, tick, this.beetleStretch(enemy, state))
      return
    }
    if (this.crown !== null && enemy.kind === 'royal-chaser') {
      // World 5's own guard: the Crown's rollers, eyes on his prey, and the dust where they grip. His eyes are the
      // ghost's light while he follows one (the mask's own inks); the one-shot flash marks the moment they turn.
      const look = chaserLookOf(enemy)
      this.crown.guards.drawChaser(ctx, enemy.x + enemy.w / 2, enemy.y + enemy.h, look, tick)
      const flashF = state.chaserFlash?.(enemy) ?? 0
      // Reduced motion keeps the steady blue eyes (the mask's own inks) and draws no ring.
      if (flashF > 0 && !state.juice.reducedMotion) this.drawChaserEyesFlash(ctx, enemy, flashF)
      return
    }
    if (enemy.kind === 'mirror-slime') {
      // The pose is the slime's own phase: wobbling at rest, pulsing bright while it announces, the
      // spinning arc while it leaps, and the flat puddle while squashed. The announce and the leap
      // carry a sparkle halo behind the sprite so the telegraph reads at a glance.
      if (enemy.slimeState === 'squashed') img = this.frame('mirror-slime-squash', 0, 1)
      else if (enemy.slimeState === 'announce') img = this.frame('mirror-slime-announce', Math.floor(tick / 4), 1)
      else if (enemy.slimeState === 'leap') img = this.frame('mirror-slime-leap', Math.floor(tick / 4), 1)
      else img = this.frame('mirror-slime-rest', Math.floor(tick / 12), 1)
      if (enemy.slimeState === 'announce' || enemy.slimeState === 'leap') {
        const aura = this.frame('mirror-slime-aura', Math.floor(tick / 4), 1)
        const ao = overlayOrigin(enemy, img.width, img.height, aura.width, aura.height)
        ctx.drawImage(aura, ao.x, ao.y)
      }
    } else if (enemy.kind === 'glow-bat') {
      // The pose is the bat's own phase: hovering, announcing (wings raised, glow pulsing), diving
      // or the drooped pause. It faces the locked spot while it announces and dives.
      const toward: -1 | 1 = enemy.batTargetX >= enemy.x + enemy.w / 2 ? -1 : 1
      if (enemy.batState === 'announce') img = this.frame('glow-bat-announce', Math.floor(tick / 4), toward)
      else if (enemy.batState === 'dive') img = this.frame('glow-bat-dive', Math.floor(tick / 4), toward)
      else if (enemy.batState === 'recover') img = this.frame('glow-bat-recover', 0, toward)
      else img = this.frame('glow-bat-hover', Math.floor(tick / 8), 1)
      // The announce and the dive carry a pulsing halo behind the sprite, so the telegraph reads; the
      // hover wears a fainter, slower halo of the same kind, so the bat reads as a glowing creature and
      // not a spike hanging off the ceiling. The recover pause stays dim, as its drooped pose says.
      if (enemy.batState !== 'recover') {
        const loud = enemy.batState === 'announce' || enemy.batState === 'dive'
        const aura = this.frame('glow-bat-aura', Math.floor(tick / (loud ? 4 : 8)), 1)
        const ao = overlayOrigin(enemy, img.width, img.height, aura.width, aura.height)
        ctx.globalAlpha = loud ? 1 : 0.55
        ctx.drawImage(aura, ao.x, ao.y)
        ctx.globalAlpha = 1
      }
    } else if (enemy.kind === 'royal-beetle') {
      // Three unmistakable states: walking, shaking (the last lamp just went out), spikes up. A beetle
      // the sim folded (spiked -> walk, its lamp lit again) is drawn shaking for a few frames.
      const royal = enemy.royalState ?? 'walk'
      const look = this.beetleFold.look(enemy, royal, state.frames, state.beetleFold === true)
      if (look === 'spiked') img = this.frame('royal-beetle-spiked', 0, facing)
      else if (look === 'shake') img = this.frame('royal-beetle-shake', Math.floor(tick / 3), facing)
      else img = this.frame('royal-beetle-walk', Math.floor(tick / 10), facing)
    } else if (enemy.kind === 'royal-chaser') {
      // The Crown look's own names: stand, roll, turn, reach, lookUp, with the eyes on Pip or on the
      // ghost. A turn goes through the front over ROYAL_CHASER_TURN_F frames; every other pose faces
      // the side his prey is on.
      const look = enemy.chaserLook ?? 'stand'
      const prey = enemy.chaserPrey === 'ghost' ? 'ghost-' : ''
      const dir = enemy.chaserDir ?? -1
      if (look === 'turn') {
        const index = Math.min(2, Math.floor(((enemy.chaserTimer ?? 0) * 3) / ROYAL_CHASER_TURN_F))
        img = this.frame(`royal-chaser-${prey}turn`, index, dir > 0 ? 1 : -1)
      } else if (look === 'roll') {
        img = this.frame(`royal-chaser-${prey}roll`, Math.floor(tick / 6), dir > 0 ? -1 : 1)
      } else {
        img = this.frame(`royal-chaser-${prey}${look}`, 0, dir > 0 ? -1 : 1)
      }
    } else if (enemy.kind === 'dream-eater') {
      // Asleep on patrol or under a high Echo; awake with its ring closing once a low Echo is in reach.
      const look: -1 | 1 = (enemy.eaterDir ?? (enemy.vx > 0 ? 1 : -1)) > 0 ? -1 : 1
      const ring = enemy.eaterRing ?? 0
      img = ring > 0 ? this.frame('dream-eater-awake', 0, look) : this.frame('dream-eater-walk', Math.floor(tick / 10), look)
      const target = enemy.eaterEcho
      if (ring > 0 && target !== null && target !== undefined) {
        // Only round a living Echo, at the place the Echo is drawn (blended between its last two steps).
        const live = state.echoes.find((e) => e === target)
        if (live !== undefined) this.drawEaterRing(ctx, live, ring, state)
      }
    } else if (enemy.kind === 'gear-goomba') {
      img = this.frame('goomba-walk', Math.floor(tick / 10), facing)
    } else if (enemy.kind === 'spike-beetle') {
      img = this.frame('spike-beetle-walk', Math.floor(tick / 10), facing)
    } else if (enemy.kind === 'gust-wing') {
      img = this.frame('gust-wing-fly', Math.floor(tick / 8), facing)
    } else if (enemy.kind === 'chaser-bot') {
      img = this.frame('chaser-bot-walk', Math.floor(tick / 10), facing)
    } else if (enemy.kind === 'crate-crab') {
      // The frame's `facing` is 1 for the mask as drawn (facing left) and -1 for its mirror.
      const snap = enemy.snap ?? 0
      const dir = snap > 0 ? (enemy.snapDir ?? 1) : enemy.vx > 0 ? 1 : -1
      const look: -1 | 1 = dir > 0 ? -1 : 1
      if (snap > CRATE_CRAB_WINDUP_F) img = this.frame('crate-crab-snap', 0, look)
      else if (snap > 0) img = this.frame('crate-crab-windup', Math.floor(tick / 5), look)
      else img = this.frame('crate-crab-walk', Math.floor(tick / 10), look)
      if (snap > CRATE_CRAB_WINDUP_F) {
        // The extended claw sits on the live claw box: its arm starts 2 px inside the body and its
        // pincer tip reaches exactly CRATE_CRAB_REACH_PX in front, so what is drawn is what hurts.
        const claw = this.frame('crate-crab-claw', 0, look)
        const dir = enemy.snapDir ?? 1
        const cx = dir > 0 ? Math.round(enemy.x + enemy.w - 2) : Math.round(enemy.x - CRATE_CRAB_REACH_PX)
        const cy = Math.round(enemy.y + 2)
        ctx.drawImage(claw, cx, cy)
      }
    } else if (enemy.kind === 'hook-gull') {
      const dive = enemy.dive ?? 0
      const lock = enemy.lock ?? 0
      // Flying home it looks where it flies; hovering or locked on, at its target.
      const home = enemy.homeX ?? enemy.x
      const targetX = lock === 0 && Math.abs(home - enemy.x) > 0.5 ? (home > enemy.x ? Infinity : -Infinity) : (enemy.targetX ?? enemy.x)
      const dir = dive > 0 ? ((enemy.dx ?? 0) >= 0 ? 1 : -1) : targetX >= enemy.x + enemy.w / 2 ? 1 : -1
      const look: -1 | 1 = dir > 0 ? -1 : 1
      seaLine = gullSeaLine(isHarbour(this.kit) ? this.kit.gullSea : undefined, enemy)
      if (state.gullGuards === true && lock === 0 && gullAtHome(enemy)) {
        const p = state.player
        const near = Math.hypot(p.x + PLAYER_W / 2 - enemy.x - enemy.w / 2, p.y + p.h / 2 - enemy.y - enemy.h / 2) <= GULL_WARN_PX
        img = this.frame('hook-gull-guard', Math.floor(tick / (near ? 6 : 12)), 1)
      } else if (dive > 0) img = this.frame('hook-gull-dive', 0, look)
      else if (lock > 0) img = this.frame('hook-gull-lock', Math.floor(tick / 5), look)
      else img = this.frame('hook-gull-fly', Math.floor(tick / 8), look)
    } else if (enemy.mode === 'walk') {
      img = this.frame('turtle-walk', Math.floor(tick / 10), facing)
    } else if (enemy.mode === 'sliding') {
      img = this.frame('turtle-shell-kicked', Math.floor(tick / 3), facing)
    } else {
      img = this.frame('turtle-shell', 0, 1)
    }
    const o = spriteOrigin(enemy, img.width, img.height)
    if (lit !== undefined) ctx.drawImage(this.rim(img, lit.rim), o.x - 1, o.y - 1)
    if (o.y + img.height > seaLine) this.drawInSea(ctx, img, o.x, o.y, Math.round(seaLine), tick)
    else {
      const lift = enemy.kind === 'royal-beetle' ? this.beetleStretch(enemy, state) : 0
      if (lift > 0) {
        // Stretched: his shell rises whole and only his legs grow, so he strains and is no bigger.
        const legs = BEETLE_LEGS_PX
        const shell = img.height - legs
        ctx.drawImage(img, 0, 0, img.width, shell, o.x, o.y - lift, img.width, shell)
        ctx.drawImage(img, 0, shell, img.width, legs, o.x, o.y + shell - lift, img.width, legs + lift)
      } else ctx.drawImage(img, o.x, o.y)
    }
    // Down in the cave a Spike-Beetle wears its crown of bright thorns: its top is not for landing on.
    if (lit !== undefined && enemy.kind === 'spike-beetle') {
      const crown = this.frame('spike-beetle-crown', 0, 1)
      ctx.drawImage(crown, o.x, o.y - (crown.height - 2))
    }
    if (prey !== null) this.drawBotMood(ctx, enemy, prey)
    if (enemy.kind === 'royal-chaser') this.drawChaserGaze(ctx, enemy, state)
    if (warns) this.drawAlarm(ctx, Math.round(enemy.x) + enemy.w / 2, Math.round(enemy.y) - 3)
  }

  /**
   * The Royal Chaser's gaze: two eyes over his head — red on Pip, cyan on the Echo — lifted onto the top
   * of a solid deck above him so the player on the deck sees whom he follows before dropping through the
   * hole. When he follows a ghost, a soft cyan ring pulses around him.
   */
  private drawChaserGaze(ctx: CanvasRenderingContext2D, enemy: Enemy, state: WorldState): void {
    const ghost = enemy.chaserPrey === 'ghost'
    const cx = enemy.x + enemy.w / 2
    // The eyes turn Echo blue the moment his prey turns to the ghost (the rule's own state: both lamps dark
    // and an Echo out); the one-shot flash the presentation step ages marks that moment, once, and the blue
    // eyes stay while the rule keeps him on the ghost. Reduced motion draws no ring.
    const flashF = state.chaserFlash?.(enemy) ?? 0
    if (flashF > 0 && !state.juice.reducedMotion) this.drawChaserEyesFlash(ctx, enemy, flashF)
    if (ghost) {
      const pulse = 0.45 + 0.25 * Math.sin(state.frames / 5)
      ctx.globalAlpha = pulse
      ctx.strokeStyle = this.palette.echoRim
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.arc(cx, enemy.y + enemy.h / 2, 19, 0, Math.PI * 2)
      ctx.stroke()
      ctx.globalAlpha = 1
    }
    const col = Math.floor(cx / TILE)
    // 5-4 opts into the deck-only lift (`gazeDeckOnly`): its step 2 Chaser sits in the hall under the
    // room 2 bank's rock, where master's lift put the eyes inside the rock. Other levels keep master's lift.
    const gazeY = chaserGazeY(state.map, col, enemy.y, state.gazeDeckOnly === true)
    ctx.fillStyle = this.palette.outline
    ctx.fillRect(cx - 6, gazeY - 1, 12, 5)
    ctx.fillStyle = ghost ? this.palette.echoRim : this.palette.capRed
    ctx.fillRect(cx - 4, gazeY, 3, 3)
    ctx.fillRect(cx + 1, gazeY, 3, 3)
  }

  /**
   * The one-shot flash on the Chaser himself when his eyes turn Echo blue: a bright cyan ring round him and a
   * few sparks, fading over `CHASER_EYES_FLASH_F` frames. Drawn at his own box (wherever he stands), not lifted
   * onto a deck: the eyes are his, so the flash is his too. Drawing only.
   */
  private drawChaserEyesFlash(ctx: CanvasRenderingContext2D, enemy: Enemy, f: number): void {
    const t = Math.max(0, Math.min(1, f / CHASER_EYES_FLASH_F))
    const cx = enemy.x + enemy.w / 2
    const cy = enemy.y + enemy.h / 2
    ctx.save()
    ctx.globalAlpha = Math.min(1, 0.35 + t)
    ctx.strokeStyle = this.palette.echoRim
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.arc(cx, cy, 11 + (1 - t) * 9, 0, Math.PI * 2)
    ctx.stroke()
    ctx.fillStyle = this.palette.echoRim
    const spread = 0.7 + 0.3 * t
    for (let i = 0; i < CHASER_FLASH_SPARKS.length; i++) {
      const spark = CHASER_FLASH_SPARKS[i]!
      ctx.fillRect(Math.round(cx + spark[0] * spread), Math.round(cy + spark[1] * spread), 2, 2)
    }
    ctx.restore()
  }

  /** A gull partly or wholly in the water: whole above the line, a pale shape under it, foam where it breaks the surface. */
  private drawInSea(ctx: CanvasRenderingContext2D, img: HTMLCanvasElement, x: number, y: number, line: number, tick: number): void {
    const over = Math.max(0, Math.min(img.height, line - y))
    if (over > 0) ctx.drawImage(img, 0, 0, img.width, over, x, y, img.width, over)
    if (over < img.height) {
      ctx.globalAlpha = 0.16
      ctx.drawImage(img, 0, over, img.width, img.height - over, x, y + over, img.width, img.height - over)
      ctx.globalAlpha = 1
    }
    if (over === 0) return
    ctx.fillStyle = HARBOUR_PAINT.foam
    const wash = Math.floor(tick / 6) % 2
    ctx.fillRect(x - 3 - wash, line - 1, img.width + 6 + wash * 2, 2)
    ctx.fillStyle = HARBOUR_PAINT.waterLit
    ctx.fillRect(x, line + 1, img.width, 1)
  }

  /** The red `!` of something that is about to hurt him, its foot at `foot`. */
  private drawAlarm(ctx: CanvasRenderingContext2D, cx: number, foot: number): void {
    ctx.fillStyle = this.palette.outline
    ctx.fillRect(cx - 2, foot - 10, 4, 11)
    ctx.fillStyle = BOT_ANGER
    ctx.fillRect(cx - 1, foot - 9, 2, 5)
    ctx.fillRect(cx - 1, foot - 2, 2, 2)
  }

  /**
   * The Hook-Gull's lock-on sight: a dashed amber line from the bird to the point on the Echo's
   * projected path it has committed to, with a box on that point. It is drawn while the lock holds and
   * through the dive, so the player can see which ghost is being aimed at before the bird moves — the
   * ghost is the bait, and this is what makes that readable. It lies over the ghost and on a dark edge
   * of its own: at the first bird the line is short, and what is behind it is pale rope and pale sky.
   */
  private drawAims(ctx: CanvasRenderingContext2D, state: WorldState): void {
    for (const enemy of state.enemies) {
      if (enemy.kind !== 'hook-gull' || enemy.dead || ((enemy.lock ?? 0) === 0 && (enemy.dive ?? 0) === 0)) continue
      // Once it is in the water there is nothing left to aim at.
      if (enemy.y + enemy.h > gullSeaLine(isHarbour(this.kit) ? this.kit.gullSea : undefined, enemy)) continue
      const gx = Math.round(enemy.x + enemy.w / 2)
      const gy = Math.round(enemy.y + enemy.h / 2)
      const tx = Math.round(enemy.targetX ?? enemy.x)
      const ty = Math.round(enemy.targetY ?? enemy.y)
      const far = Math.hypot(tx - gx, ty - gy)
      ctx.save()
      // The dark edge first, then the amber on it.
      for (let pass = 0; pass < 2; pass++) {
        ctx.strokeStyle = pass === 0 ? this.palette.outline : this.palette.amber
        ctx.lineWidth = pass === 0 ? AIM_LINE_PX + 2 : AIM_LINE_PX
        // The line runs from the bird's edge to the box's, over neither.
        const to = far - AIM_BOX_PX / 2
        if (to > AIM_CLEAR_PX) {
          ctx.setLineDash(pass === 0 ? AIM_SOLID : AIM_DASH)
          ctx.beginPath()
          ctx.moveTo(gx + ((tx - gx) * AIM_CLEAR_PX) / far, gy + ((ty - gy) * AIM_CLEAR_PX) / far)
          ctx.lineTo(gx + ((tx - gx) * to) / far, gy + ((ty - gy) * to) / far)
          ctx.stroke()
          ctx.setLineDash(AIM_SOLID)
        }
        ctx.strokeRect(tx - AIM_BOX_PX / 2, ty - AIM_BOX_PX / 2, AIM_BOX_PX, AIM_BOX_PX)
      }
      ctx.restore()
    }
  }

  /** The Dream-Eater's closing ring: a pale ring with a dark edge round the Echo it is about to eat, closing over its 30 frames. */
  private drawEaterRing(ctx: CanvasRenderingContext2D, echo: Echo, ring: number, state: WorldState): void {
    const ghostH = echo.ghostH ?? 14
    const alpha = state.alpha
    const ex = (echo.prevX ?? echo.x) + (echo.x - (echo.prevX ?? echo.x)) * alpha
    const ey = (echo.prevY ?? echo.y) + (echo.y - (echo.prevY ?? echo.y)) * alpha
    const cx = Math.round(ex + echo.w / 2)
    const cy = Math.round(ey - ghostH / 2 + 1)
    const r = 9 + ghostH * 0.14
    const sweep = Math.PI * 2 * Math.min(1, ring / DREAM_EATER_RING_F)
    ctx.save()
    ctx.lineCap = 'round'
    ctx.strokeStyle = this.palette.outline
    ctx.lineWidth = 5
    ctx.beginPath()
    ctx.arc(cx, cy, r, 0, Math.PI * 2)
    ctx.stroke()
    ctx.strokeStyle = this.palette.lampGlassLit
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + sweep)
    ctx.stroke()
    ctx.restore()
  }

  /** The light an enemy of a kit set in the dark gives off, behind everything else it is drawn with. */
  private drawEnemyGlow(ctx: CanvasRenderingContext2D, light: PrismLight): void {
    const key = `${light.colour}${light.r}`
    let glow = this.enemyGlows.get(key)
    if (glow === undefined) {
      glow = paintLight(light)
      this.enemyGlows.set(key, glow)
    }
    ctx.drawImage(glow, light.x - light.r, light.y - light.r)
  }

  /** A sprite frame's rim light, painted once. */
  private rim(img: HTMLCanvasElement, colour: string): HTMLCanvasElement {
    let cache = this.rims.get(colour)
    if (cache === undefined) {
      cache = new WeakMap()
      this.rims.set(colour, cache)
    }
    let rim = cache.get(img)
    if (rim === undefined) {
      rim = paintRim(img, colour)
      cache.set(img, rim)
    }
    return rim
  }

  private ghost(
    pose: PipPose,
    frame: number,
    facing: -1 | 1,
    superForm: boolean,
    flash: boolean,
  ): HTMLCanvasElement {
    const set = superForm ? PIP_SUPER : PIP_SMALL
    const frames = set[pose]
    const i = ((frame % frames.length) + frames.length) % frames.length
    const key = `${superForm ? 'super' : 'small'}-${pose}-${i}`
    const cache = flash ? this.flashGhosts : this.ghosts
    let baked = cache.get(key)
    if (!baked) {
      const mask: Mask = ghostMask(frames[i])
      baked = bake([flash ? mask.map((row) => row.replace(/[ckr]/g, 'w')) : mask], ECHO_KEYS, this.palette)
      cache.set(key, baked)
    }
    return facing === 1 ? baked.right[0] : baked.left[0]
  }

  /** The bright line just inside a ghost's edge: what is left to see of him between two blinks. */
  private ghostEdge(pose: PipPose, frame: number, facing: -1 | 1, superForm: boolean): HTMLCanvasElement {
    const frames = (superForm ? PIP_SUPER : PIP_SMALL)[pose]
    const i = ((frame % frames.length) + frames.length) % frames.length
    const key = `${superForm ? 'super' : 'small'}-${pose}-${i}`
    let baked = this.edgeGhosts.get(key)
    if (!baked) {
      const mask = ghostMask(frames[i])
      const edge = (x: number, y: number): boolean => (mask[y]?.[x] ?? 'e') === 'e'
      const line = mask.map((row, y) => [...row].map((ch, x) => (ch !== CLEAR && ch !== 'e' && (edge(x - 1, y) || edge(x + 1, y) || edge(x, y - 1) || edge(x, y + 1)) ? 'r' : CLEAR)).join(''))
      baked = bake([line], ECHO_KEYS, this.palette)
      this.edgeGhosts.set(key, baked)
    }
    return facing === 1 ? baked.right[0] : baked.left[0]
  }

  /** A run ghost's sprite, baked in its own tint and cached per pose and animation frame. */
  private runGhost(pose: PipPose, frame: number, facing: -1 | 1): HTMLCanvasElement {
    const frames = PIP_SMALL[pose]
    const i = ((frame % frames.length) + frames.length) % frames.length
    const key = `${pose}-${i}`
    let baked = this.runGhosts.get(key)
    if (!baked) {
      baked = bake([ghostMask(frames[i])], RUN_GHOST_KEYS, this.palette)
      this.runGhosts.set(key, baked)
    }
    return facing === 1 ? baked.right[0] : baked.left[0]
  }

  /**
   * The recorded run's pose on a frame, derived from the trace's own motion — the trace carries
   * position and facing only, so the animation is a read of how it moved, never stored alongside it.
   */
  private poseAt(trace: GhostTrace, index: number): { pose: PipPose; frame: number } {
    const current = trace.frames[index]
    const next = trace.frames[Math.min(index + 1, trace.frames.length - 1)]
    const dy = next.y - current.y
    const dx = next.x - current.x
    if (Math.abs(dy) > 0.5) return { pose: dy < 0 ? 'jump' : 'fall', frame: 0 }
    if (Math.abs(dx) > 0.5) return { pose: 'run', frame: Math.floor(index / 6) }
    return { pose: 'idle', frame: Math.floor(index / 24) }
  }

  /**
   * The recorded run, drawn beside the live attempt at the frame the simulation is on. Past the
   * recording's last frame it holds that frame rather than vanishing, so a ghost that finished
   * before the player stays on screen at the goal.
   */
  private drawRunGhosts(ctx: CanvasRenderingContext2D, state: WorldState): void {
    const ghosts = state.ghosts
    if (ghosts === undefined) return
    for (const ghost of ghosts) {
      const trace = ghost.trace
      const at = ghostFrameAt(trace, state.frames)
      if (at === null) continue
      const index = ghostFrameIndexAt(trace, state.frames)
      const { pose, frame } = index < 0 ? { pose: 'idle' as PipPose, frame: 0 } : this.poseAt(trace, index)
      const img = this.runGhost(pose, frame, at.facing)
      const origin = spriteOrigin({ x: at.x, y: at.y, w: SMALL_W, h: 14 }, img.width, img.height)
      ctx.globalAlpha = RUN_GHOST_ALPHA
      ctx.drawImage(img, origin.x, origin.y)
    }
    ctx.globalAlpha = 1
  }

  /** True when this room's kit asks for the warm amber light in this well (see `PrismKit.warmWells`). */
  private warmWell(well: GlowWell): boolean {
    return prismWarmWell(this.kit, Math.round(well.gate.x / TILE))
  }

  /** What of a glow well stands behind the rock: the gold in its hole, and the flood. */
  private drawWellsBehind(ctx: CanvasRenderingContext2D, wells: readonly GlowWell[], frames: number): void {
    for (const well of wells) {
      const { gate, coin, spec } = well
      // Down there it is darker than the cavern behind, and darker the deeper it goes.
      const top = gate.y + gate.h + 3 * TILE
      const floor = spec.light === undefined ? coin.y + TILE : spec.light.floorRow * TILE
      ctx.fillStyle = PRISM_TERRAIN.crack
      for (let y = top; y < floor; y += 4) {
        ctx.globalAlpha = Math.min(0.88, (y - top) / 90)
        ctx.fillRect(gate.x - 13 * TILE, y, 13 * TILE, 4)
      }
      ctx.globalAlpha = 1
      // The hole is the four tiles before the gate, under the path's floor.
      drawWellGold(ctx, well, gate.x - 4 * TILE, 4 * TILE, gate.y + gate.h, floor, frames, this.palette, this.warmWell(well))
      drawWellLight(ctx, well, this.palette, frames, false, this.warmWell(well))
    }
  }

  /** The ghost a warp has just used up, drawn on until Pip is seen to reach it. Refilled, never replaced. */
  private readonly spentEcho = { x: 0, y: 0, w: ECHO_W, h: ECHO_H, life: 0 }
  private readonly ropeLook = { tension: 0, life: 0, clock: 0 }

  /** World 3's rope, and Pip's trip back along it with the platform that waits for him. */
  private drawWarp(ctx: CanvasRenderingContext2D, px: number, py: number, state: WorldState, warp: WarpFx): void {
    const { rope, trip } = warp
    const still = state.juice.reducedMotion
    const half = state.player.h / 2
    const look = this.ropeLook
    look.clock = still ? 0 : state.frames
    if (rope.on) {
      look.tension = warp.tension
      look.life = rope.life
      // The rope ends at the Echo's drawn spot, blended exactly as `drawEcho` blends it, or it comes
      // loose from a rising or drifting platform. At rest prevX and prevY equal x and y, so nothing
      // moves.
      const ropeX = rope.prevX + (rope.x - rope.prevX) * state.alpha
      const ropeY = rope.prevY + (rope.y - rope.prevY) * state.alpha
      drawRope(ctx, this.palette, px + PLAYER_W / 2, py + half, ropeX, ropeY, look)
    }
    if (trip.age < 0) return
    const spent = this.spentEcho
    spent.x = trip.toX - ECHO_W / 2
    spent.y = trip.toY
    spent.life = trip.life
    if (!warp.travelling()) {
      this.drawShatter(ctx, trip.toX, trip.toY, trip.age - TRIP_F)
      return
    }
    this.drawEcho(ctx, spent, state)
    const age = trip.age + state.alpha
    const share = tripShare(age)
    // The rope left to run, stretched white.
    look.tension = 1
    look.life = trip.life
    const x = trip.fromX + (px - trip.fromX) * share
    const y = trip.fromY + (py - trip.fromY) * share
    drawRope(ctx, this.palette, x + PLAYER_W / 2, y + half, trip.toX, trip.toY, look)
    // Six after-images behind him, closer and brighter towards the front.
    for (let i = 6; i >= 0; i--) {
      const s = tripShare(age - i * 0.75)
      const img = this.ghost(trip.pose, 0, trip.facing, trip.superForm, i === 0)
      const gx = trip.fromX + (px - trip.fromX) * s
      const gy = trip.fromY + (py - trip.fromY) * s
      ctx.globalAlpha = i === 0 ? 1 : 0.62 - i * 0.08
      ctx.drawImage(img, Math.round(gx + PLAYER_W / 2 - img.width / 2), Math.round(gy + state.player.h - img.height + 1))
    }
    ctx.globalAlpha = 1
  }

  /** The platform breaking up under Pip's feet: a flash, then two halves and splinters falling away. */
  private drawShatter(ctx: CanvasRenderingContext2D, x: number, y: number, age: number): void {
    if (age >= SHATTER_F) return
    const t = age / SHATTER_F
    ctx.globalAlpha = 1 - t
    // A ring of light bursts from the spot.
    ctx.fillStyle = age < 4 ? this.palette.white : this.palette.echo
    const r = 8 + 26 * Math.sqrt(t)
    for (let i = 0; i < 24; i++) {
      const a = (i * Math.PI) / 12
      ctx.fillRect(Math.round(x + Math.cos(a) * r) - 1, Math.round(y - 6 + Math.sin(a) * r * 0.8) - 1, 3, 3)
    }
    for (let i = 0; i < 8; i++) {
      const out = (i - 3.5) * (4 + 5 * t)
      ctx.fillRect(Math.round(x + out) - 2, Math.round(y + t * t * (18 + (i % 3) * 8)), 4, 3 - Math.floor(t * 2))
    }
    ctx.globalAlpha = 1
  }

  /** The warp hint's box and text as last drawn, in world coordinates. Null when none is up. */
  warpHint(): { text: string; x: number; y: number; w: number; h: number } | null {
    return this.hintBox
  }
  private readonly hintShown = { text: '', x: 0, y: 0, w: 0, h: 0, lines: [] as string[] }
  private hintBox: { text: string; x: number; y: number; w: number; h: number } | null = null
  private hintKey = ''

  /**
   * The short sign that Pip grew Super at the midpoint flag: a burst round him and the word above.
   * When the flag-growth reason bubble is up (`grewUp`), the word gives way to it: both sit above
   * Pip's head, and one sign saying why beats two drawn over each other. The burst stays.
   */
  private drawSuperGrow(ctx: CanvasRenderingContext2D, grewUp: boolean): void {
    const a = this.grow.age
    if (a < 0) return
    const cx = this.grow.x
    const cy = this.grow.y - 8
    const burst = Math.min(1, a / 26)
    ctx.globalAlpha = Math.max(0, 1 - a / 26)
    ctx.fillStyle = this.palette.brassLight
    const r = 6 + 22 * Math.sqrt(burst)
    for (let i = 0; i < 16; i++) {
      const ang = (i * Math.PI) / 8
      ctx.fillRect(Math.round(cx + Math.cos(ang) * r) - 1, Math.round(cy + Math.sin(ang) * r * 0.8) - 1, 2, 2)
    }
    ctx.globalAlpha = 1
    if (grewUp || a > SUPER_WORD_F) return
    const text = 'SUPER'
    const w = textWidth(text) + 10
    const h = GLYPH_H + 8
    const rise = Math.min(10, Math.round(a / 5))
    const bx = Math.round(cx - w / 2)
    const by = Math.round(this.grow.y - 34 - rise)
    ctx.globalAlpha = a < SUPER_WORD_F - 16 ? 1 : Math.max(0, (SUPER_WORD_F - a) / 16)
    ctx.fillStyle = this.palette.brass
    ctx.fillRect(bx, by, w, h)
    ctx.fillStyle = this.palette.panel
    ctx.fillRect(bx + 1, by + 1, w - 2, h - 2)
    this.text(ctx, text, bx + 5, by + 4, 'brassLight')
    ctx.globalAlpha = 1
  }

  /** "HOLD C: BACK TO YOUR GHOST", over Pip's head from the first rope to the first trip back. */
  private drawWarpHint(
    ctx: CanvasRenderingContext2D, px: number, py: number, state: WorldState, viewW: number, camX: number, camY: number,
  ): void {
    const up = state.warp?.hintF ?? 0
    if (up <= 0 || state.juice.dying() || state.juice.refusedCue > 0) {
      this.hintBox = null
      return
    }
    const box = this.hintShown
    const key = state.echoKey ?? DEFAULT_ECHO_KEY
    if (key !== this.hintKey) {
      this.hintKey = key
      box.text = warpHintText(key)
      box.lines = wrapPixelText(box.text, Math.max(GLYPH_W * 2, viewW - 8))
      box.w = Math.max(...box.lines.map((l) => textWidth(l))) + 10
      box.h = box.lines.length * GLYPH_H + (box.lines.length - 1) + 8
    }
    box.x = Math.max(Math.round(camX + 2), Math.min(Math.round(px + PLAYER_W / 2 - box.w / 2), Math.round(camX + viewW - box.w - 2)))
    box.y = Math.max(Math.round(camY + 2), Math.round(py - box.h - 14))
    const board = this.kit?.name === 'prism-hollow' ? this.kit.board : undefined
    const boardW = board === 'door' ? DOOR_BOARD_W : WARP_BOARD_W
    // Right of the door board lie a doorway and a hole to keep clear as well, so there the box moves aside first.
    if (board === 'door' && boxHitsSign(state.map, box, boardW)) {
      box.x = Math.min(Math.max(box.x, signBoardRight(state.map, box.x, boardW) + 2), Math.round(camX + viewW - box.w - 2))
    }
    // The board is the lesson itself: a box over Pip's head would hide it, so the box drops under his feet
    // instead whenever it would cover that board. Every other room keeps the box over his head.
    if (board !== undefined && boxHitsSign(state.map, box, boardW)) {
      box.y = Math.min(Math.round(camY + VIEW_H - box.h - 2), Math.round(py + state.player.h + 6))
    }
    // A leap board hangs at Pip's own height, so there the box goes to its side.
    if (isPrism(this.kit)) box.x = clearOfLeapBoards(this.kit.leapBoards, box) ?? box.x
    ctx.globalAlpha = Math.min(1, up / 6)
    ctx.fillStyle = this.palette.echo
    ctx.fillRect(box.x, box.y, box.w, box.h)
    ctx.fillStyle = this.palette.panel
    ctx.fillRect(box.x + 1, box.y + 1, box.w - 2, box.h - 2)
    // The bar fills with the hold, so the box answers the key as the rope does.
    const tension = state.warp?.tension ?? 0
    ctx.fillStyle = this.palette.echoDeep
    ctx.fillRect(box.x + 1, box.y + 1, Math.round((box.w - 2) * tension), box.h - 2)
    for (let i = 0; i < box.lines.length; i++) this.text(ctx, box.lines[i], box.x + 5, box.y + 4 + i * (GLYPH_H + 1), 'echoRim')
    ctx.globalAlpha = 1
    this.hintBox = box
  }

  /**
   * An Echo: Pip's ghost in the pose he placed it in, the platform he can stand on, and the timer
   * ring above showing the life left. It flashes white as it appears and blinks in its last second.
   */
  private drawEcho(ctx: CanvasRenderingContext2D, echo: Echo, state: WorldState): void {
    // Blink at 8 f intervals during the last ECHO_BLINK_F frames (spec § 9).
    const blinking = echo.life <= ECHO_BLINK_F
    const hidden = blinking && Math.floor(echo.life / 4) % 2 === 0
    // Blend between the last two fixed steps, exactly as the player's own draw does. Drawn from the
    // raw `echo.x` instead, the platform holds still for a whole fixed step while a rider drawn
    // interpolated glides on, and the two shimmer against each other on any display faster than the
    // sim — the play-gate 1 "ghost platform flickers, Pip is smooth" report.
    const prevEchoX = echo.prevX ?? echo.x
    const ex = prevEchoX + (echo.x - prevEchoX) * state.alpha
    const x = Math.round(ex)
    // The same blend vertically, so a rising Echo is drawn on its rider's cadence rather than
    // snapping a pixel per step.
    const prevEchoY = echo.prevY ?? echo.y
    const ey = prevEchoY + (echo.y - prevEchoY) * state.alpha
    // One interpolated sample for the Echo's box: the water surface under it, whether it floats and
    // the ring all read it. The Tempest sink and lap keep their own gate.
    ECHO_WATER_BOX.x = ex
    ECHO_WATER_BOX.y = ey
    ECHO_WATER_BOX.w = echo.w
    ECHO_WATER_BOX.h = echo.h
    const waterLine = surfaceAt(state.map, ECHO_WATER_BOX)
    const line = this.tempest === null ? null : waterLine
    const y = Math.round(ey) + (line === null ? 0 : sinkOf(state.map, ECHO_WATER_BOX, ECHO_SINK))

    let g = state.juice.ghosts.find((gh) => gh.x === echo.x && gh.y === echo.y)
    // Where a force moves the Echoes, the picture goes with its Echo.
    if (hasForces(state.map)) g = state.juice.ghosts.findLast((gh) => gh.echo === echo) ?? g
    if (g === undefined) g = { x: echo.x, y: echo.y, pose: 'idle', frame: 0, facing: 1, superForm: false }
    const flash = !state.juice.reducedMotion && echo.life > (echo.maxLife ?? ECHO_LIFE_F) - 6
    const ghost = this.ghost(g.pose, g.frame, g.facing, g.superForm, flash)
    const gx = x + Math.round((echo.w - ghost.width) / 2)
    const gy = y - ghost.height + 1
    // B-3 (echoSpeedLines): a ghost placed with its own speed leaves two or three speed lines behind it.
    if (state.echoSpeedLines === true && echo.vx !== undefined && Math.abs(echo.vx) > 0.2) {
      const dir = echo.vx > 0 ? -1 : 1
      const bx = dir < 0 ? gx - 1 : gx + ghost.width
      ctx.fillStyle = this.palette.echoRim
      for (const [dy, len] of ECHO_SPEED_RIM_LINES) ctx.fillRect(dir < 0 ? bx - len : bx, gy + dy, len, 1)
      ctx.fillStyle = this.palette.cream
      for (const [dy, len] of ECHO_SPEED_CORE_LINES) ctx.fillRect(dir < 0 ? bx - len : bx, gy + dy, len, 1)
    }

    this.tempest?.drawHalo(ctx, x + echo.w / 2, y - 8)
    if (this.crown !== null) {
      const { pose, frame, facing, superForm } = g
      const frames = (superForm ? PIP_SUPER : PIP_SMALL)[pose]
      const i = ((frame % frames.length) + frames.length) % frames.length
      this.crown.drawRim(ctx, `${superForm}-${pose}-${i}-${facing}`, () => ghostMask(facing === 1 ? frames[i] : flipMask(frames[i])), x + echo.w / 2, y)
      // The switch he holds lies over his rim and behind him, lit: he covers it, and it must be seen that he is on it.
      for (const sw of state.switches.switches) if (switchPressed(sw, NOBODY, [echo], [], state.echoRooms !== undefined)) this.crown.machines.drawSwitch(ctx, sw.x, sw.y, true)
      ctx.globalAlpha = hidden ? BLINK.body : BODY
      ctx.drawImage(ghost, gx, gy)
    }
    ctx.globalAlpha = hidden ? 0.25 : blinking ? 0.5 : 0.75
    ctx.drawImage(ghost, gx, gy)
    if (this.crown !== null && blinking) {
      ctx.globalAlpha = BLINK.edge
      ctx.drawImage(this.ghostEdge(g.pose, g.frame, g.facing, g.superForm), gx, gy)
    }
    ctx.globalAlpha = hidden ? (this.crown === null ? 0.45 : BLINK.platform) : 1
    ctx.drawImage(this.frame(hidden ? 'echo-fading' : 'echo-platform', hidden ? 1 : 0, 1), x, y)
    ctx.globalAlpha = 1
    if (waterLine !== null && ey + echo.h >= waterLine - 0.5) {
      // An Echo the water holds — its underside at or below the surface, from the same interpolated
      // sample as the surface — floats: two light rings spread round its board in front of it, in the
      // world's own water colours (Tempest Works' pool foam, or the Echo cyan of every other stream).
      // One hanging above the surface has none.
      drawRipple(ctx, state.map, waterLine, x + Math.round(echo.w / 2), state.juice.reducedMotion ? 0 : state.frames, this.tempest !== null ? TEMPEST_RIPPLE : ECHO_RIPPLE)
    }
    if (this.tempest !== null && line !== null && y + echo.h > line) {
      this.tempest.afloat.drawLap(ctx, state.map, line, x, x + Math.round(echo.w), 0, state.juice.reducedMotion ? 0 : state.frames, true)
    }

    // The ring empties over the shipped 240 f, except for a ghost a lamp gave a life of its own (B-1
    // step 5's first lamp, 330 f): that one empties over its own life, so its ring is not full for a
    // quarter of its life. A 360 f Echo from the lifetime assist or 1-S keeps the shipped ring.
    const ring = this.rings[litSegments(echo.life, echo.ringLife ?? ECHO_LIFE_F)]
    const ringX = x + Math.round((echo.w - RING_SIZE) / 2)
    this.tempest?.drawRingPlate(ctx, ringX + (RING_SIZE - 1) / 2, gy - RING_SIZE - 1 + (RING_SIZE - 1) / 2, (RING_SIZE - 1) / 2 + 1)
    ctx.drawImage(ring, ringX, gy - RING_SIZE - 1)
  }

  private drawEffects(ctx: CanvasRenderingContext2D, camY: number, juice: Juice): void {
    for (const e of juice.effects) {
      if (!e.active) continue
      if (e.kind === 'goomba-flat') {
        const img = this.frame('goomba-squash', 0, e.facing)
        // Fades over its last few frames instead of popping out.
        ctx.globalAlpha = Math.min(1, (e.life - e.age) / 6)
        ctx.drawImage(img, Math.round(e.x - img.width / 2), Math.round(e.y - img.height))
        ctx.globalAlpha = 1
      } else if (e.kind === 'spawn-ring') {
        const img = this.spawnRings[Math.min(e.age, this.spawnRings.length - 1)]
        ctx.globalAlpha = 1 - e.age / e.life
        ctx.drawImage(img, Math.round(e.x - img.width / 2), Math.round(e.y - 6 - img.height / 2))
        ctx.globalAlpha = 1
      } else if (e.kind === 'fizzle') {
        const img = this.frame('echo-refused', Math.floor(e.age / 4), 1)
        ctx.drawImage(img, Math.round(e.x - img.width / 2), Math.round(e.y - img.height / 2))
      } else if (e.kind === 'death') {
        const pose = Juice.deathPose(e.age)
        const img = this.frame(e.superForm ? 'pip-super-death' : 'pip-small-death', pose.frame, 1)
        // A pit death happens below the view; the pop starts from the view's bottom edge instead.
        const bottom = Math.min(e.y, camY + VIEW_H + 4)
        // A death on a support (a tile, a plank, a deck, a box, a piston head) settles back on it
        // instead of dropping into it; with no support the pop drops its whole length, as before.
        const dy = e.supported ? Math.min(pose.dy, 0) : pose.dy
        ctx.drawImage(img, Math.round(e.x - img.width / 2), Math.round(bottom - img.height + dy))
      }
    }
  }

  private drawPlayer(ctx: CanvasRenderingContext2D, px: number, py: number, state: WorldState): void {
    // Invincibility after a hit: Pip blinks (spec § 9).
    if (state.invuln > 0 && Math.floor(state.invuln / 4) % 2 === 0) return
    const name = `pip-${state.power === 'super' ? 'super' : 'small'}-${state.pose}`
    const img = this.frame(name, state.poseFrame, state.facing)
    const { sx, sy } = state.juice.pipScale()
    const w = Math.round(img.width * sx)
    const h = Math.round(img.height * sy)
    const o = spriteOrigin({ x: px, y: py, w: SMALL_W, h: state.player.h }, w, h)
    if (this.tempest !== null && this.drawSwimmer(ctx, this.tempest, img, o, w, h, px, py, state)) return
    ctx.drawImage(img, o.x, o.y, w, h)
  }

  /** Pip in Tempest Works' water, or on an Echo that lies in it: drawn as deep as he sits. False when he is on dry ground. */
  private drawSwimmer(ctx: CanvasRenderingContext2D, tempest: TempestArt, img: HTMLCanvasElement, o: { readonly x: number; readonly y: number }, w: number, h: number, px: number, py: number, state: WorldState): boolean {
    const { player, map } = state
    const raft = state.echoes.find((e) => player.grounded && Math.abs(player.y + player.h - e.y) < 0.6 && player.x + SMALL_W > e.x && player.x < e.x + e.w)
    if (raft !== undefined) {
      // He goes down with it, or there would be air under his feet.
      const down = sinkOf(map, raft, ECHO_SINK)
      ctx.drawImage(img, o.x, o.y + down, w, h)
      return true
    }
    const box = { x: px, y: py, w: SMALL_W, h: player.h }
    const line = surfaceAt(map, box)
    if (line === null) return false
    const down = sinkOf(map, box, PIP_SINK)
    if (py + player.h + down <= line) return false
    tempest.afloat.drawWashed(ctx, img, o.x, o.y + down, w, h, line, map, box)
    if (o.y + down < line) tempest.afloat.drawLap(ctx, map, line, Math.round(px), Math.round(px) + SMALL_W, player.vx, state.juice.reducedMotion ? 0 : state.frames)
    return true
  }

  private drawParticles(ctx: CanvasRenderingContext2D, juice: Juice): void {
    for (const p of juice.particles) {
      if (!p.active) continue
      const t = p.age / p.life
      if (p.kind === 'dust') {
        ctx.drawImage(this.frame('dust', Math.floor(t * 4), 1), Math.round(p.x), Math.round(p.y))
      } else if (p.kind === 'drop') {
        ctx.fillStyle = t < 0.5 ? HARBOUR_PAINT.foam : HARBOUR_PAINT.waterLit
        const size = t < 0.7 ? 3 : 2
        ctx.fillRect(Math.round(p.x), Math.round(p.y), size, size)
      } else {
        ctx.drawImage(this.frame('echo-spark', Math.floor(t * 3), 1), Math.round(p.x) - 1, Math.round(p.y) - 1)
      }
    }
  }
}
