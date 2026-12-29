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
import { createSim, respawnPlayer, stepSim, warpReady, type SimInput, type SimState } from './sim.ts'
import { WARP_HOLD_F } from '../echo/echo.ts'
import { LEVEL_ROWS as WARP_ROWS } from '../levels/test/test-warp.level.ts'

const IDLE: SimInput = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false }

function step(sim: SimState, input: Partial<SimInput> = {}): void {
  stepSim(sim, { ...IDLE, ...input })
}

/** The placement's own refusal on the sim, if the last step refused the press. */
function refusalOf(sim: SimState): { reason: string; box?: { x: number; y: number; w: number; h: number }; parts?: readonly { x: number; y: number; w: number; h: number }[] } | null {
  return (sim as unknown as { echoRefusal?: { reason: string; box?: { x: number; y: number; w: number; h: number }; parts?: readonly { x: number; y: number; w: number; h: number }[] } | null }).echoRefusal ?? null
}

/** The step facts the shell builds from the sim after a press, and the juice that shows them. */
function juiceOf(sim: SimState, echoPressed = true): Juice {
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
    echoPressed,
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

function level31(): SimState {
  return createSim(parseLevel(LEVEL_3_1_ROWS), undefined, simRulesFor('3-1'))
}

/** Jump, leave an Echo mid-air, and walk right until Pip stands on solid ground (the charge refills there). */
function placeMidAir(sim: SimState): void {
  step(sim, { jump: true, jumpPressed: true })
  for (let i = 0; i < 6; i++) step(sim, { jump: true })
  step(sim, { jump: true, echoPressed: true })
  expect(sim.field.echoes, 'the mid-air press placed an Echo').toHaveLength(1)
}

function landOnGround(sim: SimState): void {
  for (let i = 0; i < 240 && !(sim.player.grounded && sim.field.airCharges === 1); i++) step(sim, { right: true })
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

  it('World 3: a tap of C on the ground with an Echo alive shows nothing at the press and ONE ECHO at the release', () => {
    const sim = level31()
    placeMidAir(sim)
    landOnGround(sim)
    expect(sim.player.grounded).toBe(true)
    expect(sim.field.airCharges, 'on solid ground the charge is back').toBe(1)
    expect(sim.field.echoes).toHaveLength(1)
    expect(warpReady(sim)).toBe(true)
    // The press may begin a warp hold: nothing is said yet.
    step(sim, { echoPressed: true, echoHeldF: 1 })
    expect(refusalOf(sim), 'nothing at the press').toBeNull()
    expect(juiceOf(sim).refusedCue, 'no bubble at the press').toBe(0)
    // Let go before the warp fires: the placement's own reason, ONE ECHO, shows now.
    step(sim, { echoHeldF: 0 })
    expect(refusalOf(sim)?.reason).toBe('one-echo')
    const j = juiceOf(sim, false)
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

describe('a press that may begin a warp hold', () => {
  function holdFrames(sim: SimState, frames: number): { refused: (string | null)[]; texts: (string | null)[]; fired: boolean[] } {
    const refused: (string | null)[] = []
    const texts: (string | null)[] = []
    const fired: boolean[] = []
    for (let i = 1; i <= frames; i++) {
      step(sim, { echoPressed: i === 1, echoHeldF: i })
      const j = juiceOf(sim, i === 1)
      refused.push(refusalOf(sim)?.reason ?? null)
      texts.push(j.refusedCue > 0 ? j.refusedText : null)
      fired.push(sim.warpFired)
    }
    return { refused, texts, fired }
  }

  it('warp in the air: the hold fires with no refusal on any frame', () => {
    const sim = level31()
    placeMidAir(sim)
    expect(sim.player.grounded, 'still in the air').toBe(false)
    expect(sim.field.airCharges, 'the mid-air Echo spent the charge').toBe(0)
    expect(warpReady(sim)).toBe(true)
    const seen = holdFrames(sim, WARP_HOLD_F)
    expect(seen.fired.at(-1), 'the warp fired on the hold frame').toBe(true)
    expect(seen.refused, 'no refusal on any frame of the hold').toEqual(Array(WARP_HOLD_F).fill(null))
    expect(seen.texts, 'no bubble on any frame of the hold').toEqual(Array(WARP_HOLD_F).fill(null))
    expect(sim.warpRefused).toBe(false)
  })

  it('warp from the ground: the hold fires with no refusal on any frame', () => {
    const sim = level31()
    placeMidAir(sim)
    landOnGround(sim)
    expect(sim.player.grounded).toBe(true)
    expect(sim.field.airCharges).toBe(1)
    expect(warpReady(sim)).toBe(true)
    const seen = holdFrames(sim, WARP_HOLD_F)
    expect(seen.fired.at(-1), 'the warp fired on the hold frame').toBe(true)
    expect(seen.refused).toEqual(Array(WARP_HOLD_F).fill(null))
    expect(seen.texts).toEqual(Array(WARP_HOLD_F).fill(null))
  })

  it('tap in the air: nothing at the press, TOUCH THE GROUND at the release', () => {
    const sim = level31()
    placeMidAir(sim)
    expect(sim.field.airCharges).toBe(0)
    step(sim, { echoPressed: true, echoHeldF: 1 })
    expect([refusalOf(sim), juiceOf(sim).refusedCue], 'nothing at the press').toEqual([null, 0])
    step(sim, { echoHeldF: 0 })
    expect(refusalOf(sim)?.reason, 'the reason at the release').toBe('charge')
    const j = juiceOf(sim, false)
    expect([j.refusedCue, j.refusedText]).toEqual([ECHO_REFUSED_F, NO_CHARGE_TEXT])
  })

  it('tap on the ground: nothing at the press, ONE ECHO at the release', () => {
    const sim = level31()
    placeMidAir(sim)
    landOnGround(sim)
    step(sim, { echoPressed: true, echoHeldF: 1 })
    expect([refusalOf(sim), juiceOf(sim).refusedCue], 'nothing at the press').toEqual([null, 0])
    step(sim, { echoHeldF: 0 })
    expect(refusalOf(sim)?.reason).toBe('one-echo')
    const j = juiceOf(sim, false)
    expect([j.refusedCue, j.refusedText]).toEqual([ECHO_REFUSED_F, ONE_ECHO_TEXT])
  })

  it('a death drops the waiting reason: nothing is said after the respawn', () => {
    const sim = level31()
    placeMidAir(sim)
    landOnGround(sim)
    step(sim, { echoPressed: true, echoHeldF: 1 })
    expect(refusalOf(sim), 'the reason waits while the key is held').toBeNull()
    // Fall out of the map: the pit rule kills him and he respawns at the checkpoint.
    sim.player.y = sim.map.rows * TILE + 20
    step(sim, { echoHeldF: 2 })
    expect(sim.deaths, 'the pit killed him').toBe(1)
    step(sim, { echoHeldF: 0 })
    expect(refusalOf(sim), 'no late reason after the respawn').toBeNull()
    expect(juiceOf(sim, false).refusedCue, 'no bubble after the respawn').toBe(0)
  })

  it('a respawn (a room restart goes through it too) drops the waiting reason', () => {
    const sim = level31()
    placeMidAir(sim)
    landOnGround(sim)
    step(sim, { echoPressed: true, echoHeldF: 1 })
    expect(refusalOf(sim)).toBeNull()
    respawnPlayer(sim)
    step(sim, { echoHeldF: 0 })
    expect(refusalOf(sim)).toBeNull()
    expect(juiceOf(sim, false).refusedCue).toBe(0)
  })

  it('a refused warp: no refusal during the hold, only the warp’s own words', () => {
    const sim = createSim(parseLevel(WARP_ROWS), undefined, simRulesFor('test-warp'))
    // Walk to the piston's column (col 20 → x 320), jump and leave an Echo above its retracted head.
    for (let i = 0; i < 600 && sim.player.x < 320; i++) step(sim, { right: true })
    let placed = false
    for (let i = 0; i < 45; i++) {
      const atApex = sim.player.vy >= 0 && sim.player.y < 120 && !placed
      step(sim, { jump: i < 2, jumpPressed: i === 0, echoPressed: atApex })
      if (atApex) placed = true
    }
    expect(sim.field.echoes).toHaveLength(1)
    // Walk clear of the column so the rising rod does not engulf Pip, then settle.
    for (let i = 0; i < 40; i++) step(sim, { left: true })
    for (let i = 0; i < 120 && Math.abs(sim.player.vx) > 0.01; i++) step(sim)
    // Wait until the rod has risen into the Echo's box: the warp can no longer be accepted.
    let guard = 0
    while (guard++ < 240 && sim.field.echoes.length > 0 && warpReady(sim)) step(sim)
    expect(warpReady(sim), 'the rod blocks the warp').toBe(false)
    expect(sim.field.echoes, 'the Echo is still alive').toHaveLength(1)
    // The hold: the press is held back (a warp may begin); the warp fires on the threshold and is
    // refused, so only the warp's own words are left — no refusal on any frame of the hold.
    const seen = holdFrames(sim, WARP_HOLD_F)
    expect(seen.refused, 'no placement refusal on any frame of the hold').toEqual(Array(WARP_HOLD_F).fill(null))
    expect(seen.texts, 'no placement bubble on any frame of the hold').toEqual(Array(WARP_HOLD_F).fill(null))
    expect(sim.warpFired).toBe(true)
    expect(sim.warpRefused, 'the warp was refused').toBe(true)
    expect(sim.field.echoes, 'a refused warp leaves the Echo alive').toHaveLength(1)
  })
})


describe('a death clears the NO ROOM mark and a room restart clears its own', () => {
  // A flat one-room map: a wall at each edge, the spawn right against the left wall, the goal at the right.
  // The spawn against the wall is 1-B's spawn: a press on the first step after a respawn is refused there
  // because the fresh player is not yet grounded, so the placement says wall (the playtest's P1 case).
  const WALL_ROWS = [
    '#........#',
    '#........#',
    '#........#',
    '#........#',
    '#........#',
    '#........#',
    '#S......F#',
    '##########',
  ]

  /** One fixed step the way the shell runs it: the sim, then the juice's tick and facts. */
  function shellStep(sim: SimState, juice: Juice, input: Partial<SimInput> = {}, queued = false): void {
    const deathsBefore = sim.deaths
    const restartsBefore = sim.roomRestarts
    const wasGrounded = sim.player.grounded
    const prevVy = sim.player.vy
    step(sim, input)
    const p = sim.player
    const box = { x: p.x, y: p.y, w: PLAYER_W, h: p.h }
    const refusal = refusalOf(sim)
    const facts: StepFacts = {
      inputDir: input.left === true ? -1 : input.right === true ? 1 : 0,
      grounded: p.grounded,
      wasGrounded,
      prevVy,
      vx: p.vx,
      vy: p.vy,
      player: box,
      stomps: [],
      died: sim.deaths > deathsBefore,
      deathBox: box,
      deathSuper: false,
      bigHit: false,
      baronHit: false,
      echoPlaced: null,
      echoRefused: refusal !== null,
      echoRefusal: (refusal?.reason ?? null) as StepFacts['echoRefusal'],
      echoWall: refusal?.reason === 'wall' && refusal.box !== undefined ? { box: refusal.box, parts: refusal.parts ?? [] } : null,
      flagGrew: sim.flagGrew,
      echoPressed: input.echoPressed === true,
      echoQueuedDuringHold: queued && input.echoPressed === true,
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
      roomRestarted: sim.roomRestarts > restartsBefore,
    }
    juice.tick()
    juice.observe(facts)
  }

  it('a press on the first step after a respawn keeps its sim result, leaves no mark, and a fresh press after it shows at once', () => {
    const sim = createSim(parseLevel(WALL_ROWS), undefined, {})
    const juice = new Juice()
    for (let i = 0; i < 5; i++) shellStep(sim, juice)
    expect(sim.player.grounded).toBe(true)
    // Die through the real pit rule: the respawn puts Pip back at the spawn against the wall.
    sim.player.y = sim.map.rows * TILE + 20
    shellStep(sim, juice)
    expect(sim.deaths, 'the pit killed him').toBe(1)
    expect(juice.deathHold, 'the death pop holds the world').toBeGreaterThan(0)
    // The shell holds the world for the death pop; a press made meanwhile stays latched.
    let held = 0
    while (juice.holding() && held++ < 60) juice.tickHold()
    expect(juice.holding(), 'the hold is over').toBe(false)
    // The first step after the hold is the respawn step: the press queued during the hold lands there, at the wall.
    shellStep(sim, juice, { echoPressed: true }, true)
    expect(refusalOf(sim)?.reason, 'the simulation keeps its own refusal of the press').toBe('wall')
    expect(juice.wallSign, 'no NO ROOM mark at the old place from the press made before the death').toBeNull()
    expect(juice.refusedCue, 'and no bubble').toBe(0)
    expect(juice.effects.some((e) => e.active && e.kind === 'fizzle'), 'and no fizzle').toBe(false)
    // A fresh press — not queued — on the first step after a death shows its mark and its reason at once.
    const freshSim = createSim(parseLevel(WALL_ROWS), undefined, {})
    const freshJuice = new Juice()
    for (let i = 0; i < 5; i++) shellStep(freshSim, freshJuice)
    freshSim.player.y = freshSim.map.rows * TILE + 20
    shellStep(freshSim, freshJuice)
    expect(freshSim.deaths, 'the pit killed him').toBe(1)
    held = 0
    while (freshJuice.holding() && held++ < 60) freshJuice.tickHold()
    shellStep(freshSim, freshJuice, { echoPressed: true })
    expect(refusalOf(freshSim)?.reason, 'the fresh press is refused by the wall').toBe('wall')
    expect(freshJuice.wallSign, 'a fresh press on the first step after a death shows its sign at once').not.toBeNull()
    expect([freshJuice.refusedCue, freshJuice.refusedText]).toEqual([ECHO_REFUSED_F, NO_ROOM_TEXT])
  })

  it('World 5: a room restart clears the refusal bubble, and a fresh press after it shows at once', () => {
    const sim = createSim(parseLevel(WALL_ROWS), undefined, {
      echoRooms: [{ echoes: 1, picture: 'stands', sign: { col: 1, row: 1 }, won: [] }],
    })
    const juice = new Juice()
    for (let i = 0; i < 5; i++) shellStep(sim, juice)
    // Spend the room's one Echo with a mid-air press away from the wall (the supply goes to zero).
    for (let i = 0; i < 240 && sim.player.x < 48; i++) shellStep(sim, juice, { right: true })
    shellStep(sim, juice, { jump: true, jumpPressed: true })
    for (let i = 1; i <= 7; i++) shellStep(sim, juice, { jump: true, ...(i === 7 ? { echoPressed: true } : {}) })
    expect(sim.field.echoes, 'the Echo was placed').toHaveLength(1)
    expect(sim.echoesLeft, 'the room supply is spent').toBe(0)
    let guard = 0
    while (!sim.player.grounded && guard++ < 200) shellStep(sim, juice, { jump: sim.player.vy < 0 })
    // Wait for the Echo to fade; the room's grace starts. A press now is refused for the spent supply.
    guard = 0
    while (sim.field.echoes.length > 0 && guard++ < 400) shellStep(sim, juice)
    expect(sim.field.echoes, 'the Echo faded').toHaveLength(0)
    expect(sim.roomRestarts, 'not restarted yet').toBe(0)
    shellStep(sim, juice, { echoPressed: true })
    expect(sim.echoLimitRefused, 'the spent supply refused the press').toBe(true)
    expect(juice.refusedCue, 'the bubble is up on the press step itself').toBe(ECHO_REFUSED_F)
    expect(juice.refusedText).toBe('NO ECHOES')
    // Stand still with that bubble visible: the grace runs out and the room restarts, and the bubble goes with it.
    guard = 0
    while (sim.roomRestarts === 0 && guard++ < 120) shellStep(sim, juice)
    expect(sim.roomRestarts, 'the room restarted').toBe(1)
    expect(sim.deaths, 'no life lost').toBe(0)
    expect(juice.refusedCue, 'the restart clears the bubble').toBe(0)
    // A fresh press after the restart shows its reason at once, on the press step itself (the supply is back, so jump at the wall).
    for (let i = 0; i < 240 && sim.player.x > 16; i++) shellStep(sim, juice, { left: true })
    shellStep(sim, juice, { jump: true, jumpPressed: true })
    for (let i = 1; i <= 7; i++) shellStep(sim, juice, { jump: true, ...(i === 7 ? { echoPressed: true } : {}) })
    expect(refusalOf(sim)?.reason).toBe('wall')
    expect(juice.wallSign, 'a fresh press after the restart shows its sign').not.toBeNull()
    expect([juice.refusedCue, juice.refusedText], 'the bubble is on its first frame, not faded in').toEqual([ECHO_REFUSED_F, NO_ROOM_TEXT])
  })
})
