// A scripted player for the room `test-cathedral` (3-4), for its tests and measurements. It plays the room as it is
// meant to be played: it never sprints, and it lets `reactF` frames pass between what it sees and what it does. What
// it does next depends only on where Pip is, so it can take over from anywhere, and it goes on after a death.
import { EchoHold, WARP_HOLD_F } from '../../echo/echo.ts'
import type { Enemy } from '../../game/enemies.ts'
import { warpReady, type SimInput, type SimState } from '../../game/sim.ts'
import { ACCEL, PLAYER_W, TILE } from '../../physics/constants.ts'
import { CATHEDRAL } from './test-cathedral.level.ts'

export interface CathedralOptions {
  /** Frames from what Pip sees to the key he presses for it. */
  readonly reactF?: number
  /** Where he hops for the ghosts of steps 2, 3 and 4: his left edge, in columns. */
  readonly ghost2?: number
  readonly ghost3?: number
  readonly ghost4?: number
  /** Frames into the hop at which C is tapped. */
  readonly tapF?: number
  /** At step 4, warp as soon as the bat's dive is over instead of waiting until it has flown off. */
  readonly early4?: boolean
  /**
   * Take all three Relic Coins on the way: the tower's from a run down the corridor and a jump off its end
   * (the lane's he takes on his own jump), and the hall's from the hole's floor before the warp.
   */
  readonly coins?: boolean
}

export type CathedralStep = 'step1' | 'step2' | 'step3' | 'step4'

/** The frames of a step's ghost, and of the warp from it. */
export interface GhostTimes {
  ghostAt: number
  warpedAt: number
}

interface Act {
  readonly left?: boolean
  readonly right?: boolean
  readonly jump?: boolean
  readonly echo?: boolean
}

type Script = Generator<SimInput, void, void>

const C = CATHEDRAL
const PW = PLAYER_W
/** A piston's cycle, and the part of it in which its head comes down for the last time before it is low. */
const PISTON_F = 120

export class CathedralPlayer {
  private readonly reactF: number
  private readonly ghost: Record<'step2' | 'step3' | 'step4', number>
  private readonly tapF: number
  private readonly early4: boolean
  private readonly coins: boolean
  private readonly hold = new EchoHold()
  private jumpWasDown = false
  private echoWasDown = false
  private script: Script | null = null
  private deaths = 0

  step: CathedralStep = 'step1'
  warps = 0
  readonly times: Partial<Record<CathedralStep, GhostTimes>> = {}

  constructor(options: CathedralOptions = {}) {
    this.reactF = options.reactF ?? 36
    this.ghost = { step2: options.ghost2 ?? 25.6, step3: options.ghost3 ?? 38.5, step4: options.ghost4 ?? 72.4 }
    this.tapF = options.tapF ?? 14
    this.early4 = options.early4 === true
    this.coins = options.coins === true
  }

  /** Whether the Relic Coin at `C.coins[i]` is already his. */
  private taken(sim: SimState, i: number): boolean {
    const cell = C.coins[i]
    return sim.relicCoins.coins.find((c) => c.x === cell.col * TILE && c.y === cell.row * TILE)?.collected === true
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

  /** The direction that brings Pip to rest with his left edge at `x`. */
  private toward(sim: SimState, x: number): Act {
    const p = sim.player
    const rest = p.x + (p.vx * Math.abs(p.vx)) / (2 * ACCEL)
    return { left: rest > x + 2, right: rest < x - 2 }
  }

  private *stopAt(sim: SimState, x: number): Script {
    for (let f = 0; f < 600; f++) {
      const act = this.toward(sim, x)
      if (!act.left && !act.right && Math.abs(sim.player.vx) < 0.1 && sim.player.grounded) return
      yield this.frame(sim, act)
    }
  }

  private *wait(sim: SimState, frames: number, x = sim.player.x): Script {
    for (let f = 0; f < frames; f++) yield this.frame(sim, this.toward(sim, x))
  }

  private *until(sim: SimState, done: () => boolean, act: () => Act = () => ({}), limitF = 900): Script {
    for (let f = 0; f < limitF && !done(); f++) yield this.frame(sim, act())
  }

  /** Hop on the spot and leave the ghost. False when the key was refused. */
  private *leave(sim: SimState, step: 'step2' | 'step3' | 'step4'): Generator<SimInput, boolean, void> {
    yield* this.until(sim, () => sim.field.echoes.length === 0 && sim.player.grounded)
    yield this.frame(sim, {})
    for (let f = 0; f < this.tapF; f++) yield this.frame(sim, { jump: true })
    yield this.frame(sim, { jump: true, echo: true })
    yield this.frame(sim, {})
    if (sim.field.echoes.length === 0) return false
    this.times[step] = { ghostAt: sim.frames, warpedAt: 0 }
    return true
  }

  /** Hold C until the warp. False when it was refused. */
  private *warp(sim: SimState, step: 'step2' | 'step4'): Generator<SimInput, boolean, void> {
    for (let f = 0; f <= WARP_HOLD_F; f++) yield this.frame(sim, { echo: true })
    yield this.frame(sim, {})
    if (sim.field.echoes.length > 0 || sim.warpRefused) return false
    this.warps += 1
    this.times[step]!.warpedAt = sim.frames
    return true
  }

  private play(sim: SimState): Script {
    const col = (sim.player.x + PW / 2) / TILE
    if (col <= C.towerLast + 1) this.step = 'step1'
    else if (col < C.roomFirst) this.step = 'step2'
    else if (col < C.roomLast + 1) this.step = 'step3'
    else this.step = 'step4'
    return this.step === 'step1' ? this.step1(sim) : this.step === 'step2' ? this.step2(sim) : this.step === 'step3' ? this.step3(sim) : this.step4(sim)
  }

  // Every jump loop below ends once he is back on the ground after leaving it. It waits until f > 4, not f > 2:
  // a jump press up to 3 frames late (the toolkit's jitter check) leaves him standing for the first frames, and a
  // loop that gave up there dropped the jump before it began.
  private *step1(sim: SimState): Script {
    const [first, second] = sim.props.props.filter((p) => p.kind === 'piston')
    const at = (p: typeof first): number => (sim.frames + p.phase) % PISTON_F
    const feet = (): number => sim.player.y + sim.player.h
    const rides = (p: typeof first): boolean =>
      sim.player.grounded && sim.player.x + PW > p.x && sim.player.x < p.x + p.w && feet() <= p.y + 0.5 && feet() >= p.y - 49
    if (!rides(first) && !rides(second)) {
      // From the floor beside it, on either side, while its head is on the way down.
      const left = sim.player.x < first.x
      const spot = left ? first.x - PW - 14 : first.x + first.w + 14
      yield* this.stopAt(sim, spot)
      yield* this.until(sim, () => at(first) >= 92 && at(first) < 104 && Math.abs(sim.player.x - spot) < 6, () => this.toward(sim, spot))
      for (let f = 0; f < 90 && !(f > 4 && sim.player.grounded); f++) yield this.frame(sim, { jump: f < 30, ...this.toward(sim, first.x + 10) })
      yield this.frame(sim, {})
      return
    }
    if (rides(first)) {
      yield* this.stopAt(sim, first.x + 23)
      yield* this.until(sim, () => at(first) >= 48 && at(first) < 66, () => this.toward(sim, first.x + 23))
      for (let f = 0; f < 90 && !(f > 4 && sim.player.grounded); f++) yield this.frame(sim, { jump: f < 30, ...this.toward(sim, second.x + 14) })
      yield this.frame(sim, {})
      return
    }
    yield* this.until(sim, () => at(second) >= 50 && at(second) < 64, () => ({ right: true }))
    yield* this.until(sim, () => sim.player.x > (C.towerLast + 1) * TILE + 8, () => ({ jump: true, right: true }), 60)
    yield* this.until(sim, () => sim.player.grounded, () => ({ right: true }), 90)
  }

  private *step2(sim: SimState): Script {
    const wall = sim.walls[0]
    const floor = C.floor2 * TILE
    const pocket = wall.minX - PW - 1
    const slime = sim.enemies.enemies.find((e) => e.kind === 'mirror-slime')
    /** The slime sits in the gap: at home, or anywhere in it. */
    const home = (): boolean => slime === undefined || (slime.slimeState !== 'squashed' && slime.x > C.slime * TILE - 8 && slime.x < C.roomFirst * TILE + 24)
    if (sim.player.y + sim.player.h <= C.corridorFloor * TILE + 1 || sim.player.x < wall.minX - TILE) {
      if (this.coins && !this.taken(sim, 0)) {
        yield* this.towerCoin(sim)
        return
      }
      // In the corridor, or in the hole: on to its end, and down.
      yield* this.until(sim, () => sim.player.grounded && sim.player.y + sim.player.h > floor - 1, () => ({ right: true }))
      yield* this.wait(sim, this.reactF, pocket)
      return
    }
    // A slime that lies in the lane or the pocket is in the way of his feet: he jumps on it, and it goes home.
    if (slime !== undefined && slime.slimeState === 'rest' && !home() && slime.x < C.slime * TILE && (sim.player.x < wall.x || slime.x > sim.player.x)) {
      if (sim.player.x < wall.x && slime.x > wall.minX + 32) {
        // Under the wall's right end nobody gets on top of it: a warp in front of the wall fetches it over first.
        yield* this.until(sim, () => sim.field.echoes.length === 0 && wall.x > wall.prevX && wall.x > wall.minX + 3 * TILE, () => this.toward(sim, pocket))
        yield* this.stopAt(sim, wall.minX + 24)
        if (!(yield* this.leave(sim, 'step2'))) return
        yield* this.stopAt(sim, pocket)
        if (!(yield* this.warp(sim, 'step2'))) return
        yield* this.until(sim, () => slime.slimeState === 'rest' && slime.x < sim.player.x, () => ({}), 90)
        return
      }
      if (sim.player.x < wall.x) yield* this.until(sim, () => wall.x > slime.x + slime.w + 8 && wall.x > wall.prevX, () => this.toward(sim, slime.x < pocket + PW + 4 ? sim.player.x : pocket))
      yield this.frame(sim, {})
      for (let f = 0; f < 60 && !(f > 4 && sim.player.grounded); f++) yield this.frame(sim, { jump: f < 30, ...this.toward(sim, slime.x + 2) })
      return
    }
    if (sim.player.x > wall.x) {
      // Past the wall, or over the gap: on, unless the slime is in it. Then the ghost and one more warp fetch it out.
      if (!home()) {
        yield* this.until(sim, () => sim.player.x >= C.roomFirst * TILE, () => this.toward(sim, C.roomFirst * TILE + 2), 120)
        return
      }
      // It is started as the wall goes, and there is time until it is back.
      const right = wall.maxX - 9
      yield* this.until(sim, () => wall.x < wall.prevX && wall.x < wall.maxX - 30, () => this.toward(sim, right))
      yield* this.stopAt(sim, right)
      if (!(yield* this.leave(sim, 'step2'))) return
      yield* this.until(sim, () => sim.player.grounded && sim.player.x < right - 20, () => ({ left: true }), 40)
      if (!(yield* this.warp(sim, 'step2'))) return
      yield* this.gapClear(sim, slime)
      return
    }
    // Before the wall. After it to the lamp, and the ghost there once it has turned.
    yield* this.until(sim, () => sim.field.echoes.length === 0, () => this.toward(sim, pocket))
    yield* this.until(sim, () => wall.x > wall.prevX && wall.x > wall.minX + 40, () => this.toward(sim, pocket))
    const spot = this.ghost.step2 * TILE
    yield* this.until(sim, () => wall.x >= wall.maxX - 4, () => this.toward(sim, Math.min(spot, wall.x - PW - 4)))
    yield* this.stopAt(sim, Math.min(spot, wall.x - PW - 2))
    if (!(yield* this.leave(sim, 'step2'))) return
    yield* this.until(sim, () => sim.field.echoes.length === 0 || (warpReady(sim) && wall.x + wall.w <= sim.field.echoes[0].x), () => this.toward(sim, pocket))
    yield* this.wait(sim, this.reactF, pocket)
    if (sim.field.echoes.length === 0 || !(yield* this.warp(sim, 'step2'))) return
    yield* this.gapClear(sim, slime)
  }

  /**
   * The tower's coin: along the corridor to its right end, a run back to its left end, and a jump off it that
   * takes the coin and drops him down the tower to the floor, where step 1 climbs again.
   */
  private *towerCoin(sim: SimState): Script {
    yield* this.until(sim, () => sim.player.grounded && sim.player.y + sim.player.h <= C.corridorFloor * TILE + 1, () => ({ right: true }), 60)
    yield* this.stopAt(sim, 20.5 * TILE)
    yield* this.until(sim, () => sim.player.x <= 15.6 * TILE, () => ({ left: true }), 120)
    for (let f = 0; f < 30; f++) yield this.frame(sim, { left: true, jump: true })
    yield* this.until(sim, () => sim.player.grounded, () => ({ left: true }), 120)
  }

  /** Stay under the slime's flight until the gap is free, then through it. */
  private *gapClear(sim: SimState, slime: Enemy | undefined): Script {
    const spot = sim.player.x
    if (slime !== undefined && slime.slimeState === 'rest') return // it did not hear the warp
    if (slime !== undefined) yield* this.until(sim, () => slime.slimeState === 'rest' && slime.x < sim.player.x, () => this.toward(sim, spot), 120)
    yield* this.wait(sim, Math.min(this.reactF, 36), spot)
    yield* this.until(sim, () => sim.player.x >= C.roomFirst * TILE, () => ({ right: true }), 120)
  }

  private *step3(sim: SimState): Script {
    const ledge = C.ledge * TILE
    const bats = sim.enemies.enemies.filter((e) => e.kind === 'glow-bat' && e.baseX === C.roomLast * TILE)
    const under = (C.roomLast - 1) * TILE
    // A slime a warp has fetched in here: he jumps on it, and it goes home.
    const slime = sim.enemies.enemies.find((e) => e.kind === 'mirror-slime' && e.slimeState === 'rest' && e.x >= C.roomFirst * TILE)
    if (slime !== undefined) {
      yield this.frame(sim, {})
      for (let f = 0; f < 90 && !(f > 4 && sim.player.grounded); f++) yield this.frame(sim, { jump: f < 30, ...(f < 6 ? {} : this.toward(sim, slime.x + 2)) })
      return
    }
    if (bats.length > 0) {
      yield* this.stopAt(sim, this.ghost.step3 * TILE)
      yield* this.wait(sim, this.reactF)
      if (!(yield* this.leave(sim, 'step3'))) return
      yield* this.until(sim, () => bats.every((b) => b.batState !== 'announce' && b.batState !== 'hover'), () => this.toward(sim, under), 120)
      yield* this.wait(sim, this.reactF, under)
    }
    for (let f = 0; f < 90 && sim.player.x < (C.roomLast + 1) * TILE; f++) {
      const up = sim.player.y + sim.player.h <= ledge
      yield this.frame(sim, { jump: f < 40, right: up || sim.player.x < under })
    }
  }

  private *step4(sim: SimState): Script {
    const door = sim.timedDoors[0]
    const hall = C.hallFloor * TILE
    const feet = (): number => sim.player.y + sim.player.h
    const inHall = (): boolean => sim.player.x >= C.hole * TILE && feet() <= hall
    if (sim.player.x >= door.x - 1) {
      yield* this.until(sim, () => sim.goalReached, () => ({ right: true }), 300)
      return
    }
    if (!inHall()) {
      if (feet() > C.ledge * TILE + 1) {
        yield* this.stairs(sim)
        return
      }
      // Along the corridor, off its end, down to the hall's floor.
      yield* this.until(sim, () => sim.player.x >= C.hole * TILE && feet() > hall - 1, () => ({ right: true }), 700)
      yield* this.stopAt(sim, this.ghost.step4 * TILE)
      yield* this.wait(sim, this.reactF)
      return
    }
    const bat = sim.enemies.enemies.find((e) => e.kind === 'glow-bat' && e.baseX === C.bat * TILE)
    yield* this.stopAt(sim, this.ghost.step4 * TILE)
    if (!(yield* this.leave(sim, 'step4'))) return
    const before = door.openUntil
    yield* this.until(sim, () => door.openUntil > before, () => ({ left: true }), 200)
    // The hall's coin lies on the hole's floor, to the right of where he comes down.
    if (this.coins && !this.taken(sim, 2)) yield* this.until(sim, () => this.taken(sim, 2), () => ({ right: true }), 120)
    const clear = (): boolean => bat === undefined || bat.batState === 'return' || bat.batState === 'hover' || (this.early4 && bat.batState === 'recover')
    yield* this.until(sim, clear, () => ({}), 150)
    yield* this.wait(sim, this.reactF)
    if (sim.field.echoes.length === 0 || !(yield* this.warp(sim, 'step4'))) return
    for (let f = 0; f < 300 && !(f > 10 && sim.player.vx === 0); f++) yield this.frame(sim, { right: true })
  }

  /** From the hole's foot back round: left along the passage, and up the stairs' slabs. */
  private *stairs(sim: SimState): Script {
    const middle = (C.stairsFirst + 1) * TILE + 2
    yield* this.until(sim, () => sim.player.grounded, () => ({}), 120)
    if (sim.player.x > (C.stairsLast + 1) * TILE) yield* this.until(sim, () => sim.player.x <= middle + 20, () => ({ left: true }), 400)
    yield* this.stopAt(sim, middle)
    while (sim.player.y + sim.player.h > C.ledge * TILE + 1) {
      const from = sim.player.y
      for (let f = 0; f < 90 && !(f > 4 && sim.player.grounded); f++) yield this.frame(sim, { jump: f < 30, ...this.toward(sim, middle) })
      yield this.frame(sim, {})
      if (sim.player.y >= from) return
    }
  }
}
