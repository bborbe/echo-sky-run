// A player for the room `test-warp-well`, for its tests: it reads only where Pip is, so it can take over
// from anywhere. With `warp` it leaves a ghost in the chamber and holds the Echo key once it has the coin;
// without, it never touches the Echo and climbs the chimney. It never sprints.
import { EchoHold } from '../../echo/echo.ts'
import type { SimInput, SimState } from '../../game/sim.ts'
import { PLAYER_W, TILE } from '../../physics/constants.ts'
import { CELLS, FLOOR_ROW, holeOf } from './test-warp-well.level.ts'

export interface WellPlayerOptions {
  readonly warp: boolean
  /** Frames the player needs to react to the coin before holding the key, and into the jump before tapping it. */
  readonly reactF?: number
  readonly tapF?: number
}

export class WellPlayer {
  private readonly warp: boolean
  private readonly reactF: number
  private readonly tapF: number
  private airF = 0
  private grabbedF = 0
  private readonly echoHold = new EchoHold()
  private echoWasDown = false
  private jumpLeft = 0
  private lastX = 0
  private stillF = 0

  constructor(options: WellPlayerOptions) {
    this.warp = options.warp
    this.reactF = options.reactF ?? 18
    this.tapF = options.tapF ?? 12
  }

  input(sim: SimState): SimInput {
    const p = sim.player
    const cx = p.x + PLAYER_W / 2
    const feet = p.y + p.h
    this.airF = p.grounded ? 0 : this.airF + 1
    this.stillF = Math.abs(p.x - this.lastX) < 0.01 ? this.stillF + 1 : 0
    this.lastX = p.x
    // Which cell he is in: a chamber and its well reach to the end of the path over the hole.
    const index = Math.max(0, CELLS.findIndex((c) => cx < (c.pathEnd + 1) * TILE))
    const cell = cx >= (CELLS[2].pathEnd + 1) * TILE ? undefined : CELLS[index]
    const taken = cell === undefined || sim.wells[index].coin.collected
    const inWell = cell !== undefined && feet > FLOOR_ROW * TILE + 2
    let dir = 1
    let jump = false
    let echo = false
    this.grabbedF = taken && inWell ? this.grabbedF + 1 : 0

    if (cell !== undefined && inWell && !taken) {
      const coin = (cell.coin.col + 0.5) * TILE
      dir = Math.abs(coin - cx) < 3 ? 0 : Math.sign(coin - cx)
      jump = p.grounded && dir !== 0 && this.stillF > 2
    } else if (cell !== undefined && inWell) {
      if (this.warp && sim.field.echoes.length > 0) {
        dir = 0
        echo = this.grabbedF > this.reactF
      } else {
        // Into the chimney, then straight up through its slabs.
        const mid = ((cell.chimney[0] + cell.chimney[1] + 1) / 2) * TILE
        dir = Math.abs(mid - cx) < 10 ? 0 : Math.sign(mid - cx)
        jump = p.grounded && (dir === 0 || this.stillF > 2)
      }
    } else if (cell !== undefined && !taken) {
      const hole = (holeOf(cell)[0] + 2) * TILE
      // On the path above the hole there is only the way back; in the chamber, jump once for the ghost.
      const onPath = cx > (cell.last - 0.5) * TILE && feet <= (FLOOR_ROW - 2) * TILE
      if (onPath) dir = -1
      else if (this.warp && sim.field.echoes.length === 0 && cx < hole - 3 * TILE) {
        jump = p.grounded && cx > (cell.last - 6) * TILE
        echo = this.airF === this.tapF
      }
    } else if (cell !== undefined && p.grounded && feet > (FLOOR_ROW - 3) * TILE + 2) {
      // Up onto the path. Under its roof there is no room to jump: step back out first.
      if (cx > (cell.last + 1) * TILE) dir = -1
      else jump = cx > (cell.last - 1) * TILE
      if (cx > (cell.last - 0.5) * TILE && Math.abs(p.vx) < 0.5) dir = jump ? 1 : -1
    }

    const pressed = jump && this.jumpLeft <= 0
    if (pressed) this.jumpLeft = 28
    else if (p.grounded && this.jumpLeft < 26) this.jumpLeft = 0
    else this.jumpLeft -= 1
    const echoPressed = echo && !this.echoWasDown
    this.echoWasDown = echo
    const echoHeldF = this.echoHold.frames(echo, echoPressed, sim.frames)
    return {
      left: dir < 0, right: dir > 0, jump: this.jumpLeft > 0, jumpPressed: pressed, sprint: false,
      echoPressed, echoHeldF,
    }
  }
}
