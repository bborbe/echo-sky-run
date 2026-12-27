import { describe, expect, it } from 'vitest'
import { stepSim, type SimState } from '../game/sim.ts'
import { TILE } from '../physics/constants.ts'
import { atRiggingTop } from '../physics/player.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { DEFAULT_BINDINGS } from '../ui/bindings.ts'
import { createHeldKeys, pressKey, readLevelInput, releaseKey, type KeyEdge } from '../ui/level-input.ts'
import { FLAG, HOP, LEVEL_ROWS, NET_DECK_ROW, QUAY_ROW, STACK_ROW } from './level2-3.level.ts'
import { feet, mid, standingAt } from './test/test-2-3-player.ts'

// A player who jumps with the arrow key and never touches Space, through the shell's own key path. On
// 2026-12-23 one of them stood on top of the second net and spent three minutes in the zigzag: up only climbed.

const MAP = parseLevel(LEVEL_ROWS)

class Keys {
  readonly held = createHeldKeys()
  readonly edge: KeyEdge = { jump: false, echo: false }
  readonly sim: SimState
  constructor(x: number, row: number, tall: boolean) {
    this.sim = standingAt(x, row, tall).sim
  }

  /** Hold exactly these keys for `frames` steps, or until `done`. True when `done` came. */
  hold(codes: readonly string[], frames: number, done: () => boolean = () => false): boolean {
    for (const code of [...this.held]) if (!codes.includes(code)) releaseKey(this.held, code)
    for (const code of codes) if (!this.held.has(code)) pressKey(this.held, this.edge, DEFAULT_BINDINGS, code)
    for (let f = 0; f < frames; f++) {
      if (done()) return true
      stepSim(this.sim, readLevelInput(this.held, DEFAULT_BINDINGS, this.edge, this.sim.player.climb, () => atRiggingTop(this.sim.player, MAP)))
      Object.assign(this.edge, { jump: false, echo: false, jumpShared: false })
    }
    return done()
  }
}

const onNet = (sim: SimState, n: number): boolean => sim.player.climb && Math.abs(sim.player.x - mid(HOP.nets[n]!.col)) < TILE

/** Through the zigzag. `below` px under a net's top he presses the arrow again, with `react` frames of nothing before. */
function zigzag(tall: boolean, below: number, react: number, tap: number): { frames: number; at: string } {
  const player = new Keys(mid(FLAG.nets), NET_DECK_ROW, tall)
  const { sim } = player
  const start = sim.frames
  const said = (at: string): { frames: number; at: string } => ({ frames: sim.frames - start, at })
  if (!player.hold(['ArrowRight'], 200, () => sim.player.x + 14 >= HOP.nets[0].col * TILE)) return said('the deck’s edge')
  if (!player.hold(['ArrowRight', 'ArrowUp'], 90, () => onNet(sim, 0))) return said('net 0')
  for (const [n, dir] of [[1, 'ArrowRight'], [2, 'ArrowLeft'], [3, 'ArrowRight']] as const) {
    const top = HOP.nets[n - 1]!.top * TILE
    if (!player.hold(['ArrowUp'], 200, () => feet(sim) <= top + below)) return said(`the climb on net ${n - 1}`)
    player.hold([], react)
    player.hold([dir], 2)
    const there = n === 3 ? (): boolean => sim.player.grounded && feet(sim) === QUAY_ROW * TILE : (): boolean => onNet(sim, n)
    // He holds the arrow for as long as it takes, or lets go in the air and presses again.
    if (!player.hold([dir, 'ArrowUp'], tap, there)) { player.hold([dir], 2, there); if (!player.hold([dir, 'ArrowUp'], 120, there)) return said(n === 3 ? 'the quay' : `net ${n}`) }
  }
  return said('through')
}

describe('2-3 with the arrow key alone', () => {
  it.each([false, true])('gets through the zigzag of nets in under ten seconds, from the top or lower down (Super: %s)', (tall) => {
    for (const below of [0, 8, 16, 32, 48]) {
      for (const react of [0, 10, 30]) {
        const run = zigzag(tall, below, react, 120)
        expect(run.at, `${below} px below the top, ${react} frames to think`).toBe('through')
        expect(run.frames).toBeLessThan(600)
      }
    }
  })

  it('gets through with short taps too, each followed by a second press in the air', () => {
    for (const below of [0, 8, 16, 32, 48]) expect(zigzag(false, below, 10, 14).at, `${below} px below the top`).toBe('through')
  })

  it('is off the top of the second net with one press of up, and never off a net by climbing on', () => {
    const player = new Keys(mid(23), STACK_ROW, true)
    const { sim } = player
    // From the goods onto the net beside them, as in the picture of 2026-12-23.
    expect(player.hold(['ArrowRight', 'ArrowUp'], 90, () => sim.player.climb)).toBe(true)
    expect(player.hold(['ArrowUp'], 200, () => feet(sim) <= STACK_ROW * TILE)).toBe(true)
    // Up stays held at the top: he holds the last rung and does not jump by himself.
    player.hold(['ArrowUp'], 60)
    expect([sim.player.climb, feet(sim)]).toEqual([true, STACK_ROW * TILE])
    player.hold([], 5)
    player.hold(['ArrowUp'], 1)
    expect(sim.player.climb).toBe(false)
    expect(sim.player.vy).toBeLessThan(0)
    // Up still held: he comes down onto the same net and holds it.
    expect(player.hold(['ArrowUp'], 120, () => sim.player.climb)).toBe(true)
  })
})
