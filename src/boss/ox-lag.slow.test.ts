// Round 3 with a player who has human jitter: every decision is seen `eye` frames late and takes
// `react` frames, drawn fresh each try. The old move (round 1's sign in round 3) must not win it, the
// new move (ride up into the wrong wind) must win it every time.

import { describe, expect, it } from 'vitest'
import { oxSim, oxField, IDLE, seeded } from './ox-player.ts'
import { stepSim } from '../game/sim.ts'
import { oxView } from './ox.ts'

/** The real-time player's plan, per step: everything is seen `eye` f late, decisions take `react` f in all. */
function play(round: 1 | 2 | 3, move: 'old' | 'new', react0: number, eye: number, seed: number, limit = 3600) {
  const rnd = seeded(seed)
  const around = (m: number, s: number): number => m + (rnd() + rnd() + rnd() - 1.5) * s
  const sim = oxSim({ keepSpawn: true, round })
  const st = oxField(sim).state
  const M = 192
  const GX = [88, 296]
  let blowing = 1
  let blewAt = 0
  let t = 0
  let casts = 0
  const hist: { mid: number; feet: number; vx: number; g: boolean; r: number; pause: boolean; lit: readonly [boolean, boolean]; open: readonly [boolean, boolean]; lever: number; wind: number; blade: string | null }[] = []
  const snap = (): void => {
    const v = oxView(st)
    const p = sim.player
    hist.push({ mid: p.x + 6, feet: p.y + p.h, vx: p.vx, g: p.grounded, r: v.round, pause: v.pausing, lit: v.lit, open: v.open, lever: v.lever, wind: v.wind, blade: v.blade })
  }
  snap()
  const won = (): boolean => st.roundsWon >= round
  const seen = () => hist[Math.max(0, hist.length - 1 - eye)]
  const cur = () => hist[hist.length - 1]
  const k = { d: 0, run: false, jump: false, was: false, echo: false }
  const tick = (): void => {
    stepSim(sim, { ...IDLE, left: k.d < 0, right: k.d > 0, sprint: k.run && k.d !== 0, jump: k.jump, jumpPressed: k.jump && !k.was, echoPressed: k.echo })
    k.was = k.jump
    k.echo = false
    t++
    snap()
  }
  const steer = (s: { mid: number; vx: number }, x: number, slack: number): number => {
    const d = x - (s.mid + s.vx * eye * 0.7)
    const w = d - (s.vx * Math.abs(s.vx)) / 0.18
    return Math.abs(w) > slack ? Math.sign(w) : 0
  }
  const end = (): boolean => t >= limit || won()
  while (!end()) {
    const react = around(react0, 7)
    let sign = -1
    const home = M + (cur().mid < M ? -1 : 1) * (round === 2 ? 16 : 26)
    k.jump = false
    while (!end()) {
      const s = seen()
      k.d = steer(s, home, 5)
      k.run = Math.abs(s.mid - home) > 60
      k.jump = s.r === 2 && s.blade === 'out' && Math.abs(s.mid - M) > 110 && s.g
      const want = s.lit[0] && s.lit[1] ? 0 : s.lit[0] ? -1 : 1
      const going = s.wind > 0 && s.lever < 0.98 ? -1 : s.wind < 0 && s.lever > -0.98 ? 1 : 0
      if (s.wind !== 0) {
        if (s.wind !== blowing) blewAt = t
        blowing = s.wind
      }
      const wrong = want === 0 || (s.wind === 0 && blowing === want) || (s.wind === -want && t - blewAt < 42)
      const ok = !s.pause && (move === 'new' ? wrong : going !== 0 && (want === 0 || going === want))
      if (ok && sign < 0) sign = t
      if (!ok) sign = -1
      if (sign >= 0 && t - sign >= react - eye && s.g && s.feet > 200 && Math.abs(s.mid - M) < 40) break
      tick()
    }
    if (end()) break
    casts++
    k.jump = false
    tick()
    const lamps = st.hits
    const hold = around(26, 4)
    for (let i = 0; i < hold; i++) {
      k.jump = true
      k.d = steer(seen(), M, 6)
      k.run = false
      tick()
    }
    k.echo = true
    tick()
    for (let i = 0; i < 3; i++) tick()
    k.jump = false
    k.d = 0
    let ready = -1
    const need = around(react0 * 0.7, 5)
    const a = t
    while (!end() && t - a < 300) {
      tick()
      const s = seen()
      if (t - a > eye + 30 && s.g && s.feet > 200) break
      const side = s.mid < M ? 0 : 1
      const near = Math.abs(GX[side] - s.mid) < 74 && s.feet < 97 && s.g
      if (near && s.open[side] && s.lit[side]) {
        if (ready < 0) ready = t
      } else ready = -1
      if (ready >= 0 && t - ready >= need - eye) {
        const j = t
        const jh = around(28, 4)
        while (!end() && t - j < 90) {
          k.jump = t - j < jh
          k.d = steer(seen(), GX[side], 5)
          tick()
          if (st.hits !== lamps || (t - j > 18 && cur().g && cur().feet > 200)) break
        }
        k.jump = false
        break
      }
    }
  }
  return { won: won(), t, casts, deaths: sim.deaths }
}

describe('round 3 with a player who has human jitter', () => {
  it('the old move wins at most 5 of 150 per row, the new move all 150, from 0.40 to 0.65 s of reaction', () => {
    // Recorded 2026-12-24 (the shut box on the haul): old move 0, 0, 0, 3 of 150; new move 150 each.
    for (const [react, eye] of [[24, 6], [27, 12], [39, 6], [39, 12]] as const) {
      for (const move of ['old', 'new'] as const) {
        let won = 0
        for (let i = 1; i <= 150; i++) if (play(3, move, react, eye, i * 7919).won) won += 1
        const label = `${move} move, react ${(react / 60).toFixed(2)} s, sees ${(eye / 60).toFixed(2)} s late`
        if (move === 'old') expect(won, label).toBeLessThanOrEqual(5)
        else expect(won, label).toBe(150)
      }
    }
  }, 300000)
})
