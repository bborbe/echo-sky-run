import { describe, expect, it } from 'vitest'
import { PLAYER_W, TILE } from '../physics/constants.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { RESTART_GRACE_F, createSim, stepSim, type SimInput, type SimState } from './sim.ts'

const STILL: SimInput = {
  left: false,
  right: false,
  jump: false,
  jumpPressed: false,
  sprint: false,
  echoPressed: false,
  echoHeldF: 0,
}

/** A flat map with a `gap`-tile pit and a far floor `dhTiles` higher (negative = lower). */
function gapMap(gap: number, dhTiles: number) {
  const width = 24 + gap + 16
  const rows = 30
  const farRow = 9 - dhTiles
  const grid = Array.from({ length: rows }, (_, r) => {
    let line = ''
    for (let c = 0; c < width; c++) {
      let ch = '.'
      if (c === 0 || c === width - 1) ch = '#'
      else if (r === 9 && c < 24) ch = '#'
      else if (c >= 24 + gap && c < width - 1 && r >= farRow) ch = '#'
      if (c >= 24 + gap && r === farRow - 1 && c === 24 + gap + 8) ch = 'F'
      if (c === 2 && r === 8) ch = 'S'
      line += ch
    }
    return line
  })
  return { map: parseLevel(grid), lip: 24 * TILE, farX: (24 + gap) * TILE, farTop: farRow * TILE }
}

/** Can the real step cross: full-meter sprint, every take-off up to the lip, coyote frames included. */
function realStepCrosses(gap: number, dhTiles: number): boolean {
  const m = gapMap(gap, dhTiles)
  for (let tx = m.lip - 44; tx <= m.lip + 8; tx += 2) {
    const sim = createSim(m.map, undefined, {})
    sim.player.meter = 112
    let guard = 0
    while (sim.player.x < tx && guard++ < 200 && sim.player.y < 220) {
      stepSim(sim, { ...STILL, right: true, sprint: true })
    }
    stepSim(sim, { ...STILL, right: true, sprint: true, jump: true, jumpPressed: true })
    guard = 0
    while (guard++ < 200 && !sim.player.grounded && sim.deaths === 0 && !sim.goalReached) {
      stepSim(sim, { ...STILL, right: true, sprint: true, jump: true })
    }
    const landed = sim.player.grounded && sim.player.x + PLAYER_W > m.farX && sim.player.y + sim.player.h <= m.farTop + 0.5
    if (sim.deaths === 0 && (sim.goalReached || landed)) return true
  }
  return false
}

/** Does the automatic restart fire when Pip stands on the near side with no Echoes left? */
function restartsWithNoEchoes(gap: number, dhTiles: number): boolean {
  const sim: SimState = createSim(gapMap(gap, dhTiles).map, undefined, { echoLimit: 1, warp: true })
  for (let i = 0; i < 5; i++) stepSim(sim, STILL)
  sim.echoesLeft = 0
  for (let i = 0; i <= RESTART_GRACE_F + 2 && sim.roomRestarts === 0; i++) stepSim(sim, STILL)
  return sim.roomRestarts > 0
}

describe('the Echo-free restart rule agrees with what the real step can cross', () => {
  it('flat maps, gaps 8 to 14 tiles', { timeout: 20000 }, () => {
    for (let gap = 8; gap <= 14; gap++) {
      const crosses = realStepCrosses(gap, 0)
      const restarts = restartsWithNoEchoes(gap, 0)
      expect(restarts, `gap ${gap}: real step crosses=${crosses}, restart=${restarts}`).toBe(!crosses)
    }
    // The measured boundary: 12 tiles crosses, 13 does not.
    expect(realStepCrosses(12, 0)).toBe(true)
    expect(realStepCrosses(13, 0)).toBe(false)
  })

  it('far floor higher or lower by whole tiles: the rule matches the real step at the boundary', { timeout: 60000 }, () => {
    for (const dhTiles of [5, 4, 3, 2, 1, 0, -1, -2, -3, -4, -5, -6]) {
      // Find the widest gap the real step clears, then check that gap and the next one.
      let lastCrossable = 4
      for (let gap = 5; gap <= 20; gap++) {
        if (realStepCrosses(gap, dhTiles)) lastCrossable = gap
        else break
      }
      expect(realStepCrosses(lastCrossable, dhTiles), `dh ${dhTiles}: gap ${lastCrossable}`).toBe(true)
      expect(restartsWithNoEchoes(lastCrossable, dhTiles), `dh ${dhTiles}: gap ${lastCrossable} is crossable`).toBe(false)
      const next = lastCrossable + 1
      expect(realStepCrosses(next, dhTiles), `dh ${dhTiles}: gap ${next}`).toBe(false)
      expect(restartsWithNoEchoes(next, dhTiles), `dh ${dhTiles}: gap ${next} is not crossable — Pip must not wait for ever`).toBe(true)
    }
  })

  it('a floor above the jump apex is never called reachable: the restart fires at any gap width', () => {
    // 6 tiles (96 px) is above the sprint jump's 85 px apex.
    for (const gap of [2, 4, 6, 8]) {
      expect(realStepCrosses(gap, 6), `gap ${gap} at 6 tiles up`).toBe(false)
      expect(restartsWithNoEchoes(gap, 6), `gap ${gap} at 6 tiles up restarts`).toBe(true)
    }
  })
})

describe('a `#` in the top row goes on above the map for the restart rule too', () => {
  // A low map: a jump's arc leaves it, so only the wall going on above the edge stops Pip.
  const walled = (top: '#' | '.') => {
    const width = 30
    return parseLevel(
      Array.from({ length: 6 }, (_, r) => {
        let line = ''
        for (let c = 0; c < width; c++) {
          let ch = '.'
          if (r >= 4) ch = '#'
          else if (c === 12) ch = r === 0 ? top : '#'
          else if (r === 3 && c === 2) ch = 'S'
          else if (r === 3 && c === width - 3) ch = 'F'
          line += ch
        }
        return line
      }),
    )
  }
  const restarts = (top: '#' | '.'): number => {
    const sim = createSim(walled(top), undefined, { echoLimit: 1, warp: true })
    for (let i = 0; i < 5; i++) stepSim(sim, STILL)
    sim.echoesLeft = 0
    for (let i = 0; i <= RESTART_GRACE_F + 2 && sim.roomRestarts === 0; i++) stepSim(sim, STILL)
    return sim.roomRestarts
  }

  it('restarts before a wall drawn up to the top row, and not before one that ends below the edge', () => {
    expect(restarts('#'), 'nobody gets over it').toBe(1)
    expect(restarts('.'), 'a jump clears this one').toBe(0)
  })
})

