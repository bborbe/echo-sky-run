// The per-room rewind: a full copy of the state at the last standing frame, the hold that turns
// time back, and the run's time that keeps going forward. Driven through the real stepSim.

import { describe, expect, it } from 'vitest'
import { TILE } from '../physics/constants.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { LEVEL_CATALOGUE } from '../levels/catalogue.ts'
import { TEST_ROOMS } from '../levels/test-rooms.ts'
import { simRulesFor } from '../levels/sim-rules.ts'
import type { EchoRoomRule } from './echo-rooms.ts'
import {
  REWIND_F,
  REWIND_HOLD_F,
  REWIND_STOP_F,
  createSim,
  runFrames,
  stepSim,
  type SimInput,
  type SimState,
} from './sim.ts'

const STILL: SimInput = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false }
const RIGHT: SimInput = { ...STILL, right: true }

function room(echoes: number | null, won: EchoRoomRule['won'] = []): EchoRoomRule {
  return { echoes, picture: 'stands', sign: { col: 1, row: 1 }, won }
}

function flatMap(width = 40, rows = 10, floorRow = 8): ReturnType<typeof parseLevel> {
  const grid = Array.from({ length: rows }, () => Array.from({ length: width }, () => '.'))
  for (let r = floorRow; r < rows; r++) for (let c = 0; c < width; c++) grid[r][c] = '#'
  for (let r = 0; r < rows; r++) {
    grid[r][0] = '#'
    grid[r][width - 1] = '#'
  }
  grid[floorRow - 1][3] = 'S'
  grid[floorRow - 1][width - 3] = 'F'
  return parseLevel(grid.map((r) => r.join('')))
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** A frame of input with an Echo hold count. */
function inp(over: Partial<SimInput> = {}, heldF = 0): SimInput {
  return { ...STILL, ...over, echoHeldF: heldF }
}

/** Hold the Echo key from a fresh press for `frames` frames (the first frame is the press). */
function hold(frames: number, extra: Partial<SimInput> = {}): SimInput[] {
  const out: SimInput[] = []
  for (let f = 1; f <= frames; f++) out.push(inp({ ...extra, ...(f === 1 ? { echoPressed: true } : {}) }, f))
  return out
}

/** Jump, tap Echo on frame 7, and land; returns the inputs used. */
function jumpPlace(): SimInput[] {
  const out: SimInput[] = [inp({ jump: true, jumpPressed: true })]
  for (let i = 1; i <= 6; i++) out.push(inp({ jump: true }))
  out.push(inp({ jump: true, echoPressed: true }, 1))
  return out
}

const EXCLUDED = new Set([
  'deaths',
  'lastDeath',
  'signSeen',
  'hintSeen',
  'secretSwitchTouched',
  'rewindCount',
  'rewoundF',
  'rewindStack',
  'lastStand',
  'rewindHoldF',
  'rewindPhase',
  'rewindPhaseF',
  'rewindChain',
  'rewindArmed',
  'rewindOff',
  'echoRelightF',
  'solidBoxes',
  'gateBoxes',
  'platforms',
  'supports',
  'warpSolids',
  'warpWalls',
  'pistonHeads',
  'treadScratch',
  'propScratch',
  'pistonHeadScratch',
  'stomped',
  'boss',
  'map',
  'rules',
  'assists',
])

function plain(value: unknown): unknown {
  if (value === null || typeof value !== 'object') return value
  if (Array.isArray(value)) return value.map(plain)
  if (value instanceof Set) return { set: [...value].map(plain) }
  const out: Record<string, unknown> = {}
  for (const key of Object.keys(value as Record<string, unknown>).sort()) {
    const item = (value as Record<string, unknown>)[key]
    if (typeof item === 'function') continue
    out[key] = plain(item)
  }
  return out
}

/** Everything the rewind must turn back, for comparison. */
function stateOf(sim: SimState): string {
  const out: Record<string, unknown> = {}
  for (const key of Object.keys(sim as unknown as Record<string, unknown>).sort()) {
    if (EXCLUDED.has(key)) continue
    out[key] = plain((sim as unknown as Record<string, unknown>)[key])
  }
  return JSON.stringify(out)
}

describe('test 1: the copy is complete and the rewind restores it exactly', () => {
  const declaring = [
    ...LEVEL_CATALOGUE.filter((level) => level.echoRooms !== undefined).map((level) => ({ id: level.id, rows: level.rows })),
    ...TEST_ROOMS.filter((room) => room.echoRooms !== undefined).map((room) => ({ id: room.id, rows: room.rows })),
  ]

  it('finds the levels that declare echoRooms', () => {
    expect(declaring.map((entry) => entry.id)).toContain('test-echo-rooms')
  })

  for (const entry of declaring) {
    it(`${entry.id}: after a rewind the same further keys match a run that never left the Echo`, () => {
      const rules = simRulesFor(entry.id)
      const map = parseLevel(entry.rows)
      for (const seed of [1, 2, 3]) {
        const rand = mulberry32(seed)
        const sim = createSim(map, undefined, rules)
        const prefix: SimInput[] = []
        for (let i = 0; i < 5; i++) prefix.push(STILL)
        const lastStandFrame = prefix.length - 1
        prefix.push(...jumpPlace())
        // Play on after the Echo is left: a few keys, no Echo press, key released.
        for (let i = 0; i < 8; i++) prefix.push(RIGHT)
        const placementFrame = 5 + jumpPlace().length - 1
        for (const input of prefix) stepSim(sim, input)
        expect(sim.rewindStack.length, 'the Echo left a copy').toBeGreaterThan(0)
        expect(sim.echoesLeft).toBe(0)
        // Hold the key through rewind and stop, then let go.
        const held = hold(REWIND_HOLD_F + REWIND_F + REWIND_STOP_F - 1)
        for (const input of held) stepSim(sim, input)
        expect(sim.rewindCount, 'one rewind').toBe(1)
        expect(sim.rewindPhase, 'the stop is over').toBe(0)
        expect(sim.frames).toBe(lastStandFrame + 1)
        // The reference run never pressed Echo: it plays the prefix up to the last standing frame,
        // then the same further keys as the rewound run.
        const reference = createSim(map, undefined, rules)
        for (const input of prefix.slice(0, lastStandFrame + 1)) stepSim(reference, { ...input, echoPressed: false })
        const further: SimInput[] = []
        for (let i = 0; i < 40; i++) {
          further.push(
            inp({
              left: rand() < 0.25,
              right: rand() < 0.7,
              jump: rand() < 0.5,
              jumpPressed: rand() < 0.3,
              sprint: rand() < 0.5,
            }),
          )
        }
        for (let i = 0; i < further.length; i++) {
          stepSim(sim, further[i]!)
          stepSim(reference, further[i]!)
          expect(stateOf(sim), `${entry.id} seed ${seed} frame ${i} after placement ${placementFrame}`).toBe(stateOf(reference))
        }
      }
    })
  }
})

describe('test 1b: a room with a coin, a block, a switch, a door, an enemy and cargo', () => {
  it('restores every nested field, not only the player and the Echo field', () => {
    const rows = [
      '....................',
      '....................',
      '....................',
      '....................',
      '....................',
      '....................',
      '....................',
      '....................',
      '..Ss.c.gD.........F.',
      '####################',
    ]
    const map = parseLevel(rows)
    const cargo = [{ look: 'pallet' as const, col: 11, row: 8, cols: 2, rows: 1, path: { axis: 'x' as const, tiles: 1, speed: 1, holdF: 20 } }]
    const rules = {
      cargo,
      echoRooms: [room(1, [{ col: 0, row: 0, cols: 20, rows: 10 }])],
    } as const
    const sim = createSim(map, undefined, rules)
    const prefix: SimInput[] = []
    for (let i = 0; i < 3; i++) prefix.push(STILL)
    for (let i = 0; i < 10; i++) prefix.push(RIGHT)
    for (let i = 0; i < 20; i++) prefix.push(STILL)
    const lastStandFrame = prefix.length - 1
    prefix.push(...jumpPlace())
    for (let i = 0; i < 40; i++) prefix.push(RIGHT)
    for (const input of prefix) stepSim(sim, input)
    expect(sim.rewindStack.length).toBe(1)
    for (const input of hold(REWIND_HOLD_F + REWIND_F + REWIND_STOP_F - 1)) stepSim(sim, input)
    expect(sim.rewindCount).toBe(1)
    expect(sim.rewindPhase).toBe(0)
    const reference = createSim(map, undefined, rules)
    for (const input of prefix.slice(0, lastStandFrame + 1)) stepSim(reference, { ...input, echoPressed: false })
    for (let i = 0; i < 20; i++) {
      stepSim(sim, RIGHT)
      stepSim(reference, RIGHT)
      expect(stateOf(sim), `frame ${i}`).toBe(stateOf(reference))
    }
  })
})

describe('test 2: the hold, the tap and the press that left the Echo', () => {
  const map = flatMap()
  const rules = { echoRooms: [room(1, [{ col: 0, row: 0, cols: 40, rows: 10 }])] } as const

  function spent(): SimState {
    const sim = createSim(map, undefined, rules)
    for (let i = 0; i < 5; i++) stepSim(sim, STILL)
    for (const input of jumpPlace()) stepSim(sim, input)
    expect(sim.echoesLeft).toBe(0)
    expect(sim.rewindStack.length).toBe(1)
    return sim
  }

  it('a tap does nothing and a hold one frame too short does nothing', () => {
    const tap = spent()
    stepSim(tap, inp({ echoPressed: true }, 1))
    stepSim(tap, inp({}, 0))
    for (let i = 0; i < 5; i++) stepSim(tap, STILL)
    expect(tap.rewindCount).toBe(0)
    expect(tap.rewindHoldF).toBe(0)

    const short = spent()
    for (const input of hold(REWIND_HOLD_F - 1)) stepSim(short, input)
    expect(short.rewindCount).toBe(0)
    expect(short.rewindHoldF).toBe(REWIND_HOLD_F - 1)
    stepSim(short, inp({}, 0))
    expect(short.rewindHoldF).toBe(0)
    expect(short.rewindCount).toBe(0)
  })

  it('the hold that left the Echo never rewinds', () => {
    const sim = createSim(map, undefined, rules)
    for (let i = 0; i < 5; i++) stepSim(sim, STILL)
    const inputs = jumpPlace()
    for (const input of inputs) stepSim(sim, input)
    // Keep the same key held for a long time: no release, no new press.
    for (let f = 2; f <= 120; f++) stepSim(sim, inp({}, f))
    expect(sim.rewindCount).toBe(0)
    expect(sim.rewindHoldF).toBe(0)
  })

  it('after a rewind the held key leaves no Echo; a new press does', () => {
    const sim = spent()
    for (const input of hold(REWIND_HOLD_F + REWIND_F + REWIND_STOP_F - 1)) stepSim(sim, input)
    expect(sim.rewindCount).toBe(1)
    expect(sim.rewindPhase).toBe(0)
    expect(sim.echoesLeft).toBe(1)
    expect(sim.field.echoes).toHaveLength(0)
    // Keep holding: the key is down, but no press edge, so nothing is left and nothing rewinds further.
    for (let f = 1; f <= 10; f++) stepSim(sim, inp({ jump: true }, 200 + f))
    expect(sim.echoesLeft).toBe(1)
    expect(sim.field.echoes).toHaveLength(0)
    expect(sim.rewindCount).toBe(1)
    // Release, jump and press again: now the Echo is left again.
    stepSim(sim, inp({}, 0))
    const again = jumpPlace()
    for (const input of again) stepSim(sim, input)
    expect(sim.echoesLeft).toBe(0)
    expect(sim.field.echoes).toHaveLength(1)
  })
})

describe('test 4: from the air over the pit the rewind puts Pip back on solid ground', () => {
  it('rewinds from a fall over a deep pit and leaves Pip alive', () => {
    const cols = 32
    const rows = 44
    const floor = 5
    const grid = Array.from({ length: rows }, () => Array.from({ length: cols }, () => '.'))
    for (let c = 1; c <= 20; c++) grid[floor][c] = '#'
    for (let c = 29; c <= cols - 2; c++) grid[floor][c] = '#'
    for (let r = 0; r < rows; r++) {
      grid[r][0] = '#'
      grid[r][cols - 1] = '#'
    }
    grid[floor - 1][3] = 'S'
    grid[floor - 1][cols - 2] = 'F'
    const map = parseLevel(grid.map((r) => r.join('')))
    const rules = { echoRooms: [room(1, [{ col: 0, row: 0, cols: cols, rows }])] } as const
    const sim = createSim(map, undefined, rules)
    for (let i = 0; i < 5; i++) stepSim(sim, STILL)
    // Run to the lip, jump, leave the Echo over the pit and fall.
    let guard = 0
    while (sim.player.x < 17 * TILE && guard++ < 300) stepSim(sim, { ...RIGHT, sprint: true })
    stepSim(sim, { ...RIGHT, sprint: true, jump: true, jumpPressed: true })
    for (let i = 1; i <= 6; i++) stepSim(sim, { ...RIGHT, sprint: true, jump: true })
    stepSim(sim, inp({ ...RIGHT, sprint: true, jump: true, echoPressed: true }, 1))
    expect(sim.echoesLeft).toBe(0)
    expect(sim.field.echoes).toHaveLength(1)
    stepSim(sim, inp({ right: true }, 0))
    // Hold the Echo key while falling: the rewind brings him back to the lip, still alive.
    for (const input of hold(REWIND_HOLD_F + 2, { right: true })) stepSim(sim, input)
    expect(sim.rewindCount).toBe(1)
    expect(sim.deaths).toBe(0)
    // Let go and wait: he stands on solid ground and nothing kills him.
    for (let i = 0; i < 60; i++) stepSim(sim, STILL)
    expect(sim.deaths).toBe(0)
    expect(sim.player.grounded).toBe(true)
    expect(sim.player.y + sim.player.h).toBeLessThanOrEqual(floor * TILE + 0.01)
    expect(sim.player.x).toBeLessThan(20 * TILE)
  })
})

describe('test 8: no automatic restart in an echoRooms level; echoLimit unchanged', () => {
  it('waits for ever with no Echoes left and never restarts', () => {
    const map = flatMap()
    const rules = { echoRooms: [room(1)] } as const
    const sim = createSim(map, undefined, rules)
    for (let i = 0; i < 5; i++) stepSim(sim, STILL)
    for (const input of jumpPlace()) stepSim(sim, input)
    for (let i = 0; i < 1200; i++) stepSim(sim, STILL)
    expect(sim.roomRestarts).toBe(0)
    expect(sim.deaths).toBe(0)
    expect(sim.echoesLeft).toBe(0)
  })

  it('the test room too: standing spent in room 1 never restarts', () => {
    const meta = TEST_ROOMS.find((r) => r.id === 'test-echo-rooms')!
    const rules = simRulesFor(meta.id)
    const sim = createSim(parseLevel(meta.rows), undefined, rules)
    for (let i = 0; i < 5; i++) stepSim(sim, STILL)
    let guard = 0
    while (sim.echoRoom === 0 && guard++ < 400) stepSim(sim, { ...RIGHT, sprint: true })
    expect(sim.echoRoom).toBe(1)
    for (const input of jumpPlace()) stepSim(sim, input)
    expect(sim.echoesLeft).toBe(0)
    for (let i = 0; i < 600; i++) stepSim(sim, STILL)
    expect(sim.roomRestarts).toBe(0)
    expect(sim.deaths).toBe(0)
  })

  it('the run time never goes down and counts rewind and stop', () => {
    const map = flatMap()
    const rules = { echoRooms: [room(1)] } as const
    const sim = createSim(map, undefined, rules)
    for (let i = 0; i < 5; i++) stepSim(sim, STILL)
    for (const input of jumpPlace()) stepSim(sim, input)
    let last = runFrames(sim)
    for (const input of hold(REWIND_HOLD_F + REWIND_F + REWIND_STOP_F - 1)) {
      stepSim(sim, input)
      expect(runFrames(sim)).toBeGreaterThanOrEqual(last)
      last = runFrames(sim)
    }
    expect(sim.rewindCount).toBe(1)
    expect(runFrames(sim)).toBe(sim.frames + sim.rewoundF)
  })
})
