import { describe, expect, it } from 'vitest'
import { RECIPES } from '../audio/recipes.ts'
import { WORLD2_MELODY } from '../audio/score.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { TILE } from '../physics/constants.ts'
import type { CargoSpec } from './cargo.ts'
import { BUOY_NOTES, HarbourWatch, SIGNAL_EARSHOT_PX, buoyNote, signalLitF, type HarbourParts } from './harbour-watch.ts'
import { createSim, stepSim, type SimInput, type SimState } from './sim.ts'

const IDLE: SimInput = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false }
const RIGHT: SimInput = { ...IDLE, right: true }
const LEFT: SimInput = { ...IDLE, left: true }

/** A pier, open water with sand under it, and a far bank out of reach. */
const ROWS = [
  '#..........................................F#',
  '#...........................................#',
  '#...........................................#',
  '#.S.........................................#',
  '############................................#',
  '#..........#................................#',
  '#..........#................................#',
  '#############################################',
]
const PARTS: HarbourParts = { buoys: { cols: [14, 17, 20, 23], waterY: 100 }, shallows: [{ fromCol: 12, toCol: 43, row: 7 }] }
const RULES = { momentumEcho: true, echoByRunKey: true }

interface Heard {
  readonly rang: { frame: number; note: number }[]
  readonly splashes: number[]
}

function play(sim: SimState, watch: HarbourWatch | null, inputs: readonly SimInput[]): Heard {
  const heard: Heard = { rang: [], splashes: [] }
  for (const input of inputs) {
    stepSim(sim, input)
    watch?.step(sim)
    if (watch === null) continue
    if (watch.rang !== null) heard.rang.push({ frame: sim.frames, note: watch.rang })
    if (watch.splashed) heard.splashes.push(sim.frames)
  }
  return heard
}

const times = (n: number, input: SimInput): SimInput[] => Array.from({ length: n }, () => input)

/** Sprint off the pier, leave an Echo with the run key held, and ride it. */
function ride(sim: SimState): SimInput[] {
  const inputs: SimInput[] = []
  const probe = createSim(sim.map, undefined, RULES)
  const run = { ...RIGHT, sprint: true }
  while (probe.player.x < 11.5 * TILE) {
    inputs.push(run)
    stepSim(probe, run)
  }
  inputs.push({ ...run, jump: true, jumpPressed: true }, ...times(15, { ...run, jump: true }), { ...run, echoPressed: true }, ...times(90, IDLE))
  return inputs
}

describe('the bell buoys', () => {
  it('ring in the key of the harbour’s track, up from its home note', () => {
    const midi = (freq: number): number => Math.round(69 + 12 * Math.log2(freq / 440))
    const scale = new Set(WORLD2_MELODY.flat().flatMap(([note]) => (note === null ? [] : [note % 12])))
    const rows = (first: number): number[] => BUOY_NOTES.map((up) => (first + up) % 12)
    const first = midi(RECIPES.buoy[0].freq)
    expect(first % 12).toBe(midi(392) % 12)
    expect(rows(first).filter((note) => !scale.has(note))).toEqual([])
    // Two semitones lower, the key of World 1's loop, the first and last bell clash with the tune.
    expect(rows(first - 2).filter((note) => !scale.has(note))).toHaveLength(2)
  })

  it('ring one after the other as he rides past, each one note higher', () => {
    const sim = createSim(parseLevel(ROWS), undefined, RULES)
    const watch = new HarbourWatch(PARTS, sim)
    const { rang } = play(sim, watch, ride(sim))
    expect(sim.deaths).toBe(0)
    expect(rang.map((r) => r.note)).toEqual(BUOY_NOTES.slice(0, 4))
    for (let i = 1; i < rang.length; i++) expect(rang[i].frame).toBeGreaterThan(rang[i - 1].frame)
    expect(watch.rungAt).toEqual(rang.map((r) => r.frame))
  })

  it('go on up past the scale: every note is over the one before', () => {
    for (let n = 1; n < 14; n++) expect(buoyNote(n)).toBeGreaterThan(buoyNote(n - 1))
    expect(BUOY_NOTES.map((_, n) => buoyNote(n))).toEqual(BUOY_NOTES)
  })

  it('ring for the Echo too, when it sails on without him', () => {
    const sim = createSim(parseLevel(ROWS), undefined, RULES)
    const watch = new HarbourWatch(PARTS, sim)
    // He leaves it at a sprint and turns back in the air, so only the Echo gets to the last buoys.
    const { rang } = play(sim, watch, [...ride(sim).slice(0, -90), ...times(100, LEFT)])
    expect(rang).toHaveLength(4)
    expect(sim.player.x).toBeLessThan(23 * TILE)
  })

  it('fall silent for a new try once he is back on the pier, and after a death', () => {
    const sim = createSim(parseLevel(ROWS), undefined, RULES)
    const watch = new HarbourWatch(PARTS, sim)
    play(sim, watch, ride(sim))
    sim.field.echoes.length = 0
    sim.player.x = 5 * TILE
    sim.player.y = 4 * TILE - sim.player.h
    sim.player.vx = 0
    play(sim, watch, times(4, IDLE))
    expect(watch.rungAt).toEqual([-1, -1, -1, -1])

    const again = createSim(parseLevel(ROWS), undefined, RULES)
    const second = new HarbourWatch(PARTS, again)
    play(again, second, ride(again))
    again.deaths += 1
    play(again, second, [IDLE])
    expect(second.rungAt).toEqual([-1, -1, -1, -1])
  })

  it('never change a run: with them and without, every frame is the same', () => {
    const watched = createSim(parseLevel(ROWS), undefined, RULES)
    const alone = createSim(parseLevel(ROWS), undefined, RULES)
    const watch = new HarbourWatch(PARTS, watched)
    for (const input of ride(watched)) {
      stepSim(watched, input)
      watch.step(watched)
      stepSim(alone, input)
      expect(watched.player).toEqual(alone.player)
      expect(watched.field).toEqual(alone.field)
    }
    expect(watch.rungAt.every((f) => f >= 0)).toBe(true)
  })
})

describe('the shallows', () => {
  it('splash once when he falls into them, and hold him wading while he stands there', () => {
    const sim = createSim(parseLevel(ROWS), undefined, RULES)
    const watch = new HarbourWatch(PARTS, sim)
    play(sim, watch, times(30, RIGHT))
    expect(watch.wading).toBe(false)
    const { splashes } = play(sim, watch, times(200, RIGHT))
    expect(splashes).toHaveLength(1)
    expect(watch.wading).toBe(true)
  })

  it('are only where the level draws them', () => {
    const sim = createSim(parseLevel(ROWS), undefined, RULES)
    const watch = new HarbourWatch({}, sim)
    const { rang, splashes } = play(sim, watch, times(230, RIGHT))
    expect(sim.player.y + sim.player.h).toBe(7 * TILE)
    expect([rang, splashes, watch.wading]).toEqual([[], [], false])
  })
})

describe('a cargo signal', () => {
  /** Waits 30 frames, goes up in 8, stands for 20 and comes down in 8. */
  const LIFT: CargoSpec = { look: 'pallet', col: 5, row: 4, cols: 3, rows: 1, path: { axis: 'y', tiles: -2, speed: 4, holdF: 30, farHoldF: 20 } }
  const rules = { ...RULES, cargo: [LIFT] }

  /** The frames it rings on and the frames it is lit on, over two rounds of the lift. */
  function heard(parts: HarbourParts, x = 2 * TILE): { rings: number[]; lit: number[] } {
    const sim = createSim(parseLevel(ROWS), undefined, rules)
    sim.player.x = x
    const watch = new HarbourWatch(parts, sim)
    const [rings, lit]: [number[], number[]] = [[], []]
    for (let f = 0; f < 132; f++) {
      stepSim(sim, IDLE)
      watch.step(sim)
      if (watch.signalled) rings.push(sim.frames)
      if (signalLitF(parts.signals![0], sim.cargo.cargo, sim.frames) >= 0) lit.push(sim.frames)
    }
    return { rings, lit }
  }
  const frames = (from: number, n: number): number[] => Array.from({ length: n }, (_, i) => from + i)

  it('rings once as the cargo arrives and stays lit for as long as it stands there', () => {
    expect(heard({ signals: [{ cargo: 0, col: 9, row: 0 }] })).toEqual({ rings: [38, 104], lit: [...frames(38, 20), ...frames(104, 20)] })
  })

  it('can light up later than the arrival, and then goes out with the cargo all the same', () => {
    expect(heard({ signals: [{ cargo: 0, col: 9, row: 0, afterF: 12 }] })).toEqual({ rings: [50, 116], lit: [...frames(50, 8), ...frames(116, 8)] })
  })

  it('is not heard from further away than the picture', () => {
    const col = (2 * TILE + SIGNAL_EARSHOT_PX) / TILE + 1
    expect(heard({ signals: [{ cargo: 0, col, row: 0 }] }).rings).toEqual([])
  })
})
