/**
 * The reachability solver: it drives the real `stepSim` and asks whether a level can be finished.
 *
 * Two questions, one tool:
 *   - can Pip reach the target at all, and
 *   - can he reach it with the Echo key never pressed.
 *
 * The second is how a level's Echo necessity is *proved* rather than asserted. The answer is
 * three-valued — `reachable`, `unreachable`, `inconclusive` — because a false `unreachable` would send
 * someone to redesign a level that was fine.
 *
 * ## Why there are two engines
 *
 * A frame-by-frame search over the exact state is intractable for a whole level. Measured on 1-1: the
 * exact state space inside a **500-frame** horizon already exceeds 3,000,000 states, because every
 * position on the 1/160 lattice crossed with every velocity, meter value and timer is a distinct state.
 * So the two verdicts are produced by two different engines, each used only where it is sound:
 *
 * 1. **The foothold finder** (`findPath`) produces `reachable`. It searches over *footholds* — states
 *    standing on something solid — and each transition is a short input programme (run, jump, place an
 *    Echo) simulated frame by frame through the real `stepSim`. It is a heuristic: it may miss a path.
 *    That is harmless, because a found path is **replayed through `stepSim` before the verdict is
 *    returned** — so `reachable` is a proof, never a guess.
 *
 * 2. **The exact search** (`exhaust`) produces `unreachable`, and only when it exhausted the whole
 *    space within the caps. It is the per-frame search over the exact state key. When it hits a cap it
 *    returns `inconclusive` naming the cap — never `unreachable`. It can also *find* a completion the
 *    foothold finder missed; it records the path it walked, so that verdict carries a replay too.
 *
 * The split is what keeps the tool honest: the fast engine can only ever *find* completions, and the
 * slow engine is the only one allowed to say "none exists".
 *
 * ## The exact state key (`exhaust`)
 *
 * Every value that can change a collision outcome is keyed at its EXACT value: the player's
 * `x/y/vx/vy/h`, `meter`, `grounded`, `coyote`, `jumpBuffer`, `onPlatform`, the Echo air charge, and
 * the live Echoes as `(x, y, life)`, plus `vx` for a momentum Echo, in insertion order (list order is load-bearing — `platformUnder`
 * clamps against the first platform under the box).
 *
 * Nothing is quantised. Every constant that feeds the player's own position integration is a dyadic
 * rational with a denominator of at most 32 (`DT = 1/60` and `EPS = 1e-9` are not, but neither enters
 * a position: `DT` is used only by the fixed-step loop and `EPS` only as a collision tolerance), so a
 * prop-free position and velocity is exactly a multiple of 1/32. A piston breaks the dyadic story: its
 * head travels `PISTON_EXTEND_PX / PISTON_HALF_F = 48/60 = 4/5` px per frame, so a carried Pip's `y`
 * is a multiple of 1/5 after any number of frames on the head — off the 1/32 lattice the key used to
 * insist on, which made the exact search throw the moment it generated a ride (it could not search a
 * piston room at all).
 * The key therefore encodes on the joint **1/160** lattice (`lcm(32, 5)`): every 1/32 value is still
 * exact (a multiple of 5/160), and every piston-carried `y` is exact. A value off *that* lattice
 * throws rather than being rounded — a silent round would merge two states whose collision outcomes
 * differ, which is the class of bug that produces a false verdict. (A windmill tread's centre is
 * `R·cos θ`, irrational, so a windmill ride still throws; no finite lattice encodes it.)
 *
 * `frames` is deliberately NOT in the key for a prop-free level: nothing else in the simulation reads
 * it, and including it would defeat deduplication entirely. A level that places a prop is the exception.
 * A prop's solidity, hazard and tread position are pure functions of the frame — `pistonSolid`,
 * `pistonCrushing`, `windmillAngle` and `windmillTreadBox` (`props.ts`) are all driven by
 * `sim.frames`, and `createSim` builds the `PropField` they read. For such a level the key carries
 * `frames % PROP_PHASE_F`, the joint period of every prop cycle: two states agreeing on every other
 * field and on that phase are indistinguishable to every prop query, and two differing in phase are
 * not. A timed door and a saw blade are functions of the frame too, and their phases are keyed the same
 * way. The key therefore stays complete without dedup collapsing — it loses only the frames that a
 * prop genuinely tells apart.
 *
 * A death is pruned: a pit respawns Pip at a checkpoint he already stood on, so any path that dies can
 * be shortened to a death-free one.
 *
 * ## World 3's warp
 *
 * On a level whose rules turn the warp on (`rules.warp`), the Echo key has a second job: held for
 * `WARP_HOLD_F` frames it returns Pip to the newest live Echo and consumes it. Both engines therefore
 * model the key as the game sends it — `echoPressed` on the frame the key goes down and `echoHeldF`
 * counting the held frames up to the threshold — and only on such a level: a level without the rule
 * runs the exact inputs, keys and transitions it always ran (same results, same states, same speed).
 *
 * - The foothold finder adds hold transitions: a walk/stand (or jump) for a few frames, then a
 *   `WARP_HOLD_F`-frame hold whose first frame is a press (so a mid-air press places an Echo and the
 *   same hold warps back to it), then a release and a walk until grounded. Holds start on the ground,
 *   in mid-air, and after walking off a ledge; the warp can happen after a door opened, a plate was
 *   pressed or Pip fell below the Echo. A refused warp moves nobody and the transition still ends on
 *   the ground. Its foothold key also carries the enemies' phases and a timed door's phase on a warp
 *   level, so a foothold reached before and after the thing the warp changed does not merge.
 * - The exact search offers the key up or down each frame; a key-down is only offered when a warp
 *   could follow (an Echo is alive, or the frame places one). The key appends `w<fired>:<held>` to the
 *   state key, with `held` saturated at the threshold because the sim reads `echoHeldF` only as `0` or
 *   `>= WARP_HOLD_F`, and live Echoes were already keyed. Without those, a held state would merge
 *   with an unheld one and a latch-fired state with a fresh hold, hiding a warp or a second hold.
 *
 * The limits on a warp level are the same two caps plus the finder's attempt budget
 * (`WARP_ATTEMPT_CAP` footholds per ordering, as a prop-bearing level has); a capped run is
 * `inconclusive` naming the cap, never `unreachable`.
 *
 * ## The bound
 *
 * Two caps, both reported when hit: `maxStates` (visited states) and `maxFrames` (frames in one path).
 * `unreachable` means "exhausted the space within `maxFrames`" — the step cap is part of what the
 * verdict claims, and the report says so.
 */

import { canPlaceEcho, ECHO_LIFE_F, WARP_HOLD_F } from '../echo/echo.ts'
import { cargoPeriodF, type CargoField } from '../game/cargo.ts'
import { MIRROR_SLIME_LEAP_F } from '../game/enemies.ts'
import { PISTON_CYCLE_F, WINDMILL_CYCLE_F } from '../game/props.ts'
import { createSim, stepSim, type SimInput, type SimState } from '../game/sim.ts'
import { SAW_PERIOD_F } from '../game/forces.ts'
import { MOVING_WALL_PERIOD_F } from '../game/walls.ts'
import { TIMED_DOOR_PERIOD_F } from '../game/timed-door.ts'
import type { Box } from '../physics/collision.ts'
import { PLAYER_W, SPRINT_MAX } from '../physics/constants.ts'
import { parseLevel, type TileMap } from '../physics/tilemap.ts'
import { proveClimbSealed } from './climb-seal.ts'
import { proveDoorSealed } from './door-seal.ts'
import type { ProfileRules } from './level.ts'

/**
 * The exact lattice every physics value lives on: denominator 160.
 *
 * `lcm(32, 5)` — the player's own integration is dyadic (1/32), and a piston's carry adds `4/5` px per
 * frame, so a rider's `y` is a multiple of 1/5. 160 is the smallest denominator holding both. See the
 * module comment: at 32 the exact search threw on every piston ride.
 */
const LATTICE = 160

/**
 * The joint period of every prop cycle, in frames: `LCM(PISTON_CYCLE_F, WINDMILL_CYCLE_F)`.
 *
 * A prop's geometry is a pure function of `(frame + phase) mod its own cycle`, and `phase` is fixed at
 * level load, so the whole prop field repeats exactly every `PROP_PHASE_F` frames. Two frames that
 * agree modulo this period are therefore indistinguishable to every prop query, which is what lets the
 * exact state key carry the phase rather than the frame number. Derived from the prop constants rather
 * than written as `600`, so retuning a cycle cannot leave the key silently unsound.
 */
export const PROP_PHASE_F = lcm(PISTON_CYCLE_F, WINDMILL_CYCLE_F)

/**
 * The joint period of every prop cycle and the timed door's own cycle, for a level that carries both:
 * a timed door's solidity is a pure function of `sim.frames` on `TIMED_DOOR_PERIOD_F`, so a level
 * with one needs the phase modulo this period or dedup merges an open-door state with a shut one.
 */
const PROP_AND_DOOR_PHASE_F = lcm(PROP_PHASE_F, TIMED_DOOR_PERIOD_F)

function lcm(a: number, b: number): number {
  const gcd = (x: number, y: number): number => (y === 0 ? x : gcd(y, x % y))
  return (a / gcd(a, b)) * b
}

/** Default state cap for the exact search. */
export const DEFAULT_MAX_STATES = 300_000

/** Default step cap: a long level at run speed, with room for the Echo detours. */
export function defaultMaxFrames(map: TileMap): number {
  return Math.max(3000, map.cols * 20)
}

/** Where the search is trying to get to. */
export type ReachTarget =
  /** The level's own goal flag — the engine's `sim.goalReached`, so it is the real win condition. */
  | { readonly kind: 'goal' }
  /** A world-pixel rectangle. A target predicate only — it is not part of the physics. */
  | { readonly kind: 'rect'; readonly x: number; readonly y: number; readonly w: number; readonly h: number }

export type ReachVerdict = 'reachable' | 'unreachable' | 'inconclusive'

/**
 * Which cap stopped an inconclusive run. Only the state cap can: the step cap does not truncate the
 * search, it bounds what the search CLAIMS — `unreachable` means "no completion within `maxFrames`",
 * and a longer path is outside the model rather than inconclusive.
 */
export type ReachCap = 'states'

export interface ReachStats {
  /** States whose successors were generated. */
  readonly expanded: number
  /** States ever seen. */
  readonly visited: number
  /** Wall-clock milliseconds. */
  readonly ms: number
  /** Which engine produced the verdict. */
  readonly engine: 'footholds' | 'exact' | 'proof'
}

export interface ReachResult {
  readonly verdict: ReachVerdict
  /** Frames the found completion took, or null. */
  readonly frames: number | null
  /** The completion as one input per frame — replayable through `stepSim`. */
  readonly inputs: readonly SimInput[] | null
  /** The cap that stopped the run, when `inconclusive`. */
  readonly cap: ReachCap | null
  /** Why the run is inconclusive, when it is. */
  readonly reason: string | null
  readonly stats: ReachStats
}

export interface ReachOptions {
  /** The level's rows, in `parseLevel` format. */
  readonly rows: readonly string[]
  readonly target: ReachTarget
  /**
   * False forbids the Echo key entirely — the no-Echo search. That also forbids a warp, since a warp
   * is a hold of the Echo key.
   */
  readonly echo: boolean
  /**
   * True maps the enemy and item characters to empty, the rating guide's criterion-1 procedure
   * ("on a map stripped of enemies and items only"). False searches the populated level.
   */
  readonly strip: boolean
  readonly caps?: Partial<{ readonly maxStates: number; readonly maxFrames: number }>
  /**
   * Optional intermediate targets, solved in order. A level's Echo beat is often a route rather than a
   * single jump — climb the ledge, reach the switch, then hold the door — and a route the finder cannot
   * see in one heuristic pass it can usually see leg by leg. Each leg starts from the exact state the
   * previous leg reached, and the concatenation is replay-verified like any other completion.
   */
  readonly via?: readonly ReachTarget[]
  /**
   * TEST SEAM — drop the prop phase from the exact state key. This key is UNSOUND on a prop-bearing
   * level: two states a prop tells apart merge, so the search can miss a completion that exists. It
   * exists for one purpose — `reachability.prop-gate.test.ts` runs the same room both ways to prove the
   * sound key is doing the work (frame-blind → `unreachable`, sound → `reachable`). Never set it
   * outside a test: it would turn a real level's `unreachable` into a false one.
   */
  readonly frameBlind?: boolean
  /**
   * The level's own sim rules (e.g. its momentum Echo), so the search steps the level the game does. A
   * boss is refused by the type: `cloneSim` cannot copy one, so every branch would hit the same fight.
   */
  readonly rules: ProfileRules
}

/** Every character a level uses for an enemy or a collectible: stripped for the geometry search. */
const ENEMY_AND_ITEM_TILES = /[gtbwrxk?n]/g

/** The level rows with enemies and items removed — the criterion-1 map. */
export function stripEnemiesAndItems(rows: readonly string[]): readonly string[] {
  return rows.map((row) => row.replace(ENEMY_AND_ITEM_TILES, '.'))
}

/**
 * Encode a value as an exact integer on the 1/160 lattice. Throws rather than rounding: a rounded
 * value would merge two states whose collision outcomes can differ.
 */
function lattice(value: number, label: string): number {
  return latticeAt(value, label, LATTICE, 1e-6)
}

/**
 * Encode on a denominator of its own. A Mirror-Slime's leap is rational — `t = timer / 36`, the arc
 * adds `112 · t · (1 - t)` — so its position is exact on `160 · 36² = 207360`, while a Glow-Bat's
 * straight-line dive divides by `hypot(dx, dy)` and is irrational (see the enemy key).
 */
function latticeAt(value: number, label: string, denom: number, tolerance: number): number {
  const scaled = value * denom
  const rounded = Math.round(scaled)
  if (!Number.isFinite(scaled) || Math.abs(scaled - rounded) > tolerance) {
    throw new Error(
      `reachability: ${label}=${value} is off the 1/${denom} lattice (${scaled}); ` +
        'the state key cannot encode it exactly, and rounding would merge distinct states',
    )
  }
  return rounded
}

/** The Mirror-Slime's exact lattice: `160 · MIRROR_SLIME_LEAP_F²`, for its arc's 1/36 and 1/1296 terms. */
const SLIME_LATTICE = LATTICE * MIRROR_SLIME_LEAP_F * MIRROR_SLIME_LEAP_F

/** The joint period of every path the cargo runs on, in frames: the cargo's `PROP_PHASE_F`. A ship has none. */
function cargoPhaseF(field: CargoField): number {
  return field.cargo.reduce((period, c) => c.spec.look === 'ship' ? period : lcm(period, cargoPeriodF(c.spec.path)), 1)
}

/** The player's box, built fresh for a probe — never held across a step. */
function playerBox(sim: SimState): { x: number; y: number; w: number; h: number } {
  return { x: sim.player.x, y: sim.player.y, w: PLAYER_W, h: sim.player.h }
}

/**
 * The exact state key. Everything that can change a future step is here; `frames` is not (see the
 * module comment). Derived fields (`doors[].open`, `power`, `invuln`, `usedBlocks`) are keyed anyway:
 * a derived field can only make deduplication finer, never coarser, so it costs speed and buys safety.
 */
export function stateKey(sim: SimState, includePropPhase = true, heldF = 0): string {
  const p = sim.player
  const echoes = sim.field.echoes
    .map((e) => {
      // A moving Echo's speed decides where it is next; a static one has none to key.
      const vx = e.vx === undefined ? '' : `:${lattice(e.vx, 'echo.vx')}`
      return `${lattice(e.x, 'echo.x')}:${lattice(e.y, 'echo.y')}:${e.life}${vx}`
    })
    .join(';')
  // A latched door (`d`) is open while its switch is pressed and stays open once latched, so two
  // states that agree on `open` but differ on `latched` have different futures. A level with no
  // latched door produces the same string as before.
  const doors = sim.switches.doors
    .map((d) => `${d.open ? '1' : '0'}${d.latches ? (d.latched ? '1' : '0') : ''}`)
    .join('')
  const enemies = sim.enemies.enemies
    .map((e) => {
      if (e.kind === 'gust-wing') {
        // A Gust-Wing's y is exactly `baseY + sin(age · 2π / PERIOD) · AMPLITUDE`, and both
        // `age` and `baseY` are in the key, so y is derived and dropping it loses no information.
        // Keying it directly would throw: the sine lands off the 1/160 lattice, which is what made
        // every level carrying a wing unsolvable.
        return `${e.kind}:${lattice(e.x, 'enemy.x')}:${lattice(e.vx, 'enemy.vx')}:${e.mode}:${e.hp}:${e.age}:${e.windup}:${e.baseY}`
      }
      if (e.kind === 'hook-gull') {
        // A Hook-Gull dives along a normalised vector, so its position and velocity leave the 1/160
        // lattice mid-dive and `lattice()` would throw. Its whole attack state is keyed at 1/1000 px
        // instead: the lock, the dive timer, the dive vector and the locked target.
        const q = (v: number | undefined): number => Math.round((v ?? 0) * 1000)
        return (
          `${e.kind}:${q(e.x)}:${q(e.y)}:${e.mode}:${e.hp}:${e.age}:${e.windup}:${e.baseY}:${q(e.homeX)}:` +
          `${e.lock ?? 0}:${e.dive ?? 0}:${q(e.dx)}:${q(e.dy)}:${q(e.targetX)}:${q(e.targetY)}:${q(e.lockX)}:${q(e.lockY)}`
        )
      }
      if (e.kind === 'glow-bat') {
        // A Glow-Bat's dive divides by `hypot(dx, dy)`, so its position is irrational off any
        // lattice (the check stopped with "off the 1/160 lattice" the moment a bat dived
        // diagonally). Its whole path is deterministic from its home, its locked dive spot and its
        // phase — it always leaves home, and a wall-hit recover/return starts from the point the
        // same path reaches — so those are keyed instead of x/y/vx/vy. `batEchoes` is which Echoes
        // it has already dived at, which decides whether it locks another; keyed as their indices in
        // the live Echo list so two states with different locks do not merge.
        return (
          `${e.kind}:${lattice(e.baseX, 'enemy.baseX')}:${lattice(e.baseY, 'enemy.baseY')}:` +
          `${e.batState}:${e.batTimer}:${lattice(e.batTargetX, 'enemy.batTargetX')}:` +
          `${lattice(e.batTargetY, 'enemy.batTargetY')}:` +
          `${e.batEchoes.map((b) => (sim.field.echoes as readonly Box[]).indexOf(b)).join(',')}:` +
          `${e.mode}:${e.hp}:${e.age}:${e.windup}`
        )
      }
      if (e.kind === 'mirror-slime') {
        // A Mirror-Slime's leap arc is rational but not dyadic (t = timer/36), so it lives on the
        // finer exact lattice; every other enemy stays on the 1/160 one.
        return (
          `${e.kind}:${latticeAt(e.x, 'enemy.x', SLIME_LATTICE, 1e-3)}:` +
          `${latticeAt(e.y, 'enemy.y', SLIME_LATTICE, 1e-3)}:` +
          `${latticeAt(e.vx, 'enemy.vx', SLIME_LATTICE, 1e-3)}:` +
          `${latticeAt(e.vy, 'enemy.vy', SLIME_LATTICE, 1e-3)}:` +
          `${e.slimeState}:${e.slimeTimer}:${lattice(e.slimeFromX, 'enemy.slimeFromX')}:` +
          `${lattice(e.slimeFromY, 'enemy.slimeFromY')}:${lattice(e.slimeTargetX, 'enemy.slimeTargetX')}:` +
          `${lattice(e.slimeTargetY, 'enemy.slimeTargetY')}:${e.slimeNext ? 1 : 0}:` +
          `${lattice(e.slimeNextX, 'enemy.slimeNextX')}:${lattice(e.slimeNextY, 'enemy.slimeNextY')}:` +
          `${e.mode}:${e.hp}:${e.age}:${e.windup}:${lattice(e.baseX, 'enemy.baseX')}:${lattice(e.baseY, 'enemy.baseY')}`
        )
      }
      const crab =
        e.kind === 'crate-crab' ? `:${e.snap ?? 0}:${e.snapDir ?? 1}:${e.cooldown ?? 0}:${e.home ?? ''}` : ''
      return (
        `${e.kind}:${lattice(e.x, 'enemy.x')}:${lattice(e.y, 'enemy.y')}:` +
        `${lattice(e.vx, 'enemy.vx')}:${lattice(e.vy, 'enemy.vy')}:${e.mode}:${e.hp}:${e.age}:${e.windup}:${e.baseY}${crab}`
      )
    })
    .join(';')
  const mushrooms = sim.powers.mushrooms
    .map((m) => `${lattice(m.x, 'mushroom.x')}:${lattice(m.y, 'mushroom.y')}:${lattice(m.vx, 'mushroom.vx')}`)
    .join(';')
  const nimbus =
    sim.nimbus.nimbus === null
      ? '-'
      : `${lattice(sim.nimbus.nimbus.x, 'nimbus.x')}:${lattice(sim.nimbus.nimbus.y, 'nimbus.y')}:${sim.nimbus.nimbus.flee}`
  const rods = sim.props.props
    .map((q, i) => (q.reach === undefined || q.reach >= (q.clearance ?? 0) ? '' : `;${i}:${lattice(q.reach, 'piston.reach')}`))
    .join('')

  return [
    lattice(p.x, 'player.x'),
    lattice(p.y, 'player.y'),
    lattice(p.vx, 'player.vx'),
    lattice(p.vy, 'player.vy'),
    p.h,
    p.meter,
    p.grounded ? 1 : 0,
    p.coyote,
    p.jumpBuffer,
    p.onPlatform ? 1 : 0,
    sim.field.airCharges,
    echoes,
    doors + rods,
    sim.power,
    sim.invuln,
    [...sim.usedBlocks].sort().join(','),
    enemies,
    mushrooms,
    nimbus,
    sim.nimbus.mounted ? 1 : 0,
    sim.nimbus.peck,
    // Checkpoint progress decides where a death puts Pip back and whether the midpoint flag still
    // owes him Super, so two states that differ only there are not the same state.
    sim.respawn.x,
    sim.respawn.y,
    sim.nextCheckpointIndex,
    // The prop cycle's phase, on a level that has a prop: `pistonSolid`/`pistonCrushing`/
    // `windmillAngle`/`windmillTreadBox` read the frame, so two states that agree on everything else
    // but sit at different points in the cycle are NOT the same state. Prop-free levels keep the key
    // they had — no frame, no dedup loss. See `PROP_PHASE_F`.
    sim.props.props.length > 0 && sim.timedDoors.length === 0 && includePropPhase ? sim.frames % PROP_PHASE_F : '',
    // A timed door's solidity is a pure function of `sim.frames` on its own cycle; a level with one
    // carries the phase modulo the joint period (prop cycle included when both are present).
    sim.timedDoors.length > 0 && includePropPhase
      ? sim.frames % (sim.props.props.length > 0 ? PROP_AND_DOOR_PHASE_F : TIMED_DOOR_PERIOD_F)
      : '',
    // Which coins are still there changes what a path can collect, so a level with coins carries them.
    sim.relicCoins.coins.length > 0 ? sim.relicCoins.coins.map((c) => (c.collected ? '1' : '0')).join('') : '',
    // Where the cargo is follows from the frame too, on its own period, and a ship from how far she has
    // sailed; which piece Pip rides decides what his `vx` is measured from. Only on a level with cargo.
    ...(sim.cargo.cargo.length > 0
      ? [`${sim.frames % cargoPhaseF(sim.cargo)}:${sim.cargoRiding}:${sim.cargo.cargo.map((c) => lattice(c.sailed, 'ship.sailed')).join(',')}`]
      : []),
    // A saw blade cuts for half of its own cycle, read from the frame like a prop's. The part is there
    // only on a level with a blade, so every other level keeps the key it had.
    ...(includePropPhase && sim.forceZones.some((z) => z.kind === 'saw-blade') ? [sim.frames % SAW_PERIOD_F] : []),
    // A switch-started timed door (`K`) is open until its own `openUntil` frame, and re-arms when Pip
    // leaves its switch: the frames left open and `armed` are state. A level with no such door keeps
    // the key it had.
    ...(sim.timedDoors.some((d) => d.switched === true)
      ? [
          sim.timedDoors
            .map((d) =>
              d.switched === true ? `${d.openUntil < 0 ? -1 : d.openUntil - sim.frames}:${d.armed ? 1 : 0}` : '',
            )
            .join(','),
        ]
      : []),
    // A moving wall (`j`) sweeps on its own frame cycle; the position is a pure function of the frame.
    ...(sim.walls.length > 0 && includePropPhase ? [sim.frames % MOVING_WALL_PERIOD_F] : []),
    // A glow well's gate is the Relic Coin's (`collected`, keyed below); its light rises and sinks
    // on `sinceF`, which decides whether standing in the shaft hurts.
    ...(sim.wells.length > 0
      ? [sim.wells.map((w) => `${w.sinceF}:${w.coin.collected ? 1 : 0}`).join(',')]
      : []),
    // A room with an Echo limit counts the Echoes left in it, and restarts a dead room once
    // `restartHold` reaches its grace: both change what happens next.
    ...(sim.rules.echoLimit !== undefined ? [`${sim.echoesLeft}:${sim.restartHold}`] : []),
    // World 3's warp: whether this hold has already fired (the latch that makes one hold one warp),
    // whether the press that started this hold placed an Echo (a hold that placed never warps), and
    // how many frames the Echo key has been held, saturated at the threshold because the sim reads
    // `echoHeldF` only as `0` or `>= WARP_HOLD_F`. Appended only on a warp level, so every other
    // level keeps the exact key string it had.
    ...(sim.rules.warp === true
      ? [`w${sim.warpFired ? 1 : 0}:${sim.placingHold ? 1 : 0}:${Math.min(heldF, WARP_HOLD_F)}`]
      : []),
  ].join('|')
}

/**
 * A deep-enough copy to step one branch without touching its siblings. The immutable level data is
 * shared; every mutable field is copied. A carried shell is re-pointed at the cloned instance so the
 * reference stays whole.
 */
export function cloneSim(sim: SimState): SimState {
  const echoes = sim.field.echoes.map((e) => ({ ...e }))
  const enemies = sim.enemies.enemies.map((e) =>
    e.kind === 'glow-bat'
      ? {
          ...e,
          // A Glow-Bat holds references to the Echo boxes it has dived at; re-point them at the cloned
          // Echoes so the copy's lock list is its own (sharing the array let a child mutate its parent).
          batEchoes: e.batEchoes.map((b) => {
            const at = (sim.field.echoes as readonly Box[]).indexOf(b)
            return at >= 0 ? echoes[at] : { ...b }
          }),
        }
      : { ...e },
  )
  const carriedIndex = sim.enemies.carried === null ? -1 : sim.enemies.enemies.indexOf(sim.enemies.carried)
  // A glow well's coin is a reference into the Relic Coin list; the clone's wells must point at the
  // cloned coins, or collecting one in a branch would collect it in its siblings too.
  const coins = sim.relicCoins.coins.map((c) => ({ ...c }))
  const wells =
    sim.wells.length === 0
      ? sim.wells
      : sim.wells.map((w) => {
          const at = sim.relicCoins.coins.indexOf(w.coin)
          return { ...w, coin: at >= 0 ? coins[at]! : { ...w.coin }, gate: { ...w.gate } }
        })
  return {
    ...sim,
    player: { ...sim.player },
    respawn: { ...sim.respawn },
    field: { echoes, airCharges: sim.field.airCharges },
    // The moving walls and the timed doors (a switch-started door's `openUntil` and `armed`) are
    // mutated in place by the step, so each branch needs its own.
    walls: sim.walls.length === 0 ? sim.walls : sim.walls.map((w) => ({ ...w, box: { ...w.box } })),
    timedDoors: sim.timedDoors.length === 0 ? sim.timedDoors : sim.timedDoors.map((d) => ({ ...d })),
    wells,
    enemies: {
      enemies,
      carried:
        carriedIndex >= 0
          ? enemies[carriedIndex]
          : sim.enemies.carried === null
            ? null
            : { ...sim.enemies.carried },
    },
    powers: { mushrooms: sim.powers.mushrooms.map((m) => ({ ...m })) },
    nimbus: {
      nimbus: sim.nimbus.nimbus === null ? null : { ...sim.nimbus.nimbus },
      mounted: sim.nimbus.mounted,
      peck: sim.nimbus.peck,
    },
    switches: {
      switches: sim.switches.switches.map((s) => ({ ...s })),
      doors: sim.switches.doors.map((d) => ({ ...d })),
    },
    props: { props: sim.props.props.map((p) => ({ ...p })) },
    cargo: { cargo: sim.cargo.cargo.map((c) => ({ ...c })) },
    relicCoins: { coins, collected: sim.relicCoins.collected },
    usedBlocks: new Set(sim.usedBlocks),
  }
}

const DIRECTIONS = [-1, 0, 1] as const

/**
 * The legal input alphabet for one frame. `left && right` is folded into "neither": the only reader of
 * the raw pair is `dir = right - left`, so the two are the same action.
 *
 * `echoPressed` is offered only when a placement would be accepted — `placeEcho` returns false when it
 * would not, and nothing else reads the flag, so a refused placement is a provably identical action.
 */
export function legalInputs(sim: SimState, echoAllowed: boolean): SimInput[] {
  const inputs: SimInput[] = []
  const echoPossible =
    echoAllowed &&
    sim.field.airCharges > 0 &&
    canPlaceEcho(sim.field, playerBox(sim), sim.map, sim.rules.oneEcho === true)
  for (const dir of DIRECTIONS) {
    for (const jump of [false, true]) {
      for (const jumpPressed of [false, true]) {
        for (const sprint of [false, true]) {
          inputs.push({ left: dir < 0, right: dir > 0, jump, jumpPressed, sprint, echoPressed: false })
          if (echoPossible) {
            inputs.push({ left: dir < 0, right: dir > 0, jump, jumpPressed, sprint, echoPressed: true })
          }
        }
      }
    }
  }
  return inputs
}

/** True when this state satisfies the target. The `goal` case is the engine's own win condition. */
export function reachedTarget(sim: SimState, target: ReachTarget): boolean {
  if (target.kind === 'goal') return sim.goalReached
  const p = sim.player
  return (
    p.x + PLAYER_W > target.x && p.x < target.x + target.w && p.y + p.h > target.y && p.y < target.y + target.h
  )
}

/**
 * Replay a completion through the real `stepSim` from a fresh sim. This is the trust anchor: a
 * `reachable` verdict is only returned after its own input sequence reproduces the target.
 */
export function replay(
  map: TileMap,
  inputs: readonly SimInput[],
  target: ReachTarget,
  rules: ProfileRules,
): { won: boolean; frames: number } {
  const sim = createSim(map, undefined, rules)
  let frames = 0
  for (const input of inputs) {
    if (reachedTarget(sim, target)) return { won: true, frames }
    stepSim(sim, input)
    frames += 1
    if (sim.goalReached) return { won: true, frames }
  }
  return { won: reachedTarget(sim, target), frames }
}

/** A binary min-heap over node indices, ordered by priority. */
class Heap {
  private readonly items: number[] = []
  private readonly priorities: number[] = []

  get size(): number {
    return this.items.length
  }

  push(index: number, priority: number): void {
    this.items.push(index)
    this.priorities.push(priority)
    let i = this.items.length - 1
    while (i > 0) {
      const parent = (i - 1) >> 1
      if (this.priorities[parent] <= this.priorities[i]) break
      this.swap(parent, i)
      i = parent
    }
  }

  pop(): number {
    const top = this.items[0]
    const last = this.items.length - 1
    this.swap(0, last)
    this.items.pop()
    this.priorities.pop()
    let i = 0
    for (;;) {
      const left = 2 * i + 1
      const right = left + 1
      let smallest = i
      if (left < this.items.length && this.priorities[left] < this.priorities[smallest]) smallest = left
      if (right < this.items.length && this.priorities[right] < this.priorities[smallest]) smallest = right
      if (smallest === i) break
      this.swap(i, smallest)
      i = smallest
    }
    return top
  }

  private swap(a: number, b: number): void {
    const item = this.items[a]
    this.items[a] = this.items[b]
    this.items[b] = item
    const priority = this.priorities[a]
    this.priorities[a] = this.priorities[b]
    this.priorities[b] = priority
  }
}

// ---------------------------------------------------------------------------------------------
// Engine 1 — the foothold finder (produces `reachable`)
// ---------------------------------------------------------------------------------------------

/** Run lengths tried on the ground, in frames. */
const RUN_FRAMES = [1, 2, 3, 4, 6, 8, 10, 12, 16, 20, 24, 32] as const
/** How long the jump key is held: 1 is a tap (full gravity at once), 60 is a full held jump. */
const JUMP_HOLDS = [1, 8, 60] as const
/** Flight frames at which an Echo placement is tried. */
const ECHO_FRAMES = [1, 2, 3, 4, 5, 6, 8, 10, 12, 14, 16, 18, 20, 22, 24, 26, 28, 32, 36, 40, 48, 56, 64, 72, 80] as const
/**
 * The Echo-placement frames tried on a warp level, coarser: a warp hold starts from a mid-air press
 * as well, and the room is larger, so the finer frames only multiply the jumps the finder steps.
 */
const WARP_ECHO_FRAMES = [1, 2, 4, 8, 16, 24, 48, 80] as const
/** The longest a single transition may run before it is abandoned. */
const MAX_TRANSITION_FRAMES = 320
/** Foothold identity: positions rounded to this many pixels. */
const FOOTHOLD_POS_PX = 4

/**
 * A foothold's identity, coarser than the exact key. It exists only to stop the finder from drowning in
 * sub-pixel variants of the same perch; the state behind it is exact and every transition is stepped
 * exactly, so a path this finds is a real path. Merging can only make the finder *miss* paths, never
 * invent one.
 */
function footholdKey(sim: SimState): string {
  const p = sim.player
  const q = (v: number, step: number): number => Math.round(v / step)
  const echoes = sim.field.echoes
    .map((e) => `${q(e.x, FOOTHOLD_POS_PX)}:${q(e.y, FOOTHOLD_POS_PX)}:${Math.round(e.life / 32)}`)
    .join(';')
  // A warp room's route is often "wait for the thing the warp changed": a Glow-Bat's dive, a
  // Mirror-Slime's leap onto the plate, a timed door's cycle. Without those in the key a foothold
  // reached before and after the change merged, so the finder could never step forward in time by
  // waiting. A level without the warp keeps the exact key it had (same states, same speed).
  const warp = sim.rules.warp === true
  const enemies = warp
    ? sim.enemies.enemies
        .map(
          (e) =>
            `${e.kind}:${q(e.x, FOOTHOLD_POS_PX)}:${q(e.y, FOOTHOLD_POS_PX)}:${e.dead ? 1 : 0}:` +
            `${e.slimeState}:${e.slimeTimer}:${e.batState}:${e.batTimer}`,
        )
        .join(';')
    : ''
  const timedDoorPhase = warp && sim.timedDoors.length > 0 ? sim.frames % TIMED_DOOR_PERIOD_F : ''
  return [
    q(p.x, FOOTHOLD_POS_PX),
    q(p.y, FOOTHOLD_POS_PX),
    p.grounded ? 1 : 0,
    p.onPlatform ? 1 : 0,
    sim.field.airCharges,
    echoes,
    sim.switches.doors.map((d) => (d.open ? 1 : 0)).join(''),
    // With moving cargo, standing still is progress: the same perch a moment later has another deck in
    // reach. Without this a wait for the cargo would look like a perch already seen.
    ...(sim.cargo.cargo.length > 0
      ? [`${sim.cargoRiding}:${(sim.frames % cargoPhaseF(sim.cargo)) >> 4}:${sim.cargo.cargo.map((c) => q(c.sailed, 32)).join(',')}`]
      : []),
    ...(warp ? [enemies, timedDoorPhase] : []),
  ].join('|')
}

interface Transition {
  /** The input sequence, one per frame, ending on a foothold (or the target). */
  readonly inputs: SimInput[]
  /** The state after the sequence. */
  readonly state: SimState
}

/**
 * One step's input, built from a direction and the key flags. `echoHeldF` is written only when given:
 * a level without the warp keeps the exact inputs it always produced.
 */
function inputOf(
  dir: number,
  jump: boolean,
  jumpPressed: boolean,
  sprint: boolean,
  echoPressed: boolean,
  echoHeldF?: number,
): SimInput {
  const input: SimInput = { left: dir < 0, right: dir > 0, jump, jumpPressed, sprint, echoPressed }
  return echoHeldF === undefined ? input : { ...input, echoHeldF }
}

/**
 * Frames at which a hold transition starts holding the Echo key while walking or standing. The hold
 * starts mid-air when Pip walked off a ledge before it, so this covers falling below the Echo too.
 */
const WALK_HOLD_STARTS = [0, 8, 16, 24, 32] as const

/**
 * Frames at which a hold transition starts holding the Echo key during a jump. 0 is the launch frame
 * (on the ground, so the press places nothing); a later frame is mid-air, where the press places an
 * Echo if the air charge allows and the hold then warps back to it.
 */
const JUMP_HOLD_STARTS = [0, 4, 8, 12, 20] as const

/** The hold frame of a transition: the Echo key is down on `start .. start + WARP_HOLD_F - 1`. */
function holdAt(frame: number, start: number): { readonly down: boolean; readonly pressed: boolean; readonly heldF: number } {
  const down = frame >= start && frame < start + WARP_HOLD_F
  return { down, pressed: frame === start, heldF: down ? frame - start + 1 : 0 }
}

/**
 * The `walkOut` transitions for every `RUN_FRAMES` threshold at once, in that order. `walkOut` for a
 * threshold `f` steps the same walk and returns at the first frame that is grounded at or after `f`
 * (or reaches the target, or dies). Stepping the walk once and resolving each threshold at its frame
 * produces the identical list.
 */
function walkOutAll(
  start: SimState,
  dir: number,
  sprint: boolean,
  target: ReachTarget,
  warp: boolean,
): (Transition | null)[] {
  const results: (Transition | null)[] = RUN_FRAMES.map(() => null)
  const sim = cloneSim(start)
  const inputs: SimInput[] = []
  const deathMark = sim.deaths
  let next = 0
  for (let i = 0; i < MAX_TRANSITION_FRAMES && next < RUN_FRAMES.length; i++) {
    const input = warp ? inputOf(dir, false, false, sprint, false, 0) : inputOf(dir, false, false, sprint, false)
    inputs.push(input)
    stepSim(sim, input)
    if (sim.deaths > deathMark) break
    const hit = reachedTarget(sim, target)
    const grounded = sim.player.grounded
    while (next < RUN_FRAMES.length && (hit || (i + 1 >= RUN_FRAMES[next]! && grounded))) {
      results[next] = { inputs: inputs.slice(), state: cloneSim(sim) }
      next += 1
    }
  }
  return results
}

/**
 * Jump from `start`, holding the jump key for `hold` frames, optionally placing the Echo at frame
 * `echoAt`, and run until the player lands again. Returns null on a death or a flight that never lands.
 */
function jumpOut(
  start: SimState,
  dir: number,
  sprint: boolean,
  hold: number,
  echoAt: number | null,
  target: ReachTarget,
  warp = false,
): Transition | null {
  const sim = cloneSim(start)
  const inputs: SimInput[] = []
  const deathMark = sim.deaths
  for (let frame = 0; frame < MAX_TRANSITION_FRAMES; frame++) {
    const airborne = frame > 0
    const jump = airborne ? frame <= hold : hold > 0
    const jumpPressed = frame === 0
    const echoPressed = echoAt !== null && frame === echoAt
    // A real press is one held frame: `echoPressed` and `echoHeldF: 1` together, then released.
    const input = warp
      ? inputOf(dir, jump, jumpPressed, sprint, echoPressed, echoPressed ? 1 : 0)
      : inputOf(dir, jump, jumpPressed, sprint, echoPressed)
    inputs.push(input)
    stepSim(sim, input)
    if (warp && echoPressed && sim.field.echoes.length === start.field.echoes.length) {
      // The placement was refused, so this jump is the no-Echo jump already generated — its inputs
      // differ only in a held frame that cannot reach the warp threshold. Stop rather than replay it.
      return null
    }
    if (sim.deaths > deathMark) return null
    if (reachedTarget(sim, target)) return { inputs, state: sim }
    // A landing is only a foothold once he has actually left the ground; frame 0 is the launch.
    if (airborne && sim.player.grounded) return { inputs, state: sim }
  }
  return null
}

/**
 * Walk (or stand) for `preFrames` frames, hold the Echo key for `WARP_HOLD_F` frames — pressing it on
 * the first held frame, so a mid-air press places an Echo and the same hold warps back to it — then
 * release and keep walking until Pip is grounded again or reaches the target.
 *
 * The hold is the real key sequence the game sends: `echoPressed` on the first held frame and
 * `echoHeldF` counting 1..`WARP_HOLD_F`, then `0`. A refused warp (no Echo alive, or its spot is
 * solid) does nothing, and the transition still ends on the ground — the search never claims a warp
 * that did not fire.
 */
function holdWalkOut(
  start: SimState,
  dir: number,
  sprint: boolean,
  preFrames: number,
  holdDir: number,
  target: ReachTarget,
): Transition | null {
  const sim = cloneSim(start)
  const inputs: SimInput[] = []
  const deathMark = sim.deaths
  for (let frame = 0; frame < MAX_TRANSITION_FRAMES; frame++) {
    const hold = holdAt(frame, preFrames)
    const move = hold.down ? holdDir : dir
    const input = inputOf(move, false, false, sprint, hold.pressed, hold.heldF)
    inputs.push(input)
    stepSim(sim, input)
    if (sim.deaths > deathMark) return null
    if (reachedTarget(sim, target)) return { inputs, state: sim }
    // Only after the hold has fired and been released: a state returned mid-hold would still have
    // the key down, and a foothold is a state with the key up.
    if (frame >= preFrames + WARP_HOLD_F && sim.player.grounded) return { inputs, state: sim }
  }
  return null
}

/**
 * Jump with the Echo key held from `holdStart` (0 = the launch frame, later = mid-air), for
 * `WARP_HOLD_F` frames, then release and continue until grounded or the target. Covers a hold that
 * starts in mid-air — the press places an Echo at the apex and the hold warps back to it — and one
 * that starts after a landing that happened before `holdStart`.
 */
function holdJumpOut(
  start: SimState,
  dir: number,
  sprint: boolean,
  jumpHold: number,
  holdStart: number,
  target: ReachTarget,
): Transition | null {
  const sim = cloneSim(start)
  const inputs: SimInput[] = []
  const deathMark = sim.deaths
  for (let frame = 0; frame < MAX_TRANSITION_FRAMES; frame++) {
    const jump = frame === 0 ? jumpHold > 0 : frame <= jumpHold
    const hold = holdAt(frame, holdStart)
    const input = inputOf(dir, jump, frame === 0, sprint, hold.pressed, hold.heldF)
    inputs.push(input)
    stepSim(sim, input)
    if (sim.deaths > deathMark) return null
    if (reachedTarget(sim, target)) return { inputs, state: sim }
    if (frame >= holdStart + WARP_HOLD_F && sim.player.grounded) return { inputs, state: sim }
  }
  return null
}

/** Every transition the finder tries from one foothold. */
function transitionsFrom(start: SimState, echoAllowed: boolean, target: ReachTarget, warp: boolean): Transition[] {
  const out: Transition[] = []

  for (const dir of DIRECTIONS) {
    for (const sprint of [false, true]) {
      // One walk per direction and sprint answers every RUN_FRAMES threshold: the transitions are the
      // same inputs and states as calling `walkOut` once per threshold, without stepping the prefix
      // again each time.
      for (const walked of walkOutAll(start, dir, sprint, target, warp)) {
        if (walked !== null) out.push(walked)
      }
    }
  }

  // An Echo is placed MID-FLIGHT, so whether one could be placed while standing here is the wrong
  // question: on solid ground the box at Pip's feet is inside the floor and the placement is refused,
  // which is exactly the state at every ledge lip. Only the air charge matters at this point.
  const echoFrames: (number | null)[] =
    echoAllowed && start.field.airCharges > 0 ? [null, ...(warp ? WARP_ECHO_FRAMES : ECHO_FRAMES)] : [null]

  for (const dir of [0, 1] as const) {
    for (const sprint of [false, true]) {
      for (const hold of JUMP_HOLDS) {
        for (const echoAt of echoFrames) {
          const jumped = jumpOut(start, dir, sprint, hold, echoAt, target, warp)
          if (jumped !== null) out.push(jumped)
        }
      }
    }
  }

  // World 3's warp: a hold is only worth trying when the Echo key is allowed and there is either a
  // live Echo to warp back to or an air charge that can place one on the press frame.
  if (warp && echoAllowed && (start.field.echoes.length > 0 || start.field.airCharges > 0)) {
    for (const dir of DIRECTIONS) {
      for (const sprint of [false, true]) {
        for (const preFrames of WALK_HOLD_STARTS) {
          for (const holdDir of DIRECTIONS) {
            const held = holdWalkOut(start, dir, sprint, preFrames, holdDir, target)
            if (held !== null) out.push(held)
          }
        }
      }
    }
    for (const dir of [0, 1] as const) {
      for (const sprint of [false, true]) {
        for (const hold of JUMP_HOLDS) {
          for (const holdStart of JUMP_HOLD_STARTS) {
            const held = holdJumpOut(start, dir, sprint, hold, holdStart, target)
            if (held !== null) out.push(held)
          }
        }
      }
    }
  }
  return out
}

interface PathSearch {
  readonly inputs: SimInput[] | null
  readonly visited: number
  readonly expanded: number
  readonly capped: boolean
}

/**
 * The foothold finder: best-first over footholds, ordered by the remaining horizontal distance to the
 * target. It returns the input sequence of the first completion it finds, or null.
 */
/**
 * How the finder orders its frontier. `depth` dives at the goal, `breadth` explores by frames, and
 * `door` (warp levels only) counts a closed Echo door ahead as a way via its switch — the search
 * that only dives at the goal floods a shut door's doorstep and never goes back to its plate.
 */
type Ordering = 'depth' | 'door' | 'breadth'

/** A single attempt may not spend more than this many footholds before the next ordering is tried. */
const ATTEMPT_CAP = 8_000

/**
 * The same budget on a level that carries a prop. A moving platform multiplies the footholds the finder
 * must distinguish — a windmill's tread is a different perch every frame — so the same 8,000 that
 * clears a static level runs out on 1-3 (measured: the goal is found at 11,089 footholds). Prop-free
 * levels keep `ATTEMPT_CAP`, because raising their budget changes which completion the finder returns
 * first and 1-2's Echo-timing reading is pinned to the one it returns today.
 */
const PROP_ATTEMPT_CAP = 64_000

/**
 * The same budget on a level whose rules turn the warp on: a warp room's route is longer (place an
 * Echo, leave it, come back and hold), so it explores more footholds than a static level. Measured on
 * `test-mirror-slime`: 169 expansions / 976 visited to find the route.
 */
const WARP_ATTEMPT_CAP = 64_000

/**
 * One search pass with a given ordering.
 *
 * `depth` (distance first) dives at the target and is what finds a long straight route in a handful of
 * expansions. `breadth` (frames first) explores outward from the start and is the only one that finds a
 * route which first goes *away* from the target — 1-2's corridor is reached by climbing a ledge and
 * walking left of the door, and a distance-first order commits to the ground underneath the alcove and
 * never looks up. Running both, depth first because it is usually the faster win, costs at most one
 * capped attempt before the other succeeds.
 */
function findPathOrdered(
  root: SimState,
  target: ReachTarget,
  echoAllowed: boolean,
  maxStates: number,
  maxFrames: number,
  ordering: Ordering,
  warp: boolean,
): PathSearch {
  const goal = target.kind === 'goal' ? { x: root.goal.x, y: root.goal.y } : { x: target.x, y: target.y }
  // On a warp level a closed Echo door between Pip and the goal is the way the goal is usually
  // hidden, and the search that orders only by distance to the goal floods the door's doorstep and
  // never goes back to the plate that opens it. Each door's switch is the nearest one, as
  // `stepSwitches` pairs them; a closed door ahead makes the estimate the way there via its switch.
  // A level without the warp keeps the estimate it always used, so its search is unchanged.
  const doorSwitches: (number | null)[] = root.switches.doors.map((d) => {
    let best: number | null = null
    let bestD = Number.POSITIVE_INFINITY
    for (const sw of root.switches.switches) {
      const distance = Math.abs(sw.x + sw.w / 2 - (d.x + d.w / 2))
      if (distance < bestD) {
        bestD = distance
        best = sw.x + sw.w / 2
      }
    }
    return best
  })
  const doorEstimate = (sim: SimState): number => {
    const p = sim.player
    let closed = -1
    let closedX = Number.POSITIVE_INFINITY
    for (let i = 0; i < sim.switches.doors.length; i++) {
      const d = sim.switches.doors[i]
      if (d.open || d.x + d.w <= p.x || d.x > goal.x) continue
      if (d.x < closedX) {
        closedX = d.x
        closed = i
      }
    }
    const sw = closed >= 0 ? doorSwitches[closed] ?? null : null
    if (sw === null) return (Math.abs(goal.x - p.x) + Math.abs(goal.y - p.y)) / SPRINT_MAX
    // Distance to the goal PLUS distance to the switch: a flat stretch between the switch and the
    // goal (the niche to place an Echo, the plate, the door) ties, so the search spreads over it
    // instead of flooding one end; left of the switch it guides to the switch; with the door open
    // (an Echo or a slime on the plate) the penalty is gone and it guides straight to the goal.
    const px = p.x + PLAYER_W / 2
    return (Math.abs(goal.x - p.x) + Math.abs(sw - px) + Math.abs(goal.y - p.y)) / SPRINT_MAX
  }
  const estimate = (sim: SimState): number =>
    ordering === 'door'
      ? doorEstimate(sim)
      : (Math.abs(goal.x - sim.player.x) + Math.abs(goal.y - sim.player.y)) / SPRINT_MAX
  const priorityOf = (sim: SimState, frames: number): number =>
    ordering === 'breadth' ? frames + estimate(sim) * 1e-3 : estimate(sim) + frames * 1e-6

  interface Node {
    readonly state: SimState
    readonly parent: number
    readonly inputs: readonly SimInput[]
    readonly frames: number
    readonly priority: number
  }

  const nodes: Node[] = [{ state: root, parent: -1, inputs: [], frames: 0, priority: priorityOf(root, 0) }]
  const visited = new Set<string>([footholdKey(root)])
  const heap = new Heap()
  heap.push(0, nodes[0].priority)
  let expanded = 0
  let capped = false

  const reconstruct = (index: number): SimInput[] => {
    const chain: SimInput[][] = []
    let cursor = index
    while (cursor >= 0) {
      chain.push([...nodes[cursor].inputs])
      cursor = nodes[cursor].parent
    }
    return chain.reverse().flat()
  }

  while (heap.size > 0) {
    const index = heap.pop()
    const node = nodes[index]
    expanded += 1
    if (node.frames >= maxFrames) continue
    for (const transition of transitionsFrom(node.state, echoAllowed, target, warp)) {
      const frames = node.frames + transition.inputs.length
      if (frames > maxFrames) continue
      if (reachedTarget(transition.state, target)) {
        return { inputs: [...reconstruct(index), ...transition.inputs], visited: visited.size, expanded, capped: false }
      }
      const key = footholdKey(transition.state)
      if (visited.has(key)) continue
      visited.add(key)
      if (visited.size >= maxStates) {
        capped = true
        return { inputs: null, visited: visited.size, expanded, capped }
      }
      nodes.push({
        state: transition.state,
        parent: index,
        inputs: transition.inputs,
        frames,
        priority: priorityOf(transition.state, frames),
      })
      heap.push(nodes.length - 1, nodes[nodes.length - 1].priority)
    }
  }
  return { inputs: null, visited: visited.size, expanded, capped }
}

/** Try each ordering in turn; the first completion wins. */
function findPath(
  root: SimState,
  target: ReachTarget,
  echoAllowed: boolean,
  maxStates: number,
  maxFrames: number,
  attemptCap: number,
  warp: boolean,
): PathSearch {
  const cap = Math.min(maxStates, attemptCap)
  let visited = 0
  let expanded = 0
  // A warp level tries the door-aware ordering between the two: the goal-distance dive and the
  // frame-order search each find routes the other misses, and the door beat is a third shape. A
  // short first round of each finds the easy route of any shape in a few thousand footholds; the
  // second round gives each more. The whole budget is `cap` (at most WARP_ATTEMPT_CAP) across every
  // ordering, so a level none of them can find stays bounded as before.
  const attempts: readonly { readonly ordering: Ordering; readonly slice: number }[] = warp
    ? [
        { ordering: 'depth', slice: 3_000 },
        { ordering: 'door', slice: 3_000 },
        { ordering: 'breadth', slice: 3_000 },
        { ordering: 'depth', slice: 36_000 },
        { ordering: 'door', slice: 12_000 },
        { ordering: 'breadth', slice: 7_000 },
      ]
    : [
        { ordering: 'depth', slice: cap },
        { ordering: 'breadth', slice: cap },
      ]
  let remaining = cap
  for (const { ordering, slice } of attempts) {
    if (remaining <= 0) break
    const attempt = findPathOrdered(root, target, echoAllowed, Math.min(slice, remaining), maxFrames, ordering, warp)
    visited = Math.max(visited, attempt.visited)
    expanded += attempt.expanded
    remaining -= attempt.visited
    if (attempt.inputs !== null) return { inputs: attempt.inputs, visited, expanded, capped: false }
  }
  return { inputs: null, visited, expanded, capped: true }
}

// ---------------------------------------------------------------------------------------------
// Engine 2 — the exact search (produces `unreachable`)
// ---------------------------------------------------------------------------------------------

interface ExactSearch {
  readonly found: boolean
  readonly capped: boolean
  readonly cap: ReachCap | null
  readonly visited: number
  readonly expanded: number
  /** The completion's inputs, reconstructed from the search tree — null when nothing was found. */
  readonly inputs: readonly SimInput[] | null
}

/**
 * Walk the search tree back from `index` to the root, collecting the input that produced each node.
 * Every edge is one real `stepSim` call, so the result is the completion itself — replayable from a
 * fresh sim, which is what makes a `reachable` verdict a proof rather than a claim.
 */
function pathTo(nodes: readonly { readonly parent: number; readonly input: SimInput | null }[], index: number): SimInput[] {
  const inputs: SimInput[] = []
  for (let at = index; at >= 0; at = nodes[at].parent) {
    const input = nodes[at].input
    if (input !== null) inputs.push(input)
  }
  return inputs.reverse()
}

/**
 * The exact per-frame search. Best-first on the remaining horizontal distance, deduplicated on the
 * exact state key. It returns `found` only if it reached the target, and `capped` if a cap stopped it
 * before the space was exhausted.
 */
function exhaust(
  root: SimState,
  target: ReachTarget,
  echoAllowed: boolean,
  maxStates: number,
  maxFrames: number,
  keyOf: (sim: SimState, heldF: number) => string,
  warp: boolean,
): ExactSearch {
  const targetX = target.kind === 'goal' ? root.goal.x : target.x
  const priorityOf = (sim: SimState): number => Math.abs(targetX - sim.player.x)

  interface Node {
    sim: SimState | null
    readonly frames: number
    /** Index of the node this one was stepped from; -1 for the root. */
    readonly parent: number
    /** The input that produced this node; null for the root. */
    readonly input: SimInput | null
    /** Consecutive frames the Echo key was down before this state (0 when the key is up). */
    readonly held: number
  }

  const nodes: Node[] = [{ sim: root, frames: 0, parent: -1, input: null, held: 0 }]
  const visited = new Set<string>([keyOf(root, 0)])
  const heap = new Heap()
  heap.push(0, priorityOf(root))
  let expanded = 0
  let capped = false
  let cap: ReachCap | null = null

  /** Step one action and queue the child unless its exact key was seen. */
  const visit = (sim: SimState, index: number, frames: number, input: SimInput, held: number): void => {
    const child = cloneSim(sim)
    stepSim(child, input)
    if (child.deaths > sim.deaths) return
    const key = keyOf(child, held)
    if (visited.has(key)) return
    visited.add(key)
    nodes.push({ sim: child, frames: frames + 1, parent: index, input, held })
    heap.push(nodes.length - 1, priorityOf(child))
  }

  while (heap.size > 0) {
    const index = heap.pop()
    const node = nodes[index]
    const sim = node.sim
    if (sim === null) continue
    node.sim = null
    expanded += 1
    if (reachedTarget(sim, target)) {
      return {
        found: true,
        capped: false,
        cap: null,
        visited: visited.size,
        expanded,
        inputs: pathTo(nodes, index),
      }
    }
    // The step cap prunes this branch; it never makes the run inconclusive (see ReachCap).
    if (node.frames >= maxFrames) continue
    if (visited.size >= maxStates) {
      capped = true
      cap = 'states'
      break
    }

    if (!warp) {
      // The key never moves on a level without the warp: the exact inputs it always generated.
      for (const input of legalInputs(sim, echoAllowed)) {
        visit(sim, index, node.frames, input, 0)
      }
      continue
    }

    if (!echoAllowed) {
      // A no-Echo search forbids the key entirely: `echoHeldF` stays 0 on every frame.
      for (const input of legalInputs(sim, false)) {
        visit(sim, index, node.frames, { ...input, echoHeldF: 0 }, 0)
      }
      continue
    }

    // On a warp level the Echo key has two real states: up (which releases the warp latch) and down.
    // A key that goes down from up is a press (`echoPressed` on the same frame, `echoHeldF: 1`) and a
    // key that stays down counts up to the warp threshold — exactly what the game sends. A key-down
    // is only offered when a warp could follow: an Echo is alive to warp to, or this frame places one
    // (a refused press with nothing alive is a no-op the sim cannot tell from key-up, and offering it
    // would only multiply the search by the hold counter).
    const echoPossible =
      sim.field.airCharges > 0 && canPlaceEcho(sim.field, playerBox(sim), sim.map, sim.rules.oneEcho === true)
    const holdMatters = sim.field.echoes.length > 0 || (node.held === 0 && echoPossible)
    const keyStates: readonly boolean[] = holdMatters ? [false, true] : [false]
    for (const dir of DIRECTIONS) {
      for (const jump of [false, true]) {
        for (const jumpPressed of [false, true]) {
          for (const sprint of [false, true]) {
            for (const down of keyStates) {
              const held = down ? Math.min(node.held + 1, WARP_HOLD_F) : 0
              const input: SimInput = {
                left: dir < 0,
                right: dir > 0,
                jump,
                jumpPressed,
                sprint,
                echoPressed: down && node.held === 0,
                echoHeldF: held,
              }
              visit(sim, index, node.frames, input, held)
            }
          }
        }
      }
    }
  }
  return { found: false, capped, cap, visited: visited.size, expanded, inputs: null }
}

// ---------------------------------------------------------------------------------------------
// The public entry point
// ---------------------------------------------------------------------------------------------

/**
 * Search the level for a completion.
 *
 * `reachable` comes from either engine, and both replay their completion through `stepSim` before the
 * verdict is returned — the foothold finder directly, the exact search by recording the path it walked.
 * `unreachable` comes from the exact search, and only when the space was exhausted within the caps.
 * Everything else is `inconclusive`, naming the cap.
 */
export function solve(options: ReachOptions): ReachResult {
  const startedAt = Date.now()
  const rows = options.strip ? stripEnemiesAndItems(options.rows) : options.rows
  const map = parseLevel(rows)
  const maxStates = options.caps?.maxStates ?? DEFAULT_MAX_STATES
  const maxFrames = options.caps?.maxFrames ?? defaultMaxFrames(map)

  const probe = createSim(map, undefined, options.rules)
  // The level's own warp rule decides whether the solver may hold the Echo key. Off for every level
  // that does not declare it, so those searches run the exact code and keys they always ran.
  const warp = options.rules.warp === true
  // A level with props or cargo needs the finder's larger budget; a static one keeps the budget its
  // current completions are pinned to. See `PROP_ATTEMPT_CAP`.
  const attemptCap =
    probe.props.props.length + probe.cargo.cargo.length > 0 ? PROP_ATTEMPT_CAP : warp ? WARP_ATTEMPT_CAP : ATTEMPT_CAP

  // Engine 1: find a completion, optionally leg by leg through declared waypoints.
  let root = probe
  const collected: SimInput[] = []
  let viaFailed = false
  for (const waypoint of options.via ?? []) {
    const leg = findPath(root, waypoint, options.echo, maxStates, maxFrames, attemptCap, warp)
    if (leg.inputs === null) {
      viaFailed = true
      break
    }
    collected.push(...leg.inputs)
    root = stepAll(root, leg.inputs)
  }
  const path = viaFailed
    ? { inputs: null, visited: 0, expanded: 0, capped: false }
    : findPath(root, options.target, options.echo, maxStates, maxFrames, attemptCap, warp)
  const inputs = path.inputs === null ? null : [...collected, ...path.inputs]
  if (inputs !== null) {
    const check = replay(map, inputs, options.target, options.rules)
    if (!check.won) {
      throw new Error(
        `reachability: the finder produced a completion the replay does not reproduce (${inputs.length} frames); ` +
          'the foothold search and the simulation disagree',
      )
    }
    return {
      verdict: 'reachable',
      frames: check.frames,
      inputs,
      cap: null,
      reason: null,
      stats: { expanded: path.expanded, visited: path.visited, ms: Date.now() - startedAt, engine: 'footholds' },
    }
  }

  // Engine 2: the exact search, which is the only one allowed to say "none exists".
  const keyOf = (sim: SimState, heldF: number): string => stateKey(sim, options.frameBlind !== true, heldF)
  const exact = exhaust(probe, options.target, options.echo, maxStates, maxFrames, keyOf, warp)
  if (exact.found && exact.inputs !== null) {
    // The exact search can find what the foothold finder missed. It records its own path, so the
    // verdict carries a completion the replay can reproduce — `reachable` is a proof from either engine.
    const check = replay(map, exact.inputs, options.target, options.rules)
    if (!check.won) {
      throw new Error(
        `reachability: the exact search produced a completion the replay does not reproduce (${exact.inputs.length} frames); ` +
          'the search and the simulation disagree',
      )
    }
    return {
      verdict: 'reachable',
      frames: check.frames,
      inputs: exact.inputs,
      cap: null,
      reason: null,
      stats: { expanded: exact.expanded, visited: exact.visited, ms: Date.now() - startedAt, engine: 'exact' },
    }
  }
  if (exact.found) {
    // Unreachable in practice: a found search always has a path back to its root. Kept as a loud
    // failure rather than a silent `reachable` with no evidence.
    throw new Error('reachability: the exact search reported a completion but recorded no path')
  }
  if (exact.capped) {
    // A no-Echo question has a geometric answer even when the search space is far past any cap: the
    // target is either behind an Echo door, or above a climb the engine cannot make without one.
    if (!options.echo) {
      const proof = proveDoorSealed(map, options.target, options.rules) ?? proveClimbSealed(map, options.target)
      if (proof !== null) {
        return {
          verdict: 'unreachable',
          frames: null,
          inputs: null,
          cap: null,
          reason: proof.reason,
          stats: { expanded: exact.expanded, visited: exact.visited, ms: Date.now() - startedAt, engine: 'proof' },
        }
      }
    }
    return {
      verdict: 'inconclusive',
      frames: null,
      inputs: null,
      cap: exact.cap,
      reason:
        `hit the ${exact.cap} cap (${maxStates}); ` +
        'the space was not exhausted, so no verdict is claimed',
      stats: { expanded: exact.expanded, visited: exact.visited, ms: Date.now() - startedAt, engine: 'exact' },
    }
  }
  return {
    verdict: 'unreachable',
    frames: null,
    inputs: null,
    cap: null,
    reason: `no completion within ${maxFrames} frames; the space was exhausted`,
    stats: { expanded: exact.expanded, visited: exact.visited, ms: Date.now() - startedAt, engine: 'exact' },
  }
}

/** Advance a copy of `start` through `inputs`, returning the state it reaches. */
function stepAll(start: SimState, inputs: readonly SimInput[]): SimState {
  const sim = cloneSim(start)
  for (const input of inputs) stepSim(sim, input)
  return sim
}

/** The Echo's full life, re-exported so a caller can compute a timing margin without importing echo.ts. */
export const ECHO_LIFETIME_F = ECHO_LIFE_F
