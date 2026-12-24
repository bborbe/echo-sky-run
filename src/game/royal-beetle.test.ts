// World 5's Royal Beetle, driven through the real `stepSim`: the walk and its turns, the ordinary
// walker while a lamp burns, the shake and the raised spikes when the last lamp goes out, the solid
// body nobody gets past, and the folding when the lamps burn again (restart, death, next flag).

import { describe, expect, it } from 'vitest'
import { SoundWatcher } from '../audio/events.ts'
import { PLAYER_W, TILE } from '../physics/constants.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { NO_ASSISTS } from './assists.ts'
import { ROYAL_BEETLE_FOLD_F, ROYAL_BEETLE_RAISED_H, ROYAL_BEETLE_SHAKE_F, ROYAL_BEETLE_SPIKES_PX, type RoyalBeetleState } from './enemies.ts'
import { createSim, stepSim, type SimInput, type SimState } from './sim.ts'
import type { EchoRoomRule } from './echo-rooms.ts'

const STILL: SimInput = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false }
const RIGHT: SimInput = { ...STILL, right: true }

const W = 40
const FLOOR = 8

/** A flat 40 x 10 room: floor row 8, spawn col 2, goal col 38, one Royal Beetle at `beetleCol`. */
function flatMap(
  beetleCol: number,
  options: { readonly gap?: readonly [number, number]; readonly checkpoint?: number; readonly pillar?: boolean } = {},
): string[] {
  const g = Array.from({ length: 10 }, () => Array.from({ length: W }, () => '.'))
  for (let c = 0; c < W; c++) {
    g[0][c] = c === 0 || c === W - 1 ? '#' : '.'
    g[FLOOR][c] = '#'
    g[FLOOR + 1][c] = '#'
  }
  for (let r = 0; r < 10; r++) {
    g[r][0] = '#'
    g[r][W - 1] = '#'
  }
  if (options.gap !== undefined) for (let c = options.gap[0]; c <= options.gap[1]; c++) g[FLOOR][c] = '.'
  g[FLOOR - 1][2] = 'S'
  if (options.pillar === true) {
    // A two-tile pillar under Pip's spawn: the beetle turns at its side and never reaches him.
    g[FLOOR - 2][2] = '#'
    g[FLOOR - 1][2] = '#'
    g[FLOOR - 3][2] = 'S'
  }
  g[FLOOR - 1][beetleCol] = 'y'
  if (options.checkpoint !== undefined) g[FLOOR - 1][options.checkpoint] = 'C'
  g[FLOOR - 1][W - 2] = 'F'
  return g.map((r) => r.join(''))
}

function room(echoes: number | null, won: EchoRoomRule['won'] = []): EchoRoomRule {
  return { echoes, picture: 'stands', sign: { col: 1, row: 1 }, won }
}

const ALL_WON: EchoRoomRule['won'] = [{ col: 0, row: 0, cols: W, rows: 10 }]

function simOf(rows: readonly string[], rule: EchoRoomRule | null = room(1)): SimState {
  const rules = rule === null ? {} : { echoRooms: [rule] }
  return createSim(parseLevel(rows), NO_ASSISTS, rules)
}

/** Jump from where Pip stands and press the Echo key on frame 7 (spends the room's last lamp). */
function jumpAndSpendEcho(sim: SimState, drift: SimInput = STILL): void {
  stepSim(sim, { ...drift, jump: true, jumpPressed: true })
  for (let i = 1; i <= 7; i++) stepSim(sim, { ...drift, jump: true, ...(i === 7 ? { echoPressed: true } : {}) })
}

function land(sim: SimState, drift: SimInput = STILL): void {
  let guard = 0
  while (!sim.player.grounded && guard++ < 200) stepSim(sim, { ...drift, jump: sim.player.vy < 0 })
  expect(sim.player.grounded, 'Pip landed').toBe(true)
}

const beetle = (sim: SimState) => sim.enemies.enemies.find((e) => e.kind === 'royal-beetle')

describe('a Royal Beetle in a room without a limit', () => {
  it('walks at half a pixel a frame, turns at a wall and at the end of its floor, and never falls off', () => {
    // The beetle patrols cols 3..30: a pillar at col 2 stops it on the left, the floor ends at col 31 on
    // the right. Pip watches from the pillar's top.
    const sim = simOf(flatMap(20, { gap: [31, 38], pillar: true }), null)
    const b = beetle(sim)!
    const x0 = b.x
    for (let i = 0; i < 10; i++) stepSim(sim, STILL)
    expect(x0 - b.x).toBeCloseTo(5, 5)
    let minX = b.x
    let turned = false
    for (let i = 0; i < 800; i++) {
      stepSim(sim, STILL)
      if (b.vx > 0) turned = true
      minX = Math.min(minX, b.x)
    }
    expect(turned, 'turned at the pillar').toBe(true)
    expect(minX).toBeGreaterThanOrEqual(3 * TILE)
    // Walk right to the floor's end at col 31: it turns there and never drops.
    for (let i = 0; i < 1200 && b.vx > 0; i++) stepSim(sim, STILL)
    expect(b.vx, 'turned at the end of its floor').toBeLessThan(0)
    expect(b.x + b.w).toBeLessThanOrEqual(31 * TILE)
    expect(b.y + b.h).toBe(FLOOR * TILE)
    expect(b.royalState).toBe('walk')
    expect(sim.deaths).toBe(0)
  })

  it('stays an ordinary walker when the Echo key is pressed: a stomp kills it and its side hurts', () => {
    const sim = simOf(flatMap(12), null)
    const b = beetle(sim)!
    // Jump and spend the Echo (no limit): the beetle stays walking, not shaking and not spiked.
    jumpAndSpendEcho(sim, RIGHT)
    expect(sim.echoesLeft).toBe(0)
    expect(b.royalState).toBe('walk')
    expect(b.h).toBe(16)
    land(sim, RIGHT)
    for (let i = 0; i < 40; i++) {
      stepSim(sim, STILL)
      expect(b.royalState).toBe('walk')
    }
  })

  it('its side hurts while a lamp burns: walking into it costs small Pip a life', () => {
    const sim = simOf(flatMap(4), null)
    for (let i = 0; i < 200 && sim.deaths === 0; i++) stepSim(sim, RIGHT)
    expect(sim.deaths, 'the side hit kills small Pip').toBe(1)
  })

  it('is killed by a stomp while a lamp burns', () => {
    const sim = simOf(flatMap(4), null)
    const b = beetle(sim)!
    // Stand still and jump straight up at frame 30 for 2 frames: the beetle walks under him and he lands on it.
    for (let f = 0; f < 200 && !b.dead; f++) {
      stepSim(sim, f === 30 ? { ...STILL, jump: true, jumpPressed: true } : { ...STILL, jump: f > 30 && f < 32 })
    }
    expect(b.dead, 'stomped while a lamp burns').toBe(true)
    expect(sim.deaths).toBe(0)
  })
})

describe('the last lamp goes out: shake, then spikes', () => {
  it('stops for 18 frames, shakes, then raises 20 px of spikes with a click; landing while shaking only bounces', () => {
    const sim = simOf(flatMap(14), room(1, ALL_WON))
    const b = beetle(sim)!
    const watcher = new SoundWatcher()
    jumpAndSpendEcho(sim)
    expect(sim.echoesLeft).toBe(0)
    // The moment the Echo is left the beetle stops and shakes.
    expect(b.royalState).toBe('shake')
    const x = b.x
    let shakes = 0
    while (b.royalState === 'shake' && shakes < 60) {
      const input = STILL
      watcher.before(sim, input)
      stepSim(sim, input)
      const events = watcher.after(sim, input)
      if ((b.royalState as RoyalBeetleState | undefined) === 'spiked') expect(events).toContain('royal-beetle-spikes')
      if (b.royalState === 'shake') {
        expect(b.x, 'stopped while shaking').toBe(x)
        expect(b.h).toBe(16)
      }
      shakes++
    }
    expect(b.royalState).toBe('spiked')
    expect(shakes).toBe(ROYAL_BEETLE_SHAKE_F)
    expect(b.h).toBe(ROYAL_BEETLE_RAISED_H)
    expect(b.h).toBe(16 + ROYAL_BEETLE_SPIKES_PX)
    expect(b.y + b.h, 'feet stay on the floor').toBe(FLOOR * TILE)
    // It walks on: 20 frames later it has moved half a pixel a frame in its direction.
    const x1 = b.x
    for (let i = 0; i < 20; i++) stepSim(sim, STILL)
    expect(Math.abs(b.x - x1)).toBeCloseTo(10, 5)
    expect(sim.deaths).toBe(0)
  })

  it('a landing during the shake only bounces Pip off: the beetle lives and Pip is not hurt', () => {
    const sim = simOf(flatMap(4), room(1, ALL_WON))
    const b = beetle(sim)!
    // A short hop, drifting right, with the Echo left on frame 7: Pip comes down on the beetle while it shakes.
    stepSim(sim, { ...RIGHT, jump: true, jumpPressed: true })
    let bounced = false
    for (let i = 1; i < 120 && !bounced; i++) {
      stepSim(sim, { ...RIGHT, jump: i < 4, ...(i === 7 ? { echoPressed: true } : {}) })
      if (sim.stomped.includes(b)) bounced = true
    }
    expect(bounced, 'landed on the shaking beetle').toBe(true)
    expect(b.royalState, 'still shaking on the landing frame').toBe('shake')
    expect(b.dead, 'a landing while it shakes does not kill it').toBe(false)
    expect(sim.deaths).toBe(0)
  })

  it('raised, hurts from every side at once, without a wind-up', () => {
    const sim = simOf(flatMap(10), room(1, ALL_WON))
    const b = beetle(sim)!
    jumpAndSpendEcho(sim)
    land(sim)
    for (let i = 0; i < 40 && b.royalState !== 'spiked'; i++) stepSim(sim, STILL)
    expect(b.royalState).toBe('spiked')
    // Put Pip beside it and walk into its side: the first touch kills (small Pip, no wind-up needed).
    sim.player.x = b.x - PLAYER_W - 4
    sim.player.y = FLOOR * TILE - sim.player.h
    sim.player.vx = 0
    sim.player.vy = 0
    sim.player.grounded = true
    let frames = 0
    while (sim.deaths === 0 && frames++ < 40) stepSim(sim, RIGHT)
    expect(sim.deaths, 'touching the raised side hurts at once').toBe(1)
  })
})

describe('raised, it is solid: nobody gets past it', () => {
  /** Raise the beetle and line Pip up on its left, `gap` px away. */
  function raised(beetleCol: number, power: 'small' | 'super', invincible: boolean): SimState {
    const rules = { echoRooms: [room(1, ALL_WON)] }
    const sim = createSim(parseLevel(flatMap(beetleCol)), invincible ? { ...NO_ASSISTS, invincible: true } : NO_ASSISTS, rules)
    const b = beetle(sim)!
    jumpAndSpendEcho(sim)
    land(sim)
    for (let i = 0; i < 40 && b.royalState !== 'spiked'; i++) stepSim(sim, STILL)
    expect(b.royalState).toBe('spiked')
    if (power === 'super') {
      sim.power = 'super'
      sim.player.h = 26
      sim.player.y = FLOOR * TILE - 26
    }
    sim.player.x = b.x - PLAYER_W - 2
    sim.player.y = FLOOR * TILE - sim.player.h
    sim.player.vx = 0
    sim.player.vy = 0
    sim.player.grounded = true
    return sim
  }

  it.each([
    ['small Pip', 'small', false],
    ['grown Pip', 'super', false],
    ['grown Pip with the invincibility assist', 'super', true],
    ['small Pip with the invincibility assist', 'small', true],
  ] as const)('%s cannot walk through the raised beetle', (_name, power, invincible) => {
    const sim = raised(12, power, invincible)
    const b = beetle(sim)!
    const left = b.x
    let behind = true
    for (let i = 0; i < 240; i++) {
      stepSim(sim, RIGHT)
      // A death puts him back at the spawn, left of the beetle.
      if (sim.deaths > 0) break
      // Walking into it he is blocked flush at its near edge, never inside it and never past it.
      if (sim.player.x + PLAYER_W > b.x + 0.001) behind = false
      expect(sim.player.x + PLAYER_W, 'blocked at the near edge').toBeLessThanOrEqual(b.x + 0.001)
    }
    // Still on the near side: behind it (or back at the spawn after a death).
    expect(behind).toBe(true)
    if (sim.deaths === 0) expect(sim.player.x + PLAYER_W).toBeLessThanOrEqual(b.x + 0.001)
    else expect(sim.player.x).toBeLessThan(left + 16)
  })
})

describe('the spikes stay up while the supply is empty and fold when the lamps burn again', () => {
  it('stays spiked until a room restart, which folds it back to a walker', () => {
    const sim = simOf(flatMap(16), room(1, []))
    const b = beetle(sim)!
    jumpAndSpendEcho(sim)
    land(sim)
    for (let i = 0; i < 40 && b.royalState !== 'spiked'; i++) stepSim(sim, STILL)
    expect(b.royalState).toBe('spiked')
    // Let the Echo fade, then the restart grace runs and the room restarts at the spawn.
    for (let i = 0; i < 400 && sim.roomRestarts === 0; i++) stepSim(sim, STILL)
    expect(sim.roomRestarts).toBe(1)
    expect(sim.echoesLeft).toBe(1)
    // The lamps are lit again: the beetle folds and walks as before.
    stepSim(sim, STILL)
    expect(b.royalState).toBe('walk')
    expect(b.h).toBe(16)
    expect(b.y + b.h).toBe(FLOOR * TILE)
    expect(sim.player.x).toBe(2 * TILE)
  })

  it('folds on a death, and stays dead once killed, as every enemy does', () => {
    const sim = simOf(flatMap(10), room(1, ALL_WON))
    const b = beetle(sim)!
    jumpAndSpendEcho(sim)
    land(sim)
    for (let i = 0; i < 40 && b.royalState !== 'spiked'; i++) stepSim(sim, STILL)
    expect(b.royalState).toBe('spiked')
    // Walk into it: the raised side kills small Pip; the lamps burn again at the respawn.
    sim.player.x = b.x - PLAYER_W - 4
    sim.player.y = FLOOR * TILE - sim.player.h
    let guard = 0
    while (sim.deaths === 0 && guard++ < 60) stepSim(sim, RIGHT)
    expect(sim.deaths).toBe(1)
    expect(sim.echoesLeft).toBe(1)
    stepSim(sim, STILL)
    expect(b.royalState, 'folds when the lamps lit again').toBe('fold')
    expect(b.h).toBe(16)
    for (let i = 0; i < ROYAL_BEETLE_FOLD_F + 1; i++) stepSim(sim, STILL)
    expect(b.royalState, 'folded: an ordinary walker again').toBe('walk')
  })

  it('goes back to its start when it stands where Pip comes back, so one death does not become many', () => {
    const sim = simOf(flatMap(25), room(1, ALL_WON))
    const b = beetle(sim)!
    const home = b.x
    // It has walked to the respawn place and touches Pip there: small Pip dies on the spot he returns to.
    b.x = sim.player.x + PLAYER_W - 2
    b.y = FLOOR * TILE - b.h
    for (let i = 0; i < 60 && sim.deaths === 0; i++) stepSim(sim, STILL)
    expect(sim.deaths).toBe(1)
    expect(Math.abs(b.x - home), 'the beetle is back at its start').toBeLessThanOrEqual(1)
    for (let i = 0; i < 120; i++) stepSim(sim, STILL)
    expect(sim.deaths, 'no further death without a key pressed').toBe(1)
  })

  it('folds at the next flag, which fills the room supply again', () => {
    const sim = createSim(parseLevel(flatMap(34, { checkpoint: 30 })), NO_ASSISTS, {
      echoRooms: [room(1, ALL_WON), room(1, ALL_WON)],
    })
    const b = beetle(sim)!
    jumpAndSpendEcho(sim)
    land(sim)
    for (let i = 0; i < 40 && b.royalState !== 'spiked'; i++) stepSim(sim, STILL)
    expect(b.royalState).toBe('spiked')
    // Walk past the checkpoint flag: the next room starts with its Echo and the spikes fold.
    for (let i = 0; i < 1200 && sim.echoRoom === 0; i++) stepSim(sim, RIGHT)
    expect(sim.echoRoom, 'the checkpoint was claimed').toBe(1)
    stepSim(sim, STILL)
    expect(b.royalState).toBe('walk')
  })
})
