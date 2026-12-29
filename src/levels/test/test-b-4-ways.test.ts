// B-4 "The Thirteenth Hour": two of the paper's own searches (work2/t13.ts and c2.ts).
//   - Ways out: from every place where Pip can stand (146 places, small and Super), random play on
//     the real simulation with the Echo key never pressed reaches the next flag or the bell, or dies.
//     The only places without a living way out are the two places on the third biting step (26,13 and
//     27,13), where the small random runs only led to a death; Super has none.
//   - No Echo can press a gear: quarter-pixel steps round all three holes accept no Echo box that
//     overlaps a gear (0 on each).

import { describe, expect, it } from 'vitest'
import { isOneWay, isSolid, tileAt } from '../../physics/tilemap.ts'
import { stepSim } from '../../game/sim.ts'
import { echoBoxAt, echoRefusal } from '../../echo/echo.ts'
import { G, IDLE, MAP, T, mk } from './test-b-4-route.ts'

describe('B-4 ways out: from every standing place, small and Super, without the Echo key', () => {
  it('146 places each size; Super: every place reaches the next flag or bell alive; small: only (26,13) and (27,13) end in a death (the biting step)', () => {
    let seed = 3
    const rnd = (): number => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296)
    const flags = [3, 43, 68, 85, 103, 134]
    const got: Record<string, { places: number; bad: string[] }> = {}
    for (const big of [false, true]) {
      let n = 0
      const bad: string[] = []
      for (let c = 1; c < MAP.cols - 1; c++) {
        for (let r = 2; r < MAP.rows; r++) {
          const ch = tileAt(MAP, c, r)
          if (!(isSolid(ch) || isOneWay(ch))) continue
          if (isSolid(tileAt(MAP, c, r - 1)) || isSolid(tileAt(MAP, c, r - 2))) continue
          const prev = flags.filter((f) => f <= c).at(-1)!
          const next = flags.find((f) => f > c) ?? 134 + 16
          n++
          let ok = false
          let died = 0
          for (let t = 0; t < 40 && !ok; t++) {
            const s: any = mk(prev + 0.2, big, (t * 37) % 180)
            s.player.x = c * T + 2
            s.player.y = r * T - s.player.h
            const d0 = s.deaths
            let dir = t % 2 ? 1 : -1
            let jh = 0
            for (let f = 0; f < 900; f++) {
              if (rnd() < 0.02) dir = rnd() < 0.75 ? (t % 2 ? 1 : -1) : -dir
              let pr = false
              if (jh > 0) jh--
              else if (rnd() < 0.07) {
                jh = 1 + Math.floor(rnd() * 40)
                pr = true
              }
              stepSim(s, { ...IDLE, right: dir > 0, left: dir < 0, sprint: t % 3 === 0, jump: jh > 0, jumpPressed: pr })
              if (s.deaths > d0) {
                died++
                break
              }
              const P = s.player
              if (s.goalReached || P.x >= next * T || (P.grounded && Math.abs(P.x - prev * T) < 30 && P.y + P.h === G * T)) {
                ok = true
                break
              }
            }
          }
          if (!ok) bad.push(died ? `${c},${r}(only by death ${died}/40)` : `${c},${r} STUCK`)
        }
      }
      got[big ? 'Super' : 'small'] = { places: n, bad }
    }
    expect(got['Super']!.places).toBe(146)
    expect(got['small']!.places).toBe(146)
    expect(got['Super']!.bad).toEqual([])
    expect(got['small']!.bad).toEqual(['26,13(only by death 40/40)', '27,13(only by death 40/40)'])
  })
})

describe('B-4 no Echo can press a gear: quarter-pixel steps round all three holes', () => {
  it('no accepted Echo box overlaps any of the three gears (0 of each)', () => {
    const sim: any = mk()
    const hits: Record<number, number> = {}
    for (const g of sim.switches.switches) {
      let accepted = 0
      let hit = 0
      for (const h of [14, 26]) {
        for (let x = g.x - 60; x <= g.x + 60; x += 0.25) {
          for (let y = g.y - 80; y <= g.y + 32; y += 0.25) {
            const p = { x, y: y - h, w: 12, h }
            if (echoRefusal({ echoes: [], airCharges: 1 } as any, p, MAP) !== null) continue
            accepted++
            const b = echoBoxAt(p)
            if (b.x < g.x + 16 && b.x + 32 > g.x && b.y < g.y + 16 && b.y + 4 > g.y) hit++
          }
        }
      }
      expect(accepted, `gear ${g.x / T}: accepted placements exist around it`).toBeGreaterThan(0)
      hits[g.x / T] = hit
    }
    expect(hits).toEqual({ 72: 0, 115: 0, 138: 0 })
  })
})
