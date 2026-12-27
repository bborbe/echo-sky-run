import { describe, expect, it } from 'vitest'
import { LEVEL_ROWS as ROOM_ROWS } from '../levels/test/test-rigging.level.ts'
import { CLIMB_SPEED, JUMP_OFF_VX, TILE } from '../physics/constants.ts'
import { overlapsSolid } from '../physics/collision.ts'
import { atRiggingTop } from '../physics/player.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { DEFAULT_BINDINGS, rebind } from '../ui/bindings.ts'
import { PAD, PAD_DOWN, padCodes, padJumpCode, type PadSnapshot } from '../ui/gamepad.ts'
import { createHeldKeys, pressKey, readLevelInput, releaseKey, type KeyEdge } from '../ui/level-input.ts'
import { cloneSim, solve, stateKey } from '../toolkit/reachability.ts'
import { proveClimbSealed } from '../toolkit/climb-seal.ts'
import { createSim, stepSim, type SimInput, type SimState } from './sim.ts'
import { verifyChallenge } from '../levels/challenge.ts'
import { decodeInputs, encodeInputs } from '../levels/replay-format.ts'
import { WARP_HOLD_F } from '../echo/echo.ts'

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
    // Let the grab ease him onto the net at climb speed (no snap), then slide right as far as it allows.
    press(narrow, {}, 12)
    expect(narrow.player.climb).toBe(true)
    const nx0 = narrow.player.x
    press(narrow, { right: true }, 20)
    expect(narrow.player.climb).toBe(true)
    // The 16 px net holds a 12 px box: at most 4 px of slide, never off the column.
    expect(narrow.player.x - nx0).toBeLessThanOrEqual(4 + 1e-9)
    expect(narrow.player.x).toBeGreaterThanOrEqual(5 * TILE - 1e-9)
    expect(narrow.player.x + 12).toBeLessThanOrEqual(6 * TILE + 1e-9)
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

  it('on a level with the warp, a hold that begins on the net returns him to the Echo he left, off the net', () => {
    const sim = createSim(NET, undefined, { warp: true })
    press(sim, {}, 4)
    step(sim, { jump: true, jumpPressed: true })
    press(sim, { jump: true }, 8)
    step(sim, { echoPressed: true, echoHeldF: 1 })
    const echo = { ...sim.field.echoes[0] }
    expect(sim.field.echoes).toHaveLength(1)
    // Off its end and on to the net.
    for (let i = 0; i < 200 && !(sim.player.grounded && !sim.player.onPlatform); i++) step(sim, { right: true })
    walkToColumn(sim, 5)
    step(sim, { up: true })
    expect(sim.player.climb).toBe(true)
    for (let f = 1; f < WARP_HOLD_F; f++) step(sim, { echoPressed: f === 1, echoHeldF: f })
    expect([sim.player.climb, sim.field.echoes.length, sim.field.echoes[0].x]).toEqual([true, 1, echo.x])
    step(sim, { echoHeldF: WARP_HOLD_F })
    expect([sim.player.climb, sim.player.climbLock, sim.field.echoes.length]).toEqual([false, false, 0])
    expect(Math.abs(sim.player.x - echo.x)).toBeLessThan(echo.w)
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
  function playRoom(): { sim: SimState; inputs: SimInput[] } {
    const sim = createSim(parseLevel(ROOM_ROWS))
    const inputs: SimInput[] = []
    const push = (input: Partial<SimInput>): void => {
      const full = { ...IDLE, ...input }
      inputs.push(full)
      stepSim(sim, full)
    }
    let jumped = false
    let jumpFrames = 0
    for (let f = 0; f < 60 * 40 && !sim.goalReached; f++) {
      const p = sim.player
      const onDeck = p.grounded && Math.abs(p.y + p.h - 10 * TILE) < 1
      if (!jumped && onDeck && p.x >= 18 * TILE) {
        // Jump from the airship deck across the water gap, holding up so the leap grabs the far net.
        push({ right: true, up: true, jump: true, jumpPressed: true })
        jumped = true
        jumpFrames = 1
        continue
      }
      if (jumped && jumpFrames < 40) {
        push({ right: true, up: true, jump: true })
        jumpFrames += 1
        continue
      }
      // Hold right and up: walks to a net, grabs it, climbs it and steps off onto the deck at its top.
      push({ right: true, up: true })
    }
    return { sim, inputs }
  }

  it('is played from the spawn to the goal without a death', () => {
    const { sim } = playRoom()
    expect(sim.deaths).toBe(0)
    expect(sim.goalReached).toBe(true)
  })

  it('replays a recorded climb: the room clear round-trips and verifies as a challenge', () => {
    const { sim, inputs } = playRoom()
    expect(sim.goalReached).toBe(true)
    expect(inputs.some((i) => i.up === true), 'the clear climbs with up held').toBe(true)
    const encoded = encodeInputs(inputs)
    const decoded = decodeInputs(encoded)
    expect(decoded).toHaveLength(inputs.length)
    for (let i = 0; i < inputs.length; i++) {
      const a = inputs[i]
      const b = decoded[i]
      expect({ ...b, up: b.up === true, down: b.down === true }).toEqual({
        ...a,
        up: a.up === true,
        down: a.down === true,
      })
    }
    // The decoded stream replays through the real step to the same finish frame.
    const replaySim = createSim(parseLevel(ROOM_ROWS))
    for (const input of decoded) stepSim(replaySim, input)
    expect(replaySim.goalReached).toBe(true)
    expect(replaySim.frames).toBe(sim.frames)
    // And the share link verifies, so the share button does not call a climb irreproducible.
    const verdict = verifyChallenge({ level: 'test-rigging', frames: sim.frames, inputs: encoded }, parseLevel(ROOM_ROWS), 'test-rigging')
    expect(verdict).toEqual({ ok: true })
  })

  it('reaches all three heights: the low deck, the airship deck and the final deck', () => {
    const { sim } = playRoom()
    expect(sim.goalReached).toBe(true)
    // Walk the recorded clear again and note every row Pip stood on.
    const replaySim = createSim(parseLevel(ROOM_ROWS))
    const stood = new Set<number>()
    const { inputs } = playRoom()
    for (const input of inputs) {
      stepSim(replaySim, input)
      if (replaySim.player.grounded) stood.add(Math.round((replaySim.player.y + replaySim.player.h) / TILE))
    }
    for (const row of [16, 10, 9]) expect(stood.has(row), `stood on row ${row}`).toBe(true)
  })

  it('solves the mirrored room too, and the height proof declines a map with rigging', () => {
    const mirrored = ROOM_ROWS.map((row) => [...row].reverse().join(''))
    const result = solve({ rows: mirrored, rules: {}, target: { kind: 'goal' }, echo: false, strip: true })
    expect(result.verdict).toBe('reachable')
    // A capped search must not fall back to the height proof on a rigging map and call it unreachable.
    const capped = solve({ rows: mirrored, rules: {}, target: { kind: 'goal' }, echo: false, strip: true, caps: { maxStates: 3 } })
    expect(capped.verdict).not.toBe('unreachable')
    expect(proveClimbSealed(parseLevel(ROOM_ROWS), { kind: 'goal' }, {})).toBeNull()
  })

  it('solves for the reachability solver without the Echo key', () => {
    const result = solve({ rows: ROOM_ROWS, rules: {}, target: { kind: 'goal' }, echo: false, strip: true })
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
    const result = solve({ rows: TOWER, rules: {}, target: { kind: 'goal' }, echo: false, strip: true })
    expect(result.verdict).toBe('reachable')
    expect(result.stats.engine).toBe('footholds')
  })
})

describe('rigging: the raw input paths', () => {
  it('keyboard: ArrowUp grabs the net and still jumps away from it', () => {
    const sim = createSim(NET)
    const held = createHeldKeys()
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
    const held2 = createHeldKeys()
    const edge2: KeyEdge = { jump: false, echo: false }
    for (let i = 0; i < 4; i++) stepSim(away, readLevelInput(held2, DEFAULT_BINDINGS, edge2))
    pressKey(held2, edge2, DEFAULT_BINDINGS, 'ArrowUp')
    stepSim(away, readLevelInput(held2, DEFAULT_BINDINGS, edge2))
    expect(away.player.climb).toBe(false)
    expect(away.player.vy).toBeLessThan(0)
  })

  it('keyboard: ArrowDown climbs down and Space is the jump that drops him off', () => {
    const sim = createSim(NET)
    const held = createHeldKeys()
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
    const held = createHeldKeys()
    const edge: KeyEdge = { jump: false, echo: false }
    let previous = new Set<string>()
    // The gamepad shell's own diff: a code newly present is a keydown, one gone is a keyup.
    const poll = (buttons: number[]): void => {
      const snapshot = pad(buttons)
      const codes = new Set(padCodes(snapshot))
      const jumpCode = padJumpCode(snapshot)
      for (const code of codes) if (!previous.has(code)) pressKey(held, edge, DEFAULT_BINDINGS, code, code === jumpCode, 'pad')
      for (const code of previous) if (!codes.has(code)) releaseKey(held, code, 'pad')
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

// A net with a solid ceiling directly over its top: climbing up must stop at the ceiling.
const CEILING = parseLevel([
  '.....#..F.',
  '.....R....',
  '.....R....',
  '.....R....',
  '.....R....',
  '..S..R....',
  '##########',
])

// A wide net with a solid block inside its right column at mid height: sliding right must stop at it.
const WALL_NET = parseLevel([
  '.........F',
  '....RRR...',
  '....RRR...',
  '....RR#...',
  '..S.RRR...',
  '##########',
])

// A net down to the floor with a Gear-Goomba further right, arriving after a moment.
const GUARDED_TALL = parseLevel([
  '............F.',
  '.....R........',
  '.....R........',
  '.....R........',
  '.....R........',
  '.....R........',
  '..S..R...g....',
  '##############',
])

// A single-rung net high on the wall under a solid roof: a jump grabs it by the head only.
const LOW_RUNG = parseLevel([
  '.........F',
  '..........',
  '.....#....',
  '.....R....',
  '..........',
  '..........',
  '.....S....',
  '##########',
])

/** Hold on to the tall guarded net and return the sim, climbing. */
function grabbedTall(map = GUARDED_TALL, superPip = false): SimState {
  const sim = createSim(map)
  press(sim, {}, 4)
  if (superPip) {
    sim.power = 'super'
    sim.player.h = 26
    sim.player.y -= 12
  }
  walkToColumn(sim, 5)
  step(sim, { up: true })
  expect(sim.player.climb, 'grabbed the tall net').toBe(true)
  return sim
}

describe('rigging: the review fixes', () => {
  it('climbing stops at a solid ceiling instead of entering it', () => {
    const sim = createSim(CEILING)
    press(sim, {}, 4)
    walkToColumn(sim, 5)
    step(sim, { up: true })
    expect(sim.player.climb).toBe(true)
    for (let i = 0; i < 100; i++) {
      step(sim, { up: true })
      expect(overlapsSolid({ x: sim.player.x, y: sim.player.y, w: 12, h: sim.player.h }, sim.map)).toBe(false)
    }
    expect(sim.player.climb).toBe(true)
    // The ceiling's underside is y = 16, so his head stops there: feet at 16 + 14 = 30.
    expect(sim.player.y + sim.player.h).toBeGreaterThanOrEqual(TILE + 14)
  })

  it('sliding sideways stops at a solid block inside the net width', () => {
    const sim = createSim(WALL_NET)
    press(sim, {}, 4)
    walkToColumn(sim, 4)
    step(sim, { up: true })
    expect(sim.player.climb).toBe(true)
    // Climb so the box spans rows 2 and 3: col 6 still has net in row 2 (so the extent includes it)
    // while the block sits in row 3 — only the collision step can stop the slide.
    press(sim, { up: true }, 15)
    expect(sim.player.y + sim.player.h).toBe(60)
    let maxX = sim.player.x
    for (let i = 0; i < 80; i++) {
      step(sim, { right: true })
      expect(overlapsSolid({ x: sim.player.x, y: sim.player.y, w: 12, h: sim.player.h }, sim.map)).toBe(false)
      maxX = Math.max(maxX, sim.player.x)
    }
    expect(maxX).toBeLessThanOrEqual(6 * TILE - 12 + 1e-9)
    expect(maxX).toBeGreaterThan(4 * TILE)
  })

  it('eases onto the net at climb speed instead of snapping sideways', () => {
    const sim = createSim(NET)
    press(sim, {}, 4)
    walkToColumn(sim, 5)
    const before = sim.player.x
    step(sim, { up: true })
    expect(sim.player.climb).toBe(true)
    const first = sim.player.x - before
    expect(first).toBeGreaterThan(0)
    expect(first).toBeLessThanOrEqual(CLIMB_SPEED + 1e-9)
    let prev = sim.player.x
    for (let i = 0; i < 12; i++) {
      step(sim, {})
      expect(Math.abs(sim.player.x - prev)).toBeLessThanOrEqual(CLIMB_SPEED + 1e-9)
      prev = sim.player.x
    }
    // Eased in: the box is now inside the net column.
    expect(sim.player.x).toBeGreaterThanOrEqual(5 * TILE - 1e-9)
  })

  it('a Super hit knocks him off the net, dropping to Small', () => {
    const sim = grabbedTall(GUARDED_TALL, true)
    expect(sim.power).toBe('super')
    for (let i = 0; i < 400 && sim.power === 'super'; i++) step(sim, {})
    expect(sim.power).toBe('small')
    expect(sim.deaths).toBe(0)
    expect(sim.player.climb).toBe(false)
    expect(sim.player.climbLock).toBe(true)
    expect(sim.invuln).toBeGreaterThan(0)
  })

  it('a hit while riding Nimbus and climbing throws him off with the bounce, released from the net', () => {
    const sim = grabbedTall()
    sim.nimbus.mounted = true
    let thrown = false
    for (let i = 0; i < 400 && !thrown; i++) {
      step(sim, {})
      if (!sim.nimbus.mounted) thrown = true
    }
    expect(thrown).toBe(true)
    expect(sim.player.climb).toBe(false)
    expect(sim.player.climbLock).toBe(true)
    expect(sim.player.vy).toBeLessThan(0)
    expect(sim.deaths).toBe(0)
  })

  it('dropping off the net does not leave the jump buffer armed', () => {
    const sim = grabbed()
    // Down plus jump at the net's floor end: he drops and stands; no buffered jump lifts him again.
    step(sim, { down: true, jump: true, jumpPressed: true })
    expect(sim.player.climb).toBe(false)
    for (let i = 0; i < 20 && !sim.player.grounded; i++) step(sim, {})
    expect(sim.player.grounded).toBe(true)
    const y = sim.player.y
    for (let i = 0; i < 8; i++) {
      step(sim, {})
      expect(sim.player.grounded).toBe(true)
      expect(sim.player.y).toBe(y)
    }
  })

  it('a low head-only grab with down never moves Pip up into the roof', () => {
    const sim = createSim(LOW_RUNG)
    press(sim, {}, 4)
    sim.power = 'super'
    sim.player.h = 26
    sim.player.y -= 12
    // Jump straight up holding up: the box touches the single rung while the feet hang below it.
    let grabbedLow = false
    for (let i = 0; i < 40 && !sim.player.climb; i++) step(sim, { up: true, jump: true, jumpPressed: i === 0 })
    grabbedLow = sim.player.climb
    expect(grabbedLow).toBe(true)
    expect(sim.player.y + sim.player.h).toBeGreaterThan(3 * TILE + TILE) // feet below the rung's bottom
    const y = sim.player.y
    step(sim, { down: true })
    expect(sim.player.y).toBeGreaterThanOrEqual(y - 1e-9)
    expect(overlapsSolid({ x: sim.player.x, y: sim.player.y, w: 12, h: sim.player.h }, sim.map)).toBe(false)
    for (let i = 0; i < 60; i++) {
      step(sim, { right: i % 40 < 20, left: i % 40 >= 20 })
      expect(overlapsSolid({ x: sim.player.x, y: sim.player.y, w: 12, h: sim.player.h }, sim.map)).toBe(false)
    }
  })

  it('keyboard: releasing and pressing ArrowUp again on the net keeps climbing', () => {
    const sim = createSim(NET)
    const held = createHeldKeys()
    const edge: KeyEdge = { jump: false, echo: false }
    const tick = (): void => {
      stepSim(sim, readLevelInput(held, DEFAULT_BINDINGS, edge, sim.player.climb))
      edge.jump = false
      edge.echo = false
    }
    for (let i = 0; i < 4; i++) tick()
    pressKey(held, edge, DEFAULT_BINDINGS, 'KeyD')
    for (let i = 0; i < 240 && sim.player.x + 12 <= 5 * TILE + 2; i++) tick()
    releaseKey(held, 'KeyD')
    pressKey(held, edge, DEFAULT_BINDINGS, 'ArrowUp')
    for (let i = 0; i < 10; i++) tick()
    expect(sim.player.climb).toBe(true)
    releaseKey(held, 'ArrowUp')
    for (let i = 0; i < 4; i++) tick()
    expect(sim.player.climb).toBe(true)
    const y = sim.player.y
    // Pressing ArrowUp again: still up, not a jump off.
    pressKey(held, edge, DEFAULT_BINDINGS, 'ArrowUp')
    tick()
    expect(sim.player.climb).toBe(true)
    expect(sim.player.vy).toBe(0)
    for (let i = 0; i < 10; i++) tick()
    expect(sim.player.climb).toBe(true)
    expect(sim.player.y).toBeLessThan(y)
    releaseKey(held, 'ArrowUp')
    // Space is still a jump off (dedicated jump key), even with up held.
    pressKey(held, edge, DEFAULT_BINDINGS, 'ArrowUp')
    for (let i = 0; i < 4; i++) tick()
    pressKey(held, edge, DEFAULT_BINDINGS, 'Space')
    tick()
    expect(sim.player.climb).toBe(false)
    expect(sim.player.vy).toBeLessThan(0)
  })

  it('keyboard: when jump has no key of its own, the shared key jumps off only with a direction held', () => {
    const bindings = rebind(DEFAULT_BINDINGS, 'jump', ['ArrowUp'])
    const sim = createSim(NET)
    const held = createHeldKeys()
    const edge: KeyEdge = { jump: false, echo: false }
    const tick = (): void => {
      stepSim(sim, readLevelInput(held, bindings, edge, sim.player.climb))
      edge.jump = false
      edge.echo = false
    }
    for (let i = 0; i < 4; i++) tick()
    pressKey(held, edge, bindings, 'KeyD')
    for (let i = 0; i < 240 && sim.player.x + 12 <= 5 * TILE + 2; i++) tick()
    releaseKey(held, 'KeyD')
    pressKey(held, edge, bindings, 'ArrowUp')
    for (let i = 0; i < 10; i++) tick()
    expect(sim.player.climb).toBe(true)
    releaseKey(held, 'ArrowUp')
    tick()
    // No direction held: the shared ArrowUp press is ignored while climbing.
    pressKey(held, edge, bindings, 'ArrowUp')
    tick()
    expect(sim.player.climb).toBe(true)
    releaseKey(held, 'ArrowUp')
    tick()
    // With a direction held it jumps off that way.
    pressKey(held, edge, bindings, 'KeyD')
    pressKey(held, edge, bindings, 'ArrowUp')
    tick()
    expect(sim.player.climb).toBe(false)
    expect(sim.player.vy).toBeLessThan(0)
    expect(sim.player.vx).toBeGreaterThanOrEqual(JUMP_OFF_VX)
  })
})

describe('rigging: the second review pass', () => {
  it('eases onto the net at climb speed even with left or right held', () => {
    // From the left, holding right as he grabs: no frame moves him more than CLIMB_SPEED.
    const right = createSim(NET)
    press(right, {}, 4)
    walkToColumn(right, 5)
    let prev = right.player.x
    step(right, { up: true, right: true })
    expect(right.player.climb).toBe(true)
    expect(Math.abs(right.player.x - prev)).toBeLessThanOrEqual(CLIMB_SPEED + 1e-9)
    for (let i = 0; i < 12; i++) {
      prev = right.player.x
      step(right, { right: true })
      expect(Math.abs(right.player.x - prev)).toBeLessThanOrEqual(CLIMB_SPEED + 1e-9)
    }
    expect(right.player.x).toBeGreaterThanOrEqual(5 * TILE - 1e-9)
    expect(right.player.x + 12).toBeLessThanOrEqual(6 * TILE + 1e-9)

    // From the right: walk past the net until the box overlaps its right edge, then grab holding left.
    const left = createSim(NET)
    press(left, {}, 4)
    for (let i = 0; i < 240 && left.player.x < 88; i++) step(left, { right: true })
    expect(left.player.x).toBeGreaterThanOrEqual(88)
    prev = left.player.x
    step(left, { up: true, left: true })
    expect(left.player.climb).toBe(true)
    expect(Math.abs(left.player.x - prev)).toBeLessThanOrEqual(CLIMB_SPEED + 1e-9)
    for (let i = 0; i < 12; i++) {
      prev = left.player.x
      step(left, { left: true })
      expect(Math.abs(left.player.x - prev)).toBeLessThanOrEqual(CLIMB_SPEED + 1e-9)
    }
    expect(left.player.x).toBeGreaterThanOrEqual(5 * TILE - 1e-9)
    expect(left.player.x + 12).toBeLessThanOrEqual(6 * TILE + 1e-9)
  })

  it('keyboard: rolling from down to up keeps hold of the net; down plus Space still drops', () => {
    const sim = grabbed(parseLevel([
      '.........F',
      ...Array.from({ length: 12 }, () => '.....R....'),
      '..S..R....',
      '##########',
    ]))
    const held = createHeldKeys()
    const edge: KeyEdge = { jump: false, echo: false }
    const tick = (): void => {
      stepSim(sim, readLevelInput(held, DEFAULT_BINDINGS, edge, sim.player.climb))
      Object.assign(edge, { jump: false, echo: false, jumpShared: false })
    }
    for (const up of ['ArrowUp', 'KeyW']) {
      press(sim, { up: true }, 30)
      pressKey(held, edge, DEFAULT_BINDINGS, 'ArrowDown')
      for (let i = 0; i < 4; i++) tick()
      const y = sim.player.y
      // Up goes down before down comes up: he waits, and climbs once down is released.
      pressKey(held, edge, DEFAULT_BINDINGS, up)
      for (let i = 0; i < 4; i++) tick()
      expect([sim.player.climb, sim.player.y]).toEqual([true, y])
      releaseKey(held, 'ArrowDown')
      for (let i = 0; i < 4; i++) tick()
      expect(sim.player.y).toBe(y - 4 * CLIMB_SPEED)
      releaseKey(held, up)
    }
    // The pad's A with down drops him too, even bound to ArrowUp: the shell marks it as a jump of its own.
    const padEdge: KeyEdge = { jump: false, echo: false }
    const padHeld = createHeldKeys()
    padHeld.add(PAD_DOWN)
    pressKey(padHeld, padEdge, DEFAULT_BINDINGS, 'ArrowUp', true)
    expect(readLevelInput(padHeld, DEFAULT_BINDINGS, padEdge, true)).toMatchObject({ down: true, jumpPressed: true })
    pressKey(held, edge, DEFAULT_BINDINGS, 'ArrowDown')
    pressKey(held, edge, DEFAULT_BINDINGS, 'Space')
    tick()
    expect(sim.player.climb).toBe(false)
    expect(sim.player.vy).toBeGreaterThanOrEqual(0)
    expect(sim.player.vx).toBe(0)
  })

  it('keyboard: down plus the shared ArrowUp still drops when jump is bound only to ArrowUp', () => {
    const bindings = rebind(DEFAULT_BINDINGS, 'jump', ['ArrowUp'])
    const sim = createSim(NET)
    const held = createHeldKeys()
    const edge: KeyEdge = { jump: false, echo: false }
    const tick = (): void => {
      stepSim(sim, readLevelInput(held, bindings, edge, sim.player.climb))
      edge.jump = false
      edge.echo = false
    }
    for (let i = 0; i < 4; i++) tick()
    pressKey(held, edge, bindings, 'KeyD')
    for (let i = 0; i < 240 && sim.player.x + 12 <= 5 * TILE + 2; i++) tick()
    releaseKey(held, 'KeyD')
    pressKey(held, edge, bindings, 'ArrowUp')
    for (let i = 0; i < 20; i++) tick()
    expect(sim.player.climb).toBe(true)
    releaseKey(held, 'ArrowUp')
    tick()
    // Hold down, then press ArrowUp: down+jump drops him with no upward kick.
    pressKey(held, edge, bindings, 'ArrowDown')
    tick()
    pressKey(held, edge, bindings, 'ArrowUp')
    tick()
    expect(sim.player.climb).toBe(false)
    expect(sim.player.vy).toBeGreaterThanOrEqual(0)
  })

  it('keeps a dedicated jump latched when a shared key goes down in the same step', () => {
    const edge: KeyEdge = { jump: false, echo: false }
    const held = createHeldKeys()
    pressKey(held, edge, DEFAULT_BINDINGS, 'Space')
    pressKey(held, edge, DEFAULT_BINDINGS, 'ArrowUp')
    expect(edge.jump).toBe(true)
    expect(edge.jumpShared).toBe(false)
    // While climbing that press is Space's jump off, not swallowed as a shared up press.
    expect(readLevelInput(held, DEFAULT_BINDINGS, edge, true).jumpPressed).toBe(true)
    // The reverse order: a dedicated press after a shared one clears the shared flag too.
    const edge2: KeyEdge = { jump: false, echo: false }
    const held2 = createHeldKeys()
    pressKey(held2, edge2, DEFAULT_BINDINGS, 'ArrowUp')
    pressKey(held2, edge2, DEFAULT_BINDINGS, 'Space')
    expect(edge2.jumpShared).toBe(false)
    expect(readLevelInput(held2, DEFAULT_BINDINGS, edge2, true).jumpPressed).toBe(true)
  })

  it('gamepad: A always jumps off, with jump only on ArrowUp and with up rebound to Space', () => {
    const pad = (pressed: number[]): PadSnapshot => ({
      axes: [0, 0],
      buttons: Array.from({ length: 16 }, (_, i) => ({ pressed: pressed.includes(i), value: pressed.includes(i) ? 1 : 0 })),
    })
    for (const bindings of [rebind(DEFAULT_BINDINGS, 'jump', ['ArrowUp']), rebind(DEFAULT_BINDINGS, 'up', ['Space'])]) {
      const sim = createSim(NET)
      const held = createHeldKeys()
      const edge: KeyEdge = { jump: false, echo: false }
      let previous = new Set<string>()
      const poll = (buttons: number[]): void => {
        const snapshot = pad(buttons)
        const codes = new Set(padCodes(snapshot, bindings))
        const jumpCode = padJumpCode(snapshot, bindings)
        for (const code of codes) if (!previous.has(code)) pressKey(held, edge, bindings, code, code === jumpCode, 'pad')
        for (const code of previous) if (!codes.has(code)) releaseKey(held, code, 'pad')
        previous = codes
        stepSim(sim, readLevelInput(held, bindings, edge, sim.player.climb))
        edge.jump = false
        edge.echo = false
      }
      for (let i = 0; i < 4; i++) poll([])
      for (let i = 0; i < 240 && sim.player.x + 12 <= 5 * TILE + 2; i++) poll([PAD.RIGHT])
      poll([PAD.UP])
      expect(sim.player.climb).toBe(true)
      for (let i = 0; i < 6; i++) poll([PAD.UP])
      // A with no direction held: still a jump off (never a shared-key climb press).
      poll([PAD.A])
      expect(sim.player.climb).toBe(false)
      expect(sim.player.vy).toBeLessThan(0)
    }
  })
})

describe('rigging: a key that is both up and jump (ArrowUp, KeyW)', () => {
  /** Drives the shell's key path: hold exactly `codes` for `frames` steps. */
  function player(sim: SimState, map = NET): { hold: (codes: readonly string[], frames: number) => void } {
    const held = createHeldKeys()
    const edge: KeyEdge = { jump: false, echo: false }
    return {
      hold(codes, frames) {
        for (const code of [...held]) if (!codes.includes(code)) releaseKey(held, code)
        for (const code of codes) if (!held.has(code)) pressKey(held, edge, DEFAULT_BINDINGS, code)
        for (let i = 0; i < frames; i++) {
          stepSim(sim, readLevelInput(held, DEFAULT_BINDINGS, edge, sim.player.climb, () => atRiggingTop(sim.player, map)))
          Object.assign(edge, { jump: false, echo: false, jumpShared: false })
        }
      },
    }
  }

  it.each(['ArrowUp', 'KeyW'])('%s: a new press with a direction held jumps off that way, exactly like Space', (up) => {
    for (const [key, sign] of [['ArrowRight', 1], ['ArrowLeft', -1]] as const) {
      const [a, b] = [grabbed(), grabbed()]
      for (const [sim, jump] of [[a, up], [b, 'Space']] as const) {
        const keys = player(sim)
        keys.hold([up], 8)
        keys.hold([key], 2)
        expect(sim.player.climb).toBe(true)
        keys.hold([key, jump], 1)
        expect([sim.player.climb, Math.sign(sim.player.vx)]).toEqual([false, sign])
        expect(sim.player.vy).toBeLessThan(0)
      }
      expect([a.player.x, a.player.y, a.player.vx, a.player.vy]).toEqual([b.player.x, b.player.y, b.player.vx, b.player.vy])
    }
  })

  it.each(['ArrowUp', 'KeyW'])('%s: the press that grabs never jumps, with a direction held too, and holding it climbs to the top and stays', (up) => {
    const sim = createSim(NET)
    const keys = player(sim)
    keys.hold([], 4)
    keys.hold(['ArrowRight'], 1)
    for (let i = 0; i < 240 && sim.player.x + 12 <= 5 * TILE + 2; i++) keys.hold(['ArrowRight'], 1)
    keys.hold(['ArrowRight', up], 1)
    expect(sim.player.climb).toBe(true)
    // A direction that is pressed while up stays held is no new press of up.
    keys.hold([up], 3)
    keys.hold([up, 'ArrowRight'], 60)
    expect([sim.player.climb, sim.player.y + sim.player.h]).toEqual([true, TILE])
  })

  it('without a direction a new press climbs on, below the top; on the last rung it jumps', () => {
    const sim = grabbed()
    const keys = player(sim)
    keys.hold(['ArrowUp'], 6)
    keys.hold([], 3)
    const y = sim.player.y
    keys.hold(['ArrowUp'], 4)
    expect([sim.player.climb, sim.player.y]).toEqual([true, y - 4 * CLIMB_SPEED])
    keys.hold(['ArrowUp'], 60)
    expect([sim.player.climb, sim.player.y + sim.player.h]).toEqual([true, TILE])
    keys.hold([], 3)
    keys.hold(['ArrowUp'], 1)
    expect(sim.player.climb).toBe(false)
    expect([Math.sign(sim.player.vy), sim.player.vx]).toEqual([-1, 0])
  })

  it('with down held it never throws him off, with or without a direction', () => {
    for (const extra of [[], ['ArrowRight']]) {
      const sim = grabbed()
      const keys = player(sim)
      keys.hold(['ArrowUp'], 60)
      keys.hold(['ArrowDown', ...extra], 3)
      keys.hold(['ArrowDown', 'ArrowUp', ...extra], 3)
      expect(sim.player.climb).toBe(true)
    }
  })

  it('left and right together are no direction', () => {
    const sim = grabbed()
    const keys = player(sim)
    keys.hold(['ArrowLeft', 'ArrowRight'], 3)
    keys.hold(['ArrowLeft', 'ArrowRight', 'ArrowUp'], 3)
    expect(sim.player.climb).toBe(true)
  })
})
