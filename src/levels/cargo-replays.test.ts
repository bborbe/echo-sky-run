import { beforeEach, describe, expect, it } from 'vitest'
import { buildGhostTrace } from '../game/ghost.ts'
import { createPreviewRunner } from '../game/preview-run.ts'
import { createSim, stepSim, type SimInput } from '../game/sim.ts'
import { NO_INPUT } from '../physics/player.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { Juice } from '../render/juice.ts'
import { previewSource, previewSourceForRows, worldStateOf } from '../render/preview.ts'
import { WorldPainter } from '../render/world.ts'
import { LEVEL_CATALOGUE, type LevelEntry } from './catalogue.ts'
import { verifyChallenge } from './challenge.ts'
import { flagRules } from './level-rules.ts'
import { stretchPlan } from './medal-ghosts.ts'
import { recordRun } from './record.ts'
import { encodeInputs } from './replay-format.ts'
import { replayLocked } from './replay-lock.ts'
import { simRulesFor } from './sim-rules.ts'
import { CARGO, LEVEL_ROWS } from './test/test-rising.level.ts'

// A run over moving cargo, handed to everything that plays a run again: the share check, the ghosts, the
// recorder and the previews. Each builds its own sim, and only one with the level's rules repeats it.

const ID = 'test-rising'
const MAP = parseLevel(LEVEL_ROWS)

/** A finished run of the room: a slow Echo from a stand, under the container, and on to the flag. */
function finishedRun(): { inputs: SimInput[]; frames: number; x: number } {
  const sim = createSim(MAP, undefined, simRulesFor(ID))
  const inputs: SimInput[] = []
  const press = (keys: Partial<SimInput>): void => {
    const input = { ...NO_INPUT, echoPressed: false, ...keys }
    inputs.push(input)
    stepSim(sim, input)
  }
  // To the bollard by letting go early enough to slide in, then wait for the container to land.
  while (sim.player.x < 160) press({ right: true })
  while (sim.player.vx > 0) press({})
  const jump = 372 + 16
  while (sim.frames < jump) press({})
  for (let t = 0; t < 400 && !sim.goalReached; t++) {
    press({ right: t <= 22 || t >= 147 || !sim.player.grounded, jump: t <= 22, jumpPressed: t === 0, echoPressed: t === 22 })
  }
  expect(sim.deaths).toBe(0)
  expect(sim.goalReached).toBe(true)
  return { inputs, frames: sim.frames, x: sim.player.x }
}

describe('a run over cargo, played again', () => {
  const run = finishedRun()

  it('is accepted as a shared challenge', () => {
    const challenge = { level: ID, frames: run.frames, inputs: encodeInputs(run.inputs) }
    expect(verifyChallenge(challenge, MAP, ID)).toEqual({ ok: true })
    expect(verifyChallenge({ ...challenge, frames: run.frames - 1 }, MAP, ID).ok).toBe(false)
  })

  it('gives a ghost, a medal plan and a recording that end where the run did', () => {
    const rules = simRulesFor(ID)
    expect(buildGhostTrace(MAP, run.inputs, rules).frames.at(-1)?.x).toBe(run.x)
    // Cut at the frame the flag is touched, which only a sim with the cargo reaches.
    const idle = Array.from({ length: 50 }, () => ({ ...NO_INPUT, echoPressed: false }))
    expect(stretchPlan(MAP, [...run.inputs, ...idle], 0, () => simRulesFor(ID))).toHaveLength(run.frames)
    for (const lock of [replayLocked(MAP, run.inputs, [], rules), recordRun(MAP, run.inputs, [], rules)]) {
      expect(lock.finish).toMatchObject({ x: run.x, deaths: 0 })
      expect(lock.frames).toBe(run.frames)
    }
  })

  it('is previewed with its cargo, moving', () => {
    const level = { ...LEVEL_CATALOGUE[0], id: ID, rows: LEVEL_ROWS, cargo: CARGO, echoMomentum: true } as LevelEntry
    expect(previewSource(level).state.cargo).toHaveLength(1)
    expect(previewSourceForRows(LEVEL_ROWS, simRulesFor(ID)).state.cargo).toHaveLength(1)
    const runner = createPreviewRunner(() => null, simRulesFor)
    runner.focus(level)
    const { sim } = runner.current()!
    const y = sim.cargo.cargo[0].y
    for (let f = 0; f < 60; f++) runner.step()
    expect(worldStateOf(sim, 0, 0).cargo?.[0].y).toBeLessThan(y)
  })

  it('every level’s live preview runs under its own rules, without its boss', () => {
    for (const level of LEVEL_CATALOGUE) {
      const runner = createPreviewRunner(() => null, simRulesFor)
      runner.focus(level)
      const sim = runner.current()!.sim
      expect(sim.rules, level.id).toEqual(flagRules(level))
      expect(sim.boss, level.id).toBeNull()
    }
  })
})

describe('cargo on screen', () => {
  const drawn: { x: number; y: number }[] = []
  beforeEach(() => {
    const context = (record: boolean): unknown =>
      new Proxy({} as Record<string, unknown>, {
        get: (object, key) => {
          if (key in object) return object[key as string]
          if (key === 'createImageData') return (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) })
          if (key === 'drawImage' && record) return (_image: unknown, x: number, y: number) => void drawn.push({ x, y })
          return () => {}
        },
        set: (object, key, value) => ((object[key as string] = value), true),
      })
    ;(globalThis as unknown as { document: unknown }).document = {
      createElement: () => ({ width: 0, height: 0, getContext: () => context(false) }),
    }
    screen = context(true) as CanvasRenderingContext2D
  })
  let screen: CanvasRenderingContext2D

  function drawAt(alpha: number, cargoAlpha?: number): string {
    const sim = createSim(MAP, undefined, simRulesFor(ID))
    // Mid-lift, so its last two places are four pixels apart.
    for (let f = 0; f < 60; f++) stepSim(sim, { ...NO_INPUT, echoPressed: false })
    drawn.length = 0
    const state = { ...worldStateOf(sim, sim.player.x, sim.player.y), juice: new Juice(), alpha, cargoAlpha }
    new WorldPainter().draw(screen, 400, 0, 0, state)
    return JSON.stringify(drawn)
  }

  it('is drawn between its last two places while the world runs', () => {
    expect(drawAt(0.1)).not.toBe(drawAt(0.9))
  })

  it('rests where it is while the world is held: hit-stop and the flag do not make it shiver', () => {
    expect(drawAt(0.1, 1)).toBe(drawAt(0.9, 1))
  })
})
