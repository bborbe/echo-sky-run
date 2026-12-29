/**
 * Which sounds one fixed step of the game raises, read off the simulation before and after the step.
 * DOM-free and deterministic: tests drive it through `stepSim` exactly as the browser shell does.
 *
 * The step path is under a zero-allocation budget, so the watcher keeps scalars between `before` and
 * `after` and writes into one reused event list.
 */
import { CRATE_CRAB_WINDUP_F, glowBatCrashed, HOOK_GULL_DIVE_F } from '../game/enemies.ts'
import { COIN_FLIES_F } from '../game/glow-well.ts'
import { PISTON_CYCLE_F, PISTON_HALF_F, PISTON_WARN_F, pistonCycleT } from '../game/props.ts'
import { pendulumTurning } from '../game/pendulum.ts'
import type { BossStatus, SimInput, SimState } from '../game/sim.ts'
import { gateCued, switchNudged, switchPressed, type Door } from '../game/switches.ts'
import type { Echo } from '../echo/echo.ts'
import type { OxView } from '../boss/ox.ts'
import type { ClockmakerDraw } from '../boss/clockmaker-joined.ts'
import { SWITCH_TIMED_DOOR_OPEN_F, type TimedDoor } from '../game/timed-door.ts'
import { MOVING_WALL_PERIOD_F } from '../game/walls.ts'
import type { ArtKit, CathedralArt, GuardedWay, TempestKit } from '../levels/art-kit.ts'
import { BATS_WARN_F, pastDoor, shutterFollow, wallOver, wallPassed, windowFreeF } from '../levels/cathedral-cues.ts'
import { wayHolder } from '../levels/guarded-way.ts'
import { PLAYER_W, TILE } from '../physics/constants.ts'
import { oxDeathSounds, oxSounds } from './ox-sounds.ts'
import { World4Sounds } from './world4-sounds.ts'
import type { SoundEvent } from './recipes.ts'

/** Falling faster than this when Pip lands is a landing worth hearing; a step down is not. */
export const LAND_MIN_VY = 1.5

/**
 * How far a piston's cue carries, in px. The engine has no panning, so distance is a gate rather than
 * a mix: a rod more than a screen away is silent, and a row in step collapses to one voice because the
 * engine cuts a retriggered recipe instead of stacking it.
 */
export const PISTON_EARSHOT_PX = 240

/** What of a room is heard only because its kit asks for it: its doors' clocks, slabs, a bat's crash, slimes, weight gates, World 4's machines and storm. */
export interface RoomSounds {
  readonly clockDoors?: boolean
  readonly slabWalls?: boolean
  readonly batCrash?: boolean
  readonly liveSlimes?: boolean
  readonly weightGates?: boolean
  readonly cathedral?: CathedralArt
  /** The Tempest Works: its machines (saw, belt, fan, updraft, Spark-Eel) and 4-4's storm. */
  readonly tempest?: TempestKit
  /** The Thirteenth Hour's room sounds: the blade's warning and the clock's strike at the goal. */
  readonly sawWarn?: boolean
  readonly goalStrike?: boolean
}
const NO_ROOM_SOUNDS: RoomSounds = {}

/** The sounds a level's kit asks for. */
export function roomSoundsOf(kit: ArtKit | undefined): RoomSounds {
  if (kit?.name === 'prism-hollow') return kit
  if (kit?.name === 'tempest-works') return { tempest: kit }
  if (kit?.name === 'thirteenth-hour' && kit.sounds !== undefined) {
    return { sawWarn: kit.sounds.sawWarn === true, goalStrike: kit.sounds.goalStrike === true }
  }
  return NO_ROOM_SOUNDS
}

/** Frames left on a door's clock at which it ticks, and at which its last half second strikes. */
export const CLOCK_TICKS: readonly number[] = [150, 120, 90, 60, 45]
export const CLOCK_LAST: readonly number[] = [30, 20, 10]

/**
 * A scratch box for the switch read, so the fixed step stays allocation-free. Every caller consumes it
 * immediately, before the next write.
 */
const SWITCH_BOX = { x: 0, y: 0, w: PLAYER_W, h: 0 }

/** How near Pip must be to a switch to hear it bumped, in px. */
const BUMP_HEARD_PX = 200

/** True while a folded Royal Beetle bumps a switch near Pip without pressing it. */
function switchBumped(sim: SimState): boolean {
  if (sim.rules.echoRooms === undefined) return false
  for (let i = 0; i < sim.switches.switches.length; i++) {
    const sw = sim.switches.switches[i]
    if (Math.abs(sw.x - sim.player.x) < BUMP_HEARD_PX && switchNudged(sw, sim.enemies.enemies)) return true
  }
  return false
}

/** How many Echo switches are pressed right now — by Pip, a live Echo, or a Mirror-Slime sitting on one (resting or announcing). */
function pressedSwitches(sim: SimState): number {
  SWITCH_BOX.x = sim.player.x
  SWITCH_BOX.y = sim.player.y
  SWITCH_BOX.h = sim.player.h
  let pressed = 0
  for (let i = 0; i < sim.switches.switches.length; i++) {
    if (switchPressed(sim.switches.switches[i], SWITCH_BOX, sim.field.echoes, sim.enemies.enemies)) pressed += 1
  }
  return pressed
}

/** How many Mirror-Slimes are in this part of their loop. */
function slimesIn(sim: SimState, part: 'leap' | 'squashed'): number {
  let n = 0
  for (let i = 0; i < sim.enemies.enemies.length; i++) if (sim.enemies.enemies[i].kind === 'mirror-slime' && sim.enemies.enemies[i].slimeState === part) n += 1
  return n
}

/** How many doors are open right now. */
function openDoors(sim: SimState): number {
  let open = 0
  for (let i = 0; i < sim.switches.doors.length; i++) if (sim.switches.doors[i].open) open += 1
  return open
}

/** How many glow wells with a Relic Coin have lost it. */
function takenCoins(sim: SimState): number {
  let taken = 0
  for (let i = 0; i < sim.wells.length; i++) if (!sim.wells[i].seed && sim.wells[i].coin.collected) taken += 1
  return taken
}

/** The sound a stage of FISTS begins with. */
const FISTS_STAGE_SOUND: Readonly<Record<string, SoundEvent | undefined>> = {
  'clap-after': 'fists-clap',
  pull: 'fists-stuck',
  loose: 'fists-loose',
  lying: 'fists-trip',
  crash: 'fists-wall',
}

/** How many glow seeds have been taken. */
function takenSeeds(sim: SimState): number {
  let taken = 0
  for (let i = 0; i < sim.wells.length; i++) if (sim.wells[i].seed && sim.wells[i].coin.collected) taken += 1
  return taken
}

/** How many seed gates have opened: the seed has flown into its lock and the crystal starts to slide. */
function openSeedGates(sim: SimState): number {
  let open = 0
  for (let i = 0; i < sim.wells.length; i++) {
    const well = sim.wells[i]
    if (well.seed && well.coin.collected && well.sinceF >= COIN_FLIES_F) open += 1
  }
  return open
}

/** The ghost a moving wall stands over right now. */
function echoUnderWall(sim: SimState): Echo | null {
  for (let i = 0; i < sim.walls.length; i++) for (let k = 0; k < sim.field.echoes.length; k++) if (wallOver(sim.walls[i], sim.field.echoes[k])) return sim.field.echoes[k]
  return null
}

/**
 * The Clockmaker's room 4 sounds: a higher tick on beats 1 to 3 (cycle 0, 60, 120), the deep boom of
 * each blow (42, 102, 162) and the wind heard alone when the calm begins (180). The clock standing at
 * 240 while the ghost holds the lever raises nothing.
 */
function clockmakerSounds(was: ClockmakerDraw | null, now: ClockmakerDraw | null, out: SoundEvent[]): void {
  if (now === null || now.room !== 4 || now.preview || now.roomWon) return
  const prev = was !== null && was.room === 4 && !was.preview && !was.roomWon ? was.cycleF : -1
  const c = now.cycleF
  if (c === prev) return
  if (c === 0 || c === 60 || c === 120) out.push('clockmaker-tick')
  else if (c === 42 || c === 102 || c === 162) out.push('clockmaker-blow')
  else if (c === 180) out.push('clockmaker-wind')
}

export class SoundWatcher {
  /** The events of the last step, in a fixed order. Reused: valid until the next `after`. */
  readonly events: SoundEvent[] = []
  /** World 4's machines and 4-4's storm: the edge of each clock, kept across steps. */
  private readonly world4 = new World4Sounds()

  /** A new run: the World 4 machine and storm edges start over (the shell calls it from its reset). */
  reset(): void {
    this.world4.reset()
    this.clockmaker = null
  }

  /** The level's guarded way, or undefined where it has none. The shell sets it with each new run. */
  way: GuardedWay | undefined = undefined

  /** What this room's kit wants heard. The shell sets it with each new run. */
  room: RoomSounds = NO_ROOM_SOUNDS

  private frames = 0
  private jumpFires = false
  private wasClimbing = false
  private wasGrounded = false
  private prevVy = 0
  private deaths = 0
  private power: SimState['power'] = 'small'
  private blocks = 0
  private mushrooms = 0
  private expiring = 0
  private sliding = 0
  private respawnX = 0
  private respawnY = 0
  private goal = false
  /** Echoes alive before the step — the placement cue reads the delta, not a life value. */
  private echoes = 0
  /** Echo switches pressed before the step. */
  private pressed = 0
  /** Doors open before the step. */
  private open = 0
  /** Cued gates (a wide plate's or a declared pair's) open before the step, by identity. */
  private readonly cuedOpen = new Set<Door>()
  /** Mirror-Slimes in the air and lying flat before the step. */
  private flying = 0
  private flat = 0
  /** One hold has already warped, and what the wells had taken. */
  private warpFired = false
  /** Last frame's slime-only plate refusal: the refusal sound speaks on the edge only. */
  private plateRefused = false
  /** Last frame's spent-supply refusal in a limited room: the refusal sound speaks on the edge only. */
  private echoLimitRefused = false
  private taken = 0
  private relics = 0
  /** The secret switch before the step: its first touch speaks the golden chime, once per run. */
  private secretSwitch = false
  private seeds = 0
  private seedGates = 0
  /** The cathedral before the step: how long its bats are still away, how far Pip is past the door, and the ghost under the wall. */
  private batsFree = 0
  private past = 0
  private walled: Echo | null = null
  /** The doors that have had their sunrise, and those that have come together behind him. */
  private readonly risen = new WeakSet<TimedDoor>()
  private readonly met = new WeakSet<TimedDoor>()
  /** The Echo that held the guarded way clear before the step, and the Echoes that have had their chime. */
  private holder: Echo | null = null
  private readonly rung = new WeakSet<Echo>()
  /** The FISTS fight before the step: its counters, phase and lamp, to hear what the step changed. */
  private fistsHits = 0
  private fistsClangs = 0
  private fistsClonks = 0
  private fistsPhase: string | null = null
  private fistsLampLit = false
  private fistsHp = 0
  private fistsRound = 0
  private fistsSteps = 0
  private fistsClaps = 0
  /** The Stormwright's view before the step, null in every other room. */
  private ox: OxView | null = null
  /** The Clockmaker's fight before the step, null in every other room. */
  private clockmaker: ClockmakerDraw | null = null
  /** The Prism Keeper's knocks on his wall before the step, and round 2's events counted once each. */
  private keeperKnocks = 0
  private keeperRings = 0
  private keeperCages = 0
  private keeperHammers = 0
  private keeperStucks = 0
  private keeperBursts = 0
  private keeperScratches = 0
  private keeperRounds = 0
  private keeperDialRings = 0
  private keeperClockAnnounces = 0
  private keeperWallStops = 0
  private keeperShutterCloses = 0
  /** Round 3's open shutter: frames it stays open before the step. */
  private keeperShutterLeft = 0
  private spikedBeetles = 0
  private bumped = false

  /** Capture what the step is about to change. Call it right before `stepSim`. */
  before(sim: SimState, input: SimInput): void {
    const p = sim.player
    this.frames = sim.frames
    // The jump rule of `stepPlayer`: a press (new or buffered) fires on the ground or in coyote time.
    // Grounded and coyote are read before the step, exactly where the physics reads them.
    this.jumpFires = (input.jumpPressed || p.jumpBuffer > 0) && (p.grounded || p.coyote > 0)
    this.wasClimbing = p.climb
    this.wasGrounded = p.grounded
    this.prevVy = p.vy
    this.deaths = sim.deaths
    this.power = sim.power
    this.blocks = sim.usedBlocks.size
    this.mushrooms = sim.powers.mushrooms.length
    this.respawnX = sim.respawn.x
    this.respawnY = sim.respawn.y
    this.goal = sim.goalReached

    let expiring = 0
    for (const e of sim.field.echoes) if (e.life === 1) expiring += 1
    this.expiring = expiring

    let sliding = 0
    for (const e of sim.enemies.enemies) if (e.mode === 'sliding' && !e.dead) sliding += 1
    this.sliding = sliding

    let spiked = 0
    for (const e of sim.enemies.enemies) if (e.kind === 'royal-beetle' && !e.dead && e.royalState === 'spiked') spiked += 1
    this.spikedBeetles = spiked
    this.bumped = switchBumped(sim)

    this.echoes = sim.field.echoes.length
    this.pressed = pressedSwitches(sim)
    this.open = openDoors(sim)
    this.cuedOpen.clear()
    for (const door of sim.switches.doors) if (door.open && gateCued(sim.switches, door, sim.rules)) this.cuedOpen.add(door)
    this.flying = slimesIn(sim, 'leap')
    this.flat = slimesIn(sim, 'squashed')
    this.warpFired = sim.warpFired
    this.plateRefused = sim.plateRefused
    this.echoLimitRefused = sim.echoLimitRefused
    this.taken = takenCoins(sim)
    this.relics = sim.relicCoins.collected
    this.secretSwitch = sim.secretSwitchTouched
    this.seeds = takenSeeds(sim)
    this.seedGates = openSeedGates(sim)
    this.holder = this.wayHeld(sim)
    if (this.room.cathedral !== undefined) {
      this.batsFree = windowFreeF(this.room.cathedral.batWindow, sim.enemies.enemies)
      this.past = pastDoor(this.room.cathedral.sunDoor, p.x)
      this.walled = echoUnderWall(sim)
    }
    this.ox = null
    if (sim.boss !== null) {
      const boss = sim.boss.status()
      this.ox = boss.ox ?? null
      this.clockmaker = boss.clockmaker ?? null
      this.fistsHits = boss.hitsLanded
      this.fistsClangs = boss.clangs ?? 0
      this.fistsClonks = boss.clonks ?? 0
      this.fistsPhase = boss.telegraph
      this.fistsLampLit = boss.lampLit === true
      this.fistsHp = boss.hp
      this.fistsRound = boss.phase
      this.fistsSteps = boss.steps ?? 0
      this.fistsClaps = boss.claps ?? 0
      this.keeperKnocks = boss.knocks ?? 0
      this.keeperRings = boss.rings ?? 0
      this.keeperCages = boss.cages ?? 0
      this.keeperHammers = boss.hammers ?? 0
      this.keeperStucks = boss.stucks ?? 0
      this.keeperBursts = boss.bursts ?? 0
      this.keeperScratches = boss.scratches ?? 0
      this.keeperRounds = boss.rounds ?? 0
      this.keeperDialRings = boss.dialRings ?? 0
      this.keeperClockAnnounces = boss.clockAnnounces ?? 0
      this.keeperWallStops = boss.wallStops ?? 0
      this.keeperShutterCloses = boss.shutterCloses ?? 0
      this.keeperShutterLeft = boss.keeperClock?.left ?? 0
    }
  }

  /** The clocks, the slab and the crash of a room whose kit asks for them. One voice each a step. */
  private roomSounds(sim: SimState, died: boolean, out: SoundEvent[]): void {
    const { room } = this
    if (room.clockDoors === true && !died) {
      // Each door by its own clock. The step that touches a switch leaves that clock at its full time.
      for (let i = 0; i < sim.timedDoors.length; i++) {
        const door = sim.timedDoors[i]
        if (door.switched !== true) continue
        const left = door.openUntil - sim.frames
        // Opened again: its shutters can meet behind him once more.
        if (left === SWITCH_TIMED_DOOR_OPEN_F) this.met.delete(door)
        const sound = left === SWITCH_TIMED_DOOR_OPEN_F ? (room.cathedral === undefined ? 'echo-door' : 'sun-door')
          : CLOCK_TICKS.includes(left) ? 'clock-tick' : CLOCK_LAST.includes(left) ? 'clock-last' : left === 0 && !this.met.has(door) ? 'door-shut' : null
        if (sound !== null && !out.includes(sound)) out.push(sound)
      }
    }
    if (room.cathedral !== undefined) this.cathedralSounds(sim, room.cathedral, died, out)
    if (room.liveSlimes === true) {
      let warns = false
      let leaps = false
      const flying = slimesIn(sim, 'leap')
      for (let i = 0; i < sim.enemies.enemies.length; i++) {
        const e = sim.enemies.enemies[i]
        // The first frame of its warning and of its leap; several at once are one voice.
        if (e.kind !== 'mirror-slime' || e.slimeTimer !== 0) continue
        if (e.slimeState === 'announce') warns = true
        else if (e.slimeState === 'leap') leaps = true
      }
      if (warns) out.push('slime-warn')
      if (leaps) out.push('slime-leap')
      // One that is out of the air and not flat has landed; a death only sends it home.
      else if (!died && flying < this.flying && slimesIn(sim, 'squashed') <= this.flat) out.push('slime-land')
    }
    const px = sim.player.x + PLAYER_W / 2
    if (room.batCrash === true) {
      for (let i = 0; i < sim.enemies.enemies.length; i++) {
        const e = sim.enemies.enemies[i]
        // The first frame of its pause.
        if (!glowBatCrashed(e) || e.batTimer !== 0 || Math.abs(e.x + e.w / 2 - px) > PISTON_EARSHOT_PX) continue
        out.push('bat-crash')
        break
      }
    }
    if (room.slabWalls === true) {
      for (let i = 0; i < sim.walls.length; i++) {
        const wall = sim.walls[i]
        const t = (sim.frames + wall.phase) % MOVING_WALL_PERIOD_F
        if (t !== 0 && t !== MOVING_WALL_PERIOD_F / 2) continue
        if (Math.abs((t === 0 ? wall.maxX : wall.minX) + wall.w / 2 - px) > PISTON_EARSHOT_PX) continue
        // In the cathedral it is heard by whoever has to get past it, and not on and on by whoever is past it already.
        if (room.cathedral !== undefined && (px < wall.minX - 5 * TILE || px > wall.maxX + 3 * TILE)) continue
        out.push('slab-turn')
        break
      }
    }
  }

  /** The bats as one voice, the wall that lets go of the ghost, and the sun behind the door. */
  private cathedralSounds(sim: SimState, spec: CathedralArt, died: boolean, out: SoundEvent[]): void {
    if (died) return
    const px = sim.player.x + PLAYER_W / 2
    for (let i = 0; i < sim.enemies.enemies.length; i++) {
      const e = sim.enemies.enemies[i]
      if (e.kind !== 'glow-bat' || e.dead || e.batState !== 'dive' || e.batTimer !== 0 || Math.abs(e.x + e.w / 2 - px) > PISTON_EARSHOT_PX) continue
      out.push('bats-leave')
      break
    }
    const free = windowFreeF(spec.batWindow, sim.enemies.enemies)
    if (Math.abs(spec.batWindow.col * TILE - px) <= PISTON_EARSHOT_PX && this.batsFree > 0) {
      if (free <= BATS_WARN_F && this.batsFree > BATS_WARN_F) out.push('bats-wake')
      else if (free === 0) out.push('bats-home')
    }
    const echo = this.walled
    if (echo !== null && sim.field.echoes.includes(echo) && sim.walls.some((wall) => wallPassed(wall, echo)) && echoUnderWall(sim) !== echo) out.push('slab-pass')
    const past = pastDoor(spec.sunDoor, sim.player.x)
    if (past < 0) return
    for (let i = 0; i < sim.timedDoors.length; i++) {
      const door = sim.timedDoors[i]
      if (door.x !== spec.sunDoor.col * TILE) continue
      if (this.past < 0 && !this.risen.has(door)) {
        this.risen.add(door)
        out.push('sun-rise')
      }
      if (shutterFollow(past) === 1 && shutterFollow(this.past) < 1 && door.openUntil > sim.frames && !this.met.has(door)) {
        this.met.add(door)
        out.push('door-shut')
      }
    }
  }

  /** The very condition the red chevrons are lit by, but for a guard that is gone: nobody lured it. */
  private wayHeld(sim: SimState): Echo | null {
    return this.way === undefined ? null : wayHolder(this.way, sim.enemies.enemies, sim.field.echoes, sim.player)
  }

  /** The fist going up, the slam, the lamp coming back on, and the stages of rounds 2 and 3. */
  private fistsStages(sim: SimState, boss: BossStatus, out: SoundEvent[]): void {
    if (boss.telegraph === 'announce' && this.fistsPhase !== 'announce') out.push('fists-fist-up')
    if (boss.telegraph === 'slam' && this.fistsPhase !== 'slam') out.push('fists-slam')
    if (!this.fistsLampLit && boss.lampLit === true && this.fistsHp > 0) out.push('fists-lamp-on')
    // Rounds 2 and 3: each stage speaks as it begins, and he is heard running up before he runs.
    if (boss.telegraph !== this.fistsPhase) {
      const cue = FISTS_STAGE_SOUND[boss.telegraph ?? '']
      if (cue !== undefined) out.push(cue)
    }
    // Both fists going up for the clap sound as one does in round 1, again when a new Echo starts it over.
    if ((boss.claps ?? 0) > this.fistsClaps) out.push('fists-fist-up')
    if ((boss.steps ?? 0) > this.fistsSteps) out.push('fists-step')
    // The hit that ends a round winds him up for the next one; the last one is the fall's.
    if (boss.phase > this.fistsRound && sim.boss?.defeated() !== true) out.push('fists-change')
  }

  /** The sounds the step raised. Call it right after `stepSim`, with the same input. */
  after(sim: SimState, input: SimInput): readonly SoundEvent[] {
    const out = this.events
    out.length = 0
    // A finished run does not step, and a frozen step raises nothing.
    if (sim.frames === this.frames) return out

    const p = sim.player
    const died = sim.deaths > this.deaths

    if (died) {
      out.push('death')
    } else {
      // A grab from the ground is not a jump (the shared ArrowUp press armed the ground rule), and a
      // real jump off the net has no ground under it — so the jump cue follows the actual launch:
      // a ground jump that did not end in a grab, or a jump off the rigging (never the down+jump drop).
      const grabbed = !this.wasClimbing && p.climb
      const jumpedOff = this.wasClimbing && !p.climb && input.jumpPressed && input.down !== true && p.vy < 0
      if ((this.jumpFires && !grabbed) || jumpedOff) out.push('jump')
      if (!this.wasGrounded && p.grounded && this.prevVy >= LAND_MIN_VY) out.push('land')

      // Placement is a count delta, never a life value. The old read (`life === ECHO_LIFE_F − 1`)
      // only ever matched a 240 f Echo, so with the 360 f assist an accepted placement played the
      // refusal cue. Counting before/after is right for every lifetime the game can place.
      // The refusal sound is the bubble's own moment, so it follows the simulation's refusal pulse:
      // a press says why at once, a press that may begin a warp hold says nothing until the release
      // (or the warp going away), and a warp that fires never refuses. A limited room's spent
      // supply speaks the same refusal on its own edge.
      // While the boss carries Pip (the ferry's steam flight) no key counts, so the Echo key neither
      // places nor refuses.
      const carried = sim.boss !== null && sim.boss.status().carrying === true
      if (!carried) {
        if (input.echoPressed && sim.field.echoes.length > this.echoes) out.push('echo-place')
        if (sim.echoRefusal !== null || (sim.echoLimitRefused && !this.echoLimitRefused)) out.push('echo-refuse')
      }
      if (sim.warpFired && !this.warpFired && !sim.warpRefused) out.push('warp')
      if (sim.plateRefused && !this.plateRefused) out.push('echo-refuse')
      // A Relic Coin taken plays the short pick-up chime, once for any number of coins in the step;
      // a coin in a glow well also wakes its well with the low rumble; a glow seed has its own
      // sprouting chime, and its gate speaks when it opens for the seed's picture.
      if (sim.relicCoins.collected > this.relics) out.push('coin')
      // The secret switch latches on its first touch of a run: the golden chime of its own plays on
      // that step, whether or not the save already knows the exit (the message is the shell's).
      if (!this.secretSwitch && sim.secretSwitchTouched) out.push('secret-found')
      if (takenCoins(sim) > this.taken) out.push('well-wake')
      if (takenSeeds(sim) > this.seeds) out.push('seed-taken')
      if (openSeedGates(sim) > this.seedGates) out.push('seed-gate')
      if (this.expiring > 0) out.push('echo-expire')
      if (this.power === 'super' && sim.power === 'small') out.push('power-down')
    }

    // A Relic Coin taken on the very step that kills him still chimes: the pickup runs before the
    // damage, so the coin is kept and its sound is not lost.
    if (died && sim.relicCoins.collected > this.relics) out.push('coin')

    if (sim.stomped.length > 0) out.push('stomp')

    const newBlocks = sim.usedBlocks.size - this.blocks
    if (newBlocks > 0) {
      out.push('block')
      out.push('mushroom-appear')
    }
    // A death clears the field, so only a living step can have collected one.
    if (!died && this.mushrooms + newBlocks > sim.powers.mushrooms.length) out.push('mushroom-collect')

    let sliding = 0
    for (const e of sim.enemies.enemies) if (e.mode === 'sliding' && !e.dead) sliding += 1
    if (sliding > this.sliding) out.push('shell-kick')

    const cp = sim.checkpoint
    if (
      cp !== null &&
      sim.respawn.x === cp.x &&
      sim.respawn.y === cp.y &&
      (this.respawnX !== cp.x || this.respawnY !== cp.y)
    ) {
      out.push('checkpoint')
    }

    // A piston speaks on two exact frames of its own cycle: the hiss on the first frame of its warning
    // (the last 18 of the descent) and the clank on the frame the head reaches full reach — the strike,
    // not the rest, so a rod at the bottom of its stroke stays silent. Both read the prop's own phase,
    // so a staggered row stays distinguishable (D3).
    //
    // One voice per frame, not one per rod. The engine keys its sounding set by recipe and cuts a
    // retrigger, so a row of in-step rods used to arrive as a burst of cuts — measured on the gym: six
    // phase-0 rods fired six `piston` events on one frame, which the operator heard as a stutter. The
    // nearest rod in earshot speaks for the row; rods on their own phases still speak on their own
    // frames.
    const px = p.x + PLAYER_W / 2
    let warnDist = Infinity
    let clankDist = Infinity
    for (const prop of sim.props.props) {
      if (prop.kind !== 'piston') continue
      const distance = Math.abs(prop.x + prop.w / 2 - px)
      if (distance > PISTON_EARSHOT_PX) continue
      const t = pistonCycleT(prop, sim.frames)
      if (t === PISTON_CYCLE_F - PISTON_WARN_F) warnDist = Math.min(warnDist, distance)
      else if (t === PISTON_HALF_F) clankDist = Math.min(clankDist, distance)
    }
    if (warnDist !== Infinity) out.push('piston-warn')
    if (clankDist !== Infinity) out.push('piston')

    // The harbour enemies speak on the frame their attack starts: the Crate-Crab's snap (the first
    // live-claw frame, after the wind-up) and the Hook-Gull's dive (the frame it leaves its lock-on).
    // One voice per frame, like the pistons: a row of crabs snapping together still arrives once.
    let snapped = false
    let dived = false
    for (let i = 0; i < sim.enemies.enemies.length; i++) {
      const e = sim.enemies.enemies[i]
      if (!snapped && e.kind === 'crate-crab' && e.snap === CRATE_CRAB_WINDUP_F + 1) {
        snapped = true
        out.push('crate-crab-snap')
      } else if (!dived && e.kind === 'hook-gull' && e.dive === HOOK_GULL_DIVE_F) {
        dived = true
        out.push('hook-gull-dive')
      }
    }

    // The Royal Beetle's spikes push out with one click; one voice per frame, like the crabs.
    let spiked = 0
    for (let i = 0; i < sim.enemies.enemies.length; i++) {
      const e = sim.enemies.enemies[i]
      if (e.kind === 'royal-beetle' && !e.dead && e.royalState === 'spiked') spiked += 1
    }
    if (spiked > this.spikedBeetles) out.push('royal-beetle-spikes')
    if (!this.bumped && switchBumped(sim)) out.push('switch-bump')

    // The Echo switch and its door used to be silent: both recipes existed and nothing fired them.
    // A press speaks once, and a door speaks on either transition (open or close) — one voice per
    // frame, so two doors changing together still arrive as one cue.
    // A room with weight gates has its own word for each: a plate down or up, a gate open or shut.
    const pressed = pressedSwitches(sim)
    const open = openDoors(sim)
    if (this.room.weightGates === true) {
      if (pressed !== this.pressed) out.push(pressed > this.pressed ? 'plate-down' : 'plate-up')
      // A gate that a slime at home holds opens on the run's first frame, somewhere far off: that is no news.
      if (open !== this.open && sim.frames > 1) out.push(open > this.open ? 'gate-open' : 'gate-shut')
    } else {
      if (pressed > this.pressed) out.push('echo-switch')
      // A cued gate (B-1's wide plates and its declared gear 171 / gate 178 pair) speaks the heavier
      // gate-shut when it closes, in place of the plain click; every other door keeps echo-door as
      // master had it, on a death step too. A cued gate shut by a reset (a death, a respawn, a room
      // restart) is no gate shutting: the sim records no `shutF` for it (`resetStep`), and it stays
      // silent. Every other door's change still counts for the click, whatever closed it.
      let cuedAfter = 0
      let cuedOpened = false
      let cuedShut = false
      for (const door of sim.switches.doors) {
        if (!gateCued(sim.switches, door, sim.rules)) continue
        if (door.open) cuedAfter += 1
        const was = this.cuedOpen.has(door)
        if (!was && door.open) cuedOpened = true
        if (was && !door.open && door.shutF === sim.frames) cuedShut = true
      }
      // The click for every other door's change (by count, as master) and for a cued gate opening.
      if (open - cuedAfter !== this.open - this.cuedOpen.size || cuedOpened) out.push('echo-door')
      if (cuedShut) out.push('gate-shut')
    }

    this.roomSounds(sim, died, out)
    // World 4's machines speak in its own levels; the Stormwright's room keeps the ox's own sound design.
    if (this.room.tempest !== undefined && sim.boss === null) this.world4.step(sim, this.room.tempest, out)
    else if (this.room.sawWarn === true && sim.boss === null) this.world4.stepSaws(sim, out)

    // World 5's pendulum ticks at each turning point (5-3 § 5 rule 8), one voice per frame, heard when
    // a pendulum hangs within earshot of Pip. It borrows the door clock's tick, the level's own tick.
    if (!died && sim.pendulums.length > 0 && pendulumTurning(sim.frames)) {
      for (let i = 0; i < sim.pendulums.length; i++) {
        if (Math.abs(sim.pendulums[i].x - px) > PISTON_EARSHOT_PX) continue
        out.push('clock-tick')
        break
      }
    }

    // Once for each Echo: the bot may turn after Pip and come back to the same one.
    const holder = this.wayHeld(sim)
    if (this.holder === null && holder !== null && !this.rung.has(holder)) {
      this.rung.add(holder)
      out.push('way-clear')
    }

    // FISTS: the hit, the two wrong landings, the fist going up, the slam and the lamp coming back
    // on. Each reads its own counter or phase transition, so a hit never sounds like a clang.
    if (sim.boss !== null) {
      const boss = sim.boss.status()
      clockmakerSounds(this.clockmaker, boss.clockmaker ?? null, out)
      if (this.ox !== null && boss.ox !== undefined) {
        // On a death step only the killing blow is heard: the respawn keeps it one step in the view.
        if (!died) oxSounds(this.ox, boss.ox, out)
        else oxDeathSounds(this.ox, boss.ox, out)
      } else if (boss.clangs !== undefined) {
        if (boss.cue === undefined && boss.hitsLanded > this.fistsHits) out.push('fists-hit')
        if (boss.clangs > this.fistsClangs) out.push('fists-clang')
        if ((boss.clonks ?? 0) > this.fistsClonks) out.push('fists-clonk')
        // A boss that names its own sound has said it all; a landing in the wrong place sounds the same on every one.
        if (boss.cue !== undefined) {
          if (boss.cue !== null) out.push(boss.cue)
        } else this.fistsStages(sim, boss, out)
      }
      // The Prism Keeper's knock on his wall: the first push's free warning, in the Baron's own wall boom.
      if (boss.knocks !== undefined && boss.knocks > this.keeperKnocks) out.push('fists-wall')
      // Round 2's cage, in the sounds the game already has, each once per event it follows: the ring
      // appearing is the Baron's telegraph, the walls coming up a heavy step, the hammer raised the
      // wind-up creak, the hammer landing (stuck, or on Pip) the slam, his head scratch the squeak,
      // and the next round the round change.
      if (boss.rings !== undefined && boss.rings > this.keeperRings) out.push('baron-telegraph')
      if (boss.cages !== undefined && boss.cages > this.keeperCages) out.push('fists-step')
      if (boss.hammers !== undefined && boss.hammers > this.keeperHammers) out.push('fists-fist-up')
      // The hammer stuck in the empty cage is good for Pip: the dome lights up with the lamp's own fifth up.
      if (boss.stucks !== undefined && boss.stucks > this.keeperStucks) out.push('fists-lamp-on')
      // The hammer on Pip is the bad one: the heavy slam, and the blow's own hurt follows.
      if (boss.bursts !== undefined && boss.bursts > this.keeperBursts) out.push('fists-slam')
      if (boss.scratches !== undefined && boss.scratches > this.keeperScratches) out.push('fists-stuck')
      if (boss.rounds !== undefined && boss.rounds > this.keeperRounds) out.push('fists-change')
      // Round 3's clock, in the sounds the game already has: the pull of the wall the Baron's
      // telegraph, the wall stopping his wall boom, the dial ringing a door opening, the shutter
      // closing the timed door's own shut.
      if (boss.dialRings !== undefined && boss.dialRings > this.keeperDialRings) out.push('echo-door')
      if (boss.clockAnnounces !== undefined && boss.clockAnnounces > this.keeperClockAnnounces) out.push('baron-telegraph')
      if (boss.wallStops !== undefined && boss.wallStops > this.keeperWallStops) out.push('fists-wall')
      if (boss.shutterCloses !== undefined && boss.shutterCloses > this.keeperShutterCloses) out.push('door-shut')
      // The open shutter ticks once a second while it stays open: the game's own quiet clock tick, one for
      // each whole second left (three ticks in its 240 frames; the opening itself is the dial's door).
      const shutterLeft = boss.keeperClock?.left ?? 0
      const shutterTotal = boss.keeperClock?.total ?? 0
      if (
        shutterTotal > 0 &&
        shutterLeft > 0 &&
        shutterLeft < this.keeperShutterLeft &&
        shutterLeft < shutterTotal &&
        shutterLeft % 60 === 0 &&
        !out.includes('clock-tick')
      ) {
        out.push('clock-tick')
      }
    }

    // FISTS has its own fanfare, later: when his works go off in the fall (`fistsFallCue`). The ox's is his morning.
    if (!this.goal && this.ox === null && sim.goalReached && (sim.boss?.beginEnding === undefined || sim.boss.status().bossX === undefined)) {
      out.push('goal')
      if (this.room.goalStrike === true) out.push('clock-last')
    }
    return out
  }
}
