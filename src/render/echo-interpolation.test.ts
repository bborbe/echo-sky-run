import { beforeEach, describe, expect, it } from 'vitest'
import { createSim, stepSim, type SimState } from '../game/sim.ts'
import { simRulesFor } from '../levels/sim-rules.ts'
import { LEVEL_ROWS } from '../levels/test/test-momentum-echo.level.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { Juice } from './juice.ts'
import { WorldPainter, type WorldState } from './world.ts'

const MAP = parseLevel(LEVEL_ROWS)
const RULES = simRulesFor('test-momentum-echo')

interface Draw {
  readonly x: number
  readonly y: number
  readonly w: number
  readonly h: number
  readonly alpha: number
}

function makeContext(): { ctx: CanvasRenderingContext2D; draws: Draw[] } {
  const draws: Draw[] = []
  const target: Record<string, unknown> = { fillStyle: '', strokeStyle: '', font: '', globalAlpha: 1 }
  const proxy = new Proxy(target, {
    get(object, property) {
      if (property in object) return object[property as string]
      if (property === 'drawImage') {
        return (img: { width: number; height: number }, x: number, y: number): void => {
          draws.push({ x, y, w: img.width, h: img.height, alpha: object.globalAlpha as number })
        }
      }
      return (): void => {}
    },
    set(object, property, value) {
      object[property as string] = value
      return true
    },
  })
  return { ctx: proxy as unknown as CanvasRenderingContext2D, draws }
}

class StubCanvas {
  width = 0
  height = 0
  readonly context = makeContext().ctx
  getContext(): CanvasRenderingContext2D {
    return this.context
  }
}

beforeEach(() => {
  ;(globalThis as unknown as { document: unknown }).document = {
    createElement: (): StubCanvas => new StubCanvas(),
  }
})

function stateFor(sim: SimState, prevX: number, prevY: number, alpha: number): WorldState {
  return {
    map: sim.map,
    player: sim.player,
    prevX,
    prevY,
    echoes: sim.field.echoes,
    enemies: sim.enemies.enemies,
    mushrooms: sim.powers.mushrooms,
    switches: sim.switches,
    nimbus: sim.nimbus,
    props: sim.props,
    frames: sim.frames,
    ghosts: undefined,
    usedBlocks: sim.usedBlocks,
    tick: sim.frames,
    alpha,
    power: sim.power,
    invuln: sim.invuln,
    checkpointClaimed: false,
    respawnX: sim.respawn.x,
    pose: 'run',
    poseFrame: 0,
    facing: 1,
    juice: new Juice(),
  }
}

/** The 32x4 platform the Echo draws: the one draw in the frame with the ECHO_PLATFORM mask's size. */
function platformDraw(draws: readonly Draw[]): Draw | undefined {
  return draws.find((d) => d.w === 32 && d.h === 4)
}

/** Pip's own sprite: the last 16-wide draw of the frame (the Echo's own ghost draws before him). */
function playerDraw(draws: readonly Draw[]): Draw | undefined {
  const wide = draws.filter((d) => d.w === 16 && d.h >= 14)
  return wide[wide.length - 1]
}

/**
 * Sprint right, jump, place a momentum Echo at frame 46, then land on it and ride — the play-gate 1
 * setup. Yields the sim after every step with the previous player position alongside it.
 */
function* ride(): Generator<{ sim: SimState; prevX: number; prevY: number }> {
  const sim = createSim(MAP, undefined, RULES)
  for (let frame = 0; frame < 300; frame++) {
    const prevX = sim.player.x
    const prevY = sim.player.y
    const building = frame < 40
    const jump = frame === 40
    stepSim(sim, {
      left: false,
      right: building,
      jump: jump || (frame > 40 && frame < 52),
      jumpPressed: jump,
      sprint: true,
      echoPressed: frame === 46,
    })
    yield { sim, prevX, prevY }
  }
}

describe('the Echo platform under a riding Pip', () => {
  // Play gate 1, operator's words: "the ghost in the background is sometimes a little bit flickering
  // and the character is smoothly driving on the ghost platform". The player's draw blends the last
  // two fixed steps; the Echo's did not, so the platform held still for a whole step while a rider
  // drawn interpolated glided on — the two shimmered against each other on a display faster than
  // the sim. This pins the platform to the same blend.
  it('draws the platform at the interpolated x, not the raw sim x', () => {
    const painter = new WorldPainter()
    const { ctx, draws } = makeContext()
    const rows: string[] = []
    let checked = 0

    for (const { sim, prevX, prevY } of ride()) {
      const echo = sim.field.echoes[0]
      if (echo === undefined) continue
      for (const alpha of [0.25, 0.5, 0.75, 1]) {
        draws.length = 0
        painter.draw(ctx, 320, 0, 0, stateFor(sim, prevX, prevY, alpha))
        const platform = platformDraw(draws)
        const pip = playerDraw(draws)
        if (platform === undefined) continue
        const expected = Math.round((echo.prevX ?? echo.x) + (echo.x - (echo.prevX ?? echo.x)) * alpha)
        rows.push(
          `f=${sim.frames} a=${alpha} prev=${(echo.prevX ?? echo.x).toFixed(2)} sim=${echo.x.toFixed(2)} ` +
            `drawn=${platform.x} expected=${expected}` +
            (pip === undefined ? '' : ` pip=${pip.x} gap=${platform.x - pip.x}`),
        )
        expect(platform.x, rows[rows.length - 1]).toBe(expected)
        checked += 1
      }
    }

    expect(checked).toBeGreaterThan(200)
  })

  it('moves between the two draws of one fixed step, as the rider does', () => {
    const painter = new WorldPainter()
    const { ctx, draws } = makeContext()
    let moving = 0

    for (const { sim, prevX, prevY } of ride()) {
      const echo = sim.field.echoes[0]
      if (echo === undefined || echo.x - (echo.prevX ?? echo.x) < 1) continue
      const at: number[] = []
      for (const alpha of [0, 1]) {
        draws.length = 0
        painter.draw(ctx, 320, 0, 0, stateFor(sim, prevX, prevY, alpha))
        const platform = platformDraw(draws)
        if (platform === undefined) continue
        at.push(platform.x)
      }
      if (at.length !== 2) continue
      // Drawn from the raw `echo.x` the platform is pinned for the whole step: both draws read the
      // same value while the interpolated rider advances. That is the flicker.
      expect(at[1], `frame ${sim.frames}: platform pinned at ${at[0]}`).not.toBe(at[0])
      moving += 1
    }

    expect(moving).toBeGreaterThan(100)
  })

  it('draws a stopped Echo at its own box, never blending from a stale prevX', () => {
    const painter = new WorldPainter()
    const { ctx, draws } = makeContext()
    // Ride the Echo, then stop it: the step must stamp prevX = x so the platform is drawn at x at
    // every alpha. Left stale, prevX trails x and the platform oscillates under the painter.
    const sim = createSim(MAP, undefined, RULES)
    for (let frame = 0; frame < 60; frame++) {
      stepSim(sim, {
        left: false,
        right: frame < 40,
        jump: frame === 40 || (frame > 40 && frame < 52),
        jumpPressed: frame === 40,
        sprint: true,
        echoPressed: frame === 46,
      })
    }
    const echo = sim.field.echoes[0]
    expect(echo).toBeDefined()
    echo.vx = 0
    stepSim(sim, {
      left: false,
      right: false,
      jump: false,
      jumpPressed: false,
      sprint: false,
      echoPressed: false,
    })
    expect(echo.prevX).toBe(echo.x)
    for (const alpha of [0, 0.25, 0.5, 0.75, 1]) {
      draws.length = 0
      painter.draw(ctx, 320, 0, 0, stateFor(sim, sim.player.x, sim.player.y, alpha))
      const platform = platformDraw(draws)
      expect(platform, `alpha ${alpha}`).toBeDefined()
      expect(platform?.x, `alpha ${alpha}`).toBe(Math.round(echo.x))
    }
  })
})
