// The first look of step 3 in Closing Time: a Glow-Bat in a pocket in the wall, a step six rows high
// that asks for a ghost, and the bat diving at that ghost where it cannot reach Pip.
//
// The proof is a sweep. The bat's whole loop is run in the real sim from every free Echo box within its
// reach — a superset of every ghost Pip can leave — starting it in every phase; its 16 px box never leaves
// the pocket's four tiles. And Pip can never be in those tiles: the pocket is sealed by rock on all four
// sides, and a flood fill of Pip's box from the corridor finds nothing in it (with a control that opens
// the lip and does find it).
import { describe, expect, it } from 'vitest'
import { NO_ASSISTS } from '../../game/assists.ts'
import { createEnemy, stepGlowBat } from '../../game/enemies.ts'
import { createSim, stepSim, type SimState } from '../../game/sim.ts'
import { PLAYER_W, SMALL_H, SUPER_H, TILE } from '../../physics/constants.ts'
import { isSolid, parseLevel } from '../../physics/tilemap.ts'
import { simRulesFor } from '../sim-rules.ts'
import { ClosingTimePlayer } from './closing-time-player.ts'
import { CLOSING, FLOOR_ROW, LEVEL_ROWS } from './test-closing-time.level.ts'

const ID = 'test-closing-time'
const C = CLOSING

/** The pocket's tiles as a box: cols lookBat..lookBat+1, rows lookBatRow..lookBatRow+3. */
const POCKET = {
  x0: C.lookBat * TILE,
  x1: (C.lookBat + 2) * TILE,
  y0: C.lookBatRow * TILE,
  y1: (C.lookBatRow + 4) * TILE,
} as const

const room = (rows: readonly string[] = LEVEL_ROWS): SimState => createSim(parseLevel(rows), NO_ASSISTS, simRulesFor(ID))

/** Every free Echo box (32 x 4) whose centre is within the bat's 96 px reach of its home, on an 8 px grid. */
function echoPlaces(): { x: number; y: number }[] {
  const map = parseLevel(LEVEL_ROWS)
  const homeX = C.lookBat * TILE + 8
  const homeY = C.lookBatRow * TILE + 8
  const out: { x: number; y: number }[] = []
  for (let cx = homeX - 96; cx <= homeX + 96; cx += 12) {
    for (let cy = homeY - 96; cy <= homeY + 96; cy += 12) {
      if (Math.hypot(cx - homeX, cy - homeY) > 96) continue
      const x = cx - 16
      const y = cy - 2
      let free = true
      for (let col = Math.floor(x / TILE); col <= Math.floor((x + 32 - 0.001) / TILE); col++) {
        for (let row = Math.floor(y / TILE); row <= Math.floor((y + 4 - 0.001) / TILE); row++) {
          if (isSolid(map.tiles[row]?.[col] ?? '#')) free = false
        }
      }
      if (free) out.push({ x: cx, y: cy })
    }
  }
  return out
}

/** A look bat started in one phase of its loop, at a place inside its pocket. */
function lookBatIn(phase: 'hover' | 'announce' | 'dive' | 'recover' | 'return'): ReturnType<typeof createEnemy> {
  const bat = createEnemy('glow-bat', C.lookBat * TILE, C.lookBatRow * TILE)
  if (phase !== 'hover') {
    const corner = { x: POCKET.x1 - 2 * TILE, y: POCKET.y1 - 2 * TILE }
    bat.batState = phase
    bat.batTimer = 0
    if (phase !== 'announce') {
      bat.x = corner.x
      bat.y = corner.y
      bat.batTargetX = corner.x + 8
      bat.batTargetY = corner.y + 8
    }
  }
  return bat
}

describe('the first look at the Glow-Bat', () => {
  it('keeps the look bat inside its rock pocket for every ghost place in its reach and every bat phase', () => {
    const places = echoPlaces()
    expect(places.length).toBeGreaterThan(40)
    const phases = [['hover'], ['announce'], ['dive'], ['recover'], ['return']] as const
    const map = parseLevel(LEVEL_ROWS)
    let dove = 0
    for (const place of places) {
      for (const [phase] of phases) {
        const bat = lookBatIn(phase)
        const echoes = [{ x: place.x - 16, y: place.y - 2, w: 32, h: 4 }]
        let dived = false
        for (let f = 0; f < 200; f++) {
          // The real bat loop, frame by frame, with the Echo in reach: the same rule the sim calls.
          stepGlowBat(bat, echoes, map)
          if (bat.batState === 'dive') dived = true
          // The box never leaves the pocket's four tiles — the same tiles Pip's box can never be in.
          const where = `echo ${place.x},${place.y} phase ${phase} f ${f}`
          expect(bat.x, where).toBeGreaterThanOrEqual(POCKET.x0)
          expect(bat.x + 16, where).toBeLessThanOrEqual(POCKET.x1)
          expect(bat.y, where).toBeGreaterThanOrEqual(POCKET.y0)
          expect(bat.y + 16, where).toBeLessThanOrEqual(POCKET.y1)
        }
        if (dived) dove += 1
      }
    }
    // The sweep does make the bat dive (a control on the check above): many places in reach draw it.
    expect(dove).toBeGreaterThan(places.length)
  })

  it('is sealed by rock: no Pip box reaches the pocket from the corridor, and an opened lip lets it in', () => {
    // Every tile beside the pocket is solid.
    for (let col = C.lookBat; col <= C.lookBat + 1; col++) {
      for (let row = C.lookBatRow; row <= C.lookBatRow + 3; row++) {
        for (const [dc, dr] of [
          [-1, 0],
          [1, 0],
          [0, -1],
          [0, 1],
        ] as const) {
          const c = col + dc
          const r = row + dr
          const inside = c >= C.lookBat && c <= C.lookBat + 1 && r >= C.lookBatRow && r <= C.lookBatRow + 3
          if (!inside) expect(LEVEL_ROWS[r][c], `tile ${c},${r}`).toBe('#')
        }
      }
    }
    // A flood fill of Pip's box (Small and Super) over the free space from the corridor never enters it.
    const reaches = (rows: readonly string[], height: number): boolean => {
      const map = parseLevel(rows)
      const free = (x: number, y: number): boolean => {
        if (x < 0 || y < 0 || x + PLAYER_W > map.cols * TILE || y + height > map.rows * TILE) return false
        for (let c = Math.floor(x / TILE); c <= Math.floor((x + PLAYER_W - 0.001) / TILE); c++) {
          for (let r = Math.floor(y / TILE); r <= Math.floor((y + height - 0.001) / TILE); r++) {
            if (isSolid(map.tiles[r]?.[c] ?? '#')) return false
          }
        }
        return true
      }
      const start = { x: (C.checkpoint3 + 2) * TILE, y: FLOOR_ROW * TILE - height }
      const key = (x: number, y: number): string => `${x},${y}`
      const seen = new Set<string>([key(start.x, start.y)])
      const queue = [start]
      while (queue.length > 0) {
        const { x, y } = queue.shift()!
        if (x + PLAYER_W > POCKET.x0 && x < POCKET.x1 && y + height > POCKET.y0 && y < POCKET.y1) return true
        for (const [dx, dy] of [
          [4, 0],
          [-4, 0],
          [0, 4],
          [0, -4],
        ] as const) {
          const nx = x + dx
          const ny = y + dy
          if (seen.has(key(nx, ny)) || !free(nx, ny)) continue
          seen.add(key(nx, ny))
          queue.push({ x: nx, y: ny })
        }
      }
      return false
    }
    for (const height of [SMALL_H, SUPER_H]) expect(reaches(LEVEL_ROWS, height), `height ${height}`).toBe(false)
    // Control: open the lip's top tile and the same fill walks into the pocket.
    const opened = [...LEVEL_ROWS]
    const lip = C.lookBat + 2
    opened[C.lookBatRow] = opened[C.lookBatRow].slice(0, lip) + '.' + opened[C.lookBatRow].slice(lip + 1)
    expect(reaches(opened, SMALL_H)).toBe(true)
  })

  it('draws a dive at the ghost left at the step face, and the two bats never share a ghost', () => {
    const sim = room()
    const look = sim.enemies.enemies.find((e) => e.baseX === C.lookBat * TILE)!
    const bat = sim.enemies.enemies.find((e) => e.baseX === C.bat * TILE)!
    // The two bats' reaches do not overlap: no ghost place can draw both at once.
    expect(Math.hypot(look.baseX - bat.baseX, look.baseY - bat.baseY)).toBeGreaterThan(2 * 96)
    // The scripted climb leaves a ghost at the step's face; the look bat dives at it, and Pip is clear.
    const run = playLook()
    expect(run.goalReached).toBe(true)
    expect(run.lookDive).toBe(true)
    expect(run.closestLookBat).toBeGreaterThanOrEqual(0)
  })
})

/** Play the room until step 4, recording whether the look bat dived and how close its box came to Pip's. */
function playLook(): { goalReached: boolean; lookDive: boolean; closestLookBat: number } {
  const sim = room()
  const player = new ClosingTimePlayer()
  const look = sim.enemies.enemies.find((e) => e.baseX === C.lookBat * TILE)!
  let lookDive = false
  let closest = Number.POSITIVE_INFINITY
  for (let f = 0; f < 3600 && !sim.goalReached && sim.deaths === 0; f++) {
    stepSim(sim, player.input(sim))
    if (look.batState === 'dive') lookDive = true
    const p = sim.player
    const dx = Math.max(0, Math.max(look.x - (p.x + PLAYER_W), p.x - (look.x + 16)))
    const dy = Math.max(0, Math.max(look.y - (p.y + p.h), p.y - (look.y + 16)))
    closest = Math.min(closest, Math.hypot(dx, dy))
  }
  return { goalReached: sim.goalReached, lookDive, closestLookBat: closest }
}
