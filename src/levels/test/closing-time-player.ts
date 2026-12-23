// A scripted player for the room `test-closing-time` (3-2), for its tests and measurements. It plays the
// room as it is meant to be played: it never sprints, and it waits `reactF` frames after a switch before
// it goes for the Echo key. It reads Pip and the sim's state, and yields one input per step.
import { EchoHold } from '../../echo/echo.ts'
import type { SimInput, SimState } from '../../game/sim.ts'
import { ACCEL, PLAYER_W, TILE } from '../../physics/constants.ts'
import { CLOSING, FLOOR_ROW } from './test-closing-time.level.ts'

export interface ClosingTimeOptions {
  /** Start at step 4, for a run that begins at the flag before it. */
  readonly fromStep4?: boolean
  /** Frames from Pip's touch on a switch until the Echo key goes down for the warp. */
  readonly reactF?: number
  /** Where Pip jumps for the ghost: his left edge, in columns. Beside a door, or in the wall's path. */
  readonly ghost2?: number
  readonly ghost4?: number
  readonly ghost5?: number
  /** Where Pip jumps for the ghost that baits the Glow-Bat, and when in that jump C is tapped. */
  readonly batGhost?: number
  readonly batTap?: number
  /** Where Pip jumps for the ghost that is his step up to the first look's ledge, and when C is tapped. */
  readonly lookGhost?: number
  readonly lookTap?: number
  /** Frames Pip stands on that ghost, and on the ledge, before he goes on. */
  readonly lookDelay?: number
  /** Frames Pip waits after the bat has come down, before he climbs. */
  readonly batDelay?: number
  /** Frames into each of those jumps when the Echo key is tapped. */
  readonly tap2?: number
  readonly tap4?: number
  readonly tap5?: number
  /**
   * Take every Relic Coin too: down the hole and up the stairs for the pocket's coin on the way to door 2,
   * and a jump for the coin on the shelf past the wall. Absent keeps the room's own clear, which leaves them.
   */
  readonly coins?: boolean
}

export type StepName = 'step1' | 'step2' | 'step3' | 'step4' | 'step5'

/**
 * One warp step's frames: the ghost left, the switch touched (at step 4: the wall gone over the ghost), the
 * warp, and the door or the wall's track passed.
 */
export interface WarpTimes {
  ghostAt: number
  touchedAt: number
  warpedAt: number
  throughAt: number
}

interface Act {
  readonly left?: boolean
  readonly right?: boolean
  readonly jump?: boolean
  readonly echo?: boolean
}

const PW = PLAYER_W

export class ClosingTimePlayer {
  private readonly fromStep4: boolean
  private readonly reactF: number
  private readonly ghost2: number
  private readonly ghost4: number
  private readonly ghost5: number
  private readonly batGhost: number
  private readonly batTap: number
  private readonly lookGhost: number
  private readonly lookTap: number
  private readonly lookDelay: number
  private readonly batDelay: number
  private readonly taps: Record<'step2' | 'step4' | 'step5', number>
  private readonly coins: boolean
  private readonly hold = new EchoHold()
  private jumpWasDown = false
  private echoWasDown = false
  private script: Generator<SimInput, void, void> | null = null

  /** The step being played, for a caller that wants to know where a run broke off. */
  step: StepName = 'step1'
  readonly times: Partial<Record<StepName, WarpTimes>> = {}
  warps = 0

  constructor(options: ClosingTimeOptions = {}) {
    this.fromStep4 = options.fromStep4 === true
    this.reactF = options.reactF ?? 36
    this.ghost2 = options.ghost2 ?? 42.1
    this.ghost4 = options.ghost4 ?? 98
    this.ghost5 = options.ghost5 ?? 124
    this.batGhost = options.batGhost ?? 72.2
    this.batTap = options.batTap ?? 24
    this.lookGhost = options.lookGhost ?? 51.3
    this.lookTap = options.lookTap ?? 18
    this.lookDelay = options.lookDelay ?? 0
    this.batDelay = options.batDelay ?? this.reactF
    this.taps = { step2: options.tap2 ?? 14, step4: options.tap4 ?? 14, step5: options.tap5 ?? 14 }
    this.coins = options.coins === true
  }

  input(sim: SimState): SimInput {
    this.script ??= this.play(sim)
    const next = this.script.next()
    return next.done === true ? this.frame(sim, {}) : next.value
  }

  private frame(sim: SimState, act: Act): SimInput {
    const jump = act.jump === true
    const jumpPressed = jump && !this.jumpWasDown
    this.jumpWasDown = jump
    const echo = act.echo === true
    const echoPressed = echo && !this.echoWasDown
    this.echoWasDown = echo
    return {
      left: act.left === true,
      right: act.right === true,
      jump,
      jumpPressed,
      sprint: false,
      echoPressed,
      echoHeldF: this.hold.frames(echo, echoPressed, sim.frames),
    }
  }

  /** Walk until `done`, one direction. */
  private *go(sim: SimState, dir: -1 | 1, done: () => boolean): Generator<SimInput, void, void> {
    while (!done()) yield this.frame(sim, dir > 0 ? { right: true } : { left: true })
  }

  /** Come to rest with Pip's left edge at `x`. */
  private *stopAt(sim: SimState, x: number): Generator<SimInput, void, void> {
    for (;;) {
      const p = sim.player
      const dx = x - p.x
      if (Math.abs(dx) <= 2.5 && Math.abs(p.vx) <= 0.2 && p.grounded) return
      const brake = (p.vx * p.vx) / (2 * ACCEL) + Math.abs(p.vx)
      let dir = Math.sign(dx)
      if (p.vx * dx > 0 && Math.abs(dx) <= brake) dir = -dir
      else if (Math.abs(dx) <= 2.5) dir = -Math.sign(p.vx)
      yield this.frame(sim, dir > 0 ? { right: true } : { left: true })
    }
  }

  /**
   * One jump from the ground, the key held `heldF` frames, steering by `dir` after `steerFrom`, until
   * Pip stands again. `tapAt` taps the Echo key that many frames in.
   */
  private *jump(
    sim: SimState,
    dir: -1 | 0 | 1,
    { heldF = 30, steerFrom = 0, tapAt = -1 } = {},
  ): Generator<SimInput, void, void> {
    // A key still held from the last jump is not a new press: let it up for one frame first.
    if (this.jumpWasDown) yield this.frame(sim, {})
    // Landed means grounded again after having left the ground: a press taken a frame or two late still
    // leaves Pip standing on the first frames, and that is not a landing. A jump that has not left the
    // ground by frame 4 never will (a ceiling right above him), so it is over too.
    let left = false
    for (let f = 0; f < 200; f++) {
      const steer = f >= steerFrom ? dir : 0
      yield this.frame(sim, { jump: f < heldF, left: steer < 0, right: steer > 0, echo: f === tapAt })
      if (!sim.player.grounded) left = true
      else if (left || f >= 4) return
    }
  }

  private *wait(sim: SimState, until: () => boolean): Generator<SimInput, void, void> {
    while (!until()) yield this.frame(sim, {})
  }

  /** Down the hole beside the walkway's end to the pocket's Relic Coin, then back up the stairs to the walkway. */
  private *step2Coin(sim: SimState): Generator<SimInput, void, void> {
    const p = () => sim.player
    const feet = () => sim.player.y + sim.player.h
    const C = CLOSING
    // Walk off the floor's edge into the hole at col 38, and drop to the passage under the stairs.
    yield* this.go(sim, -1, () => p().x <= C.chute2 * TILE + 2)
    yield* this.wait(sim, () => p().grounded && feet() >= C.lower2Row * TILE)
    yield* this.stopAt(sim, C.coin1 * TILE)
    // Back to the stairs and up the one-way slabs to the walkway.
    yield* this.stopAt(sim, 21 * TILE)
    while (!(p().grounded && feet() <= (FLOOR_ROW - 6) * TILE)) yield* this.jump(sim, 1)
    yield* this.go(sim, 1, () => p().x > (C.walkLast + 1) * TILE && p().grounded && feet() >= FLOOR_ROW * TILE)
  }

  /** The first look: the ghost in the shaft, from it up to the ledge on the left, about, and over the cave. */
  private *look(sim: SimState): Generator<SimInput, void, void> {
    const C = CLOSING
    const p = () => sim.player
    const feet = () => sim.player.y + sim.player.h
    const edge = C.shaftFirst * TILE
    yield* this.stopAt(sim, this.lookGhost * TILE)
    yield* this.jump(sim, 0, { tapAt: this.lookTap })
    for (let f = 0; f < this.lookDelay; f++) yield this.frame(sim, {})
    // Up beside the ledge, and onto its edge once his feet are over it. Landed means grounded again after
    // having left the ground: a jump press taken a frame or two late still starts on the ground.
    let left = false
    for (let f = 0; f < 200; f++) {
      const aim = feet() <= C.lookLedgeRow * TILE ? edge - TILE : edge + 1
      const rest = p().x + (p().vx * Math.abs(p().vx)) / (2 * ACCEL)
      yield this.frame(sim, { jump: f < 30, left: rest > aim + 1, right: rest < aim - 1 })
      if (!p().grounded) left = true
      else if (left) break
    }
    // At least one frame with the jump key up, or the next press is none.
    for (let f = 0; f <= this.lookDelay; f++) yield this.frame(sim, {})
    yield* this.go(sim, 1, () => p().x >= edge - 9)
    yield* this.jump(sim, 1)
    yield* this.go(sim, 1, () => p().x > C.checkpoint3 * TILE && p().grounded && feet() >= FLOOR_ROW * TILE)
  }

  /** Past the moving wall by the ghost: set off behind it, leave the ghost, wait it out, warp. */
  private *cross(sim: SimState): Generator<SimInput, void, void> {
    const wall = sim.walls[0]
    const pocket = wall.minX - PW - 6
    yield* this.stopAt(sim, pocket)
    // He has watched it: he sets off when it is going away and already a good way off.
    yield* this.wait(sim, () => wall.x > wall.prevX && wall.x >= wall.minX + 4 * TILE && sim.field.echoes.length === 0)
    yield* this.go(sim, 1, () => sim.player.x >= this.ghost4 * TILE - 8)
    yield* this.stopAt(sim, this.ghost4 * TILE)
    this.times.step4 = { ghostAt: sim.frames + this.taps.step4 + 1, touchedAt: 0, warpedAt: 0, throughAt: 0 }
    yield* this.jump(sim, 0, { tapAt: this.taps.step4 })
    yield* this.stopAt(sim, pocket)
    const gone = (): boolean => sim.field.echoes.length === 0 || (wall.x + wall.w < sim.field.echoes[0].x && wall.x < wall.prevX)
    yield* this.wait(sim, gone)
    this.times.step4.touchedAt = sim.frames
    for (let f = 0; f < this.reactF; f++) yield this.frame(sim, {})
    for (let f = 0; f < 90; f++) {
      yield this.frame(sim, { echo: true })
      if (sim.warpFired) break
    }
    if (sim.warpFired && !sim.warpRefused) this.warps += 1
    this.times.step4.warpedAt = sim.frames
  }

  /** Leave the ghost by a jump on the spot at `col`. */
  private *ghost(sim: SimState, step: 'step2' | 'step4' | 'step5', col: number): Generator<SimInput, void, void> {
    yield* this.stopAt(sim, col * TILE)
    // One Echo at a time: an older one still up is waited out.
    yield* this.wait(sim, () => sim.field.echoes.length === 0)
    this.times[step] = { ghostAt: sim.frames + this.taps[step] + 1, touchedAt: 0, warpedAt: 0, throughAt: 0 }
    yield* this.jump(sim, 0, { tapAt: this.taps[step] })
  }

  /** The keys that bring Pip to rest over the one-tile hole in `col`, on the ground or in the air. */
  private steer(sim: SimState, col: number): Act {
    const p = sim.player
    // Still up on his ghost: off its near end first, then under it and into the hole.
    if (p.onPlatform) return { left: true }
    const target = col * TILE + 2
    const rest = p.x + (p.vx * Math.abs(p.vx)) / (2 * ACCEL)
    return { left: rest > target + 1, right: rest < target - 1 }
  }

  /** Go on until the switch is touched, then warp back after the reaction time. */
  private *switchAndWarp(sim: SimState, step: StepName, door: number, approach: () => Act): Generator<SimInput, void, void> {
    const timed = sim.timedDoors.find((d) => d.x === door * TILE)!
    while (timed.openUntil <= sim.frames) yield this.frame(sim, approach())
    this.times[step]!.touchedAt = sim.frames
    for (let f = 0; f < this.reactF; f++) yield this.frame(sim, f < 8 ? approach() : {})
    for (let f = 0; f < 90; f++) {
      yield this.frame(sim, { echo: true })
      if (sim.warpFired) break
    }
    if (sim.warpFired && !sim.warpRefused) this.warps += 1
    this.times[step]!.warpedAt = sim.frames
    yield* this.go(sim, 1, () => sim.player.x > (door + 1) * TILE)
    this.times[step]!.throughAt = sim.frames
  }

  /** Steps 1 to 3, from the spawn to the flag before step 4. */
  private *toStep4(sim: SimState): Generator<SimInput, void, void> {
    const p = () => sim.player
    const feet = () => sim.player.y + sim.player.h
    const C = CLOSING

    // Step 1: up to the switch on the shelf, down again and through.
    this.step = 'step1'
    yield* this.stopAt(sim, C.switch1 * TILE + 2)
    yield* this.jump(sim, 0)
    yield* this.go(sim, 1, () => p().x > (C.door1 + 1) * TILE)

    // Step 2: up the two steps, along the walkway, down to the door.
    this.step = 'step2'
    yield* this.go(sim, 1, () => p().x >= 18 * TILE - PW - 14)
    yield* this.jump(sim, 1)
    if (feet() > (FLOOR_ROW - 6) * TILE) yield* this.jump(sim, 1)
    yield* this.go(sim, 1, () => p().x > (C.walkLast + 1) * TILE && p().grounded && feet() >= FLOOR_ROW * TILE)
    if (this.coins) yield* this.step2Coin(sim)
    yield* this.ghost(sim, 'step2', this.ghost2)
    yield* this.switchAndWarp(sim, 'step2', C.door2, () => this.steer(sim, C.chute2))

    this.step = 'step3'
    yield* this.look(sim)

    // Step 3: bait the bat down, then climb past its place.
    // The enemy-free map a golden replay is recorded on has no bat: there is nothing to wait for there.
    const bat = sim.enemies.enemies.find((e) => e.kind === 'glow-bat' && e.baseX === C.bat * TILE)
    yield* this.stopAt(sim, this.batGhost * TILE)
    yield* this.jump(sim, 0, { tapAt: this.batTap })
    yield* this.stopAt(sim, C.wallFirst * TILE - PW - 4)
    if (bat !== undefined) {
      yield* this.wait(sim, () => bat.batState === 'recover' || bat.dead)
      for (let f = 0; f < this.batDelay; f++) yield this.frame(sim, {})
    }
    yield* this.jump(sim, 1)
    yield* this.go(sim, 1, () => p().x > C.checkpoint4 * TILE && p().grounded)
  }

  private *play(sim: SimState): Generator<SimInput, void, void> {
    const p = () => sim.player
    const feet = () => sim.player.y + sim.player.h
    const C = CLOSING

    if (!this.fromStep4) yield* this.toStep4(sim)

    // Step 4: up the slabs to the ledge, watch the wall from the pocket, leave the ghost in its path, step
    // back, and once it has gone over the ghost warp to the other side.
    this.step = 'step4'
    yield* this.stopAt(sim, (C.ledgeFace - 3) * TILE + 2)
    yield* this.jump(sim, 0)
    while (!(p().grounded && feet() <= C.ledgeRow * TILE && p().x >= C.ledgeFace * TILE)) yield* this.jump(sim, 1)
    // A warp the wall refuses (it came back over the ghost) leaves him on the near side: he tries again.
    const before = this.warps
    while (this.warps === before) yield* this.cross(sim)
    yield* this.go(sim, 1, () => p().x > (C.sweepLast + 1) * TILE)
    this.times.step4!.throughAt = sim.frames
    if (this.coins) {
      yield* this.stopAt(sim, C.coinShelf * TILE)
      yield* this.jump(sim, 0)
    }

    // Step 5: off the ledge to the door, then back into the dark and over the edge.
    this.step = 'step5'
    yield* this.go(sim, 1, () => p().x > (C.ledgeLast + 1) * TILE && p().grounded && feet() >= FLOOR_ROW * TILE)
    yield* this.ghost(sim, 'step5', this.ghost5)
    yield* this.switchAndWarp(sim, 'step5', C.door5, () => ({ left: true }))
    yield* this.go(sim, 1, () => sim.goalReached)
  }
}
