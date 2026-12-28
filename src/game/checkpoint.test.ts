import { describe, expect, it } from 'vitest'
import { PLAYER_W, TILE } from '../physics/constants.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { createSim, respawnPlayer, stepSim, type SimState } from './sim.ts'

/**
 * A flat room with the checkpoint on a raised tile and open air above and below it, so the player can
 * be placed over it (a jump over) or under it (a lower route) without touching a solid. The claim is
 * still decided by `stepSim`; the placement only sets a position the level geometry permits.
 *
 * The checkpoint sits at column 14 of 24 — at or past the midpoint, so it is the flag that grants
 * Super. An earlier one is a pure respawn; the two-checkpoint room below proves both halves.
 */
const ROWS = [
  '########################',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '..............C.........',
  '........................',
  '........................',
  '........................',
  '..S..................F..',
  '########################',
]

const MAP = parseLevel(ROWS)

const IDLE = {
  left: false,
  right: false,
  jump: false,
  jumpPressed: false,
  sprint: false,
  echoPressed: false,
} as const

/** Put the player's box at a spot the level allows, at rest, then let `stepSim` judge the claim. */
function placePlayer(sim: SimState, x: number, y: number): void {
  sim.player.x = x
  sim.player.y = y
  sim.player.vx = 0
  sim.player.vy = 0
  sim.player.grounded = false
}

function claimed(sim: SimState): boolean {
  const cp = sim.checkpoint
  return cp !== null && sim.respawn.x === cp.x && sim.respawn.y === cp.y
}

function newSim(): { sim: SimState; cp: { x: number; y: number } } {
  const sim = createSim(MAP)
  const cp = sim.checkpoint
  expect(cp).not.toBeNull()
  return { sim, cp: cp! }
}

describe('the checkpoint claim', () => {
  it('claims when the player jumps over the checkpoint, clear of its tile', () => {
    const { sim, cp } = newSim()
    // Entirely above the checkpoint tile: the old tile-overlap gate could never fire here.
    placePlayer(sim, cp.x - PLAYER_W / 2, cp.y - 36)
    expect(sim.player.y + sim.player.h).toBeLessThanOrEqual(cp.y)
    expect(claimed(sim)).toBe(false)

    stepSim(sim, IDLE)

    expect(claimed(sim)).toBe(true)
  })

  it('claims when the player passes below the checkpoint on a lower route', () => {
    const { sim, cp } = newSim()
    // Below the tile: the old gate's `p.y < y + TILE` term excluded this route.
    placePlayer(sim, cp.x - PLAYER_W / 2, cp.y + 16 + 8)
    expect(sim.player.y).toBeGreaterThanOrEqual(cp.y + 16)
    expect(claimed(sim)).toBe(false)

    stepSim(sim, IDLE)

    expect(claimed(sim)).toBe(true)
  })

  it('stores the checkpoint position, never the player position at the moment of passing', () => {
    const { sim, cp } = newSim()
    const passingY = cp.y - 36
    placePlayer(sim, cp.x - PLAYER_W / 2, passingY)

    stepSim(sim, IDLE)

    expect(sim.respawn).toEqual({ x: cp.x, y: cp.y })
    expect(sim.respawn.y).not.toBe(passingY)
  })

  it('does not claim before the column and keeps the claim after a second crossing and respawn', () => {
    const { sim, cp } = newSim()
    const spawn = { ...sim.respawn }

    // Left of the checkpoint column: no claim.
    placePlayer(sim, cp.x - 24, spawn.y)
    stepSim(sim, IDLE)
    expect(claimed(sim)).toBe(false)

    // Across the column, jumping over it: claimed.
    placePlayer(sim, cp.x - PLAYER_W / 2, cp.y - 36)
    stepSim(sim, IDLE)
    expect(claimed(sim)).toBe(true)

    // A second crossing does not un-claim it.
    placePlayer(sim, cp.x - PLAYER_W / 2, cp.y - 36)
    stepSim(sim, IDLE)
    expect(claimed(sim)).toBe(true)

    // A death respawns at the checkpoint and leaves it claimed.
    respawnPlayer(sim)
    expect(sim.respawn).toEqual({ x: cp.x, y: cp.y })
    expect(sim.player.x).toBe(cp.x)
  })

  it('still grants Super when the player reaches the checkpoint tile', () => {
    const { sim, cp } = newSim()
    expect(sim.power).toBe('small')
    // On the tile, not merely over its column: the tier is earned by reaching the flag.
    placePlayer(sim, cp.x - PLAYER_W / 2, cp.y)

    stepSim(sim, IDLE)

    expect(claimed(sim)).toBe(true)
    expect(sim.power).toBe('super')
  })

  it('marks the growth frame for the shell, and clears it on the next step', () => {
    const { sim, cp } = newSim()
    placePlayer(sim, cp.x - PLAYER_W / 2, cp.y)
    stepSim(sim, IDLE)
    expect(sim.power).toBe('super')
    expect(sim.flagGrew, 'the step that grew Pip is marked').toBe(true)
    stepSim(sim, IDLE)
    expect(sim.flagGrew, 'the mark is one frame only').toBe(false)
  })

  it('marks nothing when the flag cannot grow him under a low ceiling: FLAG MAKES YOU BIG only when he really grows', () => {
    // Floor at row 10, ceiling at row 8: one 16 px row between them, enough for small Pip (14) but
    // not for Super (26). The midpoint flag is under that ceiling, so `setTier` keeps him small.
    const cols = 40
    const row = (cells: Readonly<Record<number, string>> = {}): string => {
      const out = Array.from({ length: cols }, () => '.')
      for (const [col, ch] of Object.entries(cells)) out[Number(col)] = ch
      return out.join('')
    }
    const low = parseLevel([
      row(), row(), row(), row(), row(), row(), row(), row(),
      '#'.repeat(cols),
      row({ 1: 'S', 30: 'C', 38: 'F' }),
      '#'.repeat(cols),
    ])
    const sim = createSim(low)
    const cp = sim.superCheckpoint
    if (cp == null) throw new Error('the room has no midpoint flag')
    placePlayer(sim, cp.x - PLAYER_W / 2, cp.y)
    stepSim(sim, IDLE)
    expect(sim.power, 'no room to grow: he stays small').toBe('small')
    expect(sim.flagGrew, 'and the bubble is not told he grew').toBe(false)
  })
})

/** A flat 40-column room: an early respawn point at 10 and the midpoint flag at 30 (midpoint 20). */
const WIDE_COLS = 40

function wideRow(cells: Readonly<Record<number, string>>): string {
  const row = Array.from({ length: WIDE_COLS }, () => '.')
  for (const [col, ch] of Object.entries(cells)) row[Number(col)] = ch
  return row.join('')
}

const WIDE = [
  '#'.repeat(WIDE_COLS),
  wideRow({}),
  wideRow({}),
  wideRow({}),
  wideRow({}),
  wideRow({}),
  wideRow({}),
  wideRow({}),
  wideRow({}),
  wideRow({}),
  wideRow({ 1: 'S', 10: 'C', 30: 'C', 38: 'F' }),
  '#'.repeat(WIDE_COLS),
]
const WIDE_MAP = parseLevel(WIDE)

describe('multiple checkpoints', () => {
  it('carries both flags, in level order', () => {
    const sim = createSim(WIDE_MAP)
    expect(sim.checkpoints).toHaveLength(2)
    expect(sim.checkpoints[0].x).toBeLessThan(sim.checkpoints[1].x)
    // The midpoint flag is the one that grants Super: the first `C` at or past column 20.
    expect(sim.superCheckpoint?.x).toBe(30 * TILE)
  })

  it('respawns Pip at each flag once he has passed it, and never at the one ahead', () => {
    const sim = createSim(WIDE_MAP)
    const spawnX = sim.respawn.x

    // Pass the early flag: it claims the respawn point, and a death puts Pip back there.
    placePlayer(sim, 10 * TILE - PLAYER_W / 2, 10 * TILE)
    stepSim(sim, IDLE)
    expect(sim.respawn.x).toBe(10 * TILE)
    respawnPlayer(sim)
    expect(sim.player.x).toBe(10 * TILE)
    expect(sim.player.x).not.toBe(spawnX)

    // Pass the midpoint flag: the respawn point moves on, and a death puts him back there.
    placePlayer(sim, 30 * TILE - PLAYER_W / 2, 10 * TILE)
    stepSim(sim, IDLE)
    expect(sim.respawn.x).toBe(30 * TILE)
    respawnPlayer(sim)
    expect(sim.player.x).toBe(30 * TILE)
  })

  it('grants Super only at the midpoint flag — the early respawn point leaves Pip Small', () => {
    const sim = createSim(WIDE_MAP)
    expect(sim.power).toBe('small')

    placePlayer(sim, 10 * TILE - PLAYER_W / 2, 10 * TILE)
    stepSim(sim, IDLE)
    expect(sim.power, 'an early respawn point is a pure respawn').toBe('small')

    placePlayer(sim, 30 * TILE - PLAYER_W / 2, 10 * TILE)
    stepSim(sim, IDLE)
    expect(sim.power, 'the midpoint flag grants Super').toBe('super')
  })
})

/** One room, one flag on a ledge, with a passage under it: `C` claims at any height, `f` from its own floor up. */
function ledgeRoom(flag: 'C' | 'f'): SimState {
  return createSim(
    parseLevel([
      '........................',
      '........................',
      '........................',
      '........................',
      `..............${flag}.........`,
      '............#####.......',
      '........................',
      '........................',
      '..S..................F..',
      '########################',
    ]),
  )
}

describe('a checkpoint that claims only from its own floor up', () => {
  const FLAG = { x: 14 * TILE, y: 4 * TILE }
  const FLOOR = 5 * TILE

  /** Put Pip's feet at `feet` in the flag's column for one step and report whether that claimed it. */
  function claimsAt(flag: 'C' | 'f', feet: number): boolean {
    const sim = ledgeRoom(flag)
    placePlayer(sim, FLAG.x, feet - sim.player.h)
    stepSim(sim, IDLE)
    return sim.respawn.x === FLAG.x && sim.respawn.y === FLAG.y
  }

  it('is claimed by standing on its floor and by flying over it at any height', () => {
    expect(claimsAt('f', FLOOR)).toBe(true)
    expect(claimsAt('f', FLOOR - TILE)).toBe(true)
    expect(claimsAt('f', FLOOR - 2.5 * TILE)).toBe(true)
    expect(claimsAt('f', FLOOR - 4 * TILE)).toBe(true)
  })

  it('is not claimed on the route underneath', () => {
    expect(claimsAt('f', 9 * TILE)).toBe(false)
    expect(claimsAt('f', FLOOR + TILE + 20)).toBe(false)
  })

  it('is not claimed from the storey over its room, and is claimed at any height inside it', () => {
    const roofed = (flag: 'C' | 'f', feet: number): boolean => {
      const sim = createSim(
        parseLevel([
          '........................',
          '........................',
          '..S.....................',
          '########################',
          '........................',
          '........................',
          '........................',
          `..............${flag}......F..`,
          '########################',
        ]),
      )
      placePlayer(sim, FLAG.x, feet - sim.player.h)
      stepSim(sim, IDLE)
      return sim.respawn.x === FLAG.x
    }
    expect(roofed('f', 3 * TILE)).toBe(false)
    expect(roofed('C', 3 * TILE)).toBe(true)
    for (const feet of [8 * TILE, 6 * TILE, 5 * TILE + 2]) expect(roofed('f', feet), `feet at ${feet}`).toBe(true)
  })

  it('stays claimable after Pip passed below it', () => {
    const sim = ledgeRoom('f')
    for (let f = 0; f < 300 && sim.player.x < 20 * TILE; f++) stepSim(sim, { ...IDLE, right: true })
    expect(sim.player.x).toBeGreaterThanOrEqual(20 * TILE)
    expect(sim.respawn.x).toBe(2 * TILE)
    placePlayer(sim, FLAG.x, FLOOR - sim.player.h)
    stepSim(sim, IDLE)
    expect(sim.respawn).toEqual(FLAG)
  })

  it('leaves the plain flag in the same room claiming at every one of those heights', () => {
    for (const feet of [FLOOR, FLOOR - TILE, FLOOR - 2.5 * TILE, 9 * TILE, FLOOR + TILE + 20, FLOOR - 4 * TILE]) {
      expect(claimsAt('C', feet), `feet at ${feet}`).toBe(true)
    }
  })
})
