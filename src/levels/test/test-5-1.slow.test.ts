// Level 5-1's plain room, "BORROWED TIME" (seven rooms: the four built steps and the three new rooms
// 3b, 3c and 3d), proved through the real `stepSim`:
//
//   1. what keeps each step shut without an Echo is measured on the map (the jump apex, the sprint jump's
//      reach, the walls over the gates), and every way is wide enough for grown Pip. The toolkit's static door
//      proof has no answer for this map; the search in `test-5-1-long.slow.test.ts` plays without the ghost;
//   2. once the spikes are up the Royal Beetle cannot be passed in step 3's tunnel, small or grown Pip
//      (a frame-by-frame search through the real step, with a positive control with the beetle gone);
//   3. `checkEchoRooms` finds no fault in any of the seven rooms. It gives no full answer for this map, so it
//      is no proof that they are right.
//
// The scripted ways, the clean run, the wasted-ghost run and the self-shut search live in
// `test-5-1-long.test.ts`; the no-ghost random search in `test-5-1-long.slow.test.ts`.

import { describe, expect, it } from 'vitest'
import { NO_ASSISTS } from '../../game/assists.ts'
import { createSim, stepSim, type SimInput, type SimState } from '../../game/sim.ts'
import { PLAYER_W, SUPER_H, TILE } from '../../physics/constants.ts'
import { overlapsSolid } from '../../physics/collision.ts'
import { jumpEnvelope } from '../../physics/jump-envelope.ts'
import { createPlayer } from '../../physics/player.ts'
import { findCheckpoints, parseLevel, tileAt } from '../../physics/tilemap.ts'
import { checkEchoRooms } from '../../toolkit/echo-room-check.ts'
import { maxJumpReach } from '../../toolkit/level.ts'
import { cloneSim } from '../../toolkit/reachability.ts'
import { flagRules } from '../level-rules.ts'
import { LEVEL_META, LEVEL_ROWS, ROOM_5_1_COLS as C } from './test-5-1.level.ts'

const rules = flagRules(LEVEL_META as never)
const map = parseLevel(LEVEL_ROWS)
const checkpoints = findCheckpoints(map)
const key = (dir: -1 | 0 | 1, jump = false, pressed = false, sprint = false, echo = false): SimInput => ({
  left: dir < 0,
  right: dir > 0,
  jump,
  jumpPressed: pressed,
  sprint,
  echoPressed: echo,
})

describe('no step can be passed without an Echo', () => {
  const floorRow = 18

  it('step 1: the ledge is six tiles up, above the measured jump apex, and the floor is the only other standing place', () => {
    const apex = jumpEnvelope().apexPx
    const ledgeRise = floorRow * TILE - (floorRow - 6) * TILE
    expect(ledgeRise).toBe(6 * TILE)
    expect(apex, 'the best jump lifts the feet under 96 px').toBeLessThan(ledgeRise)
    // Every standing cell in room 0 is the floor (row 17, cols 1..19) or the ledge top (row 11, cols 20..30):
    // the cage is sealed and nothing else has a top with a free cell above it.
    const standing: string[] = []
    for (let col = 0; col < C.checkpoint0; col++) {
      for (let row = 1; row < map.rows; row++) {
        const ch = tileAt(map, col, row)
        if (ch !== '#' && ch !== '=') continue
        const above = tileAt(map, col, row - 1)
        if (above === '#' || above === '=') continue
        standing.push(`${col},${row}`)
      }
    }
    const cellsAtRow = (row: number): string[] => standing.filter((s) => Number(s.split(',')[1]) === row).map((s) => s.split(',')[0]!)
    expect(cellsAtRow(18)).toEqual(Array.from({ length: 19 }, (_, i) => String(i + 1)))
    expect(cellsAtRow(17)).toEqual(['21', '22', '23', '24'])
    expect(cellsAtRow(12)).toEqual(Array.from({ length: 11 }, (_, i) => String(20 + i)))
    expect(standing).toHaveLength(19 + 4 + 11)
    // The cage is sealed on every side, so nobody stands in it and nothing leaves it.
    for (let row = C.cageRowFirst; row <= C.cageRowLast; row++) {
      expect(tileAt(map, C.cageFirst - 1, row)).toBe('#')
      expect(tileAt(map, C.cageLast + 1, row)).toBe('#')
      for (let col = C.cageFirst; col <= C.cageLast; col++) {
        expect(tileAt(map, col, C.cageRowFirst - 1)).toBe('#')
        expect(tileAt(map, col, C.cageRowLast + 1)).toBe('#')
      }
    }
  })

  it('step 2: the 19-tile pit is clearly wider than the measured sprint jump, with nothing to stand on across it', () => {
    expect(maxJumpReach()).toBeLessThan((C.pitLast - C.pitFirst + 1) * TILE)
    for (let col = C.pitFirst; col <= C.pitLast; col++) {
      for (let row = 0; row < floorRow; row++) {
        const ch = tileAt(map, col, row)
        // Only the Relic Coin hangs over the pit: nothing solid or one-way to stand on.
        expect(ch === '.' || ch === 'c', `${col},${row} is ${ch}`).toBe(true)
      }
    }
    expect((C.pitLast - C.pitFirst + 1) * TILE).toBe(304)
    // 8 tiles wider than the measured flat sprint reach (171 px).
    expect((C.pitLast - C.pitFirst + 1) * TILE - maxJumpReach()).toBeGreaterThanOrEqual(8 * TILE)
  })

  it('step 3: the tunnel gate runs to the map top and its switch is 176 px away', () => {
    for (let col = C.gateWallFirst; col <= C.gateWallLast; col++) {
      for (let row = 0; row <= 14; row++) expect(tileAt(map, col, row), `${col},${row}`).toBe('#')
    }
    expect(tileAt(map, C.gate3, 17)).toBe('D')
    const gapPx = (C.gate3 - C.switch3) * TILE
    expect(gapPx).toBeGreaterThan(PLAYER_W + 3)
  })

  it('step 3b: the gate wall runs to the map top; the cage keeps both Pip and the Echo off the switch', () => {
    // The gate wall runs to the map's top and the gate fills the three tiles above the floor.
    for (let r = 0; r <= 14; r++) expect(tileAt(map, C.gate3b, r)).toBe('#')
    expect(tileAt(map, C.gate3b, 17)).toBe('D')
    // The cage is sealed: walls both sides, a roof at row 15 and the floor one row lower (row 19).
    for (let r = C.cage3bRoofRow; r <= 18; r++) {
      expect(tileAt(map, C.cage3bFirst, r)).toBe('#')
      expect(tileAt(map, C.cage3bLast, r)).toBe('#')
    }
    for (let c = C.cage3bFirst; c <= C.cage3bLast; c++) expect(tileAt(map, c, C.cage3bRoofRow)).toBe('#')
    for (let c = C.cage3bFirst + 1; c <= C.cage3bLast - 1; c++) expect(tileAt(map, c, 19)).toBe('#')
    // The switch is 16 px over the cage's floor: a folded beetle (16 px) walks under, a raised one (36) does not.
    expect(tileAt(map, C.switch3b.col, C.switch3b.row)).toBe('s')
    expect((19 - C.switch3b.row) * TILE).toBe(2 * TILE)
  })

  it('step 3c: K stands on the ledge with its pillar to the map top', () => {
    // The pillar runs from the map's top to the door K (rows 9..11, three tiles tall on the ledge top row 12).
    for (let r = 0; r <= 8; r++) expect(tileAt(map, C.doorK, r)).toBe('#')
    expect(tileAt(map, C.doorK, 11)).toBe('K')
    for (let c = C.ledge3cFirst; c <= C.ledge3cLast; c++) {
      expect(tileAt(map, c, 12)).toBe('#')
      expect(tileAt(map, c, 17)).toBe('#')
    }
    // The switch is 9 tiles over the floor: above Pip's head (feet reach 85 px) and above a standing Echo.
    expect(C.switch3c.row).toBe(9)
    expect(C.switch3c.row * TILE - 1).toBeLessThan(floorRow * TILE - 85)
  })

  it('step 3d: the gates run to the map top and the notches pen the beetle', () => {
    for (let r = 0; r <= 14; r++) for (let c = C.gateD3d; c <= C.gateDD3d; c++) expect(tileAt(map, c, r), `${c},${r}`).toBe('#')
    expect(tileAt(map, C.gateD3d, 17)).toBe('d')
    expect(tileAt(map, C.gateDD3d, 17)).toBe('D')
    // The notches: a one-tile hole in the floor on either side of the beetle's floor (cols 167..170).
    for (const c of [C.notch3dFirst, C.notch3dLast]) {
      expect(tileAt(map, c, 18)).toBe('.')
      expect(tileAt(map, c, 19)).toBe('#')
    }
    for (let c = C.notch3dFirst + 1; c <= C.notch3dLast - 1; c++) expect(tileAt(map, c, 18)).toBe('#')
    // The pit: two tiles wide, three deep, with a floor at row 21 (the shell is swallowed, Pip can jump out).
    for (const c of [C.pit3dFirst, C.pit3dLast]) {
      for (let r = 18; r <= 20; r++) expect(tileAt(map, c, r)).toBe('.')
      expect(tileAt(map, c, 21)).toBe('#')
    }
    // The pen stands two tiles above the room's floor (row 16), so its turtle is in the picture from
    // the ledge's edge; the low wall is two tiles high above the pen, so a jump clears it.
    for (let c = C.pen3dFirst; c <= C.pen3dLast; c++) for (let r = C.penFloorRow; r <= 20; r++) expect(tileAt(map, c, r), `${c},${r}`).toBe('#')
    expect(C.penFloorRow).toBe(16)
    expect(tileAt(map, C.lowWall3d, 14)).toBe('#')
    expect(tileAt(map, C.lowWall3d, 15)).toBe('#')
    expect(tileAt(map, C.lowWall3d, 16)).toBe('#')
    expect(tileAt(map, C.lowWall3d, 17)).toBe('#')
    expect(tileAt(map, C.lowWall3d, 13)).toBe('.')
  })

  it('step 4: the hatch is the chamber’s only opening and the gallery is above the jump apex', () => {
    for (let row = 12; row <= 17; row++) expect(tileAt(map, C.galleryLast, row)).toBe('#')
    for (let col = C.nookFirst; col <= C.nookLast; col++) for (let row = 12; row <= 14; row++) expect(tileAt(map, col, row), `${col},${row}`).toBe('#')
    for (let col = C.chamberRoofFirst; col <= C.rightWall; col++) for (let row = 0; row <= 14; row++) expect(tileAt(map, col, row), `${col},${row}`).toBe('#')
    for (let col = C.hatchFirst; col <= C.hatchLast; col++) {
      expect(tileAt(map, col, 14)).toBe('D')
      for (let row = 12; row <= 13; row++) expect(tileAt(map, col, row)).toBe('.')
      for (let row = 15; row <= 17; row++) expect(tileAt(map, col, row)).toBe('.')
    }
    const gapPx = (C.hatchFirst - C.switch4.col) * TILE
    expect(gapPx).toBeGreaterThan(PLAYER_W + 3)
    expect(floorRow * TILE - (floorRow - 6) * TILE).toBe(96)
    expect(jumpEnvelope().apexPx).toBeLessThan(96)
  })

  it('keeps every way wide enough for grown Pip (26 px): tunnel, hatch and chamber each leave 48 px', () => {
    for (let col = C.tunnelFirst; col <= C.tunnelLast; col++) {
      for (let row = 14; row <= 16; row++) {
        const ch = tileAt(map, col, row)
        expect(ch === '.' || ch === 'y', `${col},${row} is ${ch}`).toBe(true)
      }
      expect(tileAt(map, col, 13)).toBe('#')
      expect(tileAt(map, col, 17)).toBe('#')
    }
    for (let col = C.hatchFirst; col <= C.hatchLast; col++) {
      for (let row = 15; row <= 17; row++) expect(tileAt(map, col, row)).toBe('.')
    }
    for (let col = C.hatchFirst; col <= C.rightWall - 1; col++) {
      for (let row = 15; row <= 17; row++) {
        const ch = tileAt(map, col, row)
        expect(ch === '.' || ch === 'F', `${col},${row} is ${ch}`).toBe(true)
      }
    }
    expect(3 * TILE).toBeGreaterThan(SUPER_H)
    // Step 1's cage, where the beetle is shown: also three tiles high (48 px), so its raised spikes fit.
    for (let row = C.cageRowFirst; row <= C.cageRowLast; row++) expect(C.cageRowLast - C.cageRowFirst + 1).toBe(3)
    // 3b's cage interior: three free rows over its floor (row 19), so the raised beetle fits.
    for (let col = C.cage3bFirst + 1; col <= C.cage3bLast - 1; col++) {
      for (let row = 16; row <= 18; row++) {
        const ch = tileAt(map, col, row)
        expect(ch === '.' || ch === 'y' || (col === C.switch3b.col && row === C.switch3b.row && ch === 's'), `${col},${row} is ${ch}`).toBe(true)
      }
    }
    // Step 3's stone over the switch leaves five free rows (80 px) under it, the switch tile aside.
    for (let col = C.switch3 - 1; col <= C.switch3 + 1; col++) {
      expect(tileAt(map, col, 12)).toBe('#')
      for (let row = 13; row <= 17; row++) {
        const ch = tileAt(map, col, row)
        expect(ch === '.' || (col === C.switch3 && row === 14 && ch === 's'), `${col},${row} is ${ch}`).toBe(true)
      }
    }
  })
})

describe('the raised Royal Beetle cannot be passed in the tunnel', () => {
  const S3 = C.step3 * TILE
  const BEETLE_Y = 17 * TILE - 16
  const WON_X = C.gate3 * TILE + TILE

  interface Start {
    readonly power: 'small' | 'super'
    readonly x: number
    readonly hOver: number
    readonly vx: number
    readonly beetleX: number
    readonly dir: -1 | 1
  }

  /** Step 3 with the spikes up, the Echo holding the switch (so the gate is open), Pip on the approach. */
  function startSim(s: Start, beetleDead: boolean): SimState {
    const sim = createSim(map, NO_ASSISTS, rules)
    const cp = checkpoints[1]!
    sim.echoRoom = 2
    sim.echoesLeft = 0
    sim.lampGhost = 'out'
      if (sim.lampGhosts.length > 0) sim.lampGhosts[0] = 'out'
    sim.restartHold = 0
    sim.echoLampFlashF = 0
    sim.echoRelightF = -1
    sim.respawn = { x: cp.x, y: cp.y }
    sim.nextCheckpoint = checkpoints[2] ?? null
    sim.nextCheckpointIndex = 2
    sim.checkpoint = cp
    sim.enemies.enemies = sim.enemies.enemies.filter((e) => e.kind === 'royal-beetle' && e.x > S3 && e.x < S3 + 400)
    if (beetleDead) sim.enemies.enemies.length = 0
    else {
      const b = sim.enemies.enemies[0]!
      b.x = s.beetleX
      b.vx = s.dir * 0.5
      b.vy = 0
      b.royalState = 'spiked'
      b.h = 36
      b.y = BEETLE_Y - 20
    }
    const h = s.power === 'super' ? SUPER_H : 14
    const floorY = s.x >= C.tunnelFirst * TILE ? 17 * TILE : 18 * TILE
    const player = createPlayer(s.x, floorY - s.hOver - h, h)
    player.vx = s.vx
    player.vy = 0
    player.grounded = s.hOver === 0
    sim.player = player
    if (s.power === 'super') sim.power = 'super'
    sim.field.echoes.push({ x: C.switch3 * TILE + 2, y: 14 * TILE, w: PLAYER_W, h: 14, life: 240 })
    return sim
  }

  function overlapsBeetle(s: Start): boolean {
    const h = s.power === 'super' ? SUPER_H : 14
    const floorY = s.x >= C.tunnelFirst * TILE ? 17 * TILE : 18 * TILE
    const y = floorY - s.hOver - h
    return s.x + PLAYER_W > s.beetleX + 0.01 && s.x < s.beetleX + 16 - 0.01 && y + h > BEETLE_Y - 20 + 0.01 && y < BEETLE_Y + 20 - 0.01
  }

  function search(start: SimState, maxStates: number): { found: boolean; states: number; capped: boolean } {
    const seen = new Set<string>()
    const k = (sim: SimState): string => {
      const p = sim.player
      const b = sim.enemies.enemies[0]
      const e = sim.field.echoes[0]
      return (
        `${Math.round(p.x)},${Math.round(p.y / 2)},${Math.round(p.vx)},${Math.round(p.vy)},` +
        `${p.grounded ? 1 : 0}${p.coyote > 0 ? 1 : 0}${p.jumpBuffer > 0 ? 1 : 0},${p.h},${sim.power},${sim.invuln > 0 ? 1 : 0},` +
        (b === undefined ? 'x' : `${Math.round(b.x / 4)},${b.vx > 0 ? 1 : 0}`) +
        ',' +
        (e === undefined ? 'n' : `${e.life >> 4}`)
      )
    }
    let layer: SimState[] = [start]
    seen.add(k(start))
    let frames = 0
    while (layer.length > 0 && frames < 260) {
      const next: SimState[] = []
      frames++
      for (const sim of layer) {
        const p = sim.player
        const can = p.grounded || p.coyote > 0
        const presses: readonly (readonly [boolean, boolean])[] = can
          ? [[false, false], [true, true]]
          : [[false, false], [true, false], [true, true]]
        for (const dir of [1, 0, -1] as const) {
          for (const [jumpHeld, pressed] of presses) {
            for (const sprint of [false, true]) {
              const c = cloneSim(sim)
              stepSim(c, key(dir, jumpHeld, pressed, sprint))
              if (c.deaths > 0 || c.roomRestarts > 0) continue
              if (c.player.x >= WON_X) return { found: true, states: seen.size, capped: false }
              if (c.player.x < 1430 || c.field.echoes.length === 0) continue
              const id = k(c)
              if (seen.has(id)) continue
              seen.add(id)
              next.push(c)
            }
          }
        }
        if (seen.size > maxStates) return { found: false, states: seen.size, capped: true }
      }
      layer = next
    }
    return { found: false, states: seen.size, capped: false }
  }

  it('not with small Pip and not with grown Pip: no start reaches past the gate; with the beetle gone the same search does', () => {
    let runs = 0
    let states = 0
    let capped = 0
    for (const power of ['small', 'super'] as const) {
      for (const x of [1448, 1476]) {
        for (const hOver of [0, 40]) {
          for (const vx of [-2.25, 0, 2.25]) {
            for (const beetleX of [1472, 1484, 1496, 1508]) {
              for (const dir of [-1, 1] as const) {
                const s: Start = { power, x, hOver, vx, beetleX, dir }
                if (overlapsBeetle(s)) continue
                const probe = startSim(s, false)
                if (overlapsSolid({ x: probe.player.x, y: probe.player.y, w: PLAYER_W, h: probe.player.h }, map)) continue
                const r = search(probe, 150000)
                runs++
                states += r.states
                if (r.found) expect.fail(`a start got past the raised beetle: ${JSON.stringify(s)}`)
                if (r.capped) capped++
              }
            }
          }
        }
      }
    }
    expect(runs).toBeGreaterThan(80)
    expect(capped, 'every start settled (no state cap reached)').toBe(0)
    expect(states).toBeGreaterThan(1000)
    for (const power of ['small', 'super'] as const) {
      const c = search(startSim({ power, x: 1448, hOver: 0, vx: 0, beetleX: 1472, dir: 1 }, true), 150000)
      expect(c.found, `control with the beetle gone (${power})`).toBe(true)
    }
  })
})

describe('checkEchoRooms for all seven rooms', () => {
  it('finds no fault in any room; its answer for this map is inconclusive, so this is no proof', () => {
    const report = checkEchoRooms({ rows: LEVEL_ROWS, rules }, { caps: { maxStates: 3000, maxFrames: 400 } })
    const summary = report.rooms
      .map((r) => {
        const bad = r.spots.filter((s) => (s.won && s.verdict !== 'reachable') || (!s.won && s.verdict !== 'unreachable'))
        return `room ${r.room}: ${r.verdict}${r.reason !== null ? ` (${r.reason})` : ''} — ${bad.length} odd spots: ${bad.slice(0, 3).map((s) => `${s.col},${s.row} won=${s.won} ${s.verdict}`).join(' | ')}`
      })
      .join('\n')
    expect(report.rooms).toHaveLength(7)
    // The toolkit's check does not ask about standing on door tops, and this map has Echo doors, so the
    // answer is inconclusive (never a pass, never a fail); the scripted ways and the no-ghost search
    // in `test-5-1-long.test.ts` and `test-5-1-long.slow.test.ts` carry the proof.
    expect(report.rooms.filter((r) => r.verdict === 'fail'), summary).toEqual([])
    expect(report.verdict === 'pass' || report.verdict === 'inconclusive', summary).toBe(true)
  }, 3_600_000)
})
