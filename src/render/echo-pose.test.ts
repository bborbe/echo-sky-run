// The ghost on an Echo is the Pip who left it: his pose, his side, his size. Its picture was found by the
// Echo's exact place, so it was lost as soon as a force moved the Echo.

import { beforeEach, describe, expect, it } from 'vitest'
import type { Echo } from '../echo/echo.ts'
import { createSim, stepSim, type SimInput, type SimState } from '../game/sim.ts'
import { parseLevel, type TileMap } from '../physics/tilemap.ts'
import { Juice, type StepFacts } from './juice.ts'
import { WorldPainter, type WorldState } from './world.ts'

const IDLE: SimInput = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false }

interface Img { readonly width: number; readonly height: number }

function makeContext(): { ctx: CanvasRenderingContext2D; draws: Img[] } {
  const draws: Img[] = []
  const target: Record<string, unknown> = { fillStyle: '', strokeStyle: '', font: '', globalAlpha: 1, drawImage: (img: Img): void => void draws.push(img) }
  const ctx = new Proxy(target, { get: (o, k) => (k in o ? o[k as string] : (): void => {}) })
  return { ctx: ctx as unknown as CanvasRenderingContext2D, draws }
}

beforeEach(() => {
  ;(globalThis as unknown as { document: unknown }).document = {
    createElement: () => ({ width: 0, height: 0, getContext: () => makeContext().ctx }),
  }
})

const WIND = parseLevel(['................', '....^^^^^^......', '....^^^^^^......', '....^^^^^^......', 'S..............F', '################'])
const FAN = parseLevel(['................', '..EEEEEEEEEEEE..', '..EEEEEEEEEEEE..', '..EEEEEEEEEEEE..', 'S..............F', '################'])
const CALM = parseLevel(['................', '................', '................', '................', 'S..............F', '################'])

/** Super Pip leaves an Echo in his fall, facing left; `frames` later it is drawn. */
function ghostAfter(map: TileMap, frames: number, move?: (echo: Echo) => void): { img: Img; echo: Echo; idle: Img } {
  const sim: SimState = createSim(map)
  const p = sim.player
  sim.power = 'super'
  p.h = 26
  p.x = 100
  p.y = 26
  p.grounded = false
  const juice = new Juice()
  stepSim(sim, { ...IDLE, echoPressed: true })
  const echo = sim.field.echoes[0]!
  juice.observe({
    inputDir: 0, grounded: false, wasGrounded: false, prevVy: 1, vx: 0, vy: 1, player: { x: p.x, y: p.y, w: 12, h: 26 }, stomps: [], died: false,
    deathBox: { x: 0, y: 0, w: 0, h: 0 }, deathSuper: false, bigHit: false, baronHit: false, echoPlaced: echo, echoRefused: false, blockHit: null,
    pose: 'fall', poseFrame: 0, facing: -1, superForm: true,
  } as unknown as StepFacts)
  for (let f = 0; f < frames; f++) stepSim(sim, IDLE)
  move?.(echo)
  const painter = new WorldPainter()
  const { ctx, draws } = makeContext()
  painter.draw(ctx, 320, 0, 0, {
    map: sim.map, player: p, prevX: p.x, prevY: p.y, echoes: sim.field.echoes, enemies: [], mushrooms: [], switches: sim.switches, nimbus: sim.nimbus,
    props: sim.props, frames: sim.frames, usedBlocks: sim.usedBlocks, tick: sim.frames, alpha: 1, power: 'super', invuln: 0, checkpointClaimed: false,
    respawnX: 0, pose: 'idle', poseFrame: 0, facing: 1, juice,
  } as unknown as WorldState)
  // The painter keeps one picture per pose, side and size, so the same picture is the same object.
  const ghost = (pose: string, facing: -1 | 1, superForm: boolean): Img =>
    (painter as unknown as { ghost: (pose: string, frame: number, facing: -1 | 1, superForm: boolean, flash: boolean) => Img }).ghost(pose, 0, facing, superForm, false)
  const own = ghost('fall', -1, true)
  const idle = ghost('idle', 1, false)
  const drawn = draws.filter((d) => d === own || d === idle)
  expect(drawn).toHaveLength(1)
  return { img: drawn[0]!, echo, idle }
}

describe('the ghost on an Echo that a force moves', () => {
  it.each([['an updraft', WIND], ['a fan', FAN]] as const)('keeps the pose, the side and the size of the Pip who left it, in %s', (_, map) => {
    const { img, idle, echo } = ghostAfter(map, 20)
    expect([echo.x, echo.y]).not.toEqual([90, 52])
    expect(img).not.toBe(idle)
  })

  it('has it on an Echo that stands still, as before', () => {
    const { img, idle } = ghostAfter(CALM, 20)
    expect(img).not.toBe(idle)
  })

  it('leaves a level without forces as it was: there the picture is found by its place alone', () => {
    const { img, idle } = ghostAfter(CALM, 20, (echo) => { echo.x += 3 })
    expect(img).toBe(idle)
  })
})
