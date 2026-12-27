import { describe, expect, it } from 'vitest'
import type { KeeperField } from '../boss/keeper-field.ts'
import { keeperDomeCenterX, keeperEchoBar, KEEPER_FLOOR_Y } from '../boss/keeper.ts'
import { echoBoxAt } from '../echo/echo.ts'
import { heightOf } from './power.ts'
import { createPlayer } from '../physics/player.ts'
import { PLAYER_W, TILE } from '../physics/constants.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { LEVEL_ROWS as KEEPER_ROWS } from '../levels/test/test-keeper.level.ts'
import { LEVEL_ROWS as LEVEL_3_1_ROWS } from '../levels/level3-1.level.ts'
import { simRulesFor } from '../levels/sim-rules.ts'
import { ECHO_REFUSED_F, ECHO_REFUSED_TEXT, Juice, NO_CHARGE_TEXT, NO_ROOM_TEXT, ONE_ECHO_TEXT, type StepFacts } from '../render/juice.ts'
import { createSim, stepSim, type SimInput, type SimState } from './sim.ts'

const IDLE: SimInput = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false }

function step(sim: SimState, input: Partial<SimInput> = {}): void {
  stepSim(sim, { ...IDLE, ...input })
}

/** The placement's own refusal on the sim, if the last step refused the press. */
function refusalOf(sim: SimState): { reason: string; box?: { x: number; y: number; w: number; h: number }; parts?: readonly { x: number; y: number; w: number; h: number }[] } | null {
  return (sim as unknown as { echoRefusal?: { reason: string; box?: { x: number; y: number; w: number; h: number }; parts?: readonly { x: number; y: number; w: number; h: number }[] } | null }).echoRefusal ?? null
}

/** The step facts the shell builds from the sim after a press, and the juice that shows them. */
function juiceOf(sim: SimState): Juice {
  const p = sim.player
  const box = { x: p.x, y: p.y, w: PLAYER_W, h: p.h }
  const refusal = refusalOf(sim)
  const facts: StepFacts = {
    inputDir: 0,
    grounded: p.grounded,
    wasGrounded: p.grounded,
    prevVy: 0,
    vx: p.vx,
    vy: p.vy,
    player: box,
    stomps: [],
    died: false,
    deathBox: box,
    deathSuper: false,
    bigHit: false,
    baronHit: false,
    echoPlaced: null,
    echoRefused: refusal !== null,
    echoRefusal: (refusal?.reason ?? null) as StepFacts['echoRefusal'],
    echoWall: refusal?.reason === 'wall' && refusal.box !== undefined ? { box: refusal.box, parts: refusal.parts ?? [] } : null,
    flagGrew: sim.flagGrew,
    echoPressed: true,
    onNet: p.climb,
    echoLimitRefused: sim.echoLimitRefused,
    lampBurns: sim.lampGhosts.includes('home'),
    plateRefused: sim.plateRefused,
    ghostHint: false,
    blockHit: null,
    pose: 'idle',
    poseFrame: 0,
    facing: 1,
    superForm: false,
  }
  const j = new Juice()
  j.tick()
  j.observe(facts)
  return j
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

function walkToColumn(sim: SimState, col: number): void {
  for (let i = 0; i < 240 && sim.player.x + 12 <= col * TILE + 2; i++) step(sim, { right: true })
}

// A flat room: spawn at row 6, floor at row 7 (top y = 112), the goal at the right.
const FLAT = parseLevel([
  '..........',
  '..........',
  '..........',
  '..........',
  '..........',
  '..........',
  '..S......F',
  '##########',
])

describe('a refused C says why, from the placement’s own decision', () => {
  it('the boss’s own barred box: NO ROOM, with the sign on its box (the Keeper, round 3)', () => {
    const sim = createSim(parseLevel(KEEPER_ROWS), undefined, simRulesFor('test-keeper'))
    const field = sim.boss as KeeperField
    field.setPhase?.(2)
    const state = field.state
    expect(state.round, 'the round with the dome barred box').toBe(3)
    const h = heightOf('small')
    // Mid-air in front of the dome: the Echo's box at his feet overlaps the boss's barred box.
    sim.player = createPlayer(keeperDomeCenterX(state), KEEPER_FLOOR_Y - 60 - h, h)
    const bar = keeperEchoBar(state)
    expect(bar, 'round 3 bars the dome').not.toBeNull()
    const echoBox = echoBoxAt({ x: sim.player.x, y: sim.player.y, w: PLAYER_W, h: sim.player.h })
    step(sim, { echoPressed: true })
    const refused = refusalOf(sim)
    expect(refused?.reason).toBe('wall')
    expect(refused?.box, 'the sign stands where the Echo would have been').toEqual(echoBox)
    expect(refused?.parts, 'the plate sits on the boss’s own box, where it overlaps the Echo').toEqual([
      {
        x: Math.max(echoBox.x, bar!.x),
        y: Math.max(echoBox.y, bar!.y),
        w: Math.min(echoBox.x + echoBox.w, bar!.x + bar!.w) - Math.max(echoBox.x, bar!.x),
        h: Math.min(echoBox.y + echoBox.h, bar!.y + bar!.h) - Math.max(echoBox.y, bar!.y),
      },
    ])
    const j = juiceOf(sim)
    expect([j.refusedCue, j.refusedText]).toEqual([ECHO_REFUSED_F, NO_ROOM_TEXT])
    expect(j.wallSign).toEqual({ box: refused?.box, parts: refused?.parts })
  })

  it('a rope net with the charge spent: JUMP THEN C, not TOUCH THE GROUND (the net keeps the charge)', () => {
    const sim = createSim(NET)
    for (let i = 0; i < 4; i++) step(sim)
    walkToColumn(sim, 5)
    // Jump, spend the air charge by leaving a ghost mid-air, then hold up to grab the net on the way.
    step(sim, { jump: true, jumpPressed: true })
    step(sim, { jump: true })
    step(sim, { jump: true, echoPressed: true })
    expect(sim.field.echoes).toHaveLength(1)
    expect(sim.field.airCharges, 'the mid-air Echo spent the charge').toBe(0)
    let grabbed = false
    for (let i = 0; i < 40 && !grabbed; i++) {
      step(sim, { jump: true, up: true })
      grabbed = sim.player.climb
    }
    expect(grabbed, 'holding up at the net grabs it, with the charge still spent').toBe(true)
    expect(sim.field.airCharges).toBe(0)
    step(sim, { up: true, echoPressed: true })
    expect(refusalOf(sim)?.reason, 'the placement said net, not charge').toBe('net')
    const j = juiceOf(sim)
    expect([j.refusedCue, j.refusedText]).toEqual([ECHO_REFUSED_F, ECHO_REFUSED_TEXT])
    expect(j.wallSign).toBeNull()
  })

  it('a press just above the floor, landing on the same step: the placement said wall, so NO ROOM and the sign', () => {
    const sim = createSim(FLAT)
    for (let i = 0; i < 4; i++) step(sim)
    step(sim, { jump: true, jumpPressed: true })
    // Fall back to the floor: stop on the last airborne step, whose Echo box would stick in the floor tile.
    let nearFloor = false
    for (let i = 0; i < 120 && !nearFloor; i++) {
      if (sim.player.y + sim.player.h >= 112 - 3 && !sim.player.grounded) {
        nearFloor = true
        break
      }
      step(sim, { jump: true })
    }
    expect(nearFloor, 'an airborne step just above the floor').toBe(true)
    expect(sim.player.grounded).toBe(false)
    step(sim, { jump: true, echoPressed: true })
    expect(sim.player.grounded, 'he landed on the step of the press').toBe(true)
    expect(refusalOf(sim)?.reason).toBe('wall')
    const j = juiceOf(sim)
    expect([j.refusedCue, j.refusedText]).toEqual([ECHO_REFUSED_F, NO_ROOM_TEXT])
    expect(j.wallSign, 'the wall sign marks where the Echo would have stood').not.toBeNull()
  })

  it('World 3: a tap of C while an Echo is alive and a warp is possible says ONE ECHO, not silence', () => {
    const sim = createSim(parseLevel(LEVEL_3_1_ROWS), undefined, simRulesFor('3-1'))
    step(sim, { jump: true, jumpPressed: true })
    for (let i = 0; i < 6; i++) step(sim, { jump: true })
    step(sim, { jump: true, echoPressed: true })
    expect(sim.field.echoes, 'the mid-air press placed an Echo').toHaveLength(1)
    // Walk off the ghost while falling so he lands on solid ground: the charge refills there.
    for (let i = 0; i < 120 && !sim.player.grounded; i++) step(sim, { right: true })
    expect(sim.player.grounded).toBe(true)
    expect(sim.field.airCharges, 'on solid ground the charge is back').toBe(1)
    step(sim, { echoPressed: true })
    expect(refusalOf(sim)?.reason).toBe('one-echo')
    const j = juiceOf(sim)
    expect([j.refusedCue, j.refusedText]).toEqual([ECHO_REFUSED_F, ONE_ECHO_TEXT])
  })

  it('a charge refusal on a tread, a deck or his own Echo still says TOUCH THE GROUND', () => {
    // The same flat room, with the charge spent on his own Echo: the placement said charge.
    const sim = createSim(FLAT)
    for (let i = 0; i < 4; i++) step(sim)
    step(sim, { jump: true, jumpPressed: true })
    for (let i = 0; i < 10; i++) step(sim, { jump: true })
    step(sim, { jump: true, echoPressed: true })
    for (let i = 0; i < 120 && !(sim.player.grounded && sim.player.y < 112 - 14); i++) step(sim)
    step(sim, { echoPressed: true })
    expect(refusalOf(sim)?.reason).toBe('charge')
    const j = juiceOf(sim)
    expect([j.refusedCue, j.refusedText]).toEqual([ECHO_REFUSED_F, NO_CHARGE_TEXT])
  })
})
