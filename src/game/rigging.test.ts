import { describe, expect, it } from 'vitest'
import { LEVEL_ROWS as ROOM_ROWS } from '../levels/test/test-rigging.level.ts'
import { JUMP_OFF_VX, TILE } from '../physics/constants.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { DEFAULT_BINDINGS } from '../ui/bindings.ts'
import { PAD, padCodes, type PadSnapshot } from '../ui/gamepad.ts'
import { pressKey, readLevelInput, releaseKey, type KeyEdge } from '../ui/level-input.ts'
import { cloneSim, solve, stateKey } from '../toolkit/reachability.ts'
import { createSim, stepSim, type SimInput, type SimState } from './sim.ts'

// Climbable rope-net rigging (tile R), driven through the real fixed step with real inputs. Nothing
// here hand-sets a velocity or `grounded`: every position comes from pressing keys.

const IDLE: SimInput = {
  left: false,
  right: false,
  jump: false,
  jumpPressed: false,
  sprint: false,
  echoPressed: false,
  up: false,
  down: false,
}

function step(sim: SimState, input: Partial<SimInput> = {}): void {
  stepSim(sim, { ...IDLE, ...input })
}

function press(sim: SimState, input: Partial<SimInput>, frames: number): void {
  for (let i = 0; i < frames; i++) step(sim, input)
}

/** Hold right until Pip's box overlaps the net column at `col` (or the frame budget runs out). */
function walkToColumn(sim: SimState, col: number, extra: Partial<SimInput> = {}): void {
  for (let i = 0; i < 240 && sim.player.x + 12 <= col * TILE + 2; i++) step(sim, { right: true, ...extra })
}

// One net column (col 5, rows 1..4) standing on the floor at row 5. Spawn at col 2.
const NET = parseLevel([
  '.........F',
  '.....R....',
  '.....R....',
  '.....R....',
  '..S..R....',
  '##########',
])

// A two-tile-wide net (cols 4..5, rows 1..4) on the same floor.
const WIDE = parseLevel([
  '.........F',
  '....RR....',
  '....RR....',
  '....RR....',
  '..S.RR....',
  '##########',
])

// A hanging net: its bottom cell (row 3) ends at y = 64, two tiles above the floor at row 6.
const HANGING = parseLevel([
  '.........F',
  '.....R....',
  '.....R....',
  '.....R....',
  '..........',
  '..S.......',
  '##########',
])

// A net whose top (row 1, top edge y = 16) is level with a deck at row 1 beside it.
const TOP_DECK = parseLevel([
  '.........F',
  '.....R####',
  '.....R....',
  '.....R....',
  '..S..R....',
  '##########',
])

// A net with a Gear-Goomba on the floor to its right, walking left into the column a moment later.
const GUARDED = parseLevel([
  '...........F',
  '.....R......',
  '.....R......',
  '.....R......',
  '..S..R...g..',
  '############',
])

/** Grab the NET column from the floor and return the sim, still holding on. */
function grabbed(map = NET): SimState {
  const sim = createSim(map)
  press(sim, {}, 4)
  walkToColumn(sim, 5)
  step(sim, { up: true })
  expect(sim.player.climb, 'pressing up in front of the net grabs it').toBe(true)
  return sim
}

describe('rigging: grabbing and holding on', () => {
  it('grabs when up is pressed in front of the net, and gravity stops while holding on', () => {
    const sim = grabbed()
    const y = sim.player.y
    expect(sim.player.grounded).toBe(false)
    // Holding on with no vertical input: no gravity, no drift.
    press(sim, {}, 30)
    expect(sim.player.climb).toBe(true)
    expect(sim.player.y).toBe(y)
    expect(sim.player.vy).toBe(0)
  })

  it('does not grab when running past the net without up', () => {
    const sim = createSim(NET)
    press(sim, {}, 4)
    let grabbed = false
    for (let i = 0; i < 80; i++) {
      step(sim, { right: true })
      if (sim.player.climb) grabbed = true
    }
    expect(grabbed).toBe(false)
    expect(sim.player.x).toBeGreaterThan(6 * TILE)
  })

  it('does not grab when jumping past the net without up', () => {
    const sim = createSim(NET)
    press(sim, {}, 4)
    walkToColumn(sim, 4)
    let grabbed = false
    step(sim, { right: true, jump: true, jumpPressed: true })
    for (let i = 0; i < 60; i++) {
      step(sim, { right: true, jump: i < 14 })
      if (sim.player.climb) grabbed = true
    }
    expect(grabbed).toBe(false)
  })

  it('climbs up and back down the net', () => {
    const sim = grabbed()
    const startFeet = sim.player.y + sim.player.h
    press(sim, { up: true }, 10)
    expect(sim.player.climb).toBe(true)
    expect(startFeet - (sim.player.y + sim.player.h)).toBeCloseTo(12.5, 5)
    press(sim, { down: true }, 5)
    expect(sim.player.climb).toBe(true)
    expect(startFeet - (sim.player.y + sim.player.h)).toBeCloseTo(6.25, 5)
  })

  it('slides sideways while the net is wide enough, and stays on it when it is one tile wide', () => {
    const wide = createSim(WIDE)
    press(wide, {}, 4)
    walkToColumn(wide, 4)
    step(wide, { up: true })
    expect(wide.player.climb).toBe(true)
    const x0 = wide.player.x
    press(wide, { right: true }, 10)
    expect(wide.player.climb).toBe(true)
    expect(wide.player.x).toBeGreaterThan(x0 + 8)
    const x1 = wide.player.x
    press(wide, { left: true }, 5)
    expect(wide.player.x).toBeLessThan(x1 - 4)
    expect(wide.player.climb).toBe(true)

    const narrow = grabbed()
    const nx0 = narrow.player.x
    press(narrow, { right: true }, 20)
    expect(narrow.player.climb).toBe(true)
    // The 16 px net holds a 12 px box: at most 4 px of slide, never off the column.
    expect(narrow.player.x - nx0).toBeLessThanOrEqual(4 + 1e-9)
    expect(narrow.player.x).toBeGreaterThanOrEqual(5 * TILE)
    expect(narrow.player.x + 12).toBeLessThanOrEqual(6 * TILE)
  })
})

describe('rigging: leaving the net', () => {
  it('jumps off in the held direction', () => {
    const sim = grabbed()
    press(sim, { up: true }, 8)
    step(sim, { right: true, jump: true, jumpPressed: true })
    expect(sim.player.climb).toBe(false)
    expect(sim.player.vy).toBeLessThan(0)
    expect(sim.player.vx).toBeGreaterThanOrEqual(JUMP_OFF_VX)
    // The jump carries him right, off the net, and he lands on the floor to its right.
    for (let i = 0; i < 60 && !sim.player.grounded; i++) step(sim, { right: true })
    expect(sim.player.grounded).toBe(true)
    expect(sim.player.climb).toBe(false)
    expect(sim.player.x).toBeGreaterThan(6 * TILE)
  })

  it('does not re-grab on a jump off while up is still held', () => {
    const sim = grabbed()
    press(sim, { up: true }, 10)
    // A tapped jump straight up with Space while ArrowUp (up) is still held: he rises and falls
    // inside the net column, and the lock keeps him off it until he lands on the floor.
    step(sim, { up: true, jump: true, jumpPressed: true })
    expect(sim.player.climb).toBe(false)
    let regrabbed = false
    for (let i = 0; i < 80 && !sim.player.grounded; i++) {
      step(sim, { up: true })
      if (sim.player.climb) regrabbed = true
    }
    expect(sim.player.grounded).toBe(true)
    expect(regrabbed).toBe(false)
  })

  it('drops straight off with down plus jump, with no upward kick', () => {
    const sim = grabbed()
    press(sim, { up: true }, 20)
    const y = sim.player.y
    step(sim, { down: true, jump: true, jumpPressed: true })
    expect(sim.player.climb).toBe(false)
    expect(sim.player.vy).toBeGreaterThanOrEqual(0)
    press(sim, { down: true }, 10)
    expect(sim.player.y).toBeGreaterThan(y)
  })

  it('drops off when climbed past the bottom of a hanging net', () => {
    const sim = createSim(HANGING)
    press(sim, {}, 4)
    walkToColumn(sim, 5)
    // Jump up into the hanging net with up held: the leap grabs it mid-air.
    step(sim, { right: true, up: true, jump: true, jumpPressed: true })
    for (let i = 0; i < 40 && !sim.player.climb; i++) step(sim, { right: true, up: true, jump: true })
    expect(sim.player.climb).toBe(true)
    // Climb down until the net ends, then fall: released in the air, above the floor.
    let releasedInAir = false
    for (let i = 0; i < 80; i++) {
      step(sim, { down: true })
      if (!sim.player.climb && !sim.player.grounded) releasedInAir = true
      if (sim.player.grounded) break
    }
    expect(releasedInAir).toBe(true)
    expect(sim.player.grounded).toBe(true)
    expect(sim.player.y + sim.player.h).toBe(6 * TILE)
  })

  it('climbs over the top and steps onto a deck at that height', () => {
    const sim = createSim(TOP_DECK)
    press(sim, {}, 4)
    walkToColumn(sim, 5)
    step(sim, { up: true })
    expect(sim.player.climb).toBe(true)
    // Climb to the top (feet at the net's top edge y = 16), then step right onto the deck.
    press(sim, { up: true }, 80)
    expect(sim.player.climb).toBe(true)
    expect(sim.player.y + sim.player.h).toBe(TILE)
    press(sim, { right: true }, 40)
    expect(sim.player.climb).toBe(false)
    expect(sim.player.grounded).toBe(true)
    expect(sim.player.x).toBeGreaterThan(6 * TILE)
    expect(sim.player.y + sim.player.h).toBe(TILE)
  })
})

describe('rigging: the rest of the game still applies', () => {
  it('an enemy hurts Pip while he climbs', () => {
    const sim = createSim(GUARDED)
    press(sim, {}, 4)
    walkToColumn(sim, 5)
    step(sim, { up: true })
    expect(sim.player.climb).toBe(true)
    let diedClimbing = false
    // Hold on without climbing away: no vertical input, so gravity stays off and the goomba reaches him.
    for (let i = 0; i < 180 && sim.deaths === 0; i++) {
      const wasClimbing = sim.player.climb
      step(sim, {})
      if (sim.deaths > 0 && wasClimbing) diedClimbing = true
    }
    expect(diedClimbing).toBe(true)
    expect(sim.deaths).toBe(1)
    // Back at the spawn, off the net.
    expect(sim.player.climb).toBe(false)
    expect(sim.player.x).toBe(2 * TILE)
  })

  it('refuses an Echo placed while climbing and keeps the air charge', () => {
    const sim = grabbed()
    press(sim, { up: true }, 20)
    expect(sim.field.airCharges).toBe(1)
    step(sim, { up: true, echoPressed: true })
    expect(sim.field.echoes).toHaveLength(0)
    expect(sim.field.airCharges).toBe(1)
    // Off the net the same key places one, so the refusal is the climbing state and not a broken key.
    step(sim, { down: true, jump: true, jumpPressed: true })
    expect(sim.player.climb).toBe(false)
    press(sim, {}, 8)
    step(sim, { echoPressed: true })
    expect(sim.field.echoes).toHaveLength(1)
    expect(sim.field.airCharges).toBe(0)
  })
})

describe('rigging: the RIGGING DECK room', () => {
  /** Play the room from the spawn to the goal with real key presses: low net, tall net, deck jump. */
  function playRoom(): SimState {
    const sim = createSim(parseLevel(ROOM_ROWS))
    let jumped = false
    let jumpFrames = 0
    for (let f = 0; f < 60 * 40 && !sim.goalReached; f++) {
      const p = sim.player
      const onDeck = p.grounded && Math.abs(p.y + p.h - 2 * TILE) < 1
      if (!jumped && onDeck && p.x >= 18 * TILE) {
        // Jump from the airship deck across the water gap, holding up so the leap grabs the far net.
        step(sim, { right: true, up: true, jump: true, jumpPressed: true })
        jumped = true
        jumpFrames = 1
        continue
      }
      if (jumped && jumpFrames < 40) {
        step(sim, { right: true, up: true, jump: true })
        jumpFrames += 1
        continue
      }
      // Hold right and up: walks to a net, grabs it, climbs it and steps off onto the deck at its top.
      step(sim, { right: true, up: true })
    }
    return sim
  }

  it('is played from the spawn to the goal without a death', () => {
    const sim = playRoom()
    expect(sim.deaths).toBe(0)
    expect(sim.goalReached).toBe(true)
  })

  it('reaches all three heights: the low deck, the airship deck and the final deck', () => {
    const sim = createSim(parseLevel(ROOM_ROWS))
    const stood = new Set<number>()
    let jumped = false
    let jumpFrames = 0
    for (let f = 0; f < 60 * 40 && !sim.goalReached; f++) {
      const p = sim.player
      if (p.grounded) stood.add(Math.round((p.y + p.h) / TILE))
      const onDeck = p.grounded && Math.abs(p.y + p.h - 2 * TILE) < 1
      if (!jumped && onDeck && p.x >= 18 * TILE) {
        step(sim, { right: true, up: true, jump: true, jumpPressed: true })
        jumped = true
        jumpFrames = 1
        continue
      }
      if (jumped && jumpFrames < 40) {
        step(sim, { right: true, up: true, jump: true })
        jumpFrames += 1
        continue
      }
      step(sim, { right: true, up: true })
    }
    expect(sim.goalReached).toBe(true)
    for (const row of [8, 2, 1]) expect(stood.has(row), `stood on row ${row}`).toBe(true)
  })

  it('solves for the reachability solver without the Echo key', () => {
    const result = solve({ rows: ROOM_ROWS, target: { kind: 'goal' }, echo: false, strip: true })
    expect(result.verdict).toBe('reachable')
    expect(result.inputs).not.toBeNull()
  })

  it('needs the foothold finder’s climbing transitions: a sealed tower with one net', () => {
    // A net up a sealed shaft to a high platform no jump can reach: the only way up is climbing, so
    // the finder must know the climb programme (the exact fallback alone would report `exact`).
    const TOWER = [
      '########',
      '......F.',
      '...R####',
      '...R....',
      '...R....',
      '...R....',
      '...R....',
      '.S......',
      '########',
    ]
    const result = solve({ rows: TOWER, target: { kind: 'goal' }, echo: false, strip: true })
    expect(result.verdict).toBe('reachable')
    expect(result.stats.engine).toBe('footholds')
  })
})

describe('rigging: the raw input paths', () => {
  it('keyboard: ArrowUp grabs the net and still jumps away from it', () => {
    const sim = createSim(NET)
    const held = new Set<string>()
    const edge: KeyEdge = { jump: false, echo: false }
    const tick = (): void => {
      stepSim(sim, readLevelInput(held, DEFAULT_BINDINGS, edge))
      edge.jump = false
      edge.echo = false
    }
    for (let i = 0; i < 4; i++) tick()
    // Walk right with the real D key.
    pressKey(held, edge, DEFAULT_BINDINGS, 'KeyD')
    for (let i = 0; i < 240 && sim.player.x + 12 <= 5 * TILE + 2; i++) tick()
    releaseKey(held, 'KeyD')
    // ArrowUp is bound to both jump and up: in front of the net it latches the jump edge and grabs.
    pressKey(held, edge, DEFAULT_BINDINGS, 'ArrowUp')
    expect(edge.jump).toBe(true)
    const input = readLevelInput(held, DEFAULT_BINDINGS, edge)
    expect(input.up).toBe(true)
    expect(input.jumpPressed).toBe(true)
    tick()
    expect(sim.player.climb).toBe(true)
    releaseKey(held, 'ArrowUp')
    tick()
    releaseKey(held, 'KeyD')
    edge.jump = false
    // Somewhere else ArrowUp is still a jump: a fresh press off the net launches him.
    const away = createSim(NET)
    const held2 = new Set<string>()
    const edge2: KeyEdge = { jump: false, echo: false }
    for (let i = 0; i < 4; i++) stepSim(away, readLevelInput(held2, DEFAULT_BINDINGS, edge2))
    pressKey(held2, edge2, DEFAULT_BINDINGS, 'ArrowUp')
    stepSim(away, readLevelInput(held2, DEFAULT_BINDINGS, edge2))
    expect(away.player.climb).toBe(false)
    expect(away.player.vy).toBeLessThan(0)
  })

  it('keyboard: ArrowDown climbs down and Space is the jump that drops him off', () => {
    const sim = createSim(NET)
    const held = new Set<string>()
    const edge: KeyEdge = { jump: false, echo: false }
    const tick = (): void => {
      stepSim(sim, readLevelInput(held, DEFAULT_BINDINGS, edge))
      edge.jump = false
      edge.echo = false
    }
    for (let i = 0; i < 4; i++) tick()
    pressKey(held, edge, DEFAULT_BINDINGS, 'KeyD')
    for (let i = 0; i < 240 && sim.player.x + 12 <= 5 * TILE + 2; i++) tick()
    releaseKey(held, 'KeyD')
    pressKey(held, edge, DEFAULT_BINDINGS, 'ArrowUp')
    for (let i = 0; i < 20; i++) tick()
    expect(sim.player.climb).toBe(true)
    releaseKey(held, 'ArrowUp')
    const high = sim.player.y
    pressKey(held, edge, DEFAULT_BINDINGS, 'ArrowDown')
    for (let i = 0; i < 5; i++) tick()
    expect(sim.player.y).toBeGreaterThan(high)
    expect(sim.player.climb).toBe(true)
    // Down plus Space drops off: no upward velocity.
    pressKey(held, edge, DEFAULT_BINDINGS, 'Space')
    tick()
    expect(sim.player.climb).toBe(false)
    expect(sim.player.vy).toBeGreaterThanOrEqual(0)
  })

  it('gamepad: D-pad up grabs and climbs, A jumps off, D-pad down drops', () => {
    const pad = (pressed: number[]): PadSnapshot => ({
      axes: [0, 0],
      buttons: Array.from({ length: 16 }, (_, i) => ({ pressed: pressed.includes(i), value: pressed.includes(i) ? 1 : 0 })),
    })
    const sim = createSim(NET)
    const held = new Set<string>()
    const edge: KeyEdge = { jump: false, echo: false }
    let previous = new Set<string>()
    // The gamepad shell's own diff: a code newly present is a keydown, one gone is a keyup.
    const poll = (buttons: number[]): void => {
      const codes = new Set(padCodes(pad(buttons)))
      for (const code of codes) if (!previous.has(code)) pressKey(held, edge, DEFAULT_BINDINGS, code)
      for (const code of previous) if (!codes.has(code)) releaseKey(held, code)
      previous = codes
      stepSim(sim, readLevelInput(held, DEFAULT_BINDINGS, edge))
      edge.jump = false
      edge.echo = false
    }
    for (let i = 0; i < 4; i++) poll([])
    for (let i = 0; i < 240 && sim.player.x + 12 <= 5 * TILE + 2; i++) poll([PAD.RIGHT])
    poll([PAD.UP])
    expect(sim.player.climb).toBe(true)
    const y0 = sim.player.y
    for (let i = 0; i < 10; i++) poll([PAD.UP])
    expect(sim.player.climb).toBe(true)
    expect(sim.player.y).toBeLessThan(y0)
    // Pad A jumps off in the held direction (none here: straight up).
    poll([PAD.A])
    expect(sim.player.climb).toBe(false)
    expect(sim.player.vy).toBeLessThan(0)
    for (let i = 0; i < 60; i++) poll([])
    // Back on the floor, D-pad up grabs again; D-pad down plus A drops with no jump.
    poll([PAD.UP])
    expect(sim.player.climb).toBe(true)
    for (let i = 0; i < 10; i++) poll([PAD.UP])
    poll([PAD.DOWN])
    expect(sim.player.climb).toBe(true)
    poll([PAD.DOWN, PAD.A])
    expect(sim.player.climb).toBe(false)
    expect(sim.player.vy).toBeGreaterThanOrEqual(0)
  })
})

describe('rigging: reachability carries the climbing state', () => {
  it('keys climb and climbLock, and clones them independently', () => {
    const sim = grabbed()
    const base = stateKey(sim)
    const copy = cloneSim(sim)
    expect(copy.player.climb).toBe(true)
    const locked = cloneSim(sim)
    locked.player.climbLock = true
    expect(stateKey(locked)).not.toBe(base)
    const off = cloneSim(sim)
    off.player.climb = false
    expect(stateKey(off)).not.toBe(base)
    // Stepping the clone never moves the original.
    const before = { x: sim.player.x, y: sim.player.y }
    step(copy, { up: true })
    expect(copy.player.y).not.toBe(before.y)
    expect(sim.player.y).toBe(before.y)
  })
})
