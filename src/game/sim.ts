import {
  type PistonHead,
  canWarp,
  consumeWarp,
  createEchoField,
  echoBoxAt,
  echoLifeFor,
  echoPlacement,
  echoPlatforms,
  refreshAirCharges,
  tickEchoes,
  WARP_HOLD_F,
  type Echo,
  type EchoField,
  type EchoMouthSpec,
  type EchoRefusalDetail,
} from '../echo/echo.ts'
import { NO_ASSISTS, type Assists } from './assists.ts'
import { groundUnder, moveBox, overlapsSolid, platformUnder, type Box } from '../physics/collision.ts'
import { ACCEL, CLIMB_SPEED, EPS, MAX_FALL, PLATFORM_FRICTION, PLAYER_H, PLAYER_W, TILE, WALK_MAX } from '../physics/constants.ts'
import { createPlayer, jumpsThisFrame, stepPlayer, type PlayerInput, type PlayerState } from '../physics/player.ts'
import {
  findCheckpoints,
  type CheckpointCell,
  findDoorSpawns,
  findEnemySpawns,
  findLatchedDoorSpawns,
  findHintStoneSpawns,
  findNimbusSpawns,
  findPendulumSpawns,
  findPistonSpawns,
  findSecretSwitchSpawns,
  findSwitchSpawns,
  findSwitchTimedDoorSpawns,
  findTile,
  findTimedDoorSpawns,
  findWindmillSpawns,
  GOAL,
  isSolid,
  QUESTION,
  SIGN,
  SPAWN,
  tileAt,
  type TileMap,
} from '../physics/tilemap.ts'
import {
  createEnemy,
  createEnemyField,
  dropShell,
  enemyBox,
  ON_LAND,
  resetRoyalChasers,
  royalChaserFloor,
  sendEnemiesHome,
  type Enemy,
  STOMP_BOUNCE,
  stepEnemies,
  touchShell,
  type EnemyField,
} from './enemies.ts'
import {
  applyHit,
  collectMushrooms,
  createPowerField,
  heightOf,
  INVULN_F,
  spawnMushroom,
  stepMushrooms,
  yAfterResize,
  type PowerField,
  type PowerTier,
} from './power.ts'
import {
  createNimbus,
  createNimbusField,
  glideFall,
  mountNimbus,
  startPeck,
  stepNimbus,
  stepPeck,
  throwOff,
  type NimbusField,
} from './nimbus.ts'
import {
  createPropField,
  pistonBox,
  pistonCrushing,
  pistonDescending,
  pistonDrawn,
  pistonSolid,
  pistonBoxBefore,
  pistonReleasing,
  stepPistonStop,
  windmillTreadBox,
  PISTON_EXTEND_PX,
  pistonSweepBox,
  WARP_PISTON_LOOKAHEAD_F,
  WINDMILL_TREADS,
  type BoxOut,
  type Prop,
  type PropField,
} from './props.ts'
import { closedDoors, createDoor, createPlate, createSwitch, createSwitchField, DOOR_H, DOOR_W, stepSwitches, ghostPressesSwitch, type EchoSwitch, type GateCue, type PlateSpec, type SwitchField } from './switches.ts'
import { berthShips, createCargoField, isSolidCargo, stepCargo, type CargoField, type CargoSpec } from './cargo.ts'
import {
  FAN_CLOCK,
  applyForcesToEcho,
  applyForcesToPip,
  findForceZones,
  momentumForceKinds,
  updraftZones,
  windZones,
  type WindSpec,
  zoneOfKind,
  type FanClock,
  type ForceControl,
  type ForceRider,
  type ForceZone,
  type UpdraftSpec,
} from './forces.ts'
import { createTimedDoor, fillTimedDoors, resetTimedDoor, SWITCH_TIMED_DOOR_OPEN_F, timedDoorOpen, type TimedDoor } from './timed-door.ts'
import { createWalls, movingWallX, type MovingWall } from './walls.ts'
import { canClimbOut, canFinishWithoutEcho, createRoomRegions, exitIndexFor, type RoomRegions } from './room-restart.ts'
import {
  ECHO_LAMP_FLASH_F,
  ECHO_LAMP_RELIGHT_F,
  echoRoomAtColumn,
  inWonPlace,
  lampBox,
  roomEchoByRunKey,
  roomEchoLimit,
  roomEchoRunSpeed,
  roomLampLifeF,
  roomLamps,
  roomMomentumEcho,
  roomStartSupply,
  roomWarp,
  type EchoLamp,
  type EchoRoomRule,
} from './echo-rooms.ts'
import { collectRelicCoins, createRelicCoinField, type RelicCoinField } from './relic-coins.ts'
import {
  PENDULUM_BLOW_GAP_F,
  PENDULUM_BLOW_VX,
  PENDULUM_BLOW_VY,
  pendulumBobInto,
  pendulumDirection,
  pendulumHangX,
  pendulumHangY,
  pendulumOverlaps,
  pendulumReleaseAt,
  pendulumSideFor,
  type Pendulum,
  type PendulumBox,
  type PendulumCell,
} from './pendulum.ts'
import { collectGlowSeeds, createGlowWells, fillWellGates, lightHurts, stepGlowWells, type GlowWell, type GlowWellSpec } from './glow-well.ts'
import type { DeathCause } from './death-record.ts'
import type { SoundEvent } from '../audio/recipes.ts'
import type { OxView } from '../boss/ox.ts'
import type { ClockmakerDraw } from '../boss/clockmaker-joined.ts'

export interface SimInput extends PlayerInput {
  /** The Echo key went down this frame. */
  readonly echoPressed: boolean
  /**
   * Consecutive frames the Echo key has been held, 0 on the frame it is released. Reaching `WARP_HOLD_F`
   * warps (world 3 only), unless this is the press that placed the Echo. Absent means 0, so every caller
   * that predates the warp is unchanged.
   */
  readonly echoHeldF?: number
}

/**
 * Rules a run opts into, beyond the player's assists. Every field is off by default, so a level that
 * wants one is explicit and no shipped level changes behaviour by accident.
 */
export interface SimRules {
  /** Refuse a second Echo while one is alive (the Echo gym's cap station). See `canPlaceEcho`. */
  readonly oneEcho?: boolean
  /**
   * The world 2 momentum Echo: a placed Echo keeps Pip's horizontal speed at placement, moves by it
   * every step until a wall zeroes it, and carries a Pip standing on it. Off by default, so every
   * world 1 level and every golden replay keeps the static Echo.
   */
  readonly momentumEcho?: boolean
  /**
   * The momentum Echo's still threshold (B-3 only): a ghost placed with less own speed than this (px/f)
   * stands still, so a Pip still sliding a little after a sprint still leaves a still ghost. Absent
   * leaves every other level as it was (a ghost keeps Pip's exact speed).
   */
  readonly echoStillBelowPxF?: number
  /**
   * How many Echoes may exist at once. Absent leaves the shipped behaviour (no cap: a placement is
   * refused only by the air charge). A placement past this cap evicts the oldest live Echo — the Echo
   * Goggles' rule, the secret level's reward. Distinct from `oneEcho`, which refuses outright.
   */
  readonly echoBudget?: number
  /**
   * The Echo lifetime in frames, independent of the assists. Absent falls back to `echoLifeFor`, so
   * every level keeps the shipped 240 f and the 360 f lifetime assist. The Echo Goggles set this to
   * 360 for their level only, which is what scopes the longer Echo to the secret level.
   */
  readonly echoLifeF?: number
  /**
   * World 3's warp: holding the Echo key for `WARP_HOLD_F` frames returns Pip to the newest live Echo
   * and consumes it. Off by default, so every world 1 and world 2 level keeps the Echo they were
   * recorded against — their golden replays never see a warp.
   */
  readonly warp?: boolean
  /** The level's glow wells (`glow-well.ts`). Absent on every shipped level. */
  readonly wells?: readonly GlowWellSpec[]
  /**
   * Updraft areas declared beside the tiles (5-3 § 6 point 4): a rectangle of cells whose wind holds
   * the plank `a` or a Glow-Bat `G` standing in it, so the column has no hole. Absent on every other level.
   */
  readonly updrafts?: readonly UpdraftSpec[]
  /** Wind areas declared beside the tiles (the Clockmaker's room 4). Absent on every shipped level. */
  readonly windZones?: readonly WindSpec[]
  /**
   * Duct mouths that pull a static Echo left close to them into the slit (the Clockmaker's room 4).
   * Absent on every shipped level but 5-B, so no other level's Echo placement changes.
   */
  readonly echoMouths?: readonly EchoMouthSpec[]
  /**
   * True: the level's spawn flag grants Super on entry and on every respawn (the Clockmaker's room 3,
   * whose flag makes Pip big). Off by default, so every shipped level keeps its midpoint flag.
   */
  readonly superSpawn?: boolean
  /**
   * The column of the flag that grants Super, for a level whose first flag past its middle is a pure respawn
   * (1-3). Absent, it is that first flag. A column without a flag is an authoring mistake and throws.
   */
  readonly superFlagCol?: number
  /**
   * Echo switches placed by cell instead of by an `s` tile, for a switch that shares its cell with something
   * else: a Mirror-Slime whose home is the plate. Each works exactly like an `s`, over its own width. Absent on
   * every shipped level.
   */
  readonly plates?: readonly PlateSpec[]
  /**
   * World 5's smooth bobs (5-3 step 3): the pivot cells whose bob throws Pip but lets Echoes pass
   * through — no carry, no drop points. Absent on every other level, where every bob carries.
   */
  readonly smoothPendulums?: readonly PendulumCell[]
  /**
   * World 5's Echo limit per room: how many Echoes may be placed in one room. A room is the stretch
   * between two checkpoints (or the level start and the first, or the last and the goal); passing a
   * checkpoint starts the next room with the full count again. When the count is spent and no Echo is
   * alive, the room restarts at once with all Echoes (a death does the same). Absent leaves every
   * shipped level exactly as it was: no count, no refusal, no restart.
   */
  readonly echoLimit?: number
  /**
   * World 5's Echo supply per room: one entry per room in level order. Each entry gives the room's
   * Echo count (or null for no limit), the sign's picture, the sign's tile and the tile boxes where
   * the room counts as won. With this rule the room restarts only when its supply is spent, no Echo
   * is alive and Pip stands grounded outside a won place — after `RESTART_GRACE_F` frames. A level
   * must not declare both this and `echoLimit`.
   */
  readonly echoRooms?: readonly EchoRoomRule[]
  /**
   * The whole ghost presses a gear: the plank and the body standing on it, as in a level with `echoRooms` but without
   * that rule's lamps and counts. Without it a ghost can cover a gear in the picture while its plank hangs just under
   * it, and nothing happens. Absent keeps the plank alone.
   */
  readonly wholeGhostPresses?: boolean
  /**
   * The run key picks a momentum Echo's speed (see `echoSpeed`): held, it keeps Pip's speed; not held,
   * it moves at a walk at most. Only read together with `momentumEcho`, which alone keeps Pip's speed.
   */
  readonly echoByRunKey?: boolean
  /**
   * A Hook-Gull hovering at its place guards it: touching it hurts and knocks Pip down, off a net too, and it
   * cannot be stomped. The knock is not stopped by the frames of invincibility, so a hit is no way past it.
   * Off by default.
   */
  readonly gullGuards?: boolean
  /** The raised Royal Beetle's waiting box 2 px wider on each side (`beetleWaitWide`). Off by default. */
  readonly beetleWaitWide?: boolean
  /**
   * Switch-and-gate pairs, by column, that get the plate's cable, one white flash and the `gate-shut`
   * sound when the gate shuts (B-1's gear 171 and gate 178): a gear that is not a wide plate holds its
   * gate the same way. Declared pairs only; every other gear keeps the plain door click.
   */
  readonly gateCues?: readonly GateCue[]
  /**
   * A refused Echo press on the ground beside a full wall is the wall's doing, not the floor's: the
   * reason is `'wall'`, the wall sign shows and no "jump then C" is raised. Beside a step a jump
   * clears, the ground stays the reason. Off by default, so every other level keeps the shipped refusal.
   */
  readonly wallSignOnGround?: boolean
  /**
   * A shut Echo gate refuses a new Echo the way a wall does: a placement whose Echo box overlaps a
   * shut switch door is refused with reason `'wall'` and the overlap as its part (B-4), so the belt
   * cannot carry him through a shut gate. Placing only: movement, the warp and every other rule are
   * untouched. Off by default, so every other level keeps the shipped placement.
   */
  readonly shutGateRefusesEcho?: boolean
  /**
   * A latching door that shares its switch with a door to its right stays open only while the player
   * is not fully past that later door: the pair changes together (B-4 step 5's gates 143 and 145).
   * Off by default, so 5-1's latched gate keeps its latch.
   */
  readonly pairedLatch?: boolean
  /**
   * In a one-tile mouth between two stone shoulders (a gear hole) a grounded Echo press says NO ROOM
   * and flashes the two ends that stick into the shoulders, instead of JUMP THEN C (B-4). Display
   * only: the placement is refused either way, and only the reason and the wall sign change. Off by
   * default, so every other level keeps the shipped refusal.
   */
  readonly gearHoleNoRoom?: boolean
  /**
   * A shut Echo door that stands on a floor pushes a Pip below that floor out of the door's column
   * to its left (5-4 step 4: the stream under the gate), so he is never left inside the shut gate
   * and can walk back. Off by default, so every other level's doors are untouched.
   */
  readonly shutGatePush?: boolean
  /**
   * The lamp hint (5-4): after a wasted ghost the room's lamp holds its ghost again, and a player who
   * makes no progress for `LAMP_HINT_F` frames is shown the way back (`sim.lampHint`). Opt-in, so
   * shipped 5-1 and 5-2 lamps never show it.
   */
  readonly lampHint?: boolean
  /** The level's moving cargo (`src/game/cargo.ts`). Absent on every level without any. */
  readonly cargo?: readonly CargoSpec[]
  /**
   * A boss this level carries, or absent for every level without one. The sim asks the hook to
   * advance, to report contact and to reset on a death; it knows nothing about what the boss is, so
   * the game layer keeps no dependency on `src/boss/` and a bossless level pays nothing.
   */
  readonly boss?: BossHook
}

/** Where a boss has Pip while it carries him: his left edge and his feet. */
export interface BossCarry {
  readonly x: number
  readonly feet: number
}

/**
 * An Echo as a boss sees it: the collision box plus the horizontal speed a momentum Echo carries. The
 * speed is optional because world 1's Echo never moves, so a boss that keys on it (the Ferrier) reads
 * `0` for a static Echo and refuses the hit.
 */
export interface BossEcho extends Box {
  readonly vx?: number
  /** Frames of life left, as the live Echo carries it. */
  readonly life?: number
}

/**
 * A boss's hook into the fixed step. Implemented by `src/boss/fists-field.ts` over the Clockwork
 * Baron, `src/boss/ferry-field.ts` over the Ferrier and `src/boss/ox-field.ts` over the Stormwright's
 * ox; the sim only ever calls these verbs, plus `status` for a reader that needs to see the fight.
 */
/** The part of the Echo's box that would lie where the boss lets none be left, or null. It allocates: ask it once per press. */
const BOSS_SOLIDS: Box[] = []

/**
 * The boss's solids this frame (its `solidsFor`: barriers, posts, roofs) for the Echo placement check,
 * the same rule as the map's tiles. One scratch list, read synchronously.
 */
export function bossSolidsInto(sim: SimState): readonly Box[] {
  BOSS_SOLIDS.length = 0
  sim.boss?.solidsFor?.(sim.player, BOSS_SOLIDS)
  // B-4: a shut Echo gate is a wall to a new Echo, so the belt cannot carry him through it.
  if (sim.rules.shutGateRefusesEcho === true) {
    for (let i = 0; i < sim.switches.doors.length; i++) {
      const door = sim.switches.doors[i]!
      if (!door.open) BOSS_SOLIDS.push(door)
    }
  }
  return BOSS_SOLIDS
}

export function echoBarredBy(sim: SimState, player: Box): Box | null {
  const bar = sim.boss?.echoBar?.() ?? null
  if (bar === null) return null
  const box = echoBoxAt(player)
  const x = Math.max(box.x, bar.x)
  const y = Math.max(box.y, bar.y)
  const w = Math.min(box.x + box.w, bar.x + bar.w) - x
  const h = Math.min(box.y + box.h, bar.y + bar.h) - y
  return w > 0 && h > 0 ? { x, y, w, h } : null
}

export interface BossHook {
  /**
   * Advance the fight one fixed step. The live Echoes are passed because a boss may read them — the
   * FISTS fight catches one in the clap and trips the charge on one.
   */
  step(echoes: readonly BossEcho[], props: readonly Prop[]): void
  /** True when a live hazard is touching the player box. Also records the contact on the boss. */
  hits(
    px: number,
    py: number,
    pw: number,
    ph: number,
    echoes?: readonly BossEcho[],
    props?: readonly Prop[],
  ): boolean
  /** Restore the current phase after a death, without replaying the entrance or an intro. */
  respawn(): void
  /**
   * The player landed on the phase's weak point this frame, so the boss takes a hit. Returns true
   * only when damage actually landed (not while invulnerable, not from a ground-bound player), so the
   * caller can bounce him off the boss exactly when it counted.
   */
  strike(
    px: number,
    py: number,
    pw: number,
    ph: number,
    falling: boolean,
    echoes: readonly BossEcho[],
    props: readonly Prop[],
  ): boolean
  /**
   * Asked only after `strike` returned false: a landing that was not a hit may still push Pip off
   * (the FISTS CLANG and CLONK). Returns the velocity to give him, or null for nothing. Optional, so
   * every boss without it behaves exactly as before and no recorded run changes.
   */
  bump?(
    px: number,
    py: number,
    pw: number,
    ph: number,
    falling: boolean,
    echoes: readonly BossEcho[],
    props: readonly Prop[],
  ): BossBump | null
  /**
   * Called first in every step, before the cargo moves. The boss may send a ship of its own to another
   * berth, and it may carry Pip: while it returns a place, he is there, nothing hurts him, no key counts, and
   * his Echoes and his mount are gone (the ferry's steam flight). Null leaves the step as it is.
   */
  steer?(cargo: CargoField, player: PlayerState): BossCarry | null
  /** Add the boss's solid parts that block Pip where he is this frame to his solids: a wall is a wall, not a push. */
  solidsFor?(player: PlayerState, out: Box[]): void
  /**
   * A boss whose solid has just closed on Pip moves him out (the Clockmaker's shutter puts a Pip inside
   * its column through to the key's side, never stuck and never hurt). Absent on every other boss.
   */
  pushOut?(player: PlayerState, map: TileMap, solids: readonly Box[]): void
  /** True where Pip can never win from and only a blow would send him back (room 4's floor before the shutter).
   *  The sim asks when he has no ghost left: with the invincible assist it restarts the room; without it, if
   *  the lamp is home, it hands the lamp's ghost back to him. */
  stranded?(player: PlayerState): boolean
  /**
   * Put the fight where a debug spawn starts it before any step runs, so a `&freeze=1` still shows the
   * round's berth and evening instead of the first one. Optional, so no other boss changes.
   */
  prime?(cargo: CargoField, playerX: number): void
  /** A fight of its own for a copied sim, in the same state. A boss without it is shared by the copies. */
  copy?(): BossHook
  /** What of the fight decides the next steps, for the solver's state key. */
  key?(): string
  /**
   * FISTS: the one-way top the fight adds to this frame's platforms (round 2's near fist while it
   * holds the caught Echo). Pushed into the sim's platform list before the player's step. Optional,
   * so no other boss and no recorded run changes.
   */
  solidTops?(out: Box[]): void
  /** A read-only view of the fight, for the debug overlay and the browser check. */
  status(): BossStatus
  /**
   * The Stormwright: clear the one-step record of a killing blow. The shell holds the world on the
   * death, so no step clears it; the first held tick does, and the blow's picture is gone while the
   * death pose and the hold stay. Optional: a boss without the record has nothing to clear.
   */
  clearImpact?(): void
  /**
   * True once the fight is won — the 9th hit landed. The sim ends the level on this, so the boss's
   * completion is the level's completion rather than a walk to the goal tile behind it.
   */
  defeated(): boolean
  /**
   * True when the goal tile does nothing until `defeated()`: the level ends on the last hit and on
   * nothing else. A boss without it leaves the goal tile open, as before.
   */
  readonly sealsGoal?: boolean
  /**
   * Jump the fight to a phase, for the debug capture (`?phase=`). The fixed step never calls it, so
   * a boss that does not implement it is a boss whose phase can only be reached by playing.
   */
  setPhase?(index: number): void
  /**
   * FISTS: the shell holds the fight while the entrance plays and advances it with this verb, one
   * call per fixed step. `skip` ends it at once (any key). A boss without it has no entrance.
   */
  entranceStep?(skip: boolean): void
  /** FISTS: the Echo key was pressed on the floor and left nothing: its hint shows the jump. Presentation only. */
  echoRefusedOnFloor?(): void
  /** FISTS: start the short clear ending after the winning hit. */
  beginEnding?(): void
  /** FISTS: advance the clear ending one fixed step; true while it still shows. `skip` shortens it (a new key). */
  stepEnding?(skip?: boolean): boolean
  /** Where Pip is in that ending, for a boss that carries him in it, and whether he cheers. FISTS has him walk by himself. */
  endingPip?(): (BossCarry & { readonly cheers: boolean }) | null
  /** FISTS: the player's reduced-motion setting — no tremble, no turning key. */
  setReducedMotion?(on: boolean): void
  /**
   * True when the level's goal flag must not be drawn (FISTS: the goal tile sits in the sky and the
   * pole would hang half in view at the ceiling). The drawing only; the tile still exists.
   */
  readonly hidesGoal?: boolean
  /**
   * The fan clock the boss owns (the Stormwright's wind: 120 f right, 30 still, 120 left, 30 still).
   * The sim's forces and the drawn wind read it through `fanDirection`; a boss without one leaves
   * every fan on the level clock, `FAN_CLOCK`, exactly as before.
   */
  readonly fanClock?: FanClock
  /**
   * The pendulum clock the boss owns (the Clockmaker's room 3: its bob runs on the room's cycle plus a
   * phase, reset with the cycle on a death). Absent leaves every pendulum on the level clock, `sim.frames`.
   */
  readonly pendulumClock?: { frame: number }
  /**
   * True when the boss lets the pendulum throw Pip this frame (the Clockmaker's room 3: only in its
   * explicit attack windows, never while the key is out). Absent or undefined lets every pendulum
   * throw as it always has.
   */
  pendulumBlow?(): boolean
  /**
   * What the boss changes about the level's forces this frame (the Stormwright's round 2 belts that
   * turn round and stop). Absent on every other boss, so no level's forces change.
   */
  readonly forceControl?: ForceControl
  /**
   * Asked right after `strike` returned true: the velocity the hit gives Pip instead of the plain
   * stomp bounce (the Stormwright throws him towards the middle in round 2). Optional, so every boss
   * without it keeps the bounce.
   */
  strikeBump?(px: number, py: number, pw: number, ph: number): BossBump | null
  /** A line in level px that the view keeps in the picture however high Pip jumps: the ferry's deck. */
  readonly keepsInView?: number
  /**
   * A boss that moves a wall himself (the Prism Keeper) advances that wall here, in the wall phase:
   * before the warp and before Pip's own step, so neither ends up inside it. Optional, so every boss
   * without one and every recorded run is unchanged.
   */
  stepWall?(px: number, py: number, pw: number, ph: number, echoes?: readonly BossEcho[]): void
  /**
   * The wall the boss moves himself this frame, or absent. It is pushed and solid to Pip exactly as a
   * level's moving wall is, and refused to the warp.
   */
  readonly wall?: BossWall
  /**
   * More walls the boss moves himself this frame (the Prism Keeper's two cage walls). Each is stepped
   * and refused to the warp exactly as `wall` is. Optional, so no other boss changes.
   */
  readonly walls?: readonly BossWall[]
  /**
   * Asked right after `strike` returned true: the velocity the hit gives Pip instead of the plain
   * stomp bounce (the Prism Keeper's throw over his head). Optional, so every boss without it keeps
   * the bounce.
   */
  strikeBump?(px: number, py: number, pw: number, ph: number): BossBump | null
  /**
   * Asked when `hits` returned true this frame: true when this hit costs nothing (the Prism Keeper's
   * first blow on Pip in round 2's cage — he is thrown and blinks, loses no tier and does not die).
   * Optional, so every boss without it keeps the plain hit.
   */
  freeHit?(px: number, py: number, pw: number, ph: number): boolean
  /**
   * Told at the end of each step what the Echo key can do now: `warpReady`, true with no Echo out or when a
   * warp to it would be accepted, and `chargeReady`, true while the air charge can leave an Echo.
   */
  echoKey?(warpReady: boolean, chargeReady: boolean): void
  /** Where no Echo can be left now, as if it were rock, or null. Read on the press. */
  echoBar?(): Box | null
  /**
   * The HOLD C label in a cage the boss has shut around Pip: true when a hold begun now warps him out of it,
   * false when it does not, null while he is in none (then the warp's own first hint decides).
   */
  cageHint?(): boolean | null
  /**
   * True on the frame the boss has just begun a round that ends every live Echo (the Prism Keeper's round 3:
   * a ghost left over the dome from round 2 would make the warp itself the hit). Asked once after the step's
   * boss calls; true clears the live Echoes. Optional, so every boss without it changes nothing.
   */
  endsEchoes?(): boolean
}

/** A wall a boss moves himself: the same shape a level's moving wall has, for the same push. */
export interface BossWall {
  /** The left edge this frame. */
  x: number
  /** The left edge last frame, for the push the wall gives the player. */
  prevX: number
  /** The collision box of this frame, reused so the per-frame path allocates nothing. */
  readonly box: { x: number; y: number; w: number; h: number }
  /** Nonzero on the frame the wall grows into place: the side (+1 right, -1 left) Pip is pushed out to. */
  grew: -1 | 0 | 1
}

/** KEEPER: round 3's dial, shutter and wire as the drawing reads them. */
export interface KeeperClockView {
  readonly dial: { readonly x: number; readonly y: number; readonly w: number; readonly h: number }
  /** Frames the shutter stays open from now, 0 while it is shut. */
  readonly left: number
  /** The full time it stays open after a touch. */
  readonly total: number
  /** The wire from the shutter's middle (x0, y0) to the dial's middle (x1, y1). */
  readonly wire: { readonly x0: number; readonly y0: number; readonly x1: number; readonly y1: number }
  /** Progress (0..1) of the light that runs from the dome to the dial when the shutter first closes, or -1. */
  readonly pulse: number
  /** The shutter's box over the dome. */
  readonly shutter: { readonly x: number; readonly y: number; readonly w: number; readonly h: number }
  /** Lamps lit on the shutter: one for each second it stays open. */
  readonly lamps: number
  readonly shut: boolean
  /**
   * True while the dial is armed and waits for Pip's touch: the drawing pulses it brightly and shows
   * its clock face clearly. False while he stands on it or the shutter is open from a touch.
   */
  readonly armed: boolean
}

/** The velocity a boss's `bump` gives Pip when a landing is pushed off instead of hurting him. */
export interface BossBump {
  readonly vx: number
  readonly vy: number
}

/** One sprite a boss wants drawn this frame, in level px — the same shape the debug fixture uses. */
export interface BossSprite {
  /** A catalogue animation name. */
  readonly name: string
  readonly x: number
  readonly y: number
  readonly w: number
  readonly h: number
  /** Frame index into the animation, 0 when absent. */
  readonly frame?: number
  /** True to draw the frame mirrored (the FISTS right fist and its thumb). */
  readonly flip?: boolean
  /** For a sprite drawn between two points (a FISTS chain arm): the other end, in level px. */
  readonly ax?: number
  readonly ay?: number
  /** How far it moved in the last step, for one drawn between two steps as the deck under it is. */
  readonly dx?: number
  /** True to draw it behind the level: a ferry on her way past a wall. */
  readonly behind?: boolean
  /** True to draw it in the last pass, over Pip and the effects: the Keeper's red arrow above the dome. */
  readonly front?: boolean
  /** How opaque it is drawn, 1 when absent (the FISTS board fades while he lies in front of it). */
  readonly alpha?: number
}

/**
 * What the drawing of the Prism Keeper needs to know of a frame, for `src/render/keeper-draw.ts`. One object,
 * written anew each time; nothing of the fight reads it.
 */
export interface KeeperLook {
  /** The stage of the fight he is in, and the frames he has been in it. */
  readonly phase: string
  readonly t: number
  readonly round: number
  /** Hits landed in the whole fight. */
  readonly hits: number
  /** Which way he faces, and the left edge of his 56 x 88 box. */
  readonly dir: -1 | 1
  readonly bodyX: number
  /** Frames since the claw went up, since he knocked, since the last hit, and since a wrong landing: -1 for never. */
  readonly strike: number
  readonly knock: number
  readonly hurt: number
  readonly bump: number
  /** He looks over his shoulder at Pip; he is impatient with a ghost that cannot serve. */
  readonly over: boolean
  readonly impatient: boolean
  /** Pip's middle this frame, for the eyes that follow him while the ring is driven. */
  readonly pipX: number
  /** What is over the light on his back. */
  readonly dome: 'lit' | 'dark' | 'shut' | 'cracked' | 'gone'
  /** Seconds left on the open shutter, a lamp for each, or -1 in a round that has none. */
  readonly lamps: number
  /** The wall he pushes: whether it stands, and its left edge. */
  readonly wall: boolean
  readonly wallX: number
  /** How high the two walls of the cage stand, 0 for none; they stand 24 px either side of `hammerX`. */
  readonly cage: number
  /** Where the hammer hangs, its middle and its upper edge, and whether it is there. */
  readonly hammer: boolean
  readonly hammerX: number
  readonly hammerY: number
  /**
   * Frames since the hammer began to fall on a cage that has nobody in it any more, or -1, and the left edge of the
   * box he will stand in when it is stuck: he is on his way there before the blow lands.
   */
  readonly dive: number
  readonly diveX: number
  /** Frames into the end, or -1. */
  readonly ending: number
  /** Frames into his entrance, or -1 while it is not playing. */
  readonly entrance: number
}

/**
 * What a boss reports about itself. Every field advances with the fixed step, so a reader that sees
 * the same values twice is looking at a fight that is not running.
 */
export interface BossStatus {
  /** Index into the phase table; reaches its length once the fight is won. */
  readonly phase: number
  readonly hp: number
  readonly telegraph: string | null
  readonly frames: number
  readonly hitsLanded: number
  readonly damageTaken: number
  /** True while a boss's intro stage is still open; false on every boss that has none. */
  readonly intro: boolean
  /**
   * The sprites the boss draws this frame, or absent when it draws nothing. The boss owns what it
   * looks like and where it is; the renderer and the readability check only place the boxes, so a
   * boss that moves needs no renderer change and cannot drift out of step with its own fight.
   */
  readonly sprites?: readonly BossSprite[]
  /** Frames of hit-invulnerability left: the renderer flashes the hit pose while it runs. */
  readonly invulnFrames: number
  /** Which window the current attack is in, or null between attacks. */
  readonly window: 'windup' | 'active' | 'recovery' | null
  /** FISTS: landings on the dark lamp. Absent on every other boss. */
  readonly clangs?: number
  /** FISTS: falls into the torso, head or hat. Absent on every other boss. */
  readonly clonks?: number
  /** FISTS: why the last clang or clonk happened, or null before the first. */
  readonly lastBump?: 'lamp-dark' | 'body' | 'clap-echo' | 'charge-echo' | null
  /** FISTS: the entrance is still playing; the shell holds the fight until it ends. */
  readonly entrance?: boolean
  /** FISTS: frames into the entrance, 0 while it has not started or after it ended. */
  readonly entranceFrame?: number
  /** FISTS: frames into the clear ending, -1 when it is not playing. */
  readonly endingFrame?: number
  /** FISTS: the lamp is lit, so a landing on it is a hit. Absent on every other boss. */
  readonly lampLit?: boolean
  /** FISTS: his middle x, which round 3 moves, and the stamps and steps he has made so far. */
  readonly bossX?: number
  readonly steps?: number
  /** FISTS: how often a clap has been announced so far, also when a new Echo started it over. */
  readonly claps?: number
  /** KEEPER: knocks on his wall — the first push's free warning that Pip stood in the corner. */
  readonly knocks?: number
  /** KEEPER: round 2's ring follows with no ghost out and C can leave one: the bubble shows the ghost sign and JUMP THEN C. */
  readonly ghostHint?: boolean
  /** KEEPER: round 3's dial, shutter and wire, for the drawing. Absent on every other boss. */
  readonly keeperClock?: KeeperClockView
  /** KEEPER: how he looks this frame, for the drawing. Absent on every other boss. */
  readonly keeperLook?: KeeperLook
  /** KEEPER: round 3's events, each counted once: dial rung, pull, wall stopped, shutter closed. */
  readonly dialRings?: number
  readonly clockAnnounces?: number
  readonly wallStops?: number
  readonly shutterCloses?: number
  /** The style of the clear ending a boss with `stepEnding` plays: FISTS when absent. */
  readonly endingKind?: 'fists' | 'keeper'
  /** KEEPER: each round-2 event counted once, for the sounds that follow them. */
  readonly rings?: number
  readonly cages?: number
  readonly hammers?: number
  readonly stucks?: number
  readonly bursts?: number
  readonly scratches?: number
  readonly rounds?: number
  /** True when the boss raises its own hit cue (FISTS); the shell then skips the Baron's `baron-hit`. */
  readonly ownHitSound?: boolean
  /** Where the sparks and dust of the latest cue belong, for a boss that moves about; the Baron's middle when absent. */
  readonly cueX?: number
  readonly cueY?: number
  /** How far a golden evening has come, 0 to 1, in a level whose kit paints one. */
  readonly dusk?: number
  /** An x in level px that the view keeps in the picture to Pip's right this frame: the end of the boss's face. */
  readonly viewRight?: number
  /**
   * The sound this very frame begins with, for a boss that names its own (the ferry): null on a frame without
   * one. Absent, the sound watcher reads the FISTS stages instead.
   */
  readonly cue?: SoundEvent | null
  /** An entrance far from Pip: the x the view is centred on, and how far it is over there, 0 (at Pip) to 1. */
  readonly viewAt?: number
  readonly viewShare?: number
  /** True while the boss carries Pip and no key counts (the ferry's steam flight). */
  readonly carrying?: boolean
  /** The catalogue name of the ribbon the entrance hangs up; the Baron's when absent. */
  readonly ribbon?: string
  /** The Stormwright's wind fight in plain shapes: generators, lids, lever, lamps and face. Absent on every other boss. */
  readonly ox?: OxView
  /** The Clockmaker's joined fight in plain shapes: figure, chest dial, key, tool, warnings and outline. Absent on every other boss. */
  readonly clockmaker?: ClockmakerDraw
  /** The fan clock a boss owns, for the drawn wind; absent is the level clock, `FAN_CLOCK`. */
  readonly fanClock?: FanClock
}

/** No rules: the shipped behaviour every level and the autopilot expect. */
const NO_RULES: SimRules = {}

/**
 * Frames the "no Echoes left, nothing alive, cannot finish" state must hold before the room
 * restarts. Half a second: long enough to ride out the warp-arrival frames and a buffered jump, short
 * enough that a Pip who is truly out of options waits only a moment.
 */
export const RESTART_GRACE_F = 30

/**
 * Frames without progress (Pip's x within one tile of where he last moved on) before the lamp hint
 * shows, when the room's lamp holds its ghost again and no Echo is out: 3 s. A player who stands
 * still after a wasted ghost sees that the way back to the lamp is open.
 */
export const LAMP_HINT_F = 180
/** How far Pip must move on in x to reset the lamp hint's no-progress clock: one tile. */
export const LAMP_HINT_STEP_PX = 16

export interface SimState {
  readonly map: TileMap
  readonly goal: { x: number; y: number }
  /**
   * Every respawn point the level declares, in level order — the `C` tiles, left to right. A level may
   * carry more than one (rating guide criterion 3: "at least every 30–45 s of play"); each claims the
   * respawn point as Pip passes its column, and the last one claimed is where a death puts him back.
   */
  readonly checkpoints: readonly CheckpointCell[]
  /**
   * The checkpoint that arms the second half: the level's midpoint flag, the first checkpoint at or
   * past the level's midpoint. Only this one grants Super (see `superCheckpoint`), so an earlier
   * respawn point is a pure respawn — a `?` block after it still grants a Mushroom.
   */
  readonly superCheckpoint: { readonly x: number; readonly y: number } | null
  /**
   * The checkpoint the run is heading for — the next unclaimed one, or the last once all are claimed —
   * or null when the level has none. This is the one `stepSim` claims.
   */
  nextCheckpoint: CheckpointCell | null
  /** How many flags the run has claimed; the solver keys on it, so two otherwise-equal states that
   * differ in checkpoint progress are never merged. */
  nextCheckpointIndex: number
  /** The last claimed checkpoint (the level's first until one is claimed). Read by the HUD and audio. */
  checkpoint: { readonly x: number; readonly y: number } | null
  /** The tutorial sign before the Echo gap, or null. */
  readonly sign: { x: number; y: number } | null
  /** Set the first time Pip walks past the sign; the shell shows its hint once. */
  signSeen: boolean
  /** The hint stone, or null. Its `?` floats one tile above the cell it is written in. */
  readonly hintStone: { x: number; y: number } | null
  /** Set the first time Pip jumps into the hint stone's `?`; the shell shows its hint while he is near. */
  hintSeen: boolean
  /** Frames Pip has gone without moving on by a tile in the current room: the lamp hint's clock. */
  lampHintF: number
  /** Where the no-progress clock is anchored: Pip's x when he last moved on by a tile. */
  lampHintX: number
  /**
   * True once the current room's lamp has given its ghost (taken or left): the lamp hint is only for
   * the way back, never for a player who has not touched the lamp yet.
   */
  lampUsed: boolean
  /**
   * True while the lamp hint applies: the room's lamp holds its ghost again, no Echo is out, the lamp
   * has given its ghost in this room, and Pip has made no progress for `LAMP_HINT_F` frames. Drawing
   * only: the renderer lights the lamp and the shell shows the hint line; the sim never reads it.
   */
  lampHint: boolean
  /** Where a death puts Pip back: the level start until a checkpoint is touched. */
  respawn: { x: number; y: number }
  player: PlayerState
  field: EchoField
  /**
   * True on a frame whose warp was refused — the Echo's spot is blocked, or none is alive. The shell
   * raises the refusal cue from this, and it is cleared at the top of every step.
   */
  warpRefused: boolean
  /** Latched once a hold has warped, so one hold is one warp; cleared when the key comes up. */
  warpFired: boolean
  /** The Echo key is still down from the press that placed an Echo: this hold never warps. */
  placingHold: boolean
  /**
   * True on the step a press placed an Echo, cleared at the top of every step. Unlike `placingHold`
   * it is not cleared by a released key or a respawn, so the shell can log the placement even when
   * the same step killed Pip or ended the hold.
   */
  echoPlacedThisStep: boolean
  /**
   * True on the step Pip lost his speed at once faster than the grip under him could brake it — a wall
   * or a shut gate zeroed `vx`, a dead stop on an Echo, a rigging grab. The camera reads it (through the
   * shell, once per drawn frame) to glide the look-ahead to rest instead of snapping. Observation only:
   * nothing in the step reads it back, and a warp, death or room restart never reports it. Reset at the
   * top of every step.
   */
  cameraStop: boolean
  enemies: EnemyField
  powers: PowerField
  /** Nimbus, the companion mount: where it is, whether Pip rides it, and its peck timer. */
  nimbus: NimbusField
  /** Echo switches and the doors they hold open. */
  switches: SwitchField
  /**
   * The secret-switch cells, taken from the level's tiles at load. They are separate from the Echo
   * switches: a secret switch holds no door, it latches once and unlocks the secret level.
   */
  readonly secretSwitches: readonly { readonly x: number; readonly y: number }[]
  /** Set the first time Pip touches a secret switch; the shell turns it into the 1-S unlock. */
  secretSwitchTouched: boolean
  /**
   * The solid boxes handed to the player's collision: the closed doors plus the props that are solid
   * this frame — a piston while extended, a solid piece of cargo. Refilled once per step and reused every frame, so the
   * fixed step allocates nothing.
   */
  solidBoxes: Box[]
  /** The glow wells' shut gates among them. Refilled once per step, like `solidBoxes`. */
  gateBoxes: Box[]
  /**
   * The one-way tops handed to the player's collision: the Echoes plus every windmill tread where
   * it is this frame. Refilled once per step, like `solidBoxes`.
   */
  platforms: Box[]
  /**
   * The moving platforms an enemy may stand on and patrol — every windmill tread, piston head
   * and piece of cargo this frame, WITHOUT the Echoes. A Crate-Crab walks its platform, so it reads this list; an Echo
   * is a ghost Pip places, not ground, and must never let a crab walk out past its own platform.
   * Refilled once per step beside `platforms`, so the fixed step allocates nothing.
   */
  supports: Box[]
  /** One scratch box per windmill tread, built once at load: `WINDMILL_TREADS` per windmill. */
  readonly treadScratch: BoxOut[]
  /** The index into `treadScratch` of the tread Pip stands on, or -1. Read by the carry each step. */
  riding: number
  /** One scratch box per prop, built once at load, so filling `solidBoxes` allocates nothing. */
  readonly propScratch: BoxOut[]
  /** One scratch box per piston head, built once at load: the rideable one-way top it hands the step. */
  readonly pistonHeadScratch: BoxOut[]
  /**
   * Set when a piston pressed Pip into solid geometry: an extending head carried him into a ceiling,
   * or a descending head pushed him into the floor. Either direction is the crush. The damage path
   * reads it. Reset at the top of every step.
   */
  pistonPinned: boolean
  /**
   * Set on a frame an Echo placement was refused because the room's Echo supply is spent and no
   * Echo is alive: the `NO ECHOES` cue. With a live Echo still alive the press is refused silently,
   * because holding the key warps to it.
   */
  echoLimitRefused: boolean
  /**
   * Why the Echo key's press was refused this step, from the placement's own decision: the reason
   * and, for a wall, the box where the Echo would have stood and the parts in the way. Null when
   * nothing was refused. Cleared at the top of every step.
   */
  echoRefusal: EchoRefusalDetail | null
  /**
   * A refusal held back while the press may begin a warp hold (a warp is on offer): shown on the
   * release when the key is let go before the warp fires, dropped when the warp fires. Null when
   * nothing is held back.
   */
  pendingRefusal: EchoRefusalDetail | null
  /** The same for a limited room's spent supply: NO ECHOES / TOUCH THE LAMP on the release. */
  pendingLimitRefused: boolean
  /**
   * Set on the frame the midpoint flag grew a Small Pip to Super: the shell's cue says why Pip
   * grew (a late flag makes him big). Cleared at the top of every step.
   */
  flagGrew: boolean
  /**
   * True on a frame an Echo overlaps a slime-only plate (`PlateSpec.slimeOnly`): the plate answers the
   * Mirror-Slime alone and refuses the ghost. The shell raises the usual refusal bubble and sound from
   * this, held while the ghost sits on the plate; cleared at the top of every step.
   */
  plateRefused: boolean
  /** Set on any frame an Echo press was refused because the supply is spent (with or without a live Echo). */
  echoLimitBlocked: boolean
  /**
   * Consecutive frames the room has been in the "no Echoes left, nothing alive, cannot finish"
   * state. The automatic restart fires once this reaches `RESTART_GRACE_F`, so a momentary frame
   * that looks dead while Pip can still act (the warp arrival, a coyote jump about to fire) never
   * restarts the room, and a Pip who waits for ever still does.
   */
  restartHold: number
  /**
   * The Echo-free finishable regions, one per room exit (checkpoints in x order, then the goal),
   * built at load only when the level opts into `echoLimit`. The automatic room restart reads them
   * to tell "no Echoes left and cannot go on" from "no Echoes left but still able to finish".
   */
  readonly roomRegions: RoomRegions | null
  /** Pistons and windmills, whose state is a pure function of the frame. */
  props: PropField
  /** Moving cargo: one-way tops that carry whoever stands on them. */
  cargo: CargoField
  /** The index into `cargo.cargo` of the piece Pip stands on, or -1. On it his `vx` is relative to it. */
  cargoRiding: number
  /** World 4's force zones, read from the level's tiles at load. Empty on every shipped level. */
  readonly forceZones: readonly ForceZone[]
  /** World 4's timed doors, read from the level's tiles at load. Empty on every shipped level. */
  readonly timedDoors: TimedDoor[]
  /** Moving walls, read from the level's `j` runs at load. Empty on every shipped level. */
  readonly walls: MovingWall[]
  /**
   * Every dynamic solid this frame, including one the player's own collision has stepped aside for
   * (a shut door he overlaps, a rod that has engulfed him, a wall pushing him). The warp reads this
   * list, so a closed door, wall or shutter always refuses a warp into it. Refilled once per step.
   */
  readonly warpSolids: Box[]
  /**
   * The boxes in `warpSolids` that do not refuse a warp whose Echo platform only touches them: a
   * glow well's shut gates and a closed Echo or timed door. Pip's
   * arrival box is still checked against them, so he never lands inside one.
   */
  readonly warpWalls: Box[]
  /** One per piston: its head as the warp sees it. Refilled once per step. */
  readonly pistonHeads: PistonHead[]
  /** Echoes left in the current room. Only meaningful when `rules.echoLimit` or `rules.echoRooms` is set. */
  echoesLeft: number
  /** The current room's index (0 = level start to the first checkpoint). Used with `rules.echoRooms`. */
  echoRoom: number
  /**
   * The first ghost lamp's state in a room that has one (kept in step with `lampGhosts[0]`): home in
   * the lamp, carried by Pip, or out as the Echo he left. A room without a lamp keeps `home` and never
   * reads it.
   */
  lampGhost: 'home' | 'carried' | 'out'
  /**
   * One state per lamp of the current room, in its lamp order (one ghost each): the smallest
   * extension of the one-ghost state — a one-lamp room is a list of one, and `lampGhost` is its
   * first entry.
   */
  lampGhosts: ('home' | 'carried' | 'out')[]
  /**
   * One per lamp, in the same order: true once Pip has been clear of that lamp since he left its
   * Echo. A dark lamp touched while its ghost is out ends that Echo at once and he carries the ghost
   * again — but only after this is set, so an Echo left beside the lamp is not taken back in the same
   * breath. `lampClear` is its first entry, kept in step like `lampGhost`.
   */
  lampClears: boolean[]
  /**
   * True once Pip has been clear of the first lamp since he left the Echo (`lampClears[0]`).
   * A dark lamp touched while the ghost is out ends the Echo at once and he carries the ghost again.
   */
  lampClear: boolean
  /** The Echo each lamp of the current room gave when it went out, or null: the take-back ends that one. */
  lampEchoes: (Echo | null)[]
  /** Frames left on the just-spent lamp's flash, for the renderer's lamp animation. */
  echoLampFlashF: number
  /** Frames since the last room restart's relight animation began, -1 when not animating. */
  echoRelightF: number
  /** Rooms restarted because the Echo supply ran out — the tally of failed limited rooms. */
  roomRestarts: number
  /** The level's Relic Coins, read from its tiles at load; `collected` is the count gathered so far. */
  readonly relicCoins: RelicCoinField
  /** The level's glow wells, each tied to one of the coins above. Empty on every shipped level. */
  readonly wells: readonly GlowWell[]
  /** Set when a force hit Pip this frame — a saw blade's cutting edge. Reset at the top of every step. */
  forceHit: boolean
  /** Pip's tier: Small dies to a hit, Super drops to Small. */
  power: PowerTier
  /** Frames of invincibility left. A hit during this window is ignored. */
  invuln: number
  /** ? blocks already emptied, keyed "col,row" so the renderer can draw them flat. */
  readonly usedBlocks: Set<string>
  goalReached: boolean
  /** Fixed steps since the run began. The tally shows it as a time; a death does not reset it. */
  frames: number
  /** Deaths this run — the tally shows it, and a test asserts the respawn happened. */
  deaths: number
  /**
   * How the most recent death happened, for the opt-in recorder. Observation only: nothing reads it
   * back into the step, so it changes no physics and the golden replay is unaffected.
   */
  lastDeath: DeathCause | null
  /** Consecutive stomps without landing. Resets on any landing, including on an Echo. */
  combo: number
  /**
   * The assists this run plays with. Passed in at creation and read by the damage path and the echo
   * rules; nothing here reads storage, so the simulation stays pure.
   */
  assists: Assists
  /** The run's opt-in rules (see `SimRules`). Off by default. */
  readonly rules: SimRules
  score: number
  /**
   * The enemies stomped in the last step — the renderer's squash and hit-stop read it. The same
   * reused array every step (the per-frame path allocates nothing); valid until the next step.
   */
  stomped: readonly Enemy[]
  /** The level's boss, or null. Read by the step's damage path and by a death's respawn. */
  readonly boss: BossHook | null
  /** World 5's pendulums, by their `o`/`O` pivot cells at load, left to right. Empty on every other level. */
  readonly pendulums: readonly Pendulum[]
  /** True while Pip is rising from a pendulum's throw: keys do nothing, the Echo key works. */
  thrown: boolean
  /** Frames until a pendulum may blow Pip again: 40 after a blow, 40 after a warp. */
  blowCooldownF: number
  /**
   * Observation only: frames left on the air-touch cue after a bob touched an airborne Pip (0 when
   * none). An airborne Pip is pushed sideways and never lifted; drawing, text and sound read this,
   * no rule reads it.
   */
  pendulumPassF: number
  /** Where the bob was when it touched an airborne Pip (its centre), for the cue's spot. */
  pendulumPassX: number
  pendulumPassY: number
  /** The way the bob was going at an airborne touch (-1 left, 1 right): the way Pip is pushed. */
  pendulumPassDir: number
}

/** Frames the air-touch cue lasts after a bob touches an airborne Pip (a third of a second). */
export const PENDULUM_PASS_F = 18

/** No stomps yet: the value before the first step. */
const NO_STOMPS: readonly Enemy[] = []

/**
 * The score a stomp chain is worth. The first stomp is 100 and each further one doubles, capped at
 * 1000 — the spec's 100, 200, 400, 800, 1000… sequence.
 */
export function comboValue(chain: number): number {
  if (chain <= 0) return 0
  return Math.min(100 * 2 ** (chain - 1), 1000)
}

/**
 * One shared player box, filled per use. The per-frame path is under a zero-allocation budget, and
 * every caller consumes it immediately, before the next `playerBox` call overwrites it.
 */
const PLAYER_BOX = { x: 0, y: 0, w: PLAYER_W, h: PLAYER_H }

function playerBox(p: PlayerState): Box {
  PLAYER_BOX.x = p.x
  PLAYER_BOX.y = p.y
  PLAYER_BOX.h = p.h
  return PLAYER_BOX
}

function overlapsTile(p: PlayerState, tile: { x: number; y: number }): boolean {
  return overlapsCell(p, tile.x, tile.y)
}

/**
 * True when the player's box overlaps the tile's column in x, at any height. The checkpoint claims on
 * this rather than on `overlapsCell`: a player who jumps over the flag or passes on a lower route
 * still passes the respawn they can see, so it must claim (operator decision 2026-11-29).
 */
function overlapsColumn(p: PlayerState, tile: { x: number }): boolean {
  return p.x + PLAYER_W > tile.x && p.x < tile.x + TILE
}

/**
 * True when the player claims this checkpoint. A plain one claims on its column at any height. One
 * marked `atHeight` also needs his feet on the flag's floor or anywhere above it: flying over it still
 * claims it, however high, and a route underneath never does. Under a roof the flag's room ends there: a
 * route on the storey above does not claim it either.
 */
export function claimsCheckpoint(p: PlayerState, checkpoint: CheckpointCell): boolean {
  if (!overlapsColumn(p, checkpoint)) return false
  if (!checkpoint.atHeight) return true
  const feet = p.y + p.h
  return feet <= checkpoint.y + TILE + EPS && feet > checkpoint.ceiling + EPS
}

/** True when the player's box overlaps the tile at (x, y). Allocation-free, for the fixed step. */
function overlapsCell(p: PlayerState, x: number, y: number): boolean {
  return p.x + PLAYER_W > x && p.x < x + TILE && p.y + p.h > y && p.y < y + TILE
}

/**
 * The goal flag is taller than its tile: it is drawn two tiles up, and the second jump off an Echo
 * lands a player high enough to sail over a single-tile trigger. Matching the drawn shape is what
 * makes "touch the flag" mean what it looks like.
 */
function overlapsGoal(p: PlayerState, goal: { x: number; y: number }): boolean {
  return (
    p.x + PLAYER_W > goal.x &&
    p.x < goal.x + TILE &&
    p.y + p.h > goal.y - 2 * TILE &&
    p.y < goal.y + TILE
  )
}

function blockKey(col: number, row: number): string {
  return `${col},${row}`
}

/**
 * How far a piston's head can rise before it meets solid terrain: the distance from its rest top to
 * the bottom of the nearest solid tile in its own column, capped at the full stroke. Read once at
 * level load — the terrain does not move — and stored on the prop, so the drawn body, the collision
 * box and the autopilot all see the same clipped stroke.
 *
 * Only tiles clip a rod at load. A closed door is not terrain, so a rod passes through it; an Echo's
 * one-way top is not terrain either, but it *does* stop the stroke — per frame, not at load — because
 * the player places it (D4, `updatePistonStops`).
 */
function pistonClearance(map: TileMap, p: Prop): number {
  const c0 = Math.floor(p.x / TILE)
  const c1 = Math.floor((p.x + p.w - EPS) / TILE)
  for (let row = Math.floor((p.y - 1) / TILE); row >= 0; row--) {
    const clearance = p.y - (row + 1) * TILE
    if (clearance >= PISTON_EXTEND_PX) return PISTON_EXTEND_PX
    for (let col = c0; col <= c1; col++) {
      if (isSolid(tileAt(map, col, row))) return Math.max(0, clearance)
    }
  }
  return PISTON_EXTEND_PX
}

/**
 * Give every rod this frame's stop: the terrain clearance from load, narrowed by any Echo platform
 * above its head. A rod rising under an Echo stops at the Echo's underside instead of passing through
 * it (D4) — the Echo is the one one-way top that holds a rod, because it is the one the player
 * deliberately places in the stroke. Looked up again every step, so an Echo that goes — it expires, a
 * saw cuts it, a warp uses it up — releases the rod, which then rises at its own speed from where it
 * was held (`stepPistonStop`).
 */
function updatePistonStops(sim: SimState): void {
  const echoes = sim.field.echoes
  for (const prop of sim.props.props) {
    if (prop.kind !== 'piston') continue
    stepPistonStop(prop, sim.frames, echoes, EPS)
  }
}

/**
 * Build the state for a level. Throws when the level has no spawn or no goal tile — a silent
 * fallback spawn would present an authoring mistake as a physics bug.
 */
export function createSim(map: TileMap, assists: Assists = NO_ASSISTS, rules: SimRules = NO_RULES): SimState {
  const spawn = findTile(map, SPAWN)
  if (spawn === null) throw new Error('level has no spawn tile')
  const goal = findTile(map, GOAL)
  if (goal === null) throw new Error('level has no goal tile')

  const enemies = createEnemyField()
  for (const spawnPoint of findEnemySpawns(map)) {
    enemies.enemies.push(createEnemy(spawnPoint.kind, spawnPoint.x, spawnPoint.y))
  }

  const switches = createSwitchField()
  for (const spawnPoint of findSwitchSpawns(map)) {
    switches.switches.push(createSwitch(spawnPoint.x, spawnPoint.y))
  }
  for (const spec of rules.plates ?? []) {
    // An `s` in one of its cells is that switch already, and so is the same place named twice. A
    // slime-only spec on an `s` tile's cell makes that switch slime-only (5-4 step 3's plate).
    const plate = createPlate(spec)
    const existing = switches.switches.find((sw) => sw.y === plate.y && sw.x < plate.x + plate.w && sw.x + sw.w > plate.x)
    if (existing === undefined) switches.switches.push(plate)
    else if (spec.slimeOnly === true) existing.slimeOnly = true
  }
  if (rules.wholeGhostPresses === true) for (const sw of switches.switches) sw.wholeGhost = true
  for (const spawnPoint of findDoorSpawns(map)) {
    switches.doors.push(createDoor(spawnPoint.x, spawnPoint.y))
  }
  // Latching doors are the same 3-tile box; the only difference is the flag `stepSwitches` reads.
  for (const spawnPoint of findLatchedDoorSpawns(map)) {
    switches.doors.push(createDoor(spawnPoint.x, spawnPoint.y, DOOR_W, DOOR_H, true))
  }

  // The secret switches are their own list: they do not hold a door, they latch once and open a
  // branch of the map.
  const secretSwitches = findSecretSwitchSpawns(map)

  // A level carries at most one Nimbus: the first spawn wins, so an accidental second one does not
  // silently replace the mount the level meant.
  const nimbus = createNimbusField()
  const nimbusSpawns = findNimbusSpawns(map)
  if (nimbusSpawns.length > 0) nimbus.nimbus = createNimbus(nimbusSpawns[0].x, nimbusSpawns[0].y)

  const props = createPropField(findPistonSpawns(map), findWindmillSpawns(map))
  // Clip each rod's stroke to the terrain above it, once: a head that would enter a ceiling stops at
  // it, so the crush corridor is a real pinch instead of a rod passing through solid tiles.
  for (const prop of props.props) {
    if (prop.kind === 'piston') prop.clearance = pistonClearance(map, prop)
  }

  // The respawn points, in level order: sorted by x, the claim order the player experiences.
  const checkpoints = findCheckpoints(map)
  // The Royal Chasers' floors (level 5-2 § 5 rule 2) and the room that holds each start cell
  // (rule 3), found once at load: a run of solid tiles (and a lift resting flush with the floor) up
  // to the first wall, edge or one-tile step, and the number of flags at or left of the start. Rooms
  // after it that keep him (`keepsChaser`) are his as well.
  const cargo = createCargoField(rules.cargo)
  for (const e of enemies.enemies) {
    if (e.kind !== 'royal-chaser') continue
    const floor = royalChaserFloor(map, e.x, e.y, e.w, e.h, cargo.cargo)
    e.chaserFloorLeft = floor.left
    e.chaserFloorRight = floor.right
    e.chaserFloorHomeLeft = floor.left
    e.chaserFloorHomeRight = floor.right
    let passed = 0
    for (const flag of checkpoints) if (flag.x <= e.baseX + PLAYER_W) passed += 1
    e.chaserRoom = Math.min(passed, checkpoints.length)
    e.chaserLastRoom = e.chaserRoom
    while (rules.echoRooms?.[e.chaserLastRoom + 1]?.keepsChaser === true) e.chaserLastRoom += 1
  }
  // World 5's per-room Echo rules: one entry per room, which is one more than the checkpoints. A
  // list of the wrong length is a level declaration error, not a silent default.
  if (rules.echoLimit !== undefined && rules.echoRooms !== undefined) {
    throw new Error('echoRooms: a level must not declare both echoLimit and echoRooms')
  }
  if (rules.echoRooms !== undefined) {
    const rooms = checkpoints.length + 1
    if (rules.echoRooms.length !== rooms) {
      throw new Error(
        `echoRooms: ${rules.echoRooms.length} room entries declared, but the level has ${rooms} rooms (${checkpoints.length} checkpoints)`,
      )
    }
    for (let i = 0; i < rules.echoRooms.length; i++) {
      const room = rules.echoRooms[i]
      if (room.echoes !== null && (!Number.isInteger(room.echoes) || room.echoes < 0)) {
        throw new Error(`echoRooms[${i}]: echoes must be null or a whole number of at least 0 (0 gives no Echo), got ${String(room.echoes)}`)
      }
      if (room.lamp !== undefined && room.lamps !== undefined) {
        throw new Error(`echoRooms[${i}]: a room declares either lamp or lamps, not both`)
      }
      const lamps = room.lamps !== undefined ? room.lamps : room.lamp !== undefined ? [room.lamp] : []
      if (room.lamps !== undefined && room.lamps.length === 0) {
        throw new Error(`echoRooms[${i}].lamps: a room with lamps must declare at least one`)
      }
      if (lamps.length > 0) {
        if (room.echoes !== lamps.length) {
          throw new Error(`echoRooms[${i}]: a room with ${lamps.length} lamp(s) must declare echoes ${lamps.length}, got ${String(room.echoes)}`)
        }
        for (const lamp of lamps) {
          if (
            !Number.isInteger(lamp.col) ||
            !Number.isInteger(lamp.row) ||
            lamp.col < 0 ||
            lamp.col >= map.cols ||
            lamp.row < 2 ||
            lamp.row >= map.rows
          ) {
            throw new Error(
              `echoRooms[${i}].lamp: a lamp foot must be a whole tile on the map (${map.cols}x${map.rows}) with two tiles above it, got col ${lamp.col}, row ${lamp.row}`,
            )
          }
        }
      }
      for (let b = 0; b < room.won.length; b++) {
        const box = room.won[b]
        if (
          !Number.isInteger(box.col) ||
          !Number.isInteger(box.row) ||
          !Number.isInteger(box.cols) ||
          !Number.isInteger(box.rows) ||
          box.col < 0 ||
          box.row < 0 ||
          box.cols < 1 ||
          box.rows < 1 ||
          box.col + box.cols > map.cols ||
          box.row + box.rows > map.rows
        ) {
          throw new Error(
            `echoRooms[${i}].won[${b}]: a won box must be a non-empty whole-tile box on the map (${map.cols}x${map.rows}), got col ${box.col}, row ${box.row}, cols ${box.cols}, rows ${box.rows}`,
          )
        }
      }
    }
  }
  // The midpoint flag is the one that grants Super: the first checkpoint at or past the middle of the
  // level. Earlier respawn points are pure respawns, so a `?` block after one still grants a Mushroom
  // (rating guide criterion 14) — and the power-up report reads this same column.
  const superFlagCol = rules.superFlagCol
  const superFlag = checkpoints.find((cell) => (superFlagCol === undefined ? cell.x >= (map.cols * TILE) / 2 : cell.x === superFlagCol * TILE)) ?? null
  if (superFlagCol !== undefined && superFlag === null) throw new Error(`level names a Super flag at column ${superFlagCol}, but no flag stands there`)
  const superCheckpoint = rules.superSpawn === true ? { x: spawn.x, y: spawn.y } : superFlag

  // World 5's Echo limit: the Echo-free finishable regions per room exit, built once at load. Only
  // a level that opts into the limit pays for them; every other level gets null and is untouched.
  const timedDoors = [
    ...findTimedDoorSpawns(map).map((s) => createTimedDoor(s.x, s.y, s.phase)),
    ...findSwitchTimedDoorSpawns(map).map((s) => createTimedDoor(s.x, s.y, 0, true)),
  ]
  const walls = createWalls(map)
  const roomRegions =
    rules.echoLimit === undefined
      ? null
      : createRoomRegions(map, timedDoors, walls, [
          ...checkpoints.map((c) => ({ x: c.x, y: c.y, kind: 'checkpoint' as const })),
          { x: goal.x, y: goal.y, kind: 'goal' as const },
        ], rules.echoLimit)
  const relicCoins = createRelicCoinField(map)
  return {
    map,
    goal,
    checkpoints,
    superCheckpoint,
    nextCheckpoint: checkpoints[0] ?? null,
    nextCheckpointIndex: 0,
    checkpoint: checkpoints[0] ?? null,
    sign: findTile(map, SIGN),
    signSeen: false,
    hintStone: findHintStoneSpawns(map)[0] ?? null,
    hintSeen: false,
    lampHintF: 0,
    lampHintX: spawn.x,
    lampUsed: false,
    lampHint: false,
    respawn: { x: spawn.x, y: spawn.y },
    player: createPlayer(spawn.x, spawn.y, heightOf('small')),
    field: createEchoField(),
    warpRefused: false,
    warpFired: false,
    placingHold: false,
    echoPlacedThisStep: false,
    cameraStop: false,
    enemies,
    powers: createPowerField(),
    nimbus,
    switches,
    secretSwitches,
    secretSwitchTouched: false,
    solidBoxes: [],
    gateBoxes: [],
    platforms: [],
    supports: [],
    treadScratch: props.props
      .filter((p) => p.kind === 'windmill')
      .flatMap(() => Array.from({ length: WINDMILL_TREADS }, () => ({ x: 0, y: 0, w: 0, h: 0 }))),
    riding: -1,
    propScratch: props.props.map(() => ({ x: 0, y: 0, w: 0, h: 0 })),
    pistonHeadScratch: props.props
      .filter((p) => p.kind === 'piston')
      .map(() => ({ x: 0, y: 0, w: 0, h: 0 })),
    pistonPinned: false,
    echoLimitRefused: false,
    echoRefusal: null,
    pendingRefusal: null,
    pendingLimitRefused: false,
    flagGrew: false,
    plateRefused: false,
    echoLimitBlocked: false,
    restartHold: 0,
    props,
    cargo,
    cargoRiding: -1,
    forceZones: [...findForceZones(map), ...updraftZones(rules.updrafts ?? []), ...windZones(rules.windZones ?? [])],
    timedDoors,
    walls,
    roomRegions,
    warpSolids: [],
    warpWalls: [],
    pistonHeads: props.props
      .filter((p) => p.kind === 'piston')
      .map(() => ({ now: { x: 0, y: 0, w: 0, h: 0 }, sweep: { x: 0, y: 0, w: 0, h: 0 }, restTop: 0, stroke: 0 })),
    echoesLeft: rules.echoLimit ?? roomStartSupply(rules.echoRooms, 0),
    echoRoom: 0,
    lampGhost: 'home',
    lampGhosts: roomLamps(rules.echoRooms, 0).map(() => 'home' as const),
    lampClears: roomLamps(rules.echoRooms, 0).map(() => true),
    lampClear: true,
    lampEchoes: roomLamps(rules.echoRooms, 0).map(() => null),
    echoLampFlashF: 0,
    echoRelightF: -1,
    roomRestarts: 0,
    relicCoins,
    wells: createGlowWells(rules.wells ?? [], relicCoins.coins),
    forceHit: false,
    power: 'small',
    invuln: 0,
    usedBlocks: new Set<string>(),
    goalReached: false,
    frames: 0,
    deaths: 0,
    lastDeath: null,
    combo: 0,
    assists,
    rules,
    score: 0,
    stomped: NO_STOMPS,
    boss: rules.boss ?? null,
    pendulums: findPendulumSpawns(map).map((p) => ({ ...p, carries: !isSmoothPendulum(p, rules.smoothPendulums) })),
    thrown: false,
    blowCooldownF: 0,
    pendulumPassF: 0,
    pendulumPassX: 0,
    pendulumPassY: 0,
    pendulumPassDir: 0,
  }
}

/**
 * Put the room's turtles back as they began it: a room with `echoRooms` starts over on a death, so a
 * stomped turtle is a walking turtle again and its shell is gone, whatever it did since. Each turtle is
 * reset in place, keeping its object. A Royal Beetle folds where it stands, as everywhere else: the room
 * supply fills again on the respawn. Only one near the respawn place goes home (`sendEnemiesHome`).
 */
function resetRoomEnemies(sim: SimState): void {
  const field = sim.enemies
  field.carried = null
  const spawns = findEnemySpawns(sim.map)
  const done: object[] = []
  for (const spawn of spawns) {
    if (spawn.kind !== 'steam-turtle') continue
    const fresh = createEnemy(spawn.kind, spawn.x, spawn.y)
    const e = field.enemies.find((c) => c.kind === 'steam-turtle' && !done.includes(c))
    if (e === undefined) {
      field.enemies.push(fresh)
      continue
    }
    done.push(e)
    const target = e as unknown as Record<string, unknown>
    const source = fresh as unknown as Record<string, unknown>
    for (const key of Object.keys(target)) if (!(key in source)) delete target[key]
    Object.assign(target, source)
  }
}

/**
 * Put the room's enemies back at their start cells (5-4 § 6 point 3, § 10 point 1): a room that
 * declares `enemiesReturn` gets its beetles, slimes and the rest back where the map placed them — a
 * stomped one included — at its restart and at a death, and when its lamp is lit again after a wasted
 * Echo. At the lamp lit again only a stomped enemy comes back (`onlyMissing`): a live slime the warp
 * just moved stays where it is, and the lamp lights again when the warp consumes the ghost too. A Royal
 * Chaser is put back by `resetRoyalChasers` (his own rule), and a level whose rooms do not declare it
 * keeps its enemies as they were (5-1's killed beetle stays dead).
 */
function restoreRoomEnemies(sim: SimState, room: number, onlyMissing = false): void {
  const rooms = sim.rules.echoRooms
  if (rooms === undefined || rooms[room]?.enemiesReturn !== true) return
  const field = sim.enemies
  for (const spawn of findEnemySpawns(sim.map)) {
    if (spawn.kind === 'royal-chaser') continue
    if (echoRoomAtColumn(rooms, sim.checkpoints, spawn.x) !== room) continue
    let existing: Enemy | undefined
    for (const e of field.enemies) {
      if (e.kind === spawn.kind && e.baseX === spawn.x && e.baseY === spawn.y) {
        existing = e
        break
      }
    }
    const fresh = createEnemy(spawn.kind, spawn.x, spawn.y)
    if (existing === undefined) {
      // A stomped enemy is dropped from the list; the spawn the map placed it at brings it back.
      field.enemies.push(fresh)
      continue
    }
    if (onlyMissing) continue
    const target = existing as unknown as Record<string, unknown>
    const source = fresh as unknown as Record<string, unknown>
    for (const key of Object.keys(target)) if (!(key in source)) delete target[key]
    Object.assign(target, source)
  }
  if (field.carried !== null && !field.enemies.includes(field.carried)) field.carried = null
}

/**
 * Drop a refusal held back for a possible warp hold without showing it: the hold was cut off by a
 * pause, a lost focus, a disconnected pad or a respawn — not let go by the player. Only the feedback
 * is cancelled; the warp and its timing are unchanged.
 */
export function cancelEchoFeedback(sim: SimState): void {
  sim.pendingRefusal = null
  sim.pendingLimitRefused = false
}

/** Put Pip back at the last checkpoint, in his starting tier. */
export function respawnPlayer(sim: SimState): void {
  cancelEchoFeedback(sim)
  // A death or a room restart is no gate closing: the doors stay as master leaves them (stepSwitches
  // shuts them on the step after), and only the bookkeeping is cleared — no flash state (`shutF` for the
  // levels that flash on the shut, `openF` for those that flash on the press, B-1 to B-3), and the next
  // stepSwitches does not record the reset's close as a shut (`resetStep`).
  for (let i = 0; i < sim.switches.doors.length; i++) {
    sim.switches.doors[i]!.shutF = undefined
    sim.switches.doors[i]!.openF = undefined
  }
  sim.switches.resetStep = true
  sim.power = 'small'
  sim.invuln = 0
  sim.player = createPlayer(sim.respawn.x, sim.respawn.y, heightOf('small'))
  sim.riding = -1
  sim.cargoRiding = -1
  berthShips(sim.cargo, sim.enemies.enemies)
  sim.field = createEchoField()
  sim.powers = createPowerField()
  sim.combo = 0
  // A limited room starts again with all its Echoes; a switch-started door shuts and re-arms, and a
  // moving wall returns to its start of the sweep.
  if (sim.rules.echoRooms !== undefined) {
    // A level that begins a room before its flag (5-B room 4's corridor, `startsAtCol`): after a
    // respawn the Echo room follows the claimed flag's room, not the corridor he died in. Only such a
    // level takes this read, so no other level's recorded run moves.
    if (sim.rules.echoRooms.some((r) => r.startsAtCol !== undefined)) {
      sim.echoRoom = echoRoomAtColumn(sim.rules.echoRooms, sim.checkpoints, sim.respawn.x)
    }
    sim.echoesLeft = roomStartSupply(sim.rules.echoRooms, sim.echoRoom)
    resetLampGhosts(sim)
    sim.echoLampFlashF = 0
    sim.echoRelightF = -1
    // A room of its own is a puzzle that starts over with the death: a stomped turtle is a turtle again
    // and its shell is gone. A room that declares `enemiesReturn` gets its own enemies back too.
    resetRoomEnemies(sim)
    restoreRoomEnemies(sim, sim.echoRoom)
  } else {
    sim.echoesLeft = sim.rules.echoLimit ?? 0
  }
  sim.restartHold = 0
  // A death ends a throw and clears the blow's cooldown; the swing itself goes on with the level's clock.
  sim.thrown = false
  sim.blowCooldownF = 0
  sim.pendulumPassF = 0
  for (let i = 0; i < sim.timedDoors.length; i++) if (sim.timedDoors[i].switched === true) resetTimedDoor(sim.timedDoors[i])
  for (let i = 0; i < sim.walls.length; i++) {
    const wall = sim.walls[i]
    // A wall's position is a pure function of the frame, so a respawn only re-syncs its bookkeeping.
    wall.x = movingWallX(wall, sim.frames)
    wall.prevX = wall.x
  }
  // A death throws Pip off Nimbus and ends its flee, so it is waiting again at the level's start.
  sim.nimbus.mounted = false
  sim.nimbus.peck = 0
  if (sim.nimbus.nimbus !== null) sim.nimbus.nimbus.flee = 0
  // A shell in motion never stops by itself. Between two walls it would run through the place he comes back to
  // again and again, and take a life each time.
  for (const e of sim.enemies.enemies) if (e.mode === 'sliding') e.dead = true
  // Nothing may stand on the place he comes back to: enemies near it go back to where they started.
  const p = sim.player
  sendEnemiesHome(sim.enemies, p.x + PLAYER_W / 2, p.y + p.h / 2, sim.cargo.cargo)
  // Every Royal Chaser is back at his start at once, after Pip, standing for 30 frames (5-2 § 5 rule 8).
  resetRoyalChasers(sim.enemies)
  // A boss keeps the round the fight reached: dying in round 2 returns its two hits still to land,
  // and the entrance is not replayed.
  if (sim.boss !== null) sim.boss.respawn()
}

/** Grow or shrink Pip, keeping his feet where they are. */
export function setTier(sim: SimState, tier: PowerTier): void {
  const oldH = sim.player.h
  const oldY = sim.player.y
  const newH = heightOf(tier)
  if (newH === oldH) return

  // Growing moves the head up, and under a low ceiling that would wedge it inside a solid — a soft-lock
  // the fuzz check exists to catch. Slide down until the box is clear; if the floor leaves no room to
  // grow, stay in the old tier rather than trap Pip inside the level.
  sim.player.y = yAfterResize(oldY, oldH, newH)
  sim.player.h = newH
  let slid = 0
  while (slid <= newH && overlapsSolid(playerBox(sim.player), sim.map)) {
    sim.player.y += 1
    slid += 1
  }
  if (overlapsSolid(playerBox(sim.player), sim.map)) {
    sim.player.y = oldY
    sim.player.h = oldH
    return
  }
  sim.power = tier
}

/**
 * A ? block Pip's head met this frame: empty it and drop a Mushroom on top of it. Only the first
 * block in reach is used, which is what a player expects when two sit side by side.
 */
function hitBlocks(sim: SimState): void {
  if (!sim.player.hitCeiling) return
  const row = Math.floor((sim.player.y - 1) / TILE)
  const c0 = Math.floor(sim.player.x / TILE)
  const c1 = Math.floor((sim.player.x + PLAYER_W - EPS) / TILE)

  for (let col = c0; col <= c1; col++) {
    if (tileAt(sim.map, col, row) !== QUESTION) continue
    const key = blockKey(col, row)
    if (sim.usedBlocks.has(key)) continue

    sim.usedBlocks.add(key)
    sim.powers.mushrooms.push(spawnMushroom(col * TILE, row * TILE - 16))
    return
  }
}

/** True when two boxes overlap, by the same edge rule the collision code uses. */
function boxesOverlap(a: Box, b: Box): boolean {
  return a.x + a.w > b.x + EPS && a.x < b.x + b.w - EPS && a.y + a.h > b.y + EPS && a.y < b.y + b.h - EPS
}

/**
 * Append the props that are solid this frame: a piston while extended. A windmill is never solid —
 * its treads are one-way tops, filled by `rideTreads` — so the hub is scenery a player falls through
 * (the gym pins that; see `windmill-gym.test.ts`). The per-prop scratch boxes are filled in place, so
 * the step allocates nothing.
 */
function fillSolidProps(sim: SimState, out: Box[]): void {
  const props = sim.props.props
  const player = playerBox(sim.player)
  for (let i = 0; i < props.length; i++) {
    const p = props[i]
    if (p.kind !== 'piston') continue
    if (!pistonSolid(p, sim.frames)) continue
    const box = pistonBox(p, sim.frames, sim.propScratch[i])
    // A rod that has already engulfed the player is not solid to him. A descending body must never
    // seat him on its top — that is the teleport — and a body around his head must not trap him; he
    // walks out, or the rod finishes its descent and passes him. Everyone the rod has not engulfed is
    // blocked, which is what makes the extended rod a wall.
    if (boxesOverlap(player, box)) continue
    out.push(box)
  }
}

/**
 * Append the solid cargo that blocks `box` this frame to `out`. A body that already overlaps the box
 * has come down over it and is not solid to it — the piston's rule — so nothing is ever crushed,
 * shoved or held inside. Neither is one the box is above: its top is a one-way platform's business.
 */
function fillSolidCargo(sim: SimState, box: Box, out: Box[]): void {
  const cargo = sim.cargo.cargo
  for (let i = 0; i < cargo.length; i++) {
    const c = cargo[i]
    if (!isSolidCargo(c)) continue
    if (box.y + box.h <= c.y + EPS || boxesOverlap(box, c)) continue
    out.push(c)
  }
}

/**
 * One scratch box per raised Royal Beetle, built on demand and reused, so filling `solidBoxes` allocates
 * nothing. The boxes are read inside the step only, like the prop and door boxes beside them.
 */
const BEETLE_SOLIDS: { x: number; y: number; w: number; h: number }[] = []

/** Append the box of every raised Royal Beetle to `out`. */
function fillBeetleSolids(sim: SimState, out: Box[]): void {
  const enemies = sim.enemies.enemies
  let n = 0
  for (let i = 0; i < enemies.length; i++) {
    const e = enemies[i]
    if (e.kind !== 'royal-beetle' || e.dead || (e.royalState ?? 'walk') !== 'spiked') continue
    let box = BEETLE_SOLIDS[n]
    if (box === undefined) {
      box = { x: 0, y: 0, w: 0, h: 0 }
      BEETLE_SOLIDS[n] = box
    }
    box.x = e.x
    box.y = e.y
    box.w = e.w
    box.h = e.h
    out.push(box)
    n += 1
  }
}

/** The solid cargo in one Echo's way, refilled per Echo. */
const ECHO_SOLIDS: Box[] = []

/** The closed Echo doors this frame: the only solids a sliding shell is stopped by, refilled per step. */
const SHELL_DOORS: Box[] = []

/** No one-way tops: the piston's ride is moved through tiles and solids only. */
const NO_BOXES: readonly Box[] = []

/** Where a tread was on the previous frame — one shared scratch, read before the next call. */
const TREAD_BEFORE: BoxOut = { x: 0, y: 0, w: 0, h: 0 }
/** How close Pip's feet must be to a tread's top to count as standing on it. */
const RIDE_EPS = 0.01

/**
 * The speed a momentum Echo placed now sets off with: Pip's own. In a level with cargo it is his over the
 * ground — on a deck that is the deck's plus his own — and never faster than a sprint. In a level where the run key picks it
 * (`echoByRunKey`), an Echo placed without the key goes at a walk at most, whatever Pip's speed is; a
 * standing Pip's Echo stands. A room may cap the held-key speed below a sprint with its `echoRunSpeed`
 * (5-4 step 2's slightly slower ghost).
 */
function echoSpeed(sim: SimState, runHeld: boolean): number {
  const byRunKey = simRoomEchoByRunKey(sim)
  if (!byRunKey && sim.cargo.cargo.length === 0) return sim.player.vx
  const deck = sim.cargoRiding >= 0 ? sim.cargo.cargo[sim.cargoRiding] : null
  const speed = sim.player.vx + (deck === null ? 0 : deck.x - deck.prevX)
  const limit = byRunKey && !runHeld ? WALK_MAX : roomEchoRunSpeed(sim.rules.echoRooms, sim.echoRoom)
  return Math.max(-limit, Math.min(limit, speed))
}

/** The speed a momentum Echo placed now sets off with: Pip's, or 0 below the level's still threshold (`echoStillBelowPxF`). */
function echoPlacedSpeed(sim: SimState, runHeld: boolean): number {
  const v = echoSpeed(sim, runHeld)
  const floor = sim.rules.echoStillBelowPxF
  return floor !== undefined && Math.abs(v) < floor ? 0 : v
}

/** The current room's momentum Echo rule: the room's own when declared, else the level's (5-4 § 6 point 1). */
export function simRoomMomentumEcho(sim: SimState): boolean {
  return roomMomentumEcho(sim.rules.echoRooms, sim.echoRoom, sim.rules.momentumEcho)
}

/** The current room's run-key rule for the momentum Echo: the room's own when declared, else the level's. */
export function simRoomEchoByRunKey(sim: SimState): boolean {
  return roomEchoByRunKey(sim.rules.echoRooms, sim.echoRoom, sim.rules.echoByRunKey)
}

/** The current room's warp rule: the room's own when declared, else the level's (5-4 § 6 point 1). */
export function simRoomWarp(sim: SimState): boolean {
  return roomWarp(sim.rules.echoRooms, sim.echoRoom, sim.rules.warp)
}

/** The Echo that carried Pip in the force pass this frame, or null — read by `stepMomentumEchoes`. */
let FORCE_CARRIER: Echo | null = null
/**
 * The Echo Pip stood on before this frame's force pass, or null. A momentum Echo raised by an updraft
 * leaves his feet behind in the force pass, so `stepMomentumEchoes` reads this to know he jumped
 * from it, exactly as it does without a force. Cleared when a warp moves him.
 */
let STANDING_BEFORE: Echo | null = null
/** How far the force pass carried Pip sideways this frame, in px — joined to the momentum carry. */
let FORCE_CARRIED_DX = 0
/** Force kinds that carried Pip this frame, so his own force pass does not move him twice. */
let FORCE_CARRIED_KINDS = 0
/** On the jump frame, the sideways drift the force pass offers, and Pip's own speed before the step. */
let FORCE_JUMP_DX = 0
let FORCE_JUMP_VX = 0
/** Pip's solid boxes for the force carry: the frame's solids plus the solid cargo in his way. */
const PIP_SOLIDS: Box[] = []
/** One reused rider scratch for the force pass, so the carry allocates nothing. */
const RIDER: ForceRider = {
  p: { x: 0, y: 0, vx: 0, vy: 0, h: 0, grounded: false, climb: false },
  jumping: false,
  jumpHeld: false,
  onCargo: false,
  solids: NO_BOXES,
  carrier: null,
  caught: null,
  standingOn: null,
  dx: 0,
  carriedKinds: 0,
  jumpDx: 0,
  jumpCarrier: null,
  jumpVx: 0,
}

/**
 * The Echo Pip stands on right now, before any force moves anything, or null. Read before
 * `stepEchoForces` for the jump rule of `stepMomentumEchoes`, whose Echo a rising updraft moves out
 * from under his feet.
 */
function echoUnderFoot(sim: SimState): Echo | null {
  const p = sim.player
  if (!p.grounded || sim.cargoRiding >= 0 || p.climb) return null
  const echoes = sim.field.echoes
  const feet = p.y + p.h
  for (let i = 0; i < echoes.length; i++) {
    const e = echoes[i]
    if (Math.abs(feet - e.y) > RIDE_EPS) continue
    if (p.x + PLAYER_W > e.x + EPS && p.x < e.x + e.w - EPS) return e
  }
  return null
}

/** What cuts a belt's line to an Echo above it, refilled once per step. */
const BELT_BLOCKERS: Box[] = []

/**
 * The frame's boxes that stop a belt's pull: the solid ones (shut doors, extended pistons, walls and gates;
 * `warpSolids`, which also holds those that step aside for a Pip inside them, as a door that shuts on him does),
 * every piece of cargo, solid or not, and the moving one-way tops, piston heads and windmill treads. They are
 * put where this frame has them, before `rideTreads` and `stepPistons` read the same boxes.
 */
function fillBeltBlockers(sim: SimState): readonly Box[] {
  BELT_BLOCKERS.length = 0
  for (let i = 0; i < sim.warpSolids.length; i++) BELT_BLOCKERS.push(sim.warpSolids[i])
  for (let i = 0; i < sim.cargo.cargo.length; i++) BELT_BLOCKERS.push(sim.cargo.cargo[i])
  const props = sim.props.props
  let head = 0
  let tread = 0
  for (let i = 0; i < props.length; i++) {
    const prop = props[i]
    if (prop.kind === 'piston') {
      BELT_BLOCKERS.push(pistonBox(prop, sim.frames, sim.pistonHeadScratch[head++]))
      continue
    }
    for (let k = 0; k < WINDMILL_TREADS; k++) BELT_BLOCKERS.push(windmillTreadBox(prop, sim.frames, k, sim.treadScratch[tread++]))
  }
  return BELT_BLOCKERS
}

/**
 * Apply world 4's forces to every live Echo, and drop the ones a saw blade destroyed. Runs before
 * `stepMomentumEchoes` and `rideTreads`, so the one-way tops the player reads are this frame's
 * positions. A static Echo is displaced; a momentum Echo has its speed changed — see
 * `applyForcesToEcho`.
 *
 * An Echo a force moves takes a standing Pip along by exactly the distance it moved, up and sideways;
 * if his ceiling, wall or shut door stops him, the Echo stops with him. Solid cargo stops a pushed
 * Echo as it stops a moving one: judged per Echo, so a container that has come down over one does not
 * throw it out at its side.
 */
function stepEchoForces(sim: SimState, jumping: boolean, jumpHeld: boolean): void {
  FORCE_CARRIER = null
  FORCE_CARRIED_DX = 0
  FORCE_CARRIED_KINDS = 0
  FORCE_JUMP_DX = 0
  FORCE_JUMP_VX = 0
  const zones = sim.forceZones
  if (zones.length === 0) return
  const p = sim.player
  RIDER.p = p
  RIDER.jumping = jumping
  RIDER.jumpHeld = jumpHeld
  RIDER.onCargo = sim.cargoRiding >= 0
  RIDER.carrier = null
  RIDER.caught = null
  RIDER.standingOn = STANDING_BEFORE
  RIDER.dx = 0
  RIDER.carriedKinds = 0
  RIDER.jumpDx = 0
  RIDER.jumpCarrier = null
  RIDER.jumpVx = 0
  let pipSolids: readonly Box[] = sim.solidBoxes
  if (sim.cargo.cargo.length > 0) {
    PIP_SOLIDS.length = 0
    for (let k = 0; k < sim.solidBoxes.length; k++) PIP_SOLIDS.push(sim.solidBoxes[k])
    fillSolidCargo(sim, playerBox(p), PIP_SOLIDS)
    pipSolids = PIP_SOLIDS
  }
  RIDER.solids = pipSolids
  const echoes = sim.field.echoes
  const blockers = echoes.length > 0 ? fillBeltBlockers(sim) : NO_BOXES
  let live = 0
  for (let i = 0; i < echoes.length; i++) {
    const echo = echoes[i]
    let solids = sim.solidBoxes
    if (sim.cargo.cargo.length > 0) {
      ECHO_SOLIDS.length = 0
      for (let k = 0; k < sim.solidBoxes.length; k++) ECHO_SOLIDS.push(sim.solidBoxes[k])
      fillSolidCargo(sim, echo, ECHO_SOLIDS)
      solids = ECHO_SOLIDS
    }
    if (!applyForcesToEcho(echo, zones, sim.map, sim.frames, solids, RIDER, blockers, sim.boss?.fanClock ?? FAN_CLOCK, sim.boss?.forceControl)) echoes[live++] = echo
  }
  echoes.length = live
  FORCE_CARRIER = RIDER.carrier
  FORCE_CARRIED_DX = RIDER.dx
  FORCE_CARRIED_KINDS = RIDER.carriedKinds
  FORCE_JUMP_DX = RIDER.jumpDx
  FORCE_JUMP_VX = RIDER.jumpVx
}

/**
 * Start the frame with every Echo's `prevX` and `prevY` at its own position. The movers
 * (`stepEchoForces`, `stepMomentumEchoes`) stamp the previous position with the spot they moved it
 * from; an Echo that does not move this frame keeps `prevX === x` and `prevY === y`, so the painter
 * draws it at its box instead of blending from a stale position.
 */
function stampEchoPrevX(sim: SimState): void {
  const echoes = sim.field.echoes
  for (let i = 0; i < echoes.length; i++) {
    echoes[i].prevX = echoes[i].x
    echoes[i].prevY = echoes[i].y
  }
}

/**
 * Move every momentum Echo by its own horizontal speed and carry the player standing on it.
 *
 * Runs after placement and before `rideTreads`, so the one-way tops the player's own step reads are
 * this frame's positions. A wall contact zeroes the Echo's speed for the rest of its life; `moveBox`
 * resolves horizontally in 1 px sub-steps, so a sprint-speed Echo cannot tunnel a one-tile wall.
 *
 * The carry is the same rule `rideTreads` applies to a windmill's rider: his feet rest exactly on the
 * Echo's top, so its travel is his travel. Tiles and solid boxes still stop him; the Echoes are left
 * out of the platform list, since the ridden one sits at his feet.
 *
 * Returns how far an Echo carried him, which `boardCargo` needs when he walks from it onto cargo. A
 * Pip on cargo belongs to the cargo: an Echo level with the deck does not carry him a second time.
 */
function stepMomentumEchoes(sim: SimState, jumping: boolean): number {
  const hasForces = sim.forceZones.length > 0
  // The force pass may already have carried him: its sideways distance joins this return value, and
  // its Echo is the frame's one floor. On a level without force zones both are absent, so the step
  // below is exactly the World 2 rule.
  let carriedBy = hasForces ? FORCE_CARRIED_DX : 0
  let carrier: Echo | null = hasForces ? FORCE_CARRIER : null
  if (!simRoomMomentumEcho(sim)) return carriedBy
  let carriedKinds = hasForces ? FORCE_CARRIED_KINDS : 0
  const p = sim.player
  const echoes = sim.field.echoes
  for (let i = 0; i < echoes.length; i++) {
    const e = echoes[i]
    const vx = e.vx ?? 0
    if (vx === 0) continue
    const beforeX = e.x
    ECHO_SOLIDS.length = 0
    fillSolidCargo(sim, e, ECHO_SOLIDS)
    const moved = moveBox(e, vx, 0, sim.map, NO_BOXES, ECHO_SOLIDS)
    // The painter blends `prevX` into `x` exactly as it blends Pip's own two positions, so the
    // platform is drawn on his cadence instead of snapping once per fixed step.
    e.prevX = beforeX
    e.x = moved.x
    if (moved.hitLeft || moved.hitRight) e.vx = 0
    const dx = e.x - beforeX
    const standing =
      p.grounded &&
      sim.cargoRiding < 0 &&
      Math.abs(p.y + p.h - e.y) <= RIDE_EPS &&
      p.x + PLAYER_W > beforeX + EPS &&
      p.x < beforeX + e.w - EPS
    if (jumping) {
      // A jump takes the Echo's motion with him: without it a straight-up jump from a moving Echo
      // falls behind it at once, and the carry would move him twice on the frame he leaves. In an
      // updraft the force pass has already raised the Echo off his feet, so the standing it saw
      // before that pass is the one that counts.
      if (standing || STANDING_BEFORE === e) p.vx = vx
      continue
    }
    if (dx === 0 || !standing) continue
    // Two Echoes level under his feet are one floor: only one carries him. Without force zones this
    // keeps the World 2 rule — only a cargo level could have two, and only there does the second skip.
    if (carrier !== null && carrier !== e && (hasForces || sim.cargo.cargo.length > 0)) continue
    if (!hasForces && carriedBy !== 0 && sim.cargo.cargo.length > 0) continue
    const carried = moveBox(playerBox(p), dx, 0, sim.map, NO_BOXES, sim.solidBoxes)
    p.x = carried.x
    if (hasForces) carriedBy += dx
    else carriedBy = dx
    carrier = e
    if (hasForces) carriedKinds |= momentumForceKinds(e, sim.forceZones, sim.boss?.forceControl)
  }
  FORCE_CARRIED_KINDS = carriedKinds
  return carriedBy
}

/**
 * Move every windmill tread to this frame, and move Pip with the one he stands on.
 *
 * A tread is a one-way top that itself moves, which the collision step alone gets wrong twice. A
 * tread that sinks leaves a standing player hanging for a frame, and one that rises passes a falling
 * player's feet between two steps and is never landed on. So the sim does both by hand, before the
 * player's own step:
 *
 * - **carry** — the tread Pip stood on last frame takes him along by its own movement, through the
 *   same `moveBox` the player uses. Tiles still stop him, and so does an Echo's one-way top he is set
 *   down on; the treads are left out of the platform list, since the ridden one is at his feet. That
 *   is how the wheel sets him down: the tread sinks behind a ledge, and the ledge keeps him.
 * - **catch** — a tread that rose past the feet of a player who is not rising lifts him onto it, unless a
 *   ceiling is in the way: then it passes him, or his head would be put into the ceiling.
 *
 * The treads then join the Echoes in `sim.platforms`, where the player's step treats them as any
 * other one-way top.
 */
function rideTreads(sim: SimState): void {
  const out = sim.platforms
  out.length = 0
  const supports = sim.supports
  supports.length = 0
  const echoes = echoPlatforms(sim.field)
  for (let i = 0; i < echoes.length; i++) out.push(echoes[i])
  // A boss's own one-way top (FISTS: the near fist holding the caught Echo), after the Echoes.
  if (sim.boss !== null && sim.boss.solidTops !== undefined) sim.boss.solidTops(out)

  // Piston heads are one-way tops on every frame, so a player stands on one and jumps off it while the
  // rod is extending — the ride `stepPistons` then carries. A one-way top, not a wall: the retracted
  // rod's side must not trap a walking player.
  const props = sim.props.props
  let headIndex = 0
  for (let i = 0; i < props.length; i++) {
    const prop = props[i]
    if (prop.kind !== 'piston') continue
    const head = pistonBox(prop, sim.frames, sim.pistonHeadScratch[headIndex++])
    out.push(head)
    supports.push(head)
  }

  const p = sim.player
  let index = 0
  for (let i = 0; i < props.length; i++) {
    const prop = props[i]
    if (prop.kind !== 'windmill') continue
    for (let k = 0; k < WINDMILL_TREADS; k++, index++) {
      windmillTreadBox(prop, sim.frames - 1, k, TREAD_BEFORE)
      const now = windmillTreadBox(prop, sim.frames, k, sim.treadScratch[index])
      out.push(now)
      supports.push(now)

      if (sim.riding === index) {
        // The carry honours the Echoes: a one-way top still stops a rider the descending tread is
        // setting down on it, while the treads themselves are left out of the platform list — the
        // ridden one sits at his feet and would stop the carry on its own top.
        const moved = moveBox(
          playerBox(p),
          now.x - TREAD_BEFORE.x,
          now.y - TREAD_BEFORE.y,
          sim.map,
          echoPlatforms(sim.field),
          sim.solidBoxes,
        )
        p.x = moved.x
        // An unblocked carry lands exactly on the tread's top, so no rounding leaves him a hair off it.
        p.y = moved.hitTop || moved.hitBottom ? moved.y : now.y - p.h
        continue
      }
      const feet = p.y + p.h
      const over = p.x + PLAYER_W > now.x + EPS && p.x < now.x + now.w - EPS
      if (!over || p.vy < 0 || feet > TREAD_BEFORE.y + EPS || feet <= now.y) continue
      // Under a ceiling there is no room to be lifted: the tread goes by, and he falls on.
      const lifted = moveBox(playerBox(p), 0, now.y - feet, sim.map, NO_BOXES, sim.solidBoxes)
      if (!lifted.hitTop) p.y = now.y - p.h
    }
  }
}

/** The tread Pip stands on after his step, as an index into `sim.treadScratch`, or -1. */
function treadUnderfoot(sim: SimState): number {
  const p = sim.player
  if (!p.grounded || !p.onPlatform) return -1
  const feet = p.y + p.h
  for (let index = 0; index < sim.treadScratch.length; index++) {
    const tread = sim.treadScratch[index]
    if (Math.abs(feet - tread.y) > RIDE_EPS) continue
    if (p.x + PLAYER_W > tread.x + EPS && p.x < tread.x + tread.w - EPS) return index
  }
  return -1
}

/**
 * Add the cargo to this frame's one-way tops and move Pip with the piece he stands on — the same
 * carry and catch `rideTreads` gives a windmill's tread, for the same reasons. A tile still stops
 * him; the deck then slides on under him, or up past him, so cargo never crushes.
 */
function rideCargo(sim: SimState, climbsDown: boolean): void {
  const p = sim.player
  const cargo = sim.cargo.cargo
  const feetBefore = p.y + p.h
  for (let i = 0; i < cargo.length; i++) {
    const c = cargo[i]
    // A ship between two berths passes behind everything: no deck to land on until she is moored.
    if (c.passing) continue
    sim.platforms.push(c)
    sim.supports.push(c)
    carryCrabs(sim, i)
    carryChasers(sim, i)
    if (sim.cargoRiding === i) {
      const moved = moveBox(playerBox(p), c.x - c.prevX, c.y - c.prevY, sim.map, echoPlatforms(sim.field), sim.solidBoxes)
      p.x = moved.x
      p.y = moved.hitTop || moved.hitBottom ? moved.y : c.y - p.h
    }
  }
  // Then the decks he crossed this frame: one that rose past his feet, or one his own deck sank past.
  // The lift goes through `moveBox`, so a ceiling stops it and the deck goes on up through him.
  // Pip on a net is held by the net: a deck goes up past him and leaves him where he is. Only when he climbs
  // down is the deck that crosses his feet the floor he steps onto.
  if (p.vy < 0 || (p.climb && !climbsDown)) return
  for (let i = 0; i < cargo.length; i++) {
    const c = cargo[i]
    if (i === sim.cargoRiding || c.passing) continue
    const feet = p.y + p.h
    const over = p.x + PLAYER_W > c.x + EPS && p.x < c.x + c.w - EPS
    if (!over || feetBefore > c.prevY + EPS || feet <= c.y) continue
    p.y = moveBox(playerBox(p), 0, c.y - feet, sim.map, NO_BOXES, sim.solidBoxes).y
  }
}

/**
 * Move the Crate-Crabs that live on deck `deck` with it; their own patrol then runs along it. A crab
 * lives where it first stood (`Enemy.home`), so a deck that comes level with a dock or another deck
 * neither loses its crab nor picks up a stranger.
 */
function carryCrabs(sim: SimState, deck: number): void {
  const c = sim.cargo.cargo[deck]
  const enemies = sim.enemies.enemies
  for (let i = 0; i < enemies.length; i++) {
    const e = enemies[i]
    if (e.kind !== 'crate-crab') continue
    if (e.home === undefined) {
      const centre = e.x + e.w / 2
      if (Math.abs(e.y + e.h - c.prevY) <= RIDE_EPS && centre > c.prevX && centre < c.prevX + c.w) e.home = deck
      else if (groundUnder(enemyBox(e), sim.map) === 'tile') e.home = ON_LAND
    }
    if (e.home !== deck || Math.abs(e.y + e.h - c.prevY) > RIDE_EPS) continue
    const moved = moveBox(enemyBox(e), c.x - c.prevX, c.y - c.prevY, sim.map, NO_BOXES, NO_BOXES)
    e.x = moved.x
    e.y = moved.hitTop || moved.hitBottom ? moved.y : c.y - e.h
  }
}

/**
 * Carry the Royal Chasers that stand on this piece as it moves (5-2 step 2b): a lift that has gone
 * down with one is his floor while he is down there. A piece standing still carries nobody, so his
 * floor stays the lane it was found as until the lift actually moves.
 */
function carryChasers(sim: SimState, deck: number): void {
  const c = sim.cargo.cargo[deck]
  if (c.x === c.prevX && c.y === c.prevY) return
  const enemies = sim.enemies.enemies
  for (let i = 0; i < enemies.length; i++) {
    const e = enemies[i]
    if (e.kind !== 'royal-chaser') continue
    if (Math.abs(e.y + e.h - c.prevY) > RIDE_EPS) continue
    if (!(e.x + e.w > c.prevX + EPS && e.x < c.prevX + c.w - EPS)) continue
    e.x += c.x - c.prevX
    e.y = c.y - e.h
    e.chaserFloorLeft = c.x
    e.chaserFloorRight = c.x + c.w
  }
}

/** The cargo Pip stands on after his step, or -1. The piece he already rides wins where two meet. */
function cargoUnderfoot(sim: SimState): number {
  const p = sim.player
  if (!p.grounded || !p.onPlatform) return -1
  const cargo = sim.cargo.cargo
  let found = -1
  for (let i = 0; i < cargo.length; i++) {
    const c = cargo[i]
    if (c.passing || Math.abs(p.y + p.h - c.y) > RIDE_EPS) continue
    if (p.x + PLAYER_W <= c.x + EPS || p.x >= c.x + c.w - EPS) continue
    if (i === sim.cargoRiding) return i
    if (found < 0) found = i
  }
  return found
}

/**
 * Settle which cargo Pip is on after his step, and keep his speed over the ground the same across the
 * change: on a deck his `vx` counts from the deck, everywhere else from the world. So a jump or a
 * step off takes the deck's motion with him, and a landing does not add it on top of his own.
 *
 * `echoDx` is how far an Echo carried him this frame, for a walk straight from it onto the deck. A
 * landing he does not steer is already stopped dead by the player's own step, which on a moving deck
 * means he moves exactly with it.
 *
 * A net has no speed to hand over. Grabbing one drops the deck's speed, and a step from one onto a deck
 * starts at rest on that deck, so it carries him at once.
 */
function boardCargo(sim: SimState, wasGrounded: boolean, offNet: boolean, echoDx: number): void {
  const before = sim.cargoRiding
  const now = cargoUnderfoot(sim)
  if (now === before) return
  sim.cargoRiding = now
  const p = sim.player
  if (p.climb || offNet || (!wasGrounded && p.vx === 0)) return
  const cargo = sim.cargo.cargo
  if (before >= 0) p.vx += cargo[before].x - cargo[before].prevX
  else if (now >= 0) p.vx += echoDx
  if (now >= 0) p.vx -= cargo[now].x - cargo[now].prevX
}

/** A deck refills the Echo charge only while fewer Echoes than this are alive. */
const DECK_ECHOES = 2

/** Scratch boxes for a piston's position last frame and this frame — filled per prop, never retained. */
const PISTON_BEFORE: BoxOut = { x: 0, y: 0, w: 0, h: 0 }
const PISTON_NOW: BoxOut = { x: 0, y: 0, w: 0, h: 0 }

/** True while a rod crushes what is pinned above it: on the clock's rising half, unless an Echo draws it down, or freed. */
function rodRising(p: Prop, frame: number): boolean {
  return (pistonCrushing(p, frame) && !pistonDrawn(p)) || pistonReleasing(p, frame)
}

/** True when the player's box overlaps the piston box's horizontal span at all. */
function overlapsColumnX(player: { readonly x: number }, box: Box): boolean {
  return player.x + PLAYER_W > box.x + EPS && player.x < box.x + box.w - EPS
}

/**
 * Move the rods to this frame and move Pip with the one that is touching him. This is the piston's
 * whole interaction, done by hand before the player's own step for the same reason `rideTreads` is:
 * the collision step alone gets a moving solid wrong in both directions.
 *
 * - **carry** — a player whose feet rested on the head last frame is moved by the head's own travel,
 *   through `moveBox`. On the extend half that is the ride; on the retract half it is the descent. If
 *   the carry is blocked above (a ceiling), he is pinned and `pistonPinned` marks the crush. An Echo's
 *   top still stops him on the way down, so a head it draws below itself leaves him standing on it.
 * - **push-down** — a **descending** head presses a player beneath it down by its own travel, so its
 *   underside is solid only while it descends (D5, reopened 2026-12-07). A rising head leaves its
 *   underside passable, so a jump goes inside the head instead of being stopped. If the push cannot
 *   move him — he is standing on the floor — he is squashed against it and `pistonPinned` marks the
 *   crush; that is the floor-level kill. A head an Echo is drawing down presses nobody: the player who
 *   placed that Echo has just jumped off beside it, and jamming the rod must not be what kills him.
 * - **catch** — a head that rose past the feet of a player who is not rising lifts him onto it, as a
 *   windmill tread does: `moveBox` sees only this frame's head, and a top already above his feet is no
 *   surface to it. It seats a landing on a rising rod, and it completes the scoop, a head rising
 *   through the feet of a player standing on a ledge (D6), when the head skips his exact height. A
 *   player whose feet were already below the head — on the floor in its column, or jumping up through
 *   it — is never caught, nor is one a head pressed down this frame. The lift goes through `moveBox`,
 *   so a ceiling or a shut door stops it. It runs after every rod's carry, so a rider sinking on one
 *   rod is caught by the next one rising past him.
 *
 * A player beside the rod is untouched: the body only blocks from the side once it is out (t ∈ [60,
 * 120)), and the head is a one-way top, so a walker is never trapped by a retracted rod.
 */
function stepPistons(sim: SimState): void {
  sim.pistonPinned = false
  const props = sim.props.props
  const p = sim.player
  const feetBefore = p.y + p.h
  let pressed = false
  for (let i = 0; i < props.length; i++) {
    const prop = props[i]
    if (prop.kind !== 'piston') continue
    const before = pistonBoxBefore(prop, sim.frames, PISTON_BEFORE)
    const now = pistonBox(prop, sim.frames, PISTON_NOW)
    // Whatever the rod is about to crush, an enemy under it is crushed with it: the corridor is not
    // something the rod ignores because a walker stands in it.
    if (rodRising(prop, sim.frames)) crushEnemiesUnder(sim, now)
    if (!overlapsColumnX(p, now)) continue

    const feet = p.y + p.h
    if (Math.abs(feet - before.y) <= RIDE_EPS) {
      // Carry: he stands on the head, so the head moves him by its own travel.
      const moved = moveBox(playerBox(p), 0, now.y - before.y, sim.map, echoPlatforms(sim.field), NO_BOXES)
      p.x = moved.x
      p.y = moved.y
      if (moved.hitTop) sim.pistonPinned = true
    } else if (pistonDescending(prop, sim.frames) && !pistonDrawn(prop) && now.y > before.y) {
      // Push-down: the head is descending into a player beneath it. He is beneath, not on top, when
      // his head is at or below the head's underside — a rider on the top has it far above and was
      // carried above. Only the descent pushes; the rise is passable (D5).
      if (p.y >= before.y + before.h - RIDE_EPS && now.y + now.h > p.y + EPS) {
        const moved = moveBox(playerBox(p), 0, now.y - before.y, sim.map, NO_BOXES, NO_BOXES)
        p.x = moved.x
        p.y = moved.y
        pressed = true
        // Blocked below — the floor — so the head has nowhere to push him: he is squashed, and dies.
        if (moved.hitBottom) sim.pistonPinned = true
      }
    }
  }

  if (p.vy < 0 || pressed) return
  for (let i = 0; i < props.length; i++) {
    const prop = props[i]
    if (prop.kind !== 'piston') continue
    const before = pistonBoxBefore(prop, sim.frames, PISTON_BEFORE)
    const now = pistonBox(prop, sim.frames, PISTON_NOW)
    const feet = p.y + p.h
    if (!overlapsColumnX(p, now) || feetBefore > before.y + EPS || feet <= now.y) continue
    p.y = moveBox(playerBox(p), 0, now.y - feet, sim.map, NO_BOXES, sim.solidBoxes).y
  }
}

/** Kill every live walker whose centre the rod's box overlaps — the crush takes the enemy too. */
function crushEnemiesUnder(sim: SimState, box: Box): void {
  const enemies = sim.enemies.enemies
  for (let i = 0; i < enemies.length; i++) {
    const e = enemies[i]
    if (e.dead || e.mode !== 'walk') continue
    if (e.x + e.w / 2 <= box.x || e.x + e.w / 2 >= box.x + box.w) continue
    if (!boxesOverlap(enemyBox(e), box)) continue
    e.dead = true
  }
}

/** True when two boxes overlap on both axes, by the same edge rule the collision code uses. */
function boxOverlaps(a: Box, b: Box): boolean {
  return a.x + a.w > b.x + EPS && a.x < b.x + b.w - EPS && a.y + a.h > b.y + EPS && a.y < b.y + b.h - EPS
}

/**
 * Move each moving wall to this frame and push a player it sweeps into ahead of it.
 *
 * The wall is solid to the player unless the push could not move him (he is pinned against
 * something): then it is left out of his collision for this frame, so he is never inside a solid.
 * The wall is always a solid to the warp (`fillWarpSolids`), so a warp into it is always refused.
 */
function stepMovingWalls(sim: SimState): void {
  const walls = sim.walls
  const p = sim.player
  for (let i = 0; i < walls.length; i++) {
    const wall = walls[i]
    const before = wall.x
    const now = movingWallX(wall, sim.frames)
    wall.prevX = before
    wall.x = now
    wall.box.x = now
    wall.box.y = wall.y
    const dx = now - before
    if (dx !== 0) {
      const pb = playerBox(p)
      if (boxOverlaps(pb, wall.box)) {
        const moved = moveBox(pb, dx, 0, sim.map, NO_BOXES, sim.solidBoxes)
        p.x = moved.x
        p.y = moved.y
      }
    }
    // Solid to the player only when he is not still inside it.
    if (!boxOverlaps(playerBox(p), wall.box)) sim.solidBoxes.push(wall.box)
  }
  // A boss that moves a wall himself: its wall is the same solid, in the same place in the step.
  if (sim.boss === null || sim.boss.stepWall === undefined) return
  sim.boss.stepWall(p.x, p.y, PLAYER_W, p.h, sim.field.echoes)
  const bossWall = sim.boss.wall
  if (bossWall !== undefined) stepBossWall(sim, bossWall)
  const bossWalls = sim.boss.walls
  if (bossWalls !== undefined) {
    for (let i = 0; i < bossWalls.length; i++) stepBossWall(sim, bossWalls[i])
  }
}

/**
 * Move a boss's own wall to this frame: a wall that grows into place pushes Pip out to its front side
 * (or the other side when the rock is there), a moving one pushes him ahead of it, and the wall is
 * solid to him unless he is still inside it — the moving wall's rule, so it never hurts or squeezes.
 */
function stepBossWall(sim: SimState, wall: BossWall): void {
  const p = sim.player
  wall.box.x = wall.x
  if (wall.grew !== 0 && boxOverlaps(playerBox(p), wall.box)) {
    const right = wall.box.x + wall.box.w - p.x
    const left = wall.box.x - (p.x + PLAYER_W)
    const first = wall.grew > 0 ? right : left
    const second = wall.grew > 0 ? left : right
    const moved = moveBox(playerBox(p), first, 0, sim.map, NO_BOXES, sim.solidBoxes)
    p.x = moved.x
    p.y = moved.y
    if (boxOverlaps(playerBox(p), wall.box)) {
      const back = moveBox(playerBox(p), second, 0, sim.map, NO_BOXES, sim.solidBoxes)
      p.x = back.x
      p.y = back.y
    }
  }
  const dx = wall.x - wall.prevX
  if (dx !== 0 && boxOverlaps(playerBox(p), wall.box)) {
    const moved = moveBox(playerBox(p), dx, 0, sim.map, NO_BOXES, sim.solidBoxes)
    p.x = moved.x
    p.y = moved.y
  }
  wall.prevX = wall.x
  if (!boxOverlaps(playerBox(p), wall.box)) sim.solidBoxes.push(wall.box)
}

/**
 * Fill `warpSolids`: every dynamic solid this frame, including one the player's own collision has
 * stepped aside for (a shut timed door he overlaps, a rod that has engulfed him, a wall pushing him).
 * The warp reads this list so a closed door, wall or shutter always refuses a warp into it, even
 * when it is not solid to the player. Pushing box references, so the step still allocates nothing.
 */
function fillWarpSolids(sim: SimState): void {
  const out = sim.warpSolids
  const walls = sim.warpWalls
  out.length = 0
  walls.length = 0
  for (let i = 0; i < sim.solidBoxes.length; i++) out.push(sim.solidBoxes[i])
  for (let i = 0; i < sim.gateBoxes.length; i++) walls.push(sim.gateBoxes[i])
  for (let i = 0; i < sim.switches.doors.length; i++) {
    const door = sim.switches.doors[i]
    if (!door.open) {
      out.push(door)
      walls.push(door)
    }
  }
  for (let i = 0; i < sim.timedDoors.length; i++) {
    const door = sim.timedDoors[i]
    if (!timedDoorOpen(door, sim.frames)) {
      out.push(door)
      walls.push(door)
    }
  }
  // The piston heads, as the warp's `heads`: where each really is right now, and where its clock
  // takes it over the next `WARP_PISTON_LOOKAHEAD_F` frames.
  let piston = 0
  for (let i = 0; i < sim.props.props.length; i++) {
    const prop = sim.props.props[i]
    if (prop.kind !== 'piston') continue
    const head = sim.pistonHeads[piston++]
    // Before this frame's move: that is where the head is when the warp puts Pip down, and
    // `stepPistons`, which moves it next, takes a rider standing on it from there.
    pistonBoxBefore(prop, sim.frames, head.now as BoxOut)
    pistonSweepBox(prop, sim.frames, WARP_PISTON_LOOKAHEAD_F, head.sweep as BoxOut)
    head.restTop = prop.y
    head.stroke = prop.clearance ?? PISTON_EXTEND_PX
  }
  for (let i = 0; i < sim.walls.length; i++) out.push(sim.walls[i].box)
  // The wall a boss moves himself, always refused to the warp, also while it is not solid to Pip.
  const bossWall = sim.boss === null ? undefined : sim.boss.wall
  if (bossWall !== undefined) out.push(bossWall.box)
  const bossWalls = sim.boss === null ? undefined : sim.boss.walls
  if (bossWalls !== undefined) {
    for (let i = 0; i < bossWalls.length; i++) out.push(bossWalls[i].box)
  }
}

/**
 * Start a switch-started timed door: Pip touching its nearest Echo switch opens it for
 * `SWITCH_TIMED_DOOR_OPEN_F` frames. An Echo on the switch does not start it — the world 3 rule for
 * 3-2 ("the switch starts the door timer; the Echo does not hold it"). The switch re-arms when Pip
 * steps off it, so a mistimed run can start the door again.
 */
function stepSwitchTimedDoors(sim: SimState): void {
  const doors = sim.timedDoors
  for (let i = 0; i < doors.length; i++) {
    const door = doors[i]
    if (door.switched !== true) continue
    let nearest: EchoSwitch | null = null
    let best = Number.POSITIVE_INFINITY
    for (let s = 0; s < sim.switches.switches.length; s++) {
      const sw = sim.switches.switches[s]
      const distance = Math.abs(sw.x + sw.w / 2 - (door.x + door.w / 2))
      if (distance < best) {
        best = distance
        nearest = sw
      }
    }
    if (nearest === null) continue
    const on = overlapsCell(sim.player, nearest.x, nearest.y)
    if (on && door.armed) {
      door.openUntil = sim.frames + SWITCH_TIMED_DOOR_OPEN_F
      door.armed = false
    } else if (!on) {
      door.armed = true
    }
  }
}

/** Scratch probe for the ceiling test, filled in place so the step still allocates nothing. */
const CRUSH_PROBE: BoxOut = { x: 0, y: 0, w: 0, h: 0 }

/** Where Pip stood on the frame a warp succeeded — one shared scratch, read before the next call. */
const WARP_FROM: BoxOut = { x: 0, y: 0, w: 0, h: 0 }

/**
 * True when an extending rod's body overlaps a player who is pinned under a ceiling: his centre is
 * inside the rod's column and solid geometry sits above his head within the rod's travel. That is the
 * crush a player standing in a crush column takes — the rod rising around him, with a ceiling to pin
 * him. A rod in open air only brushes him, which is why the ceiling is required.
 */
function pistonOverlapCrush(sim: SimState): boolean {
  const props = sim.props.props
  const player = playerBox(sim.player)
  for (let i = 0; i < props.length; i++) {
    const p = props[i]
    if (p.kind !== 'piston') continue
    if (!rodRising(p, sim.frames)) continue
    const box = pistonBox(p, sim.frames, sim.propScratch[i])
    if (!boxesOverlap(player, box)) continue
    if (!insidePistonColumn(player, box)) continue
    if (!solidAbove(sim, player)) continue
    return true
  }
  return false
}

/** True when the player's horizontal centre lies inside the piston box's span. */
function insidePistonColumn(player: Box, box: Box): boolean {
  const centre = player.x + player.w / 2
  return centre > box.x && centre < box.x + box.w
}

/** True when solid geometry sits above the player's head within the piston's extension travel. */
function solidAbove(sim: SimState, player: Box): boolean {
  const y = player.y - PISTON_EXTEND_PX
  if (y < 0) return false
  CRUSH_PROBE.x = player.x
  CRUSH_PROBE.y = y
  CRUSH_PROBE.w = player.w
  CRUSH_PROBE.h = PISTON_EXTEND_PX
  if (overlapsSolid(CRUSH_PROBE, sim.map)) return true
  for (let i = 0; i < sim.solidBoxes.length; i++) {
    if (boxesOverlap(CRUSH_PROBE, sim.solidBoxes[i])) return true
  }
  return false
}

/**
 * True when a piston kills Pip this frame: it pinned him against a ceiling while carrying him up, a
 * descending head pressed him into the floor (`stepPistons`, both via `pistonPinned`), or its rising
 * body is sweeping through him under solid geometry (`pistonOverlapCrush`). Every case is a pin; a
 * side or top brush in open air is never a crush.
 */
function crushedByPiston(sim: SimState): boolean {
  return sim.pistonPinned || pistonOverlapCrush(sim)
}

/**
 * The current room's Echo limit: the flat `echoLimit` on the old rule, or the entry for `sim.echoRoom`
 * on a level with `echoRooms`. Undefined for a room without a limit (or a level without either rule).
 */
export function currentRoomEchoLimit(sim: SimState): number | undefined {
  return sim.rules.echoLimit !== undefined
    ? sim.rules.echoLimit
    : roomEchoLimit(sim.rules.echoRooms, sim.echoRoom)
}

/** True while a pendulum's bob is carrying a ghost: the warp is refused while it holds it (5-3 § 5 rule 6). */
export function pendulumHoldsGhost(sim: SimState): boolean {
  const echoes = sim.field.echoes
  for (let i = 0; i < echoes.length; i++) if (echoes[i].pendulumSide !== undefined) return true
  return false
}

/** True while the level has the warp and a hold would be accepted now: the rope, the hint and the sounds read it. */
export function warpReady(sim: SimState): boolean {
  // Every dynamic solid (`fillWarpSolids`), so the rope and the rule agree on a door the player's own
  // collision stepped aside for; the well gates keep their end-of-platform exemption.
  return (
    simRoomWarp(sim) &&
    !pendulumHoldsGhost(sim) &&
    canWarp(sim.field, sim.map, sim.warpSolids, sim.player.h, sim.warpWalls, sim.pistonHeads)
  )
}

/** One scratch bob box and one scratch step input, so the pendulum's per-frame path allocates nothing. */
const PENDULUM_BOB: PendulumBox = { x: 0, y: 0, w: 0, h: 0 }
const THROWN_INPUT: {
  left: boolean
  right: boolean
  jump: boolean
  jumpPressed: boolean
  sprint: boolean
  echoPressed: boolean
  echoHeldF?: number
} = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false, echoHeldF: 0 }

/** True when the rules declare this pivot a smooth bob: it throws Pip but lets Echoes pass through. */
function isSmoothPendulum(p: { readonly col: number; readonly row: number }, list: readonly PendulumCell[] | undefined): boolean {
  if (list === undefined) return false
  for (let i = 0; i < list.length; i++) if (list[i]!.col === p.col && list[i]!.row === p.row) return true
  return false
}

/** The pendulum of `sim.pendulums` whose pivot is (x, y), or undefined. */
function pendulumAtPivot(sim: SimState, x: number, y: number): Pendulum | undefined {
  for (let i = 0; i < sim.pendulums.length; i++) {
    const p = sim.pendulums[i]
    if (p.x === x && p.y === y) return p
  }
  return undefined
}

/**
 * World 5's pendulum step, before the Echo tops are built (as `stepEchoForces`):
 *
 *  - a ghost the bob touches is taken along: it hangs 4 px in front of the bob, on the side away from
 *    where it was picked up, its top at the bob's centre; one ghost at a time, each ghost once;
 *  - a carried ghost is moved with the bob every frame, through tiles, and set down at the turning
 *    point on the other side of the pivot, where it stays hanging.
 */
function stepPendulums(sim: SimState): void {
  const list = sim.pendulums
  if (list.length === 0) return
  const echoes = sim.field.echoes
  const frame = sim.boss?.pendulumClock?.frame ?? sim.frames
  const swing = ((frame % 160) + 160) % 160
  // Carried ghosts follow their bob, and are set down at the far turning point.
  for (let i = 0; i < echoes.length; i++) {
    const e = echoes[i]
    const side = e.pendulumSide
    if (side === undefined) continue
    const pivot = pendulumAtPivot(sim, e.pendulumPivotX ?? 0, e.pendulumPivotY ?? 0)
    if (pivot === undefined) {
      e.pendulumSide = undefined
      continue
    }
    pendulumBobInto(pivot.x, pivot.y, frame, PENDULUM_BOB)
    e.x = pendulumHangX(PENDULUM_BOB.x, side)
    e.y = pendulumHangY(PENDULUM_BOB.y)
    // Set down on the frame of the turning point on the other side of the pivot; it stays there.
    if (swing === e.pendulumReleaseAt) e.pendulumSide = undefined
  }
  // A bob that touches a ghost takes it (one ghost at a time, and a ghost is taken once); a smooth bob
  // lets it pass through and leaves it where it is.
  for (let p = 0; p < list.length; p++) {
    const pivot = list[p]
    if (!pivot.carries) continue
    let carries = false
    for (let i = 0; i < echoes.length; i++) {
      if (echoes[i].pendulumSide !== undefined && echoes[i].pendulumPivotX === pivot.x && echoes[i].pendulumPivotY === pivot.y) {
        carries = true
        break
      }
    }
    if (carries) continue
    pendulumBobInto(pivot.x, pivot.y, frame, PENDULUM_BOB)
    for (let i = 0; i < echoes.length; i++) {
      const e = echoes[i]
      if (e.pendulumTaken === true || e.pendulumSide !== undefined) continue
      if (!pendulumOverlaps(e, PENDULUM_BOB)) continue
      const side = pendulumSideFor(e, pivot.x)
      e.pendulumTaken = true
      e.pendulumSide = side
      e.pendulumPivotX = pivot.x
      e.pendulumPivotY = pivot.y
      e.pendulumReleaseAt = pendulumReleaseAt(side)
      e.x = pendulumHangX(PENDULUM_BOB.x, side)
      e.y = pendulumHangY(PENDULUM_BOB.y)
      break
    }
  }
}

/**
 * World 5's pendulum blow, after Pip's step: a bob that overlaps Pip throws him, never hurts him.
 * Sideways `vx = 2` along the way the bob is going. A standing Pip is thrown up at `vy = -8` — 166 px
 * high whatever the keys, so holding Jump is not part of being thrown. An airborne Pip is only nudged
 * sideways once and keeps his own vertical speed (a jump into the bob keeps its arc). No second blow
 * for 40 f after a blow, nor for 40 f after a warp.
 */
function stepPendulumBlow(sim: SimState): void {
  const list = sim.pendulums
  if (list.length === 0 || sim.blowCooldownF > 0) return
  if (sim.boss?.pendulumBlow?.() === false) return
  const player = sim.player
  const pbox = playerBox(player)
  const frame = sim.boss?.pendulumClock?.frame ?? sim.frames
  for (let i = 0; i < list.length; i++) {
    const pivot = list[i]
    pendulumBobInto(pivot.x, pivot.y, frame, PENDULUM_BOB)
    if (!pendulumOverlaps(pbox, PENDULUM_BOB)) continue
    const stood = player.grounded
    player.vx = PENDULUM_BLOW_VX * pendulumDirection(frame)
    if (stood) {
      player.vy = PENDULUM_BLOW_VY
      sim.thrown = true
    } else {
      // In the air he is only pushed sideways (vx above), never lifted: a cue for drawing, text and
      // sound only, never a hit and never a rule.
      sim.pendulumPassF = PENDULUM_PASS_F
      sim.pendulumPassX = PENDULUM_BOB.x + PENDULUM_BOB.w / 2
      sim.pendulumPassY = PENDULUM_BOB.y + PENDULUM_BOB.h / 2
      sim.pendulumPassDir = pendulumDirection(frame)
    }
    player.grounded = false
    player.onPlatform = false
    player.coyote = 0
    player.jumpBuffer = 0
    if (player.climb) {
      player.climb = false
      player.climbLock = true
      player.letGo = true
    }
    sim.blowCooldownF = PENDULUM_BLOW_GAP_F
    return
  }
}

/** Every lamp of the current room, in its lamp order. */
function currentRoomLamps(sim: SimState) {
  return roomLamps(sim.rules.echoRooms, sim.echoRoom)
}

/** Lamp `i`'s state: the first lamp is `lampGhost` (kept in step with `lampGhosts[0]`), the rest are the list. */
function lampStateOf(sim: SimState, i: number): 'home' | 'carried' | 'out' {
  return i === 0 ? sim.lampGhost : (sim.lampGhosts[i] ?? 'home')
}

/** Set lamp `i`'s state, writing both `lampGhost` and the per-lamp list for the first lamp. */
function setLampState(sim: SimState, i: number, state: 'home' | 'carried' | 'out'): void {
  if (i === 0) sim.lampGhost = state
  if (i < sim.lampGhosts.length) sim.lampGhosts[i] = state
}

/** Keep the per-lamp lists and `lampClear` (the first lamp's) in step with `lampGhost`. */
function syncLampGhost(sim: SimState): void {
  if (sim.lampGhosts.length > 0) sim.lampGhosts[0] = sim.lampGhost
  sim.lampClear = sim.lampClears[0] ?? true
}

/** Every lamp of the current room lit again with its ghost home (restart, death, next flag). */
function resetLampGhosts(sim: SimState): void {
  const lamps = currentRoomLamps(sim)
  // The lamp hint starts over with the lamps: a death or a restart is a fresh attempt, and the
  // previous attempt's wasted ghost must not prompt Pip to walk back to the lamp from the flag.
  sim.lampHintF = 0
  sim.lampUsed = false
  sim.lampHint = false
  sim.lampHintX = sim.player.x
  sim.lampGhost = 'home'
  sim.lampGhosts.length = lamps.length
  sim.lampClears.length = lamps.length
  sim.lampEchoes.length = lamps.length
  for (let i = 0; i < lamps.length; i++) {
    sim.lampGhosts[i] = 'home'
    sim.lampClears[i] = true
    sim.lampEchoes[i] = null
  }
  syncLampGhost(sim)
}

/** Drop one Echo from the live list, compacting in place so the per-frame path stays allocation-free. */
function removeEcho(sim: SimState, echo: Echo | null): void {
  if (echo === null) return
  const echoes = sim.field.echoes
  let live = 0
  for (let i = 0; i < echoes.length; i++) if (echoes[i] !== echo) echoes[live++] = echoes[i]
  echoes.length = live
}

/** True when Pip's box touches the lamp's glass and post (one tile wide, two tiles high above its foot). */
function touchesLampBox(lamp: EchoLamp, p: { readonly x: number; readonly y: number; readonly h: number }): boolean {
  const box = lampBox(lamp)
  return p.x + PLAYER_W > box.x && p.x < box.x + box.w && p.y + p.h > box.y && p.y < box.y + box.h
}

/** True when Pip touches lamp `i` of the current room, or (for the first lamp) any lamp of an earlier room. */
function touchesLampAt(sim: SimState, lamps: readonly EchoLamp[], i: number): boolean {
  if (touchesLampBox(lamps[i]!, sim.player)) return true
  return i === 0 && touchesEarlierLamp(sim)
}

/** True when Pip touches a lamp of an earlier room: he can walk back into one after its flag. */
function touchesEarlierLamp(sim: SimState): boolean {
  const rooms = sim.rules.echoRooms
  if (rooms === undefined) return false
  for (let i = 0; i < sim.echoRoom && i < rooms.length; i++) {
    const { lamp, lamps } = rooms[i]!
    if (lamp !== undefined && touchesLampBox(lamp, sim.player)) return true
    if (lamps === undefined) continue
    for (let j = 0; j < lamps.length; j++) if (touchesLampBox(lamps[j]!, sim.player)) return true
  }
  return false
}

/**
 * Home -> carried: touching a lamp gives Pip its ghost (one per lamp, so a two-lamp room can give two;
 * a lamp already carried or out gives nothing). The lamps of earlier rooms share the ghost of the
 * current room's first lamp. Carried -> out is the Echo placement.
 *
 * Out -> carried, per lamp: once Pip has been clear of that lamp, touching its dark glass ends the
 * Echo it gave at once and he carries the ghost again — the walk he makes anyway is the wait. The
 * lamp stays dark and the beetle folds in the same moment, because the state is no longer `out`.
 */
function touchLamp(sim: SimState): void {
  const lamps = currentRoomLamps(sim)
  for (let i = 0; i < lamps.length; i++) {
    const touching = touchesLampAt(sim, lamps, i)
    const state = lampStateOf(sim, i)
    if (state === 'home') {
      if (!touching) continue
      setLampState(sim, i, 'carried')
      sim.echoesLeft += 1
      continue
    }
    if (state === 'out') {
      if (!touching) {
        sim.lampClears[i] = true
        continue
      }
      if (sim.lampClears[i] !== true) continue
      removeEcho(sim, sim.lampEchoes[i] ?? null)
      sim.lampEchoes[i] = null
      setLampState(sim, i, 'carried')
      sim.echoesLeft += 1
    }
  }
  syncLampGhost(sim)
}

/**
 * Out -> home on the first frame without a living Echo; a lamp room never restarts. Every lamp that
 * was out comes home together, so the last ghost means no lamp of the room still lit.
 */
function settleLampGhost(sim: SimState): void {
  const lamps = currentRoomLamps(sim)
  if (lamps.length === 0) return
  if (sim.field.echoes.length !== 0) return
  let out = false
  for (let i = 0; i < lamps.length; i++) {
    if (lampStateOf(sim, i) === 'out') {
      setLampState(sim, i, 'home')
      sim.lampClears[i] = true
      sim.lampEchoes[i] = null
      out = true
    }
  }
  if (out) {
    sim.echoesLeft = 0
    for (let i = 0; i < lamps.length; i++) if (lampStateOf(sim, i) === 'carried') sim.echoesLeft += 1
    syncLampGhost(sim)
    // The lamp is lit again: a room whose enemies return brings a stomped beetle back at its start
    // cell (5-4 § 10 point 1), so a wasted ghost does not leave the room without its step. A live enemy
    // the warp just moved (3's Mirror-Slime) stays where it is.
    restoreRoomEnemies(sim, sim.echoRoom, true)
  }
}

/**
 * The lamp hint: after a wasted ghost the room's lamp holds its ghost again, and a player who has
 * made no progress for `LAMP_HINT_F` frames (3 s) is shown that the way back is open. It applies
 * only once the room's lamp has given its ghost (taken or left), with every lamp of the room home and
 * no Echo out, and it clears the moment Pip moves on by a tile or takes the ghost. Drawing only: the
 * renderer lights the lamp and the shell shows the hint line; the sim never reads `lampHint`.
 */
function stepLampHint(sim: SimState): void {
  if (sim.rules.lampHint !== true) {
    sim.lampHint = false
    return
  }
  const lamps = currentRoomLamps(sim)
  if (lamps.length === 0) {
    sim.lampHint = false
    return
  }
  let home = true
  for (let i = 0; i < lamps.length; i++) if (lampStateOf(sim, i) !== 'home') home = false
  if (!home) sim.lampUsed = true
  if (Math.abs(sim.player.x - sim.lampHintX) >= LAMP_HINT_STEP_PX) {
    sim.lampHintX = sim.player.x
    sim.lampHintF = 0
  } else if (home && sim.lampUsed && sim.field.echoes.length === 0 && !sim.goalReached) {
    sim.lampHintF += 1
  } else {
    sim.lampHintF = 0
  }
  sim.lampHint = sim.lampHintF >= LAMP_HINT_F
}

/**
 * A shut gate never holds Pip inside its column when he is below it: a door that stands on a floor
 * (a solid tile under its bottom edge) and is shut while Pip is in its column, below that floor (in
 * 5-4 step 4's stream, under the gate), pushes him out to its left, the side he came from, so he is
 * not inside the shut gate and can walk back. A player in the doorway holds the door open
 * (`stepSwitches`); a player above the door, under a door that hangs in the air, or beside one is
 * left alone — 1-2's doors and the door-seal faults are untouched.
 */
function pushOutOfShutDoors(sim: SimState): void {
  if (sim.rules.shutGatePush !== true) return
  const p = sim.player
  const doors = sim.switches.doors
  for (let i = 0; i < doors.length; i++) {
    const door = doors[i]!
    if (door.open) continue
    if (p.x + PLAYER_W <= door.x + EPS || p.x >= door.x + door.w - EPS) continue
    const floorRow = Math.round((door.y + door.h) / TILE)
    if (!isSolid(tileAt(sim.map, Math.floor((door.x + door.w / 2) / TILE), floorRow))) continue
    if (p.y < (floorRow + 1) * TILE - EPS) continue
    const target = door.x - PLAYER_W
    if (target >= p.x) continue
    const moved = moveBox(playerBox(p), target - p.x, 0, sim.map, NO_BOXES, sim.solidBoxes)
    p.x = moved.x
  }
}

/**
 * True when the room's supply is spent and no lamp of it still burns: every lamp is out (none home,
 * none carried) and no Echo is left to place. A one-lamp room is `lampGhost === 'out'`.
 */
export function roomLampsOut(sim: SimState): boolean {
  if (sim.echoesLeft > 0 || sim.lampGhosts.length === 0) return false
  for (let i = 0; i < sim.lampGhosts.length; i++) if (lampStateOf(sim, i) === 'home') return false
  return true
}

/**
 * A room whose Echo rules begin before its flag (5-B room 4's corridor, `startsAtCol`) takes over as
 * soon as Pip reaches that column, so walking in gives the room's own lamp, supply and no warp before
 * the flag is claimed. The checkpoint and respawn stay at the previous room until the flag itself.
 */
function enterEchoRoomAtColumn(sim: SimState): void {
  const rooms = sim.rules.echoRooms
  if (rooms === undefined) return
  let target = sim.echoRoom
  while (target + 1 < rooms.length) {
    const next = rooms[target + 1]!
    if (next.startsAtCol === undefined || sim.player.x + PLAYER_W < next.startsAtCol * TILE) break
    target += 1
  }
  if (target === sim.echoRoom) return
  sim.field.echoes.length = 0
  sim.echoRoom = target
  sim.echoesLeft = roomStartSupply(rooms, target)
  resetLampGhosts(sim)
  sim.restartHold = 0
  sim.echoLampFlashF = 0
  sim.echoRelightF = -1
}

/**
 * Claim the next flag once Pip has reached it. A checkpoint claims the respawn point the first time he
 * passes its column and keeps it thereafter, one at a time in level order: passing a later flag without the
 * earlier one does not skip ahead.
 */
function claimNextCheckpoint(sim: SimState): void {
  const next = sim.nextCheckpoint
  if (next === null || !claimsCheckpoint(sim.player, next)) return
  // Assign only when the point actually moves: standing on the checkpoint runs this every frame,
  // and a fresh object each frame would break the zero-allocation budget.
  if (sim.respawn.x !== next.x || sim.respawn.y !== next.y) {
    sim.respawn = { x: next.x, y: next.y }
    // A new room starts at this checkpoint, so a limited room gets its full Echo supply back.
    if (sim.rules.echoLimit !== undefined) {
      sim.echoesLeft = sim.rules.echoLimit
    } else if (sim.rules.echoRooms !== undefined) {
      // The next room's rule applies at once; a room without a limit counts nothing. A living Echo
      // from the room just left does not stand in the next room: it fades as the flag is claimed.
      sim.field.echoes.length = 0
      sim.echoRoom = Math.min(sim.echoRoom + 1, sim.rules.echoRooms.length - 1)
      sim.echoesLeft = roomStartSupply(sim.rules.echoRooms, sim.echoRoom)
      resetLampGhosts(sim)
      sim.restartHold = 0
      sim.echoLampFlashF = 0
      sim.echoRelightF = -1
    }
  }
  sim.checkpoint = next
  // Advance to the next unclaimed flag; the last one stays current so standing on it keeps its
  // respawn armed.
  sim.nextCheckpointIndex = Math.min(sim.nextCheckpointIndex + 1, sim.checkpoints.length - 1)
  sim.nextCheckpoint = sim.checkpoints[sim.nextCheckpointIndex] ?? null
}

/** A step in which the boss carries Pip: he goes where it says, and only the cargo and the fight go on. */
function stepCarried(sim: SimState, boss: BossHook, place: BossCarry): void {
  const p = sim.player
  p.x = place.x
  p.y = place.feet - p.h
  p.vx = 0
  p.vy = 0
  p.grounded = false
  p.onPlatform = false
  p.coyote = 0
  p.jumpBuffer = 0
  p.climb = false
  sim.riding = -1
  sim.cargoRiding = -1
  sim.field.echoes.length = 0
  sim.nimbus.mounted = false
  sim.nimbus.peck = 0
  sim.stomped = NO_STOMPS
  sim.combo = 0
  if (sim.invuln > 0) sim.invuln -= 1
  stepCargo(sim.cargo, sim.frames, p.x + PLAYER_W, p, sim.enemies.enemies)
  boss.step(sim.field.echoes, sim.props.props)
  // A run that the debug URL started past a flag has that one still to claim: he is carried on from it for good.
  while (sim.nextCheckpointIndex < sim.checkpoints.length - 1 && sim.checkpoints[sim.nextCheckpointIndex].x + TILE < p.x) {
    sim.nextCheckpointIndex += 1
    sim.nextCheckpoint = sim.checkpoints[sim.nextCheckpointIndex]
  }
  claimNextCheckpoint(sim)
}

/**
 * One fixed step of the whole game. Deterministic, not pure: it mutates `sim` in place. Same state
 * plus the same input sequence gives the same result, which is what lets the level's own test and
 * the browser drive the identical simulation.
 */
export function stepSim(sim: SimState, input: SimInput): void {
  // A finished run is frozen. The tally shows the time the flag was touched, so the clock, Pip and
  // every entity stop on that frame — otherwise a player who keeps holding right walks off the
  // level behind the tally while the timer climbs (operator playtest, 2026-11-01). A retry builds a
  // fresh sim; nothing here can un-finish this one.
  sim.cameraStop = false
  if (sim.goalReached) return

  const map = sim.map
  const vxBefore = sim.player.vx
  const deathsBefore = sim.deaths
  const roomRestartsBefore = sim.roomRestarts
  sim.frames += 1
  sim.forceHit = false
  sim.echoLimitRefused = false
  sim.echoRefusal = null
  sim.flagGrew = false
  sim.echoLimitBlocked = false
  sim.echoPlacedThisStep = false
  if (sim.echoLampFlashF > 0) sim.echoLampFlashF -= 1
  if (sim.echoRelightF >= 0 && sim.echoRelightF < ECHO_LAMP_RELIGHT_F) sim.echoRelightF += 1
  if (sim.blowCooldownF > 0) sim.blowCooldownF -= 1
  if (sim.pendulumPassF > 0) sim.pendulumPassF -= 1

  if (sim.boss !== null && sim.boss.steer !== undefined) {
    const place = sim.boss.steer(sim.cargo, sim.player)
    if (place !== null) {
      stepCarried(sim, sim.boss, place)
      return
    }
  }

  // Place before the step, so a mid-air Echo can catch the player on the very frame it appears.
  // A limited room refuses a placement once its supply is spent, and counts each accepted one.
  if (input.echoPressed) {
    // A press is a new hold: one that leaves an Echo is spent on it, any other may warp.
    sim.warpFired = false
    sim.pendingRefusal = null
    sim.pendingLimitRefused = false
    const limited = currentRoomEchoLimit(sim) !== undefined
    // A room with the warp and a live Echo to warp to means the press may begin a warp hold: what
    // the press would say is held back until the key is let go (a tap) — a warp that fires says
    // nothing, and one that is refused shows only the warp's own words. (The warp may still be
    // refused at the threshold, e.g. a rod in the Echo's box: the hold is offered all the same.)
    const holdOffered = simRoomWarp(sim) && sim.field.echoes.length > 0
    if (!sim.player.climb && limited && sim.echoesLeft <= 0) {
      // Out of Echoes: the press cannot place. With none alive, or with no warp on offer, the bubble
      // says why now; with an Echo alive and a warp on offer the reason waits for the release.
      sim.echoLimitBlocked = true
      sim.placingHold = false
      if (sim.field.echoes.length === 0 || !holdOffered) sim.echoLimitRefused = true
      else sim.pendingLimitRefused = true
    } else {
      // The placement itself returns the reason when it refuses: the bubble shows that result and
      // never works the reason out a second time. Climbing a net is one of its checks ('net').
      const box = playerBox(sim.player)
      // The ghost placed is the newest one in hand: the last carried lamp goes out and keeps the Echo
      // it gave. A room may give that lamp's ghost a life of its own (B-1 step 5's first lamp, 330 f),
      // read before the placement so the Echo is born with its lamp's life; never shorter than the
      // run's own life, so the lifetime assist still lengthens it.
      let outLamp = -1
      for (let i = sim.lampGhosts.length - 1; i >= 0; i--) {
        if (lampStateOf(sim, i) === 'carried') {
          outLamp = i
          break
        }
      }
      const runLife = sim.rules.echoLifeF ?? echoLifeFor(sim.assists.longEcho)
      const lampLife = roomLampLifeF(sim.rules.echoRooms, sim.echoRoom, outLamp)
      const lifeFrames = lampLife === undefined ? runLife : Math.max(lampLife, runLife)
      const placement = echoPlacement(sim.field, box, map, {
        lifeFrames,
        // The timer ring follows a lamp's own life only when the lamp gave more than the run's own: a
        // 360 f Echo (lifetime assist, 1-S) keeps the shipped ring.
        ringLife: lifeFrames > runLife ? lifeFrames : undefined,
        oneAtATime: sim.rules.oneEcho === true,
        momentumVx: simRoomMomentumEcho(sim) ? echoPlacedSpeed(sim, input.sprint) : null,
        maxEchoes: sim.rules.echoBudget ?? Infinity,
        solids: bossSolidsInto(sim),
        barred: echoBarredBy(sim, box),
        climbing: sim.player.climb,
        grounded: sim.player.grounded,
        wallSignOnGround: sim.rules.wallSignOnGround === true,
        echoMouths: sim.rules.echoMouths,
        gearHoleNoRoom: sim.rules.gearHoleNoRoom === true,
        shutGateNoRoom: sim.rules.shutGateRefusesEcho === true,
      })
      sim.placingHold = placement.placed
      if (sim.placingHold) sim.echoPlacedThisStep = true
      if (placement.placed) sim.echoRefusal = null
      else if (holdOffered) sim.pendingRefusal = placement.refusal
      else sim.echoRefusal = placement.refusal
      if (sim.placingHold && limited) {
        sim.echoesLeft -= 1
        const lamps = currentRoomLamps(sim)
        if (lamps.length > 0) {
          // The ghost placed is the newest one in hand: its lamp goes out and keeps the Echo it gave.
          for (let i = sim.lampGhosts.length - 1; i >= 0; i--) {
            if (lampStateOf(sim, i) === 'carried') {
              setLampState(sim, i, 'out')
              sim.lampEchoes[i] = sim.field.echoes[sim.field.echoes.length - 1] ?? null
              // An Echo left beside the lamp is not taken back in the same breath: he must be clear once.
              sim.lampClears[i] = !touchesLampAt(sim, lamps, i)
              break
            }
          }
          syncLampGhost(sim)
        }
        if (sim.rules.echoRooms !== undefined) sim.echoLampFlashF = ECHO_LAMP_FLASH_F
      }
      if (!sim.placingHold && sim.player.grounded) sim.boss?.echoRefusedOnFloor?.()
    }
  }

  stepCargo(sim.cargo, sim.frames, sim.player.x + PLAYER_W, sim.player, sim.enemies.enemies)
  // Where each rod stops this frame: the terrain above it, narrowed by any Echo in its stroke.
  updatePistonStops(sim)

  // A closed door is solid, and so is a prop that is solid this frame — a piston while extended.
  // The door state is the switch result from the previous step — the state the
  // player is walking into — and `stepSwitches` below refreshes it for the next frame.
  closedDoors(sim.switches, sim.solidBoxes)
  // In a level with `echoRooms` a sliding shell is stopped by a shut Echo door (and nothing else dynamic:
  // a raised beetle is solid to Pip, not to a shell, which kills it). Every other level keeps the shells it
  // was built with, which fly through.
  if (sim.rules.echoRooms !== undefined) closedDoors(sim.switches, SHELL_DOORS)
  else SHELL_DOORS.length = 0
  fillSolidProps(sim, sim.solidBoxes)
  // A shut timed door is solid exactly like a closed Echo door; an open one is not in the list.
  fillTimedDoors(sim.timedDoors, sim.frames, playerBox(sim.player), sim.solidBoxes)
  // The moving walls sweep to this frame and push a player in their path ahead of them.
  stepMovingWalls(sim)
  // A glow well's shut gates: solids, but a gate that only touches the end of an Echo's platform
  // does not refuse a warp onto the free spot beside it.
  sim.gateBoxes.length = 0
  fillWellGates(sim.wells, sim.gateBoxes)
  for (let i = 0; i < sim.gateBoxes.length; i++) sim.solidBoxes.push(sim.gateBoxes[i])
  // World 4's forces move the Echoes before the one-way tops are built, so a platform is at the spot
  // a force put it this frame rather than one frame behind.
  stampEchoPrevX(sim)
  // World 5's pendulum: a carried ghost moves with its bob, through tiles, before the Echo tops are built.
  stepPendulums(sim)
  STANDING_BEFORE = echoUnderFoot(sim)
  // The boss's own solids (its `solidsFor`: barriers, posts, roofs) are real walls for the Echoes too:
  // a ghost the wind carries into one stops at its side, the same as at a tile. They are in the
  // warp's solid list too, so a warp never lands in a boss solid (the shutter, the duct fillers).
  sim.boss?.solidsFor?.(sim.player, sim.solidBoxes)
  // The warp reads every dynamic solid, including one the player's collision stepped aside for.
  fillWarpSolids(sim)
  stepEchoForces(sim, jumpsThisFrame(sim.player, input), input.jump === true)
  // Pip's own share of the solid cargo goes in after the Echoes have moved: which piece blocks depends on
  // whose box is asked, and `stepEchoForces` has asked for each Echo.
  fillSolidCargo(sim, playerBox(sim.player), sim.solidBoxes)
  // A raised Royal Beetle is solid to Pip, so nobody walks through it; the box moves with it.
  fillBeetleSolids(sim, sim.solidBoxes)

  // World 3's warp resolves in the input phase, after the placement and the frame's solids are
  // filled, and before the step: the arrival frame begins at the Echo's box with zero velocity, and
  // the normal physics step then applies to it. It reads `solidBoxes` because W4 refuses a spot a
  // piston or a closed door has moved into, and neither is in the tile map.
  // It fires on the threshold frame alone, so one hold is one warp however long the key stays down.
  // `warpFrom` is Pip's box on a successful warp frame (the spot he warped away from), passed to the
  // enemies below so a Mirror-Slime can leap to it; a refused warp leaves it null.
  let warpFrom: Box | null = null
  sim.warpRefused = false
  if (simRoomWarp(sim)) {
    // Threshold-crossing, not an exact frame: a dropped frame must not skip the warp, and the latch
    // is what makes one hold one warp however long the key stays down.
    const heldF = input.echoHeldF ?? 0
    if (heldF === 0) {
      sim.warpFired = false
      sim.placingHold = false
      // Let go before the warp fired: the reason the press held back is said now (a tap).
      if (sim.pendingRefusal !== null) {
        sim.echoRefusal = sim.pendingRefusal
        sim.pendingRefusal = null
      }
      if (sim.pendingLimitRefused) {
        sim.echoLimitRefused = true
        sim.pendingLimitRefused = false
      }
    }
    if (!sim.warpFired && !sim.placingHold && heldF >= WARP_HOLD_F) {
      sim.warpFired = true
      // The warp is under way: what the press held back is dropped. A warp that fires shows no
      // refusal; one that is refused shows only the warp's own words (NO ROOM).
      sim.pendingRefusal = null
      sim.pendingLimitRefused = false
      WARP_FROM.x = sim.player.x
      WARP_FROM.y = sim.player.y
      WARP_FROM.w = PLAYER_W
      WARP_FROM.h = sim.player.h
      // A bob holding a ghost refuses the warp until the frame it lets go (5-3 § 5 rule 6).
      const arrival = pendulumHoldsGhost(sim) ? null : consumeWarp(sim.field, map, sim.player.h, sim.warpSolids, sim.warpWalls, sim.pistonHeads)
      if (arrival === null) {
        sim.warpRefused = true
      } else {
        warpFrom = WARP_FROM
        sim.player.x = arrival.x
        sim.player.y = arrival.y
        sim.player.vx = 0
        sim.player.vy = 0
        sim.player.grounded = false
        // A warp ends a throw and keeps the pendulum from blowing him for 40 f (5-3 § 5 rule 3).
        sim.thrown = false
        sim.blowCooldownF = PENDULUM_BLOW_GAP_F
        // He left the deck he stood on, so nothing may carry him from the place he arrives at.
        sim.cargoRiding = -1
        sim.player.climb = false
        sim.player.climbLock = false
        sim.player.letGo = false
        // He left the Echo he stood on, and the place he arrives at carries him by nothing: no
        // pre-warp standing, sideways carry or jump drift follows him through the warp.
        STANDING_BEFORE = null
        FORCE_CARRIER = null
        FORCE_CARRIED_DX = 0
        FORCE_CARRIED_KINDS = 0
        FORCE_JUMP_DX = 0
        FORCE_JUMP_VX = 0
      }
    }
  } else if (sim.pendingRefusal !== null || sim.pendingLimitRefused) {
    // The room's warp went away while the key was held: say what the press held back.
    if (sim.pendingRefusal !== null) {
      sim.echoRefusal = sim.pendingRefusal
      sim.pendingRefusal = null
    }
    if (sim.pendingLimitRefused) {
      sim.echoLimitRefused = true
      sim.pendingLimitRefused = false
    }
  }
  // The momentum Echoes move before the player's step and take a standing Pip with them, the same
  // way `rideTreads` moves a windmill's rider.
  const echoDx = stepMomentumEchoes(sim, input.jumpPressed)
  // The windmill treads move to this frame and take Pip with them, before his own step.
  rideTreads(sim)
  rideCargo(sim, input.down === true && input.up !== true)
  // The rods move to this frame too, carrying or lifting Pip — and pinning him if they cannot.
  stepPistons(sim)

  // Nimbus's glide caps the fall at 1 px/f before the move, so the cap holds on the frame it is set.
  const preStepVy = sim.player.vy
  const wasGrounded = sim.player.grounded
  // Off a net's last rung he drops up to one climbing step before he lands, and that is still the step off.
  // A jump off it is not, however slowly he falls past its peak, and nor is the bounce off a fleeing Nimbus.
  const thrown = sim.nimbus.nimbus !== null && sim.nimbus.nimbus.flee > 0
  const offNet = sim.player.climb || (sim.player.letGo && !thrown && preStepVy >= 0 && preStepVy <= CLIMB_SPEED)
  // Water suspends gravity: the buoyancy below is then the whole of Pip's vertical motion. Flowing
  // water is still water with a current, so it suspends gravity too. Read before the step, so the
  // frame he enters water is already floated.
  const inWater =
    zoneOfKind(playerBox(sim.player), sim.forceZones, 'water') !== null ||
    zoneOfKind(playerBox(sim.player), sim.forceZones, 'flowing-water') !== null
  const fallCap = inWater ? 0 : glideFall(sim.nimbus, input.jump, MAX_FALL)
  // Rising from a pendulum's throw, left and right steer or brake at once, with neither pressed he
  // coasts on the blow's arc; the Echo key works, and a jump press does nothing (5-3 § 5 rule 3).
  const thrownRising = sim.thrown && sim.player.vy < 0
  let stepInput: SimInput = input
  if (thrownRising) {
    THROWN_INPUT.left = input.left
    THROWN_INPUT.right = input.right
    THROWN_INPUT.jump = false
    THROWN_INPUT.jumpPressed = false
    THROWN_INPUT.sprint = input.sprint
    THROWN_INPUT.echoPressed = input.echoPressed
    THROWN_INPUT.echoHeldF = input.echoHeldF
    stepInput = THROWN_INPUT
  }
  stepPlayer(sim.player, stepInput, map, sim.platforms, fallCap, sim.solidBoxes, thrownRising)
  if (sim.thrown && (sim.player.vy >= 0 || sim.player.grounded)) sim.thrown = false
  // The blow comes after Pip's step: the bob throws him, never hurts him.
  stepPendulumBlow(sim)
  touchLamp(sim)
  // A jump from a fan-driven Echo takes the drift when Pip was slower than it, and keeps his own
  // speed when faster — applied after his step, whose Echo grip friction would otherwise clear it.
  if (FORCE_JUMP_DX !== 0) {
    if (Math.abs(FORCE_JUMP_VX) < Math.abs(FORCE_JUMP_DX)) sim.player.vx = FORCE_JUMP_DX
    else sim.player.vx = FORCE_JUMP_VX
  }
  // Wind pushes, water lifts, a conveyor carries and a blade cuts — after his own step, so no force
  // is cancelled by friction and none can move him through a wall. An Echo at his feet is read so an
  // updraft does not lift him off it and a fan does not push him while the Echo carries him.
  const onEcho =
    sim.cargoRiding < 0 &&
    sim.player.grounded &&
    platformUnder(playerBox(sim.player), echoPlatforms(sim.field)) !== null
  sim.forceHit = applyForcesToPip(
    sim.player,
    sim.forceZones,
    map,
    sim.frames,
    sim.solidBoxes,
    onEcho,
    FORCE_CARRIED_KINDS,
    sim.boss?.fanClock ?? FAN_CLOCK,
    sim.boss?.forceControl,
  ).hit
  sim.riding = treadUnderfoot(sim)
  // After the forces, so where they left him decides: wind that pushes him past a deck's end or water that
  // lifts him off it takes him from the deck this frame, with the deck's speed.
  boardCargo(sim, wasGrounded, offNet, echoDx)
  hitBlocks(sim)
  collectRelicCoins(sim.relicCoins, playerBox(sim.player))
  collectGlowSeeds(sim.wells, playerBox(sim.player))
  stepGlowWells(sim.wells)
  if (lightHurts(sim.wells, playerBox(sim.player))) sim.forceHit = true

  // A landing on Nimbus mounts it. `preStepVy` is the fall speed he arrived with, since stepPlayer
  // has already zeroed it if he hit the ground.
  mountNimbus(sim.nimbus, playerBox(sim.player), preStepVy)

  // Enemies move after the player, so a stomp is tested against the position he actually reached.
  // The Echo list is passed so a Chaser-Bot can target the nearer of Pip and an Echo, and `warpFrom`
  // so a Mirror-Slime can leap to the spot a warp this frame left.
  // The moving platforms go in as the crabs' supports — windmill treads, piston heads and cargo —
  // never the Echoes (a placed ghost is not ground) and never a hard-coded row.
  // A Royal Beetle's spikes come up when the room's last lamp goes out — the moment the Echo is left,
  // not when it fades — and stay up while the supply is empty. A room without a limit never raises them.
  // A room with no Echo at all (`echoes: 0`) is no Echo puzzle: nothing of it raises a beetle.
  const roomLimit = currentRoomEchoLimit(sim)
  const lampRoom = currentRoomLamps(sim).length > 0
  const lampsOut = roomLimit !== undefined && roomLimit > 0 && (lampRoom ? roomLampsOut(sim) : sim.echoesLeft <= 0)
  const events = stepEnemies(
    sim.enemies,
    playerBox(sim.player),
    sim.player.vy,
    map,
    echoPlatforms(sim.field),
    warpFrom,
    sim.supports,
    sim.cargo.cargo,
    sim.rules.gullGuards === true,
    lampsOut,
    sim.echoRoom,
    SHELL_DOORS,
    sim.rules.beetleWaitWide === true,
  )
  sim.stomped = events.stomped
  // A Dream-Eater that finished its ring and reached the Echo ate it: gone at once, whatever its life.
  for (let i = 0; i < events.eaten.length; i++) removeEcho(sim, events.eaten[i] as Echo)
  // A guarding gull throws him down whatever else happens, so no jump and no hit carries him past it.
  if (events.knocked) {
    sim.player.vy = MAX_FALL
    sim.player.grounded = false
    sim.player.coyote = 0
    if (sim.player.climb) {
      sim.player.climb = false
      sim.player.climbLock = true
      sim.player.letGo = true
    }
  }

  // A peck: the run key, while mounted, reaches 24 px forward and defeats Gear-Goombas and Gust-Wings.
  const facing: -1 | 1 = input.left && !input.right ? -1 : 1
  if (sim.nimbus.mounted && input.sprint && sim.nimbus.peck <= 0) startPeck(sim.nimbus)
  stepPeck(sim.nimbus, playerBox(sim.player), facing, sim.enemies)

  // Shells: hold the run key to carry one, touch it without to kick it away, release to drop it.
  // Moving a dropped shell out of a ceiling or a shut gate belongs to the `echoRooms` levels, as the gate rule does.
  if (sim.enemies.carried !== null && !input.sprint) {
    if (sim.rules.echoRooms !== undefined) dropShell(sim.enemies, facing, map, SHELL_DOORS)
    else dropShell(sim.enemies, facing)
  }
  touchShell(sim.enemies, playerBox(sim.player), facing, input.sprint)

  for (const _ of events.stomped) {
    sim.combo += 1
    sim.score += comboValue(sim.combo)
    sim.player.vy = -STOMP_BOUNCE
    sim.player.grounded = false
  }

  // A stomp chain is broken by landing, and an Echo landing counts as landing.
  if (sim.player.grounded) sim.combo = 0

  // --- the Mushroom and the tier it buys
  stepMushrooms(sim.powers, map)
  if (collectMushrooms(sim.powers, playerBox(sim.player)) > 0 && sim.power === 'small') {
    setTier(sim, 'super')
  }

  // --- the boss: advance the fight, then ask whether a live hazard is touching Pip. Stepping first
  // means a hazard that appears this frame is tested against the position he actually reached.
  let bossHit = false
  if (sim.boss !== null) {
    sim.boss.step(sim.field.echoes, sim.props.props)
    sim.boss.pushOut?.(sim.player, map, sim.solidBoxes)
    bossHit = sim.boss.hits(
      sim.player.x,
      sim.player.y,
      PLAYER_W,
      sim.player.h,
      sim.field.echoes,
      sim.props.props,
    )
    // A falling player on the weak point hurts the Baron, not himself — the bounce is the stomp's.
    const falling = sim.player.vy > 0
    if (sim.boss.strike(
      sim.player.x,
      sim.player.y,
      PLAYER_W,
      sim.player.h,
      falling,
      sim.field.echoes,
      sim.props.props,
    )) {
      // A hit may give Pip its own velocity (the Stormwright's throw towards the middle); otherwise
      // it is the plain stomp bounce.
      const throwBump = sim.boss.strikeBump?.(sim.player.x, sim.player.y, PLAYER_W, sim.player.h)
      if (throwBump !== null && throwBump !== undefined) {
        sim.player.vx = throwBump.vx
        sim.player.vy = throwBump.vy
      } else {
        sim.player.vy = -STOMP_BOUNCE
      }
      sim.player.grounded = false
    } else if (sim.boss.bump !== undefined) {
      // A landing that was not a hit may still push Pip off (FISTS' CLANG and CLONK); it never
      // hurts. A boss without `bump` takes no part in this branch at all.
      const bump = sim.boss.bump(
        sim.player.x,
        sim.player.y,
        PLAYER_W,
        sim.player.h,
        falling,
        sim.field.echoes,
        sim.props.props,
      )
      if (bump !== null) {
        sim.player.vx = bump.vx
        sim.player.vy = bump.vy
        sim.player.grounded = false
      }
    }
    // The last hit wins the fight: the level is complete on the boss's own defeat, not on a later
    // walk to the goal tile. Setting `goalReached` here hands the run to the finish path (and, on
    // 1-B, the ending) exactly as a flag touch does for every other level.
    if (sim.boss.defeated()) sim.goalReached = true
    // A round that ends every live Echo (the Prism Keeper's round 3): they end here, before this step's
    // Echo aging and before the next frame's warp, so a ghost left over the dome cannot carry the hit.
    if (sim.boss.endsEchoes?.() === true) sim.field.echoes.length = 0
  }

  // --- the Royal Chaser's catch (5-2 § 5 rule 6): touching him at any side restarts the room at its
  // flag, counted like a death — small or grown, and during the frames of invincibility too. It is not
  // damage, so neither the tier nor the invincibility window nor the assist can swallow it.
  // --- damage: a hit while mounted throws Pip off Nimbus (no damage to Pip); otherwise Super drops
  // to Small and Small is death. Invincibility swallows both. A crushing piston joins the enemy hit on
  // this same path.
  // The invincibility assist short-circuits the whole damage path: no death, no respawn, no tier
  // drop. The hit-invincibility window below is a different thing — it is what the build shipped.
  if (events.caught) {
    sim.lastDeath = 'hazard'
    sim.deaths += 1
    respawnPlayer(sim)
  } else if (!sim.assists.invincible && sim.invuln === 0 && (events.hit || crushedByPiston(sim) || bossHit || sim.forceHit)) {
    if (sim.nimbus.mounted) {
      throwOff(sim.nimbus)
      sim.player.vy = -STOMP_BOUNCE
      sim.player.grounded = false
      // Thrown off the mount mid-climb: he lets go of the net too, so the bounce is not cancelled
      // by the climb step and he cannot re-grab until he is clear of it.
      if (sim.player.climb) {
        sim.player.climb = false
        sim.player.climbLock = true
        sim.player.letGo = true
      }
    } else if (
      bossHit &&
      !events.hit &&
      !crushedByPiston(sim) &&
      !sim.forceHit &&
      sim.boss?.freeHit?.(sim.player.x, sim.player.y, PLAYER_W, sim.player.h) === true
    ) {
      // The Prism Keeper's first blow on Pip in round 2's cage: it costs nothing. He blinks (the
      // hit-invulnerability flicker) and keeps his tier; the boss's own bump has thrown him.
      sim.invuln = INVULN_F
    } else {
      const hit = applyHit(sim.power)
      if (hit.died) {
        sim.lastDeath = 'hazard'
        sim.deaths += 1
        respawnPlayer(sim)
      } else {
        setTier(sim, hit.tier)
        sim.invuln = INVULN_F
        // A hit knocks him off the net: he falls and cannot re-grab until he is clear of it.
        if (sim.player.climb) {
          sim.player.climb = false
          sim.player.climbLock = true
          sim.player.letGo = true
        }
      }
    }
  }
  if (sim.invuln > 0) sim.invuln -= 1

  stepNimbus(sim.nimbus)
  tickEchoes(sim.field)
  settleLampGhost(sim)
  stepSwitches(sim.switches, playerBox(sim.player), echoPlatforms(sim.field), sim.enemies.enemies, sim.rules.echoRooms !== undefined, sim.frames, sim.rules.pairedLatch === true)
  // A ghost left on a slime-only plate is refused: the plate answers the Mirror-Slime alone, and the
  // shell raises its usual refusal bubble and sound while the ghost sits on it (`plateRefused`).
  sim.plateRefused = false
  if (sim.field.echoes.length > 0) {
    const echoesNow = echoPlatforms(sim.field)
    for (let i = 0; i < sim.switches.switches.length; i++) {
      const sw = sim.switches.switches[i]!
      if (sw.slimeOnly === true && ghostPressesSwitch(sw, echoesNow, true)) {
        sim.plateRefused = true
        break
      }
    }
  }
  pushOutOfShutDoors(sim)
  stepLampHint(sim)
  stepSwitchTimedDoors(sim)
  // A deck is ground to launch from again, unlike an Echo or a windmill's tread. An Echo can be placed
  // standing on it, so the refill waits while two are alive: the one he came on and the one he leaves on.
  const deckRefills = sim.cargoRiding >= 0 && sim.field.echoes.length < DECK_ECHOES
  refreshAirCharges(sim.field, playerBox(sim.player), map, sim.platforms, sim.assists.recharge || deckRefills)
  sim.boss?.echoKey?.(sim.field.echoes.length === 0 || warpReady(sim), sim.field.airCharges > 0)
  // Operator decision 2026-11-29: a checkpoint claims when the player passes its column, at any
  // height — jumping over it or taking a lower route must not lose the respawn they visibly passed.
  // A level that passes below a flag before it reaches it opts that one flag out (`claimsCheckpoint`).
  // Only the midpoint flag grants Super — the spec's rule, so the second half of the level is played
  // with the tier the first half earned, while an earlier respawn point stays a pure respawn.
  enterEchoRoomAtColumn(sim)
  claimNextCheckpoint(sim)

  // The midpoint flag grants Super whenever Pip stands on its tile — not once, and not only while it
  // is the flag being claimed. A jump that claims its column mid-air must not lose the reward, and a
  // death that puts Pip back on the tile must re-arm him; the tile test is what keeps a jump-over
  // from growing him in mid-air and moving the jump geometry the golden replay pins.
  const midpoint = sim.superCheckpoint
  if (midpoint !== null && sim.power === 'small' && overlapsTile(sim.player, midpoint)) {
    setTier(sim, 'super')
    // Only a growth that really happened: under a low ceiling `setTier` keeps him small.
    sim.flagGrew = (sim.power as PowerTier) === 'super'
  }

  // A pit kills regardless of tier, and puts Pip back with no key press — on the same frame, which
  // is what makes the 300 ms bound trivially true.
  if (sim.player.y > map.rows * TILE) {
    sim.lastDeath = 'pit'
    sim.deaths += 1
    respawnPlayer(sim)
  }

  // The sign teaches the Echo just before the gap that needs it, once per run.
  if (sim.sign !== null && overlapsTile(sim.player, sim.sign)) sim.signSeen = true

  // The hint stone teaches by being played: jumping into the `?` above it sets the latch, and the
  // shell keeps its one line up while Pip stays near. The stone is off the running line, so the
  // autopilot never touches it and nothing here can gate a clear.
  if (sim.hintStone !== null && !sim.hintSeen) {
    // Only the `?` cell counts, never the stone's own cell: a player standing beside the stone
    // already overlaps its cell, so including it would make the hint fire for walking past.
    if (overlapsCell(sim.player, sim.hintStone.x, sim.hintStone.y - TILE)) sim.hintSeen = true
  }

  // A secret switch latches on the first touch and never clears. It is not the Echo switch: it does
  // not hold a door, and the shell reads the latch once to unlock the secret level on the map. The
  // loop allocates nothing and stops at the first touch, so the zero-allocation budget holds.
  if (!sim.secretSwitchTouched) {
    for (let i = 0; i < sim.secretSwitches.length; i++) {
      if (overlapsTile(sim.player, sim.secretSwitches[i])) {
        sim.secretSwitchTouched = true
        break
      }
    }
  }

  const goalSealed = sim.boss !== null && sim.boss.sealsGoal === true && !sim.boss.defeated()
  if (!goalSealed && overlapsGoal(sim.player, sim.goal)) sim.goalReached = true

  // World 5's limited room restarts at once with all Echoes when the supply is spent, no Echo is
  // alive to warp to, and Pip can no longer finish the room without an Echo. The finishability is
  // the Echo-free reachability built at load (`src/game/room-restart.ts`), refined by the moving
  // walls and the switch-started doors of this frame; a room whose exit is still reachable — or a
  // moving wall he is already on the exit side of, or a door open and reachable before it shuts —
  // never trips it. Reaching the next checkpoint already refilled the count above.
  // With Echoes still in the supply the question is only asked of a Pip standing on a floor, and only
  // about height: one too deep for every Echo left to climb out of is as lost as with none.
  if (sim.rules.echoLimit !== undefined) {
    if (
      !sim.goalReached &&
      (sim.echoesLeft <= 0 || sim.player.grounded) &&
      sim.field.echoes.length === 0 &&
      sim.roomRegions !== null
    ) {
      const exitIndex = exitIndexFor(sim.roomRegions, sim)
      if (
        sim.echoesLeft <= 0
          ? canFinishWithoutEcho(sim.roomRegions, sim, exitIndex)
          : canClimbOut(sim.roomRegions, sim, exitIndex, sim.echoesLeft)
      ) {
        sim.restartHold = 0
      } else {
        // A short grace: the state must hold for RESTART_GRACE_F frames, so a single frame that only
        // looks dead while Pip can still act never restarts the room.
        sim.restartHold += 1
        if (sim.restartHold >= RESTART_GRACE_F) {
          sim.restartHold = 0
          sim.roomRestarts += 1
          respawnPlayer(sim)
        }
      }
    } else {
      sim.restartHold = 0
    }
  } else if (sim.rules.echoRooms !== undefined) {
    // World 5's per-room rule: a limited room with its supply spent, no Echo alive, and Pip standing
    // on something outside the room's won places restarts at its checkpoint after the same grace.
    // In a won place, in the air, hanging in a net, or with Echoes still left it never restarts. A room
    // that gives no Echo at all (`echoes: 0`) has no supply to spend and never restarts either.
    const room = sim.rules.echoRooms[sim.echoRoom]
    const limited = room !== undefined && room.echoes !== null && room.echoes > 0
    // Floating in water counts like standing: he cannot jump out of a basin and never becomes grounded.
    // The water probe reaches 2 px below his feet, because he bobs a fraction above the surface.
    const water = { x: sim.player.x, y: sim.player.y, w: PLAYER_W, h: sim.player.h + 2 }
    const standing =
      sim.player.grounded ||
      zoneOfKind(water, sim.forceZones, 'water') !== null ||
      zoneOfKind(water, sim.forceZones, 'flowing-water') !== null
    const spent =
      limited &&
      room !== undefined &&
      currentRoomLamps(sim).length === 0 &&
      sim.echoesLeft <= 0 &&
      sim.field.echoes.length === 0 &&
      standing &&
      !inWonPlace(room, sim.player.x, sim.player.y, sim.player.h)
    // A boss may name a place nobody can win from (the Clockmaker's last floor): with the invincible assist
    // no blow sends Pip back from there, so the room does, unless he still has a ghost to use.
    const stranded =
      sim.assists.invincible &&
      sim.echoesLeft <= 0 &&
      sim.field.echoes.length === 0 &&
      sim.boss?.stranded?.(sim.player) === true
    // Room 4's floor is out of reach of its lamp and lever: with the Echo gone home (the lamp back home and
    // no Echo out) the room hands the ghost back to him the moment he stands on that floor, so a missed
    // throw costs no life. Only the boss's own stranded place (room 4's floor before the shutter); with the
    // invincible assist the way back to the flag below stays as it was.
    if (
      !sim.assists.invincible &&
      !sim.goalReached &&
      sim.lampGhosts.length > 0 &&
      sim.lampGhost === 'home' &&
      sim.echoesLeft <= 0 &&
      sim.field.echoes.length === 0 &&
      sim.boss?.stranded?.(sim.player) === true
    ) {
      setLampState(sim, 0, 'carried')
      sim.echoesLeft = 1
      syncLampGhost(sim)
    }
    if (!sim.goalReached && (spent || stranded)) {
      sim.restartHold += 1
      if (sim.restartHold >= RESTART_GRACE_F) {
        sim.restartHold = 0
        sim.roomRestarts += 1
        respawnPlayer(sim)
        sim.echoRelightF = 0
      }
    } else {
      sim.restartHold = 0
    }
  } else {
    sim.restartHold = 0
  }

  // The camera's stop event: Pip's speed gone in one step faster than the grip under him can brake it —
  // the ground's turn `ACCEL` (above its friction), an Echo or other platform's `PLATFORM_FRICTION`.
  // A warp, a death and a room restart are cuts the shell clears the camera at, so they report none.
  const grip = sim.player.onPlatform ? PLATFORM_FRICTION : ACCEL
  sim.cameraStop =
    warpFrom === null &&
    sim.deaths === deathsBefore &&
    sim.roomRestarts === roomRestartsBefore &&
    sim.player.vx === 0 &&
    Math.abs(vxBefore) > grip + EPS
}
