// A scripted player for the room `test-closing-time` (3-2) that takes over from wherever Pip stands,
// for the trap sweep: it reads his place (column and height) and the room's state, and plays the part
// of the room's own route that belongs to it. It is the room player's (`closing-time-player.ts`) route
// cut into the stretches between the room's landmarks, so every stretch can be entered at its start:
//
//   step 1     the switch, the door, the two steps and the walkway
//   step 2     the chute under the walkway (down to the lower passage, the stairs back up, the ghost by
//              the door, the switch in the hole, the warp back and the door)
//   the look   the ghost in the shaft, the ledge on the left, over the cave's roof and down
//   step 3     the ghost that baits the Glow-Bat, over the low wall and through the tunnel
//   step 4     the slabs up to the ledge, and the moving wall crossed by the ghost in its path
//   step 5     off the ledge, the ghost by the door, the pit's switch, the warp back and the door
//
// It never sprints. After a death it starts its script again from where the respawn puts him.
import { EchoHold } from '../../echo/echo.ts'
import type { SimInput, SimState } from '../../game/sim.ts'
import { ACCEL, PLAYER_W, TILE } from '../../physics/constants.ts'
import { CLOSING, FLOOR_ROW } from './test-closing-time.level.ts'

export interface ClosingTimeSweepOptions {
  /** Frames from Pip's touch on a switch until the Echo key goes down for the warp. */
  readonly reactF?: number
  /** Where Pip jumps for the ghost: his left edge, in columns. */
  readonly ghost2?: number
  readonly ghost4?: number
  readonly ghost5?: number
  readonly batGhost?: number
  readonly batTap?: number
  readonly lookGhost?: number
  readonly lookTap?: number
  /** Frames Pip waits after the bat has come down, before he climbs. */
  readonly batDelay?: number
  readonly tap2?: number
  readonly tap4?: number
  readonly tap5?: number
}

interface Act {
  readonly left?: boolean
  readonly right?: boolean
  readonly jump?: boolean
  readonly echo?: boolean
}

type Script = Generator<SimInput, void, void>

const C = CLOSING
const F = FLOOR_ROW
const PW = PLAYER_W

/** The first column of step 3's room, past the first look's cave: the roof ends over it. */
const ROOM3_FIRST = 65

export class ClosingTimeSweepPlayer {
  private readonly reactF: number
  private readonly ghost2: number
  private readonly ghost4: number
  private readonly ghost5: number
  private readonly batGhost: number
  private readonly batTap: number
  private readonly lookGhost: number
  private readonly lookTap: number
  private readonly batDelay: number
  private readonly taps: Record<'step2' | 'step4' | 'step5', number>
  private readonly hold = new EchoHold()
  private jumpWasDown = false
  private echoWasDown = false
  private script: Script | null = null
  private deaths = 0

  constructor(options: ClosingTimeSweepOptions = {}) {
    this.reactF = options.reactF ?? 36
    this.ghost2 = options.ghost2 ?? 42.1
    this.ghost4 = options.ghost4 ?? 98
    this.ghost5 = options.ghost5 ?? 124
    this.batGhost = options.batGhost ?? 72.2
    this.batTap = options.batTap ?? 24
    this.lookGhost = options.lookGhost ?? 51.3
    this.lookTap = options.lookTap ?? 18
    this.batDelay = options.batDelay ?? this.reactF
    this.taps = { step2: options.tap2 ?? 14, step4: options.tap4 ?? 14, step5: options.tap5 ?? 14 }
  }

  input(sim: SimState): SimInput {
    if (sim.deaths !== this.deaths) {
      this.deaths = sim.deaths
      this.script = null
    }
    for (;;) {
      this.script ??= this.play(sim)
      const next = this.script.next()
      if (next.done !== true) return next.value
      this.script = null
      if (sim.goalReached) return this.frame(sim, {})
    }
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

  private *go(sim: SimState, dir: -1 | 1, done: () => boolean): Script {
    while (!done()) yield this.frame(sim, dir > 0 ? { right: true } : { left: true })
  }

  private *stopAt(sim: SimState, x: number): Script {
    for (let f = 0; f < 600; f++) {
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

  private *jump(sim: SimState, dir: -1 | 0 | 1, { heldF = 30, steerFrom = 0, tapAt = -1 } = {}): Script {
    if (this.jumpWasDown) yield this.frame(sim, {})
    let left = false
    for (let f = 0; f < 200; f++) {
      const steer = f >= steerFrom ? dir : 0
      yield this.frame(sim, { jump: f < heldF, left: steer < 0, right: steer > 0, echo: f === tapAt })
      if (!sim.player.grounded) left = true
      else if (left || f >= 4) return
    }
  }

  private *wait(sim: SimState, until: () => boolean, limitF = 1200): Script {
    for (let f = 0; f < limitF && !until(); f++) yield this.frame(sim, {})
  }

  /** One jump on the spot that leaves the ghost, once no older Echo is alive. */
  private *leaveGhost(sim: SimState, col: number, tapAt: number): Script {
    yield* this.stopAt(sim, col * TILE)
    yield* this.wait(sim, () => sim.field.echoes.length === 0)
    yield* this.jump(sim, 0, { tapAt })
  }

  /** Hold the Echo key until the warp fires or the frames run out. */
  private *warp(sim: SimState): Script {
    for (let f = 0; f < 90; f++) {
      yield this.frame(sim, { echo: true })
      if (sim.warpFired) break
    }
  }

  private *play(sim: SimState): Script {
    const p = sim.player
    const feet = p.y + p.h
    const x = p.x
    const wall = sim.walls[0]

    // Past the last door, or in its doorway: walk to the flag.
    if (x >= C.door5 * TILE) {
      yield* this.goToGoal(sim)
      return
    }
    // Step 5's floor: under the ledge and the drop's right side.
    if (feet === F * TILE && x >= C.dropFirst * TILE && x < C.door5 * TILE) {
      yield* this.step5(sim)
      return
    }
    // The shelf above the far side of the ledge: off it to the ledge.
    if (feet === (C.ledgeRow - 3) * TILE && x >= C.ledgeFace * TILE) {
      yield* this.go(sim, 1, () => sim.player.grounded && sim.player.y + sim.player.h === C.ledgeRow * TILE)
      return
    }
    // The ledge: far side of the wall, off the end; near side, the ghost in the wall's path and the warp.
    if (feet === C.ledgeRow * TILE && x >= C.ledgeFace * TILE) {
      if (x >= wall.x + wall.w) yield* this.goRightOffLedge(sim)
      else yield* this.cross(sim)
      return
    }
    // The low wall's top: off it into the tunnel.
    if (feet === (F - 3) * TILE && x >= C.wallFirst * TILE && x < (C.wallLast + 1) * TILE) {
      yield* this.go(sim, 1, () => sim.player.grounded && sim.player.y + sim.player.h >= F * TILE)
      return
    }
    // The tunnel and the slabs up to the ledge.
    if (x >= C.downFirst * TILE && x < C.ledgeFace * TILE && feet >= (F - 5) * TILE && feet <= F * TILE) {
      yield* this.climbToLedge(sim)
      return
    }
    // Step 3's room: the bait, the wall and the tunnel.
    if (feet === F * TILE && x >= ROOM3_FIRST * TILE && x < C.downFirst * TILE) {
      yield* this.baitAndWall(sim)
      return
    }
    // The cave's roof: off its right end, down into step 3's room.
    if (feet === C.lookRoofRow * TILE && x >= C.lookWall * TILE && x < ROOM3_FIRST * TILE) {
      yield* this.go(sim, 1, () => sim.player.grounded && sim.player.y + sim.player.h >= F * TILE && sim.player.x > C.checkpoint3 * TILE)
      return
    }
    // The first look's ledge: over the one-tile wall onto the cave's roof.
    if (feet === C.lookLedgeRow * TILE && x >= C.lookFirst * TILE && x < C.shaftFirst * TILE) {
      yield* this.ledgeToRoof(sim)
      return
    }
    // The shaft's floor: the look.
    if (feet === F * TILE && x >= (C.door2 + 1) * TILE && x < C.lookWall * TILE) {
      yield* this.look(sim)
      return
    }
    // Step 2's floor before door 2, and its doorway: the ghost by the door, the chute and the warp.
    if (feet === F * TILE && x >= (C.chute2 + 1) * TILE && x < (C.door2 + 1) * TILE) {
      yield* this.step2Top(sim)
      return
    }
    // The walkway: off its right end to step 2's floor.
    if (feet === (F - 6) * TILE && x >= C.walkFirst * TILE && x < (C.walkLast + 2) * TILE) {
      yield* this.walkwayToStep2(sim)
      return
    }
    // The lower passage and the stairs back up to the walkway.
    const onStairs = x >= C.stair2First * TILE && x < (C.stair2Last + 1) * TILE && feet > (F - 6) * TILE && feet <= (F + 6) * TILE
    const inLower = feet >= C.lower2Row * TILE && x >= C.pocket2First * TILE && x < (C.walkLast + 1) * TILE
    if (onStairs || inLower) {
      yield* this.stairsUp(sim)
      return
    }
    // Step 1: the switch, its door, and on to the walkway.
    if (x < (C.door1 + 1) * TILE) {
      yield* this.step1(sim)
      return
    }
    // Right of door 1, on the floor or the step: up the two steps to the walkway.
    if (x < C.walkFirst * TILE) {
      yield* this.upToWalkway(sim)
      return
    }
    // Anywhere else: walk right.
    yield* this.go(sim, 1, () => sim.goalReached)
  }

  /** Walk to the goal flag, turning back if it is behind him. */
  private *goToGoal(sim: SimState): Script {
    yield* this.go(sim, 1, () => sim.goalReached || sim.player.x > sim.goal.x)
    while (!sim.goalReached) yield this.frame(sim, { left: true })
  }

  /** Step 1: the switch on its shelf, the door it opens, then the two steps and the walkway. */
  private *step1(sim: SimState): Script {
    yield* this.stopAt(sim, C.switch1 * TILE + 2)
    yield* this.jump(sim, 0)
    yield* this.go(sim, 1, () => sim.player.x > (C.door1 + 1) * TILE)
    yield* this.upToWalkway(sim)
  }

  /** Right of door 1: the two steps of three rows and along the walkway, dropping off its end. */
  private *upToWalkway(sim: SimState): Script {
    const feet = (): number => sim.player.y + sim.player.h
    yield* this.go(sim, 1, () => sim.player.x >= 18 * TILE - PW - 14)
    yield* this.jump(sim, 1)
    if (feet() > (F - 6) * TILE) yield* this.jump(sim, 1)
    yield* this.go(sim, 1, () => sim.player.x > (C.walkLast + 1) * TILE && sim.player.grounded && feet() >= F * TILE)
  }

  private *walkwayToStep2(sim: SimState): Script {
    yield* this.go(sim, 1, () => sim.player.x > (C.walkLast + 1) * TILE && sim.player.grounded && sim.player.y + sim.player.h >= F * TILE)
  }

  /** The lower passage, the pocket's coin and the stairs up to the walkway. */
  private *stairsUp(sim: SimState): Script {
    const p = (): SimState['player'] => sim.player
    const feet = (): number => sim.player.y + sim.player.h
    yield* this.go(sim, -1, () => p().x <= C.chute2 * TILE + 2)
    yield* this.wait(sim, () => p().grounded && feet() >= C.lower2Row * TILE)
    yield* this.stopAt(sim, C.coin1 * TILE)
    yield* this.stopAt(sim, 21 * TILE)
    while (!(p().grounded && feet() <= (F - 6) * TILE)) yield* this.jump(sim, 1)
  }

  /** Step 2's floor before door 2: the ghost by the door, the chute's switch, the warp back and the door. */
  private *step2Top(sim: SimState): Script {
    const door = sim.timedDoors.find((d) => d.x === C.door2 * TILE)!
    yield* this.leaveGhost(sim, this.ghost2, this.taps.step2)
    const steer = (): Act => {
      const p = sim.player
      if (p.onPlatform) return { left: true }
      const target = C.chute2 * TILE + 2
      const rest = p.x + (p.vx * Math.abs(p.vx)) / (2 * ACCEL)
      return { left: rest > target + 1, right: rest < target - 1 }
    }
    for (let f = 0; f < 900 && !(door.openUntil > sim.frames); f++) yield this.frame(sim, steer())
    for (let f = 0; f < this.reactF; f++) yield this.frame(sim, f < 8 ? steer() : {})
    yield* this.warp(sim)
    yield* this.go(sim, 1, () => sim.player.x > (C.door2 + 1) * TILE)
  }

  /** The first look: the ghost in the shaft, up to the ledge on the left, over the wall and the roof, down. */
  private *look(sim: SimState): Script {
    const p = (): SimState['player'] => sim.player
    const feet = (): number => sim.player.y + sim.player.h
    const edge = C.shaftFirst * TILE
    yield* this.leaveGhost(sim, this.lookGhost, this.lookTap)
    // Up beside the ledge, and onto its edge once his feet are over it.
    let left = false
    for (let f = 0; f < 200; f++) {
      const aim = feet() <= C.lookLedgeRow * TILE ? edge - TILE : edge + 1
      const rest = p().x + (p().vx * Math.abs(p().vx)) / (2 * ACCEL)
      yield this.frame(sim, { jump: f < 30, left: rest > aim + 1, right: rest < aim - 1 })
      if (!p().grounded) left = true
      else if (left) break
    }
    yield* this.ledgeToRoof(sim)
  }

  /** From the first look's ledge: over the one-tile wall onto the cave's roof, then off its right end. */
  private *ledgeToRoof(sim: SimState): Script {
    const p = (): SimState['player'] => sim.player
    const edge = C.shaftFirst * TILE
    yield this.frame(sim, {})
    yield* this.go(sim, 1, () => p().x >= edge - 9)
    yield* this.jump(sim, 1)
    yield* this.go(sim, 1, () => p().grounded && p().y + p().h >= F * TILE && p().x > C.checkpoint3 * TILE)
  }

  /** Step 3: the bait, the low wall, the tunnel and the slabs to the ledge. */
  private *baitAndWall(sim: SimState): Script {
    const bat = sim.enemies.enemies.find((e) => e.kind === 'glow-bat' && e.baseX === C.bat * TILE)
    yield* this.leaveGhost(sim, this.batGhost, this.batTap)
    yield* this.stopAt(sim, C.wallFirst * TILE - PW - 4)
    if (bat !== undefined) {
      yield* this.wait(sim, () => bat.batState === 'recover' || bat.dead)
      for (let f = 0; f < this.batDelay; f++) yield this.frame(sim, {})
    }
    yield* this.jump(sim, 1)
    yield* this.go(sim, 1, () => sim.player.x > C.checkpoint4 * TILE && sim.player.grounded)
    yield* this.climbToLedge(sim)
  }

  /** From the tunnel's floor: the slabs up to the ledge. */
  private *climbToLedge(sim: SimState): Script {
    const p = (): SimState['player'] => sim.player
    yield* this.stopAt(sim, (C.ledgeFace - 3) * TILE + 2)
    yield* this.jump(sim, 0)
    while (!(p().grounded && p().y + p().h <= C.ledgeRow * TILE && p().x >= C.ledgeFace * TILE)) yield* this.jump(sim, 1)
  }

  /** The moving wall crossed by the ghost: set off behind it, leave the ghost in its path, wait, warp. */
  private *cross(sim: SimState): Script {
    const wall = sim.walls[0]
    const pocket = wall.minX - PW - 6
    yield* this.stopAt(sim, pocket)
    // Set off behind the wall early in its rightward sweep: the walk to the ghost, the jump, the walk
    // back to the pocket and the wall's turn and return over the ghost fit inside the ghost's 240 f.
    yield* this.wait(sim, () => wall.x > wall.prevX && wall.x >= wall.minX + 4 * TILE && wall.x <= wall.maxX - 4 * TILE && sim.field.echoes.length === 0)
    yield* this.go(sim, 1, () => sim.player.x >= this.ghost4 * TILE - 30)
    yield* this.stopAt(sim, this.ghost4 * TILE)
    yield* this.jump(sim, 0, { tapAt: this.taps.step4 })
    yield* this.stopAt(sim, pocket)
    const gone = (): boolean => sim.field.echoes.length === 0 || (wall.x + wall.w < sim.field.echoes[0].x && wall.x < wall.prevX)
    yield* this.wait(sim, gone)
    for (let f = 0; f < this.reactF; f++) yield this.frame(sim, {})
    yield* this.warp(sim)
    // The warp arrives at the ghost in the air over the ledge: land, then on past the wall's track.
    yield* this.wait(sim, () => sim.player.grounded, 120)
    yield* this.go(sim, 1, () => sim.player.x > (C.sweepLast + 1) * TILE)
  }

  /** From the far side of the wall: off the ledge's right end to step 5's floor. */
  private *goRightOffLedge(sim: SimState): Script {
    yield* this.go(sim, 1, () => sim.player.x > (C.ledgeLast + 1) * TILE && sim.player.grounded && sim.player.y + sim.player.h >= F * TILE)
  }

  /** Step 5: the ghost by the door, the pit's switch, the warp back and the door. */
  private *step5(sim: SimState): Script {
    const door = sim.timedDoors.find((d) => d.x === C.door5 * TILE)!
    yield* this.leaveGhost(sim, this.ghost5, this.taps.step5)
    for (let f = 0; f < 900 && !(door.openUntil > sim.frames); f++) yield this.frame(sim, { left: true })
    for (let f = 0; f < this.reactF; f++) yield this.frame(sim, f < 8 ? { left: true } : {})
    yield* this.warp(sim)
    yield* this.go(sim, 1, () => sim.player.x > (C.door5 + 1) * TILE)
    yield* this.goToGoal(sim)
  }
}
