// Round 3 with a player who has human jitter: every decision is seen `eye` frames late and takes
// `react` frames, drawn fresh each try. The old move (round 1's sign in round 3) must not win it, the
// new move (ride up into the wrong wind) must win it every time.

import { describe, expect, it } from 'vitest'
import { oxNextBlow, oxSim, oxField, oxSightStart, oxSightStep, IDLE, seeded, OX_DODGE_LEAD_F, OX_HOP_HOLD_F, type OxDodgeView, type OxSight } from './ox-player.ts'
import { stepSim } from '../game/sim.ts'
import { OX_RIDE_TOP_Y, oxView, type OxSlamPhase, type OxStripPhase } from './ox.ts'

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
  const hist: { mid: number; feet: number; vx: number; vy: number; g: boolean; p: boolean; r: number; pause: boolean; lit: readonly [boolean, boolean]; open: readonly [boolean, boolean]; lever: number; wind: number; blade: string | null; frames: number; headsUp: boolean; slam: OxSlamPhase; slamPlace: number; strip: OxStripPhase; looking: boolean; pull: number; answered: boolean; echoX: number; following: boolean; defeated: boolean }[] = []
  const snap = (): void => {
    const v = oxView(st)
    const p = sim.player
    hist.push({ mid: p.x + 6, feet: p.y + p.h, vx: p.vx, vy: p.vy, g: p.grounded, p: p.onPlatform, r: v.round, pause: v.pausing, lit: v.lit, open: v.open, lever: v.lever, wind: v.wind, blade: v.blade, frames: v.frames, headsUp: v.headsUp, slam: v.slam, slamPlace: v.slamPlace, strip: v.strip, looking: v.looking, pull: v.pull, answered: v.answered, echoX: v.echoX, following: v.following, defeated: v.defeated })
  }
  snap()
  // The attack, as the player sees it: the seen view only, `eye` frames late. Its own count of the
  // round's frames (from the seen clock) predicts the regular beats, the same way the scripted
  // player's dodge does.
  const sightView = (h: (typeof hist)[number]): OxDodgeView => ({
    round: h.r as 1 | 2 | 3, pausing: h.pause, defeated: h.defeated, frames: h.frames, headsUp: h.headsUp, slam: h.slam, slamPlace: h.slamPlace, strip: h.strip, looking: h.looking, pull: h.pull, wind: h.wind as -1 | 0 | 1, answered: h.answered, echoX: h.echoX,
  })
  let sight: OxSight | null = null
  let seenIdx = -1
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
    // Advance the seen clock only when the seen frame moves.
    const si = Math.max(0, hist.length - 1 - eye)
    if (si !== seenIdx) {
      seenIdx = si
      const sv = sightView(hist[si])
      if (sight === null) sight = oxSightStart(sv)
      else oxSightStep(sight, sv)
    }
  }
  const steer = (s: { mid: number; vx: number }, x: number, slack: number): number => {
    const d = x - (s.mid + s.vx * eye * 0.7)
    const w = d - (s.vx * Math.abs(s.vx)) / 0.18
    return Math.abs(w) > slack ? Math.sign(w) : 0
  }
  /** Steering on the body as it is now (felt at once), not the body `eye` frames ago. */
  const steerNow = (x: number, slack: number): number => {
    const c = cur()
    const d = x - c.mid
    const w = d - (c.vx * Math.abs(c.vx)) / 0.18
    return Math.abs(w) > slack ? Math.sign(w) : 0
  }
  const end = (): boolean => t >= limit || won()
  /**
   * One frame of the dodge from the seen view (`eye` frames late): the floor beat's blow is known
   * from the round's own clock, so the jump is timed to the blow (10 f before it, the reaction
   * time after the cue at the earliest); in round 3 a hop over the steam strip is timed the same
   * way from the look at the Echo we ride. Returns the keys for this tick.
   */
  let hold = 0
  let lookF = -1
  let hopHold = 0
  let air = false
  /** The last wind the player saw blow: the still after it is followed by the other way. */
  let lastBlowWind = 0
  const dodgeKeys = (): { jump: boolean; d: number } => {
    if (hold > 0) hold -= 1
    if (hopHold > 0) hopHold -= 1
    const s = seen()
    // The player's own body is felt now; what it sees of the room is `eye` frames late, so the
    // round's frame it reads from the seen clock is `eye` + 1 behind the frame it is on.
    const c = cur()
    const nowEl = sight === null ? 0 : sight.elapsed + eye + 1
    if (c.g && hold === 0) air = false
    let jump = hold > 0
    let d = 0
    if (!c.pause && sight !== null) {
      // Floor: jump OX_DODGE_LEAD_F before the blow.
      if (hold === 0 && c.g && !c.p && c.feet > 200) {
        const b = oxNextBlow(c.r as 1 | 2 | 3, nowEl)
        if (nowEl >= b - OX_DODGE_LEAD_F && nowEl <= b - 3) {
          hold = 30
          air = true
          jump = true
        }
      }
      // Falling into a band that is already up: steer out of its x range in the air.
      if (s.slam !== 'none' && !c.g && !c.p && c.vy > 0 && c.feet > 110 && Math.abs(c.mid - s.slamPlace) < 60) {
        d = c.mid < s.slamPlace ? -1 : 1
      }
      // Round 3: the look at the Echo we ride starts with the Echo at ride height in the wind; the
      // steam blows 43 f after the look's first frame.
      if (s.wind !== 0) lastBlowWind = s.wind
      if (s.p && s.r === 3) {
        const up = s.feet <= OX_RIDE_TOP_Y && s.wind !== 0 && !s.answered
        if (lookF < 0 && up) lookF = 0
        else if (lookF >= 0) lookF += 1
        if (lookF === 43 - OX_DODGE_LEAD_F - eye && s.feet > OX_RIDE_TOP_Y - 2) {
          const mid = s.echoX + s.wind * 43
          if (mid + 16 > 128 && mid - 16 < 256) {
            hopHold = OX_HOP_HOLD_F
            lookF = 100
          }
        }
      } else {
        // Off the Echo (or not in round 3): the look's count starts fresh on the next ride.
        lookF = -1
      }
      if (hopHold > 0) jump = true
      // In the air over an Echo (a hop, or stepping off it): stay over it. Where it is now is its
      // seen place `eye` frames on: it drifts with the wind; a haul's still lasts 30 f and a still
      // after a wind lasts until the half's end, and then the wind blows the other way. In the last
      // `eye` frames of the still the Echo already drifts the new way, unseen.
      if (s.r === 3 && s.following && !c.p && !c.g) {
        let drift: number = s.wind
        if (s.pull >= 0) drift = s.pull >= 30 - eye ? -lastBlowWind : 0
        else if (s.wind === 0 && 150 - (s.frames % 150) <= eye) drift = -lastBlowWind
        const exNow = s.echoX + drift * eye
        if (Math.abs(exNow - c.mid) < 48) d = Math.abs(exNow - c.mid) > 2 ? Math.sign(exNow - c.mid) : 0
      }
    }
    return { jump, d }
  }
  while (!end()) {
    const react = around(react0, 7)
    let sign = -1
    const home = M + (cur().mid < M ? -1 : 1) * (round === 2 ? 16 : 26)
    k.jump = false
    while (!end()) {
      const s = seen()
      const dk = dodgeKeys()
      k.d = dk.d !== 0 ? dk.d : steer(s, home, 5)
      k.run = Math.abs(s.mid - home) > 60
      k.jump = dk.jump || (s.r === 2 && s.blade === 'out' && Math.abs(s.mid - M) > 110 && s.g)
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
      if (sign >= 0 && t - sign >= react - eye && (cur().g || air) && (cur().feet > 200 || air) && Math.abs(cur().mid - M) < 42) break
      tick()
    }
    if (end()) break
    casts++
    // A dodge jump may still be in the air when the cast window opens: land first, then cast.
    while (!end() && !cur().g) {
      const dk = dodgeKeys()
      k.jump = dk.jump
      k.d = dk.d
      tick()
    }
    k.jump = false
    tick()
    const lamps = st.hits
    const hold = around(26, 4)
    for (let i = 0; i < hold; i++) {
      const dk = dodgeKeys()
      k.jump = true
      k.d = dk.d !== 0 ? dk.d : steerNow(M, 6)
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
      const dk = dodgeKeys()
      k.jump = dk.jump
      k.d = dk.d
      tick()
      const s = seen()
      const c = cur()
      if (t - a > eye + 30 && c.g && c.feet > 200) break
      // The side he aims at and the generator he is near are read off his own body now; what the
      // room shows (open, lit) is `eye` frames late.
      const side = c.mid < M ? 0 : 1
      const near = Math.abs(GX[side] - c.mid) < 74 && c.feet < 97 && c.g
      if (near && s.open[side] && s.lit[side]) {
        if (ready < 0) ready = t
      } else ready = -1
      if (ready >= 0 && t - ready >= need - eye) {
        const j = t
        const jh = around(28, 4)
        while (!end() && t - j < 90) {
          const dk = dodgeKeys()
          k.jump = dk.jump || t - j < jh
          // The leap aims at the generator; the Echo steering of the air does not pull it back.
          k.d = steerNow(GX[side], 5)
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

describe('the very slow player keeps a chance in round 1', () => {
  it('react 57 f, eye 12 f: at least 40 of 150 win round 1 (84 of 150 before the attack)', () => {
    // Before the attack (the same player, the same seeds): 83 of 150 won round 1 (the brief's 84).
    // After it: the heads-up 84 f before the blow is the cue a 57 f reactor can still answer; the
    // scripted dodge jumps OX_DODGE_LEAD_F before the blow (74 f after the heads-up, past its reaction).
    let won = 0
    for (let i = 1; i <= 150; i++) if (play(1, 'new', 57, 12, i * 7919).won) won += 1
    expect(won).toBeGreaterThanOrEqual(40)
  }, 300000)
})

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
