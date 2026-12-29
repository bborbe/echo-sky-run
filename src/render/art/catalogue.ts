// Every animation the game draws, in one list. The tests walk it (palette, outline, distinct frames)
// and the `?sheet=1` contact sheet draws it, so a sprite that is not listed here is neither checked
// nor shown.

import { ENDING_CROWN, ENDING_KEYS, ENDING_STAR } from './ending.ts'
import {
  CHASER_BOT_KEYS,
  CHASER_BOT_WALK,
  CRATE_CRAB_CLAW,
  CRATE_CRAB_KEYS,
  DREAM_EATER_AWAKE,
  DREAM_EATER_KEYS,
  DREAM_EATER_SQUASH,
  DREAM_EATER_WALK,
  CRATE_CRAB_SNAP,
  CRATE_CRAB_WALK,
  CRATE_CRAB_WINDUP,
  GOOMBA_KEYS,
  GOOMBA_SQUASH,
  GOOMBA_WALK,
  GLOW_BAT_ANNOUNCE,
  GLOW_BAT_AURA,
  GLOW_BAT_AURA_KEYS,
  GLOW_BAT_DIVE,
  GLOW_BAT_HOVER,
  GLOW_BAT_KEYS,
  GLOW_BAT_RECOVER,
  MIRROR_SLIME_ANNOUNCE,
  MIRROR_SLIME_AURA,
  MIRROR_SLIME_AURA_KEYS,
  MIRROR_SLIME_KEYS,
  MIRROR_SLIME_LEAP,
  MIRROR_SLIME_REST,
  MIRROR_SLIME_SQUASH,
  ROYAL_BEETLE_KEYS,
  ROYAL_BEETLE_SHAKE,
  ROYAL_BEETLE_SPIKED,
  ROYAL_BEETLE_WALK,
  ROYAL_CHASER_GHOST_LOOKUP,
  ROYAL_CHASER_GHOST_REACH,
  ROYAL_CHASER_GHOST_ROLL,
  ROYAL_CHASER_GHOST_STAND,
  ROYAL_CHASER_GHOST_TURN,
  ROYAL_CHASER_KEYS,
  ROYAL_CHASER_LOOKUP,
  ROYAL_CHASER_REACH,
  ROYAL_CHASER_ROLL,
  ROYAL_CHASER_STAND,
  ROYAL_CHASER_TURN,
  GUST_WING_FLY,
  GUST_WING_KEYS,
  HOOK_GULL_DIVE,
  HOOK_GULL_FLY,
  HOOK_GULL_GUARD,
  HOOK_GULL_KEYS,
  HOOK_GULL_LOCK,
  NIMBUS_FLY,
  NIMBUS_KEYS,
  SHELL_REST,
  SHELL_SPIN,
  SPIKE_BEETLE_CROWN,
  SPIKE_BEETLE_CROWN_KEYS,
  SPIKE_BEETLE_KEYS,
  SPIKE_BEETLE_WALK,
  TURTLE_KEYS,
  TURTLE_WALK,
} from './enemies.ts'
import {
  MAP_NODE,
  MAP_NODE_CURRENT,
  MAP_NODE_KEYS,
  MAP_PATH,
  MAP_PATH_KEYS,
  RELIC_COIN_1,
  RELIC_COIN_2,
  RELIC_COIN_3,
  RELIC_COIN_KEYS,
} from './map.ts'
import {
  ECHO_DOOR,
  ECHO_DOOR_KEYS,
  HATCH_OPEN,
  HATCH_SHUT,
  ECHO_GOGGLES,
  ECHO_GOGGLES_KEYS,
  ECHO_SWITCH,
  ECHO_SWITCH_KEYS,
  PISTON_HEAD,
  PISTON_KEYS,
  PISTON_LEGS,
  PISTON_ROTOR,
  PISTON_SHOE,
  PISTON_SYMBOL_CALM,
  PISTON_SYMBOL_CALM_KEYS,
  PISTON_SYMBOL_DOWN,
  PISTON_SYMBOL_DOWN_KEYS,
  PISTON_SYMBOL_HELD,
  PISTON_SYMBOL_UP,
  PISTON_SYMBOL_UP_KEYS,
  SECRET_SWITCH,
  SECRET_SWITCH_KEYS,
  WINDMILL_KEYS,
  WINDMILL_SPIN,
  WINDMILL_TREAD,
  WINDMILL_TREAD_KEYS,
} from './props.ts'
import {
  DUST,
  DUST_KEYS,
  ECHO_KEYS,
  ECHO_PLATFORM,
  FIZZLE,
  FIZZLE_KEYS,
  RING_SEGMENTS,
  SPARK,
  SPARK_KEYS,
  SPAWN_RING_RADII,
  WATER_CREST,
  WATER_CREST_KEYS,
  ghostMask,
  spawnRingMask,
  timerRingMask,
} from './fx.ts'
import { CAVE_FLAG_CLAIMED, CAVE_FLAG_KEYS, CAVE_FLAG_OPEN, CAVE_FLAG_SUPER_CLAIMED, CAVE_FLAG_SUPER_OPEN } from './cave-flag.ts'
import { outlined, type Keys, type Mask } from './mask.ts'
import {
  BOARD_SLIME,
  BOARD_SLIME_LEAP,
  GUARD,
  GUARD_KEYS,
  LIVE_SLIME,
  LIVE_SLIME_KEYS,
  SLIME_IMAGE,
  WEIGHT_GATE_FRAME,
  WEIGHT_GATE_LEAF,
  WEIGHT_GATE_SEAL,
  WEIGHT_KEYS,
} from './reflections.ts'
import {
  CLOCK_DOOR_FRAME,
  CLOCK_DOOR_LEAF,
  CLOCK_DOOR_SEAL,
  CLOCK_KEYS,
  CLOCK_SWITCH,
  CLOCK_SWITCH_LIT,
  RELIC_GEM,
  TRACK_KEYS,
  TRACK_STOP,
} from './closing.ts'
import { GLOW_SEED, GLOW_SEED_KEYS } from './seed.ts'
import { PIP_KEYS, PIP_SMALL, PIP_SUPER, type PipFrames, type PipPose } from './pip.ts'
import {
  BLOCK_KEYS,
  CHECKPOINT_CLAIMED,
  CHECKPOINT_OPEN,
  CHECKPOINT_SUPER_CLAIMED,
  CHECKPOINT_SUPER_OPEN,
  FLAG_KEYS,
  GOAL_FLAG,
  HINT_MARK,
  HINT_MARK_KEYS,
  MUSHROOM,
  MUSHROOM_KEYS,
  QBLOCK_FULL,
  QBLOCK_USED,
  SIGN,
  SIGN_BLANK,
  SIGN_KEYS,
} from './props.ts'
import { GROUND_FILL, GROUND_TOP, TILE_KEYS, tileMask } from './tiles.ts'
import { DRIFT_POST, WORLD2_KEYS } from './world2.ts'
import {
  KEEPER_CAGE_BROKEN,
  KEEPER_CAGE_WALLS,
  KEEPER_CAGE_WALL_NAMES,
  KEEPER_CORNER_GLOW,
  KEEPER_DOME_DARK,
  KEEPER_DOME_LIT,
  KEEPER_ARROW,
  KEEPER_DOME_MARK,
  KEEPER_DOME_TARGET,
  KEEPER_HIT_TAG,
  KEEPER_HAMMER,
  KEEPER_KEYS,
  KEEPER_LAMP_DARK,
  KEEPER_LAMP_FRAME,
  KEEPER_LAMP_LIT,
  KEEPER_LAMP_PLATE,
  KEEPER_MUSHROOM,
  KEEPER_MUSHROOM_FLAT,
  KEEPER_RING,
  KEEPER_SHARDS,
  KEEPER_SHARDS_WIDE,
  KEEPER_CORNER_GLOW_WIDE,
  KEEPER_SHUTTER,
  KEEPER_SHUTTER_LAMP_LIT,
  KEEPER_SHUTTER_LAMP_DARK,
  KEEPER_BUBBLE_DIAL,
  KEEPER_CAGE_HINT,
  KEEPER_CAGE_HINT_KEYS,
  KEEPER_DOME_CRACKED,
  KEEPER_LIGHT,
  KEEPER_ARMOR,
  KEEPER_MOLE,
  KEEPER_MOLE_BOW,
  KEEPER_EXIT_SEAL,
  KEEPER_EXIT_OPEN,
  KEEPER_WALL,
  KEEPER_RIBBON,
} from './keeper.ts'
import {
  FISTS_ARROW,
  FISTS_FIST,
  FISTS_HAT,
  FISTS_HAT_SQUASHED,
  FISTS_HINT,
  FISTS_KEY,
  FISTS_KEYS,
  FISTS_LAMP_DARK,
  FISTS_LAMP_LIT,
  FISTS_LAMP_LOW,
  FISTS_RING,
  FISTS_STARS,
  FISTS_STRIPE,
  FISTS_ZONE_END,
  FISTS_ZONE_MIDDLE,
} from './fists.ts'
import {
  FISTS_ARROW_ONE,
  FISTS_ARROW_TWO,
  FISTS_AWAY,
  FISTS_BANG,
  FISTS_BODY_FRAMES,
  FISTS_CLOUD,
  FISTS_GEAR,
  FISTS_LINK,
  FISTS_SPEED,
  FISTS_SPRING,
  FISTS_STAR,
  FISTS_STEAM,
  FISTS_TAIL,
} from './fists-rounds.ts'
import {
  FISTS_BOARD,
  FISTS_BOARD_2,
  FISTS_BOARD_3,
  FISTS_BUBBLE_CHARGE,
  FISTS_BUBBLE_CLAP,
  FISTS_BUBBLE_CLANG,
  FISTS_BUBBLE_CLONK,
  FISTS_HINT_DOT,
  FISTS_HINT_ECHO,
  FISTS_HINT_HERE,
  FISTS_HINT_MARK,
  FISTS_HINT_PIP,
  FISTS_HINT_WAIT,
  FISTS_PIP_ON,
  FISTS_PLATE,
  FISTS_PLATE_FRAME,
  FISTS_RIBBON,
  FISTS_ROOM_KEYS,
  FISTS_SKIP,
} from './fists-room.ts'
import {
  FERRY_BANK,
  FERRY_BARREL,
  FERRY_BOILER,
  FERRY_CAP,
  FERRY_CRATE,
  FERRY_FACE,
  FERRY_FLAG,
  FERRY_FOAM,
  FERRY_HATCH,
  FERRY_HOOK,
  FERRY_HULL,
  FERRY_KEYS,
  FERRY_LAMP_ON,
  FERRY_LAMP_OUT,
  FERRY_LIDS,
  FERRY_PUFF,
  FERRY_PUPIL,
  FERRY_RIBBON, OX_RIBBON,
  FERRY_SHADOW,
  FERRY_SOOT,
  FERRY_SURRENDER,
  FERRY_TOOT,
  FERRY_WHISTLE,
  FERRY_WRECK,
} from './ferry.ts'

/**
 * What the spec § 9 outline rule applies to. Characters and props get the 1 px sepia outline;
 * tiles have only a grass lip, the Echo is glass with a bright rim, and effects are loose pixels.
 */
export type SpriteKind = 'character' | 'prop' | 'tile' | 'echo' | 'fx'

export interface Animation {
  readonly name: string
  readonly kind: SpriteKind
  readonly keys: Keys
  readonly frames: readonly Mask[]
  /** Moving animations need ≥ 2 distinct frames; held poses have exactly one. */
  readonly moves: boolean
}

const PIP_MOVING: ReadonlySet<PipPose> = new Set(['idle', 'run', 'sprint', 'death', 'climb'])
const PIP_POSES: readonly PipPose[] = ['idle', 'run', 'sprint', 'jump', 'fall', 'land', 'skid', 'death', 'climb']

function pip(form: string, frames: PipFrames): Animation[] {
  return PIP_POSES.map((pose) => ({
    name: `pip-${form}-${pose}`,
    kind: 'character' as const,
    keys: PIP_KEYS,
    frames: frames[pose],
    moves: PIP_MOVING.has(pose),
  }))
}

/** The fading platform: rim and core dimmed to the core colour, for the blink's "off" beat. */
export const ECHO_PLATFORM_FADING: Mask = ECHO_PLATFORM.map((row) => row.replace(/r/g, 'c'))

const DRAWN: readonly Animation[] = [
  ...pip('small', PIP_SMALL),
  ...pip('super', PIP_SUPER),

  { name: 'echo-platform', kind: 'echo', keys: ECHO_KEYS, frames: [ECHO_PLATFORM], moves: false },
  { name: 'echo-ghost', kind: 'echo', keys: ECHO_KEYS, frames: [ghostMask(PIP_SMALL.idle[0])], moves: false },
  { name: 'echo-fading', kind: 'echo', keys: ECHO_KEYS, frames: [ECHO_PLATFORM, ECHO_PLATFORM_FADING], moves: true },
  { name: 'echo-refused', kind: 'fx', keys: FIZZLE_KEYS, frames: FIZZLE, moves: true },
  {
    name: 'echo-spawn-ring',
    kind: 'echo',
    keys: ECHO_KEYS,
    frames: SPAWN_RING_RADII.filter((r, i, all) => all.indexOf(r) === i).map(spawnRingMask),
    moves: true,
  },
  {
    name: 'echo-timer-ring',
    kind: 'echo',
    keys: ECHO_KEYS,
    frames: Array.from({ length: RING_SEGMENTS + 1 }, (_, lit) => timerRingMask(lit)),
    moves: true,
  },
  { name: 'echo-spark', kind: 'fx', keys: SPARK_KEYS, frames: SPARK, moves: true },

  { name: 'goomba-walk', kind: 'character', keys: GOOMBA_KEYS, frames: GOOMBA_WALK, moves: true },
  { name: 'goomba-squash', kind: 'character', keys: GOOMBA_KEYS, frames: [GOOMBA_SQUASH], moves: false },
  { name: 'turtle-walk', kind: 'character', keys: TURTLE_KEYS, frames: TURTLE_WALK, moves: true },
  { name: 'turtle-shell', kind: 'character', keys: TURTLE_KEYS, frames: [SHELL_REST], moves: false },
  { name: 'turtle-shell-kicked', kind: 'character', keys: TURTLE_KEYS, frames: SHELL_SPIN, moves: true },

  { name: 'qblock-full', kind: 'prop', keys: BLOCK_KEYS, frames: QBLOCK_FULL, moves: true },
  { name: 'qblock-used', kind: 'prop', keys: BLOCK_KEYS, frames: [QBLOCK_USED], moves: false },
  { name: 'mushroom', kind: 'prop', keys: MUSHROOM_KEYS, frames: [MUSHROOM], moves: false },
  { name: 'checkpoint-open', kind: 'prop', keys: FLAG_KEYS, frames: CHECKPOINT_OPEN, moves: true },
  { name: 'checkpoint-claimed', kind: 'prop', keys: FLAG_KEYS, frames: CHECKPOINT_CLAIMED, moves: true },
  // The flag that makes Pip big: the same flag with the Mushroom from the ? block on its pole top.
  { name: 'checkpoint-super-open', kind: 'prop', keys: FLAG_KEYS, frames: CHECKPOINT_SUPER_OPEN, moves: true },
  { name: 'checkpoint-super-claimed', kind: 'prop', keys: FLAG_KEYS, frames: CHECKPOINT_SUPER_CLAIMED, moves: true },
  // World 3's own checkpoint flag: limp and dull, or flying and bright.
  { name: 'cave-flag-open', kind: 'prop', keys: CAVE_FLAG_KEYS, frames: [CAVE_FLAG_OPEN], moves: false },
  { name: 'cave-flag-claimed', kind: 'prop', keys: CAVE_FLAG_KEYS, frames: CAVE_FLAG_CLAIMED, moves: true },
  { name: 'cave-flag-super-open', kind: 'prop', keys: CAVE_FLAG_KEYS, frames: [CAVE_FLAG_SUPER_OPEN], moves: false },
  { name: 'cave-flag-super-claimed', kind: 'prop', keys: CAVE_FLAG_KEYS, frames: CAVE_FLAG_SUPER_CLAIMED, moves: true },
  { name: 'goal-flag', kind: 'prop', keys: FLAG_KEYS, frames: GOAL_FLAG, moves: true },
  { name: 'sign', kind: 'prop', keys: SIGN_KEYS, frames: [SIGN], moves: false },
  { name: 'sign-blank', kind: 'prop', keys: SIGN_KEYS, frames: [SIGN_BLANK], moves: false },
  { name: 'hint-mark', kind: 'prop', keys: HINT_MARK_KEYS, frames: [HINT_MARK], moves: false },

  { name: 'tile-top', kind: 'tile', keys: TILE_KEYS, frames: [GROUND_TOP], moves: false },
  { name: 'tile-fill', kind: 'tile', keys: TILE_KEYS, frames: GROUND_FILL, moves: false },
  {
    name: 'tile-edges',
    kind: 'tile',
    keys: TILE_KEYS,
    frames: [
      tileMask({ top: true, left: true, right: false, bottom: false, variant: 0 }),
      tileMask({ top: true, left: false, right: true, bottom: false, variant: 0 }),
      tileMask({ top: false, left: true, right: false, bottom: false, variant: 0 }),
      tileMask({ top: false, left: false, right: true, bottom: false, variant: 1 }),
      tileMask({ top: true, left: true, right: true, bottom: true, variant: 0 }),
    ],
    moves: false,
  },

  { name: 'dust', kind: 'fx', keys: DUST_KEYS, frames: DUST, moves: true },

  // World 1's new enemies and Nimbus (spec § 4).
  { name: 'spike-beetle-walk', kind: 'character', keys: SPIKE_BEETLE_KEYS, frames: SPIKE_BEETLE_WALK, moves: true },
  // Prism Hollow's warning crown over a Spike-Beetle: its top is thorns, not a landing.
  { name: 'spike-beetle-crown', kind: 'prop', keys: SPIKE_BEETLE_CROWN_KEYS, frames: [SPIKE_BEETLE_CROWN], moves: false },
  // World 3's glow seed: a well treasure of its own, and the picture on the lock of its gate.
  { name: 'glow-seed', kind: 'prop', keys: GLOW_SEED_KEYS, frames: [GLOW_SEED], moves: false },
  // World 3's clock doors: the switch dark and lit, the door's frame, one leaf and its seal; the stop where a
  // sweeping slab turns; and the Relic Coin as a gem.
  { name: 'clock-switch', kind: 'prop', keys: CLOCK_KEYS, frames: [CLOCK_SWITCH], moves: false },
  { name: 'clock-switch-lit', kind: 'prop', keys: CLOCK_KEYS, frames: [CLOCK_SWITCH_LIT], moves: false },
  { name: 'clock-door-frame', kind: 'prop', keys: CLOCK_KEYS, frames: [CLOCK_DOOR_FRAME], moves: false },
  { name: 'clock-door-leaf', kind: 'prop', keys: CLOCK_KEYS, frames: [CLOCK_DOOR_LEAF], moves: false },
  { name: 'clock-door-seal', kind: 'fx', keys: CLOCK_KEYS, frames: [CLOCK_DOOR_SEAL], moves: false },
  { name: 'track-stop', kind: 'prop', keys: TRACK_KEYS, frames: [TRACK_STOP], moves: false },
  { name: 'relic-gem', kind: 'prop', keys: CLOCK_KEYS, frames: [RELIC_GEM], moves: false },
  { name: 'gust-wing-fly', kind: 'character', keys: GUST_WING_KEYS, frames: GUST_WING_FLY, moves: true },
  { name: 'chaser-bot-walk', kind: 'character', keys: CHASER_BOT_KEYS, frames: CHASER_BOT_WALK, moves: true },
  { name: 'nimbus-fly', kind: 'character', keys: NIMBUS_KEYS, frames: NIMBUS_FLY, moves: true },

  // Brasswater Harbour's enemies: the Crate-Crab's patrol, wind-up and snap, and the Hook-Gull's
  // flight, lock-on and dive.
  { name: 'crate-crab-walk', kind: 'character', keys: CRATE_CRAB_KEYS, frames: CRATE_CRAB_WALK, moves: true },
  { name: 'crate-crab-windup', kind: 'character', keys: CRATE_CRAB_KEYS, frames: CRATE_CRAB_WINDUP, moves: true },
  { name: 'crate-crab-snap', kind: 'character', keys: CRATE_CRAB_KEYS, frames: [CRATE_CRAB_SNAP], moves: false },
  // The claw at full reach, drawn at the live claw box while the snap is active.
  { name: 'crate-crab-claw', kind: 'prop', keys: CRATE_CRAB_KEYS, frames: [CRATE_CRAB_CLAW], moves: false },
  { name: 'hook-gull-fly', kind: 'character', keys: HOOK_GULL_KEYS, frames: HOOK_GULL_FLY, moves: true },
  { name: 'hook-gull-lock', kind: 'character', keys: HOOK_GULL_KEYS, frames: HOOK_GULL_LOCK, moves: true },
  { name: 'hook-gull-guard', kind: 'character', keys: HOOK_GULL_KEYS, frames: HOOK_GULL_GUARD, moves: true },
  { name: 'hook-gull-dive', kind: 'character', keys: HOOK_GULL_KEYS, frames: [HOOK_GULL_DIVE], moves: false },
  // World 3's Glow-Bat: one pose per phase of its hover → announce → dive → recover loop.
  { name: 'glow-bat-hover', kind: 'character', keys: GLOW_BAT_KEYS, frames: GLOW_BAT_HOVER, moves: true },
  { name: 'glow-bat-announce', kind: 'character', keys: GLOW_BAT_KEYS, frames: GLOW_BAT_ANNOUNCE, moves: true },
  { name: 'glow-bat-dive', kind: 'character', keys: GLOW_BAT_KEYS, frames: GLOW_BAT_DIVE, moves: true },
  { name: 'glow-bat-recover', kind: 'character', keys: GLOW_BAT_KEYS, frames: [GLOW_BAT_RECOVER], moves: false },
  { name: 'glow-bat-aura', kind: 'fx', keys: GLOW_BAT_AURA_KEYS, frames: GLOW_BAT_AURA, moves: true },

  // World 3's Mirror-Slime: a slow wobble at rest, the announce pulse, the leap spin and the puddle.
  { name: 'mirror-slime-rest', kind: 'character', keys: MIRROR_SLIME_KEYS, frames: MIRROR_SLIME_REST, moves: true },
  { name: 'mirror-slime-announce', kind: 'character', keys: MIRROR_SLIME_KEYS, frames: MIRROR_SLIME_ANNOUNCE, moves: true },
  { name: 'mirror-slime-leap', kind: 'character', keys: MIRROR_SLIME_KEYS, frames: MIRROR_SLIME_LEAP, moves: true },
  { name: 'mirror-slime-squash', kind: 'character', keys: MIRROR_SLIME_KEYS, frames: [MIRROR_SLIME_SQUASH], moves: false },
  // The same slime with a face, and its image where it will land; the guard; and the gate a weight holds open.
  { name: 'live-slime-rest', kind: 'character', keys: LIVE_SLIME_KEYS, frames: LIVE_SLIME.rest, moves: true },
  { name: 'live-slime-blink', kind: 'character', keys: LIVE_SLIME_KEYS, frames: LIVE_SLIME.blink, moves: false },
  { name: 'live-slime-crouch', kind: 'character', keys: LIVE_SLIME_KEYS, frames: LIVE_SLIME.crouch, moves: true },
  { name: 'live-slime-leap', kind: 'character', keys: LIVE_SLIME_KEYS, frames: LIVE_SLIME.leap, moves: false },
  { name: 'live-slime-land', kind: 'character', keys: LIVE_SLIME_KEYS, frames: LIVE_SLIME.land, moves: false },
  { name: 'live-slime-flat', kind: 'character', keys: LIVE_SLIME_KEYS, frames: LIVE_SLIME.flat, moves: false },
  { name: 'live-slime-swell', kind: 'character', keys: LIVE_SLIME_KEYS, frames: LIVE_SLIME.swell, moves: true },
  { name: 'live-slime-board', kind: 'character', keys: LIVE_SLIME_KEYS, frames: [BOARD_SLIME], moves: false },
  { name: 'live-slime-board-leap', kind: 'character', keys: LIVE_SLIME_KEYS, frames: [BOARD_SLIME_LEAP], moves: false },
  { name: 'live-slime-image', kind: 'fx', keys: LIVE_SLIME_KEYS, frames: [SLIME_IMAGE], moves: false },
  { name: 'guard-roll', kind: 'character', keys: GUARD_KEYS, frames: GUARD, moves: true },
  { name: 'weight-gate-frame', kind: 'prop', keys: WEIGHT_KEYS, frames: [WEIGHT_GATE_FRAME], moves: false },
  { name: 'weight-gate-leaf', kind: 'prop', keys: WEIGHT_KEYS, frames: [WEIGHT_GATE_LEAF], moves: false },
  { name: 'weight-gate-seal', kind: 'fx', keys: WEIGHT_KEYS, frames: [WEIGHT_GATE_SEAL], moves: false },
  { name: 'mirror-slime-aura', kind: 'fx', keys: MIRROR_SLIME_AURA_KEYS, frames: MIRROR_SLIME_AURA, moves: true },

  // World 5's Royal Beetle: walking while a lamp burns, shaking as the last goes out, spikes up.
  { name: 'royal-beetle-walk', kind: 'character', keys: ROYAL_BEETLE_KEYS, frames: ROYAL_BEETLE_WALK, moves: true },
  { name: 'royal-beetle-shake', kind: 'character', keys: ROYAL_BEETLE_KEYS, frames: ROYAL_BEETLE_SHAKE, moves: true },
  { name: 'royal-beetle-spiked', kind: 'character', keys: ROYAL_BEETLE_KEYS, frames: [ROYAL_BEETLE_SPIKED], moves: false },

  // The Thirteenth Hour's Dream-Eater: its two walk frames and its squash (the closing ring is the kit's own drawing).
  { name: 'dream-eater-walk', kind: 'character', keys: DREAM_EATER_KEYS, frames: DREAM_EATER_WALK, moves: true },
  { name: 'dream-eater-squash', kind: 'character', keys: DREAM_EATER_KEYS, frames: [DREAM_EATER_SQUASH], moves: false },
  { name: 'dream-eater-awake', kind: 'character', keys: DREAM_EATER_KEYS, frames: [DREAM_EATER_AWAKE], moves: false },

  // World 5's Royal Chaser: stand, roll, turn, reach and lookUp, with the eyes on Pip or on the ghost.
  { name: 'royal-chaser-stand', kind: 'character', keys: ROYAL_CHASER_KEYS, frames: [ROYAL_CHASER_STAND], moves: false },
  { name: 'royal-chaser-roll', kind: 'character', keys: ROYAL_CHASER_KEYS, frames: ROYAL_CHASER_ROLL, moves: true },
  { name: 'royal-chaser-turn', kind: 'character', keys: ROYAL_CHASER_KEYS, frames: ROYAL_CHASER_TURN, moves: true },
  { name: 'royal-chaser-reach', kind: 'character', keys: ROYAL_CHASER_KEYS, frames: [ROYAL_CHASER_REACH], moves: false },
  { name: 'royal-chaser-lookUp', kind: 'character', keys: ROYAL_CHASER_KEYS, frames: [ROYAL_CHASER_LOOKUP], moves: false },
  { name: 'royal-chaser-ghost-stand', kind: 'character', keys: ROYAL_CHASER_KEYS, frames: [ROYAL_CHASER_GHOST_STAND], moves: false },
  { name: 'royal-chaser-ghost-roll', kind: 'character', keys: ROYAL_CHASER_KEYS, frames: ROYAL_CHASER_GHOST_ROLL, moves: true },
  { name: 'royal-chaser-ghost-turn', kind: 'character', keys: ROYAL_CHASER_KEYS, frames: ROYAL_CHASER_GHOST_TURN, moves: true },
  { name: 'royal-chaser-ghost-reach', kind: 'character', keys: ROYAL_CHASER_KEYS, frames: [ROYAL_CHASER_GHOST_REACH], moves: false },
  { name: 'royal-chaser-ghost-lookUp', kind: 'character', keys: ROYAL_CHASER_KEYS, frames: [ROYAL_CHASER_GHOST_LOOKUP], moves: false },

  // World 1's Echo switch, door, pistons and windmills (spec § 4).
  { name: 'echo-switch', kind: 'prop', keys: ECHO_SWITCH_KEYS, frames: [ECHO_SWITCH], moves: false },
  // The secret level's grant, drawn as the HUD badge while the goggles are active.
  { name: 'echo-goggles', kind: 'prop', keys: ECHO_GOGGLES_KEYS, frames: ECHO_GOGGLES, moves: true },
  { name: 'secret-switch', kind: 'prop', keys: SECRET_SWITCH_KEYS, frames: [SECRET_SWITCH], moves: false },
  { name: 'echo-door', kind: 'prop', keys: ECHO_DOOR_KEYS, frames: [ECHO_DOOR], moves: false },
  // Three Echo doors side by side in a floor, drawn as one 48 x 48 hatch, shut and open.
  { name: 'hatch-shut', kind: 'prop', keys: ECHO_DOOR_KEYS, frames: [HATCH_SHUT], moves: false },
  { name: 'hatch-open', kind: 'prop', keys: ECHO_DOOR_KEYS, frames: [HATCH_OPEN], moves: false },
  // The piston is a scissor lift: a gauge head on legs, standing on a shoe — or, in the air, on rotors.
  { name: 'piston-head', kind: 'prop', keys: PISTON_KEYS, frames: [PISTON_HEAD], moves: false },
  // One frame per pixel of reach, so the legs are picked by the head's extension rather than by a clock.
  { name: 'piston-legs', kind: 'prop', keys: PISTON_KEYS, frames: PISTON_LEGS, moves: true },
  { name: 'piston-shoe', kind: 'prop', keys: PISTON_KEYS, frames: [PISTON_SHOE], moves: false },
  { name: 'piston-rotor', kind: 'prop', keys: PISTON_KEYS, frames: PISTON_ROTOR, moves: true },
  // The state window's symbols: one 10 × 8 sprite each, loose pixels with no outline (spec § 9 effects).
  { name: 'piston-symbol-up', kind: 'fx', keys: PISTON_SYMBOL_UP_KEYS, frames: [PISTON_SYMBOL_UP], moves: false },
  { name: 'piston-symbol-calm', kind: 'fx', keys: PISTON_SYMBOL_CALM_KEYS, frames: [PISTON_SYMBOL_CALM], moves: false },
  { name: 'piston-symbol-down', kind: 'fx', keys: PISTON_SYMBOL_DOWN_KEYS, frames: [PISTON_SYMBOL_DOWN], moves: false },
  { name: 'piston-symbol-held', kind: 'fx', keys: PISTON_SYMBOL_CALM_KEYS, frames: [PISTON_SYMBOL_HELD], moves: false },
  // A travelling wave crest of a flowing stream (the meadow's flume): a 5 × 2 sprite, blitted per mark.
  { name: 'water-crest', kind: 'fx', keys: WATER_CREST_KEYS, frames: [WATER_CREST], moves: false },
  { name: 'windmill-spin', kind: 'prop', keys: WINDMILL_KEYS, frames: WINDMILL_SPIN, moves: true },
  { name: 'windmill-tread', kind: 'prop', keys: WINDMILL_TREAD_KEYS, frames: [WINDMILL_TREAD], moves: false },

  // The overworld map's art (spec § 9): the tileable path, the Relic Coin indicator and the nodes.
  { name: 'map-path', kind: 'tile', keys: MAP_PATH_KEYS, frames: [MAP_PATH], moves: false },
  { name: 'relic-coin-1', kind: 'prop', keys: RELIC_COIN_KEYS, frames: [RELIC_COIN_1], moves: false },
  { name: 'relic-coin-2', kind: 'prop', keys: RELIC_COIN_KEYS, frames: [RELIC_COIN_2], moves: false },
  { name: 'relic-coin-3', kind: 'prop', keys: RELIC_COIN_KEYS, frames: [RELIC_COIN_3], moves: false },
  { name: 'map-node', kind: 'prop', keys: MAP_NODE_KEYS, frames: [MAP_NODE], moves: false },
  { name: 'map-node-current', kind: 'prop', keys: MAP_NODE_KEYS, frames: [MAP_NODE_CURRENT], moves: false },

  // The new Clockwork Baron (FISTS): drawn through BossStatus.sprites. The body's frames are `FISTS_POSE`.
  { name: 'fists-body', kind: 'prop', keys: FISTS_KEYS, frames: FISTS_BODY_FRAMES, moves: true },
  { name: 'fists-tail', kind: 'prop', keys: FISTS_KEYS, frames: FISTS_TAIL, moves: true },
  { name: 'fists-hat', kind: 'prop', keys: FISTS_KEYS, frames: [FISTS_HAT], moves: false },
  { name: 'fists-hat-squashed', kind: 'prop', keys: FISTS_KEYS, frames: [FISTS_HAT_SQUASHED], moves: false },
  { name: 'fists-lamp-lit', kind: 'prop', keys: FISTS_KEYS, frames: [FISTS_LAMP_LIT, FISTS_LAMP_LOW], moves: true },
  { name: 'fists-lamp-dark', kind: 'prop', keys: FISTS_KEYS, frames: [FISTS_LAMP_DARK], moves: false },
  { name: 'fists-arrow', kind: 'fx', keys: FISTS_KEYS, frames: [FISTS_ARROW], moves: false },
  { name: 'fists-fist', kind: 'prop', keys: FISTS_KEYS, frames: [FISTS_FIST], moves: false },
  { name: 'fists-key', kind: 'prop', keys: FISTS_KEYS, frames: FISTS_KEY, moves: true },
  { name: 'fists-stars', kind: 'fx', keys: FISTS_KEYS, frames: [FISTS_STARS], moves: false },
  // Everything on the floor that says it will hurt here: 0 the slam's ring, 1 and 2 the clap's middle and
  // end, 3 the charge's way.
  { name: 'fists-ring', kind: 'fx', keys: FISTS_KEYS, frames: [FISTS_RING, FISTS_ZONE_MIDDLE, FISTS_ZONE_END, FISTS_STRIPE], moves: false },
  { name: 'fists-link', kind: 'fx', keys: FISTS_KEYS, frames: [FISTS_LINK], moves: false },
  { name: 'fists-arrow-one', kind: 'fx', keys: FISTS_KEYS, frames: [FISTS_ARROW_ONE], moves: false },
  { name: 'fists-arrow-two', kind: 'fx', keys: FISTS_KEYS, frames: [FISTS_ARROW_TWO], moves: false },
  { name: 'fists-bang', kind: 'fx', keys: FISTS_KEYS, frames: [FISTS_BANG], moves: false },
  { name: 'fists-star', kind: 'fx', keys: FISTS_KEYS, frames: [FISTS_STAR], moves: false },
  { name: 'fists-cloud', kind: 'fx', keys: FISTS_KEYS, frames: FISTS_CLOUD, moves: false },
  { name: 'fists-spring', kind: 'fx', keys: FISTS_KEYS, frames: [FISTS_SPRING], moves: false },
  { name: 'fists-gear', kind: 'fx', keys: FISTS_KEYS, frames: FISTS_GEAR, moves: false },
  { name: 'fists-speed', kind: 'fx', keys: FISTS_KEYS, frames: [FISTS_SPEED], moves: false },
  { name: 'fists-steam', kind: 'fx', keys: FISTS_KEYS, frames: FISTS_STEAM, moves: false },
  { name: 'fists-away', kind: 'fx', keys: FISTS_KEYS, frames: [FISTS_AWAY], moves: false },
  { name: 'fists-hint', kind: 'fx', keys: FISTS_KEYS, frames: [FISTS_HINT], moves: false },
  { name: 'fists-hint-echo', kind: 'fx', keys: ECHO_KEYS, frames: [FISTS_HINT_ECHO], moves: false },
  { name: 'fists-hint-pip', kind: 'fx', keys: FISTS_ROOM_KEYS, frames: FISTS_HINT_PIP, moves: false },
  { name: 'fists-hint-dot', kind: 'fx', keys: FISTS_ROOM_KEYS, frames: [FISTS_HINT_DOT], moves: false },
  { name: 'fists-hint-mark', kind: 'fx', keys: FISTS_ROOM_KEYS, frames: [FISTS_HINT_MARK], moves: false },
  { name: 'fists-hint-here', kind: 'fx', keys: FISTS_ROOM_KEYS, frames: [FISTS_HINT_HERE], moves: false },
  { name: 'fists-hint-wait', kind: 'fx', keys: FISTS_ROOM_KEYS, frames: [FISTS_HINT_WAIT], moves: false },
  { name: 'fists-plate-frame', kind: 'fx', keys: FISTS_ROOM_KEYS, frames: [FISTS_PLATE_FRAME], moves: false },
  { name: 'fists-plate', kind: 'prop', keys: FISTS_ROOM_KEYS, frames: [FISTS_PLATE], moves: false },
  { name: 'fists-pip-on', kind: 'prop', keys: FISTS_ROOM_KEYS, frames: [FISTS_PIP_ON], moves: false },
  { name: 'fists-board', kind: 'prop', keys: FISTS_ROOM_KEYS, frames: [FISTS_BOARD], moves: false },
  { name: 'fists-board-2', kind: 'prop', keys: FISTS_ROOM_KEYS, frames: [FISTS_BOARD_2], moves: false },
  { name: 'fists-board-3', kind: 'prop', keys: FISTS_ROOM_KEYS, frames: [FISTS_BOARD_3], moves: false },
  { name: 'fists-bubble-clap', kind: 'fx', keys: FISTS_ROOM_KEYS, frames: [FISTS_BUBBLE_CLAP], moves: false },
  { name: 'fists-bubble-charge', kind: 'fx', keys: FISTS_ROOM_KEYS, frames: [FISTS_BUBBLE_CHARGE], moves: false },
  { name: 'fists-bubble-clonk', kind: 'fx', keys: FISTS_ROOM_KEYS, frames: [FISTS_BUBBLE_CLONK], moves: false },
  { name: 'fists-bubble-clang', kind: 'fx', keys: FISTS_ROOM_KEYS, frames: FISTS_BUBBLE_CLANG, moves: false },
  { name: 'fists-ribbon', kind: 'prop', keys: FISTS_ROOM_KEYS, frames: [FISTS_RIBBON], moves: false },
  { name: 'fists-skip', kind: 'fx', keys: FISTS_ROOM_KEYS, frames: [FISTS_SKIP], moves: false },
  // The Ferrier, World 2's new boss. The face's frames are its moods (calm, straining, hit, beaten) and the
  // boiler's its looks (shut, open, bursting, burst), both picked by the fight and never by a clock.
  { name: 'ferry-hull', kind: 'prop', keys: FERRY_KEYS, frames: [FERRY_HULL], moves: false },
  { name: 'ferry-face', kind: 'prop', keys: FERRY_KEYS, frames: FERRY_FACE, moves: true },
  { name: 'ferry-cap', kind: 'prop', keys: FERRY_KEYS, frames: [FERRY_CAP], moves: false },
  { name: 'ferry-pupil', kind: 'fx', keys: FERRY_KEYS, frames: FERRY_PUPIL, moves: true },
  { name: 'ferry-lids', kind: 'fx', keys: FERRY_KEYS, frames: [FERRY_LIDS], moves: false },
  { name: 'ferry-boiler', kind: 'prop', keys: FERRY_KEYS, frames: FERRY_BOILER, moves: true },
  { name: 'ferry-lamp-on', kind: 'prop', keys: FERRY_KEYS, frames: [FERRY_LAMP_ON], moves: false },
  { name: 'ferry-lamp-out', kind: 'prop', keys: FERRY_KEYS, frames: [FERRY_LAMP_OUT], moves: false },
  { name: 'ferry-foam', kind: 'fx', keys: FERRY_KEYS, frames: FERRY_FOAM, moves: true },
  { name: 'ferry-flag', kind: 'fx', keys: FERRY_KEYS, frames: FERRY_FLAG, moves: true },
  { name: 'ferry-crate', kind: 'prop', keys: FERRY_KEYS, frames: [FERRY_CRATE], moves: false },
  { name: 'ferry-wreck', kind: 'prop', keys: FERRY_KEYS, frames: [FERRY_WRECK], moves: false },
  { name: 'ferry-hook', kind: 'prop', keys: FERRY_KEYS, frames: [FERRY_HOOK], moves: false },
  { name: 'ferry-shadow', kind: 'fx', keys: FERRY_KEYS, frames: FERRY_SHADOW, moves: true },
  { name: 'ferry-barrel', kind: 'prop', keys: FERRY_KEYS, frames: FERRY_BARREL, moves: true },
  { name: 'ferry-hatch', kind: 'prop', keys: FERRY_KEYS, frames: FERRY_HATCH, moves: true },
  { name: 'ferry-soot', kind: 'fx', keys: FERRY_KEYS, frames: FERRY_SOOT, moves: true },
  { name: 'ferry-ribbon', kind: 'prop', keys: FERRY_KEYS, frames: [FERRY_RIBBON], moves: false },
  { name: 'ox-ribbon', kind: 'prop', keys: FERRY_KEYS, frames: [OX_RIBBON], moves: false },
  { name: 'ferry-whistle', kind: 'prop', keys: FERRY_KEYS, frames: [FERRY_WHISTLE], moves: false },
  { name: 'ferry-toot', kind: 'fx', keys: FERRY_KEYS, frames: [FERRY_TOOT], moves: false },
  { name: 'ferry-surrender', kind: 'prop', keys: FERRY_KEYS, frames: FERRY_SURRENDER, moves: true },
  { name: 'ferry-bank', kind: 'fx', keys: FERRY_KEYS, frames: [FERRY_BANK], moves: false },
  { name: 'ferry-puff', kind: 'fx', keys: FERRY_KEYS, frames: FERRY_PUFF, moves: true },
  { name: 'setpiece-drift-post', kind: 'prop', keys: WORLD2_KEYS, frames: [DRIFT_POST], moves: false },
  // The Prism Keeper (World 3's boss): his things, each the size of its hit box. He himself is no mask but a
  // picture made of a pose (`keeper-rig.ts`), and his dome goes into it.
  { name: 'keeper-dome-lit', kind: 'prop', keys: KEEPER_KEYS, frames: [KEEPER_DOME_LIT], moves: false },
  { name: 'keeper-dome-dark', kind: 'prop', keys: KEEPER_KEYS, frames: [KEEPER_DOME_DARK], moves: false },
  // The open target: the sign over the dome, the mark on it and the ring round it. None is outlined by the catalogue: their own
  // dark edge is part of the mask, so they read over the amber glow.
  { name: 'keeper-dome-arrow', kind: 'fx', keys: KEEPER_KEYS, frames: [KEEPER_ARROW], moves: false },
  { name: 'keeper-dome-mark', kind: 'fx', keys: KEEPER_KEYS, frames: [KEEPER_DOME_MARK], moves: false },
  { name: 'keeper-dome-target', kind: 'fx', keys: KEEPER_KEYS, frames: [KEEPER_DOME_TARGET], moves: false },
  { name: 'keeper-wall', kind: 'prop', keys: KEEPER_KEYS, frames: [KEEPER_WALL], moves: false },
  { name: 'keeper-ribbon', kind: 'prop', keys: KEEPER_KEYS, frames: [KEEPER_RIBBON], moves: false },
  { name: 'keeper-lamp-plate', kind: 'prop', keys: KEEPER_KEYS, frames: [KEEPER_LAMP_PLATE], moves: false },
  { name: 'keeper-hit-tag', kind: 'fx', keys: KEEPER_KEYS, frames: [KEEPER_HIT_TAG], moves: false },
  { name: 'keeper-lamp-frame', kind: 'fx', keys: KEEPER_KEYS, frames: [KEEPER_LAMP_FRAME], moves: false },
  { name: 'keeper-lamp-lit', kind: 'fx', keys: KEEPER_KEYS, frames: [KEEPER_LAMP_LIT], moves: false },
  { name: 'keeper-lamp-dark', kind: 'fx', keys: KEEPER_KEYS, frames: [KEEPER_LAMP_DARK], moves: false },
  { name: 'keeper-shards', kind: 'fx', keys: KEEPER_KEYS, frames: [KEEPER_SHARDS], moves: false },
  { name: 'keeper-corner-glow', kind: 'fx', keys: KEEPER_KEYS, frames: [KEEPER_CORNER_GLOW], moves: false },
  // Round 2's cage in plain shapes: the ring on the floor, the two walls at each rising step, the
  // hammer head, and the glowing mushroom the interlude flattens.
  { name: 'keeper-ring', kind: 'fx', keys: KEEPER_KEYS, frames: [KEEPER_RING], moves: false },
  ...KEEPER_CAGE_WALLS.map((mask, i) => ({
    name: KEEPER_CAGE_WALL_NAMES[i],
    kind: 'prop' as const,
    keys: KEEPER_KEYS,
    frames: [mask],
    moves: false,
  })),
  { name: 'keeper-cage-broken', kind: 'prop', keys: KEEPER_KEYS, frames: [KEEPER_CAGE_BROKEN], moves: false },
  { name: 'keeper-hammer', kind: 'prop', keys: KEEPER_KEYS, frames: [KEEPER_HAMMER], moves: false },
  { name: 'keeper-mushroom', kind: 'prop', keys: KEEPER_KEYS, frames: [KEEPER_MUSHROOM], moves: false },
  { name: 'keeper-mushroom-flat', kind: 'prop', keys: KEEPER_KEYS, frames: [KEEPER_MUSHROOM_FLAT], moves: false },
  // Round 3's clock and the end, in plain shapes only: the brass shutter over the dome, the wider
  // corner's shards and glow, the dial's bubble, the cracked dome, the light, the falling armour
  // pieces, the small mole and the exit's seal and open doorway.
  { name: 'keeper-shutter', kind: 'prop', keys: KEEPER_KEYS, frames: [KEEPER_SHUTTER], moves: false },
  { name: 'keeper-shutter-lamp-lit', kind: 'fx', keys: KEEPER_KEYS, frames: [KEEPER_SHUTTER_LAMP_LIT], moves: false },
  { name: 'keeper-shutter-lamp-dark', kind: 'fx', keys: KEEPER_KEYS, frames: [KEEPER_SHUTTER_LAMP_DARK], moves: false },
  { name: 'keeper-shards-wide', kind: 'fx', keys: KEEPER_KEYS, frames: [KEEPER_SHARDS_WIDE], moves: false },
  { name: 'keeper-corner-glow-wide', kind: 'fx', keys: KEEPER_KEYS, frames: [KEEPER_CORNER_GLOW_WIDE], moves: false },
  { name: 'keeper-bubble-dial', kind: 'fx', keys: KEEPER_KEYS, frames: [KEEPER_BUBBLE_DIAL], moves: false },
  { name: 'keeper-cage-hint', kind: 'fx', keys: KEEPER_CAGE_HINT_KEYS, frames: [KEEPER_CAGE_HINT], moves: false },
  { name: 'keeper-dome-cracked', kind: 'prop', keys: KEEPER_KEYS, frames: [KEEPER_DOME_CRACKED], moves: false },
  { name: 'keeper-light', kind: 'fx', keys: KEEPER_KEYS, frames: [KEEPER_LIGHT], moves: false },
  { name: 'keeper-armor', kind: 'prop', keys: KEEPER_KEYS, frames: KEEPER_ARMOR, moves: true },
  { name: 'keeper-mole', kind: 'prop', keys: KEEPER_KEYS, frames: KEEPER_MOLE, moves: true },
  { name: 'keeper-mole-bow', kind: 'prop', keys: KEEPER_KEYS, frames: [KEEPER_MOLE_BOW], moves: false },
  { name: 'keeper-exit-seal', kind: 'prop', keys: KEEPER_KEYS, frames: [KEEPER_EXIT_SEAL], moves: false },
  { name: 'keeper-exit-open', kind: 'prop', keys: KEEPER_KEYS, frames: [KEEPER_EXIT_OPEN], moves: false },
  // The ending's own art (the 100 % marker's reward screen): a brass crown and a bright star.
  { name: 'ending-crown', kind: 'prop', keys: ENDING_KEYS, frames: [ENDING_CROWN], moves: false },
  { name: 'ending-star', kind: 'prop', keys: ENDING_KEYS, frames: [ENDING_STAR], moves: false },
]

/** One animation by name. Throws on a typo, so the renderer cannot silently draw nothing. */
export function animation(name: string): Animation {
  const found = CATALOGUE.find((a) => a.name === name)
  if (found === undefined) throw new Error(`no animation named ${name}`)
  return found
}

/**
 * The catalogue as drawn: characters and props get their outline closed (`outlined`), so the
 * spec § 9 rule holds for every frame on screen.
 */
export const CATALOGUE: readonly Animation[] = DRAWN.map((anim) =>
  anim.kind === 'character' || anim.kind === 'prop' ? { ...anim, frames: anim.frames.map((f) => outlined(f)) } : anim,
)
